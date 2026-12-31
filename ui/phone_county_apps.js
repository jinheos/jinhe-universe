import { exploredScopeKey } from '../core/store.js';
/**
 * 金河宇宙 OS 7.5 · 九号随身机原生社交与生活 App 总控（纯 DOM 构建，零原始 HTML 注入）
 *
 * 架构分工：
 * 1. 微博 & 百度贴吧（「金河县吧」）-> ui/phone_app_weibo_tieba.js（持久化、话题广场、发博评论、公关撤热搜、贴吧悬赏线报）
 * 2. 小红书 & 抖音 15 人直播/短视频 -> ui/phone_app_xhs_douyin.js（持久化、多图擦边、炫富钓妹、15人直播榜一与短视频热评）
 * 3. 美团外卖与本地深夜急送 -> 本文件（美团黄黑配色、14家真实金河店铺、营业时段/自有物业特权、6.1实扣与配送进度条）
 * 4. 全屏随身相机 / 15 姝图鉴（分页+搜索+标废图+废图箱导出） / 调卡变量 -> 本文件
 * 5. 金河江湖超级 App（车库车行 / 风声黑市 / 夜场淘货 3 合 1 底栏切换，兼容旧路由别名） -> ui/county_gameplay_apps.js
 */

import {
  COUNTY_BUILTIN_PORTRAIT_MANIFEST,
  COUNTY_DEFAULT_PORTRAITS,
  COUNTY_PORTRAIT_BASE_URL,
  COUNTY_PRESET_DNA,
  resolveCountyBuiltinPortrait,
} from '../core/county_portrait_pool.js';
import { resolveCountySceneBackdrop } from '../core/county_scene_pool.js';
import {
  blockPortrait,
  clearPortraitBlacklist,
  exportBlockedPortraitsPayload,
  getBlockedPortraitCount,
  listBlockedPortraits,
  unblockPortrait,
} from '../core/portrait_blacklist.js';
import {
  loadPhoneSocialState,
  pushPhoneNotification,
  updatePhoneSocialState,
} from '../core/phone_social_store.js';
import { SOCIAL_PLATFORMS } from '../core/social_card_parser.js';
import { renderSocialCardElement } from './social_card_renderer.js';
import { openImageLightbox } from './image_lightbox.js';
import { renderCountyControlConsole } from './county_var_console.js';
import { createCountyGameplayAppsController } from './county_gameplay_apps.js';
import { createWeiboTiebaController } from './phone_app_weibo_tieba.js';
import { createXhsDouyinController } from './phone_app_xhs_douyin.js';
import { createOverseasAppsController } from './phone_app_overseas.js';
import { openConfirmSheet } from './phone_sheet.js';

const SNAPSHOTS_STORAGE_KEY = 'jinhe_county_phone_snaps_v1';

const MEITUAN_STORES = Object.freeze([
  { id: 'mt_noodle', cat: '夜宵', shop: '老马铁板烤冷面（解放路总店）', rating: '4.9', sales: '月售 1200+', time: '22分钟', fee: '免配送费', hours: 'night', item: '招牌加肠加蛋烤冷面 + 冰镇汽水', price: 18 },
  { id: 'mt_tea', cat: '奶茶', shop: '金街现捣鲜果茶（金街店）', rating: '4.8', sales: '月售 2400+', time: '18分钟', fee: '配送¥2', hours: 'all', item: '双倍芒杨枝甘露（少冰七分糖）', price: 22 },
  { id: 'mt_bbq', cat: '夜宵', shop: '老陈炭火夜市烧烤', rating: '4.9', sales: '月售 860+', time: '32分钟', fee: '免配送费', hours: 'night', item: '炭烤羊肉串20串 + 烤茄子 + 冰啤双瓶', price: 88 },
  { id: 'mt_crayfish', cat: '夜宵', shop: '滨河十三香油焖大虾（通宵店）', rating: '4.9', sales: '月售 1540+', time: '35分钟', fee: '免配送费', hours: 'night', item: '招牌蒜蓉+麻辣双拼小龙虾（2斤）', price: 138 },
  { id: 'mt_coffee', cat: '奶茶', shop: '云顶手作冰美式与甜品屋', rating: '4.8', sales: '月售 980+', time: '20分钟', fee: '免配送费', hours: 'day', item: '生椰拿铁双杯 + 草莓千层切件', price: 56 },
  { id: 'mt_adult_silk', cat: '深夜急送', shop: '24H 秘密花园 · 丝袜与情趣闪送', rating: '5.0', sales: '月售 2100+', time: '19分钟隐私达', fee: '保密包装免邮', hours: 'all', item: '8D超薄油亮黑丝 + 蕾丝吊带袜礼盒', price: 98 },
  { id: 'mt_adult_kit', cat: '深夜急送', shop: '24H 秘密花园 · 成人用品隐私专送', rating: '4.9', sales: '月售 1860+', time: '16分钟隐私达', fee: '保密包装免邮', hours: 'all', item: '冈本001礼盒 + 水溶性润滑 + 延时湿巾', price: 128 },
  { id: 'mt_flower', cat: '深夜急送', shop: '沿街栀子花店（同城急送）', rating: '4.9', sales: '月售 640+', time: '25分钟', fee: '专车配送', hours: 'all', item: '19朵黑骑士红玫瑰手捧花 + 手写卡片', price: 168 },
  { id: 'mt_billiard', cat: '娱乐', shop: '皇冠台球俱乐部（解放路二楼）', propKey: 'billiard_hall', rating: '4.8', sales: '月售 410+', time: '到店核销', fee: '随时退', hours: 'all', item: '二楼静谧磨砂包房 2 小时券（含冷饮）', price: 120 },
  { id: 'mt_ktv', cat: '娱乐', shop: '金色年华量贩KTV（老城店）', propKey: 'golden_years_ktv', rating: '4.7', sales: '月售 520+', time: '到店核销', fee: '免预约', hours: 'night', item: '中包欢唱3小时 + 果盘 + 一打冰啤', price: 248 },
  { id: 'mt_spa', cat: '足疗', shop: '龙腾足道影院养生馆', propKey: 'longteng_spa', rating: '4.9', sales: '月售 630+', time: '到店核销', fee: '免预约', hours: 'all', item: '暖光单间精油足浴 70 分钟加钟券', price: 268 },
  { id: 'mt_silk_club', cat: '足疗', shop: '滨河丝足养生会馆（私密预约）', propKey: 'silk_club', rating: '4.9', sales: '月售 390+', time: '私密通道', fee: 'VIP留房', hours: 'night', item: '暗格丝足舒缓 SPA 90 分钟尊享券', price: 388 },
  { id: 'mt_bar', cat: '娱乐', shop: '夜巴黎 LiveHouse 酒吧', propKey: 'paris_bar', rating: '4.7', sales: '月售 320+', time: '到店核销', fee: '卡座预留', hours: 'night', item: '靠墙卡座起泡酒 + 果盘骰盅套餐', price: 580 },
  { id: 'mt_hotel', cat: '酒店', shop: '云顶江景壹号行政公馆', propKey: 'yunding_suite', rating: '5.0', sales: '月售 290+', time: '即刻入住', fee: '极速确认', hours: 'all', item: '江景落地窗私人套房（过夜房）', price: 398 },
]);

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'checked' || k === 'hidden') {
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
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

export function isCountyPhoneModel(model) {
  const cardId = String(model?.session?.cardId || model?.contract?.cardId || '').toLowerCase();
  const devType = String(model?.contract?.deviceType || '').toLowerCase();
  return cardId === 'jinhe.modern.county' || devType === 'ninebot_phone';
}

export function isModernSocialPhoneModel(model) {
  const devType = String(model?.contract?.deviceType || '').toLowerCase();
  if (devType === 'ledger' || devType === 'terminal') return false;
  return isCountyPhoneModel(model) || devType === 'uniphone' || devType === 'phone';
}

export function extractPlayerCashNumber(model) {
  const accounts = Array.isArray(model?.wallet?.accounts) ? model.wallet.accounts : [];
  for (const acc of accounts) {
    if (typeof acc?.balanceMinor === 'number' && Number.isFinite(acc.balanceMinor)) {
      return Math.round(acc.balanceMinor / 100);
    }
    const num = Number(String(acc?.balanceText || '').replace(/[^\d.-]/g, ''));
    if (Number.isFinite(num)) return Math.round(num);
  }
  return null;
}

function readLocalJson(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, val) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(val));
  } catch { return false; }
  return true;
}

async function compressUploadImage(blob) {
  if (!blob || !blob.size) throw new Error('图片为空');
  const img = new Image();
  const objUrl = URL.createObjectURL(blob);
  try {
    img.src = objUrl;
    try { await img.decode(); } catch { throw new Error('图片无法解码'); }
    const maxEdge = 1080;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function listCountyGirlGallery(girlName) {
  const clean = String(girlName || '').replace(/^\d+_/, '').trim();
  if (!clean) return [];
  const items = Array.isArray(COUNTY_BUILTIN_PORTRAIT_MANIFEST?.items)
    ? COUNTY_BUILTIN_PORTRAIT_MANIFEST.items
    : [];
  const out = [];
  for (const it of items) {
    const ch = String(it.character || '').replace(/^\d+_/, '').trim();
    if (ch !== clean) continue;
    out.push({
      id: it.id,
      file: it.file || '',
      title: String(it.title || it.slot || '造型').replace(/^C\d+_/, ''),
      url: `${COUNTY_PORTRAIT_BASE_URL}/${it.file}`,
    });
  }
  if (out.length === 0) {
    const fallback = resolveCountyBuiltinPortrait(clean);
    if (fallback) out.push({ id: `${clean}:default`, file: '', title: '默认立绘', url: fallback });
  }
  return out;
}

export function createCountyPhoneController(options = {}) {
  let instance;
  let stamp;
  const current = () => options.api?.phone?.countyScope?.();
  const use = () => {
    const scope = current();
    const next = scope?.stamp ?? '';
    if (!instance || stamp !== next) {
      stamp = next;
      const alive = () => next === (current()?.stamp ?? '');
      const guarded = (fn) => (...args) => alive() && fn?.(...args);
      const controller = buildController({
        ...options,
        alive,
        scope,
        onToast: guarded(options.onToast),
        onFillInput: guarded(options.onFillInput),
        onCloseApp: guarded(options.onCloseApp),
        onOpenHub: guarded(options.onOpenHub),
        onOpenApp: guarded(options.onOpenApp),
      });
      instance = { controller, guarded };
    }
    return instance;
  };
  return {
    getCountyExtraApps: (model) => use(model).controller.getCountyExtraApps(model),
    isFullscreenApp: (id) => use().controller.isFullscreenApp(id),
    renderCountyApp(id, model, refresh) {
      const { controller, guarded } = use(model);
      return controller.renderCountyApp(id, model, guarded(refresh));
    },
    renderCountyAlbumApp(model, refresh, opts) {
      const { controller, guarded } = use(model);
      return controller.renderCountyAlbumApp(model, guarded(refresh), opts);
    },
    appendSnapshot: (snap) => use().controller.appendSnapshot(snap),
  };
}

function buildController({
  scope,
  alive,
  api = null,
  onToast = () => {},
  onFillInput = null,
  onOpenWechatThread = null,
  onCloseApp = null,
  onOpenHub = null,
  onOpenApp = null,
  getDoc = () => (typeof document !== 'undefined' ? document : null),
} = {}) {
  const photos = SNAPSHOTS_STORAGE_KEY + ':' + scope?.key;

  function getScopeKey(model) {
    return (
      scope?.key
      || model?.countyScope?.key
      || `${model?.session?.cardId || 'jinhe.modern.county'}::${model?.session?.chatKey || 'default'}::${model?.session?.branchKey || 'main'}`
    );
  }

  let paying = false;
  async function pay(model, input, summary, rerender, success) {
    if (paying || !alive()) return;
    paying = true;
    try {
      const quote = await api.phone.previewPayment(input);
      if (!alive()) return;
      if (!quote.ok) return onToast(quote.error.message, 'warning');
      const doc = getDoc();
      const anchor = doc?.querySelector?.('.jh-phone-screen') || doc?.body;
      const confirmed = anchor
        ? await openConfirmSheet(anchor, {
            title: `确认付款 ¥${quote.data.amount / 100}`,
            details: [summary, `当前现金余额：¥${quote.data.balance}`],
            confirmText: '确认支付',
          })
        : true;
      if (!confirmed || !alive()) return;
      const paid = await api.phone.confirmPayment(quote.data.id);
      if (!alive()) return;
      if (paid.ok) {
        await success?.();
        onToast(`已付 ¥${paid.data.amount / 100} · 余额 ¥${paid.data.balance}`, 'info');
      } else {
        onToast(paid.error.message, 'warning');
      }
      const next = await api.phone.getStateModel();
      if (alive() && next.ok) {
        Object.assign(model, next.data);
        rerender();
      }
    } finally {
      paying = false;
    }
  }

  // 美团状态
  let meituanCat = '全部';
  let meituanSearchQuery = '';
  let meituanAiItems = [];
  let meituanAiBusy = false;
  let meituanRecipient = '自己用';

  // 更多 30 平台社交渲染中心状态
  let socialHubPlatform = 'zhihu';
  let socialHubBusy = false;
  const socialHubAiPosts = new Map();

  // 相机 & 相册（分页 + 搜索 + 场景筛选 + 废图箱）& 金河江湖三合一当前页签
  let jianghuTab = 'garage'; // 'garage' | 'underworld' | 'night_shop'
  let cameraSubject = 'girl';
  let cameraGirl = '';
  let cameraAngle = '氛围抓拍';
  let cameraBusy = false;
  let albumTab = 'session';
  let directorySelectedGirl = '';
  let directoryTierFilter = 'all';
  let directorySearch = '';
  let directoryPageLimit = 40;
  let blacklistClearArmed = false;

  const gameplayApps = createCountyGameplayAppsController({
    api,
    onToast,
    onFillInput,
    getDoc,
  });

  let lastCastStamp = '';
  function visibleCast() {
    const cast = api?.countyControl?.getPresetVisibility?.();
    if ((cast?.stamp || '') !== lastCastStamp) {
      lastCastStamp = cast?.stamp || '';
      socialHubAiPosts.clear();
      directorySelectedGirl = cameraGirl = '';
    }
    return api?.countyControl?.getPresetFilter?.();
  }

  function getCandidateGirls(model) {
    const filter = visibleCast();
    const seen = new Set();
    const list = [];
    for (const c of Array.isArray(model?.contacts) ? model.contacts : []) {
      const nm = String(c?.name || '').trim();
      if (!nm || seen.has(nm)) continue;
      seen.add(nm);
      list.push({
        name: nm,
        present: Boolean(c.present),
        favor: c.favor ?? null,
        portrait: resolveCountyBuiltinPortrait(nm),
      });
    }
    if (isCountyPhoneModel(model)) {
      for (const nm of Object.keys(COUNTY_DEFAULT_PORTRAITS)) {
        if (seen.has(nm)) continue;
        seen.add(nm);
        list.push({
          name: nm,
          present: false,
          favor: null,
          portrait: resolveCountyBuiltinPortrait(nm),
        });
      }
    }
    const removed = api?.countyControl?.getPresetVisibility?.()?.people?.filter((p) => p.deleted) || [];
    return list.filter((g) => !filter?.blocked(g) && !removed.some((p) => p.name === g.name));
  }

  const girlPhotoCursor = new Map();

  function pickGirlR2Photos(girlName, { preferTier = 'ecchi', count = 3, excludeUrls = null } = {}) {
    const clean = String(girlName || '').replace(/^\d+_/, '').trim();
    if (!clean) return [];
    const order = preferTier === 'nsfw'
      ? ['nsfw', 'ecchi', 'cosplay', 'sfw']
      : preferTier === 'sfw'
        ? ['sfw', 'ecchi', 'cosplay']
        : preferTier === 'cosplay'
          ? ['cosplay', 'ecchi', 'sfw']
          : ['ecchi', 'cosplay', 'sfw'];
    const pool = [];
    const seen = new Set();
    for (const tier of order) {
      const res = api?.media?.queryPack?.({
        cardId: 'jinhe.modern.county',
        character: clean,
        tier,
        allowNsfw: true,
        limit: 80,
      });
      if (res?.ok && Array.isArray(res.data)) {
        for (const it of res.data) {
          if (!it?.url || seen.has(it.url)) continue;
          seen.add(it.url);
          pool.push(it.url);
        }
      }
    }
    if (pool.length === 0) {
      const fb = resolveCountyBuiltinPortrait(clean);
      if (fb) pool.push(fb);
    }
    if (pool.length === 0) return [];
    const cursorKey = `${clean}::${preferTier}`;
    const start = girlPhotoCursor.get(cursorKey) || 0;
    const rotated = [];
    for (let i = 0; i < pool.length; i += 1) {
      rotated.push(pool[(start + i) % pool.length]);
    }
    const urls = [];
    const excluded = excludeUrls instanceof Set ? excludeUrls : null;
    for (const u of rotated) {
      if (excluded && excluded.has(u)) continue;
      urls.push(u);
      if (excluded) excluded.add(u);
      if (urls.length >= count) break;
    }
    if (urls.length < count) {
      for (const u of rotated) {
        if (urls.includes(u)) continue;
        urls.push(u);
        if (urls.length >= count) break;
      }
    }
    girlPhotoCursor.set(cursorKey, (start + Math.max(1, urls.length)) % Math.max(1, pool.length));
    return urls.slice(0, count);
  }

  function pickAnyR2Photos({ preferTier = 'ecchi', count = 8 } = {}) {
    const order = preferTier === 'nsfw'
      ? ['nsfw', 'ecchi', 'cosplay', 'sfw']
      : preferTier === 'cosplay'
        ? ['cosplay', 'ecchi', 'sfw']
        : ['ecchi', 'cosplay', 'sfw'];
    const urls = [];
    const seen = new Set();
    for (const tier of order) {
      const res = api?.media?.queryPack?.({
        cardId: 'jinhe.modern.county',
        tier,
        allowNsfw: true,
        limit: 120,
      });
      if (res?.ok && Array.isArray(res.data)) {
        const list = res.data.slice();
        for (let i = 0; i < list.length && urls.length < count; i += 1) {
          const it = list[(i * 7 + 3) % list.length];
          if (!it?.url || seen.has(it.url)) continue;
          seen.add(it.url);
          urls.push(it.url);
        }
        if (urls.length >= count) break;
      }
    }
    if (urls.length === 0) {
      for (const u of Object.values(COUNTY_DEFAULT_PORTRAITS)) {
        if (u && !seen.has(u)) {
          seen.add(u);
          urls.push(u);
          if (urls.length >= count) break;
        }
      }
    }
    return urls.slice(0, count);
  }

  function getParsedPlatformFeed(model, platformIds = []) {
    const set = new Set(platformIds);
    return (Array.isArray(model?.feedItems) ? model.feedItems : []).filter((it) => set.has(it.platformId));
  }

  const weiboTieba = createWeiboTiebaController({
    api,
    getScopeKey,
    alive,
    visibleCast,
    getCandidateGirls,
    pickGirlR2Photos,
    pickAnyR2Photos,
    getParsedPlatformFeed,
    onToast,
    onFillInput,
    onOpenWechatThread,
    getDoc,
  });

  const xhsDouyin = createXhsDouyinController({
    api,
    getScopeKey,
    alive,
    visibleCast,
    getCandidateGirls,
    pickGirlR2Photos,
    pickAnyR2Photos,
    extractCash: extractPlayerCashNumber,
    payAction: pay,
    onToast,
    onFillInput,
    onOpenWechatThread,
    onCloseApp,
    getDoc,
  });

  const overseasApps = createOverseasAppsController({
    api,
    getScopeKey,
    alive,
    visibleCast,
    getCandidateGirls,
    pickGirlR2Photos,
    pickAnyR2Photos,
    onToast,
    onFillInput,
    onOpenWechatThread,
    getDoc,
  });

  function getCountyExtraApps(model) {
    if (!isModernSocialPhoneModel(model)) return [];
    const county = isCountyPhoneModel(model);
    const list = [
      { id: 'app_weibo', title: '微博', icon: '👁', badge: 0, builtIn: true, group: 'social', brand: 'weibo' },
      { id: 'app_tieba', title: '金河县吧', icon: '🐾', badge: 0, builtIn: true, group: 'social', brand: 'tieba' },
      { id: 'app_xhs', title: '小红书', icon: '📕', badge: 0, builtIn: true, group: 'social', brand: 'xhs' },
      { id: 'app_douyin', title: '抖音直播', icon: '🎵', badge: 0, builtIn: true, group: 'social', brand: 'douyin' },
      { id: 'app_meituan', title: '美团外卖', icon: '🛵', badge: 0, builtIn: true, group: 'social', brand: 'meituan' },
      { id: 'app_twitter', title: 'X 推特', icon: '𝕏', badge: 0, builtIn: true, group: 'overseas', brand: 'twitter' },
      { id: 'app_ins', title: 'Instagram', icon: '📸', badge: 0, builtIn: true, group: 'overseas', brand: 'ins' },
      { id: 'app_porn', title: 'JinheHub', icon: '🔞', badge: 0, builtIn: true, group: 'overseas', brand: 'porn' },
    ];
    if (county) {
      list.push({ id: 'app_jianghu', title: '金河江湖', icon: '⚡', badge: 0, builtIn: true, group: 'underworld', brand: 'jianghu' });
      list.push({ id: 'app_camera', title: '随身相机', icon: '📷', badge: 0, builtIn: true, group: 'social', brand: 'camera' });
      list.push({ id: 'app_var_console', title: '调卡变量', icon: '🎛️', badge: 0, builtIn: true, group: 'social', brand: 'console' });
    }
    return list;
  }

  function isFullscreenApp(appId) {
    return appId === 'app_douyin' || appId === 'app_camera';
  }

  function removeSnapshot(target) {
    if (!scope?.key || !alive()) return false;
    const cur = readLocalJson(photos, []);
    if (!Array.isArray(cur) || cur.length === 0) return false;
    const tid = target?.id;
    const turl = target?.url;
    let removed = false;
    const next = cur.filter((row) => {
      if (!removed && ((tid && row?.id === tid) || (!tid && turl && row?.url === turl))) {
        removed = true;
        return false;
      }
      return true;
    });
    if (!removed) return false;
    writeLocalJson(photos, next);
    return true;
  }

  function appendSnapshot(snap) {
    if (!scope?.key || !alive()) return null;
    const cur = readLocalJson(photos, []);
    const next = [{ ...snap, answer: scope.answer }, ...(Array.isArray(cur) ? cur : [])].slice(0, 24);
    if (!writeLocalJson(photos, next)) {
      onToast('相册空间不足，照片未保存', 'warning');
      return null;
    }
    return next;
  }

  // ==================== 5. 升级版「美团外卖 & 深夜隐私急送」App ====================
  function renderMeituanApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-meituan', dataset: { nativeApp: 'meituan' } });
    const girls = (model?.countyPhone?.people || []).filter((g) => g.friend && g.delivery && !visibleCast()?.blocked(g));
    if(!girls.some(g=>g.name===meituanRecipient))meituanRecipient='自己用';
    const cash = model.countyPhone?.cash ?? extractPlayerCashNumber(model);

    // 读取名下已买下的物业标识
    let ownedSet = new Set();
    try {
      const mvu = api?.countyControl?.getMvuSnapshot?.()?.data;
      const props = mvu?.ownedProperties || mvu?.properties || [];
      if (Array.isArray(props)) ownedSet = new Set(props.map((x) => String(x?.id || x || '')));
    } catch {}

    const timeText = String(model?.statusBar?.timeText || '22:00');
    const hourMatch = timeText.match(/(\d{1,2}):\d{2}/);
    const curHour = hourMatch ? Number(hourMatch[1]) : 22;
    const isNight = curHour >= 18 || curHour < 6;

    const parseAiShopItems = (res) => {
      if (Array.isArray(res?.items)) return res.items;
      if (Array.isArray(res?.data?.items)) return res.data.items;
      if (Array.isArray(res?.products)) return res.products;
      const raw = String(res?.text || res?.data?.text || '').trim();
      if (!raw) return [];
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      const tryParse = (s) => {
        try {
          const obj = JSON.parse(s);
          if (Array.isArray(obj)) return obj;
          if (Array.isArray(obj?.items)) return obj.items;
          if (Array.isArray(obj?.products)) return obj.products;
          if (Array.isArray(obj?.goods)) return obj.goods;
          if (Array.isArray(obj?.results)) return obj.results;
        } catch {}
        return null;
      };
      const direct = tryParse(cleaned);
      if (direct) return direct;
      const mArr = cleaned.match(/\[[\s\S]*\]/);
      if (mArr) {
        const arr = tryParse(mArr[0]);
        if (arr) return arr;
      }
      const mObj = cleaned.match(/\{[\s\S]*\}/);
      if (mObj) {
        const obj = tryParse(mObj[0]);
        if (obj) return obj;
      }
      return [];
    };

    const runAiCountySearch = async (queryText) => {
      const q = String(queryText || meituanSearchQuery || '').trim() || (isNight ? '金河深夜特色外卖与惊喜好物' : '金河本地特色外卖与热门好物');
      meituanSearchQuery = q;
      if (meituanAiBusy) return;
      if (typeof api?.phone?.requestUniversalFeedBatch !== 'function') {
        onToast('当前环境未挂载 AI 搜货接口，仅筛选本地店铺', 'warning');
        rerender();
        return;
      }
      meituanAiBusy = true;
      rerender();
      try {
        const res = await api.phone.requestUniversalFeedBatch({
          platform: 'shop_search',
          kind: 'shop_search',
          genre: 'modern',
          cardName: '金河县',
          world: '金河县',
          place: model?.statusBar?.placeName || '解放路',
          searchQuery: q,
        });
        if (!alive()) return;
        const list = parseAiShopItems(res);
        if (!res?.ok || !list.length) {
          const errMsg = typeof res?.error === 'string' ? res.error : res?.error?.message;
          onToast(errMsg || `AI 未搜到「${q}」相关商品，请检查模型设置`, 'warning');
          return;
        }
        meituanAiItems = list.slice(0, 8).map((it, idx) => ({
          id: `mt_ai_${Date.now()}_${idx}`,
          shop: String(it.shop || it.store || it.author || '金河严选小店').slice(0, 24),
          item: String(it.name || it.title || it.item || `${q}精选`).slice(0, 32),
          price: String(it.price || '¥58').slice(0, 16),
          eta: String(it.eta || '35分钟送达').slice(0, 16),
          emoji: String(it.emoji || '🛍️').slice(0, 4),
          desc: String(it.desc || it.summary || it.description || '').slice(0, 80),
          specs: Array.isArray(it.specs) ? it.specs.slice(0, 4) : [],
          reviews: Array.isArray(it.reviews) ? it.reviews.slice(0, 2) : [],
        }));
        onToast(`AI 全城搜货完成，找到 ${meituanAiItems.length} 件「${q}」相关商品`, 'info');
      } catch (err) {
        if (alive()) onToast(err?.message || 'AI 搜货请求异常', 'warning');
      } finally {
        meituanAiBusy = false;
        if (alive()) rerender();
      }
    };

    const searchInp = h(doc, 'input', {
      type: 'text',
      className: 'jh-tb-search-inp',
      value: meituanSearchQuery,
      placeholder: '搜全城好物/外卖/礼物，想买什么搜什么…',
      onInput: (e) => { meituanSearchQuery = e.target.value; },
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const q = String(searchInp.value || '').trim();
          meituanSearchQuery = q;
          const localHits = MEITUAN_STORES.filter((s) => !q || `${s.shop}${s.item}${s.cat}`.includes(q));
          if (q && localHits.length === 0) void runAiCountySearch(q);
          else rerender();
        }
      },
    });

    wrap.appendChild(
      h(doc, 'div', { className: 'jh-mt-header' }, [
        h(doc, 'div', { className: 'jh-mt-loc-row' }, [
          h(doc, 'strong', { text: `金河县 · ${model?.statusBar?.placeName || '解放路'} · ${isNight ? '夜场高峰' : '日间营业'}` }),
          cash !== null ? h(doc, 'span', { className: 'jh-mt-cash', text: `余额 ¥${cash}` }) : null,
        ]),
        h(doc, 'div', { className: 'jh-tb-search-row' }, [
          searchInp,
          h(doc, 'button', {
            type: 'button',
            className: 'jh-tb-search-btn',
            disabled: meituanAiBusy,
            text: meituanAiBusy ? '搜货中…' : '✨ AI搜货',
            onClick: () => void runAiCountySearch(searchInp.value),
          }),
        ]),
        h(doc, 'div', { className: 'jh-tb-hot-row' }, ['小龙虾', '鲜花', '红酒', '丝袜', '感冒药', '手机壳'].map((kw) =>
          h(doc, 'button', {
            type: 'button',
            className: 'jh-tb-hot-chip',
            text: kw,
            onClick: () => {
              meituanSearchQuery = kw;
              void runAiCountySearch(kw);
            },
          }),
        )),
        h(doc, 'div', { className: 'jh-mt-cats' }, ['全部', '夜宵', '奶茶', '深夜急送', '娱乐', '足疗', '酒店'].map((c) =>
          h(doc, 'button', {
            type: 'button',
            className: `jh-mt-cat${meituanCat === c ? ' is-active' : ''}`,
            text: c,
            onClick: () => { meituanCat = c; rerender(); },
          }),
        )),
      ]),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });

    const recRow = h(doc, 'div', { className: 'jh-phone-chip-row is-scroll' });
    for (const r of ['自己用', ...girls.slice(0, 8).map((g) => g.name)]) {
      recRow.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: `jh-phone-chip${meituanRecipient === r ? ' is-active' : ''}`,
          text: r === '自己用' ? '收货：自己' : `帮点给 ${r}`,
          onClick: () => { meituanRecipient = r; rerender(); },
        }),
      );
    }
    scroll.appendChild(recRow);

    if (meituanAiItems.length > 0) {
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-mt-ai-head' }, [
          h(doc, 'span', { className: 'jh-phone-section-title', text: `✨ AI 全城搜货结果 · 「${meituanSearchQuery}」(${meituanAiItems.length})` }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '清空搜索',
            onClick: () => { meituanAiItems = []; meituanSearchQuery = ''; rerender(); },
          }),
        ]),
      );
      for (const ai of meituanAiItems) {
        scroll.appendChild(
          h(doc, 'div', { className: 'jh-mt-store-card is-ai-item' }, [
            h(doc, 'div', { className: 'jh-mt-store-top' }, [
              h(doc, 'strong', { text: `${ai.emoji} ${ai.item}` }),
              h(doc, 'span', { className: 'jh-mt-rating', text: ai.price }),
            ]),
            h(doc, 'div', { className: 'jh-mt-store-meta', text: `${ai.shop} · ${ai.eta}${ai.specs.length ? ` · 规格：${ai.specs.join('/')}` : ''}` }),
            ai.desc ? h(doc, 'div', { className: 'jh-phone-row-sub', text: ai.desc }) : null,
            ai.reviews.length ? h(doc, 'div', { className: 'jh-phone-row-sub', text: `💬 买家评：${ai.reviews[0]}` }) : null,
            h(doc, 'div', { className: 'jh-gp-pills' }, [
              h(doc, 'button', {
                type: 'button',
                className: 'jh-mt-order-btn',
                text: meituanRecipient === '自己用' ? `${ai.price} 下单` : `🎁 ${ai.price} 送给 ${meituanRecipient}`,
                onClick: () => {
                  if (!alive()) return;
                  const priceMatch = String(ai.price || '').match(/(\d+(?:\.\d+)?)/);
                  const unitPrice = Math.max(1, Math.round(Number(priceMatch?.[1]) || 38));
                  const targetDesc = meituanRecipient === '自己用'
                    ? `（我在手机上搜到${ai.shop}的「${ai.item}」（¥${unitPrice}，${ai.eta}），顺手下单买了一份。）`
                    : `（我在手机上特意挑了${ai.shop}的「${ai.item}」（¥${unitPrice}），下单直接闪送给${meituanRecipient}。）`;
                  if (model.countyPhone?.money) {
                    const target = girls.filter((g) => g.name === meituanRecipient);
                    if (meituanRecipient !== '自己用' && target.length !== 1) return onToast('请重新选择唯一的收货人', 'warning');
                    return pay(
                      model,
                      { kind: 'meal', sku: ai.id, actorId: target[0]?.id || '', item: `${ai.shop}·${ai.item}`, amount: unitPrice * 100 },
                      `${ai.item} · ${meituanRecipient} · ${model.countyPhone.place || '当前地点'} · ${ai.eta}`,
                      rerender,
                      () => {
                        onFillInput?.(targetDesc);
                        pushPhoneNotification(scopeKey, {
                          appId: 'app_meituan',
                          tag: '美团闪送',
                          title: `商家已接单 · ${ai.shop}`,
                          preview: `${ai.item}（¥${unitPrice}）· ${meituanRecipient === '自己用' ? ai.eta : `送给 ${meituanRecipient}`}`,
                        });
                      },
                    );
                  }
                  onFillInput?.(targetDesc);
                  onToast('已将订单剧情填入酒馆输入框', 'info');
                },
              }),
            ]),
          ]),
        );
      }
    }

    // 实时配送进度追踪卡
    const orders = (model.countyPhone?.orders || []).map(order=>{
      const store=MEITUAN_STORES.find(s=>s.id===order.sku);
      return store?{...order,shop:store.shop,item:store.item}:order;
    });
    const trackedOrders = orders.slice(0, 3);
    if (trackedOrders.length > 0) {
      scroll.appendChild(h(doc, 'div', { className: 'jh-phone-section-title', text: '订单实时进度' }));
      for (const ord of trackedOrders) {
        const stageIdx = ord.progress==='placed'?0:ord.progress==='shipping'?1:2;
        const stageLabels = ['商家已接单', '骑手配送中', ord.progress==='voucher'?'已付款 · 到店使用':'已送达'];
        scroll.appendChild(
          h(doc, 'div', { className: 'jh-mt-track-card' }, [
            h(doc, 'div', { className: 'jh-mt-store-top' }, [
              h(doc, 'strong', { text: `${ord.item}（¥${ord.price}）` }),
              h(doc, 'span', { className: 'jh-mt-rating', text: stageLabels[stageIdx] }),
            ]),
            h(doc, 'div', { className: 'jh-mt-store-meta', text: `${ord.shop} · 收货人：${ord.recipient}` }),
            h(doc, 'div', { className: 'jh-mt-progress' }, [
              h(doc, 'span', { className: 'jh-mt-progress-fill', style: `width:${stageIdx === 2 ? 100 : stageIdx === 1 ? 66 : 33}%` }),
            ]),
          ]),
        );
      }
    }

    const canGift = meituanRecipient === '自己用';
    const qFilter = String(meituanSearchQuery || '').trim().toLowerCase();
    const filtered = (meituanCat === '全部' ? MEITUAN_STORES : MEITUAN_STORES.filter((s) => s.cat === meituanCat))
      .filter((s) => !qFilter || `${s.shop}${s.item}${s.cat}`.toLowerCase().includes(qFilter));
    for (const s of filtered) {
      const selfOnly=!canGift&&!['mt_noodle','mt_tea','mt_bbq','mt_crayfish','mt_coffee','mt_flower'].includes(s.id);
      const isOwned = Boolean(s.propKey && ownedSet.has(s.propKey));
      const hoursBadge = s.hours === 'night' && !isNight
        ? '晚间热门'
        : s.cat === '深夜急送'
          ? '隐私闪送'
          : isOwned
            ? '自家产业'
            : `★ ${s.rating}`;
      scroll.appendChild(
        h(doc, 'div', { className: `jh-mt-store-card${isOwned ? ' is-owned' : ''}` }, [
          h(doc, 'div', { className: 'jh-mt-store-top' }, [
            h(doc, 'strong', { text: s.shop }),
            h(doc, 'span', { className: 'jh-mt-rating', text: hoursBadge }),
          ]),
          h(doc, 'div', { className: 'jh-mt-store-meta', text: `${s.sales} · ${s.time} · ${s.fee}` }),
          h(doc, 'div', { className: 'jh-mt-store-item' }, [
            h(doc, 'span', { text: s.item }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-mt-order-btn',
              disabled:selfOnly,
              text: selfOnly?'仅限自用':`¥${s.price} 下单`,
              onClick: () => {
                if (!alive()) return;
                if (model.countyPhone?.money) {
                  const target = girls.filter((g) => g.name === meituanRecipient);
                  if (meituanRecipient !== '自己用' && target.length !== 1) return onToast('请重新选择唯一的收货人', 'warning');
                  const extraFee = s.id === 'mt_tea' ? 2 : 0;
                  return pay(
                    model,
                    { kind: 'meal', sku: s.id, actorId: target[0]?.id || '', item: s.item, amount: (s.price + extraFee) * 100 },
                    `${s.item} · ${meituanRecipient} · ${model.countyPhone.place || '当前地点'} · ${s.fee}`,
                    rerender,
                    () => {
                      const dispatching=/分钟/.test(s.time);
                      pushPhoneNotification(scopeKey, {
                        appId: 'app_meituan',
                        tag: '美团外卖',
                        title: `商家已接单 · ${s.shop}`,
                        preview: dispatching ? `${s.item} · 预计 ${s.time}` : `${s.item} · 到店使用`,
                      });
                    },
                  );
                }
                onFillInput?.(`（我正在看${s.shop}的「${s.item}」，还没下单。）`);
                onToast('只填入了意向，未下单、未扣款', 'info');
              },
            }),
          ]),
        ]),
      );
    }

    const recentOrders = orders.slice(3);
    if (Array.isArray(recentOrders) && recentOrders.length > 0) {
      scroll.appendChild(h(doc, 'div', { className: 'jh-phone-section-title', text: `卡内历史订单（${recentOrders.length}）` }));
      for (const ord of recentOrders.slice(0, 3)) {
        scroll.appendChild(
          h(doc, 'div', { className: 'jh-phone-card-row' }, [
            h(doc, 'div', { className: 'jh-phone-row-main' }, [
              h(doc, 'strong', { text: `${ord.item || ord.name} · ¥${ord.price}` }),
              h(doc, 'span', { className: 'jh-phone-row-sub', text: `${ord.shop} · ${ord.recipient}` }),
            ]),
          ]),
        );
      }
    }

    wrap.appendChild(scroll);
    return wrap;
  }

  // ==================== 6. 全网 30 平台社交渲染中心 ====================
  function renderSocialHubApp(model, rerender) {
    const doc = getDoc();
    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-hub', dataset: { nativeApp: 'social_hub' } });

    const featuredIds = ['zhihu', 'bilibili', 'douban', 'xianyu', 'taobao', 'qq', 'music', 'news', 'police', 'x'];
    const platforms = featuredIds.map((id) => SOCIAL_PLATFORMS.find((p) => p.id === id)).filter(Boolean);

    const pillBar = h(doc, 'div', { className: 'jh-phone-chip-row is-scroll jh-hub-pills' });
    for (const p of platforms) {
      pillBar.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: `jh-phone-chip${socialHubPlatform === p.id ? ' is-active' : ''}`,
          text: p.label,
          onClick: () => { socialHubPlatform = p.id; rerender(); },
        }),
      );
    }
    wrap.appendChild(pillBar);

    const curPlat = SOCIAL_PLATFORMS.find((p) => p.id === socialHubPlatform) || { id: socialHubPlatform, label: socialHubPlatform };
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-tb-subbar' }, [
        h(doc, 'span', { text: `${curPlat.label} · 社交卡片原生渲染` }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-wb-ai-btn',
          disabled: socialHubBusy,
          text: socialHubBusy ? 'AI生成中…' : `AI刷${curPlat.label}`,
          onClick: async () => {
            if (socialHubBusy) return;
            socialHubBusy = true;
            rerender();
            try {
              const res = await api?.phone?.generateSocialAppFeed?.({ appId: curPlat.id });
              if (!alive()) return;
              if (!res?.ok) {
                onToast(res?.error?.message || `AI 刷新${curPlat.label}失败`, 'error');
                return;
              }
              const posts = res.data?.payload?.posts || [];
              if (posts.length > 0) {
                const existing = socialHubAiPosts.get(curPlat.id) || [];
                socialHubAiPosts.set(curPlat.id, [...posts, ...existing].slice(0, 12));
                onToast(`${curPlat.label}已刷新 ${posts.length} 条真实剧情内容`, 'info');
              }
            } finally {
              socialHubBusy = false;
              rerender();
            }
          },
        }),
      ]),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
    const parsedFromChat = getParsedPlatformFeed(model, [curPlat.id]);
    const aiPosts = socialHubAiPosts.get(curPlat.id) || [];

    for (const item of parsedFromChat) {
      const cardEl = renderSocialCardElement({
        platformId: curPlat.id,
        platformLabel: curPlat.label,
        category: curPlat.category || 'community',
        title: item.title || curPlat.label,
        subtitle: '来自剧情正文实时解析',
        entries: [{ sender: item.platformLabel, text: item.preview || '' }],
      }, { doc });
      if (cardEl) scroll.appendChild(cardEl);
    }

    for (const p of aiPosts) {
      const entries = [{ sender: p.author || curPlat.label, text: p.content || '' }];
      if (Array.isArray(p.comments)) {
        for (const c of p.comments.slice(0, 2)) entries.push({ sender: c.user || '网友', text: c.text || '', replyLevel: 1 });
      }
      const cardEl = renderSocialCardElement({
        platformId: curPlat.id,
        platformLabel: curPlat.label,
        category: curPlat.category || 'community',
        title: p.title || p.author || curPlat.label,
        subtitle: p.timeLabel || 'AI 实时剧情动态',
        entries,
        metaStats: p.stats ? [{ key: '', value: String(p.stats) }] : [],
      }, { doc });
      if (cardEl) scroll.appendChild(cardEl);
    }

    if (parsedFromChat.length === 0 && aiPosts.length === 0) {
      scroll.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: `「${curPlat.label}」暂无已同步帖子，点击上方「AI刷${curPlat.label}」按当前剧情实时生成。` }));
    }

    wrap.appendChild(scroll);
    return wrap;
  }

  // ==================== 7. 真全屏手机相机（黑底取景器 + 底部大圆白快门） ====================
  function renderCameraApp(model, rerender) {
    const doc = getDoc();
    const body = h(doc, 'div', { className: 'jh-cam-pro', dataset: { nativeApp: 'camera', cameraPro: '1' } });
    const girls = getCandidateGirls(model).filter((g) => g.present);
    if (!girls.length && visibleCast()?.active) cameraSubject = 'scene';
    if (!cameraGirl || !girls.some((g) => g.name === cameraGirl)) {
      cameraGirl = girls[0]?.name || '';
    }
    const placeName = model?.statusBar?.placeName || '解放路夜市';
    const previewUrl = cameraSubject === 'girl' && cameraGirl
      ? resolveCountyBuiltinPortrait(cameraGirl)
      : resolveCountySceneBackdrop({ placeName });
    const recentSnaps = readLocalJson(photos, []);
    const lastSnapUrl = Array.isArray(recentSnaps) && recentSnaps[0]?.url ? recentSnaps[0].url : '';

    body.appendChild(
      h(doc, 'div', { className: 'jh-cam-top' }, [
        h(doc, 'button', {
          type: 'button',
          className: 'jh-cam-pill',
          text: '‹ 桌面',
          onClick: () => onCloseApp?.(),
        }),
        h(doc, 'span', { className: 'jh-cam-live-badge', text: `LIVE · ${placeName}` }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-cam-pill',
          text: cameraSubject === 'girl' ? '切实景' : '切人物',
          onClick: () => {
            cameraSubject = cameraSubject === 'girl' ? 'scene' : 'girl';
            rerender();
          },
        }),
      ]),
    );

    const imageCfg = api?.media?.getConfig?.()?.data || api?.media?.getConfig?.() || null;
    const imageServiceReady = Boolean(
      imageCfg?.enabled
      || imageCfg?.apiKey
      || imageCfg?.comfyUrl
      || imageCfg?.naiKey
      || imageCfg?.provider
      || model?.featureStatus?.imageServiceConfigured
    );
    if (!imageServiceReady) {
      body.appendChild(
        h(doc, 'div', { className: 'jh-v85-camera-guide', dataset: { cameraUnconfigured: '1' } }, [
          h(doc, 'span', { className: 'jh-v85-camera-guide-text', text: '还没有连接生图服务。' }),
          h(doc, 'div', { className: 'jh-v85-actions' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '去设置',
              onClick: () => {
                if (typeof onOpenHub === 'function') onOpenHub('media');
                else onToast('请在大中枢「生图服务」连接后返回随身机相机', 'info');
              },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '从相册选择',
              onClick: () => {
                if (typeof onOpenApp === 'function') onOpenApp('album');
                else onCloseApp?.();
              },
            }),
          ]),
        ]),
      );
    }
    body.appendChild(
      h(doc, 'div', { className: 'jh-cam-finder' }, [
        previewUrl
          ? h(doc, 'img', {
              src: previewUrl,
              alt: '取景框',
              className: 'jh-cam-img',
              onClick: () => openImageLightbox(previewUrl, `${cameraSubject === 'girl' ? cameraGirl : placeName} · ${cameraAngle}`),
            })
          : h(doc, 'div', { className: 'jh-cam-empty', text: '正在对焦当前场景…' }),
        h(doc, 'div', { className: 'jh-cam-grid-lines', 'aria-hidden': 'true' }),
        h(doc, 'div', { className: 'jh-cam-overlay-chips' }, [
          ...(cameraSubject === 'girl' && girls.length > 0
            ? girls.slice(0, 5).map((g) =>
                h(doc, 'button', {
                  type: 'button',
                  className: `jh-cam-chip${cameraGirl === g.name ? ' is-active' : ''}`,
                  text: g.name,
                  onClick: () => { cameraGirl = g.name; rerender(); },
                }),
              )
            : [h(doc, 'span', { className: 'jh-cam-chip is-active', text: `实景 · ${placeName}` })]),
        ]),
      ]),
    );

    body.appendChild(
      h(doc, 'div', { className: 'jh-cam-bottom' }, [
        h(
          doc,
          'div',
          { className: 'jh-cam-modes' },
          ['氛围抓拍', '对镜自拍', '微醺夜景', '近景特写'].map((ang) =>
            h(doc, 'button', {
              type: 'button',
              className: `jh-cam-mode-btn${cameraAngle === ang ? ' is-active' : ''}`,
              text: ang,
              onClick: () => { cameraAngle = ang; rerender(); },
            }),
          ),
        ),
        h(doc, 'div', { className: 'jh-cam-shutter-row' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-cam-thumb-btn',
            title: '查看最近拍摄',
            onClick: () => {
              if (lastSnapUrl) openImageLightbox(lastSnapUrl, recentSnaps[0]?.title || '最新成片');
              else onToast('本局暂无照片，按中间白圆快门拍摄', 'info');
            },
          }, [
            lastSnapUrl ? h(doc, 'img', { src: lastSnapUrl, alt: '成片' }) : h(doc, 'span', { text: '相册' }),
          ]),
          h(doc, 'button', {
            type: 'button',
            className: `jh-cam-shutter${cameraBusy ? ' is-busy' : ''}`,
            disabled: cameraBusy,
            title: '按下快门拍摄并存入本局相册',
            'aria-label': '拍照快门',
            onClick: async () => {
              if (cameraBusy) return;
              cameraBusy = true;
              rerender();
              try {
                const targetName = cameraSubject === 'girl' && cameraGirl ? cameraGirl : placeName;
                let finalUrl = previewUrl;
                if (!model.countyPhone && typeof api?.wanxiang?.generateMomentCg === 'function') {
                  const gen = await api.wanxiang.generateMomentCg({
                    actorId: cameraSubject === 'girl' ? cameraGirl : '',
                    actorName: targetName,
                    sceneSummary: `${placeName} · ${cameraAngle} · 手机随手拍真人实景照片`,
                    tone: 'cinema',
                  });
                  if (!alive()) return;
                  if (gen?.ok && gen.data?.url) finalUrl = gen.data.url;
                }
                if (finalUrl) {
                  if (!appendSnapshot({
                    id: `snap_${Date.now()}`,
                    title: `${targetName} · ${cameraAngle}`,
                    place: placeName,
                    publicScene: cameraSubject !== 'girl',
                    url: finalUrl,
                    timeLabel: model?.statusBar?.timeText || '刚刚',
                  })) return;
                  onToast(`咔嚓！已拍下「${targetName} · ${cameraAngle}」并存入相册`, 'info');
                }
              } finally {
                cameraBusy = false;
                rerender();
              }
            },
          }, [h(doc, 'span', { className: 'jh-cam-shutter-inner' })]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-cam-story-btn',
            text: '入剧情',
            onClick: () => {
              const subjectText = cameraSubject === 'girl' && cameraGirl
                ? `把镜头对准${cameraGirl}，挑了个「${cameraAngle}」的角度按下快门，还把屏幕递过去给她看成片`
                : `举起手机给眼前的「${placeName}」拍了张「${cameraAngle}」的夜景留念`;
              onFillInput?.(`（我掏出手机打开相机，${subjectText}。）`);
            },
          }),
        ]),
      ]),
    );
    return body;
  }

  // ==================== 8. 相册、金河 15 姝图鉴（分页+搜索+标废图）与废图箱 ====================
  async function copyTextToClipboard(text, doc) {
    try {
      if (globalThis.navigator?.clipboard?.writeText) {
        await globalThis.navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      const ok = doc.execCommand?.('copy');
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function downloadBlacklistJson(doc) {
    const payload = exportBlockedPortraitsPayload();
    const jsonText = JSON.stringify(payload, null, 2);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const filename = `jinhe_bad_portraits_${stamp}.json`;
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    return { filename, count: payload.count };
  }

  function renderCountyAlbumApp(model, rerender, { onOpenHub: openHubArg } = {}) {
    const openHub = openHubArg || onOpenHub;
    const doc = getDoc();
    const body = h(doc, 'div', { className: 'jh-phone-body jh-phone-county-album', dataset: { nativeApp: 'album', albumBoundary: 'life_only' } });
    const badCount = getBlockedPortraitCount();

    if (albumTab !== 'session') {
      body.appendChild(
        h(doc, 'div', { className: 'jh-row-actions', style: 'margin-bottom:8px;' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '‹ 返回本局相册',
            onClick: () => { albumTab = 'session'; blacklistClearArmed = false; rerender(); },
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '去大中枢·立绘工坊',
            onClick: () => openHub?.('media'),
          }),
        ]),
      );
    }

    if (albumTab === 'blacklist') {
      const blocked = listBlockedPortraits();
      body.appendChild(
        h(doc, 'div', { className: 'jh-bad-box-bar' }, [
          h(doc, 'div', { className: 'jh-phone-row-sub', text: '被标废图的立绘已全站永久屏蔽。导出清单 JSON 发给我即可批量清理 Cloudflare R2 与 manifest.json。' }),
          h(doc, 'div', { className: 'jh-row-actions' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              disabled: blocked.length === 0,
              text: `复制废图清单 (${blocked.length})`,
              onClick: async () => {
                const payload = exportBlockedPortraitsPayload();
                const ok = await copyTextToClipboard(JSON.stringify(payload, null, 2), doc);
                if (ok) onToast(`已复制 ${payload.count} 条废图清单 JSON 到剪贴板，直接粘贴发我即可清 R2`, 'info');
                else onToast('剪贴板受限，请改点右侧「下载 JSON」', 'error');
              },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              disabled: blocked.length === 0,
              text: '下载 JSON',
              onClick: () => {
                const info = downloadBlacklistJson(doc);
                onToast(`已下载 ${info.filename}（共 ${info.count} 张废图）`, 'info');
              },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              disabled: blocked.length === 0,
              text: blacklistClearArmed ? '确认清空？' : '清空',
              onClick: () => {
                if (!blacklistClearArmed) {
                  blacklistClearArmed = true;
                  rerender();
                  return;
                }
                blacklistClearArmed = false;
                clearPortraitBlacklist();
                onToast('已清空本地废图箱（所有被屏蔽立绘已恢复）', 'info');
                rerender();
              },
            }),
          ]),
        ]),
      );

      if (blocked.length === 0) {
        body.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '废图箱目前为空。在正文立绘卡、右侧 Galgame 竖版立绘或 15 姝图鉴中点「标废图」即可收录到这里。' }));
      } else {
        const listEl = h(doc, 'div', { className: 'jh-bad-box-list' });
        for (const item of blocked) {
          listEl.appendChild(
            h(doc, 'div', { className: 'jh-bad-box-row' }, [
              item.url
                ? h(doc, 'img', {
                    src: item.url,
                    alt: item.title || item.character || '废图',
                    className: 'jh-bad-box-thumb',
                    loading: 'lazy',
                    onClick: () => openImageLightbox(item.url, `已标废图 · ${item.character || ''} · ${item.title || item.key}`),
                  })
                : null,
              h(doc, 'div', { className: 'jh-bad-box-meta' }, [
                h(doc, 'strong', { text: `${item.character || '未命名'} · ${item.title || '立绘'}` }),
                h(doc, 'span', { className: 'jh-bad-box-path', text: item.file || item.key }),
              ]),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '恢复',
                onClick: () => {
                  unblockPortrait(item);
                  onToast('已撤销拉黑，该立绘恢复可用', 'info');
                  rerender();
                },
              }),
            ]),
          );
        }
        body.appendChild(listEl);
      }
      return body;
    }

    if (albumTab === 'directory') {
      const filter = visibleCast();
      if (directorySelectedGirl && !filter?.hit(directorySelectedGirl)) {
        const packRes = api?.media?.queryPack?.({
          cardId: 'jinhe.modern.county',
          character: directorySelectedGirl,
          tier: directoryTierFilter === 'all' ? '' : directoryTierFilter,
          allowNsfw: true,
          limit: 500,
        });
        let packPhotos = packRes?.ok && Array.isArray(packRes.data) && packRes.data.length > 0
          ? packRes.data.map((it) => ({
              id: it.id,
              file: it.file || '',
              title: it.title || it.slot || '场景立绘',
              tier: it.tier || (it.kind === 'nsfw' ? 'nsfw' : 'sfw'),
              venueTags: it.venueTags || [],
              url: it.url,
            }))
          : (directoryTierFilter === 'all' || directoryTierFilter === 'sfw' ? listCountyGirlGallery(directorySelectedGirl) : []);

        const kw = directorySearch.trim().toLowerCase();
        if (kw) {
          packPhotos = packPhotos.filter((p) => `${p.title} ${p.file} ${(p.venueTags || []).join(' ')}`.toLowerCase().includes(kw));
        }

        const dna = COUNTY_PRESET_DNA[directorySelectedGirl];
        body.appendChild(
          h(doc, 'div', { className: 'jh-phone-row-title-line' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '← 全部 15 姝',
              onClick: () => { directorySelectedGirl = ''; directoryTierFilter = 'all'; directorySearch = ''; directoryPageLimit = 40; rerender(); },
            }),
            h(doc, 'strong', { text: `${directorySelectedGirl} · 场景图鉴（${packPhotos.length}张）` }),
          ]),
        );

        const searchEl = h(doc, 'input', {
          type: 'text',
          className: 'jh-wx-search',
          value: directorySearch,
          placeholder: '搜索场景或服装关键词（如 黑丝 / 台球 / 旗袍 / 私汤）…',
        });
        searchEl.addEventListener('input', () => { directorySearch = searchEl.value; directoryPageLimit = 40; rerender(); });
        body.appendChild(searchEl);

        body.appendChild(
          h(doc, 'div', { className: 'jh-gp-pills' }, [
            ['all', '全部'],
            ['sfw', '日常SFW'],
            ['ecchi', '极致擦边'],
            ['cosplay', '57战服'],
            ['nsfw', '私密NSFW'],
          ].map(([tid, label]) =>
            h(doc, 'button', {
              type: 'button',
              className: `jh-gp-pill${directoryTierFilter === tid ? ' is-active' : ''}`,
              text: label,
              onClick: () => { directoryTierFilter = tid; directoryPageLimit = 40; rerender(); },
            }),
          )),
        );
        if (dna?.summary) {
          body.appendChild(h(doc, 'div', { className: 'jh-phone-row-sub', text: dna.summary }));
        }
        if (packPhotos.length === 0) {
          body.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '该筛选条件下暂无未拉黑立绘（可清空搜索词或切到「废图箱」查看）。' }));
        } else {
          const grid = h(doc, 'div', { className: 'jh-phone-album-grid' });
          for (const p of packPhotos.slice(0, directoryPageLimit)) {
            grid.appendChild(
              h(doc, 'div', {
                className: 'jh-phone-album-item is-clickable',
                onClick: () => openImageLightbox(p.url, `${directorySelectedGirl} · ${p.title}`),
              }, [
                h(doc, 'img', { src: p.url, alt: p.title, loading: 'lazy' }),
                h(doc, 'button', {
                  type: 'button',
                  className: 'jh-album-bad-btn',
                  text: '标废图',
                  title: '永久拉黑此废图并移入废图箱',
                  onClick: (ev) => {
                    ev.stopPropagation();
                    const res = blockPortrait({
                      url: p.url,
                      file: p.file || '',
                      id: p.id || '',
                      character: directorySelectedGirl,
                      title: p.title || '',
                      tier: p.tier || '',
                    });
                    onToast(`已拉黑「${p.title}」（废图箱共 ${res.count} 张）`, 'info');
                    rerender();
                  },
                }),
                h(doc, 'span', { text: p.title }),
              ]),
            );
          }
          body.appendChild(grid);
          if (packPhotos.length > directoryPageLimit) {
            body.appendChild(
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: `加载更多（已显示 ${directoryPageLimit} / ${packPhotos.length} 张）`,
                onClick: () => { directoryPageLimit += 40; rerender(); },
              }),
            );
          }
        }
        return body;
      }

      const dirGrid = h(doc, 'div', { className: 'jh-phone-girl-grid' });
      for (const [name] of Object.entries(COUNTY_DEFAULT_PORTRAITS)) {
        if (filter?.hit(name)) continue;
        const url = resolveCountyBuiltinPortrait(name);
        dirGrid.appendChild(
          h(doc, 'button', {
            type: 'button',
            className: 'jh-phone-girl-card',
            onClick: () => { directorySelectedGirl = name; directoryPageLimit = 40; rerender(); },
          }, [
            h(doc, 'img', { src: url, alt: name, loading: 'lazy' }),
            h(doc, 'span', { text: name }),
          ]),
        );
      }
      body.appendChild(dirGrid);
      return body;
    }

    const filter = visibleCast();
    const stored = scope && readLocalJson(photos, []);
    const snaps = Array.isArray(stored) ? stored.filter((row) => api?.phone?.validPhoto?.(row) !== false && !filter?.blocked(row) && !filter?.hit(JSON.stringify(row))) : [];
    const baseAlbum = Array.isArray(model?.album) ? model.album : [];
    const combined = [...snaps, ...baseAlbum];

    const fileInput = h(doc, 'input', {
      type: 'file',
      accept: 'image/*',
      hidden: true,
      onChange: async (e) => {
        const file = e.target?.files?.[0];
        if (!file) return;
        try {
          const dataUrl = await compressUploadImage(file);
          if (!alive()) return;
          if (!appendSnapshot({
            id: `up_${Date.now()}`,
            title: file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '本地照片',
            url: dataUrl,
            timeLabel: '本地上传',
          })) return;
          onToast('已导入照片到随身机相册', 'info');
          rerender();
        } catch (err) {
          onToast(`导入失败：${err.message}`, 'error');
        }
      },
    });

    body.appendChild(
      h(doc, 'div', { className: 'jh-row-actions' }, [
        fileInput,
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '导入本地照片',
          onClick: () => fileInput.click(),
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '去拍照',
          onClick: () => onOpenApp?.('app_camera'),
        }),
      ]),
    );

    body.appendChild(
      h(doc, 'details', { className: 'jh-v85-card jh-v85-album-more', dataset: { albumMoreMenu: '1' } }, [
        h(doc, 'summary', { className: 'jh-v85-section-title', text: `更多与大中枢立绘管理（废图 ${badCount}）` }),
        h(doc, 'p', { className: 'jh-v85-sub', text: '随身机相册只保存拍摄/收到/剧情保存的照片；完整立绘库、图床与生图渠道归大中枢统一管理。' }),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '大中枢·立绘工坊',
            onClick: () => openHub?.('media'),
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '查看15姝图鉴',
            onClick: () => { albumTab = 'directory'; blacklistClearArmed = false; rerender(); },
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: `废图箱 (${badCount})`,
            onClick: () => { albumTab = 'blacklist'; blacklistClearArmed = false; rerender(); },
          }),
        ]),
      ]),
    );

    if (combined.length === 0) {
      body.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '本局还没拍过或收到照片，去底部「相机」现拍一张或点上方「导入本地照片」。' }));
    } else {
      const snapSet = new Set(snaps);
      const grid = h(doc, 'div', { className: 'jh-phone-album-grid' });
      for (const img of combined) {
        const canDelete = snapSet.has(img);
        grid.appendChild(
          h(doc, 'div', {
            className: 'jh-phone-album-item is-clickable',
            onClick: () => openImageLightbox(img.url, img.title || '相册照片'),
          }, [
            h(doc, 'img', { src: img.url, alt: img.title || '相册', loading: 'lazy' }),
            canDelete
              ? h(doc, 'button', {
                  type: 'button',
                  className: 'jh-album-bad-btn',
                  text: '删除',
                  title: '从本局相册删除这张照片',
                  onClick: (ev) => {
                    ev.stopPropagation();
                    if (removeSnapshot(img)) {
                      onToast(`已从相册删除「${img.title || '照片'}」`, 'info');
                      rerender();
                    }
                  },
                })
              : null,
            h(doc, 'span', { text: img.title || '留念' }),
          ]),
        );
      }
      body.appendChild(grid);
    }
    return body;
  }

  function renderVarConsoleApp(model, rerender) {
    const doc = getDoc();
    const body = h(doc, 'div', { className: 'jh-phone-body jh-phone-var-console', dataset: { nativeApp: 'var_console' } });
    const scopeKey = exploredScopeKey(model?.session?.cardId || 'jinhe.modern.county', model?.session?.chatKey || 'default', model?.session?.branchKey);
    renderCountyControlConsole(body, {
      api,
      scopeKey,
      toast: onToast,
      onChanged: () => rerender?.(),
      compact: true,
    });
    return body;
  }

  function renderJianghuSuperApp(model, rerender) {
    const doc = getDoc();
    const shell = h(doc, 'div', { className: 'jh-jh-super', dataset: { nativeApp: 'jianghu' } });
    const inner = jianghuTab === 'underworld'
      ? gameplayApps.renderUnderworldApp(model, rerender)
      : jianghuTab === 'night_shop'
        ? gameplayApps.renderNightShopApp(model, rerender)
        : gameplayApps.renderGarageApp(model, rerender);
    shell.appendChild(h(doc, 'div', { className: 'jh-jh-super-body' }, [inner]));
    shell.appendChild(
      h(doc, 'nav', { className: 'jh-jh-super-tabs' }, [
        ['garage', '🏍 车库车行'],
        ['underworld', '🕶 风声黑市'],
        ['night_shop', '🌃 夜场淘货'],
      ].map(([id, lbl]) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-jh-super-tab${jianghuTab === id ? ' is-active' : ''}`,
          text: lbl,
          onClick: () => {
            jianghuTab = id;
            rerender();
          },
        }),
      )),
    );
    return shell;
  }

  function renderCountyApp(appId, model, rerender) {
    if (appId === 'app_weibo') return { title: '微博', node: weiboTieba.renderWeiboApp(model, rerender) };
    if (appId === 'app_tieba') return { title: '金河县吧', node: weiboTieba.renderTiebaApp(model, rerender) };
    if (appId === 'app_xhs') return { title: '小红书', node: xhsDouyin.renderXhsApp(model, rerender) };
    if (appId === 'app_douyin') return { title: '抖音直播', node: xhsDouyin.renderDouyinApp(model, rerender), fullscreen: true };
    if (appId === 'app_twitter') return { title: 'X / Twitter', node: overseasApps.renderTwitterApp(model, rerender) };
    if (appId === 'app_ins') return { title: 'Instagram', node: overseasApps.renderInsApp(model, rerender) };
    if (appId === 'app_porn') return { title: 'JinheHub 暗网影院', node: overseasApps.renderPornApp(model, rerender) };
    if (appId === 'app_meituan') return { title: '美团外卖', node: renderMeituanApp(model, rerender) };
    if (appId === 'app_social_hub') return { title: '全网应用', node: renderSocialHubApp(model, rerender) };
    if (appId === 'app_jianghu') return { title: '金河江湖', node: renderJianghuSuperApp(model, rerender) };
    if (appId === 'app_garage') { jianghuTab = 'garage'; return { title: '金河江湖 · 车库车行', node: renderJianghuSuperApp(model, rerender) }; }
    if (appId === 'app_underworld') { jianghuTab = 'underworld'; return { title: '金河江湖 · 风声黑市', node: renderJianghuSuperApp(model, rerender) }; }
    if (appId === 'app_night_shop') { jianghuTab = 'night_shop'; return { title: '金河江湖 · 夜场淘货', node: renderJianghuSuperApp(model, rerender) }; }
    if (appId === 'app_camera') return { title: '随身相机', node: renderCameraApp(model, rerender), fullscreen: true };
    if (appId === 'app_var_console') return { title: '调卡与变量', node: renderVarConsoleApp(model, rerender) };
    return null;
  }

  return {
    getCountyExtraApps,
    isFullscreenApp,
    renderCountyApp,
    renderCountyAlbumApp,
    appendSnapshot,
  };
}
