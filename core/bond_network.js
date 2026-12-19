/**
 * 金河宇宙 OS · 通用人物关系、有向关系、筹码标签（Hook）与双人冲突雷达（v4.0 E2）
 *
 * 设计理念：
 * 1. 稳定编号：`cardId + 局内稳定人物编号(id)` 唯一定位，同名保留两人，改名保留旧编号，跨作品同名默认无关；
 * 2. 五态在场分离：`unmet / mentioned_only / phone_only / present / off_stage`，离场与电话联系绝不算在场；
 * 3. 有向关系：甲对乙不等于乙对甲，仅保留单卡声明的维度，隐藏未解锁关系不可展示且不可被搜索命中；
 * 4. 档案扩展与约定：目标、烦恼、班次、社会圈、资源引用与最近变化来源，重大人生选择仅输出候选交由卡侧裁决；
 * 5. 保留既有三轴（trust/affection/tension）、筹码标签（favor/hook/promise）、分阶段切片与双人冲突雷达兼容。
 */

import { sanitizeLoreText } from './protocol_v1.js';

export const PRESENCE_STATES = Object.freeze([
  'unmet',
  'mentioned_only',
  'phone_only',
  'present',
  'off_stage',
]);

export const COMMITMENT_STATUSES = Object.freeze([
  'candidate',
  'confirmed',
  'fulfilled',
  'postponed',
  'cancelled',
  'expired',
]);

const MAJOR_LIFE_GOAL_RE = /(离职|辞职|换工作|搬家|迁居|结婚|成婚|退场|离开本城|永久退出)/;

function clampAxis(n, fallback = 20) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(100, Math.round(v)));
}

/**
 * 统一解析人物在场五态：电话联系/远程联系/离场/仅提及/未见面均严格不算物理在场
 */
export function normalizePresenceState(raw = {}) {
  const explicit = String(raw?.presenceState || raw?.presence_state || '').trim();
  if (PRESENCE_STATES.includes(explicit)) {
    return explicit;
  }
  const mode = String(raw?.contactMode || raw?.contact_mode || raw?.channel || '').trim().toLowerCase();
  if (
    raw?.phoneOnly === true ||
    raw?.remoteOnly === true ||
    mode === 'phone' ||
    mode === 'call' ||
    mode === 'voice' ||
    mode === 'remote' ||
    mode === 'sms' ||
    mode === 'wechat'
  ) {
    return 'phone_only';
  }
  if (raw?.mentionedOnly === true) return 'mentioned_only';
  if (raw?.unmet === true) return 'unmet';
  if (raw?.present === true) return 'present';
  return 'off_stage';
}

export function isPhysicallyPresent(raw = {}) {
  return normalizePresenceState(raw) === 'present';
}

export function buildStableActorKey(cardId = '', actorId = '') {
  const cid = String(cardId || '').trim() || 'none';
  const aid = String(actorId || '').trim();
  return aid ? `${cid}::${aid}` : '';
}

export function computeBondStage({
  trust = 0,
  affection = 0,
  tension = 0,
  relationLabel = '',
  stageRules = null,
} = {}) {
  const label = String(relationLabel || '');
  if (Array.isArray(stageRules) && stageRules.length > 0) {
    const ordered = [...stageRules].sort((a, b) => (Number(b?.stage) || 0) - (Number(a?.stage) || 0));
    for (const rule of ordered) {
      if (!rule || typeof rule !== 'object') continue;
      const hitLabel =
        Array.isArray(rule.matchLabels) &&
        rule.matchLabels.some((kw) => kw && label.includes(String(kw)));
      const hitAxis =
        (rule.minTrust === undefined || trust >= Number(rule.minTrust)) &&
        (rule.minAffection === undefined || affection >= Number(rule.minAffection)) &&
        (rule.minTension === undefined || tension >= Number(rule.minTension)) &&
        (rule.minTrust !== undefined || rule.minAffection !== undefined || rule.minTension !== undefined);
      if (hitLabel || hitAxis) {
        return {
          stage: Math.max(1, Math.round(Number(rule.stage) || 1)),
          name: sanitizeLoreText(rule.name || `阶段 ${rule.stage || 1}`, 24),
        };
      }
    }
  }
  if (affection >= 80 && trust >= 70) {
    return { stage: 4, name: '深度绑定' };
  }
  if (affection >= 55 || tension >= 60) {
    return { stage: 3, name: '高度亲近 / 临界张力' };
  }
  if (affection >= 28 || trust >= 45 || tension >= 30) {
    return { stage: 2, name: '互探筹码 / 利益交缠' };
  }
  return { stage: 1, name: '初识戒备 / 各怀考量' };
}

function normalizeGoals(rawGoals) {
  if (!Array.isArray(rawGoals)) return [];
  return rawGoals
    .slice(0, 8)
    .map((g, idx) => {
      const text = sanitizeLoreText(typeof g === 'string' ? g : g?.summary || g?.title || '', 80);
      if (!text) return null;
      const isMajor = Boolean(g?.isMajorLifeChoice) || MAJOR_LIFE_GOAL_RE.test(text);
      const confirmed = g?.confirmedByCard === true;
      return {
        id: String(g?.id || `goal_${idx + 1}`),
        summary: text,
        isMajorLifeChoice: isMajor,
        authority: isMajor && !confirmed ? 'candidate' : g?.authority === 'candidate' ? 'candidate' : 'confirmed',
        requiresCardConfirmation: isMajor && !confirmed,
        source: sanitizeLoreText(g?.source || '', 60),
      };
    })
    .filter(Boolean);
}

export function normalizeBondRecord(raw = {}) {
  const id = String(raw.id || raw.actorId || '').trim().slice(0, 48);
  const cardId = String(raw.cardId || '');
  const name = sanitizeLoreText(raw.name || id || '未名人物', 24);
  const trust = clampAxis(raw.trust, 20);
  const affection = clampAxis(raw.affection, 10);
  const tension = clampAxis(raw.tension, 10);
  const relationLabel = sanitizeLoreText(raw.relationLabel || '相识', 20);
  const presenceState = normalizePresenceState(raw);
  const present = presenceState === 'present';

  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.map((a) => sanitizeLoreText(a, 24)).filter((a) => a && a !== name).slice(0, 6)
    : [];

  const hooks = Array.isArray(raw.hooks)
    ? raw.hooks
        .slice(0, 8)
        .map((h) => ({
          id: String(h?.id || `hk_${Math.random().toString(36).slice(2, 7)}`),
          kind: ['favor', 'hook', 'promise'].includes(h?.kind) ? h.kind : 'favor',
          holder: h?.holder === 'npc' ? 'npc' : 'player', // 谁握着谁的筹码
          summary: sanitizeLoreText(h?.summary || '', 60),
          active: h?.active !== false,
        }))
        .filter((h) => h.summary)
    : [];

  const rivalTags = Array.isArray(raw.rivalTags)
    ? raw.rivalTags.map((t) => sanitizeLoreText(t, 24)).filter(Boolean).slice(0, 6)
    : [];

  const worries = Array.isArray(raw.worries)
    ? raw.worries.map((w) => sanitizeLoreText(w, 60)).filter(Boolean).slice(0, 6)
    : [];

  const circles = Array.isArray(raw.circles)
    ? raw.circles.map((c) => sanitizeLoreText(c, 32)).filter(Boolean).slice(0, 6)
    : [];

  const resourceRefs = Array.isArray(raw.resourceRefs)
    ? raw.resourceRefs.map((r) => String(r || '').trim().slice(0, 64)).filter(Boolean).slice(0, 8)
    : [];

  const recentChanges = Array.isArray(raw.recentChanges)
    ? raw.recentChanges
        .slice(0, 6)
        .map((c) => ({
          summary: sanitizeLoreText(c?.summary || '', 80),
          source: sanitizeLoreText(c?.source || '', 60),
          isInferred: Boolean(c?.isInferred),
        }))
        .filter((c) => c.summary)
    : [];

  const stageInfo = computeBondStage({
    trust,
    affection,
    tension,
    relationLabel,
    stageRules: raw.stageRules,
  });

  return {
    id,
    actorKey: buildStableActorKey(cardId, id),
    name,
    aliases,
    cardId,
    chatKey: String(raw.chatKey || 'standalone'),
    relationLabel,
    trust,
    affection,
    tension,
    stage: stageInfo.stage,
    stageName: stageInfo.name,
    presenceState,
    present,
    hidden: Boolean(raw.hidden),
    unlocked: raw.hidden ? Boolean(raw.unlocked) : true,
    goals: normalizeGoals(raw.goals),
    worries,
    shift: raw.shift ? sanitizeLoreText(raw.shift, 40) : '',
    circles,
    resourceRefs,
    recentChanges,
    hooks,
    rivalTags, // 由调用卡自定义，如资源席位、职权或关键份额
    stageCues: raw.stageCues && typeof raw.stageCues === 'object' ? raw.stageCues : {},
    updatedAt: Date.now(),
  };
}

/**
 * E2 有向关系规范化：甲对乙 ≠ 乙对甲；仅保留单卡声明的维度；隐藏未解锁边受门禁保护
 */
export function normalizeDirectedRelation(raw = {}) {
  const fromId = String(raw.fromId || '').trim().slice(0, 64);
  const toId = String(raw.toId || '').trim().slice(0, 64);
  if (!fromId || !toId || fromId === toId) {
    return { ok: false, error: { code: 'BAD_RELATION', message: '有向关系必须包含不同的 fromId 与 toId' } };
  }
  const cardId = String(raw.cardId || '');
  const chatKey = String(raw.chatKey || 'standalone');
  const branchKey = String(raw.branchKey || 'b.main');
  const declared = Array.isArray(raw.declaredDimensions) && raw.declaredDimensions.length > 0
    ? new Set(raw.declaredDimensions.map((d) => String(d).trim()).filter(Boolean))
    : null;

  const rawDims = raw.dimensions && typeof raw.dimensions === 'object' ? raw.dimensions : {};
  const dimensions = {};
  for (const [k, v] of Object.entries(rawDims)) {
    if (declared && !declared.has(k)) continue;
    dimensions[k] = clampAxis(v, 0);
  }

  const hidden = Boolean(raw.hidden);
  const unlocked = hidden ? Boolean(raw.unlocked) : true;
  return {
    ok: true,
    relation: {
      id: `${fromId}->${toId}`,
      cardId,
      chatKey,
      branchKey,
      fromId,
      toId,
      directed: true,
      label: sanitizeLoreText(raw.label || '相识', 32),
      dimensions,
      hidden,
      unlocked,
      unlockCondition: sanitizeLoreText(raw.unlockCondition || '', 60),
      source: sanitizeLoreText(raw.source || '', 80),
      note: sanitizeLoreText(raw.note || '', 120),
      updatedAt: Date.now(),
    },
  };
}

/**
 * 查询与搜索有向关系：隐藏且未解锁的关系严禁出现在列表或关键词搜索结果中
 */
export function queryDirectedRelations(
  relations = [],
  { fromId = null, toId = null, includeHidden = false, query = '' } = {},
) {
  const q = String(query || '').trim().toLowerCase();
  return (Array.isArray(relations) ? relations : []).filter((r) => {
    if (!r || typeof r !== 'object') return false;
    if (!includeHidden && r.hidden && !r.unlocked) return false;
    if (fromId && r.fromId !== fromId) return false;
    if (toId && r.toId !== toId) return false;
    if (q) {
      const hay = [r.fromId, r.toId, r.label, r.note, r.source, ...Object.keys(r.dimensions || {})]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * 人物约定状态流转：候选可忽略，确认后支持履行、延期、取消、过期
 */
export function transitionCommitmentStatus(commitment = {}, nextStatus = '', { reason = '' } = {}) {
  if (!COMMITMENT_STATUSES.includes(nextStatus)) {
    return { ok: false, error: { code: 'BAD_STATUS', message: `不支持的约定状态：${nextStatus}` } };
  }
  return {
    ok: true,
    commitment: {
      ...commitment,
      status: nextStatus,
      statusReason: sanitizeLoreText(reason || '', 80),
      updatedAt: Date.now(),
    },
  };
}

/**
 * 分阶段切片：仅输出物理在场人物当前所处单阶段的行为线索与有效筹码（极省 Token）
 * 严格排除离场(off_stage)、仅电话联系(phone_only)、未见面(unmet)与隐藏未解锁人物
 */
export function buildOnionBondSlice(bonds = [], presentIds = []) {
  const visible = (Array.isArray(bonds) ? bonds : []).filter((b) => !(b?.hidden && !b?.unlocked));
  const presentSet = new Set((presentIds || []).map(String));
  let targets;
  if (presentSet.size > 0) {
    const byId = visible.filter((b) => presentSet.has(b.id) && isPhysicallyPresent(b));
    targets = byId.length > 0
      ? byId
      : visible.filter((b) => (presentSet.has(b.id) || presentSet.has(b.name)) && isPhysicallyPresent(b));
  } else {
    targets = visible.filter((b) => isPhysicallyPresent(b));
  }

  return targets.slice(0, 4).map((b) => {
    const cue = sanitizeLoreText(
      b.stageCues?.[String(b.stage)] || `当前处于「${b.stageName}」，按实际筹码、立场与分寸互动，避免突兀越阶。`,
      70,
    );
    const activeHooks = (b.hooks || [])
      .filter((h) => h.active)
      .slice(0, 2)
      .map((h) => {
        const tag = h.kind === 'hook' ? '把柄' : h.kind === 'promise' ? '旧约' : '人情';
        const dir = h.holder === 'player' ? '我方握其' : '对方握我方';
        return `${dir}${tag}「${h.summary}」`;
      });

    return {
      id: b.id,
      name: b.name,
      stage: b.stage,
      stageName: b.stageName,
      line: `${b.name}（${b.relationLabel}·${b.stageName}｜信${b.trust}/情${b.affection}/张${b.tension}）：${cue}${
        activeHooks.length ? `；筹码：${activeHooks.join('、')}` : ''
      }`,
    };
  });
}

/**
 * 双人修罗场张力雷达：识别存在共同争夺目标或高情意同场的角色对（仅物理在场才算同场）
 */
export function detectShurabaSparks(bonds = []) {
  const visible = (Array.isArray(bonds) ? bonds : []).filter((b) => !(b?.hidden && !b?.unlocked));
  const sparks = [];
  for (let i = 0; i < visible.length; i += 1) {
    for (let j = i + 1; j < visible.length; j += 1) {
      const a = visible[i];
      const b = visible[j];
      const sharedTags = (a.rivalTags || []).filter((t) => (b.rivalTags || []).includes(t));
      const bothPresent = isPhysicallyPresent(a) && isPhysicallyPresent(b);
      const bothHighFeel = a.affection >= 45 && b.affection >= 45;

      if (sharedTags.length === 0 && !(bothPresent && bothHighFeel)) continue;

      let heat = sharedTags.length * 30 + (bothPresent ? 35 : 0) + (bothHighFeel ? 25 : 0);
      heat = Math.min(100, heat);
      const level = heat >= 75 ? '一触即发' : heat >= 45 ? '暗流较劲' : '暗生摩擦';
      const triggerText = sharedTags.length
        ? `共争「${sharedTags.join('、')}」`
        : '高关联双人同场试探';

      sparks.push({
        pairId: `${a.id}::${b.id}`,
        aName: a.name,
        bName: b.name,
        bothPresent,
        sharedTags,
        heat,
        level,
        summary: `${a.name} × ${b.name}（${level} · ${heat}）：${triggerText}`,
      });
    }
  }
  return sparks.sort((x, y) => y.heat - x.heat).slice(0, 5);
}
