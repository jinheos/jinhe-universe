/**
 * 金河宇宙 OS 7.5 · 小手机主题、图标定制、窗口几何与手机端三态引擎（纯数据，零 DOM）
 *
 * 负责：
 * 1. 6 套内置主题预设 + 全自由自定义取色/圆角/列数/缩放 + 多套个人自定义主题库；
 * 2. 图标形状（圆角方/正圆/超椭圆/方角）、图标风格（多彩/磨砂/霓虹/极简）及任意单 App 改名/换图/换底色；
 * 3. 状态栏运营商文案、左上设备名、桌面顶部大卡片显隐等全维度自定义内容；
 * 4. PC 端自由拖动/缩放/穿透状态 + 手机酒馆端三态（全屏 / 半屏可拉抽屉 / 贴边悬浮球）持久化；
 * 5. 整套外观配置（含壁纸）JSON 导出与导入分享。
 */

import { loadPhoneWallpaperConfig, savePhoneWallpaperConfig } from './phone_wallpaper.js';

export const PHONE_THEME_STORAGE_KEY = 'jinhe_phone_theme_v1';
export const PHONE_WINDOW_STORAGE_KEY = 'jinhe_phone_window_v1';

export const PHONE_THEME_PRESETS = Object.freeze([
  {
    id: 'night_gold',
    name: '暗夜黑金',
    isLight: false,
    accent: '#f5c66c',
    frameBg: '#121923',
    frameBorder: 'rgba(245, 198, 108, 0.34)',
    screenBg: '#0d1822',
    textColor: '#fff6e6',
    dockBg: 'rgba(16, 22, 32, 0.72)',
    iconStyle: 'vivid',
    iconShape: 'squircle',
    frameRadius: 32,
  },
  {
    id: 'ios_light',
    name: '纯白极简',
    isLight: true,
    accent: '#007aff',
    frameBg: '#f2f2f7',
    frameBorder: 'rgba(15, 23, 42, 0.16)',
    screenBg: '#f7f8fa',
    textColor: '#111827',
    dockBg: 'rgba(255, 255, 255, 0.78)',
    iconStyle: 'vivid',
    iconShape: 'squircle',
    frameRadius: 36,
  },
  {
    id: 'cyber_pink',
    name: '霓虹赛博',
    isLight: false,
    accent: '#ff4d94',
    frameBg: '#1b0d1f',
    frameBorder: 'rgba(255, 77, 148, 0.45)',
    screenBg: '#120817',
    textColor: '#ffe8f3',
    dockBg: 'rgba(32, 12, 38, 0.76)',
    iconStyle: 'neon',
    iconShape: 'rounded',
    frameRadius: 28,
  },
  {
    id: 'forest_mist',
    name: '森系护眼',
    isLight: false,
    accent: '#4ade80',
    frameBg: '#10211c',
    frameBorder: 'rgba(74, 222, 128, 0.32)',
    screenBg: '#0b1815',
    textColor: '#e6f7ee',
    dockBg: 'rgba(14, 32, 26, 0.75)',
    iconStyle: 'glass',
    iconShape: 'circle',
    frameRadius: 30,
  },
  {
    id: 'warm_paper',
    name: '复古暖纸',
    isLight: true,
    accent: '#b45309',
    frameBg: '#efe4d2',
    frameBorder: 'rgba(146, 64, 14, 0.28)',
    screenBg: '#f6efe2',
    textColor: '#2c1d12',
    dockBg: 'rgba(244, 232, 212, 0.86)',
    iconStyle: 'minimal',
    iconShape: 'rounded',
    frameRadius: 22,
  },
  {
    id: 'glass_frost',
    name: '液态磨砂',
    isLight: false,
    accent: '#60a5fa',
    frameBg: '#172033',
    frameBorder: 'rgba(147, 197, 253, 0.36)',
    screenBg: '#0f172a',
    textColor: '#f1f5f9',
    dockBg: 'rgba(30, 41, 59, 0.62)',
    iconStyle: 'glass',
    iconShape: 'squircle',
    frameRadius: 36,
  },
]);

export const PHONE_ICON_SHAPES = Object.freeze([
  { id: 'squircle', label: '圆角方', radius: '14px' },
  { id: 'circle', label: '正圆形', radius: '50%' },
  { id: 'rounded', label: '大圆角', radius: '19px' },
  { id: 'sharp', label: '微方角', radius: '6px' },
]);

export const PHONE_ICON_STYLES = Object.freeze([
  { id: 'vivid', label: '多彩实底' },
  { id: 'glass', label: '磨砂玻璃' },
  { id: 'neon', label: '霓虹描边' },
  { id: 'minimal', label: '极简素色' },
]);

export const DEFAULT_CUSTOMIZABLE_APPS = Object.freeze([
  ['chat', '微信'],
  ['app_douyin', '抖音'],
  ['app_camera', '相机'],
  ['album', '相册'],
  ['app_weibo', '微博'],
  ['app_tieba', '金河县吧'],
  ['app_xhs', '小红书'],
  ['app_meituan', '美团外卖'],
  ['os7_store', '应用工坊'],
  ['app_twitter', 'X / 推特'],
  ['app_ins', 'Instagram'],
  ['app_porn', '暗网影院'],
  ['app_jianghu', '金河江湖'],
  ['map', '大世界地图'],
  ['app_var_console', '调卡变量'],
  ['settings', '设置'],
]);

function clamp(n, min, max, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export function getDefaultPhoneThemeConfig() {
  const p = PHONE_THEME_PRESETS[0];
  return {
    presetId: p.id,
    isLight: p.isLight,
    accent: p.accent,
    frameBg: p.frameBg,
    frameBorder: p.frameBorder,
    screenBg: p.screenBg,
    textColor: p.textColor,
    dockBg: p.dockBg,
    iconShape: p.iconShape,
    iconStyle: p.iconStyle,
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
  const overrides = {};
  if (src.appOverrides && typeof src.appOverrides === 'object') {
    for (const [k, v] of Object.entries(src.appOverrides)) {
      if (!v || typeof v !== 'object') continue;
      const clean = {};
      if (typeof v.label === 'string' && v.label.trim()) clean.label = v.label.trim().slice(0, 14);
      if (typeof v.icon === 'string' && v.icon.trim()) clean.icon = v.icon.trim().slice(0, 6);
      if (typeof v.iconUrl === 'string' && v.iconUrl.trim()) clean.iconUrl = v.iconUrl.trim().slice(0, 160000);
      if (typeof v.bg === 'string' && v.bg.trim()) clean.bg = v.bg.trim().slice(0, 48);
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
          accent: String(t.accent || def.accent),
          frameBg: String(t.frameBg || def.frameBg),
          frameBorder: String(t.frameBorder || def.frameBorder),
          screenBg: String(t.screenBg || def.screenBg),
          textColor: String(t.textColor || def.textColor),
          dockBg: String(t.dockBg || def.dockBg),
          iconShape: PHONE_ICON_SHAPES.some((s) => s.id === t.iconShape) ? t.iconShape : def.iconShape,
          iconStyle: PHONE_ICON_STYLES.some((s) => s.id === t.iconStyle) ? t.iconStyle : def.iconStyle,
          frameRadius: clamp(t.frameRadius, 12, 42, def.frameRadius),
        }))
    : [];

  return {
    presetId: String(src.presetId || def.presetId),
    isLight: typeof src.isLight === 'boolean' ? src.isLight : def.isLight,
    accent: String(src.accent || def.accent),
    frameBg: String(src.frameBg || def.frameBg),
    frameBorder: String(src.frameBorder || def.frameBorder),
    screenBg: String(src.screenBg || def.screenBg),
    textColor: String(src.textColor || def.textColor),
    dockBg: String(src.dockBg || def.dockBg),
    iconShape: PHONE_ICON_SHAPES.some((s) => s.id === src.iconShape) ? src.iconShape : def.iconShape,
    iconStyle: PHONE_ICON_STYLES.some((s) => s.id === src.iconStyle) ? src.iconStyle : def.iconStyle,
    gridCols: [3, 4, 5].includes(Number(src.gridCols)) ? Number(src.gridCols) : 4,
    iconScale: clamp(src.iconScale, 0.8, 1.3, 1),
    fontScale: clamp(src.fontScale, 0.85, 1.25, 1),
    frameRadius: clamp(src.frameRadius, 12, 42, def.frameRadius),
    showHeroCard: src.showHeroCard !== false,
    carrierText: typeof src.carrierText === 'string' ? src.carrierText.slice(0, 24) : '',
    brandText: typeof src.brandText === 'string' ? src.brandText.slice(0, 20) : '',
    appOverrides: overrides,
    customThemes,
  };
}

let memoryThemeCache = null;
let memoryWindowCache = null;

export function loadPhoneThemeConfig() {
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

export function savePhoneThemeConfig(cfg) {
  const clean = normalizePhoneThemeConfig(cfg);
  memoryThemeCache = clean;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_THEME_STORAGE_KEY, JSON.stringify(clean));
    }
    return { ok: true, config: clean };
  } catch (err) {
    return { ok: false, error: err?.message || '主题存储空间不足，请减少图标大图体积', config: clean };
  }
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
    accent: hit.accent,
    frameBg: hit.frameBg,
    frameBorder: hit.frameBorder,
    screenBg: hit.screenBg,
    textColor: hit.textColor,
    dockBg: hit.dockBg,
    iconShape: hit.iconShape || cur.iconShape,
    iconStyle: hit.iconStyle || cur.iconStyle,
    frameRadius: hit.frameRadius ?? cur.frameRadius,
  });
}

export function saveAsCustomTheme(currentCfg, themeName) {
  const cur = normalizePhoneThemeConfig(currentCfg);
  const name = String(themeName || '').trim().slice(0, 20);
  if (!name) return { ok: false, error: '请先输入主题名称', config: cur };
  const id = `ct_${Date.now().toString(36)}`;
  const entry = {
    id,
    name,
    isLight: cur.isLight,
    accent: cur.accent,
    frameBg: cur.frameBg,
    frameBorder: cur.frameBorder,
    screenBg: cur.screenBg,
    textColor: cur.textColor,
    dockBg: cur.dockBg,
    iconShape: cur.iconShape,
    iconStyle: cur.iconStyle,
    frameRadius: cur.frameRadius,
  };
  const next = normalizePhoneThemeConfig({
    ...cur,
    presetId: id,
    customThemes: [entry, ...cur.customThemes.filter((x) => x.name !== name)].slice(0, 20),
  });
  return savePhoneThemeConfig(next);
}

export function exportPhoneThemeBundle() {
  return JSON.stringify({
    schema: 'jinhe.phone.theme.v1',
    theme: loadPhoneThemeConfig(),
    wallpaper: loadPhoneWallpaperConfig(),
  }, null, 2);
}

export function importPhoneThemeBundle(jsonText) {
  try {
    const parsed = JSON.parse(String(jsonText || ''));
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: '无效的 JSON 配置' };
    const themeObj = parsed.theme && typeof parsed.theme === 'object' ? parsed.theme : parsed;
    const tRes = savePhoneThemeConfig(themeObj);
    if (!tRes.ok) return tRes;
    if (parsed.wallpaper && typeof parsed.wallpaper === 'object') {
      savePhoneWallpaperConfig(parsed.wallpaper);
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
    width: 440,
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
