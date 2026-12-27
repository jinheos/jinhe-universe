/**
 * 金河宇宙 OS 7.5 · 小手机桌面壁纸与遮罩配置（纯数据，零 DOM）
 *
 * 支持：8 套内置壁纸（含实景夜景 + 极简渐变）+ 本机图片上传压缩保存 + 任意图片 URL + 遮罩深浅调节。
 */

import { resolveCountySceneBackdrop } from './county_scene_pool.js';

export const PHONE_WALLPAPER_STORAGE_KEY = 'jinhe_phone_wallpaper_v1';

export const PHONE_WALLPAPER_PRESETS = Object.freeze([
  {
    id: 'default',
    name: '极夜磨砂',
    kind: 'gradient',
    value: 'linear-gradient(160deg, #111522 0%, #0b0e16 55%, #161124 100%)',
    preview: 'linear-gradient(145deg, #1d2540, #0c101a)',
  },
  {
    id: 'nightmarket',
    name: '解放路夜市',
    kind: 'scene',
    placeName: '解放路夜市',
    preview: 'linear-gradient(145deg, #532645, #1f1428)',
  },
  {
    id: 'billiard',
    name: '皇冠台球厅',
    kind: 'scene',
    placeName: '皇冠台球厅',
    preview: 'linear-gradient(145deg, #194d3b, #101f22)',
  },
  {
    id: 'river',
    name: '滨河夜色',
    kind: 'scene',
    placeName: '金水河畔',
    preview: 'linear-gradient(145deg, #1a3357, #111829)',
  },
  {
    id: 'sakura',
    name: '霓虹樱粉',
    kind: 'gradient',
    value: 'linear-gradient(160deg, #3c1738 0%, #1d1229 48%, #581c4f 100%)',
    preview: 'linear-gradient(145deg, #a83279, #2b1331)',
  },
  {
    id: 'ocean',
    name: '深海流光',
    kind: 'gradient',
    value: 'linear-gradient(160deg, #0c2c44 0%, #0a1829 52%, #114357 100%)',
    preview: 'linear-gradient(145deg, #1d6f8a, #0a1a2e)',
  },
  {
    id: 'oled',
    name: '纯粹暗黑',
    kind: 'gradient',
    value: 'linear-gradient(180deg, #06070a 0%, #0d0f14 100%)',
    preview: 'linear-gradient(145deg, #1a1d24, #050608)',
  },
  {
    id: 'daylight',
    name: '晴空微光',
    kind: 'gradient',
    value: 'linear-gradient(160deg, #274472 0%, #41729f 52%, #23395d 100%)',
    preview: 'linear-gradient(145deg, #5885af, #274472)',
  },
]);

export const PHONE_WALLPAPER_DIMS = Object.freeze([
  { id: 'light', label: '清透', overlay: 'rgba(8, 10, 16, 0.24)' },
  { id: 'medium', label: '适中', overlay: 'rgba(8, 10, 16, 0.44)' },
  { id: 'deep', label: '深邃', overlay: 'rgba(8, 10, 16, 0.66)' },
]);

export function loadPhoneWallpaperConfig() {
  const fallback = { presetId: 'default', customUrl: '', dim: 'medium' };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(PHONE_WALLPAPER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      presetId: String(parsed.presetId || 'default'),
      customUrl: String(parsed.customUrl || ''),
      dim: ['light', 'medium', 'deep'].includes(parsed.dim) ? parsed.dim : 'medium',
    };
  } catch {
    return fallback;
  }
}

export function savePhoneWallpaperConfig(cfg) {
  const clean = {
    presetId: String(cfg?.presetId || 'default'),
    customUrl: String(cfg?.customUrl || '').trim(),
    dim: ['light', 'medium', 'deep'].includes(cfg?.dim) ? cfg.dim : 'medium',
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_WALLPAPER_STORAGE_KEY, JSON.stringify(clean));
    }
    return { ok: true, config: clean };
  } catch (err) {
    return { ok: false, error: err?.message || '壁纸过大，保存失败', config: clean };
  }
}

export function resolvePhoneWallpaperStyle(cfg = loadPhoneWallpaperConfig()) {
  const dimObj = PHONE_WALLPAPER_DIMS.find((d) => d.id === cfg?.dim) || PHONE_WALLPAPER_DIMS[1];
  if (cfg?.presetId === 'custom' && cfg?.customUrl) {
    return {
      isCustomOrImage: true,
      imageUrl: cfg.customUrl,
      gradient: '',
      overlay: dimObj.overlay,
      label: '自定义壁纸',
    };
  }
  const preset = PHONE_WALLPAPER_PRESETS.find((p) => p.id === cfg?.presetId) || PHONE_WALLPAPER_PRESETS[0];
  if (preset.kind === 'scene') {
    const url = resolveCountySceneBackdrop({ placeName: preset.placeName }) || '';
    if (url) {
      return {
        isCustomOrImage: true,
        imageUrl: url,
        gradient: preset.preview,
        overlay: dimObj.overlay,
        label: preset.name,
      };
    }
  }
  return {
    isCustomOrImage: false,
    imageUrl: '',
    gradient: preset.value || preset.preview,
    overlay: dimObj.overlay,
    label: preset.name,
  };
}
