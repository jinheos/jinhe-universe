/**
 * 金河宇宙 OS 6.4 — 跨卡 DLC 扩展引擎（纯浏览器 ESM，零 DOM 依赖）
 * - 统一挂载路径：/扩展/<dlcId>
 * - 内置《现代 · 金河县的精神小妹们》9 大扩展路线
 * - 关闭状态严格 0 Token（零提示词、零世界书键注入）
 * - 支持跨卡共享（scope: 'cross_card'）与单卡隔离（scope: 'card'）
 */

export const DLC_ROUTE_PREFIX = '/扩展/';
export const DLC_SCHEMA_VERSION = '7.0.0';
export const DLC_COMPAT_SCHEMA_VERSIONS = Object.freeze(['6.4.0', '7.0.0']);
export const DLC_LIFECYCLE_LAYERS = Object.freeze([
  'installed',
  'card_default_pref',
  'session_enabled',
  'branch_consequences',
]);
export const DEFAULT_MAX_SHARDS_PER_QUERY = 2;
export const DEFAULT_INDEX_PAGE_SIZE = 20;

const SAFE_DLC_ID_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
const DEFAULT_MAX_PROMPT_CHARS = 1600;

export const COUNTY_CARD_ID = 'jinhe.modern.county';

export const COUNTY_9_ROUTES = Object.freeze([
  Object.freeze({
    dlcId: 'exam_grinder',
    route: '/扩展/exam_grinder',
    title: '小镇做题家',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['学业', '逆袭', '县中']),
    summary: '刷题、模考、补课班与离乡考学主线，聚焦成绩跃迁与家庭期待。',
    worldbookKeys: Object.freeze(['dlc_county_exam_grinder', '县中模考', '清北冲刺']),
    promptSlice: '【扩展路线：小镇做题家】启用县中备考节奏、模考排名波动与奖学金/升学抉择，保持写实压力与同学互助细节。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'county_tycoon',
    route: '/扩展/county_tycoon',
    title: '县城大亨',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['商战', '产业', '人脉']),
    summary: '从夜市摊位到商超、建材与本地产业链扩张，主打现金流与政商博弈。',
    worldbookKeys: Object.freeze(['dlc_county_tycoon', '县城商脉', '产业扩张']),
    promptSlice: '【扩展路线：县城大亨】强化铺面租金、进货账期、本地熟人担保与竞争对手挤压，所有交易以账本净额为准。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'ghost_fire',
    route: '/扩展/ghost_fire',
    title: '鬼火少年',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['街头', '改装', '夜飙']),
    summary: '电摩改装、河堤夜骑、修车铺江湖与交警检查的青春躁动线。',
    worldbookKeys: Object.freeze(['dlc_county_ghost_fire', '电摩改装', '河堤车队']),
    promptSlice: '【扩展路线：鬼火少年】突出九号/改装电摩圈层、河堤夜市聚集、交警劝导与车队义气，禁止脱离现实夸张飙车。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'jinhe_influencer',
    route: '/扩展/jinhe_influencer',
    title: '金河网红',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['直播', '流量', '带货']),
    summary: '短视频起号、同城探店、公会合同与舆论反转的县城流量线。',
    worldbookKeys: Object.freeze(['dlc_county_influencer', '同城流量', '直播带货']),
    promptSlice: '【扩展路线：金河网红】关注完播率、同城热搜、MCN 分成条款与熟人看热闹心理，舆情通过传闻链逐步发酵。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'work_emperor',
    route: '/扩展/work_emperor',
    title: '打工皇帝',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['职场', '厂区', '晋升']),
    summary: '电子厂、物流园、外卖站与工地包工头的多线打工晋升之路。',
    worldbookKeys: Object.freeze(['dlc_county_work_emperor', '排班绩效', '劳务晋升']),
    promptSlice: '【扩展路线：打工皇帝】写实刻画工时、加班费、班组长考核、老乡介绍与跳槽权衡，保持收支与体力约束。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'night_jinhe',
    route: '/扩展/night_jinhe',
    title: '夜色金河',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['夜经济', 'KTV', '宵夜']),
    summary: '九点后的金河县：烧烤摊、台球厅、量贩 KTV 与夜班故事。',
    worldbookKeys: Object.freeze(['dlc_county_night_jinhe', '夜经济', '宵夜江湖']),
    promptSlice: '【扩展路线：夜色金河】聚焦夜间营业时段的人情冷暖、消费层次与熟人偶遇，严守现实边界与人物自主意志。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'returnee_heir',
    route: '/扩展/returnee_heir',
    title: '返乡富二代',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['家族', '返乡', '接班']),
    summary: '在外见世面后回县城接手家业，直面老臣掣肘与代际理念冲突。',
    worldbookKeys: Object.freeze(['dlc_county_returnee_heir', '家族接班', '返乡创业']),
    promptSlice: '【扩展路线：返乡富二代】突出一二线视野与县城人情规则的摩擦、家族现金流约束与亲戚期待压力。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'jinhe_past',
    route: '/扩展/jinhe_past',
    title: '金河往事',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['悬疑', '旧事', '群像']),
    summary: '老照片、拆迁档案与十年前的县城旧案线索，主打人物秘密拼图。',
    worldbookKeys: Object.freeze(['dlc_county_jinhe_past', '旧案线索', '老街档案']),
    promptSlice: '【扩展路线：金河往事】推进线索碎片时必须遵循认知隔离与 source 来源凭证，禁止无关角色全知剧透。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
  Object.freeze({
    dlcId: 'settle_down',
    route: '/扩展/settle_down',
    title: '成家立业',
    cardId: COUNTY_CARD_ID,
    scope: 'card',
    version: '1.0.0',
    tags: Object.freeze(['家庭', '买房', '婚恋']),
    summary: '相亲、彩礼、按揭买房、婆媳/亲家相处与长线家庭经营。',
    worldbookKeys: Object.freeze(['dlc_county_settle_down', '买房按揭', '家庭经营']),
    promptSlice: '【扩展路线：成家立业】写实呈现县城婚恋现实、首付按揭压力、亲戚边界感与日常分工协商。',
    conflictsWith: Object.freeze([]),
    requires: Object.freeze([]),
    defaultEnabled: false,
  }),
]);

/**
 * 估算文本 Token（中英文混合粗略估算，空串严格返回 0）
 */
export function estimateTextTokens(text) {
  const s = typeof text === 'string' ? text.trim() : '';
  if (!s) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code >= 0x4e00 && code <= 0x9fff) cjk += 1;
    else if (!/\s/.test(s[i])) other += 1;
  }
  return Math.max(1, Math.ceil(cjk * 1.15 + other * 0.35));
}

/**
 * 解析并校验 /扩展/<dlcId> 路由，防止路径穿越与非法字符
 */
export function parseDlcRoute(route) {
  if (typeof route !== 'string') return { ok: false, reason: 'route_not_string' };
  const trimmed = route.trim();
  if (!trimmed.startsWith(DLC_ROUTE_PREFIX)) {
    return { ok: false, reason: 'missing_prefix' };
  }
  const rest = trimmed.slice(DLC_ROUTE_PREFIX.length);
  if (!rest || rest.includes('/') || rest.includes('\\') || rest.includes('..')) {
    return { ok: false, reason: 'invalid_route_segment' };
  }
  if (!SAFE_DLC_ID_RE.test(rest)) {
    return { ok: false, reason: 'invalid_dlc_id' };
  }
  return { ok: true, dlcId: rest, route: `${DLC_ROUTE_PREFIX}${rest}` };
}

function normalizeStringList(arr) {
  if (!Array.isArray(arr)) return [];
  return Array.from(new Set(arr.map((x) => String(x || '').trim()).filter(Boolean)));
}

function normalizeShardRecord(rawShard, index = 0) {
  if (!rawShard || typeof rawShard !== 'object') return null;
  const shardId = String(rawShard.shardId || rawShard.id || `shard_${index + 1}`).trim();
  if (!shardId) return null;
  const sha256 = String(rawShard.sha256 || rawShard.fingerprint || '').trim().toLowerCase();
  const eraStartYear = Number.isFinite(Number(rawShard.eraStartYear)) ? Number(rawShard.eraStartYear) : null;
  const eraEndYear = Number.isFinite(Number(rawShard.eraEndYear)) ? Number(rawShard.eraEndYear) : null;
  return {
    shardId,
    path: String(rawShard.path || '').trim(),
    sha256,
    sha256Valid: sha256 ? SHA256_HEX_RE.test(sha256) : false,
    bytes: Math.max(0, Number(rawShard.bytes) || 0),
    eraStartYear,
    eraEndYear,
    regions: normalizeStringList(rawShard.regions),
    optional: rawShard.optional === true,
  };
}

/**
 * 规范化单个 DLC 清单（兼容 OS 6.4 旧清单并补齐 OS 7.0 元数据、索引与分片指纹）
 */
export function normalizeDlcManifest(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, reason: 'manifest_not_object' };
  }
  const dlcId = String(raw.dlcId || '').trim();
  if (!SAFE_DLC_ID_RE.test(dlcId)) {
    return { ok: false, reason: 'invalid_dlc_id' };
  }
  const route = raw.route ? String(raw.route).trim() : `${DLC_ROUTE_PREFIX}${dlcId}`;
  const parsedRoute = parseDlcRoute(route);
  if (!parsedRoute.ok || parsedRoute.dlcId !== dlcId) {
    return { ok: false, reason: 'route_mismatch' };
  }
  const scope = raw.scope === 'cross_card' ? 'cross_card' : 'card';
  const cardId = scope === 'cross_card' ? '*' : String(raw.cardId || '').trim();
  if (scope === 'card' && !cardId) {
    return { ok: false, reason: 'missing_card_id' };
  }
  const title = String(raw.title || dlcId).trim();
  const isBuiltinCounty = cardId === COUNTY_CARD_ID && COUNTY_9_ROUTES.some((r) => r.dlcId === dlcId);
  const rawSource = raw.source && typeof raw.source === 'object' ? raw.source : {};
  const source = {
    origin: String(rawSource.origin || (isBuiltinCounty ? 'builtin' : 'local_file')).trim(),
    author: String(rawSource.author || (isBuiltinCounty ? 'jinhe_os' : 'unknown')).trim(),
    repository: String(rawSource.repository || '').trim(),
    channel: String(rawSource.channel || 'local').trim(),
  };
  const rawLicense = raw.license && typeof raw.license === 'object' ? raw.license : {};
  const license = {
    spdx: String(rawLicense.spdx || (isBuiltinCounty ? 'JINHE-BUILTIN' : 'UNSPECIFIED')).trim(),
    notice: String(rawLicense.notice || '').trim(),
    attributionRequired: rawLicense.attributionRequired === true,
    redistribution: String(rawLicense.redistribution || 'local_only').trim(),
  };
  const rawEraPlace = raw.eraPlace && typeof raw.eraPlace === 'object' ? raw.eraPlace : {};
  const eraPlace = {
    eraStartYear: Number.isFinite(Number(rawEraPlace.eraStartYear))
      ? Number(rawEraPlace.eraStartYear)
      : isBuiltinCounty ? 2020 : null,
    eraEndYear: Number.isFinite(Number(rawEraPlace.eraEndYear))
      ? Number(rawEraPlace.eraEndYear)
      : isBuiltinCounty ? 2030 : null,
    calendarSystem: String(rawEraPlace.calendarSystem || 'gregorian').trim(),
    regions: normalizeStringList(rawEraPlace.regions).length > 0
      ? normalizeStringList(rawEraPlace.regions)
      : isBuiltinCounty ? ['金河县'] : [],
    forbiddenPlaces: normalizeStringList(rawEraPlace.forbiddenPlaces),
  };
  const capabilities = normalizeStringList(raw.capabilities).length > 0
    ? normalizeStringList(raw.capabilities)
    : ['prompt_slice', 'worldbook'];
  const shards = Array.isArray(raw.shards)
    ? raw.shards.map((s, idx) => normalizeShardRecord(s, idx)).filter(Boolean)
    : [];
  const rawIndex = raw.indexMeta && typeof raw.indexMeta === 'object' ? raw.indexMeta : {};
  const indexMeta = {
    lazy: rawIndex.lazy !== false,
    entryCount: Math.max(0, Number(rawIndex.entryCount) || shards.length),
    indexPath: String(rawIndex.indexPath || '').trim(),
    fingerprint: String(rawIndex.fingerprint || '').trim().toLowerCase(),
    pageSize: Math.max(1, Number(rawIndex.pageSize) || DEFAULT_INDEX_PAGE_SIZE),
  };
  const kind = String(raw.kind || 'route').trim();
  const mutexGroup = String(raw.mutexGroup || '').trim();
  const maxShardsPerQuery = Math.max(1, Math.min(4, Number(raw.maxShardsPerQuery) || DEFAULT_MAX_SHARDS_PER_QUERY));

  const normalized = {
    schemaVersion: String(raw.schemaVersion || DLC_SCHEMA_VERSION).trim(),
    dlcId,
    route: parsedRoute.route,
    title,
    kind,
    cardId,
    scope,
    version: String(raw.version || '1.0.0').trim(),
    source,
    license,
    eraPlace,
    capabilities,
    indexMeta,
    shards,
    maxShardsPerQuery,
    mutexGroup,
    tags: normalizeStringList(raw.tags),
    summary: String(raw.summary || '').trim(),
    worldbookKeys: normalizeStringList(raw.worldbookKeys),
    promptSlice: String(raw.promptSlice || '').trim(),
    conflictsWith: normalizeStringList(raw.conflictsWith),
    requires: normalizeStringList(raw.requires),
    defaultEnabled: raw.defaultEnabled === true,
  };
  return { ok: true, manifest: normalized };
}

/**
 * 创建内置 DLC 注册表（默认包含精神小妹 9 大扩展路线，且全部默认关闭）
 */
export function createDlcRegistry(extraManifests = []) {
  const map = new Map();
  for (const item of COUNTY_9_ROUTES) {
    const res = normalizeDlcManifest(item);
    if (res.ok) map.set(res.manifest.dlcId, res.manifest);
  }
  if (Array.isArray(extraManifests)) {
    for (const item of extraManifests) {
      const res = normalizeDlcManifest(item);
      if (res.ok) map.set(res.manifest.dlcId, res.manifest);
    }
  }
  return map;
}

/**
 * 向注册表追加或更新 DLC（返回新 Map，不直接污染外部传入）
 */
export function registerDlcManifest(registry, rawManifest) {
  const res = normalizeDlcManifest(rawManifest);
  if (!res.ok) return { ok: false, reason: res.reason, registry };
  const next = new Map(registry instanceof Map ? registry.entries() : []);
  next.set(res.manifest.dlcId, res.manifest);
  return { ok: true, manifest: res.manifest, registry: next };
}

function getScopeKey(cardId, dlcId) {
  return `${String(cardId || '*').trim()}::${String(dlcId || '').trim()}`;
}

/**
 * 检查某个 DLC 是否适用于指定角色卡
 */
export function isDlcCompatibleWithCard(manifest, cardId) {
  if (!manifest) return false;
  if (manifest.scope === 'cross_card' || manifest.cardId === '*') return true;
  return manifest.cardId === String(cardId || '').trim();
}

/**
 * 在隔离状态图中切换 DLC 开关，强制校验冲突与前置依赖
 */
export function setDlcEnabled(enabledMap = {}, { cardId, dlcId, enabled, registry } = {}) {
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  const manifest = reg.get(String(dlcId || '').trim());
  if (!manifest) return { ok: false, reason: 'dlc_not_found', enabledMap: { ...enabledMap } };
  if (!isDlcCompatibleWithCard(manifest, cardId)) {
    return { ok: false, reason: 'card_scope_mismatch', enabledMap: { ...enabledMap } };
  }
  const next = { ...(enabledMap && typeof enabledMap === 'object' ? enabledMap : {}) };
  const key = getScopeKey(cardId, manifest.dlcId);

  if (enabled) {
    for (const reqId of manifest.requires) {
      const reqKey = getScopeKey(cardId, reqId);
      if (!next[reqKey]) {
        return { ok: false, reason: 'missing_dependency', dependency: reqId, enabledMap: { ...enabledMap } };
      }
    }
    for (const conflictId of manifest.conflictsWith) {
      const conflictKey = getScopeKey(cardId, conflictId);
      if (next[conflictKey]) {
        return { ok: false, reason: 'conflict_active', conflict: conflictId, enabledMap: { ...enabledMap } };
      }
    }
    next[key] = true;
  } else {
    delete next[key];
  }
  return { ok: true, key, enabled: Boolean(enabled), enabledMap: next };
}

/**
 * 从隔离状态图提取当前卡已开启的 dlcId 列表
 */
export function getEnabledDlcIdsForCard(enabledMap = {}, cardId) {
  const prefix = `${String(cardId || '').trim()}::`;
  const ids = [];
  if (!enabledMap || typeof enabledMap !== 'object') return ids;
  for (const [k, v] of Object.entries(enabledMap)) {
    if (v === true && k.startsWith(prefix)) {
      ids.push(k.slice(prefix.length));
    }
  }
  return ids.sort();
}

/**
 * 解析当前卡的 DLC 生效/未生效/被拦截列表
 */
export function resolveDlcState({ cardId, enabledIds = [], enabledMap = null, registry = null } = {}) {
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  const activeSet = new Set(
    Array.isArray(enabledIds) && enabledIds.length > 0
      ? enabledIds
      : getEnabledDlcIdsForCard(enabledMap, cardId)
  );
  const activeDlcs = [];
  const inactiveDlcs = [];
  const blockedDlcs = [];

  for (const manifest of reg.values()) {
    if (!isDlcCompatibleWithCard(manifest, cardId)) {
      if (activeSet.has(manifest.dlcId)) blockedDlcs.push({ ...manifest, reason: 'card_scope_mismatch' });
      continue;
    }
    if (activeSet.has(manifest.dlcId)) {
      activeDlcs.push(manifest);
    } else {
      inactiveDlcs.push(manifest);
    }
  }
  return { activeDlcs, inactiveDlcs, blockedDlcs };
}

/**
 * 生成 DLC 提示词切片与世界书触发键
 * 关键铁律：未开启时严格返回 0 Token（promptText === ''、estimatedTokens === 0、worldbookKeys === []）
 */
export function buildDlcPromptSlice({
  cardId,
  enabledIds = [],
  enabledMap = null,
  registry = null,
  maxChars = DEFAULT_MAX_PROMPT_CHARS,
  redactFn = null,
} = {}) {
  const { activeDlcs } = resolveDlcState({ cardId, enabledIds, enabledMap, registry });
  if (activeDlcs.length === 0) {
    return {
      activeCount: 0,
      activeIds: [],
      worldbookKeys: [],
      promptText: '',
      estimatedTokens: 0,
      truncated: false,
    };
  }

  const limit = Math.max(120, Number(maxChars) || DEFAULT_MAX_PROMPT_CHARS);
  const parts = [];
  const keySet = new Set();
  const usedIds = [];
  let usedLen = 0;
  let truncated = false;

  for (const dlc of activeDlcs) {
    let slice = dlc.promptSlice || '';
    if (typeof redactFn === 'function' && slice) {
      slice = String(redactFn(slice, dlc) ?? '');
    }
    if (!slice) continue;
    const sepLen = parts.length > 0 ? 1 : 0;
    if (usedLen + sepLen + slice.length > limit) {
      truncated = true;
      break;
    }
    parts.push(slice);
    usedIds.push(dlc.dlcId);
    usedLen += sepLen + slice.length;
    for (const k of dlc.worldbookKeys) keySet.add(k);
  }

  const promptText = parts.join('\n');
  return {
    activeCount: usedIds.length,
    activeIds: usedIds,
    worldbookKeys: Array.from(keySet),
    promptText,
    estimatedTokens: estimateTextTokens(promptText),
    truncated,
  };
}

/**
 * 供大厅 / 舞台渲染的 DLC 目录视图模型
 */
export function getDlcCatalog({ cardId, enabledIds = [], enabledMap = null, registry = null } = {}) {
  const { activeDlcs, inactiveDlcs, blockedDlcs } = resolveDlcState({ cardId, enabledIds, enabledMap, registry });
  const toItem = (m, enabled) => ({
    dlcId: m.dlcId,
    route: m.route,
    title: m.title,
    scope: m.scope,
    tags: m.tags,
    summary: m.summary,
    enabled,
    conflictsWith: m.conflictsWith,
    requires: m.requires,
    estimatedTokensWhenOff: 0,
  });
  return {
    cardId: String(cardId || '').trim(),
    routePrefix: DLC_ROUTE_PREFIX,
    activeCount: activeDlcs.length,
    totalCompatible: activeDlcs.length + inactiveDlcs.length,
    blockedCount: blockedDlcs.length,
    items: [
      ...activeDlcs.map((m) => toItem(m, true)),
      ...inactiveDlcs.map((m) => toItem(m, false)),
    ],
  };
}

// ============================================================================
// OS 7.0 (S7.1) 四层分离扩展治理：安装 / 卡默认偏好 / 本局启用 / 分支内后果
// ============================================================================

function makeSessionScopeKey(cardId, saveId) {
  return `${String(cardId || '').trim()}::${String(saveId || '').trim()}`;
}

function makeBranchScopeKey(cardId, saveId, branchId = 'main') {
  return `${String(cardId || '').trim()}::${String(saveId || '').trim()}::${String(branchId || 'main').trim()}`;
}

function cloneLifecycleState(state) {
  const base = state && typeof state === 'object' ? state : {};
  return {
    schemaVersion: DLC_SCHEMA_VERSION,
    installed: { ...(base.installed && typeof base.installed === 'object' ? base.installed : {}) },
    cardDefaultPrefs: { ...(base.cardDefaultPrefs && typeof base.cardDefaultPrefs === 'object' ? base.cardDefaultPrefs : {}) },
    sessionEnabled: { ...(base.sessionEnabled && typeof base.sessionEnabled === 'object' ? base.sessionEnabled : {}) },
    branchConsequences: { ...(base.branchConsequences && typeof base.branchConsequences === 'object' ? base.branchConsequences : {}) },
  };
}

/**
 * 创建四层分离的 DLC 生命周期状态容器
 * 默认仅登记内置县城 9 条路线为“已安装但全关”，不写入任何存档的本局启用表
 */
export function createDlcLifecycleState({ includeBuiltinCounty = true, installedAt = '2026-12-24T00:00:00Z' } = {}) {
  const state = {
    schemaVersion: DLC_SCHEMA_VERSION,
    installed: {},
    cardDefaultPrefs: {},
    sessionEnabled: {},
    branchConsequences: {},
  };
  if (includeBuiltinCounty) {
    for (const raw of COUNTY_9_ROUTES) {
      const norm = normalizeDlcManifest(raw);
      if (norm.ok) {
        const m = norm.manifest;
        state.installed[m.dlcId] = {
          dlcId: m.dlcId,
          route: m.route,
          version: m.version,
          kind: m.kind,
          source: m.source,
          license: m.license,
          eraPlace: m.eraPlace,
          capabilities: m.capabilities,
          requires: m.requires,
          conflictsWith: m.conflictsWith,
          mutexGroup: m.mutexGroup,
          indexMeta: m.indexMeta,
          shardFingerprints: m.shards.map((s) => ({ shardId: s.shardId, sha256: s.sha256, optional: s.optional })),
          status: 'installed',
          installedAt,
        };
      }
    }
  }
  return state;
}

/**
 * 第 1 层：安装扩展包（仅登记元数据与分片指纹，绝不自动向任何卡或旧档开启）
 */
export function installDlcPack(lifecycleState, rawManifest, { registry = null, installedAt = '2026-12-24T00:00:00Z' } = {}) {
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  const norm = normalizeDlcManifest(rawManifest);
  if (!norm.ok) {
    return { ok: false, reason: norm.reason, lifecycleState: cloneLifecycleState(lifecycleState), registry: reg };
  }
  const m = norm.manifest;
  const badShard = m.shards.find((s) => s.sha256 && !s.sha256Valid);
  if (badShard) {
    return {
      ok: false,
      reason: 'invalid_shard_fingerprint',
      shardId: badShard.shardId,
      lifecycleState: cloneLifecycleState(lifecycleState),
      registry: reg,
    };
  }
  const nextReg = new Map(reg.entries());
  nextReg.set(m.dlcId, m);
  const nextState = cloneLifecycleState(lifecycleState);
  nextState.installed[m.dlcId] = {
    dlcId: m.dlcId,
    route: m.route,
    version: m.version,
    kind: m.kind,
    source: m.source,
    license: m.license,
    eraPlace: m.eraPlace,
    capabilities: m.capabilities,
    requires: m.requires,
    conflictsWith: m.conflictsWith,
    mutexGroup: m.mutexGroup,
    indexMeta: m.indexMeta,
    shardFingerprints: m.shards.map((s) => ({ shardId: s.shardId, sha256: s.sha256, optional: s.optional })),
    status: 'installed',
    installedAt,
  };
  return {
    ok: true,
    manifest: m,
    autoEnabledAnySession: false,
    lifecycleState: nextState,
    registry: nextReg,
  };
}

/**
 * 第 1 层：卸载扩展包（停用各本局开关与卡偏好，默认保留分支内已确认历史的可读快照）
 */
export function uninstallDlcPack(lifecycleState, { dlcId, preserveBranchConsequences = true, now = '2026-12-24T00:00:00Z' } = {}) {
  const id = String(dlcId || '').trim();
  const nextState = cloneLifecycleState(lifecycleState);
  if (!nextState.installed[id]) {
    return { ok: false, reason: 'dlc_not_installed', lifecycleState: nextState };
  }
  delete nextState.installed[id];

  for (const [cid, prefs] of Object.entries(nextState.cardDefaultPrefs)) {
    if (prefs && typeof prefs === 'object' && Object.prototype.hasOwnProperty.call(prefs, id)) {
      const nextPrefs = { ...prefs };
      delete nextPrefs[id];
      nextState.cardDefaultPrefs[cid] = nextPrefs;
    }
  }

  let disabledSessionCount = 0;
  for (const [sKey, sessMap] of Object.entries(nextState.sessionEnabled)) {
    if (sessMap && typeof sessMap === 'object' && sessMap[id]?.enabled === true) {
      nextState.sessionEnabled[sKey] = {
        ...sessMap,
        [id]: {
          ...sessMap[id],
          enabled: false,
          disabledAt: now,
          promptUnloaded: true,
          searchEntriesUnloaded: true,
          backgroundTasksStopped: true,
          disabledReason: 'pack_uninstalled',
        },
      };
      disabledSessionCount += 1;
    }
  }

  if (!preserveBranchConsequences) {
    for (const [bKey, list] of Object.entries(nextState.branchConsequences)) {
      if (Array.isArray(list)) {
        nextState.branchConsequences[bKey] = list.filter((item) => item.dlcId !== id);
      }
    }
  }

  return {
    ok: true,
    dlcId: id,
    disabledSessionCount,
    branchConsequencesPreserved: preserveBranchConsequences,
    lifecycleState: nextState,
  };
}

/**
 * 第 2 层：设置卡默认偏好（只作用于未来新开档，绝不向同卡既有旧档强推）
 */
export function setCardDefaultDlcPreference(
  lifecycleState,
  { cardId, dlcId, preferredEnabled, registry = null, source = 'user', updatedAt = '2026-12-24T00:00:00Z' } = {},
) {
  const cid = String(cardId || '').trim();
  const id = String(dlcId || '').trim();
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  const manifest = reg.get(id);
  const nextState = cloneLifecycleState(lifecycleState);
  if (!cid) return { ok: false, reason: 'missing_card_id', lifecycleState: nextState };
  if (!manifest) return { ok: false, reason: 'dlc_not_found', lifecycleState: nextState };
  if (!isDlcCompatibleWithCard(manifest, cid)) {
    return { ok: false, reason: 'card_scope_mismatch', lifecycleState: nextState };
  }
  const prevCardPrefs = nextState.cardDefaultPrefs[cid] && typeof nextState.cardDefaultPrefs[cid] === 'object'
    ? nextState.cardDefaultPrefs[cid]
    : {};
  nextState.cardDefaultPrefs[cid] = {
    ...prevCardPrefs,
    [id]: {
      dlcId: id,
      preferredEnabled: Boolean(preferredEnabled),
      source: String(source || 'user'),
      applyToExistingSaves: false,
      updatedAt,
    },
  };
  return {
    ok: true,
    cardId: cid,
    dlcId: id,
    preferredEnabled: Boolean(preferredEnabled),
    pushedToExistingSaves: false,
    affectedExistingSaves: 0,
    lifecycleState: nextState,
  };
}

/**
 * 兼容迁移：旧版 6.4 卡范围 enabledMap 仅升级为“卡默认偏好”，绝不推送到同卡所有旧档
 */
export function migrateLegacyCardScopeToPreferences(
  lifecycleState,
  legacyEnabledMap = {},
  { registry = null, existingSaveIdsByCard = {}, migratedAt = '2026-12-24T00:00:00Z' } = {},
) {
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  let curState = cloneLifecycleState(lifecycleState);
  const migrated = [];
  const skipped = [];

  if (legacyEnabledMap && typeof legacyEnabledMap === 'object') {
    for (const [compositeKey, val] of Object.entries(legacyEnabledMap)) {
      if (val !== true) continue;
      const sepIdx = compositeKey.indexOf('::');
      if (sepIdx <= 0) {
        skipped.push({ key: compositeKey, reason: 'invalid_legacy_key' });
        continue;
      }
      const cid = compositeKey.slice(0, sepIdx).trim();
      const id = compositeKey.slice(sepIdx + 2).trim();
      const res = setCardDefaultDlcPreference(curState, {
        cardId: cid,
        dlcId: id,
        preferredEnabled: true,
        registry: reg,
        source: 'legacy_card_scope_upgrade',
        updatedAt: migratedAt,
      });
      if (res.ok) {
        curState = res.lifecycleState;
        migrated.push({ cardId: cid, dlcId: id });
      } else {
        skipped.push({ key: compositeKey, reason: res.reason });
      }
    }
  }

  const untouchedExistingSaves = [];
  for (const [cid, saveIds] of Object.entries(existingSaveIdsByCard || {})) {
    if (!Array.isArray(saveIds)) continue;
    for (const sid of saveIds) {
      untouchedExistingSaves.push(makeSessionScopeKey(cid, sid));
    }
  }

  return {
    ok: true,
    migratedPrefsCount: migrated.length,
    migrated,
    skipped,
    pushedToExistingSaves: false,
    untouchedExistingSaves,
    lifecycleState: curState,
  };
}

/**
 * 第 3 层：按本局（cardId + saveId）提取当前开启的 dlcId 列表
 */
export function getSessionEnabledDlcIds(lifecycleState, { cardId, saveId } = {}) {
  const sKey = makeSessionScopeKey(cardId, saveId);
  const sessMap = lifecycleState?.sessionEnabled?.[sKey];
  if (!sessMap || typeof sessMap !== 'object') return [];
  return Object.entries(sessMap)
    .filter(([, rec]) => rec && rec.enabled === true)
    .map(([id]) => id)
    .sort();
}

/**
 * 第 3 层：切换本局（单个存档）DLC 启用状态；同卡其他存档完全隔离
 */
export function setSessionDlcEnabled(
  lifecycleState,
  { cardId, saveId, dlcId, enabled, registry = null, now = '2026-12-24T00:00:00Z' } = {},
) {
  const cid = String(cardId || '').trim();
  const sid = String(saveId || '').trim();
  const id = String(dlcId || '').trim();
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  const nextState = cloneLifecycleState(lifecycleState);

  if (!cid || !sid) return { ok: false, reason: 'missing_session_scope', lifecycleState: nextState };
  const manifest = reg.get(id);
  if (!manifest) return { ok: false, reason: 'dlc_not_found', lifecycleState: nextState };
  if (!isDlcCompatibleWithCard(manifest, cid)) {
    return { ok: false, reason: 'card_scope_mismatch', lifecycleState: nextState };
  }

  const sKey = makeSessionScopeKey(cid, sid);
  const curSess = nextState.sessionEnabled[sKey] && typeof nextState.sessionEnabled[sKey] === 'object'
    ? { ...nextState.sessionEnabled[sKey] }
    : {};

  if (enabled) {
    const installRec = nextState.installed[id];
    if (!installRec || installRec.status !== 'installed') {
      return { ok: false, reason: 'dlc_not_installed', lifecycleState: nextState };
    }
    for (const reqId of manifest.requires) {
      if (curSess[reqId]?.enabled !== true) {
        return { ok: false, reason: 'missing_dependency', dependency: reqId, lifecycleState: nextState };
      }
    }
    for (const conflictId of manifest.conflictsWith) {
      if (curSess[conflictId]?.enabled === true) {
        return { ok: false, reason: 'conflict_active', conflict: conflictId, lifecycleState: nextState };
      }
    }
    if (manifest.mutexGroup) {
      for (const [activeId, rec] of Object.entries(curSess)) {
        if (activeId === id || rec?.enabled !== true) continue;
        const other = reg.get(activeId);
        if (other && other.mutexGroup && other.mutexGroup === manifest.mutexGroup) {
          return {
            ok: false,
            reason: 'mutex_group_conflict',
            mutexGroup: manifest.mutexGroup,
            conflict: activeId,
            lifecycleState: nextState,
          };
        }
      }
    }
    curSess[id] = {
      dlcId: id,
      enabled: true,
      enabledAt: now,
      disabledAt: null,
      pinnedVersion: manifest.version,
      promptUnloaded: false,
      searchEntriesUnloaded: false,
      backgroundTasksStopped: false,
    };
  } else {
    curSess[id] = {
      ...(curSess[id] || { dlcId: id, pinnedVersion: manifest.version }),
      enabled: false,
      disabledAt: now,
      promptUnloaded: true,
      searchEntriesUnloaded: true,
      backgroundTasksStopped: true,
    };
  }

  nextState.sessionEnabled[sKey] = curSess;
  return {
    ok: true,
    sessionKey: sKey,
    dlcId: id,
    enabled: Boolean(enabled),
    lifecycleState: nextState,
  };
}

/**
 * 新开存档初始化：仅对新档按“卡默认偏好”预启用，旧档（isExistingSave: true）严禁继承偏好
 */
export function initializeNewSessionDlcState(
  lifecycleState,
  { cardId, saveId, isExistingSave = false, registry = null, now = '2026-12-24T00:00:00Z' } = {},
) {
  const cid = String(cardId || '').trim();
  const sid = String(saveId || '').trim();
  if (isExistingSave) {
    return {
      ok: true,
      inheritedFromCardPrefs: false,
      enabledIds: getSessionEnabledDlcIds(lifecycleState, { cardId: cid, saveId: sid }),
      skipped: [],
      lifecycleState: cloneLifecycleState(lifecycleState),
    };
  }
  const reg = registry instanceof Map ? registry : createDlcRegistry();
  let curState = cloneLifecycleState(lifecycleState);
  const prefs = curState.cardDefaultPrefs[cid];
  const enabledIds = [];
  const skipped = [];
  if (prefs && typeof prefs === 'object') {
    const wanted = Object.values(prefs)
      .filter((p) => p && p.preferredEnabled === true)
      .sort((a, b) => a.dlcId.localeCompare(b.dlcId));
    for (const pref of wanted) {
      const res = setSessionDlcEnabled(curState, {
        cardId: cid,
        saveId: sid,
        dlcId: pref.dlcId,
        enabled: true,
        registry: reg,
        now,
      });
      if (res.ok) {
        curState = res.lifecycleState;
        enabledIds.push(pref.dlcId);
      } else {
        skipped.push({ dlcId: pref.dlcId, reason: res.reason });
      }
    }
  }
  return {
    ok: true,
    inheritedFromCardPrefs: enabledIds.length > 0,
    enabledIds,
    skipped,
    lifecycleState: curState,
  };
}

/**
 * 第 4 层：登记分支内已确认的 DLC 后果（独立于本局开关，关包后仍可作为本地快照可读）
 */
export function recordBranchDlcConsequence(
  lifecycleState,
  {
    cardId,
    saveId,
    branchId = 'main',
    dlcId,
    packVersion = '1.0.0',
    eventId,
    summary = '',
    payload = null,
    confirmedAt = '2026-12-24T00:00:00Z',
  } = {},
) {
  const cid = String(cardId || '').trim();
  const sid = String(saveId || '').trim();
  const bid = String(branchId || 'main').trim();
  const id = String(dlcId || '').trim();
  const eid = String(eventId || '').trim();
  const nextState = cloneLifecycleState(lifecycleState);
  if (!cid || !sid || !id || !eid) {
    return { ok: false, reason: 'missing_consequence_fields', lifecycleState: nextState };
  }
  const bKey = makeBranchScopeKey(cid, sid, bid);
  const prevList = Array.isArray(nextState.branchConsequences[bKey]) ? [...nextState.branchConsequences[bKey]] : [];
  const record = {
    eventId: eid,
    dlcId: id,
    packVersion: String(packVersion || '1.0.0').trim(),
    summary: String(summary || '').trim(),
    payload: payload && typeof payload === 'object' ? { ...payload } : payload,
    confirmedAt,
    readableWhenPackClosed: true,
  };
  const existingIdx = prevList.findIndex((item) => item.eventId === eid);
  if (existingIdx >= 0) prevList[existingIdx] = record;
  else prevList.push(record);
  nextState.branchConsequences[bKey] = prevList;
  return { ok: true, branchKey: bKey, record, lifecycleState: nextState };
}

/**
 * 第 4 层：读取分支内已确认后果快照（即使该包已停用或卸载，仍可本地只读查看）
 */
export function getBranchDlcConsequences(lifecycleState, { cardId, saveId, branchId = 'main', dlcId = null } = {}) {
  const bKey = makeBranchScopeKey(cardId, saveId, branchId);
  const list = Array.isArray(lifecycleState?.branchConsequences?.[bKey])
    ? lifecycleState.branchConsequences[bKey]
    : [];
  const filterId = dlcId ? String(dlcId).trim() : null;
  return filterId ? list.filter((item) => item.dlcId === filterId) : [...list];
}

/**
 * 基于本局启用表生成提示词切片（严格忽略卡默认偏好与其他存档；关包零注入、零 Token）
 */
export function buildSessionDlcPromptSlice(
  lifecycleState,
  { cardId, saveId, registry = null, maxChars = DEFAULT_MAX_PROMPT_CHARS, redactFn = null } = {},
) {
  const enabledIds = getSessionEnabledDlcIds(lifecycleState, { cardId, saveId });
  return buildDlcPromptSlice({
    cardId,
    enabledIds,
    registry,
    maxChars,
    redactFn,
  });
}

/**
 * 校验单个数据分片的 SHA-256 指纹
 */
export function verifyDlcShardFingerprint(manifest, shardId, actualSha256) {
  if (!manifest || !Array.isArray(manifest.shards)) {
    return { ok: false, reason: 'manifest_has_no_shards', shardId };
  }
  const shard = manifest.shards.find((s) => s.shardId === String(shardId || '').trim());
  if (!shard) {
    return { ok: false, reason: 'shard_not_found', shardId };
  }
  const actual = String(actualSha256 || '').trim().toLowerCase();
  if (!actual || !SHA256_HEX_RE.test(actual)) {
    return { ok: false, reason: 'invalid_actual_sha256', shardId: shard.shardId, expectedSha256: shard.sha256, actualSha256: actual };
  }
  if (!shard.sha256 || shard.sha256 !== actual) {
    return { ok: false, reason: 'fingerprint_mismatch', shardId: shard.shardId, expectedSha256: shard.sha256, actualSha256: actual };
  }
  return { ok: true, reason: 'verified', shardId: shard.shardId, expectedSha256: shard.sha256, actualSha256: actual };
}

/**
 * 按年代与地区规划按需分片查询：延迟索引、单次最多 2 片、超量分页、屏蔽未来与禁见地名
 */
export function planDlcShardQuery(
  manifest,
  { eraYear = null, region = null, page = 1, pageSize = null, maxShards = null } = {},
) {
  if (!manifest || typeof manifest !== 'object') {
    return { ok: false, reason: 'invalid_manifest', selectedShards: [] };
  }
  const cap = Math.max(1, Math.min(2, Number(maxShards) || manifest.maxShardsPerQuery || DEFAULT_MAX_SHARDS_PER_QUERY));
  const effPageSize = Math.max(1, Number(pageSize) || manifest.indexMeta?.pageSize || DEFAULT_INDEX_PAGE_SIZE);
  const curPage = Math.max(1, Number(page) || 1);
  const queryRegion = region ? String(region).trim() : null;
  const queryYear = eraYear !== null && eraYear !== undefined && Number.isFinite(Number(eraYear)) ? Number(eraYear) : null;

  if (queryRegion && Array.isArray(manifest.eraPlace?.forbiddenPlaces) && manifest.eraPlace.forbiddenPlaces.includes(queryRegion)) {
    return {
      ok: true,
      blockedByForbiddenPlace: true,
      indexLazy: manifest.indexMeta?.lazy !== false,
      totalMatchedShards: 0,
      selectedShards: [],
      page: curPage,
      pageSize: effPageSize,
      hasMore: false,
      truncatedByShardCap: false,
    };
  }

  const matched = (manifest.shards || []).filter((shard) => {
    if (queryYear !== null) {
      if (shard.eraStartYear !== null && queryYear < shard.eraStartYear) return false;
      if (shard.eraEndYear !== null && queryYear > shard.eraEndYear) return false;
    }
    if (queryRegion && Array.isArray(shard.regions) && shard.regions.length > 0 && !shard.regions.includes(queryRegion)) {
      return false;
    }
    return true;
  });

  const startIdx = (curPage - 1) * cap;
  const selectedShards = matched.slice(startIdx, startIdx + cap);
  return {
    ok: true,
    blockedByForbiddenPlace: false,
    indexLazy: manifest.indexMeta?.lazy !== false,
    maxShardsPerQuery: cap,
    totalMatchedShards: matched.length,
    selectedShards,
    page: curPage,
    pageSize: effPageSize,
    hasMore: startIdx + cap < matched.length,
    truncatedByShardCap: matched.length > cap,
  };
}

/**
 * 输出四层分离治理快照，便于面板与自动化测试核对
 */
export function inspectDlcFourLayerSummary(lifecycleState, { cardId = '', saveId = '', branchId = 'main' } = {}) {
  const cid = String(cardId || '').trim();
  const sid = String(saveId || '').trim();
  const bid = String(branchId || 'main').trim();
  return {
    layers: DLC_LIFECYCLE_LAYERS,
    installedIds: Object.keys(lifecycleState?.installed || {}).sort(),
    cardDefaultPreferredIds: Object.values(lifecycleState?.cardDefaultPrefs?.[cid] || {})
      .filter((p) => p && p.preferredEnabled === true)
      .map((p) => p.dlcId)
      .sort(),
    sessionEnabledIds: getSessionEnabledDlcIds(lifecycleState, { cardId: cid, saveId: sid }),
    branchConsequenceCount: getBranchDlcConsequences(lifecycleState, { cardId: cid, saveId: sid, branchId: bid }).length,
  };
}
