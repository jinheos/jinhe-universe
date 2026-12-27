/**
 * 金河宇宙 OS 7.5 · 双栖大厅（电影世界启动器 × 全能角色卡中枢，纯 DOM 构建）
 *
 * 双模式无缝切换（记忆上次停留模式，首次默认「世界启动器」）：
 * 1. 世界启动器：电影级原卡封面英雄区（继续人生 / 配装选开场 / 读取存档 / 多副本切换 / 全能详情）
 *    + 金河十二卷世界库四档筛选 + 最近常玩快捷入口 + 第三方角色卡折叠入口；
 * 2. 角色卡中枢：可切换左侧分类栏 / 顶部标签条、一级/二级彩色标签树与 @作者标签、游玩合集歌单、
 *    11 个智能视图（全部/金河/收藏/书签/最近/英文卡筛查/三维去重/世界书全景含未绑定世界书/卡库仪表盘/未分类/已隐藏）、
 *    多关键词检索 + AI 找卡、智能快捷筛选预设、7 维排序、封面墙/列表双视图、PC 拖拽打标、
 *    命运三牌随机抽卡盲盒、批量操作悬浮条、AI 卡片工厂（批量简介打标 + 英文卡双栏对比汉化）、
 *    多途径导入、整库配置备份迁库，以及 7 页签全能详情窗；
 * 3. 右上角常驻「回酒馆」一键逃生按钮，随时零残留退出沉浸模式。
 */

import { resolveCardCoverUrl, resolveLobbyTier, volumeArt } from './scroll_art.js';
import { CARD_REGISTRY } from '../core/registry.js';
import { ensureStyleSheet } from '../core/style_loader.js';
import {
  BUILTIN_SEARCH_PRESETS,
  applyBatchCardMutation,
  buildLibraryAnalytics,
  buildManagedCharacterLibrary,
  buildWorldbookPanorama,
  filterAndSortManagedCards,
  loadLobbyManagerState,
  saveLobbyManagerState,
  updateLobbyManagerState,
} from '../core/lobby_card_manager.js';
import { el, formatStars, formatTok, openConfirmSheet, tokLevelClass } from './lobby_dom_helpers.js';
import { openCardDetailModal } from './lobby_card_modal.js';
import { openWorldbookEditorModal } from './lobby_worldbook_editor.js';
import {
  openAiFactoryModal,
  openAiFindModal,
  openBackupModal,
  openFateDrawModal,
  openImportModal,
  openPlaylistEditorModal,
  openTagEditorModal,
} from './lobby_tool_modals.js';

const LOBBY_SKINS = Object.freeze([
  { id: 'auto', label: '自动时代' },
  { id: 'ancient', label: '宣纸朱砂' },
  { id: 'flirtatious', label: '微醺绯夜' },
  { id: 'modern', label: '素纸青墨' },
  { id: 'wasteland', label: '废土荧光' },
]);

const STATUS_BADGE = Object.freeze({
  active: '当前会话',
  installed: '已安装',
  uninstalled: '未安装',
  planned: '筹备中',
});

function formatSummaryLine(summary) {
  if (!summary || typeof summary !== 'object') return '进入后读取当前日期、地点与天气';
  const parts = [];
  if (summary.placeName) parts.push(`${summary.placeName}`);
  const dt = [summary.dateText, summary.timeText].filter(Boolean).join(' ');
  if (dt) parts.push(`${dt}`);
  if (summary.weather) parts.push(summary.weather);
  if (summary.dayCount) parts.push(`第 ${summary.dayCount} 天`);
  if (parts.length === 0) return '进入后读取当前日期、地点与天气';
  return parts.join(' · ');
}

function formatLastTime(ts) {
  const n = Number(ts || 0);
  if (!n) return '尚未游玩';
  const diff = Date.now() - n;
  if (diff >= 0 && diff < 60 * 60 * 1000) return `${Math.max(1, Math.round(diff / 60000))} 分钟前`;
  if (diff >= 0 && diff < 24 * 60 * 60 * 1000) return `${Math.round(diff / 3600000)} 小时前`;
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return '近期';
  const p = (v) => String(v).padStart(2, '0');
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function createImmersiveLobby({
  api,
  onEnterStage,
  onExitImmersive,
  onOpenHub,
  onSkinChange,
  onToast,
} = {}) {
  let rootEl = null;
  let bodyEl = null;
  let batchBarEl = null;
  let skinSelectEl = null;
  let returnStageBtn = null;
  let tabLauncherBtn = null;
  let tabManagerBtn = null;
  let totalBadgeEl = null;
  let visible = false;
  let renderSeq = 0;

  // 世界启动器状态
  let filterMode = 'all';
  let previewId = null;
  let expandedCardId = null;
  let busyCardId = null;
  const selectedCopyByCard = new Map();
  const pastChatsCache = new Map();

  // 角色卡中枢状态
  let managerState = loadLobbyManagerState();
  let activeMode = managerState.lastMode === 'manager' ? 'manager' : 'launcher';
  let navFilter = 'all'; // all|jinhe|fav|bookmark|recent|english|duplicates|worldbooks|analytics|untagged|hidden|pl:<id>
  const expandedParents = new Set(['t_jinhe', 't_genre']);
  const selectedTagIds = new Set();
  let activePresetId = null;
  let searchQuery = '';
  let dragMode = false;
  let draggingCardKey = null;
  let batchMode = false;
  const selectedCardKeys = new Set();

  let hostInstance = null;
  let cachedLibrary = { cards: [], duplicates: { groupCount: 0, duplicateCardKeys: [], groups: [] } };
  let cachedWbPanorama = { bound: [], orphans: [], totalBound: 0, totalOrphans: 0 };
  let wbStatsFetchedOnce = false;
  const recentlyImportedAvatars = new Set();

  async function deleteManagedCard(card) {
    if (!card || !rootEl) return;
    if (!hostInstance || typeof hostInstance.deleteCharacterCard !== 'function') {
      toast('当前为离线预览模式，无法删除酒馆本体角色卡', 'error');
      return;
    }
    const conf = await openConfirmSheet(rootEl, {
      title: `永久删除角色卡「${card.name}」`,
      message: `确定从 SillyTavern 中永久删除「${card.name}」吗？删除后角色卡文件本体无法恢复。`,
      checkboxLabel: '同时删除该角色卡的全部历史聊天记录',
      checkboxDefault: false,
      confirmText: '确认删除',
      danger: true,
    });
    if (!conf.confirmed) return;
    const r = await hostInstance.deleteCharacterCard({
      characterIndex: card.characterIndex,
      avatar: card.avatar,
      deleteChats: conf.checked,
    });
    if (!r?.ok) {
      toast(r?.error || '删除角色卡失败', 'error');
      return;
    }
    recentlyImportedAvatars.delete(card.avatar);
    selectedCardKeys.delete(card.key);
    toast(`已删除角色卡「${card.name}」`);
    await hostInstance?.forceRefreshLibrary?.();
    await syncManagedLibrary(null, { forceWb: true });
    render();
  }

  function toast(msg, kind = 'info') {
    if (typeof onToast === 'function') onToast(msg, kind);
  }

  function getSelectedCharacterIndex(card) {
    if (!card?.installed) return null;
    const copies = Array.isArray(card.installedCopies) ? card.installedCopies : [];
    const chosen = selectedCopyByCard.get(card.cardId);
    if (chosen && copies.some((c) => c.characterIndex === chosen)) return chosen;
    return card.characterIndex ?? copies[0]?.characterIndex ?? null;
  }

  function persistStatePatch(mutator) {
    const res = updateLobbyManagerState(mutator);
    managerState = res.state;
    return managerState;
  }

  function mutateCardMeta(cardKey, patch) {
    persistStatePatch((draft) => {
      const prev = draft.cardMeta[cardKey] || {};
      draft.cardMeta[cardKey] = { ...prev, ...patch, updatedAt: Date.now() };
      return draft;
    });
    render();
  }

  function togglePlaylistCard(playlistId, cardKey) {
    persistStatePatch((draft) => {
      const pl = (draft.playlists || []).find((p) => p.id === playlistId);
      if (!pl) return draft;
      const list = Array.isArray(pl.cardKeys) ? pl.cardKeys : [];
      pl.cardKeys = list.includes(cardKey) ? list.filter((k) => k !== cardKey) : [...list, cardKey];
      return draft;
    });
    render();
  }

  async function ensureHost() {
    if (hostInstance) return hostInstance;
    if (typeof api?.shell?.getCardManagerHost === 'function') {
      try {
        hostInstance = await api.shell.getCardManagerHost();
      } catch {
        hostInstance = null;
      }
    }
    return hostInstance;
  }

  async function syncManagedLibrary(lobbyFallback = null, { forceWb = false } = {}) {
    const host = await ensureHost();
    if (host && typeof host.getSnapshot === 'function') {
      const snap = host.getSnapshot();
      cachedLibrary = buildManagedCharacterLibrary({
        stCharacters: snap.stCharacters,
        currentCharacterIndex: snap.currentCharacterIndex,
        inGroupChat: snap.inGroupChat,
        jinheEntries: snap.jinheEntries,
        managerState,
        worldbookStatsMap: snap.worldbookStatsMap,
      });
      cachedWbPanorama = buildWorldbookPanorama(cachedLibrary.cards, snap.worldbookNames, snap.worldbookStatsMap);

      if ((!wbStatsFetchedOnce || forceWb) && snap.inSillyTavern) {
        wbStatsFetchedOnce = true;
        const boundNames = cachedWbPanorama.bound.map((b) => b.name);
        if (boundNames.length > 0 && typeof host.fetchWorldbookStats === 'function') {
          host
            .fetchWorldbookStats(boundNames, { force: forceWb })
            .then(() => {
              if (visible && activeMode === 'manager') render();
            })
            .catch(() => {});
        }
      }
      return;
    }

    // 离线测试 / Mock API 回退构建
    const fallbackChars = [];
    for (const e of lobbyFallback?.entries || []) {
      if (!e.installed) continue;
      fallbackChars.push({
        name: e.characterName || e.title,
        avatar: e.avatar || '',
        date_last_chat: e.lastChatAt || 0,
        chat: e.lastChatId || '',
        data: { name: e.characterName || e.title, description: e.intro || '', extensions: { jinhe: { cardId: e.cardId } } },
      });
    }
    for (const tp of lobbyFallback?.thirdPartyCards || []) {
      fallbackChars.push({
        name: tp.name || '第三方角色卡',
        avatar: tp.avatar || '',
        date_last_chat: tp.lastChatAt || 0,
        data: { name: tp.name || '第三方角色卡', description: '' },
      });
    }
    cachedLibrary = buildManagedCharacterLibrary({
      stCharacters: fallbackChars,
      jinheEntries: lobbyFallback?.entries || [],
      managerState,
    });
    cachedWbPanorama = buildWorldbookPanorama(cachedLibrary.cards, [], {});
  }

  function applyCardSkinPreference(card) {
    if (card?.skinPref && card.skinPref !== 'auto') {
      api?.shell?.setSkin?.(card.skinPref);
      if (typeof onSkinChange === 'function') onSkinChange(card.skinPref);
    }
  }

  async function playManagedCard(card, { alreadyEntered = false } = {}) {
    if (!card) return;
    applyCardSkinPreference(card);
    if (!alreadyEntered) {
      if (card.isJinhe && card.cardId && typeof api?.launcher?.enterCard === 'function') {
        const res = await api.launcher.enterCard({ cardId: card.cardId, characterIndex: card.characterIndex });
        if (!res?.ok) {
          toast(res?.error?.message || '进入角色卡失败', 'error');
          return;
        }
      } else if (typeof api?.shell?.enterThirdPartyCard === 'function') {
        const res = await api.shell.enterThirdPartyCard({ characterIndex: card.characterIndex });
        if (!res?.ok) {
          toast(res?.error?.message || '切入角色卡失败', 'error');
          return;
        }
      }
    }
    if (typeof onEnterStage === 'function') onEnterStage();
  }

  async function startManagedCardWithGreeting(card, greetingIndex = 0) {
    if (!card) return;
    applyCardSkinPreference(card);
    const host = await ensureHost();
    if (!host || typeof host.startCardWithGreeting !== 'function') {
      if (card.isJinhe && card.cardId) {
        const res = await api?.launcher?.startNewChat?.({ cardId: card.cardId, characterIndex: card.characterIndex });
        if (!res?.ok) return toast(res?.error?.message || '开新局失败', 'error');
        if (typeof onEnterStage === 'function') onEnterStage();
        return;
      }
      return toast('当前离线预览模式不可直接开新局', 'error');
    }
    const r = await host.startCardWithGreeting({
      characterIndex: card.characterIndex,
      cardId: card.isJinhe ? card.cardId : null,
      greetingIndex,
    });
    if (!r?.ok) return toast(r?.error || '开新局失败', 'error');
    toast(greetingIndex > 0 ? `已使用备用开场白 #${greetingIndex} 为「${card.name}」开启新局` : `已为「${card.name}」开启新局`);
    if (typeof onEnterStage === 'function') onEnterStage();
  }

  function openDetailForCard(card, initialTab = 'overview') {
    if (!card || !rootEl) return;
    openCardDetailModal({
      mountParent: rootEl,
      card,
      initialTab,
      managerState,
      host: hostInstance,
      onMutateMeta: mutateCardMeta,
      onTogglePlaylistCard: togglePlaylistCard,
      onPlayCard: playManagedCard,
      onStartWithGreeting: startManagedCardWithGreeting,
      onOpenAiTranslate: (targetCard) => openAiFactory('translate', targetCard),
      onExitImmersive,
      onLibraryChanged: async () => {
        await hostInstance?.forceRefreshLibrary?.();
        await syncManagedLibrary(null, { forceWb: true });
        render();
      },
      onToast: toast,
    });
  }

  function openAiFactory(initialTab = 'overview', initialCard = null, targetCards = null) {
    if (!rootEl) return;
    openAiFactoryModal({
      mountParent: rootEl,
      initialTab,
      initialCard,
      cards: cachedLibrary.cards,
      targetCards,
      managerState,
      host: hostInstance,
      onBatchApplied: (results) => {
        persistStatePatch((draft) => {
          for (const r of results || []) {
            if (!r?.key) continue;
            const prev = draft.cardMeta[r.key] || { tags: [] };
            const tags = new Set(Array.isArray(prev.tags) ? prev.tags : []);
            if (r.ok) {
              tags.delete('t_ai_retry');
              for (const tn of r.tags || []) {
                const found = (draft.tags || []).find((t) => t.name.toLowerCase() === tn.toLowerCase());
                if (found) tags.add(found.id);
              }
              draft.cardMeta[r.key] = { ...prev, aiOverview: r.overview, tags: Array.from(tags), updatedAt: Date.now() };
            } else {
              tags.add('t_ai_retry');
              draft.cardMeta[r.key] = { ...prev, tags: Array.from(tags), updatedAt: Date.now() };
            }
          }
          return draft;
        });
        render();
      },
      onLibraryChanged: async () => {
        await hostInstance?.forceRefreshLibrary?.();
        await syncManagedLibrary(null, { forceWb: true });
        render();
      },
      onToast: toast,
    });
  }

  function switchLobbyMode(nextMode) {
    activeMode = nextMode === 'manager' ? 'manager' : 'launcher';
    persistStatePatch((draft) => {
      draft.lastMode = activeMode;
      return draft;
    });
    render();
  }

  function ensureRoot() {
    if (rootEl) return rootEl;

    const curSkin = api?.shell?.getState?.()?.data?.skin || 'auto';
    skinSelectEl = el(
      'select',
      {
        className: 'jh-lobby-skin-select',
        'aria-label': '阅读页配色',
        title: '阅读页配色',
        onChange: () => {
          const next = skinSelectEl.value || 'auto';
          api?.shell?.setSkin?.(next);
          if (typeof onSkinChange === 'function') onSkinChange(next);
        },
      },
      LOBBY_SKINS.map((s) => el('option', { value: s.id, text: s.label, selected: s.id === curSkin })),
    );

    returnStageBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-primary jh-lobby-return-stage-btn',
      text: '回到剧情',
      title: '回到当前剧情',
      hidden: true,
      onClick: () => {
        if (typeof onEnterStage === 'function') onEnterStage();
      },
    });

    totalBadgeEl = el('span', { className: 'jh-cm-mode-badge', text: '0' });
    tabLauncherBtn = el('button', {
      type: 'button',
      className: 'jh-cm-mode-btn',
      text: '世界启动器',
      onClick: () => switchLobbyMode('launcher'),
    });
    tabManagerBtn = el(
      'button',
      {
        type: 'button',
        className: 'jh-cm-mode-btn',
        onClick: () => switchLobbyMode('manager'),
      },
      ['角色卡中枢', totalBadgeEl],
    );

    const topbar = el('header', { className: 'jh-lobby-topbar' }, [
      el('div', { className: 'jh-lobby-brand' }, [
        el('span', { className: 'jh-lobby-seal', text: '金河', 'aria-hidden': 'true' }),
        el('div', { className: 'jh-lobby-title', text: '金河宇宙' }),
        el('nav', { className: 'jh-cm-mode-switch', 'aria-label': '大厅模式切换' }, [tabLauncherBtn, tabManagerBtn]),
      ]),
      el('div', { className: 'jh-lobby-top-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-cm-top-ai-btn',
          text: 'AI 工厂',
          title: 'AI 批量写简介打标与英文卡双栏汉化',
          onClick: () => openAiFactory('overview'),
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-cm-top-import-btn',
          text: '+ 导入',
          title: '多文件拖拽或 URL 直链批量导入角色卡',
          onClick: () =>
            openImportModal({
              mountParent: rootEl,
              host: hostInstance,
              onLibraryChanged: async (info = {}) => {
                for (const av of info?.importedAvatars || []) {
                  if (av) recentlyImportedAvatars.add(av);
                }
                activeMode = 'manager';
                navFilter = 'all';
                activePresetId = null;
                selectedTagIds.clear();
                searchQuery = '';
                persistStatePatch((draft) => {
                  draft.lastMode = 'manager';
                  return draft;
                });
                await hostInstance?.forceRefreshLibrary?.();
                await syncManagedLibrary(null, { forceWb: true });
                render();
              },
              onToast: toast,
            }),
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-ghost',
          text: '备份',
          title: '导出或合并导入标签、歌单、评分与备注配置',
          onClick: () =>
            openBackupModal({
              mountParent: rootEl,
              managerState,
              onImportState: (nextState) => {
                saveLobbyManagerState(nextState);
                managerState = loadLobbyManagerState();
                render();
              },
              onToast: toast,
            }),
        }),
        skinSelectEl,
        returnStageBtn,
        typeof onOpenHub === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-ghost',
              text: '设置',
              title: '大中枢设置',
              onClick: () => onOpenHub('settings'),
            })
          : null,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-lobby-escape-btn',
          text: '回酒馆',
          'aria-label': '返回原生酒馆',
          title: '立即退出沉浸模式并完整还原 SillyTavern 原生界面',
          onClick: () => {
            if (typeof onExitImmersive === 'function') onExitImmersive();
          },
        }),
      ]),
    ]);

    bodyEl = el('main', { className: 'jh-lobby-main' });
    batchBarEl = el('div', { className: 'jh-cm-batch-bar', hidden: true });

    rootEl = el(
      'section',
      {
        id: 'jinhe-immersive-lobby',
        className: 'jh-lobby-root',
        hidden: true,
        'aria-label': '金河宇宙双栖大厅',
      },
      [topbar, bodyEl, batchBarEl],
    );

    document.body.appendChild(rootEl);
    return rootEl;
  }

  async function loadPastChats(cardId, force = false, characterIndex = null) {
    if (!cardId) return;
    const cacheKey = `${cardId}::${characterIndex ?? 'primary'}`;
    if (!force && pastChatsCache.has(cacheKey) && !pastChatsCache.get(cacheKey)?.loading) {
      render();
      return;
    }
    const pending = { loading: true, error: null, avatar: '', chats: [], characterIndex };
    pastChatsCache.set(cacheKey, pending);
    render();
    const res = await api?.launcher?.listPastChats?.({ cardId, characterIndex }).catch(() => ({ ok: false }));
    if (pastChatsCache.get(cacheKey) !== pending) return;
    if (!res?.ok) {
      pastChatsCache.set(cacheKey, {
        loading: false,
        error: res?.error?.message || '读取历史存档失败',
        avatar: '',
        chats: [],
        characterIndex,
      });
    } else {
      pastChatsCache.set(cacheKey, {
        loading: false,
        error: null,
        avatar: res.data?.avatar || '',
        chats: res.data?.chats || [],
        characterIndex: res.data?.characterIndex ?? characterIndex,
      });
    }
    render();
  }

  async function handleContinueCard(card) {
    if (!card?.installed) {
      toast(`酒馆尚未导入「${card?.title || '该角色卡'}」，请先点顶栏「+ 导入」导入角色卡 PNG`, 'error');
      return;
    }
    const characterIndex = getSelectedCharacterIndex(card);
    busyCardId = card.cardId;
    render();
    try {
      const res = await api?.launcher?.enterCard?.({ cardId: card.cardId, characterIndex });
      if (!res?.ok) {
        toast(res?.error?.message || '进入角色卡失败', 'error');
        return;
      }
      if (typeof onEnterStage === 'function') onEnterStage();
    } finally {
      busyCardId = null;
      if (visible) render();
    }
  }

  async function handleStartNewLife(card) {
    if (!card?.installed) {
      toast(`请先导入「${card?.title || '该角色卡'}」`, 'error');
      return;
    }
    const characterIndex = getSelectedCharacterIndex(card);
    busyCardId = card.cardId;
    render();
    try {
      const res = await api?.launcher?.startNewChat?.({ cardId: card.cardId, characterIndex });
      if (!res?.ok) {
        toast(res?.error?.message || '开启新人生失败', 'error');
        return;
      }
      pastChatsCache.delete(`${card.cardId}::${characterIndex ?? 'primary'}`);
      toast(`已为「${card.title}」开启新的人生存档`);
      if (typeof onEnterStage === 'function') onEnterStage();
    } finally {
      busyCardId = null;
      if (visible) render();
    }
  }

  async function handleOpenPastChat(cardId, chatId, characterIndex = null) {
    busyCardId = cardId;
    render();
    try {
      const res = await api?.launcher?.openChat?.({ cardId, chatId, characterIndex });
      if (!res?.ok) {
        toast(res?.error?.message || '读取存档失败', 'error');
        return;
      }
      if (typeof onEnterStage === 'function') onEnterStage();
    } finally {
      busyCardId = null;
      if (visible) render();
    }
  }

  async function handleDeletePastChat(cardId, avatar, chat, characterIndex = null) {
    const cacheKey = `${cardId}::${characterIndex ?? 'primary'}`;
    const res = await api?.launcher?.deleteChat?.({
      cardId,
      chatId: chat.chatId,
      avatar,
      messageCount: chat.messageCount,
      sortTs: chat.sortTs,
      characterIndex,
    });
    if (!res?.ok) {
      if (res?.error?.code !== 'CANCELLED') {
        toast(res?.error?.message || '删除存档失败', 'error');
      }
      return;
    }
    pastChatsCache.set(cacheKey, {
      loading: false,
      error: null,
      avatar: res.data?.avatar || avatar,
      chats: res.data?.chats || [],
      characterIndex,
    });
    toast(`已删除存档「${chat.chatId}」`);
    render();
  }

  function renderSavesDrawer(card) {
    const selectedIdx = getSelectedCharacterIndex(card);
    const cacheKey = `${card.cardId}::${selectedIdx ?? 'primary'}`;
    const state = pastChatsCache.get(cacheKey);
    const box = el('div', { className: 'jh-lobby-saves-drawer' }, [
      el('div', { className: 'jh-lobby-saves-head' }, [
        el('strong', { text: `「${card.title}」历史存档` }),
        el('div', { className: 'jh-lobby-saves-head-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '刷新列表',
            onClick: () => loadPastChats(card.cardId, true, selectedIdx),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '收起',
            onClick: () => {
              expandedCardId = null;
              render();
            },
          }),
        ]),
      ]),
    ]);

    if (!state || state.loading) {
      box.appendChild(el('div', { className: 'jh-lobby-muted', text: '正在按需读取酒馆历史存档…' }));
      return box;
    }
    if (state.error) {
      box.appendChild(el('div', { className: 'jh-lobby-error', text: state.error }));
      return box;
    }
    if (!state.chats || state.chats.length === 0) {
      box.appendChild(el('div', { className: 'jh-lobby-muted', text: '该角色卡暂无历史存档，点击「新的人生」即可开局。' }));
      return box;
    }

    const list = el('div', { className: 'jh-lobby-saves-list' });
    for (const ch of state.chats) {
      const metaParts = [];
      if (ch.messageCount !== null && ch.messageCount !== undefined) metaParts.push(`${ch.messageCount} 楼`);
      if (ch.lastMessageLabel) metaParts.push(ch.lastMessageLabel);
      list.appendChild(
        el('div', { className: `jh-lobby-save-row${ch.isCurrent ? ' is-current' : ''}` }, [
          el('div', { className: 'jh-lobby-save-info' }, [
            el('div', { className: 'jh-lobby-save-name' }, [
              el('span', { text: ch.chatId }),
              ch.isCurrent ? el('span', { className: 'jh-lobby-badge is-active', text: '当前存档' }) : null,
            ]),
            metaParts.length ? el('div', { className: 'jh-lobby-save-meta', text: metaParts.join(' · ') }) : null,
            ch.preview ? el('div', { className: 'jh-lobby-save-preview', text: ch.preview }) : null,
          ]),
          el('div', { className: 'jh-lobby-save-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: ch.isCurrent ? '继续此档' : '读取此档',
              disabled: busyCardId === card.cardId,
              onClick: () => handleOpenPastChat(card.cardId, ch.chatId, selectedIdx),
            }),
            !ch.isCurrent
              ? el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost jh-lobby-danger-btn',
                  text: '删除',
                  onClick: () => handleDeletePastChat(card.cardId, state.avatar || card.avatar, ch, selectedIdx),
                })
              : null,
          ]),
        ]),
      );
    }
    box.appendChild(list);
    return box;
  }

  function renderLauncherMode(lobby, root) {
    const frag = document.createDocumentFragment();
    const hero = lobby.entries.find((c) => c.cardId === previewId) || lobby.heroCard;
    const art = hero && volumeArt(hero);
    const heroSelectedCopyIdx = hero ? getSelectedCharacterIndex(hero) : null;
    const heroCoverUrl = hero ? resolveCardCoverUrl(hero, heroSelectedCopyIdx) : '';
    root.dataset.cover = String(art?.tile ?? 0);
    root.dataset.hasCardCover = heroCoverUrl ? '1' : '0';
    root.style?.setProperty?.('--tile-x', ((art?.tile ?? 0) % 3) * 50 + '%');
    root.style?.setProperty?.('--tile-y', (Math.floor((art?.tile ?? 0) / 3) * 100) / 3 + '%');
    if (returnStageBtn) returnStageBtn.hidden = !lobby.hasActiveChat || !!hero?.isActive;

    const coverChildren = [];
    if (heroCoverUrl) {
      coverChildren.push(
        el('img', {
          className: 'jh-hero-cover-backdrop',
          src: heroCoverUrl,
          alt: '',
          decoding: 'async',
          onError: (ev) => {
            ev?.target?.remove?.();
            if (root?.dataset) root.dataset.hasCardCover = '0';
          },
        }),
      );
    }
    frag.appendChild(el('div', { className: 'jh-scroll-cover', 'aria-hidden': 'true' }, coverChildren));

    if (hero) {
      const heroTier = resolveLobbyTier(hero);
      const heroCopies = Array.isArray(hero.installedCopies) ? hero.installedCopies : [];
      const selectedCopyIdx = heroSelectedCopyIdx;
      const managedHero =
        (selectedCopyIdx !== '' && selectedCopyIdx !== null && selectedCopyIdx !== undefined
          ? cachedLibrary.cards.find((c) => String(c.characterIndex) === String(selectedCopyIdx))
          : null) ||
        cachedLibrary.cards.find((c) => hero.cardId && c.cardId === hero.cardId) ||
        null;
      const heroCopySelect =
        heroCopies.length > 1
          ? el(
              'select',
              {
                className: 'jh-lobby-copy-select',
                'aria-label': '选择已安装副本版本',
                onChange: (ev) => {
                  selectedCopyByCard.set(hero.cardId, ev.target.value);
                  if (expandedCardId === hero.cardId) {
                    loadPastChats(hero.cardId, false, ev.target.value);
                  } else {
                    render();
                  }
                },
              },
              heroCopies.map((cp) =>
                el('option', {
                  value: cp.characterIndex,
                  selected: cp.characterIndex === selectedCopyIdx,
                  text: `${cp.characterName}（${cp.copyLabel}${cp.isCurrentChar ? ' · 当前' : ''}）`,
                }),
              ),
            )
          : null;

      const heroPoster = heroCoverUrl
        ? el('div', { className: 'jh-hero-poster', dataset: { cardCover: '1' } }, [
            el('img', {
              className: 'jh-hero-poster-img',
              src: heroCoverUrl,
              alt: `${art.name} 角色卡封面`,
              decoding: 'async',
              onError: (ev) => {
                const frame = ev?.target?.parentElement || ev?.target?.parentNode;
                if (frame) frame.hidden = true;
              },
            }),
          ])
        : null;

      const heroBox = el(
        'section',
        { className: `jh-lobby-hero era-${hero.era || 'ancient'}${heroPoster ? ' has-poster' : ''}`, dataset: { cardId: hero.cardId } },
        [
          el('div', { className: 'jh-lobby-hero-copy' }, [
            el('div', { className: 'jh-lobby-hero-meta' }, [
              el('div', { className: 'jh-lobby-hero-eyebrow' }, [
                el('span', { text: art.label }),
                el('span', { text: hero.eraLabel || hero.era || '金河' }),
                el('span', { text: heroTier.label || STATUS_BADGE[hero.status] || hero.status }),
                heroCopies.length > 1 ? el('span', { text: `共 ${heroCopies.length} 副本` }) : null,
                managedHero ? el('span', { text: `${formatTok(managedHero.tokens?.total)} tok` }) : null,
              ]),
              el('h1', { className: 'jh-lobby-hero-title', title: hero.title, text: art.name }),
              el('p', { className: 'jh-lobby-hero-desc', text: managedHero?.aiOverview || art.line }),
              heroCopySelect,
              hero.hasSummary ? el('div', { className: 'jh-lobby-hero-summary', text: formatSummaryLine(hero.summary) }) : null,
              hero.lastChatTimeLabel
                ? el('div', { className: 'jh-lobby-last', text: '上回  ·  ' + hero.lastChatTimeLabel, title: hero.lastChatId || '' })
                : null,
            ]),
            hero.installed
              ? el('div', { className: 'jh-lobby-hero-actions' }, [
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-primary jh-lobby-hero-btn',
                    text: busyCardId === hero.cardId ? '正在进入…' : '继续人生',
                    disabled: !hero.installed || busyCardId === hero.cardId,
                    onClick: () => handleContinueCard(hero),
                  }),
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-lobby-hero-btn',
                    text: managedHero?.greetings?.length > 1 ? `新的人生 (${managedHero.greetings.length}开场)` : '新的人生',
                    disabled: !hero.installed || busyCardId === hero.cardId,
                    onClick: () => {
                      if (managedHero && managedHero.greetings?.length > 1) {
                        openDetailForCard(managedHero, 'greetings');
                      } else {
                        handleStartNewLife(hero);
                      }
                    },
                  }),
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-ghost jh-lobby-hero-btn',
                    text: expandedCardId === hero.cardId ? '收起存档' : '读取存档',
                    disabled: !hero.installed,
                    onClick: () => {
                      expandedCardId = expandedCardId === hero.cardId ? null : hero.cardId;
                      if (expandedCardId) loadPastChats(hero.cardId, false, selectedCopyIdx);
                      else render();
                    },
                  }),
                  managedHero
                    ? el('button', {
                        type: 'button',
                        className: 'jh-btn jh-btn-ghost jh-lobby-hero-btn',
                        text: '全能详情',
                        onClick: () => openDetailForCard(managedHero, 'overview'),
                      })
                    : null,
                ])
              : el('div', {
                  className: 'jh-lobby-install-note',
                  text: hero.planned ? '此卷尚在筹备中' : '在酒馆导入「' + hero.title + '」角色卡后，即可开卷。',
                }),
          ]),
          heroPoster,
        ],
      );
      frag.appendChild(heroBox);
      if (expandedCardId === hero.cardId && hero.installed) frag.appendChild(renderSavesDrawer(hero));
    }

    if (!lobby.inSillyTavern) {
      frag.appendChild(
        el('div', { className: 'jh-lobby-notice', text: '当前为离线预览模式（未检测到 SillyTavern 角色列表），在酒馆中打开即可直接选卡、读档与游玩。' }),
      );
    } else if (lobby.inGroupChat) {
      frag.appendChild(
        el('div', { className: 'jh-lobby-notice', text: '当前位于酒馆群聊中；在大厅点击任意单人金河卡即可安全切入对应单人世界。' }),
      );
    }

    // 2. 金河世界卷册
    const entries = Array.isArray(lobby.entries) ? lobby.entries : [];
    const tierOf = (e) => resolveLobbyTier(e).id;
    const filters = [
      { id: 'all', label: `全部 (${entries.length})` },
      { id: 'recent_save', label: `最近档 (${entries.filter((e) => tierOf(e) === 'recent_save').length})` },
      { id: 'installed_copy', label: `已装副本 (${entries.filter((e) => e.installed).length})` },
      { id: 'previewable', label: `可预览 (${entries.filter((e) => tierOf(e) === 'previewable').length})` },
      { id: 'planned', label: `筹备 (${entries.filter((e) => tierOf(e) === 'planned').length})` },
    ];
    const filtered = entries.filter((e) => {
      if (filterMode === 'recent_save') return tierOf(e) === 'recent_save';
      if (filterMode === 'installed_copy') return e.installed;
      if (filterMode === 'previewable') return tierOf(e) === 'previewable';
      if (filterMode === 'planned') return tierOf(e) === 'planned';
      return true;
    });

    frag.appendChild(
      el('div', { className: 'jh-lobby-section-head' }, [
        el('h2', { className: 'jh-lobby-section-title', text: '世界卷册' }),
        el(
          'div',
          { className: 'jh-lobby-filters' },
          filters.map((f) =>
            el('button', {
              type: 'button',
              className: `jh-chip-btn${filterMode === f.id ? ' is-active' : ''}`,
              text: f.label,
              onClick: () => {
                filterMode = f.id;
                render();
              },
            }),
          ),
        ),
      ]),
    );

    const buildWorldCardNode = (card) => {
      const book = volumeArt(card);
      const selected = card.cardId === hero?.cardId;
      const cardCoverUrl = resolveCardCoverUrl(card, getSelectedCharacterIndex(card));
      const cardBtn = el(
        'button',
        {
          type: 'button',
          className: 'jh-lobby-card' + (selected ? ' is-selected' : '') + (cardCoverUrl ? ' has-card-cover' : ''),
          dataset: { cardId: card.cardId, coverSource: cardCoverUrl ? 'card_avatar' : 'scroll_fallback' },
          title: card.title + ' · ' + card.intro,
          'aria-pressed': String(selected),
          'aria-label': '预览' + card.title + '，' + STATUS_BADGE[card.status],
          onClick: async () => {
            if (busyCardId) return;
            previewId = card.cardId;
            expandedCardId = null;
            await render();
            if (bodyEl) {
              bodyEl.scrollTop = 0;
              bodyEl.querySelector?.('.jh-lobby-card.is-selected')?.focus?.({ preventScroll: true });
            }
          },
        },
        [
          el('span', {
            className: 'jh-scroll-tile',
            style: 'background-position:' + (book.tile % 3) * 50 + '% ' + (Math.floor(book.tile / 3) * 100) / 3 + '%',
          }),
          cardCoverUrl
            ? el('img', {
                className: 'jh-card-cover-img',
                src: cardCoverUrl,
                alt: '',
                loading: 'lazy',
                decoding: 'async',
                onError: (ev) => {
                  ev?.target?.remove?.();
                  cardBtn.classList?.remove?.('has-card-cover');
                  if (cardBtn.dataset) cardBtn.dataset.coverSource = 'scroll_fallback';
                },
              })
            : null,
          el('span', { className: 'jh-scroll-number', text: book.label }),
          el('span', { className: 'jh-lobby-card-title', text: book.name }),
          card.installed ? el('span', { className: 'jh-scroll-mark', text: card.isActive ? '当前' : '已装' }) : null,
        ],
      );
      return cardBtn;
    };

    if (filterMode === 'all') {
      const releasedEntries = filtered.filter((e) => !e.planned || e.installed);
      const plannedEntries = filtered.filter((e) => e.planned && !e.installed);
      const grid = el('div', { className: 'jh-lobby-grid' });
      for (const card of releasedEntries) grid.appendChild(buildWorldCardNode(card));
      if (releasedEntries.length === 0) grid.appendChild(el('div', { className: 'jh-lobby-muted', text: '暂无现役世界卡片。' }));
      frag.appendChild(grid);

      if (plannedEntries.length > 0) {
        frag.appendChild(
          el('div', { className: 'jh-lobby-section-head jh-lobby-planned-head' }, [
            el('h2', { className: 'jh-lobby-section-title', text: '待续新卷' }),
            el('span', { className: 'jh-lobby-soon-lbl', text: '筹备中' }),
          ]),
        );
        const plannedGrid = el('div', { className: 'jh-lobby-grid jh-lobby-planned-grid' });
        for (const card of plannedEntries) plannedGrid.appendChild(buildWorldCardNode(card));
        frag.appendChild(plannedGrid);
      }
    } else {
      const grid = el('div', { className: 'jh-lobby-grid' });
      for (const card of filtered) grid.appendChild(buildWorldCardNode(card));
      if (filtered.length === 0) grid.appendChild(el('div', { className: 'jh-lobby-muted', text: '当前筛选下暂无世界卡片。' }));
      frag.appendChild(grid);
    }

    // 3. 新增：最近常玩与书签直达（含第三方角色卡，一键跳进角色卡中枢）
    const quickCards = cachedLibrary.cards
      .filter((c) => !c.hidden && (c.fav || c.bookmarked || c.lastChatAt > 0))
      .sort((a, b) => Number(b.bookmarked) - Number(a.bookmarked) || b.lastChatAt - a.lastChatAt)
      .slice(0, 8);
    if (quickCards.length > 0) {
      frag.appendChild(
        el('div', { className: 'jh-lobby-section-head jh-cm-quick-head' }, [
          el('h2', { className: 'jh-lobby-section-title', text: '最近常玩与书签直达' }),
          el('button', {
            type: 'button',
            className: 'jh-cm-link-btn',
            text: `打开全能角色卡中枢 (${cachedLibrary.cards.filter((c) => !c.hidden).length}) ->`,
            onClick: () => switchLobbyMode('manager'),
          }),
        ]),
      );
      frag.appendChild(
        el(
          'div',
          { className: 'jh-cm-quick-strip' },
          quickCards.map((c) => {
            const cov = resolveCardCoverUrl(c);
            return el('div', { className: 'jh-cm-quick-card' }, [
              el('div', { className: 'jh-cm-quick-top' }, [
                el('div', { className: 'jh-cm-quick-thumb' }, [
                  cov ? el('img', { src: cov, alt: '', loading: 'lazy' }) : el('span', { text: c.name.slice(0, 1) }),
                ]),
                el('div', { className: 'jh-cm-quick-meta' }, [
                  el('div', { className: 'jh-cm-quick-name', text: c.name }),
                  el('div', { className: 'jh-cm-sub-text', text: c.bookmarkPos || formatLastTime(c.lastChatAt) }),
                  el('div', { className: 'jh-cm-sub-text', text: `${formatTok(c.tokens?.total)} tok` }),
                ]),
              ]),
              el('div', { className: 'jh-cm-inline-row' }, [
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-primary is-xs is-grow',
                  text: '游玩',
                  onClick: () => playManagedCard(c),
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-xs',
                  text: '详情',
                  onClick: () => openDetailForCard(c, 'overview'),
                }),
              ]),
            ]);
          }),
        ),
      );
    }

    // 4. 保留其他第三方角色卡折叠入口（确保旧测试与习惯入口 100% 兼容）
    const thirdParty = Array.isArray(lobby.thirdPartyCards) ? lobby.thirdPartyCards : [];
    const thirdDetails = el('details', { className: 'jh-lobby-thirdparty' }, [
      el('summary', { className: 'jh-lobby-thirdparty-summary', text: `其他角色卡（${thirdParty.length}）` }),
    ]);
    if (thirdParty.length === 0) {
      thirdDetails.appendChild(el('div', { className: 'jh-lobby-muted', text: '暂未检测到其他第三方角色卡。' }));
    } else {
      const tpGrid = el('div', { className: 'jh-lobby-thirdparty-grid' });
      for (const tp of thirdParty) {
        const tpCoverUrl = resolveCardCoverUrl(tp);
        const managedTp = cachedLibrary.cards.find((c) => String(c.characterIndex) === String(tp.characterIndex));
        tpGrid.appendChild(
          el('div', { className: `jh-lobby-tp-item${tp.isActive ? ' is-active' : ''}` }, [
            el('div', { className: 'jh-tp-thumb' }, [
              tpCoverUrl
                ? el('img', {
                    className: 'jh-tp-cover-img',
                    src: tpCoverUrl,
                    alt: '',
                    loading: 'lazy',
                    decoding: 'async',
                    onError: (ev) => ev?.target?.remove?.(),
                  })
                : null,
              el('span', { className: 'jh-tp-thumb-fallback', text: String(tp.name || '卡').slice(0, 1) }),
            ]),
            el('div', { className: 'jh-lobby-tp-info' }, [
              el('div', { className: 'jh-lobby-tp-name', text: tp.name }),
              tp.lastChatTimeLabel ? el('div', { className: 'jh-lobby-muted', text: tp.lastChatTimeLabel }) : null,
            ]),
            el('div', { className: 'jh-cm-inline-row' }, [
              managedTp
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-ghost',
                    text: '详情',
                    onClick: () => openDetailForCard(managedTp, 'overview'),
                  })
                : null,
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: tp.isActive ? '进入阅读' : '切入游玩',
                onClick: async () => {
                  const r = await api?.shell?.enterThirdPartyCard?.({ characterIndex: tp.characterIndex });
                  if (!r?.ok) {
                    toast(r?.error?.message || '切换角色卡失败', 'error');
                    return;
                  }
                  if (typeof onEnterStage === 'function') onEnterStage();
                },
              }),
            ]),
          ]),
        );
      }
      thirdDetails.appendChild(tpGrid);
    }
    frag.appendChild(thirdDetails);
    return frag;
  }

  function renderWorldbookPanoramaPanel() {
    const pan = cachedWbPanorama;
    const openDirectWbEditor = (bookName, refCard = null) => {
      openWorldbookEditorModal({
        mountParent: rootEl,
        bookName,
        characterIndex: refCard?.characterIndex ?? null,
        avatar: refCard?.avatar || '',
        host: hostInstance,
        onSaved: async () => {
          await syncManagedLibrary(null, { forceWb: true });
          render();
        },
        onOpenNative: (name) => {
          const r = hostInstance?.openNativeWorldbookEditor?.(name, { onExitImmersive });
          if (r?.note) toast(r.note);
        },
        onToast: toast,
      });
    };

    const wrap = el('div', { className: 'jh-cm-tab-stack' }, [
      el('div', { className: 'jh-cm-inline-row is-between' }, [
        el('div', {}, [
          el('strong', { text: `世界书双向全景台（已绑定 ${pan.totalBound} 本 · 未绑定 ${pan.totalOrphans} 本）` }),
          el('div', { className: 'jh-cm-sub-text', text: '可直接在线增删改条目，也可反查每本世界书被哪些角色卡引用、蓝灯常驻占用，或管理未绑定世界书。' }),
        ]),
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-xs',
          text: '重新测算世界书 Token',
          onClick: async () => {
            await syncManagedLibrary(null, { forceWb: true });
            toast('已提交世界书 Token 重算');
            render();
          },
        }),
      ]),
    ]);

    if (pan.bound.length === 0) {
      wrap.appendChild(el('div', { className: 'jh-cm-empty-box', text: '暂未检测到已绑定的世界书。' }));
    } else {
      const grid = el('div', { className: 'jh-cm-two-col' });
      for (const wb of pan.bound) {
        const firstRef = wb.cards?.[0] ? cachedLibrary.cards.find((c) => c.key === wb.cards[0].key) : null;
        grid.appendChild(
          el('div', { className: 'jh-cm-panel' }, [
            el('div', { className: 'jh-cm-panel-head' }, [
              el('div', {}, [
                el('strong', { text: wb.name }),
                el('div', {
                  className: 'jh-cm-sub-text',
                  text: `${wb.entries || 0} 条目 · 总 ${formatTok(wb.tokens)} tok · 蓝灯常驻 ${formatTok(wb.blueTokens)} tok`,
                }),
              ]),
              el('div', { className: 'jh-cm-inline-row' }, [
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-primary is-xs',
                  text: '直接编辑',
                  onClick: () => openDirectWbEditor(wb.name, firstRef),
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-xs',
                  text: '原生打开',
                  onClick: () => {
                    const r = hostInstance?.openNativeWorldbookEditor?.(wb.name, { onExitImmersive });
                    if (r?.note) toast(r.note);
                  },
                }),
              ]),
            ]),
            el(
              'div',
              { className: 'jh-cm-chip-row' },
              wb.cards.map((ref) =>
                el('button', {
                  type: 'button',
                  className: 'jh-cm-tag-pill',
                  text: ref.name,
                  onClick: () => {
                    const target = cachedLibrary.cards.find((c) => c.key === ref.key);
                    if (target) openDetailForCard(target, 'worldbook');
                  },
                }),
              ),
            ),
          ]),
        );
      }
      wrap.appendChild(grid);
    }

    if (pan.orphans.length > 0) {
      wrap.appendChild(el('h4', { className: 'jh-cm-sec-title is-danger', text: `未绑定世界书（${pan.orphans.length} 本暂未绑定到任何角色卡）` }));
      const oGrid = el('div', { className: 'jh-cm-two-col' });
      for (const ob of pan.orphans) {
        oGrid.appendChild(
          el('div', { className: 'jh-cm-panel is-danger' }, [
            el('div', { className: 'jh-cm-panel-head' }, [
              el('div', {}, [
                el('strong', { text: ob.name }),
                el('div', { className: 'jh-cm-sub-text', text: ob.entries ? `${ob.entries} 条目 · ${formatTok(ob.tokens)} tok` : '独立世界书（未绑定角色卡）' }),
              ]),
              el('div', { className: 'jh-cm-inline-row' }, [
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-primary is-xs',
                  text: '直接编辑',
                  onClick: () => openDirectWbEditor(ob.name, null),
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-danger is-xs',
                  text: '删除',
                  onClick: async () => {
                    const conf = await openConfirmSheet(rootEl, {
                      title: '永久删除未绑定世界书',
                      message: `确定永久删除未绑定的世界书「${ob.name}」吗？此操作无法撤销。`,
                      confirmText: '确认删除',
                      danger: true,
                    });
                    if (!conf.confirmed) return;
                    const r = await hostInstance?.deleteOrphanWorldbook?.(ob.name);
                    if (!r?.ok) return toast(r?.error || '删除失败', 'error');
                    toast(`已删除未绑定世界书「${ob.name}」`);
                    await syncManagedLibrary(null, { forceWb: true });
                    render();
                  },
                }),
              ]),
            ]),
          ]),
        );
      }
      wrap.appendChild(oGrid);
    }
    return wrap;
  }

  function renderAnalyticsPanel() {
    const stat = buildLibraryAnalytics(cachedLibrary.cards, cachedWbPanorama);
    const maxF = Math.max(1, stat.topPlayed[0]?.totalFloors || 1);
    return el('div', { className: 'jh-cm-tab-stack' }, [
      el('div', { className: 'jh-cm-stat-grid' }, [
        el('div', { className: 'jh-cm-stat-card' }, [
          el('div', { className: 'jh-cm-sub-text', text: '全库现役卡片' }),
          el('div', { className: 'jh-cm-stat-num', text: String(stat.totalVisible) }),
          el('div', { className: 'jh-cm-sub-text', text: `金河 ${stat.jinheCount} · 第三方 ${stat.thirdPartyCount}` }),
        ]),
        el('div', { className: 'jh-cm-stat-card' }, [
          el('div', { className: 'jh-cm-sub-text', text: '累计对话楼层' }),
          el('div', { className: 'jh-cm-stat-num', text: String(stat.totalFloors) }),
          el('div', { className: 'jh-cm-sub-text', text: `已标书签 ${stat.bookmarkedCount} 处` }),
        ]),
        el('div', { className: 'jh-cm-stat-card' }, [
          el('div', { className: 'jh-cm-sub-text', text: '吃灰未开封新卡' }),
          el('div', { className: 'jh-cm-stat-num', text: String(stat.dustyCount) }),
          el('button', {
            type: 'button',
            className: 'jh-cm-link-btn',
            text: '一键筛出吃灰卡',
            onClick: () => {
              activePresetId = 'p_dusty';
              navFilter = 'all';
              render();
            },
          }),
        ]),
        el('div', { className: 'jh-cm-stat-card' }, [
          el('div', { className: 'jh-cm-sub-text', text: '待汉化英文卡' }),
          el('div', { className: 'jh-cm-stat-num', text: String(stat.englishCount) }),
          el('button', {
            type: 'button',
            className: 'jh-cm-link-btn',
            text: '进入双栏 AI 汉化',
            onClick: () => openAiFactory('translate'),
          }),
        ]),
      ]),
      el('div', { className: 'jh-cm-panel' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: '最常游玩角色卡 TOP 5' }),
          el('span', { className: 'jh-cm-sub-text', text: `重型卡 (>20k tok)：${stat.heavyCount} 张 · 未绑定世界书：${stat.orphanWorldbooks} 本` }),
        ]),
        el(
          'div',
          { className: 'jh-cm-tab-stack' },
          stat.topPlayed.length
            ? stat.topPlayed.map((c) =>
                el('div', { className: 'jh-cm-rank-row' }, [
                  el('div', { className: 'jh-cm-inline-row is-between' }, [
                    el('button', {
                      type: 'button',
                      className: 'jh-cm-link-btn',
                      text: c.name,
                      onClick: () => openDetailForCard(c, 'overview'),
                    }),
                    el('span', { className: 'jh-cm-sub-text', text: `${c.totalFloors || 0} 楼 · ${formatTok(c.tokens?.total)} tok` }),
                  ]),
                  el('div', { className: 'jh-cm-rank-track' }, [
                    el('div', {
                      className: 'jh-cm-rank-fill',
                      style: { width: `${Math.max(6, Math.round(((c.totalFloors || 0) / maxF) * 100))}%` },
                    }),
                  ]),
                ]),
              )
            : [el('div', { className: 'jh-cm-sub-text', text: '暂无游玩楼层统计，进入详情页「历史存档」会自动汇总楼层数。' })],
        ),
      ]),
    ]);
  }

  function renderManagerMode() {
    const allCards = cachedLibrary.cards;
    const visCards = allCards.filter((c) => !c.hidden);
    const dupKeySet = new Set(cachedLibrary.duplicates?.duplicateCardKeys || []);
    const filtered = filterAndSortManagedCards(allCards, {
      navFilter,
      selectedTagIds,
      activePresetId,
      query: searchQuery,
      sortBy: managerState.sortBy,
      tagsList: managerState.tags,
      playlists: managerState.playlists,
      duplicateKeySet: dupKeySet,
    });
    if (recentlyImportedAvatars.size > 0) {
      filtered.sort((a, b) => {
        const aNew = recentlyImportedAvatars.has(a.avatar) ? 1 : 0;
        const bNew = recentlyImportedAvatars.has(b.avatar) ? 1 : 0;
        return bNew - aNew;
      });
    }

    const builtins = [
      { id: 'all', label: '全部卡片', count: visCards.length },
      { id: 'jinhe', label: '金河宇宙', count: visCards.filter((c) => c.isJinhe).length },
      { id: 'fav', label: '我的收藏', count: visCards.filter((c) => c.fav).length },
      { id: 'bookmark', label: '阅读书签', count: visCards.filter((c) => c.bookmarked).length },
      { id: 'recent', label: '最近游玩', count: visCards.filter((c) => c.lastChatAt > 0 || c.isActive).length },
      { id: 'english', label: '英文卡筛查', count: visCards.filter((c) => c.isEnglish).length },
      { id: 'duplicates', label: '三维去重', count: dupKeySet.size },
      { id: 'worldbooks', label: '世界书全景', count: cachedWbPanorama.totalBound },
      { id: 'analytics', label: '卡库仪表盘', count: 'TOP' },
      { id: 'untagged', label: '未分类', count: visCards.filter((c) => !c.tags?.length).length },
      { id: 'hidden', label: '已隐藏', count: allCards.filter((c) => c.hidden).length },
    ];

    const bindDropOnTag = (node, tagObj) => {
      if (!dragMode) return node;
      node.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        node.classList.add('is-drop-over');
      });
      node.addEventListener('dragleave', () => node.classList.remove('is-drop-over'));
      node.addEventListener('drop', (ev) => {
        ev.preventDefault();
        node.classList.remove('is-drop-over');
        if (!draggingCardKey) return;
        const targetCard = allCards.find((c) => c.key === draggingCardKey);
        if (!targetCard) return;
        const nextTags = Array.from(new Set([...(targetCard.tags || []), tagObj.id]));
        mutateCardMeta(targetCard.key, { tags: nextTags });
        toast(`已将「${targetCard.name}」打上标签「${tagObj.name}」`);
      });
      return node;
    };

    const isTopbarLayout = managerState.layout === 'topbar';
    const parentTags = (managerState.tags || []).filter((t) => !t.parentId);
    const childrenByParent = new Map();
    for (const t of managerState.tags || []) {
      if (t.parentId) {
        const arr = childrenByParent.get(t.parentId) || [];
        arr.push(t);
        childrenByParent.set(t.parentId, arr);
      }
    }

    const tagCountOf = (tid) => {
      const chIds = (childrenByParent.get(tid) || []).map((x) => x.id);
      const accept = [tid, ...chIds];
      return visCards.filter((c) => accept.some((id) => c.tags?.includes(id))).length;
    };

    // 侧边分类栏（桌面端）或顶部横向标签条（topbar 模式 & 移动端自动生效）
    const sidebarNode = el('aside', { className: `jh-cm-sidebar${isTopbarLayout ? ' is-hidden-desktop' : ''}` }, [
      el('div', { className: 'jh-cm-side-group' }, [
        el('div', { className: 'jh-cm-side-title', text: '智能视图' }),
        ...builtins.map((b) =>
          el(
            'button',
            {
              type: 'button',
              className: `jh-cm-side-item${!activePresetId && navFilter === b.id ? ' is-active' : ''}`,
              onClick: () => {
                navFilter = b.id;
                activePresetId = null;
                render();
              },
            },
            [el('span', { text: b.label }), el('span', { className: 'jh-cm-side-cnt', text: String(b.count) })],
          ),
        ),
      ]),
      el('div', { className: 'jh-cm-side-group' }, [
        el('div', { className: 'jh-cm-side-head' }, [
          el('span', { className: 'jh-cm-side-title', text: '游玩合集（歌单）' }),
          el('button', {
            type: 'button',
            className: 'jh-cm-link-btn',
            text: '+ 新建',
            onClick: () =>
              openPlaylistEditorModal({
                mountParent: rootEl,
                onSavePlaylist: (pl) => {
                  persistStatePatch((draft) => {
                    draft.playlists.push(pl);
                    return draft;
                  });
                  toast(`已新建合集「${pl.name}」`);
                  render();
                },
                onToast: toast,
              }),
          }),
        ]),
        ...(managerState.playlists || []).map((pl) =>
          el(
            'button',
            {
              type: 'button',
              className: `jh-cm-side-item${navFilter === `pl:${pl.id}` ? ' is-active' : ''}`,
              onClick: () => {
                navFilter = `pl:${pl.id}`;
                activePresetId = null;
                render();
              },
            },
            [el('span', { text: pl.name }), el('span', { className: 'jh-cm-side-cnt', text: String(pl.cardKeys?.length || 0) })],
          ),
        ),
      ]),
      el('div', { className: 'jh-cm-side-group' }, [
        el('div', { className: 'jh-cm-side-head' }, [
          el('span', { className: 'jh-cm-side-title', text: dragMode ? '二级标签（拖卡至此）' : '二级标签树' }),
          el('button', {
            type: 'button',
            className: 'jh-cm-link-btn',
            text: '+ 新建',
            onClick: () =>
              openTagEditorModal({
                mountParent: rootEl,
                managerState,
                onSaveTag: (tag) => {
                  persistStatePatch((draft) => {
                    draft.tags.push(tag);
                    return draft;
                  });
                  toast(`已新建标签「${tag.name}」`);
                  render();
                },
                onToast: toast,
              }),
          }),
        ]),
        ...parentTags.map((pt) => {
          const kids = childrenByParent.get(pt.id) || [];
          const exp = expandedParents.has(pt.id);
          const pActive = selectedTagIds.has(pt.id);
          const parentBtn = bindDropOnTag(
            el(
              'button',
              {
                type: 'button',
                className: `jh-cm-side-item is-tag${pActive ? ' is-selected' : ''}`,
                onClick: () => {
                  if (selectedTagIds.has(pt.id)) selectedTagIds.delete(pt.id);
                  else selectedTagIds.add(pt.id);
                  render();
                },
              },
              [
                el('span', { className: 'jh-cm-tag-name-wrap' }, [
                  el('span', { className: 'jh-cm-tag-dot', style: { backgroundColor: pt.color } }),
                  el('span', { text: pt.name }),
                ]),
                el('span', { className: 'jh-cm-side-cnt', text: String(tagCountOf(pt.id)) }),
              ],
            ),
            pt,
          );
          return el('div', { className: 'jh-cm-tree-node' }, [
            el('div', { className: 'jh-cm-tree-row' }, [
              kids.length
                ? el('button', {
                    type: 'button',
                    className: 'jh-cm-tree-caret',
                    text: exp ? '▾' : '▸',
                    onClick: () => {
                      if (expandedParents.has(pt.id)) expandedParents.delete(pt.id);
                      else expandedParents.add(pt.id);
                      render();
                    },
                  })
                : el('span', { className: 'jh-cm-tree-spacer' }),
              parentBtn,
            ]),
            exp && kids.length
              ? el(
                  'div',
                  { className: 'jh-cm-tree-kids' },
                  kids.map((ch) =>
                    bindDropOnTag(
                      el(
                        'button',
                        {
                          type: 'button',
                          className: `jh-cm-side-item is-kid${selectedTagIds.has(ch.id) ? ' is-selected' : ''}`,
                          onClick: () => {
                            if (selectedTagIds.has(ch.id)) selectedTagIds.delete(ch.id);
                            else selectedTagIds.add(ch.id);
                            render();
                          },
                        },
                        [
                          el('span', { className: 'jh-cm-tag-name-wrap' }, [
                            el('span', { className: 'jh-cm-tag-dot', style: { backgroundColor: ch.color } }),
                            el('span', { text: ch.name }),
                          ]),
                          el('span', { className: 'jh-cm-side-cnt', text: String(tagCountOf(ch.id)) }),
                        ],
                      ),
                      ch,
                    ),
                  ),
                )
              : null,
          ]);
        }),
      ]),
    ]);

    const topStrip = el('div', { className: `jh-cm-top-strip${isTopbarLayout ? ' is-force-show' : ''}` }, [
      el(
        'div',
        { className: 'jh-cm-strip-row' },
        builtins.map((b) =>
          el('button', {
            type: 'button',
            className: `jh-cm-strip-pill${!activePresetId && navFilter === b.id ? ' is-active' : ''}`,
            text: `${b.label} (${b.count})`,
            onClick: () => {
              navFilter = b.id;
              activePresetId = null;
              render();
            },
          }),
        ),
      ),
      el(
        'div',
        { className: 'jh-cm-strip-row' },
        (managerState.tags || []).map((t) =>
          bindDropOnTag(
            el(
              'button',
              {
                type: 'button',
                className: `jh-cm-strip-pill${selectedTagIds.has(t.id) ? ' is-selected' : ''}`,
                onClick: () => {
                  if (selectedTagIds.has(t.id)) selectedTagIds.delete(t.id);
                  else selectedTagIds.add(t.id);
                  render();
                },
              },
              [el('span', { className: 'jh-cm-tag-dot', style: { backgroundColor: t.color } }), el('span', { text: t.name })],
            ),
            t,
          ),
        ),
      ),
    ]);

    const searchInput = el('input', {
      type: 'search',
      className: 'jh-cm-search-input',
      placeholder: '多词搜索卡名 / 简介 / 作者 / 标签 / 技术栈 / 世界书 / 备注…',
      value: searchQuery,
      onInput: (ev) => {
        searchQuery = ev.target.value;
        const pos = ev.target.selectionStart;
        render();
        const nextInp = rootEl?.querySelector?.('.jh-cm-search-input');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch {}
        }
      },
    });

    const sortSel = el(
      'select',
      {
        className: 'jh-cm-select',
        'aria-label': '排序方式',
        onChange: (ev) => {
          persistStatePatch((draft) => {
            draft.sortBy = ev.target.value;
            return draft;
          });
          render();
        },
      },
      [
        { id: 'recent', label: '最近游玩 / 最新导入' },
        { id: 'newest', label: '最新导入优先' },
        { id: 'rating', label: '评分最高' },
        { id: 'floors', label: '累计楼层' },
        { id: 'tokens_desc', label: 'Token 高→低' },
        { id: 'tokens_asc', label: 'Token 低→高' },
        { id: 'fav', label: '收藏优先' },
        { id: 'name', label: '名称 A-Z' },
      ].map((s) => el('option', { value: s.id, text: s.label, selected: managerState.sortBy === s.id })),
    );

    const toolbar = el('div', { className: 'jh-cm-toolbar' }, [
      el('div', { className: 'jh-cm-search-wrap' }, [
        searchInput,
        searchQuery
          ? el('button', {
              type: 'button',
              className: 'jh-cm-clear-btn',
              text: '×',
              onClick: () => {
                searchQuery = '';
                render();
              },
            })
          : null,
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-ai is-xs',
          text: 'AI 找卡',
          onClick: () =>
            openAiFindModal({
              mountParent: rootEl,
              cards: cachedLibrary.cards,
              managerState,
              host: hostInstance,
              onPlayCard: playManagedCard,
              onOpenDetail: (c) => openDetailForCard(c, 'overview'),
              onToast: toast,
            }),
        }),
      ]),
      el('div', { className: 'jh-cm-tool-actions' }, [
        sortSel,
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-xs jh-cm-hide-mobile',
          text: isTopbarLayout ? '切左栏' : '切顶栏',
          onClick: () => {
            persistStatePatch((draft) => {
              draft.layout = draft.layout === 'topbar' ? 'sidebar' : 'topbar';
              return draft;
            });
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-xs',
          text: managerState.viewMode === 'grid' ? '列表' : '封面墙',
          onClick: () => {
            persistStatePatch((draft) => {
              draft.viewMode = draft.viewMode === 'grid' ? 'list' : 'grid';
              return draft;
            });
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: `jh-cm-btn is-xs jh-cm-hide-mobile${dragMode ? ' is-accent' : ''}`,
          text: '拖拽打标',
          onClick: () => {
            dragMode = !dragMode;
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-gold is-xs',
          text: '命运三牌',
          onClick: () =>
            openFateDrawModal({
              mountParent: rootEl,
              cards: cachedLibrary.cards,
              onPlayCard: playManagedCard,
              onOpenDetail: (c) => openDetailForCard(c, 'overview'),
            }),
        }),
        el('button', {
          type: 'button',
          className: `jh-cm-btn is-xs${batchMode ? ' is-accent' : ''}`,
          text: '批量',
          onClick: () => {
            batchMode = !batchMode;
            if (!batchMode) selectedCardKeys.clear();
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-xs',
          text: '刷新',
          title: '全量刷新酒馆角色与世界书缓存',
          onClick: async () => {
            await hostInstance?.forceRefreshLibrary?.();
            await syncManagedLibrary(null, { forceWb: true });
            toast('已刷新全库角色卡与世界书缓存');
            render();
          },
        }),
      ]),
    ]);

    const presetRow = el('div', { className: 'jh-cm-preset-row' }, [
      el('span', { className: 'jh-cm-sub-text', text: '快捷视图：' }),
      ...BUILTIN_SEARCH_PRESETS.map((p) =>
        el('button', {
          type: 'button',
          className: `jh-cm-strip-pill${activePresetId === p.id ? ' is-gold-active' : ''}`,
          text: p.label,
          onClick: () => {
            activePresetId = activePresetId === p.id ? null : p.id;
            render();
          },
        }),
      ),
      activePresetId
        ? el('button', {
            type: 'button',
            className: 'jh-cm-link-btn',
            text: '退出快捷视图',
            onClick: () => {
              activePresetId = null;
              render();
            },
          })
        : null,
    ]);

    let contentArea = null;
    if (!activePresetId && navFilter === 'worldbooks') {
      contentArea = renderWorldbookPanoramaPanel();
    } else if (!activePresetId && navFilter === 'analytics') {
      contentArea = renderAnalyticsPanel();
    } else {
      const stack = el('div', { className: 'jh-cm-tab-stack' });
      if (!activePresetId && navFilter === 'english' && filtered.length > 0) {
        stack.appendChild(
          el('div', { className: 'jh-cm-banner is-sky' }, [
            el('span', { text: `筛出 ${filtered.length} 张高英文占比角色卡，可一键打开双栏 AI 汉化（另存中文副本不覆盖原卡）。` }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-sky is-xs',
              text: '打开 AI 双栏汉化',
              onClick: () => openAiFactory('translate', filtered[0]),
            }),
          ]),
        );
      } else if (!activePresetId && navFilter === 'duplicates' && cachedLibrary.duplicates.groupCount > 0) {
        stack.appendChild(
          el('div', { className: 'jh-cm-banner is-gold' }, [
            el('span', {
              text: `三维去重检出 ${cachedLibrary.duplicates.groupCount} 组疑似重复卡，已为每组保留活跃/最新主力版并标注可归档旧版。`,
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-primary is-xs',
              text: '一键隐藏非主力旧版',
              onClick: () => {
                const toHide = filtered.filter((c) => c.duplicateInfo).map((c) => c.key);
                if (!toHide.length) return toast('暂无可自动隐藏的非主力重复卡');
                persistStatePatch((draft) => {
                  applyBatchCardMutation(draft, toHide, { type: 'set_hidden', value: true });
                  return draft;
                });
                toast(`已将 ${toHide.length} 张重复旧版移入「已隐藏」分类`);
                render();
              },
            }),
          ]),
        );
      }

      if (dragMode) {
        stack.appendChild(
          el('div', {
            className: 'jh-cm-banner is-accent',
            text: '拖拽打标已开启：按住任意卡片拖到左侧（或顶部）彩色标签上松手即可快速打标。',
          }),
        );
      }

      if (filtered.length === 0) {
        stack.appendChild(
          el('div', { className: 'jh-cm-empty-box' }, [
            el('div', { text: '当前筛选下暂无匹配的角色卡。' }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '清空全部筛选',
              onClick: () => {
                searchQuery = '';
                selectedTagIds.clear();
                activePresetId = null;
                navFilter = 'all';
                render();
              },
            }),
          ]),
        );
      } else if (managerState.viewMode === 'list') {
        const listEl = el('div', { className: 'jh-cm-list-view' });
        for (const c of filtered) {
          const checked = selectedCardKeys.has(c.key);
          const cov = resolveCardCoverUrl(c);
          listEl.appendChild(
            el('div', { className: `jh-cm-list-row${checked ? ' is-checked' : ''}` }, [
              batchMode
                ? el('button', {
                    type: 'button',
                    className: `jh-cm-check-box${checked ? ' is-checked' : ''}`,
                    text: checked ? '✓' : '',
                    onClick: () => {
                      if (selectedCardKeys.has(c.key)) selectedCardKeys.delete(c.key);
                      else selectedCardKeys.add(c.key);
                      render();
                    },
                  })
                : null,
              el('div', { className: 'jh-cm-quick-thumb' }, [
                cov ? el('img', { src: cov, alt: '', loading: 'lazy' }) : el('span', { text: c.name.slice(0, 1) }),
              ]),
              el('div', { className: 'jh-cm-save-info' }, [
                el('div', { className: 'jh-cm-save-title' }, [
                  recentlyImportedAvatars.has(c.avatar) ? el('span', { className: 'jh-cm-pill is-safe', text: '新导入' }) : null,
                  c.isJinhe ? el('span', { className: 'jh-cm-pill is-jinhe', text: '金河' }) : null,
                  c.isEnglish ? el('span', { className: 'jh-cm-pill is-sky', text: 'EN' }) : null,
                  el('strong', { text: c.name }),
                  c.rating > 0 ? el('span', { className: 'jh-cm-stars-mini', text: formatStars(c.rating) }) : null,
                ]),
                el('div', {
                  className: 'jh-cm-sub-text',
                  text: c.aiOverview || `${(c.radar?.stack || []).join(' · ')} · ${c.greetings?.length || 1} 开场白 · ${formatLastTime(c.lastChatAt)}`,
                }),
              ]),
              el('div', { className: 'jh-cm-inline-row' }, [
                el('span', { className: `jh-cm-pill ${tokLevelClass(c.tokens?.total)}`, text: formatTok(c.tokens?.total) }),
                el('button', { type: 'button', className: 'jh-cm-btn is-primary is-xs', text: '游玩', onClick: () => playManagedCard(c) }),
                el('button', { type: 'button', className: 'jh-cm-btn is-xs', text: '详情', onClick: () => openDetailForCard(c, 'overview') }),
                el('button', { type: 'button', className: 'jh-cm-btn is-danger is-xs', text: '删除', onClick: () => deleteManagedCard(c) }),
              ]),
            ]),
          );
        }
        stack.appendChild(listEl);
      } else {
        const gridEl = el('div', { className: 'jh-cm-card-grid' });
        const tagById = new Map((managerState.tags || []).map((t) => [t.id, t]));
        for (const c of filtered) {
          const checked = selectedCardKeys.has(c.key);
          const cov = resolveCardCoverUrl(c);
          const shownTags = (c.tags || []).map((tid) => tagById.get(tid)).filter(Boolean).slice(0, 2);

          const cardNode = el(
            'article',
            {
              className: `jh-cm-card${checked ? ' is-checked' : ''}`,
              draggable: dragMode ? 'true' : 'false',
              onDragstart: () => {
                draggingCardKey = c.key;
              },
              onDragend: () => {
                draggingCardKey = null;
              },
            },
            [
              el(
                'div',
                {
                  className: 'jh-cm-card-poster',
                  onClick: () => {
                    if (batchMode) {
                      if (selectedCardKeys.has(c.key)) selectedCardKeys.delete(c.key);
                      else selectedCardKeys.add(c.key);
                      render();
                    } else {
                      openDetailForCard(c, 'overview');
                    }
                  },
                },
                [
                  cov
                    ? el('img', {
                        className: 'jh-cm-card-img',
                        src: cov,
                        alt: c.name,
                        loading: 'lazy',
                        decoding: 'async',
                        onError: (ev) => ev?.target?.remove?.(),
                      })
                    : el('div', { className: 'jh-cm-card-fallback', text: c.name.slice(0, 1) }),
                  el('div', { className: 'jh-cm-card-shade' }),
                  el('div', { className: 'jh-cm-card-top' }, [
                    el('div', { className: 'jh-cm-chip-row' }, [
                      recentlyImportedAvatars.has(c.avatar) ? el('span', { className: 'jh-cm-pill is-safe', text: '新导入' }) : null,
                      c.isJinhe ? el('span', { className: 'jh-cm-pill is-jinhe', text: '金河' }) : null,
                      c.isEnglish ? el('span', { className: 'jh-cm-pill is-sky', text: 'EN' }) : null,
                      c.bookmarked ? el('span', { className: 'jh-cm-pill is-safe', text: '书签' }) : null,
                      c.duplicateInfo ? el('span', { className: 'jh-cm-pill is-gold', text: '重复' }) : null,
                    ]),
                    batchMode
                      ? el('span', { className: `jh-cm-check-box${checked ? ' is-checked' : ''}`, text: checked ? '✓' : '' })
                      : el('button', {
                          type: 'button',
                          className: `jh-cm-fav-btn${c.fav ? ' is-on' : ''}`,
                          text: c.fav ? '★' : '☆',
                          title: c.fav ? '取消收藏' : '收藏',
                          onClick: (ev) => {
                            ev.stopPropagation();
                            mutateCardMeta(c.key, { fav: !c.fav });
                          },
                        }),
                  ]),
                  el('div', { className: 'jh-cm-card-overlay' }, [
                    el('div', { className: 'jh-cm-chip-row' }, [
                      el('span', { className: `jh-cm-pill ${tokLevelClass(c.tokens?.total)}`, text: `${formatTok(c.tokens?.total)} tok` }),
                      ...(c.radar?.stack || []).slice(0, 1).map((st) => el('span', { className: 'jh-cm-pill', text: st })),
                      (c.greetings?.length || 1) > 1
                        ? el('span', { className: 'jh-cm-pill is-sky', text: `${c.greetings.length}开场` })
                        : null,
                    ]),
                    el('div', { className: 'jh-cm-card-name', text: c.name }),
                    c.aiOverview ? el('div', { className: 'jh-cm-card-overview', text: c.aiOverview }) : null,
                    el('div', { className: 'jh-cm-card-tags-foot' }, [
                      el(
                        'div',
                        { className: 'jh-cm-chip-row' },
                        shownTags.map((t) =>
                          el('span', { className: 'jh-cm-mini-tag' }, [
                            el('span', { className: 'jh-cm-tag-dot', style: { backgroundColor: t.color } }),
                            el('span', { text: t.name }),
                          ]),
                        ),
                      ),
                      c.rating > 0 ? el('span', { className: 'jh-cm-stars-mini', text: `${c.rating}★` }) : null,
                    ]),
                  ]),
                ],
              ),
              el('div', { className: 'jh-cm-card-foot' }, [
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-primary is-xs is-grow',
                  text: '游玩',
                  onClick: () => playManagedCard(c),
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-xs',
                  text: '详情',
                  onClick: () => openDetailForCard(c, 'overview'),
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-cm-btn is-danger is-xs',
                  text: '删除',
                  title: '安全删除此角色卡（需二次确认）',
                  onClick: () => deleteManagedCard(c),
                }),
              ]),
            ],
          );
          gridEl.appendChild(cardNode);
        }
        stack.appendChild(gridEl);
      }
      contentArea = stack;
    }

    // 渲染批量底部栏
    if (batchBarEl) {
      batchBarEl.hidden = !batchMode;
      batchBarEl.textContent = '';
      if (batchMode) {
        const selectedCards = allCards.filter((c) => selectedCardKeys.has(c.key));
        const tagPickSel = el(
          'select',
          { className: 'jh-cm-select' },
          [
            el('option', { value: '', text: '选择要批量打上的标签…' }),
            ...(managerState.tags || []).map((t) => el('option', { value: t.id, text: t.name })),
          ],
        );

        batchBarEl.appendChild(
          el('div', { className: 'jh-cm-inline-row' }, [
            el('span', { className: 'jh-cm-pill is-accent', text: `已选 ${selectedCards.length} 张` }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '全选当前',
              onClick: () => {
                filtered.forEach((c) => selectedCardKeys.add(c.key));
                render();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '清空',
              onClick: () => {
                selectedCardKeys.clear();
                render();
              },
            }),
          ]),
        );
        batchBarEl.appendChild(
          el('div', { className: 'jh-cm-inline-row is-wrap' }, [
            tagPickSel,
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '批量打标',
              onClick: () => {
                const tid = tagPickSel.value;
                if (!selectedCards.length || !tid) return toast('请先勾选卡片并选择标签', 'error');
                persistStatePatch((draft) => {
                  applyBatchCardMutation(draft, Array.from(selectedCardKeys), { type: 'add_tag', tagId: tid });
                  return draft;
                });
                toast(`已为 ${selectedCards.length} 张卡打上所选标签`);
                render();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-ai is-xs',
              text: 'AI 批量简介',
              onClick: () => {
                if (!selectedCards.length) return toast('请先勾选至少一张卡片', 'error');
                openAiFactory('overview', null, selectedCards);
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '批量收藏',
              onClick: () => {
                if (!selectedCards.length) return toast('请先勾选卡片', 'error');
                persistStatePatch((draft) => {
                  applyBatchCardMutation(draft, Array.from(selectedCardKeys), { type: 'set_fav', value: true });
                  return draft;
                });
                toast(`已收藏 ${selectedCards.length} 张卡`);
                render();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '批量隐藏',
              onClick: () => {
                if (!selectedCards.length) return toast('请先勾选卡片', 'error');
                persistStatePatch((draft) => {
                  applyBatchCardMutation(draft, Array.from(selectedCardKeys), { type: 'set_hidden', value: true });
                  return draft;
                });
                selectedCardKeys.clear();
                toast('已移入隐藏分类');
                render();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-danger is-xs',
              text: '安全删除',
              onClick: async () => {
                if (!selectedCards.length) return toast('请先勾选卡片', 'error');
                const conf = await openConfirmSheet(rootEl, {
                  title: `危险操作：批量删除 ${selectedCards.length} 张角色卡`,
                  message: `确定永久删除所选的 ${selectedCards.length} 张角色卡吗？此操作无法撤销。`,
                  checkboxLabel: '同时删除这些卡片的历史聊天记录',
                  checkboxDefault: false,
                  confirmText: '确认批量删除',
                  danger: true,
                });
                if (!conf.confirmed) return;
                let okCnt = 0;
                for (const sc of selectedCards) {
                  const r = await hostInstance?.deleteCharacterCard?.({
                    characterIndex: sc.characterIndex,
                    avatar: sc.avatar,
                    deleteChats: conf.checked,
                  });
                  if (r?.ok) okCnt += 1;
                }
                selectedCardKeys.clear();
                toast(`批量删除完成：成功 ${okCnt}/${selectedCards.length}`);
                await hostInstance?.forceRefreshLibrary?.();
                render();
              },
            }),
          ]),
        );
      }
    }

    return el('div', { className: 'jh-cm-shell' }, [
      sidebarNode,
      el('div', { className: 'jh-cm-workspace' }, [topStrip, toolbar, presetRow, contentArea]),
    ]);
  }

  async function render() {
    if (!visible) return;
    const root = ensureRoot();
    const mySeq = ++renderSeq;

    const stState = api?.shell?.getState?.()?.data || {};
    if (skinSelectEl && skinSelectEl.value !== (stState.skin || 'auto')) {
      skinSelectEl.value = stState.skin || 'auto';
    }

    const res = await api?.shell?.getLobbyData?.().catch(() => null);
    if (mySeq !== renderSeq || !visible) return;
    const lobby =
      res?.ok && res.data
        ? res.data
        : {
            inSillyTavern: false,
            inGroupChat: false,
            hasActiveChat: false,
            installedCount: 0,
            activeReleaseCount: Object.values(CARD_REGISTRY).filter((c) => !c.planned).length,
            plannedCount: Object.values(CARD_REGISTRY).filter((c) => c.planned).length,
            achievements: { unlocked: 0, total: 0 },
            heroCard: null,
            entries: [],
            thirdPartyCards: [],
          };

    await syncManagedLibrary(lobby);
    if (mySeq !== renderSeq || !visible) return;

    root.dataset.lobbyMode = activeMode;
    if (tabLauncherBtn) tabLauncherBtn.className = `jh-cm-mode-btn${activeMode === 'launcher' ? ' is-active' : ''}`;
    if (tabManagerBtn) tabManagerBtn.className = `jh-cm-mode-btn${activeMode === 'manager' ? ' is-active' : ''}`;
    if (totalBadgeEl) totalBadgeEl.textContent = String(cachedLibrary.cards.filter((c) => !c.hidden).length);
    if (returnStageBtn && activeMode === 'manager') returnStageBtn.hidden = !lobby.hasActiveChat;

    const offsets = Array.from(bodyEl.querySelectorAll?.('.jh-lobby-grid') || [], (g) => g.scrollLeft);
    bodyEl.textContent = '';

    if (activeMode === 'manager') {
      if (batchBarEl) batchBarEl.hidden = !batchMode;
      bodyEl.appendChild(renderManagerMode());
    } else {
      if (batchBarEl) batchBarEl.hidden = true;
      bodyEl.appendChild(renderLauncherMode(lobby, root));
      if (lobby.achievements?.total) {
        bodyEl.appendChild(
          el('div', {
            className: 'jh-lobby-achievements',
            text: '万世留痕  ·  成就 ' + lobby.achievements.unlocked + ' / ' + lobby.achievements.total,
          }),
        );
      }
      Array.from(bodyEl.querySelectorAll?.('.jh-lobby-grid') || []).forEach((g, i) => {
        g.scrollLeft = offsets[i] || 0;
      });
    }
  }

  function show() {
    ensureStyleSheet('lobby_manager').catch(() => {});
    const root = ensureRoot();
    visible = true;
    root.hidden = false;
    render();
  }

  function hide() {
    visible = false;
    previewId = null;
    expandedCardId = null;
    if (rootEl) rootEl.hidden = true;
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function refresh() {
    if (visible) render();
  }

  function destroy() {
    hide();
    pastChatsCache.clear();
    if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    rootEl = null;
    bodyEl = null;
    batchBarEl = null;
    skinSelectEl = null;
    returnStageBtn = null;
    tabLauncherBtn = null;
    tabManagerBtn = null;
    totalBadgeEl = null;
  }

  return {
    show,
    hide,
    refresh,
    setMode: switchLobbyMode,
    isVisible: () => visible,
    destroy,
  };
}
