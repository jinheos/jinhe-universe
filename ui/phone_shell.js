import {messageRows} from '../core/county_message_center.js';
import {renderMessageCenter} from './county_message_center.js';
import {renderCountySocial} from './county_phone_social.js';
import { inkIcon } from './scroll_art.js';
/**
 * 金河宇宙 OS 7.0 · 独立版通用随身手机外壳（九号随身机 & 5 时代设备，纯 DOM 构建）
 *
 * 铁律：
 * 1. 纯 DOM 节点构建，严禁原始 HTML 字符串拼接注入；
 * 2. 懒加载单实例：仅在用户点击手机入口时挂载，关闭/退出时零 DOM 与类名残留；
 * 3. 所有数据走插件底座（api.phone.* / api.shell.*），默认 0 额外模型调用；
 * 4. 双手机互斥：检测到原卡自带手机（03_phone_host / 受保护 UniPhone）时绝不重叠打架；
 * 5. 按卡自适应：金河县城卡自动呈现九号机六大特色应用（直播/约会/相机/外卖热搜/扶持/13姝图鉴），非县城卡自动隐藏。
 */

import { buildPhoneReplyDraft, evaluateDualPhonePolicy } from '../core/phone_engine.js';
import { detectCardPhoneEntry } from '../core/shell_engine.js';
import { ensureStyleSheet } from '../core/style_loader.js';
import { COUNTY_DEFAULT_PORTRAITS, resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { resolveCountySceneBackdrop } from '../core/county_scene_pool.js';
import { openImageLightbox } from './image_lightbox.js';
import { fillActiveComposer } from './composer_bridge.js';
import { createPhoneOs7AppController } from './phone_os7_apps.js';
import {
  clearPhoneSocialState,
  loadPhoneSocialState,
  markAllPhoneNotificationsRead,
  updatePhoneSocialState,
} from '../core/phone_social_store.js';
import {
  PHONE_IMAGE_GEN_MODES,
  PHONE_IMAGE_GEN_TIERS,
  cancelPhoneImageJobs,
  generatePhoneAppImage,
  getPhoneImageGenConfig,
} from '../core/phone_image_gen.js';
import { DEFAULT_APP_TEXT_PROMPTS, PHONE_STYLE_PRESETS } from '../core/phone_persona_pool.js';
import {
  LOCAL_MARKET_FEATURES,
  buildEffectiveMarketModel,
  dispatchLocalMarket,
} from '../core/phone_local_market.js';
import {
  PHONE_WALLPAPER_DIMS,
  PHONE_WALLPAPER_PRESETS,
  loadPhoneWallpaperConfig,
  resolvePhoneWallpaperStyle,
  savePhoneWallpaperConfig,
} from '../core/phone_wallpaper.js';
import {
  PHONE_ICON_SHAPES,
  loadPhoneThemeConfig,
  loadPhoneWindowConfig,
  savePhoneWindowConfig,
} from '../core/phone_theme.js';
import { createPhoneThemeStudio } from './phone_theme_studio.js';
import {
  PHONE_AI_ROUTE_MODES,
  loadPhoneAiConfig,
  savePhoneAiConfig,
} from '../core/phone_ai_hub.js';
import { runTownBatchRefresh } from './phone_town_batch.js';
import { setPhoneVoiceScope, stopSpeaking } from '../core/phone_tts.js';
import { openPhoneCallModal } from './phone_call_modal.js';
import {
  createCountyPhoneController,
  extractPlayerCashNumber,
  isCountyPhoneModel,
  listCountyGirlGallery,
} from './phone_county_apps.js';
import {
  isUniversalThirdPartyModel, getUniversalDesktopApps, buildUniversalPhoneContext,
  renderUniversalHome,
  universalAppIcon,
  renderUniversalApp,
} from './phone_universal_apps.js';
import {
  clearArtWallpaperCache,
  createArtWallpaperCanvas,
  getOs83Theme,
} from '../core/phone_art_themes.js';
import { clearUniversalSocialSubState } from './phone_universal_social.js';
import {
  renderAppIconTile,
  renderImmersiveDesktop,
  renderImmersiveLockscreen,
} from './phone_immersive_desktop.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = v === null || v === undefined ? '' : String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked') {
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

export function createPhoneShell({
  api,
  onFillInput,
  onOpenSidePane,
  onOpenHub,
  onLayerOpen,
  onToast,
} = {}) {
  let overlayEl = null;
  let frameEl = null;
  let screenEl = null;
  let pipBtnEl = null;
  let sheetHandleEl = null;
  let choiceEl = null;
  let visible = false;
  let choiceOpen = false;
  let detachPhoneViewport = null;
  let themeStudio = null;

  function isNarrowMobileViewport() {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= 767;
  }

  function setCssVar(node, key, val) {
    if (node?.style && typeof node.style.setProperty === 'function') node.style.setProperty(key, val);
  }
  function removeCssVar(node, key) {
    if (node?.style && typeof node.style.removeProperty === 'function') node.style.removeProperty(key);
  }
  function setStyle(node, key, val) {
    if (node?.style) node.style[key] = val;
  }

  function getCardThemeScope(model = cachedModel) {
    const sess = model?.session || {};
    const cardPart = String(sess.cardId || sess.instanceId || sess.avatar || '').trim();
    if (!cardPart) return '';
    return `${String(sess.userSpace || 'default')}::${cardPart}`;
  }

  function applyPhoneWindowAndTheme(unreadBadge = 0, model = cachedModel) {
    if (!overlayEl || !frameEl) return;
    const scope = getCardThemeScope(model);
    const tcfg = loadPhoneThemeConfig(scope);
    const wpCfg = loadPhoneWallpaperConfig(scope);
    const wpStyle = resolvePhoneWallpaperStyle(wpCfg);
    const wcfg = loadPhoneWindowConfig();
    const shapeObj = PHONE_ICON_SHAPES.find((s) => s.id === tcfg.iconShape) || PHONE_ICON_SHAPES[0];
    const os83Hit = getOs83Theme(tcfg.presetId);
    const desktopDark = wpStyle.desktopDark !== false;
    const desktopInk = desktopDark ? '#ffffff' : (os83Hit && !os83Hit.desktopDark ? os83Hit.ink : '#192a25');

    if (frameEl.dataset) {
      frameEl.dataset.themeMode = tcfg.isLight ? 'light' : 'dark';
      frameEl.dataset.os83Theme = os83Hit ? os83Hit.id : '';
      frameEl.dataset.desktopDark = desktopDark ? '1' : '0';
      frameEl.dataset.iconStyle = tcfg.iconStyle || 'vivid';
      frameEl.dataset.iconShape = tcfg.iconShape || 'squircle';
      frameEl.dataset.glassMode = (tcfg.glassEffect !== false && !tcfg.lowPowerMode) ? '1' : '0';
      frameEl.dataset.lowPower = tcfg.lowPowerMode ? '1' : '0';
      frameEl.dataset.desktopLayout = tcfg.desktopLayout || 'immersive';
      frameEl.dataset.surface = surfaceState || 'home';
    }
    setCssVar(frameEl, '--jh-pt-accent', tcfg.accent);
    setCssVar(frameEl, '--jh-pt-frame-bg', tcfg.frameBg);
    setCssVar(frameEl, '--jh-pt-frame-border', tcfg.frameBorder);
    setCssVar(frameEl, '--jh-pt-screen-bg', tcfg.screenBg);
    setCssVar(frameEl, '--jh-pt-paper', tcfg.paperBg || (tcfg.isLight ? '#f4f5f8' : '#1b1628'));
    setCssVar(frameEl, '--jh-pt-tile', tcfg.tileBg || (tcfg.isLight ? '#ffffff' : '#2d2540'));
    setCssVar(frameEl, '--jh-pt-text', tcfg.textColor);
    setCssVar(frameEl, '--jh-pt-sub', tcfg.subTextColor || (tcfg.isLight ? '#536271' : '#c9b8d2'));
    setCssVar(frameEl, '--jh-pt-desktop-ink', desktopInk);
    setCssVar(frameEl, '--jh-pt-dock-bg', tcfg.dockBg);
    setCssVar(frameEl, '--jh-pt-frame-radius', `${tcfg.frameRadius}px`);
    setCssVar(frameEl, '--jh-pt-icon-radius', shapeObj.radius);
    setCssVar(frameEl, '--jh-pt-grid-cols', String(tcfg.gridCols || 4));
    setCssVar(frameEl, '--jh-pt-icon-scale', String(tcfg.iconScale || 1));
    setCssVar(frameEl, '--jh-pt-font-scale', String(tcfg.fontScale || 1));
    setCssVar(frameEl, '--jh-pt-wp-brightness', String(wpStyle.brightness ?? 1));

    const narrow = isNarrowMobileViewport();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const lightCls = tcfg.isLight ? ' is-light-theme' : '';
    const immCls = tcfg.desktopLayout !== 'classic' ? ' is-os83-immersive' : '';

    if (narrow) {
      const mMode = wcfg.mobileMode || 'full';
      overlayEl.className = `jh-phone-overlay is-mobile-mode-${mMode}${mMode !== 'full' ? ' is-passthrough' : ''}`;
      frameEl.className = `jh-phone-frame is-mobile-mode-${mMode}${lightCls}${immCls}`;
      frameEl.hidden = mMode === 'pip';
      setStyle(frameEl, 'left', '');
      setStyle(frameEl, 'top', '');
      setStyle(frameEl, 'width', '');
      if (mMode === 'sheet') {
        setStyle(frameEl, 'height', `${wcfg.sheetHeightPct}dvh`);
      } else {
        setStyle(frameEl, 'height', '');
        try { frameEl.style?.removeProperty?.('height'); } catch {}
      }
      if (sheetHandleEl) sheetHandleEl.hidden = mMode !== 'sheet';
      if (pipBtnEl) {
        pipBtnEl.hidden = mMode !== 'pip';
        setStyle(pipBtnEl, 'top', `${wcfg.pipY}%`);
        if (pipBtnEl.dataset) pipBtnEl.dataset.pipEdge = wcfg.pipEdge || 'right';
        const badgeEl = pipBtnEl.querySelector?.('.jh-phone-pip-badge');
        if (badgeEl) {
          badgeEl.hidden = !(unreadBadge > 0);
          badgeEl.textContent = String(Math.min(99, unreadBadge));
        }
      }
      frameEl.hidden = mMode === 'pip';
    } else {
      frameEl.hidden = false;
      if (pipBtnEl) pipBtnEl.hidden = true;
      if (sheetHandleEl) sheetHandleEl.hidden = true;
      overlayEl.className = `jh-phone-overlay${wcfg.passThrough ? ' is-passthrough' : ''}`;
      const clampedW = Math.min(Math.max(320, wcfg.width), Math.max(320, vw - 24));
      const clampedH = Math.min(Math.max(480, wcfg.height), Math.max(480, vh - 24));
      setStyle(frameEl, 'width', `${clampedW}px`);
      setStyle(frameEl, 'height', `${clampedH}px`);
      if (wcfg.x !== null && wcfg.y !== null) {
        const cx = Math.min(Math.max(8, wcfg.x), Math.max(8, vw - clampedW - 8));
        const cy = Math.min(Math.max(8, wcfg.y), Math.max(8, vh - clampedH - 8));
        frameEl.className = `jh-phone-frame is-floating-pos${lightCls}${immCls}`;
        setStyle(frameEl, 'left', `${cx}px`);
        setStyle(frameEl, 'top', `${cy}px`);
      } else {
        frameEl.className = `jh-phone-frame${lightCls}${immCls}`;
        setStyle(frameEl, 'left', '');
        setStyle(frameEl, 'top', '');
      }
    }
  }

  function bindPhoneViewport() {
    if (detachPhoneViewport) return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const syncVh = () => {
      if (!overlayEl) return;
      const hPx = Math.round(vv?.height || globalThis.window?.innerHeight || 0);
      if (hPx > 120) {
        setCssVar(overlayEl, '--jh-phone-vh', `${hPx}px`);
        setCssVar(document.documentElement, '--jh-vh', `${hPx}px`);
      }
      applyPhoneWindowAndTheme();
    };
    syncVh();
    if (vv) {
      vv.addEventListener('resize', syncVh);
      vv.addEventListener('scroll', syncVh);
      window.addEventListener('resize', syncVh);
      detachPhoneViewport = () => {
        vv.removeEventListener('resize', syncVh);
        vv.removeEventListener('scroll', syncVh);
        window.removeEventListener('resize', syncVh);
        detachPhoneViewport = null;
      };
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', syncVh);
      detachPhoneViewport = () => {
        window.removeEventListener('resize', syncVh);
        detachPhoneViewport = null;
      };
    }
  }

  function unbindPhoneViewport() {
    if (typeof detachPhoneViewport === 'function') detachPhoneViewport();
  }
  let surfaceState = 'closed'; // 'closed' | 'lockscreen' | 'home' | 'app' | 'notification_shade'（严格互斥）
  let activeAppId = 'home';
  let activeThreadId = null;
  let draftRecipient = '';
  let cachedModel = null;
  let chatReplyMode = 'instant'; // 'instant' (默认直连模型真回复) | 'light' (0耗写入主剧情/暂存)
  let instantBusy = false;
  let selfieBusy = false;
  let momentsAiBusy = false;
  let townBatchBusy = false;
  const chatSharedPhotos = new Map(); // threadId -> Array<{ url, caption, sender }>
  const likedMomentIds = new Set();
  let aiMomentsList = [];

  function toast(msg, kind = 'info') {
    if (visible && frameEl && (kind === 'info' || kind === 'success')) {
      const prev = frameEl.querySelector?.('.jh-phone-notice');
      prev?.remove();
      const notice = el('div', { className: 'jh-phone-notice', role: 'status', text: msg });
      frameEl.appendChild(notice);
      setTimeout(() => notice.remove(), 2300);
      return;
    }
    if (typeof onToast === 'function') onToast(msg, kind);
  }

  const os7Apps = createPhoneOs7AppController({
    api,
    getSession: () => api?.shell?.getSessionContext?.() || cachedModel?.session || {},
    onToast: toast,
    onFillInput: fillMainComposer,
  });

  const countyApps = createCountyPhoneController({
    api,
    onToast: toast,
    onFillInput: fillMainComposer,
    onOpenHub: (tab) => { hide(); onOpenHub?.(tab || 'media'); },
    onOpenApp: (appId) => {
      activeAppId = appId || 'home';
      activeThreadId = null;
      surfaceState = activeAppId === 'home' ? 'home' : 'app';
      if (cachedModel) renderScreen(cachedModel);
    },
    onOpenWechatThread: async (threadId, recipientName) => {
      const previous=cachedModel;
      if(previous?.countyPhone?.social){
        const stamp=previous.countyScope?.stamp;
        await api.phone.dispatch({type:'read',stamp,threadId});
        const next=await api.phone.getStateModel();
        if(!next.ok||cachedModel!==previous||next.data.countyScope?.stamp!==stamp)return;
        cachedModel=next.data;
      }
      activeAppId = 'chat';
      activeThreadId = threadId;
      if (recipientName) draftRecipient = recipientName;
      if (cachedModel) renderScreen(cachedModel);
    },
    onCloseApp: () => {
      const target = returnAppId || 'home';
      returnAppId = null;
      activeAppId = target;
      activeThreadId = null;
      if (cachedModel) renderScreen(cachedModel);
    },
  });

  function resolveAvatarForName(name, model) {
    const clean = String(name || '').trim();
    if (!clean) return '';
    const albumHit = (model?.album || []).find((a) => String(a?.title || '').includes(clean) && a?.url);
    if (albumHit?.url) return albumHit.url;
    if (isCountyPhoneModel(model)) {
      return resolveCountyBuiltinPortrait(clean);
    }
    return '';
  }

  function closeChoiceModal() {
    choiceOpen = false;
    if (choiceEl && choiceEl.parentNode) choiceEl.parentNode.removeChild(choiceEl);
    choiceEl = null;
  }

  let marketUI=null;
  let marketUiLoading=null;
  function createEffectiveMarketApi() {
    return {
      ...api,
      phone: {
        ...(api?.phone || {}),
        countyScope: () => {
          const nativeScope = api?.phone?.countyScope?.();
          if (cachedModel?.countyPhone?.market && nativeScope) return nativeScope;
          const sk = getPhoneScopeKey(cachedModel || {});
          return { ...(nativeScope || {}), key: sk, stamp: `local:${sk}`, market: [...LOCAL_MARKET_FEATURES] };
        },
        dispatch: async (payload = {}) => {
          if (cachedModel?.countyPhone?.market) {
            return api.phone.dispatch(payload);
          }
          if (payload?.type === 'market' || payload?.type === 'market-ideas') {
            const sk = getPhoneScopeKey(cachedModel || {});
            const filter = api?.countyControl?.getPresetFilter?.();
            const validFn = filter ? (x) => !filter.hit(JSON.stringify(x)) : () => true;
            return dispatchLocalMarket(sk, payload, validFn);
          }
          return api?.phone?.dispatch ? api.phone.dispatch(payload) : { ok: false, error: { message: '当前卡未开启此接口' } };
        },
      },
    };
  }
  async function ensureMarketUI() {
    if (marketUI) return marketUI;
    if (!marketUiLoading) {
      marketUiLoading = import('./market.js').then(({ createMarketUI }) => {
        marketUI = createMarketUI({
          api: createEffectiveMarketApi(),
          el,
          toast,
          compose: fillMainComposer,
          navigate: async (id, stamp) => {
            if (!visible) return;
            const nativeStamp = api?.phone?.countyScope?.()?.stamp;
            const isLocal = typeof stamp === 'string' && stamp.startsWith('local:');
            if (!isLocal && nativeStamp && stamp !== nativeStamp) return;
            const next = await fetchModel();
            if (!visible) return;
            if (!isLocal && next?.countyScope?.stamp && next.countyScope.stamp !== stamp) return;
            activeAppId = id;
            activeThreadId = null;
            surfaceState = id === 'home' ? 'home' : 'app';
            renderScreen(next || cachedModel);
          },
        });
        return marketUI;
      }).catch(() => {
        marketUiLoading = null;
        return null;
      });
    }
    return marketUiLoading;
  }
  async function fetchModel() {
    const res = await api?.phone?.getStateModel?.();
    cachedModel = res?.ok ? res.data : null;
    if (cachedModel && !marketUI) {
      await ensureMarketUI();
    }
    return cachedModel;
  }

  function setupFrameDragAndResize() {
    if (!frameEl || frameEl.dataset.dragWired === '1') return;
    frameEl.dataset.dragWired = '1';

    // 1. PC 端拖动顶部栏移动小手机（含桌面、真微信、全屏相机与抖音直播顶栏）
    frameEl.addEventListener('pointerdown', (e) => {
      if (isNarrowMobileViewport()) return;
      const topBar = e.target?.closest?.('.jh-phone-navbar, .jh-phone-statusbar, .jh-os83-topbar, .jh-os83-app-head, .jh-wx-topbar, .jh-cam-top, .jh-dy-top-overlay, .jh-dy-live-header');
      if (!topBar) return;
      if (e.target?.closest?.('button, input, select, textarea, a') && !e.target?.closest?.('.jh-phone-statusbar')) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = frameEl.getBoundingClientRect();
      let moved = false;
      let curX = rect.left;
      let curY = rect.top;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        ev.preventDefault();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        curX = Math.min(Math.max(8, rect.left + dx), Math.max(8, vw - rect.width - 8));
        curY = Math.min(Math.max(8, rect.top + dy), Math.max(8, vh - rect.height - 8));
        frameEl.classList.add('is-floating-pos', 'is-dragging');
        frameEl.style.left = `${Math.round(curX)}px`;
        frameEl.style.top = `${Math.round(curY)}px`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        frameEl.classList.remove('is-dragging');
        if (moved) {
          const wcfg = loadPhoneWindowConfig();
          savePhoneWindowConfig({ ...wcfg, x: Math.round(curX), y: Math.round(curY) });
          const suppressClick = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
          frameEl.addEventListener('click', suppressClick, { capture: true, once: true });
          setTimeout(() => frameEl.removeEventListener('click', suppressClick, { capture: true }), 120);
        }
      };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    // 2. PC 端三向自由缩放手柄（右下角 / 右边 / 底边）
    const startResize = (dir, e) => {
      if (isNarrowMobileViewport()) return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = frameEl.getBoundingClientRect();
      let nextW = rect.width;
      let nextH = rect.height;
      const onMove = (ev) => {
        ev.preventDefault();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        if (dir.includes('e')) {
          nextW = Math.min(Math.max(320, rect.width + (ev.clientX - startX)), Math.min(680, vw - 16));
          frameEl.style.width = `${Math.round(nextW)}px`;
        }
        if (dir.includes('s')) {
          nextH = Math.min(Math.max(480, rect.height + (ev.clientY - startY)), Math.min(1080, vh - 16));
          frameEl.style.height = `${Math.round(nextH)}px`;
        }
        frameEl.classList.add('is-dragging');
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        frameEl.classList.remove('is-dragging');
        const wcfg = loadPhoneWindowConfig();
        savePhoneWindowConfig({ ...wcfg, width: Math.round(nextW), height: Math.round(nextH) });
      };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    const se = el('div', { className: 'jh-phone-resize-se', title: '拖拽调整手机大小', 'aria-hidden': 'true' });
    const re = el('div', { className: 'jh-phone-resize-e', 'aria-hidden': 'true' });
    const rs = el('div', { className: 'jh-phone-resize-s', 'aria-hidden': 'true' });
    se.addEventListener('pointerdown', (e) => startResize('se', e));
    re.addEventListener('pointerdown', (e) => startResize('e', e));
    rs.addEventListener('pointerdown', (e) => startResize('s', e));
    frameEl.appendChild(se);
    frameEl.appendChild(re);
    frameEl.appendChild(rs);

    // 3. 手机酒馆端半屏抽屉顶部抓手（上下滑动调高矮，拉满切全屏，拉底缩悬浮球）
    if (sheetHandleEl) {
      sheetHandleEl.addEventListener('pointerdown', (e) => {
        if (!isNarrowMobileViewport()) return;
        e.preventDefault();
        const startY = e.clientY;
        const startH = frameEl.getBoundingClientRect().height;
        const vh = Math.max(360, window.innerHeight);
        let pct = Math.round((startH / vh) * 100);
        const onMove = (ev) => {
          ev.preventDefault();
          const nextH = startH - (ev.clientY - startY);
          pct = Math.min(98, Math.max(26, Math.round((nextH / vh) * 100)));
          frameEl.style.height = `${pct}dvh`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          const wcfg = loadPhoneWindowConfig();
          if (pct >= 93) {
            savePhoneWindowConfig({ ...wcfg, mobileMode: 'full' });
            toast('已切为全屏模式', 'info');
          } else if (pct <= 36) {
            savePhoneWindowConfig({ ...wcfg, mobileMode: 'pip' });
            toast('已缩为贴边悬浮球，轻点随时展开', 'info');
          } else {
            savePhoneWindowConfig({ ...wcfg, mobileMode: 'sheet', sheetHeightPct: Math.min(92, Math.max(45, pct)) });
          }
          applyPhoneWindowAndTheme();
        };
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }

    // 4. 手机酒馆端迷你悬浮球拖拽 + 轻点展开
    if (pipBtnEl) {
      pipBtnEl.addEventListener('pointerdown', (e) => {
        const startX = e.clientX;
        const startY = e.clientY;
        let moved = false;
        let lastX = startX;
        let lastY = startY;
        const onMove = (ev) => {
          if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 8) return;
          moved = true;
          ev.preventDefault();
          lastX = ev.clientX;
          lastY = ev.clientY;
          const pctY = Math.min(86, Math.max(12, Math.round((lastY / Math.max(300, window.innerHeight)) * 100)));
          pipBtnEl.style.top = `${pctY}%`;
          pipBtnEl.dataset.pipEdge = lastX < window.innerWidth / 2 ? 'left' : 'right';
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          const wcfg = loadPhoneWindowConfig();
          if (moved) {
            const pctY = Math.min(86, Math.max(12, Math.round((lastY / Math.max(300, window.innerHeight)) * 100)));
            const edge = lastX < window.innerWidth / 2 ? 'left' : 'right';
            savePhoneWindowConfig({ ...wcfg, pipY: pctY, pipEdge: edge });
          } else {
            const restoreMode = wcfg.prevMobileMode === 'sheet' ? 'sheet' : 'full';
            savePhoneWindowConfig({ ...wcfg, mobileMode: restoreMode });
            applyPhoneWindowAndTheme();
            if (currentModel && visible) renderScreen(currentModel);
          }
        };
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }
  }

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    if (!themeStudio) {
      themeStudio = createPhoneThemeStudio({
        el,
        toast,
        getCardScope: getCardThemeScope,
        onChanged: () => applyPhoneWindowAndTheme(0, cachedModel),
      });
    }
    sheetHandleEl = el('div', {
      className: 'jh-phone-sheet-handle',
      title: '上下拖动调整手机高度（拉满全屏 / 拉底缩球）',
      hidden: true,
    }, [el('span', { className: 'jh-phone-sheet-bar' })]);
    screenEl = el('div', { className: 'jh-phone-screen' });
    frameEl = el(
      'div',
      {
        id: 'jinhe-phone-frame',
        className: 'jh-phone-frame',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '金河随身设备',
        onClick: (e) => e.stopPropagation(),
      },
      [sheetHandleEl, screenEl],
    );
    pipBtnEl = el(
      'button',
      {
        type: 'button',
        className: 'jh-phone-pip-bubble',
        hidden: true,
        title: '点此展开随身设备，按住可拖动位置',
        onClick: (e) => e.stopPropagation(),
      },
      [
        el('span', { className: 'jh-phone-pip-ico', text: '机' }),
        el('span', { className: 'jh-phone-pip-badge', hidden: true, text: '0' }),
      ],
    );
    overlayEl = el(
      'div',
      {
        id: 'jinhe-phone-shell',
        className: 'jh-phone-overlay',
        hidden: true,
        onClick: () => {
          const wcfg = loadPhoneWindowConfig();
          if (wcfg.passThrough || (isNarrowMobileViewport() && wcfg.mobileMode !== 'full')) return;
          hide();
        },
      },
      [frameEl, pipBtnEl],
    );
    setupFrameDragAndResize();
    setupEdgeSwipeBack();
    document.body.appendChild(overlayEl);
    applyPhoneWindowAndTheme();
    return overlayEl;
  }

  const GUIDE_DONE_KEY = 'jinhe_phone_os76_guide_done_v1';
  let guideStep = 0;
  function isGuideDone() {
    try { return typeof localStorage !== 'undefined' && localStorage.getItem(GUIDE_DONE_KEY) === '1'; }
    catch { return false; }
  }
  function setGuideDone(done) {
    try {
      if (typeof localStorage !== 'undefined') {
        if (done) localStorage.setItem(GUIDE_DONE_KEY, '1');
        else localStorage.removeItem(GUIDE_DONE_KEY);
      }
    } catch {}
  }

  function navigateBack(model) {
    const inline=frameEl?.querySelector('.jh8-inline[open]');
    if(inline){inline.close();return true;}
    if (!model) return false;
    if (surfaceState === 'notification_shade') {
      surfaceState = activeAppId === 'home' ? 'home' : 'app';
      renderScreen(model);
      return true;
    }
    if ((activeAppId === 'os7_store' || activeAppId.startsWith('market:')) && marketUI?.back?.()) {
      renderScreen(model);
      return true;
    }
    if (activeAppId.startsWith('market:')) {
      marketUI?.reset?.();
      activeAppId = 'home';
      activeThreadId = null;
      renderScreen(model);
      return true;
    }
    if (activeAppId === 'chat' && activeThreadId) {
      activeThreadId = null;
      renderScreen(model);
      return true;
    }
    if (activeAppId !== 'home') {
      activeAppId = 'home';
      activeThreadId = null;
      renderScreen(model);
      return true;
    }
    return false;
  }

  function setupEdgeSwipeBack() {
    if (!screenEl) return;
    let tracking = false;
    let startX = 0;
    let startY = 0;
    let swipeHintEl = null;

    const clearHint = () => {
      if (swipeHintEl) {
        swipeHintEl.remove();
        swipeHintEl = null;
      }
    };

    screenEl.addEventListener('touchstart', (ev) => {
      if (!visible || !currentModel || ev.touches?.length !== 1) return;
      if (screenEl.querySelector?.('.jh-call-overlay')) return;
      const rect = screenEl.getBoundingClientRect();
      const t = ev.touches[0];
      const localX = t.clientX - rect.left;
      // 仅从屏幕最左缘 <= 32px 起手，避免误触横滑列表或轮播
      if (localX <= 32 && (activeAppId !== 'home' || surfaceState === 'notification_shade')) {
        tracking = true;
        startX = t.clientX;
        startY = t.clientY;
      } else {
        tracking = false;
      }
    }, { passive: true });

    screenEl.addEventListener('touchmove', (ev) => {
      if (!tracking || ev.touches?.length !== 1) return;
      const t = ev.touches[0];
      const dx = t.clientX - startX;
      const dy = Math.abs(t.clientY - startY);
      if (dy > 44 && dx < dy * 1.4) {
        tracking = false;
        clearHint();
        return;
      }
      if (dx > 20 && dx > dy * 1.4) {
        if (!swipeHintEl) {
          swipeHintEl = el('div', { className: 'jh-phone-swipe-hint', text: '← 返回' });
          frameEl?.appendChild(swipeHintEl);
        }
        swipeHintEl.classList.toggle('is-ready', dx >= 68);
      }
    }, { passive: true });

    screenEl.addEventListener('touchend', (ev) => {
      if (!tracking) return;
      tracking = false;
      const t = ev.changedTouches?.[0];
      const dx = t ? t.clientX - startX : 0;
      const dy = t ? Math.abs(t.clientY - startY) : 999;
      clearHint();
      if (dx >= 68 && dx > dy * 1.6 && currentModel) {
        navigateBack(currentModel);
      }
    }, { passive: true });

    screenEl.addEventListener('touchcancel', () => {
      tracking = false;
      clearHint();
    }, { passive: true });
  }

  function fillMainComposer(text) {
    if (typeof onFillInput === 'function') {
      onFillInput(text);
      toast('已将手机消息草稿填入主输入框，可微调后发送', 'info');
      hide();
      return;
    }
    if (fillActiveComposer(text, { append: true, focus: true })) {
      toast('已将手机消息草稿填入主输入框，可微调后发送', 'info');
      hide();
      return;
    }
    toast('已生成消息草稿', 'info');
  }

  function getPhoneScopeKey(model) {
    if (isUniversalThirdPartyModel(model)) {
      const s = model?.session;
      if (!s || s.cardId || !s.userSpace || !s.instanceId || !s.chatKey || !s.branchKey) return '';
      return JSON.stringify(['u8', s.userSpace, s.instanceId, s.chatKey, s.branchKey]);
    }
    const ck = String(model?.countyScope?.key || '').trim();
    if (ck) return ck;
    const s = model?.session;
    if (!s || !s.userSpace || !s.instanceId || !s.chatKey || !s.branchKey) return '';
    return `${s.userSpace}::${s.instanceId}::${s.cardId || 'county'}::${s.chatKey}::${s.branchKey}`;
  }

  let centerTab='全部';
  const rowsFor=model=>messageRows(model.countyPhone,loadPhoneSocialState(getPhoneScopeKey(model)).notifications,api?.countyControl?.getPresetFilter?.());
  async function openCenterRow(model,item){
    const stamp=model.countyScope?.stamp;
    const current=()=>visible&&stamp&&stamp===api.phone.countyScope()?.stamp;
    if(!current())return;
    const scopeKey=getPhoneScopeKey(model);
    const fresh=await fetchModel();
    if(!current()||fresh?.countyScope?.stamp!==stamp)return;
    const row=item&&rowsFor(fresh).find(r=>r.key===item.key);
    if(item&&!row){toast('这条消息已失效','info');return renderScreen(fresh);}
    if(!row||row.source==='journal'){
      const result=await api.phone.dispatch({type:'read',stamp,noteId:row?.id});
      if(!current())return;
      if(!result.ok)return toast(result.error.message,'warning');
    }
    if(!row)markAllPhoneNotificationsRead(scopeKey);
    else if(row.source==='app')updatePhoneSocialState(scopeKey,s=>{
      for(const n of s.notifications)if(n.id===row.id)n.read=true;
      return s;
    });
    const next=await fetchModel();
    if(!current()||next?.countyScope?.stamp!==stamp)return;
    if(!row)return renderScreen(next);
    activeAppId=row.app;
    activeThreadId=row.thread||null;
    surfaceState=activeAppId==='home'?'home':'app';
    if(row.target)next.centerPost=row.target;
    renderScreen(next);
    delete next.centerPost;
    if(row.target){
      const tiles=[...screenEl.querySelectorAll('[data-social-post]')];
      const tile=tiles.find(n=>n.dataset.socialPost===row.target);
      tile?.scrollIntoView?.({block:'center'});
      if(['app_weibo','app_xhs','app_tieba','app_twitter'].includes(row.app)){
        const comments=screenEl.querySelectorAll('.jh-wb-cmt-card,.jh-tb-floor,.jh-wb-reply-line');
        comments[comments.length-1]?.scrollIntoView?.({block:'center'});
      }
    }
  }
  function renderHeader(model, titleText, showBack) {
    const sb = model?.statusBar || {};
    const tcfg = loadPhoneThemeConfig(getCardThemeScope(model));
    const wcfg = loadPhoneWindowConfig();
    const narrow = isNarrowMobileViewport();
    const st = loadPhoneSocialState(getPhoneScopeKey(model));
    const unreadSocial = (st.notifications || []).filter((n) => !n.read).length;
    const unreadTotal = model?.countyPhone?.social?rowsFor(model).filter(n=>!n.read&&!n.muted).length:(model?.inbox?.unreadTotal || 0) + unreadSocial;
    const modeLabel = narrow
      ? (wcfg.mobileMode === 'full' ? '半屏' : wcfg.mobileMode === 'sheet' ? '缩球' : '全屏')
      : (wcfg.passThrough ? '悬浮中' : '悬浮');
    return el('div', { className: isUniversalThirdPartyModel(model) ? 'jh-phone-top jh-u8-top' : 'jh-phone-top' }, [
      el('button', {
        type: 'button',
        className: 'jh-phone-statusbar is-clickable',
        title: '点击展开通知中心；电脑端按住可拖动小手机位置',
        onClick: async () => {
          const closing=surfaceState==='notification_shade';
          const next=model?.countyPhone?.social?await fetchModel():model;
          if(!visible||!next||model?.countyScope?.stamp!==next?.countyScope?.stamp)return;
          surfaceState=closing?(activeAppId==='home'?'home':'app'):'notification_shade';
          centerTab='全部';
          renderScreen(next);
        },
      }, [
        el('span', { className: 'jh-phone-carrier', text: tcfg.carrierText || sb.carrier || '5G · 金河' }),
        el('span', { className: 'jh-phone-time', text: sb.timeText || '此刻' }),
        el('span', { className: 'jh-phone-battery', text: unreadTotal > 0 ? `通知 ${unreadTotal} · ${sb.batteryText || '88%'}` : (sb.batteryText || '88%') }),
      ]),
      el('div', { className: 'jh-phone-navbar' }, [
        showBack
          ? el('button', {
              type: 'button',
              className: 'jh-phone-nav-btn',
              text: '← 返回',
              onClick: () => {
                navigateBack(model);
              },
            })
          : el('span', { className: 'jh-phone-nav-brand', text: tcfg.brandText || (isCountyPhoneModel(model) ? '九号机' : '金河 OS') }),
        el('span', { className: 'jh-phone-nav-title', text: titleText || '' }),
        el('div', { className: 'jh-phone-nav-actions' }, [
          !showBack
            ? el('button', {
                type: 'button',
                className: 'jh-phone-nav-btn',
                text: '外观',
                title: '更换主题、壁纸、图标与窗口尺寸',
                onClick: () => {
                  themeStudio?.setTab('theme');
                  activeAppId = 'wallpaper';
                  surfaceState = 'app';
                  renderScreen(model);
                },
              })
            : null,
          ...(narrow
            ? [
                el('button', {
                  type: 'button',
                  className: `jh-phone-nav-btn${wcfg.mobileMode === 'sheet' ? ' is-accent' : ''}`,
                  text: wcfg.mobileMode === 'sheet' ? '全屏' : '半屏',
                  title: wcfg.mobileMode === 'sheet' ? '一键恢复全屏沉浸' : '切换为半屏浮窗（可拖顶部抓手调高度）',
                  onClick: () => {
                    const curW = loadPhoneWindowConfig();
                    const nextMode = curW.mobileMode === 'sheet' ? 'full' : 'sheet';
                    savePhoneWindowConfig({ ...curW, mobileMode: nextMode, prevMobileMode: nextMode });
                    toast(nextMode === 'full' ? '已恢复全屏沉浸' : '已切为半屏抽屉，点「全屏」随时恢复', 'info');
                    applyPhoneWindowAndTheme(unreadTotal);
                    renderScreen(model);
                  },
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-phone-nav-btn',
                  text: '缩球',
                  title: '缩为贴边悬浮球，轻点随时展开',
                  onClick: () => {
                    const curW = loadPhoneWindowConfig();
                    savePhoneWindowConfig({ ...curW, prevMobileMode: curW.mobileMode === 'sheet' ? 'sheet' : 'full', mobileMode: 'pip' });
                    toast('已缩为贴边悬浮球，轻点悬浮球随时展开', 'info');
                    applyPhoneWindowAndTheme(unreadTotal);
                    renderScreen(model);
                  },
                }),
              ]
            : [
                el('button', {
                  type: 'button',
                  className: `jh-phone-nav-btn${wcfg.passThrough ? ' is-accent' : ''}`,
                  text: modeLabel,
                  title: '开启/关闭悬浮穿透（边看剧情边玩手机）',
                  onClick: () => {
                    const curW = loadPhoneWindowConfig();
                    const nextPt = !curW.passThrough;
                    savePhoneWindowConfig({ ...curW, passThrough: nextPt });
                    toast(nextPt ? '悬浮穿透已开：可拖放位置并直接操作外部聊天框' : '已切回专注模式', 'info');
                    applyPhoneWindowAndTheme(unreadTotal);
                    renderScreen(model);
                  },
                }),
              ]),
          el('button', {
            type: 'button',
            className: 'jh-phone-nav-btn is-close',
            text: '收起',
            onClick: () => hide(),
          }),
        ]),
      ]),
    ]);
  }

  function renderAppIconContent(appId, fallbackIcon, override) {
    if (override?.iconUrl) {
      return el('img', { src: override.iconUrl, alt: override.label || appId, className: 'jh-phone-app-icon-img' });
    }
    if (override?.icon) {
      return el('span', { className: 'jh-phone-app-icon-char', text: override.icon });
    }
    return appId.startsWith('market:') || appId === 'os7_store'
      ? (fallbackIcon || '✦')
      : inkIcon(appId, fallbackIcon);
  }

  function renderHome(model) {
    const body = el('div', { className: 'jh-phone-body jh-phone-home' });
    const isCounty = isCountyPhoneModel(model);
    const tcfg = loadPhoneThemeConfig(getCardThemeScope(model));
    const placeName = model?.statusBar?.placeName || '';
    const modernCounty = isCounty && tcfg.desktopLayout !== 'classic';
    if (modernCounty) body.classList.add('jh-county-home');
    const heroBgUrl = isCounty && !modernCounty ? resolveCountySceneBackdrop({ placeName: placeName || '解放路夜市' }) : '';
    const cash = extractPlayerCashNumber(model);

    let countyToolsOpen = false;
    const renderCountyToolsSlot = () => {
      const box = el('div', { className: 'jh-county-tools-drawer', dataset: { countyTools: '1' } });
      box.hidden = !countyToolsOpen;
      const aiCfg = loadPhoneAiConfig();
      const routeObj = PHONE_AI_ROUTE_MODES.find((m) => m.id === aiCfg.routeMode) || PHONE_AI_ROUTE_MODES[0];
      box.appendChild(
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-phone-hero-pill',
            style: 'cursor:pointer;border:1px solid rgba(255,130,178,0.55);background:rgba(255,71,133,0.22);color:#fff;',
            text: townBatchBusy ? '全城生成中…' : '✨ 刷全城7平台',
            disabled: townBatchBusy,
            title: '只发 1 次模型请求，同时更新朋友圈/微博/贴吧/小红书/X/Ins/JinheHub 联动热点',
            onClick: async () => {
              if (townBatchBusy) return;
              townBatchBusy = true;
              renderScreen(model);
              try {
                await runTownBatchRefresh({
                  api,
                  scopeKey: getPhoneScopeKey(model),
                  placeName: placeName || '金河县',
                  onToast: toast,
                });
              } finally {
                townBatchBusy = false;
                if (visible) renderScreen(model);
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-phone-hero-pill',
            style: 'cursor:pointer;',
            text: `AI:${routeObj.short}`,
            title: `当前 AI 路由：${routeObj.label}（点击去设置切换）`,
            onClick: () => {
              activeAppId = 'settings';
              surfaceState = 'app';
              renderScreen(model);
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-phone-hero-pill',
            style: 'cursor:pointer;',
            text: '8.5三屏桌面',
            title: '打开九号机 8.5 三屏生活桌面（日常 / 社交娱乐 / 我的应用）',
            onClick: () => {
              activeAppId = 'app_v85_desktop';
              surfaceState = 'app';
              renderScreen(model);
            },
          }),
        ]),
      );
      if (model?.socialDesktopEnabled && typeof api?.phone?.setDesktopLayout === 'function') {
        const curLayout = model?.desktopLayout === 'standalone' ? 'standalone' : 'grouped';
        box.appendChild(
          el('div', { className: 'jh-phone-mode-bar', dataset: { phoneLayoutBar: '1' } }, [
            el('span', { text: '桌面模式' }),
            el('div', { className: 'jh-phone-mode-seg' }, [
              el('button', {
                type: 'button',
                className: `jh-phone-mode-btn${curLayout === 'grouped' ? ' is-active' : ''}`,
                text: '分类精简',
                onClick: async () => {
                  await api.phone.setDesktopLayout('grouped');
                  const nextModel = await fetchModel();
                  if (nextModel) renderScreen(nextModel);
                },
              }),
              el('button', {
                type: 'button',
                className: `jh-phone-mode-btn${curLayout === 'standalone' ? ' is-active' : ''}`,
                text: '独立图标',
                onClick: async () => {
                  await api.phone.setDesktopLayout('standalone');
                  const nextModel = await fetchModel();
                  if (nextModel) renderScreen(nextModel);
                },
              }),
            ]),
          ]),
        );
      }
      return box;
    };
    const countyToolsBox = isCounty ? renderCountyToolsSlot() : null;

    if (tcfg.showHeroCard !== false) {
      const hero = el('div', { className: `jh-phone-hero${heroBgUrl ? ' has-scene' : ''}` }, [
        heroBgUrl ? el('img', { src: heroBgUrl, alt: placeName || '金河夜景', className: 'jh-phone-hero-bg', onError: e => e.target.remove() }) : null,
        el('div', { className: 'jh-phone-hero-inner' }, [
          el('div', { className: 'jh-phone-hero-title', text: modernCounty ? model?.statusBar?.timeText || '九号机' : tcfg.brandText || model?.contract?.deviceTitle || model?.profile?.title || '九号随身机' }),
          el('div', {
            className: 'jh-phone-hero-sub',
            text: [model?.profile?.subtitle, placeName].filter(Boolean).join(' · ') || '随身终端',
          }),
          el('div', { className: 'jh-phone-hero-stats' }, [
            !modernCounty && el('span', { className: 'jh-phone-hero-pill', text: `🕒 ${model?.statusBar?.timeText || '此刻'}` }),
            cash !== null ? el('span', { className: 'jh-phone-hero-pill is-gold', text: `¥ ${cash}` }) : null,
            Array.isArray(model?.contacts) && model.contacts.filter((c) => c.present).length > 0
              ? el('span', { className: 'jh-phone-hero-pill', text: `在场 ${model.contacts.filter((c) => c.present).length} 人` })
              : null,
            isCounty
              ? el('button', {
                  type: 'button',
                  className: 'jh-phone-hero-pill',
                  style: 'cursor:pointer;',
                  text: '··· 快捷',
                  title: '展开全城刷新、AI 路由与桌面排布',
                  onClick: () => {
                    countyToolsOpen = !countyToolsOpen;
                    if (countyToolsBox) countyToolsBox.hidden = !countyToolsOpen;
                  },
                })
              : null,
          ]),
        ]),
      ]);
      body.appendChild(hero);
      if (countyToolsBox) body.appendChild(countyToolsBox);
    }

    const notif = model?.inbox?.latestNotification;
    if (notif) {
      body.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'jh-phone-notif-banner',
            onClick: () => {
              if(model.countyPhone?.social&&notif.id)return openCenterRow(model,{key:'journal:'+notif.id});
              activeAppId = 'chat';
              if (model.countyPhone?.social && ['wallet','moments'].includes(notif.threadId)) activeAppId=notif.threadId;
              if(model.countyPhone?.market?.apps?.some(a=>a.enabled&&'market:'+a.id===notif.threadId))activeAppId=notif.threadId;
              activeThreadId = activeAppId==='chat'?notif.threadId:null;
              renderScreen(model);
            },
          },
          [
            el('span', { className: 'jh-phone-notif-tag', text: notif.tag || '新消息' }),
            el('div', { className: 'jh-phone-notif-main' }, [
              el('strong', { text: notif.sender }),
              el('span', { text: notif.preview }),
            ]),
          ],
        ),
      );
    }

    if (!isCounty && model?.socialDesktopEnabled && typeof api?.phone?.setDesktopLayout === 'function') {
      const curLayout = model?.desktopLayout === 'standalone' ? 'standalone' : 'grouped';
      body.appendChild(
        el('div', { className: 'jh-phone-mode-bar', dataset: { phoneLayoutBar: '1' } }, [
          el('span', { text: '桌面模式' }),
          el('div', { className: 'jh-phone-mode-seg' }, [
            el('button', {
              type: 'button',
              className: `jh-phone-mode-btn${curLayout === 'grouped' ? ' is-active' : ''}`,
              text: '分类精简',
              onClick: async () => {
                await api.phone.setDesktopLayout('grouped');
                const nextModel = await fetchModel();
                if (nextModel) renderScreen(nextModel);
              },
            }),
            el('button', {
              type: 'button',
              className: `jh-phone-mode-btn${curLayout === 'standalone' ? ' is-active' : ''}`,
              text: '独立图标',
              onClick: async () => {
                await api.phone.setDesktopLayout('standalone');
                const nextModel = await fetchModel();
                if (nextModel) renderScreen(nextModel);
              },
            }),
          ]),
        ]),
      );
    }

    const makeTile = (app) => {
      const ov = tcfg.appOverrides?.[app.id] || null;
      const iconNode = el(
        'span',
        {
          className: `jh-phone-app-icon${ov?.iconUrl ? ' has-custom-img' : ''}`,
          'aria-hidden': 'true',
          style: ov?.bg ? `background:${ov.bg};` : undefined,
        },
        [
          renderAppIconContent(app.id, app.icon, ov),
          app.badge > 0 ? el('span', { className: 'jh-phone-app-badge', text: String(Math.min(99, app.badge)) }) : null,
        ],
      );
      return el(
        'button',
        {
          type: 'button',
          className: `jh-phone-app-tile${app.builtIn ? '' : ' is-custom'}${app.brand ? ` is-brand-${app.brand}` : ''}`,
          dataset: { phoneApp: app.id, appBrand: app.brand || app.id },
          onClick: () => {
            if (app.id === 'app_social_hub') ensureStyleSheet('social_cards').catch(() => {});
            activeAppId = app.id;
            activeThreadId = null;
            renderScreen(model);
          },
        },
        [
          iconNode,
          el('span', { className: 'jh-phone-app-label', text: ov?.label || app.title }),
        ],
      );
    };

    const baseApps = Array.isArray(model?.apps) ? model.apps : [];
    const countyExtra = countyApps.getCountyExtraApps(model);
    const extraOs7Apps = os7Apps.getExtraApps(model).filter((ex) => !baseApps.some((b) => b.id === ex.id));

    if (countyExtra.length > 0 && isCounty) {
      const eff = buildEffectiveMarketModel(model, getPhoneScopeKey(model));
      const marketPinned = eff.model.countyPhone?.market?.apps?.filter((a) => a.pinned && a.enabled) || [];
      const customMarketTiles = marketPinned.map((a) => ({
        id: 'market:' + a.id,
        title: a.spec.title,
        icon: a.spec.icon || '✦',
      }));
      const storeApp = extraOs7Apps.find((a) => a.id === 'os7_store')
        || baseApps.find((a) => a.id === 'os7_store')
        || { id: 'os7_store', title: '应用商店', icon: '🛍️', badge: 0, builtIn: true };

      const v85LifeExtras = [
        { id: 'u8_scout', title: '星探', icon: '🌟', builtIn: true },
        { id: 'app_calendar', title: '日历', icon: '📅', builtIn: true },
        { id: 'app_notes', title: '备忘录', icon: '📝', builtIn: true },
        { id: 'app_search', title: '全机搜索', icon: '🔎', builtIn: true },
        { id: 'app_undercover', title: '谁是卧底', icon: '🎭', builtIn: true },
      ];
      const flatApps = [
        ...countyExtra.filter((a) => ['app_weibo', 'app_tieba', 'app_xhs', 'app_meituan'].includes(a.id)),
        { ...storeApp, title: '应用商店', icon: storeApp.icon || '🛍️' },
        ...countyExtra.filter((a) => ['app_twitter', 'app_ins', 'app_porn', 'app_jianghu'].includes(a.id)),
        ...baseApps.filter((a) => a.id === 'map'),
        ...v85LifeExtras,
        ...baseApps.filter((a) => a.id === 'settings' || a.id.startsWith('custom:')),
        ...customMarketTiles,
      ];

      const flatGrid = el('div', { className: 'jh-phone-app-grid is-flat-desktop', dataset: { flatDesktop: '1' } });
      for (const [tileIndex, app] of flatApps.entries()) {
        if (modernCounty) {
          flatGrid.appendChild(renderAppIconTile(app, tcfg, {
            tileIndex, badgeCount: app.badge,
            onClick: () => {
              activeAppId = app.id;
              activeThreadId = null;
              surfaceState = 'app';
              renderScreen(model);
            },
          }));
        } else if (app.id === 'map') {
          const mapOv = tcfg.appOverrides?.map || null;
          flatGrid.appendChild(
            el('button', {
              type: 'button',
              className: 'jh-phone-app-tile',
              dataset: { phoneApp: 'map' },
              onClick: () => {
                activeAppId = 'map';
                activeThreadId = null;
                surfaceState = 'app';
                renderScreen(model);
              },
            }, [
              el('span', {
                className: `jh-phone-app-icon${mapOv?.iconUrl ? ' has-custom-img' : ''}`,
                'aria-hidden': 'true',
                style: mapOv?.bg ? `background:${mapOv.bg};` : undefined,
              }, [renderAppIconContent('map', app.icon, mapOv)]),
              el('span', { className: 'jh-phone-app-label', text: mapOv?.label || '大世界地图' }),
            ]),
          );
        } else {
          flatGrid.appendChild(makeTile(app));
        }
      }
      body.appendChild(flatGrid);
      return body;
    }

    const effOther = buildEffectiveMarketModel(model, getPhoneScopeKey(model));
    const otherMarketTiles = (effOther.model.countyPhone?.market?.apps || [])
      .filter((a) => a.pinned && a.enabled)
      .map((a) => ({ id: 'market:' + a.id, title: a.spec.title, icon: a.spec.icon || '✦' }));
    const grid = el('div', { className: 'jh-phone-app-grid is-flat-desktop', dataset: { flatDesktop: '1' } });
    for (const app of [...countyExtra, ...baseApps, ...extraOs7Apps, ...otherMarketTiles]) {
      grid.appendChild(makeTile(app));
    }
    body.appendChild(grid);
    return body;
  }

  function renderChatApp(model) {
    const body = el('div', { className: 'jh-phone-body jh-phone-chat' });
    const threads = model?.inbox?.threads || [];
    const queued = Array.isArray(model?.queuedMessages) ? model.queuedMessages : [];

    if (queued.length > 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-queue-banner' }, [
          el('span', { text: `已暂存 ${queued.length} 条手机消息（0 消耗）` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '合并填入主剧情',
            onClick: () => {
              const res = api?.phone?.flushQueuedMessages?.();
              if (res?.ok && res.data?.mergedDraft) {
                fillMainComposer(res.data.mergedDraft);
              }
            },
          }),
        ]),
      );
    }

    if (activeThreadId) {
      const thread = threads.find((t) => t.threadId === activeThreadId) || {
        threadId: activeThreadId,
        title: draftRecipient || activeThreadId.replace(/^(?:direct|group):/, ''),
        messages: [],
      };
      const hasInstant = thread.messages.some((m) => m.isInstant);

      body.appendChild(
        el('div', { className: 'jh-phone-mode-bar' }, [
          el('span', { text: chatReplyMode === 'instant' ? '副手即时回复（需已配副模型）' : '轻量模式（0 额外模型消耗）' }),
          el('div', { className: 'jh-phone-mode-seg' }, [
            el('button', {
              type: 'button',
              className: `jh-phone-mode-btn${chatReplyMode === 'light' ? ' is-active' : ''}`,
              text: '轻量',
              onClick: () => {
                chatReplyMode = 'light';
                renderScreen(model);
              },
            }),
            el('button', {
              type: 'button',
              className: `jh-phone-mode-btn${chatReplyMode === 'instant' ? ' is-active' : ''}`,
              text: '即时',
              onClick: () => {
                chatReplyMode = 'instant';
                renderScreen(model);
              },
            }),
          ]),
        ]),
      );

      const list = el('div', { className: 'jh-phone-msg-list' });
      const sharedPics = chatSharedPhotos.get(thread.threadId) || [];
      const sharedCards = loadPhoneSocialState(getPhoneScopeKey(model)).sharedToWechat?.[thread.threadId] || [];
      if (thread.messages.length === 0 && sharedPics.length === 0 && sharedCards.length === 0) {
        list.appendChild(
          el('div', {
            className: 'jh-phone-empty',
            text: chatReplyMode === 'instant'
              ? '暂无该会话记录，可在下方直接发送并调用副手模型即时回复，或点「📷 索要自拍」。'
              : '暂无该会话的历史标签消息，可直接写入主剧情、索要自拍或先暂存多条一起带回。',
          }),
        );
      } else {
        for (const msg of thread.messages) {
          const senderRow = el('div', { className: 'jh-phone-bubble-sender' }, [
            msg.isInstant ? `${msg.sender}` : `${msg.sender} · 第${msg.floorId + 1}楼`,
            msg.isInstant ? el('span', { className: 'jh-phone-instant-badge', text: '即时' }) : null,
          ]);
          list.appendChild(
            el('div', { className: `jh-phone-bubble${msg.isSelf ? ' is-self' : ''}` }, [
              senderRow,
              el('div', { className: 'jh-phone-bubble-text', text: msg.text }),
            ]),
          );
        }
        for (const pic of sharedPics) {
          list.appendChild(
            el('div', { className: 'jh-phone-bubble is-photo' }, [
              el('div', { className: 'jh-phone-bubble-sender', text: `${pic.sender} · 发来一张私照` }),
              el('img', {
                src: pic.url,
                alt: pic.caption,
                className: 'jh-phone-bubble-img',
                onClick: () => openImageLightbox(pic.url, `${pic.sender} · ${pic.caption}`),
              }),
              el('div', { className: 'jh-phone-row-title-line' }, [
                el('span', { className: 'jh-phone-row-sub', text: pic.caption }),
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '带入剧情',
                  onClick: () => fillMainComposer(`（${pic.sender}在微聊里刚给我发来一张「${pic.caption}」自拍，我点开放大仔细打量着照片里的细节，笑着回消息调侃她。）`),
                }),
              ]),
            ]),
          );
        }
        for (const sc of sharedCards) {
          list.appendChild(
            el('div', { className: 'jh-phone-bubble is-self is-share-card' }, [
              el('div', { className: 'jh-wx-share-card' }, [
                el('div', { className: 'jh-wx-share-hd', text: `转发自 ${sc.platform} · ${sc.author}` }),
                el('div', { className: 'jh-wx-share-body' }, [
                  el('div', { className: 'jh-wx-share-txt' }, [
                    el('strong', { text: sc.title }),
                    sc.note ? el('span', { text: `附言：${sc.note}` }) : null,
                  ]),
                  sc.imageUrl
                    ? el('img', {
                        src: sc.imageUrl,
                        alt: sc.title,
                        className: 'jh-wx-share-thumb',
                        onClick: () => openImageLightbox(sc.imageUrl, `${sc.platform} · ${sc.title}`),
                      })
                    : null,
                ]),
                el('div', { className: 'jh-wx-share-ft' }, [
                  el('span', { text: sc.time || '刚刚' }),
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-ghost',
                    text: '发进主剧情',
                    onClick: () => fillMainComposer(`（我在微信里把${sc.platform}上「${sc.author}」的内容《${sc.title}》转发给了${thread.title}${sc.note ? `，还附了句：「${sc.note}」` : ''}。）`),
                  }),
                ]),
              ]),
            ]),
          );
        }
      }
      body.appendChild(list);

      // 微聊互动快捷条（索要自拍 / 发红包 / 约出来）
      const isCounty = isCountyPhoneModel(model);
      body.appendChild(
        el('div', { className: 'jh-phone-chat-tools' }, [
          el('button', {
            type: 'button',
            className: 'jh-phone-chip',
            disabled: selfieBusy,
            text: selfieBusy ? '拍照中…' : '📷 索要自拍',
            onClick: async () => {
              if (selfieBusy) return;
              selfieBusy = true;
              renderScreen(model);
              try {
                const origin = api?.phone?.countyScope?.()?.stamp;
                const st = loadPhoneSocialState(getPhoneScopeKey(model));
                const preferEcchi = st.prefs?.ecchiFeed !== false;
                let url = '';
                let caption = '刚发来的自拍';
                if (isCounty) {
                  const tiers = preferEcchi ? ['ecchi', 'cosplay', 'sfw'] : ['sfw', 'ecchi'];
                  for (const t of tiers) {
                    const packRes = api?.media?.queryPack?.({
                      cardId: 'jinhe.modern.county',
                      character: thread.title,
                      tier: t,
                      allowNsfw: true,
                      limit: 40,
                    });
                    if (packRes?.ok && Array.isArray(packRes.data) && packRes.data.length > 0) {
                      const picked = packRes.data[Math.floor(Math.random() * packRes.data.length)];
                      url = picked.url;
                      caption = picked.title || (t === 'ecchi' ? '微醺私房擦边自拍' : '随手拍来的近照');
                      break;
                    }
                  }
                }
                if (!url) {
                  const gal = isCounty ? listCountyGirlGallery(thread.title) : [];
                  url = gal.length > 0
                    ? gal[Math.floor(Math.random() * gal.length)].url
                    : resolveAvatarForName(thread.title, model);
                  caption = gal.length > 0 ? '随手拍来的近照' : '刚发来的自拍';
                }
                if (!url && typeof api?.wanxiang?.generateMomentCg === 'function') {
                  const gen = await api.wanxiang.generateMomentCg({
                    actorId: thread.title,
                    actorName: thread.title,
                    sceneSummary: `${thread.title} 拿着手机对镜自拍发给玩家看，生活感实拍`,
                    tone: 'intimate',
                  });
                  if (gen?.ok && gen.data?.url) {
                    url = gen.data.url;
                    caption = '现拍发来的私房自拍';
                  }
                }
                if (origin !== api?.phone?.countyScope?.()?.stamp) return;
                if (url) {
                  const arr = chatSharedPhotos.get(thread.threadId) || [];
                  arr.push({ url, caption, sender: thread.title });
                  chatSharedPhotos.set(thread.threadId, arr.slice(-6));
                  if (!countyApps.appendSnapshot({
                    id: `selfie_${Date.now()}`,
                    title: `${thread.title} · 微聊自拍`,
                    url,
                    timeLabel: model?.statusBar?.timeText || '刚刚',
                  })) return;
                  toast(`${thread.title} 发来一张自拍，已存进本局相册`, 'info');
                } else {
                  fillMainComposer(`（我在微聊里给${thread.title}发消息：「拍张现在穿啥的自拍发来看看嘛。」）`);
                }
              } finally {
                selfieBusy = false;
                renderScreen(model);
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-phone-chip',
            text: '📞 语音/视频通话',
            onClick: () => {
              openPhoneCallModal(screenEl || frameEl, {
                county: isCountyPhoneModel(model),
                api,
                actorId: thread.title,
                actorName: thread.title,
                displayName: thread.title,
                mode: 'voice',
                avatarUrl: resolveAvatarForName(thread.title, model),
                placeName: model?.statusBar?.placeName || '金河县',
                onSendToStory: (storyLine) => fillMainComposer(storyLine),
                onToast: toast,
              });
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-phone-chip',
            text: '🧧 发红包 ¥131.4',
            onClick: () => fillMainComposer(`（我在微聊里直接给${thread.title}发去一个 ¥131.4 的微聊红包，附言：「拿去买杯好喝的，今晚见。」）`),
          }),
        ]),
      );

      if (hasInstant) {
        const lastInstantPair = thread.messages.filter((m) => m.isInstant).slice(-2);
        const summaryText = lastInstantPair.map((m) => `${m.sender}：「${m.text}」`).join('；');
        body.appendChild(
          el('div', { className: 'jh-phone-queue-banner' }, [
            el('span', { text: '将手机里刚聊的内容带回主剧情' }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '同步到输入框',
              onClick: () => {
                const title = model?.contract?.deviceTitle || model?.profile?.title || '随身机';
                fillMainComposer(`（刚才我在${title}里和${thread.title}聊了几句：${summaryText}）`);
              },
            }),
          ]),
        );
      }

      const input = el('input', {
        type: 'text',
        className: 'jh-phone-chat-input',
        placeholder: chatReplyMode === 'instant' ? `给「${thread.title}」发即时消息…` : `给「${thread.title}」写消息…`,
        disabled: instantBusy,
      });

      const queueBtn = chatReplyMode === 'light' && typeof api?.phone?.queueMessage === 'function'
        ? el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '暂存',
            title: '先留在待发队列，不关闭手机，稍后一并写入主剧情',
            onClick: async () => {
              const val = String(input.value || '').trim();
              if (!val) return;
              const qRes = api.phone.queueMessage({ recipient: thread.title, content: val });
              if (!qRes?.ok) {
                toast(qRes?.error?.message || '暂存失败', 'error');
                return;
              }
              input.value = '';
              toast(`已暂存（共 ${qRes.data.count} 条）`);
              const nextModel = await fetchModel();
              if (nextModel) renderScreen(nextModel);
            },
          })
        : null;

      const sendBtn = el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-primary',
        text: chatReplyMode === 'instant' ? (instantBusy ? '对方输入中…' : '即时发送') : '写入剧情',
        disabled: instantBusy,
        onClick: async () => {
          const val = String(input.value || '').trim();
          if (!val || instantBusy) return;
          if (chatReplyMode === 'instant') {
            if (typeof api?.phone?.sendInstantReply !== 'function') {
              toast('当前环境暂不支持副手即时回复，请切回轻量模式', 'error');
              return;
            }
            instantBusy = true;
            renderScreen(model);
            try {
              const res = await api.phone.sendInstantReply({
                recipient: thread.title,
                content: val,
                threadId: thread.threadId,
              });
              if (!res?.ok) {
                toast(res?.error?.message || '即时回复失败', 'error');
                return;
              }
              toast(`${thread.title} 已回复`);
            } finally {
              instantBusy = false;
              const nextModel = await fetchModel();
              if (nextModel) renderScreen(nextModel);
            }
            return;
          }
          const draft = buildPhoneReplyDraft({
            recipient: thread.title,
            content: val,
            deviceType: model?.contract?.deviceType,
          });
          if (draft.ok) fillMainComposer(draft.draftText);
        },
      });
      body.appendChild(el('div', { className: 'jh-phone-chat-bar' }, [input, queueBtn, sendBtn]));
      return body;
    }

    if (threads.length === 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-empty' }, [
          el('p', { text: '还没有收到来信。' }),
          el('p', { text: '打开通讯录，给惦记的人写几句。' }),
        ]),
      );
      return body;
    }

    for (const th of threads) {
      const av = resolveAvatarForName(th.title, model);
      body.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'jh-phone-list-row',
            onClick: () => {
              activeThreadId = th.threadId;
              renderScreen(model);
            },
          },
          [
            av ? el('img', { src: av, alt: th.title, className: 'jh-phone-avatar' }) : null,
            el('div', { className: 'jh-phone-row-main' }, [
              el('strong', { text: th.title }),
              el('span', { className: 'jh-phone-row-sub', text: th.preview }),
            ]),
            th.unreadCount > 0 ? el('span', { className: 'jh-phone-pill-badge', text: String(th.unreadCount) }) : null,
          ],
        ),
      );
    }
    return body;
  }

  function renderContactsApp(model) {
    const body = el('div', { className: 'jh-phone-body' });
    const contacts = model?.contacts || [];
    const isCounty = isCountyPhoneModel(model);
    if (contacts.length === 0 && !isCounty) {
      body.appendChild(el('div', { className: 'jh-phone-empty', text: '暂未同步到当前角色卡的人物列表。' }));
      return body;
    }
    for (const c of contacts) {
      const av = resolveAvatarForName(c.name, model);
      body.appendChild(
        el('div', { className: 'jh-phone-card-row' }, [
          av
            ? el('img', {
                src: av,
                alt: c.name,
                className: 'jh-phone-avatar',
                onClick: () => openImageLightbox(av, c.name),
              })
            : null,
          el('div', { className: 'jh-phone-row-main' }, [
            el('div', { className: 'jh-phone-row-title-line' }, [
              el('strong', { text: c.name }),
              c.present ? el('span', { className: 'jh-phone-tag is-live', text: '在场' }) : null,
              c.favor !== null && c.favor !== undefined ? el('span', { className: 'jh-phone-tag', text: `好感 ${c.favor}` }) : null,
            ]),
            el('span', {
              className: 'jh-phone-row-sub',
              text: [c.identity, c.relation, c.location, c.mood].filter(Boolean).join(' · ') || '暂无更多近况',
            }),
            c.platformHandles && Object.keys(c.platformHandles).length > 0
              ? el('span', {
                  className: 'jh-phone-row-sub',
                  text: `多平台网名：${Object.entries(c.platformHandles).map(([k, v]) => `${k}:${v}`).join(' · ')}`,
                })
              : null,
          ]),
          el('div', { className: 'jh-phone-btn-col' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '发消息',
              onClick: () => {
                draftRecipient = c.name;
                activeAppId = 'chat';
                activeThreadId = `direct:${c.name}`;
                renderScreen(model);
              },
            }),
          ]),
        ]),
      );
    }
    if (isCounty) {
      const existingNames = new Set(contacts.map((c) => c.name));
      const filter = api?.countyControl?.getPresetFilter?.();
      const others = Object.entries(COUNTY_DEFAULT_PORTRAITS).filter(([nm]) => !existingNames.has(nm) && !filter?.hit(nm));
      if (others.length > 0) {
        body.appendChild(el('div', { className: 'jh-phone-section-title', text: `金河县城熟人名录（其余 ${others.length} 位）` }));
        for (const [nm, av] of others) {
          body.appendChild(
            el('div', { className: 'jh-phone-card-row' }, [
              el('img', {
                src: av,
                alt: nm,
                className: 'jh-phone-avatar',
                onClick: () => openImageLightbox(av, nm),
              }),
              el('div', { className: 'jh-phone-row-main' }, [
                el('strong', { text: nm }),
                el('span', { className: 'jh-phone-row-sub', text: '点击发起微聊或同城邀约' }),
              ]),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '微聊',
                onClick: () => {
                  draftRecipient = nm;
                  activeAppId = 'chat';
                  activeThreadId = `direct:${nm}`;
                  renderScreen(model);
                },
              }),
            ]),
          );
        }
      }
    }
    os7Apps.renderOs7ContactsAddon(model, body);
    return body;
  }

  function renderWalletApp(model) {
    const body = el('div', { className: 'jh-phone-body' });
    const wallet = model?.wallet || { accounts: [], recentTransactions: [] };
    const isCounty = isCountyPhoneModel(model);
    const cash = extractPlayerCashNumber(model);

    if (isCounty) {
      body.appendChild(
        el('div', { className: 'jh-phone-wallet-hero' }, [
          el('span', { className: 'jh-phone-row-sub', text: '当前手头可用现金（实时同步）' }),
          el('div', { className: 'jh-phone-wallet-big', text: cash !== null ? `¥ ${cash.toLocaleString()}` : '以状态栏余额为准' }),
          el('div', { className: 'jh-phone-chip-row' }, [
            el('button', {
              type: 'button',
              className: 'jh-phone-chip',
              text: '🛵 美团外卖',
              onClick: () => { activeAppId = 'app_meituan'; renderScreen(model); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-phone-chip',
              text: '🎵 抖音直播打赏',
              onClick: () => { activeAppId = 'app_douyin'; renderScreen(model); },
            }),
          ]),
        ]),
      );
    }

    const ph=model?.countyPhone;
    if (ph) {
      const refresh=async()=>{const next=await fetchModel(); if (next && visible) renderScreen(next);};
      const chip=(text,onClick)=>el('button',{className:'jh-phone-chip',type:'button',text,onClick});
      const row=text=>el('div',{className:'jh-phone-card-row',text});
      if (ph.error) body.appendChild(row(ph.error));
      if (ph.pending) body.appendChild(chip('付款待核对 · 查原单',async()=>{
        const res=await api.phone.lookupAction(ph.pending);
        toast(res.ok?(res.data?'原单已保存':'原回答没有这笔交易'):res.error.message,'info');
        await refresh();
      }));
      body.appendChild(row('九号机凭证'));
      for(const r of ph.receipts||[]) body.appendChild(row([r.time,r.label,r.item||'', (r.kind==='business'?'+¥':'¥')+r.amount/100,r.id.slice(-6)].join(' · ')));
      if (ph.preferences) {
        body.appendChild(chip('前往「设置」管理通知与免打扰', () => { activeAppId = 'settings'; renderScreen(model); }));
      }
    }
    if (wallet.accounts.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-empty', text: '当前会话尚未启用金河插件统一账本（若由原卡管账，请查看 0 层状态栏）。' }));
    } else {
      for (const acc of wallet.accounts) {
        const subText = acc.source === 'card_mvu'
          ? '原卡 MVU 实时资产（只读）'
          : acc.scope === 'private'
            ? '私人分户'
            : '公共账房';
        body.appendChild(
          el('div', { className: 'jh-phone-card-row' }, [
            el('div', { className: 'jh-phone-row-main' }, [
              el('strong', { text: acc.label }),
              el('span', { className: 'jh-phone-row-sub', text: subText }),
            ]),
            el('span', { className: 'jh-phone-amount', text: acc.balanceText }),
          ]),
        );
      }
    }
    if (wallet.recentTransactions.length > 0) {
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '近期已落账流水（防重复扣款护航）' }));
      for (const tx of wallet.recentTransactions) {
        body.appendChild(
          el('div', { className: 'jh-phone-card-row' }, [
            el('div', { className: 'jh-phone-row-main' }, [
              el('strong', { text: tx.memo || tx.kind }),
              el('span', { className: 'jh-phone-row-sub', text: `单号 ${tx.actionId}` }),
            ]),
            el('span', { className: 'jh-phone-amount', text: tx.amountText }),
          ]),
        );
      }
    }
    os7Apps.renderOs7WalletAddon(model, body);
    return body;
  }

  let activeMomentsTopic = '全部';
  const MOMENTS_TOPIC_KEYWORDS = {
    '破防瞬间': ['破防', '崩溃', '无语', '离谱', '气死', 'emo', '哭'],
    '晒物晒生活': ['买了', '入手', '新买', '晒', '穿搭', '开箱', '收到', '包包', '手机'],
    '深夜心事': ['深夜', '睡不着', '失眠', '夜里', '凌晨', '想你', '心事', '孤独'],
    '感情线': ['喜欢', '约会', '牵手', '心动', '对象', '暧昧', '表白', '想见'],
    '求助提问': ['求助', '请问', '怎么', '推荐', '有谁知道', '帮帮', '怎么办', '？'],
    '吃喝玩乐': ['烧烤', '奶茶', '火锅', '喝酒', '夜市', '逛街', 'KTV', '宵夜', '好吃'],
    '抽象发疯': ['发疯', '抽象', '哈哈哈哈', '绷不住', '笑死', '沙雕', '整活'],
    '工作与排班': ['上班', '排班', '加班', '下班', '老板', '打工', '发工资', '值班'],
  };

  function renderMomentsApp(model) {
    const body = el('div', { className: 'jh-phone-body jh-wx-moments-page' });
    const isCounty = isCountyPhoneModel(model);
    const baseMoments = Array.isArray(model?.moments) ? model.moments : [];
    const parsedChatMoments = (Array.isArray(model?.feedItems) ? model.feedItems : [])
      .filter((it) => it.platformId === 'moments')
      .map((it, idx) => ({
        id: `pm_chat_${idx}`,
        author: it.title || '微信好友',
        timeLabel: '剧情原文同步',
        location: model?.statusBar?.placeName || '',
        content: it.preview || '',
        likesList: [],
        commentsList: [],
      }));

    // 微信朋友圈经典封面大图 + 右上角真 AI 刷新动态按钮
    const coverUrl = isCounty
      ? resolveCountySceneBackdrop({ placeName: model?.statusBar?.placeName || '解放路夜市' })
      : '';
    body.appendChild(
      el('div', { className: 'jh-wx-moments-cover' }, [
        coverUrl ? el('img', { src: coverUrl, alt: '朋友圈封面', className: 'jh-wx-cover-bg' }) : null,
        el('div', { className: 'jh-wx-cover-bar' }, [
          el('button', {
            type: 'button',
            className: 'jh-wx-ai-refresh',
            disabled: momentsAiBusy,
            text: momentsAiBusy ? 'AI生成真实动态中…' : '✨ AI刷新朋友圈',
            onClick: async () => {
              if (momentsAiBusy) return;
              if (typeof api?.phone?.generateSocialAppFeed !== 'function') {
                toast('当前环境未接入 AI 动态生成接口', 'error');
                return;
              }
              momentsAiBusy = true;
              renderScreen(model);
              try {
                const res = await api.phone.generateSocialAppFeed({ appId: 'moments' });
                if (!res?.ok) {
                  toast(res?.error?.message || 'AI 刷新朋友圈失败', 'error');
                  return;
                }
                const posts = res.data?.payload?.posts || [];
                if (posts.length > 0) {
                  const mapped = posts.map((p, idx) => {
                    const author = String(p.author || '好友').trim();
                    const origin = api?.phone?.countyScope?.()?.stamp;
                const gal = isCounty ? listCountyGirlGallery(author) : [];
                    const photo = gal[idx % Math.max(1, gal.length)]?.url || resolveAvatarForName(author, model);
                    return {
                      id: `wx_ai_${Date.now()}_${idx}`,
                      author,
                      timeLabel: String(p.timeLabel || '刚刚'),
                      location: String(p.location || ''),
                      content: String(p.content || ''),
                      photo,
                      likesList: Array.isArray(p.likes) ? p.likes : [],
                      commentsList: Array.isArray(p.comments) ? p.comments : [],
                      isAi: true,
                    };
                  });
                  const scopeKey = getPhoneScopeKey(model);
                  aiMomentsList = [...mapped, ...aiMomentsList].slice(0, 16);
                  updatePhoneSocialState(scopeKey, (st) => {
                    st.moments.aiPosts = [...mapped, ...(st.moments.aiPosts || [])].slice(0, 20);
                    return st;
                  });
                  toast(`已由 AI 结合当前剧情生成 ${mapped.length} 条新朋友圈（已按局保存）`, 'info');
                }
              } finally {
                momentsAiBusy = false;
                renderScreen(model);
              }
            },
          }),
        ]),
        el('div', { className: 'jh-wx-cover-me' }, [
          el('span', { text: '我的朋友圈' }),
          el('span', { className: 'jh-wx-me-av', text: '我' }),
        ]),
      ]),
    );

    const buzzBarSlot = el('div', { className: 'jh-v85-buzz-slot' });
    body.appendChild(buzzBarSlot);
    loadV85Views().then(({ renderV85BuzzTopicBar }) => {
      if (!buzzBarSlot.isConnected || typeof renderV85BuzzTopicBar !== 'function') return;
      buzzBarSlot.replaceChildren(renderV85BuzzTopicBar({
        el,
        activeTopic: activeMomentsTopic,
        onSelectTopic: (topic) => {
          activeMomentsTopic = topic || '全部';
          renderScreen(model);
        },
      }));
    }).catch(() => {});

    const persistedMoments = loadPhoneSocialState(getPhoneScopeKey(model)).moments?.aiPosts || [];
    const seenM = new Set();
    const allMoments = [...aiMomentsList, ...persistedMoments, ...parsedChatMoments, ...baseMoments].filter((m) => {
      const k = m?.id || `${m?.author}:${m?.content}`;
      if (seenM.has(k)) return false;
      seenM.add(k);
      return true;
    });
    const moments = activeMomentsTopic === '全部'
      ? allMoments
      : allMoments.filter((m) => {
          if (m?.topic === activeMomentsTopic) return true;
          const hay = `${m?.title || ''} ${m?.content || ''}`;
          const kws = MOMENTS_TOPIC_KEYWORDS[activeMomentsTopic] || [];
          return kws.some((kw) => hay.includes(kw));
        });
    if (moments.length === 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-empty' }, [
          el('p', { text: activeMomentsTopic === '全部'
            ? '朋友圈暂无新动态。点击上方「✨ AI刷新朋友圈」让角色结合最近剧情发真实朋友圈，或去「世间听风」查看。'
            : `「${activeMomentsTopic}」分类下暂无动态，可切换回全部或点击上方刷新。` }),
          activeMomentsTopic !== '全部'
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '查看全部朋友圈',
                onClick: () => { activeMomentsTopic = '全部'; renderScreen(model); },
              })
            : el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '打开世间听风',
                onClick: () => {
                  hide();
                  onOpenSidePane?.('wind');
                },
              }),
        ]),
      );
      return body;
    }

    for (const m of moments) {
      const av = resolveAvatarForName(m.author, model);
      const photoUrl = m.photo || '';
      const liked = likedMomentIds.has(m.id);
      const likesNames = [...(Array.isArray(m.likesList) ? m.likesList : [])];
      if (liked && !likesNames.includes('我')) likesNames.unshift('我');
      const comments = Array.isArray(m.commentsList) ? m.commentsList : [];

      body.appendChild(
        el('div', { className: 'jh-wx-post' }, [
          av
            ? el('img', { src: av, alt: m.author, className: 'jh-wx-av' })
            : el('span', { className: 'jh-wx-av is-fallback', text: String(m.author || '友').slice(0, 1) }),
          el('div', { className: 'jh-wx-post-main' }, [
            el('div', { className: 'jh-wx-post-name', text: m.author }),
            m.title ? el('div', { className: 'jh-phone-moment-title', text: m.title }) : null,
            el('p', { className: 'jh-wx-post-text', text: m.content }),
            photoUrl
              ? el('img', {
                  src: photoUrl,
                  alt: `${m.author} 朋友圈配图`,
                  className: 'jh-wx-post-photo',
                  loading: 'lazy',
                  onClick: () => openImageLightbox(photoUrl, `${m.author} 的朋友圈照片`),
                })
              : null,
            m.location ? el('div', { className: 'jh-wx-post-loc', text: m.location }) : null,
            el('div', { className: 'jh-wx-post-meta' }, [
              el('span', { text: m.timeLabel || '刚刚' }),
              el('div', { className: 'jh-wx-post-btns' }, [
                el('button', {
                  type: 'button',
                  className: `jh-wx-act${liked ? ' is-liked' : ''}`,
                  text: liked ? '❤️ 已赞' : '🤍 赞',
                  onClick: () => {
                    if (liked) likedMomentIds.delete(m.id);
                    else likedMomentIds.add(m.id);
                    renderScreen(model);
                  },
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-wx-act',
                  text: '评论',
                  onClick: () => {
                    fillMainComposer(`（我刷到${m.author}刚发的朋友圈「${String(m.content || '').slice(0, 38)}」，点了个赞并在底下留了条评论。）`);
                  },
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-wx-act',
                  text: '现画配图',
                  onClick: async () => {
                    const scopeKey = getPhoneScopeKey(model);
                    toast(`正在为 ${m.author} 的朋友圈现画配图…`, 'info');
                    const g = await generatePhoneAppImage({
                      api,
                      scopeKey,
                      appLabel: '微信朋友圈实拍配图',
                      actorName: m.author,
                      caption: m.content,
                      placeName: m.location || model?.statusBar?.placeName || '金河县',
                    });
                    if (!g.ok) return toast(g.error?.message || '生图失败', 'warning');
                    m.photo = g.data.url;
                    updatePhoneSocialState(scopeKey, (s) => {
                      const hit = (s.moments.aiPosts || []).find((x) => x.id === m.id);
                      if (hit) hit.photo = g.data.url;
                      return s;
                    });
                    toast('朋友圈配图已生成并更新', 'info');
                    renderScreen(model);
                  },
                }),
              ]),
            ]),
            likesNames.length > 0 || comments.length > 0
              ? el('div', { className: 'jh-wx-social-box' }, [
                  likesNames.length > 0
                    ? el('div', { className: 'jh-wx-likes-line', text: `♡ ${likesNames.join('，')}` })
                    : null,
                  ...comments.map((c) =>
                    el('div', { className: 'jh-wx-comment-line' }, [
                      el('strong', { text: c.user || '好友' }),
                      c.replyTo ? el('span', { text: ` 回复 ${c.replyTo}` }) : null,
                      el('span', { text: `：${c.text || ''}` }),
                    ]),
                  ),
                ])
              : null,
          ]),
        ]),
      );
    }
    return body;
  }

  function renderMemoApp(model) {
    const body = el('div', { className: 'jh-phone-body' });
    const notes = model?.memo || [];
    if (notes.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-empty', text: '暂无置顶铁律或未了约定。' }));
    } else {
      for (const n of notes) {
        body.appendChild(
          el('div', { className: 'jh-phone-moment-card' }, [
            el('div', { className: 'jh-phone-moment-head' }, [
              el('strong', { text: n.title }),
              el('span', { text: n.kind }),
            ]),
            el('p', { className: 'jh-phone-moment-body', text: n.detail }),
          ]),
        );
      }
    }
    body.appendChild(
      el('div', { className: 'jh-phone-action-foot' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '打开金河太史令（完整记忆表）',
          onClick: () => {
            hide();
            onOpenHub?.('chronicle');
          },
        }),
      ]),
    );
    return body;
  }

  function renderAlbumApp(model) {
    if (isCountyPhoneModel(model)) {
      return countyApps.renderCountyAlbumApp(model, () => renderScreen(model), {
        onOpenHub: (tab) => {
          hide();
          onOpenHub?.(tab);
        },
      });
    }
    const body = el('div', { className: 'jh-phone-body' });
    const album = model?.album || [];
    if (album.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-empty', text: '相册暂无已归档立绘或剧照。' }));
    } else {
      const grid = el('div', { className: 'jh-phone-album-grid' });
      for (const img of album) {
        grid.appendChild(
          el('div', {
            className: 'jh-phone-album-item is-clickable',
            onClick: () => openImageLightbox(img.url, img.title || '相册'),
          }, [
            el('img', { src: img.url, alt: img.title, loading: 'lazy' }),
            el('span', { text: img.title }),
          ]),
        );
      }
      body.appendChild(grid);
    }
    body.appendChild(
      el('div', { className: 'jh-phone-action-foot' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '打开立绘与场景工坊',
          onClick: () => {
            hide();
            onOpenHub?.('media');
          },
        }),
      ]),
    );
    return body;
  }

  let v85ViewsPromise = null;
  function loadV85Views() {
    if (!v85ViewsPromise) v85ViewsPromise = import('./phone_v85_views.js');
    return v85ViewsPromise;
  }

  function renderMapApp(model) {
    const body = el('div', { className: 'jh-phone-body', dataset: { inShellMap: '1' } });
    const mapSlot = el('div', { className: 'jh-v85-slot' }, [
      el('div', { className: 'jh-phone-moment-card' }, [
        el('strong', { text: `当前定位：${model?.statusBar?.placeName || '金河地界'}` }),
        el('p', { className: 'jh-phone-moment-body', text: '手机壳内导航地图（共用万世舆图底座），正在载入附近地点…' }),
      ]),
    ]);
    body.appendChild(mapSlot);
    loadV85Views().then(({ renderV85InShellMapView }) => {
      if (!mapSlot.isConnected) return;
      const view = renderV85InShellMapView({
        el,
        model,
        onShareToWechat: (summary) => {
          fillMainComposer?.(`[位置] ${summary.placeName}`);
        },
        onDraftToStory: (draftText) => {
          fillMainComposer?.(draftText);
        },
        onOpenWorldMap: typeof onOpenSidePane === 'function'
          ? () => { hide(); onOpenSidePane('atlas'); }
          : null,
        toast,
      });
      while (mapSlot.firstChild) mapSlot.removeChild(mapSlot.firstChild);
      mapSlot.appendChild(view);
    }).catch(() => {});
    os7Apps.renderOs7MapAddon(model, body);
    return body;
  }

  function renderWallpaperApp(model) {
    if (!themeStudio) {
      themeStudio = createPhoneThemeStudio({
        el,
        toast,
        getCardScope: getCardThemeScope,
        onChanged: () => applyPhoneWindowAndTheme(0, cachedModel),
      });
    }
    const eff = buildEffectiveMarketModel(model, getPhoneScopeKey(model));
    return themeStudio.render(eff.model, () => renderScreen(model));
  }

  let settingsPromptTarget = 'global';

  function renderSettingsApp(model) {
    let body = el('div', { className: 'jh-phone-body' });
    const scopeKey = getPhoneScopeKey(model);
    const st = loadPhoneSocialState(scopeKey);
    const isCounty = isCountyPhoneModel(model);
    const v85SettingsSlot = el('div', { className: 'jh-v85-slot' });
    body.appendChild(v85SettingsSlot);
    body.appendChild(el('button', {type:'button',className:'jh-btn jh-btn-primary',
      text:'AI 输入与输出 · 全局设置',
      onClick:async()=> (await import('./generation_settings.js')).openGenerationSettings(api)}));
    loadV85Views().then(({ renderV85SettingsPanel }) => {
      if (!v85SettingsSlot.isConnected) return;
      const panel = renderV85SettingsPanel({
        el,
        model,
        scopeKey,
        onJumpToHub: (jump) => {
          if (typeof onOpenSidePane === 'function') {
            hide();
            onOpenSidePane('settings', jump);
          } else {
            toast(`请在大中枢设置「${jump.reason || jump.hubTarget}」，完成后返回随身机`, 'info');
          }
        },
        onOpenWallpaper: () => {
          activeAppId = 'wallpaper';
          surfaceState = 'app';
          renderScreen(model);
        },
        onOpenSetting: (sec) => {
          if (sec?.id === 'hub_shortcuts' && typeof onOpenSidePane === 'function') {
            hide();
            onOpenSidePane('settings');
            return;
          }
          legacyDetails.open = true;
          legacyDetails.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
          toast(`已展开「${sec?.label || '相关设置'}」对应的本机配置项`, 'info');
        },
        toast,
      });
      while (v85SettingsSlot.firstChild) v85SettingsSlot.removeChild(v85SettingsSlot.firstChild);
      v85SettingsSlot.appendChild(panel);
    }).catch(() => {});
    const legacyDetails = el('details', { className: 'jh-v85-card jh-v85-legacy-settings', dataset: { legacySettings: '1' } }, [
      el('summary', { className: 'jh-v85-section-title', text: '展开高级与旧版兼容设置（变量台/提示词/路由）' }),
    ]);
    const legacyHost = el('div', { className: 'jh-v85-legacy-body' });
    legacyDetails.appendChild(legacyHost);
    body.appendChild(legacyDetails);
    const rootBody = body;
    body = legacyHost;
    if(isCounty){
      const scope=model.countyScope?.stamp;
      const mode=loadPhoneAiConfig().routeMode;
      const box=el('section',{className:'jh-config76',dataset:{config76:'1'}});
      const heading=el('strong',{text:'功能配置中心'});
      const rows=el('div',{role:'status'});
      const entry=(title,state,hint)=>el('div',{className:'jh-status76'},[
        el('b',{text:title}),el('strong',{text:state}),el('small',{text:hint})]);
      const setup=el('button',{type:'button',className:'jh-btn jh-btn-primary',text:'按需配置',onClick:async()=>{
        if(api.openQuickSetupWizard)return api.openQuickSetupWizard({force:true});
        const wizard=await import('./quick_setup_wizard.js');
        if(box.isConnected)wizard.openQuickSetupWizard({api,scopeKey,onToast:toast,onApplied:()=>renderScreen(model)});
      }});
      box.append(heading,setup,rows);
      body.appendChild(box);
      rows.textContent='正在检查本局配置…';
      import('./quick_setup_wizard.js').then(m=>m.probeQuickSetupEnvironment(api)).then(info=>{
        if(!box.isConnected||scope!==api.phone.countyScope()?.stamp)return;
        const ph=model.countyPhone;
        const off=mode==='off',aux=mode==='assistant_only';
        const route=off?'已关闭':aux?(info.assistantReady?'已配副模型':'待配副模型'):mode==='auto'?'自动选择':'沿用酒馆';
        const paint=st.prefs?.imageGenMode;
        rows.replaceChildren(
          entry('手机与钱包',ph?.money?'本局已接入':ph?.social?'仅社交':'等待本局','好友关系、订单和余额由本局计算。'),
          entry('AI 聊天',route,off?'只发送或浏览，下方可重新打开。':'首次发送前确认。模型失败可重试，不用固定回复。'),
          entry('普通评论',off||!ph?.preferences?.commentModel?'已关闭':'可能计费','开关在下方「通知与隐私」。手动生成另算。'),
          entry('正文往来',ph?.storyShare?Object.values(ph.storyShare).filter(Boolean).length+' 人授权':'未接入','在微信好友菜单里逐人设置，群聊不回传。'),
          entry('应用工坊',ph?.market?'可试用':'待接入','本地制作不用模型。AI 设计与居民对白可能计费。'),
          entry('生图',paint==='r2_only'?'只看图库':info.mediaReady?'已读到配置':'待检查渠道','已有立绘仍可看。实际出图要另测，生图单独计费。'),
          entry('独立副模型',info.assistantReady?'已填配置':'选配','使用酒馆主模型时无需重复填地址。')
        );
        rows.appendChild(el('small',{text:'此次只读设置，未发测试请求。网络是否连通以实际调用为准。'}));
      }).catch(()=>{rows.textContent='未能读取配置，仍可使用下面的原设置。';});
    }
    const curWp = resolvePhoneWallpaperStyle();
    const curTheme = loadPhoneThemeConfig(getCardThemeScope(model));

    if (isCounty) {
      const curDialect = api?.countyControl?.getDialogueLanguage?.()?.data?.mode || 'bilingual';
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '对白口吻 · 方言 / 全员说普通话' }));
      body.appendChild(
        el('div', { className: 'jh-gp-pills', dataset: { phoneDialectBar: '1' } }, [
          { id: 'mandarin', label: '全员说普通话' },
          { id: 'bilingual', label: '方言＋普通话意译' },
          { id: 'dialect', label: '纯方言原声' },
        ].map((opt) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${curDialect === opt.id ? ' is-active' : ''}`,
            dataset: { phoneDialectOpt: opt.id },
            text: opt.label,
            onClick: async () => {
              const res = await api?.countyControl?.setDialogueLanguage?.({ mode: opt.id });
              if (res?.ok) {
                toast(`已切换对白口吻：${opt.label}（主剧情与手机聊天立即生效）`, 'info');
                renderScreen(model);
              }
            },
          }),
        )),
      );
    }

    const curAiCfg = loadPhoneAiConfig();
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: isCounty ? '九号机 AI 路由与额度中心（全局总闸）' : '随身工具 AI 路由与额度中心' }));
    body.appendChild(
      el('div', { className: 'jh-gp-pills', dataset: { phoneAiRouteBar: '1' } }, PHONE_AI_ROUTE_MODES.map((opt) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${curAiCfg.routeMode === opt.id ? ' is-active' : ''}`,
          dataset: { phoneAiRoute: opt.id },
          text: opt.short,
          title: opt.label,
          onClick: () => {
            savePhoneAiConfig({ routeMode: opt.id });
            toast(`已切换九号机 AI 路由：${opt.label}`, 'info');
            renderScreen(model);
          },
        }),
      )),
    );
    body.appendChild(
      el('div', {
        className: 'jh-phone-row-sub',
        style: 'padding:2px 4px 6px;',
        text: `当前模式：${(PHONE_AI_ROUTE_MODES.find((m) => m.id === curAiCfg.routeMode) || PHONE_AI_ROUTE_MODES[0]).label}。关闭后停止手机对白和内容生成。生图与主剧情单独设置。`,
      }),
    );

    if (typeof api?.phone?.getWorldbookSyncState === 'function') {
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '本卡世界书联动（换不同角色卡自动换世界观）' }));
      const wbBox = el('div', {
        className: 'jh-phone-wb-sync-box',
        dataset: { phoneWbSync: '1' },
        style: 'padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);margin-bottom:10px;',
      });
      body.appendChild(wbBox);
      import('./phone_wb_settings.js').then((m) => m.mountPhoneWorldbookSettingsSection({ container: wbBox, api, onToast: toast })).catch(() => {});
    }
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '🔊 语音朗读（TTS · 微信语音 / 实时通话 / 抖音直播）' }));
    const ttsHost = el('div', { className: 'jh-phone-tts-host', dataset: { phoneTtsHost: '1' } });
    const ttsToggleBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-sm',
      text: '🔊 展开语音朗读（TTS）配置与角色声线绑定',
      onClick: async () => {
        if (ttsHost.dataset.loaded === '1') {
          ttsHost.hidden = !ttsHost.hidden;
          ttsToggleBtn.textContent = ttsHost.hidden ? '🔊 展开语音朗读（TTS）配置与角色声线绑定' : '收起语音朗读（TTS）配置';
          return;
        }
        ttsHost.textContent = '正在加载语音朗读配置…';
        ttsHost.hidden = false;
        try {
          const mod = await import('./phone_tts_settings.js');
          const actors = (model?.countyPhone?.people || []).map((p) => p?.name).filter(Boolean);
          ttsHost.replaceChildren(mod.renderPhoneTtsSettingsCard({ actors, onToast: toast }));
          ttsHost.dataset.loaded = '1';
          ttsToggleBtn.textContent = '收起语音朗读（TTS）配置';
        } catch {
          ttsHost.textContent = '语音朗读配置加载失败';
        }
      },
    });
    ttsHost.hidden = true;
    body.appendChild(el('div', { className: 'jh-phone-card' }, [ttsToggleBtn, ttsHost]));
    if (isCounty) {
      body.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-phone-list-row',
          disabled: townBatchBusy,
          onClick: async () => {
            if (townBatchBusy) return;
            townBatchBusy = true;
            renderScreen(model);
            try {
              await runTownBatchRefresh({
                api,
                scopeKey,
                placeName: model?.statusBar?.placeName || '金河县',
                onToast: toast,
              });
            } finally {
              townBatchBusy = false;
              if (visible) renderScreen(model);
            }
          },
        }, [
          el('div', { className: 'jh-phone-row-main' }, [
            el('strong', { text: townBatchBusy ? '正在一次生成全城 7 平台联动动态…' : '✨ 一次调用批量刷新全城 7 平台热点' }),
            el('span', { className: 'jh-phone-row-sub', text: '1 次请求同时更新朋友圈 / 微博 / 金河县吧 / 小红书 / X / Ins / JinheHub，省去逐个刷新扣费' }),
          ]),
          el('span', { className: 'jh-phone-tag is-live', text: townBatchBusy ? '生成中' : '批量刷' }),
        ]),
        el('button', {
          type: 'button',
          className: 'jh-phone-list-row',
          onClick: async () => {
            if (typeof api?.openQuickSetupWizard === 'function') {
              api.openQuickSetupWizard({ force: true });
            } else {
              const mod = await import('./quick_setup_wizard.js');
              mod.openQuickSetupWizard({ api, scopeKey, onToast: toast, onApplied: () => renderScreen(model) });
            }
          },
        }, [
          el('div', { className: 'jh-phone-row-main' }, [
            el('strong', { text: '打开全插件一站式新手快捷设置' }),
            el('span', { className: 'jh-phone-row-sub', text: '一屏切换懒人方案、全员普通话、立绘、AI 额度总闸与窗口形态' }),
          ]),
          el('span', { className: 'jh-phone-tag is-live', text: '去配置' }),
        ]),
      );
    }

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '小手机外观、主题、图标与窗口自由度' }));
    body.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-phone-list-row',
        onClick: () => {
          themeStudio?.setTab('theme');
          activeAppId = 'wallpaper';
          renderScreen(model);
        },
      }, [
        el('div', { className: 'jh-phone-row-main' }, [
          el('strong', { text: '主题配色 / 桌面壁纸 / 自定义图标 / 拖拽窗口' }),
          el('span', { className: 'jh-phone-row-sub', text: `壁纸：${curWp.label} · 图标：${curTheme.gridCols}列 · 支持自建主题、换单个 App 图标与名称、PC 自由缩放拖拽与手机半屏/悬浮球` }),
        ]),
        el('span', { className: 'jh-phone-tag is-live', text: '定制' }),
      ]),
    );

    if (isCounty) {
      const imgCfg = getPhoneImageGenConfig(scopeKey);
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: 'AI 一次生成条数 & 陌生人设画风' }));
      body.appendChild(
        el('div', { className: 'jh-gp-pills' }, [1, 2, 3, 4, 6, 8, 10].map((cnt) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${imgCfg.batchCount === cnt ? ' is-active' : ''}`,
            text: `${cnt} 条/次`,
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => { s.prefs.batchCount = cnt; return s; });
              toast(`已设定 AI 每次刷新生成 ${cnt} 条图文`, 'info');
              renderScreen(model);
            },
          }),
        )),
      );
      body.appendChild(
        el('div', { className: 'jh-gp-pills' }, PHONE_STYLE_PRESETS.map((sp) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${imgCfg.stylePreset === sp.id ? ' is-active' : ''}`,
            text: sp.label,
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => { s.prefs.stylePreset = sp.id; return s; });
              toast(`已切换陌生博主与生图风格：${sp.label}`, 'info');
              renderScreen(model);
            },
          }),
        )),
      );

      // AI 生成图文提示词编辑栏目
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: 'AI 图文生成提示词编辑工坊' }));
      const promptTargets = [
        ['global', '全局总规则'],
        ['twitter', 'X 推特'],
        ['ins', 'Instagram'],
        ['porn', 'JinheHub'],
        ['weibo', '微博'],
        ['tieba', '金河县吧'],
        ['xhs', '小红书'],
        ['douyin_live', '抖音直播'],
      ];
      const promptSel = el('select', { className: 'jh-psheet-input' }, promptTargets.map(([k, lbl]) =>
        el('option', { value: k, text: `编辑提示词：${lbl}` }),
      ));
      promptSel.value = settingsPromptTarget;
      const textPromptVal = imgCfg.customTextPrompts?.[settingsPromptTarget] ?? DEFAULT_APP_TEXT_PROMPTS[settingsPromptTarget] ?? '';
      const textPromptArea = el('textarea', {
        className: 'jh-psheet-textarea',
        rows: 4,
        placeholder: '自定义 AI 生成该平台图文时的口吻、人物类型、擦边尺度与内容偏好…',
      });
      textPromptArea.value = textPromptVal;
      promptSel.addEventListener('change', () => {
        settingsPromptTarget = promptSel.value;
        renderScreen(model);
      });

      const imgPrefixArea = el('textarea', {
        className: 'jh-psheet-textarea',
        rows: 2,
        placeholder: '全 App 生图正向提示词前缀（例如画师串、镜头质感、丝袜/体型/穿搭偏好，留空使用系统默认）…',
      });
      imgPrefixArea.value = imgCfg.customImagePromptPrefix;

      const imgNegArea = el('textarea', {
        className: 'jh-psheet-textarea',
        rows: 2,
        placeholder: '全 App 生图负向排除提示词（例如 bad hands, extra fingers, deformed, blurry…）',
      });
      imgNegArea.value = imgCfg.customImagePromptNegative;

      body.appendChild(
        el('div', { className: 'jh-prompt-editor-box' }, [
          promptSel,
          textPromptArea,
          el('label', { className: 'jh-psheet-field' }, [
            el('span', { className: 'jh-psheet-flabel', text: '配图生图 · 正向自定义提示词前缀' }),
            imgPrefixArea,
          ]),
          el('label', { className: 'jh-psheet-field' }, [
            el('span', { className: 'jh-psheet-flabel', text: '配图生图 · 负向排除提示词' }),
            imgNegArea,
          ]),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '保存全部提示词',
              onClick: () => {
                updatePhoneSocialState(scopeKey, (s) => {
                  s.prefs.customTextPrompts[settingsPromptTarget] = String(textPromptArea.value || '').trim();
                  s.prefs.customImagePromptPrefix = String(imgPrefixArea.value || '').trim();
                  s.prefs.customImagePromptNegative = String(imgNegArea.value || '').trim();
                  return s;
                });
                toast('已保存 AI 文案与生图提示词设置，立即对全手机生效', 'info');
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '恢复当前项默认',
              onClick: () => {
                updatePhoneSocialState(scopeKey, (s) => {
                  delete s.prefs.customTextPrompts[settingsPromptTarget];
                  return s;
                });
                toast('已恢复当前平台默认提示词', 'info');
                renderScreen(model);
              },
            }),
          ]),
        ]),
      );

      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '全 App 配图生图策略（微博/贴吧/小红书/抖音/X/Ins/影院/朋友圈）' }));
      for (const mOpt of PHONE_IMAGE_GEN_MODES) {
        const active = imgCfg.mode === mOpt.id;
        body.appendChild(
          el('button', {
            type: 'button',
            className: `jh-phone-list-row${active ? ' is-selected' : ''}`,
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => { s.prefs.imageGenMode = mOpt.id; return s; });
              toast(`已切换手机配图生图模式：${mOpt.label}`, 'info');
              renderScreen(model);
            },
          }, [
            el('div', { className: 'jh-phone-row-main' }, [
              el('strong', { text: mOpt.label }),
              el('span', { className: 'jh-phone-row-sub', text: mOpt.desc }),
            ]),
            active ? el('span', { className: 'jh-phone-tag is-live', text: '当前' }) : null,
          ]),
        );
      }

      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '生图默认尺度与生图渠道' }));
      body.appendChild(
        el('div', { className: 'jh-gp-pills' }, PHONE_IMAGE_GEN_TIERS.map((tOpt) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${imgCfg.tier === tOpt.id ? ' is-active' : ''}`,
            text: tOpt.label,
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => { s.prefs.imageGenTier = tOpt.id; return s; });
              toast(`已设定手机默认生图尺度：${tOpt.label}`, 'info');
              renderScreen(model);
            },
          }),
        )),
      );
      body.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-phone-list-row',
          onClick: () => { hide(); onOpenHub?.('media'); },
        }, [
          el('div', { className: 'jh-phone-row-main' }, [
            el('strong', { text: '配置生图渠道与密钥（NAI / OpenAI / ComfyUI / 酒馆 /sd）' }),
            el('span', { className: 'jh-phone-row-sub', text: '打开立绘与场景工坊，手机所有 App 的「现画配图」均复用该渠道' }),
          ]),
          el('span', { className: 'jh-phone-tag', text: '去配置' }),
        ]),
      );

      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '内容氛围与调卡工具' }));
      body.appendChild(
        el('button', {
          type: 'button',
          className: `jh-phone-list-row${st.prefs?.ecchiFeed !== false ? ' is-selected' : ''}`,
          onClick: () => {
            const nextVal = st.prefs?.ecchiFeed === false;
            updatePhoneSocialState(scopeKey, (s) => { s.prefs.ecchiFeed = nextVal; return s; });
            toast(nextVal ? '已开启真实擦边内容（微博/小红书/抖音/自拍）' : '已切换为偏日常清淡模式', 'info');
            renderScreen(model);
          },
        }, [
          el('div', { className: 'jh-phone-row-main' }, [
            el('strong', { text: '真实擦边与深夜夜场内容' }),
            el('span', { className: 'jh-phone-row-sub', text: '开启后微博、小红书、抖音直播与微聊自拍优先展示真实擦边穿搭与夜场互动' }),
          ]),
          el('span', { className: `jh-phone-tag${st.prefs?.ecchiFeed !== false ? ' is-live' : ''}`, text: st.prefs?.ecchiFeed !== false ? '已开' : '关闭' }),
        ]),
      );
      body.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-phone-list-row',
          onClick: () => { activeAppId = 'app_var_console'; renderScreen(model); },
        }, [
          el('div', { className: 'jh-phone-row-main' }, [
            el('strong', { text: '调卡与变量工作台（方言 / 现金 / 预设人物显隐）' }),
            el('span', { className: 'jh-phone-row-sub', text: '集中管理当前存档的 MVU 数值、方言与 6.2 人物显隐名单' }),
          ]),
          el('span', { className: 'jh-phone-tag', text: '进入' }),
        ]),
      );
      body.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-phone-list-row',
          onClick: () => {
            clearPhoneSocialState(scopeKey);
            toast('已清空本局手机微博/贴吧/小红书/抖音本地缓存', 'info');
            renderScreen(model);
          },
        }, [
          el('div', { className: 'jh-phone-row-main' }, [
            el('strong', { text: '重置本局社交动态缓存' }),
            el('span', { className: 'jh-phone-row-sub', text: '仅清空本局微博/贴吧/小红书等缓存，不影响微信好友与钱包余额' }),
          ]),
          el('span', { className: 'jh-phone-tag', text: '清理' }),
        ]),
      );
    }

    const ph = model?.countyPhone;
    if (ph?.preferences) {
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '通知与隐私（6.2 新档）' }));
      for (const [key, title] of Object.entries({ private: '锁屏隐藏消息预览', dnd: '微聊全局免打扰', pause: '暂停人物主动联系', ...(ph.social?{commentModel:'普通评论使用酒馆模型（可能计费）'}:{}), silent: '静音剧情提示' })) {
        const active = key === 'commentModel' ? ph.preferences[key] !== false : Boolean(ph.preferences[key]);
        body.appendChild(
          el('button', {
            type: 'button',
            className: `jh-phone-list-row${active ? ' is-selected' : ''}`,
            onClick: async () => {
              const changed=await api.phone.dispatch({ type: 'preferences', stamp: model.countyScope.stamp, key, value: !active });
              if(!changed.ok)return toast(changed.error.message,'warning');
              const next = await fetchModel();
              if (next && visible) renderScreen(next);
            },
          }, [
            el('div', { className: 'jh-phone-row-main' }, [el('strong', { text: title })]),
            el('span', { className: `jh-phone-tag${active ? ' is-live' : ''}`, text: active ? '开' : '关' }),
          ]),
        );
      }
    }

    const curMode = api?.shell?.getState?.()?.data?.phoneMode || model?.phoneMode || 'auto';
    const options = [
      { id: 'auto', label: '自动探测（推荐）', desc: '检测到原卡自带手机时弹窗二选一，无原卡手机时直开金河随身机' },
      { id: 'jinhe_os', label: '始终使用金河通用随身机', desc: '所有卡片统一使用插件通用随身机外壳，跨卡体验一致' },
      { id: 'card_native', label: '优先使用原卡自带手机', desc: '如《金河夜市》旧九号机或《金河大学》受保护 UniPhone' },
    ];
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '双手机互斥策略' }));
    for (const opt of options) {
      body.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: `jh-phone-list-row${curMode === opt.id ? ' is-selected' : ''}`,
            onClick: () => {
              api?.shell?.setPhoneMode?.(opt.id);
              toast(`已切换手机策略：${opt.label}`, 'info');
              renderScreen({ ...model, phoneMode: opt.id });
            },
          },
          [
            el('div', { className: 'jh-phone-row-main' }, [
              el('strong', { text: opt.label }),
              el('span', { className: 'jh-phone-row-sub', text: opt.desc }),
            ]),
            curMode === opt.id ? el('span', { className: 'jh-phone-tag is-live', text: '当前' }) : null,
          ],
        ),
      );
    }
    return rootBody;
  }

  function renderCustomApp(model, app) {
    const body = el('div', { className: 'jh-phone-body' });
    body.appendChild(
      el('div', { className: 'jh-phone-moment-card' }, [
        el('div', { className: 'jh-phone-moment-head' }, [
          el('strong', { text: `${app.icon || '✦'} ${app.title}` }),
          el('span', { text: '单卡专属插槽' }),
        ]),
        el('p', { className: 'jh-phone-moment-body', text: app.description || '该应用由当前角色卡通过 runtimeV4.phone.customApps 声明接入。' }),
        app.promptTemplate
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '填入行动草稿',
              onClick: () => fillMainComposer(app.promptTemplate),
            })
          : null,
      ]),
    );
    return body;
  }

  let phoneStamp;
  let lastScopeKey = '';
  let returnAppId = null;
  const PLATFORM_IM_IDS = new Set(['qq', 'wechat', 'line', 'sms', 'email']);

  // OS 8.3 · P3.1：独立平台页。五类通信进入按平台过滤的会话列表与消息详情；
  // 其余平台进入真实 feedItems 动态卡片（展示条目正文、发送人、内联令牌与统计），不再只显示标题摘要。
  function renderPlatformRoute(model, appMeta, appId) {
    const single = appId.startsWith('platform:') ? appId.slice('platform:'.length) : '';
    const targetPlatforms = single ? [single] : (appMeta?.platforms || []);
    const title = appMeta?.title || single || '平台';
    const wrap = el('div', { className: 'jh-phone-body jh-phone-moments jh-phone-platform-app' });

    if (single && PLATFORM_IM_IDS.has(single)) {
      const allThreads = (model?.inbox?.threads || []).filter((t) => (t.platformId || 'wechat') === single);
      if (activeThreadId) {
        const thread = allThreads.find((t) => t.threadId === activeThreadId) || null;
        if (thread) {
          wrap.appendChild(
            el('div', { className: 'jh-phone-row-title-line jh-phone-thread-head' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '‹ 会话列表',
                onClick: () => { activeThreadId = null; renderScreen(model); },
              }),
              el('strong', { text: thread.title || '会话' }),
              single === 'email'
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-ghost',
                    text: '↩ 回复全部（填入主剧情）',
                    onClick: () => {
                      fillMainComposer(`（我打开邮箱，就「${thread.title || '这封邮件'}」回复了邮件里的全部收件人，正文如下：）`);
                      toast('已生成回复草稿并填入主剧情输入框，尚未发送', 'info');
                    },
                  })
                : null,
            ]),
          );
          const list = el('div', { className: 'jh-phone-msg-list' });
          for (const msg of thread.messages || []) {
            // OS 8.3 · P3.1/P4：短信按发件人归类后，游戏取件码可一键复制（只读正文，不触发任何短信/模型请求）。
            const smsCode = single === 'sms'
              ? ((String(msg.text || '').match(/取件码\s*[:：]?\s*([A-Za-z0-9-]{3,})/) || [])[1] || '')
              : '';
            list.appendChild(
              el('div', { className: `jh-phone-bubble${msg.isSelf ? ' is-self' : ''}` }, [
                el('div', {
                  className: 'jh-phone-bubble-sender',
                  text: `${msg.sender || ''}${Number.isFinite(Number(msg.floorId)) ? ` · 第${Number(msg.floorId) + 1}楼` : ''}`,
                }),
                el('div', { className: 'jh-phone-bubble-text', text: msg.text || '' }),
                (msg.tokens || []).length > 0
                  ? el('div', { className: 'jh-phone-row-sub', text: msg.tokens.map((t) => t.raw || `[${t.rawKind || t.kind}]`).join(' ') })
                  : null,
                smsCode
                  ? el('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs',
                      dataset: { smsCodeCopy: smsCode },
                      text: `📋 复制取件码 ${smsCode}`,
                      onClick: async () => {
                        try {
                          await navigator.clipboard.writeText(smsCode);
                          toast(`已复制取件码 ${smsCode}`, 'info');
                        } catch {
                          toast(`取件码：${smsCode}`, 'info');
                        }
                      },
                    })
                  : null,
              ]),
            );
          }
          if ((thread.messages || []).length === 0) {
            wrap.appendChild(el('div', { className: 'jh-phone-empty', text: '这个会话还没有可显示的消息。' }));
          }
          wrap.appendChild(list);
          return { titleText: thread.title || title, node: wrap };
        }
        activeThreadId = null;
      }
      if (allThreads.length === 0) {
        wrap.appendChild(el('div', { className: 'jh-phone-empty', text: `${title} 暂无会话。正文里出现 [${title}｜会话名] 或 <${single}> 通讯块后，会按平台进入这里。` }));
      }
      for (const t of allThreads) {
        wrap.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-phone-moment-card jh-phone-thread-row',
            onClick: () => {
              activeThreadId = t.threadId;
              try {
                api?.phone?.markThreadRead?.({ threadId: t.threadId, lastReadFloorId: t.lastFloorId || 0, lastReadSeq: t.lastSeq || 0 });
              } catch {}
              renderScreen(model);
            },
          }, [
            el('div', { className: 'jh-phone-moment-head' }, [
              el('strong', { text: t.title || '会话' }),
              t.unreadCount > 0 ? el('span', { className: 'jh-phone-app-badge', text: String(Math.min(99, t.unreadCount)) }) : el('span', { text: t.kind === 'group' ? '群聊' : '私聊' }),
            ]),
            el('div', { className: 'jh-phone-moment-body', text: t.preview || '' }),
          ]),
        );
      }
      return { titleText: title, node: wrap };
    }

    const feedList = (model?.feedItems || []).filter((it) => targetPlatforms.includes(it.platformId));
    if (!single && targetPlatforms.length > 0) {
      const index = el('div', { className: 'jh-phone-platform-index' });
      for (const pid of targetPlatforms) {
        const sample = (model?.feedItems || []).find((it) => it.platformId === pid);
        index.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: sample?.platformLabel || pid,
            onClick: () => { activeAppId = `platform:${pid}`; activeThreadId = null; renderScreen(model); },
          }),
        );
      }
      wrap.appendChild(index);
      // 淘货生活 / 影音订阅合并入口：通讯平台走会话索引，不把私聊塞进动态流。
      for (const pid of targetPlatforms.filter((id) => PLATFORM_IM_IDS.has(id))) {
        index.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: (model?.apps || []).find((a) => a.id === `platform:${pid}`)?.title || pid,
            onClick: () => { activeAppId = `platform:${pid}`; activeThreadId = null; renderScreen(model); },
          }),
        );
      }
    }
    if (feedList.length === 0) {
      wrap.appendChild(el('div', { className: 'jh-phone-empty', text: `${title} 暂无已解析的动态。正文里出现 [平台｜标题] 卡片后，会进入这里。` }));
    }
    for (const item of feedList) {
      const card = el('div', { className: 'jh-phone-moment-card' }, [
        el('div', { className: 'jh-phone-moment-head' }, [
          el('strong', { text: item.title || item.platformLabel || title }),
          el('span', { text: item.platformLabel || item.platformId || '' }),
        ]),
      ]);
      if (item.subtitle) card.appendChild(el('div', { className: 'jh-phone-row-sub', text: item.subtitle }));
      const block = item.block || null;
      if (block && Array.isArray(block.entries) && block.entries.length > 0) {
        for (const entry of block.entries) {
          if (entry.type === 'entry') {
            const line = el('div', { className: 'jh-phone-feed-entry' }, [
              entry.sender ? el('strong', { text: entry.isSelf ? '我' : entry.sender }) : null,
              el('span', { text: ` ${entry.text || ''}` }),
            ]);
            for (const tok of entry.tokens || []) {
              line.appendChild(el('div', { className: 'jh-phone-row-sub', text: tok.raw || `[${tok.rawKind || tok.kind}]` }));
            }
            if (entry.likeCount) line.appendChild(el('div', { className: 'jh-phone-row-sub', text: `赞 ${entry.likeCount}` }));
            card.appendChild(line);
          } else if (entry.type === 'stats' && Array.isArray(entry.stats)) {
            card.appendChild(el('div', { className: 'jh-phone-row-sub', text: entry.stats.map((s) => `${s.key || ''} ${s.value || ''}`.trim()).join(' · ') }));
          }
        }
      } else {
        card.appendChild(el('div', { className: 'jh-phone-moment-body', text: item.preview || '' }));
      }
      if (Array.isArray(item.metaStats) && item.metaStats.length > 0) {
        card.appendChild(el('div', { className: 'jh-phone-row-sub', text: item.metaStats.map((s) => `${s.key || ''} ${s.value || ''}`.trim()).join(' · ') }));
      }
      wrap.appendChild(card);
    }
    return { titleText: title, node: wrap };
  }

  function renderScreen(model) {
    if (!model) return;
    const NATIVE_SHARED_U8 = new Set(['u8_scout', 'u8_peek', 'u8_wardrobe']);
    const isNativeSharedU8 = NATIVE_SHARED_U8.has(activeAppId) && !isUniversalThirdPartyModel(model);
    const nativePeople = isNativeSharedU8
      ? (model?.countyPhone?.people || model?.contacts || [])
          .filter((p) => p && p.name && !p.blocked)
          .map((p) => ({ id: p.id || `native:${p.name}`, name: p.name, role: p.role || '卡内熟人', avatar: p.avatar || resolveCountyBuiltinPortrait(p.name) || '' }))
      : [];
    const uctx = (isUniversalThirdPartyModel(model) || isNativeSharedU8)
      ? buildUniversalPhoneContext(model, { allowNative: isNativeSharedU8, nativePeople })
      : null;
    if (uctx) {
      if (!uctx.isCurrent()) return;
      const allowed = getUniversalDesktopApps(uctx);
      if (!allowed.length) { hide(); return; }
      const isExtraApp = ['wallpaper', 'u8_peek', 'u8_weibo', 'u8_xhs', 'u8_forum', 'u8_shop', 'u8_scout', 'u8_wardrobe', 'u8_assistant'].includes(activeAppId);
      if (activeAppId !== 'home' && !isExtraApp && !allowed.some(a => a.id === activeAppId)) activeAppId = 'home';
    }
    const next = api?.phone?.countyScope?.()?.stamp;
    if (model?.countyScope && model.countyScope.stamp !== next) return;
    setPhoneVoiceScope(model?.session, globalThis.SillyTavern?.getContext?.()?.chatMetadata?.integrity || '');
    const curScopeKey = String(model?.scopeKey || model?.viewKey || next || getPhoneScopeKey(model));
    if (next !== phoneStamp || (lastScopeKey && curScopeKey && curScopeKey !== lastScopeKey)) {
      frameEl?.querySelector?.('.jh-phone-notice')?.remove();
      const prevScope = lastScopeKey || String(phoneStamp || '');
      phoneStamp = next;
      lastScopeKey = curScopeKey;
      returnAppId = null;
      centerTab = '全部';
      activeThreadId = null;
      draftRecipient = '';
      chatSharedPhotos.clear();
      aiMomentsList = [];
      instantBusy = selfieBusy = momentsAiBusy = townBatchBusy = false;
      try { cancelPhoneImageJobs({ scopeKey: prevScope, reason: 'scope_switch' }); } catch {}
      try { clearArtWallpaperCache(); } catch {}
      try { clearUniversalSocialSubState(prevScope); } catch {}
    } else if (curScopeKey && !lastScopeKey) {
      lastScopeKey = curScopeKey;
    }
    if (!screenEl || !frameEl) return;
    const prevViewKey = screenEl.dataset?.phoneViewKey || '';
    const nextViewKey = `${surfaceState}::${activeAppId}::${activeThreadId || ''}`;
    if(prevViewKey===nextViewKey && visible && surfaceState==='app' && isUniversalThirdPartyModel(model)
        && screenEl.querySelector?.('.jh8-inline[open]')?.keepOnRefresh?.())return;
    const savedScrolls = prevViewKey === nextViewKey
      ? Array.from(screenEl.querySelectorAll?.('.jh-app-scroll, .jh-phone-body, .jh-jh-super-body') || []).map((n) => n.scrollTop || 0)
      : [];
    const deviceType = model?.contract?.deviceType || 'phone';
    const skin = model?.profile?.skin || 'modern';
    frameEl.dataset.phoneDevice = deviceType;
    frameEl.dataset.phoneSkin = skin;
    if (screenEl.dataset) screenEl.dataset.phoneViewKey = nextViewKey;
    screenEl.querySelector?.('.jh-call-overlay')?.dismissCall?.();
    screenEl.textContent = '';

    const cardThemeScope = getCardThemeScope(model);
    const activeThemeCfg = loadPhoneThemeConfig(cardThemeScope);
    const isImmersiveUniversal = isUniversalThirdPartyModel(model) && !api?.family?.enabled?.() && activeThemeCfg.desktopLayout !== 'classic';
    const countyInApp = isCountyPhoneModel(model) && activeThemeCfg.desktopLayout !== 'classic';
    let isImmersiveSurface = false;
    let titleText = '';
    let subtitleText = '';
    let headerAvatar = null;
    let customOnBack = null;
    let customHeaderRight = null;
    let hideShellHeader = false;
    let contentNode = null;
    let isFullscreen = false;
    if (surfaceState === 'lockscreen') {
      titleText = '锁屏';
      if (isImmersiveUniversal) {
        isImmersiveSurface = true;
        model.__u8Ctx = uctx;
        contentNode = renderImmersiveLockscreen(model, uctx, {
          cardThemeScope,
          narrow: isNarrowMobileViewport(),
          onUnlock: () => {
            surfaceState = 'home';
            activeAppId = 'home';
            renderScreen(model);
          },
          onRerender: () => renderScreen(model),
        });
      } else {
        contentNode = el('div', { className: 'jh-phone-body jh-phone-lockscreen', dataset: { phoneSurface: 'lockscreen' } }, [
          el('div', { className: 'jh-phone-hero' }, [
            el('div', { className: 'jh-phone-hero-title', text: model?.statusBar?.timeText || '金河时刻' }),
            el('div', { className: 'jh-phone-hero-sub', text: model?.inbox?.unreadTotal > 0 ? `有 ${model.inbox.unreadTotal} 条未读消息` : '暂无新通知' }),
          ]),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '解锁进入桌面',
            onClick: () => {
              surfaceState = 'home';
              activeAppId = 'home';
              renderScreen(model);
            },
          }),
        ]);
      }
    } else if(surfaceState==='notification_shade'&&model?.countyPhone?.social){
      titleText='消息中心';
      contentNode=renderMessageCenter(el,rowsFor(model),centerTab,tab=>{centerTab=tab;},
        row=>openCenterRow(model,row),()=>openCenterRow(model,null));
    } else if (surfaceState === 'notification_shade') {
      titleText = '通知中心';
      const scopeKey = getPhoneScopeKey(model);
      const st = loadPhoneSocialState(scopeKey);
      const notif = model?.inbox?.latestNotification;
      const phoneNotes = model?.countyPhone?.notes ? model.countyPhone.notes.slice().reverse() : [];
      const socialNotes = st.notifications || [];
      const listNodes = [];
      if (notif) {
        listNodes.push(
          el('button', {
            type: 'button',
            className: 'jh-phone-notif-banner',
            onClick: () => {
              surfaceState = 'app';
              activeAppId = isUniversalThirdPartyModel(model) ? 'u8_chat' : 'chat';
              activeThreadId = notif.threadId || null;
              renderScreen(model);
            },
          }, [
            el('span', { className: 'jh-phone-notif-tag', text: notif.tag || '微聊' }),
            el('div', { className: 'jh-phone-notif-main' }, [
              el('strong', { text: notif.sender || '新消息' }),
              el('span', { text: notif.preview || '' }),
            ]),
          ]),
        );
      }
      for (const n of phoneNotes.slice(0, 8)) {
        listNodes.push(
          el('button', {
            type: 'button',
            className: 'jh-phone-notif-banner',
            onClick: () => {
              surfaceState = 'app';
              activeAppId = 'chat';
              activeThreadId = n.threadId || null;
              renderScreen(model);
            },
          }, [
            el('span', { className: 'jh-phone-notif-tag', text: n.read ? '已读' : '微聊' }),
            el('div', { className: 'jh-phone-notif-main' }, [
              el('strong', { text: n.sender || '新消息' }),
              el('span', { text: n.preview || '' }),
            ]),
          ]),
        );
      }
      for (const n of socialNotes.slice(0, 12)) {
        listNodes.push(
          el('button', {
            type: 'button',
            className: 'jh-phone-notif-banner',
            onClick: () => {
              surfaceState = 'app';
              activeAppId = n.appId || 'home';
              renderScreen(model);
            },
          }, [
            el('span', { className: 'jh-phone-notif-tag', text: n.tag || '动态' }),
            el('div', { className: 'jh-phone-notif-main' }, [
              el('strong', { text: `${n.title} · ${n.time || ''}` }),
              el('span', { text: n.preview || '' }),
            ]),
          ]),
        );
      }
      contentNode = el('div', { className: 'jh-phone-body jh-phone-notifs', dataset: { phoneSurface: 'notification_shade' } }, [
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '全部标为已读',
            onClick: async () => {
              markAllPhoneNotificationsRead(scopeKey);
              if (model?.countyPhone?.notes && model?.countyScope?.stamp) {
                await api.phone.dispatch({ type: 'read', stamp: model.countyScope.stamp });
              }
              toast('通知已全部标为已读', 'info');
              const next = await fetchModel();
              renderScreen(next || model);
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '收起通知栏',
            onClick: () => {
              surfaceState = activeAppId === 'home' ? 'home' : 'app';
              renderScreen(model);
            },
          }),
        ]),
        ...(listNodes.length > 0 ? listNodes : [el('div', { className: 'jh-phone-empty', text: isUniversalThirdPartyModel(model) ? '本档暂无新通知。' : '当前没有新通知。微博公关、贴吧回帖、外卖送达和微聊来信都会汇总在这里。' })]),
      ]);
    } else if (activeAppId === 'home') {
      surfaceState = 'home';
      if (isImmersiveUniversal) {
        isImmersiveSurface = true;
        model.__u8Ctx = uctx;
        titleText = uctx.deviceTitle;
        if (frameEl?.dataset) frameEl.dataset.u8Genre = uctx.genre || 'neutral';
        contentNode = renderImmersiveDesktop(model, uctx, {
          cardThemeScope,
          narrow: isNarrowMobileViewport(),
          onOpenApp: (id) => {
            activeAppId = id;
            surfaceState = 'app';
            renderScreen(model);
          },
          onOpenTheme: () => {
            themeStudio?.setTab('theme');
            activeAppId = 'wallpaper';
            surfaceState = 'app';
            renderScreen(model);
          },
          onLock: () => {
            surfaceState = 'lockscreen';
            renderScreen(model);
          },
          onOpenNotifications: () => {
            surfaceState = 'notification_shade';
            renderScreen(model);
          },
          onClosePhone: () => hide(),
          onRerender: () => renderScreen(model),
          toast,
        });
      } else if (isUniversalThirdPartyModel(model) && !api?.family?.enabled?.()) {
        const res = renderUniversalHome(model, {
          uctx,
          onOpenApp: (id) => {
            activeAppId = id;
            surfaceState = 'app';
            renderScreen(model);
          },
          onOpenTheme: () => {
            themeStudio?.setTab('theme');
            activeAppId = 'wallpaper';
            surfaceState = 'app';
            renderScreen(model);
          },
        });
        titleText = res.uctx.deviceTitle;
        contentNode = res.body;
        model.__u8Ctx = res.uctx;
        if (frameEl?.dataset) frameEl.dataset.u8Genre = res.uctx.genre || 'neutral';
      } else {
        if (frameEl?.dataset) delete frameEl.dataset.u8Genre;
        contentNode = renderHome(model);
      }
    } else if (activeAppId.startsWith('u8_') && (isUniversalThirdPartyModel(model) || isNativeSharedU8)) {
      const passOpts = model.__u8AppOpts || null;
      if (model.__u8AppOpts) delete model.__u8AppOpts;
      const originApp = activeAppId;
      const current = () => visible && originApp === activeAppId && uctx.isCurrent();
      let scheduled = false;
      const uRes = renderUniversalApp(activeAppId, model, {
        uctx,
        api,
        appOpts: passOpts,
        rerender: () => {
          if (scheduled || !current()) return;
          scheduled = true;
          queueMicrotask(() => {
            scheduled = false;
            // 本地标签和存档更新只重读当前卡，不重新请求整台手机。宿主换楼仍走 refresh。
            if (current()) renderScreen(cachedModel || model);
          });
        },
        toast,
        onSwitchApp: (targetId, opts = null) => {
          if (!targetId || !current()) return;
          if (!isUniversalThirdPartyModel(model) && targetId.startsWith('u8_') && !NATIVE_SHARED_U8.has(targetId)) {
            if (targetId === 'u8_chat') {
              activeAppId = 'chat';
              surfaceState = 'app';
              renderScreen(model);
              return;
            }
            toast('该快捷页仅用于通用第三方卡，原生卡请直接使用桌面对应应用', 'info');
            return;
          }
          activeAppId = targetId;
          surfaceState = targetId === 'home' ? 'home' : 'app';
          if (opts) model.__u8AppOpts = opts;
          renderScreen(model);
        },
        onOpenTools: (target) => {
          const mount=uRes.node, origin=activeAppId, initial=target||origin;
          if (!mount.isConnected || mount.querySelector('.jh8-inline'))return;
          const scroller=mount.closest('.jh-phone-body,.jh-app-scroll')||mount.parentElement;
          const top=scroller.scrollTop;
          api?.extensions?.v1?.open?.({mount,initial,onExit:async()=>{
            const next=await fetchModel();
            if(!visible || origin!==activeAppId || !mount.isConnected)return;
            renderScreen(next);
            const restored=scroller.isConnected?scroller:screenEl.querySelector('.jh-u8-app-body');
            if(restored)restored.scrollTop=top;
          }});
        },
      });
      if (frameEl?.dataset && uRes?.genre) frameEl.dataset.u8Genre = uRes.genre;
      titleText = uRes?.title || '随身工具';
      subtitleText = uRes?.subtitle || '';
      headerAvatar = uRes?.headerAvatar || null;
      customOnBack = typeof uRes?.onBack === 'function' ? uRes.onBack : null;
      customHeaderRight = uRes?.headerRight || null;
      hideShellHeader = Boolean(uRes?.hideShellHeader);
      contentNode = uRes?.node || el('div', { className: 'jh-phone-empty', text: '暂未找到该功能页' });
    } else if (model?.countyPhone?.social && ['chat','contacts','moments','wallet','wx_discover','wx_me'].includes(activeAppId)) {
      titleText=({chat:'微信',contacts:'通讯录',moments:'朋友圈',wallet:'服务',wx_discover:'发现',wx_me:'我'})[activeAppId];
      isFullscreen = true;
      const origin=model.countyScope.stamp;
      const go=async (app,id=null)=>{
        if (api.phone.countyScope()?.stamp!==origin) return;
        const next=await fetchModel();
        if (!visible || next?.countyScope?.stamp!==origin) return;
        returnAppId = (activeAppId === 'wx_discover' && app === 'app_douyin') ? 'wx_discover' : null;
        activeAppId=app;activeThreadId=id;renderScreen(next);
      };
      contentNode=renderCountySocial({el,api,model,app:activeAppId,thread:activeThreadId,go,toast,
        compose:fillMainComposer,refresh:()=>go(activeAppId,activeThreadId),
        onExitHome:()=>{activeAppId='home';activeThreadId=null;renderScreen(model);}});
    } else if (model?.countyScope?.stage>=2 && ['chat','contacts','moments','wx_discover','wx_me'].includes(activeAppId)) {
      titleText='九号机';
      contentNode=el('div',{className:'jh-phone-body',text:model.countyPhone?.error||'请等当前回答保存后再打开'});
    } else if (api?.family?.enabled?.() && ['chat','contacts','wallet','moments','memo'].includes(activeAppId)) {
      const page = { chat: '尺牍', contacts: '宗亲', wallet: '族库', moments: '风闻', memo: '此刻与我' }[activeAppId];
      titleText = '族务锦匣 · ' + page;
      const mountBox = el('div', { className: 'jh-phone-body' }, [el('p', { text: '正在开启族务锦匣…' })]);
      contentNode = mountBox;
      import('./family_hub.js').then(({ renderAncientFamilyHub }) => {
        if (!mountBox.isConnected) return;
        const tabMap = { chat: 'social', contacts: 'estate', wallet: 'estate', moments: 'social', memo: 'self' };
        mountBox.replaceWith(renderAncientFamilyHub({ el, api, initialTab: tabMap[activeAppId] || 'self', toast, compose: fillMainComposer, onClose: hide }));
      }).catch(() => import('./family_link.js').then(({ openFamilySection }) => {
        if (mountBox.isConnected) mountBox.replaceChildren(el('button', { className: 'jh-btn', text: '翻到' + page, onClick: () => { if (openFamilySection(api, page)) hide(); } }));
      }));
    } else if (activeAppId === 'chat') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'chat');
      titleText = appMeta?.title || '消息';
      contentNode = renderChatApp(model);
    } else if (activeAppId === 'contacts') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'contacts');
      titleText = appMeta?.title || '通讯录';
      contentNode = renderContactsApp(model);
    } else if (activeAppId === 'wallet') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'wallet');
      titleText = appMeta?.title || '钱包';
      contentNode = renderWalletApp(model);
    } else if (activeAppId === 'moments') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'moments');
      titleText = appMeta?.title || '动态';
      contentNode = renderMomentsApp(model);
    } else if (activeAppId === 'app_notes') {
      titleText = '备忘录';
      const slot = el('div', { className: 'jh-phone-body' }, [el('p', { text: '正在加载私人备忘录…' })]);
      contentNode = slot;
      const scopeKey = getPhoneScopeKey(model);
      loadV85Views().then(({ renderV85PrivateNotesView }) => {
        if (!slot.isConnected) return;
        const view = renderV85PrivateNotesView({
          el,
          scopeKey,
          onHandoffToTaishiling: (handoff) => {
            api?.memory?.addPlayerMemo?.(handoff);
          },
          toast,
        });
        while (slot.firstChild) slot.removeChild(slot.firstChild);
        slot.appendChild(view);
      }).catch(() => {});
    } else if (activeAppId === 'app_calendar') {
      titleText = '日历';
      const slot = el('div', { className: 'jh-phone-body' }, [el('p', { text: '正在加载生活日历…' })]);
      contentNode = slot;
      const scopeKey = getPhoneScopeKey(model);
      loadV85Views().then(({ renderV85LifeCalendarView }) => {
        if (!slot.isConnected) return;
        const view = renderV85LifeCalendarView({
          el,
          model,
          scopeKey,
          locked: surfaceState === 'lockscreen',
          onOpenMap: () => { activeAppId = 'map'; surfaceState = 'app'; renderScreen(model); },
          toast,
        });
        while (slot.firstChild) slot.removeChild(slot.firstChild);
        slot.appendChild(view);
      }).catch(() => {});
    } else if (activeAppId === 'app_v85_desktop') {
      titleText = '九号机生活桌面';
      const slot = el('div', { className: 'jh-phone-body' }, [el('p', { text: '正在加载三屏生活桌面…' })]);
      contentNode = slot;
      const scopeKey = getPhoneScopeKey(model);
      loadV85Views().then(({ renderV85LifeDesktopView }) => {
        if (!slot.isConnected) return;
        const view = renderV85LifeDesktopView({
          el,
          model,
          scopeKey,
          onOpenApp: (targetId) => {
            activeAppId = targetId || 'home';
            surfaceState = activeAppId === 'home' ? 'home' : 'app';
            renderScreen(model);
          },
          onOpenSearch: () => {
            activeAppId = 'app_search';
            surfaceState = 'app';
            renderScreen(model);
          },
          onOpenHub: typeof onOpenSidePane === 'function' ? () => { hide(); onOpenSidePane('home'); } : null,
        });
        while (slot.firstChild) slot.removeChild(slot.firstChild);
        slot.appendChild(view);
      }).catch(() => {});
    } else if (activeAppId === 'app_search') {
      titleText = '全机搜索';
      const slot = el('div', { className: 'jh-phone-body' }, [el('p', { text: '正在加载全机搜索…' })]);
      contentNode = slot;
      const scopeKey = getPhoneScopeKey(model);
      loadV85Views().then(({ renderV85UnifiedSearchView }) => {
        if (!slot.isConnected) return;
        const view = renderV85UnifiedSearchView({
          el,
          model,
          scopeKey,
          locked: surfaceState === 'lockscreen',
          onOpenRoute: (route) => { activeAppId = route || 'home'; surfaceState = activeAppId === 'home' ? 'home' : 'app'; renderScreen(model); },
        });
        while (slot.firstChild) slot.removeChild(slot.firstChild);
        slot.appendChild(view);
      }).catch(() => {});
    } else if (activeAppId === 'app_undercover' || activeAppId === 'app_games') {
      titleText = '谁是卧底';
      const slot = el('div', { className: 'jh-phone-body' }, [el('p', { text: '正在加载谁是卧底…' })]);
      contentNode = slot;
      const scopeKey = getPhoneScopeKey(model);
      loadV85Views().then(({ renderV85UndercoverView }) => {
        if (!slot.isConnected || typeof renderV85UndercoverView !== 'function') return;
        const view = renderV85UndercoverView({
          el,
          model,
          scopeKey,
          toast,
        });
        while (slot.firstChild) slot.removeChild(slot.firstChild);
        slot.appendChild(view);
      }).catch(() => {});
    } else if (activeAppId === 'memo') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'memo');
      titleText = appMeta?.title || '备忘录';
      contentNode = renderMemoApp(model);
    } else if (activeAppId === 'album') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'album');
      titleText = appMeta?.title || '相册';
      contentNode = renderAlbumApp(model);
    } else if (activeAppId === 'map') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'map');
      titleText = appMeta?.title || '地图';
      contentNode = renderMapApp(model);
    } else if (activeAppId === 'settings') {
      const appMeta = (model?.apps || []).find((a) => a.id === 'settings');
      titleText = appMeta?.title || '设置';
      contentNode = renderSettingsApp(model);
    } else if (activeAppId === 'folder:more_platforms') {
      const folderApp = (model?.apps || []).find((a) => a.id === 'folder:more_platforms');
      titleText = folderApp?.title || '更多平台';
      const wrap = el('div', { className: 'jh-phone-body jh-phone-home' });
      const fgrid = el('div', { className: 'jh-phone-app-grid' });
      for (const child of folderApp?.childrenPlatforms || []) {
        fgrid.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'jh-phone-app-tile',
              dataset: { phoneApp: `platform:${child.id}` },
              onClick: () => {
                activeAppId = `platform:${child.id}`;
                activeThreadId = null;
                renderScreen(model);
              },
            },
            [
              el('span', { className: 'jh-phone-app-icon', 'aria-hidden': 'true' }, [
                inkIcon(`platform:${child.id}`, '✦'),
                child.badge > 0 ? el('span', { className: 'jh-phone-app-badge', text: String(Math.min(99, child.badge)) }) : null,
              ]),
              el('span', { className: 'jh-phone-app-label', text: child.label }),
            ],
          ),
        );
      }
      wrap.appendChild(fgrid);
      contentNode = wrap;
    } else if (activeAppId.startsWith('platform:') || activeAppId === 'social_life' || activeAppId === 'social_media') {
      const appMeta = (model?.apps || []).find((a) => a.id === activeAppId);
      const route = renderPlatformRoute(model, appMeta, activeAppId);
      titleText = route.titleText;
      contentNode = route.node;
    } else if (activeAppId === 'wallpaper') {
      titleText = '外观与主题工坊';
      contentNode = renderWallpaperApp(model);
    } else if (activeAppId.startsWith('app_')) {
      const rendered = countyApps.renderCountyApp(activeAppId, model, () => renderScreen(model));
      titleText = rendered?.title || '社交应用';
      contentNode = rendered?.node || el('div', { className: 'jh-phone-empty', text: '该现代应用仅在现代手机模式中启用。' });
      isFullscreen = Boolean(rendered?.fullscreen);
    } else if (((activeAppId === 'os7_store' || activeAppId === 'app_store') && (Boolean(model?.countyPhone?.market) || isCountyPhoneModel(model))) || activeAppId.startsWith('market:')) {
      const storeRoute = activeAppId === 'app_store' ? 'os7_store' : activeAppId;
      if (marketUI) {
        const eff = buildEffectiveMarketModel(model, getPhoneScopeKey(model));
        const page = marketUI.render(eff.model, storeRoute);
        titleText = (activeAppId === 'os7_store' || activeAppId === 'app_store') ? '应用商店' : page.title;
        contentNode = page.body;
      } else {
        titleText = '应用商店';
        contentNode = el('div', { className: 'jh-phone-body', text: '正在加载应用商店…' });
        ensureMarketUI().then((ui) => { if (ui && visible) renderScreen(model); });
      }
    } else if (activeAppId.startsWith('os7_')) {
      const rendered = os7Apps.renderOs7App(activeAppId, model);
      titleText = rendered?.title || 'OS 7.0 套件';
      contentNode = rendered?.node || el('div', { className: 'jh-phone-empty', text: 'OS 7.0 模块初始化中' });
    } else {
      const customApp = (model?.apps || []).find((a) => a.id === activeAppId);
      titleText = customApp?.title || '扩展应用';
      contentNode = renderCustomApp(model, customApp || { title: '扩展应用' });
    }

    const chatUnreadAll=model?.countyPhone?.social?rowsFor(model).filter(n=>!n.read&&!n.muted).length:(model?.inbox?.unreadTotal||0);
    applyPhoneWindowAndTheme(chatUnreadAll, model);

    const wpCfg = loadPhoneWallpaperConfig(cardThemeScope);
    const wp = resolvePhoneWallpaperStyle(wpCfg);
    const showWallpaper = !isFullscreen && (
      surfaceState === 'lockscreen'
      || (activeAppId === 'home' && surfaceState === 'home')
      || (activeAppId === 'wallpaper' && !isImmersiveUniversal)
    );
    if (showWallpaper) {
      screenEl.className = `jh-phone-screen has-wallpaper${isImmersiveSurface ? ' is-os83-surface' : ''}${wp.kind === 'procedural' ? ' has-procedural-wp' : ''}`;
      if (countyInApp && surfaceState === 'home') screenEl.classList.add('is-county-home');
      if (wp.kind === 'procedural' && wp.artThemeId) {
        removeCssVar(screenEl, '--jh-phone-wp-bg');
        setCssVar(screenEl, '--jh-phone-wp-dim', wp.overlay);
        const canvas = createArtWallpaperCanvas(wp.artThemeId, { lowPower: Boolean(activeThemeCfg.lowPowerMode) });
        if (canvas) screenEl.appendChild(canvas);
        if (wpCfg.dim && wpCfg.dim !== 'none') {
          screenEl.appendChild(el('div', { className: 'jh-os83-wp-dim', style: `background:${wp.overlay};`, 'aria-hidden': 'true' }));
        }
      } else {
        setCssVar(screenEl, '--jh-phone-wp-bg', wp.isCustomOrImage && wp.imageUrl ? `url("${wp.imageUrl}")` : wp.gradient);
        setCssVar(screenEl, '--jh-phone-wp-dim', wp.overlay);
      }
    } else {
      screenEl.className = `jh-phone-screen${(isImmersiveUniversal || (countyInApp && !isFullscreen)) ? ' is-os83-inapp' : ''}`;
      removeCssVar(screenEl, '--jh-phone-wp-bg');
      removeCssVar(screenEl, '--jh-phone-wp-dim');
    }

    if (!isFullscreen && !isImmersiveSurface && !hideShellHeader) {
      if (isImmersiveUniversal || (countyInApp && !showWallpaper)) {
        // OS 8.4 单层原生应用导航头（返回支持逐级回退，彻底消除双顶栏套娃）
        const backBtn = el('button', {
          type: 'button',
          className: 'jh-os83-head-btn is-back',
          'aria-label': '返回',
          text: customOnBack ? '‹' : '‹ 桌面',
          onClick: async () => {
            if (customOnBack) {
              await customOnBack();
              return;
            }
            navigateBack(model);
          },
        });
        const titleTextNode = subtitleText
          ? el('div', { className: 'jh-os83-head-title-wrap' }, [
              el('span', { className: 'jh-os83-head-title', text: titleText || '应用' }),
              el('span', { className: 'jh-os83-head-sub', text: subtitleText }),
            ])
          : el('span', { className: 'jh-os83-head-title', text: titleText || '应用' });
        const titleWrap = headerAvatar
          ? el('div', { className: 'jh-os83-head-peer' }, [
              headerAvatar.url
                ? el('img', {
                    src: headerAvatar.url,
                    alt: headerAvatar.name || titleText || '',
                    className: 'jh-os83-head-ava',
                    onClick: () => openImageLightbox(headerAvatar.url, headerAvatar.name || titleText || ''),
                    onError: (e) => {
                      e.currentTarget.replaceWith(el('span', { className: 'jh-os83-head-ava is-init', text: String(headerAvatar.name || titleText || '?').slice(0, 1) }));
                    },
                  })
                : el('span', { className: 'jh-os83-head-ava is-init', text: String(headerAvatar.name || titleText || '?').slice(0, 1) }),
              titleTextNode,
            ])
          : titleTextNode;
        const rightChildren = [];
        if (customHeaderRight) {
          if (Array.isArray(customHeaderRight)) rightChildren.push(...customHeaderRight.filter(Boolean));
          else rightChildren.push(customHeaderRight);
        }
        rightChildren.push(
          el('button', {
            type: 'button',
            className: 'jh-os83-head-btn is-close',
            'aria-label': '收起手机',
            text: '✕',
            onClick: () => hide(),
          }),
        );
        const rightGroup = el('div', { className: 'jh-os83-head-right' }, rightChildren);
        screenEl.appendChild(
          el('div', { className: 'jh-os83-app-head', dataset: { singleNavbar: '1' } }, [
            backBtn,
            titleWrap,
            rightGroup,
          ]),
        );
      } else {
        screenEl.appendChild(renderHeader(model, titleText, activeAppId !== 'home'||surfaceState==='notification_shade'));
      }
    }
    if (contentNode) screenEl.appendChild(contentNode);
    if (!isFullscreen && !isImmersiveSurface && activeAppId === 'home' && surfaceState === 'home' && isUniversalThirdPartyModel(model) && !api?.family?.enabled?.()) {
      const chLbl = model.__u8Ctx?.meta?.channel || '微信';
      const uDock = [
        { id: 'u8_chat', label: chLbl, icon: '💬', bg: 'linear-gradient(135deg,#07c160,#059669)', bespoke: 'wechat' },
        { id: 'u8_status', label: '状态', icon: '🧭', bg: 'linear-gradient(135deg,#0ea5e9,#2563eb)' },
        { id: 'u8_portrait', label: '立绘', icon: '🖼️', bg: 'linear-gradient(135deg,#ec4899,#db2777)' },
        { id: 'u8_notes', label: '备忘录', icon: '📝', bg: 'linear-gradient(135deg,#f59e0b,#d97706)' },
      ];
      screenEl.appendChild(
        el('div', { className: 'jh-phone-dock', dataset: { phoneDock: '1', universalDock: '1' } }, uDock.filter(d => getUniversalDesktopApps(model.__u8Ctx).some(a => a.id === d.id)).map((d) =>
          el('button', {
            type: 'button',
            className: 'jh-phone-dock-btn',
            dataset: { phoneApp: d.id },
            onClick: () => {
              activeAppId = d.id;
              surfaceState = 'app';
              renderScreen(model);
            },
          }, [
            el('span', { className: `jh-phone-dock-ico${d.bespoke ? ' is-bespoke' : ''}`, style: `background:${d.bg};` }, [
              d.bespoke
                ? (() => {
                    const img = el('img', { src: new URL(`../assets/u8_icons/${d.bespoke}.webp`, import.meta.url).href, alt: '', draggable: 'false', className: 'jh-u8-bespoke-art' });
                    img.addEventListener('error', () => img.replaceWith(el('span', { text: d.icon })), { once: true });
                    return img;
                  })()
                : universalAppIcon(d),
            ]),
            el('span', { className: 'jh-phone-dock-lbl', text: d.label }),
          ]),
        )),
      );
    }
    if (!isFullscreen && activeAppId === 'home' && surfaceState === 'home' && isCountyPhoneModel(model)) {
      const chatUnread = model?.countyPhone?.social?model.countyPhone.chatUnread:chatUnreadAll;
      const dockTheme = loadPhoneThemeConfig(getCardThemeScope(model));
      const dockItems = [
        { id: 'chat', label: '微信', icon: '💬', badge: chatUnread },
        { id: 'app_douyin', label: '抖音', icon: '🎵', badge: 0 },
        { id: 'app_camera', label: '相机', icon: '📷', badge: 0 },
        { id: 'album', label: '相册', icon: '🖼️', badge: 0 },
      ];
      screenEl.appendChild(
        el('div', { className: dockTheme.desktopLayout !== 'classic' ? 'jh-os83-dock' : 'jh-phone-dock', dataset: { phoneDock: '1' } }, dockItems.map((d, tileIndex) => {
          if (dockTheme.desktopLayout !== 'classic') return renderAppIconTile({ ...d, title: d.label }, dockTheme, {
            tileIndex, isDock: true, badgeCount: d.badge,
            onClick: () => {
              activeAppId = d.id;
              activeThreadId = null;
              surfaceState = 'app';
              renderScreen(model);
            },
          });
          const ov = dockTheme.appOverrides?.[d.id] || null;
          return el('button', {
            type: 'button',
            className: 'jh-phone-dock-btn',
            dataset: { phoneApp: d.id },
            onClick: () => {
              activeAppId = d.id;
              activeThreadId = null;
              renderScreen(model);
            },
          }, [
            el('span', {
              className: `jh-phone-dock-ico${ov?.iconUrl ? ' has-custom-img' : ''}`,
              style: ov?.bg ? `background:${ov.bg};` : undefined,
            }, [
              renderAppIconContent(d.id, d.icon, ov),
              d.badge > 0 ? el('span', { className: 'jh-phone-app-badge', text: String(Math.min(99, d.badge)) }) : null,
            ]),
            el('span', { className: 'jh-phone-dock-lbl', text: ov?.label || d.label }),
          ]);
        })),
      );
    }
    if (!isFullscreen) {
      screenEl.appendChild(
        el('div', { className: 'jh-phone-home-indicator-wrap' }, [
          el('button', {
            type: 'button',
            className: 'jh-phone-home-indicator',
            title: '返回桌面',
            'aria-label': '返回手机桌面',
            onClick: () => {
              if (surfaceState === 'notification_shade') {
                surfaceState = activeAppId === 'home' ? 'home' : 'app';
                renderScreen(model);
                return;
              }
              if (activeAppId === 'home') hide();
              else {
                activeAppId = 'home';
                activeThreadId = null;
                renderScreen(model);
              }
            },
          }),
        ]),
      );
    }
    if (savedScrolls.length > 0) {
      const nextScrolls = Array.from(screenEl.querySelectorAll?.('.jh-app-scroll, .jh-phone-body, .jh-jh-super-body') || []);
      nextScrolls.forEach((n, idx) => {
        if (savedScrolls[idx] > 0) n.scrollTop = savedScrolls[idx];
      });
    }
  }

  function openChoicePrompt(detected, policy) {
    closeChoiceModal();
    choiceOpen = true;
    const rememberBox = el('input', { type: 'checkbox', checked: true });
    const nativeLabel = policy.reason === 'PROTECTED_UNIPHONE_DETECTED'
      ? '使用原卡自带 UniPhone（受保护官方脚本）'
      : '使用当前角色卡自带手机';

    choiceEl = el(
      'div',
      {
        id: 'jinhe-phone-choice-modal',
        className: 'jh-phone-choice-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '选择随身手机模式',
        onClick: () => closeChoiceModal(),
      },
      [
        el('div', { className: 'jh-phone-choice-card', onClick: (e) => e.stopPropagation() }, [
          el('div', { className: 'jh-phone-choice-title', text: '检测到当前角色卡自带手机' }),
          el('p', {
            className: 'jh-phone-choice-desc',
            text: '为避免双手机界面重叠打架，请选择本次优先打开哪一套随身设备（后续随时可在手机「设置」中切换）：',
          }),
          el('div', { className: 'jh-phone-choice-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-primary',
              text: '打开金河 OS 通用随身机',
              onClick: () => {
                if (rememberBox.checked) api?.shell?.setPhoneMode?.('jinhe_os');
                closeChoiceModal();
                show({ forceJinheOs: true });
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-ghost',
              text: nativeLabel,
              onClick: () => {
                if (rememberBox.checked) api?.shell?.setPhoneMode?.('card_native');
                closeChoiceModal();
                if (typeof detected?.element?.click === 'function') detected.element.click();
              },
            }),
          ]),
          el('label', { className: 'jh-phone-choice-remember' }, [
            rememberBox,
            el('span', { text: '记住我的选择' }),
          ]),
        ]),
      ],
    );
    document.body.appendChild(choiceEl);
    if (typeof onLayerOpen === 'function') onLayerOpen();
  }

  async function show({ appId = 'home', forceJinheOs = false } = {}) {
    ensureStyleSheet('phone').catch(() => {});
    const st = api?.shell?.getState?.()?.data || {};
    const effectiveMode = forceJinheOs ? 'jinhe_os' : st.phoneMode || 'auto';
    const detected = detectCardPhoneEntry(document);

    // 若用户已明确选择「原卡手机优先」且检测到原卡入口，立即同步直达，不等待插件数据模型拉取
    if (
      effectiveMode === 'card_native' &&
      detected.found &&
      typeof detected.element?.click === 'function'
    ) {
      detected.element.click();
      return { opened: 'card_native' };
    }

    const model = await fetchModel();
    const policy = evaluateDualPhonePolicy({
      phoneMode: effectiveMode,
      cardNativeDetected: Boolean(detected.found),
      cardNativeKind: detected.kind,
      protectedUniPhone: Boolean(model?.contract?.protectedUniPhone),
      contractEnabled: model?.contract?.enabled !== false,
    });

    if (policy.action === 'open_card_native' && typeof detected.element?.click === 'function') {
      detected.element.click();
      return { opened: 'card_native' };
    }
    if (policy.action === 'prompt_choice') {
      openChoicePrompt(detected, policy);
      return { opened: 'choice_prompt' };
    }
    if (policy.action === 'disabled') {
      toast('当前卡片已声明禁用随身设备', 'info');
      return { opened: 'disabled' };
    }

    await os7Apps.hydrateFromStorage();
    const overlay = ensureOverlay();
    visible = true;
    activeAppId = appId || 'home';
    surfaceState = activeAppId === 'home' ? 'home' : 'app';
    activeThreadId = null;
    overlay.hidden = false;
    document.body?.classList?.add('jh-phone-open');
    bindPhoneViewport();
    renderScreen(model);
    if (typeof onLayerOpen === 'function') onLayerOpen();
    return { opened: 'jinhe_os', surface: surfaceState };
  }

  function hide() {
    screenEl?.querySelector?.('.jh-call-overlay')?.dismissCall?.();
    stopSpeaking();
    frameEl?.querySelector?.('.jh-phone-notice')?.remove();
    marketUI?.reset();
    unbindPhoneViewport();
    closeChoiceModal();
    visible = false;
    surfaceState = 'closed';
    activeAppId = 'home';
    activeThreadId = null;
    cachedModel = null;
    screenEl?.querySelector?.('.jh8-inline')?.remove();
    if (overlayEl) overlayEl.hidden = true;
    document.body?.classList?.remove('jh-phone-open');
  }

  function openLockScreen() {
    if (!visible || !cachedModel) return false;
    surfaceState = 'lockscreen';
    activeThreadId = null;
    renderScreen(cachedModel);
    return true;
  }

  function openNotificationShade() {
    if (!visible || !cachedModel) return false;
    surfaceState = 'notification_shade';
    activeThreadId = null;
    renderScreen(cachedModel);
    return true;
  }

  function getSurfaceState() {
    return surfaceState;
  }

  async function refresh() {
    if (!visible) return;
    const model = await fetchModel();
    if (visible && model) renderScreen(model);
  }

  function isOpen() {
    return visible || choiceOpen;
  }

  function destroy() {
    hide();
    if (overlayEl && overlayEl.parentNode) overlayEl.parentNode.removeChild(overlayEl);
    overlayEl = null;
    frameEl = null;
    screenEl = null;
    pipBtnEl = null;
    sheetHandleEl = null;
    themeStudio = null;
    cachedModel = null;
  }

  return {
    show,
    hide,
    refresh,
    isOpen,
    destroy,
    openLockScreen,
    openNotificationShade,
    getSurfaceState,
  };
}
