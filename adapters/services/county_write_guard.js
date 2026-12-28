import { captureChatScope } from '../../core/chat_scope.js';
import { exploredScopeKey } from '../../core/store.js';

// SillyTavern 1.20.1 的 saveChatConditional 会吞掉部分异常。按保存前的文件名回读，
// 不重试写请求。缺少回执与已确认未落盘是两种不同结果。
export async function saveAndCheck(st, save, verify) {
  const character = st.characters?.[st.characterId];
  const file = character?.chat || st.getCurrentChatId?.();
  const result = await save.call(st);
  if (result === false || result?.ok === false) return false;
  if (typeof st.getRequestHeaders !== 'function') return result; // 独立测试宿主
  if (!file || !character?.avatar) return 'uncertain';
  try {
    const reply = await fetch('/api/chats/get', {
      method: 'POST', headers: st.getRequestHeaders(), cache: 'no-store',
      body: JSON.stringify({ ch_name: character.name, file_name: file, avatar_url: character.avatar }),
      signal: AbortSignal.timeout(12000),
    });
    if (!reply.ok) return 'uncertain';
    const rows = await reply.json();
    if (!Array.isArray(rows) || !rows[0]?.chat_metadata) return 'uncertain';
    return verify(rows[0].chat_metadata, rows.slice(1));
  } catch { return 'uncertain'; }
}

// 只写最后一楼当前回答。历史楼层、其他 swipe 和助手的隐式默认楼层都不能用作写入目标。
export function createCountyWriteGuard({ getSTContext, getSessionContext, getEpoch, errResp, hostMode, extraBusy = () => false, castStamp = () => '', timeoutMs = 30000 }) {
  let revision = 0;
  let previous = null;
  let pending = false;
  const undo = [];

  function locate() {
    const stCtx = getSTContext();
    const chat = stCtx?.chat;
    const floorIndex = Array.isArray(chat) ? chat.length - 1 : -1;
    const msg = chat?.[floorIndex];
    const swipeId = msg?.swipe_id ?? 0;
    const vars = Number.isInteger(swipeId) && swipeId >= 0 && Array.isArray(msg?.variables)
      ? msg.variables[swipeId] : null;
    const value = vars?.stat_data;
    const statData = value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    return { stCtx, msg, floorIndex, swipeId, vars, statData };
  }

  function capture() {
    const ctx = getSessionContext() || {};
    const scope = captureChatScope(ctx);
    const current = locate();
    const key = exploredScopeKey(ctx.cardId, ctx.chatKey, ctx.branchKey);
    const epoch = getEpoch();
    const raw = JSON.stringify(current.statData);
    const ready = !!current.statData && ctx.cardId === 'jinhe.modern.county' &&
      !!ctx.chatKey && scope.isCurrent(ctx);
    const target = { ...current, raw, key, scope, epoch, ready, cast: castStamp(ctx) };
    if (!matches(previous, target)) revision++;
    previous = target;
    return { ...target, revision };
  }

  function matches(a, b, raw = a?.raw) {
    return !!a && b.ready && a.cast === b.cast && a.epoch === b.epoch && a.key === b.key &&
      a.scope.isCurrent(getSessionContext()) && a.msg === b.msg && a.floorIndex === b.floorIndex &&
      a.swipeId === b.swipeId && a.vars === b.vars && b.raw === raw;
  }

  function check(target, { requestId = null, scopeKey, writeRevision } = {}) {
    if (target.scope.cardId !== 'jinhe.modern.county') {
      return errResp(requestId, 'WRONG_CARD', '当前不是金河县角色卡，已取消写入。');
    }
    if (!target.ready) return errResp(requestId, 'MVU_NOT_FOUND', '当前回答的变量尚未就绪，请等生成结束后刷新。');
    if ((scopeKey != null && scopeKey !== target.key) ||
        (writeRevision != null && writeRevision !== target.revision) ||
        !matches(target, capture())) {
      return errResp(requestId, 'STALE_TARGET', '聊天、分支、回答或变量已变化，请刷新后重试。');
    }
    if (pending || extraBusy()) return errResp(requestId, 'WRITE_BUSY', '上一笔操作仍在保存，请稍后再试。');
    return null;
  }

  function canUndo(target) {
    const last = undo.at(-1);
    return !!last && last.revision === target.revision && matches(last, target);
  }

  async function commit(target, data, { requestId = null, kind, saveLocal, verifyLocal, nextCast } = {}) {
    const error = check(target, { requestId });
    if (error) return error;
    const { stCtx, vars, statData } = target;
    const save = stCtx?.saveChat ?? (!hostMode && stCtx?.saveChatDebounced);
    if (data && typeof save !== 'function') {
      return errResp(requestId, 'NO_SAVE', '当前酒馆没有可等待的保存接口，已取消写入。');
    }
    const raw = data ? JSON.stringify(data) : target.raw;
    let rollbackLocal;
    let timer;
    pending = true;
    try {
      // 所有校验已经完成。同步写入绑定的两份数据，不在 await 之后重新寻找写入对象。
      rollbackLocal = saveLocal?.();
      if (data) {
        vars.stat_data = data;
        // 宿主在加载出错时可能永远不返回。超时不能证明落盘失败，也不能重放扣款。
        const timeout = Symbol('save timeout');
        const result = await Promise.race([
          saveAndCheck(stCtx, save, (meta, messages) => {
            if (verifyLocal && !verifyLocal(meta)) return false;
            const row = messages[target.floorIndex];
            const stored = row?.variables?.[target.swipeId]?.stat_data;
            if (!row || (row.swipe_id ?? 0) !== target.swipeId) return 'uncertain';
            const value = JSON.stringify(stored);
            if (value === raw) return true;
            return value === target.raw || !stored ? false : 'uncertain';
          }),
          new Promise(resolve => { timer = setTimeout(() => resolve(timeout), timeoutMs); }),
        ]);
        if (result === timeout || result === 'uncertain') {
          undo.length = 0;
          return errResp(requestId, 'SAVE_UNCERTAIN', '酒馆未能确认保存，请核对原聊天，勿重复提交。');
        }
        if (result === false || result?.ok === false) throw new Error('save rejected');
      }
      const live = capture();
      if (!matches(nextCast == null ? target : {...target,cast:nextCast}, live, raw)) {
        undo.length = 0;
        return errResp(requestId, 'SAVE_UNCERTAIN', '保存期间发生切换或变量变化，请回原聊天核对结果，勿重复提交。');
      }
      if (kind === 'patch') {
        if (!canUndo(target)) undo.length = 0;
        undo.push({ ...live, before: target.raw });
        if (undo.length > 12) undo.shift();
      } else if (kind === 'undo') {
        undo.pop();
        if (matches(undo.at(-1), live)) undo.at(-1).revision = live.revision;
      } else {
        undo.length = 0;
      }
      return null;
    } catch {
      // 只恢复本次持有且未被其他脚本修改的对象，绝不碰新聊天。
      const unchanged = !data || vars.stat_data === statData ||
        (vars.stat_data === data && JSON.stringify(data) === raw);
      if (unchanged && data) vars.stat_data = statData;
      let restored = unchanged;
      try {
        if (unchanged && rollbackLocal) restored = rollbackLocal();
      } catch { restored = false; }
      return errResp(requestId, 'SAVE_FAILED', restored
        ? '保存失败，已恢复本次内存改动。请核对原聊天。'
        : '保存失败且数据已变化，请先核对原聊天和本地记录。');
    } finally {
      clearTimeout(timer);
      pending = false;
    }
  }

  const isCurrent = (target) => target.epoch === getEpoch() && target.scope.isCurrent(getSessionContext());
  return { isPending: () => pending, locate, capture, check, commit, canUndo, isCurrent, undoData: () => JSON.parse(undo.at(-1).before) };
}
