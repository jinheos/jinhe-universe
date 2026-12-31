/**
 * 金河宇宙 OS · v3.0.1 Phase 0 冻结契约与实施常量
 *
 * 严格对齐《金河宇宙通用插件_完整设计方案.md》第 11 节封版规范：
 * - 7 组标准化数据契约（明确区分功能栏目 sections 与状态指标 metrics）
 * - 5 级信息传播范围硬门禁（听风绝不越权扩散）
 * - 5 态楼层变量诊断状态（绝不把向前兜底误判为本楼更新成功）
 * - 快照回退 7 条存档安全硬护栏与四张现役旧卡只读保护
 * - 三种显示模式端侧与旧卡防双状态栏硬约束
 */

export const V3_CONTRACT_VERSION = '3.0.1';

/**
 * 金河宇宙 OS 8.0 · 公共美术图床统一解析器（Cloudflare R2 优先，支持 localStorage 自定义镜像基底覆盖）
 */
export const PLUGIN_ASSET_CDN_BASE = 'https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/jinhe-os8-assets';
const PLUGIN_ASSET_CDN_KEY = 'jinhe_plugin_asset_cdn_base_v1';
let memoryPluginAssetCdnBase = '';

export function getPluginAssetBaseUrl() {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = String(localStorage.getItem(PLUGIN_ASSET_CDN_KEY) || '').trim();
      if (v) return v.replace(/\/+$/, '');
    }
  } catch {}
  return memoryPluginAssetCdnBase || PLUGIN_ASSET_CDN_BASE;
}

export function setPluginAssetBaseUrl(url = '') {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  memoryPluginAssetCdnBase = clean;
  try {
    if (typeof localStorage !== 'undefined') {
      if (clean) localStorage.setItem(PLUGIN_ASSET_CDN_KEY, clean);
      else localStorage.removeItem(PLUGIN_ASSET_CDN_KEY);
    }
  } catch {}
  return clean || PLUGIN_ASSET_CDN_BASE;
}

export function resolvePluginAssetUrl(relPath = '') {
  const raw = String(relPath || '').trim();
  if (!raw) return '';
  if (/^(?:https?:\/\/|blob:|data:)/i.test(raw)) return raw;
  const clean = raw.replace(/^(?:\.\.\/|\.\/|\/)+/, '').replace(/^assets\//i, '');
  if (!clean) return '';
  const encoded = clean.split('/').map((seg) => encodeURIComponent(seg)).join('/');
  return `${getPluginAssetBaseUrl()}/${encoded}`;
}

/**
 * 7 组标准化数据契约（万相 70% 底座共享）
 */
export const V3_DATA_CONTRACT_KEYS = Object.freeze([
  'meta',
  'sections',
  'metrics',
  'cast',
  'deltas',
  'slots',
  'theme',
]);

/**
 * 人物志 9 类可选档案块（有数据才展示，绝不强迫每张卡维护全部字段）
 */
export const CAST_PROFILE_BLOCKS = Object.freeze([
  'identity',     // 基础身份
  'appearance',   // 外观状态
  'relationship', // 人物关系
  'activity',     // 当前动态
  'sharedEvents', // 共同经历
  'memories',     // 人物记忆
  'socialGraph',  // 社会关系
  'collection',   // 人物收藏
  'customAttrs',  // 专属属性
]);

/**
 * 「听风」5 级信息传播范围硬门禁
 */
export const WIND_PROPAGATION_SCOPES = Object.freeze({
  private: {
    code: 'private',
    label: '私密',
    allowedLayers: Object.freeze(['after_parting']),
    allowPublicGossip: false,
  },
  internal: {
    code: 'internal',
    label: '内部',
    allowedLayers: Object.freeze(['circle_reaction']),
    allowPublicGossip: false,
  },
  circle: {
    code: 'circle',
    label: '圈内',
    allowedLayers: Object.freeze(['circle_reaction']),
    allowPublicGossip: false,
  },
  public: {
    code: 'public',
    label: '公开',
    allowedLayers: Object.freeze(['street_gossip', 'circle_reaction']),
    allowPublicGossip: true,
  },
  history: {
    code: 'history',
    label: '历史',
    allowedLayers: Object.freeze(['street_gossip', 'years_later']),
    allowPublicGossip: true,
  },
});

/**
 * MVU 护航器：5 种楼层变量状态（严格区分当前楼层已更新与暂时沿用上一楼）
 */
export const FLOOR_VAR_STATES = Object.freeze({
  UPDATED: 'UPDATED',             // 当前楼层已更新
  PENDING_MVU: 'PENDING_MVU',     // 当前楼层正在更新（含额外模型异步宽限窗口）
  NO_CHANGE: 'NO_CHANGE',         // 当前楼层无变化（纯对白或无变动指令）
  FALLBACK_PREV: 'FALLBACK_PREV', // 暂时沿用上一楼数据（展示可用，但诊断不视为本楼已落盘）
  WARN: 'WARN',                   // 当前楼层存在明确异常（有更新标签却零变化、Zod 拦截、标签损坏等）
});

/**
 * 四张未改造现役旧卡（保持只读共存与原卡状态栏不动，默认锁定沉浸模式，严禁越权写回）
 */
export const LEGACY_READONLY_CARD_IDS = Object.freeze([
  'jinhe.modern.county',
  'jinhe.modern.campus',
  'jinhe.modern.carnation',
  'jinhe.wasteland.torch',
]);

export function isLegacyReadonlyCard(cardId) {
  return LEGACY_READONLY_CARD_IDS.includes(String(cardId || '').trim());
}

/**
 * 三种显示模式与端侧 / 旧卡防双状态栏硬约束
 */
export const DISPLAY_MODES = Object.freeze(['immersive', 'traditional', 'docked']);

export function resolveEffectiveDisplayMode({
  preferredMode = 'immersive',
  viewportWidth = 1280,
  cardId = null,
  cardOptInTraditional = false,
} = {}) {
  const mode = DISPLAY_MODES.includes(preferredMode) ? preferredMode : 'immersive';
  const width = Number(viewportWidth) || 0;

  // 1. 手机窄屏（< 1024px）强制禁止常驻固定侧栏，避免挤压正文
  if (mode === 'docked' && width < 1024) {
    return {
      mode: 'immersive',
      downgraded: true,
      reason: 'NARROW_VIEWPORT_NO_DOCKED',
    };
  }

  // 2. 四张未改造现役旧卡默认锁定沉浸模式，防止与原卡楼层下方状态栏叠出双状态栏
  if (mode === 'traditional' && isLegacyReadonlyCard(cardId) && !cardOptInTraditional) {
    return {
      mode: 'immersive',
      downgraded: true,
      reason: 'LEGACY_CARD_AVOID_DOUBLE_STATUSBAR',
    };
  }

  return {
    mode,
    downgraded: false,
    reason: 'OK',
  };
}

/**
 * 随时代变化的侧边小器物预设
 */
export const ERA_SIDE_ARTIFACTS = Object.freeze({
  ancient: { id: 'jade_seal', label: '玉印', glyph: '印', hint: '宗族牙牌 · 万世留痕' },
  modern: { id: 'phone_pill', label: '随身机', glyph: '讯', hint: '现代随身伴侣 · 万世留痕' },
  carnation: { id: 'gilded_card', label: '名帖', glyph: '帖', hint: '暗金名帖 · 万世留痕' },
  wasteland: { id: 'beacon_led', label: '信标', glyph: '火', hint: '废土终端信标 · 万世留痕' },
  default: { id: 'jinhe_seal', label: '金河', glyph: '河', hint: '金河宇宙 · 万世留痕' },
});

export function resolveEraArtifact(cardId, era = null) {
  if (cardId === 'jinhe.modern.carnation') return ERA_SIDE_ARTIFACTS.carnation;
  if (era === 'ancient' || cardId === 'jinhe.ancient.family') return ERA_SIDE_ARTIFACTS.ancient;
  if (era === 'wasteland' || cardId === 'jinhe.wasteland.torch') return ERA_SIDE_ARTIFACTS.wasteland;
  if (era === 'modern' || cardId === 'jinhe.modern.county' || cardId === 'jinhe.modern.campus') {
    return ERA_SIDE_ARTIFACTS.modern;
  }
  return ERA_SIDE_ARTIFACTS.default;
}

/**
 * 标准角色卡接入模板目录清单（供后续新卡统一接入万相系统）
 */
export const STANDARD_CARD_TEMPLATE_FILES = Object.freeze([
  'card.json',
  'ui.json',
  'bindings.json',
  'people.json',
  'events.json',
  'theme.json',
  'voice.json',
  'assets/',
  'custom/',
  'tests/',
]);

/**
 * 独立白名单脱敏客服报告允许字段（严禁包含聊天正文、剧情片段、人物行动摘要、原始聊天标识与 API Key）
 */
export const SUPPORT_REPORT_WHITELIST = Object.freeze([
  'reportVersion',
  'generatedAt',
  'hostVersion',
  'tavernHelperVersion',
  'mvuStatus',
  'mvuVersion',
  'osVersion',
  'protocolVersion',
  'cardId',
  'cardVersion',
  'updateMode',
  'abnormalFloorIndex',
  'floorVarState',
  'errorCategory',
  'attemptedActions',
]);
