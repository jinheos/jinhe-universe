/**
 * 金河宇宙 OS · 悬浮拖拽与视口自愈模块（纯 DOM，鼠标/触屏/笔单轨）
 *
 * 借鉴 unified-statusbar/chrome/floating-drag.ts 的工程纪律：
 * - Pointer Events + setPointerCapture 单轨处理鼠标与触控；
 * - 移动中 / 落盘 / 恢复 / resize 四个位置统一经过 clampToViewport，绝不拖出屏外；
 * - 拖后 600ms 内用时间戳吞掉残留 click，避免拖完顺手误展开面板。
 */

let lastDragEndAt = 0;

export function dragJustEnded(ms = 600) {
  return Date.now() - lastDragEndAt < ms;
}

export function clampToViewport(left, top, width, height, pad = 6) {
  const vw = Math.max(240, Number(globalThis.innerWidth) || 1280);
  const vh = Math.max(240, Number(globalThis.innerHeight) || 800);
  const maxLeft = Math.max(pad, vw - width - pad);
  const maxTop = Math.max(pad, vh - height - pad);
  return {
    left: Math.min(Math.max(pad, Number(left) || pad), maxLeft),
    top: Math.min(Math.max(pad, Number(top) || pad), maxTop),
  };
}

export function readSavedPos(key) {
  try {
    const raw = globalThis.localStorage?.getItem?.(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return null;
    if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) return null;
    return { x: parsed.x, y: parsed.y };
  } catch {
    return null;
  }
}

export function writeSavedPos(key, x, y) {
  try {
    globalThis.localStorage?.setItem?.(
      key,
      JSON.stringify({ x: Math.round(x), y: Math.round(y) }),
    );
  } catch {
    // ignore
  }
}

export function applyClampedPosition(el, x, y, width, height) {
  if (!el || !el.style) return null;
  const pos = clampToViewport(x, y, width, height);
  el.style.left = `${Math.round(pos.left)}px`;
  el.style.top = `${Math.round(pos.top)}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  return pos;
}

export function bindFloatingDrag(
  handle,
  target,
  posKey,
  getWidth = () => 44,
  getHeight = () => 44,
  { onDragStart, onDragEnd, detachToFixed = false } = {},
) {
  if (!handle || !target) return () => {};

  let dragging = false;
  let moved = false;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let baseLeft = 0;
  let baseTop = 0;

  if (handle.style) {
    if (!handle.style.touchAction) handle.style.touchAction = 'none';
  }

  const saved = readSavedPos(posKey);
  if (saved) {
    if (detachToFixed && target.style) target.style.position = 'fixed';
    applyClampedPosition(target, saved.x, saved.y, getWidth(), getHeight());
  }

  const onPointerMove = (e) => {
    if (!dragging) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
    if (!moved) return;
    e.preventDefault?.();
    if (detachToFixed && target.style && target.style.position !== 'fixed') {
      target.style.position = 'fixed';
    }
    applyClampedPosition(target, baseLeft + dx, baseTop + dy, getWidth(), getHeight());
  };

  const detachWindowListeners = () => {
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('pointermove', onPointerMove);
      globalThis.removeEventListener('pointerup', onPointerUp);
      globalThis.removeEventListener('pointercancel', onPointerCancel);
    }
  };

  const finish = (e, cancelled = false) => {
    if (!dragging) return;
    if (activePointerId !== null && e?.pointerId !== undefined && e.pointerId !== activePointerId) return;
    dragging = false;
    const pid = activePointerId;
    activePointerId = null;
    detachWindowListeners();
    try {
      if (pid !== null) handle.releasePointerCapture?.(pid);
    } catch {
      // ignore
    }
    if (typeof onDragEnd === 'function') onDragEnd(!cancelled && moved);
    if (!cancelled && moved) {
      const rect = target.getBoundingClientRect
        ? target.getBoundingClientRect()
        : { left: baseLeft, top: baseTop };
      const clamped = applyClampedPosition(target, rect.left, rect.top, getWidth(), getHeight());
      if (clamped) writeSavedPos(posKey, clamped.left, clamped.top);
      lastDragEndAt = Date.now();
      e?.stopPropagation?.();
      e?.preventDefault?.();
    } else if (cancelled) {
      lastDragEndAt = Date.now();
    }
  };

  const onPointerUp = (e) => finish(e, false);
  const onPointerCancel = (e) => finish(e, true);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (target.classList?.contains?.('is-fullscreen')) return;
    if (
      handle !== target &&
      typeof e.target?.closest === 'function' &&
      e.target.closest('button, select, input, textarea, a, option')
    ) {
      return;
    }
    dragging = true;
    moved = false;
    activePointerId = e.pointerId ?? null;
    startX = e.clientX;
    startY = e.clientY;
    const rect = target.getBoundingClientRect
      ? target.getBoundingClientRect()
      : { left: 0, top: 0 };
    baseLeft = rect.left;
    baseTop = rect.top;
    if (typeof globalThis.addEventListener === 'function') {
      globalThis.addEventListener('pointermove', onPointerMove, { passive: false });
      globalThis.addEventListener('pointerup', onPointerUp);
      globalThis.addEventListener('pointercancel', onPointerCancel);
    }
    try {
      handle.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    if (typeof onDragStart === 'function') onDragStart();
  };

  const onResize = () => {
    const pos = readSavedPos(posKey);
    if (pos) {
      const clamped = applyClampedPosition(target, pos.x, pos.y, getWidth(), getHeight());
      if (clamped) writeSavedPos(posKey, clamped.left, clamped.top);
    }
  };

  handle.addEventListener('pointerdown', onPointerDown);
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('resize', onResize);
  }

  return () => {
    detachWindowListeners();
    handle.removeEventListener('pointerdown', onPointerDown);
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('resize', onResize);
    }
  };
}

export function clampSizeToViewport(width, height, { minWidth = 340, minHeight = 300, pad = 12 } = {}) {
  const vw = Math.max(240, Number(globalThis.innerWidth) || 1280);
  const vh = Math.max(240, Number(globalThis.innerHeight) || 800);
  const maxW = Math.max(240, vw - pad * 2);
  const maxH = Math.max(240, vh - pad * 2);
  const effMinW = Math.min(minWidth, maxW);
  const effMinH = Math.min(minHeight, maxH);
  return {
    width: Math.round(Math.min(Math.max(effMinW, Number(width) || effMinW), maxW)),
    height: Math.round(Math.min(Math.max(effMinH, Number(height) || effMinH), maxH)),
  };
}

export function readSavedSize(key) {
  try {
    const raw = globalThis.localStorage?.getItem?.(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.w !== 'number' || typeof parsed.h !== 'number') return null;
    if (!Number.isFinite(parsed.w) || !Number.isFinite(parsed.h)) return null;
    return { width: parsed.w, height: parsed.h };
  } catch {
    return null;
  }
}

export function writeSavedSize(key, width, height) {
  try {
    globalThis.localStorage?.setItem?.(
      key,
      JSON.stringify({ w: Math.round(width), h: Math.round(height) }),
    );
  } catch {
    // ignore
  }
}

export function clearSavedSize(key) {
  try {
    globalThis.localStorage?.removeItem?.(key);
  } catch {
    // ignore
  }
}

export function applyClampedSize(el, width, height, opts = {}) {
  if (!el || !el.style) return null;
  const clamped = clampSizeToViewport(width, height, opts);
  el.style.width = `${clamped.width}px`;
  el.style.height = `${clamped.height}px`;
  el.style.maxWidth = 'none';
  el.style.maxHeight = 'none';
  return clamped;
}

const DEFAULT_RESIZE_EDGES = Object.freeze(['e', 's', 'w', 'n', 'se', 'sw', 'ne', 'nw']);

/**
 * 为任意浮窗或主抽屉面板绑定 8 方向自由拖拽缩放（Pointer Events 单轨，支持鼠标/触屏/笔）：
 * - 拖拽任意边或四角即时缩放，居中面板（centered: true）左右边缘按 2x 增量同步跟手；
 * - 固定定位浮窗（centered: false）拖拽左边/上边时同步调整 left/top，锚定对侧边不跳动；
 * - 双击任意缩放手柄一键还原默认尺寸；
 * - 尺寸自动写入 localStorage，窗口缩放或窄屏（< 640px）自动视口自愈。
 */
export function bindFloatingResize(
  target,
  sizeKey,
  {
    minWidth = 340,
    minHeight = 300,
    pad = 12,
    centered = false,
    posKey = null,
    edges = DEFAULT_RESIZE_EDGES,
    onResizeStart,
    onResizeEnd,
  } = {},
) {
  const noop = () => {};
  noop.resetSize = () => {};
  if (!target || typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return noop;
  }

  const clampOpts = { minWidth, minHeight, pad };

  const restoreSaved = () => {
    const vw = Number(globalThis.innerWidth) || 1280;
    if (vw <= 767) return;
    const saved = readSavedSize(sizeKey);
    if (!saved) return;
    applyClampedSize(target, saved.width, saved.height, clampOpts);
  };

  const resetSize = () => {
    clearSavedSize(sizeKey);
    target.classList?.remove?.('is-fullscreen');
    if (target.style) {
      target.style.width = '';
      target.style.height = '';
      target.style.maxWidth = '';
      target.style.maxHeight = '';
    }
    if (typeof onResizeEnd === 'function') onResizeEnd({ reset: true });
  };

  restoreSaved();

  const handles = [];
  let activeEdge = null;
  let startX = 0;
  let startY = 0;
  let startW = 0;
  let startH = 0;
  let startLeft = 0;
  let startTop = 0;
  let moved = false;

  const onPointerMove = (e) => {
    if (!activeEdge) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
    if (!moved) return;

    const vw = Math.max(240, Number(globalThis.innerWidth) || 1280);
    const vh = Math.max(240, Number(globalThis.innerHeight) || 800);
    const maxW = Math.max(240, vw - pad * 2);
    const maxH = Math.max(240, vh - pad * 2);
    const effMinW = Math.min(minWidth, maxW);
    const effMinH = Math.min(minHeight, maxH);

    let nextW = startW;
    let nextH = startH;
    let nextLeft = startLeft;
    let nextTop = startTop;

    if (activeEdge.includes('e')) {
      nextW = startW + (centered ? dx * 2 : dx);
    }
    if (activeEdge.includes('w')) {
      nextW = startW - (centered ? dx * 2 : dx);
    }
    if (activeEdge.includes('s')) {
      nextH = startH + dy;
    }
    if (activeEdge.includes('n')) {
      nextH = startH - dy;
    }

    nextW = Math.round(Math.min(Math.max(effMinW, nextW), maxW));
    nextH = Math.round(Math.min(Math.max(effMinH, nextH), maxH));

    if (!centered) {
      if (activeEdge.includes('w')) {
        nextLeft = startLeft + (startW - nextW);
      }
      if (activeEdge.includes('n')) {
        nextTop = startTop + (startH - nextH);
      }
      const pos = clampToViewport(nextLeft, nextTop, nextW, nextH, Math.min(pad, 8));
      if (activeEdge.includes('w') || activeEdge.includes('n')) {
        target.style.left = `${Math.round(pos.left)}px`;
        target.style.top = `${Math.round(pos.top)}px`;
        target.style.right = 'auto';
        target.style.bottom = 'auto';
      }
    }

    applyClampedSize(target, nextW, nextH, clampOpts);
  };

  const finishResize = (e, cancelled = false) => {
    if (!activeEdge) return;
    const edge = activeEdge;
    activeEdge = null;
    target.classList?.remove?.('jh-is-resizing');
    if (!cancelled && moved) {
      const rect = target.getBoundingClientRect
        ? target.getBoundingClientRect()
        : { width: startW, height: startH, left: startLeft, top: startTop };
      const clamped = applyClampedSize(target, rect.width, rect.height, clampOpts);
      if (clamped) writeSavedSize(sizeKey, clamped.width, clamped.height);
      if (!centered && posKey && (edge.includes('w') || edge.includes('n'))) {
        const pos = clampToViewport(rect.left, rect.top, clamped?.width || rect.width, clamped?.height || rect.height, Math.min(pad, 8));
        writeSavedPos(posKey, pos.left, pos.top);
      }
      lastDragEndAt = Date.now();
      e?.stopPropagation?.();
      e?.preventDefault?.();
      if (typeof onResizeEnd === 'function') onResizeEnd({ width: clamped?.width, height: clamped?.height });
    } else if (typeof onResizeEnd === 'function') {
      onResizeEnd({ cancelled: true });
    }
  };

  for (const edge of edges) {
    const h = document.createElement('div');
    h.className = `jh-resize-handle is-${edge}`;
    h.dataset.resizeEdge = edge;
    h.title = '拖拽自由调整窗口大小，双击恢复默认尺寸';
    h.setAttribute('aria-hidden', 'true');

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if ((Number(globalThis.innerWidth) || 1280) <= 767) return;
      e.stopPropagation?.();
      target.classList?.remove?.('is-fullscreen');
      activeEdge = edge;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = target.getBoundingClientRect
        ? target.getBoundingClientRect()
        : { width: target.offsetWidth || minWidth, height: target.offsetHeight || minHeight, left: 0, top: 0 };
      startW = rect.width || target.offsetWidth || minWidth;
      startH = rect.height || target.offsetHeight || minHeight;
      startLeft = rect.left || 0;
      startTop = rect.top || 0;
      target.classList?.add?.('jh-is-resizing');
      try {
        h.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
      if (typeof onResizeStart === 'function') onResizeStart(edge);
    };

    const onUp = (e) => finishResize(e, false);
    const onCancel = (e) => finishResize(e, true);
    const onDblClick = (e) => {
      e.stopPropagation?.();
      resetSize();
    };

    h.addEventListener('pointerdown', onDown);
    h.addEventListener('pointermove', onPointerMove);
    h.addEventListener('pointerup', onUp);
    h.addEventListener('pointercancel', onCancel);
    h.addEventListener('dblclick', onDblClick);
    target.appendChild(h);
    handles.push({ h, onDown, onUp, onCancel, onDblClick });
  }

  const onWindowResize = () => {
    const vw = Number(globalThis.innerWidth) || 1280;
    if (vw <= 767) {
      if (target.style) {
        target.style.width = '';
        target.style.height = '';
        target.style.maxWidth = '';
        target.style.maxHeight = '';
      }
      return;
    }
    if (target.classList?.contains?.('is-fullscreen')) return;
    const saved = readSavedSize(sizeKey);
    if (saved) {
      applyClampedSize(target, saved.width, saved.height, clampOpts);
    }
  };

  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('resize', onWindowResize);
  }

  const unbind = () => {
    for (const item of handles) {
      item.h.removeEventListener('pointerdown', item.onDown);
      item.h.removeEventListener('pointermove', onPointerMove);
      item.h.removeEventListener('pointerup', item.onUp);
      item.h.removeEventListener('pointercancel', item.onCancel);
      item.h.removeEventListener('dblclick', item.onDblClick);
      item.h.remove?.();
    }
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('resize', onWindowResize);
    }
  };
  unbind.resetSize = resetSize;
  unbind.restoreSaved = restoreSaved;
  return unbind;
}

export const ALL_FLOATING_POS_KEYS = Object.freeze([
  'jinhe-side-artifact-pos-v1',
  'jinhe-side-artifact-pos-v2',
  'jinhe-drawer-pos-v1',
  'jinhe-companion-panel-pos-v1',
  'jinhe-dossier-window-pos-v1',
  'jinhe-visit-window-pos-v1',
  'jinhe-graph-window-pos-v1',
]);

export const ALL_FLOATING_SIZE_KEYS = Object.freeze([
  'jinhe-drawer-size-v1',
  'jinhe-companion-panel-size-v1',
  'jinhe-dossier-window-size-v1',
  'jinhe-visit-window-size-v1',
  'jinhe-graph-window-size-v1',
]);

export function resetAllFloatingPositions() {
  for (const key of [...ALL_FLOATING_POS_KEYS, ...ALL_FLOATING_SIZE_KEYS]) {
    try {
      globalThis.localStorage?.removeItem?.(key);
    } catch {
      // ignore
    }
  }
  if (typeof document === 'undefined') return;
  const ids = [
    'jinhe-os-panel',
    'jinhe-side-artifact-btn',
    'jinhe-companion-panel',
    'jinhe-dossier-overlay',
    'jinhe-visit-overlay',
    'jinhe-graph-overlay',
  ];
  for (const id of ids) {
    const node = document.getElementById?.(id);
    if (!node || !node.style) continue;
    node.classList?.remove?.('is-fullscreen');
    node.style.position = '';
    node.style.left = '';
    node.style.top = '';
    node.style.right = '';
    node.style.bottom = '';
    node.style.width = '';
    node.style.height = '';
    node.style.maxWidth = '';
    node.style.maxHeight = '';
  }
}
