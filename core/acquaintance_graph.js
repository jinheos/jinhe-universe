/**
 * 金河宇宙 OS 6.3 · 熟人社会关系网与认知隔离 / 传闻传播引擎（纯 ESM，零 DOM 依赖）
 *
 * 职责：
 * 1. 维护双向/单向人际边（亲戚/同学/闺蜜/前任/同事/老乡/生意伙伴/宗亲/同盟）；
 * 2. 严格认知隔离：任何人物得知某事件必须携带 source 来源凭证，杜绝上帝视角穿帮；
 * 3. 确定性传闻传播队列：目击 → 群聊/茶馆 → 贴吧/坊间 → 熟人试探，支持可控失真与夸大。
 */

export const RELATION_KINDS = Object.freeze([
  'relative',
  'classmate',
  'bestie',
  'ex',
  'colleague',
  'hometown',
  'business',
  'clan',
  'faction',
]);

export const KNOWLEDGE_SOURCES = Object.freeze([
  'witnessed',
  'told_by',
  'group_chat',
  'forum',
  'radio',
  'gossip',
]);

export const RUMOR_STAGES = Object.freeze([
  'witnessed',
  'group_chat',
  'forum',
  'acquaintance_probe',
]);

function cleanStr(val, max = 120) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * 创建空白熟人社会关系图与认知账本
 */
export function createAcquaintanceGraph() {
  return {
    edges: [],
    knowledge: {}, // actorName -> { [eventId]: { eventId, summary, source, fromActor, stage, distorted, floorId, ts } }
  };
}

/**
 * 添加或更新人际边（支持双向 symmetric 或单向 directed）
 */
export function upsertAcquaintanceEdge(
  graph,
  { from, to, kind = 'hometown', label = '', strength = 50, bidirectional = true } = {},
) {
  const g = graph && typeof graph === 'object'
    ? {
        edges: Array.isArray(graph.edges) ? graph.edges.map((e) => ({ ...e })) : [],
        knowledge: graph.knowledge && typeof graph.knowledge === 'object' ? JSON.parse(JSON.stringify(graph.knowledge)) : {},
      }
    : createAcquaintanceGraph();
  const a = cleanStr(from, 32);
  const b = cleanStr(to, 32);
  if (!a || !b || a === b) return g;
  const relKind = RELATION_KINDS.includes(kind) ? kind : 'hometown';
  const relStrength = Math.max(0, Math.min(100, Math.round(Number(strength) || 50)));
  const relLabel = cleanStr(label || relKind, 32);

  const upsertOne = (src, dst) => {
    const idx = g.edges.findIndex((e) => e.from === src && e.to === dst && e.kind === relKind);
    const nextEdge = { from: src, to: dst, kind: relKind, label: relLabel, strength: relStrength };
    if (idx >= 0) g.edges[idx] = nextEdge;
    else g.edges.push(nextEdge);
  };

  upsertOne(a, b);
  if (bidirectional) upsertOne(b, a);
  return g;
}

/**
 * 查询某人物的熟人圈（按亲密度降序）
 */
export function queryAcquaintances(graph, actorName, { minStrength = 0, kinds = null } = {}) {
  const target = cleanStr(actorName, 32);
  if (!target || !graph || !Array.isArray(graph.edges)) return [];
  const kindSet = Array.isArray(kinds) && kinds.length > 0 ? new Set(kinds) : null;
  return graph.edges
    .filter((e) => e && e.from === target && e.strength >= minStrength && (!kindSet || kindSet.has(e.kind)))
    .sort((a, b) => b.strength - a.strength || a.to.localeCompare(b.to, 'zh-Hans-CN'));
}

/**
 * 登记某人物对某事件的认知（必须提供有效 source 来源凭证）
 */
export function recordActorKnowledge(
  graph,
  { actorName, eventId, summary = '', source = '', fromActor = null, stage = 'witnessed', distorted = false, floorId = null } = {},
) {
  const actor = cleanStr(actorName, 32);
  const eid = cleanStr(eventId, 64);
  const src = cleanStr(source, 24);
  if (!actor || !eid || !KNOWLEDGE_SOURCES.includes(src)) {
    return { ok: false, code: 'MISSING_KNOWLEDGE_SOURCE', message: '人物知情登记必须携带合法的 source 来源凭证' };
  }
  const next = {
    edges: Array.isArray(graph?.edges) ? graph.edges.map((e) => ({ ...e })) : [],
    knowledge: graph?.knowledge && typeof graph.knowledge === 'object' ? JSON.parse(JSON.stringify(graph.knowledge)) : {},
  };
  if (!next.knowledge[actor]) next.knowledge[actor] = {};
  next.knowledge[actor][eid] = {
    eventId: eid,
    summary: cleanStr(summary, 180),
    source: src,
    fromActor: fromActor ? cleanStr(fromActor, 32) : null,
    stage: RUMOR_STAGES.includes(stage) ? stage : 'witnessed',
    distorted: Boolean(distorted),
    floorId: Number.isInteger(Number(floorId)) ? Number(floorId) : null,
  };
  return { ok: true, graph: next, record: next.knowledge[actor][eid] };
}

/**
 * 校验某人物是否合法知晓某事件（防上帝视角穿帮）
 */
export function canActorKnowEvent(graph, actorName, eventId) {
  const actor = cleanStr(actorName, 32);
  const eid = cleanStr(eventId, 64);
  const rec = graph?.knowledge?.[actor]?.[eid] || null;
  if (!rec || !KNOWLEDGE_SOURCES.includes(rec.source)) {
    return { allowed: false, record: null, reason: 'NO_VALID_SOURCE' };
  }
  return { allowed: true, record: { ...rec }, reason: 'VERIFIED_SOURCE' };
}

function deterministicHash01(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * 确定性传闻传播：沿熟人边从初始目击者向外扩散（带阶段推进与可控失真）
 */
export function propagateRumorStep(
  graph,
  {
    eventId,
    originActor,
    summary = '',
    distortedSummary = '',
    minStrength = 40,
    maxRecipients = 6,
    distortionRate = 0.25,
    floorId = null,
    seed = 1,
  } = {},
) {
  const eid = cleanStr(eventId, 64);
  const origin = cleanStr(originActor, 32);
  if (!eid || !origin) {
    return { ok: false, code: 'BAD_RUMOR_PARAMS', propagated: [], graph };
  }

  let working = graph;
  // 若发起者尚未登记目击凭证，自动补齐 witnessed 起点
  if (!canActorKnowEvent(working, origin, eid).allowed) {
    const reg = recordActorKnowledge(working, {
      actorName: origin,
      eventId: eid,
      summary,
      source: 'witnessed',
      stage: 'witnessed',
      distorted: false,
      floorId,
    });
    if (reg.ok) working = reg.graph;
  }

  const neighbors = queryAcquaintances(working, origin, { minStrength }).slice(0, Math.max(1, Number(maxRecipients) || 6));
  const propagated = [];

  for (const edge of neighbors) {
    if (canActorKnowEvent(working, edge.to, eid).allowed) continue;
    const roll = deterministicHash01(`${seed}|${eid}|${origin}|${edge.to}`);
    const isDistorted = roll < Math.max(0, Math.min(1, Number(distortionRate) || 0));
    const nextSummary = isDistorted
      ? cleanStr(distortedSummary || `${summary}（传言中细节略有夸大）`, 180)
      : cleanStr(summary, 180);
    const stage = edge.strength >= 70 ? 'group_chat' : 'acquaintance_probe';
    const source = edge.strength >= 70 ? 'group_chat' : 'told_by';
    const reg = recordActorKnowledge(working, {
      actorName: edge.to,
      eventId: eid,
      summary: nextSummary,
      source,
      fromActor: origin,
      stage,
      distorted: isDistorted,
      floorId,
    });
    if (reg.ok) {
      working = reg.graph;
      propagated.push({
        to: edge.to,
        from: origin,
        source,
        stage,
        distorted: isDistorted,
        summary: nextSummary,
      });
    }
  }

  return {
    ok: true,
    graph: working,
    propagated,
    count: propagated.length,
  };
}
