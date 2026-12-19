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

export function createSideArtifactWidget({ onOpen, getViewportWidth = () => globalThis.innerWidth || 1280 } = {}) {
  let btn = null;
  let unbindDrag = null;

  function mount(parent = document.body) {
    if (btn || !parent) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'jinhe-side-artifact-btn';
    btn.className = 'jh-side-artifact';
    btn.setAttribute('aria-label', '打开金河宇宙随身伴侣浮窗（按住可拖拽停靠）');
    // 关键固定定位兜底：无惧浏览器旧 CSS 缓存
    btn.style.position = 'fixed';
    btn.style.zIndex = '9975';
    btn.addEventListener('click', () => {
      if (dragJustEnded()) return;
      if (typeof onOpen === 'function') onOpen();
    });
    parent.appendChild(btn);
    unbindDrag = bindFloatingDrag(
      btn,
      btn,
      POS_STORAGE_KEY,
      () => btn?.offsetWidth || 78,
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
      btn.title = `${artifact.hint}（点击展开轻伴侣浮窗 · 按住自由拖拽）`;
      btn.textContent = `${artifact.glyph} 金河`;
    }
    return { artifact, display };
  }

  function destroy() {
    if (typeof unbindDrag === 'function') unbindDrag();
    unbindDrag = null;
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    btn = null;
  }

  return { mount, update, destroy };
}
