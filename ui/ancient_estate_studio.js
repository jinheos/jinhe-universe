/**
 * 金河宇宙 OS 7.6 · 《祖宗在上》3×3 九宫格无缝生长「祖宅大营造工坊」（纯 DOM，零 innerHTML，按需懒加载）
 *
 * 两大核心视角：
 * 1. 全府鸟瞰（3×3 九宫格大宗地）：已购地块无缝拼接，邻地可点买地扩建，支持缩放与拖拽漫游；
 * 2. 单院精装（12×8 网格）：摆放 24 件古风俯视家具、旋转/撤走、中心三阶原地翻新（永不丢家具）、安排女主入住。
 */

import {
  CORE_STAGES,
  ESTATE_PLOTS,
  PLOT_BY_ID,
  PLOT_GRID_COLS,
  PLOT_GRID_ROWS,
  ANCIENT_FURNITURE_CATEGORIES,
  ANCIENT_FURNITURE_CATALOG,
  FURNITURE_BY_ID,
  resolvePlotImageUrl,
  getAdjacentUnlockablePlotIds,
  computeEstateScaleTitle,
  canPlaceAncientFurniture,
  createDefaultAncientEstate,
} from '../core/ancient_estate_engine.js';
import { createAncientFurnitureSvg } from '../core/ancient_furniture_svg.js';

const LOCAL_ESTATE_KEY_PREFIX = 'jinhe_ancient_estate_local_v1::';

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'disabled' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

export function openAncientEstateStudio({
  api = null,
  doc = typeof document !== 'undefined' ? document : null,
  scopeKey = 'default',
  toast = () => {},
  compose = () => {},
} = {}) {
  if (!doc || !doc.body) return null;
  const old = doc.getElementById('jinhe-ancient-estate-modal');
  if (old) old.remove();

  let viewMode = 'panorama'; // 'panorama' | 'plot'
  let activePlotId = 'core';
  let zoom = 1;
  let activeCat = 'hall';
  let selectedFurnitureId = ANCIENT_FURNITURE_CATALOG[0].id;
  let placementRot = 0;
  let rightTab = 'furniture'; // 'furniture' | 'residents'
  let pendingAction = null;
  let busy = false;

  const localKey = LOCAL_ESTATE_KEY_PREFIX + scopeKey;

  function loadLocalEstate() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(localKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.地块)) return parsed;
      }
    } catch {}
    return createDefaultAncientEstate();
  }

  function saveLocalEstate(data) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(localKey, JSON.stringify(data));
    } catch {}
  }

  function getKernel() {
    return api?.family?.kernel?.() || null;
  }

  function getSnapshot() {
    const k = getKernel();
    const snap = k?.getSnapshot?.() || null;
    if (snap?.estate) return { snap, estate: snap.estate, usingKernel: true };
    return { snap, estate: loadLocalEstate(), usingKernel: false };
  }

  async function runAction(actionKey, arg = {}, { skipConfirm = false } = {}) {
    const { usingKernel, estate } = getSnapshot();
    if (usingKernel) {
      const k = getKernel();
      if (!skipConfirm) {
        const res = k.preview(actionKey, arg);
        if (!res?.ok) {
          toast(res?.reason || '无法执行该营造动作', 'warn');
          return;
        }
        pendingAction = { actionKey, arg, title: res.title || actionKey, detail: res.detail || '' };
        render();
        return;
      }
      busy = true;
      render();
      try {
        const res = await k.commit(actionKey, arg);
        if (!res?.ok) toast(res?.reason || '落印失败', 'warn');
        else {
          pendingAction = null;
          toast(res.detail || '营造已落印', 'info');
        }
      } finally {
        busy = false;
        render();
      }
      return;
    }
    // 无 2.0 内核桥时本地沙盘直跑（兼容老 1.1 卡与离线预览）
    const next = JSON.parse(JSON.stringify(estate));
    if (actionKey === '扩建地块') {
      const adj = getAdjacentUnlockablePlotIds(next.地块);
      if (!adj.includes(arg.plotId)) return toast('仅可扩建相邻地皮', 'warn');
      next.地块.push(arg.plotId);
      saveLocalEstate(next);
      toast(`已扩建「${PLOT_BY_ID[arg.plotId]?.name || arg.plotId}」（本机预览存档）`, 'info');
    } else if (actionKey === '翻新主宅') {
      if ((next.核心阶 || 1) >= 3) return toast('主宅已达最高阶', 'info');
      next.核心阶 = Number(next.核心阶 || 1) + 1;
      saveLocalEstate(next);
      toast(`主宅已原地翻新至第 ${next.核心阶} 阶（原有家具保留）`, 'info');
    } else if (actionKey === '摆放家具') {
      const chk = canPlaceAncientFurniture(next, arg);
      if (!chk.ok) return toast(chk.reason, 'warn');
      next.家具.push({ uid: 'lf_' + Date.now() + '_' + next.家具.length, ...arg });
      saveLocalEstate(next);
    } else if (actionKey === '移走家具') {
      next.家具 = next.家具.filter(f => f.uid !== arg.uid);
      saveLocalEstate(next);
    } else if (actionKey === '安排入住') {
      next.入住 = (next.入住 || []).filter(r => r.name !== arg.name);
      next.入住.push({ name: arg.name, plotId: arg.plotId, x: arg.x ?? 5, y: arg.y ?? 3 });
      saveLocalEstate(next);
      toast(`已请 ${arg.name} 入住`, 'info');
    }
    pendingAction = null;
    render();
  }

  const overlay = h(doc, 'div', {
    id: 'jinhe-ancient-estate-modal',
    className: 'jh-anc-estate-overlay',
    role: 'dialog',
    'aria-label': '祖宅九宫大营造工坊',
  });

  function close() {
    overlay.remove();
  }

  function renderFurnitureLayer(plotId, estate, interactive) {
    const layer = h(doc, 'div', { className: 'jh-anc-furni-layer' });
    const items = (estate.家具 || []).filter(f => f.plotId === plotId);
    for (const item of items) {
      const def = FURNITURE_BY_ID[item.itemId] || { name: item.itemId, w: 1, h: 1 };
      const rot = Number(item.rot || 0) % 360;
      const w = rot % 180 === 90 ? def.h : def.w;
      const hCells = rot % 180 === 90 ? def.w : def.h;
      const box = h(
        doc,
        'div',
        {
          className: 'jh-anc-furni-item',
          title: interactive ? `${def.name}（点击撤去）` : def.name,
          style: {
            left: `${(item.x / PLOT_GRID_COLS) * 100}%`,
            top: `${(item.y / PLOT_GRID_ROWS) * 100}%`,
            width: `${(w / PLOT_GRID_COLS) * 100}%`,
            height: `${(hCells / PLOT_GRID_ROWS) * 100}%`,
          },
          onClick: interactive
            ? ev => {
                ev.stopPropagation();
                runAction('移走家具', { uid: item.uid }, { skipConfirm: true });
              }
            : null,
        },
        [createAncientFurnitureSvg(doc, item.itemId, { w, h: hCells })],
      );
      layer.appendChild(box);
    }
    const residents = (estate.入住 || []).filter(r => r.plotId === plotId);
    for (const res of residents) {
      layer.appendChild(
        h(doc, 'div', {
          className: 'jh-anc-resident-pin',
          text: res.name,
          style: {
            left: `${((Number(res.x ?? 5) + 0.5) / PLOT_GRID_COLS) * 100}%`,
            top: `${((Number(res.y ?? 3) + 0.5) / PLOT_GRID_ROWS) * 100}%`,
          },
        }),
      );
    }
    return layer;
  }

  function renderPanoramaBoard(estate) {
    const unlocked = new Set(estate.地块 || ['core']);
    const unlockable = new Set(getAdjacentUnlockablePlotIds(estate.地块));
    const coreStage = Number(estate.核心阶 || 1);

    const grid = h(doc, 'div', {
      className: 'jh-anc-pano-grid',
      style: { transform: `scale(${zoom})`, transformOrigin: 'center center' },
    });

    for (const plot of ESTATE_PLOTS) {
      const isOwned = unlocked.has(plot.id);
      const isNext = unlockable.has(plot.id);
      if (isOwned) {
        const title = plot.id === 'core' ? (CORE_STAGES[coreStage - 1]?.title || plot.name) : plot.name;
        const tile = h(
          doc,
          'div',
          {
            className: 'jh-anc-plot-tile is-owned',
            title: `点击进入「${title}」精装摆家具`,
            onClick: () => {
              activePlotId = plot.id;
              viewMode = 'plot';
              render();
            },
          },
          [
            h(doc, 'img', {
              className: 'jh-anc-plot-img',
              src: resolvePlotImageUrl(plot.id, coreStage),
              alt: title,
              loading: 'lazy',
              decoding: 'async',
            }),
            renderFurnitureLayer(plot.id, estate, false),
            h(doc, 'div', { className: 'jh-anc-plot-badge', text: title }),
          ],
        );
        grid.appendChild(tile);
      } else {
        const fog = h(
          doc,
          'div',
          { className: 'jh-anc-plot-tile ' + (isNext ? 'is-unlockable' : 'is-fog') },
          [
            h(doc, 'div', { className: 'jh-anc-fog-name', text: plot.name }),
            h(doc, 'div', { className: 'jh-anc-fog-role', text: plot.role }),
            isNext
              ? h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn is-primary',
                  text: `买地扩建 · ${plot.cost} 文`,
                  onClick: ev => {
                    ev.stopPropagation();
                    runAction('扩建地块', { plotId: plot.id });
                  },
                })
              : h(doc, 'span', { className: 'jh-anc-fog-hint', text: '需先买通相邻院落' }),
          ],
        );
        grid.appendChild(fog);
      }
    }

    return h(doc, 'div', { className: 'jh-anc-viewport' }, [grid]);
  }

  function renderSinglePlotBoard(estate) {
    const plot = PLOT_BY_ID[activePlotId] || PLOT_BY_ID.core;
    const coreStage = Number(estate.核心阶 || 1);
    const title = plot.id === 'core' ? (CORE_STAGES[coreStage - 1]?.title || plot.name) : plot.name;

    const canvas = h(doc, 'div', { className: 'jh-anc-single-canvas' }, [
      h(doc, 'img', {
        className: 'jh-anc-plot-img',
        src: resolvePlotImageUrl(plot.id, coreStage),
        alt: title,
      }),
      renderFurnitureLayer(plot.id, estate, true),
    ]);

    const gridOverlay = h(doc, 'div', { className: 'jh-anc-grid-overlay' });
    for (let y = 0; y < PLOT_GRID_ROWS; y++) {
      for (let x = 0; x < PLOT_GRID_COLS; x++) {
        gridOverlay.appendChild(
          h(doc, 'button', {
            type: 'button',
            className: 'jh-anc-grid-cell',
            title: `格(${x + 1},${y + 1}) 点击摆放所选家具`,
            onClick: () => {
              if (!selectedFurnitureId) return;
              const chk = canPlaceAncientFurniture(estate, {
                plotId: plot.id,
                itemId: selectedFurnitureId,
                x,
                y,
                rot: placementRot,
              });
              if (!chk.ok) return toast(chk.reason, 'warn');
              runAction('摆放家具', { plotId: plot.id, itemId: selectedFurnitureId, x, y, rot: placementRot }, { skipConfirm: true });
            },
          }),
        );
      }
    }
    canvas.appendChild(gridOverlay);
    return h(doc, 'div', { className: 'jh-anc-single-wrap' }, [canvas]);
  }

  function renderSidebar(snap, estate) {
    const side = h(doc, 'aside', { className: 'jh-anc-sidebar' });
    const coreStage = Number(estate.核心阶 || 1);
    const nextCore = CORE_STAGES.find(s => s.level === coreStage + 1) || null;

    // 中心主宅三阶原地翻新卡
    const coreCard = h(doc, 'div', { className: 'jh-anc-side-card' }, [
      h(doc, 'div', { className: 'jh-anc-side-hd', text: `主宅规格 · 第 ${coreStage}/3 阶` }),
      h(doc, 'p', { text: CORE_STAGES[coreStage - 1]?.title || '' }),
      nextCore
        ? h(doc, 'button', {
            type: 'button',
            className: 'jh-btn is-primary',
            text: `翻新至「${nextCore.title}」(${nextCore.cost}文)`,
            onClick: () => runAction('翻新主宅', {}),
          })
        : h(doc, 'p', { text: '已达五进雕梁最高主殿，原家具全数留存。' }),
    ]);
    side.appendChild(coreCard);

    if (viewMode === 'panorama') {
      const listCard = h(doc, 'div', { className: 'jh-anc-side-card' }, [
        h(doc, 'div', { className: 'jh-anc-side-hd', text: `已建院落 (${(estate.地块 || []).length}/9)` }),
        h(doc, 'p', { text: '点击画布中任意已建院落放大进入单院精装；点击相邻灰地即可买地向外扩建。' }),
      ]);
      for (const pid of estate.地块 || ['core']) {
        const p = PLOT_BY_ID[pid];
        if (!p) continue;
        listCard.appendChild(
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn',
            text: `精装 · ${pid === 'core' ? CORE_STAGES[coreStage - 1].title : p.name}`,
            onClick: () => {
              activePlotId = pid;
              viewMode = 'plot';
              render();
            },
          }),
        );
      }
      side.appendChild(listCard);
      return side;
    }

    // 单院精装右侧栏：古风家具 / 入住人物切换
    side.appendChild(
      h(doc, 'div', { className: 'jh-anc-side-tabs' }, [
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn' + (rightTab === 'furniture' ? ' is-primary' : ''),
          text: '古风家具 (24)',
          onClick: () => { rightTab = 'furniture'; render(); },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn' + (rightTab === 'residents' ? ' is-primary' : ''),
          text: '安排入住',
          onClick: () => { rightTab = 'residents'; render(); },
        }),
      ]),
    );

    if (rightTab === 'furniture') {
      const catRow = h(doc, 'div', { className: 'jh-anc-cat-row' });
      for (const c of ANCIENT_FURNITURE_CATEGORIES) {
        catRow.appendChild(
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn' + (activeCat === c.id ? ' is-primary' : ''),
            text: c.label,
            onClick: () => { activeCat = c.id; render(); },
          }),
        );
      }
      side.appendChild(catRow);
      side.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn',
          text: `旋转角度：${placementRot}°（点击切 90°）`,
          onClick: () => { placementRot = (placementRot + 90) % 360; render(); },
        }),
      );
      const list = h(doc, 'div', { className: 'jh-anc-furni-list' });
      for (const item of ANCIENT_FURNITURE_CATALOG.filter(f => f.cat === activeCat)) {
        list.appendChild(
          h(
            doc,
            'button',
            {
              type: 'button',
              className: 'jh-anc-furni-card' + (selectedFurnitureId === item.id ? ' is-active' : ''),
              onClick: () => { selectedFurnitureId = item.id; render(); },
            },
            [
              h(doc, 'div', { className: 'jh-anc-furni-thumb' }, [createAncientFurnitureSvg(doc, item.id, { w: item.w, h: item.h })]),
              h(doc, 'div', { className: 'jh-anc-furni-meta' }, [
                h(doc, 'b', { text: `${item.name} (${item.w}×${item.h})` }),
                h(doc, 'span', { text: item.desc }),
              ]),
            ],
          ),
        );
      }
      side.appendChild(list);
    } else {
      const roster = snap?.roster || [];
      const resBox = h(doc, 'div', { className: 'jh-anc-side-card' }, [
        h(doc, 'div', { className: 'jh-anc-side-hd', text: `请入「${PLOT_BY_ID[activePlotId]?.name || '此院'}」居住` }),
      ]);
      if (!roster.length) {
        resBox.appendChild(h(doc, 'p', { text: '本局暂未读取到在册人物（开启 2.0 融合版开族后即可安排女主与家人入住）。' }));
      }
      for (const r of roster) {
        resBox.appendChild(
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn',
            text: `安排 ${r.name} 入住此院`,
            onClick: () => runAction('安排入住', { plotId: activePlotId, name: r.name, x: 5, y: 3 }, { skipConfirm: true }),
          }),
        );
      }
      side.appendChild(resBox);
    }
    return side;
  }

  function render() {
    const { snap, estate } = getSnapshot();
    const count = (estate.地块 || ['core']).length;
    const coreStage = Number(estate.核心阶 || 1);
    const scaleTitle = computeEstateScaleTitle(count, coreStage);
    const cashText = snap?.assets?.ledgerOpened
      ? `公账 ${snap.assets.publicCash} 文`
      : snap?.self?.personalCash !== null && snap?.self?.personalCash !== undefined
        ? `个人盘缠 ${snap.self.personalCash} 文`
        : '营造沙盘';

    overlay.replaceChildren();
    const shell = h(doc, 'div', { className: 'jh-anc-estate-shell' });

    const topBar = h(doc, 'header', { className: 'jh-anc-estate-top' }, [
      h(doc, 'div', { className: 'jh-anc-estate-title' }, [
        h(doc, 'b', { text: `祖宅大营造 · ${scaleTitle} (${count}/9 院)` }),
        h(doc, 'span', { text: `${cashText} ｜ 家具 ${(estate.家具 || []).length} 件` }),
      ]),
      h(doc, 'div', { className: 'jh-anc-estate-actions' }, [
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn' + (viewMode === 'panorama' ? ' is-primary' : ''),
          text: '全府鸟瞰 (3×3)',
          onClick: () => { viewMode = 'panorama'; render(); },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn' + (viewMode === 'plot' ? ' is-primary' : ''),
          text: `单院精装 (${PLOT_BY_ID[activePlotId]?.name || '核心院'})`,
          onClick: () => { viewMode = 'plot'; render(); },
        }),
        viewMode === 'panorama'
          ? h(doc, 'button', {
              type: 'button',
              className: 'jh-btn',
              text: `缩放 ${Math.round(zoom * 100)}%`,
              onClick: () => {
                zoom = zoom < 0.7 ? 1 : zoom < 1.2 ? 1.35 : 0.65;
                render();
              },
            })
          : null,
        h(doc, 'button', {
          type: 'button',
          className: 'jh-btn',
          text: '带回正文',
          onClick: () => {
            const names = (estate.地块 || ['core']).map(id => (id === 'core' ? CORE_STAGES[coreStage - 1].title : PLOT_BY_ID[id]?.name)).filter(Boolean);
            compose(`我站在桥北祖宅放眼望去，如今府邸已连成「${scaleTitle}」，涵盖${names.join('、')}，共添置家具${(estate.家具 || []).length}件。`);
            toast('大府近况已填入主输入框', 'info');
          },
        }),
        h(doc, 'button', { type: 'button', className: 'jh-btn', text: '关闭', onClick: close }),
      ]),
    ]);
    shell.appendChild(topBar);

    if (pendingAction) {
      shell.appendChild(
        h(doc, 'div', { className: 'jh-anc-confirm-bar' }, [
          h(doc, 'span', { text: `待确认 · ${pendingAction.title}：${pendingAction.detail}` }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn is-primary',
            disabled: busy,
            text: busy ? '动工落印中…' : '确认动工',
            onClick: () => runAction(pendingAction.actionKey, pendingAction.arg, { skipConfirm: true }),
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn',
            disabled: busy,
            text: '取消',
            onClick: () => { pendingAction = null; render(); },
          }),
        ]),
      );
    }

    const body = h(doc, 'div', { className: 'jh-anc-estate-body' }, [
      viewMode === 'panorama' ? renderPanoramaBoard(estate) : renderSinglePlotBoard(estate),
      renderSidebar(snap, estate),
    ]);
    shell.appendChild(body);
    overlay.appendChild(shell);
  }

  render();
  doc.body.appendChild(overlay);
  return { close, rerender: render };
}
