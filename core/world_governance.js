/**
 * 金河宇宙 OS 6.3 · 世界治理规范引擎（纯 ESM，零 DOM 依赖）
 *
 * 职责：
 * 1. 7 维声望体系（现代县城 7 维默认 + 跨时代本地化映射）；
 * 2. 唯一权威写入策略（AI 禁写路径拦截 + 脚本单写口校验）；
 * 3. 防同质化对照生成器（统计已用姓氏与现有角色职业/性格轮廓，防批量撞脸）；
 * 4. 无实际变量变动跳过 saveChat 的确定性哈希守卫。
 */

export const REPUTATION_KEYS = Object.freeze([
  'loyalty',    // 义气 / 信义
  'face',       // 体面 / 清望
  'reliability',// 靠谱 / 家风
  'wealth',     // 财力 / 资财
  'charm',      // 风流 / 风雅
  'network',    // 人脉 / 交游
  'wordOfMouth',// 口碑 / 民誉
]);

export const ERA_REPUTATION_LABELS = Object.freeze({
  modern: {
    loyalty: '义气',
    face: '体面',
    reliability: '靠谱',
    wealth: '财力',
    charm: '风流',
    network: '人脉',
    wordOfMouth: '口碑',
  },
  ancient: {
    loyalty: '信义',
    face: '清望',
    reliability: '家风',
    wealth: '资财',
    charm: '风雅',
    network: '交游',
    wordOfMouth: '民誉',
  },
  wasteland: {
    loyalty: '血性',
    face: '威信',
    reliability: '稳靠',
    wealth: '配给',
    charm: '魅力',
    network: '线人',
    wordOfMouth: '镇誉',
  },
});

export const DEFAULT_FORBIDDEN_AI_WRITE_PATHS = Object.freeze([
  '/资产/余额',
  '/账本/流水',
  '/账本/已落账单号',
  '/系统/锁死节点',
  '/ledger/accounts',
  '/ledger/appliedActionIds',
]);

export function normalizeReputation(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of REPUTATION_KEYS) {
    const val = Number(src[key]);
    out[key] = Number.isFinite(val) ? Math.max(-100, Math.min(100, Math.round(val))) : 0;
  }
  return out;
}

export function applyReputationDelta(current = {}, delta = {}) {
  const base = normalizeReputation(current);
  const d = delta && typeof delta === 'object' ? delta : {};
  const next = { ...base };
  const changes = [];
  for (const key of REPUTATION_KEYS) {
    const diff = Number(d[key]);
    if (!Number.isFinite(diff) || diff === 0) continue;
    const updated = Math.max(-100, Math.min(100, Math.round(base[key] + diff)));
    if (updated !== base[key]) {
      next[key] = updated;
      changes.push({ key, before: base[key], after: updated, delta: updated - base[key] });
    }
  }
  return { reputation: next, changes, changed: changes.length > 0 };
}

export function formatReputationSummary(rep = {}, { era = 'modern' } = {}) {
  const labels = ERA_REPUTATION_LABELS[era] || ERA_REPUTATION_LABELS.modern;
  const norm = normalizeReputation(rep);
  return REPUTATION_KEYS.map((k) => `${labels[k]} ${norm[k]}`).join(' · ');
}

/**
 * 唯一权威写入守卫：拦截 AI 越权改写脚本单写口
 */
export function evaluateWriteAuthority(
  targetPath,
  { writer = 'ai', forbiddenAiPaths = DEFAULT_FORBIDDEN_AI_WRITE_PATHS } = {},
) {
  const path = String(targetPath || '').trim();
  if (!path) return { allowed: false, code: 'EMPTY_PATH', message: '写入路径不能为空' };
  if (writer === 'script' || writer === 'plugin_ledger') {
    return { allowed: true, code: 'SCRIPT_AUTHORITY_OK', path };
  }
  const blockedList = Array.isArray(forbiddenAiPaths) ? forbiddenAiPaths : DEFAULT_FORBIDDEN_AI_WRITE_PATHS;
  for (const prefix of blockedList) {
    const cleanPrefix = String(prefix || '').trim();
    if (!cleanPrefix) continue;
    if (path === cleanPrefix || path.startsWith(`${cleanPrefix}/`) || path.startsWith(`${cleanPrefix}.`)) {
      return {
        allowed: false,
        code: 'AI_WRITE_FORBIDDEN',
        path,
        matchedRule: cleanPrefix,
        message: `路径「${path}」属于脚本唯一权威写入区，禁止 AI 直接改写`,
      };
    }
  }
  return { allowed: true, code: 'AI_WRITE_ALLOWED', path };
}

/**
 * 动态生成「防同质化对照」提示块（已用姓氏 + 现有角色轮廓）
 */
export function buildAntiHomogeneityCheck(existingActors = [], { maxItems = 12 } = {}) {
  const list = (Array.isArray(existingActors) ? existingActors : [])
    .filter((a) => a && typeof a === 'object' && String(a.name || '').trim())
    .slice(0, Math.max(1, Number(maxItems) || 12));

  const surnames = [];
  const seenSurname = new Set();
  const profiles = [];

  for (const a of list) {
    const name = String(a.name || '').trim();
    const firstChar = name.slice(0, 1);
    if (firstChar && !seenSurname.has(firstChar)) {
      seenSurname.add(firstChar);
      surnames.push(firstChar);
    }
    const role = String(a.identity || a.role || '').trim().slice(0, 24);
    const trait = String(a.trait || a.personality || a.mood || '').trim().slice(0, 24);
    profiles.push(`${name}${role ? `(${role})` : ''}${trait ? `·${trait}` : ''}`);
  }

  if (profiles.length === 0) {
    return { usedSurnames: [], profiles: [], promptBlock: '' };
  }

  const promptBlock = [
    '【防同质化对照】新登场配角请尽量避开以下已用姓氏与雷同职业/性格轮廓：',
    `- 已用姓氏：${surnames.join('、')}`,
    `- 现有角色轮廓：${profiles.join('；')}`,
  ].join('\n');

  return {
    usedSurnames: surnames,
    profiles,
    promptBlock,
  };
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * 无实际变量变动跳过 saveChat 守卫
 */
export function shouldSkipSaveChat(prevState, nextState) {
  const prevCanon = stableJson(prevState ?? null);
  const nextCanon = stableJson(nextState ?? null);
  const unchanged = prevCanon === nextCanon;
  return {
    skip: unchanged,
    changed: !unchanged,
  };
}

/**
 * OS 7.0 S4.1 · 声望变化传播范围常量（避免一次行为全县瞬间知晓）
 */
export const REPUTATION_PROPAGATION_SCOPES = Object.freeze([
  'private',
  'witnesses_only',
  'circle',
  'district',
  'county_wide',
]);

export const COUNTY_REPUTATION_LABELS = ERA_REPUTATION_LABELS.modern;

/**
 * OS 7.0 S4.1 · 带目击者与传播范围的声望变化记录
 * - 默认按目击者收口（有目击者默认 witnesses_only，无目击者默认 private）；
 * - 若请求 county_wide 但缺乏公开依据（publicBasis !== true），自动收窄为 circle，防止一次行为全县瞬间知晓。
 */
export function recordScopedReputationChange(
  current = {},
  {
    delta = {},
    actorName = '',
    summary = '',
    place = '',
    day = 1,
    floorId = null,
    witnesses = [],
    propagationScope = null,
    publicBasis = false,
    era = 'modern',
    factId = '',
  } = {},
) {
  const res = applyReputationDelta(current, delta);
  const cleanWitnesses = Array.from(
    new Set(
      (Array.isArray(witnesses) ? witnesses : [])
        .map((w) => String(w || '').replace(/\s+/g, ' ').trim().slice(0, 32))
        .filter(Boolean),
    ),
  );

  const requestedScope = REPUTATION_PROPAGATION_SCOPES.includes(propagationScope)
    ? propagationScope
    : cleanWitnesses.length > 0
      ? 'witnesses_only'
      : 'private';

  let effectiveScope = requestedScope;
  let clampedFrom = null;
  if (requestedScope === 'county_wide' && !publicBasis) {
    effectiveScope = cleanWitnesses.length > 0 ? 'circle' : 'witnesses_only';
    clampedFrom = 'county_wide';
  } else if (requestedScope === 'district' && !publicBasis && cleanWitnesses.length === 0) {
    effectiveScope = 'private';
    clampedFrom = 'district';
  }

  const resolvedDay = Math.max(1, Math.trunc(Number(day) || 1));
  const resolvedFactId =
    String(factId || '').trim() ||
    `fact_rep_d${resolvedDay}_${res.changes.map((c) => `${c.key}${c.delta >= 0 ? '+' : ''}${c.delta}`).join('_') || 'noop'}`;

  const labels = ERA_REPUTATION_LABELS[era] || ERA_REPUTATION_LABELS.modern;
  const changesWithLabels = res.changes.map((c) => ({
    ...c,
    label: labels[c.key] || c.key,
  }));

  const eventRecord = {
    factId: resolvedFactId,
    actorName: String(actorName || '').trim().slice(0, 32),
    summary: String(summary || '').replace(/\s+/g, ' ').trim().slice(0, 220),
    place: String(place || '').replace(/\s+/g, ' ').trim().slice(0, 48),
    day: resolvedDay,
    floorId: Number.isInteger(Number(floorId)) ? Number(floorId) : null,
    witnesses: cleanWitnesses,
    propagationScope: effectiveScope,
    requestedScope,
    clampedFrom,
    publicBasis: Boolean(publicBasis),
    tingfengAllowed: (effectiveScope === 'district' || effectiveScope === 'county_wide') && Boolean(publicBasis),
    changes: changesWithLabels,
    changed: res.changed,
  };

  return {
    ...res,
    changes: changesWithLabels,
    summaryText: formatReputationSummary(res.reputation, { era }),
    eventRecord,
  };
}
