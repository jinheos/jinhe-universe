import { modernMap, periodOf, mapName, mapKeywords, nodesForMap, mapLayers } from './geography.js';
/**
 * 《金河万世舆图》分时代空间引擎（0 Token 本地查询、探索迷雾、朱砂留痕与 30 段全航季试算）
 *
 * 严格对齐：
 * - 00_系列共用/金河母地图/平行地球_地域与航路.md
 * - 00_系列共用/金河母地图/地图沿革与使用说明.md
 * - 设计稿 1.2 第 3.1 节与第 6.1 节（创作全览与玩家探索迷雾严格分离、乱红 0 阶段绝不泄密）
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const ATLAS_LAYERS = [
  { id: 'overview', label:'山海全图',dataKey:'overview' },
  { id: 'planet', label: '远洋航线', dataKey: 'planet' },
  { id: 'world', label: '东亚地区', dataKey: 'world' },
  { id: 'region', label: '江岚省', dataKey: 'region' },
  { id: 'prefecture', label: '澄州市域', dataKey: 'prefecture' },
  { id: 'territory', label: '金河市域', dataKey: 'territory' },
  { id: 'period', label: '江岚交通图', dataKey: 'period' },
  { id: 'county', label: '县城街巷', dataKey: 'places' },
  { id: 'surface', label: '锈镇地表', dataKey: 'surface' },
  { id: 'underground', label: '锈镇地下', dataKey: 'underground' },
];

// cardId → atlas.worldNames 索引映射（严格对齐 金河宇宙大地图.json）
export const CARD_TO_WORLD_VOLUME = {
  'jinhe.wasteland.torch': 0,
  'jinhe.modern.county': 1,
  'jinhe.ancient.family': 2,
  'jinhe.modern.campus': 3,
  'jinhe.modern.carnation': 4,
  'jinhe.history.dynasty': 5,
  'jinhe.wuxia.jianghu': 6,
  'jinhe.xianxia.cultivation': 7,
  'jinhe.maritime.voyage': 8,
  'jinhe.shelter.underground': 9,
  'jinhe.occult.cult': 10,
  'jinhe.meta.realm': 11,
};

// 每张卡在“探索迷雾”模式下默认初始已点亮的起点坐标（未踏足的远洋群岛与深层地下默认蒙雾）
const DEFAULT_FOG_SEEDS = {
  'jinhe.ancient.family': {
    planet: ['jinhe', 'tide'],
    world: ['rusttown', 'longcheng'],
    county: [
      'bridge_north', 'bridge_north_gate', 'north_market',
      'xihe_dyke', 'xihe_ancient_wharf', 'xihe_fair', 'xihe_repair',
      'night_market', 'pawn_shop', 'night_bridge',
      'jinjie_square', 'government_hall', 'county_hospital',
      'university_town_gate', 'royal_club', 'east_club',
      'wanxiang_plaza', 'nangang_orchard',
    ],
    surface: ['town_hall'],
    underground: [],
  },
  'jinhe.modern.county': {
    planet: ['jinhe', 'tide'],
    world: ['rusttown', 'longcheng'],
    county: ['night_market', 'bridge_north', 'billiard_hall', 'jinjie_square', 'xihe_dyke', 'pawn_shop', 'jinshui_resort', 'university_town_gate', 'county_hospital', 'bus_station'],
    surface: ['town_hall', 'black_market'],
    underground: [],
  },
  'jinhe.modern.campus': {
    planet: ['jinhe'],
    world: ['rusttown', 'longcheng'],
    county: ['university_town_gate', 'campus_food_street', 'county_library', 'county_school', 'night_market', 'xihe_dyke'],
    surface: ['old_uni'],
    underground: [],
  },
  'jinhe.modern.carnation': {
    planet: ['jinhe'],
    world: ['rusttown', 'longcheng'],
    county: ['jinshui_resort', 'yunding_mansions', 'night_market', 'jinshui_cruise_pier'],
    surface: ['jinshui_fort'],
    underground: [],
  },
  'jinhe.wasteland.torch': {
    planet: ['jinhe', 'tide', 'westhaven'],
    world: ['rusttown', 'longcheng'],
    county: ['night_market', 'xihe_dyke', 'university_town_gate'],
    surface: ['gate', 'town_hall', 'slum_w', 'black_market', 'jinshui_fort', 'farm_zone'],
    underground: ['u1'],
  },
  'jinhe.maritime.voyage': {
    planet: ['jinhe', 'tide', 'westhaven', 'wind', 'sails'],
    world: ['rusttown', 'blackiron', 'redrail'],
    county: ['xihe_dyke', 'xihe_ancient_wharf', 'jinshui_cruise_pier'],
    surface: ['town_hall'],
    underground: [],
  },
};

let cachedAtlasData = null;

/**
 * 加载分时代舆图数据（纯浏览器 ESM fetch；离线测试通过 setAtlasDataForTest 注入）
 */
export async function loadAtlasData() {
  if (cachedAtlasData) return cachedAtlasData;
  const url = new URL('../data/atlas_v1.json', import.meta.url);
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('ATLAS_FETCH_UNAVAILABLE');
  }
  const resp = await globalThis.fetch(url);
  if (!resp.ok) throw new Error(`ATLAS_LOAD_FAILED:${resp.status}`);
  cachedAtlasData = await resp.json();
  return cachedAtlasData;
}

export function setAtlasDataForTest(data) {
  cachedAtlasData = data;
}

export function getWorldVolumeForCard(cardId) {
  return CARD_TO_WORLD_VOLUME[cardId] ?? 1;
}

export function getDefaultLayerForCard(cardId) {
  if (cardId === 'jinhe.wasteland.torch') return 'surface';
  if (cardId === 'jinhe.shelter.underground') return 'county';
  if (cardId === 'jinhe.maritime.voyage' || cardId === 'jinhe.meta.realm') return 'planet';
  if (cardId === 'jinhe.history.dynasty' || cardId === 'jinhe.wuxia.jianghu' || cardId === 'jinhe.xianxia.cultivation') {
    return 'world';
  }
  return 'county';
}

export function getLayerNodes(atlas, layerId) {
  const meta = ATLAS_LAYERS.find((l) => l.id === layerId);
  if (!meta || !atlas) return [];
  return Array.isArray(atlas[meta.dataKey]) ? atlas[meta.dataKey] : [];
}

/**
 * 解析某点在指定世界卷中的显示名（严格受乱红防剧透总闸约束，不篡改原始 ID）
 */
export function resolveNodeDisplayName(
  atlas,
  layerId,
  node,
  volumeIndex = 1,
  { cardId = null, campusStage = 0, luanhongUnlocked = false } = {},
) {
  if (!atlas || !node) return '';
  const rawName = mapName(atlas, layerId, node, volumeIndex);

  // 防剧透红线：大学 0 阶段或未解封时绝不泄漏“乱红奇物屋”等真名
  const vis = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  if (!vis.canMentionName && rawName?.includes('乱红')) {
    return '旧街当铺';
  }
  return rawName || '';
}

export function resolveZoneDisplayName(atlas, zoneId, volumeIndex = 1) {
  return atlas?.areaNames?.[zoneId]?.[String(volumeIndex)] || atlas?.zones?.[zoneId] || zoneId;
}

/**
 * 远洋航线完整 30 段双向航季最短路径试算（不触发任何交易或时间推进）
 */
export function computeFullVoyageRoute(atlas, fromId, toId, season = '全部') {
  if (!atlas || !fromId || !toId) return null;
  const ports = atlas.planet || [];
  const routes = atlas.routes || [];
  if (!ports.some((p) => p.id === fromId) || !ports.some((p) => p.id === toId)) return null;
  if (fromId === toId) return { days: 0, chain: [fromId], legs: [] };

  const allowRoute = (r) => season === '全部' || season === '不限' || r.season === '四季' || r.season.includes(season);
  const dist = { [fromId]: 0 };
  const prev = {};
  const done = new Set();

  while (true) {
    let cur = null;
    let bestD = Infinity;
    for (const p of ports) {
      if (!done.has(p.id) && Number.isFinite(dist[p.id]) && dist[p.id] < bestD) {
        cur = p.id;
        bestD = dist[p.id];
      }
    }
    if (!cur || cur === toId) break;
    done.add(cur);

    for (const r of routes) {
      if (!allowRoute(r)) continue;
      if (r.a !== cur && r.b !== cur) continue;
      const other = r.a === cur ? r.b : r.a;
      const cand = bestD + r.days;
      if (!Number.isFinite(dist[other]) || cand < dist[other]) {
        dist[other] = cand;
        prev[other] = { from: cur, route: r };
      }
    }
  }

  if (!Number.isFinite(dist[toId])) return null;
  const chain = [toId];
  const legs = [];
  let cur = toId;
  while (cur !== fromId) {
    const step = prev[cur];
    if (!step) break;
    chain.unshift(step.from);
    legs.unshift({
      from: step.from,
      to: cur,
      days: step.route.days,
      tag: step.route.tag,
      season: step.route.season,
      wrap: Boolean(step.route.wrap),
    });
    cur = step.from;
  }
  return { days: dist[toId], chain, legs };
}

/**
 * 构建当前会话的「朱砂留痕索引」与「探索迷雾可见集合」
 * - creatorFullView === true 时全览可见（创作参考态）；
 * - 默认玩家模式下仅点亮：起点种子 + 已踏足足迹 + 石碑朱砂留痕 + 卷宗锚点命中点。
 */
export function buildAtlasOverlayState({
  atlas,
  cardId = 'jinhe.modern.county',
  landmarks = [],
  chronicles = [],
  capsules = [],
  packPlaces = [],
  eraCanons = [],
  allowCrossEraHistory = true,
  exploredNodeIds = [],
  creatorFullView = false,
  volumeIndex = getWorldVolumeForCard(cardId),
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const stampsByLayer = Object.fromEntries(ATLAS_LAYERS.map(l => [l.id, new Map()]));
  const packNodesByLayer = Object.fromEntries(ATLAS_LAYERS.map(l => [l.id, []]));
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  const safeStampText = (txt) => scrubLuanhongLeak(String(txt || ''), visibility);

  function addStamp(layerId, nodeId, item) {
    if (!stampsByLayer[layerId] || !nodeId) return;
    if (!stampsByLayer[layerId].has(nodeId)) {
      stampsByLayer[layerId].set(nodeId, []);
    }
    stampsByLayer[layerId].get(nodeId).push({
      ...item,
      label: safeStampText(item.label),
      text: safeStampText(item.text),
    });
  }

  // 1. 跨世石碑地标留痕投影到具体地图节点
  for (const lm of landmarks || []) {
    for (const pid of lm.modernPlaceIds || []) {
      addStamp('county', pid, { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    }
    // 同步点亮金河出发节点与废土地表对应点
    addStamp('planet', 'jinhe', { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    addStamp('world', 'rusttown', { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    if (lm.anchorClass === 'ferry') {
      addStamp('surface', 'river_bridge', { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    } else if (lm.anchorClass === 'street') {
      addStamp('surface', 'black_market', { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    } else if (lm.anchorClass === 'bay') {
      addStamp('surface', 'jinshui_fort', { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    } else if (lm.anchorClass === 'academy') {
      addStamp('surface', 'old_uni', { kind: 'stone', label: lm.sourceLabel, text: lm.text, entityId: lm.entityId });
    }
  }

  // 2. 本局《金河太史令》县志卷宗锚点投影
  const countyIds = new Set((atlas?.places || []).map((p) => p.id));
  const surfaceIds = new Set((atlas?.surface || []).map((p) => p.id));
  const underIds = new Set((atlas?.underground || []).map((p) => p.id));
  const planetIds = new Set((atlas?.planet || []).map((p) => p.id));
  const worldIds = new Set((atlas?.world || []).map((p) => p.id));

  for (const ch of chronicles || []) {
    if (ch.voided) continue;
    for (const rawAnchor of ch.anchors || []) {
      const a = String(rawAnchor || '').trim();
      const item = { kind: 'chronicle', label: ch.tier === 'diary' ? '起居注' : '县志卷宗', text: ch.truthText, entityId: ch.id };
      if (countyIds.has(a)) addStamp('county', a, item);
      else if (surfaceIds.has(a)) addStamp('surface', a, item);
      else if (underIds.has(a)) addStamp('underground', a, item);
      else if (planetIds.has(a)) addStamp('planet', a, item);
      else if (worldIds.has(a)) addStamp('world', a, item);
      else if (a === 'xihe.bridge') {
        addStamp('county', 'xihe_dyke', item);
        addStamp('county', 'xihe_ancient_wharf', item);
      }
    }
  }

  // 3. 跨世时间胶囊投影
  for (const cap of capsules || []) {
    const item = { kind: 'capsule', label: '跨世时间胶囊', text: `封存寄语：「${cap.authorNote}」`, entityId: cap.id };
    if (cap.siteId === 'xihe.bridge') {
      addStamp('county', 'xihe_dyke', item);
    } else if (countyIds.has(cap.siteId)) {
      addStamp('county', cap.siteId, item);
    }
  }

  // 3.5 创意工坊已启用扩展包地标投影（受乱红 0 阶段总闸脱敏约束）
  for (const pp of packPlaces || []) {
    if (!pp || !pp.id || !pp.name) continue;
    const layerId = stampsByLayer[pp.layer] ? pp.layer : 'county';
    const safeName = safeStampText(pp.name);
    const safeDesc = safeStampText(pp.desc || `来自扩展包「${pp.packTitle || pp.packId || '工坊'}」`);
    packNodesByLayer[layerId].push({
      id: pp.id,
      name: safeName,
      names: [safeName],
      x: Number.isFinite(Number(pp.x)) ? Number(pp.x) : 50,
      y: Number.isFinite(Number(pp.y)) ? Number(pp.y) : 50,
      zone: pp.zone || 'custom',
      desc: safeDesc,
      pin: true,
      isPackPlace: true,
      packTitle: safeStampText(pp.packTitle || pp.packId || '创意工坊'),
    });
    addStamp(layerId, pp.id, {
      kind: 'pack_place',
      label: `工坊地标 · ${pp.packTitle || '扩展包'}`,
      text: safeDesc,
      entityId: pp.id,
    });
  }

  // 3.6 v5.1 岁月定史地标演变投影（placeEvolutions，仅叠加朱砂留痕，绝不改写母图原名）
  if (allowCrossEraHistory !== false && Array.isArray(eraCanons) && eraCanons.length > 0) {
    const findNodeByHint = (nodesList, hints) => {
      for (const h of hints) {
        const clean = String(h || '').trim();
        if (!clean || clean.length < 2) continue;
        const hit = (nodesList || []).find((n) => {
          const names = [n.name, ...(Array.isArray(n.names) ? n.names : [])].filter(Boolean);
          return names.some((nm) => nm.includes(clean) || clean.includes(nm));
        });
        if (hit) return hit.id;
      }
      return null;
    };

    for (const canon of eraCanons) {
      if (!canon || !Array.isArray(canon.placeEvolutions)) continue;
      const clanName = canon.familyFate?.clanName || '旧族';
      const isWastelandCanon = canon.targetEra === 'wasteland' || cardId === 'jinhe.wasteland.torch';
      for (const pe of canon.placeEvolutions) {
        if (!pe || !pe.modernName) continue;
        const rawNodeId = String(pe.atlasNodeId || '').trim();
        let targetLayer = null;
        let targetNodeId = null;
        if (rawNodeId) {
          if (countyIds.has(rawNodeId)) { targetLayer = 'county'; targetNodeId = rawNodeId; }
          else if (surfaceIds.has(rawNodeId)) { targetLayer = 'surface'; targetNodeId = rawNodeId; }
          else if (underIds.has(rawNodeId)) { targetLayer = 'underground'; targetNodeId = rawNodeId; }
          else if (planetIds.has(rawNodeId)) { targetLayer = 'planet'; targetNodeId = rawNodeId; }
          else if (worldIds.has(rawNodeId)) { targetLayer = 'world'; targetNodeId = rawNodeId; }
        }
        if (!targetNodeId) {
          const hints = [pe.modernName, pe.originName, pe.areaHint];
          if (isWastelandCanon) {
            const hitSurf = findNodeByHint(atlas?.surface, hints);
            if (hitSurf) { targetLayer = 'surface'; targetNodeId = hitSurf; }
          }
          if (!targetNodeId) {
            const hitCounty = findNodeByHint(atlas?.places, hints);
            if (hitCounty) { targetLayer = 'county'; targetNodeId = hitCounty; }
          }
          if (!targetNodeId) {
            if (isWastelandCanon && surfaceIds.has('town_hall')) {
              targetLayer = 'surface'; targetNodeId = 'town_hall';
            } else if (countyIds.has('xihe_dyke')) {
              targetLayer = 'county'; targetNodeId = 'xihe_dyke';
            }
          }
        }
        if (targetLayer && targetNodeId) {
          addStamp(targetLayer, targetNodeId, {
            kind: 'era_canon',
            label: `岁月遗迹 · ${clanName}`,
            text: `${pe.modernName}${pe.description ? `：${pe.description}` : ''}`,
            entityId: pe.id || canon.canonKey || pe.modernName,
            canonKey: canon.canonKey || '',
          });
        }
      }
    }
  }

  // 4. 探索迷雾可见集合（创作者全览 vs 玩家迷雾）
  const seeds = DEFAULT_FOG_SEEDS[cardId] || DEFAULT_FOG_SEEDS['jinhe.modern.county'];
  const exploredSet = new Set(exploredNodeIds || []);
  const visibleByLayer = {};

  for (const layer of ATLAS_LAYERS) {
    const nodes = getLayerNodes(atlas, layer.id);
    if (layer.id === 'world') {
      // 现代、民国及历史东亚 20 区属于公共地理；废土卡与六点势力图(0/7/9/11)沿用探索迷雾，防止靠切年代绕过废土迷雾。
      const isPublicEastAsia =
        cardId !== 'jinhe.wasteland.torch' &&
        (modernMap(atlas, volumeIndex) ||
          Boolean(periodOf(atlas, volumeIndex)) ||
          [2, 5, 6, 8].includes(volumeIndex));
      const vis = new Set();
      if (creatorFullView) {
        for (const n of atlas.geography.macro || []) vis.add(n.id);
        for (const n of nodes) vis.add(n.id);
      } else if (isPublicEastAsia) {
        for (const n of atlas.geography.macro || []) vis.add(n.id);
      }
      for (const id of [...(seeds.world || []), ...exploredSet, ...stampsByLayer.world.keys()]) {
        vis.add(id);
      }
      visibleByLayer.world = vis;
      continue;
    }
    if (creatorFullView || layer.id === 'overview' || atlas.cartography[layer.id]) {
      visibleByLayer[layer.id] = new Set(nodes.map((n) => n.id));
      continue;
    }
    const vis = new Set(seeds[layer.id] || []);
    for (const id of exploredSet) {
      if (nodes.some((n) => n.id === id)) vis.add(id);
    }
    for (const stampedId of stampsByLayer[layer.id].keys()) {
      vis.add(stampedId);
    }
    visibleByLayer[layer.id] = vis;
  }

  return {
    creatorFullView: Boolean(creatorFullView),
    stampsByLayer,
    visibleByLayer,
    packNodesByLayer,
  };
}

/**
 * 分时代全图关键词检索（受探索迷雾约束，未发现地点不会在玩家检索中剧透）
 */
export function searchAtlasNodes({
  atlas,
  query = '',
  layerFilter = null,
  zoneFilter = '',
  cardId = null,
  volumeIndex = getWorldVolumeForCard(cardId),
  overlayState = null,
  campusStage = 0,
  luanhongUnlocked = false,
}) {
  const q = String(query || '').trim().toLowerCase();
  const hits = [];

  for (const layer of ATLAS_LAYERS) {
    if (!mapLayers(atlas,volumeIndex).includes(layer.id)) continue;
    if (!q && layerFilter && layer.id !== layerFilter) continue;
    const nodes = nodesForMap(atlas, layer.id, volumeIndex);
    const visSet = overlayState?.visibleByLayer?.[layer.id] || null;
    for (const n of nodes) {
      if (visSet && !visSet.has(n.id)) continue;
      if (!q && layer.id === 'county' && zoneFilter && n.zone !== zoneFilter) continue;
      const displayName = resolveNodeDisplayName(atlas, layer.id, n, volumeIndex, {
        cardId,
        campusStage,
        luanhongUnlocked,
      });
      const zoneName = n.zone ? resolveZoneDisplayName(atlas, n.zone, volumeIndex) : '';
      if (q) {
        const hay = mapKeywords(atlas, layer.id, n, volumeIndex, displayName, zoneName)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const stamps = overlayState?.stampsByLayer?.[layer.id]?.get(n.id) || [];
      hits.push({
        layerId: layer.id,
        layerLabel: layer.id==='world' && volumeIndex===0?'废土势力图':layer.label,
        node: n,
        displayName,
        zoneName,
        stampCount: stamps.length,
      });
    }
  }
  return hits;
}

/**
 * E1 地图叠加保护：本卡据点与自建地只作叠加，绝不覆盖或改名母图公共地点
 */
export function mergeCardOverlayPlaces({
  atlas,
  customPlaces = [],
  layerId = 'county',
  volumeIndex = 1,
} = {}) {
  const baseNodes = nodesForMap(atlas, layerId, volumeIndex).map((n) => ({ ...n, isPublicMotherMap: true }));
  const publicIds = new Set(baseNodes.map((n) => String(n.id || '')));
  for (const p of atlas?.places || []) {
    if (p?.id) publicIds.add(String(p.id));
  }

  const overlayNodes = [];
  const blockedPublicOverrides = [];
  const seenCustomIds = new Set();

  for (const raw of Array.isArray(customPlaces) ? customPlaces : []) {
    const id = String(raw?.id || '').trim();
    if (!id) continue;
    if (publicIds.has(id)) {
      blockedPublicOverrides.push({
        id,
        attemptedName: String(raw?.name || ''),
        reason: 'PUBLIC_NODE_IMMUTABLE',
      });
      continue;
    }
    if (seenCustomIds.has(id)) continue;
    seenCustomIds.add(id);
    overlayNodes.push({
      ...raw,
      id,
      name: String(raw?.name || id),
      source: 'card_overlay',
      isPublicMotherMap: false,
    });
  }

  return {
    ok: true,
    layerId,
    volumeIndex,
    publicNodes: baseNodes,
    overlayNodes,
    mergedNodes: [...baseNodes, ...overlayNodes],
    blockedPublicOverrides,
  };
}

/**
 * E1 只读路线建议：明确标记 advisoryOnly / teleportsPlayer: false，绝不自行传送玩家
 */
export function suggestAdvisoryRoute({ atlas, fromId, toId, season = '全部' } = {}) {
  const route = computeFullVoyageRoute(atlas, fromId, toId, season);
  return {
    ...route,
    advisoryOnly: true,
    teleportsPlayer: false,
    requiresCardConfirmation: true,
  };
}
