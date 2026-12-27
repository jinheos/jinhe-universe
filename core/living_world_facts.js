/**
 * 金河宇宙 OS 7.0 S4.1 · 活态世界统一事实层与人物生活协同引擎（纯 ESM，零 DOM 依赖，按需懒加载）
 *
 * 职责：
 * 1. 打通 world_governance、life_arc_engine、acquaintance_graph、tingfeng_engine 与 memory_vault；
 * 2. 县城七维声望（义气、体面、靠谱、财力、风流、人脉、口碑）变化强制记录目击者与传播范围，
 *    绝不出现「一次行为全县瞬间知晓」；
 * 3. 单一事实多端投影：动态、朋友圈、同城、通话纪要、手账（memory_vault）严格引用同一 factId 与 canonicalHash，
 *    且按传播范围与隐私等级隔离，私密/仅目击者事实绝不泄漏到同城或公共听风；
 * 4. 性能与节流：近景重要人物最多 4 人进入模型提示词，后台普通人物按日分批推进（千人不阻塞主线程）；
 * 5. 全链路接入 luanhong_gate（大学 0 阶段防剧透）。
 */

import {
  REPUTATION_PROPAGATION_SCOPES,
  recordScopedReputationChange,
} from './world_governance.js';
import { advanceLifeArcs, buildLifeArcPromptSlice } from './life_arc_engine.js';
import {
  createAcquaintanceGraph,
  propagateRumorStep,
  recordActorKnowledge,
} from './acquaintance_graph.js';
import {
  createTingfengEngine,
  isPubliclyPropagatableFact,
} from './tingfeng_engine.js';
import {
  createEmptyVault,
  normalizeVault,
  upsertVaultRow,
} from './memory_vault.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const FACT_KINDS = Object.freeze([
  'life_arc',
  'reputation',
  'call_memo',
  'story_event',
]);

export const FACT_SURFACES = Object.freeze([
  'feed',
  'moments',
  'localSquare',
  'callMemos',
  'journal',
]);

export const MAX_FOREGROUND_ACTORS = 4;

function cleanStr(val, max = 220) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function stableHash(str) {
  const s = String(str || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fh_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function makeScrubber({ cardId = null, campusStage = 0, luanhongUnlocked = false } = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  return {
    visibility,
    scrub: (text) => scrubLuanhongLeak(String(text || ''), visibility),
  };
}

/**
 * 创建空白统一事实库
 */
export function createLivingFactHub() {
  return {
    factsById: {},
    order: [],
    reputationHistory: [],
    backgroundCursor: { day: 0, nextIndex: 0, completedDays: [] },
  };
}

export function normalizeLivingFactHub(raw) {
  if (!raw || typeof raw !== 'object') return createLivingFactHub();
  const factsById = {};
  if (raw.factsById && typeof raw.factsById === 'object') {
    for (const [k, v] of Object.entries(raw.factsById)) {
      if (v && typeof v === 'object' && v.factId) {
        factsById[k] = {
          ...v,
          witnesses: Array.isArray(v.witnesses) ? [...v.witnesses] : [],
          tags: Array.isArray(v.tags) ? [...v.tags] : [],
          reputationChanges: Array.isArray(v.reputationChanges) ? v.reputationChanges.map((c) => ({ ...c })) : [],
        };
      }
    }
  }
  const order = Array.isArray(raw.order)
    ? raw.order.filter((id) => Boolean(factsById[id]))
    : Object.keys(factsById);
  return {
    factsById,
    order,
    reputationHistory: Array.isArray(raw.reputationHistory)
      ? raw.reputationHistory.map((x) => ({ ...x }))
      : [],
    backgroundCursor:
      raw.backgroundCursor && typeof raw.backgroundCursor === 'object'
        ? {
            day: Number(raw.backgroundCursor.day) || 0,
            nextIndex: Math.max(0, Math.trunc(Number(raw.backgroundCursor.nextIndex) || 0)),
            completedDays: Array.isArray(raw.backgroundCursor.completedDays)
              ? [...raw.backgroundCursor.completedDays]
              : [],
          }
        : { day: 0, nextIndex: 0, completedDays: [] },
  };
}

/**
 * 向统一事实库发布一条规范事实（单源写入，幂等去重，自动经 luanhong_gate 脱敏）
 */
export function publishCanonicalFact(
  rawHub,
  {
    factId = '',
    kind = 'story_event',
    actorName = '',
    title = '',
    summary = '',
    place = '',
    day = 1,
    floorId = null,
    witnesses = [],
    propagationScope = 'witnesses_only',
    publicBasis = false,
    reputationChanges = [],
    tags = [],
    callParticipants = [],
    cardId = null,
    campusStage = 0,
    luanhongUnlocked = false,
  } = {},
) {
  const hub = normalizeLivingFactHub(rawHub);
  const { scrub } = makeScrubber({ cardId, campusStage, luanhongUnlocked });

  const resolvedKind = FACT_KINDS.includes(kind) ? kind : 'story_event';
  const resolvedDay = Math.max(1, Math.trunc(Number(day) || 1));
  const cleanActor = scrub(cleanStr(actorName, 32));
  const cleanTitle = scrub(cleanStr(title || summary.slice(0, 24) || '生活记事', 48));
  const cleanSummary = scrub(cleanStr(summary, 240));
  const cleanPlace = scrub(cleanStr(place, 48));
  if (!cleanSummary && !cleanTitle) {
    return { ok: false, code: 'EMPTY_FACT', hub, fact: null };
  }

  const cleanWitnesses = Array.from(
    new Set(
      (Array.isArray(witnesses) ? witnesses : [])
        .map((w) => scrub(cleanStr(w, 32)))
        .filter(Boolean),
    ),
  );
  const cleanCallParticipants = Array.from(
    new Set(
      (Array.isArray(callParticipants) ? callParticipants : [])
        .map((p) => scrub(cleanStr(p, 32)))
        .filter(Boolean),
    ),
  );

  let scope = REPUTATION_PROPAGATION_SCOPES.includes(propagationScope)
    ? propagationScope
    : cleanWitnesses.length > 0
      ? 'witnesses_only'
      : 'private';
  if (scope === 'county_wide' && !publicBasis) {
    scope = cleanWitnesses.length > 0 ? 'circle' : 'witnesses_only';
  }

  const resolvedId =
    cleanStr(factId, 64) ||
    `fact_${resolvedKind}_d${resolvedDay}_${stableHash(`${cleanActor}|${cleanTitle}|${cleanSummary}|${cleanPlace}`)}`;

  const canonicalHash = stableHash(
    `${resolvedId}|${resolvedKind}|${cleanActor}|${cleanSummary}|${cleanPlace}|${resolvedDay}|${scope}`,
  );

  const fact = {
    factId: resolvedId,
    canonicalHash,
    kind: resolvedKind,
    actorName: cleanActor,
    title: cleanTitle,
    summary: cleanSummary,
    place: cleanPlace,
    day: resolvedDay,
    floorId: Number.isInteger(Number(floorId)) ? Number(floorId) : null,
    witnesses: cleanWitnesses,
    callParticipants: cleanCallParticipants,
    propagationScope: scope,
    publicBasis: Boolean(publicBasis),
    isPrivate: scope === 'private',
    reputationChanges: Array.isArray(reputationChanges)
      ? reputationChanges.map((c) => ({ ...c }))
      : [],
    tags: Array.isArray(tags)
      ? tags.map((t) => scrub(cleanStr(t, 20))).filter(Boolean).slice(0, 6)
      : [],
  };

  hub.factsById[resolvedId] = fact;
  hub.order = [resolvedId, ...hub.order.filter((id) => id !== resolvedId)].slice(0, 200);

  return { ok: true, hub, fact };
}

/**
 * 将单条规范事实投影到五端（动态、朋友圈、同城、通话纪要、手账）
 * 所有端严格携带相同 factId 与 canonicalHash；严格按传播范围与隐私隔离。
 */
export function projectFactToSurfaces(fact) {
  if (!fact || !fact.factId) {
    return {
      feed: null,
      moments: null,
      localSquare: null,
      callMemo: null,
      journal: null,
    };
  }

  const baseRef = {
    factId: fact.factId,
    canonicalHash: fact.canonicalHash,
    actorName: fact.actorName,
    place: fact.place,
    day: fact.day,
    floorId: fact.floorId,
    propagationScope: fact.propagationScope,
    witnesses: [...(fact.witnesses || [])],
  };

  const scope = fact.propagationScope;
  const allowCircle = scope === 'circle' || scope === 'district' || scope === 'county_wide';
  const allowPublicLocal = (scope === 'district' || scope === 'county_wide') && Boolean(fact.publicBasis);
  const isCall = fact.kind === 'call_memo';

  const feed =
    allowCircle && !isCall
      ? {
          ...baseRef,
          surface: 'feed',
          title: fact.title,
          text: fact.summary,
          visibleTo: allowPublicLocal ? 'public' : 'circle',
          tags: [...(fact.tags || [])],
        }
      : null;

  const moments =
    allowCircle && !isCall
      ? {
          ...baseRef,
          surface: 'moments',
          author: fact.actorName,
          title: fact.title,
          text: fact.summary,
          timeText: `第 ${fact.day} 天`,
          visibleTo: allowPublicLocal ? 'friends_and_public' : 'acquaintances_only',
          tags: [...(fact.tags || [])],
        }
      : null;

  const localSquare =
    allowPublicLocal && !isCall
      ? {
          ...baseRef,
          surface: 'localSquare',
          title: fact.title,
          text: fact.summary,
          district: fact.place || '金河县城',
          tags: [...(fact.tags || [])],
        }
      : null;

  const callMemo = isCall
    ? {
        ...baseRef,
        surface: 'callMemos',
        title: fact.title,
        memo: fact.summary,
        participants: fact.callParticipants?.length ? [...fact.callParticipants] : [fact.actorName].filter(Boolean),
        isPrivate: fact.isPrivate,
      }
    : null;

  const journal = {
    ...baseRef,
    surface: 'journal',
    id: fact.factId,
    title: fact.title,
    detail: fact.summary,
    timeLabel: `第 ${fact.day} 天`,
    actors: Array.from(new Set([fact.actorName, ...(fact.witnesses || [])].filter(Boolean))),
    isPrivate: fact.isPrivate || scope === 'witnesses_only',
  };

  return { feed, moments, localSquare, callMemo, journal };
}

/**
 * 从统一事实库汇总五端视图，保证五端引用的都是同一批规范 factId
 */
export function buildUnifiedSurfaceViews(rawHub) {
  const hub = normalizeLivingFactHub(rawHub);
  const views = {
    feed: [],
    moments: [],
    localSquare: [],
    callMemos: [],
    journal: [],
  };
  for (const id of hub.order) {
    const fact = hub.factsById[id];
    if (!fact) continue;
    const p = projectFactToSurfaces(fact);
    if (p.feed) views.feed.push(p.feed);
    if (p.moments) views.moments.push(p.moments);
    if (p.localSquare) views.localSquare.push(p.localSquare);
    if (p.callMemo) views.callMemos.push(p.callMemo);
    if (p.journal) views.journal.push(p.journal);
  }
  return views;
}

/**
 * 将规范事实同步写入 memory_vault（手账单一事实落库）
 */
export function syncFactToMemoryVault(rawVault, fact) {
  const vault = normalizeVault(rawVault || createEmptyVault());
  if (!fact || !fact.factId) return { ok: false, vault };

  const tableKey = fact.propagationScope === 'private' || fact.propagationScope === 'witnesses_only'
    ? 'threads'
    : 'events';

  const rowInput =
    tableKey === 'threads'
      ? {
          id: fact.factId,
          title: fact.title,
          detail: fact.summary,
          parties: [fact.actorName].filter(Boolean),
          witnesses: fact.witnesses || [],
          status: 'active',
          source: 'local',
          sourceFloor: fact.floorId,
          isPrivate: fact.isPrivate,
        }
      : {
          id: fact.factId,
          title: fact.title,
          timeLabel: `第 ${fact.day} 天`,
          place: fact.place,
          actors: Array.from(new Set([fact.actorName, ...(fact.witnesses || [])].filter(Boolean))),
          detail: fact.summary,
          source: 'local',
          sourceFloor: fact.floorId,
          isPrivate: false,
        };

  return upsertVaultRow(vault, tableKey, rowInput);
}

/**
 * 联动执行「声望变化 + 目击者登记 + 熟人传播 + 统一事实落库 + 手账同步 + 听风校验」
 */
export function applyWitnessedReputationChange({
  reputation = {},
  graph = null,
  factHub = null,
  vault = null,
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
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const repRes = recordScopedReputationChange(reputation, {
    delta,
    actorName,
    summary,
    place,
    day,
    floorId,
    witnesses,
    propagationScope,
    publicBasis,
    era,
  });

  let workingGraph = graph && typeof graph === 'object' ? graph : createAcquaintanceGraph();
  const ev = repRes.eventRecord;

  const pubRes = publishCanonicalFact(factHub, {
    factId: ev.factId,
    kind: 'reputation',
    actorName: ev.actorName,
    title: ev.changes.length
      ? `声望变化：${ev.changes.map((c) => `${c.label}${c.delta > 0 ? '+' : ''}${c.delta}`).join('、')}`
      : '声望记事',
    summary: ev.summary || repRes.summaryText,
    place: ev.place,
    day: ev.day,
    floorId: ev.floorId,
    witnesses: ev.witnesses,
    propagationScope: ev.propagationScope,
    publicBasis: ev.publicBasis,
    reputationChanges: ev.changes,
    tags: ['声望', ...ev.changes.map((c) => c.label)].slice(0, 6),
    cardId,
    campusStage,
    luanhongUnlocked,
  });

  const fact = pubRes.fact;
  const propagatedActors = [];

  if (fact) {
    // 1. 当事人与现场目击者均登记 witnessed 来源凭证
    const directWitnesses = Array.from(new Set([fact.actorName, ...fact.witnesses].filter(Boolean)));
    for (const w of directWitnesses) {
      const reg = recordActorKnowledge(workingGraph, {
        actorName: w,
        eventId: fact.factId,
        summary: fact.summary,
        source: 'witnessed',
        stage: 'witnessed',
        distorted: false,
        floorId: fact.floorId,
      });
      if (reg.ok) workingGraph = reg.graph;
    }

    // 2. 仅当传播范围达到 circle / district / county_wide 时，沿目击者熟人边传播 1 步（绝不瞬间全县知晓）
    if (['circle', 'district', 'county_wide'].includes(fact.propagationScope)) {
      const maxRecipients = fact.propagationScope === 'county_wide' ? 6 : fact.propagationScope === 'district' ? 4 : 2;
      for (const origin of fact.witnesses.slice(0, 3)) {
        const prop = propagateRumorStep(workingGraph, {
          eventId: fact.factId,
          originActor: origin,
          summary: fact.summary,
          minStrength: 45,
          maxRecipients,
          floorId: fact.floorId,
          seed: fact.day * 17 + origin.length,
        });
        if (prop.ok) {
          workingGraph = prop.graph;
          for (const rec of prop.propagated || []) {
            if (rec?.to) propagatedActors.push(rec.to);
          }
        }
      }
    }
  }

  const vaultRes = fact ? syncFactToMemoryVault(vault, fact) : { ok: false, vault: normalizeVault(vault) };
  const surfaces = fact ? projectFactToSurfaces(fact) : projectFactToSurfaces(null);

  return {
    ok: true,
    reputation: repRes.reputation,
    changes: repRes.changes,
    summaryText: repRes.summaryText,
    eventRecord: ev,
    fact,
    factHub: pubRes.hub,
    graph: workingGraph,
    vault: vaultRes.vault,
    surfaces,
    propagatedActors: Array.from(new Set(propagatedActors)),
  };
}

/**
 * 后台普通人物按日分批演化（千人生活变化不阻塞输入，支持游标续跑与单批时长上限）
 */
export function advanceBackgroundPopulationBatch(
  population = [],
  {
    day = 1,
    startIndex = 0,
    batchSize = 200,
    activities = ['照常出摊', '街口串门', '进货补单', '茶馆歇脚', '夜班轮换', '去金街采买'],
  } = {},
) {
  const list = Array.isArray(population) ? population : [];
  const resolvedDay = Math.max(1, Math.trunc(Number(day) || 1));
  const total = list.length;
  const start = Math.max(0, Math.min(total, Math.trunc(Number(startIndex) || 0)));
  const size = Math.max(1, Math.min(500, Math.trunc(Number(batchSize) || 200)));
  const end = Math.min(total, start + size);

  const actPool = Array.isArray(activities) && activities.length > 0 ? activities : ['日常起居'];
  const nextPopulation = list.slice();
  let updatedCount = 0;

  for (let i = start; i < end; i += 1) {
    const npc = list[i];
    if (!npc || typeof npc !== 'object') continue;
    // 重要人物由事件驱动，不在普通人日批里覆盖
    if (npc.tier === 'important' || npc.isImportant) continue;
    if (npc.lastSimulatedDay === resolvedDay) continue;

    const idStr = String(npc.id || npc.name || i);
    let h = 2166136261 ^ resolvedDay;
    for (let j = 0; j < idStr.length; j += 1) {
      h ^= idStr.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
    const pickedActivity = actPool[(h >>> 0) % actPool.length];
    nextPopulation[i] = {
      ...npc,
      lastSimulatedDay: resolvedDay,
      dailyRoutine: pickedActivity,
    };
    updatedCount += 1;
  }

  const doneForDay = end >= total;
  return {
    day: resolvedDay,
    population: nextPopulation,
    processedRange: [start, end],
    processedCount: end - start,
    updatedCount,
    nextIndex: doneForDay ? 0 : end,
    doneForDay,
    total,
  };
}

/**
 * 五引擎综合回合协同（world_governance + life_arc_engine + acquaintance_graph + tingfeng_engine + memory_vault）
 * - 重要人物按人生线事件更新，近景严格 ≤ 4 人入模型；
 * - 后台普通人物按日分批推进；
 * - 符合公开条件的事实才进同城与听风回响，私密/仅目击者绝不越界；
 * - 全部事实同步进入统一事实库与手账（memory_vault）。
 */
export async function runLivingWorldLifeCycle({
  arcs = [],
  graph = null,
  factHub = null,
  vault = null,
  population = [],
  currentDay = 1,
  floorId = null,
  worldState = {},
  intervenedMap = {},
  batchSize = 250,
  cardId = 'jinhe.modern.county',
  era = 'modern',
  campusStage = 0,
  luanhongUnlocked = false,
  tingfengConfig = null,
} = {}) {
  const day = Math.max(1, Math.trunc(Number(currentDay) || 1));
  let workingGraph = graph && typeof graph === 'object' ? graph : createAcquaintanceGraph();
  let workingHub = normalizeLivingFactHub(factHub);
  let workingVault = normalizeVault(vault || createEmptyVault());

  // 1. 重要人物人生线推进（0 Token 确定性）
  const adv = advanceLifeArcs(arcs, { currentDay: day, worldState, intervenedMap });
  const newFacts = [];
  const tingfengEchoes = [];

  const tingfeng = createTingfengEngine({
    config: tingfengConfig || { mode: 'local', cooldownRounds: 1, dailyBudget: 12 },
  });

  for (const ch of adv.changed) {
    const arc = adv.arcs.find((a) => a.id === ch.id);
    if (!arc) continue;
    const isResolved = ch.transition === 'autonomous_resolved' || ch.transition === 'intervened';
    const summary = ch.outcome || arc.resolvedOutcome || arc.activeSummary || arc.title;
    const isPublic = isResolved && isPubliclyPropagatableFact(summary);
    const scope = isPublic ? 'district' : isResolved ? 'circle' : 'witnesses_only';

    const pub = publishCanonicalFact(workingHub, {
      factId: `fact_arc_${arc.id}_${ch.transition}_d${day}`,
      kind: 'life_arc',
      actorName: arc.actorName,
      title: arc.title,
      summary,
      place: arc.tags?.includes('金街') ? '金街' : arc.tags?.includes('台球厅') ? '皇冠台球厅' : '金河县城',
      day,
      floorId,
      witnesses: [arc.actorName],
      propagationScope: scope,
      publicBasis: isPublic,
      tags: arc.tags || [],
      cardId,
      campusStage,
      luanhongUnlocked,
    });

    if (pub.ok && pub.fact) {
      workingHub = pub.hub;
      newFacts.push(pub.fact);

      // 登记本人认知 + 若达到 circle/district 则熟人传播 1 步
      const know = recordActorKnowledge(workingGraph, {
        actorName: pub.fact.actorName,
        eventId: pub.fact.factId,
        summary: pub.fact.summary,
        source: 'witnessed',
        stage: 'witnessed',
        floorId,
      });
      if (know.ok) workingGraph = know.graph;

      if (scope === 'circle' || scope === 'district') {
        const prop = propagateRumorStep(workingGraph, {
          eventId: pub.fact.factId,
          originActor: pub.fact.actorName,
          summary: pub.fact.summary,
          minStrength: 40,
          maxRecipients: 4,
          floorId,
          seed: day * 29 + arc.id.length,
        });
        if (prop.ok) workingGraph = prop.graph;
      }

      // 同步手账（memory_vault）
      const vRes = syncFactToMemoryVault(workingVault, pub.fact);
      if (vRes.ok) workingVault = vRes.vault;

      // 仅公开事实才触发听风街谈巷议（0 Token 本地模式）
      if (isPublic) {
        const echoRes = await tingfeng.generateStreetGossip({
          cardId,
          era,
          chatKey: `${cardId}::d${day}`,
          floorIndex: Number.isInteger(Number(floorId)) ? Number(floorId) : day * 10 + newFacts.length,
          eventId: pub.fact.factId,
          eventTag: 'landmark',
          scope: 'public',
          placeName: pub.fact.place,
          publicFacts: [pub.fact.summary],
          campusStage,
          luanhongUnlocked,
        });
        if (echoRes?.ok && echoRes.echo) {
          tingfengEchoes.push({
            ...echoRes.echo,
            factId: pub.fact.factId,
            canonicalHash: pub.fact.canonicalHash,
          });
        }
      }
    }
  }

  // 2. 近景提示词节流（硬帽最多 4 人 + luanhong_gate）
  const promptSlice = buildLifeArcPromptSlice(adv.arcs, {
    currentDay: day,
    maxActors: MAX_FOREGROUND_ACTORS,
    cardId,
    campusStage,
    luanhongUnlocked,
  });

  // 3. 后台普通人物按日分批演化
  const startIdx = workingHub.backgroundCursor.day === day ? workingHub.backgroundCursor.nextIndex : 0;
  const bgBatch = advanceBackgroundPopulationBatch(population, {
    day,
    startIndex: startIdx,
    batchSize,
  });
  workingHub.backgroundCursor = {
    day,
    nextIndex: bgBatch.nextIndex,
    completedDays: bgBatch.doneForDay
      ? Array.from(new Set([...workingHub.backgroundCursor.completedDays, day])).slice(-30)
      : workingHub.backgroundCursor.completedDays,
  };

  return {
    day,
    arcs: adv.arcs,
    graph: workingGraph,
    factHub: workingHub,
    vault: workingVault,
    newFacts,
    surfaces: buildUnifiedSurfaceViews(workingHub),
    tingfengEchoes,
    foregroundPromptSlice: promptSlice,
    backgroundBatch: bgBatch,
  };
}
