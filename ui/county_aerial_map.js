/**
 * 金河宇宙 OS 7.0 · 高德式双图层全宽可交互金河大地图（纯 DOM，零 innerHTML）
 *
 * 解决痛点：
 * 1. 全宽巨幅画布（不再被右侧固定栏挤小），高德风格紧凑图标针脚 + 悬停/放大/选中才显名，彻底消灭叠字；
 * 2. 点击任意地点平滑弹出高德风格悬浮信息卡（16:9实景、实时营业状态、在班小妹、L1/L2/L3、盘下建筑与AI踩点），点空白或×收起；
 * 3. 支持 🗺 高德路网图（0生图门槛）⇄ 🛰 2K 13片区日夜卫星全景图 一键切换 + 搜地点/小妹 + 👑我的物业筛选 + ➕地图点地自建地点；
 * 4. 确认产权后可进入 90° 正俯视三层室内改造工坊（29件写实俯视矢量家具）；拟入主线草稿后自动收起大世界弹窗直达输入发送。
 */

import {
  COUNTY_BUILDING_ZONES,
  CUSTOM_BUILDING_PRESETS,
  buildCountyBuildingCard,
  deleteCustomCountyBuilding,
  evaluateBuildingOpenState,
  getCountyAerialMapUrls,
  inferCountyZoneByCoords,
  listAllCounty74Scenes,
  listAllCountyInteractiveBuildings,
  resolveBuildingPresentGirls,
  saveCustomCountyBuilding,
} from '../core/county_world_buildings.js';
import { COUNTY_DEFAULT_PORTRAITS } from '../core/county_portrait_pool.js';
import {
  computeInteriorMetrics,
  getBuildingInteriorState,
  confirmedCountyBuildings,
} from '../core/county_interior_engine.js';
import { createCountyInteriorStudio } from './county_interior_studio.js';
import { openImageLightbox } from './image_lightbox.js';
import { formatYuanPrice } from '../core/county_purchasable_properties.js';
import { evaluateTravelBrief, renderStarString } from '../core/county_gameplay_engine.js';
import { openCountyEncounterModal } from './county_gameplay_apps.js';
import { focusActiveComposer } from './composer_bridge.js';

let pendingInteriorJumpBuildingId = '';
export function setPendingCountyInteriorJump(buildingId = '') {
  pendingInteriorJumpBuildingId = String(buildingId || '').trim();
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'checked' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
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

function closeParentModalAndFocusComposer() {
  try {
    if (typeof document === 'undefined') return;
    const closeBtn = document.querySelector('#jinhe-stage-sidepane .jh-stage-modal-close');
    if (closeBtn && typeof closeBtn.click === 'function') closeBtn.click();
    focusActiveComposer();
  } catch {}
}

function buildGaodeVectorRoadLayer(isNight) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 562');
  svg.setAttribute('class', 'jh-gaode-svg');
  svg.setAttribute('aria-label', '金河县高德风格矢量路网底图');
  const add = (tag, attrs = {}, text = '') => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text) n.textContent = text;
    svg.appendChild(n);
    return n;
  };
  const bg = isNight ? '#0e1420' : '#edf1f7';
  const blockFill = isNight ? '#151e2e' : '#dfe6f0';
  const parkFill = isNight ? '#122623' : '#cfead9';
  const riverFill = isNight ? '#0e2c4a' : '#89c4f4';
  const majorRoad = isNight ? '#3b4a69' : '#ffffff';
  const arterialRoad = isNight ? '#6d4c2f' : '#fbd38d';
  const zoneText = isNight ? 'rgba(203, 213, 225, 0.34)' : 'rgba(51, 65, 85, 0.36)';

  add('rect', { x: 0, y: 0, width: 1000, height: 562, fill: bg });
  add('path', { d: 'M0,0 L280,0 L250,230 L0,210 Z', fill: parkFill });
  add('path', { d: 'M0,455 L1000,455 L1000,562 L0,562 Z', fill: parkFill });
  add('rect', { x: 265, y: 120, width: 210, height: 115, rx: 12, fill: blockFill });
  add('rect', { x: 490, y: 120, width: 280, height: 115, rx: 12, fill: blockFill });
  add('rect', { x: 785, y: 130, width: 170, height: 100, rx: 12, fill: blockFill });
  add('rect', { x: 40, y: 285, width: 130, height: 130, rx: 12, fill: blockFill });
  add('rect', { x: 185, y: 290, width: 215, height: 115, rx: 12, fill: isNight ? '#211829' : '#f3e5f5' });
  add('rect', { x: 410, y: 300, width: 175, height: 105, rx: 12, fill: isNight ? '#241a2b' : '#fce4ec' });
  add('rect', { x: 410, y: 265, width: 265, height: 48, rx: 10, fill: isNight ? '#2b1628' : '#ffe4e6' });
  add('rect', { x: 685, y: 290, width: 175, height: 115, rx: 12, fill: blockFill });
  add('rect', { x: 870, y: 280, width: 115, height: 125, rx: 12, fill: blockFill });
  add('rect', { x: 260, y: 415, width: 410, height: 55, rx: 10, fill: blockFill });

  add('path', { d: 'M0,218 C140,248 260,242 500,245 C740,248 860,235 1000,226 L1000,270 C850,278 740,286 500,282 C260,278 140,282 0,256 Z', fill: riverFill });
  add('line', { x1: 20, y1: 318, x2: 980, y2: 318, stroke: arterialRoad, 'stroke-width': 6 });
  add('line', { x1: 20, y1: 375, x2: 980, y2: 375, stroke: majorRoad, 'stroke-width': 4 });
  add('line', { x1: 20, y1: 428, x2: 980, y2: 428, stroke: majorRoad, 'stroke-width': 4 });
  add('line', { x1: 180, y1: 180, x2: 960, y2: 180, stroke: majorRoad, 'stroke-width': 4 });
  add('line', { x1: 270, y1: 120, x2: 270, y2: 470, stroke: arterialRoad, 'stroke-width': 7 });
  add('line', { x1: 765, y1: 120, x2: 765, y2: 470, stroke: arterialRoad, 'stroke-width': 7 });
  add('line', { x1: 485, y1: 280, x2: 485, y2: 530, stroke: majorRoad, 'stroke-width': 4 });

  const labels = [
    [130, 145, '金水湾度假新区'],
    [360, 165, '桥北老小区'],
    [615, 165, '北岸文教 · 大学城'],
    [860, 175, '金河东站'],
    [495, 267, '金 水 河'],
    [290, 355, '老城 · 解放路'],
    [495, 355, '金街商圈'],
    [540, 295, '滨河商业带'],
    [765, 355, '城东政务交通'],
    [925, 345, '东郊物流'],
    [465, 448, '城南产业园'],
    [555, 515, '南岗镇村与果园'],
  ];
  for (const [lx, ly, txt] of labels) {
    add('text', { x: lx, y: ly, fill: zoneText, 'font-size': 14, 'font-weight': 700, 'text-anchor': 'middle' }, txt);
  }
  return svg;
}

export function createCountyAerialMapView({ api, toast, onDraftPrompt }) {
  const draftAndClose = (promptText, btn, resetLabel) => {
    const ok = onDraftPrompt?.(promptText, btn, resetLabel);
    if (ok) {
      toast?.('已填入主输入框，直接点发送即可开演', 'info');
      closeParentModalAndFocusComposer();
    }
    return ok;
  };

  const interiorStudio = createCountyInteriorStudio({ api, toast, onDraftPrompt: draftAndClose });

  const localState = {
    selectedId: '', // 默认关闭浮窗，首屏先看 100% 全宽大地图；点针脚弹出详情卡
    mapStyle: 'gaode', // 'gaode' | 'satellite'
    interiorBuildingId: '',
    zoneFilter: 'all',
    searchQuery: '',
    onlyOpen: false,
    onlyOwned: false,
    showHeatOverlay: false,
    showAllPurchasable: false, // 默认23核心地标清爽不挤；一键切换展示全县全部53处官方可买断物业
    showPinLabels: false, // 默认紧凑图标零叠字，悬停/放大/选中才显名
    lighting: 'auto',
    zoom: 1,
    activeSpaceLevel: 'L1',
    sceneSeed: 0,
    scoutBusy: false,
    scoutCache: new Map(),
    showAll74: false,
    placingMode: false,
    customDraft: null,
  };

  function renderInto(host, { scopeKey = 'default', timeText = '', currentPlaceName = '', liveActors = [], rerenderParent } = {}) {
    if (!host) return;
    if (pendingInteriorJumpBuildingId) {
      localState.interiorBuildingId = pendingInteriorJumpBuildingId;
      pendingInteriorJumpBuildingId = '';
    }
    const allBuildings = listAllCountyInteractiveBuildings(scopeKey);
    const rerender = () => renderInto(host, { scopeKey, timeText, currentPlaceName, liveActors, rerenderParent });
    host.textContent = '';

    // 实时读取卡内 MVU 现金余额与已购产权，自动同步点亮「我的物业」
    const filter = api?.countyControl?.getPresetFilter?.();
    const visible = g => !filter?.blocked(g);
    const mvuSnapRes = api?.countyControl?.getMvuSnapshot?.();
    const mvuSnap = mvuSnapRes?.ok && mvuSnapRes.data?.available ? mvuSnapRes.data : null;
    const liveCash = typeof mvuSnap?.cash === 'number' ? mvuSnap.cash : null;
    const mvuProps = mvuSnap?.properties && typeof mvuSnap.properties === 'object' ? mvuSnap.properties : {};
    const ownedIdSet = confirmedCountyBuildings(allBuildings, mvuProps);
    const gpSnap = api?.countyControl?.getGameplayState?.({ scopeKey })?.data || null;

    // 若已进入某栋建筑的 90° 正俯视三层室内改造工坊
    if (localState.interiorBuildingId) {
      const targetBuilding = allBuildings.find((b) => b.id === localState.interiorBuildingId) || allBuildings[0];
      interiorStudio.renderInto(host, {
        scopeKey,
        building: targetBuilding,
        preview: !ownedIdSet.has(targetBuilding.id),
        onBack: () => {
          localState.interiorBuildingId = '';
          rerender();
        },
      });
      return;
    }

    const mapUrls = getCountyAerialMapUrls();
    if (!gpSnap && typeof api?.countyControl?.ensureGameplayReady === 'function') {
      void api.countyControl.ensureGameplayReady().then(() => rerender());
    }
    const resolveHeatZone = (bZone) => {
      const zid = bZone === 'outer' ? 'south_ind' : String(bZone || 'old');
      return gpSnap?.zones?.[zid] || gpSnap?.zones?.old || { id: zid, name: '老城区', short: '老城', heat: 20, stars: 1 };
    };
    const hottestZone = gpSnap?.zones
      ? Object.values(gpSnap.zones).sort((a, b) => (b.heat || 0) - (a.heat || 0))[0]
      : null;

    const evaluatedAll = allBuildings.map((b) => ({
      building: b,
      openState: evaluateBuildingOpenState(b, timeText),
      girls: resolveBuildingPresentGirls(b, { timeText, liveActors, currentPlaceName }).filter(visible).map(g => filter?.view(g) ?? g),
      isOwned: ownedIdSet.has(b.id),
    }));
    const openCount = evaluatedAll.filter((x) => x.openState.open).length;
    const purchasableCount = evaluatedAll.filter((x) => x.building.purchasable || x.building.isCustom).length;
    const sampleOpen = evaluatedAll[0]?.openState || { isNight: true };
    const isNightMap =
      localState.lighting === 'night' || (localState.lighting === 'auto' && sampleOpen.isNight);
    const activeMapImg = isNightMap ? mapUrls.night : mapUrls.day;

    // 顶部清爽高德工具条（搜索 + 图层切换 + 自建 + 筛选 + 缩放）
    const searchInput = h('input', {
      type: 'search',
      className: 'jh-aerial-search',
      value: localState.searchQuery,
      placeholder: '🔎 搜地点或小妹（如台球、夜市）…',
      onInput: (e) => {
        localState.searchQuery = String(e.target.value || '').trim();
        rerender();
      },
      onKeydown: (e) => {
        if (e.key === 'Enter' && localState.searchQuery) {
          const hit = evaluatedAll.find(
            (it) =>
              it.building.name.includes(localState.searchQuery) ||
              it.girls.some((g) => g.name.includes(localState.searchQuery)),
          );
          if (hit) {
            localState.selectedId = hit.building.id;
            localState.customDraft = null;
            rerender();
          }
        }
      },
    });

    const topBar = h('div', { className: 'jh-card jh-aerial-bar' }, [
      h('div', { className: 'jh-aerial-bar-row' }, [
        searchInput,
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.mapStyle === 'gaode' ? ' jh-btn-primary' : ''}`,
          dataset: { mapStyle: 'gaode' },
          text: '🗺 高德路网',
          onClick: () => { localState.mapStyle = 'gaode'; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.mapStyle === 'satellite' ? ' jh-btn-primary' : ''}`,
          dataset: { mapStyle: 'satellite' },
          text: '🛰 卫星全景',
          onClick: () => { localState.mapStyle = 'satellite'; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.placingMode || localState.customDraft ? ' jh-btn-warn' : ' jh-btn-primary'}`,
          text: localState.placingMode ? '📍 点地图落点（取消）' : '➕ 自建地点',
          onClick: () => {
            if (localState.placingMode || localState.customDraft) {
              localState.placingMode = false;
              localState.customDraft = null;
            } else {
              localState.placingMode = true;
              localState.selectedId = '';
              toast?.('请直接在下方全宽地图任意位置点一下，即可落成新建筑！', 'info');
            }
            rerender();
          },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${isNightMap ? ' jh-btn-primary' : ''}`,
          text: isNightMap ? '🌙 夜景' : '☀ 日景',
          onClick: () => {
            localState.lighting = isNightMap ? 'day' : 'night';
            rerender();
          },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.onlyOpen ? ' jh-btn-primary' : ''}`,
          text: `🟢 营业中(${openCount})`,
          onClick: () => { localState.onlyOpen = !localState.onlyOpen; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.showAllPurchasable ? ' jh-btn-primary' : ''}`,
          dataset: { showAllPurchasable: '1' },
          text: localState.showAllPurchasable ? `🏢 全部可买(${purchasableCount})` : `🏢 可买物业(${purchasableCount})`,
          onClick: () => {
            localState.showAllPurchasable = !localState.showAllPurchasable;
            if (localState.showAllPurchasable) localState.onlyOwned = false;
            rerender();
          },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.onlyOwned ? ' jh-btn-primary' : ''}`,
          text: `👑 我的物业(${ownedIdSet.size})`,
          onClick: () => { localState.onlyOwned = !localState.onlyOwned; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.showHeatOverlay ? ' jh-btn-warn' : ''}`,
          dataset: { heatOverlayToggle: '1' },
          text: localState.showHeatOverlay ? '🚨 风声热力·开' : '🚨 风声热力',
          onClick: () => { localState.showHeatOverlay = !localState.showHeatOverlay; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.showPinLabels ? ' jh-btn-primary' : ''}`,
          text: localState.showPinLabels ? '🏷 隐藏地名' : '🏷 显示地名',
          onClick: () => { localState.showPinLabels = !localState.showPinLabels; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: `🔍 ${Math.round(localState.zoom * 100)}%`,
          title: '点击切换缩放：100% → 150% → 210%',
          onClick: () => {
            localState.zoom = localState.zoom === 1 ? 1.5 : localState.zoom === 1.5 ? 2.1 : 1;
            rerender();
          },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${localState.showAll74 ? ' jh-btn-primary' : ''}`,
          text: localState.showAll74 ? '收起74处' : '🗂 74处实景',
          onClick: () => { localState.showAll74 = !localState.showAll74; rerender(); },
        }),
      ]),
      h('div', { className: 'jh-aerial-zone-row' }, [
        h('span', { className: 'jh-aerial-clock-pill', text: `🕒 ${timeText || '金河夜场'} · 点击图标弹详情` }),
        gpSnap
          ? h('span', {
              className: 'jh-aerial-live-gp-pill',
              text: `${gpSnap.activeVehicle?.effective?.type === 'car' ? '🚗' : '🏍️'} ${gpSnap.activeVehicle?.meta?.nickname || gpSnap.activeVehicle?.name || '改装鬼火'} · ${gpSnap.weather?.icon || '🌙'}${gpSnap.weather?.name || '微风晴夜'}${hottestZone ? ` · 🚨最紧:${hottestZone.short}${renderStarString(hottestZone.stars)}` : ''}`,
            })
          : null,
        ...COUNTY_BUILDING_ZONES.map((z) =>
          h('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${localState.zoneFilter === z.id ? ' jh-btn-primary' : ''}`,
            text: z.label,
            onClick: () => { localState.zoneFilter = z.id; rerender(); },
          }),
        ),
      ]),
    ]);
    host.appendChild(topBar);

    // 过滤可见建筑（搜索或开启「全部可买物业」或「我的物业」时完整展示 53 处可买建筑 + 自建建筑）
    const q = localState.searchQuery.toLowerCase();
    const visibleItems = evaluatedAll.filter((it) => {
      if (localState.zoneFilter !== 'all' && it.building.zone !== localState.zoneFilter) return false;
      if (localState.onlyOpen && !it.openState.open) return false;
      if (localState.onlyOwned && !it.isOwned) return false;
      if (q) {
        const hitName = it.building.name.toLowerCase().includes(q) || String(it.building.propertyName || '').toLowerCase().includes(q);
        const hitGirl = it.girls.some((g) => g.name.toLowerCase().includes(q));
        return hitName || hitGirl;
      }
      if (localState.showAllPurchasable) {
        return Boolean(it.building.purchasable || it.building.isCustom);
      }
      if (!localState.onlyOwned && !it.building.isCoreLandmark && !it.building.isCustom && !it.isOwned) {
        return false;
      }
      return true;
    });

    // === 100% 全宽巨幅交互地图画布（浮窗信息卡叠在地图右侧，不挤占地图面积！） ===
    const mapShell = h('div', { className: 'jh-aerial-fullwrap' });

    const showLabelsNow = localState.showPinLabels || localState.zoom >= 1.5 || Boolean(q);

    const mapStageInner = h('div', {
      className: `jh-aerial-stage-inner${localState.placingMode ? ' is-placing' : ''}`,
      onClick: (ev) => {
        if (ev.target?.closest?.('.jh-aerial-pin')) return;
        if (localState.placingMode) {
          const rect = ev.currentTarget.getBoundingClientRect();
          if (!rect || !rect.width || !rect.height) return;
          const x = Math.max(4, Math.min(96, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
          const y = Math.max(8, Math.min(94, Math.round(((ev.clientY - rect.top) / rect.height) * 100)));
          localState.placingMode = false;
          localState.customDraft = {
            x,
            y,
            zone: inferCountyZoneByCoords(x, y),
            name: '',
            preset: 'apartment',
            hoursMode: 'preset',
            ownedByPlayer: false,
            girls: [],
            customImageUrl: '',
            l1Desc: '',
            l2Desc: '',
            l3Desc: '',
          };
          rerender();
          return;
        }
        // 点地图空白处收起浮窗，回到 100% 干净大地图
        if (localState.selectedId) {
          localState.selectedId = '';
          rerender();
        }
      },
    }, [
      localState.mapStyle === 'satellite'
        ? h('img', {
            src: activeMapImg,
            alt: isNightMap ? '金河县13片区全域夜景2K航拍图' : '金河县13片区全域日景2K航拍图',
            className: 'jh-aerial-map-img',
          })
        : buildGaodeVectorRoadLayer(isNightMap),
      localState.placingMode
        ? h('div', { className: 'jh-aerial-placing-banner', text: '📍 落点模式：点击地图任意位置，即刻在此落成你的专属地点！' })
        : null,
      localState.customDraft
        ? (() => {
            const ghost = h('span', { className: 'jh-aerial-pin is-compact is-selected is-custom-ghost' }, [
              h('span', { className: 'jh-aerial-pin-ico', text: '⭐' }),
              h('span', { className: 'jh-aerial-pin-tip', text: localState.customDraft.name || '新地点' }),
            ]);
            ghost.style.left = `${localState.customDraft.x}%`;
            ghost.style.top = `${localState.customDraft.y}%`;
            return ghost;
          })()
        : null,
      ...visibleItems.map(({ building: b, openState: os, girls: gs, isOwned }) => {
        const isSelected = !localState.customDraft && b.id === localState.selectedId;
        const isHere = Boolean(currentPlaceName && (currentPlaceName.includes(b.name) || b.name.includes(currentPlaceName)));
        const activeGirls = gs.filter((g) => g.confirmed || g.onShift);
        const hz = resolveHeatZone(b.zone);
        const heatTone = hz.stars >= 4 ? 'high' : hz.stars >= 2 ? 'warn' : 'safe';
        const pin = h('button', {
          type: 'button',
          className: `jh-aerial-pin is-compact is-${os.statusCode}${isSelected ? ' is-selected' : ''}${isHere ? ' is-here' : ''}${b.isCustom ? ' is-custom' : ''}${isOwned ? ' is-owned' : ''}${showLabelsNow ? ' show-label' : ''}${localState.showHeatOverlay ? ` is-heat-${heatTone}` : ''}`,
          dataset: { buildingId: b.id, openState: os.statusCode, customBuilding: b.isCustom ? '1' : '0', ownedBuilding: isOwned ? '1' : '0', heatStars: String(hz.stars || 0) },
          title: `${b.name}（${os.statusBadge} · ${os.hoursLabel} · 风声${renderStarString(hz.stars)}${activeGirls.length ? ` · ${activeGirls.map((g) => g.name).join('/')}` : ''}）`,
          onClick: (ev) => {
            ev.stopPropagation();
            localState.placingMode = false;
            localState.customDraft = null;
            localState.selectedId = isSelected ? '' : b.id;
            localState.sceneSeed = 0;
            rerender();
          },
        }, [
          h('span', { className: 'jh-aerial-pin-dot' }),
          localState.showHeatOverlay ? h('span', { className: `jh-aerial-pin-heat is-${heatTone}`, text: `${hz.stars}★` }) : null,
          isOwned ? h('span', { className: 'jh-aerial-pin-crown', text: '👑' }) : null,
          h('span', { className: 'jh-aerial-pin-ico', text: b.icon }),
          activeGirls.length > 0 && activeGirls[0].avatar
            ? h('img', { src: activeGirls[0].avatar, alt: activeGirls[0].name, className: 'jh-aerial-pin-avpip' })
            : null,
          h('span', { className: 'jh-aerial-pin-tip', text: b.name }),
        ]);
        pin.style.left = `${b.x}%`;
        pin.style.top = `${b.y}%`;
        return pin;
      }),
    ]);

    if (localState.zoom > 1) {
      mapStageInner.style.width = `${Math.round(localState.zoom * 100)}%`;
    }

    const mapViewport = h('div', { className: 'jh-aerial-viewport is-giant', dataset: { countyAerialMap: '1' } }, [mapStageInner]);
    mapShell.appendChild(mapViewport);

    // === 浮窗 1：点地自建新地点浮卡 ===
    if (localState.customDraft) {
      const d = localState.customDraft;
      const formCard = h('div', { className: 'jh-card jh-aerial-float-card', dataset: { customCreator: '1' } });
      formCard.appendChild(
        h('div', { className: 'jh-aerial-float-head' }, [
          h('strong', { text: `➕ 在 (${d.x}%, ${d.y}%) 新建地点` }),
          h('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '×', onClick: () => { localState.customDraft = null; rerender(); } }),
        ]),
      );
      formCard.appendChild(h('div', { className: 'jh-muted', text: '无需生图 API，直接落点全县路网与卫星图并自动配齐写实实景图。' }));

      const nameInput = h('input', {
        type: 'text',
        className: 'jh-input',
        placeholder: '地点名称（如：江边私密会所、我的台球馆）',
        value: d.name,
        onInput: (e) => { d.name = e.target.value; },
      });
      const presetSel = h('select', {
        className: 'jh-select',
        onChange: (e) => { d.preset = e.target.value; rerender(); },
      }, Object.entries(CUSTOM_BUILDING_PRESETS).map(([k, info]) => {
        const opt = h('option', { value: k, text: `${info.icon} ${info.label}` });
        if (d.preset === k) opt.setAttribute('selected', '');
        return opt;
      }));
      const hoursSel = h('select', {
        className: 'jh-select',
        onChange: (e) => { d.hoursMode = e.target.value; },
      }, [
        { v: 'preset', t: '营业时段：按建筑类型默认' },
        { v: '24h', t: '营业时段：24小时全天开放' },
        { v: 'night', t: '营业时段：夜场 18:00–次日02:00' },
        { v: 'day', t: '营业时段：日间 09:00–22:00' },
      ].map((o) => {
        const opt = h('option', { value: o.v, text: o.t });
        if (d.hoursMode === o.v) opt.setAttribute('selected', '');
        return opt;
      }));
      const girlBox = h('div', { className: 'jh-aerial-zone-row' }, Object.keys(COUNTY_DEFAULT_PORTRAITS).filter(visible).map((gn) => {
        const active = d.girls.includes(gn);
        return h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${active ? ' jh-btn-primary' : ''}`,
          text: active ? `✓ ${gn}` : gn,
          onClick: () => {
            if (active) d.girls = d.girls.filter((x) => x !== gn);
            else d.girls = [...d.girls, gn];
            rerender();
          },
        });
      }));
      const imgUrlInput = h('input', {
        type: 'url',
        className: 'jh-input',
        placeholder: '实景图外链（留空则自动配内置写实实景图）',
        value: d.customImageUrl,
        onInput: (e) => { d.customImageUrl = e.target.value; },
      });
      const l3Input = h('input', {
        type: 'text',
        className: 'jh-input',
        placeholder: '可选自定义 L3 私密反锁区描述',
        value: d.l3Desc,
        onInput: (e) => { d.l3Desc = e.target.value; },
      });

      formCard.appendChild(nameInput);
      formCard.appendChild(presetSel);
      formCard.appendChild(hoursSel);

      formCard.appendChild(h('div', { className: 'jh-aerial-sec-title', text: '指派常驻/看店小妹' }));
      formCard.appendChild(girlBox);
      formCard.appendChild(imgUrlInput);
      formCard.appendChild(l3Input);
      formCard.appendChild(
        h('div', { className: 'jh-row-actions' }, [
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '✅ 落成并标上地图',
            onClick: () => {
              if (!String(d.name || '').trim()) {
                toast?.('请先输入新地点名称', 'error');
                return;
              }
              const saved = saveCustomCountyBuilding(scopeKey, d);
              if (saved) {
                localState.selectedId = saved.id;
                localState.customDraft = null;
                localState.sceneSeed = 0;
                toast?.(`已在金河县地图落成「${saved.name}」！`, 'info');
                rerender();
              }
            },
          }),
          h('button', { type: 'button', className: 'jh-btn jh-btn-ghost', text: '取消', onClick: () => { localState.customDraft = null; rerender(); } }),
        ]),
      );
      mapShell.appendChild(formCard);
    }

    // === 浮窗 2：高德风格点击地点详情弹框（点任意针脚弹出，点 × 或地图空白处收起） ===
    if (!localState.customDraft && localState.selectedId) {
      const cardData = buildCountyBuildingCard(localState.selectedId, {
        scopeKey,
        timeText,
        liveActors,
        currentPlaceName,
        sceneSeed: localState.sceneSeed,
      });
      const { building, openState, sceneUrl } = cardData;
      const girls = cardData.girls.filter(visible).map(g => filter?.view(g) ?? g);
      const detail = h('div', { className: 'jh-card jh-aerial-float-card', dataset: { selectedBuilding: building.id } });

      // 浮窗头部关闭条 + 16:9 实景头图
      detail.appendChild(
        h('div', { className: 'jh-aerial-hero' }, [
          h('img', {
            src: sceneUrl,
            alt: building.name,
            className: 'jh-aerial-hero-img',
            onClick: () => openImageLightbox(sceneUrl, `${building.name} · 实景`),
          }),
          h('div', { className: 'jh-aerial-hero-top' }, [
            h('span', { className: `jh-aerial-status-pill is-${openState.statusCode}`, text: openState.statusBadge }),
            h('div', { className: 'jh-row-actions' }, [
              h('button', {
                type: 'button',
                className: 'jh-aerial-switch-btn',
                text: '🎲 换视角',
                onClick: () => { localState.sceneSeed += 1; rerender(); },
              }),
              h('button', {
                type: 'button',
                className: 'jh-aerial-switch-btn',
                text: '×',
                'aria-label': '关闭地点详情',
                onClick: () => { localState.selectedId = ''; rerender(); },
              }),
            ]),
          ]),
          h('div', { className: 'jh-aerial-hero-cap' }, [
            h('strong', { text: `${building.icon} ${building.name}  ${building.priceTier}` }),
            h('span', { text: `营业时段：${openState.hoursLabel}` }),
          ]),
        ]),
      );

      detail.appendChild(h('p', { className: 'jh-aerial-tagline', text: building.tagline }));

      // 🚗 出行态势与江湖剧场联动条（实时座驾耗时 + 临检概率% + 淋雨警告 + 移动L3/豪车截胡/暗门卡）
      if (gpSnap) {
        const bZoneObj = resolveHeatZone(building.zone);
        const travel = evaluateTravelBrief({
          vehicle: gpSnap.activeVehicle,
          installedModIds: gpSnap.activeVehicle?.installedMods || [],
          zone: bZoneObj,
          weatherId: gpSnap.weather?.id,
          wantedLevel: gpSnap.player?.heatLevel || 0,
          contrabandCount: gpSnap.player?.contrabandCount || 0,
        });
        const firstGirl = girls[0]?.name || gpSnap.activeGirls?.[0]?.name || (filter?.active ? '' : '林雅琪');
        const hasVipPass = Boolean(gpSnap.darkArtifacts?.ownedIds?.includes('art_vip_pass'));
        const triggerMapEvent = async (triggerType, extraPayload = {}) => {
          if (typeof api?.countyControl?.mutateGameplay !== 'function') return;
          const res = await api.countyControl.mutateGameplay({
            action: 'trigger_encounter',
            writeRevision: gpSnap.writeRevision,
            scopeKey,
            payload: {
              triggerType,
              zoneId: bZoneObj.id,
              placeName: building.name,
              girlName: firstGirl,
              propertyName: building.propertyName || building.name,
              ...extraPayload,
            },
          });
          if (!res?.ok) { toast?.(res?.error?.message || '操作失败', 'error'); return; }
          if (res.data?.triggeredEncounter) {
            openCountyEncounterModal({
              encounter: res.data.triggeredEncounter,
              writeRevision: res.data.writeRevision,
              api,
              scopeKey,
              onToast: toast,
              onFillInput: (txt) => draftAndClose(txt),
              onResolved: () => rerender(),
            });
          }
        };

        detail.appendChild(
          h('div', { className: 'jh-aerial-travel-box', dataset: { checkRisk: String(travel.check.percent) } }, [
            h('div', { className: 'jh-aerial-travel-meta' }, [
              h('span', { text: `${travel.stats.type === 'car' ? '🚗' : '🏍️'} 约${travel.etaMins}分钟 · ${bZoneObj.short}风声 ${renderStarString(travel.zoneStars)}` }),
              h('span', { className: `jh-gp-risk-pill is-${travel.check.level}`, text: `临检 ${travel.check.percent}%` }),
            ]),
            travel.rainExposed
              ? h('div', { className: 'jh-aerial-travel-warn', text: `🌧 ${travel.weather.name}骑两轮会淋透——可直接触发「桥洞湿身避雨」特殊剧场！` })
              : null,
            !openState.open && hasVipPass
              ? h('div', { className: 'jh-aerial-travel-vip', text: '🗝️ 已持【暗门万能熟客卡】：无视打烊，可直接走后门进 L3 暗房！' })
              : null,
            h('div', { className: 'jh-row-actions' }, [
              h('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: travel.rainExposed ? '🌧 冒雨骑去(湿身剧场)' : '🏍️ 驱车前往',
                onClick: (ev) => {
                  if (travel.rainExposed) {
                    void triggerMapEvent('rain_shelter');
                    return;
                  }
                  draftAndClose(
                    `（我开着「${gpSnap.activeVehicle?.meta?.nickname || travel.stats.name}」驶向「${building.name}」，路上耗时约 ${travel.etaMins} 分钟，${travel.weather.icon}${travel.weather.name}，停稳车后推门进场。）`,
                    ev.currentTarget,
                    '🏍️ 驱车前往',
                  );
                },
              }),
              travel.check.percent >= 25 || (gpSnap.player?.contrabandCount || 0) > 0
                ? h('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-warn',
                    text: '🕶 暗格潜行/躲临检',
                    onClick: () => { void triggerMapEvent('patrol_ambush'); },
                  })
                : null,
              travel.stats.mobileL3Unlocked
                ? h('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: '💋 车内独处(L3)',
                    onClick: () => { void triggerMapEvent('mobile_l3'); },
                  })
                : null,
              travel.stats.prestige >= 4
                ? h('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: '👑 豪车截胡',
                    onClick: () => { void triggerMapEvent('luxury_intercept'); },
                  })
                : null,
            ]),
          ]),
        );
      }

      // 物业归属与 90° 三层室内改造入口（双向同步 MVU 余额与产权）
      const canBuyOrRenovate = Boolean(building.purchasable || building.isCustom);
      const bInterior = getBuildingInteriorState(scopeKey, building.id, building.preset || '');
      const bOwned = ownedIdSet.has(building.id);
      const bMetrics = computeInteriorMetrics(bInterior);
      const hasDeed = gpSnap?.darkArtifacts?.grayDeedAvailable;
      const payable = hasDeed ? Math.round(building.buyPrice * 0.75) : building.buyPrice;
      const cashStatusText =
        liveCash !== null && building.buyPrice > 0
          ? liveCash >= payable
            ? ` · 兜里 ${formatYuanPrice(liveCash)}（✓ 余额充足）`
            : ` · 兜里 ${formatYuanPrice(liveCash)}（还差 ${formatYuanPrice(payable - liveCash)}）`
          : '';
      const priceHint = building.buyPriceLabel
        ? `官方买断价 ${building.buyPriceLabel}${hasDeed && !bOwned ? ' · 暗契实付 ' + formatYuanPrice(payable) : ''}${building.rentMin ? ` · 月租 ¥${building.rentMin}–${building.rentMax}` : ''}${cashStatusText}`
        : '自建地点仅供预览，不计入产权和收益';
      detail.appendChild(
        h('div', { className: `jh-aerial-owner-box${bOwned ? ' is-owned' : ''}` }, [
          !canBuyOrRenovate
            ? h('div', { className: 'jh-aerial-owner-meta' }, [
                h('strong', { text: '🏛 公共市政地标 · 不可买断' }),
                h('span', { text: '学校/医院/客运站等市政建筑归县里公有，可踩点与触发 L1/L2/L3 剧情' }),
              ])
            : bOwned
              ? h('div', { className: 'jh-aerial-owner-meta' }, [
                  h('strong', { text: `👑 我的名下物业 · ${building.propertyName || building.name} · ★${bMetrics.starLevel}星` }),
                  h('span', { text: `已摆 ${bMetrics.totalItems} 件写实家具 · 日收益 ¥${bMetrics.dailyIncome}` }),
                ])
              : h('div', { className: 'jh-aerial-owner-meta' }, [
                  h('strong', { text: building.isCustom ? `🏠 自建地点 · ${building.name}` : `🏠 可买断改造 · ${building.propertyName || building.name}` }),
                  h('span', { text: priceHint }),
                ]),
          canBuyOrRenovate
            ? h('div', { className: 'jh-row-actions' }, [
                bOwned
                  ? h('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-primary',
                      text: '🏗️ 进入 90° 三层室内改造',
                      onClick: () => { localState.interiorBuildingId = building.id; rerender(); },
                    })
                  : null,
                !bOwned && building.propertyName && building.buyPrice > 0
                  ? h('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs',
                      text: gpSnap?.darkArtifacts?.grayDeedAvailable
                        ? `📜 灰道75折买断(${formatYuanPrice(Math.round(building.buyPrice * 0.75))})`
                        : '📜 主线确认买断',
                      title: '有暗契时确认后由角色卡直接结算。普通买断仍发送主线指令。新卡未就绪时不能使用暗契。',
                      onClick: async (ev) => {
                        if (!gpSnap?.darkArtifacts?.grayDeedAvailable) {
                          draftAndClose(`确认买断 ${building.propertyName}`, ev.currentTarget, '📜 主线确认买断');
                          return;
                        }
                        const amount = Math.round(building.buyPrice * 0.75);
                        if (!globalThis.confirm?.(`使用一张暗契，支付 ${formatYuanPrice(amount)} 买断「${building.propertyName}」？确认后立即结算。`)) return;
                        const result = await api.countyControl.mutateGameplay({
                          action: 'buy_property_with_deed', scopeKey, writeRevision: gpSnap.writeRevision,
                          payload: { assetKey: building.assetKey, amount },
                        });
                        if (!result?.ok) { toast?.(result?.error?.message || '未完成买断', 'error'); return; }
                        toast?.(result.data.message, 'info');
                        rerender();
                      },
                    })
                  : null,
                !bOwned
                  ? h('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-ghost',
                      text: '👁 预览三层俯视图',
                      onClick: () => { localState.interiorBuildingId = building.id; rerender(); },
                    })
                  : h('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-ghost',
                      text: '💰 巡店收租',
                      onClick: (ev) => draftAndClose(`（我回名下物业「${building.propertyName || building.name}」盘了一圈账，收下今日 ¥${bMetrics.dailyIncome} 营收，顺手发红包慰劳看店的小妹。）`, ev.currentTarget, '💰 巡店收租'),
                    }),
                bOwned && gpSnap
                  ? h('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-warn',
                      text: '⚔️ 护妹清场事件',
                      onClick: async () => {
                        const res = await api?.countyControl?.mutateGameplay?.({
                          action: 'trigger_encounter',
            writeRevision: gpSnap.writeRevision,
                          scopeKey,
                          payload: {
                            triggerType: 'property_turf_defense',
                            zoneId: building.zone === 'outer' ? 'south_ind' : building.zone,
                            placeName: building.name,
                            propertyName: building.propertyName || building.name,
                            girlName: girls[0]?.name || (filter?.active ? '' : '林雅琪'),
                          },
                        });
                        if (!res?.ok) { toast?.(res?.error?.message || '操作失败', 'error'); return; }
          if (res.data?.triggeredEncounter) {
                          openCountyEncounterModal({
                            encounter: res.data.triggeredEncounter,
              writeRevision: res.data.writeRevision,
                            api,
                            scopeKey,
                            onToast: toast,
                            onFillInput: (txt) => draftAndClose(txt),
                            onResolved: () => rerender(),
                          });
                        }
                      },
                    })
                  : null,
              ])
            : null,
        ]),
      );

      // 此刻出没的小妹
      if (girls.length > 0) {
        detail.appendChild(h('div', { className: 'jh-aerial-sec-title', text: '此地出没人物（点头像专程去寻她）' }));
        const girlWrap = h('div', { className: 'jh-aerial-girl-list' });
        for (const g of girls) {
          girlWrap.appendChild(
            h('button', {
              type: 'button',
              className: `jh-aerial-girl-chip${g.confirmed ? ' is-confirmed' : g.onShift ? ' is-onshift' : ''}`,
              onClick: (ev) => draftAndClose(`我动身前往「${building.name}」，专门寻正呆在这里的${g.name}，笑着上前打招呼。`, ev.currentTarget, g.name),
            }, [
              g.avatar ? h('img', { src: g.avatar, alt: g.name, className: 'jh-aerial-girl-av' }) : null,
              h('div', { className: 'jh-aerial-girl-meta' }, [
                h('strong', { text: g.name }),
                h('span', { text: g.role }),
              ]),
            ]),
          );
        }
        detail.appendChild(girlWrap);
      }

      // L1 / L2 / L3 三级空间交互
      const curLevel = building.spaces?.[localState.activeSpaceLevel] ? localState.activeSpaceLevel : 'L1';
      const curSpace = building.spaces?.[curLevel];
      detail.appendChild(h('div', { className: 'jh-aerial-sec-title', text: '官方世界书 · L1 / L2 / L3 三级空间' }));
      detail.appendChild(
        h('div', { className: 'jh-aerial-level-tabs', role: 'tablist' }, ['L1', 'L2', 'L3'].map((lv) => {
          const labels = { L1: 'L1 公共', L2: 'L2 半封闭', L3: 'L3 私密' };
          return h('button', {
            type: 'button',
            className: `jh-aerial-level-tab is-${lv.toLowerCase()}${curLevel === lv ? ' is-active' : ''}`,
            dataset: { spaceLevel: lv },
            text: labels[lv],
            onClick: () => { localState.activeSpaceLevel = lv; rerender(); },
          });
        })),
      );
      if (curSpace) {
        const goSpaceBtn = h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-aerial-space-go',
          text: `⚡ ${curSpace.actionLabel}`,
          onClick: () => draftAndClose(curSpace.prompt, goSpaceBtn, `⚡ ${curSpace.actionLabel}`),
        });
        detail.appendChild(
          h('div', { className: `jh-aerial-space-card is-${curLevel.toLowerCase()}` }, [
            h('strong', { text: curSpace.title }),
            h('p', { text: curSpace.desc }),
            !openState.open
              ? h('div', { className: 'jh-aerial-closed-tip', text: '提示：当前时段已打烊，点击前往将按“暗门/后巷潜访”入戏。' })
              : null,
            goSpaceBtn,
          ]),
        );
      }

      // 场地专属消费与打工
      if (Array.isArray(building.interactions) && building.interactions.length > 0) {
        detail.appendChild(h('div', { className: 'jh-aerial-sec-title', text: '场地专属互动与生计' }));
        const actRow = h('div', { className: 'jh-aerial-act-grid' });
        for (const act of building.interactions) {
          const actBtn = h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-aerial-act-btn',
            text: act.label,
            onClick: () => draftAndClose(act.prompt, actBtn, act.label),
          });
          actRow.appendChild(actBtn);
        }
        detail.appendChild(actRow);
      }

      // 真 AI 实时踩点探听风声 + 拆除自建
      const scoutRec = localState.scoutCache.get(building.id);
      const scoutBtn = h('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        disabled: localState.scoutBusy,
        text: localState.scoutBusy ? 'AI 侦察此地实况中…' : '👂 AI 实时探听此地风声',
        onClick: async () => {
          if (localState.scoutBusy) return;
          if (typeof api?.atlas?.scoutLocation !== 'function') {
            toast?.('当前环境未接入实时踩点接口', 'error');
            return;
          }
          localState.scoutBusy = true;
          rerender();
          try {
            const res = await api.atlas.scoutLocation({
              buildingId: building.id,
              buildingName: building.name,
              timeText,
              openLabel: `${openState.statusBadge}（${openState.hoursLabel}）`,
              girlsSummary: girls.map((g) => `${g.name}(${g.role})`).join('、'),
              spaceSummary: `L1:${building.spaces?.L1?.title || ''} / L2:${building.spaces?.L2?.title || ''} / L3:${building.spaces?.L3?.title || ''}`,
            });
            if (!res?.ok) {
              toast?.(res?.error?.message || 'AI 踩点失败', 'error');
              return;
            }
            localState.scoutCache.set(building.id, res.data);
            toast?.(`已探得「${building.name}」此刻实况风声`, 'info');
          } finally {
            localState.scoutBusy = false;
            rerender();
          }
        },
      });
      detail.appendChild(
        h('div', { className: 'jh-aerial-scout-bar' }, [
          scoutBtn,
          building.isCustom
            ? h('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-warn',
                text: '🗑 拆除自建',
                onClick: () => {
                  deleteCustomCountyBuilding(scopeKey, building.id);
                  localState.selectedId = '';
                  toast?.(`已拆除自建地点「${building.name}」`, 'info');
                  rerender();
                },
              })
            : null,
        ]),
      );

      if (scoutRec?.summary) {
        detail.appendChild(
          h('div', { className: 'jh-aerial-scout-box' }, [
            h('div', { className: 'jh-aerial-scout-head', text: `📡 实况风声 · ${building.name}` }),
            h('p', { text: scoutRec.summary }),
            ...(Array.isArray(scoutRec.hooks) ? scoutRec.hooks.slice(0, 2).map((hk) => {
              const hb = h('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: `⚡ ${hk.label || '顺着风声进场'}`,
                onClick: () => draftAndClose(hk.prompt || hk.label, hb, `⚡ ${hk.label || '顺着风声进场'}`),
              });
              return hb;
            }) : []),
          ]),
        );
      }

      mapShell.appendChild(detail);
    }

    host.appendChild(mapShell);

    // 可展开：全部 74 处实景地点画廊速查
    if (localState.showAll74) {
      const all74 = listAllCounty74Scenes();
      host.appendChild(
        h('div', { className: 'jh-card jh-aerial-all74' }, [
          h('div', { className: 'jh-card-title', text: '金河县全部 74 处实景地点速览（点任意卡片查看或直接前往）' }),
          h('div', { className: 'jh-aerial-all74-grid' }, all74.map((item) =>
            h('button', {
              type: 'button',
              className: 'jh-aerial-all74-card',
              onClick: () => {
                if (item.building) {
                  localState.selectedId = item.building.id;
                  localState.showAll74 = false;
                  rerender();
                } else {
                  draftAndClose(`我动身前往金河县「${item.name}」，四下打量眼前的动静与熟人。`);
                }
              },
            }, [
              h('img', { src: item.url, alt: item.name, loading: 'lazy' }),
              h('span', { text: item.building ? `${item.building.icon} ${item.name}` : item.name }),
            ]),
          )),
        ]),
      );
    }
  }

  return { renderInto };
}
