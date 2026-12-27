/**
 * 金河宇宙 OS 6.3 · 人物自主人生线引擎（纯 ESM，零 DOM 依赖）
 *
 * 职责：
 * 1. 为角色定义时间轴节点（条件 + 天数触发 + 玩家介入分支 + 无玩家自主演化结果）；
 * 2. 0 Token 确定性推进：随游戏内天数与世界状态自动结算人生节点；
 * 3. 近景节流输出：每轮最多向提示词输出 4 位角色的当轮生效变化，绝不膨胀上下文；
 * 4. 严格接入 luanhong_gate 0 阶段防剧透总闸。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const ARC_STATUSES = Object.freeze(['pending', 'active', 'intervened', 'resolved', 'expired']);

function cleanStr(val, max = 160) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * 标准化单个人生线节点
 */
export function normalizeLifeArcNode(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanStr(raw.id || '', 64);
  const actorName = cleanStr(raw.actorName || raw.actor || '', 32);
  if (!id || !actorName) return null;
  const triggerDay = Math.max(1, Math.trunc(Number(raw.triggerDay) || 1));
  const expireDay = Number.isFinite(Number(raw.expireDay))
    ? Math.max(triggerDay, Math.trunc(Number(raw.expireDay)))
    : null;
  const priority = Number.isFinite(Number(raw.priority)) ? Math.trunc(Number(raw.priority)) : 50;
  const status = ARC_STATUSES.includes(raw.status) ? raw.status : 'pending';

  return {
    id,
    actorName,
    title: cleanStr(raw.title || '人生节点', 48),
    triggerDay,
    expireDay,
    priority,
    conditions: raw.conditions && typeof raw.conditions === 'object' ? { ...raw.conditions } : {},
    playerIntervention: cleanStr(raw.playerIntervention || '', 180),
    autonomousOutcome: cleanStr(raw.autonomousOutcome || '', 180),
    activeSummary: cleanStr(raw.activeSummary || '', 180),
    resolvedOutcome: cleanStr(raw.resolvedOutcome || '', 180),
    status,
    triggeredAtDay: Number.isFinite(Number(raw.triggeredAtDay)) ? Math.trunc(Number(raw.triggeredAtDay)) : null,
    resolvedAtDay: Number.isFinite(Number(raw.resolvedAtDay)) ? Math.trunc(Number(raw.resolvedAtDay)) : null,
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => cleanStr(t, 20)).filter(Boolean).slice(0, 6)
      : [],
  };
}

/**
 * 评估节点前置条件是否满足（确定性纯函数）
 */
export function evaluateArcConditions(conditions = {}, worldState = {}) {
  if (!conditions || typeof conditions !== 'object') return true;
  const ws = worldState && typeof worldState === 'object' ? worldState : {};

  if (conditions.minFavor !== undefined) {
    const actorFavor = Number(ws.actorFavor ?? ws.favor ?? NaN);
    if (!Number.isFinite(actorFavor) || actorFavor < Number(conditions.minFavor)) return false;
  }
  if (conditions.maxFavor !== undefined) {
    const actorFavor = Number(ws.actorFavor ?? ws.favor ?? NaN);
    if (!Number.isFinite(actorFavor) || actorFavor > Number(conditions.maxFavor)) return false;
  }
  if (Array.isArray(conditions.requiredFlags) && conditions.requiredFlags.length > 0) {
    const flags = ws.flags && typeof ws.flags === 'object' ? ws.flags : {};
    for (const f of conditions.requiredFlags) {
      if (!flags[f]) return false;
    }
  }
  if (Array.isArray(conditions.forbiddenFlags) && conditions.forbiddenFlags.length > 0) {
    const flags = ws.flags && typeof ws.flags === 'object' ? ws.flags : {};
    for (const f of conditions.forbiddenFlags) {
      if (flags[f]) return false;
    }
  }
  return true;
}

/**
 * 0 Token 确定性推进人生线：
 * - 到达 triggerDay 且满足条件 → 进入 active；
 * - 若玩家介入（intervenedMap[id]）→ 结算为 intervened 并写入玩家介入分支；
 * - 若超过 expireDay 仍未介入 → 自动结算为 resolved（走无玩家自主演化结果 autonomousOutcome）。
 */
export function advanceLifeArcs(
  rawArcs = [],
  { currentDay = 1, worldState = {}, intervenedMap = {} } = {},
) {
  const day = Math.max(1, Math.trunc(Number(currentDay) || 1));
  const list = (Array.isArray(rawArcs) ? rawArcs : []).map(normalizeLifeArcNode).filter(Boolean);
  const nextArcs = [];
  const changed = [];

  for (const arc of list) {
    const cur = { ...arc };
    if (cur.status === 'resolved' || cur.status === 'intervened' || cur.status === 'expired') {
      nextArcs.push(cur);
      continue;
    }

    const actorState =
      worldState?.actors?.[cur.actorName] && typeof worldState.actors[cur.actorName] === 'object'
        ? { ...worldState, ...worldState.actors[cur.actorName] }
        : worldState;

    const intervention = intervenedMap?.[cur.id];
    if (intervention) {
      cur.status = 'intervened';
      cur.resolvedAtDay = day;
      cur.resolvedOutcome =
        typeof intervention === 'string' && intervention.trim()
          ? cleanStr(intervention, 180)
          : cur.playerIntervention || cur.activeSummary || cur.title;
      nextArcs.push(cur);
      changed.push({ id: cur.id, actorName: cur.actorName, transition: 'intervened', outcome: cur.resolvedOutcome });
      continue;
    }

    if (cur.status === 'pending' && day >= cur.triggerDay && evaluateArcConditions(cur.conditions, actorState)) {
      cur.status = 'active';
      cur.triggeredAtDay = day;
      changed.push({ id: cur.id, actorName: cur.actorName, transition: 'activated', outcome: cur.activeSummary || cur.title });
    }

    if (cur.status === 'active' && cur.expireDay !== null && day > cur.expireDay) {
      cur.status = 'resolved';
      cur.resolvedAtDay = day;
      cur.resolvedOutcome = cur.autonomousOutcome || `${cur.actorName}按既定轨迹完成了「${cur.title}」`;
      changed.push({ id: cur.id, actorName: cur.actorName, transition: 'autonomous_resolved', outcome: cur.resolvedOutcome });
    }

    nextArcs.push(cur);
  }

  return {
    day,
    arcs: nextArcs,
    changed,
    hasChanges: changed.length > 0,
  };
}

/**
 * 构建近景人生线提示词切片（最多 4 位角色，接入乱红 0 阶段防剧透）
 */
export function buildLifeArcPromptSlice(
  rawArcs = [],
  {
    currentDay = 1,
    maxActors = 4,
    cardId = null,
    campusStage = 0,
    luanhongUnlocked = false,
  } = {},
) {
  const day = Math.max(1, Math.trunc(Number(currentDay) || 1));
  const limit = Math.max(1, Math.min(4, Number(maxActors) || 4));
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  const scrub = (text) => scrubLuanhongLeak(String(text || ''), visibility);

  const list = (Array.isArray(rawArcs) ? rawArcs : []).map(normalizeLifeArcNode).filter(Boolean);
  const candidates = list
    .filter((a) => {
      if (a.status === 'active') return true;
      if ((a.status === 'resolved' || a.status === 'intervened') && a.resolvedAtDay === day) return true;
      return false;
    })
    .sort((a, b) => b.priority - a.priority || a.triggerDay - b.triggerDay);

  const picked = [];
  const seenActors = new Set();
  for (const item of candidates) {
    if (seenActors.has(item.actorName)) continue;
    seenActors.add(item.actorName);
    picked.push({
      id: item.id,
      actorName: scrub(item.actorName),
      title: scrub(item.title),
      status: item.status,
      summary: scrub(
        item.status === 'active'
          ? item.activeSummary || item.title
          : item.resolvedOutcome || item.autonomousOutcome || item.title,
      ),
    });
    if (picked.length >= limit) break;
  }

  if (picked.length === 0) {
    return { items: [], promptBlock: '', actorCount: 0 };
  }

  const lines = picked.map((p) => {
    const tag = p.status === 'active' ? '进行中' : p.status === 'intervened' ? '玩家已介入' : '自主演化落地';
    return `- ${p.actorName}【${p.title} · ${tag}】：${p.summary}`;
  });

  return {
    items: picked,
    actorCount: picked.length,
    promptBlock: [`【人物自主人生线 · 第${day}天近景变化】`, ...lines].join('\n'),
  };
}
