/**
 * 金河宇宙 OS · v3.0.1 随时代侧边小器物与显示模式守卫（独立模块，零 innerHTML）
 *
 * 为 Phase 1 → Phase 2 无损拆壳铺路：
 * - 根据当前卡片与时代渲染对应的侧边轻量小器物（玉印 / 随身机 / 名帖 / 信标）
 * - 强制执行端侧硬约束（< 1024px 禁用常驻侧栏）与四张现役旧卡防双状态栏硬约束
 */

import { resolveEffectiveDisplayMode, resolveEraArtifact } from '../core/v3_contracts.js';
import { bindFloatingDrag, dragJustEnded } from './floating_drag.js';

const POS_STORAGE_KEY = 'jinhe-side-artifact-pos-v2';
const HIDDEN_STORAGE_KEY = 'jinhe-side-artifact-hidden-v1';

function readHiddenPref() {
  try {
    return globalThis.localStorage?.getItem?.(HIDDEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHiddenPref(hidden) {
  try {
    if (hidden) globalThis.localStorage?.setItem?.(HIDDEN_STORAGE_KEY, '1');
    else globalThis.localStorage?.removeItem?.(HIDDEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function createSideArtifactWidget({
  onOpen,
  onVisibilityChange,
  getViewportWidth = () => globalThis.innerWidth || 1280,
} = {}) {
  let btn = null;
  let labelEl = null;
  let closeEl = null;
  let unbindDrag = null;
  let hidden = readHiddenPref();

  function syncHiddenDom() {
    if (btn) {
      btn.hidden = hidden;
      btn.style.display = hidden ? 'none' : '';
    }
  }

  function isHidden() {
    return hidden;
  }

  function setHidden(next) {
    hidden = Boolean(next);
    writeHiddenPref(hidden);
    syncHiddenDom();
    if (typeof onVisibilityChange === 'function') onVisibilityChange(hidden);
    return hidden;
  }

  function toggleHidden() {
    return setHidden(!hidden);
  }

  function mount(parent = document.body) {
    if (btn || !parent) return btn;
    btn = document.createElement('div');
    btn.id = 'jinhe-side-artifact-btn';
    btn.className = 'jh-side-artifact';
    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('aria-label', '打开金河宇宙随身伴侣浮窗（按住可拖拽，点右侧×可隐藏悬浮球）');
    // 关键固定定位兜底：无惧浏览器旧 CSS 缓存
    btn.style.position = 'fixed';
    btn.style.zIndex = '9975';

    labelEl = document.createElement('span');
    labelEl.className = 'jh-side-artifact-label';
    labelEl.textContent = '印 金河';

    closeEl = document.createElement('button');
    closeEl.type = 'button';
    closeEl.className = 'jh-side-artifact-close';
    closeEl.textContent = '×';
    closeEl.title = '关闭/隐藏悬浮球（可在魔法棒扩展菜单里随时重新打开）';
    closeEl.setAttribute('aria-label', '关闭悬浮球');
    closeEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    closeEl.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      setHidden(true);
    });

    btn.appendChild(labelEl);
    btn.appendChild(closeEl);

    btn.addEventListener('click', (e) => {
      if (e.target === closeEl) return;
      if (dragJustEnded()) return;
      if (typeof onOpen === 'function') onOpen();
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (typeof onOpen === 'function') onOpen();
      }
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      setHidden(true);
    });
    parent.appendChild(btn);
    syncHiddenDom();
    unbindDrag = bindFloatingDrag(
      btn,
      btn,
      POS_STORAGE_KEY,
      () => btn?.offsetWidth || 92,
      () => btn?.offsetHeight || 38,
      {
        onDragStart: () => btn?.classList.add('is-dragging'),
        onDragEnd: () => btn?.classList.remove('is-dragging'),
      },
    );
    return btn;
  }

  function update({ cardId = null, era = null, preferredMode = 'immersive', hasAlert = false } = {}) {
    const artifact = resolveEraArtifact(cardId, era);
    const display = resolveEffectiveDisplayMode({
      preferredMode,
      viewportWidth: getViewportWidth(),
      cardId,
    });
    if (btn) {
      btn.dataset.artifact = artifact.id;
      btn.dataset.mode = display.mode;
      btn.classList.toggle('is-alert', Boolean(hasAlert));
      btn.title = `${artifact.hint}（点击展开轻伴侣 · 按住自由拖拽 · 点×或右键隐藏悬浮球）`;
      if (labelEl) labelEl.textContent = `${artifact.glyph} 金河`;
    }
    return { artifact, display };
  }

  function destroy() {
    if (typeof unbindDrag === 'function') unbindDrag();
    unbindDrag = null;
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    btn = null;
    labelEl = null;
    closeEl = null;
  }

  return { mount, update, destroy, isHidden, setHidden, toggleHidden };
}
