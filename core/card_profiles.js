/**
 * 金河宇宙 OS 7.6 · 按卡变形形态注册表（Card Profile Registry）
 *
 * 原则：一套通用沉浸底座 + 按 cardId 声明式变形，严禁跨卡串场；
 * 以后每新增一张角色卡，只需 registerCardProfile(cardId, profile) 即可独立长出专属插件形态。
 */

import { resolvePluginAssetUrl } from './v3_contracts.js';

function relUrl(p) {
  return resolvePluginAssetUrl(p);
}

const ANCIENT_PORTRAITS = Object.freeze({
  柳穗儿: '../assets/portraits/ancient/liu_suier.webp',
  沈明珠: '../assets/portraits/ancient/shen_mingzhu.webp',
  秦红绡: '../assets/portraits/ancient/qin_hongxiao.webp',
  裴清辞: '../assets/portraits/ancient/pei_qingci.webp',
  韩素心: '../assets/portraits/ancient/han_suxin.webp',
  顾昭仪: '../assets/portraits/ancient/gu_zhaoyi.webp',
  陆绮罗: '../assets/portraits/ancient/lu_qiluo.webp',
  萧长宁: '../assets/portraits/ancient/xiao_changning.webp',
});

const ANCIENT_BACKDROPS = Object.freeze([
  '../assets/scenes/ancient/ancient_bridge_north.webp',
  '../assets/scenes/ancient/ancient_four_seasons.webp',
  '../assets/scenes/ancient/ancient_county_overview.webp',
  '../assets/scenes/ancient/ancient_mansion_iso.webp',
  '../assets/scroll/river.webp',
]);

export function resolveAncientBuiltinPortrait(name) {
  const rel = ANCIENT_PORTRAITS[String(name || '').trim()];
  return rel ? relUrl(rel) : '';
}

export function resolveAncientBackdropUrl({ placeId = '', placeName = '', sceneSeed = 0 } = {}) {
  const txt = `${placeId} ${placeName}`;
  if (/bridge_north|桥北|旧宅|祖宅|正堂/.test(txt)) return relUrl(ANCIENT_BACKDROPS[0]);
  if (/大府|府邸|宗祠|院/.test(txt)) return relUrl(ANCIENT_BACKDROPS[3]);
  if (/西河|渡口|码头|金水河/.test(txt)) return relUrl(ANCIENT_BACKDROPS[4]);
  const idx = Math.abs(Number(sceneSeed) || 0) % ANCIENT_BACKDROPS.length;
  return relUrl(ANCIENT_BACKDROPS[idx]);
}

const BUILTIN_PROFILES = {
  'jinhe.modern.county': {
    mode: 'modern_county',
    actorsLabel: '人物志',
    atlasLabel: '大世界',
    phoneLabel: '随身机',
    moreLabel: '典藏',
    windLabel: '吃瓜',
    showPhone: true,
    defaultToolApp: 'home',
    showDialectToggle: true,
    stageThemeHint: '金河县 · 雨夜烟火',
  },
  'jinhe.ancient.family': {
    mode: 'ancient_family',
    actorsLabel: '宗谱',
    atlasLabel: '舆图',
    phoneLabel: '家乘',
    moreLabel: '春秋',
    windLabel: '听风',
    showPhone: true,
    defaultToolApp: 'memo',
    showDialectToggle: false,
    stageThemeHint: '大雍金河 · 灯火书卷',
  },
  'jinhe.modern.campus': {
    mode: 'modern_campus',
    actorsLabel: '人物志',
    atlasLabel: '校图',
    phoneLabel: '手机',
    moreLabel: '典藏',
    windLabel: '听风',
    showPhone: true,
    defaultToolApp: 'home',
    showDialectToggle: false,
    stageThemeHint: '金河大学 · 晚霞校园',
  },
  'jinhe.modern.carnation': {
    mode: 'modern_carnation',
    actorsLabel: '人物志',
    atlasLabel: '舆图',
    phoneLabel: '随身',
    moreLabel: '典藏',
    windLabel: '听风',
    showPhone: true,
    defaultToolApp: 'home',
    showDialectToggle: false,
    stageThemeHint: '康乃馨 · 微醺暗夜',
  },
  'jinhe.wasteland.torch': {
    mode: 'wasteland_torch',
    actorsLabel: '人物志',
    atlasLabel: '废土图',
    phoneLabel: '终端',
    moreLabel: '典藏',
    windLabel: '电台',
    showPhone: false,
    defaultToolApp: 'home',
    showDialectToggle: false,
    stageThemeHint: '锈镇 · 93.7 短波',
  },
};

const DEFAULT_PROFILE = Object.freeze({
  mode: 'generic',
  actorsLabel: '人物志',
  atlasLabel: '舆图',
  phoneLabel: '工具',
  moreLabel: '典藏',
  windLabel: '听风',
  showPhone: false,
  defaultToolApp: 'home',
  showDialectToggle: false,
  stageThemeHint: '沉浸阅读舞台',
});

const UNIVERSAL_GENRE_PROFILES = Object.freeze({
  modern: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_modern', actorsLabel: '人物志', atlasLabel: '城图', phoneLabel: '随身机', moreLabel: '手账', showPhone: true, stageThemeHint: '都市 · 沉浸阅读' }),
  ancient: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_ancient', actorsLabel: '人物志', atlasLabel: '舆图', phoneLabel: '锦匣', moreLabel: '手札', showPhone: true, stageThemeHint: '古韵 · 灯火书卷' }),
  wuxia: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_wuxia', actorsLabel: '故交录', atlasLabel: '江湖图', phoneLabel: '行囊', moreLabel: '见闻', showPhone: true, stageThemeHint: '江湖 · 烟雨行囊' }),
  xianxia: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_xianxia', actorsLabel: '道友录', atlasLabel: '山海图', phoneLabel: '玉简', moreLabel: '游历', showPhone: true, stageThemeHint: '仙途 · 灵韵玉简' }),
  fantasy: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_fantasy', actorsLabel: '同伴录', atlasLabel: '世界图', phoneLabel: '手册', moreLabel: '旅记', showPhone: true, stageThemeHint: '异界 · 冒险手册' }),
  scifi: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_scifi', actorsLabel: '船员志', atlasLabel: '星图', phoneLabel: '终端', moreLabel: '日志', showPhone: true, stageThemeHint: '星海 · 个人终端' }),
  waste: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_waste', actorsLabel: '幸存者', atlasLabel: '航图', phoneLabel: '电台', moreLabel: '路线', showPhone: true, stageThemeHint: '废土 · 短波余烬' }),
  neutral: Object.freeze({ ...DEFAULT_PROFILE, mode: 'universal_neutral', actorsLabel: '人物志', atlasLabel: '地图', phoneLabel: '手账', moreLabel: '典藏', showPhone: true, stageThemeHint: '沉浸阅读舞台' }),
});

const customProfiles = new Map();

export function registerCardProfile(cardId, profile) {
  const id = String(cardId || '').trim();
  if (!/^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(id) || /^jinhe\./i.test(id) || Object.hasOwn(BUILTIN_PROFILES,id) || customProfiles.has(id) || !profile || typeof profile !== 'object') return false;
  customProfiles.set(id, Object.freeze({ ...DEFAULT_PROFILE, ...profile }));
  return true;
}

export function getCardProfile(sessionOrCardId) {
  const isObj = sessionOrCardId && typeof sessionOrCardId === 'object';
  const cardId = isObj ? String(sessionOrCardId.cardId || '').trim() : String(sessionOrCardId || '').trim();
  if (customProfiles.has(cardId)) return customProfiles.get(cardId);
  if (Object.hasOwn(BUILTIN_PROFILES, cardId)) return BUILTIN_PROFILES[cardId];
  if (isObj && !cardId && (sessionOrCardId.universalGenre || sessionOrCardId.cardOrigin === 'third_party_generic' || sessionOrCardId.cardOrigin === 'third_party_declared')) {
    const g = String(sessionOrCardId.universalGenre || 'neutral');
    const base = UNIVERSAL_GENRE_PROFILES[g] || UNIVERSAL_GENRE_PROFILES.neutral;
    return sessionOrCardId.nativePhoneDetected
      ? Object.freeze({ ...base, phoneLabel: '工具', showPhone: true })
      : base;
  }
  return DEFAULT_PROFILE;
}

export function isBuiltinCard(id) { return Object.hasOwn(BUILTIN_PROFILES, id); }
export function unregisterCardProfile(id) { return customProfiles.delete(id); }
