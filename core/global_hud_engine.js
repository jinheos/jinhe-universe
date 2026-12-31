/**
 * 金河宇宙 OS 6.1 · 全局 0 层实时状态栏引擎 & 历史楼层只读快照回查核（纯逻辑，零 DOM 依赖）
 *
 * 职责：
 * 1. 严格执行「三条件互斥协议」：仅当「沉浸舞台激活 && 玩家允许全局接管 && 当前卡声明支持」同时满足时，
 *    才隐藏原卡楼层内嵌状态栏；退出沉浸模式或关闭接管立即还原，零残留；
 * 2. 复用 wanxiang_engine.js 作为唯一数据源，输出带细粒度哈希的 0 层 HUD 模型，
 *    供 UI 层只更新变更的 DOM 节点（严禁整块重绘，1000 楼长聊不掉帧）；
 * 3. 提供历史楼层只读快照回查：只读解析 stContext.chat[floorId].variables[swipe_id].stat_data，
 *    严禁篡改聊天变量，零额外模型调用，全程受 luanhong_gate 0 阶段防剧透保护。
 */

import { buildWanxiangSnapshot } from './wanxiang_engine.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

/**
 * 快速确定性 FNV-1a 32 位哈希（同步零开销，供高频楼层/变量变更比对）
 */
export function hashHudString(input) {
  const str = String(input ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * OS 7.0 S2.3：计算本轮只读快照签名（O(1)，供 wanxiang / global_hud_engine / global_hud_bar / bubble_mount 共用）
 */
export function computeTurnSnapshotSignature({
  cardId = '',
  chatKey = '',
  branchKey = '',
  messages = [],
  campusStage = 0,
  luanhongUnlocked = false,
  epoch = 0,
} = {}) {
  const list = Array.isArray(messages) ? messages : [];
  const len = list.length;
  const last = len > 0 ? list[len - 1] : null;
  const swipeId = Number.isInteger(last?.swipe_id) ? last.swipe_id : 0;
  const lastText = typeof last?.mes === 'string' ? last.mes : '';
  const lastStat = last?.variables?.[swipeId]?.stat_data || null;
  let statSig = '0';
  if (lastStat && typeof lastStat === 'object') {
    try {
      statSig = hashHudString(JSON.stringify(lastStat));
    } catch {
      statSig = String(Object.keys(lastStat).length);
    }
  }
  return hashHudString(
    [
      String(cardId || ''),
      String(chatKey || ''),
      String(branchKey || ''),
      String(epoch || 0),
      String(len),
      String(swipeId),
      String(lastText.length),
      hashHudString(lastText.slice(-160)),
      statSig,
      String(Number.isFinite(Number(campusStage)) ? Number(campusStage) : 0),
      luanhongUnlocked ? '1' : '0',
    ].join('|'),
  );
}

/**
 * OS 7.0 S2.3：本轮只读快照共享缓存（同轮零重复计算，变更立即失效，返回浅冻结只读对象）
 */
export function createSharedTurnSnapshotCache() {
  let cachedSig = '';
  let cachedSnapshot = null;
  let hits = 0;
  let misses = 0;

  return {
    getOrCompute(signature, computeFn) {
      const sig = String(signature || '');
      if (sig && cachedSnapshot && cachedSig === sig) {
        hits += 1;
        return { snapshot: cachedSnapshot, signature: sig, cacheHit: true };
      }
      misses += 1;
      const fresh = typeof computeFn === 'function' ? computeFn() : null;
      if (fresh && typeof fresh === 'object' && !Object.isFrozen(fresh)) {
        Object.freeze(fresh);
      }
      cachedSig = sig;
      cachedSnapshot = fresh;
      return { snapshot: cachedSnapshot, signature: sig, cacheHit: false };
    },
    invalidate() {
      cachedSig = '';
      cachedSnapshot = null;
    },
    getStats() {
      return { hits, misses, lastSignature: cachedSig, hasSnapshot: Boolean(cachedSnapshot) };
    },
  };
}

/**
 * 严格三条件互斥协议判定：
 * 仅当 (1) 沉浸舞台激活 && (2) 玩家允许全局状态栏接管 && (3) 当前卡声明支持并允许隐藏楼层状态栏
 * 三者同时成立时，返回 suppress: true。
 */
export function evaluateFloorHudSuppression({
  shellMode = 'companion',
  shellView = 'lobby',
  playerAllowsTakeover = false,
  cardShellContract = null,
} = {}) {
  const isImmersiveStage = shellMode === 'immersive' && shellView === 'stage';
  const playerAllows = Boolean(playerAllowsTakeover);
  const cardSupports = Boolean(
    cardShellContract &&
      cardShellContract.supportsGlobalHud === true &&
      cardShellContract.suppressFloorHudInImmersive === true,
  );
  const suppress = isImmersiveStage && playerAllows && cardSupports;
  const reasons = [];
  if (!isImmersiveStage) reasons.push('NOT_IMMERSIVE_STAGE');
  if (!playerAllows) reasons.push('PLAYER_DISABLED_TAKEOVER');
  if (!cardSupports) reasons.push('CARD_NOT_DECLARED');
  return {
    suppress,
    isImmersiveStage,
    playerAllows,
    cardSupports,
    reasons,
  };
}

function safeCleanText(raw, shouldScrub, maxLen = 48) {
  const text = String(raw ?? '').trim().slice(0, maxLen);
  if (!text) return '';
  return shouldScrub ? scrubLuanhongLeak(text) : text;
}

function formatMetricValue(m, shouldScrub) {
  if (!m || typeof m !== 'object') return '—';
  const raw = m.displayValue ?? m.value;
  if (raw === null || raw === undefined || raw === '') return '—';
  return safeCleanText(raw, shouldScrub, 32) || '—';
}

/**
 * 从万相快照与当前会话构造全局 0 层 HUD 视图模型及细粒度哈希
 */
export function buildGlobalHudModel({
  wanxiangSnapshot = null,
  session = null,
  cardShellContract = null,
  suppression = null,
} = {}) {
  const snap = wanxiangSnapshot && typeof wanxiangSnapshot === 'object' ? wanxiangSnapshot : {};
  const meta = snap.meta && typeof snap.meta === 'object' ? snap.meta : {};
  const cardId = String(meta.cardId || session?.cardId || '').trim();
  const era = String(meta.era || session?.meta?.era || 'ancient').trim();
  const campusStage = Number.isFinite(Number(session?.campusStage)) ? Number(session.campusStage) : 0;
  const luanhongUnlocked = Boolean(session?.luanhongUnlocked);
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  const shouldScrub = !visibility.canMentionName;

  const location = safeCleanText(meta.placeName || session?.placeName || '', shouldScrub, 36) || '未登记地点';
  const datePart = safeCleanText(meta.dateText || '', shouldScrub, 28);
  const timePart = safeCleanText(meta.timeText || '', shouldScrub, 20);
  const clock = [datePart, timePart].filter(Boolean).join(' · ') || '时空同步中';
  const weather = safeCleanText(meta.weather || '', shouldScrub, 20);
  const floorId = Number.isInteger(meta.effectiveFloorIndex)
    ? meta.effectiveFloorIndex
    : Number.isInteger(session?.currentFloor)
      ? session.currentFloor
      : 0;
  const isFallbackFloor = Boolean(meta.isFallbackToPreviousFloor);

  const rawMetrics = Array.isArray(snap.metrics) ? snap.metrics : [];
  const pinned = rawMetrics.filter((m) => m && m.priority === 'pin');
  const chosenMetrics = (pinned.length > 0 ? pinned : rawMetrics).slice(0, 4);
  const metrics = chosenMetrics.map((m, idx) => {
    const id = String(m.id || `metric_${idx}`);
    const label = safeCleanText(m.label || id, shouldScrub, 16);
    const value = formatMetricValue(m, shouldScrub);
    const kind = String(m.kind || 'badge');
    const numeric = Number(m.value);
    const max = Number(m.max);
    const percent =
      kind === 'meter' && Number.isFinite(numeric) && Number.isFinite(max) && max > 0
        ? Math.max(0, Math.min(100, Math.round((numeric / max) * 100)))
        : null;
    return {
      id,
      label,
      value,
      kind,
      percent,
      hash: hashHudString(`${id}|${label}|${value}|${kind}|${percent ?? ''}`),
    };
  });

  const rawCast = Array.isArray(snap.cast) ? snap.cast : [];
  const presentCast = rawCast.slice(0, 5).map((actor, idx) => {
    const name = safeCleanText(actor?.name || `人物${idx + 1}`, shouldScrub, 18);
    const mood = safeCleanText(actor?.mood || actor?.currentStatus || '', shouldScrub, 20);
    const relation = safeCleanText(actor?.relationLabel || '', shouldScrub, 16);
    return {
      actorId: String(actor?.actorId || actor?.id || `actor_${idx}`),
      name,
      mood,
      relation,
    };
  });

  const rawDeltas = Array.isArray(snap.deltas) ? snap.deltas : [];
  const deltas = rawDeltas
    .slice(0, 3)
    .map((d) => {
      if (typeof d === 'string') return safeCleanText(d, shouldScrub, 64);
      if (d && typeof d === 'object') {
        return safeCleanText(d.summary || d.text || d.label || '', shouldScrub, 64);
      }
      return '';
    })
    .filter(Boolean);

  const policy = suppression && typeof suppression === 'object'
    ? {
        suppress: Boolean(suppression.suppress),
        cardSupports: Boolean(suppression.cardSupports),
        playerAllows: Boolean(suppression.playerAllows),
      }
    : { suppress: false, cardSupports: false, playerAllows: false };

  const metricHashMap = {};
  for (const m of metrics) metricHashMap[m.id] = m.hash;

  const hashes = {
    location: hashHudString(location),
    clock: hashHudString(`${clock}|${floorId}|${isFallbackFloor ? 1 : 0}`),
    weather: hashHudString(weather),
    metrics: metricHashMap,
    metricsOrder: hashHudString(metrics.map((m) => m.id).join(',')),
    cast: hashHudString(presentCast.map((a) => `${a.actorId}:${a.name}:${a.mood}`).join('|')),
    deltas: hashHudString(deltas.join('|')),
    policy: hashHudString(`${policy.suppress ? 1 : 0}|${policy.cardSupports ? 1 : 0}|${policy.playerAllows ? 1 : 0}`),
  };
  hashes.total = hashHudString(
    [
      hashes.location,
      hashes.clock,
      hashes.weather,
      hashes.metricsOrder,
      metrics.map((m) => m.hash).join(','),
      hashes.cast,
      hashes.deltas,
      hashes.policy,
    ].join('#'),
  );

  return {
    cardId,
    era,
    floorId,
    isFallbackFloor,
    location,
    clock,
    weather,
    metrics,
    presentCast,
    deltas,
    preferredDevice: cardShellContract?.preferredDevice || null,
    policy,
    hashes,
  };
}

/**
 * 对比前后两份 0 层 HUD 模型，输出最小 DOM 补丁清单
 */
export function diffGlobalHudModels(prevModel, nextModel) {
  if (!nextModel || typeof nextModel !== 'object') {
    return {
      changed: false,
      changedSlots: [],
      changedMetricIds: [],
      addedMetricIds: [],
      removedMetricIds: [],
    };
  }
  if (!prevModel || typeof prevModel !== 'object') {
    return {
      changed: true,
      changedSlots: ['location', 'clock', 'weather', 'metrics', 'cast', 'deltas', 'policy'],
      changedMetricIds: (nextModel.metrics || []).map((m) => m.id),
      addedMetricIds: (nextModel.metrics || []).map((m) => m.id),
      removedMetricIds: [],
    };
  }
  if (prevModel.hashes?.total && prevModel.hashes.total === nextModel.hashes?.total) {
    return {
      changed: false,
      changedSlots: [],
      changedMetricIds: [],
      addedMetricIds: [],
      removedMetricIds: [],
    };
  }

  const changedSlots = [];
  for (const slot of ['location', 'clock', 'weather', 'cast', 'deltas', 'policy']) {
    if (prevModel.hashes?.[slot] !== nextModel.hashes?.[slot]) {
      changedSlots.push(slot);
    }
  }

  const prevMetricMap = prevModel.hashes?.metrics || {};
  const nextMetricMap = nextModel.hashes?.metrics || {};
  const changedMetricIds = [];
  const addedMetricIds = [];
  const removedMetricIds = [];

  for (const id of Object.keys(nextMetricMap)) {
    if (!(id in prevMetricMap)) {
      addedMetricIds.push(id);
      changedMetricIds.push(id);
    } else if (prevMetricMap[id] !== nextMetricMap[id]) {
      changedMetricIds.push(id);
    }
  }
  for (const id of Object.keys(prevMetricMap)) {
    if (!(id in nextMetricMap)) {
      removedMetricIds.push(id);
    }
  }

  if (
    changedMetricIds.length > 0 ||
    removedMetricIds.length > 0 ||
    prevModel.hashes?.metricsOrder !== nextModel.hashes?.metricsOrder
  ) {
    changedSlots.push('metrics');
  }

  return {
    changed: changedSlots.length > 0,
    changedSlots,
    changedMetricIds,
    addedMetricIds,
    removedMetricIds,
  };
}

function summarizeRawStatEntries(statData, shouldScrub, limit = 12) {
  if (!statData || typeof statData !== 'object' || Array.isArray(statData)) return [];
  const rows = [];
  for (const [k, v] of Object.entries(statData)) {
    if (rows.length >= limit) break;
    if (k.startsWith('$') || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const keyLabel = safeCleanText(k, shouldScrub, 24);
    if (!keyLabel) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      rows.push({ key: keyLabel, value: safeCleanText(v, shouldScrub, 60) });
    } else if (Array.isArray(v)) {
      rows.push({ key: keyLabel, value: `${v.length} 项` });
    } else if (typeof v === 'object') {
      const subPairs = [];
      for (const [sk, sv] of Object.entries(v)) {
        if (subPairs.length >= 3) break;
        if (sk.startsWith('$')) continue;
        if (typeof sv === 'string' || typeof sv === 'number' || typeof sv === 'boolean') {
          subPairs.push(`${safeCleanText(sk, shouldScrub, 16)}: ${safeCleanText(sv, shouldScrub, 24)}`);
        }
      }
      if (subPairs.length > 0) {
        rows.push({ key: keyLabel, value: subPairs.join(' · ') });
      }
    }
  }
  return rows;
}

/**
 * 历史楼层只读快照回查：
 * 严格只读读取 messages[floorId].variables[swipe_id].stat_data，绝不写回聊天记录，零额外模型消耗。
 */
export function extractFloorSnapshotReadOnly({
  universalOptions = null,
  messages = [],
  floorId = -1,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
  placeDirectory = [],
  actorPlaces = {},
  localMaps = [],
  actorFields = null,
} = {}) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return { ok: false, code: 'EMPTY_CHAT', message: '当前会话暂无楼层记录' };
  }
  const idx = Math.trunc(Number(floorId));
  if (!Number.isInteger(idx) || idx < 0 || idx >= messages.length) {
    return { ok: false, code: 'INVALID_FLOOR', message: `楼层编号无效：${String(floorId)}` };
  }

  const targetMsg = messages[idx];
  const swipeId = Number.isInteger(targetMsg?.swipe_id) ? targetMsg.swipe_id : 0;
  const directStat = targetMsg?.variables?.[swipeId]?.stat_data || null;
  const hasDirectFloorVars = Boolean(directStat && typeof directStat === 'object');

  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  const shouldScrub = !visibility.canMentionName;

  // 只读切片至目标楼层，绝不读取 idx 之后的当前/后续楼层变量，防止历史回查被当前数值回填
  const prefixMessages = messages.slice(0, idx + 1);
  let resolvedEffectiveFloor = hasDirectFloorVars ? idx : -1;
  if (!hasDirectFloorVars) {
    for (let i = idx - 1; i >= 0; i -= 1) {
      const m = prefixMessages[i];
      const sw = Number.isInteger(m?.swipe_id) ? m.swipe_id : 0;
      const st = m?.variables?.[sw]?.stat_data;
      if (st && typeof st === 'object') {
        resolvedEffectiveFloor = i;
        break;
      }
    }
  }

  const speaker = safeCleanText(targetMsg?.name || (targetMsg?.is_user ? '你' : '叙述'), shouldScrub, 28);
  const sendDate = safeCleanText(targetMsg?.send_date || '', shouldScrub, 32);

  // OS 7.0 S2.3：目标楼层及之前均无历史变量快照时，明确标记不可用，绝不回填当前数值
  if (!hasDirectFloorVars && resolvedEffectiveFloor < 0) {
    return {
      ok: true,
      floorId: idx,
      swipeId,
      speaker,
      sendDate,
      hasDirectFloorVars: false,
      snapshotAvailable: false,
      snapshotStatus: 'unavailable',
      unavailableReason: '本楼及此前楼层均未保存历史状态快照，无法还原当时数值（绝不以当前数值回填）',
      effectiveFloorIndex: null,
      model: null,
      rawStatSummary: [],
    };
  }

  const wanxiangSnap = buildWanxiangSnapshot({
    universalOptions,
    cardId,
    messages: prefixMessages,
    campusStage,
    luanhongUnlocked,
    placeDirectory,
    actorPlaces,
    localMaps,
    actorFields,
  });

  const model = buildGlobalHudModel({
    wanxiangSnapshot: wanxiangSnap,
    session: { cardId, campusStage, luanhongUnlocked, currentFloor: idx },
  });

  const effectiveStat = hasDirectFloorVars ? directStat : wanxiangSnap?.rawStatData || null;
  const rawStatSummary = summarizeRawStatEntries(effectiveStat, shouldScrub, 12);
  const effectiveIdx = Number.isInteger(wanxiangSnap?.meta?.effectiveFloorIndex)
    ? Math.min(idx, wanxiangSnap.meta.effectiveFloorIndex)
    : resolvedEffectiveFloor;

  return {
    ok: true,
    floorId: idx,
    swipeId,
    speaker,
    sendDate,
    hasDirectFloorVars,
    snapshotAvailable: true,
    snapshotStatus: hasDirectFloorVars ? 'exact_floor' : 'inherited_earlier_floor',
    unavailableReason: null,
    effectiveFloorIndex: effectiveIdx,
    model,
    rawStatSummary,
  };
}
