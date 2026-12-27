/**
 * 金河宇宙 OS v5.0「万世流芳」· 史志与时代定史严格协议（Annals & Era Canon Schema）
 *
 * 职责：
 * 1. 定义 ChronicleSealV1（八大史志含《浮生录》）与 EraEvolutionCanonV1（时代定史）常量与规范化器；
 * 2. 定义家族七种结局、后人六级认知、前世行为权重算法与废土风化材质规则；
 * 3. 提供严格安全清洗（防宏/防注入/防乱红剧透/防越权数值指令）与确定性本地推演兜底。
 *
 * 硬红线：纯浏览器 ESM，严禁动态 HTML 注入、动态代码求值或 Node 模块依赖。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { detectPromptInjection, sanitizeLoreText, sha256Hex, toCanonicalJson, utf8ToBytes } from './protocol_v1.js';

export const CHRONICLE_SEAL_SCHEMA = 'jinhe.chronicle_seal.v1';
export const ERA_EVOLUTION_CANON_SCHEMA = 'jinhe.era_evolution_canon.v1';
let _sealIdSeq = 0;

export const MAX_ITEMS_PER_CATEGORY = Infinity;
export const MAX_AUTHOR_NOTE_CHARS = Infinity;

export const FORBIDDEN_SEAL_CARDS = Object.freeze(['jinhe.modern.carnation']);

export const VISIBILITY_MODES = Object.freeze(['public', 'sealed', 'excluded']);

export const ANNALS_CATEGORIES = Object.freeze([
  { key: 'clans', label: '《世家志》', desc: '家族、血脉、门第、分支、兴衰与仕途商路倾向' },
  { key: 'figures', label: '《人物志》', desc: '玩家化身、重要故人、同行者与对手的公开称谓' },
  { key: 'places', label: '《山河志》', desc: '建筑、石桥、书院、宗祠、街道、小店与聚落地标' },
  { key: 'relics', label: '《器物志》', desc: '礼物、信物、传家宝、合影与重要物品保存方式' },
  { key: 'businesses', label: '《百业志》', desc: '商号、漕运、奶茶店、夜市摊位、实业等产业记录' },
  { key: 'customs', label: '《风俗志》', desc: '家训、祖法、地方习俗、口头禅与民间小传' },
  { key: 'events', label: '《大事记》', desc: '赈灾、开仓、建桥、科考、开业、拆迁与重大事件' },
  { key: 'slices', label: '《浮生录》', desc: '照片、日记、书信、录音、涂鸦与普通人的生活瞬间' },
]);

export const FAMILY_OUTCOMES = Object.freeze({
  thriving: Object.freeze({ id: 'thriving', label: '绵延不绝', desc: '至今仍是金河有影响力的本地大家族' }),
  transformed: Object.freeze({ id: 'transformed', label: '富贵转型', desc: '昔日商贸或漕运世家转型为现代实业或物流集团' }),
  scholarly: Object.freeze({ id: 'scholarly', label: '书香传家', desc: '后代多为教师、学者、文教或科研界人士' }),
  declined: Object.freeze({ id: 'declined', label: '家道中落', desc: '曾显赫一方，历经变迁如今归为普通人家' }),
  branch_only: Object.freeze({ id: 'branch_only', label: '旁支独存', desc: '主家消亡或远迁，金河本地仅剩一支旁系低调生活' }),
  scattered: Object.freeze({ id: 'scattered', label: '散落四方', desc: '后人遍布各地，偶有回金河祭祖寻根' }),
  extinct_remembered: Object.freeze({ id: 'extinct_remembered', label: '血脉断绝，功绩留名', desc: '家族已绝，但地标、善举与传说流传后世' }),
});

export const FAMILY_OUTCOME_IDS = Object.freeze(Object.keys(FAMILY_OUTCOMES));

export const DESCENDANT_AWARENESS = Object.freeze({
  oblivious: Object.freeze({ id: 'oblivious', label: '完全不知情' }),
  rumor: Object.freeze({ id: 'rumor', label: '略有耳闻' }),
  fragment_genealogy: Object.freeze({ id: 'fragment_genealogy', label: '残缺族谱' }),
  root_seeker: Object.freeze({ id: 'root_seeker', label: '主动寻根' }),
  heir: Object.freeze({ id: 'heir', label: '家族传承人' }),
  concealed: Object.freeze({ id: 'concealed', label: '刻意隐瞒' }),
});

export const DESCENDANT_AWARENESS_IDS = Object.freeze(Object.keys(DESCENDANT_AWARENESS));

export const DIRECTION_PRESETS = Object.freeze({
  auto: Object.freeze({
    id: 'auto',
    label: '听天由命（默认）',
    desc: '按前世行为权重与历史无常自然推演',
    promptGuidance: '严格依据前世史志与行为权重，自然呈现兴衰起伏与历史无常，不强行偏袒某一种结局。',
  }),
  keep_family: Object.freeze({
    id: 'keep_family',
    label: '家族或旁系仍存',
    desc: '优先保留至少一支后人或旁系血脉可于后世偶遇',
    promptGuidance: '确保目标时代仍有至少一支清晰可偶遇的后人或旁系血脉，并细致刻画他们的日常境遇与对祖上的认知程度。',
  }),
  relics_and_legend: Object.freeze({
    id: 'relics_and_legend',
    label: '偏重遗物与传说',
    desc: '弱化血脉存在感，着重地标、旧物与民间争议',
    promptGuidance: '将笔墨重点放在旧建筑变迁、遗物流转风化、地方志记载与民间争议传闻上，血脉存在感可大幅淡化甚至留白。',
  }),
  rise_to_glory: Object.freeze({
    id: 'rise_to_glory',
    label: '百年兴盛·名门望族',
    desc: '家族顺势壮大，转型为后世有声望的世家、学阀或实业巨擘',
    promptGuidance: '整体往兴旺绵延方向推演：前世积攒的商路、文教或善举在后世开花结果，家族成功转型并在目标时代保持显著体面与地方影响力。',
  }),
  tragic_fall: Object.freeze({
    id: 'tragic_fall',
    label: '盛极而衰·沧桑传奇',
    desc: '历经战乱、变迁或内耗后由盛转衰，留下令人唏嘘的旧址与残谱',
    promptGuidance: '整体往盛极而衰、历史沧桑感方向推演：曾经显赫的家业历经时代浪潮几度折损，后人归于寻常或散落各地，徒留故地旧物令人感怀。',
  }),
  hidden_lineage: Object.freeze({
    id: 'hidden_lineage',
    label: '隐世秘闻·暗线传承',
    desc: '表面归于寻常甚至销声匿迹，实则暗藏家训、旧物与秘密守护者',
    promptGuidance: '表面上家族与旧事几乎从大众视野消失，但在隐秘角落仍保留着口传家训、暗记旧物或低调守望的知情后人，适合悬疑考据氛围。',
  }),
  folklore_chaos: Object.freeze({
    id: 'folklore_chaos',
    label: '野史狂欢·民间魔改',
    desc: '史实被后世百姓、短视频或废土说书人大幅魔改，诞生离奇传闻',
    promptGuidance: '重点强化“正史记载”与“民间魔改”的强烈反差，让前世真实经历在后世流传中被夸张、误读、附会出丰富有趣的都市传说或废土野史。',
  }),
});

export const ANNALS_MAX_TOKEN_PRESETS = Object.freeze([
  Object.freeze({ value: 0, label: '不限制（默认 · 不传 max_tokens，交由接口/模型原生上限）' }),
  Object.freeze({ value: 16384, label: '16384（常规长文）' }),
  Object.freeze({ value: 32768, label: '32768（长篇群像/推理模型）' }),
  Object.freeze({ value: 65536, label: '65536（超长输出）' }),
  Object.freeze({ value: 131072, label: '131072（128K 级输出）' }),
  Object.freeze({ value: 262144, label: '262144（256K 级输出）' }),
]);

export const DEFAULT_ANNALS_MAX_TOKENS = 0;

export function normalizeCustomDirection(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const label = sanitizeAnnalsText(raw.label || raw.name || '');
  if (!label) return null;
  const rawId = sanitizeAnnalsText(raw.id || '').replace(/[^a-zA-Z0-9._-]/g, '');
  const id = rawId || `custom_dir_${Date.now().toString(36)}_${idx}`;
  const basePreset = Object.prototype.hasOwnProperty.call(DIRECTION_PRESETS, raw.basePreset)
    ? raw.basePreset
    : 'auto';
  return {
    id,
    label,
    desc: sanitizeAnnalsText(raw.desc || '') || '玩家自定义推演方向',
    promptGuidance: sanitizeAnnalsText(raw.promptGuidance || raw.guidance || raw.desc || ''),
    basePreset,
    custom: true,
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

export function resolveDirectionPreset(directionId, customDirections = []) {
  const id = String(directionId || 'auto').trim();
  if (Array.isArray(customDirections)) {
    const found = customDirections.find((d) => d && d.id === id);
    if (found) return normalizeCustomDirection(found) || DIRECTION_PRESETS.auto;
  }
  return DIRECTION_PRESETS[id] || DIRECTION_PRESETS.auto;
}

function normalizeAnnalsTokenLimit(v, fallback = DEFAULT_ANNALS_MAX_TOKENS) {
  if (v === '' || v === null || v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  if (n <= 0) return 0;
  return Math.max(1, Math.round(n));
}

export function normalizeAnnalsPromptConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    evolutionMaxTokens: normalizeAnnalsTokenLimit(src.evolutionMaxTokens, DEFAULT_ANNALS_MAX_TOKENS),
    sealMaxTokens: normalizeAnnalsTokenLimit(src.sealMaxTokens, DEFAULT_ANNALS_MAX_TOKENS),
    evolutionSystemPrompt: typeof src.evolutionSystemPrompt === 'string' ? src.evolutionSystemPrompt.trim() : '',
    evolutionUserPromptTemplate: typeof src.evolutionUserPromptTemplate === 'string' ? src.evolutionUserPromptTemplate.trim() : '',
    sealSystemPrompt: typeof src.sealSystemPrompt === 'string' ? src.sealSystemPrompt.trim() : '',
    sealUserPromptTemplate: typeof src.sealUserPromptTemplate === 'string' ? src.sealUserPromptTemplate.trim() : '',
    updatedAt: Number(src.updatedAt) || Date.now(),
  };
}

export const WASTELAND_WEATHERING_RULES = Object.freeze([
  {
    id: 'paper_photo',
    match: /(照|相片|合影|相纸|信|书信|日记|手书|手账|纸)/,
    state: 'weathered',
    note: '历经灾变潮湿风化，化作泡水卷曲的旧相册或密封铁盒里的半残纸页，字迹尚存十之六七。',
    hook: '旧城区塌方居民楼或避难所旧柜缝隙里偶见这只防潮铁盒，仅作叙事线索，不自动入包。',
  },
  {
    id: 'electronic_audio',
    match: /(手机|录音|音轨|视频|录像|电脑|硬盘|磁带|耳机)/,
    state: 'damaged_backup',
    note: '电子本体早已彻底损毁无法直接开机，仅在防磁存储盒或旧城冷备残片中留有可被拾荒者勉强还原的断续音轨。',
    hook: '拾荒者集市或旧信号塔残骸里流传着一段被修复的旧时代杂音片段，仅作考古背景。',
  },
  {
    id: 'shop_sign',
    match: /(店|铺|摊|招牌|灯箱|奶茶|烧烤|厂|公司|商号)/,
    state: 'ruin_landmark',
    note: '建筑主体半塌，只剩一块褪色斑驳的旧灯箱残招牌，被如今的聚落居民沿用作碰头地标。',
    hook: '行商与拾荒队常以这块褪色旧招牌作为旧城岔路口的方位标记。',
  },
  {
    id: 'metal_token',
    match: /(簪|钗|戒|项链|玉|佩|印|铜|银|金|表|钥匙|徽章)/,
    state: 'circulating',
    note: '金属表面氧化发暗、刻痕磨浅，却因质地坚韧历经多手流转留存至今。',
    hook: '黑市摊位或旧货交换点偶有此物传闻，仅供剧情考据与寻访，绝不直接发放物品或改动角色变量。',
  },
  {
    id: 'living_tree',
    match: /(树|槐|柳|松|柏|桂|桃|杏|林)/,
    state: 'surviving_landmark',
    note: '历经灾变气候骤变仍顽强存活，成为聚落外围或废墟广场上罕见的遮阴老树。',
    hook: '聚落居民习惯在老树下歇脚换物，老一辈偶会提起旧时代曾有人亲手种下它。',
  },
]);

// 严禁被副模型或本地兜底改写成玩家血亲的原卡预设关键人物
export const PRESET_NPC_DENYLIST = Object.freeze([
  '周雨柔',
  '林晚晴',
  '苏晚',
  '绯鸢',
  '乱红',
]);

const UNAUTHORIZED_STAT_RE = /(直接获得|立刻获得|自动获得|奖励玩家|发放.{0,6}(?:万|元|钱|银|物资|房产|套装)|强制好感|好感\s*[+\-＝=]\s*\d+|stat_data|改写变量|扣除|增加存款)/i;

function clampInt(v, fallback = 0, min = 0, max = 10) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function sanitizeAnnalsText(raw, maxLen = Infinity) {
  const limit = Number.isFinite(maxLen) ? maxLen : Infinity;
  const base = sanitizeLoreText(String(raw ?? ''), limit);
  const cleaned = base
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/<%[\s\S]*?%>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Number.isFinite(limit) ? cleaned.slice(0, limit) : cleaned;
}

export function detectUnauthorizedStatClaims(text) {
  const s = String(text || '');
  const hits = [];
  if (UNAUTHORIZED_STAT_RE.test(s)) {
    hits.push('检测到疑似越权数值/发物指令表述，已标记提醒玩家复核');
  }
  const inj = detectPromptInjection(s);
  if (inj && inj.length > 0) {
    hits.push(`检测到疑似提示词注入片段（${inj.slice(0, 2).join(', ')}）`);
  }
  return hits;
}

function normalizeVisibility(v) {
  const s = String(v || 'public').trim().toLowerCase();
  if (['private', 'secret', 'dark_visit'].includes(s)) return 'excluded';
  if (VISIBILITY_MODES.includes(s)) return s;
  return 'public';
}

function normalizeKeywords(arr, maxCount = Infinity) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    const clean = sanitizeAnnalsText(item);
    if (!clean || clean.length < 1) continue;
    const low = clean.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(clean);
    if (Number.isFinite(maxCount) && out.length >= maxCount) break;
  }
  return out;
}

export function normalizeBehaviorSignals(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    educationFocus: clampInt(src.educationFocus, 0, 0, 10),
    publicWorksCount: clampInt(src.publicWorksCount, 0, 0, 10),
    descendantBreadth: clampInt(src.descendantBreadth, 0, 0, 10),
    courtEntanglement: clampInt(src.courtEntanglement, 0, 0, 10),
    overseasTrade: clampInt(src.overseasTrade, 0, 0, 10),
    commercialScale: clampInt(src.commercialScale, 0, 0, 10),
  };
}

function applyLuanhongFilter(text, visibility, luanhongSealed) {
  if (!text) return '';
  if (luanhongSealed) {
    return scrubLuanhongLeak(text, { canMentionName: false });
  }
  if (visibility) {
    return scrubLuanhongLeak(text, visibility);
  }
  return text;
}

function attachUnsealMeta(target, raw, clean) {
  if (!target || !raw || typeof raw !== 'object') return target;
  if (typeof raw.unsealedAt === 'number' && Number.isFinite(raw.unsealedAt) && raw.unsealedAt > 0) {
    target.unsealedAt = raw.unsealedAt;
  } else if (typeof raw.unsealedAt === 'string' && raw.unsealedAt.trim()) {
    const trimmed = clean(raw.unsealedAt.trim());
    if (trimmed) target.unsealedAt = trimmed;
  }
  if (raw.unsealNote) {
    const note = clean(raw.unsealNote);
    if (note) target.unsealNote = note;
  }
  return target;
}

function normalizeSealCategoryItem(catKey, raw, idx, { visibility, luanhongSealed }) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.private === true || raw.isPrivate === true) return null;
  const vis = normalizeVisibility(raw.visibility);
  if (vis === 'excluded') return null;
  const clean = (val) => applyLuanhongFilter(sanitizeAnnalsText(val), visibility, luanhongSealed);
  const id = clean(raw.id || `${catKey.slice(0, 3)}_${idx + 1}`) || `${catKey.slice(0, 3)}_${idx + 1}`;
  const unlockHint = vis === 'sealed' ? clean(raw.unlockHint || '') : '';

  if (catKey === 'clans') {
    const name = clean(raw.name || raw.clanName || '');
    if (!name) return null;
    return attachUnsealMeta({
      id,
      name,
      motto: clean(raw.motto || ''),
      branchHint: clean(raw.branchHint || ''),
      note: clean(raw.note || raw.summary || ''),
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'figures') {
    const name = clean(raw.name || '');
    if (!name) return null;
    return attachUnsealMeta({
      id,
      name,
      role: clean(raw.role || ''),
      note: clean(raw.note || ''),
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'places') {
    const name = clean(raw.name || '');
    if (!name) return null;
    return attachUnsealMeta({
      id,
      name,
      kind: clean(raw.kind || 'landmark'),
      state: clean(raw.state || 'built'),
      note: clean(raw.note || ''),
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'relics') {
    const name = clean(raw.name || '');
    if (!name) return null;
    return attachUnsealMeta({
      id,
      name,
      owner: clean(raw.owner || ''),
      storageCondition: clean(raw.storageCondition || ''),
      ...(raw.provenance ? { provenance: clean(raw.provenance) } : {}),
      inscription: clean(raw.inscription || ''),
      state: clean(raw.state || 'kept'),
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'businesses') {
    const name = clean(raw.name || '');
    if (!name) return null;
    return attachUnsealMeta({
      id,
      name,
      sector: clean(raw.sector || ''),
      note: clean(raw.note || ''),
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'customs') {
    const title = clean(raw.title || raw.name || '');
    const note = clean(raw.note || raw.text || '');
    if (!title && !note) return null;
    return attachUnsealMeta({
      id,
      title: title || '家风遗俗',
      note,
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'events') {
    const title = clean(raw.title || '');
    const text = clean(raw.text || raw.note || '');
    if (!title && !text) return null;
    return attachUnsealMeta({
      id,
      title: title || '旧年纪事',
      time: clean(raw.time || ''),
      text,
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  if (catKey === 'slices') {
    const title = clean(raw.title || '');
    const excerpt = clean(raw.excerpt || raw.text || raw.note || '');
    if (!title && !excerpt) return null;
    const rawMedia = clean(raw.mediaType || 'note');
    return attachUnsealMeta({
      id,
      mediaType: rawMedia || 'note',
      title: vis === 'sealed' && title && excerpt.startsWith(title) ? '密封浮生片段' : (title || '浮生片段'),
      excerpt,
      placeHint: clean(raw.placeHint || ''),
      visibility: vis,
      unlockHint,
    }, raw, clean);
  }
  return null;
}

// 草稿总览可能在玩家改为密封或排除条目之前生成，不能当作公开摘要转发。
export function publicSealSummary(seal) {
  return ANNALS_CATEGORIES.some(({ key }) => seal?.annals?.[key]?.some?.(it => it?.visibility === 'sealed'))
    ? '' : (seal?.summary || '');
}

export function relicDetail(item) {
  const owner = item.owner ? `原持有人：${item.owner}` : '';
  return [...new Set([item.excerpt, item.inscription, item.provenance, owner].filter(Boolean))].join('；');
}

export function appendRelicDetail(hook, detail) {
  if (!detail || hook.includes(detail)) return hook;
  return `${hook}（旧档残记：「${detail}」）`;
}

export function normalizeChronicleSeal(raw, { visibility = null, luanhongSealed = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const sourceObj = src.source && typeof src.source === 'object' ? src.source : {};
  const cardId = sanitizeAnnalsText(sourceObj.cardId || src.cardId || 'generic', 64) || 'generic';
  const effectiveVis = visibility || evaluateLuanhongVisibility({ cardId, campusStage: luanhongSealed ? 0 : 2, explicitlyUnlocked: !luanhongSealed });
  const clean = (val) => applyLuanhongFilter(sanitizeAnnalsText(val), effectiveVis, luanhongSealed);

  const rawAnnals = src.annals && typeof src.annals === 'object' ? src.annals : {};
  const annals = {};
  let dropped = false;
  for (const cat of ANNALS_CATEGORIES) {
    const list = Array.isArray(rawAnnals[cat.key]) ? rawAnnals[cat.key] : [];
    const normalized = [];
    for (let i = 0; i < list.length && normalized.length < MAX_ITEMS_PER_CATEGORY; i += 1) {
      const item = normalizeSealCategoryItem(cat.key, list[i], i, {
        visibility: effectiveVis,
        luanhongSealed,
      });
      if (item) normalized.push(item);
      else dropped = true;
    }
    annals[cat.key] = normalized;
  }

  const sealId = clean(src.sealId || '') || `seal_${Date.now().toString(36)}_${(++_sealIdSeq).toString(36)}`;
  const era = ['ancient', 'modern', 'wasteland'].includes(sourceObj.era) ? sourceObj.era : 'ancient';
  const sealedBy = sourceObj.sealedBy === 'model' ? 'model' : 'local';

  return {
    schema: CHRONICLE_SEAL_SCHEMA,
    sealId,
    sealSha256: typeof src.sealSha256 === 'string' && /^[a-f0-9]{64}$/i.test(src.sealSha256) ? src.sealSha256.toLowerCase() : null,
    universeId: clean(src.universeId || 'univ_default') || 'univ_default',
    timelineId: clean(src.timelineId || 'w.main') || 'w.main',
    branchId: clean(src.branchId || 'b.main') || 'b.main',
    revision: Math.max(1, Math.round(Number(src.revision) || 1)),
    parentSealSha256: typeof src.parentSealSha256 === 'string' && src.parentSealSha256.trim() ? src.parentSealSha256.trim() : null,
    linkedStoneSha256: typeof src.linkedStoneSha256 === 'string' && src.linkedStoneSha256.trim() ? src.linkedStoneSha256.trim() : null,
    createdAt: Number(src.createdAt) || Date.now(),
    source: {
      cardId,
      era,
      protagonistName: clean(sourceObj.protagonistName || '无名氏') || '无名氏',
      spanLabel: clean(sourceObj.spanLabel || ''),
      sealedBy,
    },
    behaviorSignals: normalizeBehaviorSignals(src.behaviorSignals),
    summary: dropped ? '' : clean(src.summary || ''),
    annals,
  };
}

export async function computeSealSha256(seal) {
  const payload = { ...seal, sealSha256: null };
  return sha256Hex(utf8ToBytes(toCanonicalJson(payload)));
}

export function normalizeEraEvolutionCanon(raw, { visibility = null, luanhongSealed = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const warnings = [];
  const clean = (val) => {
    const rawStr = String(val ?? '');
    const w = detectUnauthorizedStatClaims(rawStr);
    if (w.length > 0) warnings.push(...w);
    const stripped = rawStr.replace(new RegExp(UNAUTHORIZED_STAT_RE.source, 'gi'), '（叙事传闻）');
    return applyLuanhongFilter(sanitizeAnnalsText(stripped), visibility, luanhongSealed);
  };

  const outcome = FAMILY_OUTCOME_IDS.includes(src.familyFate?.outcome)
    ? src.familyFate.outcome
    : 'branch_only';
  const outcomeMeta = FAMILY_OUTCOMES[outcome];

  const timelineSummary = (Array.isArray(src.timelineSummary) ? src.timelineSummary : [])
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const period = clean(item.period || '');
      const summary = clean(item.summary || '');
      if (!period && !summary) return null;
      return { period: period || '后世流变', summary };
    })
    .filter(Boolean);

  const descendants = (Array.isArray(src.descendants) ? src.descendants : [])
    .map((d, idx) => {
      if (!d || typeof d !== 'object') return null;
      let name = clean(d.name || '');
      if (!name) return null;
      if (PRESET_NPC_DENYLIST.some((deny) => name.includes(deny))) {
        warnings.push(`检测到与原卡预设人物重名或包含禁用名「${name}」，已自动回避并改写为独立后人称谓`);
        name = `${clean(src.familyFate?.clanName || '金河').replace(/氏$/, '')}氏后人${idx + 1}`;
      }
      const awareness = DESCENDANT_AWARENESS_IDS.includes(d.awareness) ? d.awareness : 'rumor';
      return {
        id: clean(d.id || `desc_${idx + 1}`) || `desc_${idx + 1}`,
        name,
        gender: clean(d.gender || ''),
        ageHint: clean(d.ageHint || ''),
        occupation: clean(d.occupation || ''),
        awareness,
        awarenessLabel: DESCENDANT_AWARENESS[awareness].label,
        personaHook: clean(d.personaHook || ''),
        encounterPlaces: normalizeKeywords(d.encounterPlaces).map((x) => applyLuanhongFilter(x, visibility, luanhongSealed)),
        keywords: normalizeKeywords(d.keywords).map((x) => applyLuanhongFilter(x, visibility, luanhongSealed)),
        isPresetCharacter: false,
      };
    })
    .filter(Boolean);

  const placeEvolutions = (Array.isArray(src.placeEvolutions) ? src.placeEvolutions : [])
    .map((p, idx) => {
      if (!p || typeof p !== 'object') return null;
      const modernName = clean(p.modernName || p.name || '');
      if (!modernName) return null;
      const rawAngles = p.cardAngles && typeof p.cardAngles === 'object' ? p.cardAngles : {};
      const cardAngles = {};
      for (const cid of ['jinhe.modern.county', 'jinhe.modern.campus', 'jinhe.modern.carnation', 'jinhe.wasteland.torch']) {
        if (rawAngles[cid]) cardAngles[cid] = clean(rawAngles[cid]);
      }
      const placeOut = {
        id: clean(p.id || `pe_${idx + 1}`) || `pe_${idx + 1}`,
        sourcePlaceId: clean(p.sourcePlaceId || ''),
        modernName,
        state: clean(p.state || 'transformed'),
        description: clean(p.description || ''),
        cardAngles,
        keywords: normalizeKeywords(p.keywords).map((x) => applyLuanhongFilter(x, visibility, luanhongSealed)),
      };
      if (p.atlasNodeId) placeOut.atlasNodeId = clean(p.atlasNodeId);
      if (p.originName) placeOut.originName = clean(p.originName);
      if (p.areaHint) placeOut.areaHint = clean(p.areaHint);
      return placeOut;
    })
    .filter(Boolean);

  const relicEvolutions = (Array.isArray(src.relicEvolutions) ? src.relicEvolutions : [])
    .map((r, idx) => {
      if (!r || typeof r !== 'object') return null;
      const name = clean(r.name || '');
      if (!name) return null;
      const vis = normalizeVisibility(r.visibility);
      if (vis === 'excluded') return null;
      const relicOut = {
        id: clean(r.id || `re_${idx + 1}`) || `re_${idx + 1}`,
        sourceRelicId: clean(r.sourceRelicId || ''),
        name,
        currentState: clean(r.currentState || 'rumored'),
        weatheringNote: clean(r.weatheringNote || ''),
        discoveryHook: clean(r.discoveryHook || ''),
        keywords: normalizeKeywords(r.keywords).map((x) => applyLuanhongFilter(x, visibility, luanhongSealed)),
        visibility: vis,
        unlockHint: vis === 'sealed' ? clean(r.unlockHint || '') : '',
      };
      attachUnsealMeta(relicOut, r, clean);
      return relicOut;
    })
    .filter(Boolean);

  const folkloreAndDisputes = (Array.isArray(src.folkloreAndDisputes) ? src.folkloreAndDisputes : [])
    .map((f, idx) => {
      if (!f || typeof f !== 'object') return null;
      const title = clean(f.title || '');
      if (!title) return null;
      return {
        id: clean(f.id || `folk_${idx + 1}`) || `folk_${idx + 1}`,
        title,
        officialVersion: clean(f.officialVersion || ''),
        popularVersion: clean(f.popularVersion || ''),
        keywords: normalizeKeywords(f.keywords).map((x) => applyLuanhongFilter(x, visibility, luanhongSealed)),
      };
    })
    .filter(Boolean);

  const gossipHooks = (Array.isArray(src.gossipHooks) ? src.gossipHooks : [])
    .map((g) => {
      if (!g || typeof g !== 'object') return null;
      const text = clean(g.text || '');
      if (!text) return null;
      return {
        era: ['ancient', 'modern', 'wasteland'].includes(g.era) ? g.era : (['ancient', 'modern', 'wasteland'].includes(src.targetEra) ? src.targetEra : 'modern'),
        carrierHint: clean(g.carrierHint || 'county_group_chat'),
        text,
      };
    })
    .filter(Boolean);

  const canon = {
    schema: ERA_EVOLUTION_CANON_SCHEMA,
    canonKey: clean(src.canonKey || ''),
    universeId: clean(src.universeId || 'univ_default') || 'univ_default',
    sourceSealId: clean(src.sourceSealId || ''),
    sourceSealSha256: typeof src.sourceSealSha256 === 'string' ? src.sourceSealSha256.trim() : '',
    sourceEra: ['ancient', 'modern', 'wasteland'].includes(src.sourceEra) ? src.sourceEra : 'ancient',
    targetEra: ['ancient', 'modern', 'wasteland'].includes(src.targetEra) ? src.targetEra : 'modern',
    locked: Boolean(src.locked),
    generatedBy: src.generatedBy === 'model' ? 'model' : 'local',
    modelLabel: clean(src.modelLabel || (src.generatedBy === 'model' ? 'submodel' : 'local-deterministic')),
    createdAt: Number(src.createdAt) || Date.now(),
    timelineSummary,
    familyFate: {
      clanName: clean(src.familyFate?.clanName || '旧族') || '旧族',
      outcome,
      outcomeLabel: src.familyFate?.clanName === '旧城故人' ? '世系未详' : outcomeMeta.label,
      presentStatus: clean(src.familyFate?.presentStatus || outcomeMeta.desc),
      worldBackdrop: clean(src.familyFate?.worldBackdrop || ''),
    },
    descendants,
    placeEvolutions,
    relicEvolutions,
    folkloreAndDisputes,
    gossipHooks,
  };

  return {
    canon,
    warnings: Array.from(new Set(warnings)),
  };
}

/**
 * 根据前世行为信号与玩家走向偏好计算 7 种家族结局权重（确定性）
 */
export function computeBehaviorWeights(behaviorSignals = {}, directionPreset = 'auto', customDirections = []) {
  const sig = normalizeBehaviorSignals(behaviorSignals);
  const resolved = resolveDirectionPreset(directionPreset, customDirections);
  const effectivePreset = resolved.custom ? (resolved.basePreset || 'auto') : resolved.id;
  const weights = {
    thriving: 8 + sig.commercialScale * 1.6 + sig.publicWorksCount * 1.2 - sig.courtEntanglement * 1.2,
    transformed: 8 + sig.overseasTrade * 3.2 + sig.commercialScale * 2.2,
    scholarly: 8 + sig.educationFocus * 4.0 + sig.publicWorksCount * 0.8,
    declined: 10 + sig.courtEntanglement * 2.8,
    branch_only: 12 + sig.descendantBreadth * 2.6 + sig.courtEntanglement * 2.2,
    scattered: 10 + sig.descendantBreadth * 2.5 + sig.overseasTrade * 2.2,
    extinct_remembered: 6 + sig.courtEntanglement * 3.0 + sig.publicWorksCount * 2.0 - sig.descendantBreadth * 1.4,
  };

  if (effectivePreset === 'keep_family') {
    weights.extinct_remembered = 0;
    weights.branch_only += 10;
    weights.thriving += 6;
    weights.scholarly += 6;
    weights.transformed += 6;
  } else if (effectivePreset === 'relics_and_legend') {
    weights.extinct_remembered += 16;
    weights.declined += 6;
    weights.thriving *= 0.4;
  } else if (effectivePreset === 'rise_to_glory') {
    weights.thriving += 16;
    weights.transformed += 12;
    weights.scholarly += 10;
    weights.declined *= 0.3;
    weights.extinct_remembered = 0;
  } else if (effectivePreset === 'tragic_fall') {
    weights.declined += 14;
    weights.scattered += 10;
    weights.branch_only += 8;
    weights.extinct_remembered += 8;
    weights.thriving *= 0.25;
  } else if (effectivePreset === 'hidden_lineage') {
    weights.branch_only += 14;
    weights.scattered += 8;
    weights.declined += 6;
    weights.extinct_remembered = 0;
  } else if (effectivePreset === 'folklore_chaos') {
    weights.branch_only += 8;
    weights.extinct_remembered += 8;
    weights.scattered += 6;
  }

  for (const key of FAMILY_OUTCOME_IDS) {
    weights[key] = Math.max(0, Number(weights[key].toFixed(2)));
  }
  return weights;
}

function hashSeedInt(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickWeightedOutcome(weights, seedStr) {
  const entries = FAMILY_OUTCOME_IDS.map((id) => [id, Math.max(0, Number(weights[id]) || 0)]);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  if (total <= 0) return 'branch_only';
  const roll = (hashSeedInt(seedStr) % 10000) / 10000 * total;
  let acc = 0;
  for (const [id, w] of entries) {
    acc += w;
    if (roll <= acc) return id;
  }
  return entries[entries.length - 1][0];
}

function matchWeatheringRule(name, storageCondition = '') {
  const hay = `${name || ''} ${storageCondition || ''}`;
  for (const rule of WASTELAND_WEATHERING_RULES) {
    if (rule.match.test(hay)) return rule;
  }
  return {
    id: 'generic_relic',
    state: 'weathered',
    note: '历经岁月与灾变侵蚀，表面斑驳磨损，但仍保留旧时代痕迹。',
    hook: '旧城废墟或行商口耳相传中偶见此物线索，仅作叙事考据，不直接入包。',
  };
}

const DESCENDANT_GIVEN_NAMES = ['知夏', '明川', '清禾', '安宁', '景行', '望舒', '怀瑾', '思远'];

/**
 * 本地确定性岁月推演兜底（0 模型消耗，严格输出与副模型同构的 EraEvolutionCanonV1）
 */
export function buildDeterministicEraCanon({
  seal,
  universeId = '',
  targetEra = 'modern',
  directionPreset = 'auto',
  customDirections = [],
  authorNote = '',
  luanhongSealed = false,
  visibility = null,
} = {}) {
  const normSeal = normalizeChronicleSeal(seal || {}, { luanhongSealed, visibility });
  const uid = universeId || normSeal.universeId || 'univ_default';
  const tEra = ['ancient', 'modern', 'wasteland'].includes(targetEra) ? targetEra : 'modern';
  const resolvedDir = resolveDirectionPreset(directionPreset, customDirections);
  const seedBase = `${uid}::${tEra}::${normSeal.sealSha256 || normSeal.sealId}::${resolvedDir.id}`;
  const weights = computeBehaviorWeights(normSeal.behaviorSignals, directionPreset, customDirections);
  const outcome = pickWeightedOutcome(weights, `${seedBase}::outcome`);
  const outcomeMeta = FAMILY_OUTCOMES[outcome];

  const primaryClan = normSeal.annals.clans.find(c => c.visibility === 'public');
  const rawProtag = String(normSeal.source.protagonistName || '').trim();
  const validProtag = !['无名氏', '未定'].includes(rawProtag) && !normSeal.annals.clans.some(c => c.visibility === 'sealed') ? rawProtag : '';
  const surnameRaw = primaryClan?.name
    ? primaryClan.name.replace(/氏$|家$|族$/, '')
    : (validProtag ? validProtag.slice(0, 1) : '');
  const surname = surnameRaw || '金';
  const clanName = primaryClan?.name || (surnameRaw ? `${surnameRaw}氏` : '旧城故人');
  const dirHint = resolvedDir.custom && resolvedDir.promptGuidance ? `【方向限定：${resolvedDir.label}】${resolvedDir.promptGuidance}` : '';
  const rawNoteHint = sanitizeAnnalsText(authorNote, MAX_AUTHOR_NOTE_CHARS);
  const noteHint = [dirHint, rawNoteHint].filter(Boolean).join('；');

  const publicPlaces = normSeal.annals.places.filter(p => p.visibility === 'public');
  const firstPlace = publicPlaces[0];
  const hasRealPlace = Boolean(firstPlace?.name);
  const placeName = hasRealPlace ? firstPlace.name : '金河旧城';
  const business = normSeal.annals.businesses.find(b => b.visibility === 'public');
  const origin = business ? `${clanName}曾在${placeName}经营${business.name}。`
    : `${clanName}的旧事与${placeName}有关。`;

  const isWasteland = tEra === 'wasteland';
  const backdropBase = isWasteland
    ? `旧时代${clanName}${hasRealPlace ? `与${placeName}` : ''}的痕迹大多掩埋在废墟下，聚落拾荒者与老行商偶尔还会提起旧城的零星往事。`
    : `金河老城仍留有${hasRealPlace ? `${placeName}等` : '不少'}旧迹，老一辈偶会聊起昔年${clanName}的故事，年轻人大多只当地方老谈资听。`;

  const presentStatusMap = {
    thriving: `${clanName}历经数代变迁仍扎根金河，如今在本地商界与乡里间尚有声望。`,
    transformed: `${clanName}早年积攒的商路底子逐步转型为现代实业与物流，后人行事低调务实。`,
    scholarly: `${clanName}重教之风延续至今，后代多在金河及周边文教、高校与研究领域任职。`,
    declined: `${clanName}昔年盛景早已散去，如今在金河只是寻常百姓人家，少有人知其旧日门第。`,
    branch_only: `${clanName}主家早已散落外地，金河老城如今只剩一支普通旁系低调过活，街坊偶闻其祖上显赫。`,
    scattered: `${clanName}后人早已散落四方，唯有清明或旧城修志时偶有人回金河寻访旧迹。`,
    extinct_remembered: `${clanName}直系血脉虽已断绝，昔年旧事仍在地方志与街谈巷议中流传。`,
  };

  const presentStatus = !surnameRaw
    ? '旧档未记载家族传承，故人下落无从考证。'
    : isWasteland
      ? (outcome === 'extinct_remembered' ? `${clanName}已无直系后人，只余旧档残篇。` : `聚落里偶有关于${clanName}后人去向的传闻。`)
      : presentStatusMap[outcome];
  const timelineSummary = isWasteland
    ? [
        { period: '灾变前旧时代', summary: `${validProtag || '旧城故人'}曾在${placeName}留下生活印记。` },
        { period: '大灾变与迁徙', summary: '旧城在动荡中半毁，纸质记录与日常物件散落各处。' },
        { period: '废土如今', summary: '仅余零星残碑、铁盒旧物与聚落口头传说可供后世拾荒者拼凑旧日片段。' },
      ]
    : [
        { period: '昔年立业', summary: origin },
        { period: '世事更迭', summary: '历经朝代与近代动荡，旧日家业与族谱几经流转散佚。' },
        { period: '金河今日', summary: presentStatus },
      ];

  const descendants = [];
  if (surnameRaw && outcome !== 'extinct_remembered' && directionPreset !== 'relics_and_legend') {
    const pickIdx = hashSeedInt(`${seedBase}::desc`) % DESCENDANT_GIVEN_NAMES.length;
    const given = DESCENDANT_GIVEN_NAMES[pickIdx];
    const descName = `${surname}${given}`;
    const awarenessOrder = ['rumor', 'fragment_genealogy', 'oblivious', 'root_seeker', 'heir', 'concealed'];
    const awareness = outcome === 'thriving' || outcome === 'scholarly'
      ? 'fragment_genealogy'
      : awarenessOrder[hashSeedInt(`${seedBase}::aware`) % 3];
    const occupation = isWasteland
      ? '聚落旧货修补工/跑腿信使'
      : outcome === 'scholarly'
        ? '金河大学青年助教'
        : outcome === 'transformed'
          ? '本地物流与茶饮供应链经理'
          : '老街附近奶茶店与夜市常客';
    descendants.push({
      id: `desc_${hashSeedInt(seedBase).toString(36).slice(0, 8)}`,
      name: descName,
      gender: pickIdx % 2 === 0 ? '女' : '男',
      ageHint: '二十出头',
      occupation,
      awareness,
      awarenessLabel: DESCENDANT_AWARENESS[awareness].label,
      personaHook: noteHint
        ? `普通接地气的独立路人角色；${noteHint}`
        : (hasRealPlace
          ? `性格直爽接地气，常听家中长辈提起祖上在金河与${placeName}的旧事，平时半信半疑。`
          : `性格直爽接地气，常听家中长辈提起祖上曾在金河老城落脚的旧事，平时半信半疑。`),
      encounterPlaces: isWasteland
        ? (hasRealPlace ? ['废墟集市', '聚落广场', placeName] : ['废墟集市', '聚落广场'])
        : (hasRealPlace ? ['老街', '夜市', placeName] : ['老街', '夜市']),
      keywords: [descName, clanName, ...(hasRealPlace ? [placeName] : []), '祖上', '旁系'],
      isPresetCharacter: false,
    });
  }

  const placeEvolutions = publicPlaces.map((p, idx) => {
    const pName = p.name;
    const modernName = isWasteland ? `${pName}残址` : pName;
    return {
      id: `pe_${idx + 1}`,
      sourcePlaceId: p.id,
      modernName,
      state: isWasteland ? 'ruined' : 'transformed',
      description: isWasteland
        ? `昔日的${pName}已在灾变中倾颓半掩，只剩断壁残垣与旧迹标记供拾荒者辨认。`
        : `昔日的${pName}历经数次修缮与改建，如今成了金河老城一处常见旧景，偶有老人提起它的来历。`,
      cardAngles: {
        'jinhe.modern.county': `老城夜市附近仍能看到${pName}旧迹，年轻人常路过拍照，不太深究来历。`,
        'jinhe.modern.campus': `金河大学校史与地方文献展中存有关于${pName}的旧影拓片。`,
        'jinhe.modern.carnation': `偶有宾客闲聊提及老城${pName}旧事，仅作公开谈资。`,
        'jinhe.wasteland.torch': `${pName}塌方地下仍压着风化的旧城构件与残片，仅供探索发现。`,
      },
      keywords: [modernName, pName, '老街', '旧址'],
    };
  });

  // 合并器物志与《浮生录》作为跨世遗物/片段演化
  const relicSources = [
    ...normSeal.annals.relics.map((r) => ({
      id: r.id,
      name: r.name,
      storage: r.storageCondition || r.provenance || '',
      detail: relicDetail(r),
      state: String(r.state || 'kept').toLowerCase(),
      visibility: r.visibility,
      unlockHint: r.unlockHint || '',
    })),
    ...normSeal.annals.slices.map((s) => ({
      id: s.id,
      name: s.title,
      storage: s.placeHint || s.mediaType || '',
      detail: s.excerpt || '',
      state: 'kept',
      visibility: s.visibility,
      unlockHint: s.unlockHint || '',
    })),
  ];

  const relicEvolutions = relicSources.map((srcItem, idx) => {
    const isDestroyedOrLost = srcItem.state === 'destroyed' || srcItem.state === 'lost';
    const rule = isWasteland ? matchWeatheringRule(srcItem.name, srcItem.storage) : null;
    const isSealedItem = srcItem.visibility === 'sealed';
    const weatheringNote = isDestroyedOrLost
      ? (srcItem.state === 'destroyed' ? '据旧档所载，此物早在前世便已毁损无存，后世仅剩只言片语与残缺传闻。' : '据旧档所载，此物早在前世便已散佚遗失，后世仅留零星下落传闻。')
      : (isWasteland ? rule.note : '历经岁月流转保存至今，略带陈旧包浆或褪色痕迹。');
    const discoveryHook = isDestroyedOrLost
      ? `地方旧志或坊间谈资偶有提及「${srcItem.name}」的旧影传闻，本体已不复存在，仅作叙事考据。`
      : (isWasteland
        ? appendRelicDetail(rule.hook, isSealedItem ? '' : srcItem.detail)
        : `老城旧货行、老宅抽屉或地方旧档中偶有「${srcItem.name}」的线索，仅作剧情考据，不自动发放物品。`);
    return {
      id: `re_${idx + 1}`,
      sourceRelicId: srcItem.id,
      name: srcItem.name,
      currentState: isDestroyedOrLost ? srcItem.state : (isWasteland ? rule.state : 'rumored'),
      weatheringNote,
      discoveryHook,
      keywords: [srcItem.name, isWasteland ? '废墟' : '旧货', isWasteland ? '铁盒' : '老物件'],
      visibility: srcItem.visibility,
      unlockHint: srcItem.unlockHint,
    };
  });

  const folkloreAndDisputes = normSeal.annals.events.filter(ev => ev.visibility === 'public').map((ev, idx) => ({
    id: `folk_${idx + 1}`,
    title: `${ev.title}旧闻争议`,
    officialVersion: `地方旧志载「${ev.title}」：${ev.text || '确有其事，细节简略。'}`,
    popularVersion: isWasteland
      ? `聚落口耳相传中这段旧城往事已被添油加醋成各种版本，真假难辨。`
      : `本地网友与老一辈常对「${ev.title}」的细节各执一词，短视频博主更爱夸大传奇色彩。`,
    keywords: [ev.title, clanName, '县志', '老故事'],
  }));

  const gossipHooks = [
    {
      era: tEra,
      carrierHint: isWasteland ? 'wasteland_radio_937' : 'county_group_chat',
      text: isWasteland
        ? `93.7 FM 夜间杂音里有人提到在${placeName}旧址附近捡到旧时代留物，真假难辨。`
        : `本地群里又有人扯起昔年${clanName}和${placeName}的老故事，楼下大爷直接甩出县志截图反驳夸大传闻。`,
    },
  ];

  const shortHash = (normSeal.sealSha256 || hashSeedInt(seedBase).toString(16).padStart(12, '0')).slice(0, 12);
  return normalizeEraEvolutionCanon(
    {
      canonKey: `${uid}::${tEra}::${shortHash}`,
      universeId: uid,
      sourceSealId: normSeal.sealId,
      sourceSealSha256: normSeal.sealSha256 || '',
      sourceEra: normSeal.source.era,
      targetEra: tEra,
      locked: false,
      generatedBy: 'local',
      modelLabel: 'local-deterministic',
      createdAt: Date.now(),
      timelineSummary,
      familyFate: {
        clanName,
        outcome,
        outcomeLabel: outcomeMeta.label,
        presentStatus,
        worldBackdrop: backdropBase,
      },
      descendants,
      placeEvolutions,
      relicEvolutions,
      folkloreAndDisputes,
      gossipHooks,
    },
    { luanhongSealed, visibility },
  );
}
