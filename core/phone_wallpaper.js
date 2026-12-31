/**
 * 金河宇宙 OS 8.3 · 小手机桌面壁纸与遮罩配置（纯数据，零 DOM，支持按卡独立覆盖）
 *
 * 支持：
 * 1. OS 8.3 四套本地程序化 Canvas 艺术壁纸（蓝调金河 / 远山青瓷 / 暮光琉璃 / 日落留白，零图片包，离线可用）；
 * 2. 完整保留原有 8 套实景/渐变壁纸；
 * 3. 本机图片上传压缩保存 + 图片 URL + 四档护眼遮罩 + 亮度调节；
 * 4. 按角色卡独立保存外观覆盖，未设置时只读回退至全局键。
 */

import { resolveCountySceneBackdrop } from './county_scene_pool.js';

export const PHONE_WALLPAPER_STORAGE_KEY = 'jinhe_phone_wallpaper_v1';
export const PHONE_WALLPAPER_CARD_PREFIX = 'jinhe_phone_wallpaper_card_v1:';

export const PHONE_WALLPAPER_PRESETS = Object.freeze([
  // ==================== OS 8.3 四套纯本地 Canvas 程序化壁纸 ====================
  {
    id: 'blue_river',
    name: '蓝调金河',
    kind: 'procedural',
    desktopDark: true,
    preview: 'linear-gradient(180deg, #0a2260 0%, #718ebc 40%, #ffba87 52%, #081836 100%)',
  },
  {
    id: 'celadon_mist',
    name: '远山青瓷',
    kind: 'procedural',
    desktopDark: false,
    preview: 'linear-gradient(180deg, #bcd8ce 0%, #fff0cf 42%, #55847a 78%, #e8e9cd 100%)',
  },
  {
    id: 'twilight_glass',
    name: '暮光琉璃',
    kind: 'procedural',
    desktopDark: true,
    preview: 'linear-gradient(155deg, #180e30 0%, #634bac 45%, #e96ba9 75%, #180c26 100%)',
  },
  {
    id: 'sunset_paper',
    name: '日落留白',
    kind: 'procedural',
    desktopDark: false,
    preview: 'linear-gradient(160deg, #f1efe8 0%, #f35c36 48%, #242827 72%, #dedbd0 100%)',
  },
  // ==================== 保留原有 8 套实景与渐变壁纸 ====================
  {
    id: 'default',
    name: '极夜磨砂',
    kind: 'gradient',
    desktopDark: true,
    value: 'linear-gradient(160deg, #111522 0%, #0b0e16 55%, #161124 100%)',
    preview: 'linear-gradient(145deg, #1d2540, #0c101a)',
  },
  {
    id: 'nightmarket',
    name: '解放路夜市',
    kind: 'scene',
    desktopDark: true,
    placeName: '解放路夜市',
    preview: 'linear-gradient(145deg, #532645, #1f1428)',
  },
  {
    id: 'billiard',
    name: '皇冠台球厅',
    kind: 'scene',
    desktopDark: true,
    placeName: '皇冠台球厅',
    preview: 'linear-gradient(145deg, #194d3b, #101f22)',
  },
  {
    id: 'river',
    name: '滨河夜色',
    kind: 'scene',
    desktopDark: true,
    placeName: '金水河畔',
    preview: 'linear-gradient(145deg, #1a3357, #111829)',
  },
  {
    id: 'sakura',
    name: '霓虹樱粉',
    kind: 'gradient',
    desktopDark: true,
    value: 'linear-gradient(160deg, #3c1738 0%, #1d1229 48%, #581c4f 100%)',
    preview: 'linear-gradient(145deg, #a83279, #2b1331)',
  },
  {
    id: 'ocean',
    name: '深海流光',
    kind: 'gradient',
    desktopDark: true,
    value: 'linear-gradient(160deg, #0c2c44 0%, #0a1829 52%, #114357 100%)',
    preview: 'linear-gradient(145deg, #1d6f8a, #0a1a2e)',
  },
  {
    id: 'oled',
    name: '纯粹暗黑',
    kind: 'gradient',
    desktopDark: true,
    value: 'linear-gradient(180deg, #06070a 0%, #0d0f14 100%)',
    preview: 'linear-gradient(145deg, #1a1d24, #050608)',
  },
  {
    id: 'daylight',
    name: '晴空微光',
    kind: 'gradient',
    desktopDark: true,
    value: 'linear-gradient(160deg, #274472 0%, #41729f 52%, #23395d 100%)',
    preview: 'linear-gradient(145deg, #5885af, #274472)',
  },
]);

export const PHONE_WALLPAPER_DIMS = Object.freeze([
  { id: 'none', label: '原图无罩', overlay: 'rgba(0, 0, 0, 0)' },
  { id: 'light', label: '清透', overlay: 'rgba(8, 10, 16, 0.22)' },
  { id: 'medium', label: '适中', overlay: 'rgba(8, 10, 16, 0.42)' },
  { id: 'deep', label: '深邃', overlay: 'rgba(8, 10, 16, 0.64)' },
]);

const memoryCardWallpaperCache = new Map();

function cardWpKey(scopeKey) {
  const sk = String(scopeKey || '').trim();
  return sk ? `${PHONE_WALLPAPER_CARD_PREFIX}${sk}` : '';
}

function clampBrightness(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(1.2, Math.max(0.65, Math.round(n * 100) / 100));
}

function normalizeWallpaperCfg(parsed) {
  const presetId = String(parsed?.presetId || 'blue_river');
  const isProc = PHONE_WALLPAPER_PRESETS.some((p) => p.id === presetId && p.kind === 'procedural');
  const defaultDim = isProc ? 'none' : 'medium';
  return {
    presetId,
    customUrl: String(parsed?.customUrl || '').trim(),
    dim: ['none', 'light', 'medium', 'deep'].includes(parsed?.dim) ? parsed.dim : defaultDim,
    brightness: clampBrightness(parsed?.brightness ?? 1),
  };
}

export function loadPhoneWallpaperConfig(scopeKey = '') {
  const fallback = { presetId: 'blue_river', customUrl: '', dim: 'none', brightness: 1 };
  const ck = cardWpKey(scopeKey);
  if (ck) {
    try {
      if (typeof localStorage !== 'undefined') {
        const rawCard = localStorage.getItem(ck);
        if (rawCard) return normalizeWallpaperCfg(JSON.parse(rawCard));
      }
    } catch {}
    if (memoryCardWallpaperCache.has(ck)) return normalizeWallpaperCfg(memoryCardWallpaperCache.get(ck));
  }
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(PHONE_WALLPAPER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return normalizeWallpaperCfg(parsed);
  } catch {
    return fallback;
  }
}

export function savePhoneWallpaperConfig(cfg, scopeKey = '') {
  const clean = normalizeWallpaperCfg(cfg);
  const ck = cardWpKey(scopeKey);
  if (ck) {
    memoryCardWallpaperCache.set(ck, clean);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(ck, JSON.stringify(clean));
      return { ok: true, config: clean, scoped: true };
    } catch (err) {
      return { ok: false, error: err?.message || '按卡壁纸保存失败', config: clean, scoped: true };
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_WALLPAPER_STORAGE_KEY, JSON.stringify(clean));
    }
    return { ok: true, config: clean, scoped: false };
  } catch (err) {
    return { ok: false, error: err?.message || '壁纸过大，保存失败', config: clean, scoped: false };
  }
}

export function resetCardPhoneWallpaperOverride(scopeKey = '') {
  const ck = cardWpKey(scopeKey);
  if (!ck) return { ok: true };
  memoryCardWallpaperCache.delete(ck);
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(ck);
  } catch {}
  return { ok: true };
}

export function resolvePhoneWallpaperStyle(cfg = loadPhoneWallpaperConfig()) {
  const dimObj = PHONE_WALLPAPER_DIMS.find((d) => d.id === cfg?.dim) || PHONE_WALLPAPER_DIMS[0];
  const brightness = clampBrightness(cfg?.brightness ?? 1);
  if (cfg?.presetId === 'custom' && cfg?.customUrl) {
    return {
      kind: 'custom',
      isCustomOrImage: true,
      artThemeId: '',
      desktopDark: true,
      imageUrl: cfg.customUrl,
      gradient: '',
      overlay: dimObj.overlay,
      brightness,
      label: '自定义壁纸',
    };
  }
  const preset = PHONE_WALLPAPER_PRESETS.find((p) => p.id === cfg?.presetId) || PHONE_WALLPAPER_PRESETS[0];
  if (preset.kind === 'procedural') {
    return {
      kind: 'procedural',
      isCustomOrImage: false,
      artThemeId: preset.id,
      desktopDark: Boolean(preset.desktopDark),
      imageUrl: '',
      gradient: preset.preview,
      overlay: dimObj.overlay,
      brightness,
      label: preset.name,
    };
  }
  if (preset.kind === 'scene') {
    const url = resolveCountySceneBackdrop({ placeName: preset.placeName }) || '';
    if (url) {
      return {
        kind: 'scene',
        isCustomOrImage: true,
        artThemeId: '',
        desktopDark: true,
        imageUrl: url,
        gradient: preset.preview,
        overlay: dimObj.overlay,
        brightness,
        label: preset.name,
      };
    }
  }
  return {
    kind: 'gradient',
    isCustomOrImage: false,
    artThemeId: '',
    desktopDark: preset.desktopDark !== false,
    imageUrl: '',
    gradient: preset.value || preset.preview,
    overlay: dimObj.overlay,
    brightness,
    label: preset.name,
  };
}
