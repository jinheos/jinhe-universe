/**
 * 金河宇宙 OS · 人物管理与多形态立绘核心引擎（v4.0.7 一期）
 *
 * 吸收自酒馆人物视觉档案与多形态立绘体系，完全解耦第三方表格，零 DOM 依赖（Node + 浏览器通用）：
 * 1. 角色一致性 DNA（永久外貌 appearance + 永久身材 body）与可选同人标签（fanTags），解决多次出图变脸；
 * 2. 4 种构图预设 × 6 大立绘主题 + 情绪微表情 + 2 个默认关闭的叠加开关（包含主角第二人 / 亲密 NSFW 主题）；
 * 3. 6 大分组结构化人物视觉档案（严格区分固定特征 vs 当轮临时状态）；
 * 4. 单角色多图库管理（当前主立绘、随机立绘池、完整生图档案快照用于同参数重绘）。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

const MAX_CUSTOM_OUTFITS = 40;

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

export function createBlankCharacterRecord(actorKey, name = '', role = 'npc') {
  const key = normalizeActorKey(actorKey, name) || `actor_${Date.now()}`;
  return {
    actorKey: key,
    name: cleanStr(name, 80) || (key === PROTAGONIST_ACTOR_KEY ? '主角（我）' : '未命名人物'),
    role: role === 'protagonist' || key === PROTAGONIST_ACTOR_KEY ? 'protagonist' : 'npc',
    summary: '',
    charTags: {
      appearance: '',
      body: '',
      updatedAt: 0,
    },
    useCharTags: true,
    fanwork: false,
    fanTags: {
      character: '',
      copyright: '',
    },
    visualFields: {},
    outfits: [],
    activeOutfitId: '',
    portraits: [],
    packAvatarUrl: '',
    dnaReference: null,
    currentPortraitId: null,
    randomPoolIds: [],
    allowNsfwTheme: false,
    includeProtagonistDefault: false,
    updatedAt: 0,
  };
}

export function normalizePortraitEntry(raw = {}) {
  const id = cleanStr(raw.id, 80) || `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  // 截断 base64 会永久损坏图片。与画册保持相同的 10 MiB 内联上限。
  const imageUrl = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
  if (imageUrl.length > Math.ceil(10 * 1024 * 1024 * 4 / 3) + 128) return null;
  if (!imageUrl || !/^(?:https?:\/\/|\/(?!\/)|blob:|data:image\/(?:png|jpe?g|webp|gif|avif);base64,)/i.test(imageUrl)) return null;
  const presetIds = new Set(PORTRAIT_PRESETS.map((p) => p.id));
  const themeIds = new Set(PORTRAIT_THEMES.map((t) => t.id));
  const emotionIds = new Set(PORTRAIT_EMOTIONS.map((e) => e.id));
  const genRaw = raw.gen && typeof raw.gen === 'object' ? raw.gen : {};
  return {
    id,
    imageUrl,
    preset: presetIds.has(raw.preset) ? raw.preset : 'halfbody',
    theme: themeIds.has(raw.theme) ? raw.theme : 'default',
    emotion: emotionIds.has(raw.emotion) ? raw.emotion : 'auto',
    aspect: ['portrait', 'landscape', 'square'].includes(raw.aspect) ? raw.aspect : 'portrait',
    includeProtagonist: Boolean(raw.includeProtagonist),
    nsfw: Boolean(raw.nsfw),
    styleName: cleanStr(raw.styleName, 80),
    createdAt: Number(raw.createdAt) || Date.now(),
    gen: {
      prompt: cleanStr(genRaw.prompt ?? raw.prompt, 7500),
      negativePrompt: cleanStr(genRaw.negativePrompt ?? raw.negativePrompt, 1600),
      channel: cleanStr(genRaw.channel, 40),
      model: cleanStr(genRaw.model, 80),
      width: Number(genRaw.width) || 0,
      height: Number(genRaw.height) || 0,
      steps: Number(genRaw.steps) || 0,
      cfgScale: Number(genRaw.cfgScale) || 0,
      seed: genRaw.seed !== undefined && genRaw.seed !== null ? Number(genRaw.seed) : -1,
    },
  };
}

export function normalizeCharacterRecord(raw = {}, fallbackKey = '') {
  const key = normalizeActorKey(raw.actorKey || fallbackKey, raw.name);
  const base = createBlankCharacterRecord(key, raw.name, raw.role);
  base.summary = cleanStr(raw.summary, 600);
  if (raw.charTags && typeof raw.charTags === 'object') {
    base.charTags = {
      appearance: cleanStr(raw.charTags.appearance, 1200),
      body: cleanStr(raw.charTags.body, 800),
      updatedAt: Number(raw.charTags.updatedAt) || 0,
    };
  }
  // 只存一份主动选定的压缩参考照。换头像、随机池轮换和新图入库均不改变选图。
  const ref = raw.dnaReference;
  if (typeof ref?.image === 'string' && ref.image.length <= 1200000 &&
      /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(ref.image)) {
    const validRefTypes = new Set(['character', 'character&style', 'style']);
    const rawStrength = ref.strength === undefined || ref.strength === null || ref.strength === '' ? NaN : Number(ref.strength);
    const rawFidelity = ref.fidelity === undefined || ref.fidelity === null || ref.fidelity === '' ? NaN : Number(ref.fidelity);
    base.dnaReference = {
      image: ref.image,
      label: cleanStr(ref.label, 64),
      sourceId: cleanStr(ref.sourceId, 256),
      strength: Number.isFinite(rawStrength) ? Math.min(1, Math.max(0.1, Math.round(rawStrength * 100) / 100)) : 1,
      fidelity: Number.isFinite(rawFidelity) ? Math.min(1, Math.max(0.1, Math.round(rawFidelity * 100) / 100)) : 1,
      type: validRefTypes.has(ref.type) ? ref.type : 'character',
    };
  }
  base.useCharTags = raw.useCharTags !== false;
  base.fanwork = Boolean(raw.fanwork);
  if (raw.fanTags && typeof raw.fanTags === 'object') {
    base.fanTags = {
      character: cleanStr(raw.fanTags.character, 200),
      copyright: cleanStr(raw.fanTags.copyright, 200),
    };
  }
  const vf = {};
  if (raw.visualFields && typeof raw.visualFields === 'object') {
    for (const [groupKey, groupMeta] of Object.entries(CHARACTER_VISUAL_GROUPS)) {
      const srcGroup = raw.visualFields[groupKey];
      if (!srcGroup || typeof srcGroup !== 'object') continue;
      const allowed = new Set(groupMeta.fields.map((f) => f.key));
      const cleanGroup = {};
      for (const [fieldKey, cell] of Object.entries(srcGroup)) {
        if (!allowed.has(fieldKey) || FORBIDDEN_KEYS.has(fieldKey)) continue;
        const val = typeof cell === 'string' ? cleanStr(cell, 500) : cleanStr(cell?.value, 500);
        if (!val) continue;
        cleanGroup[fieldKey] = {
          value: val,
          source: cell?.source === 'story' || cell?.source === 'design' ? cell.source : 'manual',
          evidence: cleanStr(cell?.evidence, 240),
          floor: Number.isInteger(cell?.floor) ? cell.floor : -1,
        };
      }
      if (Object.keys(cleanGroup).length > 0) vf[groupKey] = cleanGroup;
    }
  }
  base.visualFields = vf;

  const customOutfits = Array.isArray(raw.outfits)
    ? raw.outfits
        .map((o) => normalizeOutfitEntry({ ...o, builtIn: false }))
        .filter((o) => o && !BUILT_IN_OUTFIT_TEMPLATES.some((b) => b.id === o.id))
        .slice(0, MAX_CUSTOM_OUTFITS)
    : [];
  base.outfits = customOutfits;
  const validOutfitIds = new Set([
    ...BUILT_IN_OUTFIT_TEMPLATES.map((o) => o.id),
    ...customOutfits.map((o) => o.id),
  ]);
  base.activeOutfitId = validOutfitIds.has(raw.activeOutfitId) ? raw.activeOutfitId : '';

  const portraits = Array.isArray(raw.portraits)
    ? raw.portraits.map((p) => normalizePortraitEntry(p)).filter(Boolean).slice(0, 60)
    : [];
  base.portraits = portraits;
  // 独立记录图包地址，切换头像不占用本地立绘名额，也不清空随机池。
  const avatar = cleanStr(raw.packAvatarUrl, 1025);
  if (avatar.length <= 1024 && /^(?:https?:\/\/[^/\s]+\/|\/(?!\/))/i.test(avatar)
      && !/[\\\s]/.test(avatar) && !/\.svg(?:[?#]|$)/i.test(avatar)) {
    base.packAvatarUrl = avatar;
  }
  const validIds = new Set(portraits.map((p) => p.id));
  base.currentPortraitId = validIds.has(raw.currentPortraitId)
    ? raw.currentPortraitId
    : portraits[0]?.id || null;
  base.randomPoolIds = Array.isArray(raw.randomPoolIds)
    ? [...new Set(raw.randomPoolIds.filter((id) => validIds.has(id)))]
    : [];
  base.allowNsfwTheme = Boolean(raw.allowNsfwTheme);
  base.includeProtagonistDefault = Boolean(raw.includeProtagonistDefault);
  base.updatedAt = Number(raw.updatedAt) || 0;
  return base;
}

export function normalizeCharacterStudioStore(raw = {}) {
  const out = { schema: 1, records: {}, hiddenActors: [] };
  if (!raw || typeof raw !== 'object' || !raw.records || typeof raw.records !== 'object') return out;
  for (const [k, val] of Object.entries(raw.records)) {
    if (FORBIDDEN_KEYS.has(k) || !val || typeof val !== 'object') continue;
    const rec = normalizeCharacterRecord(val, k);
    if (rec.actorKey) out.records[rec.actorKey] = rec;
  }
  const seen = new Set();
  for (const row of Array.isArray(raw.hiddenActors) ? raw.hiddenActors : []) {
    const actorKey = normalizeActorKey(row?.actorKey);
    const name = cleanStr(row?.name, 80);
    if (!actorKey || !name || seen.has(actorKey)) continue;
    seen.add(actorKey);
    out.hiddenActors.push({ actorKey, name });
  }
  return out;
}

// 在场人物的 present_N 是本轮位置。沿用同名旧档，未建档时用姓名生成稳定标识。
export function buildStudioRoster(data, subjects = []) {
  const merged = new Map(Object.entries(data.records));
  const automatic = new Set([PROTAGONIST_ACTOR_KEY]);
  if (!merged.has(PROTAGONIST_ACTOR_KEY)) {
    merged.set(PROTAGONIST_ACTOR_KEY, createBlankCharacterRecord(PROTAGONIST_ACTOR_KEY, '主角（我）', 'protagonist'));
  }
  const previous = new Map();
  for (const row of [...data.hiddenActors, ...merged.values()]) {
    if (/^present_\d+$/.test(row.actorKey)) previous.set(row.name, row.actorKey);
  }
  for (const sub of subjects) {
    const name = cleanStr(sub?.name, 80);
    const key = sub?.source === 'stat_data' && name
      ? previous.get(name) || `present:${name}`
      : normalizeActorKey(sub?.id, name);
    if (!key) continue;
    automatic.add(key);
    const rec = merged.get(key) || createBlankCharacterRecord(key, name);
    const summary = rec.summary || cleanStr(sub?.summary, 600);
    merged.set(key, { ...rec, summary });
  }
  const hiddenKeys = new Set(data.hiddenActors.map(row => row.actorKey));
  const characters = [];
  for (const [key, rec] of merged) {
    if (hiddenKeys.has(key)) continue;
    // 旧版「新增人物」同样以 actor: 开头。其他来源未知的记录保守处理。
    const manual = key.startsWith('actor:') && rec.role !== 'protagonist' && !automatic.has(key);
    characters.push({ ...rec, manual, automatic: automatic.has(key) });
  }
  characters.sort((a, b) =>
    Number(b.role === 'protagonist') - Number(a.role === 'protagonist') ||
    b.portraits.length - a.portraits.length || a.name.localeCompare(b.name, 'zh-CN'));
  return { characters, hiddenActors: data.hiddenActors };
}

/**
 * 零外部依赖本地外貌 DNA 初拟（未配置文房副手时也可用，玩家可编辑后锁定）
 */
export function extractLocalDnaSuggestion({ name = '', summary = '', visualFields = {} } = {}) {
  const beauty = visualFields?.beauty || {};
  const body = visualFields?.body || {};
  const overview = visualFields?.overview || {};
  const appParts = [
    beauty['脸型五官']?.value,
    beauty['眼型瞳色']?.value,
    beauty['发色发型']?.value,
    overview['肤色质感']?.value,
    overview['外貌年龄']?.value,
  ].filter(Boolean);
  const bodyParts = [
    body['身高体态']?.value,
    body['肩颈曲线']?.value,
    body['手足特征']?.value,
  ].filter(Boolean);
  const cleanSummary = cleanStr(summary, 280);
  return {
    appearance: appParts.length > 0
      ? appParts.join(', ')
      : cleanSummary
        ? `${name ? `${name}, ` : ''}${cleanSummary}`
        : `${name || 'character'}, detailed face, expressive eyes, consistent hair and facial features`,
    body: bodyParts.length > 0
      ? bodyParts.join(', ')
      : 'natural proportion, graceful posture',
    source: 'local_fallback',
  };
}

// 括号与 NAI 权重块感知的顶层标签拆分器，避免拆分 {a, b} / (a:1.2) / 1.2::a, b:: 内部
function splitPromptTags(str) {
  const s = String(str || '');
  const out = [];
  let buf = '';
  let depthParen = 0;
  let depthBrace = 0;
  let depthBracket = 0;
  let inDoubleColon = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === ':' && s[i + 1] === ':') {
      inDoubleColon = !inDoubleColon;
      buf += '::';
      i += 1;
      continue;
    }
    if (ch === '(') depthParen += 1;
    else if (ch === ')' && depthParen > 0) depthParen -= 1;
    else if (ch === '{') depthBrace += 1;
    else if (ch === '}' && depthBrace > 0) depthBrace -= 1;
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']' && depthBracket > 0) depthBracket -= 1;
    if ((ch === ',' || ch === '，' || ch === '\n') && !depthParen && !depthBrace && !depthBracket && !inDoubleColon) {
      const trimmed = buf.trim();
      if (trimmed) out.push(trimmed);
      buf = '';
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  return out;
}

function normalizePromptToken(part) {
  return String(part || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function stripWeightWrapper(part) {
  let s = normalizePromptToken(part);
  s = s.replace(/^-?\d+(?:\.\d+)?::([\s\S]*?)::$/, '$1').trim();
  while (
    (s.startsWith('{') && s.endsWith('}')) ||
    (s.startsWith('[') && s.endsWith(']')) ||
    (s.startsWith('(') && s.endsWith(')'))
  ) {
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/:\s*-?\d+(?:\.\d+)?$/, '').trim();
  return s;
}

// 只补当前人物缺少的固定标签。保留用户原文、权重组及多角色分行。
export function withFixedDna(prompt, record, context = {}) {
  const text = String(prompt || '').trim();
  if (!record?.useCharTags || (record.fanwork && (record.fanTags?.character || record.fanTags?.copyright))) return text;
  const visibility = evaluateLuanhongVisibility({
    cardId: context.cardId, campusStage: context.campusStage ?? 0,
    explicitlyUnlocked: Boolean(context.luanhongUnlocked),
  });
  const seen = new Set();
  const seenCore = new Set();
  for (const seg of splitPromptTags(text)) {
    const strippedSeg = seg
      .replace(/^\s*(?:Character\s+\d+\s+Prompt|Scene\s+Composition)\s*[:：]\s*/i, '')
      .trim();
    for (const candidate of strippedSeg && strippedSeg !== seg ? [seg, strippedSeg] : [seg]) {
      const tok = normalizePromptToken(candidate);
      if (tok) seen.add(tok);
      const core = stripWeightWrapper(candidate);
      if (core) seenCore.add(core);
    }
  }
  const missing = [];
  for (const part of [record.charTags?.appearance, record.charTags?.body]) {
    if (!part) continue;
    const clean = scrubLuanhongLeak(part, visibility).trim();
    if (!clean) continue;
    if (normalizePromptToken(text).includes(normalizePromptToken(clean))) continue;
    const tags = splitPromptTags(clean);
    for (const tag of tags) {
      const token = normalizePromptToken(tag);
      const core = stripWeightWrapper(tag);
      if (!token || seen.has(token) || (core && seenCore.has(core))) continue;
      seen.add(token);
      if (core) seenCore.add(core);
      missing.push(tag.trim());
    }
  }
  if (!missing.length) return text;
  const dna = missing.join(', ');
  if (/^\s*Character\s+1\s+Prompt\s*[:：]/im.test(text)) {
    return text.replace(/^(\s*Character\s+1\s+Prompt\s*[:：][ \t]*)/im, (_, start) => start + dna + ', ');
  }
  return [dna, text].filter(Boolean).join(', ');
}

/**
 * 组装多形态立绘提示词（角色 DNA + 构图 + 主题 + 情绪 + 可选主角第二人 + 防剧透清洗）
 */
export function buildCharacterPortraitPrompt({
  record,
  subject = null,
  preset = 'halfbody',
  theme = 'default',
  emotion = 'auto',
  style = null,
  outfitId = '',
  includeProtagonist = false,
  allowNsfwTheme = false,
  extraPrompt = '',
  recentContext = '',
  protagonistInfo = null,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const rec = normalizeCharacterRecord(record || {});
  const presetObj = PORTRAIT_PRESETS.find((p) => p.id === preset) || PORTRAIT_PRESETS[1];
  const requestedTheme = PORTRAIT_THEMES.find((t) => t.id === theme) || PORTRAIT_THEMES[0];
  // 安全护栏：亲密/NSFW 主题默认关闭，未显式授权时回退标准立绘
  const effectiveTheme = requestedTheme.optInOnly && !allowNsfwTheme ? PORTRAIT_THEMES[0] : requestedTheme;
  const emotionObj = PORTRAIT_EMOTIONS.find((e) => e.id === emotion) || PORTRAIT_EMOTIONS[0];

  const posParts = [];
  if (style?.prefix) posParts.push(cleanStr(style.prefix, 400));

  // 人数与构图：开启「包含主角」时切为双人最少出镜构图
  if (includeProtagonist) {
    posParts.push('2people, focus on main character, companion partially in frame, from behind or hands only, faceless companion');
    if (protagonistInfo?.summary) {
      posParts.push(`companion traits: ${cleanStr(protagonistInfo.summary, 140)}`);
    }
  } else {
    posParts.push('solo, single character focus');
  }
  posParts.push(presetObj.tags);
  posParts.push(effectiveTheme.tags);
  if (emotionObj.tags) posParts.push(emotionObj.tags);

  // 角色一致性：同人模式优先原作 tag；否则优先固定 DNA；最后回退视觉档案与角色摘要
  if (rec.fanwork && (rec.fanTags.character || rec.fanTags.copyright)) {
    const fanParts = [];
    if (rec.fanTags.character) fanParts.push(`1.2::${rec.fanTags.character}::`);
    if (rec.fanTags.copyright) fanParts.push(rec.fanTags.copyright);
    posParts.push(fanParts.join(', '));
  } else if (rec.useCharTags && (rec.charTags.appearance || rec.charTags.body)) {
    if (rec.charTags.appearance) posParts.push(rec.charTags.appearance);
    if (rec.charTags.body) posParts.push(rec.charTags.body);
  } else {
    const fallback = extractLocalDnaSuggestion({
      name: rec.name || subject?.name || '',
      summary: rec.summary || subject?.summary || '',
      visualFields: rec.visualFields,
    });
    posParts.push(fallback.appearance);
    if (fallback.body) posParts.push(fallback.body);
  }

  // 三期：轻量穿搭套组（显式传入 outfitId 优先，其次角色当前激活套组）
  const targetOutfitId = cleanStr(outfitId || rec.activeOutfitId, 64);
  const allOutfits = listCharacterOutfits(rec).all;
  const activeOutfit = targetOutfitId ? allOutfits.find((o) => o.id === targetOutfitId) || null : null;
  if (activeOutfit) {
    const outfitParts = [activeOutfit.tags, activeOutfit.clothing, activeOutfit.accessories].filter(Boolean);
    if (outfitParts.length > 0) posParts.push(outfitParts.join(', '));
  }

  // 当前妆容、气质、穿搭、配饰与场景状态（仅当存在时拼入；若已套用穿搭套组则跳过重复服装组，保留妆容/气质/场景）
  const dynamicTexts = [];
  const extraCurrentSpecs = [
    ['beauty', '妆容花钿'],
    ['overview', '身份气质'],
    ['overview', '整体印象'],
  ];
  for (const [g, k] of extraCurrentSpecs) {
    const val = rec.visualFields?.[g]?.[k]?.value;
    if (val) dynamicTexts.push(`${k}: ${val}`);
  }
  const dynamicGroups = activeOutfit ? ['scene'] : ['clothing', 'accessories', 'scene'];
  for (const g of dynamicGroups) {
    const cells = rec.visualFields?.[g];
    if (!cells) continue;
    for (const [k, cell] of Object.entries(cells)) {
      if (cell?.value) dynamicTexts.push(`${k}: ${cell.value}`);
    }
  }
  if (dynamicTexts.length > 0) {
    posParts.push(dynamicTexts.slice(0, 12).join(', '));
  }

  if (effectiveTheme.id === 'cinematic' && recentContext) {
    posParts.push(`scene moment: ${cleanStr(recentContext, 180)}`);
  }
  if (extraPrompt) {
    posParts.push(cleanStr(extraPrompt, 320));
  }

  let prompt = posParts.filter(Boolean).join(', ');
  let negativePrompt = cleanStr(
    style?.negative || 'lowres, blurry, watermark, text, bad anatomy, bad hands, extra fingers',
    800,
  );
  if (includeProtagonist) {
    negativePrompt = `${negativePrompt}, companion face detailed, stealing focus`;
  }
  if (effectiveTheme.id !== 'nsfw') {
    negativePrompt = `${negativePrompt}, nsfw, explicit`;
  }

  // 严守乱红防剧透总闸（含大学 0/1 阶段禁提真名）
  const luanhongVis = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  if (!luanhongVis.canMentionName) {
    prompt = scrubLuanhongLeak(prompt, luanhongVis);
  }

  return {
    prompt,
    negativePrompt,
    preset: presetObj.id,
    theme: effectiveTheme.id,
    emotion: emotionObj.id,
    aspect: presetObj.aspect,
    includeProtagonist: Boolean(includeProtagonist),
    nsfw: effectiveTheme.id === 'nsfw',
  };
}

// ═══════════════════════════════════════════════════════════════════════
// 二期新增：1. 画师串 + 正负向命名预设库
// ═══════════════════════════════════════════════════════════════════════

export const BUILT_IN_PROMPT_PRESETS = Object.freeze([
  {
    id: 'jinhe_guofeng_ink',
    name: '古风水墨·宣纸工笔',
    builtIn: true,
    artistPrompt: 'artist:wlop, artist:ask_(askzy), traditional chinese ink wash, gongbi painting style',
    positivePrompt: 'masterpiece, best quality, exquisite silk texture, soft warm lantern lighting, poetic atmosphere, intricate embroidery',
    negativePrompt: 'lowres, bad anatomy, bad hands, extra fingers, modern clothes, plastic skin, watermark, text, blurry',
  },
  {
    id: 'jinhe_anime_commercial',
    name: '商业精绘·二次元立绘',
    builtIn: true,
    artistPrompt: 'artist:ciloranko, artist:mika_pikazo, anime key visual, cel shading with luminous gradients',
    positivePrompt: 'masterpiece, best quality, ultra detailed eyes, crisp lineart, vibrant color harmony, studio lighting',
    negativePrompt: 'lowres, worst quality, bad hands, extra digits, cropped, jpeg artifacts, watermark, signature, text',
  },
  {
    id: 'jinhe_republic_film',
    name: '民国胶片·旧梦光影',
    builtIn: true,
    artistPrompt: 'cinematic film photography, vintage 1930s shanghai aesthetic, soft film grain',
    positivePrompt: 'masterpiece, warm tungsten glow, subtle bokeh, refined cheongsam and tailored wool, moody cinematic shadow',
    negativePrompt: 'lowres, neon cyberpunk, cartoon flat color, bad anatomy, extra fingers, watermark, text',
  },
  {
    id: 'jinhe_wasteland_impasto',
    name: '废土厚涂·赛博荒原',
    builtIn: true,
    artistPrompt: 'painterly impasto, gritty sci-fi concept art, dramatic rim lighting',
    positivePrompt: 'masterpiece, best quality, weathered leather and tactical gear, atmospheric dust, stark contrast, cinematic detail',
    negativePrompt: 'lowres, cute chibi, pastel flat background, bad hands, extra limbs, watermark, text',
  },
]);

export function normalizePromptPreset(raw = {}) {
  const id = cleanStr(raw.id, 64) || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (FORBIDDEN_KEYS.has(id)) return null;
  const name = cleanStr(raw.name, 60);
  if (!name) return null;
  return {
    id,
    name,
    builtIn: Boolean(raw.builtIn),
    artistPrompt: cleanStr(raw.artistPrompt, 800),
    positivePrompt: cleanStr(raw.positivePrompt, 1200),
    negativePrompt: cleanStr(raw.negativePrompt, 1200),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function mergePromptPresets(customList = []) {
  const custom = Array.isArray(customList)
    ? customList
        .map((x) => normalizePromptPreset({ ...x, builtIn: false }))
        .filter((x) => x && !BUILT_IN_PROMPT_PRESETS.some((b) => b.id === x.id))
        .slice(0, 30)
    : [];
  return {
    builtIn: BUILT_IN_PROMPT_PRESETS,
    custom,
    all: [...BUILT_IN_PROMPT_PRESETS, ...custom],
  };
}

export function applyPromptPresetToPrompt(built, promptPreset) {
  if (!promptPreset || typeof promptPreset !== 'object') return built;
  const mergeUnique = (...parts) => {
    const out = [];
    for (const p of parts) {
      const s = cleanStr(p, 7500).replace(/^,+|,+$/g, '').trim();
      if (!s) continue;
      if (!out.some((prev) => prev.toLowerCase() === s.toLowerCase())) out.push(s);
    }
    return out.join(', ');
  };
  return {
    ...built,
    prompt: mergeUnique(promptPreset.artistPrompt, promptPreset.positivePrompt, built.prompt),
    negativePrompt: mergeUnique(promptPreset.negativePrompt, built.negativePrompt),
    promptPresetId: promptPreset.id || '',
    promptPresetName: promptPreset.name || '',
  };
}

// ═══════════════════════════════════════════════════════════════════════
// 二期新增：2. 近几楼正文外貌/穿搭差异提炼（文房副手 + 本地兜底 + 原文引文校验）
// ═══════════════════════════════════════════════════════════════════════

export function buildVisualDiffExtractionMessages({ characterName = '', record = null, recentMessages = [], maxChars = 2400 } = {}) {
  const fieldSchemaLines = Object.entries(CHARACTER_VISUAL_GROUPS).map(
    ([gKey, gMeta]) => `- ${gKey}（${gMeta.label}）：${gMeta.fields.map((f) => `${f.key}[${f.scope === 'fixed' ? '固定' : '当前'}]`).join('、')}`,
  );
  const currentSummary = [];
  for (const [gKey, gCells] of Object.entries(record?.visualFields || {})) {
    for (const [fKey, cell] of Object.entries(gCells || {})) {
      if (cell?.value) currentSummary.push(`${gKey}.${fKey}=${cell.value}`);
    }
  }
  let used = 0;
  const floorLines = [];
  for (const m of Array.isArray(recentMessages) ? recentMessages : []) {
    const txt = cleanStr(m?.text ?? m?.mes ?? '', 900);
    if (!txt) continue;
    const line = `[第${Number.isInteger(m?.floor) ? m.floor : '?'}楼] ${txt}`;
    if (used + line.length > maxChars && floorLines.length > 0) break;
    floorLines.push(line);
    used += line.length;
  }

  return [
    {
      role: 'system',
      content:
        '你是严格的角色视觉档案校对员。仅从给定的最近剧情楼层中，提取指定人物明确出现的外貌、穿搭、配饰或姿态场景变化。' +
        '禁止编造未在正文中出现的细节。必须只输出一个 JSON 数组，不要输出任何额外解释或 Markdown。' +
        '数组每项格式：{"group":"clothing","field":"外衣/上装","value":"简明中文描述","evidence":"正文中的原文逐字短句(10~45字)","floor":12}。如果没有任何明确变化，输出 []。',
    },
    {
      role: 'user',
      content:
        `目标人物：${characterName}\n` +
        `允许填写的分组与字段：\n${fieldSchemaLines.join('\n')}\n` +
        `该人物当前已记录档案：${currentSummary.length ? currentSummary.join('；') : '（暂无）'}\n\n` +
        `最近剧情正文：\n${floorLines.join('\n')}`,
    },
  ];
}

function findMatchingFloor(evidence, recentMessages) {
  const ev = cleanStr(evidence, 240);
  if (!ev) return { verified: false, floor: -1 };
  const normEv = ev.replace(/\s+/g, '');
  for (const m of Array.isArray(recentMessages) ? recentMessages : []) {
    const txt = String(m?.text ?? m?.mes ?? '');
    if (!txt) continue;
    if (txt.includes(ev) || txt.replace(/\s+/g, '').includes(normEv)) {
      return { verified: true, floor: Number.isInteger(m?.floor) ? m.floor : -1 };
    }
  }
  return { verified: false, floor: -1 };
}

export function parseVisualDiffCandidates(
  rawText,
  record = null,
  recentMessages = [],
  { cardId = null, campusStage = 0, luanhongUnlocked = false } = {},
) {
  let str = String(rawText || '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(str);
  if (fence) str = fence[1].trim();
  const start = str.indexOf('[');
  const end = str.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return [];
  let parsed;
  try {
    parsed = JSON.parse(str.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const rec = normalizeCharacterRecord(record || {});
  const out = [];
  const seen = new Set();
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const groupKey = cleanStr(item.group, 40);
    const groupMeta = CHARACTER_VISUAL_GROUPS[groupKey];
    if (!groupMeta) continue;
    const fieldKey = cleanStr(item.field, 40);
    const fieldMeta = groupMeta.fields.find((f) => f.key === fieldKey);
    if (!fieldMeta) continue;
    let value = cleanStr(item.value, 240);
    let evidence = cleanStr(item.evidence, 240);
    if (!value) continue;
    const luanhongVis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });
    if (!luanhongVis.canMentionName) {
      value = scrubLuanhongLeak(value, luanhongVis);
      evidence = scrubLuanhongLeak(evidence, luanhongVis);
    }
    const oldValue = rec.visualFields?.[groupKey]?.[fieldKey]?.value || '';
    if (oldValue === value) continue;
    const dedupKey = `${groupKey}::${fieldKey}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    const match = findMatchingFloor(evidence, recentMessages);
    out.push({
      id: `diff_${groupKey}_${fieldKey}`,
      group: groupKey,
      groupLabel: groupMeta.label,
      field: fieldKey,
      scope: fieldMeta.scope,
      oldValue,
      newValue: value,
      evidence: evidence || '（模型未附原文引文）',
      evidenceVerified: match.verified,
      floor: match.verified ? match.floor : Number.isInteger(item.floor) ? item.floor : -1,
      source: 'scribe',
    });
  }
  return out;
}

const LOCAL_DIFF_RULES = [
  {
    group: 'clothing',
    field: '外衣/上装',
    re: /(?:换上了?|身着|穿着|披着|一袭|身穿)([^，。！？；\n]{2,26}?(?:衣|裙|衫|袍|褂|袄|比甲|旗袍|风衣|大衣|礼服|外套|西装|衬衫|长衫|斗篷|战甲|睡衣|纱衣)[^，。！？；\n]{0,8})/,
  },
  {
    group: 'clothing',
    field: '下装/鞋袜',
    re: /(?:穿着|脚踩|踏着|换上|系着)([^，。！？；\n]{2,22}?(?:裙|裤|靴|鞋|袜|履|丝袜|绣鞋)[^，。！？；\n]{0,6})/,
  },
  {
    group: 'accessories',
    field: '发饰耳饰',
    re: /(?:戴着|簪着|斜插着?|佩着|耳垂挂着)([^，。！？；\n]{2,22}?(?:簪|钗|步摇|发带|发卡|耳环|耳坠|发冠|抹额)[^，。！？；\n]{0,6})/,
  },
  {
    group: 'accessories',
    field: '随身器物',
    re: /(?:手持|握着|拎着|怀抱|腰间佩着)([^，。！？；\n]{2,22}?(?:扇|剑|匕首|伞|灯笼|书卷|手枪|玉佩|茶盏|锦囊|手包)[^，。！？；\n]{0,6})/,
  },
  {
    group: 'beauty',
    field: '发色发型',
    re: /(?:挽起|束着|披散着|盘着)([^，。！？；\n]{2,20}?(?:发|髻|辫|长发|短发|马尾)[^，。！？；\n]{0,6})/,
  },
  {
    group: 'beauty',
    field: '妆容花钿',
    re: /(?:画着|点着|施了|抹了)([^，。！？；\n]{2,20}?(?:妆|花钿|胭脂|口红|唇色|黛眉)[^，。！？；\n]{0,6})/,
  },
];

/**
 * 零外部模型依赖本地关键词兜底提炼（未配置文房副手时也可输出带原文逐字引文的对比卡片）
 */
export function extractLocalVisualDiffCandidates({
  characterName = '',
  record = null,
  recentMessages = [],
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const rec = normalizeCharacterRecord(record || {});
  const name = cleanStr(characterName || rec.name, 60);
  const isProtag = rec.role === 'protagonist';
  const out = [];
  const seen = new Set();

  // 从最新楼层往前扫描，优先采纳最近变化
  const msgs = [...(Array.isArray(recentMessages) ? recentMessages : [])].reverse();
  for (const m of msgs) {
    const rawTxt = String(m?.text ?? m?.mes ?? '');
    if (!rawTxt) continue;
    const floor = Number.isInteger(m?.floor) ? m.floor : -1;
    const sentences = rawTxt.split(/[。！？\n]+/).map((s) => s.trim()).filter((s) => s.length >= 6);
    for (const sent of sentences) {
      const mentions = isProtag ? /(?:你|我|自己)/.test(sent) : name && sent.includes(name);
      if (!mentions) continue;
      for (const rule of LOCAL_DIFF_RULES) {
        const dedupKey = `${rule.group}::${rule.field}`;
        if (seen.has(dedupKey)) continue;
        const hit = rule.re.exec(sent);
        if (!hit) continue;
        let val = cleanStr(hit[1], 120);
        let evidence = cleanStr(sent, 120);
        const luanhongVis = evaluateLuanhongVisibility({
          cardId,
          campusStage,
          explicitlyUnlocked: luanhongUnlocked,
        });
        if (!luanhongVis.canMentionName) {
          val = scrubLuanhongLeak(val, luanhongVis);
          evidence = scrubLuanhongLeak(evidence, luanhongVis);
        }
        const oldValue = rec.visualFields?.[rule.group]?.[rule.field]?.value || '';
        if (!val || oldValue === val) continue;
        seen.add(dedupKey);
        const gMeta = CHARACTER_VISUAL_GROUPS[rule.group];
        const fMeta = gMeta.fields.find((f) => f.key === rule.field);
        out.push({
          id: `diff_${rule.group}_${rule.field}`,
          group: rule.group,
          groupLabel: gMeta.label,
          field: rule.field,
          scope: fMeta?.scope || 'current',
          oldValue,
          newValue: val,
          evidence,
          evidenceVerified: true,
          floor,
          source: 'local_fallback',
        });
      }
    }
  }
  return out;
}

export function applyVisualDiffChanges(record, selectedChanges = []) {
  const next = normalizeCharacterRecord(record || {});
  let appliedCount = 0;
  for (const ch of Array.isArray(selectedChanges) ? selectedChanges : []) {
    if (!ch || typeof ch !== 'object') continue;
    const gKey = cleanStr(ch.group, 40);
    const gMeta = CHARACTER_VISUAL_GROUPS[gKey];
    if (!gMeta) continue;
    const fKey = cleanStr(ch.field, 40);
    if (!gMeta.fields.some((f) => f.key === fKey)) continue;
    const val = cleanStr(ch.newValue ?? ch.value, 500);
    if (!val) continue;
    next.visualFields[gKey] = next.visualFields[gKey] || {};
    next.visualFields[gKey][fKey] = {
      value: val,
      source: 'story',
      evidence: cleanStr(ch.evidence, 240),
      floor: Number.isInteger(ch.floor) ? ch.floor : -1,
    };
    appliedCount += 1;
  }
  if (appliedCount > 0) next.updatedAt = Date.now();
  return { record: next, appliedCount };
}

export function addCharacterPortrait(record, rawEntry) {
  const next = normalizeCharacterRecord(record);
  const entry = normalizePortraitEntry(rawEntry);
  if (!entry) return { record: next, added: null };
  next.portraits = [entry, ...next.portraits.filter((p) => p.id !== entry.id)].slice(0, 60);
  if (!next.currentPortraitId) {
    next.currentPortraitId = entry.id;
  }
  next.updatedAt = Date.now();
  return { record: next, added: entry };
}

export function setCurrentPortrait(record, portraitId) {
  const next = normalizeCharacterRecord(record);
  if (next.portraits.some((p) => p.id === portraitId)) {
    next.packAvatarUrl = '';
    next.currentPortraitId = portraitId;
    next.updatedAt = Date.now();
  }
  return next;
}

export function toggleRandomPoolPortrait(record, portraitId) {
  const next = normalizeCharacterRecord(record);
  if (!next.portraits.some((p) => p.id === portraitId)) return next;
  const set = new Set(next.randomPoolIds);
  if (set.has(portraitId)) set.delete(portraitId);
  else set.add(portraitId);
  next.randomPoolIds = [...set];
  next.updatedAt = Date.now();
  return next;
}

export function removeCharacterPortrait(record, portraitId) {
  const next = normalizeCharacterRecord(record);
  next.portraits = next.portraits.filter((p) => p.id !== portraitId);
  next.randomPoolIds = next.randomPoolIds.filter((id) => id !== portraitId);
  if (next.currentPortraitId === portraitId) {
    next.currentPortraitId = next.portraits[0]?.id || null;
  }
  next.updatedAt = Date.now();
  return next;
}

/**
 * 图包头像优先，解除固定后恢复原随机池或主立绘。
 */
export function resolveDisplayedPortrait(record, { rng = Math.random } = {}) {
  const rec = normalizeCharacterRecord(record);
  if (rec.packAvatarUrl) return { id: 'pack-avatar', imageUrl: rec.packAvatarUrl, source: 'pack' };
  if (rec.portraits.length === 0) return null;
  const pool = rec.randomPoolIds
    .map((id) => rec.portraits.find((p) => p.id === id))
    .filter(Boolean);
  if (pool.length >= 2) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, Number(rng()) || 0)) * pool.length);
    return pool[idx] || pool[0];
  }
  return rec.portraits.find((p) => p.id === rec.currentPortraitId) || rec.portraits[0];
}

// ═══════════════════════════════════════════════════════════════════════
// 三期新增：角色轻量穿搭套组（内置 4 套 + 自定义保存/删除/一键换装出图）
// ═══════════════════════════════════════════════════════════════════════

export const WARDROBE_CATEGORIES = Object.freeze([
  '常服',
  '礼服',
  '私服',
  '古风',
  '现代',
  '职业',
  '废土',
  '战损',
  '自定义',
]);

export const BUILT_IN_OUTFIT_TEMPLATES = Object.freeze([
  {
    id: 'outfit_daily',
    name: '日常便装',
    category: '常服',
    builtIn: true,
    clothing: '素雅合体的日常便装，裁剪利落',
    accessories: '简约发饰与日常小配饰',
    tags: 'casual daily outfit, neat attire, natural fabric, comfortable elegance',
  },
  {
    id: 'outfit_formal',
    name: '礼服盛装',
    category: '礼服',
    builtIn: true,
    clothing: '华贵端庄的盛装礼服，织绣繁复考究',
    accessories: '精致发冠、耳坠与华美佩饰',
    tags: 'formal attire, ceremonial dress, ornate embroidery, regal elegance',
  },
  {
    id: 'outfit_lounge',
    name: '居家私服',
    category: '私服',
    builtIn: true,
    clothing: '宽松柔软的居家私服，轻薄慵懒',
    accessories: '松挽发髻，卸去繁复首饰',
    tags: 'relaxed homewear, loose lounge attire, soft fabric, cozy indoor mood',
  },
  {
    id: 'outfit_battle',
    name: '战损雨夜',
    category: '战损',
    builtIn: true,
    clothing: '微湿微破的战损衣袍，风尘仆仆',
    accessories: '凌乱发丝与随身兵器或护具',
    tags: 'battle-worn outfit, rain-soaked clothes, disheveled hair, dramatic weathering',
  },
  {
    id: 'outfit_hanfu',
    name: '古风襦裙/长袍',
    category: '古风',
    builtIn: true,
    clothing: '交领右衽的传统丝绸古装，衣袂飘逸',
    accessories: '玉簪、步摇、香囊与绣鞋',
    tags: 'traditional chinese hanfu, silk robe, embroidered sash, flowing sleeves, jade hairpin',
  },
  {
    id: 'outfit_street',
    name: '现代街潮穿搭',
    category: '现代',
    builtIn: true,
    clothing: '利落修身的现代街头叠穿，短外套配高腰下装',
    accessories: '金属耳环、斜挎小包与潮流鞋履',
    tags: 'modern streetwear, stylish cropped jacket, urban fashion, layered casual outfit',
  },
  {
    id: 'outfit_office',
    name: '干练职业正装',
    category: '职业',
    builtIn: true,
    clothing: '剪裁精良的西装外套与衬衫，挺括利落',
    accessories: '细框眼镜、腕表与简约胸针',
    tags: 'tailored business suit, crisp shirt, smart office attire, refined professional look',
  },
  {
    id: 'outfit_wasteland',
    name: '废土机能风衣',
    category: '废土',
    builtIn: true,
    clothing: '做旧防风夹克、战术绑带与多层工装口袋',
    accessories: '护目镜、皮质手套与旧式挂袋',
    tags: 'post-apocalyptic techwear coat, weathered leather straps, utility pockets, goggles',
  },
]);

export function normalizeOutfitEntry(raw = {}) {
  const id = cleanStr(raw.id, 64) || `outfit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (FORBIDDEN_KEYS.has(id)) return null;
  const name = cleanStr(raw.name, 48);
  if (!name) return null;
  const rawCat = cleanStr(raw.category, 24);
  const category = WARDROBE_CATEGORIES.includes(rawCat) ? rawCat : '自定义';
  return {
    id,
    name,
    category,
    builtIn: Boolean(raw.builtIn),
    clothing: cleanStr(raw.clothing, 320),
    accessories: cleanStr(raw.accessories, 240),
    tags: cleanStr(raw.tags, 400),
    note: cleanStr(raw.note, 200),
    previewImageId: cleanStr(raw.previewImageId, 80),
    favorite: Boolean(raw.favorite),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function listCharacterOutfits(record = null, { category = '' } = {}) {
  const rec = record ? normalizeCharacterRecord(record) : createBlankCharacterRecord('actor:tmp');
  const custom = Array.isArray(rec.outfits) ? rec.outfits : [];
  const allRaw = [...BUILT_IN_OUTFIT_TEMPLATES, ...custom];
  const filtered = category ? allRaw.filter((o) => (o.category || '自定义') === category) : allRaw;
  const sorted = [...filtered].sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
  return {
    builtIn: BUILT_IN_OUTFIT_TEMPLATES,
    custom,
    all: sorted,
    categories: WARDROBE_CATEGORIES,
    activeOutfitId: rec.activeOutfitId || '',
  };
}

export function saveCharacterOutfit(record, rawOutfit = {}) {
  const next = normalizeCharacterRecord(record || {});
  const entry = normalizeOutfitEntry({ ...rawOutfit, builtIn: false });
  if (!entry) return { ok: false, error: '请填写有效的衣柜套组名称', record: next };
  if (BUILT_IN_OUTFIT_TEMPLATES.some((b) => b.id === entry.id)) {
    return { ok: false, error: '内置衣柜套组不可覆盖，请另存为新名称', record: next };
  }
  next.outfits = [entry, ...next.outfits.filter((o) => o.id !== entry.id)].slice(0, MAX_CUSTOM_OUTFITS);
  next.activeOutfitId = entry.id;
  next.updatedAt = Date.now();
  return { ok: true, outfit: entry, record: next };
}

export function deleteCharacterOutfit(record, outfitId) {
  const next = normalizeCharacterRecord(record || {});
  const id = cleanStr(outfitId, 64);
  if (!id) return { ok: false, error: '缺少套组编号', record: next };
  if (BUILT_IN_OUTFIT_TEMPLATES.some((b) => b.id === id)) {
    return { ok: false, error: '内置衣柜套组不可删除', record: next };
  }
  next.outfits = next.outfits.filter((o) => o.id !== id);
  if (next.activeOutfitId === id) next.activeOutfitId = '';
  next.updatedAt = Date.now();
  return { ok: true, record: next };
}

export function toggleCharacterOutfitFavorite(record, outfitId) {
  const next = normalizeCharacterRecord(record || {});
  const id = cleanStr(outfitId, 64);
  const idx = next.outfits.findIndex((o) => o.id === id);
  if (idx < 0) return { ok: false, error: '仅支持收藏自定义衣柜套组', record: next };
  next.outfits[idx] = { ...next.outfits[idx], favorite: !next.outfits[idx].favorite, updatedAt: Date.now() };
  next.updatedAt = Date.now();
  return { ok: true, outfit: next.outfits[idx], record: next };
}

export function bindOutfitPreviewImage(record, outfitId, imageId = '') {
  const next = normalizeCharacterRecord(record || {});
  const id = cleanStr(outfitId, 64);
  const idx = next.outfits.findIndex((o) => o.id === id);
  if (idx < 0) return { ok: false, error: '未找到对应的自定义衣柜套组', record: next };
  next.outfits[idx] = { ...next.outfits[idx], previewImageId: cleanStr(imageId, 80), updatedAt: Date.now() };
  next.updatedAt = Date.now();
  return { ok: true, outfit: next.outfits[idx], record: next };
}

/**
 * 切换/套用轻量穿搭套组（绝不修改固定外貌/身材 DNA）
 */
export function applyCharacterOutfit(record, outfitId = '', { writeToVisualFields = false } = {}) {
  const next = normalizeCharacterRecord(record || {});
  const id = cleanStr(outfitId, 64);
  if (!id) {
    next.activeOutfitId = '';
    next.updatedAt = Date.now();
    return { ok: true, outfit: null, record: next };
  }
  const all = listCharacterOutfits(next).all;
  const target = all.find((o) => o.id === id);
  if (!target) return { ok: false, error: '未找到指定穿搭套组', record: next };
  next.activeOutfitId = target.id;
  if (writeToVisualFields) {
    if (target.clothing) {
      next.visualFields.clothing = next.visualFields.clothing || {};
      next.visualFields.clothing['外衣/上装'] = { value: target.clothing, source: 'manual', evidence: '', floor: -1 };
    }
    if (target.accessories) {
      next.visualFields.accessories = next.visualFields.accessories || {};
      next.visualFields.accessories['发饰耳饰'] = { value: target.accessories, source: 'manual', evidence: '', floor: -1 };
    }
  }
  next.updatedAt = Date.now();
  return { ok: true, outfit: target, record: next };
}
