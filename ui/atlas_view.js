import { ensureStyleSheet } from '../core/style_loader.js';
import { nodesForMap, mapLayers, mapInfo, mapLinks, mapEditions, editionKey, modernMap, drawTerrain, earthView } from '../core/geography.js';
/**
 * 《金河万世舆图》活体分时代 SVG 交互画布（零 innerHTML 纯 DOM / SVG 构造）
 *
 * 按时代显示地域、行政区、街巷或废土点位。地图年代仅影响浏览。
 * 叠层能力：
 *   - 探索迷雾（玩家默认） ⇄ 创作者全览（独立开关）
 *   - 朱砂留痕层（跨世石碑 + 本局太史令卷宗 + 时间胶囊）
 *   - 远洋航季最短路线高亮（含日出岬 ↔ 归帆礁图边回环）
 *   - 跨层下钻与全图搜索（受迷雾与乱红防剧透总闸双重约束）
 */

import {
  ATLAS_LAYERS,
  buildAtlasOverlayState,
  computeFullVoyageRoute,
  getDefaultLayerForCard,
  getWorldVolumeForCard,
  loadAtlasData,
  resolveNodeDisplayName,
  resolveZoneDisplayName,
  searchAtlasNodes,
} from '../core/atlas_engine.js';
import { exploredScopeKey } from '../core/store.js';
import { createCountyAerialMapView } from './county_aerial_map.js';
import { fillActiveComposer } from './composer_bridge.js';
import { resolvePluginAssetUrl as resolveCdnAssetUrl } from '../core/v3_contracts.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== null && v !== undefined && v !== false) {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function s(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== null && v !== undefined && v !== false) {
      node.setAttribute(k, String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function pointsToPath(pts, closed = false) {
  if (!pts || !pts.length) return '';
  const body = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
  return closed ? `${body} Z` : body;
}

export function createAtlasView({ api, getSession, toast }) {
  let renderSeq = 0;
  let state = {
    initializedForSession: null,
    layerId: 'planet',
    activeLocalMapId: '',
    selectedSpotId: '',
    localMapZoom: 1,
    localMapZoneFilter: '',
    localMapLighting: 'auto', // 'auto' | 'day' | 'night'
    volumeIndex: 1,
    volume: 1,
    edition: 'auto',
    selectedNodeId: 'jinhe',
    destPortId: 'mirror',
    season: '全部',
    zoneFilter: '',
    searchQuery: '',
    creatorFullView: false,
    showStamps: true,
    showActors: true,
    showAllLabels: false,
    universeOverlayId: '',
    zoom: 1,
    countyAerialMode: false,
  };

  const countyAerialView = createCountyAerialMapView({
    api,
    toast,
    onDraftPrompt: (promptText, btn, resetLabel) => draftAtlasPrompt(promptText, btn, resetLabel),
  });

  function resolvePluginAssetUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^(?:https?:\/\/|\/(?!\/)|blob:|data:image\/)/i.test(s)) return s;
    if (/^assets\//i.test(s)) {
      return resolveCdnAssetUrl(s);
    }
    return '';
  }

  function isNightTimeText(timeText) {
    const s = String(timeText || '').trim();
    if (!s) return false;
    if (/(夜晚|深夜|凌晨|午夜|半夜|晚间|夜里|入夜|子时|亥时|丑时)/.test(s)) return true;
    const m = s.match(/(?:^|[^\d])(\d{1,2})\s*[:：]\s*\d{2}/);
    if (m) {
      const hour = Number(m[1]);
      if (Number.isFinite(hour) && (hour >= 19 || hour < 6)) return true;
    }
    return false;
  }

  function draftAtlasPrompt(promptText, btn, resetLabel) {
    const ok = fillActiveComposer(promptText, { append: true, focus: true });
    if (ok && btn) {
      btn.textContent = '已拟入 ✓';
      setTimeout(() => { btn.textContent = resetLabel; }, 1600);
    }
    return ok;
  }

  function matchActorsToNodes(nodes, actors, atlas, layerId, volumeIndex, sess, placeDirectory = []) {
    const byNode = new Map();
    const matchedList = [];
    if (!Array.isArray(nodes) || !nodes.length || !Array.isArray(actors) || !actors.length) {
      return { byNode, matchedList };
    }
    const visOpts = {
      cardId: sess?.cardId,
      campusStage: sess?.campusStage ?? 0,
      luanhongUnlocked: Boolean(sess?.luanhongUnlocked),
    };
    const nodeById = new Map();
    const nodeIndex = nodes.map((node) => {
      const displayName = resolveNodeDisplayName(atlas, layerId, node, volumeIndex, visOpts);
      const zoneName = node.zone ? resolveZoneDisplayName(atlas, node.zone, volumeIndex) : '';
      const aliases = Array.isArray(node.aliases) ? node.aliases.filter(Boolean) : [];
      const item = { node, displayName, zoneName, aliases };
      nodeById.set(node.id, item);
      return item;
    });
    const dirList = Array.isArray(placeDirectory) ? placeDirectory : [];
    const resolveDirectoryAtlasItem = (rawText) => {
      if (!rawText || !dirList.length) return null;
      const hit = dirList.find(
        (p) => p?.atlasNodeId && p?.name && (rawText === p.name || rawText.includes(p.name) || p.name.includes(rawText)),
      );
      return hit?.atlasNodeId ? nodeById.get(hit.atlasNodeId) || null : null;
    };

    for (const actor of actors) {
      if (!actor?.name) continue;
      const rawLoc = String(actor.profile?.location || (actor.present ? sess?.placeName : '') || actor.profile?.frequentPlaces?.[0] || '').trim();
      if (!rawLoc) continue;
      let best = resolveDirectoryAtlasItem(rawLoc);
      let bestScore = best ? 92 : 0;
      if (!best) {
        for (const item of nodeIndex) {
          let score = 0;
          if (item.displayName && rawLoc === item.displayName) score = 100;
          else if (item.node.name && rawLoc === item.node.name) score = 96;
          else if (item.displayName && item.displayName.length >= 2 && (rawLoc.includes(item.displayName) || item.displayName.includes(rawLoc))) score = 82;
          else if (item.node.name && item.node.name.length >= 2 && (rawLoc.includes(item.node.name) || item.node.name.includes(rawLoc))) score = 78;
          else if (item.aliases.some((al) => al.length >= 2 && (rawLoc.includes(al) || al.includes(rawLoc)))) score = 70;
          else if (item.zoneName && item.zoneName.length >= 2 && rawLoc.includes(item.zoneName)) score = item.node.pin ? 48 : 36;
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
      }
      if (best && bestScore >= 36) {
        const list = byNode.get(best.node.id) || [];
        list.push({ ...actor, resolvedLocation: rawLoc });
        byNode.set(best.node.id, list);
        matchedList.push({ actor, node: best.node, displayName: best.displayName, location: rawLoc });
      }
    }
    return { byNode, matchedList };
  }

  function ensureCardDefaults(sess, localMaps = []) {
    const cid = sess.cardId || 'jinhe.modern.county';
    const sessionScope = `${cid}::${sess.chatKey || 'standalone'}::${sess.branchKey || 'b.main'}`;
    if (state.initializedForSession === sessionScope) return;
    state.initializedForSession = sessionScope;
    state.volumeIndex = state.volume = getWorldVolumeForCard(cid);
    state.edition = 'auto';
    state.searchQuery = '';
    state.creatorFullView = false;
    state.showAllLabels = false;
    state.universeOverlayId = '';
    state.zoom = 1;
    state.localMapZoom = 1;
    state.localMapZoneFilter = '';
    const defaultLocal = (Array.isArray(localMaps) ? localMaps : []).find((m) => m?.defaultOpen) || null;
    state.activeLocalMapId = defaultLocal ? defaultLocal.id : '';
    state.selectedSpotId = defaultLocal?.spots?.[0]?.placeId || '';
    state.countyAerialMode = cid === 'jinhe.modern.county' && !state.activeLocalMapId;
    state.layerId = getDefaultLayerForCard(cid);
    state.zoneFilter = '';
    if (state.layerId === 'planet') state.selectedNodeId = 'jinhe';
    else if (state.layerId === 'world') state.selectedNodeId = 'rusttown';
    else if (state.layerId === 'surface') state.selectedNodeId = 'town_hall';
    else if (state.layerId === 'underground') state.selectedNodeId = 'u1';
    else state.selectedNodeId = cid === 'jinhe.ancient.family' ? 'xihe_dyke' : cid === 'jinhe.modern.campus' ? 'university_town_gate' : 'night_market';
  }

  function buildSvgCanvas(atlas, overlay, sess, onSelectNode, actorsByNode = new Map()) {
    const { layerId, volumeIndex, selectedNodeId, destPortId, season, zoneFilter, showStamps, showActors } = state;
    const isOverview = layerId === 'overview';
    const isPlanet = layerId === 'planet' || isOverview;
    const vbW = isPlanet ? 1200 : 640;
    const vbH = isPlanet ? 660 : 320;
    const svg = s('svg', {
      viewBox: `0 0 ${vbW} ${vbH}`,
      class: 'jh-atlas-svg',
      'data-layer':layerId,
      'data-scale':state.zoom,
      role: 'img',
      'aria-label': `金河万世舆图 · ${layerId==='world' && volumeIndex===0?'废土势力图':ATLAS_LAYERS.find((l) => l.id === layerId)?.label || layerId}`,
    });

    drawTerrain(atlas, layerId, volumeIndex, (tag, attrs) => svg.appendChild(s(tag,attrs)), { drawNodes: false });
    const realMap = earthView(layerId,volumeIndex);
    if (layerId === 'planet') {
      const visPlanetForRoutes = overlay.visibleByLayer.planet;
      const routePlan =
        visPlanetForRoutes.has(selectedNodeId) && visPlanetForRoutes.has(destPortId)
          ? computeFullVoyageRoute(atlas, selectedNodeId, destPortId, season)
          : null;
      const portMap = new Map((atlas.planet || []).map((p) => [p.id, p]));
      const chainPairs = new Set();
      if (routePlan?.chain) {
        for (let i = 0; i < routePlan.chain.length - 1; i += 1) {
          chainPairs.add(`${routePlan.chain[i]}::${routePlan.chain[i + 1]}`);
          chainPairs.add(`${routePlan.chain[i + 1]}::${routePlan.chain[i]}`);
        }
      }

      for (const r of atlas.routes || []) {
        const pa = portMap.get(r.a);
        const pb = portMap.get(r.b);
        if (!pa || !pb) continue;
        const seasonOk = season === '全部' || r.season === '四季' || r.season.includes(season);
        if(!visPlanetForRoutes.has(r.a) || !visPlanetForRoutes.has(r.b)) continue;
        const onPath = chainPairs.has(`${r.a}::${r.b}`);
        const segs = Array.isArray(r.segments) && r.segments.length
          ? r.segments
          : r.wrap
            ? [[[pa.x, pa.y], [0, 360]], [[1200, 360], [pb.x, pb.y]]]
            : [[[pa.x, pa.y], ...(r.via || []), [pb.x, pb.y]]];
        for (const seg of segs) {
          svg.appendChild(
            s('path', {
              d: pointsToPath(seg, false),
              fill: 'none',
              stroke: onPath ? '#ffdf76' : r.tag === '陆驿' ? '#9e472a' : '#e6d8ad',
              'stroke-width': onPath ? '4' : '1.7',
              'stroke-dasharray': onPath ? '' : '6 5',
              opacity: onPath ? '1' : seasonOk ? '0.68' : '0.16',
              'stroke-linejoin': 'round',
            }),
          );
        }
      }
    }

    const nodes = [
      ...nodesForMap(atlas, layerId, volumeIndex),
      ...((overlay.packNodesByLayer && overlay.packNodesByLayer[layerId]) || []),
    ];
    const visSet = overlay.visibleByLayer[layerId];
    const stampMap = overlay.stampsByLayer[layerId];

    for (const node of nodes) {
      if (layerId === 'county' && zoneFilter && node.zone !== zoneFilter) continue;
      const isVisible = visSet.has(node.id);
      const isSelected = node.id === selectedNodeId;
      const stamps = showStamps ? stampMap.get(node.id) || [] : [];
      const hasStamp = stamps.length > 0;
      const nodeActors = showActors && isVisible ? actorsByNode.get(node.id) || [] : [];
      const hasActor = nodeActors.length > 0;

      const cx = layerId === 'county' ? node.x * 6.4 : node.x;
      const cy = layerId === 'county' ? node.y * 3.2 : node.y;

      const g = s('g', {
        class: `jh-atlas-node${isSelected ? ' is-selected' : ''}${!isVisible ? ' is-fog' : ''}${hasActor ? ' has-actor' : ''}`,
        transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)})`,
        style: 'cursor:pointer;pointer-events:all',
        'data-node-id': node.id,
        'data-selected': String(isSelected),
        'data-stamped': String(hasStamp),
        'data-has-actor': String(hasActor),
        onClick: (e) => {
          e?.stopPropagation?.();
          onSelectNode(node.id);
        },
      });

      // 大面积透明点击热区，防止小圆点难以点中
      g.appendChild(
        s('circle', {
          class: 'jh-atlas-hit',
          r: isPlanet ? '26' : '16',
          fill: 'transparent',
          stroke: 'none',
          style: 'pointer-events:all;cursor:pointer',
        }),
      );

      if (realMap && isVisible && Number.isFinite(node.lx) && Number.isFinite(node.ly)) {
        if (layerId === 'planet') {
          g.appendChild(s('line', { x1: 0, y1: 0, x2: node.lx - cx, y2: node.ly - cy, stroke: '#8d9c82', 'stroke-width': 1 }));
        } else {
          g.appendChild(s('line', { x1: 0, y1: 0, x2: node.lx - cx, y2: node.ly - cy, stroke: '#fff9dd', 'stroke-width': layerId === 'world' ? 1.5 : 2, opacity: '0.72' }));
          g.appendChild(s('line', { x1: 0, y1: 0, x2: node.lx - cx, y2: node.ly - cy, stroke: '#354f4f', 'stroke-width': layerId === 'world' ? 0.6 : 1 }));
        }
      }
      // 朱砂留痕光环
      if (hasStamp && isVisible) {
        g.appendChild(
          s('circle', {
            r: isPlanet ? '15' : '10',
            fill: 'rgba(168,36,28,0.18)',
            stroke: '#b3261e',
            'stroke-width': isPlanet ? '2.2' : '1.6',
          }),
        );
      }
      // 实时人物行踪光环
      if (hasActor) {
        g.appendChild(
          s('circle', {
            r: isPlanet ? '12' : '8.5',
            fill: 'rgba(217,119,6,0.22)',
            stroke: '#d97706',
            'stroke-width': isPlanet ? '2.2' : '1.7',
            'stroke-dasharray': '3 2',
          }),
        );
      }

      // 3D 立柱光束（在 3D 沙盘下选中点或有在场人物的点升起立柱信标）
      if (state.is3D && isVisible && (isSelected || hasActor)) {
        const beamH = isPlanet ? 42 : 26;
        g.appendChild(
          s('line', {
            x1: 0,
            y1: 0,
            x2: 0,
            y2: -beamH,
            stroke: isSelected ? '#ff6ba3' : '#fbbf24',
            'stroke-width': isPlanet ? '3' : '2',
            opacity: '0.88',
          }),
        );
        g.appendChild(
          s('circle', {
            cx: 0,
            cy: -beamH,
            r: isPlanet ? '5.5' : '3.8',
            fill: isSelected ? '#ff4785' : '#f59e0b',
            stroke: '#fff7e8',
            'stroke-width': '1.4',
          }),
        );
      }

      // 节点本体
      const r = isPlanet ? (node.id === 'jinhe' ? 6 : 4) : realMap ? 2.9 : layerId === 'county' ? (node.pin || isSelected || hasStamp || hasActor ? 4.8 : 3.2) : 6.5;
      g.appendChild(
        s('circle', {
          r,
          fill: !isVisible
            ? '#6c7c7b'
            : isSelected
              ? '#b3261e'
              : hasActor
                ? '#d97706'
                : hasStamp
                  ? '#c83e2b'
                  : isPlanet
                    ? '#17384d'
                    : '#245246',
          stroke: !isVisible ? '#9db0ae' : '#fff6de',
          'stroke-width': isSelected ? '2.5' : '1.4',
          opacity: isVisible ? '1' : '0.42',
        }),
      );

      // 文本标签（探索迷雾下隐藏未发现点名；开启「全部地名」时展示所有可见点名，否则县城全览仅展示选中/有人物/有留痕/关键点防拥挤）
      const showLabel =
        isVisible &&
        (state.showAllLabels ||
          isSelected ||
          hasActor ||
          hasStamp ||
          layerId !== 'county' ||
          Boolean(zoneFilter) ||
          (Boolean(node.pin) && !state.creatorFullView));
      if (showLabel) {
        const displayName = resolveNodeDisplayName(atlas, layerId, node, volumeIndex, {
          cardId: sess.cardId,
          campusStage: sess.campusStage ?? 0,
          luanhongUnlocked: Boolean(sess.luanhongUnlocked),
        });
        const actorTag = hasActor
          ? `·${nodeActors[0].name}${nodeActors.length > 1 ? `等${nodeActors.length}人` : ''}`
          : '';
        g.appendChild(
          s('text', {
            x: realMap ? node.lx - cx : 0,
            y: realMap ? node.ly - cy + (isPlanet ? 5 : 3) : -9,
            'text-anchor': 'middle',
            'font-size': isPlanet ? '16' : layerId === 'county' ? (state.showAllLabels ? '8.5' : '10') : '12',
            'font-weight': isSelected || hasActor || hasStamp ? '700' : '500',
            fill: hasActor ? '#92400e' : volumeIndex === 0 || isPlanet ? '#fff6dd' : '#1b362f',
            stroke: volumeIndex === 0 || isPlanet ? '#132634' : '#fff8e7',
            'stroke-width': isPlanet ? '3.5' : '2.6',
            'paint-order': 'stroke',
            text: `${displayName}${hasStamp ? '〔印〕' : ''}${actorTag}`,
          }),
        );
      }
      svg.appendChild(g);
    }

    if (layerId === 'county') {
      // 点位密集时按 选中 > 实时人物 > 朱砂留痕 > 普通 严格排序，避免关键标签被误删。
      const used = [];
      const rank = (el) =>
        el.dataset.selected === 'true'
          ? 3
          : el.dataset.hasActor === 'true'
            ? 2
            : el.dataset.stamped === 'true'
              ? 1
              : 0;
      for (const g of [...svg.querySelectorAll('g[data-selected]')].sort((a, b) => rank(b) - rank(a))) {
        const label = g.querySelector('text');
        if (!label) continue;
        const [x,y] = (g.getAttribute('transform')?.match(/-?[\d.]+/g) || [0, 0]).map(Number);
        const half = label.textContent.length * (state.showAllLabels ? 4.3 : 5.1);
        const left = Math.max(half+3,Math.min(637-half,x));
        label.setAttribute('x',left-x);
        if (!state.showAllLabels) {
          if (used.some(p=>Math.abs(y-p.y)<14 && Math.abs(left-p.x)<half+p.half+4)) label.remove();
          else used.push({x:left,y,half});
        }
      }
    }
    return svg;
  }

  async function renderInto(container) {
    const mySeq = ++renderSeq;
    const sess = getSession();

    let atlas;
    try {
      atlas = await loadAtlasData();
    } catch (err) {
      if (mySeq !== renderSeq) return;
      container.textContent = '';
      container.appendChild(
        h('div', { className: 'jh-card' }, [
          h('div', { className: 'jh-card-title', text: '《金河万世舆图》加载失败' }),
          h('div', { className: 'jh-muted', text: `请确认插件目录中存在 data/atlas_v1.json（${err.message}）。` }),
        ]),
      );
      return;
    }

    const [landmarksRes, vaultRes, settings, universesRes, packContentRes, wanxiangRes] = await Promise.all([
      api.landmarks.resolve({ cardId: sess.cardId, chatKey: sess.chatKey, branchKey: sess.branchKey }),
      api.memoryVault?.get
        ? api.memoryVault.get({
            cardId: sess.cardId,
            chatKey: sess.chatKey || 'standalone',
            branchKey: sess.branchKey || 'b.main',
            liveMessages: sess.messages || null,
          })
        : Promise.resolve(null),
      api.store.getSettings(),
      api.multiverse?.listUniverses ? api.multiverse.listUniverses({ includeArchived: false }) : Promise.resolve({ ok: true, data: [] }),
      api.packs?.getActiveContent ? api.packs.getActiveContent({ cardId: sess.cardId }) : Promise.resolve({ ok: true, data: { places: [] } }),
      api.wanxiang?.buildSnapshot ? Promise.resolve(api.wanxiang.buildSnapshot()).catch(() => null) : Promise.resolve(null),
      // 普通抽屉也能独立进舆图。先加载航拍图与针脚样式，避免首次显示原图尺寸。
      sess.cardId === 'jinhe.modern.county' ? ensureStyleSheet('immersive').catch(() => null) : null,
    ]);
    if (mySeq !== renderSeq) return;
    container.textContent = '';
    const liveActors = wanxiangRes?.ok
      ? Array.isArray(wanxiangRes.data?.actors)
        ? wanxiangRes.data.actors
        : [...(wanxiangRes.data?.cast || []), ...(wanxiangRes.data?.offStageCast || [])]
      : [];
    const placeDirectory = wanxiangRes?.ok && Array.isArray(wanxiangRes.data?.placeDirectory)
      ? wanxiangRes.data.placeDirectory
      : [];
    const localMaps = wanxiangRes?.ok && Array.isArray(wanxiangRes.data?.localMaps)
      ? wanxiangRes.data.localMaps
      : [];
    const customLocalMapUrls = settings.localMapImageUrls && typeof settings.localMapImageUrls === 'object'
      ? settings.localMapImageUrls
      : {};
    const customLocalMapNightUrls = settings.localMapNightImageUrls && typeof settings.localMapNightImageUrls === 'object'
      ? settings.localMapNightImageUrls
      : {};
    ensureCardDefaults(sess, localMaps);
    if (state.activeLocalMapId && !localMaps.some((m) => m.id === state.activeLocalMapId)) {
      state.activeLocalMapId = '';
    }
    const activeLocalMap = state.activeLocalMapId
      ? localMaps.find((m) => m.id === state.activeLocalMapId) || null
      : null;

    // 将结构化记忆表 v2 中的地点事件与世界格局变化转为舆图朱砂留痕
    const vf = vaultRes?.data?.filtered || { events: [], world: [] };
    const vaultChronicles = [
      ...(vf.events || [])
        .filter((ev) => ev.place || ev.title)
        .map((ev) => ({
          id: ev.id,
          truthText: `${ev.title}：${ev.detail}`,
          anchors: [ev.place, ...(ev.actors || [])].filter(Boolean),
          placeId: ev.place || '',
          voided: false,
        })),
      ...(vf.world || []).map((w) => ({
        id: w.id,
        truthText: `${w.topic}：${w.state}`,
        anchors: [w.topic].filter(Boolean),
        placeId: w.topic || '',
        voided: false,
      })),
    ];

    const activeUniverses = universesRes?.ok && Array.isArray(universesRes.data) ? universesRes.data : [];
    if (state.universeOverlayId && !activeUniverses.some((u) => u.id === state.universeOverlayId)) {
      state.universeOverlayId = '';
    }

    const exploreKey = exploredScopeKey(sess.cardId || 'none', sess.chatKey || 'standalone', sess.branchKey || 'b.main');
    const ownExploredIds = settings.exploredNodesByChat?.[exploreKey] || [];
    const selectedUniverse = state.universeOverlayId
      ? activeUniverses.find((u) => u.id === state.universeOverlayId) || null
      : null;
    // 跨卡宇宙联查仅做只读探索点位并集叠加，绝不改写当前分支的独立探索记录，且仍受乱红 0 阶段防剧透总闸约束
    const exploredIds = selectedUniverse
      ? [...new Set([...ownExploredIds, ...(selectedUniverse.exploredNodeIds || [])])]
      : ownExploredIds;
    const packPlaces = packContentRes?.ok && Array.isArray(packContentRes.data?.places) ? packContentRes.data.places : [];
    const overlay = buildAtlasOverlayState({
      atlas,
      cardId: sess.cardId || 'jinhe.modern.county',
      landmarks: landmarksRes.data || [],
      chronicles: vaultChronicles,
      capsules: settings.capsules || [],
      packPlaces,
      exploredNodeIds: exploredIds,
      creatorFullView: state.creatorFullView,
      volumeIndex: state.volumeIndex,
      campusStage: sess.campusStage ?? 0,
      luanhongUnlocked: Boolean(sess.luanhongUnlocked),
    });

    // 确保当前选中节点存在于当前层
    const layers = mapLayers(atlas,state.volumeIndex);
    if (!layers.includes(state.layerId)) state.layerId = 'world';
    const layerAllNodes = [
      ...nodesForMap(atlas, state.layerId, state.volumeIndex),
      ...((overlay.packNodesByLayer && overlay.packNodesByLayer[state.layerId]) || []),
    ];
    const actorLocMap = matchActorsToNodes(layerAllNodes, liveActors, atlas, state.layerId, state.volumeIndex, sess, placeDirectory);
    const currentNodes = layerAllNodes.filter(n => !state.zoneFilter || state.layerId !== 'county' || n.zone === state.zoneFilter);
    if (!currentNodes.some((n) => n.id === state.selectedNodeId) && currentNodes.length) {
      state.selectedNodeId = currentNodes[0].id;
    }
    const selectedNode = currentNodes.find((n) => n.id === state.selectedNodeId) || currentNodes[0];

    // 顶部控制条：分时代页签 + 12 卷世界卷 + 探索迷雾/全览开关 + 朱砂留痕开关
    const volSelect = h(
      'select',
      {
        className: 'jh-select',
        'aria-label': '切换世界卷',
        onChange: (e) => {
          state.volumeIndex = state.volume = Number(e.target.value) || 0;
          state.edition = 'auto';
          state.zoneFilter = state.searchQuery = '';
          renderInto(container);
        },
      },
      (atlas.worldNames || []).map((w, idx) =>
        h('option', { value: idx, text: `${w[0]} · ${w[1]}`, selected: idx === state.volume }),
      ),
    );

    const layerBadgeIcons = {
      overview: '🌍 ',
      planet: '⚓ ',
      world: '🗺 ',
      region: '🏛 ',
      prefecture: '🏙 ',
      territory: '🏘 ',
      period: '🛤 ',
      county: '🏮 ',
      surface: '⚙ ',
      underground: '🕳 ',
    };

    const toolbar = h('div', { className: 'jh-card' }, [
      h('div', { className: 'jh-setting-row' }, [
        h('div', { className: 'jh-card-title', text: '万世舆图 · 大世界与县城切换' }),
        volSelect,
        h('select', {className:'jh-select','aria-label':'地图年代', onChange:e=>{
          state.edition=e.target.value;
          state.volumeIndex=editionKey(state.volume,state.edition);
          state.zoneFilter = state.searchQuery = '';
          renderInto(container);
        }}, mapEditions(atlas).map(([value,text])=>h('option',{value,text,selected:state.edition===value}))),
      ]),
      h('div', { className: 'jh-atlas-layer-strip', role: 'tablist', 'aria-label': '切换地图层级' }, [
        h('span', { className: 'jh-atlas-layer-lbl', text: '切换地图范围：' }),
        ...(sess.cardId === 'jinhe.modern.county'
          ? [
              h('button', {
                type: 'button',
                className: `jh-btn jh-atlas-layer-btn${state.countyAerialMode && !activeLocalMap ? ' jh-btn-primary' : ''}`,
                'data-atlas-layer': 'county_aerial',
                text: '📸 金河县真实航拍地图',
                onClick: () => {
                  state.activeLocalMapId = '';
                  state.countyAerialMode = true;
                  renderInto(container);
                },
              }),
            ]
          : []),
        ...ATLAS_LAYERS.filter(l=>layers.includes(l.id)).map((l) =>
          h('button', {
            type: 'button',
            className: `jh-btn jh-atlas-layer-btn${!activeLocalMap && !state.countyAerialMode && state.layerId === l.id ? ' jh-btn-primary' : ''}`,
            'data-atlas-layer': l.id,
            text: `${layerBadgeIcons[l.id] || ''}${l.id==='world' && state.volumeIndex===0?'废土势力图':l.label}`,
            onClick: () => {
              state.activeLocalMapId = '';
              state.countyAerialMode = false;
              state.layerId = l.id;
              state.zoneFilter = '';
              const first = nodesForMap(atlas,l.id,state.volumeIndex).find(n=>n.id==='rusttown') || nodesForMap(atlas,l.id,state.volumeIndex)[0];
              if (first) state.selectedNodeId = first.id;
              renderInto(container);
            },
          }),
        ),
        ...localMaps.map((lm) =>
          h('button', {
            type: 'button',
            className: `jh-btn jh-atlas-layer-btn${activeLocalMap?.id === lm.id ? ' jh-btn-primary' : ''}`,
            text: `🗺 ${lm.title}`,
            onClick: () => {
              state.countyAerialMode = false;
              state.activeLocalMapId = lm.id;
              state.selectedSpotId = lm.spots?.[0]?.placeId || '';
              state.localMapZoneFilter = '';
              renderInto(container);
            },
          }),
        ),
      ]),
      h('div', { className: 'jh-atlas-tools-strip' }, [
        ...(!activeLocalMap && !state.countyAerialMode ? [
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: state.zoom === 1 ? '🔍 放大 (150%)' : state.zoom === 1.5 ? '🔍 放大 (200%)' : '🔍 复原 (100%)',
            onClick: () => {
              state.zoom = state.zoom === 1 ? 1.5 : state.zoom === 1.5 ? 2 : 1;
              renderInto(container);
            },
          }),
        ] : []),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${state.creatorFullView ? ' jh-btn-warn' : ''}`,
          text: state.creatorFullView ? '视野：创作者全览' : '视野：玩家探索迷雾',
          onClick: () => {
            state.creatorFullView = !state.creatorFullView;
            renderInto(container);
          },
        }),
        h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: state.showStamps ? '朱砂留痕：开' : '朱砂留痕：关',
          onClick: () => {
            state.showStamps = !state.showStamps;
            renderInto(container);
          },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${state.showActors ? ' jh-btn-primary' : ''}`,
          text: state.showActors ? `人物行踪：开（${actorLocMap.matchedList.length}）` : '人物行踪：关',
          onClick: () => {
            state.showActors = !state.showActors;
            renderInto(container);
          },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${state.showAllLabels ? ' jh-btn-primary' : ''}`,
          text: state.showAllLabels ? '全部地名：开' : '全部地名：关',
          onClick: () => {
            state.showAllLabels = !state.showAllLabels;
            renderInto(container);
          },
        }),
        ...(activeUniverses.length > 0
          ? [
              h(
                'select',
                {
                  className: 'jh-select',
                  'aria-label': '跨卡宇宙只读视野',
                  onChange: (e) => {
                    state.universeOverlayId = e.target.value;
                    renderInto(container);
                  },
                },
                [
                  h('option', { value: '', text: '视野：当前存档迷雾', selected: state.universeOverlayId === '' }),
                  ...activeUniverses.map((u) =>
                    h('option', {
                      value: u.id,
                      text: `跨卡宇宙联查 · ${u.name}（只读 ${u.totalExploredNodes ?? u.exploredNodeIds?.length ?? 0} 处）`,
                      selected: state.universeOverlayId === u.id,
                    }),
                  ),
                ],
              ),
            ]
          : []),
      ]),
    ]);
    container.appendChild(toolbar);

    // ── 金河县真实 2K 航拍可交互大地图（L1/L2/L3 + 实时营业时段 + 建筑与小妹交互） ──
    if (state.countyAerialMode && !activeLocalMap && sess.cardId === 'jinhe.modern.county') {
      const aerialHost = h('div', { className: 'jh-county-aerial-root' });
      container.appendChild(aerialHost);
      const timeText = String(wanxiangRes?.data?.meta?.timeText || sess?.timeText || '').trim();
      const currentPlaceName = String(sess?.placeName || wanxiangRes?.data?.meta?.placeName || '').trim();
      countyAerialView.renderInto(aerialHost, {
        scopeKey: exploreKey,
        timeText,
        currentPlaceName,
        liveActors,
        rerenderParent: () => renderInto(container),
      });
      return;
    }

    // ── 单卡 2.5D 实景局部地图专属渲染分支 ──
    if (activeLocalMap) {
      const spots = Array.isArray(activeLocalMap.spots) ? activeLocalMap.spots : [];
      const dirById = new Map(placeDirectory.map((p) => [p.id, p]));
      const dirByName = new Map(placeDirectory.map((p) => [p.name, p]));
      const enrichedSpots = spots.map((sp) => {
        const dir = dirById.get(sp.placeId) || dirByName.get(sp.name) || null;
        return {
          ...sp,
          desc: sp.desc || dir?.desc || '',
          frequentActors: Array.isArray(dir?.frequentActors) ? dir.frequentActors : [],
        };
      });
      const spotActorsMap = new Map();
      const actorSpotHits = [];
      const matchSpotByText = (locText) => {
        const t = String(locText || '').trim();
        if (!t) return null;
        return (
          enrichedSpots.find((sp) => t === sp.name || t === sp.placeId) ||
          enrichedSpots.find((sp) => t.includes(sp.name) || sp.name.includes(t)) ||
          enrichedSpots.find((sp) => {
            const parts = sp.name.split(/[··\s]+/).filter((p) => p.length >= 2);
            return parts.some((p) => t.includes(p));
          }) ||
          enrichedSpots.find((sp) => {
            const k = sp.name.slice(0, 3);
            return k.length >= 2 && t.includes(k);
          }) ||
          null
        );
      };
      for (const actor of liveActors) {
        if (!actor?.name) continue;
        const primaryLoc = String(actor.profile?.location || (actor.present ? sess?.placeName : '') || actor.profile?.frequentPlaces?.[0] || '').trim();
        const freqList = Array.isArray(actor.profile?.frequentPlaces) ? actor.profile.frequentPlaces : [];
        let hit = matchSpotByText(primaryLoc);
        let matchedLoc = primaryLoc;
        if (!hit && freqList.length > 0) {
          for (const fl of freqList) {
            const fHit = matchSpotByText(fl);
            if (fHit) {
              hit = fHit;
              matchedLoc = String(fl);
              break;
            }
          }
        }
        if (!hit) {
          hit = enrichedSpots.find((sp) => Array.isArray(sp.frequentActors) && sp.frequentActors.includes(actor.name)) || null;
          if (hit) matchedLoc = hit.name;
        }
        if (hit) {
          const arr = spotActorsMap.get(hit.placeId) || [];
          arr.push(actor);
          spotActorsMap.set(hit.placeId, arr);
          actorSpotHits.push({ actor, spot: hit, location: matchedLoc || hit.name });
        }
      }
      const curPlaceStr = String(sess?.placeName || wanxiangRes?.data?.meta?.placeName || '').trim();
      const currentPlayerSpot = curPlaceStr
        ? enrichedSpots.find((sp) => curPlaceStr === sp.name || curPlaceStr.includes(sp.name) || sp.name.includes(curPlaceStr)) || null
        : null;
      if (!enrichedSpots.some((sp) => sp.placeId === state.selectedSpotId)) {
        state.selectedSpotId = currentPlayerSpot?.placeId || enrichedSpots[0]?.placeId || '';
      }
      const selectedSpot = enrichedSpots.find((sp) => sp.placeId === state.selectedSpotId) || enrichedSpots[0] || null;

      const zones = Array.from(new Set(enrichedSpots.map((sp) => sp.zone).filter(Boolean)));
      const savedDayUrl = String(customLocalMapUrls[activeLocalMap.id] || '').trim();
      const savedNightUrl = String(customLocalMapNightUrls[activeLocalMap.id] || '').trim();
      const declaredDayUrl = resolvePluginAssetUrl(activeLocalMap.imageUrl);
      const fallbackDayUrl = resolvePluginAssetUrl(activeLocalMap.localFallbackUrl);
      const declaredNightUrl = resolvePluginAssetUrl(activeLocalMap.nightImageUrl);
      const fallbackNightUrl = resolvePluginAssetUrl(activeLocalMap.localNightFallbackUrl);

      const hasNightAsset = Boolean(resolvePluginAssetUrl(savedNightUrl) || declaredNightUrl || fallbackNightUrl);
      const autoIsNight = isNightTimeText(wanxiangRes?.data?.meta?.timeText || '');
      const effectiveNight =
        hasNightAsset &&
        (state.localMapLighting === 'night' || (state.localMapLighting === 'auto' && autoIsNight));
      const activeImgUrl = effectiveNight
        ? resolvePluginAssetUrl(savedNightUrl) || declaredNightUrl || fallbackNightUrl
        : resolvePluginAssetUrl(savedDayUrl) || declaredDayUrl || fallbackDayUrl;
      const fallbackChain = effectiveNight
        ? [fallbackNightUrl, resolvePluginAssetUrl(savedDayUrl) || declaredDayUrl, fallbackDayUrl].filter(Boolean)
        : [fallbackDayUrl].filter(Boolean);

      const lightLabel =
        state.localMapLighting === 'auto'
          ? `🌓 昼夜：自动（${effectiveNight ? '夜景' : '日景'}）`
          : state.localMapLighting === 'night'
            ? '☾ 夜景预览'
            : '☀ 日景预览';

      const subBar = h('div', { className: 'jh-card jh-localmap-bar' }, [
        h('div', { className: 'jh-row-actions' }, [
          ...(hasNightAsset
            ? [
                h('button', {
                  type: 'button',
                  className: `jh-btn jh-btn-xs${effectiveNight ? ' jh-btn-primary' : ''}`,
                  text: lightLabel,
                  title: '点击切换：跟随游戏时段自动昼夜 / 固定日景 / 固定夜景',
                  onClick: () => {
                    state.localMapLighting =
                      state.localMapLighting === 'auto'
                        ? 'night'
                        : state.localMapLighting === 'night'
                          ? 'day'
                          : 'auto';
                    renderInto(container);
                  },
                }),
              ]
            : []),
          h('span', { className: 'jh-muted', text: `缩放 ${Math.round(state.localMapZoom * 100)}%` }),
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '－',
            onClick: () => {
              state.localMapZoom = Math.max(1, Math.round((state.localMapZoom - 0.35) * 100) / 100);
              renderInto(container);
            },
          }),
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '＋',
            onClick: () => {
              state.localMapZoom = Math.min(2.2, Math.round((state.localMapZoom + 0.35) * 100) / 100);
              renderInto(container);
            },
          }),
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '100%',
            onClick: () => {
              state.localMapZoom = 1;
              renderInto(container);
            },
          }),
          h('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${state.localMapZoneFilter === '' ? ' jh-btn-primary' : ''}`,
            text: '全部分区',
            onClick: () => {
              state.localMapZoneFilter = '';
              renderInto(container);
            },
          }),
          ...zones.map((z) =>
            h('button', {
              type: 'button',
              className: `jh-btn jh-btn-xs${state.localMapZoneFilter === z ? ' jh-btn-primary' : ''}`,
              text: z,
              onClick: () => {
                state.localMapZoneFilter = state.localMapZoneFilter === z ? '' : z;
                renderInto(container);
              },
            }),
          ),
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '← 返回县城街巷',
            onClick: () => {
              state.activeLocalMapId = '';
              state.layerId = activeLocalMap.parentLayer || 'county';
              if (activeLocalMap.parentNodeId) state.selectedNodeId = activeLocalMap.parentNodeId;
              renderInto(container);
            },
          }),
        ]),
      ]);

      // 折叠式图床外链配置（支持日景 + 夜景双直链）
      const dayUrlInput = h('input', {
        type: 'url',
        className: 'jh-input',
        placeholder: '日景 2.5D 图床直链（如 https://pomf2.lain.la/f/xxx.jpg）',
        value: savedDayUrl || activeLocalMap.imageUrl || '',
      });
      const nightUrlInput = h('input', {
        type: 'url',
        className: 'jh-input',
        placeholder: '夜景 2.5D 图床直链（如 https://pomf2.lain.la/f/yyy.jpg）',
        value: savedNightUrl || activeLocalMap.nightImageUrl || '',
      });
      const urlStatus = h('div', {
        className: 'jh-muted',
        text: `当前模式：${effectiveNight ? '☾ 亮灯夜景' : '☀ 白天日景'} · 底图来源：${
          effectiveNight
            ? savedNightUrl
              ? '自定义夜景图床'
              : activeLocalMap.nightImageUrl
                ? '卡声明夜景图床'
                : '随包内置夜景图'
            : savedDayUrl
              ? '自定义日景图床'
              : activeLocalMap.imageUrl
                ? '卡声明日景图床'
                : '随包内置日景图'
        }`,
      });
      const urlDetails = h('details', { className: 'jh-localmap-url-box' }, [
        h('summary', { text: '🔗 图床外链设置（日景 / 夜景直链）' }),
        h('div', { className: 'jh-localmap-url-form' }, [
          dayUrlInput,
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '保存日景',
            onClick: async () => {
              const res = await api.atlas?.setLocalMapImageUrl?.({ mapId: activeLocalMap.id, url: dayUrlInput.value, variant: 'day' });
              if (res?.ok) {
                if (toast) toast(res.data?.url ? '已切换为自定义日景图床' : '已恢复默认日景底图');
                renderInto(container);
              } else if (toast) {
                toast(res?.error?.message || '链接校验失败');
              }
            },
          }),
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '恢复默认',
            onClick: async () => {
              const res = await api.atlas?.setLocalMapImageUrl?.({ mapId: activeLocalMap.id, url: '', variant: 'day' });
              if (res?.ok) {
                if (toast) toast('已恢复默认日景底图');
                renderInto(container);
              }
            },
          }),
        ]),
        h('div', { className: 'jh-localmap-url-form' }, [
          nightUrlInput,
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '保存夜景',
            onClick: async () => {
              const res = await api.atlas?.setLocalMapImageUrl?.({ mapId: activeLocalMap.id, url: nightUrlInput.value, variant: 'night' });
              if (res?.ok) {
                if (toast) toast(res.data?.url ? '已切换为自定义夜景图床' : '已恢复默认夜景底图');
                renderInto(container);
              } else if (toast) {
                toast(res?.error?.message || '链接校验失败');
              }
            },
          }),
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '恢复默认',
            onClick: async () => {
              const res = await api.atlas?.setLocalMapImageUrl?.({ mapId: activeLocalMap.id, url: '', variant: 'night' });
              if (res?.ok) {
                if (toast) toast('已恢复默认夜景底图');
                renderInto(container);
              }
            },
          }),
        ]),
        urlStatus,
      ]);
      subBar.appendChild(urlDetails);
      container.appendChild(subBar);

      const shortSpotLabel = (rawName) => {
        const clean = String(rawName || '').trim();
        if (!clean) return '';
        const parts = clean.split('·').map((s) => s.trim()).filter(Boolean);
        const core = parts.length > 1 ? parts[parts.length - 1] : clean;
        return core.length > 7 ? `${core.slice(0, 6)}…` : core;
      };

      const actorBarLabel =
        sess?.cardId === 'jinhe.modern.carnation'
          ? '会所实时行踪'
          : sess?.cardId === 'jinhe.modern.campus'
            ? '校园实时行踪'
            : '实时行踪';

      const actorQuickBar =
        state.showActors && actorSpotHits.length > 0
          ? (() => {
              const details = h('details', { className: 'jh-card jh-atlas-actor-details' });
              if (actorSpotHits.length <= 8) details.setAttribute('open', 'open');
              const presentCount = actorSpotHits.filter((m) => m.actor.present).length;
              const summaryText = presentCount > 0
                ? `${actorBarLabel}（共 ${actorSpotHits.length} 人 · 在场 ${presentCount} 人，点此展开/收起快捷定位）`
                : `${actorBarLabel}（共 ${actorSpotHits.length} 人 · 点此展开/收起快捷定位）`;
              details.appendChild(h('summary', { text: summaryText }));
              details.appendChild(
                h(
                  'div',
                  { className: 'jh-atlas-actor-chips' },
                  actorSpotHits.map((m) =>
                    h('button', {
                      type: 'button',
                      className: `jh-btn jh-btn-xs${m.spot.placeId === selectedSpot?.placeId ? ' jh-btn-primary' : ''}`,
                      text: `${m.actor.name}${m.actor.present ? '·在场' : ''}｜${shortSpotLabel(m.spot.name)}`,
                      title: `${m.actor.name} → ${m.spot.name}`,
                      onClick: () => {
                        state.localMapZoneFilter = '';
                        state.selectedSpotId = m.spot.placeId;
                        renderInto(container);
                      },
                    }),
                  ),
                ),
              );
              return details;
            })()
          : null;

      const zoneColorMap = {
        院系与教学区: '#2563eb',
        校内住宿区: '#db2777',
        校内高危地标: '#d97706',
        校外紧邻据点: '#7c3aed',
        主楼核心区: '#b45309',
        东翼百合楼: '#db2777',
        西翼特区: '#7c3aed',
        后院与地宫: '#991b1b',
      };

      const canvasInner = h('div', { className: 'jh-localmap-inner' });
      canvasInner.style.width = `${Math.round(state.localMapZoom * 100)}%`;
      canvasInner.style.aspectRatio = activeLocalMap.aspectRatio || '16/9';

      if (activeImgUrl) {
        const imgEl = h('img', {
          className: 'jh-localmap-img',
          src: activeImgUrl,
          alt: `${activeLocalMap.title}（${effectiveNight ? '夜景' : '日景'}）`,
          loading: 'eager',
        });
        let fbIdx = 0;
        imgEl.addEventListener('error', () => {
          while (fbIdx < fallbackChain.length) {
            const nextUrl = fallbackChain[fbIdx++];
            if (nextUrl && imgEl.src !== nextUrl) {
              imgEl.src = nextUrl;
              return;
            }
          }
          imgEl.style.display = 'none';
        });
        canvasInner.appendChild(imgEl);
      }

      const visibleSpots = state.localMapZoneFilter
        ? enrichedSpots.filter((sp) => sp.zone === state.localMapZoneFilter)
        : enrichedSpots;

      for (const sp of visibleSpots) {
        const isSel = selectedSpot?.placeId === sp.placeId;
        const isPlayerHere = currentPlayerSpot?.placeId === sp.placeId;
        const actorsHere = spotActorsMap.get(sp.placeId) || [];
        const hasPresent = actorsHere.some((a) => a.present);
        const color = zoneColorMap[sp.zone] || '#9d2420';
        const showLabel = isSel || isPlayerHere || state.showAllLabels || hasPresent;

        const pin = h('button', {
          type: 'button',
          className: `jh-localmap-pin${isSel ? ' is-selected' : ''}${isPlayerHere ? ' is-player' : ''}${hasPresent ? ' is-present' : ''}`,
          'data-spot-id': sp.placeId,
          title: `${sp.name}（${sp.zone}）${actorsHere.length ? ` · ${actorsHere.map((a) => a.name).join('、')}` : ''}`,
          onClick: () => {
            state.selectedSpotId = sp.placeId;
            renderInto(container);
          },
        });
        pin.style.left = `${sp.x}%`;
        pin.style.top = `${sp.y}%`;
        pin.style.setProperty('--pin-color', color);

        pin.appendChild(h('span', { className: 'jh-localmap-dot' }));
        if (state.showActors && actorsHere.length > 0) {
          const badgeText = actorsHere.length === 1 ? actorsHere[0].name.slice(0, 2) : `${actorsHere[0].name.slice(0, 1)}+${actorsHere.length - 1}`;
          pin.appendChild(h('span', { className: `jh-localmap-actor-badge${hasPresent ? ' is-present' : ''}`, text: badgeText }));
        }
        if (showLabel) {
          pin.appendChild(h('span', { className: 'jh-localmap-label', text: sp.name }));
        }
        canvasInner.appendChild(pin);
      }

      const mapScrollWrap = h('div', { className: 'jh-localmap-viewport' }, [canvasInner]);

      const detailPanel = h('aside', { className: 'jh-card jh-atlas-detail' });
      if (selectedSpot) {
        const hereActors = spotActorsMap.get(selectedSpot.placeId) || [];
        detailPanel.appendChild(h('div', { className: 'jh-card-title', text: selectedSpot.name }));
        detailPanel.appendChild(h('div', { className: 'jh-kv', text: `${selectedSpot.zone} · 坐标 (${selectedSpot.x}%, ${selectedSpot.y}%)` }));
        if (selectedSpot.desc) {
          detailPanel.appendChild(h('div', { className: 'jh-muted', text: selectedSpot.desc }));
        }
        const goSpotBtn = h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '动身前往此处',
          onClick: () => {
            draftAtlasPrompt(`我动身前往「${selectedSpot.name}」，四下转转看看能撞见谁。`, goSpotBtn, '动身前往此处');
          },
        });
        detailPanel.appendChild(h('div', { className: 'jh-row-actions' }, [goSpotBtn]));

        if (hereActors.length > 0) {
          detailPanel.appendChild(
            h('div', { className: 'jh-distort-box jh-atlas-here-actors' }, [
              h('div', { className: 'jh-distort-title', text: `此刻在此人物（${hereActors.length} 人）` }),
              ...hereActors.map((a) => {
                const findBtn = h('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '去找ta',
                  onClick: () => {
                    draftAtlasPrompt(`我动身前往「${selectedSpot.name}」，顺道找${a.name}碰个面。`, findBtn, '去找ta');
                  },
                });
                return h('div', { className: 'jh-actor-mini-head' }, [
                  h('span', { text: `· ${a.name}${a.present ? '〔在场〕' : '〔此时段多在此〕'}` }),
                  findBtn,
                ]);
              }),
            ]),
          );
        }

        if (selectedSpot.frequentActors.length > 0) {
          detailPanel.appendChild(
            h('div', { className: 'jh-distort-box jh-atlas-subplaces' }, [
              h('div', { className: 'jh-distort-title', text: `常出没名单（${selectedSpot.frequentActors.length} 人）` }),
              h(
                'div',
                { className: 'jh-beyond-pills' },
                selectedSpot.frequentActors.map((actorName) => {
                  const chip = h('button', {
                    type: 'button',
                    className: 'jh-beyond-place-chip',
                    text: actorName,
                    onClick: () => {
                      draftAtlasPrompt(`我动身前往「${selectedSpot.name}」，看看能不能碰上${actorName}。`, chip, actorName);
                    },
                  });
                  return chip;
                }),
              ),
            ]),
          );
        }
      }

      const localStage = h('div', { className: 'jh-atlas-stage' }, [mapScrollWrap, detailPanel]);
      container.appendChild(localStage);
      if (actorQuickBar) container.appendChild(actorQuickBar);
      return;
    }

    // 人物行踪速览条（点击人物直接定位到其所在地点）
    if (state.showActors && actorLocMap.matchedList.length > 0) {
      const visForBar = overlay.visibleByLayer[state.layerId];
      const visibleMatches = actorLocMap.matchedList.filter((m) => visForBar.has(m.node.id));
      if (visibleMatches.length > 0) {
        container.appendChild(
          h('div', { className: 'jh-card jh-atlas-actor-bar' }, [
            h('span', { className: 'jh-muted', text: '人物实时行踪：' }),
            ...visibleMatches.map((m) =>
              h('button', {
                type: 'button',
                className: `jh-btn jh-btn-xs${m.node.id === state.selectedNodeId ? ' jh-btn-primary' : ''}`,
                text: `${m.actor.name}${m.actor.present ? '（在场）' : ''} · ${m.displayName}`,
                title: `${m.actor.name} 当前位于「${m.location}」`,
                onClick: () => {
                  state.zoneFilter = '';
                  state.selectedNodeId = m.node.id;
                  renderInto(container);
                },
              }),
            ),
          ]),
        );
      }
    }

    // 主画布区（清晰平面矢量地图） + 右侧详情栏
    const svgCanvas = buildSvgCanvas(
      atlas,
      overlay,
      sess,
      (nodeId) => {
        state.selectedNodeId = nodeId;
        renderInto(container);
      },
      actorLocMap.byNode,
    );
    const stageWrap = h('div', { className: 'jh-atlas-stage' }, [svgCanvas]);

    requestAnimationFrame(() => {
      const selected = stageWrap.querySelector('[data-selected="true"]');
      if (selected && stageWrap.isConnected) {
        const b = selected.getBoundingClientRect(), f = stageWrap.getBoundingClientRect();
        stageWrap.scrollLeft += b.left + b.width / 2 - f.left - f.width / 2;
      }
    });
    const detailPanel = h('div', { className: 'jh-card jh-atlas-detail' });
    if (selectedNode) {
      const isVisible = overlay.visibleByLayer[state.layerId].has(selectedNode.id);
      const displayName = isVisible
        ? resolveNodeDisplayName(atlas, state.layerId, selectedNode, state.volumeIndex, {
            cardId: sess.cardId,
            campusStage: sess.campusStage ?? 0,
            luanhongUnlocked: Boolean(sess.luanhongUnlocked),
          })
        : '未知迷雾区域';
      const stamps = overlay.stampsByLayer[state.layerId].get(selectedNode.id) || [];
      if (isVisible && state.layerId==='county' && sess.cardId==='jinhe.ancient.family') {
        const names=api?.family?.summary?.()?.locations.filter(x=>x.id===selectedNode.id).map(x=>x.text)||[];
        if(names.length)detailPanel.appendChild(h('div',{className:'jh-muted',text:'本卷 · '+names.join('、')}));
      }

      detailPanel.appendChild(
        h('div', { className: 'jh-card-title', text: displayName }),
      );
      if (!isVisible) {
        detailPanel.appendChild(
          h('div', {
            className: 'jh-muted',
            text: '此地尚在探索迷雾中（未踏足且无跨世留痕线索）。可在剧情中抵达，或手动打卡点亮。',
          }),
        );
        detailPanel.appendChild(
          h('div', { className: 'jh-row-actions' }, [
            h('button', {
              type: 'button',
              className: 'jh-btn',
              text: '点亮此处足迹',
              onClick: async () => {
                await api.atlas.markExplored({
                  cardId: sess.cardId || 'none',
                  chatKey: sess.chatKey || 'standalone',
                  branchKey: sess.branchKey || 'b.main',
                  nodeId: selectedNode.id,
                });
                if (toast) toast("已记录探索足迹");
                renderInto(container);
              },
            }),
          ]),
        );
      } else {
        if (state.layerId === 'planet') {
          detailPanel.appendChild(h('div', { className: 'jh-kv', text: `${selectedNode.region} · 往来物：${selectedNode.cargo}` }));
          detailPanel.appendChild(h('div', { className: 'jh-muted', text: selectedNode.about }));
          detailPanel.appendChild(h('div', { className: 'jh-muted', text: `异闻钩子：${selectedNode.story}` }));
        } else if (['surface','underground'].includes(state.layerId)) {
          detailPanel.appendChild(h('div',{className:'jh-kv',text:state.layerId==='surface'?'锈镇地表':'地下深度 '+selectedNode.depth}));
        } else {
          const info = mapInfo(atlas,state.layerId,selectedNode,state.volumeIndex);
          for (const text of info.filter(Boolean)) detailPanel.appendChild(h('div',{className:'jh-kv',text}));
          if(state.layerId!=='overview' && modernMap(atlas,state.volumeIndex) && selectedNode.aliases?.length) {
            detailPanel.appendChild(h('div',{className:'jh-muted',text:'相关地名　'+selectedNode.aliases.join(' / ')}));
          }
        }
        const drillBtns = mapLinks(atlas,state.layerId,selectedNode,state.volumeIndex).map(([layer,id,label,zone]) =>
          h('button',{type:'button',className:'jh-btn jh-btn-primary',text:label+' ›',onClick:()=>{
            state.layerId=layer;
            state.selectedNodeId=id;
            state.zoneFilter=zone || '';
            state.searchQuery='';
            renderInto(container);
          }}));
        const goBtn = h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '动身前往此处',
          onClick: () => {
            const zLabel = selectedNode.zone ? resolveZoneDisplayName(atlas, selectedNode.zone, state.volumeIndex) : '';
            const placeText = zLabel && zLabel !== displayName ? `${zLabel}·${displayName}` : displayName;
            const promptText = `我动身前往「${placeText}」，顺道打听沿途风声与可办之事。`;
            if (fillActiveComposer(promptText, { append: true, focus: true })) {
              goBtn.textContent = '已拟入对话框 ✓';
              setTimeout(() => { goBtn.textContent = '动身前往此处'; }, 1800);
            }
          },
        });
        const localMapDrillBtns = localMaps
          .filter((lm) => lm.parentNodeId && lm.parentNodeId === selectedNode.id)
          .map((lm) =>
            h('button', {
              type: 'button',
              className: 'jh-btn jh-btn-primary',
              text: `进入${lm.title} ›`,
              onClick: () => {
                state.activeLocalMapId = lm.id;
                state.selectedSpotId = lm.spots?.[0]?.placeId || '';
                state.localMapZoneFilter = '';
                renderInto(container);
              },
            }),
          );
        detailPanel.appendChild(h('div', { className: 'jh-row-actions' }, [goBtn, ...localMapDrillBtns, ...drillBtns]));

        // 展示当前位于此地的人物
        const hereActors = actorLocMap.byNode.get(selectedNode.id) || [];
        if (hereActors.length > 0) {
          detailPanel.appendChild(
            h('div', { className: 'jh-distort-box jh-atlas-here-actors' }, [
              h('div', { className: 'jh-distort-title', text: `当前在此片区人物（${hereActors.length} 人）` }),
              ...hereActors.map((a) => {
                const subLoc = a.resolvedLocation && a.resolvedLocation !== displayName ? ` · ${a.resolvedLocation}` : '';
                const rel = a.profile?.relationLabel ? ` · ${a.profile.relationLabel}` : '';
                const status = a.profile?.currentStatus ? `（${a.profile.currentStatus}）` : '';
                return h('div', { text: `· ${a.name}${a.present ? '〔在场〕' : ''}${subLoc}${rel}${status}` });
              }),
            ]),
          );
        }

        // 展示归属本片区的单卡具体设施与常出没人物速查
        const subPlaces = placeDirectory.filter((p) => p?.atlasNodeId && p.atlasNodeId === selectedNode.id);
        if (subPlaces.length > 0) {
          detailPanel.appendChild(
            h('div', { className: 'jh-distort-box jh-atlas-subplaces' }, [
              h('div', { className: 'jh-distort-title', text: `片区设施与寻人速查（${subPlaces.length} 处）` }),
              ...subPlaces.map((sp) => {
                const actors = Array.isArray(sp.frequentActors) ? sp.frequentActors : [];
                const goSubBtn = h('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '去此地',
                  onClick: () => {
                    const pText = `我动身前往「${sp.name}」，四下转转看看能撞见谁。`;
                    if (fillActiveComposer(pText, { append: true, focus: true })) {
                      goSubBtn.textContent = '已拟入 ✓';
                      setTimeout(() => { goSubBtn.textContent = '去此地'; }, 1600);
                    }
                  },
                });
                return h('div', { className: 'jh-atlas-subplace-item' }, [
                  h('div', { className: 'jh-actor-mini-head' }, [
                    h('strong', { text: `${sp.name}（${sp.zone}）` }),
                    goSubBtn,
                  ]),
                  sp.desc ? h('div', { className: 'jh-muted', text: sp.desc }) : null,
                  actors.length > 0 ? h('div', { className: 'jh-muted', text: `常出没：${actors.join('、')}` }) : null,
                ]);
              }),
            ]),
          );
        }

        // 展示该地朱砂留痕与太史令卷宗
        if (stamps.length > 0) {
          const stampBox = h('div', { className: 'jh-distort-box' }, [
            h('div', { className: 'jh-distort-title', text: `朱砂留痕与地点记忆（${stamps.length} 条）` }),
            ...stamps.slice(0, 4).map((st) => h('div', { text: `· [${st.label}] ${st.text}` })),
          ]);
          detailPanel.appendChild(stampBox);
        }
      }

      // 远洋航线试算器（受探索迷雾严格约束，绝不泄露未探索港口名或中转站）
      if (state.layerId === 'planet' && isVisible) {
        const visPlanetSet = overlay.visibleByLayer.planet;
        const visibleDestPorts = (atlas.planet || []).filter(
          (p) => p.id !== selectedNode.id && visPlanetSet.has(p.id),
        );
        if (!visibleDestPorts.some((p) => p.id === state.destPortId)) {
          state.destPortId = visibleDestPorts[0]?.id || '';
        }

        if (visibleDestPorts.length === 0) {
          detailPanel.appendChild(
            h('div', { className: 'jh-stone-item' }, [
              h('div', { className: 'jh-stone-head', text: '远洋航季试算（受探索迷雾保护）' }),
              h('div', { className: 'jh-muted', text: '当前仅知晓出发港，探索更多海港或切至创作者全览后可试算远洋航线。' }),
            ]),
          );
        } else {
          const destSel = h(
            'select',
            {
              className: 'jh-select',
              onChange: (e) => {
                state.destPortId = e.target.value;
                renderInto(container);
              },
            },
            visibleDestPorts.map((p) =>
              h('option', {
                value: p.id,
                text: resolveNodeDisplayName(atlas, 'planet', p, state.volumeIndex, {
                  cardId: sess.cardId,
                  campusStage: sess.campusStage ?? 0,
                  luanhongUnlocked: Boolean(sess.luanhongUnlocked),
                }),
                selected: p.id === state.destPortId,
              }),
            ),
          );
          const seasonSel = h(
            'select',
            {
              className: 'jh-select',
              onChange: (e) => {
                state.season = e.target.value;
                renderInto(container);
              },
            },
            ['全部', '春', '夏', '秋', '冬'].map((ss) =>
              h('option', { value: ss, text: ss === '全部' ? '不限航季' : `${ss}季`, selected: ss === state.season }),
            ),
          );
          const plan = computeFullVoyageRoute(atlas, selectedNode.id, state.destPortId, state.season);
          const routeMsg = plan
            ? `${state.season === '全部' ? '跨季参考' : `${state.season}季`} · ${plan.days} 日：${plan.chain
                .map((pid) => {
                  if (!visPlanetSet.has(pid)) return '未知海域中转';
                  const pn = atlas.planet.find((x) => x.id === pid);
                  return pn
                    ? resolveNodeDisplayName(atlas, 'planet', pn, state.volumeIndex, {
                        cardId: sess.cardId,
                        campusStage: sess.campusStage ?? 0,
                        luanhongUnlocked: Boolean(sess.luanhongUnlocked),
                      })
                    : pid;
                })
                .join(' → ')}`
            : '该航季无直达路径，请换季试算。';

          detailPanel.appendChild(
            h('div', { className: 'jh-stone-item' }, [
              h('div', { className: 'jh-stone-head', text: '远洋航季试算（30 段双向航路 · 不扣游戏时间）' }),
              h('div', { className: 'jh-inline-form' }, [destSel, seasonSel]),
              h('div', { className: 'jh-kv', text: routeMsg }),
            ]),
          );
        }
      }
    }

    container.appendChild(h('div', { className: 'jh-atlas-layout' }, [stageWrap, detailPanel]));

    // 底部：全图检索 + 县城 13 片区筛选（输入时仅局部重绘列表，绝不销毁输入框导致中文 IME 失焦）
    const countNode = h('div', { className: 'jh-muted' });
    const listWrap = h('div', { className: 'jh-atlas-list' });

    function refreshSearchList() {
      const hits = searchAtlasNodes({
        atlas,
        query: state.searchQuery,
        layerFilter: state.layerId,
        zoneFilter: state.zoneFilter,
        volumeIndex: state.volumeIndex,
        overlayState: overlay,
        cardId: sess.cardId,
        campusStage: sess.campusStage ?? 0,
        luanhongUnlocked: Boolean(sess.luanhongUnlocked),
      });
      countNode.textContent = `可见地点：${hits.length} 处（点击定位）`;
      listWrap.textContent = '';
      for (const item of hits) {
        listWrap.appendChild(
          h('button', {
            type: 'button',
            className: `jh-btn${item.layerId === state.layerId && item.node.id === state.selectedNodeId ? ' jh-btn-primary' : ''}`,
            text: `${item.displayName}${item.stampCount ? `〔印${item.stampCount}〕` : ''}${state.searchQuery ? ` · ${item.layerLabel}` : ''}`,
            onClick: () => {
              state.zoneFilter = '';
              state.layerId = item.layerId;
              state.selectedNodeId = item.node.id;
              renderInto(container);
            },
          }),
        );
      }
    }

    const searchInput = h('input', {
      type: 'search',
      className: 'jh-input',
      value: state.searchQuery,
      placeholder: '查找地域、乡镇或已探索的地点',
      onInput: (e) => {
        state.searchQuery = e.target.value;
        refreshSearchList();
      },
    });
    const zoneSelect =
      state.layerId === 'county'
        ? h(
            'select',
            {
              className: 'jh-select',
              onChange: (e) => {
                state.zoneFilter = e.target.value;
                renderInto(container);
              },
            },
            [
              h('option', { value: '', text: '全部片区', selected: state.zoneFilter === '' }),
              ...Object.keys(atlas.zones || {}).filter(z=>nodesForMap(atlas,'county',state.volumeIndex).some(n=>n.zone===z)).map((zk) =>
                h('option', {
                  value: zk,
                  text: resolveZoneDisplayName(atlas, zk, state.volumeIndex),
                  selected: state.zoneFilter === zk,
                }),
              ),
            ],
          )
        : null;

    refreshSearchList();
    const listBox = h('div', { className: 'jh-card' }, [
      h('div', { className: 'jh-inline-form' }, [searchInput, zoneSelect]),
      countNode,
      listWrap,
    ]);
    container.appendChild(listBox);
  }

  return { renderInto };
}
