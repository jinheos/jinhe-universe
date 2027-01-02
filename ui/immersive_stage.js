import { createAppearancePanel } from './reading_appearance.js';
import { watchStageComposer } from './composer_guard.js';
import { ensureStyleSheet, isStyleLoaded } from '../core/style_loader.js';
import { inkIcon, resolveCardCoverUrl, volumeArt } from './scroll_art.js';
import { getCountyFallbackBackdropUrl } from '../core/county_scene_pool.js';
import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { resolveAncientBuiltinPortrait } from '../core/card_profiles.js';
/**
 * 金河宇宙 OS 7.0 · 电影级场景沉浸对话舞台 & 壳层总控器（纯 DOM，零 innerHTML）
 *
 * 架构红线：
 * 1. 非破坏性 CSS 定位接管（Overlay Framing）：严禁搬移或销毁酒馆原生 #chat DOM，
 *    仅通过 body.jh-immersive-* 类名控制视口框定，退出沉浸模式时 100% 清理零残留；
 * 2. 一架多韵、按卡自动显隐：按当前角色卡能力自动切换满屏世界底图、雨夜霓虹/古渡/校园/暗绯配色
 *    与左侧工具栏可见项，不适合本卡的功能自动隐藏；
 * 3. 零额外模型偷跑：底部行动灵感结合最新楼层真实剧情与在场人物 0 耗动态生成，点击仅填入输入框；
 * 4. 移动端（<= 767px）固定底部 5 Tab：剧情 | 人物 | 地图 | 手机 | 更多。
 */

import {
  computeKeyboardInsetPx,
  defaultReadingPrefs,
  extractSessionSummary,
  formatStageStatusLine,
  normalizeReadingPrefs,
  resolveEffectiveShellSkin,
  resolveOs7Theme,
  resolveStageBackdropUrl,
  resolveStageFeatureVisibility,
  shouldSendOnEnterKey,
} from '../core/shell_engine.js';
import {
  captureFocusTrigger,
  captureInputFocusState,
  restoreFocus,
  restoreInputFocusState,
} from './modal_a11y.js';
import { renderWanxiangView } from './wanxiang_view.js';
import { renderTingfengView } from './tingfeng_view.js';
import { renderJournalView } from './journal_view.js';
import { renderCollectionHallView } from './collection_hall_view.js';
import { createAtlasView } from './atlas_view.js';
import { createImmersiveLobby } from './immersive_lobby.js';
import { createGlobalHudBar } from './global_hud_bar.js';
import { createPhoneShell } from './phone_shell.js';
import { createStoryPortraitDirector } from './story_portrait_director.js';
import { renderUniversalApp } from './phone_universal_apps.js';
import { renderUniversalMapView } from './universal_map_view.js';
import {
  fillActiveComposer,
  isSyncingComposerFromBridge,
  registerImmersiveComposer,
} from './composer_bridge.js';

const BODY_SHELL_CLASSES = Object.freeze([
  'jh-immersive-active',
  'jh-immersive-lobby',
  'jh-immersive-stage',
  'jh-read-novel',
  'jh-read-chat',
  'jh-stage-side-open',
  'jh-stage-side-atlas',
  'jh-stage-mobile-sheet-open',
  'jh-stage-quiet',
  'jh-stage-wide',
  'jh-stage-scroll',
  'jh-stage-half',
  'jh-stage-scenery',
  'jh-stage-has-cast',
  'jh-suppress-floor-hud',
  'jh-phone-open',
  'jh-keyboard-open',
]);

const READING_FONT_CSS_MAP = Object.freeze({
  system: 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
  serif: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif',
  sans: '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif',
});

const READING_CSS_VARS = Object.freeze([
  '--jh-read-font-size',
  '--jh-read-line-height',
  '--jh-read-measure',
  '--jh-read-font-family',
  '--jh-read-zoom',
  '--jh-kb-inset',
]);

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = v === null || v === undefined ? '' : String(v);
    else if (k === 'disabled' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && v && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== null && v !== undefined && v !== false) {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const DESKTOP_SIDE_BUTTONS = Object.freeze([
  { id: 'actors', label: '人物' },
  { id: 'atlas', label: '舆图' },
  { id: 'journal', label: '留痕' },
  { id: 'wind', label: '听风' },
  { id: 'more', label: '扩展' },
]);

const MOBILE_TAB_DEFS = Object.freeze([
  { id: 'story', icon: '📖', label: '剧情' },
  { id: 'actors', icon: '👤', label: '人物' },
  { id: 'atlas', icon: '🗺', label: '地图' },
  { id: 'phone', icon: '📱', label: '手机' },
  { id: 'more', icon: '⋯', label: '更多' },
]);

export function createImmersiveStage({
  api,
  getSession,
  onGoLobby,
  onExitImmersive,
  onOpenHub,
  onOpenMediaForActor,
  onOpenMediaForMoment,
  onToggleFloorIllust,
  onLayerOpen,
  onToast,
} = {}) {
  let rootEl = null;
  let backdropEl = null;
  let backdropImgEl = null;
  let sceneryExitBtn = null;
  let topClockEl = null;
  let topLocBtn = null;
  let topEraEl = null;
  let railEl = null;
  let castDockEl = null;
  let wideBtn = null;
  let sceneryBtn = null;
  let cardTitleEl = null;
  let statusLineEl = null;
  let islandEl = null;
  let islandCompactTitleEl = null;
  let islandCompactStatusEl = null;
  let islandGenTextEl = null;
  let islandTakeoverBtn = null;
  let islandActionIdeasBtn = null;
  let islandExpanded = false;
  let isWideMode = false;
  let isSceneryMode = false;
  let globalHudBar = null;
  let phoneShell = null;
  let storyPortraitDirector = null;
  let portraitModeBtn = null;
  let dialectBtn = null;
  let readNovelBtn = null;
  let unregisterComposerBridge = null;
  let hostInputMirrorCleanup = null;
  let readChatBtn = null;
  let sidePaneEl = null;
  let sidePaneTitleEl = null;
  let sidePaneBodyEl = null;
  let capsulesWrapEl = null;
  let capsulesListEl = null;
  let capsulesToggleBtn = null;
  const appearance = createAppearancePanel({ el, getSession, toast, refresh: syncHeaderAndReadingMode });
  let composerGuard = null;
  let inputEl = null;
  let sendStopBtn = null;
  let mobileSheetEl = null;
  let mobileSheetTitleEl = null;
  let mobileSheetBodyEl = null;
  let visible = false;
  let capsuleSeed = 0;
  let sceneSeed = Math.floor(Math.random() * 97);
  let lastSceneLocationKey = '';
  let lastStageSessionKey = '';
  let sideRenderSeq = 0;
  let mobileRenderSeq = 0;
  let atlasViewInstance = null;
  let isComposingIme = false;
  let lastCompositionEndAt = 0;
  let sendInFlight = false;
  let savedChatScrollTop = null;
  let savedInputFocus = null;
  let savedOverlayFocus = null;
  let vvCleanup = null;
  let composerObserver = null;
  function measureComposer() {
    const node = rootEl?.querySelector?.('.jh-stage-composer');
    const height = Math.ceil(node?.getBoundingClientRect?.().height || 0);
    if (visible && height) document.body.style?.setProperty?.('--jh-composer-height', height + 'px');
    return node;
  }

  function toast(msg, kind = 'info') {
    if (typeof onToast === 'function') onToast(msg, kind);
  }

  function getAtlasView() {
    if (!atlasViewInstance) {
      atlasViewInstance = createAtlasView({
        api,
        getSession,
        toast,
      });
    }
    return atlasViewInstance;
  }

  function autoResizeInput() {
    if (!inputEl || !inputEl.style) return;
    inputEl.style.height = 'auto';
    const nextH = Math.min(132, Math.max(40, inputEl.scrollHeight || 40));
    inputEl.style.height = `${nextH}px`;
    if (visible && !composerObserver) measureComposer();
  }

  function captureReadingAndFocus() {
    if (typeof document === 'undefined') return;
    const chatEl = document.getElementById?.('chat');
    if (chatEl && typeof chatEl.scrollTop === 'number' && Number.isFinite(chatEl.scrollTop)) {
      savedChatScrollTop = chatEl.scrollTop;
    }
    const focusSnap = captureInputFocusState(inputEl);
    if (focusSnap) savedInputFocus = focusSnap;
  }

  function restoreReadingAndFocus({ preferHostInput = false } = {}) {
    if (typeof document === 'undefined') return;
    const chatEl = document.getElementById?.('chat');
    if (chatEl && savedChatScrollTop !== null && typeof savedChatScrollTop === 'number') {
      chatEl.scrollTop = savedChatScrollTop;
    }
    if (preferHostInput) {
      const hostInput = document.getElementById?.('send_textarea');
      const draft = String(inputEl?.value || '');
      if (hostInput && draft && !String(hostInput.value || '').trim()) {
        hostInput.value = draft;
      }
      if (hostInput && savedInputFocus?.wasFocused) {
        restoreInputFocusState({ ...savedInputFocus, element: hostInput }, hostInput);
      }
      return;
    }
    if (savedInputFocus?.wasFocused && inputEl && inputEl.isConnected !== false) {
      restoreInputFocusState({ ...savedInputFocus, element: inputEl }, inputEl);
    }
  }

  async function handleSendOrStop() {
    const generating = Boolean(api?.shell?.isGenerating?.());
    if (generating) {
      const r = await api?.shell?.stopGeneration?.();
      if (!r?.ok) toast(r?.error?.message || '停止生成失败', 'error');
      syncGeneratingUi();
      return;
    }
    if (sendInFlight) return;
    const text = String(inputEl?.value || '').trim();
    if (!text) return;
    sendInFlight = true;
    try {
      const res = await api?.shell?.sendMessage?.(text);
      if (!res?.ok) {
        toast(res?.error?.message || '发送失败', 'error');
        return;
      }
      if (inputEl) {
        inputEl.value = '';
        autoResizeInput();
      }
    } finally {
      sendInFlight = false;
    }
  }

  async function handleRegenerate() {
    const r = await api?.shell?.regenerateLast?.();
    if (!r?.ok) toast(r?.error?.message || '重抽失败', 'error');
  }

  function renderCapsules() {
    if (!capsulesListEl || !capsulesWrapEl) return;
    const st = api?.shell?.getState?.()?.data || {};
    const showIdeas = Boolean(st.showActionIdeas);
    if (!showIdeas) {
      if (capsulesToggleBtn) {
        capsulesToggleBtn.hidden = true;
        capsulesToggleBtn.classList.remove('is-active');
        capsulesToggleBtn.setAttribute('aria-expanded', 'false');
      }
      capsulesWrapEl.classList.add('is-collapsed');
      capsulesWrapEl.hidden = true;
      capsulesListEl.hidden = true;
      return;
    }
    if (capsulesToggleBtn) capsulesToggleBtn.hidden = false;
    const collapsed = Boolean(st.capsulesCollapsed);
    capsulesWrapEl.classList.toggle('is-collapsed', collapsed);
    if (capsulesToggleBtn) {
      capsulesToggleBtn.textContent = collapsed ? '✦ 灵感' : '收起灵感';
      capsulesToggleBtn.classList.toggle('is-active', !collapsed);
    }
    capsulesToggleBtn?.setAttribute('aria-expanded', String(!collapsed));
    capsulesListEl.hidden = collapsed;
    capsulesWrapEl.hidden = collapsed;
    if (collapsed && capsulesListEl.childElementCount) return;
    const res = api?.shell?.getQuickCapsules?.({ seedOffset: capsuleSeed });
    const items = res?.ok && Array.isArray(res.data?.capsules) ? res.data.capsules : [];
    capsulesListEl.textContent = '';
    for (const cap of items) {
      capsulesListEl.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-stage-capsule-btn',
          title: cap.prompt,
          onClick: () => {
            fillActiveComposer(cap.prompt, {
              append: false,
              focus: true,
              onToast: toast,
              toastMsg: '已填入输入框，可微调后再发送',
            });
          },
        }, [
          el('span', { className: 'jh-stage-capsule-kind', text: cap.kind }),
          el('span', { className: 'jh-stage-capsule-title', text: cap.title }),
        ]),
      );
    }
  }

  async function renderPaneContent(container, paneId, seqGetter, isCurrentSeq) {
    const stage = el('div', { className: 'jh-stage-pane-inner' });
    const sess = typeof getSession === 'function' ? getSession() : {};
    const isThirdParty = !sess?.cardId;
    const vis = resolveStageFeatureVisibility(sess);
    if (isThirdParty && !({ actors: vis.showActors, atlas: vis.showAtlas, more: vis.showMore })[paneId]) {
      container.replaceChildren();
      return;
    }
    if (paneId === 'actors') {
      await renderWanxiangView(stage, {
        api,
        compact: true,
        getSession,
        onOpenPhone: (appId) => openPhoneDevice(appId || 'home'),
        onNavigate: (target) => {
          if (target === 'tingfeng' || target === 'wind') openPanel('wind');
          else if (target === 'journal') openPanel('journal');
          else if (target === 'atlas') openPanel('atlas');
          else if (typeof onOpenHub === 'function') onOpenHub(target);
        },
        onOpenMediaForActor: (actor) => {
          if (typeof onOpenMediaForActor === 'function') onOpenMediaForActor(actor);
          else if (typeof onOpenHub === 'function') onOpenHub('media');
        },
        onToast: toast,
      });
    } else if (paneId === 'atlas') {
      if (isThirdParty) {
        renderUniversalMapView(stage, { api, getSession, toast });
      } else {
        const av = getAtlasView();
        if (typeof av?.renderInto === 'function') {
          await av.renderInto(stage);
        } else if (typeof av?.render === 'function') {
          await av.render(stage);
        } else {
          stage.appendChild(
            el('div', { className: 'jh-stage-pane-fallback' }, [
              el('p', { text: '点击下方按钮展开完整 2.5D / 全球万世舆图。' }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-primary',
                text: '打开万世舆图',
                onClick: () => onOpenHub?.('atlas'),
              }),
            ]),
          );
        }
      }
    } else if (paneId === 'journal') {
      await renderJournalView(stage, {
        api,
        compact: true,
        getSession,
        onNavigate: (target) => onOpenHub?.(target),
        onToggleFloorIllust,
        onOpenMediaForMoment: (moment) => {
          if (typeof onOpenMediaForMoment === 'function') onOpenMediaForMoment(moment);
          else if (typeof onOpenHub === 'function') onOpenHub('media');
        },
        onRefresh: () => syncSidePane(),
        onToast: toast,
      });
    } else if (paneId === 'wind') {
      await renderTingfengView(stage, {
        api,
        compact: true,
        getSession,
        onRefresh: () => syncSidePane(),
        onToast: toast,
      });
    } else if (paneId === 'more') {
      if (isThirdParty) {
        const rerenderMore = () => {
          syncSidePane();
          syncMobileSheet();
        };
        const notesRes = renderUniversalApp('u8_notes', { session: sess }, { api, rerender: rerenderMore, toast });
        const placesRes = renderUniversalApp('u8_places', { session: sess }, { api, rerender: rerenderMore, toast });
        const quickRow = el('div', { className: 'jh-row-actions', style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;' }, [
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary', text: '立绘画廊', onClick: () => openPhoneDevice('u8_portrait') }),
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '居所布置', onClick: () => openPhoneDevice('u8_home') }),
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '增强副本', onClick: () => openPhoneDevice('u8_copy') }),
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '适配工坊', onClick: () => openPhoneDevice('u8_workshop') }),
        ]);
        const shortcuts = ['portrait','home','apps','apps'];
        Array.from(quickRow.children).forEach((node, i) => {
          if (!vis.showPhone || !sess.universalFeatures?.includes(shortcuts[i])) node.remove();
        });
        stage.appendChild(quickRow);
        if (notesRes?.node) stage.appendChild(notesRes.node);
        if (placesRes?.node) stage.appendChild(placesRes.node);
      } else {
        // OS 7.0 第 4 阶段：四殿视觉 RPG 典藏馆（由 stage 注入 OS 7.0 四层 DLC 状态读写适配器）
        const dlcBridge = {
          async loadLifecycle() {
            if (!api?.os7Runtime?.getDlcLifecycleState) return null;
            try {
              const lcRes = await api.os7Runtime.getDlcLifecycleState();
              return lcRes?.ok && lcRes.data?.lifecycleState ? lcRes.data.lifecycleState : null;
            } catch {
              return null;
            }
          },
          async toggleSessionDlc({ lifecycleState, cardId, saveId, dlcId, enabled }) {
            if (lifecycleState && api?.dlc?.setSessionEnabled && api?.os7Runtime?.saveDlcLifecycleState) {
              const res = api.dlc.setSessionEnabled({ lifecycleState, cardId, saveId, dlcId, enabled });
              if (!res?.ok) return res;
              await api.os7Runtime.saveDlcLifecycleState({ lifecycleState: res.data.lifecycleState });
              return res;
            }
            return api?.dlc?.setEnabled?.({ cardId, dlcId, enabled }) || { ok: false };
          },
        };
        // 保留 livingWorldToggle / dlcToggle 契约标记
        await renderCollectionHallView(stage, {
          api,
          dlcBridge,
          getSession,
          toast,
          openPanel,
          onOpenHub,
          syncSidePane,
          syncMobileSheet,
          isAlive: () => isCurrentSeq(seqGetter()) && typeof document !== 'undefined',
        });
      }
    }

    if (!isCurrentSeq(seqGetter())) return;
    container.textContent = '';
    container.appendChild(stage);
  }

  async function syncSidePane() {
    if (!sidePaneEl || !sidePaneBodyEl || !visible) return;
    const st = api?.shell?.getState?.()?.data || {};
    const pane = st.sidePane || 'none';
    const open = pane !== 'none' && ['actors', 'atlas', 'journal', 'wind', 'more'].includes(pane);
    sidePaneEl.hidden = !open;
    document.body?.classList?.toggle('jh-stage-side-open', open);
    document.body?.classList?.toggle('jh-stage-side-atlas', Boolean(open && pane === 'atlas'));
    const fullMapBtn = sidePaneEl.querySelector?.('.jh-side-fullmap-btn');
    if (fullMapBtn) fullMapBtn.hidden = true;

    rootEl?.querySelectorAll?.('.jh-stage-side-btn, .jh-nav-btn')?.forEach((btn) => {
      const targetId = btn.dataset.sidePane || btn.dataset.navId;
      btn.classList.toggle('is-active', targetId === pane);
    });

    if (!open) {
      sidePaneBodyEl.textContent = '';
      return;
    }

    const curSess = typeof getSession === 'function' ? getSession() : {};
    const curVis = resolveStageFeatureVisibility(curSess);
    const titles = curSess?.cardId
      ? { actors: '人物志 · 档案与生理', atlas: '大世界 · 万世舆图', journal: '随身留痕', wind: '世间听风', more: '典藏与剧本扩展' }
      : {
          actors: `${curVis.actorsLabel} · 此刻状态`,
          atlas: `${curVis.atlasLabel || '大地图'} · 交互舆图`,
          journal: '本档手记',
          wind: '动态',
          more: `${curVis.moreLabel} · 本档手账`,
        };
    if (sidePaneTitleEl) sidePaneTitleEl.textContent = titles[pane] || '金河侧栏';
    const mySeq = ++sideRenderSeq;
    await renderPaneContent(sidePaneBodyEl, pane, () => mySeq, (s) => s === sideRenderSeq && visible);
  }

  async function syncMobileSheet() {
    if (!mobileSheetEl || !mobileSheetBodyEl || !visible) return;
    const st = api?.shell?.getState?.()?.data || {};
    const tab = st.mobileTab || 'story';

    rootEl?.querySelectorAll?.('.jh-stage-mobile-tab')?.forEach((btn) => {
      const active = btn.dataset.mobileTab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const open = tab !== 'story' && tab !== 'phone';
    mobileSheetEl.hidden = !open;
    document.body?.classList?.toggle('jh-stage-mobile-sheet-open', open);
    if (!open) {
      mobileSheetBodyEl.textContent = '';
      return;
    }

    const curSess = typeof getSession === 'function' ? getSession() : {};
    const curVis = resolveStageFeatureVisibility(curSess);
    const titles = curSess?.cardId
      ? { actors: '人物与此刻', atlas: '万世舆图', more: '金河宇宙功能' }
      : { actors: `${curVis.actorsLabel} · 此刻状态`, atlas: `${curVis.atlasLabel || '大地图'} · 交互舆图`, more: `${curVis.moreLabel} · 本档手账` };
    if (mobileSheetTitleEl) mobileSheetTitleEl.textContent = titles[tab] || '金河宇宙';
    const mySeq = ++mobileRenderSeq;
    await renderPaneContent(mobileSheetBodyEl, tab, () => mySeq, (s) => s === mobileRenderSeq && visible);
  }

  function ensurePhoneShell() {
    if (!phoneShell) {
      phoneShell = createPhoneShell({
        api,
        onFillInput: (text) => {
          fillActiveComposer(text, { append: true, focus: true });
        },
        onOpenSidePane: (paneId) => openPanel(paneId),
        onOpenHub,
        onLayerOpen,
        onToast: toast,
      });
    }
    return phoneShell;
  }

  function openPhoneDevice(appId = 'home', { force = false } = {}) {
    const sess = typeof getSession === 'function' ? getSession() : {};
    const vis = resolveStageFeatureVisibility(sess);
    if (!force && !sess?.cardId && !vis.showPhone) return;
    const resolvedApp = appId === 'home' && vis.defaultToolApp ? vis.defaultToolApp : appId;
    const shell = ensurePhoneShell();
    shell.show({ appId: resolvedApp });
  }

  // 共用选单和状态栏须按当前视口分发。窄屏不挂载桌面侧栏。
  function openPanel(id, toggle = false) {
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width:767px)')?.matches) {
      if (id === 'wind' || id === 'journal') {
        api?.shell?.setMobileTab?.('story');
        onOpenHub?.(id === 'wind' ? 'tingfeng' : 'journal');
        return;
      }
      api?.shell?.setMobileTab?.(id);
    } else if (toggle) {
      api?.shell?.setSidePane?.(id);
    } else {
      api?.shell?.setSidePaneExact?.(id);
    }
    onLayerOpen?.();
  }

  function handleMobileTabClick(tabId) {
    if (tabId === 'phone') {
      api?.shell?.setMobileTab?.('story');
      openPhoneDevice('home');
      return;
    }
    const cur = api?.shell?.getState?.()?.data?.mobileTab || 'story';
    const next = cur === tabId && tabId !== 'story' ? 'story' : tabId;
    api?.shell?.setMobileTab?.(next);
    if (next !== 'story' && typeof onLayerOpen === 'function') {
      onLayerOpen();
    }
  }

  function syncIslandState() {
    if (!islandEl) return;
    const generating = Boolean(api?.shell?.isGenerating?.());
    const nextState = islandExpanded ? 'expanded' : generating ? 'generating' : 'compact';
    islandEl.dataset.islandState = nextState;
    islandEl.setAttribute('aria-expanded', String(islandExpanded));
    islandEl.querySelectorAll?.('.jh-island-view')?.forEach((view) => {
      view.classList.toggle('is-active', view.dataset.islandView === nextState);
      view.inert = view.dataset.islandView !== nextState;
    });
  }

  function setIslandExpanded(next) {
    const target = Boolean(next);
    if (target && !islandExpanded) {
      savedOverlayFocus = captureFocusTrigger();
    }
    const wasOpen = islandExpanded;
    islandExpanded = target;
    syncIslandState();
    if (islandExpanded && typeof onLayerOpen === 'function') onLayerOpen();
    if (!islandExpanded && wasOpen && savedOverlayFocus) {
      const prev = savedOverlayFocus;
      savedOverlayFocus = null;
      restoreFocus(prev);
    }
  }

  function syncGeneratingUi() {
    composerGuard?.schedule();
    const generating = Boolean(api?.shell?.isGenerating?.());
    if (sendStopBtn) {
      sendStopBtn.textContent = generating ? '■ 停止' : '发送';
      sendStopBtn.classList.toggle('is-stopping', generating);
      sendStopBtn.title = generating ? '停止当前 AI 生成' : '发送消息给当前角色卡';
    }
    if (islandGenTextEl) {
      const title = cardTitleEl?.textContent || '当前世界';
      islandGenTextEl.textContent = `正在推演「${title}」剧情…`;
    }
    syncIslandState();
  }

  function renderAdaptiveNav(sess, activePane) {
    if (!railEl) return;
    const vis = resolveStageFeatureVisibility(sess);
    const items = [];
    if (vis.showActors) items.push({ id: 'actors', icon: 'people', label: vis.actorsLabel || '人物志', action: () => openPanel('actors', true) });
    if (vis.showAtlas) items.push({ id: 'atlas', icon: 'map', label: vis.atlasLabel || '大世界', action: () => openPanel('atlas', true) });
    if (vis.showPhone || vis.showFamilyHub) items.push({ id: 'phone', icon: vis.showFamilyHub ? 'journal' : 'phone', label: vis.phoneLabel, action: () => openPhoneDevice('home') });
    if (sess?.cardId || vis.showMore) items.push({ id: 'more', icon: 'more', label: vis.moreLabel || '典藏', action: () => openPanel('more', true) });

    railEl.textContent = '';
    for (const item of items) {
      const btn = el('button', {
        type: 'button',
        className: `jh-nav-btn${activePane === item.id ? ' is-active' : ''}`,
        dataset: { navId: item.id },
        title: item.label,
        onClick: item.action,
      }, [
        el('span', { className: 'jh-nav-icon', 'aria-hidden': 'true' }, [inkIcon(item.icon, item.label.slice(0, 1))]),
        el('span', { className: 'jh-nav-lbl', text: item.label }),
      ]);
      railEl.appendChild(btn);
    }

    // 同步手机端底部 5 Tab 文本（第三方卡自动按题材变形）
    const mobileLabels = sess?.cardId
      ? { story: '剧情', actors: vis.actorsLabel || '人物', atlas: vis.atlasLabel || '地图', phone: vis.phoneLabel || '手机', more: vis.moreLabel || '更多' }
      : { story: '剧情', actors: (vis.actorsLabel || '人物').slice(0, 3), atlas: (vis.atlasLabel || '地图').slice(0, 3), phone: (vis.phoneLabel || '随身').slice(0, 3), more: (vis.moreLabel || '手账').slice(0, 3) };
    rootEl?.querySelectorAll?.('.jh-stage-mobile-tab')?.forEach((tabBtn) => {
      const id = tabBtn.dataset.mobileTab;
      const shown = sess?.cardId || ({ actors: vis.showActors, atlas: vis.showAtlas, phone: vis.showPhone, more: vis.showMore, story: true })[id];
      tabBtn.style.display = shown ? '' : 'none';
      const lblNode = tabBtn.querySelector?.('.jh-stage-mobile-lbl');
      if (lblNode && mobileLabels[id]) lblNode.textContent = mobileLabels[id];
    });
  }

  function renderCastDock(snap) {
    if (!castDockEl) return;
    const cast = Array.isArray(snap?.cast) ? snap.cast : [];
    const hasCast = cast.length > 0;
    castDockEl.hidden = !hasCast;
    document.body?.classList?.toggle('jh-stage-has-cast', Boolean(visible && hasCast));
    castDockEl.textContent = '';
    if (!hasCast) return;

    castDockEl.appendChild(
      el('div', { className: 'jh-cast-dock-badge', text: `在场 ${cast.length} 人` }),
    );
    const track = el('div', { className: 'jh-cast-dock-track' });
    const sess = typeof getSession === 'function' ? getSession() : {};
    for (const actor of cast.slice(0, 6)) {
      const packPicked = api?.media?.pickPortrait?.({ character: actor?.name, kind: 'sfw' })?.data?.url || '';
      const builtinPortrait = sess?.cardId === 'jinhe.modern.county'
        ? resolveCountyBuiltinPortrait(actor?.name)
        : sess?.cardId === 'jinhe.ancient.family'
          ? resolveAncientBuiltinPortrait(actor?.name)
          : '';
      const avatarSrc = actor?.avatarUrl || actor?.portraitUrl || actor?.profile?.avatarUrl || builtinPortrait || packPicked || '';
      const avatarNode = el('span', { className: 'jh-cast-avatar' }, [
        avatarSrc
          ? el('img', {
              src: avatarSrc,
              alt: '',
              loading: 'lazy',
              decoding: 'async',
              onError: (ev) => ev?.target?.remove?.(),
            })
          : null,
        el('span', { className: 'jh-cast-avatar-init', text: String(actor?.name || '人').slice(0, 1) }),
      ]);

      const phys = actor?.profile?.physiology || null;
      const physBadge = phys && phys.semenVolume > 0
        ? `留存${phys.semenVolume}ml`
        : phys && phys.devDegree > 0
          ? phys.devStage
          : '';
      const moodOrRel = physBadge || actor?.mood || actor?.emotion || actor?.relationLabel || actor?.profile?.relationLabel || actor?.profile?.currentStatus || '';
      const rawMeters = [];
      const meterSrc = Array.isArray(actor?.profile?.meters) && actor.profile.meters.length > 0
        ? actor.profile.meters
        : Array.isArray(actor?.meters)
          ? actor.meters
          : [];
      for (const m of meterSrc.slice(0, 3)) {
        if (m?.label && m?.value !== undefined) rawMeters.push({ label: String(m.label), val: Number(m.value) });
      }
      if (rawMeters.length === 0 && actor?.scores && typeof actor.scores === 'object') {
        for (const [k, v] of Object.entries(actor.scores).slice(0, 2)) {
          if (Number.isFinite(Number(v))) rawMeters.push({ label: k, val: Number(v) });
        }
      }

      const meterRow = rawMeters.length > 0
        ? el('div', { className: 'jh-cast-meters' }, rawMeters.map((m) => {
            const pct = Math.max(0, Math.min(100, Number.isFinite(m.val) ? m.val : 0));
            const fill = el('span', { className: 'jh-cast-meter-fill' });
            if (fill.style) fill.style.width = `${pct}%`;
            return el('span', { className: 'jh-cast-meter' }, [
              el('span', { className: 'jh-cast-meter-lbl', text: m.label.slice(0, 3) }),
              el('span', { className: 'jh-cast-meter-val', text: String(m.val) }),
              el('span', { className: 'jh-cast-meter-bar' }, [fill]),
            ]);
          }))
        : null;

      track.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-cast-chip',
          title: `查看「${actor?.name || '人物'}」详情`,
          onClick: () => openPanel('actors', false),
        }, [
          avatarNode,
          el('div', { className: 'jh-cast-meta' }, [
            el('div', { className: 'jh-cast-head' }, [
              el('strong', { className: 'jh-cast-name', text: actor?.name || '未名' }),
              moodOrRel ? el('span', { className: 'jh-cast-tag', text: String(moodOrRel).slice(0, 8) }) : null,
            ]),
            meterRow,
          ]),
        ]),
      );
    }
    castDockEl.appendChild(track);
  }

  function syncHeaderAndReadingMode() {
    if (!rootEl || !visible) return;
    const st = api?.shell?.getState?.()?.data || {};
    const sess = typeof getSession === 'function' ? getSession() : {};
    const snap = api?.wanxiang?.buildSnapshot?.()?.data || null;
    const summary = extractSessionSummary(sess, snap);
    const vis = resolveStageFeatureVisibility(sess);
    if (!sess?.cardId && !vis.showPhone) phoneShell?.hide?.();
    const curStageSessKey = `${sess?.instanceId || ''}::${sess?.cardId || ''}::${sess?.rawChatId || sess?.chatKey || ''}`;
    if (lastStageSessionKey && curStageSessKey !== lastStageSessionKey) {
      phoneShell?.hide?.();
    }
    lastStageSessionKey = curStageSessKey;
    if (sess?.cardId) {
      api?.shell?.recordCurrentSnapshot?.();
    }
    if (dialectBtn) {
      const isCounty = sess?.cardId === 'jinhe.modern.county';
      dialectBtn.hidden = !isCounty;
      if (isCounty) {
        const dMode = api?.countyControl?.getDialogueLanguage?.()?.data?.mode || 'bilingual';
        const dMap = {
          mandarin: { label: '语:普通话', title: '当前：全员说标准普通话（点击切换：普通话 → 方言+意译 → 纯方言）' },
          dialect: { label: '语:纯方言', title: '当前：人物方言原声（点击切换：纯方言 → 全员普通话）' },
          bilingual: { label: '语:方言双语', title: '当前：方言原声＋普通话意译（点击切换：方言双语 → 全员普通话）' },
        };
        const curD = dMap[dMode] || dMap.bilingual;
        dialectBtn.textContent = curD.label;
        dialectBtn.title = curD.title;
        dialectBtn.classList.toggle('is-active', dMode === 'mandarin');
      }
    }

    const title = sess?.meta?.title || sess?.cardName || '未选择角色卡';
    const shortName = volumeArt({ cardId: sess?.cardId, title }).name;
    const statusText = formatStageStatusLine(summary, title);
    if (cardTitleEl) cardTitleEl.textContent = shortName;
    if (statusLineEl) statusLineEl.textContent = statusText;
    if (islandCompactTitleEl) islandCompactTitleEl.textContent = shortName;
    if (islandCompactStatusEl) islandCompactStatusEl.textContent = statusText === title ? vis.stageThemeHint : statusText;

    if (topClockEl) {
      const clockParts = [summary.timeText || summary.dateText || '此刻', summary.weather].filter(Boolean);
      topClockEl.textContent = clockParts.join(' · ');
    }
    if (topLocBtn) {
      topLocBtn.textContent = summary.placeName || shortName;
      topLocBtn.hidden = false;
    }
    if (topEraEl) {
      topEraEl.textContent = vis.stageThemeHint;
    }

    const background = appearance.sync(sess);
    if (backdropImgEl && background !== 'scene') {
      backdropImgEl.removeAttribute?.('src');
    } else if (backdropImgEl) {
      const cardCoverUrl = resolveCardCoverUrl({ avatar: sess?.avatar || '' });
      const curSceneKey = `${sess?.cardId || ''}::${summary.placeName || ''}::${sess?.chatKey || ''}`;
      if (curSceneKey && curSceneKey !== lastSceneLocationKey) {
        lastSceneLocationKey = curSceneKey;
        sceneSeed = Math.floor(Math.random() * 97);
      }
      const nextBg = resolveStageBackdropUrl(sess, {
        timeText: summary.timeText,
        placeId: summary.placeId,
        placeName: summary.placeName,
        cardCoverUrl,
        sceneSeed,
      });
      if (!nextBg) backdropImgEl.removeAttribute?.('src');
      if (nextBg && backdropImgEl.getAttribute('src') !== nextBg) {
        backdropImgEl.dataset.fallbackUsed = '';
        if (backdropImgEl.style) backdropImgEl.style.opacity = '1';
        backdropImgEl.setAttribute('src', nextBg);
      }
    }

    renderAdaptiveNav(sess, st.sidePane || 'none');
    renderCastDock(vis.showActors ? snap : null);

    const readMode = st.readingMode === 'chat' ? 'chat' : 'novel';
    document.body?.classList?.toggle('jh-read-novel', readMode === 'novel');
    document.body?.classList?.toggle('jh-read-chat', readMode === 'chat');
    readNovelBtn?.classList?.toggle('is-active', readMode === 'novel');
    readChatBtn?.classList?.toggle('is-active', readMode === 'chat');
    if (islandTakeoverBtn) {
      islandTakeoverBtn.textContent = st.globalHudTakeover === false ? '底栏状态：关' : '底栏状态：开';
    }
    if (islandActionIdeasBtn) {
      islandActionIdeasBtn.textContent = st.showActionIdeas ? '行动灵感：开' : '行动灵感：关';
    }
    globalHudBar?.sync?.();
    syncGeneratingUi();
  }

  function ensureRoot() {
    if (rootEl) return rootEl;

    cardTitleEl = el('span', { className: 'jh-stage-card-title', text: '金河宇宙', hidden: true });
    statusLineEl = el('div', { className: 'jh-stage-status-line', text: '正在读取当前时空…', hidden: true });
    islandCompactTitleEl = el('span', { className: 'jh-island-world', text: '金河宇宙' });
    islandCompactStatusEl = el('span', { className: 'jh-island-status', text: '卷内选单' });
    islandGenTextEl = el('span', { className: 'jh-island-gen-text', text: '正在推演当前剧情…' });

    const islandCompactView = el('div', { className: 'jh-island-view is-active', dataset: { islandView: 'compact' } }, [
      el('div', { className: 'jh-island-compact-l' }, [
        el('span', { className: 'jh-island-dot', 'aria-hidden': 'true' }),
        islandCompactTitleEl,
      ]),
      islandCompactStatusEl,
      el('span', { className: 'jh-island-chevron', text: '▾', 'aria-hidden': 'true' }),
    ]);

    const islandGenView = el('div', { className: 'jh-island-view', dataset: { islandView: 'generating' } }, [
      el('div', { className: 'jh-island-gen-l' }, [
        el('span', { className: 'jh-island-wave', 'aria-hidden': 'true' }, [
          el('span'),
          el('span'),
          el('span'),
          el('span'),
        ]),
        islandGenTextEl,
      ]),
      el('button', {
        type: 'button',
        className: 'jh-island-pill-btn is-danger',
        text: '■ 停止',
        onClick: (e) => {
          e.stopPropagation();
          handleSendOrStop();
        },
      }),
    ]);

    const islandExpandedView = el('div', { className: 'jh-island-view jh-island-expanded-wrap', dataset: { islandView: 'expanded' } }, [
      el('div', { className: 'jh-island-exp-head' }, [
        el('div', { className: 'jh-island-compact-l' }, [
          el('span', { className: 'jh-island-dot', 'aria-hidden': 'true' }),
          el('span', { className: 'jh-island-exp-title', text: '金河宇宙 · 卷内选单' }),
        ]),
        el('button', {
          type: 'button',
          className: 'jh-island-pill-btn',
          text: '收起',
          onClick: (e) => {
            e.stopPropagation();
            setIslandExpanded(false);
          },
        }),
      ]),
      el('div', { className: 'jh-island-exp-grid' }, [
        el('button', {
          type: 'button',
          className: 'jh-island-tile',
          text: '大厅',
          onClick: (e) => {
            e.stopPropagation();
            setIslandExpanded(false);
            onGoLobby?.();
          },
        }),
        ...DESKTOP_SIDE_BUTTONS.map((b) =>
          el('button', {
            type: 'button',
            className: 'jh-island-tile',
            text: b.label,
            onClick: (e) => {
              e.stopPropagation();
              setIslandExpanded(false);
              openPanel(b.id, true);
            },
          }),
        ),
        el('button', {
          type: 'button',
          className: 'jh-island-tile',
          text: '随身机',
          onClick: (e) => {
            e.stopPropagation();
            setIslandExpanded(false);
            openPhoneDevice('home');
          },
        }),
        typeof onOpenHub === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-island-tile',
              text: '大中枢',
              onClick: (e) => {
                e.stopPropagation();
                setIslandExpanded(false);
                onOpenHub('overview');
              },
            })
          : null,
      ]),
      el('div', { className: 'jh-island-exp-foot' }, [
        el('button', {
          type: 'button',
          className: 'jh-island-pill-btn',
          text: 'A−',
          title: '缩小正文字号',
          onClick: (e) => {
            e.stopPropagation();
            const cur = api?.shell?.getReadingPrefs?.()?.data || defaultReadingPrefs();
            api?.shell?.setReadingPrefs?.({ fontSizePx: Math.max(14, (cur.fontSizePx || 18) - 1) });
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-island-pill-btn',
          text: 'A＋',
          title: '放大正文字号',
          onClick: (e) => {
            e.stopPropagation();
            const cur = api?.shell?.getReadingPrefs?.()?.data || defaultReadingPrefs();
            api?.shell?.setReadingPrefs?.({ fontSizePx: Math.min(26, (cur.fontSizePx || 18) + 1) });
          },
        }),
        (islandTakeoverBtn = el('button', {
          type: 'button',
          className: 'jh-island-pill-btn',
          text: '0层状态栏：开',
          onClick: (e) => {
            e.stopPropagation();
            const cur = api?.shell?.getState?.()?.data?.globalHudTakeover !== false;
            api?.shell?.setGlobalHudTakeover?.(!cur);
            globalHudBar?.sync?.({ force: true });
            syncHeaderAndReadingMode();
          },
        })),
        (islandActionIdeasBtn = el('button', {
          type: 'button',
          className: 'jh-island-pill-btn',
          text: '行动灵感：关',
          title: '显示或隐藏底部输入栏与留痕中的「行动灵感」建议',
          onClick: (e) => {
            e.stopPropagation();
            const cur = Boolean(api?.shell?.getState?.()?.data?.showActionIdeas);
            api?.shell?.setShowActionIdeas?.(!cur);
            syncHeaderAndReadingMode();
            renderCapsules();
            toast(!cur ? '已开启底部「行动灵感」建议' : '已关闭并隐藏「行动灵感」', 'info');
          },
        })),
        el('button', {
          type: 'button',
          className: 'jh-island-pill-btn is-danger',
          text: '返回酒馆',
          onClick: (e) => {
            e.stopPropagation();
            setIslandExpanded(false);
            onExitImmersive?.();
          },
        }),
      ]),
    ]);

    islandEl = el(
      'div',
      {
        id: 'jinhe-dynamic-island',
        className: 'jh-dynamic-island',
        dataset: { islandState: 'compact' },
        role: 'region',
        tabindex: '0',
        'aria-label': '卷内选单',
        onKeydown: (e) => {
          if (e.target === islandEl && ['Enter', ' '].includes(e.key)) {
            e.preventDefault();
            setIslandExpanded(!islandExpanded);
          }
        },
        onClick: () => {
          if (!islandExpanded) setIslandExpanded(true);
        },
      },
      [islandCompactView, islandGenView, islandExpandedView],
    );

    const islandAnchor = el('div', { className: 'jh-island-anchor' }, [islandEl, statusLineEl]);

    readNovelBtn = el('button', {
      type: 'button',
      className: 'jh-stage-seg-btn is-active',
      text: '小说',
      title: '沉浸小说阅读排版',
      onClick: () => api?.shell?.setReadingMode?.('novel'),
    });
    readChatBtn = el('button', {
      type: 'button',
      className: 'jh-stage-seg-btn',
      text: '气泡',
      title: '传统角色对话气泡排版',
      onClick: () => api?.shell?.setReadingMode?.('chat'),
    });

    const focusBtn = el('button', {
      type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-focus', text: '静读',
      title: '隐藏工具栏与输入区，专心阅读', 'aria-pressed': 'false',
      onClick: () => setQuiet(!rootEl?.classList.contains('jh-quiet')),
    });
    wideBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-wide-btn',
      text: '半屏',
      title: '切换全高通透聊天框 / 下半屏剧场模式',
      onClick: () => {
        isWideMode = !isWideMode;
        document.body?.classList?.toggle('jh-stage-half', isWideMode);
        wideBtn?.classList?.toggle('is-active', isWideMode);
        wideBtn.textContent = isWideMode ? '全高' : '半屏';
      },
    });
    sceneryBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-scenery-btn',
      text: '纯景',
      title: '隐去文字画框，静赏当前场景实拍',
      onClick: () => {
        isSceneryMode = !isSceneryMode;
        document.body?.classList?.toggle('jh-stage-scenery', isSceneryMode);
        if (sceneryExitBtn) sceneryExitBtn.hidden = !isSceneryMode;
      },
    });
    const rerollSceneBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-reroll-btn',
      text: '换景',
      title: '从当前地点的多张实景图池中随机抽换一张',
      onClick: () => {
        sceneSeed += 1;
        syncHeaderAndReadingMode();
        toast('已为你从当前地点图池抽换实景');
      },
    });
    topClockEl = el('span', { className: 'jh-stage-top-clock', text: '此刻' });
    topLocBtn = el('button', {
      type: 'button',
      className: 'jh-stage-top-loc',
      text: '金河',
      title: '点击查看当前世界舆图',
      onClick: () => openPanel('atlas', true),
    });
    topEraEl = el('span', { className: 'jh-stage-top-era', text: '金河宇宙' });

    railEl = el('nav', {
      id: 'jinhe-stage-nav',
      className: 'jh-stage-nav',
      'aria-label': '世界功能导航',
    });

    const aaBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-aa-btn',
      text: 'Aa',
      title: '调整正文字号与状态栏设置',
      onClick: (e) => {
        e.stopPropagation();
        setIslandExpanded(!islandExpanded);
      },
    });
    if (!storyPortraitDirector) {
      storyPortraitDirector = createStoryPortraitDirector({
        api,
        getSession,
        onToast: toast,
      });
    }
    portraitModeBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-portrait-btn',
      text: storyPortraitDirector.getModeLabel(),
      title: '切换正文随场景自动出立绘：双开(楼层嵌卡+侧边立绘) / 嵌卡 / 侧边 / 关',
      onClick: () => {
        storyPortraitDirector.cycleMode(rootEl);
        if (portraitModeBtn) portraitModeBtn.textContent = storyPortraitDirector.getModeLabel();
      },
    });
    dialectBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-dialect-btn',
      text: '语:方言双语',
      title: '一键切换角色对白口吻：方言+意译 / 全员说普通话 / 纯方言原声',
      onClick: async () => {
        const order = ['bilingual', 'mandarin', 'dialect'];
        const cur = api?.countyControl?.getDialogueLanguage?.()?.data?.mode || 'bilingual';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        const res = await api?.countyControl?.setDialogueLanguage?.({ mode: next });
        if (res?.ok) {
          syncHeaderAndReadingMode();
          toast(`已切换对白口吻：${res.data?.label || next}（下一轮对话与手机聊天立即生效）`);
        }
      },
    });
    const quickSetupTopBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-qs-btn',
      text: '向导',
      title: '打开全插件一站式新手快捷设置（一键选方案/切普通话/控额度）',
      onClick: () => api?.openQuickSetupWizard?.({ force: true }),
    });
    const lobbyTopBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-lobby-btn',
      text: '大厅',
      title: '返回金河画卷大厅',
      onClick: () => onGoLobby?.(),
    });
    const exitTopBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-ghost jh-stage-escape-btn',
      text: '原生',
      title: '退出沉浸模式，返回原生酒馆界面',
      onClick: () => onExitImmersive?.(),
    });

    const topbar = el('header', { id: 'jinhe-stage-topbar', className: 'jh-stage-topbar' }, [
      el('div', { className: 'jh-stage-top-left' }, [
        topClockEl,
        topLocBtn,
        topEraEl,
        cardTitleEl,
      ]),
      el('div', { className: 'jh-stage-top-center' }, [
        railEl,
        islandAnchor,
      ]),
      el('div', { className: 'jh-stage-top-right' }, [
        el('div', { className: 'jh-stage-seg', role: 'group', 'aria-label': '阅读排版模式' }, [readNovelBtn, readChatBtn]),
        dialectBtn,
        portraitModeBtn,
        el('button', {
          type: 'button', className: 'jh-btn jh-btn-xs jh-stage-reading', text: '阅读',
          title: '酒馆原生背景与护眼阅读', onClick: appearance.open,
        }),
        aaBtn,
        wideBtn,
        rerollSceneBtn,
        sceneryBtn,
        focusBtn,
        quickSetupTopBtn,
        lobbyTopBtn,
        exitTopBtn,
      ]),
    ]);

    backdropImgEl = el('img', {
      className: 'jh-stage-backdrop-img',
      alt: '',
      decoding: 'async',
      onError: (ev) => {
        const img = ev?.target;
        if (!img || !visible || !img.getAttribute('src') || document.body.dataset.jhBackground !== 'scene') return;
        const fallback = getCountyFallbackBackdropUrl();
        if (img.dataset?.fallbackUsed !== '1' && fallback && img.getAttribute('src') !== fallback) {
          img.dataset.fallbackUsed = '1';
          img.setAttribute('src', fallback);
        } else if (img.style) {
          img.style.opacity = '0';
        }
      },
    });
    backdropEl = el('div', {
      className: 'jh-stage-backdrop',
      'aria-hidden': 'true',
      onClick: () => {
        if (!isSceneryMode) return;
        isSceneryMode = false;
        document.body?.classList?.remove('jh-stage-scenery');
        if (sceneryExitBtn) sceneryExitBtn.hidden = true;
      },
    }, [
      backdropImgEl,
      el('div', { className: 'jh-stage-backdrop-scrim' }),
    ]);

    sceneryExitBtn = el('button', {
      type: 'button',
      className: 'jh-scenery-exit-btn',
      text: '← 返回剧情（或按 ESC）',
      hidden: true,
      onClick: () => {
        isSceneryMode = false;
        document.body?.classList?.remove('jh-stage-scenery');
        sceneryExitBtn.hidden = true;
      },
    });

    castDockEl = el('section', {
      id: 'jinhe-stage-cast-dock',
      className: 'jh-stage-cast-dock',
      hidden: true,
      'aria-label': '当前在场人物',
    });

    sidePaneTitleEl = el('div', { className: 'jh-stage-side-title', text: '人物与此刻' });
    sidePaneBodyEl = el('div', { className: 'jh-stage-side-body' });
    const sideModalCard = el('div', { className: 'jh-stage-modal-card' }, [
      el('div', { className: 'jh-stage-side-head' }, [
        sidePaneTitleEl,
        el('div', { className: 'jh-stage-side-head-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost jh-side-fullmap-btn',
            text: '宽屏全图',
            hidden: true,
            onClick: () => onOpenHub?.('atlas'),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '关闭 ✕',
            onClick: () => api?.shell?.setSidePaneExact?.('none'),
          }),
        ]),
      ]),
      sidePaneBodyEl,
    ]);
    sidePaneEl = el(
      'aside',
      {
        id: 'jinhe-stage-sidepane',
        className: 'jh-stage-sidepane',
        role: 'dialog',
        'aria-modal': 'true',
        hidden: true,
        'aria-label': '沉浸舞台居中弹窗',
        onClick: (e) => {
          if (e?.target === sidePaneEl) api?.shell?.setSidePaneExact?.('none');
        },
      },
      [sideModalCard],
    );

    capsulesListEl = el('div', { className: 'jh-stage-capsules-list' });
    capsulesToggleBtn = el('button', {
      type: 'button',
      className: 'jh-stage-cap-trigger',
      text: '✦ 灵感',
      hidden: true,
      title: '展开或收起本地行动灵感建议（0 模型消耗）',
      onClick: () => {
        const cur = Boolean(api?.shell?.getState?.()?.data?.capsulesCollapsed);
        api?.shell?.setCapsulesCollapsed?.(!cur);
        renderCapsules();
      },
    });
    capsulesWrapEl = el('div', { className: 'jh-stage-capsules-bar', hidden: true }, [
      el('div', { className: 'jh-stage-capsules-head' }, [
        el('span', { className: 'jh-stage-cap-lbl', text: '行动灵感（点击仅填入，不自动发送）' }),
        el('div', { className: 'jh-stage-cap-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-stage-cap-util',
            text: '换一批',
            onClick: () => {
              capsuleSeed += 1;
              renderCapsules();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-stage-cap-util',
            text: '收起',
            onClick: () => {
              api?.shell?.setCapsulesCollapsed?.(true);
              renderCapsules();
            },
          }),
        ]),
      ]),
      capsulesListEl,
    ]);

    inputEl = el('textarea', {
      id: 'jinhe-stage-input',
      className: 'jh-stage-input',
      rows: '1',
      placeholder: '写下你的行动或对白…',
      'aria-label': '沉浸舞台输入框',
      onInput: () => {
        autoResizeInput();
        if (!visible || !inputEl || isSyncingComposerFromBridge()) return;
        const host = document.getElementById?.('send_textarea');
        if (!host || host.value === inputEl.value) return;
        host.value = inputEl.value;
        host.dispatchEvent?.(new Event('input', { bubbles: true }));
      },
      onCompositionstart: () => {
        isComposingIme = true;
      },
      onCompositionend: () => {
        isComposingIme = false;
        lastCompositionEndAt = Date.now();
      },
      onKeydown: (e) => {
        if (shouldSendOnEnterKey(e, { isComposing: isComposingIme, lastCompositionEndAt })) {
          e.preventDefault();
          handleSendOrStop();
        }
      },
    });
    if (unregisterComposerBridge) unregisterComposerBridge();
    unregisterComposerBridge = registerImmersiveComposer({
      isVisible: () => Boolean(visible && inputEl),
      getValue: () => String(inputEl?.value || ''),
      setValue: (val, { focus = true } = {}) => {
        if (!inputEl) return false;
        inputEl.value = String(val ?? '');
        autoResizeInput();
        if (focus && typeof inputEl.focus === 'function') inputEl.focus();
        return true;
      },
      focus: () => {
        if (inputEl && typeof inputEl.focus === 'function') inputEl.focus();
      },
    });
    if (!hostInputMirrorCleanup && typeof document !== 'undefined') {
      const hostTa = document.getElementById?.('send_textarea');
      if (hostTa && typeof hostTa.addEventListener === 'function') {
        const onHostInput = () => {
          if (!visible || !inputEl || isSyncingComposerFromBridge()) return;
          const v = String(hostTa.value || '');
          if (inputEl.value !== v) {
            inputEl.value = v;
            autoResizeInput();
          }
        };
        hostTa.addEventListener('input', onHostInput);
        hostInputMirrorCleanup = () => {
          hostTa.removeEventListener?.('input', onHostInput);
          hostInputMirrorCleanup = null;
        };
      }
    }

    sendStopBtn = el('button', {
      type: 'button',
      id: 'jinhe-stage-send-btn',
      className: 'jh-btn jh-btn-primary jh-stage-send-btn',
      text: '发送',
      onClick: () => handleSendOrStop(),
    });

    const regenBtn = el('button', {
      type: 'button',
      id: 'jinhe-stage-regen-btn',
      className: 'jh-btn jh-btn-ghost jh-stage-regen-btn',
      text: '↻',
      'aria-label': '重抽最新回复',
      title: '重新生成最新一条 AI 回复',
      onClick: () => handleRegenerate(),
    });

    const composer = el('div', { id: 'jinhe-stage-composer', className: 'jh-stage-composer' }, [
      capsulesWrapEl,
      el('div', { className: 'jh-stage-input-row' }, [
        capsulesToggleBtn,
        inputEl,
        el('div', { className: 'jh-stage-input-actions' }, [regenBtn, sendStopBtn]),
      ]),
    ]);

    mobileSheetTitleEl = el('div', { className: 'jh-stage-sheet-title', text: '金河宇宙' });
    mobileSheetBodyEl = el('div', { className: 'jh-stage-sheet-body' });
    mobileSheetEl = el(
      'div',
      { id: 'jinhe-stage-mobile-sheet', className: 'jh-stage-mobile-sheet', hidden: true, role: 'dialog', 'aria-label': '移动端扩展面板' },
      [
        el('div', { className: 'jh-stage-sheet-head' }, [
          mobileSheetTitleEl,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '关闭',
            onClick: () => api?.shell?.setMobileTab?.('story'),
          }),
        ]),
        mobileSheetBodyEl,
      ],
    );

    const mobileTabs = el(
      'nav',
      { id: 'jinhe-stage-mobile-tabs', className: 'jh-stage-mobile-tabs', role: 'tablist', 'aria-label': '金河移动端导航' },
      MOBILE_TAB_DEFS.map((t) =>
        el('button', {
          type: 'button',
          className: `jh-stage-mobile-tab${t.id === 'story' ? ' is-active' : ''}`,
          role: 'tab',
          dataset: { mobileTab: t.id },
          'aria-selected': String(t.id === 'story'),
          onClick: () => handleMobileTabClick(t.id),
        }, [
          el('span', { className: 'jh-stage-mobile-icon', 'aria-hidden': 'true' }, [inkIcon(t.id, t.icon)]),
          el('span', { className: 'jh-stage-mobile-lbl', text: t.label }),
        ]),
      ),
    );

    globalHudBar = createGlobalHudBar({
      api,
      onOpenActors: () => {
        openPanel('actors', true);
      },
      onOpenAtlas: () => {
        openPanel('atlas', true);
      },
      onLayerOpen,
      onToast: toast,
    });
    const hudBarNode = globalHudBar.mount(null);

    rootEl = el(
      'div',
      { id: 'jinhe-immersive-stage', className: 'jh-stage-root', hidden: true },
      [backdropEl, sceneryExitBtn, topbar, sidePaneEl, castDockEl, hudBarNode, composer, mobileSheetEl, mobileTabs],
    );
    document.body.appendChild(rootEl);
    return rootEl;
  }

  function syncVisualViewportKeyboard() {
    if (typeof document === 'undefined' || !document.body) return 0;
    const win = typeof window !== 'undefined' ? window : null;
    const vv = win?.visualViewport || null;
    const inset = vv
      ? computeKeyboardInsetPx({
          innerHeight: win.innerHeight,
          viewportHeight: vv.height,
          viewportOffsetTop: vv.offsetTop,
        })
      : 0;
    document.body.classList?.toggle('jh-keyboard-open', visible && inset > 0);
    if (document.body.style?.setProperty) {
      document.body.style.setProperty('--jh-kb-inset', `${visible ? inset : 0}px`);
    }
    return inset;
  }

  function bindVisualViewport() {
    if (!composerObserver) {
      const node = measureComposer();
      if (node && typeof ResizeObserver === 'function') {
        composerObserver = new ResizeObserver(measureComposer);
        composerObserver.observe(node, { box: 'border-box' });
      }
    }
    if (vvCleanup) return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv || typeof vv.addEventListener !== 'function') return;
    const onResize = () => syncVisualViewportKeyboard();
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    vvCleanup = () => {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
      vvCleanup = null;
    };
    syncVisualViewportKeyboard();
  }

  function unbindVisualViewport() {
    composerObserver?.disconnect();
    composerObserver = null;
    if (vvCleanup) vvCleanup();
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList?.remove('jh-keyboard-open');
      document.body.style?.removeProperty?.('--jh-composer-height');
      document.body.style?.removeProperty?.('--jh-kb-inset');
    }
  }

  function show() {
    const root = ensureRoot();
    if (!visible && inputEl) {
      const host = document.getElementById?.('send_textarea');
      if (host) inputEl.value = String(host.value ?? '');
    }
    visible = true;
    root.hidden = false;
    autoResizeInput();
    bindVisualViewport();
    const styleReady = isStyleLoaded('immersive')
      ? null
      : ensureStyleSheet('immersive').catch(() => null);
    composerGuard ??= watchStageComposer({
      root,
      input: inputEl,
      send: sendStopBtn,
      exit: onExitImmersive,
      toast,
      waitReady: styleReady,
    });
    const curSess = typeof getSession === 'function' ? getSession() : {};
    if (curSess?.cardId) {
      api?.media?.ensureCardPacks?.({ cardId: curSess.cardId })?.then?.(() => {
        if (visible) storyPortraitDirector?.sync?.(rootEl);
      })?.catch?.(() => null);
    }
    globalHudBar?.show?.();
    syncHeaderAndReadingMode();
    renderCapsules();
    syncSidePane();
    syncMobileSheet();
    storyPortraitDirector?.sync?.(rootEl);
    restoreReadingAndFocus();
    if (typeof requestAnimationFrame === 'function') {
      const alignChatScroll = () => {
        if (!visible) return;
        const chatEl = typeof document !== 'undefined' ? document.getElementById('chat') : null;
        if (!chatEl) return;
        const floors = Array.from(chatEl.querySelectorAll?.('.mes') || []).filter((n) => n && n.offsetHeight > 0);
        if (floors.length <= 1) {
          chatEl.scrollTop = 0;
        } else {
          const last = floors[floors.length - 1];
          if (last && typeof last.offsetTop === 'number') {
            chatEl.scrollTop = Math.max(0, last.offsetTop - 8);
          }
        }
      };
      requestAnimationFrame(alignChatScroll);
      setTimeout(alignChatScroll, 220);
    }
  }

  function setQuiet(quiet) {
    if (!rootEl) return;
    const active = Boolean(quiet);
    const wasQuiet = rootEl.classList.contains('jh-quiet');
    if (active && !wasQuiet) {
      captureReadingAndFocus();
      setIslandExpanded(false);
      onLayerOpen?.();
    }
    rootEl.classList.toggle('jh-quiet', active);
    document.body?.classList?.toggle('jh-stage-quiet', active);
    const btn = rootEl.querySelector?.('.jh-stage-focus');
    if (btn) {
      btn.textContent = active ? '退出静读' : '静读';
      btn.setAttribute('aria-pressed', String(active));
      btn.title = active ? '恢复操作栏' : '隐藏状态栏和输入区，专心阅读';
    }
    if (!active && wasQuiet && visible) {
      restoreReadingAndFocus();
    }
  }

  function hide({ preserveForExit = false } = {}) {
    if (visible) {
      captureReadingAndFocus();
      // 外部工具直接填值时可能没有触发 input，退到大厅前保留尚未交还的草稿。
      const host = document.getElementById?.('send_textarea');
      if (host && !host.value && inputEl?.value) host.value = inputEl.value;
    }
    setQuiet(false);
    storyPortraitDirector?.hide?.();
    isWideMode = false;
    isSceneryMode = false;
    if (sceneryExitBtn) sceneryExitBtn.hidden = true;
    wideBtn?.classList?.remove('is-active');
    visible = false;
    islandExpanded = false;
    appearance.clear();
    composerGuard?.stop();
    composerGuard = null;
    unbindVisualViewport();
    globalHudBar?.hide?.();
    phoneShell?.hide?.();
    if (rootEl) rootEl.hidden = true;
    document.body?.classList?.remove(
      'jh-stage-side-open',
      'jh-stage-side-atlas',
      'jh-stage-mobile-sheet-open',
      'jh-stage-quiet',
      'jh-stage-wide',
      'jh-stage-scroll',
      'jh-stage-half',
      'jh-stage-scenery',
      'jh-stage-has-cast',
      'jh-read-novel',
      'jh-read-chat',
      'jh-suppress-floor-hud',
      'jh-phone-open',
      'jh-keyboard-open',
    );
    if (preserveForExit) {
      restoreReadingAndFocus({ preferHostInput: true });
    }
  }

  function refresh() {
    if (!visible) return;
    syncGeneratingUi();
    syncHeaderAndReadingMode();
    renderCapsules();
    syncSidePane();
    syncMobileSheet();
    storyPortraitDirector?.sync?.(rootEl);
    phoneShell?.refresh?.();
  }

  function closeOpenOverlays() {
    if (isSceneryMode) {
      isSceneryMode = false;
      document.body?.classList?.remove('jh-stage-scenery');
      if (sceneryExitBtn) sceneryExitBtn.hidden = true;
      return true;
    }
    if (rootEl?.classList.contains('jh-quiet')) {
      setQuiet(false);
      return true;
    }
    if (phoneShell?.isOpen?.()) {
      phoneShell.hide();
      return true;
    }
    if (globalHudBar?.hasOpenModal?.()) {
      globalHudBar.closeModal();
      return true;
    }
    if (islandExpanded) {
      setIslandExpanded(false);
      return true;
    }
    const st = api?.shell?.getState?.()?.data || {};
    if (st.mobileTab && st.mobileTab !== 'story') {
      api?.shell?.setMobileTab?.('story');
      return true;
    }
    if (st.sidePane && st.sidePane !== 'none') {
      api?.shell?.setSidePaneExact?.('none');
      return true;
    }
    return false;
  }

  function hasOpenOverlay() {
    if (rootEl?.classList.contains('jh-quiet')) return true;
    if (phoneShell?.isOpen?.()) return true;
    if (globalHudBar?.hasOpenModal?.()) return true;
    if (islandExpanded) return true;
    const st = api?.shell?.getState?.()?.data || {};
    return Boolean((st.mobileTab && st.mobileTab !== 'story') || (st.sidePane && st.sidePane !== 'none'));
  }

  function destroy() {
    hide();
    if (unregisterComposerBridge) {
      unregisterComposerBridge();
      unregisterComposerBridge = null;
    }
    if (hostInputMirrorCleanup) hostInputMirrorCleanup();
    storyPortraitDirector?.destroy?.();
    storyPortraitDirector = null;
    portraitModeBtn = null;
    dialectBtn = null;
    phoneShell?.destroy?.();
    phoneShell = null;
    globalHudBar?.destroy?.();
    globalHudBar = null;
    islandTakeoverBtn = null;
    islandActionIdeasBtn = null;
    atlasViewInstance = null;
    if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    rootEl = null;
    backdropEl = null;
    backdropImgEl = null;
    sceneryExitBtn = null;
    topClockEl = null;
    topLocBtn = null;
    topEraEl = null;
    railEl = null;
    castDockEl = null;
    wideBtn = null;
    sceneryBtn = null;
    cardTitleEl = null;
    statusLineEl = null;
    islandEl = null;
    islandCompactTitleEl = null;
    islandCompactStatusEl = null;
    islandGenTextEl = null;
    readNovelBtn = null;
    readChatBtn = null;
    sidePaneEl = null;
    sidePaneTitleEl = null;
    sidePaneBodyEl = null;
    capsulesWrapEl = null;
    capsulesListEl = null;
    capsulesToggleBtn = null;
    inputEl = null;
    sendStopBtn = null;
    mobileSheetEl = null;
    mobileSheetTitleEl = null;
    mobileSheetBodyEl = null;
  }

  return {
    resetDraft() {
      if (inputEl) inputEl.value = '';
      isComposingIme = false;
      lastCompositionEndAt = 0;
      autoResizeInput();
    },
    show,
    hide,
    openPhone: openPhoneDevice,
    hidePhone: () => phoneShell?.hide?.(),
    refresh,
    setQuiet,
    syncGeneratingUi,
    hasOpenOverlay,
    closeOpenOverlays,
    captureViewportState: captureReadingAndFocus,
    restoreViewportState: restoreReadingAndFocus,
    isVisible: () => visible,
    destroy,
  };
}

/**
 * 沉浸模式全局总控器：统一管理大厅、舞台、body 作用域类名与返回键关闭栈
 */
export function createImmersiveShellController({
  api,
  getSession,
  onOpenHub,
  onOpenMediaForActor,
  onOpenMediaForMoment,
  onToggleFloorIllust,
  onCloseCompanion,
  onLayerOpen,
  onToast,
} = {}) {
  let destroyed = false;

  const lobby = createImmersiveLobby({
    api,
    getSession,
    onEnterStage: () => api?.shell?.setMode?.('immersive', { view: 'stage' }),
    onExitImmersive: () => exitImmersive(),
    onOpenHub,
    onSkinChange: () => applyBodyState(),
    onToast,
  });

  const stage = createImmersiveStage({
    api,
    getSession,
    onGoLobby: () => api?.shell?.setView?.('lobby'),
    onExitImmersive: () => exitImmersive(),
    onOpenHub,
    onOpenMediaForActor,
    onOpenMediaForMoment,
    onToggleFloorIllust,
    onLayerOpen,
    onToast,
  });

  function clearAllBodyShellClasses() {
    if (typeof document === 'undefined' || !document.body) return;
    document.body.classList.remove(...BODY_SHELL_CLASSES);
    delete document.body.dataset.jhShellSkin;
    delete document.body.dataset.jhShellTheme;
    delete document.body.dataset.jhReducedMotion;
    delete document.body.dataset.jhLowPower;
    if (typeof document.body.style?.removeProperty === 'function') {
      for (const v of READING_CSS_VARS) document.body.style.removeProperty(v);
    }
  }

  function applyReadingPrefsToBody(rawPrefs) {
    if (typeof document === 'undefined' || !document.body) return;
    const rp = normalizeReadingPrefs(rawPrefs || defaultReadingPrefs());
    const effectiveSize = Math.round(rp.fontSizePx * rp.zoomScale * 10) / 10;
    if (typeof document.body.style?.setProperty === 'function') {
      document.body.style.setProperty('--jh-read-font-size', `${effectiveSize}px`);
      document.body.style.setProperty('--jh-read-line-height', String(rp.lineHeight));
      // 汉字全角行宽使用 em（而非英文半角 ch），避免 38ch 只有 19 个汉字导致正文被压成细面条
      document.body.style.setProperty('--jh-read-measure', `${rp.measureCh}em`);
      document.body.style.setProperty('--jh-read-font-family', READING_FONT_CSS_MAP[rp.fontFamily] || READING_FONT_CSS_MAP.system);
      document.body.style.setProperty('--jh-read-zoom', String(rp.zoomScale));
    }
    document.body.dataset.jhReducedMotion = rp.reducedMotion;
    document.body.dataset.jhLowPower = rp.lowPowerMode ? 'on' : 'off';
  }

  function applyBodyState() {
    if (destroyed || typeof document === 'undefined' || !document.body) return;
    const st = api?.shell?.getState?.()?.data || { mode: 'companion', view: 'lobby', readingMode: 'novel', skin: 'auto' };
    if (st.mode !== 'immersive') {
      lobby.hide();
      stage.hide();
      clearAllBodyShellClasses();
      return;
    }

    if (typeof onCloseCompanion === 'function') onCloseCompanion();

    const sess = typeof getSession === 'function' ? getSession() : null;
    const effectiveSkin = resolveEffectiveShellSkin(st.skin, sess);
    const os7Theme = resolveOs7Theme(st.skin, sess);
    document.body.dataset.jhShellSkin = effectiveSkin;
    document.body.dataset.jhShellTheme = os7Theme.id;
    applyReadingPrefsToBody(st.readingPrefs);
    document.body.classList.add('jh-immersive-active');

    if (st.view === 'stage') {
      document.body.classList.remove('jh-immersive-lobby');
      document.body.classList.add('jh-immersive-stage');
      lobby.hide();
      stage.show();
    } else {
      document.body.classList.remove('jh-immersive-stage', 'jh-stage-side-open', 'jh-stage-mobile-sheet-open', 'jh-read-novel', 'jh-read-chat');
      document.body.classList.add('jh-immersive-lobby');
      stage.hide();
      lobby.show();
    }
  }

  const unsubscribe = typeof api?.shell?.subscribe === 'function'
    ? api.shell.subscribe(() => applyBodyState())
    : () => {};

  const onStorage = e => {
    if (!e.key?.startsWith('jh8.[')) return;
    const session = getSession?.();
    if (session?.cardId) return;
    try {
      const [user, card, chat] = JSON.parse(e.key.slice(4));
      if (user !== session?.userSpace || card !== session?.instanceId || (chat !== 'card' && chat !== session.rawChatId)) return;
      const prev = JSON.parse(e.oldValue || '{}'), next = JSON.parse(e.newValue || '{}');
      if (chat === 'card' || JSON.stringify(prev.paused) !== JSON.stringify(next.paused)) onUniversalPrefsChanged();
    } catch { /* 非本卡存档 */ }
  };
  const onUniversalPrefsChanged = () => {
    if (destroyed) return;
    const st = api?.shell?.getState?.()?.data;
    if (st?.mode === 'immersive') {
      applyBodyState();
      if (st.view === 'stage') stage.refresh();
    }
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', onStorage);
    window.addEventListener('jinhe:universal-prefs-changed', onUniversalPrefsChanged);
  }

  function enterImmersive(view = 'lobby') {
    if (destroyed) return;
    if (!isStyleLoaded('immersive')) {
      ensureStyleSheet('immersive').catch(() => null);
    }
    api?.shell?.setMode?.('immersive', { view });
    if (typeof onLayerOpen === 'function') onLayerOpen();
  }

  function exitImmersive() {
    if (destroyed) return;
    stage.captureViewportState?.();
    api?.shell?.setMode?.('companion');
    clearAllBodyShellClasses();
    stage.restoreViewportState?.({ preferHostInput: true });
  }

  function onSessionChanged() {
    if (destroyed) return;
    stage.resetDraft();
    stage.hidePhone?.();
    api?.shell?.resetForChatChange?.();
    const st = api?.shell?.getState?.()?.data;
    if (st?.mode === 'immersive') {
      applyBodyState();
      lobby.refresh();
      stage.refresh();
    }
  }

  function onMessageUpdated() {
    if (destroyed) return;
    const st = api?.shell?.getState?.()?.data;
    if (st?.mode === 'immersive') {
      if (st.view === 'stage') stage.refresh();
      else lobby.refresh();
    }
  }

  function setGenerating(generating) {
    if (destroyed) return;
    api?.shell?.setGenerating?.(Boolean(generating));
    stage.syncGeneratingUi();
  }

  /**
   * 供 mobileBackGuard 与 Esc 栈按优先级逐层关闭：
   * 1. 舞台内已打开的侧栏/移动端滑出层 -> 2. 从舞台退回大厅 -> 3. 从大厅退出沉浸模式
   */
  function getBackGuardEntries() {
    return [
      {
        isOpen: () => api?.shell?.getState?.()?.data?.mode === 'immersive' && api?.shell?.getState?.()?.data?.view === 'lobby',
        close: () => exitImmersive(),
      },
      {
        isOpen: () => api?.shell?.getState?.()?.data?.mode === 'immersive' && api?.shell?.getState?.()?.data?.view === 'stage' && !stage.hasOpenOverlay(),
        close: () => api?.shell?.setView?.('lobby'),
      },
      {
        isOpen: () => api?.shell?.getState?.()?.data?.mode === 'immersive' && api?.shell?.getState?.()?.data?.view === 'stage' && stage.hasOpenOverlay(),
        close: () => stage.closeOpenOverlays(),
      },
    ];
  }

  // 启动时按已持久化偏好同步一次（默认 companion，绝不强行接管初次安装用户）
  applyBodyState();

  function destroy() {
    destroyed = true;
    unsubscribe();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('jinhe:universal-prefs-changed', onUniversalPrefsChanged);
    }
    lobby.destroy();
    stage.destroy();
    clearAllBodyShellClasses();
  }

  return {
    enterImmersive,
    exitImmersive,
    openPhone: (appId = 'home', opts = {}) => stage.openPhone(appId, opts),
    onSessionChanged,
    onMessageUpdated,
    setGenerating,
    getBackGuardEntries,
    applyBodyState,
    isImmersive: () => api?.shell?.getState?.()?.data?.mode === 'immersive',
    destroy,
  };
}
