/**
 * 金河宇宙 OS · 人物管理与多形态立绘轻量常量与范围工具
 * 从 core/character_studio.js 剥离，避免首屏静态加载整套生图/穿搭/差异提炼引擎。
 */

export const CHARACTER_STUDIO_KEY_PREFIX = 'character_studio_v1:';
export const PROTAGONIST_ACTOR_KEY = 'protagonist';

export const PORTRAIT_PRESETS = Object.freeze([
  {
    id: 'avatar',
    label: '大头头像',
    aspect: 'square',
    tags: 'close-up portrait, head and shoulders, face focus, looking at viewer',
  },
  {
    id: 'halfbody',
    label: '半身立绘',
    aspect: 'portrait',
    tags: 'upper body, waist up, cowboy shot, detailed face and clothing',
  },
  {
    id: 'fullbody',
    label: '全身立绘',
    aspect: 'portrait',
    tags: 'full body, standing, head to toe, complete outfit, balanced proportion',
  },
  {
    id: 'default',
    label: '自由构图',
    aspect: 'portrait',
    tags: 'medium shot, natural framing, atmospheric depth',
  },
]);

export const PORTRAIT_THEMES = Object.freeze([
  {
    id: 'default',
    label: '标准立绘',
    optInOnly: false,
    tags: 'clean character portrait, natural lighting, refined details',
  },
  {
    id: 'cinematic',
    label: '精彩瞬间',
    optInOnly: false,
    tags: 'cinematic, dramatic angle, dynamic pose, depth of field, storytelling moment',
  },
  {
    id: 'allure',
    label: '角色魅力',
    optInOnly: false,
    tags: 'alluring gaze, soft rim light, bokeh, graceful contrapposto, atmospheric glow',
  },
  {
    id: 'emotion',
    label: '情绪特写',
    optInOnly: false,
    tags: 'expressive face, vivid micro-expression, mood lighting, emotional close focus',
  },
  {
    id: 'fashion',
    label: '服装细节',
    optInOnly: false,
    tags: 'detailed clothing, intricate fabric texture, fashion pose, clear outfit silhouette',
  },
  {
    id: 'nsfw',
    label: '亲密情节',
    optInOnly: true,
    tags: 'intimate atmosphere, sensual lighting, private room, flushed skin, delicate fabric',
  },
]);

export const PORTRAIT_EMOTIONS = Object.freeze([
  { id: 'auto', label: '自动', tags: '' },
  { id: 'happy', label: '喜悦', tags: '{{smile}}, {{happy}}, bright eyes, warm lighting' },
  { id: 'shy', label: '害羞', tags: '{{blush}}, looking away, downcast eyes, shy expression' },
  { id: 'angry', label: '愤怒', tags: '{{angry}}, furrowed eyebrows, intense glare, dramatic shadow' },
  { id: 'sad', label: '哀伤', tags: '{{tears}}, melancholic gaze, downcast eyes, cool moody lighting' },
  { id: 'allure', label: '微醺/撩人', tags: '{{half-closed eyes}}, parted lips, subtle smirk, soft blush' },
  { id: 'calm', label: '冷漠/克制', tags: 'expressionless, calm cold gaze, composed posture' },
]);

export const CHARACTER_VISUAL_GROUPS = Object.freeze({
  overview: {
    label: '人物概况',
    fields: [
      { key: '外貌年龄', scope: 'fixed' },
      { key: '肤色质感', scope: 'fixed' },
      { key: '身份气质', scope: 'current' },
      { key: '整体印象', scope: 'current' },
    ],
  },
  beauty: {
    label: '面容与发妆',
    fields: [
      { key: '脸型五官', scope: 'fixed' },
      { key: '眼型瞳色', scope: 'fixed' },
      { key: '发色发型', scope: 'fixed' },
      { key: '妆容花钿', scope: 'current' },
    ],
  },
  body: {
    label: '身材与体态',
    fields: [
      { key: '身高体态', scope: 'fixed' },
      { key: '肩颈曲线', scope: 'fixed' },
      { key: '手足特征', scope: 'fixed' },
    ],
  },
  clothing: {
    label: '当前穿搭',
    fields: [
      { key: '穿搭风格', scope: 'current' },
      { key: '外衣/上装', scope: 'current' },
      { key: '下装/鞋袜', scope: 'current' },
      { key: '里衣细节', scope: 'current' },
    ],
  },
  accessories: {
    label: '配饰细节',
    fields: [
      { key: '发饰耳饰', scope: 'current' },
      { key: '颈饰手饰', scope: 'current' },
      { key: '随身器物', scope: 'current' },
    ],
  },
  scene: {
    label: '姿态与场景',
    fields: [
      { key: '当前姿态', scope: 'current' },
      { key: '神态目光', scope: 'current' },
      { key: '所处环境', scope: 'current' },
    ],
  },
});

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function cleanStr(v, max = 600) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function normalizeActorKey(rawKey, fallbackName = '') {
  const s = cleanStr(rawKey, 120);
  if (s === PROTAGONIST_ACTOR_KEY) return PROTAGONIST_ACTOR_KEY;
  if (s && !FORBIDDEN_KEYS.has(s)) return s;
  const name = cleanStr(fallbackName, 80);
  return name ? `actor:${name}` : '';
}

/**
 * 为角色立绘与 DNA 存储解析独立的卡级命名空间：
 * 五张金河卡保持各自 cardId；非金河第三方卡按卡名稳定哈希隔离，避免共用 global 串档。
 */
export function resolveStudioCardScope(cardId, cardName = '') {
  const cid = cleanStr(cardId, 80);
  if (cid && cid !== 'global') return cid;
  const name = cleanStr(cardName, 120);
  if (!name) return 'global';
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `thirdparty_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}
