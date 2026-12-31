/**
 * 金河宇宙 OS 8.3 · 小手机主题、图标定制、按卡覆盖、窗口几何与手机端三态引擎（纯数据，零 DOM）
 *
 * 兼容与升级：
 * 1. 新增 OS 8.3 四套沉浸拟真整机主题（蓝调金河 / 远山青瓷 / 暮光琉璃 / 日落留白），完整保留旧 6 套主题与个人主题库；
 * 2. 支持按角色卡独立覆盖外观（账号 + 卡实例隔离），以全局键为只读回退，绝不覆盖用户现有配置；
 * 3. 新增时钟样式、毛玻璃/低功耗模式、桌面组件开关、沉浸/经典布局一键回退、内页实底高对比令牌；
 * 4. 主题包导出严格仅含样式参数与版本号，剔除本机私有壁纸 dataURL，拒绝脚本与隐私字段。
 */

import { loadPhoneWallpaperConfig, savePhoneWallpaperConfig } from './phone_wallpaper.js';

export const PHONE_THEME_STORAGE_KEY = 'jinhe_phone_theme_v1';
export const PHONE_THEME_CARD_PREFIX = 'jinhe_phone_theme_card_v1:';
export const PHONE_WINDOW_STORAGE_KEY = 'jinhe_phone_window_v1';

export const PHONE_THEME_PRESETS = Object.freeze([
  // ==================== OS 8.3 四套沉浸拟真整机主题 ====================
  {
    id: 'blue_river',
    name: '蓝调金河',
    desc: '夜景 · 原彩图标',
    os83: true,
    wallpaperId: 'blue_river',
    isLight: true,
    desktopDark: true,
    desktopInk: '#ffffff',
    accent: '#1378ca',
    frameBg: '#121a28',
    frameBorder: 'rgba(134, 178, 232, 0.34)',
    screenBg: '#061a3a',
    paperBg: '#f4f5f8',
    tileBg: '#ffffff',
    textColor: '#142531',
    subTextColor: '#536271',
    dockBg: 'linear-gradient(150deg, rgba(255,255,255,0.29), rgba(255,255,255,0.18))',
    iconStyle: 'vivid',
    iconShape: 'squircle',
    clockStyle: 'modern_left',
    frameRadius: 34,
  },
  {
    id: 'celadon_mist',
    name: '远山青瓷',
    desc: '浅色 · 青瓷圆标',
    os83: true,
    wallpaperId: 'celadon_mist',
    isLight: true,
    desktopDark: false,
    desktopInk: '#203f37',
    accent: '#24624f',
    frameBg: '#dfe7dc',
    frameBorder: 'rgba(36, 98, 79, 0.28)',
    screenBg: '#dce8df',
    paperBg: '#eff2e8',
    tileBg: '#fffcf3',
    textColor: '#20362d',
    subTextColor: '#5d6d62',
    dockBg: 'rgba(255, 248, 224, 0.68)',
    iconStyle: 'celadon',
    iconShape: 'circle',
    clockStyle: 'classic_center',
    frameRadius: 34,
  },
  {
    id: 'twilight_glass',
    name: '暮光琉璃',
    desc: '深色 · 透明玻璃',
    os83: true,
    wallpaperId: 'twilight_glass',
    isLight: false,
    desktopDark: true,
    desktopInk: '#ffffff',
    accent: '#e6b2fb',
    frameBg: '#181026',
    frameBorder: 'rgba(230, 178, 251, 0.34)',
    screenBg: '#180e30',
    paperBg: '#221a30',
    tileBg: '#362b47',
    textColor: '#fff6ff',
    subTextColor: '#c9b8d2',
    dockBg: 'rgba(240, 167, 231, 0.16)',
    iconStyle: 'glass',
    iconShape: 'rounded',
    clockStyle: 'twilight_todo',
    frameRadius: 34,
  },
  {
    id: 'sunset_paper',
    name: '日落留白',
    desc: '暖白 · 黑橙双色',
    os83: true,
    wallpaperId: 'sunset_paper',
    isLight: true,
    desktopDark: false,
    desktopInk: '#191c21',
    accent: '#ca4920',
    frameBg: '#e8e5dc',
    frameBorder: 'rgba(25, 28, 33, 0.22)',
    screenBg: '#f1efe8',
    paperBg: '#f5f2ed',
    tileBg: '#ffffff',
    textColor: '#181818',
    subTextColor: '#635f5a',
    dockBg: 'rgba(255, 255, 255, 0.72)',
    iconStyle: 'minimal',
    iconShape: 'rounded',
    clockStyle: 'editorial_bold',
    frameRadius: 34,
  },
  // ==================== 完整保留 OS 7.5 / 8.2 原有 6 套经典主题 ====================
  {
    id: 'night_gold',
    name: '暗夜黑金',
    isLight: false,
    desktopDark: true,
    desktopInk: '#fff6e6',
    accent: '#f5c66c',
    frameBg: '#121923',
    frameBorder: 'rgba(245, 198, 108, 0.34)',
    screenBg: '#0d1822',
    paperBg: '#101824',
    tileBg: '#192334',
    textColor: '#fff6e6',
    subTextColor: '#b7c2d4',
    dockBg: 'rgba(16, 22, 32, 0.72)',
    iconStyle: 'vivid',
    iconShape: 'squircle',
    clockStyle: 'modern_left',
    frameRadius: 32,
  },
  {
    id: 'ios_light',
    name: '纯白极简',
    isLight: true,
    desktopDark: false,
    desktopInk: '#111827',
    accent: '#007aff',
    frameBg: '#f2f2f7',
    frameBorder: 'rgba(15, 23, 42, 0.16)',
    screenBg: '#f7f8fa',
    paperBg: '#f4f5f8',
    tileBg: '#ffffff',
    textColor: '#111827',
    subTextColor: '#5b6577',
    dockBg: 'rgba(255, 255, 255, 0.78)',
    iconStyle: 'vivid',
    iconShape: 'squircle',
    clockStyle: 'modern_left',
    frameRadius: 36,
  },
  {
    id: 'cyber_pink',
    name: '霓虹赛博',
    isLight: false,
    desktopDark: true,
    desktopInk: '#ffe8f3',
    accent: '#ff4d94',
    frameBg: '#1b0d1f',
    frameBorder: 'rgba(255, 77, 148, 0.45)',
    screenBg: '#120817',
    paperBg: '#1a0c20',
    tileBg: '#291533',
    textColor: '#ffe8f3',
    subTextColor: '#d9a9c4',
    dockBg: 'rgba(32, 12, 38, 0.76)',
    iconStyle: 'neon',
    iconShape: 'rounded',
    clockStyle: 'twilight_todo',
    frameRadius: 28,
  },
  {
    id: 'forest_mist',
    name: '森系护眼',
    isLight: false,
    desktopDark: true,
    desktopInk: '#e6f7ee',
    accent: '#4ade80',
    frameBg: '#10211c',
    frameBorder: 'rgba(74, 222, 128, 0.32)',
    screenBg: '#0b1815',
    paperBg: '#0f201b',
    tileBg: '#183028',
    textColor: '#e6f7ee',
    subTextColor: '#9ecab4',
    dockBg: 'rgba(14, 32, 26, 0.75)',
    iconStyle: 'glass',
    iconShape: 'circle',
    clockStyle: 'classic_center',
    frameRadius: 30,
  },
  {
    id: 'warm_paper',
    name: '复古暖纸',
    isLight: true,
    desktopDark: false,
    desktopInk: '#2c1d12',
    accent: '#b45309',
    frameBg: '#efe4d2',
    frameBorder: 'rgba(146, 64, 14, 0.28)',
    screenBg: '#f6efe2',
    paperBg: '#f5eedf',
    tileBg: '#fffbf2',
    textColor: '#2c1d12',
    subTextColor: '#6f5845',
    dockBg: 'rgba(244, 232, 212, 0.86)',
    iconStyle: 'minimal',
    iconShape: 'rounded',
    clockStyle: 'classic_center',
    frameRadius: 22,
  },
  {
    id: 'glass_frost',
    name: '液态磨砂',
    isLight: false,
    desktopDark: true,
    desktopInk: '#f1f5f9',
    accent: '#60a5fa',
    frameBg: '#172033',
    frameBorder: 'rgba(147, 197, 253, 0.36)',
    screenBg: '#0f172a',
    paperBg: '#131d32',
    tileBg: '#1d2b47',
    textColor: '#f1f5f9',
    subTextColor: '#a6b7d0',
    dockBg: 'rgba(30, 41, 59, 0.62)',
    iconStyle: 'glass',
    iconShape: 'squircle',
    clockStyle: 'modern_left',
    frameRadius: 36,
  },
]);

export const PHONE_ICON_SHAPES = Object.freeze([
  { id: 'squircle', label: '圆角方', radius: '24%' },
  { id: 'circle', label: '正圆形', radius: '50%' },
  { id: 'rounded', label: '大圆角', radius: '30%' },
  { id: 'sharp', label: '微方角', radius: '12%' },
]);

export const PHONE_ICON_STYLES = Object.freeze([
  { id: 'vivid', label: '原彩图标' },
  { id: 'celadon', label: '青瓷圆标' },
  { id: 'glass', label: '透光玻璃' },
  { id: 'minimal', label: '极简黑橙' },
  { id: 'neon', label: '霓虹描边' },
]);

export const PHONE_CLOCK_STYLES = Object.freeze([
  { id: 'auto', label: '跟随主题' },
  { id: 'modern_left', label: '轻盈左排' },
  { id: 'classic_center', label: '古典居中' },
  { id: 'twilight_todo', label: '厚字待办' },
  { id: 'editorial_bold', label: '极简大字' },
]);

export const DEFAULT_CUSTOMIZABLE_APPS = Object.freeze([
  ['u8_chat', '微信'],
  ['u8_weibo', '微博'],
  ['u8_xhs', '小红书'],
  ['u8_forum', '论坛'],
  ['u8_shop', '美团'],
  ['u8_portrait', '相册'],
  ['u8_wardrobe', '衣橱'],
  ['u8_scout', '星探'],
  ['theme_studio', '主题'],
  ['u8_status', '状态'],
  ['u8_bag', '背包'],
  ['u8_workshop', '工坊'],
  ['u8_assistant', '管家'],
  ['u8_places', '地图'],
  ['u8_notes', '手记'],
  ['u8_settings', '设置'],
  ['chat', '县城微信'],
  ['app_douyin', '抖音'],
  ['app_camera', '相机'],
  ['album', '县城相册'],
  ['os7_store', '万象工坊'],
  ['map', '大世界地图'],
  ['settings', '县城设置'],
]);

function clamp(n, min, max, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function cleanColor(val, fallback) {
  const s = String(val || '').trim();
  if (!s || /[<>;{}]|url\(|expression|javascript:/i.test(s)) return fallback;
  return s.slice(0, 96);
}

export function getDefaultPhoneThemeConfig() {
  const p = PHONE_THEME_PRESETS[0]; // 蓝调金河作为 OS 8.3 默认推荐主题
  return {
    presetId: p.id,
    isLight: p.isLight,
    desktopDark: p.desktopDark,
    desktopInk: p.desktopInk,
    accent: p.accent,
    frameBg: p.frameBg,
    frameBorder: p.frameBorder,
    screenBg: p.screenBg,
    paperBg: p.paperBg,
    tileBg: p.tileBg,
    textColor: p.textColor,
    subTextColor: p.subTextColor,
    dockBg: p.dockBg,
    iconShape: p.iconShape,
    iconStyle: p.iconStyle,
    clockStyle: 'auto',
    glassEffect: true,
    lowPowerMode: false,
    desktopLayout: 'immersive', // 'immersive' | 'classic'
    widgets: { clock: true, weather: true, todo: true },
    gridCols: 4,
    iconScale: 1,
    fontScale: 1,
    frameRadius: p.frameRadius,
    showHeroCard: true,
    carrierText: '',
    brandText: '',
    appOverrides: {},
    customThemes: [],
  };
}

export function normalizePhoneThemeConfig(raw = {}) {
  const def = getDefaultPhoneThemeConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const presetHit = PHONE_THEME_PRESETS.find((p) => p.id === src.presetId);
  const base = presetHit ? { ...def, ...presetHit } : def;

  const overrides = {};
  if (src.appOverrides && typeof src.appOverrides === 'object') {
    for (const [k, v] of Object.entries(src.appOverrides)) {
      if (!v || typeof v !== 'object') continue;
      const clean = {};
      if (typeof v.label === 'string' && v.label.trim()) clean.label = v.label.trim().slice(0, 14);
      if (typeof v.icon === 'string' && v.icon.trim()) clean.icon = v.icon.trim().slice(0, 6);
      if (typeof v.iconUrl === 'string' && v.iconUrl.trim()) clean.iconUrl = v.iconUrl.trim().slice(0, 160000);
      if (typeof v.bg === 'string' && v.bg.trim()) clean.bg = cleanColor(v.bg, '#2563eb');
      if (Object.keys(clean).length > 0) overrides[String(k)] = clean;
    }
  }
  const customThemes = Array.isArray(src.customThemes)
    ? src.customThemes
        .filter((t) => t && typeof t === 'object' && typeof t.name === 'string' && t.name.trim())
        .slice(0, 20)
        .map((t) => ({
          id: String(t.id || `ct_${Date.now()}`),
          name: String(t.name).trim().slice(0, 20),
          isLight: Boolean(t.isLight),
          desktopDark: typeof t.desktopDark === 'boolean' ? t.desktopDark : !t.isLight,
          desktopInk: cleanColor(t.desktopInk, t.isLight ? '#142531' : '#ffffff'),
          accent: cleanColor(t.accent, def.accent),
          frameBg: cleanColor(t.frameBg, def.frameBg),
          frameBorder: cleanColor(t.frameBorder, def.frameBorder),
          screenBg: cleanColor(t.screenBg, def.screenBg),
          paperBg: cleanColor(t.paperBg, t.isLight ? '#f4f5f8' : '#1b1626'),
          tileBg: cleanColor(t.tileBg, t.isLight ? '#ffffff' : '#2a223a'),
          textColor: cleanColor(t.textColor, def.textColor),
          subTextColor: cleanColor(t.subTextColor, t.isLight ? '#536271' : '#c9b8d2'),
          dockBg: cleanColor(t.dockBg, def.dockBg),
          iconShape: PHONE_ICON_SHAPES.some((s) => s.id === t.iconShape) ? t.iconShape : def.iconShape,
          iconStyle: PHONE_ICON_STYLES.some((s) => s.id === t.iconStyle) ? t.iconStyle : def.iconStyle,
          clockStyle: PHONE_CLOCK_STYLES.some((c) => c.id === t.clockStyle) ? t.clockStyle : 'auto',
          wallpaperId: typeof t.wallpaperId === 'string' ? t.wallpaperId.slice(0, 40) : '',
          frameRadius: clamp(t.frameRadius, 12, 42, def.frameRadius),
        }))
    : [];

  const isLight = typeof src.isLight === 'boolean' ? src.isLight : base.isLight;
  const widgetsSrc = src.widgets && typeof src.widgets === 'object' ? src.widgets : {};

  return {
    presetId: String(src.presetId || base.presetId),
    isLight,
    desktopDark: typeof src.desktopDark === 'boolean' ? src.desktopDark : base.desktopDark,
    desktopInk: cleanColor(src.desktopInk, base.desktopInk),
    accent: cleanColor(src.accent, base.accent),
    frameBg: cleanColor(src.frameBg, base.frameBg),
    frameBorder: cleanColor(src.frameBorder, base.frameBorder),
    screenBg: cleanColor(src.screenBg, base.screenBg),
    paperBg: cleanColor(src.paperBg, isLight ? (base.paperBg || '#f4f5f8') : (base.paperBg || '#191625')),
    tileBg: cleanColor(src.tileBg, isLight ? (base.tileBg || '#ffffff') : (base.tileBg || '#292238')),
    textColor: cleanColor(src.textColor, base.textColor),
    subTextColor: cleanColor(src.subTextColor, isLight ? (base.subTextColor || '#536271') : (base.subTextColor || '#c9b8d2')),
    dockBg: cleanColor(src.dockBg, base.dockBg),
    iconShape: PHONE_ICON_SHAPES.some((s) => s.id === src.iconShape) ? src.iconShape : base.iconShape,
    iconStyle: PHONE_ICON_STYLES.some((s) => s.id === src.iconStyle) ? src.iconStyle : base.iconStyle,
    clockStyle: PHONE_CLOCK_STYLES.some((c) => c.id === src.clockStyle) ? src.clockStyle : 'auto',
    glassEffect: src.glassEffect !== false,
    lowPowerMode: Boolean(src.lowPowerMode),
    desktopLayout: src.desktopLayout === 'classic' ? 'classic' : 'immersive',
    widgets: {
      clock: widgetsSrc.clock !== false,
      weather: widgetsSrc.weather !== false,
      todo: widgetsSrc.todo !== false,
    },
    gridCols: [3, 4, 5].includes(Number(src.gridCols)) ? Number(src.gridCols) : 4,
    iconScale: clamp(src.iconScale, 0.8, 1.3, 1),
    fontScale: clamp(src.fontScale, 0.85, 1.25, 1),
    frameRadius: clamp(src.frameRadius, 12, 42, base.frameRadius),
    showHeroCard: src.showHeroCard !== false,
    carrierText: typeof src.carrierText === 'string' ? src.carrierText.slice(0, 24) : '',
    brandText: typeof src.brandText === 'string' ? src.brandText.slice(0, 20) : '',
    appOverrides: overrides,
    customThemes,
  };
}

let memoryThemeCache = null;
const memoryCardThemeCache = new Map();
let memoryWindowCache = null;

function cardThemeStorageKey(scopeKey) {
  const sk = String(scopeKey || '').trim();
  return sk ? `${PHONE_THEME_CARD_PREFIX}${sk}` : '';
}

export function hasCardPhoneThemeOverride(scopeKey) {
  const k = cardThemeStorageKey(scopeKey);
  if (!k) return false;
  if (memoryCardThemeCache.has(k)) return true;
  try {
    return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(k));
  } catch {
    return false;
  }
}

export function loadPhoneThemeConfig(scopeKey = '') {
  const cardKey = cardThemeStorageKey(scopeKey);
  if (cardKey) {
    try {
      if (typeof localStorage !== 'undefined') {
        const rawCard = localStorage.getItem(cardKey);
        if (rawCard) return normalizePhoneThemeConfig(JSON.parse(rawCard));
      }
    } catch {}
    if (memoryCardThemeCache.has(cardKey)) {
      return normalizePhoneThemeConfig(memoryCardThemeCache.get(cardKey));
    }
  }
  try {
    if (typeof localStorage === 'undefined') {
      return memoryThemeCache ? normalizePhoneThemeConfig(memoryThemeCache) : getDefaultPhoneThemeConfig();
    }
    const raw = localStorage.getItem(PHONE_THEME_STORAGE_KEY);
    if (!raw) return memoryThemeCache ? normalizePhoneThemeConfig(memoryThemeCache) : getDefaultPhoneThemeConfig();
    return normalizePhoneThemeConfig(JSON.parse(raw));
  } catch {
    return memoryThemeCache ? normalizePhoneThemeConfig(memoryThemeCache) : getDefaultPhoneThemeConfig();
  }
}

export function savePhoneThemeConfig(cfg, scopeKey = '') {
  const clean = normalizePhoneThemeConfig(cfg);
  const cardKey = cardThemeStorageKey(scopeKey);
  if (cardKey) {
    memoryCardThemeCache.set(cardKey, clean);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(cardKey, JSON.stringify(clean));
      }
      return { ok: true, config: clean, scoped: true };
    } catch (err) {
      return { ok: false, error: err?.message || '按卡主题存储空间不足', config: clean, scoped: true };
    }
  }
  memoryThemeCache = clean;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_THEME_STORAGE_KEY, JSON.stringify(clean));
    }
    return { ok: true, config: clean, scoped: false };
  } catch (err) {
    return { ok: false, error: err?.message || '主题存储空间不足，请减少图标大图体积', config: clean, scoped: false };
  }
}

export function resetCardPhoneThemeOverride(scopeKey = '') {
  const cardKey = cardThemeStorageKey(scopeKey);
  if (!cardKey) return { ok: true };
  memoryCardThemeCache.delete(cardKey);
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(cardKey);
  } catch {}
  return { ok: true };
}

export function applyPresetToThemeConfig(currentCfg, presetId) {
  const cur = normalizePhoneThemeConfig(currentCfg);
  const hit = PHONE_THEME_PRESETS.find((p) => p.id === presetId)
    || cur.customThemes.find((p) => p.id === presetId);
  if (!hit) return cur;
  return normalizePhoneThemeConfig({
    ...cur,
    presetId: hit.id,
    isLight: hit.isLight,
    desktopDark: typeof hit.desktopDark === 'boolean' ? hit.desktopDark : !hit.isLight,
    desktopInk: hit.desktopInk || (hit.isLight ? '#142531' : '#ffffff'),
    accent: hit.accent,
    frameBg: hit.frameBg,
    frameBorder: hit.frameBorder,
    screenBg: hit.screenBg,
    paperBg: hit.paperBg || (hit.isLight ? '#f4f5f8' : '#1b1626'),
    tileBg: hit.tileBg || (hit.isLight ? '#ffffff' : '#2b233a'),
    textColor: hit.textColor,
    subTextColor: hit.subTextColor || (hit.isLight ? '#536271' : '#c9b8d2'),
    dockBg: hit.dockBg,
    iconShape: hit.iconShape || cur.iconShape,
    iconStyle: hit.iconStyle || cur.iconStyle,
    clockStyle: 'auto',
    frameRadius: hit.frameRadius ?? cur.frameRadius,
  });
}

export function saveAsCustomTheme(currentCfg, themeName, scopeKey = '') {
  const cur = normalizePhoneThemeConfig(currentCfg);
  const name = String(themeName || '').trim().slice(0, 20);
  if (!name) return { ok: false, error: '请先输入主题名称', config: cur };
  const wp = loadPhoneWallpaperConfig(scopeKey);
  const id = `ct_${Date.now().toString(36)}`;
  const entry = {
    id,
    name,
    isLight: cur.isLight,
    desktopDark: cur.desktopDark,
    desktopInk: cur.desktopInk,
    accent: cur.accent,
    frameBg: cur.frameBg,
    frameBorder: cur.frameBorder,
    screenBg: cur.screenBg,
    paperBg: cur.paperBg,
    tileBg: cur.tileBg,
    textColor: cur.textColor,
    subTextColor: cur.subTextColor,
    dockBg: cur.dockBg,
    iconShape: cur.iconShape,
    iconStyle: cur.iconStyle,
    clockStyle: cur.clockStyle,
    wallpaperId: wp.presetId === 'custom' ? '' : wp.presetId,
    frameRadius: cur.frameRadius,
  };
  const next = normalizePhoneThemeConfig({
    ...cur,
    presetId: id,
    customThemes: [entry, ...cur.customThemes.filter((x) => x.name !== name)].slice(0, 20),
  });
  return savePhoneThemeConfig(next, scopeKey);
}

export function exportPhoneThemeBundle(scopeKey = '') {
  const theme = loadPhoneThemeConfig(scopeKey);
  const wp = loadPhoneWallpaperConfig(scopeKey);
  // 严格遵守安全边界：不导出私有本机图片 data: 或私密路径，仅导出样式参数
  const safeTheme = {
    ...theme,
    appOverrides: Object.fromEntries(
      Object.entries(theme.appOverrides || {}).map(([k, v]) => {
        const next = { ...v };
        if (typeof next.iconUrl === 'string' && next.iconUrl.startsWith('data:')) delete next.iconUrl;
        return [k, next];
      }),
    ),
  };
  const safeWp = {
    presetId: wp.presetId === 'custom' ? 'blue_river' : wp.presetId,
    customUrl: '',
    dim: wp.dim,
    brightness: wp.brightness ?? 1,
  };
  return JSON.stringify({
    schema: 'jinhe.phone.theme.v2',
    compatibleSchema: 'jinhe.phone.theme.v1',
    version: '8.5.0',
    theme: safeTheme,
    wallpaper: safeWp,
  }, null, 2);
}

export function importPhoneThemeBundle(jsonText, scopeKey = '') {
  try {
    const raw = String(jsonText || '');
    if (/<script|javascript:|onerror=|onload=/i.test(raw)) {
      return { ok: false, error: '主题包包含不安全字段，已拒绝导入' };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: '无效的 JSON 配置' };
    const themeObj = parsed.theme && typeof parsed.theme === 'object' ? parsed.theme : parsed;
    const tRes = savePhoneThemeConfig(themeObj, scopeKey);
    if (!tRes.ok) return tRes;
    if (parsed.wallpaper && typeof parsed.wallpaper === 'object') {
      savePhoneWallpaperConfig(parsed.wallpaper, scopeKey);
    }
    return { ok: true, config: tRes.config };
  } catch (err) {
    return { ok: false, error: err?.message || 'JSON 格式解析失败' };
  }
}

export function getDefaultPhoneWindowConfig() {
  return {
    x: null,
    y: null,
    width: 420,
    height: 820,
    passThrough: false,
    mobileMode: 'full', // 'full' | 'sheet' | 'pip'
    prevMobileMode: 'full',
    sheetHeightPct: 74,
    pipEdge: 'right',
    pipY: 66,
  };
}

export function normalizePhoneWindowConfig(raw = {}) {
  const def = getDefaultPhoneWindowConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    x: src.x === null || src.x === undefined ? null : clamp(src.x, 0, 4000, null),
    y: src.y === null || src.y === undefined ? null : clamp(src.y, 0, 3000, null),
    width: clamp(src.width, 320, 680, def.width),
    height: clamp(src.height, 480, 1080, def.height),
    passThrough: Boolean(src.passThrough),
    mobileMode: ['full', 'sheet', 'pip'].includes(src.mobileMode) ? src.mobileMode : 'full',
    prevMobileMode: src.prevMobileMode === 'sheet' ? 'sheet' : 'full',
    sheetHeightPct: clamp(src.sheetHeightPct, 45, 92, def.sheetHeightPct),
    pipEdge: src.pipEdge === 'left' ? 'left' : 'right',
    pipY: clamp(src.pipY, 12, 86, def.pipY),
  };
}

export function loadPhoneWindowConfig() {
  try {
    if (typeof localStorage === 'undefined') {
      return memoryWindowCache ? normalizePhoneWindowConfig(memoryWindowCache) : getDefaultPhoneWindowConfig();
    }
    const raw = localStorage.getItem(PHONE_WINDOW_STORAGE_KEY);
    if (!raw) return memoryWindowCache ? normalizePhoneWindowConfig(memoryWindowCache) : getDefaultPhoneWindowConfig();
    return normalizePhoneWindowConfig(JSON.parse(raw));
  } catch {
    return memoryWindowCache ? normalizePhoneWindowConfig(memoryWindowCache) : getDefaultPhoneWindowConfig();
  }
}

export function savePhoneWindowConfig(cfg) {
  const clean = normalizePhoneWindowConfig(cfg);
  memoryWindowCache = clean;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_WINDOW_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {}
  return clean;
}
