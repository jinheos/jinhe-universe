/**
 * 金河宇宙 OS · 世界启动器核（World Launcher · v2.0.1）
 *
 * 职责：
 * 1. 基于 CARD_REGISTRY 与 detectCardId 真实扫描酒馆已安装的金河角色卡（区分现役已装 / 现役未装 / 筹备中）；
 * 2. 一键切换/进入对应角色卡（继续上次聊天）、四级可靠调用链开启新存档（绝不删旧聊）；
 * 3. 仅在玩家点击查看某张卡时，按需读取该卡的历史聊天记录并支持直接切换（绝不启动扫描全库聊天）。
 */

import { CARD_REGISTRY, detectCardId } from './registry.js';
import { sanitizeLoreText } from './protocol_v1.js';

export const ERA_LABELS = {
  ancient: '古代',
  modern: '现代',
  wasteland: '废土',
};

export const AXIS_LABELS = {
  history: '正史主轴',
  wuxia_xianxia: '武侠修真',
  maritime: '航海时代',
  shelter: '地下避难',
  occult: '怪谈异闻',
  meta: '万界源档',
};

export function stripJsonlExt(name) {
  return String(name || '')
    .trim()
    .replace(/\.jsonl$/i, '');
}

function toTimestamp(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const num = Number(val);
    if (Number.isFinite(num)) return num;
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function formatLastPlayedTime(ts) {
  const n = toTimestamp(ts);
  if (!n || n <= 0) return '';
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 归一化 SillyTavern 返回的单条历史聊天记录
 */
export function normalizeChatEntry(raw, { currentChatId = '', isCurrentChar = false } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const rawFile = String(raw.file_name || raw.fileName || raw.chat_id || raw.name || '').trim();
  const chatId = stripJsonlExt(rawFile);
  if (!chatId) return null;

  const messageCount = Number.isFinite(Number(raw.chat_items ?? raw.messageCount))
    ? Math.max(0, Math.trunc(Number(raw.chat_items ?? raw.messageCount)))
    : null;
  const lastMessageLabel = String(raw.last_mes || raw.lastMessageAt || '').trim();
  const sortTs = toTimestamp(raw.last_mes || raw.lastMessageAt || raw.file_mtime || 0);
  const preview = sanitizeLoreText(String(raw.mes || raw.preview || ''), 64);

  return {
    chatId,
    fileName: rawFile.endsWith('.jsonl') ? rawFile : `${chatId}.jsonl`,
    messageCount,
    lastMessageLabel,
    sortTs,
    preview,
    isCurrent: Boolean(isCurrentChar && currentChatId && stripJsonlExt(currentChatId) === chatId),
  };
}

/**
 * 扫描 SillyTavern 上下文中的已安装金河角色卡
 */
export function scanInstalledJinheCards(stContext, { currentCardId = null, currentChatId = null } = {}) {
  const inSillyTavern = Boolean(stContext && typeof stContext === 'object' && Array.isArray(stContext.characters));
  const activeCharIndex =
    inSillyTavern && !stContext.groupId && stContext.characterId !== undefined && stContext.characterId !== null
      ? String(stContext.characterId)
      : null;
  const resolvedCurrentChatId =
    currentChatId !== null && currentChatId !== undefined
      ? stripJsonlExt(currentChatId)
      : typeof stContext?.getCurrentChatId === 'function'
        ? stripJsonlExt(stContext.getCurrentChatId())
        : stripJsonlExt(stContext?.chatId || '');

  // cardId -> candidates[]
  const matchedByCardId = new Map();
  if (inSillyTavern) {
    stContext.characters.forEach((charObj, idx) => {
      if (!charObj || typeof charObj !== 'object') return;
      const detected = detectCardId(charObj);
      if (!detected?.cardId) return;
      const list = matchedByCardId.get(detected.cardId) || [];
      list.push({
        characterIndex: String(idx),
        characterName: String(charObj.name || charObj.data?.name || detected.meta?.title || detected.cardId),
        avatar: String(charObj.avatar || ''),
        lastChatId: stripJsonlExt(charObj.chat || ''),
        lastChatAt: toTimestamp(charObj.date_last_chat || 0),
        matchSource: detected.source || 'hint',
        isCurrentChar: activeCharIndex === String(idx),
      });
      matchedByCardId.set(detected.cardId, list);
    });
  }

  const pickBestCandidate = (candidates) => {
    if (!candidates || candidates.length === 0) return null;
    return [...candidates].sort((a, b) => {
      if (a.isCurrentChar !== b.isCurrentChar) return a.isCurrentChar ? -1 : 1;
      if (a.matchSource !== b.matchSource) return a.matchSource === 'declared' ? -1 : 1;
      if (a.lastChatAt !== b.lastChatAt) return b.lastChatAt - a.lastChatAt;
      return Number(b.characterIndex) - Number(a.characterIndex);
    })[0];
  };

  let installedCount = 0;
  let activeReleaseCount = 0;
  let plannedCount = 0;

  const entries = Object.values(CARD_REGISTRY).map((meta) => {
    const candidates = matchedByCardId.get(meta.cardId) || [];
    const primary = pickBestCandidate(candidates);
    const installed = Boolean(primary);
    const isPlanned = Boolean(meta.planned);
    const isActive = Boolean(
      (currentCardId && currentCardId === meta.cardId && (!inSillyTavern || primary?.isCurrentChar)) ||
        primary?.isCurrentChar,
    );

    if (installed) installedCount += 1;
    if (isPlanned) plannedCount += 1;
    else activeReleaseCount += 1;

    const status = isActive ? 'active' : installed ? 'installed' : isPlanned ? 'planned' : 'uninstalled';

    return {
      cardId: meta.cardId,
      title: meta.title,
      era: meta.era,
      eraLabel: ERA_LABELS[meta.era] || meta.era,
      axis: meta.axis,
      axisLabel: AXIS_LABELS[meta.axis] || meta.axis,
      epoch: meta.epoch,
      planned: isPlanned,
      canPublish: Boolean(meta.canPublish),
      canBindHistory: Boolean(meta.canBindHistory),
      installed,
      isActive,
      status,
      characterIndex: primary?.characterIndex ?? null,
      characterName: primary?.characterName ?? null,
      avatar: primary?.avatar ?? '',
      lastChatId: isActive && resolvedCurrentChatId ? resolvedCurrentChatId : primary?.lastChatId || '',
      lastChatAt: primary?.lastChatAt || 0,
      lastChatTimeLabel: formatLastPlayedTime(primary?.lastChatAt || 0),
      matchSource: primary?.matchSource ?? null,
      matchedCount: candidates.length,
    };
  });

  // 排序：当前会话 > 已安装 > 现役未装 > 筹备中，同组内按纪元 epoch 升序
  const rankOf = (e) => {
    if (e.status === 'active') return 0;
    if (e.status === 'installed') return 1;
    if (e.status === 'uninstalled') return 2;
    return 3;
  };
  entries.sort((a, b) => rankOf(a) - rankOf(b) || a.epoch - b.epoch);

  return {
    inSillyTavern,
    inGroupChat: Boolean(stContext?.groupId),
    currentCardId: currentCardId || entries.find((e) => e.isActive)?.cardId || null,
    currentCharacterIndex: activeCharIndex,
    currentChatId: resolvedCurrentChatId || null,
    installedCount,
    activeReleaseCount,
    plannedCount,
    entries,
  };
}

/**
 * 创建世界启动器控制器（供 bridge.js 与 ui/drawer.js 调用）
 */
export function createWorldLauncher({
  getSTContext = () => null,
  fetchImpl = null,
  onAfterNavigate = null,
  importScriptImpl = null,
  documentImpl = null,
  confirmDelete = (message) => globalThis.confirm?.(message) === true,
} = {}) {
  const deleting = new Set();
  async function loadHostScript() {
    if (typeof importScriptImpl === 'function') return importScriptImpl();
    try {
      return await import('../../../../../script.js');
    } catch {
      return import('../../../../script.js');
    }
  }

  function resolveSelectCharacterFn(ctx) {
    if (typeof ctx?.selectCharacterById === 'function') return (id) => ctx.selectCharacterById(id);
    if (typeof globalThis.selectCharacterById === 'function') return (id) => globalThis.selectCharacterById(id);
    return null;
  }

  function resolveOpenChatFn(ctx) {
    if (typeof ctx?.openCharacterChat === 'function') return (chatId) => ctx.openCharacterChat(chatId);
    if (typeof globalThis.openCharacterChat === 'function') return (chatId) => globalThis.openCharacterChat(chatId);
    return null;
  }

  /**
   * 四级可靠新开存档调用链（严禁删除旧聊天）：
   * 1. 官方斜杠命令 executeSlashCommandsWithOptions('/newchat') / executeSlashCommands('/newchat')
   * 2. 动态 import('../../../../script.js') 取 doNewChat({ deleteCurrentChat: false })
   * 3. ctx.doNewChat / globalThis.doNewChat({ deleteCurrentChat: false })
   * 4. 安全兜底触发酒馆新建聊天入口（严禁触碰删除聊天按钮）
   */
  async function executeSafeNewChat(ctx) {
    // Tier 1: 酒馆官方斜杠命令 /newchat
    try {
      if (typeof ctx?.executeSlashCommandsWithOptions === 'function') {
        const r = await ctx.executeSlashCommandsWithOptions('/newchat', { handleParserErrors: false, handleExecutionErrors: false });
        if (!r?.isError) return { ok: true, method: 'slash_options' };
      } else if (typeof ctx?.executeSlashCommands === 'function') {
        const r = await ctx.executeSlashCommands('/newchat');
        if (!r?.isError) return { ok: true, method: 'slash' };
      } else if (typeof globalThis.executeSlashCommandsWithOptions === 'function') {
        const r = await globalThis.executeSlashCommandsWithOptions('/newchat', { handleParserErrors: false, handleExecutionErrors: false });
        if (!r?.isError) return { ok: true, method: 'global_slash_options' };
      } else if (typeof globalThis.executeSlashCommands === 'function') {
        const r = await globalThis.executeSlashCommands('/newchat');
        if (!r?.isError) return { ok: true, method: 'global_slash' };
      }
    } catch {
      // 斜杠命令失败时降级至下一级
    }

    // Tier 2: 动态 import SillyTavern 宿主 script.js（兼容 third-party 5 层与内置 4 层目录）
    try {
      const mod = await loadHostScript();
      if (typeof mod?.doNewChat === 'function') {
        await mod.doNewChat({ deleteCurrentChat: false });
        return { ok: true, method: 'script_import' };
      }
    } catch {
      // 非标准路径或离线环境静默降级至下一级
    }

    // Tier 3: ctx.doNewChat / globalThis.doNewChat
    try {
      if (typeof ctx?.doNewChat === 'function') {
        await ctx.doNewChat({ deleteCurrentChat: false });
        return { ok: true, method: 'ctx_doNewChat' };
      }
      if (typeof globalThis.doNewChat === 'function') {
        await globalThis.doNewChat({ deleteCurrentChat: false });
        return { ok: true, method: 'global_doNewChat' };
      }
    } catch {
      // 降级至安全按钮兜底
    }

    // Tier 4: 安全兜底触发酒馆新建聊天 DOM 入口（严禁触发任何删除按钮）
    const doc = documentImpl || (typeof globalThis.document !== 'undefined' ? globalThis.document : null);
    if (doc && typeof doc.querySelector === 'function') {
      const safeSelectors = [
        '#option_start_new_chat',
        '#start_new_chat_button',
        '[data-i18n="Start new chat"]',
      ];
      for (const selector of safeSelectors) {
        const btn = doc.querySelector(selector);
        if (!btn || typeof btn.click !== 'function') continue;
        const inspectText = `${btn.id || ''} ${btn.className || ''} ${btn.textContent || ''}`.toLowerCase();
        if (inspectText.includes('delete') || inspectText.includes('删除') || inspectText.includes('remove')) {
          continue;
        }
        btn.click();
        return { ok: true, method: 'dom_fallback' };
      }
    }

    return {
      ok: false,
      code: 'HOST_API_UNAVAILABLE',
      message: '当前酒馆未暴露新建聊天接口（已依次尝试 /newchat、script.js、doNewChat 与安全按钮）',
    };
  }

  function findInstalledEntry(cardId) {
    const ctx = getSTContext();
    const snapshot = scanInstalledJinheCards(ctx);
    if (!snapshot.inSillyTavern) {
      return { ok: false, code: 'NO_HOST', message: '当前不在 SillyTavern 宿主环境中，无法直接切换角色卡' };
    }
    const entry = snapshot.entries.find((e) => e.cardId === cardId);
    if (!entry) {
      return { ok: false, code: 'UNKNOWN_CARD', message: `未登记的金河卡编号：${cardId || '(空)'}` };
    }
    if (!entry.installed || entry.characterIndex === null) {
      return { ok: false, code: 'CARD_NOT_INSTALLED', message: `酒馆尚未导入「${entry.title}」，请先导入角色卡 PNG` };
    }
    return { ok: true, ctx, snapshot, entry };
  }

  async function ensureCharacterSelected(ctx, snapshot, entry) {
    const alreadySelected = !snapshot.inGroupChat && snapshot.currentCharacterIndex === entry.characterIndex;
    if (alreadySelected) return { ok: true, switched: false };
    const selectFn = resolveSelectCharacterFn(ctx);
    if (!selectFn) {
      return { ok: false, code: 'HOST_API_UNAVAILABLE', message: '当前酒馆上下文未暴露 selectCharacterById 接口' };
    }
    await selectFn(entry.characterIndex);
    return { ok: true, switched: true };
  }

  return {
    listCards({ currentCardId = null, currentChatId = null } = {}) {
      return scanInstalledJinheCards(getSTContext(), { currentCardId, currentChatId });
    },

    async enterCard(cardId) {
      const found = findInstalledEntry(cardId);
      if (!found.ok) return found;
      const sel = await ensureCharacterSelected(found.ctx, found.snapshot, found.entry);
      if (!sel.ok) return sel;
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'enterCard', cardId, entry: found.entry });
      }
      return {
        ok: true,
        data: {
          cardId,
          title: found.entry.title,
          characterIndex: found.entry.characterIndex,
          switched: sel.switched,
          lastChatId: found.entry.lastChatId,
        },
      };
    },

    async startNewChat(cardId) {
      const found = findInstalledEntry(cardId);
      if (!found.ok) return found;
      const sel = await ensureCharacterSelected(found.ctx, found.snapshot, found.entry);
      if (!sel.ok) return sel;
      // 四级可靠新开存档调用链（严禁删除旧聊天）
      const created = await executeSafeNewChat(found.ctx);
      if (!created.ok) return created;
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'startNewChat', cardId, entry: found.entry, method: created.method });
      }
      return {
        ok: true,
        data: {
          cardId,
          title: found.entry.title,
          characterIndex: found.entry.characterIndex,
          createdNewChat: true,
          method: created.method,
        },
      };
    },

    async listPastChats(cardId) {
      const found = findInstalledEntry(cardId);
      if (!found.ok) return found;
      const { ctx, snapshot, entry } = found;
      const isCurrentChar = !snapshot.inGroupChat && snapshot.currentCharacterIndex === entry.characterIndex;

      let rawList = null;
      if (typeof ctx.getPastCharacterChats === 'function') {
        rawList = await ctx.getPastCharacterChats(entry.characterIndex, entry.avatar);
      } else {
        const doFetch = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
        if (!doFetch || !entry.avatar) {
          return {
            ok: false,
            code: 'HOST_API_UNAVAILABLE',
            message: '当前酒馆环境无法按需读取历史聊天列表',
          };
        }
        const headers =
          typeof ctx.getRequestHeaders === 'function'
            ? { ...ctx.getRequestHeaders(), 'Content-Type': 'application/json' }
            : { 'Content-Type': 'application/json' };
        const resp = await doFetch('/api/characters/chats', {
          method: 'POST',
          headers,
          body: JSON.stringify({ avatar_url: entry.avatar }),
        });
        if (!resp || !resp.ok) {
          return {
            ok: false,
            code: 'FETCH_FAILED',
            message: `读取历史存档失败（HTTP ${resp?.status ?? 'unknown'}）`,
          };
        }
        rawList = await resp.json();
      }

      if (!rawList || typeof rawList !== 'object' || rawList.error === true) {
        return { ok: false, code: 'FETCH_FAILED', message: '酒馆未返回有效的存档列表' };
      }
      const arr = Array.isArray(rawList) ? rawList : rawList && typeof rawList === 'object' ? Object.values(rawList) : [];
      const chats = arr
        .map((item) =>
          normalizeChatEntry(item, {
            currentChatId: snapshot.currentChatId || entry.lastChatId || '',
            isCurrentChar,
          }),
        )
        .filter(Boolean)
        .sort((a, b) => {
          if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
          return b.sortTs - a.sortTs;
        });

      return {
        ok: true,
        data: {
          cardId: entry.cardId,
          title: entry.title,
          characterIndex: entry.characterIndex,
          avatar: entry.avatar,
          chats,
        },
      };
    },

    // 酒馆的删除接口无返回值，必须回读文件列表。绝不切卡或复用新开存档的逻辑。
    async deleteChat({ cardId, chatId, avatar, alias = '', messageCount, sortTs } = {}) {
      const stale = { ok: false, code: 'STALE_CHAT', message: '角色卡或存档已变化，请刷新列表后再试' };
      const first = findInstalledEntry(cardId);
      if (!first.ok) return first;
      if (!avatar || first.entry.avatar !== avatar || typeof chatId !== 'string' ||
          !chatId || chatId !== chatId.trim() || /[\\/\x00-\x1f]/.test(chatId) || /^\.{1,2}$/.test(chatId)) return stale;
      const { snapshot, entry } = first;
      const lock = JSON.stringify([avatar, chatId]);
      if (deleting.has(lock)) return { ok: false, code: 'BUSY', message: '该存档正在删除中' };
      const changed = () => {
        const live = findInstalledEntry(cardId);
        if (!live.ok || live.entry.avatar !== avatar || live.entry.characterIndex !== entry.characterIndex ||
            live.snapshot.currentCharacterIndex !== snapshot.currentCharacterIndex ||
            live.snapshot.currentChatId !== snapshot.currentChatId || live.snapshot.inGroupChat !== snapshot.inGroupChat) return stale;
        if (live.entry.isActive && (!live.snapshot.currentChatId || live.snapshot.currentChatId === chatId ||
            live.ctx.characters[entry.characterIndex]?.chat === chatId)) {
          return { ok: false, code: 'CURRENT_CHAT', message: '请先切换到另一份存档，再删除当前档' };
        }
        return null;
      };
      const blocked = changed();
      if (blocked) return blocked;
      deleting.add(lock);
      let attempted = false;
      try {
        const host = typeof first.ctx.deleteCharacterChatByName === 'function' ? first.ctx : await loadHostScript();
        if (typeof host?.deleteCharacterChatByName !== 'function') {
          return { ok: false, code: 'HOST_API_UNAVAILABLE', message: '此酒馆版本不支持安全删除，请使用酒馆的聊天管理' };
        }
        const before = await this.listPastChats(cardId);
        if (!before.ok) return before;
        const matches = before.data.chats.filter(c => c.chatId === chatId);
        const row = matches[0];
        if (before.data.avatar !== avatar || matches.length !== 1 || row.isCurrent ||
            row.fileName !== chatId + '.jsonl' || row.messageCount !== messageCount || row.sortTs !== sortTs) return stale;
        const invalid = changed();
        if (invalid) return invalid;
        const label = alias && alias !== chatId ? '别名「' + alias + '」\n' : '';
        const message = '删除「' + entry.characterName + '」的酒馆存档？\n' + label +
          '原存档名「' + chatId + '」\n\n整段聊天将永久删除，无法撤销。角色卡、其他存档和插件独立资料保留。';
        if (await confirmDelete(message) !== true) return { ok: false, code: 'CANCELLED', message: '已取消删除' };
        const conflict = changed();
        if (conflict) return conflict;
        attempted = true;
        const result = await host.deleteCharacterChatByName(entry.characterIndex, chatId);
        const after = await this.listPastChats(cardId);
        if (result !== false && after.ok && after.data.avatar === avatar && !after.data.chats.some(c => c.chatId === chatId)) {
          return { ok: true, data: { ...after.data, chatId } };
        }
      } catch {
        if (!attempted) return { ok: false, code: 'DELETE_UNAVAILABLE', message: '无法核对存档或加载酒馆删除接口，未执行删除' };
      } finally {
        deleting.delete(lock);
      }
      return { ok: false, code: 'DELETE_UNVERIFIED', message: '未能确认删除结果，请刷新列表核对' };
    },

    async openChat(cardId, chatId) {
      const cleanChatId = stripJsonlExt(chatId);
      if (!cleanChatId) {
        return { ok: false, code: 'BAD_CODE', message: '缺少目标历史存档名称' };
      }
      const found = findInstalledEntry(cardId);
      if (!found.ok) return found;
      const openFn = resolveOpenChatFn(found.ctx);
      if (!openFn) {
        return { ok: false, code: 'HOST_API_UNAVAILABLE', message: '当前酒馆上下文未暴露 openCharacterChat 接口' };
      }
      const sel = await ensureCharacterSelected(found.ctx, found.snapshot, found.entry);
      if (!sel.ok) return sel;
      await openFn(cleanChatId);
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'openChat', cardId, chatId: cleanChatId, entry: found.entry });
      }
      return {
        ok: true,
        data: {
          cardId,
          title: found.entry.title,
          chatId: cleanChatId,
          switchedCharacter: sel.switched,
        },
      };
    },
  };
}
