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

export const LOBBY_TIER_LABELS = Object.freeze({
  recent_save: '最近档',
  installed_copy: '已装副本',
  previewable: '可预览',
  planned: '筹备',
});

function extractCharacterVersion(charObj) {
  if (!charObj || typeof charObj !== 'object') return '';
  const raw =
    charObj.data?.character_version ||
    charObj.data?.extensions?.jinhe?.version ||
    charObj.data?.extensions?.jinhe?.schemaVersion ||
    charObj.character_version ||
    '';
  return String(raw || '').trim().slice(0, 32);
}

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
      const version = extractCharacterVersion(charObj);
      const lastChatAt = toTimestamp(charObj.date_last_chat || 0);
      list.push({
        characterIndex: String(idx),
        characterName: String(charObj.name || charObj.data?.name || detected.meta?.title || detected.cardId),
        avatar: String(charObj.avatar || ''),
        version,
        copyLabel: version ? `副本 #${idx} · ${version}` : `副本 #${idx}`,
        lastChatId: stripJsonlExt(charObj.chat || ''),
        lastChatAt,
        lastChatTimeLabel: formatLastPlayedTime(lastChatAt),
        matchSource: detected.source || 'hint',
        isCurrentChar: activeCharIndex === String(idx),
      });
      matchedByCardId.set(detected.cardId, list);
    });
  }

  const parseVersionTuple = (verStr, nameStr) => {
    const src = `${String(verStr || '')} ${String(nameStr || '')}`;
    const m = src.match(/v?(\d+)\.(\d+)(?:\.(\d+))?/i);
    if (!m) return [0, 0, 0];
    return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
  };

  const compareTupleDesc = (a, b) => {
    for (let i = 0; i < 3; i++) {
      if (a[i] !== b[i]) return b[i] - a[i];
    }
    return 0;
  };

  const editionRank = (nameStr) => {
    const s = String(nameStr || '');
    if (/深度融合/.test(s)) return 45;
    if (/夜归/.test(s)) return 42;
    if (/统一经济/.test(s)) return 40;
    if (/万象工坊/.test(s)) return 35;
    if (/万象生态/.test(s)) return 30;
    if (/万象商城/.test(s)) return 25;
    if (/九号机新档/.test(s)) return 20;
    if (/正式版/.test(s)) return 15;
    if (/插件.*融合/.test(s)) return 12;
    if (/测试版/.test(s)) return 5;
    return 10;
  };

  const sortCandidates = (candidates) => {
    if (!candidates || candidates.length === 0) return [];
    return [...candidates].sort((a, b) => {
      // 1. 带正牌金河声明的卡永远优先于仅靠卡名模糊猜中的旧卡（如 精神小妹 v1.2.2）
      if (a.matchSource !== b.matchSource) return a.matchSource === 'declared' ? -1 : 1;
      // 2. 同等匹配级别下，若玩家此刻正打开某张正牌金河卡聊天，保留当前会话指向
      if (a.isCurrentChar !== b.isCurrentChar) return a.isCurrentChar ? -1 : 1;
      // 3. 否则语义版本号更高者优先（v6.1 > v6.0 > v5.5 > v1.2.2）
      const vDiff = compareTupleDesc(
        parseVersionTuple(a.version, a.characterName),
        parseVersionTuple(b.version, b.characterName),
      );
      if (vDiff !== 0) return vDiff;
      // 4. 同版本号下，最新功能发行档位优先（统一经济 > 万象工坊 > 人物联动测试版）
      const eDiff = editionRank(b.characterName) - editionRank(a.characterName);
      if (eDiff !== 0) return eDiff;
      // 5. 同版本同档位下，最近聊天时间与最新导入索引优先
      if (a.lastChatAt !== b.lastChatAt) return b.lastChatAt - a.lastChatAt;
      return Number(b.characterIndex) - Number(a.characterIndex);
    });
  };

  let installedCount = 0;
  let activeReleaseCount = 0;
  let plannedCount = 0;

  const entries = Object.values(CARD_REGISTRY).map((meta) => {
    const sortedCopies = sortCandidates(matchedByCardId.get(meta.cardId) || []);
    const primary = sortedCopies[0] || null;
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
    const lastChatId = isActive && resolvedCurrentChatId ? resolvedCurrentChatId : primary?.lastChatId || '';
    const lastChatAt = primary?.lastChatAt || 0;
    const lobbyTier = installed
      ? isActive || lastChatAt > 0 || Boolean(lastChatId)
        ? 'recent_save'
        : 'installed_copy'
      : isPlanned
        ? 'planned'
        : 'previewable';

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
      lobbyTier,
      lobbyTierLabel: LOBBY_TIER_LABELS[lobbyTier],
      characterIndex: primary?.characterIndex ?? null,
      characterName: primary?.characterName ?? null,
      avatar: primary?.avatar ?? '',
      version: primary?.version ?? '',
      lastChatId,
      lastChatAt,
      lastChatTimeLabel: formatLastPlayedTime(lastChatAt),
      matchSource: primary?.matchSource ?? null,
      matchedCount: sortedCopies.length,
      installedCopies: sortedCopies,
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
  inspectPluginOrphans = null,
  onAfterHostDelete = null,
  importScriptImpl = null,
  documentImpl = null,
  confirmDelete = (message) => globalThis.confirm?.(message) === true,
} = {}) {
  const deleting = new Set();

  /**
   * S2.1：激活/新开/切档后重查实时宿主上下文，获取实际生效的卡号、角色索引与聊天号
   */
  function readLiveActivatedIdentity(fallbackCardId, fallbackCharacterIndex = null) {
    const liveCtx = getSTContext();
    const liveSnap = scanInstalledJinheCards(liveCtx);
    const actualCharacterIndex = liveSnap.currentCharacterIndex ?? fallbackCharacterIndex;
    let actualCardId = fallbackCardId;
    if (liveCtx && Array.isArray(liveCtx.characters) && actualCharacterIndex !== null) {
      const charObj = liveCtx.characters[Number(actualCharacterIndex)];
      const detected = charObj ? detectCardId(charObj) : null;
      if (detected?.cardId) actualCardId = detected.cardId;
    }
    return {
      actualCardId,
      actualCharacterIndex,
      actualChatId: liveSnap.currentChatId || '',
    };
  }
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

  function findInstalledEntry(cardId, { characterIndex = null } = {}) {
    const ctx = getSTContext();
    const snapshot = scanInstalledJinheCards(ctx);
    if (!snapshot.inSillyTavern) {
      return { ok: false, code: 'NO_HOST', message: '当前不在 SillyTavern 宿主环境中，无法直接切换角色卡' };
    }
    const baseEntry = snapshot.entries.find((e) => e.cardId === cardId);
    if (!baseEntry) {
      return { ok: false, code: 'UNKNOWN_CARD', message: `未登记的金河卡编号：${cardId || '(空)'}` };
    }
    if (!baseEntry.installed || baseEntry.characterIndex === null) {
      return { ok: false, code: 'CARD_NOT_INSTALLED', message: `酒馆尚未导入「${baseEntry.title}」，请先导入角色卡 PNG` };
    }
    let entry = baseEntry;
    if (characterIndex !== null && characterIndex !== undefined && String(characterIndex).trim() !== '') {
      const targetIdx = String(characterIndex).trim();
      const copy = (baseEntry.installedCopies || []).find((c) => c.characterIndex === targetIdx);
      if (!copy) {
        return { ok: false, code: 'COPY_NOT_FOUND', message: `未找到「${baseEntry.title}」的指定副本 #${targetIdx}` };
      }
      entry = {
        ...baseEntry,
        characterIndex: copy.characterIndex,
        characterName: copy.characterName,
        avatar: copy.avatar,
        version: copy.version,
        isActive: copy.isCurrentChar,
        lastChatId: copy.isCurrentChar && snapshot.currentChatId ? snapshot.currentChatId : copy.lastChatId,
        lastChatAt: copy.lastChatAt,
      };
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

    async enterCard(cardId, { characterIndex = null } = {}) {
      const found = findInstalledEntry(cardId, { characterIndex });
      if (!found.ok) return found;
      const sel = await ensureCharacterSelected(found.ctx, found.snapshot, found.entry);
      if (!sel.ok) return sel;
      const liveIdentity = readLiveActivatedIdentity(cardId, found.entry.characterIndex);
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'enterCard', cardId: liveIdentity.actualCardId, entry: found.entry, liveIdentity });
      }
      return {
        ok: true,
        data: {
          cardId: liveIdentity.actualCardId,
          title: found.entry.title,
          characterIndex: liveIdentity.actualCharacterIndex,
          actualCardId: liveIdentity.actualCardId,
          actualCharacterIndex: liveIdentity.actualCharacterIndex,
          actualChatId: liveIdentity.actualChatId,
          switched: sel.switched,
          lastChatId: liveIdentity.actualChatId || found.entry.lastChatId,
        },
      };
    },

    async startNewChat(cardId, { characterIndex = null } = {}) {
      const found = findInstalledEntry(cardId, { characterIndex });
      if (!found.ok) return found;
      const sel = await ensureCharacterSelected(found.ctx, found.snapshot, found.entry);
      if (!sel.ok) return sel;
      // 四级可靠新开存档调用链（严禁删除旧聊天）
      const created = await executeSafeNewChat(found.ctx);
      if (!created.ok) return created;
      const liveIdentity = readLiveActivatedIdentity(cardId, found.entry.characterIndex);
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'startNewChat', cardId: liveIdentity.actualCardId, entry: found.entry, method: created.method, liveIdentity });
      }
      return {
        ok: true,
        data: {
          cardId: liveIdentity.actualCardId,
          title: found.entry.title,
          characterIndex: liveIdentity.actualCharacterIndex,
          actualCardId: liveIdentity.actualCardId,
          actualCharacterIndex: liveIdentity.actualCharacterIndex,
          actualChatId: liveIdentity.actualChatId,
          createdNewChat: true,
          method: created.method,
        },
      };
    },

    async listPastChats(cardId, { characterIndex = null } = {}) {
      const found = findInstalledEntry(cardId, { characterIndex });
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

    /**
     * S2.1：删档前只读影响预览（不执行任何删除或清理）
     */
    async previewDeleteChatImpact({ cardId, chatId, avatar, characterIndex = null } = {}) {
      const first = findInstalledEntry(cardId, { characterIndex });
      if (!first.ok) return first;
      const { snapshot, entry } = first;
      if (!avatar || entry.avatar !== avatar || typeof chatId !== 'string' || !chatId.trim()) {
        return { ok: false, code: 'STALE_CHAT', message: '角色卡或存档已变化，请刷新列表后再试' };
      }
      const isCurrentBlocked = Boolean(
        entry.isActive && (!snapshot.currentChatId || snapshot.currentChatId === chatId || first.ctx.characters[entry.characterIndex]?.chat === chatId)
      );
      const past = await this.listPastChats(cardId, { characterIndex: entry.characterIndex });
      if (!past.ok) return past;
      const row = past.data.chats.find((c) => c.chatId === chatId) || null;
      if (!row) {
        return { ok: false, code: 'CHAT_NOT_FOUND', message: `未找到目标存档「${chatId}」` };
      }
      let pluginOrphanSummary = null;
      if (typeof inspectPluginOrphans === 'function') {
        try {
          pluginOrphanSummary = await inspectPluginOrphans({
            cardId,
            chatId,
            avatar,
            characterIndex: entry.characterIndex,
          });
        } catch {
          pluginOrphanSummary = null;
        }
      }
      return {
        ok: true,
        data: {
          cardId,
          chatId,
          avatar,
          characterIndex: entry.characterIndex,
          characterName: entry.characterName,
          messageCount: row.messageCount,
          canDelete: !isCurrentBlocked && !row.isCurrent,
          blockedReason: isCurrentBlocked || row.isCurrent ? 'CURRENT_CHAT' : null,
          hostImpact: `将永久删除酒馆聊天文件「${row.fileName}」`,
          pluginOrphanSummary,
        },
      };
    },

    // 酒馆的删除接口无返回值，必须回读文件列表。绝不切卡或复用新开存档的逻辑；仅在宿主确认删档成功后才处理插件孤立数据。
    async deleteChat({ cardId, chatId, avatar, alias = '', messageCount, sortTs, characterIndex = null } = {}) {
      const stale = { ok: false, code: 'STALE_CHAT', message: '角色卡或存档已变化，请刷新列表后再试' };
      const first = findInstalledEntry(cardId, { characterIndex });
      if (!first.ok) return first;
      if (!avatar || first.entry.avatar !== avatar || typeof chatId !== 'string' ||
          !chatId || chatId !== chatId.trim() || /[\\/\x00-\x1f]/.test(chatId) || /^\.{1,2}$/.test(chatId)) return stale;
      const { snapshot, entry } = first;
      const lock = JSON.stringify([avatar, chatId]);
      if (deleting.has(lock)) return { ok: false, code: 'BUSY', message: '该存档正在删除中' };
      const changed = () => {
        const live = findInstalledEntry(cardId, { characterIndex: entry.characterIndex });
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
        const before = await this.listPastChats(cardId, { characterIndex: entry.characterIndex });
        if (!before.ok) return before;
        const matches = before.data.chats.filter(c => c.chatId === chatId);
        const row = matches[0];
        if (before.data.avatar !== avatar || matches.length !== 1 || row.isCurrent ||
            row.fileName !== chatId + '.jsonl' || row.messageCount !== messageCount || row.sortTs !== sortTs) return stale;
        const invalid = changed();
        if (invalid) return invalid;
        let orphanNote = '';
        if (typeof inspectPluginOrphans === 'function') {
          try {
            const orphanInfo = await inspectPluginOrphans({ cardId, chatId, avatar, characterIndex: entry.characterIndex });
            if (orphanInfo && Number(orphanInfo.totalRecords) > 0) {
              orphanNote = `\n宿主删除成功后，将同步清理插件内 ${orphanInfo.totalRecords} 条该档孤立记录。`;
            }
          } catch { /* ignore preview error */ }
        }
        const label = alias && alias !== chatId ? '别名「' + alias + '」\n' : '';
        const message = '删除「' + entry.characterName + '」的酒馆存档？\n' + label +
          '原存档名「' + chatId + '」\n\n整段聊天将永久删除，无法撤销。角色卡、其他存档保留。' + orphanNote;
        if (await confirmDelete(message) !== true) return { ok: false, code: 'CANCELLED', message: '已取消删除' };
        const conflict = changed();
        if (conflict) return conflict;
        attempted = true;
        const result = await host.deleteCharacterChatByName(entry.characterIndex, chatId);
        const after = await this.listPastChats(cardId, { characterIndex: entry.characterIndex });
        if (result !== false && after.ok && after.data.avatar === avatar && !after.data.chats.some(c => c.chatId === chatId)) {
          let orphanCleanup = null;
          if (typeof onAfterHostDelete === 'function') {
            try {
              orphanCleanup = await onAfterHostDelete({
                cardId,
                chatId,
                avatar,
                characterIndex: entry.characterIndex,
              });
            } catch {
              orphanCleanup = { ok: false, reason: 'CLEANUP_ERROR' };
            }
          }
          return { ok: true, data: { ...after.data, chatId, orphanCleanup } };
        }
      } catch {
        if (!attempted) return { ok: false, code: 'DELETE_UNAVAILABLE', message: '无法核对存档或加载酒馆删除接口，未执行删除' };
      } finally {
        deleting.delete(lock);
      }
      return { ok: false, code: 'DELETE_UNVERIFIED', message: '未能确认删除结果，请刷新列表核对（插件数据未移除）' };
    },

    async openChat(cardId, chatId, { characterIndex = null } = {}) {
      const cleanChatId = stripJsonlExt(chatId);
      if (!cleanChatId) {
        return { ok: false, code: 'BAD_CODE', message: '缺少目标历史存档名称' };
      }
      const found = findInstalledEntry(cardId, { characterIndex });
      if (!found.ok) return found;
      const openFn = resolveOpenChatFn(found.ctx);
      if (!openFn) {
        return { ok: false, code: 'HOST_API_UNAVAILABLE', message: '当前酒馆上下文未暴露 openCharacterChat 接口' };
      }
      const sel = await ensureCharacterSelected(found.ctx, found.snapshot, found.entry);
      if (!sel.ok) return sel;
      await openFn(cleanChatId);
      const liveIdentity = readLiveActivatedIdentity(cardId, found.entry.characterIndex);
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'openChat', cardId: liveIdentity.actualCardId, chatId: liveIdentity.actualChatId || cleanChatId, entry: found.entry, liveIdentity });
      }
      return {
        ok: true,
        data: {
          cardId: liveIdentity.actualCardId,
          title: found.entry.title,
          characterIndex: liveIdentity.actualCharacterIndex,
          actualCardId: liveIdentity.actualCardId,
          actualCharacterIndex: liveIdentity.actualCharacterIndex,
          actualChatId: liveIdentity.actualChatId || cleanChatId,
          chatId: liveIdentity.actualChatId || cleanChatId,
          switchedCharacter: sel.switched,
        },
      };
    },

    async enterCharacterByIndex(characterIndex) {
      const ctx = getSTContext();
      if (!ctx || !Array.isArray(ctx.characters)) {
        return { ok: false, code: 'NO_HOST', message: '当前不在 SillyTavern 宿主环境中，无法直接切换角色卡' };
      }
      const idxStr = String(characterIndex ?? '').trim();
      const idxNum = Number(idxStr);
      if (!idxStr || !Number.isInteger(idxNum) || idxNum < 0 || idxNum >= ctx.characters.length) {
        return { ok: false, code: 'UNKNOWN_CARD', message: '未找到对应的角色卡序号' };
      }
      const charObj = ctx.characters[idxNum];
      const alreadySelected = !ctx.groupId && String(ctx.characterId) === idxStr;
      if (!alreadySelected) {
        const selectFn = resolveSelectCharacterFn(ctx);
        if (!selectFn) {
          return { ok: false, code: 'HOST_API_UNAVAILABLE', message: '当前酒馆上下文未暴露 selectCharacterById 接口' };
        }
        await selectFn(idxStr);
      }
      if (typeof onAfterNavigate === 'function') {
        await onAfterNavigate({ action: 'enterCharacterByIndex', characterIndex: idxStr });
      }
      return {
        ok: true,
        data: {
          characterIndex: idxStr,
          name: String(charObj?.name || charObj?.data?.name || ''),
          switched: !alreadySelected,
        },
      };
    },
  };
}
