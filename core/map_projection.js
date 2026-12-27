/**
 * 金河宇宙 OS 7.0 S4.2 · 单卡地图投影、旧贴历史地名与行程位置推进引擎（纯 ESM，零 DOM，按需懒加载）
 *
 * 职责（对应 S4.2 L 位置地图 + H 行程副作用）：
 * 1. 单卡地图投影只增不覆母图：在只读母图上按 cardId 叠加单卡新增点位、临时标注与线路，
 *    绝不修改母图对象，也不跨卡污染；
 * 2. 旧贴地名按当时版本展示：发帖/记事时固化地名版本快照（placeId + recordedName + recordedVolume），
 *    后续切时代或地名更名时，旧贴始终按当时版本展示（可附注现名提示，绝不静默篡改历史地名）；
 * 3. 行程与位置/时间副作用联动：校验目标地点存在性（母图或当前卡投影），计算移动/办事耗时，
 *    产出确定性位置与时间副作用，并可选联动钱包结算车费/办事费。
 */

import { mapName, nodesForMap } from './geography.js';
import { getWorldVolumeForCard } from './atlas_engine.js';

function cleanStr(val, max = 96) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * 在只读母图上构建单卡投影（绝不修改 motherAtlas）
 */
export function createCardMapProjection({
  motherAtlas = null,
  cardId = 'jinhe.modern.county',
  volumeIndex = null,
  layer = 'county',
  overlayPins = [],
  overlayRoutes = [],
  cardPlaceAliases = {},
} = {}) {
  const resolvedVolume =
    volumeIndex !== null && volumeIndex !== undefined
      ? volumeIndex
      : getWorldVolumeForCard(cardId);

  const motherNodes =
    motherAtlas && typeof motherAtlas === 'object'
      ? nodesForMap(motherAtlas, layer, resolvedVolume).map((n) => ({
          id: String(n.id),
          name: mapName(motherAtlas, layer, n, resolvedVolume) || cleanStr(n.name || n.id, 48),
          zone: n.zone || null,
          x: Number(n.x) || 0,
          y: Number(n.y) || 0,
          source: 'mother_atlas',
          cardScoped: false,
        }))
      : [];

  const motherIdSet = new Set(motherNodes.map((n) => n.id));
  const cleanOverlayPins = [];
  const rejectedOverwrites = [];

  for (const rawPin of Array.isArray(overlayPins) ? overlayPins : []) {
    if (!rawPin || typeof rawPin !== 'object') continue;
    const id = cleanStr(rawPin.id, 48);
    const name = cleanStr(rawPin.name, 48);
    if (!id || !name) continue;
    // 铁律：单卡投影只增不覆母图节点；若 ID 与母图冲突，拒绝覆盖母图并记入告警
    if (motherIdSet.has(id)) {
      rejectedOverwrites.push({ id, reason: 'MOTHER_NODE_PROTECTED' });
      continue;
    }
    cleanOverlayPins.push({
      id,
      name,
      zone: cleanStr(rawPin.zone || 'card_overlay', 32),
      x: Number(rawPin.x) || 0,
      y: Number(rawPin.y) || 0,
      about: cleanStr(rawPin.about || '', 160),
      source: 'card_projection',
      cardId: cleanStr(cardId, 64),
      cardScoped: true,
    });
  }

  const cleanRoutes = (Array.isArray(overlayRoutes) ? overlayRoutes : [])
    .filter((r) => r && typeof r === 'object' && r.from && r.to)
    .map((r) => ({
      from: cleanStr(r.from, 48),
      to: cleanStr(r.to, 48),
      minutes: Math.max(1, Math.trunc(Number(r.minutes) || 15)),
      fareMinor: Math.max(0, Math.trunc(Number(r.fareMinor) || 0)),
      mode: cleanStr(r.mode || 'walk', 24),
      cardScoped: true,
    }));

  const aliases = {};
  if (cardPlaceAliases && typeof cardPlaceAliases === 'object') {
    for (const [k, v] of Object.entries(cardPlaceAliases)) {
      const ck = cleanStr(k, 48);
      const cv = cleanStr(v, 48);
      if (ck && cv) aliases[ck] = cv;
    }
  }

  const projectedNodes = [...motherNodes, ...cleanOverlayPins];
  const nodesById = {};
  for (const node of projectedNodes) {
    nodesById[node.id] = node;
  }

  return Object.freeze({
    cardId: cleanStr(cardId, 64),
    volumeIndex: resolvedVolume,
    layer,
    motherNodeCount: motherNodes.length,
    overlayPinCount: cleanOverlayPins.length,
    nodes: Object.freeze(projectedNodes),
    nodesById: Object.freeze(nodesById),
    overlayPins: Object.freeze(cleanOverlayPins),
    overlayRoutes: Object.freeze(cleanRoutes),
    cardPlaceAliases: Object.freeze(aliases),
    rejectedOverwrites: Object.freeze(rejectedOverwrites),
  });
}

/**
 * 查询某地点在指定卷/版本下的规范名称（绝不修改母图）
 */
export function resolvePlaceNameAtVersion({
  motherAtlas = null,
  projection = null,
  placeId = '',
  volumeIndex = null,
  layer = 'county',
  fallbackName = '',
} = {}) {
  const pid = cleanStr(placeId, 48);
  if (!pid) return cleanStr(fallbackName, 48);

  if (motherAtlas && typeof motherAtlas === 'object') {
    const list = Array.isArray(motherAtlas.places) ? motherAtlas.places : [];
    const node = list.find((p) => p && String(p.id) === pid);
    if (node) {
      const v = volumeIndex !== null && volumeIndex !== undefined ? volumeIndex : 1;
      const resolved = mapName(motherAtlas, layer, node, v);
      if (resolved) return resolved;
    }
  }

  if (projection?.nodesById?.[pid]) {
    return projection.nodesById[pid].name;
  }

  return cleanStr(fallbackName || pid, 48);
}

/**
 * 发帖/记事时为旧贴打上当时版本的地名时间戳快照
 */
export function stampPostLocationVersion({
  placeId = '',
  placeName = '',
  motherAtlas = null,
  projection = null,
  volumeIndex = null,
  cardId = 'jinhe.modern.county',
  eraLabel = '',
  day = 1,
  versionTag = 'v1',
} = {}) {
  const resolvedVolume =
    volumeIndex !== null && volumeIndex !== undefined
      ? volumeIndex
      : getWorldVolumeForCard(cardId);

  const recordedName =
    cleanStr(placeName, 48) ||
    resolvePlaceNameAtVersion({
      motherAtlas,
      projection,
      placeId,
      volumeIndex: resolvedVolume,
      fallbackName: placeId,
    });

  return Object.freeze({
    placeId: cleanStr(placeId, 48),
    recordedName,
    recordedVolume: resolvedVolume,
    recordedCardId: cleanStr(cardId, 64),
    recordedEraLabel: cleanStr(eraLabel, 32),
    recordedDay: Math.max(1, Math.trunc(Number(day) || 1)),
    versionTag: cleanStr(versionTag, 24),
  });
}

/**
 * 展示旧贴地名：严格按旧贴当时版本展示，绝不被新版本/新卡静默覆盖；
 * 若当前版本下该地已更名，仅在 currentName 附注字段说明。
 */
export function renderHistoricalPostPlace(
  postLocationStamp,
  { motherAtlas = null, currentProjection = null, currentVolumeIndex = null } = {},
) {
  if (!postLocationStamp || typeof postLocationStamp !== 'object') {
    return {
      displayName: '',
      historicalName: '',
      currentName: '',
      renamedSincePost: false,
      versionNote: '',
    };
  }

  const historicalName =
    cleanStr(postLocationStamp.recordedName, 48) ||
    resolvePlaceNameAtVersion({
      motherAtlas,
      placeId: postLocationStamp.placeId,
      volumeIndex: postLocationStamp.recordedVolume,
      fallbackName: postLocationStamp.placeId,
    });

  const currentName =
    currentProjection?.cardPlaceAliases?.[postLocationStamp.placeId] ||
    resolvePlaceNameAtVersion({
      motherAtlas,
      projection: currentProjection,
      placeId: postLocationStamp.placeId,
      volumeIndex:
        currentVolumeIndex !== null && currentVolumeIndex !== undefined
          ? currentVolumeIndex
          : currentProjection?.volumeIndex ?? postLocationStamp.recordedVolume,
      fallbackName: historicalName,
    });

  const renamedSincePost = Boolean(currentName && historicalName && currentName !== historicalName);

  return {
    displayName: historicalName,
    historicalName,
    currentName,
    renamedSincePost,
    versionNote: renamedSincePost ? `旧称「${historicalName}」（现名：${currentName}）` : historicalName,
  };
}

/**
 * H 行程与位置/时间推进联动：
 * - 验证目标地点存在于母图或当前卡投影；
 * - 计算行程耗时（优先取单卡线路 minutes，否则取默认耗时）与位置迁移；
 * - 若传入 settlementCoordinator 且存在车费/办事费，自动走 W 预约→确认→凭证闭环。
 */
export async function commitItineraryMove({
  projection = null,
  fromPlaceId = '',
  toPlaceId = '',
  activityMinutes = 0,
  defaultTravelMinutes = 15,
  fareMinor = 0,
  payerId = '',
  payeeId = '',
  actionId = '',
  day = 1,
  settlementCoordinator = null,
  worldClockMinutes = 0,
} = {}) {
  const fromId = cleanStr(fromPlaceId, 48);
  const toId = cleanStr(toPlaceId, 48);
  if (!toId) {
    return { ok: false, code: 'MISSING_TARGET_PLACE', message: '目标地点不能为空' };
  }
  const targetNode = projection?.nodesById?.[toId] || null;
  if (!targetNode) {
    return { ok: false, code: 'PLACE_NOT_IN_PROJECTION', message: `当前地图投影中不存在地点：${toId}` };
  }

  const matchedRoute = (projection?.overlayRoutes || []).find(
    (r) => (r.from === fromId && r.to === toId) || (r.from === toId && r.to === fromId),
  );
  const travelMinutes = matchedRoute ? matchedRoute.minutes : Math.max(1, Math.trunc(Number(defaultTravelMinutes) || 15));
  const extraActivity = Math.max(0, Math.trunc(Number(activityMinutes) || 0));
  const totalMinutes = travelMinutes + extraActivity;
  const resolvedFare = Math.max(0, Math.trunc(Number(fareMinor) || (matchedRoute ? matchedRoute.fareMinor : 0)));

  let voucher = null;
  if (resolvedFare > 0 && settlementCoordinator) {
    const resv = settlementCoordinator.reserve({
      actionId: actionId || `itinerary_${fromId || 'origin'}_${toId}_d${day}_${worldClockMinutes}`,
      category: 'shopping',
      payerId,
      payeeId,
      amountMinor: resolvedFare,
      summary: `前往${targetNode.name}行程费用`,
      sideEffects: {
        targetPlaceId: toId,
        timeCostMinutes: totalMinutes,
      },
    });
    if (!resv.ok) {
      return { ok: false, code: resv.code || 'FARE_RESERVE_FAILED', message: resv.message || '行程费用预约失败' };
    }
    const conf = await settlementCoordinator.confirm(resv.reservation.resId);
    if (!conf.ok) {
      return { ok: false, code: conf.code || 'FARE_CONFIRM_FAILED', message: conf.message || '行程费用确认失败' };
    }
    voucher = conf.voucher;
  }

  return {
    ok: true,
    fromPlaceId: fromId,
    toPlaceId: toId,
    targetPlaceName: targetNode.name,
    travelMinutes,
    activityMinutes: extraActivity,
    totalMinutes,
    nextClockMinutes: Math.max(0, Math.trunc(Number(worldClockMinutes) || 0)) + totalMinutes,
    fareMinor: resolvedFare,
    voucher,
  };
}
