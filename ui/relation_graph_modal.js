/**
 * 金河宇宙 OS · 「🕸 人物羁绊图谱」可拖拽纯 SVG 星图浮窗（零 innerHTML，确定性布局）
 *
 * 特点：
 * - 纯 SVG DOM 节点（createElementNS），绝不使用 innerHTML；
 * - 确定性力导向算法保证每次打开节点位置完全稳定不跳动；
 * - 支持放大/缩小/居中复位、点击人物节点查看情感状态并一键进「细察 / 私访」、点击丝线看双方关系。
 */

import { buildRelationGraphData, computeDeterministicGraphLayout } from '../core/relation_graph.js';
import { bindFloatingDrag, bindFloatingResize } from './floating_drag.js';
import { captureFocusTrigger, focusContainer, restoreFocus } from './modal_a11y.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRAPH_POS_KEY = 'jinhe-graph-window-pos-v1';

const TONE_META = Object.freeze({
  romance: { color: '#ff5c9b', dash: '', label: '炽绯 · 情愫' },
  trust: { color: '#e6b86a', dash: '', label: '鎏金 · 互信' },
  spark: { color: '#c47bff', dash: '6 4', label: '魅紫 · 暗涌/修罗场' },
  rival: { color: '#94a3b8', dash: '3 4', label: '玄灰 · 戒备/敌对' },
});

function el(tag, attrs = {}, children = []) {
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

function svgEl(tag, attrs = {}, children = []) {
  const node =
    typeof document.createElementNS === 'function'
      ? document.createElementNS(SVG_NS, tag)
      : document.createElement(tag);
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

let activeGraphWin = null;
let activeUnbindDrag = null;
let activeUnbindResize = null;
let activeFocusTrigger = null;

export function isRelationGraphModalOpen() {
  return Boolean(activeGraphWin && activeGraphWin.parentNode);
}

export function closeRelationGraphModal() {
  if (typeof activeUnbindDrag === 'function') activeUnbindDrag();
  activeUnbindDrag = null;
  if (typeof activeUnbindResize === 'function') activeUnbindResize();
  activeUnbindResize = null;
  if (activeGraphWin && activeGraphWin.parentNode) {
    activeGraphWin.parentNode.removeChild(activeGraphWin);
  }
  activeGraphWin = null;
  const prev = activeFocusTrigger;
  activeFocusTrigger = null;
  restoreFocus(prev);
}

export function openRelationGraphModal({
  snapshot,
  onSelectActor,
  onOpenDossier,
  onOpenVisit,
} = {}) {
  const trigger = captureFocusTrigger();
  closeRelationGraphModal();
  activeFocusTrigger = trigger;
  const data = buildRelationGraphData(snapshot || {});
  const width = 760;
  const height = 460;
  const positions = computeDeterministicGraphLayout(data, { width, height });

  let zoom = 1;
  let isFolded = false;
  let isExpanded = false;
  let selectedItem = data.nodes[1] || data.nodes[0] || null;

  const inspectorEl = el('div', { className: 'jh-graph-inspector' });
  const svgWrap = el('div', { className: 'jh-graph-canvas-wrap' });

  function renderInspector() {
    inspectorEl.textContent = '';
    if (!selectedItem) {
      inspectorEl.appendChild(el('div', { className: 'jh-muted', text: '点击任意星图节点或丝线查看羁绊详情。' }));
      return;
    }
    if (selectedItem.from && selectedItem.to) {
      const meta = TONE_META[selectedItem.tone] || TONE_META.romance;
      inspectorEl.appendChild(
        el('div', { className: 'jh-graph-insp-row' }, [
          el('strong', { text: `丝线 · ${selectedItem.label}` }),
          el('span', { className: 'jh-graph-insp-tag', text: meta.label }),
        ]),
      );
      inspectorEl.appendChild(el('div', { className: 'jh-graph-insp-desc', text: selectedItem.detail || '' }));
      return;
    }

    const nd = selectedItem;
    inspectorEl.appendChild(
      el('div', { className: 'jh-graph-insp-row' }, [
        el('strong', { text: `${nd.name}${nd.present ? '（在场）' : '（幕外）'}` }),
        el('span', { className: 'jh-graph-insp-tag', text: nd.emotionLabel || '情感状态' }),
      ]),
    );
    if (nd.identity) {
      inspectorEl.appendChild(el('div', { className: 'jh-graph-insp-desc', text: nd.identity }));
    }
    if (nd.actor) {
      inspectorEl.appendChild(
        el('div', { className: 'jh-graph-insp-actions' }, [
          typeof onSelectActor === 'function'
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '✨ 聚焦画屏',
                onClick: () => onSelectActor(nd.actor),
              })
            : null,
          typeof onOpenDossier === 'function'
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '🔍 细察密档',
                onClick: () => onOpenDossier(nd.actor),
              })
            : null,
          typeof onOpenVisit === 'function'
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '🕯 暗室私访',
                onClick: () => onOpenVisit(nd.actor),
              })
            : null,
        ]),
      );
    }
  }

  function renderSvg() {
    svgWrap.textContent = '';
    const vw = Math.round(width / zoom);
    const vh = Math.round(height / zoom);
    const vx = Math.round((width - vw) / 2);
    const vy = Math.round((height - vh) / 2);

    const svg = svgEl('svg', {
      class: 'jh-graph-svg',
      viewBox: `${vx} ${vy} ${vw} ${vh}`,
      role: 'img',
      'aria-label': '金河人物羁绊图谱',
    });

    // 背景同心星轨装饰环
    svg.appendChild(svgEl('circle', { cx: width / 2, cy: height / 2, r: 120, fill: 'none', stroke: 'rgba(255,155,195,0.1)', 'stroke-dasharray': '4 6' }));
    svg.appendChild(svgEl('circle', { cx: width / 2, cy: height / 2, r: 205, fill: 'none', stroke: 'rgba(230,184,106,0.08)', 'stroke-dasharray': '3 8' }));

    // 边
    for (const edge of data.edges) {
      const p1 = positions.get(edge.from);
      const p2 = positions.get(edge.to);
      if (!p1 || !p2) continue;
      const meta = TONE_META[edge.tone] || TONE_META.romance;
      const isSelected = selectedItem?.id === edge.id;
      const g = svgEl('g', {
        class: 'jh-graph-edge',
        style: 'cursor:pointer',
        onClick: () => {
          selectedItem = edge;
          renderSvg();
          renderInspector();
        },
      });
      g.appendChild(
        svgEl('line', {
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          stroke: meta.color,
          'stroke-width': isSelected ? 3.2 : 1.8,
          'stroke-opacity': isSelected ? 1 : 0.72,
          ...(meta.dash ? { 'stroke-dasharray': meta.dash } : {}),
        }),
      );
      const mx = Math.round((p1.x + p2.x) / 2);
      const my = Math.round((p1.y + p2.y) / 2) - 6;
      g.appendChild(
        svgEl('text', {
          x: mx,
          y: my,
          'text-anchor': 'middle',
          fill: meta.color,
          'font-size': '11',
          text: edge.label.slice(0, 12),
        }),
      );
      svg.appendChild(g);
    }

    // 节点
    for (const nd of data.nodes) {
      const pos = positions.get(nd.id);
      if (!pos) continue;
      const isSelected = selectedItem?.id === nd.id;
      const r = nd.isProtagonist ? 28 : nd.present ? 24 : 19;
      const ringColor = nd.isProtagonist
        ? '#f2c777'
        : (TONE_META[nd.tone] || TONE_META.romance).color;

      const g = svgEl('g', {
        class: 'jh-graph-node',
        style: 'cursor:pointer',
        onClick: () => {
          selectedItem = nd;
          renderSvg();
          renderInspector();
        },
      });

      if (isSelected) {
        g.appendChild(
          svgEl('circle', {
            cx: pos.x,
            cy: pos.y,
            r: r + 6,
            fill: 'none',
            stroke: ringColor,
            'stroke-width': 2,
            'stroke-opacity': 0.55,
          }),
        );
      }

      g.appendChild(
        svgEl('circle', {
          cx: pos.x,
          cy: pos.y,
          r,
          fill: nd.isProtagonist ? '#3a2218' : '#261428',
          stroke: ringColor,
          'stroke-width': isSelected ? 3 : 2,
        }),
      );

      g.appendChild(
        svgEl('text', {
          x: pos.x,
          y: pos.y + 5,
          'text-anchor': 'middle',
          fill: '#fff3f8',
          'font-size': nd.isProtagonist ? '14' : '13',
          'font-weight': '700',
          text: String(nd.name || '?').slice(0, 2),
        }),
      );

      g.appendChild(
        svgEl('text', {
          x: pos.x,
          y: pos.y + r + 15,
          'text-anchor': 'middle',
          fill: '#f1d6e5',
          'font-size': '11.5',
          text: nd.name,
        }),
      );

      svg.appendChild(g);
    }

    svgWrap.appendChild(svg);
  }

  const expandBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '⤢ 放大',
    onClick: () => {
      isExpanded = !isExpanded;
      isFolded = false;
      win.classList.toggle('is-expanded', isExpanded);
      win.classList.remove('is-folded');
      expandBtn.textContent = isExpanded ? '⤡ 还原' : '⤢ 放大';
    },
  });

  const foldBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '— 折起',
    onClick: () => {
      isFolded = !isFolded;
      win.classList.toggle('is-folded', isFolded);
      foldBtn.textContent = isFolded ? '展开' : '— 折起';
    },
  });

  const dragBar = el('div', {
    className: 'jh-visit-dragbar',
    title: '按住拖动人物羁绊图谱浮窗',
  }, [
    el('div', { className: 'jh-visit-drag-left' }, [
      el('span', { className: 'jh-iv-drag-grip', text: '⋮⋮' }),
      el('strong', { className: 'jh-visit-title', text: `🕸 人物羁绊图谱（${Math.max(0, data.nodes.length - 1)} 位人物）` }),
    ]),
    el('div', { className: 'jh-visit-drag-right' }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '+',
        title: '放大画布',
        onClick: () => {
          zoom = Math.min(2, Number((zoom + 0.2).toFixed(2)));
          renderSvg();
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '-',
        title: '缩小画布',
        onClick: () => {
          zoom = Math.max(0.6, Number((zoom - 0.2).toFixed(2)));
          renderSvg();
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '↺',
        title: '重置缩放',
        onClick: () => {
          zoom = 1;
          renderSvg();
        },
      }),
      foldBtn,
      expandBtn,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '×',
        onClick: () => closeRelationGraphModal(),
      }),
    ]),
  ]);

  const legendBar = el(
    'div',
    { className: 'jh-graph-legend' },
    Object.values(TONE_META).map((m) => {
      const dot = el('span', { className: 'jh-graph-dot' });
      dot.style.background = m.color;
      return el('span', { className: 'jh-graph-legend-item' }, [dot, el('span', { text: m.label })]);
    }),
  );

  const win = el('div', {
    id: 'jinhe-graph-overlay',
    className: 'jh-graph-window',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-label': '金河人物羁绊图谱',
  }, [dragBar, legendBar, svgWrap, inspectorEl]);

  win.style.position = 'fixed';
  win.style.zIndex = '10011';
  if ((Number(globalThis.innerWidth) || 1280) >= 768) {
    win.style.top = '64px';
    win.style.left = '36px';
  }

  activeGraphWin = win;
  document.body.appendChild(win);
  focusContainer(win);
  activeUnbindDrag = bindFloatingDrag(
    dragBar,
    win,
    GRAPH_POS_KEY,
    () => win.offsetWidth || 620,
    () => win.offsetHeight || 520,
    {
      onDragStart: () => win.classList.add('is-dragging'),
      onDragEnd: () => win.classList.remove('is-dragging'),
    },
  );
  activeUnbindResize = bindFloatingResize(win, 'jinhe-graph-window-size-v1', {
    minWidth: 360,
    minHeight: 320,
    pad: 8,
    centered: false,
    posKey: GRAPH_POS_KEY,
  });

  renderSvg();
  renderInspector();
  return { close: closeRelationGraphModal };
}
