import { storyInbox, savedExcerpt, sourceCurrent, visibleExcerpt, extractPublicPlotSnippet } from '../core/universal_links.js';
import { COPY_MODULES, moduleRecords } from '../core/copy_modules.js';
import { readUniversalState, fieldOptions, activeFeatures, appAllowed } from '../core/chat_scope.js';
import { createScopedWriter } from '../core/universal_store.js';
import { captureChatScope } from '../core/chat_scope.js';
/**
 * 金河宇宙 OS 8.0 · 第三方角色卡随身设备桌面与应用套件（纯 DOM，零 innerHTML，零县城串台）
 *
 * 直接运行在金河原装精装随身机外壳（phone_shell.js）内，复用同一套拖动/缩放/穿透/壁纸/主题/手机三态体验，
 * 严格按当前第三方卡实例与存档隔离，按 8 套题材自动切换设备称谓、图标与界面氛围。
 */

import { scanFields, domains, skins, recognize, extractFloorSnapshot } from '../core/universal_var_bridge.js';
import { discoverCardPortraits } from '../core/universal_portrait_discoverer.js';
import { openImageLightbox } from './image_lightbox.js';
import { fillActiveComposer, stageAppendPreview } from './composer_bridge.js';
import { PLUGIN_ASSET_CDN_BASE, getPluginAssetBaseUrl, setPluginAssetBaseUrl, resolvePluginAssetUrl } from '../core/v3_contracts.js';
import { generatePhoneAppImage, getPhoneImageGenConfig } from '../core/phone_image_gen.js';
import { getGenrePack } from '../core/phone_genre_prompts.js';
import { toggleSpeakText, getActiveTtsId, speakText, getTtsConfig } from '../core/phone_tts.js';
import { mountPhoneHistory } from './phone_sheet.js';
import { openPhoneCallModal } from './phone_call_modal.js';
import { renderPhoneTtsSettingsCard } from './phone_tts_settings.js';
import { ensurePhoneThread, sendPhoneGift, recoverBagGifts, renderUniversalSocialApp, renderSimpleImageGenCard, runOneTapAllSocialRefresh } from './phone_universal_social.js';
import { renderPeekCharacterPhoneApp } from './phone_peek_device.js';

const DEVICE_META = Object.freeze({
  modern: { title: '随身手机', channel: '微信', feedTitle: '朋友圈', bagTitle: '背包待办', sendVerb: '发去一条微信', subtitle: '都市随身终端 · 仅限本档', accent: '#07c160' },
  ancient: { title: '紫檀锦匣', channel: '尺牍', feedTitle: '坊间邸报', bagTitle: '行囊账簿', sendVerb: '寄去一封尺牍', subtitle: '古风尺牍手札 · 仅限本档', accent: '#e2b86b' },
  wuxia: { title: '江湖行囊', channel: '飞鸽', feedTitle: '江湖百晓', bagTitle: '行囊悬赏', sendVerb: '放出飞鸽传书', subtitle: '江湖游历行囊 · 仅限本档', accent: '#c9b478' },
  xianxia: { title: '传音玉简', channel: '传音', feedTitle: '宗门玉璧', bagTitle: '储物委托', sendVerb: '催动玉简传音', subtitle: '灵犀玉简记事 · 仅限本档', accent: '#5eead4' },
  fantasy: { title: '冒险手册', channel: '传信', feedTitle: '公会布告', bagTitle: '行囊委托', sendVerb: '发出传信魔法', subtitle: '异界冒险日志 · 仅限本档', accent: '#c084fc' },
  scifi: { title: '个人终端', channel: '通讯', feedTitle: '星网动态', bagTitle: '装备任务', sendVerb: '发送加密通讯', subtitle: '星际个人终端 · 仅限本档', accent: '#38e8ff' },
  waste: { title: '生存终端', channel: '电台', feedTitle: '短波频道', bagTitle: '物资目标', sendVerb: '通过短波呼叫', subtitle: '废土短波终端 · 仅限本档', accent: '#d4c55b' },
  neutral: { title: '私人手账', channel: '留言', feedTitle: '见闻动态', bagTitle: '物品待办', sendVerb: '留下一段话', subtitle: '本档随身手账 · 仅限本档', accent: '#8ee2c8' },
});

const GENRE_FURNITURE = Object.freeze({
  xianxia: [['蒲团', 'velvet_bench', '蒲'], ['丹案', 'guzheng_desk', '案'], ['灵架', 'outfit_wardrobe', '架'], ['铜镜', 'vanity_mirror', '镜']],
  ancient: [['琴桌', 'guzheng_desk', '琴'], ['衣橱', 'outfit_wardrobe', '橱'], ['绣墩', 'velvet_bench', '墩'], ['妆台', 'vanity_mirror', '妆']],
  wuxia: [['案几', 'guzheng_desk', '案'], ['兵架', 'outfit_wardrobe', '架'], ['长凳', 'velvet_bench', '凳'], ['铜镜', 'vanity_mirror', '镜']],
  scifi: [['控制台', 'guzheng_desk', '台'], ['装备柜', 'outfit_wardrobe', '柜'], ['休眠座', 'velvet_bench', '座'], ['全息屏', 'vanity_mirror', '屏']],
  waste: [['工作台', 'guzheng_desk', '台'], ['物资箱', 'outfit_wardrobe', '箱'], ['铁凳', 'velvet_bench', '凳'], ['工具墙', 'vanity_mirror', '墙']],
  default: [['书桌', 'guzheng_desk', '桌'], ['衣柜', 'outfit_wardrobe', '柜'], ['沙发凳', 'velvet_bench', '凳'], ['梳妆台', 'vanity_mirror', '台']],
});

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked' || k === 'open') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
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

function getLiveSTContext() {
  try {
    return globalThis.SillyTavern?.getContext?.() || null;
  } catch {
    return null;
  }
}

function notifyUniversalChanged() {
  try {
    if (typeof window?.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('jinhe:universal-prefs-changed'));
    }
  } catch {}
}

let portraitSyncer = null;
async function triggerPortraitSync(api, model) {
  notifyUniversalChanged();
  try {
    const { ensureStyleSheet } = await import('../core/style_loader.js');
    await ensureStyleSheet('immersive').catch(() => {});
    const stCtx = getLiveSTContext();
    const sessFallback = {
      ...(model?.session || {}),
      integrity: String(stCtx?.chatMetadata?.integrity || ''),
    };
    const mod = await import('./story_portrait_director.js');
    if (!portraitSyncer) {
      portraitSyncer = mod.createStoryPortraitDirector({
        api,
        getSession: () => {
          const liveSt = getLiveSTContext();
          return {
            ...(portraitSyncer.__latestSess || sessFallback),
            integrity: String(liveSt?.chatMetadata?.integrity || ''),
          };
        },
      });
    }
    portraitSyncer.__latestSess = sessFallback;
    portraitSyncer.sync(document.body);
  } catch {}
}

export function isUniversalThirdPartyModel(model) {
  // 旧手机模型直接在顶层提供 cardId。缺失会话不能把专属桌面改为通用桌面。
  return Boolean(model?.session && !String(model.session.cardId || model.cardId || '').trim());
}

export function buildUniversalPhoneContext(model, { allowNative = false, nativePeople = [] } = {}) {
  const stCtx = getLiveSTContext();
  const sess = model?.session || {};
  const charObj = Array.isArray(stCtx?.characters) ? stCtx.characters[stCtx.characterId] : null;
  const cardData = charObj?.data || {};
  const cardName = String(sess.cardName || charObj?.name || cardData?.name || '当前角色卡').trim();
  const avatar = String(sess.avatar || charObj?.avatar || '').trim();
  const { userSpace, instanceId } = sess;
  const integrity = String(stCtx?.chatMetadata?.integrity || '');
  const guard = captureChatScope(sess);
  const valid = () => {
    const live = getLiveSTContext();
    if (!live || live.groupId || String(live.chatMetadata?.integrity || '') !== integrity) return false;
    const shellApi = globalThis.JinheUniverse?.shell;
    if (allowNative && typeof shellApi?.isScopeCurrent === 'function') return shellApi.isScopeCurrent(guard);
    return Boolean(shellApi?.isUniversalCurrent?.(guard));
  };
  const { keys, prefs, local } = readUniversalState(valid() ? sess : null, integrity);
  const detected = recognize(cardData);
  const genre = Object.hasOwn(skins, prefs.genre)
    ? prefs.genre
    : prefs.pack?.appearance?.genre || sess.universalGenre || detected.genre || 'neutral';
  const meta = DEVICE_META[genre] || DEVICE_META.neutral;

  const messages = Array.isArray(stCtx?.chat) ? stCtx.chat : [];
  const floorSnap = extractFloorSnapshot({ messages, chatMetadata: stCtx?.chatMetadata });
  const fields = scanFields(floorSnap.data, {
    ...fieldOptions(prefs),
    textFacts: floorSnap.textFacts,
  });

  const write = createScopedWriter({keys, prefs, local, valid});
  const save = async kind => {
    try { await write(kind); return true; }
    catch (e) { globalThis.toastr?.warning(e.message || '保存失败，请重新打开'); return false; }
  };
  const saveCard = () => save('card');
  const saveChat = () => save('chat');

  return {
    enabled: activeFeatures({prefs, local}, sess.nativePhoneDetected),
    isCurrent: valid,
    check: () => save('check'),
    viewKey: JSON.stringify([keys?.chat, guard.answerKey, guard.epoch]),
    stCtx,
    cardData,
    cardName,
    avatar,
    coverUrl: avatar ? `/characters/${encodeURIComponent(avatar)}` : '',
    generating: Boolean(sess.generating),
    genre,
    meta,
    deviceTitle: prefs.pack?.appearance?.deviceLabel || meta.title,
    prefs,
    local,
    saveCard,
    saveChat,
    messages,
    floorSnap,
    fields,
    nativePeople: Array.isArray(nativePeople) ? nativePeople : [],
    bookScope: {userSpace,instanceId,rawChatId:sess.rawChatId || sess.chatKey,branchKey:sess.branchKey,cardName},
    baseScope: [userSpace, instanceId],
  };
}

export function getUniversalDesktopApps(uctx) {
  const ch = uctx.meta.channel || '消息';
  const fd = uctx.meta.feedTitle || '动态';
  const bg = uctx.meta.bagTitle || '行囊委托';
  return [
    { id: 'u8_chat', title: ch, icon: '💬', bg: 'linear-gradient(135deg,#22c55e,#16a34a)' },
    { id: 'u8_feed', title: fd, icon: '🌐', bg: 'linear-gradient(135deg,#f43f5e,#e11d48)' },
    { id: 'u8_status', title: '角色状态', icon: '🧭', bg: 'linear-gradient(135deg,#0ea5e9,#2563eb)' },
    { id: 'u8_portrait', title: '人物立绘', icon: '🖼️', bg: 'linear-gradient(135deg,#ec4899,#db2777)' },
    { id: 'u8_bag', title: bg, icon: '🎒', bg: 'linear-gradient(135deg,#10b981,#059669)' },
    { id: 'u8_notes', title: '备忘录', icon: '📝', bg: 'linear-gradient(135deg,#f59e0b,#d97706)' },
    { id: 'u8_places', title: '大地图', icon: '🗺️', bg: 'linear-gradient(135deg,#14b8a6,#0d9488)' },
    { id: 'u8_home', title: '居所布置', icon: '🏡', bg: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' },
    { id: 'u8_copy', title: '增强副本', icon: '✨', bg: 'linear-gradient(135deg,#f97316,#ea580c)' },
    { id: 'u8_workshop', title: '适配工坊', icon: '🧩', bg: 'linear-gradient(135deg,#6366f1,#4f46e5)' },
    { id: 'theme_studio', title: '外观主题', icon: '🎨', bg: 'linear-gradient(135deg,#06b6d4,#0891b2)' },
    { id: 'u8_settings', title: '本卡设置', icon: '⚙️', bg: 'linear-gradient(135deg,#64748b,#475569)' },
  ].filter(({id}) => !uctx.enabled || appAllowed(id, uctx.enabled));
}

// 只使用本地桌面清单的 ID，载入失败时保留原来的符号。
export function universalAppIcon(app) {
  const icon = el('img', {
    src: resolvePluginAssetUrl(`universal_icons/${app.id}.webp`),
    alt: '', draggable: 'false', className: 'jh-u8-icon-art',
  });
  icon.addEventListener('error', () => icon.replaceWith(el('span', { text: app.icon })), { once: true });
  return icon;
}

function bespokeAppIcon(fileKey, fallbackIcon) {
  const src = new URL(`../assets/u8_icons/${fileKey}.webp`, import.meta.url).href;
  const img = el('img', {
    src,
    alt: '',
    draggable: 'false',
    className: 'jh-u8-bespoke-art',
  });
  img.addEventListener('error', () => img.replaceWith(el('span', { text: fallbackIcon })), { once: true });
  return img;
}

export function renderUniversalHome(model, { onOpenApp, onOpenTheme, uctx = buildUniversalPhoneContext(model) }) {
  const body = el('div', { className: 'jh-phone-body jh-phone-home jh-u8-desktop' });
  const sel = uctx.enabled.includes('reading') ? uctx.fields.selected : {};
  const timeText = sel.time?.[0]?.value || sel.date?.[0]?.value || '此刻';
  const placeName = sel.place?.[0]?.value || '';
  const moneyRow = sel.money?.[0];
  const actorCount = uctx.enabled.includes('actors') && sel.actors?.[0]?.entries?.length || 0;
  const sourceBadge = uctx.floorSnap.hasStructured
    ? '变量已读取'
    : uctx.floorSnap.hasTextFacts
      ? '状态栏已解析'
      : '纯文字模式';

  const art = Object.hasOwn(skins, uctx.genre) ? uctx.genre : 'neutral';
  const hero = el('div', { className: 'jh-phone-hero has-scene' }, [
    el('img', {
      src: resolvePluginAssetUrl(`universal_maps/${art}.webp`),
      alt: '', className: 'jh-phone-hero-bg', onError: e => e.currentTarget.remove(),
    }),
    uctx.coverUrl ? el('img', {
      src: uctx.coverUrl, alt: uctx.cardName, className: 'jh-u8-book-cover',
      onError: e => e.currentTarget.remove(),
    }) : null,
    el('div', { className: 'jh-phone-hero-inner' }, [
      el('div', { className: 'jh-phone-hero-title', text: uctx.deviceTitle }),
      el('div', {
        className: 'jh-phone-hero-sub',
        text: [uctx.cardName, placeName].filter(Boolean).join(' · '),
      }),
      el('div', { className: 'jh-phone-hero-stats' }, [
        el('span', { className: 'jh-phone-hero-pill', text: String(timeText) }),
        moneyRow ? el('span', { className: 'jh-phone-hero-pill is-gold', text: `${moneyRow.label || '现金'} ${moneyRow.value}${moneyRow.unit ? ' ' + moneyRow.unit : ''}` }) : null,
        actorCount > 0 ? el('span', { className: 'jh-phone-hero-pill', text: `在场 ${actorCount} 人` }) : null,
      ]),
    ]),
  ]);
  body.appendChild(hero);

  body.appendChild(
    el('button', {
      type: 'button',
      className: 'jh-u8-btn jh-u8-refresh-all-btn',
      style: 'width:100%;min-height:44px;font-weight:700;',
      text: '✨ 1次AI刷全网（微博 + 小红书 + 论坛）',
      title: '只发 1 次 AI 请求，仅使用最新公开可见正文，同时刷新微博热搜、小红书笔记和同城论坛',
      onClick: async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = '全网刷新中…';
        try {
          await runOneTapAllSocialRefresh(uctx, {
            api: globalThis.JinheUniverse,
            toast: (m, lv) => globalThis.toastr?.[lv === 'warning' ? 'warning' : 'info']?.(m, '金河宇宙'),
          });
        } finally {
          btn.disabled = false;
          btn.textContent = '✨ 1次AI刷全网（微博 + 小红书 + 论坛）';
        }
      },
    }),
  );

  const apps = getUniversalDesktopApps(uctx);
  const makeGrid = (list, isMain = false) => {
    const g = el('div', {
      className: 'jh-phone-app-grid is-flat-desktop',
      dataset: isMain ? { flatDesktop: '1', universalDesktop: '1' } : { universalDesktop: '1' },
    });
    for (const app of list) {
      g.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'jh-phone-app-tile',
            dataset: { phoneApp: app.id },
            onClick: () => {
              if (app.id === 'theme_studio' && typeof onOpenTheme === 'function') onOpenTheme();
              else onOpenApp(app.id);
            },
          },
          [
            el('span', { className: 'jh-phone-app-icon', style: `background:${app.bg};`, 'aria-hidden': 'true' }, [
              universalAppIcon(app),
            ]),
            el('span', { className: 'jh-phone-app-label', text: app.title }),
          ],
        ),
      );
    }
    return g;
  };
  const makeBespokeTile = ({ id, title, artKey, icon, bg }) => el(
    'button',
    {
      type: 'button',
      className: 'jh-phone-app-tile',
      dataset: { phoneApp: id },
      onClick: () => onOpenApp(id),
    },
    [
      el('span', { className: 'jh-phone-app-icon is-bespoke', style: `background:${bg};`, 'aria-hidden': 'true' }, [
        bespokeAppIcon(artKey, icon),
      ]),
      el('span', { className: 'jh-phone-app-label', text: title }),
    ],
  );

  body.appendChild(
    el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px;' }, [
      el('button', {
        type: 'button',
        className: 'jh-u8-btn',
        text: '✨ 小白一键设置 / 繁简',
        onClick: () => globalThis.JinheUniverse?.api?.openBeginnerSetup?.() || globalThis.JinheUniverse?.openBeginnerSetup?.(),
      }),
      el('button', {
        type: 'button',
        className: 'jh-u8-btn',
        text: '✏️ 自由改数值 / 撤销',
        onClick: () => globalThis.JinheUniverse?.extensions?.v1?.openControl?.('edit'),
      }),
    ]),
  );

  // 1. 社交与生活真实 App（全部在手机屏内运行，不弹窗，按当前卡隔离）
  const chatApp = apps.find(a => a.id === 'u8_chat');
  const socialGrid = el('div', { className: 'jh-phone-app-grid is-flat-desktop', dataset: { flatDesktop: '1', universalDesktop: '1' } });
  if (chatApp) {
    socialGrid.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-phone-app-tile',
        dataset: { phoneApp: 'u8_chat' },
        onClick: () => onOpenApp('u8_chat'),
      }, [
        el('span', { className: 'jh-phone-app-icon is-bespoke', style: 'background:linear-gradient(135deg,#07c160,#059669);', 'aria-hidden': 'true' }, [
          bespokeAppIcon('wechat', '💬'),
        ]),
        el('span', { className: 'jh-phone-app-label', text: uctx.genre === 'modern' ? '微信' : chatApp.title }),
      ]),
    );
  }
  const bespokeSocial = [
    { id: 'u8_weibo', title: uctx.genre === 'ancient' ? '江湖热榜' : '微博', artKey: 'weibo', icon: '🔥', bg: 'linear-gradient(135deg,#ff4d4f,#ff8c1a)' },
    { id: 'u8_xhs', title: uctx.genre === 'ancient' ? '风物志' : '小红书', artKey: 'xhs', icon: '📕', bg: 'linear-gradient(135deg,#ff2442,#e11d48)' },
    { id: 'u8_forum', title: uctx.genre === 'ancient' ? '茶肆贴吧' : '同城论坛', artKey: 'forum', icon: '💬', bg: 'linear-gradient(135deg,#2563eb,#0ea5e9)' },
    { id: 'u8_shop', title: uctx.genre === 'ancient' ? '集市采买' : '美团购物', artKey: 'shop', icon: '🛍️', bg: 'linear-gradient(135deg,#ffd000,#f59e0b)' },
    { id: 'u8_scout', title: '星探档案', artKey: 'scout', icon: '🔎', bg: 'linear-gradient(135deg,#312e81,#0284c7)' },
    { id: 'u8_wardrobe', title: '时尚衣橱', artKey: 'wardrobe', icon: '👗', bg: 'linear-gradient(135deg,#9333ea,#ec4899)' },
    { id: 'u8_assistant', title: 'AI 管家', artKey: 'butler', icon: '🤖', bg: 'linear-gradient(135deg,#1e1b4b,#4f46e5)' },
  ].filter(a => appAllowed(a.id, uctx.enabled));
  for (const bApp of bespokeSocial) socialGrid.appendChild(makeBespokeTile(bApp));
  if (socialGrid.childElementCount > 0) {
    body.appendChild(el('div', { className: 'jh-u8-group-hdr', text: '社交 · 穿搭 · 星探（全部屏内直达，微信内含朋友圈）' }));
    body.appendChild(socialGrid);
  }

  // 2. 探索、立绘与日常工具（彻底移除粗糙的「居所布置」与重复的「朋友圈」，把工坊/副本收进「本卡设置」）
  const restApps = apps.filter(a => !['u8_chat', 'u8_feed', 'u8_home', 'u8_copy', 'u8_workshop'].includes(a.id));
  if (restApps.length) {
    body.appendChild(el('div', { className: 'jh-u8-group-hdr', text: '立绘 · 地图 · 日常工具' }));
    body.appendChild(makeGrid(restApps, false));
  }
  return { body, uctx };
}

const appViewStates = new Map();
function getAppViewState(uctx) {
  const scopeId = uctx.viewKey;
  let st = appViewStates.get(scopeId);
  if (!st) {
    if (appViewStates.size > 24) appViewStates.clear();
    st = { activePeerKey: '', wxSubTab: 'chat', chatQuery: '', showAddContact: false, showFeedComposer: false, bagTab: 'quests', aiDigest: null, aiDraft: null, aiBusy: false };
    appViewStates.set(scopeId, st);
  }
  return st;
}

function renderAvatarNode(url, name, sizeClass = 'jh-u8-wx-avatar') {
  const initial = String(name || '?').trim().slice(0, 1) || '?';
  const fallback = () => el('span', { className: sizeClass === 'jh-u8-msg-avatar' ? 'jh-u8-msg-avatar is-init' : 'jh-u8-wx-avatar-init', text: initial });
  if (!url) return fallback();
  const img = el('img', { src: url, alt: name || '', className: sizeClass, loading: 'lazy' });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

function parseMeterPercent(rawVal) {
  const txt = String(rawVal ?? '').trim();
  const frac = txt.match(/(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (den > 0) return { pct: Math.max(0, Math.min(100, Math.round((num / den) * 100))), text: txt };
  }
  const pctMatch = txt.match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (pctMatch) {
    return { pct: Math.max(0, Math.min(100, Math.round(Number(pctMatch[1])))), text: txt };
  }
  const numOnly = txt.match(/^(\d+(?:\.\d+)?)$/);
  if (numOnly) {
    const n = Number(numOnly[1]);
    if (n >= 0 && n <= 100) return { pct: Math.round(n), text: `${n}/100` };
  }
  return null;
}

export function renderUniversalApp(appId, model, { api, rerender, toast = () => {}, onOpenTools, onSwitchApp = () => {}, appOpts = null, uctx = buildUniversalPhoneContext(model) }) {
  if (!appAllowed(appId, uctx.enabled, false)) return null;
  if (appId === 'u8_peek') {
    return renderPeekCharacterPhoneApp(uctx, { api, appOpts, rerender, toast, onSwitchApp });
  }
  if (['u8_weibo', 'u8_xhs', 'u8_forum', 'u8_shop', 'u8_scout', 'u8_wardrobe', 'u8_assistant'].includes(appId)) {
    return renderUniversalSocialApp(appId, uctx, { api, rerender, toast, onSwitchApp });
  }
  const { fields, local, prefs, saveCard, saveChat, messages, meta } = uctx;
  const sel = fields.selected;
  const list = (k) => sel[k]?.[0]?.entries || [];
  const viewState = getAppViewState(uctx);
  if (appId === 'u8_chat' && appOpts?.peerName) {
    viewState.wxSubTab = 'chat';
    viewState.activePeerKey = appOpts.peerKey || JSON.stringify({ key: `custom:${appOpts.peerName}`, name: appOpts.peerName });
    viewState.showPlusPanel = false;
    viewState.showPeerSheet = false;
    viewState.showEmojiTray = false;
  }
  const body = el('div', { className: 'jh-phone-body jh-u8-app-body' });

  const makeWeChatTabBar = (activeTab) => el('nav', { className: 'jh-u8-wx-tabbar', 'aria-label': '微信底栏导航' }, [
    { key: 'chat', icon: '💬', label: uctx.genre === 'modern' ? '微信' : meta.channel },
    { key: 'contacts', icon: '👥', label: '通讯录' },
    { key: 'moments', icon: '🧭', label: meta.feedTitle || '朋友圈' },
    { key: 'me', icon: '👤', label: '我' },
  ].map((tab) =>
    el('button', {
      type: 'button',
      className: `jh-u8-wx-tab${activeTab === tab.key ? ' is-active' : ''}`,
      onClick: () => {
        if (tab.key === 'moments') {
          viewState.wxSubTab = 'chat';
          onSwitchApp('u8_feed');
          return;
        }
        viewState.wxSubTab = tab.key;
        if (tab.key === 'chat') viewState.activePeerKey = '';
        if (appId !== 'u8_chat') onSwitchApp('u8_chat');
        else rerender();
      },
    }, [
      el('span', { className: 'jh-u8-wx-tab-ico', text: tab.icon }),
      el('span', { className: 'jh-u8-wx-tab-lbl', text: tab.label }),
    ]),
  ));

  if (appId === 'u8_status') {
    body.append(el('button', {
      className: 'jh-u8-btn',
      text: '✏️ 自由修改当前数值 / 撤销历史',
      onClick: () => api?.extensions?.v1?.openControl?.('edit'),
    }));
  }
  if (appId === 'u8_status') {
    const entries = Object.entries(fields.candidates);
    const timeVal = sel.time?.[0]?.value || '';
    const dateVal = sel.date?.[0]?.value || '';
    const placeVal = sel.place?.[0]?.value || '';
    const weatherVal = sel.weather?.[0]?.value || '';
    const srcBadge = uctx.floorSnap.hasStructured
      ? '变量已读取'
      : uctx.floorSnap.hasTextFacts
        ? '状态栏已解析'
        : '纯文字模式';

    body.appendChild(
      el('div', { className: 'jh-u8-status-banner' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: `${uctx.cardName} · 此刻态势` }),
          el('span', { className: 'jh-u8-wx-tag', text: srcBadge }),
        ]),
        el('div', { className: 'jh-u8-status-pills' }, [
          dateVal ? el('span', { className: 'jh-phone-hero-pill', text: `日历 · ${dateVal}` }) : null,
          timeVal ? el('span', { className: 'jh-phone-hero-pill', text: `时刻 · ${timeVal}` }) : null,
          placeVal ? el('span', { className: 'jh-phone-hero-pill', text: `地点 · ${placeVal}` }) : null,
          weatherVal ? el('span', { className: 'jh-phone-hero-pill', text: `天色 · ${weatherVal}` }) : null,
          !dateVal && !timeVal && !placeVal ? el('span', { className: 'jh-phone-row-sub', text: meta.subtitle }) : null,
        ]),
      ]),
    );

    if (entries.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-card', text: '当前为纯文字模式，未检测到结构化变量或状态栏。可直接阅读故事、记手记或传立绘。' }));
    } else {
      const meterNodes = [];
      const kpiNodes = [];
      const meterDomains = new Set(['relations', 'stats', 'vitals', 'mood', 'favor']);

      for (const [dom] of entries) {
        const chosen = sel[dom];
        if (!chosen) continue;
        for (const r of chosen) {
          const valStr = `${r.value}${r.unit ? ' ' + r.unit : ''}`;
          const label = r.label === r.unit ? domains[dom] : r.label;
          const parsedMeter = meterDomains.has(dom) ? parseMeterPercent(r.value) : null;
          if (parsedMeter) {
            const fill = el('div', { className: 'jh-u8-meter-fill' });
            fill.style.width = `${parsedMeter.pct}%`;
            meterNodes.push(
              el('div', { className: 'jh-u8-meter-card' }, [
                el('div', { className: 'jh-u8-wx-top' }, [
                  el('span', { className: 'jh-u8-meter-lbl', text: label }),
                  el('strong', { className: 'jh-u8-meter-val', text: valStr }),
                ]),
                el('div', { className: 'jh-u8-meter-track' }, [fill]),
              ]),
            );
          } else {
            kpiNodes.push(
              el('div', { className: `jh-phone-card jh-u8-kpi${dom === 'money' ? ' is-gold-kpi' : ''}` }, [
                el('div', { className: 'jh-phone-row-sub', text: label }),
                el('div', { className: 'jh-u8-kpi-val', text: valStr }),
              ]),
            );
          }
        }
      }

      if (meterNodes.length > 0) {
        body.appendChild(el('div', { className: 'jh-u8-section-hdr', text: '核心数值与关系进度' }));
        body.appendChild(el('div', { className: 'jh-u8-meter-list' }, meterNodes));
      }
      if (kpiNodes.length > 0) {
        body.appendChild(el('div', { className: 'jh-u8-section-hdr', text: '状态总览' }));
        body.appendChild(el('div', { className: 'jh-u8-kpi-grid' }, kpiNodes));
      }

      const switcherDetails = [];
      for (const [dom, rows] of entries) {
        const chosen = sel[dom];
        if (!chosen || rows.length > 1 || prefs.choices?.[dom]) {
          switcherDetails.push(
            el('details', { className: 'jh-phone-card' }, [
              el('summary', { text: `${domains[dom]} · ${chosen ? '更换来源' : '选择来源'}` }),
              ...rows.map((row) =>
                el('button', {
                  type: 'button',
                  className: 'jh-phone-list-row',
                  text: `${row.path.join(' › ')}：${row.value}`,
                  onClick: async () => {
                    (prefs.choices ??= {})[dom] = row.signature;
                    if (!await saveCard(prefs)) return;
                    rerender();
                  },
                }),
              ),
              el('button', {
                type: 'button',
                className: 'jh-phone-list-row',
                text: '恢复自动识别',
                onClick: async () => {
                  delete prefs.choices?.[dom];
                  if (!await saveCard(prefs)) return;
                  rerender();
                },
              }),
            ]),
          );
        }
      }
      for (const d of switcherDetails) body.appendChild(d);

      const srcBox = el('details', { className: 'jh-phone-card' }, [
        el('summary', { text: '这些资料来自哪里？' }),
        ...Object.entries(sel).flatMap(([id, grp]) =>
          grp.map((r) =>
            el('div', {
              className: 'jh-phone-row-sub',
              text: `${domains[id]} ← ${r.path.join(' › ')} [${r.sourceKind === 'status_block' ? '状态栏' : '变量'}] · ${r.owner} · 只读`,
            }),
          ),
        ),
      ]);
      body.appendChild(srcBox);
    }
    return { title: '角色状态', node: body, genre: uctx.genre };
  }

  if (appId === 'u8_chat') {
    const hidden=local.hiddenLetters||[];
    const incoming = storyInbox(messages,100,hidden,model.session?.generating);
    const discovered = !uctx.enabled.includes('portrait') ? {byName:new Map(),items:[]} : discoverCardPortraits({
      cardData: uctx.cardData,
      cardName: uctx.cardName,
      avatar: uctx.avatar,
      messages: uctx.messages,
      manualImages: local.images || {},
      hiddenUrls: local.hiddenPortraits || [],
      knownActors: list('actors'),
      allowAutoDiscover: prefs.autoDiscoverPortrait !== false,
      allowCoverFallback: prefs.allowCoverFallback !== false,
    });

    // The gallery and adapter can suggest names, never create a friend.
    recoverBagGifts(uctx);
    const people = [];
    const seen = new Set();
    const pushPerson = (name, key, sourceLabel) => {
      const nm = String(name || '').trim();
      if (!nm || people.some(x=>x.key===(key||nm)&&x.name===nm)) return;
      seen.add(nm);
      const avatarItem = discovered.byName.get(nm)?.[0] || (nm === uctx.cardName ? discovered.coverItem : null);
      const fallbackCover = nm === uctx.cardName ? (uctx.coverUrl || '') : '';
      const pKey = JSON.stringify({ key: key || nm, name: nm });
      people.push({ key: key || nm, pKey, name: nm, sourceLabel, avatarUrl: avatarItem?.url || fallbackCover });
    };
    for (const c of list('contacts')) pushPerson(c.name, c.key, '卡内联系人');
    const suggestions = new Set();
    if (uctx.enabled.includes('actors')) {
      for (const a of list('actors')) suggestions.add(a.name);
      for (const a of Array.isArray(prefs.aiContacts) ? prefs.aiContacts : []) suggestions.add(a?.name || a);
    }
    for (const mName of Array.isArray(local.customContacts) ? local.customContacts : []) {
      pushPerson(mName, `custom:${mName}`, '好友');
    }

    // OS 8.3 · P3.1：把统一解析管线的五类通信线程（QQ / 微信 / LINE / 短信 / 邮件）并入通用微信。
    // 平台线程按「平台 + 会话名」独立建档，同名不同平台不合并；正文来信与统一线程按楼层+文本去重。
    const unifiedThreads = Array.isArray(model?.inbox?.threads) ? model.inbox.threads : [];
    const PLATFORM_LABELS = { qq: 'QQ', wechat: '微信', line: 'LINE', sms: '短信', email: '邮件' };
    for (const th of unifiedThreads) {
      const nm = String(th.title || '').trim();
      if (!nm) continue;
      pushPerson(nm, `platform:${th.platformId || 'wechat'}:${nm}`, `通讯录 · ${PLATFORM_LABELS[th.platformId] || th.platformId || '消息'}`);
    }
    const unifiedMsgsOf = (p) => {
      const key = String(p.key || '');
      if (!key.startsWith('platform:')) return [];
      const [, pid, ...rest] = key.split(':');
      const title = rest.join(':');
      const th = unifiedThreads.find((t) => (t.platformId || 'wechat') === pid && String(t.title || '') === title);
      return (th?.messages || []).map((m) => ({
        floor: m.floorId,
        text: m.text,
        sender: m.sender,
        mine: Boolean(m.isSelf),
        platformId: pid,
      }));
    };
    const messagesOf = p => {
      const key = String(p.key || '');
      let base = [];
      if (!key.startsWith('platform:')) {
        const sameName = people.filter((a) => a.name === p.name && !String(a.key || '').startsWith('platform:'));
        if (sameName.length === 1) base = incoming.filter((m) => m.sender === p.name);
      }
      const merged = [];
      const seenMsg = new Set();
      for (const m of [...unifiedMsgsOf(p), ...base]) {
        const k = `${m.floor}|${m.mine ? 'me' : 'peer'}|${m.text}`;
        if (seenMsg.has(k)) continue;
        seenMsg.add(k);
        merged.push(m);
      }
      return merged.sort((a, b) => Number(a.floor || 0) - Number(b.floor || 0));
    };
    const activePeer = viewState.activePeerKey
      ? (people.find((p) => p.pKey === viewState.activePeerKey) || people.find((p) => p.name === appOpts?.peerName) || null)
      : null;

    // 微信内置「通讯录」Tab（底栏常驻不消失！）
    if (!activePeer && viewState.wxSubTab === 'contacts') {
      const allDiscoverNames = new Set([...suggestions]);
      for (const it of discovered.items || []) {
        if (it.explicitName && !it.isCover) allDiscoverNames.add(it.name);
      }
      const addable = [...allDiscoverNames].filter((nm) => typeof nm === 'string' && nm.trim() && !seen.has(nm.trim()));
      const wrap = el('div', { className: 'jh-u8-wx-list' });
      wrap.appendChild(el('div', { className: 'jh-u8-group-hdr', text: `已添加好友 (${people.length})` }));
      if (people.length === 0) {
        wrap.appendChild(el('div', { className: 'jh-phone-card', text: '还没有已添加的好友，点下方卡内人物一键加为好友即可开聊！' }));
      } else {
        for (const p of people) {
          wrap.appendChild(
            el('div', { className: 'jh-u8-wx-row' }, [
              renderAvatarNode(p.avatarUrl, p.name, 'jh-u8-wx-avatar'),
              el('div', { className: 'jh-u8-wx-meta' }, [
                el('div', { className: 'jh-u8-wx-name', text: p.name }),
                el('div', { className: 'jh-u8-wx-preview', text: p.sourceLabel }),
              ]),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm jh-btn-primary',
                text: '发消息',
                onClick: () => { viewState.wxSubTab = 'chat'; viewState.activePeerKey = p.pKey; rerender(); },
              }),
            ]),
          );
        }
      }
      if (addable.length > 0) {
        wrap.appendChild(el('div', { className: 'jh-u8-group-hdr', text: `卡内人物 · 一键加好友开聊 (${addable.length})` }));
        for (const nm of addable.slice(0, 24)) {
          const ava = discovered.byName.get(nm)?.[0]?.url || '';
          wrap.appendChild(
            el('div', { className: 'jh-u8-wx-row' }, [
              renderAvatarNode(ava, nm, 'jh-u8-wx-avatar'),
              el('div', { className: 'jh-u8-wx-meta' }, [
                el('div', { className: 'jh-u8-wx-name', text: nm }),
                el('div', { className: 'jh-u8-wx-preview', text: '卡内识别人物 · 点右侧直接开聊' }),
              ]),
              el('button', {
                type: 'button',
                className: 'jh-gp-pill is-active',
                text: '＋ 开聊',
                onClick: async () => {
                  local.customContacts = [...new Set([...(local.customContacts || []), nm])];
                  if (!await saveChat(local)) return;
                  viewState.wxSubTab = 'chat';
                  viewState.activePeerKey = JSON.stringify({ key: `custom:${nm}`, name: nm });
                  rerender();
                },
              }),
            ]),
          );
        }
      }
      body.append(wrap, makeWeChatTabBar('contacts'));
      return { title: '通讯录', node: body, genre: uctx.genre };
    }

    // 微信内置「我」Tab（底栏常驻不消失！）
    if (!activePeer && viewState.wxSubTab === 'me') {
      const moneyRow = sel.money?.[0];
      const placeVal = sel.place?.[0]?.value || uctx.cardName;
      const wrap = el('div', { className: 'jh-u8-wx-list' }, [
        el('div', { className: 'jh-phone-card jh-wx-me-card' }, [
          renderAvatarNode(uctx.coverUrl, uctx.cardName, 'jh-u8-wx-avatar'),
          el('div', { className: 'jh-u8-wx-meta' }, [
            el('div', { className: 'jh-u8-wx-name', text: uctx.cardName }),
            el('div', { className: 'jh-u8-wx-preview', text: `📍 ${placeVal}` }),
            el('div', { className: 'jh-u8-cap-grid' }, [
              moneyRow ? el('span', { className: 'jh-phone-hero-pill is-gold', text: `💰 ${moneyRow.value}${moneyRow.unit ? ' ' + moneyRow.unit : ''}` }) : null,
              el('span', { className: 'jh-phone-hero-pill', text: `好友 ${people.length} 人` }),
            ]),
          ]),
        ]),
        ...[
          { ico: '🔎', title: '星探档案与好感羁绊', sub: '查看全部人物立绘、改关系与同步世界书', go: () => onSwitchApp('u8_scout') },
          { ico: '👗', title: '时尚衣橱 · AI 穿搭生图', sub: '换装模板、7 槽穿搭与现画穿搭图', go: () => onSwitchApp('u8_wardrobe') },
          { ico: '🖼️', title: '人物立绘相册', sub: '按角色分组查看全套差分图', go: () => onSwitchApp('u8_portrait') },
          { ico: '🧭', title: '当前态势与数值修改', sub: '查看实时状态栏或打开自由改数值', go: () => onSwitchApp('u8_status') },
          { ico: '⚙️', title: '本卡设置与繁简切换', sub: '皮肤外观、小白一键设置与生图配置', go: () => onSwitchApp('u8_settings') },
        ].map((row) =>
          el('button', { type: 'button', className: 'jh-phone-list-row jh-wx-me-row', onClick: row.go }, [
            el('span', { className: 'jh-wx-me-ico', text: row.ico }),
            el('div', { className: 'jh-u8-wx-meta' }, [
              el('strong', { text: row.title }),
              el('span', { className: 'jh-phone-row-sub', text: row.sub }),
            ]),
            el('span', { text: '›' }),
          ]),
        ),
      ]);
      body.append(wrap, makeWeChatTabBar('me'));
      return { title: '我', node: body, genre: uctx.genre };
    }

    if (activePeer) {
      // 切换联系人时自动清空引用与富媒体面板状态，避免跨会话串台
      if (viewState.lastPeerKey !== activePeer.pKey) {
        viewState.lastPeerKey = activePeer.pKey;
        viewState.replyQuote = null;
        viewState.showPlusPanel = false;
        viewState.showPeerSheet = false;
        viewState.burstPending = 0;
      }
      const thread = ensurePhoneThread(local, activePeer.pKey);
      const peerRemark = String(local.peerRemarks?.[activePeer.pKey] || local.peekDevices?.[activePeer.name]?.remarkForUser || '').trim();
      const room = el('div', { className: 'jh-u8-chat-room' });

      const countBadge = el('span', { className: 'jh-u8-wx-tag', text: `${thread.lines.length} 条` });
      let draftTimer = 0;
      let draftDirty = false;
      const cancelDraftTimer = () => {
        if (draftTimer) {
          clearTimeout(draftTimer);
          draftTimer = 0;
        }
        draftDirty = false;
      };
      const flushDraft = async () => {
        if (draftTimer) {
          clearTimeout(draftTimer);
          draftTimer = 0;
        }
        if (!draftDirty) return true;
        draftDirty = false;
        return saveChat(local);
      };

      const peerSheet = el('div', { className: 'jh-phone-card jh-u8-peer-sheet', dataset: { peerSheet: '1' } });
      peerSheet.hidden = !viewState.showPeerSheet;
      const buildPeerSheet = () => {
        const curRemark = String(local.peerRemarks?.[activePeer.pKey] || '').trim();
        const remarkInp = el('input', {
          type: 'text',
          className: 'jh-phone-input',
          value: curRemark,
          placeholder: 'TA 私下给我的秘密备注（如 笨蛋 / 晚晚）…',
        });
        peerSheet.replaceChildren(
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { text: `${activePeer.name} · 备注与聊天信息` }),
            el('span', { className: 'jh-u8-wx-tag', text: `${thread.lines.length} 条消息` }),
          ]),
          el('div', { className: 'jh-u8-inline-add' }, [
            remarkInp,
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              text: '保存备注',
              onClick: async () => {
                (local.peerRemarks ??= {})[activePeer.pKey] = remarkInp.value.trim().slice(0, 18);
                if (await saveChat(local)) {
                  viewState.showPeerSheet = false;
                  toast(remarkInp.value.trim() ? `已更新 TA 给我的备注：${remarkInp.value.trim()}` : '已清空备注', 'info');
                  rerender();
                }
              },
            }),
          ]),
        );
      };
      buildPeerSheet();
      room.appendChild(peerSheet);

      const gPack = getGenrePack(uctx.genre);
      const curPlace = sel.place?.[0]?.value || '';
      const formatLineForAi = (ln) => {
        if (!ln || typeof ln !== 'object') return String(ln || '');
        const k = ln.kind || 'text';
        const qPrefix = ln.quote?.text ? `（引用 ${ln.quote.author || ''}：“${String(ln.quote.text).slice(0, 40)}”）` : '';
        if (k === 'pat') return `[拍一拍] ${ln.text || `拍了拍${activePeer.name}`}`;
        if (k === 'retracted') return `[对方刚撤回了一条消息]`;
        if (k === 'voice') return `${qPrefix}[语音 ${ln.voiceSec || 5}"] ${ln.text || ''}`;
        if (k === 'image') return `${qPrefix}[图片] ${ln.text || '发来一张图片'}`;
        if (k === 'location') return `${qPrefix}[位置] ${ln.location || ln.text || curPlace || uctx.cardName}`;
        if (k === 'redpacket' || k === 'transfer') return `${qPrefix}[${k === 'transfer' ? '转账' : '红包'} ${ln.amount || ''}] ${ln.note || ln.text || ''}`;
        if (k === 'contact') return `${qPrefix}[推荐名片] ${ln.contactName || ln.text || ''}`;
        return `${qPrefix}${ln.text || ''}`;
      };

      const feed = el('div', { className: 'jh-u8-room-feed' });
      let openPopEl = null;
      const closeOpenPop = () => {
        if (openPopEl) {
          openPopEl.hidden = true;
          openPopEl = null;
        }
      };
      feed.addEventListener('click', (ev) => {
        if (openPopEl && !ev.target?.closest?.('.jh-u8-msg-pop') && !ev.target?.closest?.('.jh-u8-bubble')) {
          closeOpenPop();
        }
      });

      const quoteBar = el('div', { className: 'jh-u8-quote-bar' });
      const syncQuoteBar = () => {
        const q = viewState.replyQuote;
        quoteBar.hidden = !q;
        quoteBar.replaceChildren();
        if (!q) return;
        quoteBar.append(
          el('span', { className: 'jh-u8-quote-bar-txt', text: `引用 ${q.author}：${String(q.text || '').slice(0, 46)}` }),
          el('button', {
            type: 'button',
            className: 'jh-u8-quote-clear',
            text: '×',
            onClick: () => {
              viewState.replyQuote = null;
              syncQuoteBar();
            },
          }),
        );
      };
      syncQuoteBar();

      const pushBubble = (mineOrMsg, txtArg = '', opts = {}) => {
        const msg = (mineOrMsg && typeof mineOrMsg === 'object')
          ? mineOrMsg
          : { mine: Boolean(mineOrMsg), kind: 'text', text: String(txtArg || '') };
        const mine = Boolean(msg.mine);
        const kind = msg.kind || 'text';
        const txt = String(msg.text || '');
        const emptyEl = feed.querySelector('.jh-u8-room-empty');
        if (emptyEl) emptyEl.remove();

        if (kind === 'pat' || kind === 'retracted') {
          const sysNode = el('div', {
            className: `jh-u8-sys-pill${kind === 'retracted' ? ' is-retracted' : ''}`,
            dataset: { richKind: kind },
            title: kind === 'retracted' && msg.retractedHint ? '点击偷偷瞥一眼刚才撤回了什么' : undefined,
            text: kind === 'retracted' ? `${activePeer.name} 撤回了一条消息` : (txt || `你拍了拍「${activePeer.name}」`),
            onClick: kind === 'retracted' && msg.retractedHint
              ? () => toast(`刚才撤回的是：「${msg.retractedHint}」`, 'info')
              : undefined,
          });
          (opts.target || feed).appendChild(sysNode);
          return sysNode;
        }

        const bubbleChildren = [];
        if (msg.quote && msg.quote.text) {
          bubbleChildren.push(
            el('div', {
              className: 'jh-u8-msg-quote',
              text: `${msg.quote.author ? msg.quote.author + '：' : ''}${String(msg.quote.text).slice(0, 60)}`,
            }),
          );
        }

        let extraClass = '';
        if (kind === 'voice') {
          extraClass = ' is-rich-voice';
          const sec = Number(msg.voiceSec) || Math.max(2, Math.min(58, Math.ceil((txt.length || 6) / 3)));
          const ttsId = `u8-voice-${activePeer.pKey}-${sec}-${txt.slice(0, 12)}`;
          const sttBox = el('div', { className: 'jh-u8-voice-stt', text: `转文字：${txt || '（未识别到文字）'}` });
          sttBox.hidden = true;
          const waveSpan = el('span', { className: 'jh-u8-voice-wave', text: mine ? '(( 🔊' : '🔊 ))' });
          const hintSpan = el('span', { className: 'jh-u8-voice-hint', text: '点击播音' });
          const voiceBtn = el('button', {
            type: 'button',
            className: `jh-u8-voice-bar${getActiveTtsId() === ttsId ? ' is-playing' : ''}`,
            dataset: { richKind: 'voice' },
            onClick: async (ev) => {
              ev.stopPropagation();
              const r = await toggleSpeakText(ttsId, txt, {
                actorName: mine ? '' : activePeer.name,
                onStart: () => {
                  voiceBtn.classList.add('is-playing');
                  waveSpan.textContent = '⏹ 播音中';
                  hintSpan.textContent = '点击停止';
                },
                onEnd: () => {
                  voiceBtn.classList.remove('is-playing');
                  waveSpan.textContent = mine ? '(( 🔊' : '🔊 ))';
                  hintSpan.textContent = '点击播音';
                },
                onError: () => {
                  voiceBtn.classList.remove('is-playing');
                  waveSpan.textContent = mine ? '(( 🔊' : '🔊 ))';
                  hintSpan.textContent = '点击播音';
                },
              });
              if (r?.stopped) {
                voiceBtn.classList.remove('is-playing');
                waveSpan.textContent = mine ? '(( 🔊' : '🔊 ))';
                hintSpan.textContent = '点击播音';
              } else if (!r?.ok) {
                sttBox.hidden = false;
                sttToggle.textContent = '收起文字';
                if (r?.disabled) toast('语音朗读未开启，已为你展开文字（可在设置中开启 TTS）', 'info');
              }
            },
          }, [
            waveSpan,
            el('span', { className: 'jh-u8-voice-sec', text: `${sec}"` }),
            hintSpan,
          ]);
          const sttToggle = el('button', {
            type: 'button',
            className: 'jh-u8-voice-stt-btn',
            text: '转文字',
            onClick: (ev) => {
              ev.stopPropagation();
              sttBox.hidden = !sttBox.hidden;
              sttToggle.textContent = sttBox.hidden ? '转文字' : '收起文字';
            },
          });
          bubbleChildren.push(el('div', { className: 'jh-u8-voice-wrap' }, [voiceBtn, sttToggle]), sttBox);
        } else if (kind === 'image') {
          extraClass = ' is-rich-image';
          const imgWrap = el('div', { className: 'jh-u8-img-card' }, [
            msg.imageUrl
              ? el('img', {
                  src: msg.imageUrl,
                  alt: txt || '图片消息',
                  className: 'jh-u8-msg-img',
                  dataset: { richKind: 'image' },
                  onClick: (ev) => {
                    ev.stopPropagation();
                    openImageLightbox(msg.imageUrl, txt || `${activePeer.name} 的图片`);
                  },
                })
              : null,
            txt ? el('div', { className: 'jh-u8-msg-caption', text: txt }) : null,
          ]);
          bubbleChildren.push(imgWrap);
        } else if (kind === 'location') {
          extraClass = ' is-rich-card';
          const locName = String(msg.location || txt || curPlace || uctx.cardName);
          bubbleChildren.push(
            el('button', {
              type: 'button',
              className: 'jh-u8-loc-card',
              dataset: { richKind: 'location' },
              onClick: (ev) => {
                ev.stopPropagation();
                toast(`正在定位到「${locName}」`, 'info');
                onSwitchApp('u8_places');
              },
            }, [
              el('div', { className: 'jh-u8-loc-pin', text: '📍 位置共享' }),
              el('div', { className: 'jh-u8-loc-name', text: locName }),
              el('div', { className: 'jh-u8-loc-sub', text: `${uctx.cardName} · 点击打开地图` }),
            ]),
          );
        } else if (kind === 'redpacket' || kind === 'transfer') {
          extraClass = ' is-rich-card';
          const isTf = kind === 'transfer';
          const rpCard = el('button', {
            type: 'button',
            className: `jh-u8-rp-card${msg.opened ? ' is-opened' : ''}`,
            dataset: { richKind: kind },
            onClick: async (ev) => {
              ev.stopPropagation();
              msg.opened = !msg.opened;
              rpCard.classList.toggle('is-opened', Boolean(msg.opened));
              toast(msg.opened ? '已标记查看（实际金额以原卡正文结算为准）' : '已收起红包卡片', 'info');
              await saveChat(local);
            },
          }, [
            el('div', { className: 'jh-u8-rp-top' }, [
              el('span', { className: 'jh-u8-rp-ico', text: isTf ? '💸' : '🧧' }),
              el('div', { className: 'jh-u8-rp-meta' }, [
                el('strong', { text: msg.note || (isTf ? '转账给你' : '大吉大利，恭喜发财') }),
                el('span', { text: msg.amount ? `${msg.amount}` : (isTf ? '点击查看' : '领取红包') }),
              ]),
            ]),
            el('div', {
              className: 'jh-u8-rp-foot',
              title: `${gPack.channel} · 剧情提案（原卡结算）`,
              'aria-label': `${gPack.channel} · 剧情提案（原卡结算）`,
              text: `${gPack.channel}${isTf ? '转账' : '红包'}`,
            }),
          ]);
          bubbleChildren.push(rpCard);
        } else if (kind === 'contact') {
          extraClass = ' is-rich-card';
          const cName = String(msg.contactName || txt || '联系人');
          bubbleChildren.push(
            el('button', {
              type: 'button',
              className: 'jh-u8-contact-card',
              dataset: { richKind: 'contact' },
              onClick: (ev) => {
                ev.stopPropagation();
                const target = people.find((p) => p.name === cName);
                if (target) {
                  viewState.replyQuote = null;
                  viewState.showPlusPanel = false;
                  viewState.activePeerKey = target.pKey;
                  rerender();
                } else {
                  toast(`名片：${cName}`, 'info');
                }
              },
            }, [
              el('div', { className: 'jh-u8-contact-top' }, [
                el('span', { className: 'jh-u8-contact-ico', text: '👤' }),
                el('div', {}, [
                  el('strong', { text: cName }),
                  el('div', { className: 'jh-u8-wx-preview', text: msg.contactSub || '点击发起会话' }),
                ]),
              ]),
              el('div', { className: 'jh-u8-contact-foot', text: `${gPack.channel}个人名片` }),
            ]),
          );
        } else {
          // OS 8.3 · P3.1/P4：短信/通知里的游戏取件码可一键复制（只读消息文本，不触发模型或短信）。
          const smsCode = !mine ? ((txt.match(/取件码\s*[:：]?\s*([A-Za-z0-9-]{3,})/) || [])[1] || '') : '';
          bubbleChildren.push(el('div', { text: txt }));
          if (smsCode) {
            bubbleChildren.push(
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                dataset: { smsCodeCopy: smsCode },
                text: `📋 复制取件码 ${smsCode}`,
                onClick: async (ev) => {
                  ev.stopPropagation();
                  try {
                    await navigator.clipboard.writeText(smsCode);
                    toast(`已复制取件码 ${smsCode}`, 'info');
                  } catch {
                    toast(`取件码：${smsCode}`, 'info');
                  }
                },
              }),
            );
          }
        }

        const summaryForQuote = kind === 'text' ? txt : formatLineForAi(msg);
        const popBar = el('div', { className: 'jh-u8-msg-pop' });
        popBar.hidden = true;
        const popBtn = (label, fn) => el('button', {
          type: 'button',
          className: 'jh-u8-msg-pop-btn',
          text: label,
          onClick: async (ev) => {
            ev.stopPropagation();
            closeOpenPop();
            await fn();
          },
        });
        popBar.append(
          popBtn('🔊 朗读', async () => {
            const r = await toggleSpeakText(
              `u8-msg-${activePeer.pKey}-${summaryForQuote.slice(0, 16)}`,
              summaryForQuote,
              { actorName: mine ? '' : activePeer.name, force: true },
            );
            if (!r?.ok && r?.error) toast(r.error, 'warning');
          }),
          popBtn('复制', async () => {
            try { await navigator.clipboard.writeText(summaryForQuote); toast('已复制消息', 'info'); }
            catch { toast('当前环境不支持剪贴板写入', 'info'); }
          }),
          popBtn('引用', () => {
            viewState.replyQuote = { author: mine ? '我' : activePeer.name, text: summaryForQuote.slice(0, 60) };
            syncQuoteBar();
            ta.focus();
          }),
          popBtn('带进正文', () => {
            const line = `（${mine ? '我' : activePeer.name}在${gPack.channel}里发了：“${summaryForQuote.slice(0, 80)}”）`;
            fillActiveComposer(line);
            toast('已填入酒馆输入框', 'info');
          }),
        );
        if (!opts.readOnly) {
          popBar.append(
            popBtn(mine ? '撤回' : '删除', async () => {
              const idx = thread.lines.indexOf(msg);
              if (idx >= 0) {
                thread.lines.splice(idx, 1);
                if (await saveChat(local)) {
                  rowEl.remove();
                  countBadge.textContent = `${thread.lines.length} 条`;
                  toast(mine ? '已撤回该条消息' : '已删除该条消息', 'info');
                }
              }
            }),
          );
        }

        const bubbleEl = el('div', {
          className: `jh-u8-bubble${extraClass}`,
          title: '点击展开复制/引用/撤回菜单',
          onClick: (ev) => {
            ev.stopPropagation();
            const willOpen = popBar.hidden;
            closeOpenPop();
            popBar.hidden = !willOpen;
            openPopEl = willOpen ? popBar : null;
          },
        }, bubbleChildren);

        const peerAvaNode = mine
          ? el('span', { className: 'jh-u8-msg-avatar is-init is-self', text: '我' })
          : renderAvatarNode(activePeer.avatarUrl, activePeer.name, 'jh-u8-msg-avatar');
        if (!mine) {
          peerAvaNode.title = `双击拍一拍「${activePeer.name}」`;
          peerAvaNode.style.cursor = 'pointer';
          peerAvaNode.addEventListener('dblclick', async (ev) => {
            ev.stopPropagation();
            const patMsg = { mine: true, kind: 'pat', text: `你拍了拍「${activePeer.name}」`, at: Date.now() };
            await sendLocalRichOnly(patMsg);
            toast(`你拍了拍「${activePeer.name}」`, 'info');
          });
        }
        const rowEl = el('div', { className: `jh-u8-msg-row ${mine ? 'is-mine' : 'is-peer'}` }, [
          peerAvaNode,
          el('div', { className: 'jh-u8-bubble-col' }, [bubbleEl, popBar]),
        ]);
        (opts.target || feed).appendChild(rowEl);
        return rowEl;
      };

      const received = messagesOf(activePeer);
      if (thread.lines.length === 0 && !received.length) {
        feed.appendChild(
          el('div', {
            className: 'jh-u8-room-empty',
            text: `与「${activePeer.name}」的${meta.channel}尚未开始。点下方「＋」可发语音、图片、位置、红包提案或名片，点击任意气泡可复制/引用/撤回。`,
          }),
        );
      } else {
        mountPhoneHistory(feed, received.length + thread.lines.length, (target, start, end) => {
          for (let i = start; i < end; i++) {
            if (i < received.length) {
              const m = received[i];
              pushBubble(Boolean(m.mine), (m.mine ? '' : '第 ' + m.floor + ' 楼 · ') + m.text, { readOnly: true, target });
            } else {
              pushBubble(thread.lines[i - received.length], '', { target });
            }
          }
        });
      }
      // 打开聊天室自动滚动到最新一条消息
      queueMicrotask(() => { feed.scrollTop = feed.scrollHeight; });

      const ta = el('textarea', {
        className: 'jh-phone-input jh-u8-wx-inp',
        rows: '1',
        placeholder: `发给 ${activePeer.name}…`,
        value: thread.draft || '',
      });
      const autoSizeTa = () => {
        ta.style.height = 'auto';
        if (ta.scrollHeight > 0) ta.style.height = `${Math.min(88, Math.max(38, ta.scrollHeight))}px`;
      };
      queueMicrotask(autoSizeTa);
      ta.addEventListener('input', () => {
        autoSizeTa();
        thread.draft = ta.value;
        draftDirty = true;
        if (draftTimer) clearTimeout(draftTimer);
        draftTimer = setTimeout(() => {
          draftTimer = 0;
          if (!draftDirty) return;
          draftDirty = false;
          void saveChat(local);
        }, 450);
      });
      ta.addEventListener('blur', () => {
        void flushDraft();
      });
      ta.addEventListener('keydown', (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
          ev.preventDefault();
          sendAiBtn.click();
        }
      });

      const burstBar = el('div', { className: 'jh-u8-burst-bar', dataset: { burstBar: '1' } });
      const syncBurstBar = () => {
        const cnt = Number(viewState.burstPending || 0);
        burstBar.hidden = cnt <= 0;
        burstBar.replaceChildren();
        if (cnt <= 0) return;
        burstBar.append(
          el('span', { className: 'jh-u8-burst-txt', text: `已连发 ${cnt} 条` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            dataset: { action: 'ask-burst-reply' },
            text: `✨ 等 ${activePeer.name} 回复`,
            onClick: () => void requestAiForPendingBurst(),
          }),
        );
      };
      syncBurstBar();

      const applyAiReplyResult = async (res) => {
        const bubbles = Array.isArray(res.bubbles) && res.bubbles.length ? res.bubbles : [res.text].filter(Boolean);
        const added = [];
        for (const bTxt of bubbles) {
          const rMsg = { mine: false, kind: 'text', text: bTxt, at: Date.now() };
          thread.lines.push(rMsg);
          added.push(rMsg);
        }
        if (res.retracted) {
          const rtMsg = { mine: false, kind: 'retracted', text: `${activePeer.name} 撤回了一条消息`, retractedHint: res.retracted, at: Date.now() };
          thread.lines.push(rtMsg);
          added.push(rtMsg);
        }
        if (res.remarkForUser) {
          (local.peerRemarks ??= {})[activePeer.pKey] = res.remarkForUser;
        }
        if (!await saveChat(local)) return false;
        for (const msgObj of added) {
          pushBubble(msgObj);
          feed.scrollTop = feed.scrollHeight;
        }
        countBadge.textContent = `${thread.lines.length} 条`;
        const ttsCfg = getTtsConfig();
        if (ttsCfg.enabled && ttsCfg.autoPlayVoiceMsg && bubbles[0]) {
          void speakText(bubbles.join(' '), { id: `u8-reply-${Date.now()}`, actorName: activePeer.name });
        }
        return true;
      };

      const requestProactivePeerCheckIn = async () => {
        cancelDraftTimer();
        closeOpenPop();
        sendAiBtn.disabled = ta.disabled = true;
        const typingRow = el('div', { className: 'jh-u8-msg-row is-peer jh-u8-typing-row' }, [
          renderAvatarNode(activePeer.avatarUrl, activePeer.name, 'jh-u8-msg-avatar'),
          el('div', { className: 'jh-u8-bubble jh-u8-typing-bubble', text: `${activePeer.name} 正在输入…` }),
        ]);
        feed.appendChild(typingRow);
        feed.scrollTop = feed.scrollHeight;
        try {
          const peerRel = (local.relations && local.relations[activePeer.name]) || activePeer.sourceLabel || '';
          const recentPlot = extractPublicPlotSnippet(uctx.messages, { maxChars: Infinity, generating: Boolean(uctx.generating) });
          const res = await api?.phone?.requestCardReply?.({
            name: activePeer.name,
            text: '[过了一会儿，你忽然想起对方，主动发一两条随口聊天的消息给对方]',
            history: thread.lines.map((l) => ({ mine: Boolean(l.mine), text: formatLineForAi(l) })),
            world: uctx.cardName,
            genre: uctx.genre,
            place: curPlace,
            relation: peerRel,
            recentPlot,
            living: true,
          });
          typingRow.remove();
          if (!res?.ok) {
            toast('对方暂时没发来消息（请检查酒馆模型连接）', 'warning');
            return false;
          }
          return await applyAiReplyResult(res);
        } finally {
          if (typingRow.parentNode) typingRow.remove();
          sendAiBtn.disabled = ta.disabled = false;
        }
      };

      const requestAiForPendingBurst = async () => {
        cancelDraftTimer();
        closeOpenPop();
        const cnt = Math.max(1, Number(viewState.burstPending || 1));
        const recentBurst = thread.lines.slice(-cnt).map((l) => formatLineForAi(l)).join(' || ');
        if (!recentBurst) return false;
        sendAiBtn.disabled = ta.disabled = true;
        const typingRow = el('div', { className: 'jh-u8-msg-row is-peer jh-u8-typing-row' }, [
          renderAvatarNode(activePeer.avatarUrl, activePeer.name, 'jh-u8-msg-avatar'),
          el('div', { className: 'jh-u8-bubble jh-u8-typing-bubble', text: `${activePeer.name} 正在输入…` }),
        ]);
        feed.appendChild(typingRow);
        feed.scrollTop = feed.scrollHeight;
        try {
          const peerRel = (local.relations && local.relations[activePeer.name]) || activePeer.sourceLabel || '';
          const recentPlot = extractPublicPlotSnippet(uctx.messages, { maxChars: Infinity, generating: Boolean(uctx.generating) });
          const res = await api?.phone?.requestCardReply?.({
            name: activePeer.name,
            text: recentBurst,
            history: thread.lines.slice(0, -cnt).map((l) => ({ mine: Boolean(l.mine), text: formatLineForAi(l) })),
            world: uctx.cardName,
            genre: uctx.genre,
            place: curPlace,
            relation: peerRel,
            recentPlot,
            living: true,
          });
          typingRow.remove();
          if (!res?.ok) {
            toast('未收到模型回复，刚发的消息已保留（可重试）', 'warning');
            return false;
          }
          viewState.burstPending = 0;
          syncBurstBar();
          return await applyAiReplyResult(res);
        } finally {
          if (typingRow.parentNode) typingRow.remove();
          sendAiBtn.disabled = ta.disabled = false;
        }
      };

      const sendRichOrTextAndAskAi = async (outMsg) => {
        cancelDraftTimer();
        closeOpenPop();
        outMsg.at = outMsg.at || Date.now();
        if (viewState.burstMode && outMsg.kind === 'text') {
          thread.lines.push(outMsg);
          thread.draft = '';
          viewState.replyQuote = null;
          syncQuoteBar();
          if (!await saveChat(local)) return false;
          ta.value = '';
          pushBubble(outMsg);
          viewState.burstPending = (Number(viewState.burstPending || 0)) + 1;
          syncBurstBar();
          countBadge.textContent = `${thread.lines.length} 条`;
          feed.scrollTop = feed.scrollHeight;
          return true;
        }
        sendAiBtn.disabled = ta.disabled = true;
        // 乐观上屏自己的消息 + 「对方正在输入…」状态行，消除干等卡顿感
        const optimisticRow = pushBubble(outMsg);
        const typingRow = el('div', { className: 'jh-u8-msg-row is-peer jh-u8-typing-row' }, [
          renderAvatarNode(activePeer.avatarUrl, activePeer.name, 'jh-u8-msg-avatar'),
          el('div', { className: 'jh-u8-bubble jh-u8-typing-bubble', text: `${activePeer.name} 正在输入…` }),
        ]);
        feed.appendChild(typingRow);
        feed.scrollTop = feed.scrollHeight;
        try {
          thread.draft = ta.value;
          if (!await saveChat(local)) {
            optimisticRow.remove();
            typingRow.remove();
            return false;
          }
          const peerRel = (local.relations && local.relations[activePeer.name]) || activePeer.sourceLabel || '';
          const recentPlot = extractPublicPlotSnippet(uctx.messages, { maxChars: Infinity, generating: Boolean(uctx.generating) });
          const res = await api?.phone?.requestCardReply?.({
            name: activePeer.name,
            text: formatLineForAi(outMsg),
            history: thread.lines.map((l) => ({ mine: Boolean(l.mine), text: formatLineForAi(l) })),
            world: uctx.cardName,
            genre: uctx.genre,
            place: curPlace,
            relation: peerRel,
            recentPlot,
            living: true,
          });
          typingRow.remove();
          if (!res?.ok) {
            optimisticRow.remove();
            toast('未收到模型回复，草稿已保留（可重试或切「连发」先上屏）', 'warning');
            return false;
          }
          thread.lines.push(outMsg);
          thread.draft = '';
          viewState.replyQuote = null;
          viewState.burstPending = 0;
          syncQuoteBar();
          syncBurstBar();
          ta.value = '';
          const saved = await applyAiReplyResult(res);
          if (!saved) {
            optimisticRow.remove();
            return false;
          }
          return true;
        } finally {
          if (typingRow.parentNode) typingRow.remove();
          sendAiBtn.disabled = ta.disabled = false;
        }
      };

      const sendLocalRichOnly = async (outMsg) => {
        thread.lines.push(outMsg);
        viewState.replyQuote = null;
        syncQuoteBar();
        if (!await saveChat(local)) return false;
        pushBubble(outMsg);
        countBadge.textContent = `${thread.lines.length} 条`;
        feed.scrollTop = feed.scrollHeight;
        return true;
      };

      const sendAiBtn = el('button', {
        type: 'button',
        className: 'jh-u8-wx-send-btn',
        text: '发送',
        title: '发送并请 AI 回复（Ctrl+Enter）',
        onClick: async () => {
          const txt = String(ta.value || '').trim();
          if (!txt) return;
          const outMsg = { mine: true, kind: 'text', text: txt, ...(viewState.replyQuote ? { quote: { ...viewState.replyQuote } } : {}) };
          await sendRichOrTextAndAskAi(outMsg);
        },
      });

      const previewBox = el('div', { className: 'jh-phone-card' });
      previewBox.hidden = true;
      const openStoryPreview = async () => {
        if (!ta.value.trim() || !await uctx.check()) return toast('请先在下方输入框写一句想带回正文的话', 'info');
        const draft = ta.value;
        const line = '（我通过' + uctx.deviceTitle + '向' + activePeer.name + '发消息：“' + draft.trim() + '”）';
        const action = stageAppendPreview(line);
        previewBox.hidden = false;
        previewBox.replaceChildren(
          el('small', { text: '只追加到酒馆输入框。发送后可能被剧情引用。' }),
          el('div', { text: action.value, style: 'white-space:pre-wrap;overflow-wrap:anywhere' }),
          el('div', { className: 'jh-gp-pills' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '确认追加',
              onClick: async () => {
                if (!await uctx.check()) return;
                if (draft !== ta.value || !action.apply()) return toast('输入有变化，请重新预览', 'warning');
                previewBox.replaceChildren(
                  el('small', { text: '已追加到酒馆输入框，尚未发送。' }),
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: '撤销追加',
                    onClick: async () => {
                      if (!await uctx.check()) return;
                      if (action.undo()) previewBox.hidden = true;
                      else toast('正文已变化，未覆盖你的修改', 'info');
                    },
                  }),
                );
              },
            }),
            el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '取消', onClick: () => { previewBox.hidden = true; } }),
          ]),
        );
      };

      const refs = [];
      if (uctx.enabled.includes('notes')) refs.push(...(local.notes || []).map((n) => ['手记', n.text]));
      if (uctx.enabled.includes('places')) refs.push(...(local.places || []).map((n) => ['地点', n]));
      if (uctx.enabled.includes('apps')) refs.push(...list('inventory').map((x) => ['物品', x.name]));

      // OS 8.3 · 富媒体「+」扩展面板（语音 / 图片 / 位置 / 红包提案 / 名片 / 剧情&引用）
      const plusSubBox = el('div', { className: 'jh-u8-plus-sub' });
      plusSubBox.hidden = true;
      const plusPanel = el('div', { className: 'jh-u8-plus-panel' });
      plusPanel.hidden = !viewState.showPlusPanel;

      const collapsePlusOnSuccess = (okSend) => {
        if (!okSend) return;
        plusSubBox.hidden = true;
        viewState.showPlusPanel = false;
        plusPanel.hidden = true;
        plusToggleBtn.classList.remove('is-active');
        plusToggleBtn.textContent = '＋';
      };

      const openRichSub = (mode) => {
        plusSubBox.hidden = false;
        plusSubBox.replaceChildren();
        if (mode === 'voice') {
          const vInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '输入语音内容（自动估算秒数，点击可转文字）…' });
          plusSubBox.append(
            vInp,
            el('div', { className: 'jh-gp-pills' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '发语音并请 AI 回复',
                onClick: async () => {
                  const t = vInp.value.trim();
                  if (!t) return toast('请先输入语音内容', 'warning');
                  const okSend = await sendRichOrTextAndAskAi({ mine: true, kind: 'voice', text: t, voiceSec: Math.max(2, Math.min(58, Math.ceil(t.length / 3))) });
                  collapsePlusOnSuccess(okSend);
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '仅发出',
                onClick: async () => {
                  const t = vInp.value.trim();
                  if (!t) return toast('请先输入语音内容', 'warning');
                  collapsePlusOnSuccess(await sendLocalRichOnly({ mine: true, kind: 'voice', text: t, voiceSec: Math.max(2, Math.min(58, Math.ceil(t.length / 3))) }));
                },
              }),
            ]),
          );
        } else if (mode === 'image') {
          const allPics = (uctx.portraits?.items || []).slice(0, 8);
          const capInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '图片附言或画面描述（选填）…' });
          const picRow = el('div', { className: 'jh-u8-plus-thumbs' }, allPics.map((p) =>
            el('button', {
              type: 'button',
              className: 'jh-u8-plus-thumb',
              onClick: async () => {
                const okSend = await sendRichOrTextAndAskAi({ mine: true, kind: 'image', imageUrl: p.url, text: capInp.value.trim() || p.label || '发来一张照片' });
                collapsePlusOnSuccess(okSend);
              },
            }, [el('img', { src: p.url, alt: p.label || '图' })]),
          ));
          plusSubBox.append(
            capInp,
            allPics.length ? picRow : el('small', { text: '当前卡未识别到可发立绘，可直接描述画面并点下方 AI 现画。' }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '🎨 AI 现画并发送',
              onClick: async () => {
                const desc = capInp.value.trim() || `${activePeer.name}在${curPlace || uctx.cardName}的随手拍`;
                const cfg = getPhoneImageGenConfig(uctx.viewKey);
                if (cfg?.mode === 'r2_only') return toast('当前生图模式为「仅用图库」，请先配置生图后端', 'info');
                toast('正在生成图片消息…', 'info');
                const res = await generatePhoneAppImage({
                  api,
                  scopeKey: uctx.viewKey,
                  appLabel: `${gPack.channel}发图`,
                  actorName: activePeer.name,
                  imagePrompt: `${gPack.artStyle}，${desc}`,
                  placeName: curPlace || uctx.cardName,
                  tierOverride: 'sfw',
                  usePresetDna: false,
                });
                const imgUrl = res?.data?.url || '';
                if (!res?.ok || !imgUrl) return toast(res?.error?.message || '生成失败，请检查生图配置', 'warning');
                collapsePlusOnSuccess(await sendRichOrTextAndAskAi({ mine: true, kind: 'image', imageUrl: imgUrl, text: desc }));
              },
            }),
          );
        } else if (mode === 'location') {
          const locInp = el('input', { type: 'text', className: 'jh-phone-input', value: curPlace || uctx.cardName, placeholder: '输入要发送的地点名称…' });
          plusSubBox.append(
            locInp,
            el('div', { className: 'jh-gp-pills' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '发送位置并请 AI 回复',
                onClick: async () => {
                  const loc = locInp.value.trim() || curPlace || uctx.cardName;
                  collapsePlusOnSuccess(await sendRichOrTextAndAskAi({ mine: true, kind: 'location', location: loc, text: loc }));
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '🗺️ 去地图选点分享',
                onClick: async () => {
                  await flushDraft();
                  viewState.returnToChatPeerKey = activePeer.pKey;
                  viewState.returnToChatPeerName = activePeer.name;
                  onSwitchApp('u8_places');
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '仅发出',
                onClick: async () => {
                  const loc = locInp.value.trim() || curPlace || uctx.cardName;
                  collapsePlusOnSuccess(await sendLocalRichOnly({ mine: true, kind: 'location', location: loc, text: loc }));
                },
              }),
            ]),
          );
        } else if (mode === 'redpacket') {
          const amtInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '金额（如 200 元 / 10 两纹银，仅作剧情提案）…' });
          const noteInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '祝福语或备注（默认：大吉大利）…' });
          plusSubBox.append(
            amtInp,
            noteInp,
            el('small', { text: '诚实说明：红包/转账卡片仅作为剧情提案，不会篡改原卡余额。' }),
            el('div', { className: 'jh-gp-pills' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '发红包提案并请 AI 回复',
                onClick: async () => {
                  const amt = amtInp.value.trim() || '一点心意';
                  const nt = noteInp.value.trim() || '大吉大利';
                  collapsePlusOnSuccess(await sendRichOrTextAndAskAi({ mine: true, kind: 'redpacket', amount: amt, note: nt, text: `${nt}（${amt}）` }));
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '仅发出',
                onClick: async () => {
                  const amt = amtInp.value.trim() || '一点心意';
                  const nt = noteInp.value.trim() || '大吉大利';
                  collapsePlusOnSuccess(await sendLocalRichOnly({ mine: true, kind: 'redpacket', amount: amt, note: nt, text: `${nt}（${amt}）` }));
                },
              }),
            ]),
          );
        } else if (mode === 'contact') {
          const others = people.filter((p) => p.pKey !== activePeer.pKey).slice(0, 10);
          if (!others.length) {
            plusSubBox.append(el('small', { text: '暂无其他联系人可推荐。' }));
          } else {
            plusSubBox.append(
              el('div', { className: 'jh-gp-pills' }, others.map((p) =>
                el('button', {
                  type: 'button',
                  className: 'jh-gp-pill',
                  text: `👤 ${p.name}`,
                  onClick: async () => {
                    collapsePlusOnSuccess(await sendRichOrTextAndAskAi({ mine: true, kind: 'contact', contactName: p.name, contactSub: p.sourceLabel || '本档联系人', text: p.name }));
                  },
                }),
              )),
            );
          }
        } else if (mode === 'story') {
          const picker = refs.length
            ? el('select', { className: 'jh-phone-input' }, [
                el('option', { text: '引用手记/地点/物品到草稿（不发送）' }),
                ...refs.slice(0, 40).map(([kind, text]) => el('option', { text: `${kind} · ${String(text).slice(0, 36)}` })),
              ])
            : null;
          if (picker) {
            picker.onchange = () => {
              const item = refs[picker.selectedIndex - 1];
              if (!item) return;
              ta.value += (ta.value ? '\n' : '') + item[1];
              picker.selectedIndex = 0;
              ta.dispatchEvent(new Event('input'));
            };
          }
          plusSubBox.append(
            picker,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '📝 预览带回酒馆正文（0 耗模型）',
              onClick: openStoryPreview,
            }),
            el('small', { text: (activePeer.sourceLabel === '手动添加' ? '手动联系人，未经原卡核实。' : '') + '请求 AI 时发送姓名、当前输入、世界/地点与最近八条私聊。' }),
          );
        }
      };

      const launchUniversalCall = (callMode) => {
        collapsePlusOnSuccess(true);
        const host = body.closest?.('.jh-phone-frame') || body.closest?.('.jh-phone-shell') || document.body;
        const peerRel = (local.relations && local.relations[activePeer.name]) || activePeer.sourceLabel || '';
        const recentPlot = extractPublicPlotSnippet(uctx.messages, { maxChars: Infinity, generating: Boolean(uctx.generating) });
        openPhoneCallModal(host, {
          api,
          actorName: activePeer.name,
          displayName: activePeer.name,
          mode: callMode,
          avatarUrl: activePeer.avatarUrl || '',
          placeName: curPlace || uctx.cardName,
          onToast: toast,
          generateReply: async (payload = {}) => {
            const res = await api?.phone?.requestCardReply?.({
              name: activePeer.name,
              text: payload.userComment || payload.playerSaid || '接通了电话',
              history: thread.lines.map((l) => ({ mine: Boolean(l.mine), text: formatLineForAi(l) })),
              world: uctx.cardName,
              genre: uctx.genre,
              place: curPlace,
              relation: peerRel,
              recentPlot,
            });
            return res?.ok
              ? { ok: true, data: { reply: res.text } }
              : { ok: false, error: { message: res?.error?.message || res?.error || '模型未回复' } };
          },
          onSaveToChat: async (summaryText) => {
            if (!summaryText) return;
            await sendLocalRichOnly({ mine: false, kind: 'text', text: summaryText });
          },
          onSendToStory: (storyText) => {
            if (!storyText) return;
            fillActiveComposer(storyText, { append: true, focus: true, onToast: toast });
          },
        });
      };

      const plusTiles = [
        ['voice', '🎙️', '语音'],
        ['image', '🖼️', '图片'],
        ['call_voice', '📞', '语音通话'],
        ['call_video', '📹', '视频通话'],
        ['location', '📍', '位置'],
        ['redpacket', '🧧', '红包'],
        ['contact', '👤', '名片'],
        ['story', '📝', '剧情'],
        ['peek', '📱', '偷看手机'],
        ['pat', '👆', '拍一拍'],
        ['proactive', '📩', '等TA找我'],
        ['remark', '🏷️', '秘密备注'],
      ];
      const isStorySyncNow = local.phoneSyncMode === 'story_sync';
      const plusBurstBtn = el('button', {
        type: 'button',
        className: `jh-gp-pill${viewState.burstMode ? ' is-active' : ''}`,
        dataset: { action: 'toggle-burst' },
        text: viewState.burstMode ? '⚡ 连发模式：开' : '⚡ 连发模式：关',
        title: '开启后可连续发多句短消息，再统一让对方回复',
        onClick: () => {
          viewState.burstMode = !viewState.burstMode;
          plusBurstBtn.classList.toggle('is-active', Boolean(viewState.burstMode));
          plusBurstBtn.textContent = viewState.burstMode ? '⚡ 连发模式：开' : '⚡ 连发模式：关';
          toast(viewState.burstMode ? '已切到「连发模式」：可连发多句再统一等回复' : '已切回「秒回模式」', 'info');
        },
      });
      const plusSyncBtn = el('button', {
        type: 'button',
        className: `jh-gp-pill${isStorySyncNow ? ' is-active' : ''}`,
        dataset: { phoneSyncBtn: '1' },
        text: isStorySyncNow ? '🔗 剧情同步：开' : '🫧 独立番外',
        title: '开启剧情同步后，下一轮主线正文将自然知晓手机近期聊天',
        onClick: async () => {
          const nextOn = local.phoneSyncMode !== 'story_sync';
          local.phoneSyncMode = nextOn ? 'story_sync' : 'standalone';
          if (await saveChat(local)) {
            plusSyncBtn.classList.toggle('is-active', nextOn);
            plusSyncBtn.textContent = nextOn ? '🔗 剧情同步：开' : '🫧 独立番外';
            toast(nextOn ? '已开启剧情同步：下一轮正文将自然知晓手机聊天' : '已切回独立番外模式', 'info');
          }
        },
      });
      plusPanel.append(
        el('div', { className: 'jh-u8-plus-grid' }, plusTiles.map(([mode, ico, lbl]) =>
          el('button', {
            type: 'button',
            className: 'jh-u8-plus-tile',
            dataset: { plusMode: mode },
            onClick: async () => {
              if (mode === 'call_voice') return launchUniversalCall('voice');
              if (mode === 'call_video') return launchUniversalCall('video');
              if (mode === 'peek') {
                await flushDraft();
                collapsePlusOnSuccess(true);
                onSwitchApp('u8_peek', { actorName: activePeer.name });
                return;
              }
              if (mode === 'pat') {
                collapsePlusOnSuccess(true);
                await sendLocalRichOnly({ mine: true, kind: 'pat', text: `你拍了拍「${activePeer.name}」`, at: Date.now() });
                toast(`你拍了拍「${activePeer.name}」`, 'info');
                return;
              }
              if (mode === 'proactive') {
                collapsePlusOnSuccess(true);
                await requestProactivePeerCheckIn();
                return;
              }
              if (mode === 'remark') {
                collapsePlusOnSuccess(true);
                viewState.showPeerSheet = true;
                peerSheet.hidden = false;
                buildPeerSheet();
                return;
              }
              openRichSub(mode);
            },
          }, [
            el('span', { className: 'jh-u8-plus-ico', text: ico }),
            el('span', { className: 'jh-u8-plus-lbl', text: lbl }),
          ]),
        )),
        el('div', { className: 'jh-u8-plus-modes' }, [plusBurstBtn, plusSyncBtn]),
        plusSubBox,
      );

      const plusToggleBtn = el('button', {
        type: 'button',
        className: `jh-u8-wx-round-btn jh-u8-plus-toggle${viewState.showPlusPanel ? ' is-active' : ''}`,
        dataset: { action: 'toggle-plus' },
        title: '展开/收起富媒体面板',
        text: viewState.showPlusPanel ? '×' : '＋',
        onClick: () => {
          viewState.showPlusPanel = !viewState.showPlusPanel;
          plusPanel.hidden = !viewState.showPlusPanel;
          plusToggleBtn.classList.toggle('is-active', viewState.showPlusPanel);
          plusToggleBtn.textContent = viewState.showPlusPanel ? '×' : '＋';
          if (!viewState.showPlusPanel) plusSubBox.hidden = true;
        },
      });

      const voiceQuickBtn = el('button', {
        type: 'button',
        className: 'jh-u8-wx-round-btn',
        title: '发送语音消息',
        text: '🎙️',
        onClick: () => {
          viewState.showPlusPanel = true;
          plusPanel.hidden = false;
          plusToggleBtn.classList.add('is-active');
          plusToggleBtn.textContent = '×';
          openRichSub('voice');
        },
      });

      const EMOJI_STICKERS = [
        '😊', '🥺', '🙄', '😂', '❤️', '😤', '🫂', '✨',
        '(｡•́︿•̀｡)', '(｀・ω・´)', '(˶‾᷄ ⁻̫ ‾᷅˵)', '？',
      ];
      const emojiTray = el('div', { className: 'jh-u8-emoji-tray', dataset: { emojiTray: '1' } }, EMOJI_STICKERS.map((sym) =>
        el('button', {
          type: 'button',
          className: 'jh-u8-emoji-chip',
          text: sym,
          onClick: () => {
            ta.value = `${ta.value}${sym}`;
            ta.dispatchEvent(new Event('input'));
            ta.focus();
          },
        }),
      ));
      emojiTray.hidden = !viewState.showEmojiTray;

      const emojiToggleBtn = el('button', {
        type: 'button',
        className: `jh-u8-wx-round-btn${viewState.showEmojiTray ? ' is-active' : ''}`,
        dataset: { action: 'toggle-emoji' },
        title: '表情与颜文字',
        text: '😊',
        onClick: () => {
          viewState.showEmojiTray = !viewState.showEmojiTray;
          emojiTray.hidden = !viewState.showEmojiTray;
          emojiToggleBtn.classList.toggle('is-active', Boolean(viewState.showEmojiTray));
          if (viewState.showEmojiTray && viewState.showPlusPanel) {
            viewState.showPlusPanel = false;
            plusPanel.hidden = true;
            plusToggleBtn.classList.remove('is-active');
            plusToggleBtn.textContent = '＋';
          }
        },
      });

      const peerMenuBtn = el('button', {
        type: 'button',
        className: 'jh-os83-head-btn',
        'aria-label': '联系人备注与聊天信息',
        dataset: { action: 'toggle-peer-sheet' },
        text: '···',
        onClick: () => {
          viewState.showPeerSheet = !viewState.showPeerSheet;
          peerSheet.hidden = !viewState.showPeerSheet;
          if (viewState.showPeerSheet) buildPeerSheet();
        },
      });

      room.append(
        feed,
        el('div', { className: 'jh-u8-composer jh-u8-wx-composer' }, [
          burstBar,
          quoteBar,
          emojiTray,
          el('div', { className: 'jh-u8-wx-dock' }, [voiceQuickBtn, ta, emojiToggleBtn, plusToggleBtn, sendAiBtn]),
          plusPanel,
          previewBox,
        ]),
      );
      body.appendChild(room);
      return {
        title: activePeer.name,
        subtitle: peerRemark ? `备注：${peerRemark}` : '',
        headerAvatar: { url: activePeer.avatarUrl || '', name: activePeer.name },
        onBack: async () => {
          await flushDraft();
          viewState.replyQuote = null;
          viewState.showPlusPanel = false;
          viewState.showPeerSheet = false;
          viewState.activePeerKey = '';
          rerender();
        },
        headerRight: [peerMenuBtn],
        node: body,
        genre: uctx.genre,
      };
    }

    // 会话列表一级页
    const addContactBtn = el('button', {
      type: 'button',
      className: 'jh-os83-head-btn',
      text: viewState.showAddContact ? '收起' : '＋',
      'aria-label': '添加联系人',
      onClick: () => {
        viewState.showAddContact = !viewState.showAddContact;
        rerender();
      },
    });

    if (viewState.showAddContact) {
      const addInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '输入要新增的本档联系人姓名…' });
      body.append(el('small',{text:'只添加本档联系人，不代表原卡好友。AI 回复只使用姓名与这段聊天。'}));
      for (const name of [...suggestions].filter(n=>typeof n==='string' && !seen.has(n)).slice(0,8)) {
        body.append(el('button',{type:'button',className:'jh-gp-pill',text:name,onClick:()=>{addInp.value=name;}}));
      }
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-gp-pills' }, [
            addInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '添加并进入',
              onClick: async () => {
                const nm = addInp.value.trim().slice(0, 20);
                if (!nm) return;
                local.customContacts = [...new Set([...(local.customContacts || []), nm])];
                if (!await saveChat(local)) return;
                viewState.showAddContact = false;
                viewState.activePeerKey = JSON.stringify({ key: `custom:${nm}`, name: nm });
                rerender();
              },
            }),
          ]),
        ]),
      );
    }

    const listEl = el('div', { className: 'jh-u8-wx-list' });
    const drawList = () => {
      listEl.textContent = '';
      const q = String(viewState.chatQuery || '').trim().toLowerCase();
      const filteredPeople = q
        ? people.filter((p) => p.name.toLowerCase().includes(q) || p.sourceLabel.toLowerCase().includes(q))
        : people;
      if (filteredPeople.length === 0) {
        listEl.appendChild(el('div', {
          className: 'jh-phone-card',
          text: q
            ? `没有找到包含「${viewState.chatQuery.trim()}」的联系人。`
            : '当前还没有好友会话，点右上角「＋ 添加」或下方「通讯录」把卡内人物加进来即可开聊！',
        }));
        return;
      }
      for (const p of filteredPeople) {
        const thread = local.threads?.[p.pKey] && ensurePhoneThread(local, p.pKey);
        const lastLine = thread?.lines?.at(-1) || messagesOf(p).at(-1);
        const preview = thread?.draft
          ? `[草稿] ${thread.draft}`
          : lastLine
            ? `${lastLine.mine ? '我：' : ''}${lastLine.text}`
            : `点击与 ${p.name} 发起${meta.channel}`;
        const count = thread?.lines?.length || 0;
        listEl.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'jh-u8-wx-row',
              dataset: { u8Peer: p.name },
              onClick: () => {
                viewState.activePeerKey = p.pKey;
                rerender();
              },
            },
            [
              renderAvatarNode(p.avatarUrl, p.name, 'jh-u8-wx-avatar'),
              el('div', { className: 'jh-u8-wx-meta' }, [
                el('div', { className: 'jh-u8-wx-top' }, [
                  el('span', { className: 'jh-u8-wx-name', text: p.name }),
                  el('span', { className: 'jh-u8-wx-tag', text: count > 0 ? `${p.sourceLabel} · ${count}` : p.sourceLabel }),
                ]),
                el('div', { className: 'jh-u8-wx-preview', text: preview }),
              ]),
            ],
          ),
        );
      }
    };

    if (people.length >= 5) {
      const searchInp = el('input', {
        type: 'search',
        className: 'jh-phone-input',
        placeholder: `搜索 ${people.length} 位联系人…`,
        value: viewState.chatQuery || '',
      });
      // 仅局部刷新联系人列表，绝不整页 rerender，避免中文输入法丢焦断字
      searchInp.addEventListener('input', () => {
        viewState.chatQuery = searchInp.value;
        drawList();
      });
      body.appendChild(searchInp);
    }

    drawList();
    body.appendChild(listEl);

    const archive=el('details',{className:'jh-phone-card'});
    archive.append(el('summary',{text:'正文来信 · '+incoming.length+' 条（最近 100 楼）'}));
    for(const m of incoming.slice().reverse()){
      const item=el('div',{className:'jh-phone-card'},[
        el('small',{text:m.sender+' · 第 '+m.floor+' 楼'}),el('div',{text:m.text})]);
      const peers=people.filter(p=>p.name===m.sender);
      if(peers.length===1)item.append(el('button',{type:'button',className:'jh-btn',text:'写回复',onClick:()=>{
        viewState.activePeerKey=peers[0].pKey;rerender();
      }}));
      item.append(el('button',{type:'button',className:'jh-btn',text:'查看原楼',onClick:()=>{
        const node=document.querySelector('#chat .mes[mesid="'+(m.floor-1)+'"]');
        if(!node)return toast('此楼暂未加载，请向上查看','info');
        node.scrollIntoView({block:'center'});
        toast('已定位到第 '+m.floor+' 楼，收起设备即可查看','info');
      }}));
      item.append(el('button',{type:'button',className:'jh-btn',text:'仅本档隐藏',onClick:async()=>{
        local.hiddenLetters=[...new Set([...hidden,m.id])];
        if(await saveChat(local))rerender();
      }}));
      archive.append(item);
    }
    if(hidden.length)archive.append(el('button',{type:'button',className:'jh-btn',text:'恢复本档隐藏的来信',onClick:async()=>{
      local.hiddenLetters=[];
      if(await saveChat(local))rerender();
    }}));
    if (incoming.length > 0 || hidden.length > 0) body.prepend(archive);
    else body.appendChild(archive);
    body.appendChild(makeWeChatTabBar('chat'));
    return { title: `${meta.channel}${people.length ? ` (${people.length})` : ''}`, headerRight: [addContactBtn], node: body, genre: uctx.genre };
  }

  if (appId === 'u8_feed') {
    const feedTitle = meta.feedTitle || '见闻动态';
    const posts = Array.isArray(local.feedPosts) ? local.feedPosts : (local.feedPosts = []);
    const art = Object.hasOwn(skins, uctx.genre) ? uctx.genre : 'neutral';

    const feedCamBtn = el('button', {
      type: 'button',
      className: 'jh-os83-head-btn',
      'aria-label': '发动态或刷新朋友圈',
      text: viewState.showFeedComposer ? '收起' : '📷',
      onClick: () => {
        viewState.showFeedComposer = !viewState.showFeedComposer;
        rerender();
      },
    });

    const hero = el('div', { className: 'jh-u8-moments-hero' }, [
      el('img', {
        src: resolvePluginAssetUrl(`universal_maps/${art}.webp`),
        alt: '',
        className: 'jh-u8-moments-cover',
        onError: (e) => e.currentTarget.remove(),
      }),
      el('div', { className: 'jh-u8-moments-overlay' }, [
        el('div', { className: 'jh-u8-moments-owner' }, [
          el('div', { className: 'jh-u8-wx-meta' }, [
            el('div', { className: 'jh-phone-hero-title', text: feedTitle }),
            el('div', { className: 'jh-u8-wx-preview', text: `${uctx.cardName} · ${posts.length} 条动态` }),
          ]),
          renderAvatarNode(uctx.coverUrl, uctx.cardName, 'jh-u8-wx-avatar'),
        ]),
      ]),
    ]);
    body.appendChild(hero);

    const postTa = el('textarea', { className: 'jh-phone-input', rows: '2', placeholder: `记录此刻想发到${feedTitle}的话…` });
    const topic = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '选填：想刷的话题（留空则随此刻日常生成）' });


    const refreshAiBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-sm jh-btn-primary',
      text: `✨ 刷新${feedTitle}`,
      onClick: async () => {
        refreshAiBtn.disabled = true;
        refreshAiBtn.textContent = '刷新中…';
        try {
          if (!await uctx.check()) return;
          const res = await api?.phone?.requestPublicPost?.({ channel: feedTitle, topic: topic.value, cardName: uctx.cardName, genre: uctx.genre, place: sel.place?.[0]?.value || uctx.cardName });
          if (!res?.ok || !String(res.text || '').trim()) {
            toast('未收到模型动态，未填充假台词', 'warning');
            return;
          }
          posts.unshift({
            id: `fp_${Date.now()}`,
            author: uctx.cardName || '好友动态',
            text: String(res.text).trim(),
            time: sel.time?.[0]?.value || '刚刚',
            likes: 0,
            liked: false,
            comments: [],
          });
          if (!await saveChat(local)) return;
          viewState.showFeedComposer = false;
          rerender();
        } finally {
          refreshAiBtn.disabled = false;
          refreshAiBtn.textContent = `✨ 刷新${feedTitle}`;
        }
      },
    });

    if (viewState.showFeedComposer || posts.length === 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-u8-composer' }, [
          el('div', { className: 'jh-u8-inline-add' }, [topic, refreshAiBtn]),
          postTa,
          el('div', { className: 'jh-gp-pills' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm',
              text: '发一条动态',
              onClick: async () => {
                const txt = String(postTa.value || '').trim();
                if (!txt) return;
                posts.unshift({
                  id: `fp_${Date.now()}`,
                  author: '我',
                  text: txt.slice(0, 400),
                  time: sel.time?.[0]?.value || '刚刚',
                  likes: 0,
                  liked: false,
                  comments: [],
                });
                if (!await saveChat(local)) return;
                postTa.value = '';
                viewState.showFeedComposer = false;
                rerender();
              },
            }),
          ]),
        ]),
      );
    }

    if (posts.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-card', text: `「${feedTitle}」暂时安静，点右上角 📷 发一条或刷新最新动态。` }));
    } else {
      for (const [idx, post] of posts.entries()) {
        const cInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '写一句评论…' });
        const postAvatar = post.author === '我' ? '' : (post.author === uctx.cardName ? uctx.coverUrl : '');
        const commentRows = Array.isArray(post.comments) ? post.comments : [];
        const isCommentOpen = viewState.feedCommentId === post.id;
        const isMenuOpen = viewState.feedMenuId === post.id;
        body.appendChild(
          el('div', { className: 'jh-u8-post-card' }, [
            renderAvatarNode(postAvatar, post.author, 'jh-u8-msg-avatar'),
            el('div', { className: 'jh-u8-post-main' }, [
              el('div', { className: 'jh-u8-wx-top' }, [
                el('span', { className: 'jh-u8-post-author', text: post.author }),
                el('span', { className: 'jh-u8-wx-preview', text: post.time || '刚刚' }),
              ]),
              el('div', { className: 'jh-u8-post-body', text: post.text }),
              post.imageUrl
                ? el('img', {
                    src: post.imageUrl,
                    alt: `${post.author}配图`,
                    className: 'jh-wb-photo',
                    onClick: () => openImageLightbox(post.imageUrl, `${post.author}的朋友圈配图`),
                  })
                : null,
              el('div', { className: 'jh-wb-footer-bar jh-feed-footer-bar', dataset: { feedCleanFooter: '1' } }, [
                el('button', {
                  type: 'button',
                  className: `jh-wb-act${post.liked ? ' is-active' : ''}`,
                  text: `${post.liked ? '❤️' : '🤍'} ${post.likes || 0}`,
                  onClick: async () => {
                    post.liked = !post.liked;
                    post.likes = Math.max(0, (post.likes || 0) + (post.liked ? 1 : -1));
                    if (!await saveChat(local)) return;
                    rerender();
                  },
                }),
                el('button', {
                  type: 'button',
                  className: `jh-wb-act${isCommentOpen ? ' is-active' : ''}`,
                  text: `💬 评论${commentRows.length ? ` ${commentRows.length}` : ''}`,
                  onClick: () => {
                    viewState.feedCommentId = isCommentOpen ? '' : post.id;
                    rerender();
                  },
                }),
                el('button', {
                  type: 'button',
                  className: `jh-wb-act is-more${isMenuOpen ? ' is-active' : ''}`,
                  text: '···',
                  'aria-label': '更多动态操作',
                  onClick: () => {
                    viewState.feedMenuId = isMenuOpen ? '' : post.id;
                    rerender();
                  },
                }),
              ]),
              isMenuOpen
                ? el('div', { className: 'jh-wb-more-sheet' }, [
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '💬 带入剧情',
                      onClick: async () => {
                        viewState.feedMenuId = '';
                        if (!await uctx.check()) return;
                        fillActiveComposer(`（我刷到${post.author}在${feedTitle}发的动态：“${post.text.slice(0, 60)}”，顺口聊起这件事。）`, {
                          append: true,
                          focus: true,
                          onToast: toast,
                          toastMsg: '已将这条动态带入主输入框',
                        });
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '🎨 现画配图',
                      onClick: async (e) => {
                        const cfg = getPhoneImageGenConfig(uctx.viewKey);
                        if (cfg?.mode === 'r2_only') return toast('当前手机生图模式为「仅用图库」，请先开启生图后端', 'info');
                        e.currentTarget.disabled = true;
                        e.currentTarget.textContent = '绘图中…';
                        try {
                          const res = await generatePhoneAppImage({
                            api,
                            scopeKey: uctx.viewKey,
                            appLabel: '朋友圈配图',
                            actorName: post.author,
                            imagePrompt: `${post.author}的朋友圈实拍生活照：${post.text}`,
                            placeName: sel.place?.[0]?.value || uctx.cardName,
                            tierOverride: 'sfw',
                            usePresetDna: false,
                          });
                          const imgUrl = res?.data?.url || '';
                          if (res?.ok && imgUrl) { post.imageUrl = imgUrl; await saveChat(local); toast('朋友圈配图已生成', 'info'); viewState.feedMenuId = ''; rerender(); }
                          else toast(res?.error?.message || '生成失败，请检查生图渠道配置', 'warning');
                        } finally {
                          e.currentTarget.disabled = false;
                          e.currentTarget.textContent = '🎨 现画配图';
                        }
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '删除',
                      onClick: async () => {
                        posts.splice(idx, 1);
                        viewState.feedMenuId = '';
                        if (!await saveChat(local)) return;
                        rerender();
                      },
                    }),
                  ])
                : null,
              commentRows.length > 0
                ? el('div', { className: 'jh-u8-post-comments' }, commentRows.map((cm) =>
                    el('div', {}, [
                      el('strong', { className: 'jh-u8-post-author', text: `${cm.author}：` }),
                      el('span', { text: cm.text }),
                    ]),
                  ))
                : null,
              isCommentOpen
                ? el('div', { className: 'jh-u8-inline-add' }, [
                    cInp,
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill is-active',
                      text: '发送',
                      onClick: async () => {
                        const ct = cInp.value.trim();
                        if (!ct) return;
                        (post.comments ??= []).push({ author: '我', text: ct.slice(0, 120) });
                        if (!await saveChat(local)) return;
                        rerender();
                      },
                    }),
                  ])
                : null,
            ]),
          ]),
        );
      }
    }
    body.appendChild(makeWeChatTabBar('moments'));
    return { title: feedTitle, headerRight: [feedCamBtn], node: body, genre: uctx.genre };
  }

  if (appId === 'u8_bag') {
    const bagTitle = meta.bagTitle || '行囊与委托';
    const quote=api?.extensions?.v1?.currentOffer?.();
    if(quote){
      const log=(local.orderResults??={});
      const key=JSON.stringify([quote.id]);
      const entry=log[key];
      const settled=['paid','rejected'].includes(entry?.status);
      const panel=el('div',{className:'jh-phone-card'},[
        el('strong',{text:quote.title+' · '+(quote.minor/100).toFixed(2)+' '+quote.unit}),
        el('div',{text:'收款方 '+quote.payee+' · 原卡订单 '+quote.id}),
        el('small',{text:entry?.status==='paid'?'原卡已确认支付':settled?'原卡已拒绝':entry?'待原卡核对，勿重复支付':'仅由原卡结算'})]);
      const same=!entry || entry.quote===JSON.stringify(quote);
      if(!same)panel.replaceChildren(el('small',{text:'订单内容变化，请核对原卡'}));
      if(!settled && same)panel.append(el('button',{type:'button',className:'jh-btn',text:entry?'查询原卡回执':'确认交给原卡付款',
        onClick:async e=>{
          const btn=e.currentTarget;
          if(btn.disabled||!e.isTrusted)return;
          btn.disabled=true;
          log[key]={status:'pending',quote:JSON.stringify(quote)};
          if(!await saveChat(local))return;
          try {
            const result=await api.extensions.v1.resolveOffer(quote,entry?'lookup':'submit',e);
            if(result){log[key].status=result.status;if(!await saveChat(local))return;}
          } catch {toast('回执待核对，不会重复付款','warning');}
          if(await uctx.check())rerender();
        }}));
      body.append(panel);
    }
    const cardQuests = sel.quests || [];
    const cardItems = sel.inventory || [];
    const userQuests = Array.isArray(local.userQuests) ? local.userQuests : (local.userQuests = []);
    const userItems = Array.isArray(local.userItems) ? local.userItems : (local.userItems = []);
    // OS 8.3 · P5：商城 u8_shop「收入本档背包」写入 local.play.bag；此处同源展示，避免买完找不到。
    const shopBag = Array.isArray(local.play?.bag) ? local.play.bag : [];
    const activeTab = viewState.bagTab === 'items' ? 'items' : 'quests';

    body.appendChild(
      el('div', { className: 'jh-u8-seg-bar' }, [
        el('button', {
          type: 'button',
          className: `jh-u8-seg-btn${activeTab === 'quests' ? ' is-active' : ''}`,
          text: `目标委托 (${cardQuests.length + userQuests.length})`,
          onClick: () => {
            viewState.bagTab = 'quests';
            rerender();
          },
        }),
        el('button', {
          type: 'button',
          className: `jh-u8-seg-btn${activeTab === 'items' ? ' is-active' : ''}`,
          text: `随身行囊 (${cardItems.length + userItems.length + shopBag.length})`,
          onClick: () => {
            viewState.bagTab = 'items';
            rerender();
          },
        }),
      ]),
    );

    if (activeTab === 'quests') {
      const qInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '新增一条本档目标或委托…' });
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-gp-pills' }, [
            qInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '记目标',
              onClick: async () => {
                const v = qInp.value.trim();
                if (!v) return;
                userQuests.unshift({ text: v.slice(0, 80), done: false });
                if (!await saveChat(local)) return;
                rerender();
              },
            }),
          ]),
        ]),
      );

      if (cardQuests.length === 0 && userQuests.length === 0) {
        body.appendChild(el('div', { className: 'jh-phone-card', text: '当前没有记录中的目标或委托，可在上方记下你的下一步计划。' }));
      }

      for (const q of cardQuests) {
        body.appendChild(
          el('div', { className: 'jh-u8-quest-card' }, [
            el('div', { className: 'jh-u8-wx-meta' }, [
              el('span', { className: 'jh-u8-wx-tag', text: '卡内同步' }),
              el('div', { className: 'jh-u8-wx-name', text: `${q.label}：${q.value}` }),
            ]),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              text: '推进',
              onClick: async () => (await uctx.check()) && fillActiveComposer(`（我决定先处理眼下的目标：${q.value}。）`, { append: true, focus: true, onToast: toast }),
            }),
          ]),
        );
      }

      for (const [idx, q] of userQuests.entries()) {
        body.appendChild(
          el('div', { className: `jh-u8-quest-card${q.done ? ' is-done' : ''}` }, [
            el('div', { className: 'jh-u8-wx-meta' }, [
              el('div', { className: 'jh-u8-wx-name', text: `${q.done ? '✓ ' : '○ '}${q.text}` }),
              el('div', { className: 'jh-u8-wx-preview', text: q.done ? '已完成' : '本档自记目标' }),
            ]),
            el('div', { className: 'jh-gp-pills' }, [
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: q.done ? '重开' : '完成',
                onClick: async () => { q.done = !q.done; if (!await saveChat(local)) return; rerender(); },
              }),
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: '删除',
                onClick: async () => { userQuests.splice(idx, 1); if (!await saveChat(local)) return; rerender(); },
              }),
            ]),
          ]),
        );
      }
    } else {
      const iInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '记录随身物品或线索道具…' });
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-gp-pills' }, [
            iInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '收进行囊',
              onClick: async () => {
                const v = iInp.value.trim();
                if (!v) return;
                userItems.unshift(v.slice(0, 40));
                if (!await saveChat(local)) return;
                rerender();
              },
            }),
          ]),
        ]),
      );

      if (cardItems.length > 0) {
        body.appendChild(
          el('div', { className: 'jh-phone-card' }, [
            el('div', { className: 'jh-phone-section-title', text: '卡内同步装备 / 物品' }),
            ...cardItems.map((it) =>
              el('div', { className: 'jh-u8-bag-item' }, [
                el('span', { text: `${it.label}：${it.value}` }),
                el('div', { className: 'jh-gp-pills' }, [
                  el('button', {
                    type: 'button',
                    className: 'jh-gp-pill is-active',
                    text: '🎯 使用',
                    onClick: async () => {
                      if (!await uctx.check()) return;
                      fillActiveComposer(`（我拿出随身携带的「${it.label}：${it.value}」。）`, { append: true, focus: true, onToast: toast });
                    },
                  }),
                  el('span', { className: 'jh-u8-wx-tag', text: '同步' }),
                ]),
              ]),
            ),
          ]),
        );
      }

      const sendGiftToWeChat = async (itemName) => {
        const peerName = uctx.cardName || '对方';
        const text = `【赠礼】我从行囊里拿出「${itemName}」送给你，收下吧。`;
        if (await sendPhoneGift(uctx, peerName, text, onSwitchApp)) toast(`已向${peerName}发送赠礼消息`, 'info');
      };

      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `自记随身道具 (${userItems.length})` }),
          userItems.length === 0
            ? el('div', { className: 'jh-phone-row-sub', text: '行囊空空，可在上方登记本档线索或随身物品。' })
            : el('div', { className: 'jh-u8-item-act-list' }, userItems.map((it, idx) =>
                el('div', { className: 'jh-u8-item-act-row' }, [
                  el('span', { className: 'jh-u8-item-act-name', text: `🎒 ${it}` }),
                  el('div', { className: 'jh-gp-pills' }, [
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill is-active',
                      text: '🎯 使用',
                      onClick: async () => {
                        if (!await uctx.check()) return;
                        fillActiveComposer(`（我从行囊中取出「${it}」使用。）`, { append: true, focus: true, onToast: toast });
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '🎁 送人',
                      onClick: () => sendGiftToWeChat(it),
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '×',
                      title: '移出行囊',
                      onClick: async () => { userItems.splice(idx, 1); if (!await saveChat(local)) return; rerender(); },
                    }),
                  ]),
                ]),
              )),
        ]),
      );

      // OS 8.3 · P5 & R21：本档商城入包物品（支持使用、转赠微信、移出，不误删）
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `本档商城入包 (${shopBag.length})` }),
          shopBag.length === 0
            ? el('div', { className: 'jh-phone-row-sub', text: '还没有从商城收入本档的清单物品。购物袋里的「加入清单」和「付款」是分开的：未付款不会出现在这里。' })
            : el('div', { className: 'jh-u8-item-act-list' }, shopBag.map((it, idx) => {
                const labelName = `${it.name || it.title || '物品'}${it.qty && Number(it.qty) > 1 ? ` ×${it.qty}` : ''}${it.note ? `（${String(it.note).slice(0, 16)}）` : ''}`;
                return el('div', { className: 'jh-u8-item-act-row' }, [
                  el('span', { className: 'jh-u8-item-act-name', text: `🛍️ ${labelName}` }),
                  el('div', { className: 'jh-gp-pills' }, [
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill is-active',
                      text: '🎯 使用',
                      onClick: async () => {
                        if (!await uctx.check()) return;
                        fillActiveComposer(`（我拆开刚买来的「${it.name || it.title || '物品'}」。）`, { append: true, focus: true, onToast: toast });
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '🎁 送人',
                      onClick: () => sendGiftToWeChat(it.name || it.title || '物品'),
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '✕',
                      title: '移出背包',
                      onClick: async () => {
                        shopBag.splice(idx, 1);
                        if (!await saveChat(local)) return;
                        rerender();
                      },
                    }),
                  ]),
                ]);
              })),
        ]),
      );
    }

    return { title: bagTitle, node: body, genre: uctx.genre };
  }

  if (appId === 'u8_portrait') {
    const viewSt = getAppViewState(uctx);
    const names = [{ key: 'card', name: uctx.cardName }, ...list('actors')];
    const discovered = !uctx.enabled.includes('portrait') ? { byName: new Map(), items: [], stats: { total: 0, auto: 0, manual: 0, cover: 0 } } : discoverCardPortraits({
      cardData: uctx.cardData,
      cardName: uctx.cardName,
      avatar: uctx.avatar,
      messages: uctx.messages,
      manualImages: local.images || {},
      hiddenUrls: local.hiddenPortraits || [],
      knownActors: names,
      allowAutoDiscover: prefs.autoDiscoverPortrait !== false,
      allowCoverFallback: prefs.allowCoverFallback !== false,
    });
    const autoOn = prefs.autoDiscoverPortrait !== false;
    const coverOn = prefs.allowCoverFallback !== false;

    // 按角色名聚合成相册分组（每个角色保留其全部差分立绘，绝不砍成 18 张只剩封面）
    const groupMap = new Map();
    for (const item of discovered.items) {
      const grpName = String(item.name || uctx.cardName || '未分组').trim();
      if (!groupMap.has(grpName)) groupMap.set(grpName, []);
      groupMap.get(grpName).push(item);
    }
    const groups = Array.from(groupMap.entries()).map(([actorName, listItems]) => ({
      actorName,
      items: listItems,
      cover: listItems[0],
    }));

    if (viewSt.portraitActor && !groupMap.has(viewSt.portraitActor)) {
      viewSt.portraitActor = '';
    }
    const portraitMode = viewSt.portraitMode === 'all' ? 'all' : 'by_actor';
    const portraitQuery = String(viewSt.portraitQuery || '').trim();
    const portraitLimit = Math.max(24, Number(viewSt.portraitLimit) || 36);

    const makePortraitCard = (item, showCountBadge = 0, onOpenGroup = null) => el('div', { className: 'jh-u8-gal-card' }, [
      el('div', { className: 'jh-u8-gal-thumb-wrap' }, [
        el('img', {
          src: item.url,
          alt: item.name,
          className: 'jh-u8-gal-thumb',
          loading: 'lazy',
          onClick: () => {
            if (typeof onOpenGroup === 'function' && showCountBadge > 1) onOpenGroup();
            else openImageLightbox(item.url, `${item.name} · ${item.sourceLabel}`);
          },
        }),
        showCountBadge > 1
          ? el('span', { className: 'jh-u8-gal-count', text: `共 ${showCountBadge} 张` })
          : null,
      ]),
      el('div', { className: 'jh-u8-gal-meta' }, [
        el('strong', { className: 'jh-u8-gal-name', text: showCountBadge > 0 ? item.name : (item.variant || item.name) }),
        el('span', { className: 'jh-u8-gal-src', text: item.sourceLabel }),
      ]),
      el('div', { className: 'jh-u8-gal-ops' }, [
        showCountBadge > 1 && typeof onOpenGroup === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              text: `查看全部 ${showCountBadge} 张 ›`,
              onClick: onOpenGroup,
            })
          : el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '查看大图',
              onClick: () => openImageLightbox(item.url, `${item.name} · ${item.sourceLabel}`),
            }),
        el('button', {
          type: 'button',
          className: 'jh-gp-pill',
          text: '设为首选',
          onClick: async () => {
            const targetKey = JSON.stringify({ key: item.name === uctx.cardName ? 'card' : item.name, name: item.name });
            (local.images ??= {})[targetKey] = item.url;
            prefs.enabled = true;
            prefs.features = [...new Set([...(prefs.features || uctx.enabled), 'portrait'])];
            if (!await saveCard(prefs)) return;
            if (!await saveChat(local)) return;
            await triggerPortraitSync(api, model);
            toast(`已将此图设为「${item.name}」首选立绘`, 'info');
            rerender();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-gp-pill',
          text: '隐藏',
          onClick: async () => {
            local.hiddenPortraits = [...new Set([...(local.hiddenPortraits || []), item.url])];
            if (!await saveChat(local)) return;
            await triggerPortraitSync(api, model);
            rerender();
          },
        }),
      ]),
    ]);

    const autoCard = el('div', { className: 'jh-phone-card' }, [
      el('div', {
        className: 'jh-phone-section-title',
        text: viewSt.portraitActor
          ? `${viewSt.portraitActor} 的全部立绘（共 ${(groupMap.get(viewSt.portraitActor) || []).length} 张）`
          : `人物立绘相册（${groups.length} 位角色 · 共 ${discovered.stats.total} 张）`,
      }),
      el('div', {
        className: 'jh-phone-row-sub',
        text: viewSt.portraitActor
          ? '点图片可放大查看，点「设为首选」可固定为该角色的默认立绘。'
          : `点击角色卡片可进入查看该角色的全部立绘（卡内 ${discovered.stats.auto} 张 · 手绑 ${discovered.stats.manual} 张）。`,
      }),
    ]);

    if (viewSt.portraitActor) {
      const actorItems = groupMap.get(viewSt.portraitActor) || [];
      autoCard.appendChild(
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-gp-pill is-active',
            text: '← 返回全部角色',
            onClick: () => {
              viewSt.portraitActor = '';
              rerender();
            },
          }),
        ]),
      );
      const galGrid = el('div', { className: 'jh-u8-gallery' });
      for (const item of actorItems) {
        galGrid.appendChild(makePortraitCard(item, 0, null));
      }
      autoCard.appendChild(galGrid);
    } else {
      const searchBox = el('input', {
        className: 'jh-phone-input',
        type: 'search',
        placeholder: '搜角色名或服装关键词…',
        value: portraitQuery,
        onInput: (e) => {
          viewSt.portraitQuery = e.target.value;
          drawGallery();
        },
      });
      autoCard.appendChild(
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: `jh-gp-pill${portraitMode === 'by_actor' ? ' is-active' : ''}`,
            text: `按角色相册 (${groups.length})`,
            onClick: () => { viewSt.portraitMode = 'by_actor'; rerender(); },
          }),
          el('button', {
            type: 'button',
            className: `jh-gp-pill${portraitMode === 'all' ? ' is-active' : ''}`,
            text: `展开全部图 (${discovered.items.length})`,
            onClick: () => { viewSt.portraitMode = 'all'; rerender(); },
          }),
          el('button', {
            type: 'button',
            className: `jh-gp-pill${autoOn ? ' is-active' : ''}`,
            text: `自动识别：${autoOn ? '开' : '关'}`,
            onClick: async () => {
              prefs.autoDiscoverPortrait = !autoOn;
              if (!await saveCard(prefs)) return;
              await triggerPortraitSync(api, model);
              rerender();
            },
          }),
          el('button', {
            type: 'button',
            className: `jh-gp-pill${coverOn ? ' is-active' : ''}`,
            text: `卡封面兜底：${coverOn ? '开' : '关'}`,
            onClick: async () => {
              prefs.allowCoverFallback = !coverOn;
              if (!await saveCard(prefs)) return;
              await triggerPortraitSync(api, model);
              rerender();
            },
          }),
          (local.hiddenPortraits || []).length > 0
            ? el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: `恢复已隐藏 (${local.hiddenPortraits.length})`,
                onClick: async () => {
                  local.hiddenPortraits = [];
                  if (!await saveChat(local)) return;
                  await triggerPortraitSync(api, model);
                  rerender();
                },
              })
            : null,
        ]),
      );
      if (discovered.items.length > 0) autoCard.appendChild(searchBox);

      const galWrap = el('div');
      const drawGallery = () => {
        galWrap.textContent = '';
        const kw = String(viewSt.portraitQuery || '').trim().toLowerCase();
        if (discovered.items.length === 0) {
          galWrap.appendChild(el('div', { className: 'jh-phone-row-sub', text: '当前卡未识别到外链立绘，可开启「卡封面兜底」或在下方上传本机图片。' }));
          return;
        }
        const galGrid = el('div', { className: 'jh-u8-gallery' });
        if (portraitMode === 'by_actor') {
          const filtered = groups.filter((g) => !kw || g.actorName.toLowerCase().includes(kw) || g.items.some((it) => String(it.sourceLabel || '').toLowerCase().includes(kw)));
          for (const grp of filtered) {
            galGrid.appendChild(
              makePortraitCard(grp.cover, grp.items.length, () => {
                viewSt.portraitActor = grp.actorName;
                rerender();
              }),
            );
          }
          if (!filtered.length) {
            galWrap.appendChild(el('div', { className: 'jh-phone-row-sub', text: '没有匹配的角色，清空搜索试试。' }));
            return;
          }
          galWrap.appendChild(galGrid);
        } else {
          const filtered = discovered.items.filter((it) => !kw || `${it.name} ${it.variant || ''} ${it.sourceLabel || ''}`.toLowerCase().includes(kw));
          for (const item of filtered.slice(0, portraitLimit)) {
            galGrid.appendChild(makePortraitCard(item, 0, null));
          }
          galWrap.appendChild(galGrid);
          if (filtered.length > portraitLimit) {
            galWrap.appendChild(
              el('button', {
                type: 'button',
                className: 'jh-u8-btn',
                text: `加载更多立绘（已显示 ${portraitLimit} / ${filtered.length} 张）`,
                onClick: () => {
                  viewSt.portraitLimit = portraitLimit + 36;
                  rerender();
                },
              }),
            );
          }
        }
      };
      drawGallery();
      autoCard.appendChild(galWrap);
    }
    body.appendChild(autoCard);

    const selEl = el('select', { className: 'jh-phone-input' }, names.map((n, i) => el('option', { value: String(i), text: n.name })));
    const preview = el('div', { className: 'jh-phone-card jh-u8-portrait-box' });
    const fileInp = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', className: 'jh-phone-input' });
    const getTargetKey = () => JSON.stringify(names[selEl.selectedIndex || 0]);

    const drawPreview = () => {
      const src = local.images?.[getTargetKey()];
      preview.textContent = '';
      if (src) {
        preview.appendChild(el('img', { src, alt: names[selEl.selectedIndex || 0].name, className: 'jh-u8-portrait-img' }));
      } else {
        preview.appendChild(el('div', { className: 'jh-phone-row-sub', text: '可上传本机图片覆盖该角色的自动识别立绘。' }));
      }
    };
    selEl.addEventListener('change', drawPreview);
    drawPreview();

    fileInp.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) {
        toast('请选择 5 MB 以内的 JPG/PNG/WebP 图片', 'warning');
        return;
      }
      try {
        const bmp = await createImageBitmap(f);
        const c = document.createElement('canvas');
        const sc = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
        c.width = bmp.width * sc;
        c.height = bmp.height * sc;
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close();
        (local.images ??= {})[getTargetKey()] = c.toDataURL('image/webp', 0.84);
        prefs.enabled = true;
        prefs.features = [...new Set([...(prefs.features || uctx.enabled), 'portrait'])];
        if (!await saveCard(prefs)) return;
        if (!await saveChat(local)) return;
        drawPreview();
        await triggerPortraitSync(api, model);
        toast('已绑定本机立绘并同步到正文插画', 'info');
        rerender();
      } catch {
        toast('图片保存失败，请检查浏览器存储空间', 'warning');
      }
    });

    body.append(
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-phone-section-title', text: '上传本机图片手动覆盖' }),
        selEl,
        preview,
        fileInp,
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-gp-pill is-active',
            text: '立即同步到正文',
            onClick: async () => {
              await triggerPortraitSync(api, model);
              toast('正文插画已同步', 'info');
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '移除手绑图',
            onClick: async () => {
              delete local.images?.[getTargetKey()];
              if (!await saveChat(local)) return;
              drawPreview();
              await triggerPortraitSync(api, model);
              rerender();
            },
          }),
        ]),
      ]),
    );
    return { title: '人物立绘', node: body, genre: uctx.genre };
  }

  if (appId === 'u8_notes') {
    const ta = el('textarea', { className: 'jh-phone-input', placeholder: '记下一个名字、线索或约定…' });
    const lastMsg = messages.at(-1);
    const saveBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-sm jh-btn-primary',
      text: '记下来',
      onClick: async () => {
        const txt = String(ta.value || '').trim();
        if (!txt) return;
        (local.notes ??= []).unshift({ text: txt });
        if (!await saveChat(local)) return;
        rerender();
      },
    });
    const clean=model.session?.generating?'':visibleExcerpt(lastMsg);
    const excerptBtn = clean
      ? el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm',
          text: '摘录最新楼层',
          onClick: async () => {
            if(body.querySelector('[data-excerpt]'))return;
            const field=el('textarea',{className:'jh-phone-input',rows:'4',value:clean.slice(0,3000)});
            body.prepend(el('section',{className:'jh-phone-card',dataset:{excerpt:'1'}},[
              el('small',{text:'选中一段再保存，未选时保存前 900 字。'}),field,
              el('button',{type:'button',className:'jh-btn',text:'保存摘录',onClick:async()=>{
                const text=(field.value.slice(field.selectionStart,field.selectionEnd)||field.value).trim().slice(0,900);
                if(!text||!clean.includes(text))return toast('请从原文中选段','info');
                (local.notes??=[]).unshift(savedExcerpt(lastMsg,messages.length,text));
                if(await saveChat(local))rerender();
              }}),
              el('button',{type:'button',className:'jh-btn',text:'取消',onClick:()=>field.parentNode?.remove()})
            ]));
            field.readOnly=true;field.focus();
          },
        })
      : null;

    const notesView = getAppViewState(uctx);
    const searchQ = String(notesView.notesSearch || '').trim();
    const searchInp = el('input', {
      type: 'text',
      className: 'jh-phone-input',
      value: searchQ,
      placeholder: '🔍 筛选手记关键词…',
      onInput: (e) => {
        notesView.notesSearch = e.target.value;
        rerender();
      },
    });
    body.appendChild(el('div', { className: 'jh-phone-card' }, [ta, el('div', { className: 'jh-gp-pills' }, [saveBtn, excerptBtn])]));
    if ((local.notes || []).length > 0) {
      body.appendChild(el('div', { className: 'jh-phone-card' }, [searchInp]));
    }
    const orderedNotes = (local.notes || [])
      .map((n, idx) => ({ n, idx }))
      .filter(({ n }) => !searchQ || String(n.text || '').toLowerCase().includes(searchQ.toLowerCase()))
      .sort((a, b) => Number(Boolean(b.n.pinned)) - Number(Boolean(a.n.pinned)));
    if (orderedNotes.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-card', text: searchQ ? '没有匹配的手记条目。' : '还没有手记，可在上方记下线索或摘录最新楼层。' }));
    }
    for (const { n, idx } of orderedNotes) {
      const isEditing = notesView.editingNoteIdx === idx;
      if (isEditing) {
        const editTa = el('textarea', { className: 'jh-phone-input', rows: '3', value: n.text || '' });
        body.appendChild(
          el('div', { className: 'jh-phone-card' }, [
            editTa,
            el('div', { className: 'jh-gp-pills' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '保存修改',
                onClick: async () => {
                  const v = editTa.value.trim();
                  if (!v) return;
                  n.text = v;
                  notesView.editingNoteIdx = -1;
                  if (!await saveChat(local)) return;
                  rerender();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '取消',
                onClick: () => { notesView.editingNoteIdx = -1; rerender(); },
              }),
            ]),
          ]),
        );
        continue;
      }
      body.appendChild(
        el('div', { className: `jh-phone-card${n.pinned ? ' is-pinned' : ''}` }, [
          el('div', { text: `${n.pinned ? '📌 ' : ''}${n.text}` }),
          el('div', { className: 'jh-phone-row-sub', text: n.floor ? (sourceCurrent(n,messages)?'摘自第 '+n.floor+' 楼':'原文已变化 · 保留摘录') : '本档私记' }),
          el('div', { className: 'jh-gp-pills' }, [
            el('button', {
              type: 'button',
              className: `jh-gp-pill${n.pinned ? ' is-active' : ''}`,
              text: n.pinned ? '取消置顶' : '📌 置顶',
              onClick: async () => { n.pinned = !n.pinned; if (!await saveChat(local)) return; rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '✏️ 编辑',
              onClick: () => { notesView.editingNoteIdx = idx; rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '💬 带进剧情',
              onClick: async () => {
                if (!await uctx.check()) return;
                fillActiveComposer(`（我翻出随身手记里的线索：“${String(n.text || '').slice(0, 120)}”。）`, { append: true, focus: true, onToast: toast });
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '🗑️ 删除',
              onClick: async () => {
                local.notes.splice(idx, 1);
                if (!await saveChat(local)) return;
                rerender();
              },
            }),
          ]),
        ]),
      );
    }
    return { title: '本档手记', node: body, genre: uctx.genre };
  }

  if (appId === 'u8_places') {
    const mapHost = el('div', { className: 'jh-u8-phone-map-host' });
    body.appendChild(mapHost);
    void import('./universal_map_view.js').then((m) => {
      if (!mapHost.isConnected) return;
      mapHost.textContent = '';
      m.renderUniversalMapView(mapHost, { api, getSession: () => model?.session || {}, toast });
    }).catch(() => {});

    const place = sel.place?.[0]?.value;
    const sharePlaceToWeChat = async (placeLabel) => {
      const targetKey = viewState.returnToChatPeerKey
        || viewState.activePeerKey
        || JSON.stringify({ key: `custom:${uctx.cardName}`, name: uctx.cardName });
      let targetName = viewState.returnToChatPeerName || uctx.cardName;
      try { targetName = JSON.parse(targetKey)?.name || targetName; } catch {}
      local.customContacts = [...new Set([...(local.customContacts || []), targetName])];
      const th = ensurePhoneThread(local, targetKey);
      th.lines.push({ mine: true, kind: 'location', location: placeLabel, text: placeLabel, at: Date.now() });
      if (!await saveChat(local)) return;
      viewState.returnToChatPeerKey = '';
      viewState.returnToChatPeerName = '';
      toast(`已把位置「${placeLabel}」发到与 ${targetName} 的聊天（草稿已保留）`, 'info');
      onSwitchApp('u8_chat', { peerName: targetName, peerKey: targetKey });
    };
    if (viewState.returnToChatPeerName) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-u8-return-bar' }, [
          el('span', { text: `正在为「${viewState.returnToChatPeerName}」选择分享位置` }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '返回聊天',
            onClick: () => {
              const pk = viewState.returnToChatPeerKey;
              const pn = viewState.returnToChatPeerName;
              viewState.returnToChatPeerKey = '';
              viewState.returnToChatPeerName = '';
              onSwitchApp('u8_chat', { peerName: pn, peerKey: pk });
            },
          }),
        ]),
      );
    }
    if (place) {
      body.appendChild(
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: `打卡当前位置 · ${place}`,
            onClick: async () => {
              local.places = [...new Set([...(local.places || []), place])];
              if (!await saveChat(local)) return;
              rerender();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '💬 发到微信',
            onClick: () => void sharePlaceToWeChat(place),
          }),
        ]),
      );
    }
    const inp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '手动记录地点名…' });
    body.appendChild(
      el('div', { className: 'jh-phone-card' }, [
        inp,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm',
          text: '添加足迹',
          onClick: async () => {
            const v = String(inp.value || '').trim();
            if (!v) return;
            local.places = [...new Set([...(local.places || []), v])];
            if (!await saveChat(local)) return;
            rerender();
          },
        }),
      ]),
    );
    const placeList = local.places || [];
    const placeRows = placeList.length === 0
      ? [el('div', { className: 'jh-phone-row-sub', text: '暂无已记录足迹，可在上方打卡当前位置或手动添加。' })]
      : placeList.map((p, idx) =>
          el('div', { className: 'jh-u8-item-act-row' }, [
            el('span', { className: 'jh-u8-item-act-name', text: `📍 ${p}` }),
            el('div', { className: 'jh-gp-pills' }, [
              el('button', {
                type: 'button',
                className: 'jh-gp-pill is-active',
                text: '🚶 前往',
                onClick: async () => {
                  if (!await uctx.check()) return;
                  fillActiveComposer(`（我动身前往「${p}」。）`, { append: true, focus: true, onToast: toast });
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: '💬 分享',
                title: '把该地点发到微信聊天',
                onClick: () => void sharePlaceToWeChat(p),
              }),
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: '📝 记线索',
                onClick: async () => {
                  (local.notes ??= []).unshift({ text: `【足迹线索】${p}` });
                  if (!await saveChat(local)) return;
                  toast(`已将「${p}」记入本档手记`, 'info');
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: '×',
                title: '移除此足迹',
                onClick: async () => {
                  local.places.splice(idx, 1);
                  if (!await saveChat(local)) return;
                  rerender();
                },
              }),
            ]),
          ]),
        );
    body.appendChild(el('div', { className: 'jh-phone-card' }, [el('div', { className: 'jh-phone-section-title', text: `已记录足迹 (${placeList.length})` }), ...placeRows]));
    return { title: '探索足迹', node: body, genre: uctx.genre };
  }

  if (appId === 'u8_home') {
    const holder = el('div', { className: 'jh-phone-card', text: '正在加载本地居所网格…' });
    body.appendChild(holder);
    import('../core/county_interior_engine.js').then(({ validateFurniturePlacement, INTERIOR_GRID_COLS: w, INTERIOR_GRID_ROWS: h }) => {
      const catalog = GENRE_FURNITURE[uctx.genre] || GENRE_FURNITURE.default;
      const selF = el('select', { className: 'jh-phone-input' }, catalog.map(([lbl, id]) => el('option', { value: id, text: lbl })));
      let rotated = false;
      const placed = (local.layout ??= []);
      const status = el('div', { className: 'jh-phone-row-sub', text: `仅本地预览，不动原卡资产（已放 ${placed.length} 件）` });
      const grid = el('div', { className: 'jh-u8-grid' });
      const draw = () => {
        grid.textContent = '';
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const obj = placed.find((a) => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
            grid.appendChild(
              el('button', {
                type: 'button',
                className: `jh-u8-cell${obj ? ' is-occupied' : ''}`,
                text: obj?.label || '·',
                onClick: async () => {
                  if (obj) placed.splice(placed.indexOf(obj), 1);
                  else {
                    const r = validateFurniturePlacement(placed, selF.value, x, y, { rotated });
                    if (!r.ok) {
                      status.textContent = r.reason;
                      return;
                    }
                    const item = catalog.find((c) => c[1] === selF.value);
                    placed.push({ itemId: selF.value, x, y, w: r.w, h: r.h, rotated, label: item ? item[2] : '物' });
                  }
                  if (!await saveChat(local)) return;
                  status.textContent = `已保存本地预览（${placed.length} 件）`;
                  draw();
                },
              }),
            );
          }
        }
      };
      holder.textContent = '';
      holder.append(
        el('div', { className: 'jh-phone-section-title', text: `${uctx.cardName} · 私人居所布置` }),
        selF,
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '🔄 旋转方向',
            onClick: (e) => {
              rotated = !rotated;
              e.currentTarget.textContent = rotated ? '已旋转 · 还原' : '🔄 旋转方向';
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '🧹 清空布局',
            onClick: async () => {
              placed.length = 0;
              if (!await saveChat(local)) return;
              status.textContent = '已清空居所布局';
              draw();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill is-active',
            text: '📝 带进剧情',
            onClick: async () => {
              if (!await uctx.check()) return;
              const summary = placed.length
                ? placed.map((p) => {
                    const found = catalog.find((c) => c[1] === p.itemId);
                    return found ? found[0] : p.label;
                  }).join('、')
                : '空荡整洁的房间';
              fillActiveComposer(`（我整理了一番居所，屋里摆着${summary}。）`, { append: true, focus: true, onToast: toast });
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: `💬 邀人来访`,
            onClick: () => {
              const target = uctx.cardName || '对方';
              toast(`已跳转${meta.channel || '微信'}，可邀请 ${target} 来访`, 'info');
              onSwitchApp('u8_chat');
            },
          }),
        ]),
        status,
        grid,
      );
      draw();
    });
    return { title: '居所布置', node: body, genre: uctx.genre };
  }

  if (appId === 'u8_settings') {
    body.appendChild(el('button', {type:'button',className:'jh-btn jh-btn-primary',
      text:'AI 输入与输出 · 全局设置',
      onClick:async()=> (await import('./generation_settings.js')).openGenerationSettings(api)}));
    const isStorySync = local.phoneSyncMode === 'story_sync';
    body.append(
      el('div', { className: 'jh-phone-card', dataset: { phoneSyncCard: '1' } }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: '小手机与主线剧情联动模式' }),
          el('span', { className: 'jh-u8-wx-tag', text: isStorySync ? '🔗 剧情同步' : '🫧 独立番外' }),
        ]),
        el('div', {
          className: 'jh-phone-row-sub',
          text: isStorySync
            ? '已开启剧情同步：下一轮主线正文会自然知晓你在手机里刚聊过或翻到的精简内容（切卡/关闭即清空）。'
            : '当前为独立番外（默认）：手机里的聊天与翻看记录只保存在本档，不打扰主线剧情。',
        }),
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: `jh-gp-pill${!isStorySync ? ' is-active' : ''}`,
            text: '🫧 独立番外（默认）',
            onClick: async () => {
              local.phoneSyncMode = 'standalone';
              if (await saveChat(local)) { toast('已切换为「独立番外」模式', 'info'); rerender(); }
            },
          }),
          el('button', {
            type: 'button',
            className: `jh-gp-pill${isStorySync ? ' is-active' : ''}`,
            text: '🔗 开启剧情同步',
            onClick: async () => {
              local.phoneSyncMode = 'story_sync';
              if (await saveChat(local)) { toast('已开启「剧情同步」模式', 'info'); rerender(); }
            },
          }),
        ]),
      ]),
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-phone-section-title', text: '✨ 常用快捷入口' }),
        el('div', { className: 'jh-u8-cap-grid' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: '✨ 小白一键设置 / 繁简切换',
            onClick: () => globalThis.JinheUniverse?.api?.openBeginnerSetup?.() || globalThis.JinheUniverse?.openBeginnerSetup?.(),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '🧩 高级：适配工坊',
            onClick: () => onSwitchApp('u8_workshop'),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '✨ 高级：增强副本',
            onClick: () => onSwitchApp('u8_copy'),
          }),
        ]),
      ]),
    );
    // OS 8.3 · P7 & R21：生图配置与语音朗读（TTS）配置默认折叠，首屏保持清爽。
    const settingsView = getAppViewState(uctx);
    body.append(
      el('div', { className: 'jh-u8-cap-grid' }, [
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-sm${settingsView.settingsShowImgCfg ? ' jh-btn-primary' : ''}`,
          text: settingsView.settingsShowImgCfg ? '收起生图配置' : '🎨 生图配置（NAI / SD / ComfyUI）',
          onClick: () => {
            settingsView.settingsShowImgCfg = !settingsView.settingsShowImgCfg;
            rerender();
          },
        }),
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-sm${settingsView.settingsShowTtsCfg ? ' jh-btn-primary' : ''}`,
          dataset: { action: 'toggle-tts-cfg' },
          text: settingsView.settingsShowTtsCfg ? '收起语音朗读配置' : '🔊 语音朗读（TTS）配置',
          onClick: () => {
            settingsView.settingsShowTtsCfg = !settingsView.settingsShowTtsCfg;
            rerender();
          },
        }),
      ]),
    );
    if (settingsView.settingsShowImgCfg) {
      body.append(renderSimpleImageGenCard({ api, uctx, toast }));
    }
    if (settingsView.settingsShowTtsCfg) {
      const actorNames = [...new Set([uctx.cardName, ...list('actors').map((a) => a.name)].filter(Boolean))];
      body.append(renderPhoneTtsSettingsCard({ actors: actorNames, onToast: toast }));
    }
    const visibleApps = getUniversalDesktopApps(uctx).filter((a) => !['u8_home', 'u8_feed'].includes(a.id));
    const guide = el('div', { className: 'jh-phone-card' });
    guide.append(
      el('div', { className: 'jh-phone-section-title', text: '这张卡已开启的功能' }),
      el('div', { className: 'jh-u8-cap-grid' }, visibleApps.map((app) =>
        el('span', { className: 'jh-gp-pill', text: app.title }),
      )),
      el('p', { className: 'jh-phone-row-sub', text: '查看和记事无需模型。请求回复、刷新微博/小红书/论坛需要酒馆模型。衣橱生图与朋友圈现画配图可在上方直接填写 NAI 地址、Token 和画师串。' }),
    );
    body.append(guide);
    const skinSel = el(
      'select',
      { className: 'jh-phone-input' },
      Object.entries({ auto: `自动识别（当前：${skins[uctx.genre]}）`, ...skins }).map(([id, lbl]) => el('option', { value: id, text: lbl })),
    );
    skinSel.value = prefs.genre || 'auto';
    skinSel.addEventListener('change', async () => {
      prefs.genre = skinSel.value;
      prefs.enabled = true;
      if (!await saveCard(prefs)) return;
      rerender();
      toast('已切换本卡题材外观', 'info');
    });
    const curAssetBase = getPluginAssetBaseUrl();
    const isDefaultBase = curAssetBase === PLUGIN_ASSET_CDN_BASE;
    const cdnInp = el('input', {
      type: 'url',
      className: 'jh-phone-input',
      placeholder: PLUGIN_ASSET_CDN_BASE,
      value: isDefaultBase ? '' : curAssetBase,
    });
    const showActionIdeas = Boolean(api?.shell?.getState?.()?.data?.showActionIdeas);
    body.append(
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-phone-section-title', text: '本卡题材外观（8 套设备皮肤）' }),
        skinSel,
        el('div', { className: 'jh-phone-row-sub', text: '仅影响当前角色卡的设备名称、配色与沉浸舞台氛围，绝不修改原卡。' }),
      ]),
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: '底部「行动灵感」建议' }),
          el('span', { className: 'jh-u8-wx-tag', text: showActionIdeas ? '已开启' : '已关闭（省空间）' }),
        ]),
        el('div', { className: 'jh-phone-row-sub', text: '默认关闭以节省输入栏空间；喜欢卡剧情灵感提示的玩家可随时开启。' }),
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: `jh-gp-pill${showActionIdeas ? ' is-active' : ''}`,
            text: showActionIdeas ? '关闭行动灵感' : '开启行动灵感',
            onClick: () => {
              api?.shell?.setShowActionIdeas?.(!showActionIdeas);
              toast(!showActionIdeas ? '已开启底部「行动灵感」建议' : '已关闭并隐藏「行动灵感」', 'info');
              rerender();
            },
          }),
        ]),
      ]),
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: '公共美术图床地址 (R2 / 自定义镜像)' }),
          el('span', { className: 'jh-u8-wx-tag', text: isDefaultBase ? '默认 R2' : '自定义镜像' }),
        ]),
        el('div', { className: 'jh-phone-row-sub', text: `当前生效：${curAssetBase}` }),
        cdnInp,
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: '保存图床地址',
            onClick: () => {
              const raw = String(cdnInp.value || '').trim();
              if (raw && !/^https?:\/\/[^\s]+$/i.test(raw)) {
                toast('请输入以 http:// 或 https:// 开头的完整图床地址（留空则恢复默认）', 'warning');
                return;
              }
              setPluginAssetBaseUrl(raw);
              notifyUniversalChanged();
              toast(raw ? '已切换至自定义图床地址，图标与底图将立即生效' : '已恢复默认 Cloudflare R2 图床', 'info');
              rerender();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '恢复默认 R2',
            disabled: isDefaultBase,
            onClick: () => {
              setPluginAssetBaseUrl('');
              notifyUniversalChanged();
              toast('已恢复默认 Cloudflare R2 图床', 'info');
              rerender();
            },
          }),
        ]),
      ]),
      el('button', {
        type: 'button',
        className: 'jh-phone-list-row',
        text: '打开高级功能开关 / 适配工坊 / 增强副本',
        onClick: () => onOpenTools?.(),
      }),
    );
    return { title: '本卡设置', node: body, genre: uctx.genre };
  }

  if (appId === 'u8_copy' || appId === 'u8_workshop') {
    const copyMeta = uctx.cardData?.extensions?.jh8Copy || null;
    const packMeta = prefs.pack || null;
    const modules = COPY_MODULES.filter(m => (copyMeta?.modules || ['quests']).includes(m.id));
    if (appId === 'u8_copy') {
      const summaryText = copyMeta
        ? (copyMeta.active ? '已启用 ' : '已停用 ') + modules.map(m => m.label).join('、')
        : '可选任务簿、约定簿与足迹簿。只改新建副本，保留原卡。';
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '增强副本管理' }),
          el('div', { className: 'jh-phone-row-sub', text: summaryText }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: '查看副本与安装预览',
            onClick: () => onOpenTools?.(),
          }),
        ]),
      );
      if (copyMeta?.active) {
        for (const m of modules) {
          const rows = moduleRecords(messages, m.id);
          const section = el('div', { className: 'jh-phone-card' });
          section.append(el('strong', { text: m.label }));
          if (!rows.length) section.append(el('p', { text: '本档暂无记录' }));
          for (const r of rows) section.append(el('p', { text: m.states[Number(r.done)] + ' · ' + r.title + ' · 第 ' + r.floor + ' 楼' }));
          body.append(section);
        }
      }
      return { title: '增强副本', node: body, genre: uctx.genre };
    }

    // 适配工坊：内置「扫描世界书 · AI 一键补齐本卡规则」闭环
    const aiPlaceCount = Array.isArray(prefs.aiPlaces) ? prefs.aiPlaces.length : 0;
    const aiContactCount = Array.isArray(prefs.aiContacts) ? prefs.aiContacts.length : 0;
    const statusLine = packMeta
      ? `已启用：${packMeta.title}（${packMeta.bindings?.length || 0} 条变量规则${aiPlaceCount ? ` · ${aiPlaceCount} 处地标` : ''}${aiContactCount ? ` · ${aiContactCount} 位联系人` : ''}）`
      : '未安装自定义规则。可先 0 耗扫描世界书与变量，再请 AI 一键补齐本卡的题材、变量路径、地标与联系人。';

    body.appendChild(
      el('div', { className: 'jh-u8-status-banner' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: '扫描世界书 · AI 补齐本卡规则' }),
          el('span', { className: 'jh-u8-wx-tag', text: packMeta ? '已生效' : '未配置' }),
        ]),
        el('div', { className: 'jh-phone-row-sub', text: statusLine }),
      ]),
    );

    if(prefs.customPages?.length)body.prepend(el('button',{className:'jh-btn jh-btn-primary',type:'button',
      text:'使用我的应用 · '+prefs.customPages.map(p=>p.title).join('、'),onClick:()=>onOpenTools?.('pages')}));
    const runScan = async () => {
      const [{ scanCardForAdapterDigest }, mapMod] = await Promise.all([
        import('../core/universal_ai_adapter.js'),
        import('./universal_map_view.js'),
      ]);
      // 优先读取酒馆当前绑定的真实独立世界书（/api/worldinfo/get），失败自动回退到卡内嵌 character_book
      let liveWorldEntries = null;
      const worldName = String(uctx.cardData?.extensions?.world || '').trim();
      if (worldName && typeof fetch === 'function') {
        try {
          const headers = {
            'Content-Type': 'application/json',
            ...(typeof uctx.stCtx?.getRequestHeaders === 'function' ? uctx.stCtx.getRequestHeaders() : {}),
          };
          const resp = await fetch('/api/worldinfo/get', {
            method: 'POST',
            headers,
            body: JSON.stringify({ name: worldName }),
          });
          if (resp.ok) {
            const wbJson = await resp.json();
            const vals = wbJson?.entries && typeof wbJson.entries === 'object' ? Object.values(wbJson.entries) : [];
            if (vals.length > 0) liveWorldEntries = vals;
          }
        } catch {}
      }
      const cardForMap = liveWorldEntries
        ? { ...uctx.cardData, character_book: { entries: liveWorldEntries } }
        : uctx.cardData;
      const wbPlaces = mapMod.extractWorldbookMapSpec(cardForMap).places;
      if (!await uctx.check()) return;
      viewState.skip = [];
      viewState.aiDraft = null;
      viewState.aiDigest = scanCardForAdapterDigest({
        includeLocalInit: viewState.localInit,
        cardData: uctx.cardData,
        worldbookEntries: liveWorldEntries,
        statData: uctx.floorSnap.data,
        cardName: uctx.cardName,
        avatar: uctx.avatar,
        fields: uctx.fields,
        fallbackPlaces: wbPlaces,
      });
      rerender();
    };

    const runLocalDraft = async () => {
      if (!viewState.aiDigest) await runScan();
      const { buildLocalHeuristicDraft } = await import('../core/universal_ai_adapter.js');
      viewState.aiDraft = buildLocalHeuristicDraft({
        digest: viewState.aiDigest,
        existingPack: prefs.pack || null,
        features: uctx.enabled,
      });
      toast('已生成本地适配草稿，预览确认后可一键应用', 'info');
      rerender();
    };

    const runAiGenerate = async () => {
      if (viewState.aiBusy) return;
      if (!viewState.aiDigest) { await runScan(); return; }
      if (!await uctx.check()) return;
      viewState.aiBusy = true;
      rerender();
      try {
        const {selectedDigest} = await import('../core/universal_ai_adapter.js');
        const digest = selectedDigest(viewState.aiDigest, viewState.skip);
        if (!await uctx.check()) return;
        const res = await api?.phone?.generateAdapterRules?.(digest.promptPayload);
        if (!await uctx.check()) return;
        if (!res?.ok || !String(res.text || '').trim()) {
          const errDetail = String(res?.error || '').trim();
          toast(
            errDetail
              ? `AI 补齐未完成：${errDetail}（可先点「本地生成草稿」免费体验）`
              : '未收到模型响应（可先点「本地生成草稿」免费体验）',
            'warning',
          );
          return;
        }
        const { parseAiAdapterRuleResponse } = await import('../core/universal_ai_adapter.js');
        const parsed = parseAiAdapterRuleResponse(res.text, {
          digest,
          existingPack: prefs.pack || null,
          features: uctx.enabled,
        });
        if (!parsed.ok) {
          toast(parsed.error || 'AI 返回格式无法解析，未修改本卡规则', 'warning');
          return;
        }
        viewState.aiDraft = parsed;
        toast('AI 适配规则草稿已生成，请核对后点「一键应用到本卡」', 'info');
      } catch (err) {
        toast(`生成失败：${err?.message || '未知错误'}`, 'warning');
      } finally {
        viewState.aiBusy = false;
        if (await uctx.check()) rerender();
      }
    };

    body.appendChild(
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-phone-section-title', text: '第一步：只读扫描本卡结构（绝不传私聊/NSFW）' }),
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: viewState.aiDigest ? '重新扫描 (0耗)' : '🔍 扫描世界书与变量 (0耗)',
            disabled: viewState.aiBusy,
            onClick: runScan,
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: viewState.aiBusy ? '正在分析…' : viewState.aiDigest ? '确认发送所选内容给 AI' : '先预览发给 AI 的资料',
            disabled: viewState.aiBusy,
            onClick: runAiGenerate,
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '本地生成草稿 (0耗)',
            disabled: viewState.aiBusy,
            onClick: runLocalDraft,
          }),
        ]),
      ]),
    );

    const opt = el('input',{type:'checkbox'});
    opt.checked = !!viewState.localInit;
    opt.onchange = () => { viewState.localInit = opt.checked; runScan(); };
    body.append(el('label',{className:'jh-phone-row-sub'},[opt,el('span',{text:' 仅本地检查关闭的初始化模板，不发给模型'})]));
    if (viewState.aiDigest) {
      const dg = viewState.aiDigest, data = JSON.parse(dg.promptPayload);
      const pane = el('div',{className:'jh-phone-card'});
      pane.append(el('strong',{text:'只发送勾选内容及题材、可用字段类型'}));
      if (dg.omitted) pane.append(el('p',{text:'为控制长度已略去 '+dg.omitted+' 项'}));
      for (const key of ['cardName','worldbookSamples','variableSchema','portraitCast']) {
        const items = key === 'cardName' ? [data[key]] : data[key];
        for (const [i,item] of items.entries()) {
          const id = key === 'cardName' ? key : key+i;
          const check = el('input',{type:'checkbox'});
          check.checked = !viewState.skip.includes(id);
          check.disabled = viewState.aiBusy;
          check.onchange = () => {
            if (check.checked) viewState.skip = viewState.skip.filter(x=>x!==id);
            else viewState.skip.push(id);
          };
          const value = typeof item === 'string' ? item : [item.title,...item.keys,item.excerpt].join(' · ');
          pane.append(el('label',{style:'display:block;overflow-wrap:anywhere'},[check,el('span',{text:value})]));
        }
      }
      if (dg.localHints.length) pane.append(el('p',{text:'仅本地参考 · '+dg.localHints.map(h=>h.path.join(' › ')).join('、')}));
      body.append(pane);
    }

    if (viewState.aiDraft?.ok) {
      const dr = viewState.aiDraft;
      const pk = dr.pack;
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { text: `待应用草稿 · ${pk.title}` }),
            el('span', { className: 'jh-u8-wx-tag', text: dr.source === 'ai' ? 'AI 生成' : '本地草稿' }),
          ]),
          el('div', {
            className: 'jh-phone-row-sub',
            text: `题材外观：${skins[pk.appearance.genre] || pk.appearance.genre}${pk.appearance.deviceLabel ? `（${pk.appearance.deviceLabel}）` : ''}`,
          }),
          pk.bindings.length > 0
            ? el('div', { className: 'jh-phone-row-sub', text: `变量绑定 (${pk.bindings.length})：${pk.bindings.slice(0, 6).map((b) => `${domains[b.domain]}←${b.path.join('›')}`).join('；')}` })
            : null,
          dr.places.length > 0
            ? el('div', { className: 'jh-phone-row-sub', text: `精选地标 (${dr.places.length})：${dr.places.slice(0, 8).map((p) => p.name).join('、')}` })
            : null,
          dr.contacts.length > 0
            ? el('div', { className: 'jh-phone-row-sub', text: `公开人物 (${dr.contacts.length})：${dr.contacts.slice(0, 8).map((c) => c.name).join('、')}` })
            : null,
          dr.warnings?.length > 0
            ? el('div', { className: 'jh-phone-row-sub', text: `安全拦截提示：${dr.warnings.slice(0, 3).join('；')}` })
            : null,
          el('div', { className: 'jh-gp-pills' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '一键应用到本卡',
              onClick: async () => {
                const {planBundle,prior}=await import('../core/universal_pack.js');
                const {next}=planBundle(prefs,{adapter:pk,places:dr.places||[],contacts:dr.contacts||[]});
                Object.assign(prefs,next,{previous:prior(prefs)});
                if (!await saveCard(prefs)) return;
                viewState.aiDraft = null;
                notifyUniversalChanged();
                toast(`已为「${uctx.cardName}」启用适配规则，地标与状态已实时生效`, 'info');
                rerender();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm',
              text: '导出 JSON',
              onClick: () => {
                const link = el('a');
                link.href = URL.createObjectURL(new Blob([JSON.stringify(pk, null, 2)], { type: 'application/json' }));
                link.download = `${pk.packId}.jinhe-adapter.json`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 10000);
              },
            }),
          ]),
        ]),
      );
    }

    body.appendChild(
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-gp-pills' }, [
          packMeta
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm',
                text: '停用并还原默认',
                onClick: async () => {
                  const {prior}=await import('../core/universal_pack.js');
                  prefs.previous=prior(prefs);
                  prefs.customPages=[];
                  prefs.pack = null;
                  prefs.aiPlaces = [];
                  prefs.aiContacts = [];
                  prefs.genre = 'auto';
                  prefs.choices = {};
                  if (!await saveCard(prefs)) return;
                  notifyUniversalChanged();
                  toast('已停用本卡适配规则并还原默认识别', 'info');
                  rerender();
                },
              })
            : null,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '高级工坊 · 导入与制作',
            onClick: () => onOpenTools?.(),
          }),
        ]),
      ]),
    );
    return { title: '适配工坊', node: body, genre: uctx.genre };
  }

  return null;
}
