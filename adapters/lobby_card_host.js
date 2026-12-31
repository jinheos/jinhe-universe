function containsPatch(value, expected) {
  if (!expected || typeof expected !== 'object') return value === expected;
  if (!value || typeof value !== 'object' || Array.isArray(expected)!==Array.isArray(value)) return false;
  if (Array.isArray(value) && value.length!==expected.length) return false;
  return Object.keys(expected).every(k=>Object.hasOwn(value,k) && containsPatch(value[k], expected[k]));
}

/**
 * 金河宇宙 OS 7.5 · 角色卡中枢宿主桥接器（按需懒加载，严格 CSRF）
 *
 * 职责：
 * 1. 全量读取 SillyTavern 角色列表与全库世界书名，按需缓存世界书蓝灯/总 Token 统计；
 * 2. 支持金河卡与所有第三方角色卡的历史存档读取、切换、安全删除与聊天记录提取（供导出小说稿）；
 * 3. 指定备用开场白开新局（选卡 -> 安全新开局 -> 定位第 0 楼指定 swipe_id）；
 * 4. 角色字段写回、另存中文副本（不覆盖原英卡）、本地多文件与 URL 导入、原卡导出、原生世界书跳转与安全删卡。
 */

import { estimateTokens } from '../core/lobby_card_manager.js';
import { normalizeChatEntry, stripJsonlExt } from '../core/launcher.js';

function getAuthHeaders(stCtx, extra = {}, { omitContentType = false } = {}) {
  const base = typeof stCtx?.getRequestHeaders === 'function'
    ? (omitContentType ? stCtx.getRequestHeaders({ omitContentType: true }) : stCtx.getRequestHeaders())
    : {};
  const merged = { ...base, ...extra };
  if (omitContentType) {
    for (const k of Object.keys(merged)) {
      if (k.toLowerCase() === 'content-type') delete merged[k];
    }
  }
  return merged;
}

function getAllWorldbookNamesFromHost(stCtx) {
  const set = new Set();
  const candidates = [stCtx?.worldNames, globalThis.world_names];
  for (const list of candidates) {
    if (Array.isArray(list)) {
      for (const n of list) {
        const s = String(n || '').trim();
        if (s) set.add(s);
      }
    }
  }
  const doc = typeof globalThis.document !== 'undefined' ? globalThis.document : null;
  if (doc && typeof doc.querySelectorAll === 'function') {
    const opts = doc.querySelectorAll('#world_editor_select option, #world_info option');
    opts.forEach((opt) => {
      const txt = String(opt.textContent || opt.value || '').trim();
      if (txt && txt !== '--- None ---' && !/^请选择/.test(txt)) set.add(txt);
    });
  }
  return Array.from(set);
}

export function createLobbyCardHost({
  getSTContext = () => null,
  worldLauncher = null,
  completeSubModel = null,
  getInputLimits = null,
  fetchImpl = null,
  documentImpl = null,
} = {}) {
  const wbStatsCache = new Map();

  function doFetch(url, options = {}) {
    const fn = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
    if (!fn) return Promise.reject(new Error('FETCH_UNAVAILABLE'));
    return fn(url, options);
  }

  function getDoc() {
    return documentImpl || (typeof globalThis.document !== 'undefined' ? globalThis.document : null);
  }

  async function refreshHostCharacters(stCtx) {
    try {
      if (typeof stCtx?.getCharacters === 'function') {
        await stCtx.getCharacters();
        return true;
      }
      if (typeof globalThis.getCharacters === 'function') {
        await globalThis.getCharacters();
        return true;
      }
    } catch {
      // ignore refresh failure
    }
    return false;
  }

  function resolveCharByIndex(stCtx, characterIndex) {
    const idxNum = Number(characterIndex);
    if (!stCtx || !Array.isArray(stCtx.characters) || !Number.isInteger(idxNum) || idxNum < 0 || idxNum >= stCtx.characters.length) {
      return null;
    }
    return { idxNum, idxStr: String(idxNum), charObj: stCtx.characters[idxNum] };
  }

  return {
    getSnapshot() {
      const stCtx = getSTContext();
      const inSillyTavern = Boolean(stCtx && Array.isArray(stCtx.characters));
      const launcherSnap = worldLauncher?.listCards?.() || { entries: [] };
      const activeIdx =
        inSillyTavern && !stCtx.groupId && stCtx.characterId !== undefined && stCtx.characterId !== null
          ? String(stCtx.characterId)
          : null;
      const worldbookNames = inSillyTavern ? getAllWorldbookNamesFromHost(stCtx) : [];
      const wbStatsObj = {};
      for (const [k, v] of wbStatsCache.entries()) wbStatsObj[k] = v;
      return {
        inSillyTavern,
        inGroupChat: Boolean(stCtx?.groupId),
        currentCharacterIndex: activeIdx,
        currentChatId: typeof stCtx?.getCurrentChatId === 'function' ? stripJsonlExt(stCtx.getCurrentChatId()) : '',
        stCharacters: inSillyTavern ? stCtx.characters : [],
        jinheEntries: launcherSnap.entries || [],
        worldbookNames,
        worldbookStatsMap: wbStatsObj,
      };
    },

    async fetchWorldbookStats(bookNames = [], { force = false } = {}) {
      const stCtx = getSTContext();
      const names = Array.from(new Set((Array.isArray(bookNames) ? bookNames : []).map((x) => String(x || '').trim()).filter(Boolean)));
      const out = {};
      const toFetch = [];
      for (const n of names) {
        if (!force && wbStatsCache.has(n)) out[n] = wbStatsCache.get(n);
        else toFetch.push(n);
      }
      if (!stCtx || toFetch.length === 0) return { ok: true, stats: out };

      for (const name of toFetch.slice(0, 24)) {
        try {
          const resp = await doFetch('/api/worldinfo/get', {
            method: 'POST',
            headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ name }),
          });
          if (!resp?.ok) continue;
          const data = await resp.json();
          const entriesObj = data?.entries && typeof data.entries === 'object' ? Object.values(data.entries) : [];
          let totalTok = 0;
          let blueTok = 0;
          for (const e of entriesObj) {
            if (!e || e.disable === true) continue;
            const t = estimateTokens(e.content || '');
            totalTok += t;
            if (e.constant === true) blueTok += t;
          }
          const stat = { name, entries: entriesObj.length, tokens: totalTok, blueTokens: blueTok };
          wbStatsCache.set(name, stat);
          out[name] = stat;
        } catch {
          // ignore individual worldbook fetch failure
        }
      }
      return { ok: true, stats: out };
    },

    async listCharacterPastChats({ characterIndex, avatar = '' } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      if (!resolved) return { ok: false, error: '未找到指定角色卡' };
      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      if (!targetAvatar) return { ok: false, error: '角色卡缺少文件名信息' };

      const isCurrentChar = !stCtx.groupId && String(stCtx.characterId) === resolved.idxStr;
      const currentChatId = typeof stCtx.getCurrentChatId === 'function' ? stripJsonlExt(stCtx.getCurrentChatId()) : '';

      let rawList = null;
      try {
        if (typeof stCtx.getPastCharacterChats === 'function') {
          rawList = await stCtx.getPastCharacterChats(resolved.idxStr, targetAvatar);
        } else {
          const resp = await doFetch('/api/characters/chats', {
            method: 'POST',
            headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ avatar_url: targetAvatar }),
          });
          if (!resp?.ok) return { ok: false, error: `读取存档失败（HTTP ${resp?.status || 'unknown'}）` };
          rawList = await resp.json();
        }
      } catch (err) {
        return { ok: false, error: err?.message || '读取历史存档失败' };
      }

      const arr = Array.isArray(rawList) ? rawList : rawList && typeof rawList === 'object' ? Object.values(rawList) : [];
      const chats = arr
        .map((item) => normalizeChatEntry(item, { currentChatId, isCurrentChar }))
        .filter(Boolean)
        .sort((a, b) => (a.isCurrent !== b.isCurrent ? (a.isCurrent ? -1 : 1) : b.sortTs - a.sortTs));

      return { ok: true, avatar: targetAvatar, characterIndex: resolved.idxStr, chats };
    },

    async openCharacterChat({ characterIndex, chatId } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      const cleanId = stripJsonlExt(chatId);
      if (!resolved || !cleanId) return { ok: false, error: '缺少角色卡或目标存档名' };
      const entered = await worldLauncher?.enterCharacterByIndex?.(resolved.idxStr);
      if (entered && !entered.ok) return { ok: false, error: entered.message || '切卡失败' };
      const openFn = typeof stCtx.openCharacterChat === 'function' ? stCtx.openCharacterChat : globalThis.openCharacterChat;
      if (typeof openFn !== 'function') return { ok: false, error: '当前酒馆未暴露 openCharacterChat 接口' };
      await openFn(cleanId);
      return { ok: true, characterIndex: resolved.idxStr, chatId: cleanId };
    },

    async deleteCharacterChat({ characterIndex, chatId, avatar = '' } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      const cleanId = stripJsonlExt(chatId);
      if (!resolved || !cleanId) return { ok: false, error: '缺少角色卡或存档名' };
      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      const isCurrentChar = !stCtx.groupId && String(stCtx.characterId) === resolved.idxStr;
      const curChatId = typeof stCtx.getCurrentChatId === 'function' ? stripJsonlExt(stCtx.getCurrentChatId()) : '';
      if (isCurrentChar && curChatId === cleanId) {
        return { ok: false, error: '无法删除当前正在使用的存档，请先切到其他存档' };
      }
      try {
        const resp = await doFetch('/api/chats/delete', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            chatfile: cleanId.endsWith('.jsonl') ? cleanId : `${cleanId}.jsonl`,
            avatar_url: targetAvatar,
          }),
        });
        if (!resp?.ok) return { ok: false, error: `删除存档失败（HTTP ${resp?.status || 'unknown'}）` };
        return { ok: true, chatId: cleanId };
      } catch (err) {
        return { ok: false, error: err?.message || '删除存档请求失败' };
      }
    },

    async loadChatMessages({ characterIndex, avatar = '', chatId } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      const cleanId = stripJsonlExt(chatId);
      if (!resolved || !cleanId) return { ok: false, error: '缺少目标存档参数' };
      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      const isCurrentChar = !stCtx.groupId && String(stCtx.characterId) === resolved.idxStr;
      const curChatId = typeof stCtx.getCurrentChatId === 'function' ? stripJsonlExt(stCtx.getCurrentChatId()) : '';
      if (isCurrentChar && curChatId === cleanId && Array.isArray(stCtx.chat)) {
        return { ok: true, messages: stCtx.chat };
      }
      try {
        const resp = await doFetch('/api/chats/get', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            ch_name: resolved.charObj.name || '',
            file_name: cleanId,
            avatar_url: targetAvatar,
          }),
        });
        if (!resp?.ok) return { ok: false, error: `读取存档内容失败（HTTP ${resp?.status || 'unknown'}）` };
        const data = await resp.json();
        const messages = Array.isArray(data) ? data.filter((x) => x && typeof x === 'object' && ('mes' in x || 'content' in x)) : [];
        return { ok: true, messages };
      } catch (err) {
        return { ok: false, error: err?.message || '读取存档正文失败' };
      }
    },

    async startCardWithGreeting({ characterIndex, cardId = null, greetingIndex = 0 } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      if (!resolved) return { ok: false, error: '未找到指定角色卡' };

      if (cardId && typeof worldLauncher?.startNewChat === 'function') {
        const res = await worldLauncher.startNewChat(cardId, { characterIndex: resolved.idxStr });
        if (!res?.ok) return { ok: false, error: res?.message || '开新局失败' };
      } else {
        const entered = await worldLauncher?.enterCharacterByIndex?.(resolved.idxStr);
        if (entered && !entered.ok) return { ok: false, error: entered.message || '切卡失败' };
        if (typeof stCtx.executeSlashCommandsWithOptions === 'function') {
          await stCtx.executeSlashCommandsWithOptions('/newchat', { handleParserErrors: false, handleExecutionErrors: false });
        } else if (typeof stCtx.doNewChat === 'function') {
          await stCtx.doNewChat({ deleteCurrentChat: false });
        } else if (typeof globalThis.doNewChat === 'function') {
          await globalThis.doNewChat({ deleteCurrentChat: false });
        }
      }

      const targetGIdx = Math.max(0, Math.trunc(Number(greetingIndex || 0)) || 0);
      if (targetGIdx > 0) {
        // 尽量将第 0 楼切换到目标备用开场白
        try {
          if (typeof stCtx.executeSlashCommandsWithOptions === 'function') {
            await stCtx.executeSlashCommandsWithOptions(`/swipes-go ${targetGIdx + 1}`, {
              handleParserErrors: false,
              handleExecutionErrors: false,
            });
          } else if (Array.isArray(stCtx.chat) && stCtx.chat[0]) {
            const first = stCtx.chat[0];
            if (Array.isArray(first.swipes) && first.swipes[targetGIdx]) {
              first.swipe_id = targetGIdx;
              first.mes = first.swipes[targetGIdx];
              if (typeof stCtx.saveChat === 'function') await stCtx.saveChat();
            }
          }
        } catch {
          // 若酒馆版本不支持 /swipes-go 则保留默认开场白，不中断进入
        }
      }

      return { ok: true, characterIndex: resolved.idxStr, greetingIndex: targetGIdx };
    },

    async updateCharacterFields({ characterIndex, avatar = '', patch = {} } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      if (!resolved) return { ok: false, error: '未找到指定角色卡' };
      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      if (!targetAvatar) return { ok: false, error: '角色卡缺少文件名，无法写回' };

      const dataPatch = {};
      const topPatch = {};
      for (const key of ['name', 'description', 'personality', 'scenario', 'first_mes', 'mes_example', 'creator_notes', 'creator', 'character_version']) {
        if (patch[key] !== undefined) {
          dataPatch[key] = patch[key];
          topPatch[key] = patch[key];
        }
      }
      if (patch.character_book) dataPatch.character_book = patch.character_book;
      if (Array.isArray(patch.alternate_greetings)) {
        dataPatch.alternate_greetings = patch.alternate_greetings;
      }
      if (patch.extensions && typeof patch.extensions === 'object') {
        dataPatch.extensions = patch.extensions;
      }

      const body = { avatar: targetAvatar, ...topPatch, data: dataPatch };
      try {
        const resp = await doFetch('/api/characters/merge-attributes', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify(body),
        });
        if (!resp?.ok) return { ok: false, error: `写回角色卡失败（HTTP ${resp?.status || 'unknown'}）` };
        // 同步内存对象，保证大厅立刻可见最新内容
        const target = resolved.charObj;
        Object.assign(target, topPatch);
        if (!target.data || typeof target.data !== 'object') target.data = {};
        const prevExtensions = target.data.extensions && typeof target.data.extensions === 'object' ? target.data.extensions : null;
        Object.assign(target.data, dataPatch);
        if (dataPatch.extensions && typeof dataPatch.extensions === 'object') {
          target.data.extensions = { ...(prevExtensions || {}), ...dataPatch.extensions };
        }
        return { ok: true, avatar: targetAvatar };
      } catch (err) {
        return { ok: false, error: err?.message || '写回角色卡网络错误' };
      }
    },

    async duplicateCharacterWithPatch({ characterIndex, avatar = '', newName = '', patch = {} } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      if (!resolved) return { ok: false, error: '未找到源角色卡' };
      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      const existing = new Set(stCtx.characters.map(c => c?.avatar));
      if (!targetAvatar || targetAvatar !== resolved.charObj.avatar) return {ok:false,error:'角色已切换，请重新选择'};
      try {
        const dupResp = await doFetch('/api/characters/duplicate', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ avatar_url: targetAvatar }),
        });
        if (!dupResp?.ok) return { ok: false, error: `复制副本失败（HTTP ${dupResp?.status || 'unknown'}）` };
        const dupData = await dupResp.json().catch(() => ({}));
        await refreshHostCharacters(stCtx);
        const newAvatar = String(dupData?.path || dupData?.avatar || '').trim();
        const fail = error => ({ok:false,newAvatar,error});
        if (!newAvatar || existing.has(newAvatar)) return fail('没有取得独立的副本文件');
        const chars = getSTContext()?.characters || [];
        const matches = chars.filter(c=>c?.avatar===newAvatar);
        if (matches.length !== 1) return fail('无法唯一定位新副本');
        const expected = { ...patch, ...(newName ? {name:newName} : {}) };
        if (Object.keys(expected).length) {
          const saved = await this.updateCharacterFields({ characterIndex:String(chars.indexOf(matches[0])), avatar:newAvatar, patch:expected });
          if (!saved?.ok) return fail(saved?.error || '副本写入失败');
          const check = await doFetch('/api/characters/get', {
            method:'POST',headers:getAuthHeaders(stCtx,{'Content-Type':'application/json'}),body:JSON.stringify({avatar_url:newAvatar}),
          });
          const actual = check?.ok && await check.json();
          if (!actual || actual.avatar !== newAvatar || !containsPatch(actual.data || actual,expected)) return fail('副本读回校验失败');
        }
        return { ok: true, newAvatar };
      } catch (err) {
        return { ok: false, error: err?.message || '创建中文副本失败' };
      }
    },

    async deleteCharacterCard({ characterIndex, avatar = '', deleteChats = false } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      if (!resolved) return { ok: false, error: '未找到要删除的角色卡' };
      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      try {
        const resp = await doFetch('/api/characters/delete', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ avatar_url: targetAvatar, delete_chats: Boolean(deleteChats) }),
        });
        if (!resp?.ok) return { ok: false, error: `删除角色卡失败（HTTP ${resp?.status || 'unknown'}）` };
        await refreshHostCharacters(stCtx);
        return { ok: true, avatar: targetAvatar };
      } catch (err) {
        return { ok: false, error: err?.message || '删除角色卡请求失败' };
      }
    },

    async importCharacterFiles(fileList) {
      const stCtx = getSTContext();
      const files = Array.from(fileList || []).filter(Boolean);
      if (files.length === 0) return { ok: false, error: '未选择任何卡片文件' };
      let imported = 0;
      const importedAvatars = [];
      const errors = [];
      for (const file of files) {
        try {
          const form = new FormData();
          form.append('avatar', file);
          const lower = String(file.name || '').toLowerCase();
          const extMatch = lower.match(/\.([a-z0-9]+)$/);
          const ext = extMatch ? extMatch[1] : 'png';
          const fileType = ['json', 'png', 'charx', 'yaml', 'yml', 'byaf'].includes(ext) ? ext : 'png';
          form.append('file_type', fileType);
          form.append('user_name', String(stCtx?.name1 || globalThis.name1 || 'User'));
          const resp = await doFetch('/api/characters/import', {
            method: 'POST',
            headers: getAuthHeaders(stCtx, {}, { omitContentType: true }),
            body: form,
            cache: 'no-cache',
          });
          if (!resp?.ok) {
            const errTxt = await resp?.text?.().catch(() => '');
            errors.push(`${file.name}: HTTP ${resp?.status || 'err'}${errTxt ? ` (${errTxt.slice(0, 80)})` : ''}`);
            continue;
          }
          const data = await resp.json().catch(() => ({}));
          if (data?.error) {
            errors.push(`${file.name}: ${typeof data.error === 'string' ? data.error : '酒馆解析该角色卡失败'}`);
            continue;
          }
          imported += 1;
          if (data?.file_name) {
            const avName = String(data.file_name).endsWith('.png') ? String(data.file_name) : `${data.file_name}.png`;
            importedAvatars.push(avName);
          }
        } catch (err) {
          errors.push(`${file.name}: ${err?.message || 'err'}`);
        }
      }
      if (imported > 0) {
        await refreshHostCharacters(stCtx);
        // 兜底：若酒馆 getCharacters 延迟或因列表过大未立即写入新卡，逐张补拉 /api/characters/get 写入内存列表
        const liveCtx = getSTContext();
        if (liveCtx && Array.isArray(liveCtx.characters)) {
          for (const av of importedAvatars) {
            if (!liveCtx.characters.some((c) => c && c.avatar === av)) {
              try {
                const oneResp = await doFetch('/api/characters/get', {
                  method: 'POST',
                  headers: getAuthHeaders(liveCtx, { 'Content-Type': 'application/json' }),
                  body: JSON.stringify({ avatar_url: av }),
                });
                if (oneResp?.ok) {
                  const oneData = await oneResp.json().catch(() => null);
                  if (oneData && typeof oneData === 'object') {
                    if (!oneData.avatar) oneData.avatar = av;
                    if (!oneData.date_added) oneData.date_added = Date.now();
                    liveCtx.characters.push(oneData);
                  }
                }
              } catch {
                // ignore single fetch fallback error
              }
            }
          }
        }
      }
      return { ok: imported > 0, imported, importedAvatars, total: files.length, errors };
    },

    async importCharacterFromUrl(url) {
      const stCtx = getSTContext();
      const cleanUrl = String(url || '').trim();
      if (!cleanUrl) return { ok: false, error: '请输入合法的 http/https 链接或角色卡 UUID' };
      const isHttp = /^https?:\/\//i.test(cleanUrl);
      const endpoint = isHttp ? '/api/content/importURL' : '/api/content/importUUID';
      try {
        const resp = await doFetch(endpoint, {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ url: cleanUrl }),
        });
        if (!resp?.ok) return { ok: false, error: `远程获取失败（HTTP ${resp?.status || 'unknown'}，请确认域名在酒馆白名单内）` };
        if (typeof resp.blob !== 'function') {
          await refreshHostCharacters(stCtx);
          return { ok: true, url: cleanUrl };
        }
        const blob = await resp.blob();
        if (!blob || blob.size === 0) return { ok: false, error: '远程链接返回内容为空，未找到有效角色卡' };
        const contentType = String(resp.headers?.get?.('Content-Type') || blob.type || '').toLowerCase();
        const customType = String(resp.headers?.get?.('X-Custom-Content-Type') || 'character').toLowerCase();
        const disp = String(resp.headers?.get?.('Content-Disposition') || '');
        let fileName = '';
        const fnStar = disp.match(/filename\*=(?:UTF-8''|utf-8'')([^;\n]+)/i);
        const fnPlain = disp.match(/filename="?([^";\n]+)"?/i);
        const rawFn = (fnStar && fnStar[1]) || (fnPlain && fnPlain[1]) || '';
        if (rawFn) {
          try { fileName = decodeURIComponent(rawFn.trim()); } catch { fileName = rawFn.trim(); }
        }
        if (!fileName) {
          fileName = contentType.includes('json') ? 'imported_card.json' : 'imported_card.png';
        }
        const file = new File([blob], fileName, { type: blob.type || contentType || 'application/octet-stream' });

        if (customType === 'lorebook') {
          const form = new FormData();
          form.append('avatar', file);
          const wiResp = await doFetch('/api/worldinfo/import', {
            method: 'POST',
            headers: getAuthHeaders(stCtx, {}, { omitContentType: true }),
            body: form,
            cache: 'no-cache',
          });
          if (!wiResp?.ok) return { ok: false, error: `世界书入库失败（HTTP ${wiResp?.status || 'unknown'}）` };
          return { ok: true, url: cleanUrl, kind: 'lorebook', fileName };
        }

        const impRes = await this.importCharacterFiles([file]);
        if (!impRes.ok) {
          return { ok: false, error: (impRes.errors && impRes.errors[0]) || impRes.error || '角色卡写入酒馆失败' };
        }
        return { ok: true, url: cleanUrl, kind: 'character', fileName };
      } catch (err) {
        return { ok: false, error: err?.message || 'URL 导入请求失败' };
      }
    },

    exportCharacterCard({ characterIndex, avatar = '', format = 'png' } = {}) {
      const stCtx = getSTContext();
      const resolved = resolveCharByIndex(stCtx, characterIndex);
      if (!resolved) return { ok: false, error: '未找到角色卡' };
      const doc = getDoc();
      if (!doc || typeof doc.createElement !== 'function') return { ok: false, error: '无浏览器下载环境' };

      const targetAvatar = String(avatar || resolved.charObj.avatar || '').trim();
      const safeName = String(resolved.charObj.name || targetAvatar || 'character').replace(/[\\/:*?"<>|]/g, '_');

      if (format === 'json') {
        const payload = JSON.stringify(resolved.charObj, null, 2);
        const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = `${safeName}.json`;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        return { ok: true, format: 'json', fileName: `${safeName}.json` };
      }

      if (!targetAvatar) return { ok: false, error: '缺少原卡 PNG 文件名' };
      const a = doc.createElement('a');
      a.href = `/characters/${encodeURIComponent(targetAvatar)}`;
      a.download = targetAvatar.endsWith('.png') ? targetAvatar : `${safeName}.png`;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, format: 'png', fileName: a.download };
    },

    openNativeWorldbookEditor(bookName, { onExitImmersive = null } = {}) {
      const name = String(bookName || '').trim();
      if (!name) return { ok: false, error: '缺少世界书名称' };
      if (typeof onExitImmersive === 'function') onExitImmersive();
      const doc = getDoc();
      if (!doc) return { ok: false, error: '无浏览器 DOM 环境' };
      const openBtn = doc.getElementById?.('WIDrawerIcon') || doc.querySelector?.('#wi-settings-button .drawer-icon');
      if (openBtn && typeof openBtn.click === 'function') openBtn.click();
      const sel = doc.getElementById?.('world_editor_select');
      if (sel && sel.options) {
        for (let i = 0; i < sel.options.length; i++) {
          const opt = sel.options[i];
          if (String(opt.textContent || '').trim() === name || String(opt.value || '').trim() === name) {
            sel.selectedIndex = i;
            sel.dispatchEvent?.(new Event('change', { bubbles: true }));
            return { ok: true, bookName: name };
          }
        }
      }
      return { ok: true, bookName: name, note: '已切回原生酒馆世界书抽屉，请在下拉框选择对应世界书' };
    },

    async loadWorldbook({ bookName = '', characterIndex = null, avatar = '' } = {}) {
      const stCtx = getSTContext();
      const name = String(bookName || '').trim();
      const resolved = characterIndex !== null && characterIndex !== undefined ? resolveCharByIndex(stCtx, characterIndex) : null;
      const charBook = resolved?.charObj?.data?.character_book || resolved?.charObj?.character_book || null;

      if (name) {
        try {
          const resp = await doFetch('/api/worldinfo/get', {
            method: 'POST',
            headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ name }),
          });
          if (resp?.ok) {
            const rawData = await resp.json().catch(() => null);
            if (rawData && typeof rawData === 'object' && rawData.entries && typeof rawData.entries === 'object') {
              const list = Array.isArray(rawData.entries) ? rawData.entries : Object.values(rawData.entries);
              return { ok: true, source: 'standalone', bookName: name, rawData, entries: list.filter((e) => e && typeof e === 'object') };
            }
          }
        } catch {
          // fallback to embedded character_book below
        }
      }

      if (charBook && typeof charBook === 'object') {
        const rawEntries = charBook.entries;
        const list = Array.isArray(rawEntries)
          ? rawEntries
          : rawEntries && typeof rawEntries === 'object'
            ? Object.values(rawEntries)
            : [];
        return {
          ok: true,
          source: 'embedded',
          bookName: name || String(charBook.name || resolved?.charObj?.name || '内嵌世界书'),
          rawData: charBook,
          entries: list.filter((e) => e && typeof e === 'object'),
          characterIndex: resolved?.idxStr || null,
          avatar: avatar || resolved?.charObj?.avatar || '',
        };
      }

      return { ok: false, error: name ? `未在酒馆中读取到世界书「${name}」` : '该角色卡未绑定独立或内嵌世界书' };
    },

    async saveWorldbook({ bookName = '', source = 'standalone', rawData = null, entries = [], characterIndex = null, avatar = '' } = {}) {
      const stCtx = getSTContext();
      const name = String(bookName || '').trim();
      const cleanList = Array.isArray(entries) ? entries : [];

      if (source === 'embedded') {
        const nextBook = {
          ...(rawData && typeof rawData === 'object' ? rawData : { name: name || '内嵌世界书' }),
          name: name || rawData?.name || '内嵌世界书',
          entries: cleanList.map((e, idx) => ({
            ...e,
            id: e.id ?? e.uid ?? idx,
            uid: e.uid ?? e.id ?? idx,
            enabled: e.disable ? false : (e.enabled !== false),
            disable: Boolean(e.disable),
            keys: Array.isArray(e.key) ? e.key : (Array.isArray(e.keys) ? e.keys : []),
            key: Array.isArray(e.key) ? e.key : (Array.isArray(e.keys) ? e.keys : []),
            secondary_keys: Array.isArray(e.keysecondary) ? e.keysecondary : (Array.isArray(e.secondary_keys) ? e.secondary_keys : []),
            keysecondary: Array.isArray(e.keysecondary) ? e.keysecondary : (Array.isArray(e.secondary_keys) ? e.secondary_keys : []),
          })),
        };
        const r = await this.updateCharacterFields({
          characterIndex,
          avatar,
          patch: { character_book: nextBook },
        });
        if (!r?.ok) return r || { ok: false, error: '保存内嵌世界书失败' };
        if (name) wbStatsCache.delete(name);
        return { ok: true, source: 'embedded', bookName: nextBook.name, count: cleanList.length };
      }

      if (!name) return { ok: false, error: '缺少世界书名称，无法保存' };
      const entriesObj = {};
      cleanList.forEach((e, idx) => {
        const uidVal = Number.isInteger(Number(e.uid)) ? Number(e.uid) : idx;
        entriesObj[String(uidVal)] = {
          ...e,
          uid: uidVal,
          key: Array.isArray(e.key) ? e.key : [],
          keysecondary: Array.isArray(e.keysecondary) ? e.keysecondary : [],
          comment: String(e.comment || ''),
          content: String(e.content || ''),
          constant: Boolean(e.constant),
          disable: Boolean(e.disable),
          order: Number.isFinite(Number(e.order)) ? Number(e.order) : 100,
          depth: Number.isFinite(Number(e.depth)) ? Number(e.depth) : 4,
          position: Number.isFinite(Number(e.position)) ? Number(e.position) : 0,
        };
      });
      const payloadData = {
        ...(rawData && typeof rawData === 'object' ? rawData : {}),
        entries: entriesObj,
      };
      try {
        const resp = await doFetch('/api/worldinfo/edit', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ name, data: payloadData }),
        });
        if (!resp?.ok) return { ok: false, error: `保存世界书失败（HTTP ${resp?.status || 'unknown'}）` };
        wbStatsCache.delete(name);
        try {
          if (typeof stCtx?.reloadWorldInfoEditor === 'function') stCtx.reloadWorldInfoEditor(name, true);
        } catch {
          // optional native editor sync
        }
        return { ok: true, source: 'standalone', bookName: name, count: cleanList.length };
      } catch (err) {
        return { ok: false, error: err?.message || '保存世界书网络错误' };
      }
    },

    async deleteOrphanWorldbook(bookName) {
      const stCtx = getSTContext();
      const name = String(bookName || '').trim();
      if (!name) return { ok: false, error: '缺少世界书名称' };
      try {
        const resp = await doFetch('/api/worldinfo/delete', {
          method: 'POST',
          headers: getAuthHeaders(stCtx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ name }),
        });
        if (!resp?.ok) return { ok: false, error: `删除世界书失败（HTTP ${resp?.status || 'unknown'}）` };
        wbStatsCache.delete(name);
        return { ok: true, bookName: name };
      } catch (err) {
        return { ok: false, error: err?.message || '删除世界书失败' };
      }
    },

    getInputLimits,
    async completeWithAi(messages, opts = {}) {
      if (typeof completeSubModel !== 'function') {
        return { ok: false, error: '当前环境未挂载金河副模型路由，请先在金河大中枢设置中配置副模型' };
      }
      return completeSubModel(messages, opts);
    },

    async forceRefreshLibrary() {
      const stCtx = getSTContext();
      wbStatsCache.clear();
      await refreshHostCharacters(stCtx);
      return this.getSnapshot();
    },
  };
}
