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
const DOCKED_STORAGE_KEY = 'jinhe-side-artifact-docked-v1';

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

function readDockedPref() {
  try {
    return globalThis.localStorage?.getItem?.(DOCKED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDockedPref(docked) {
  try {
    if (docked) globalThis.localStorage?.setItem?.(DOCKED_STORAGE_KEY, '1');
    else globalThis.localStorage?.removeItem?.(DOCKED_STORAGE_KEY);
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
  let wheelEl = null;
  let unbindDrag = null;
  let hidden = readHiddenPref();
  let docked = readDockedPref();
  let isJinheSession = false;
  let lastGlyphText = '印 金河';

  function closeWheel() {
    if (wheelEl && wheelEl.parentNode) wheelEl.parentNode.removeChild(wheelEl);
    wheelEl = null;
  }

  function syncDockedDom() {
    if (!btn) return;
    btn.classList.toggle('is-docked', docked);
    btn.dataset.docked = docked ? '1' : '0';
    if (docked) {
      btn.style.width = '36px';
      btn.style.minWidth = '36px';
      btn.style.height = '46px';
      btn.style.minHeight = '46px';
      btn.style.padding = '0 6px';
      btn.style.opacity = '0.86';
      if (labelEl) labelEl.textContent = '‹';
    } else {
      btn.style.width = '';
      btn.style.minWidth = '';
      btn.style.height = '';
      btn.style.minHeight = '';
      btn.style.padding = '';
      btn.style.opacity = '';
      if (labelEl) labelEl.textContent = lastGlyphText;
    }
  }

  function isDocked() {
    return docked;
  }

  function setDocked(next) {
    docked = Boolean(next);
    writeDockedPref(docked);
    closeWheel();
    syncDockedDom();
    return docked;
  }

  function openQuickWheel() {
    closeWheel();
    if (!btn?.isConnected || typeof document === 'undefined') return null;
    const rect = btn.getBoundingClientRect?.() || { left: 16, top: 120, right: 90, bottom: 158 };
    const vw = getViewportWidth();
    const vh = Math.max(320, Number(globalThis.innerHeight) || 800);
    const compact = vw < 480;
    const menuW = compact ? Math.min(200, vw - 16) : 260;
    const menuH = compact ? 256 : 120;
    const onLeft = rect.left < vw / 2;
    const preferredLeft = onLeft ? rect.right + 8 : rect.left - menuW - 8;
    const clampedLeft = Math.max(8, Math.min(vw - menuW - 8, Math.round(preferredLeft)));
    const clampedTop = Math.max(12, Math.min(vh - menuH - 76, Math.round(rect.top)));
    const menu = document.createElement('div');
    menu.id = 'jinhe-side-quick-wheel';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', '金河快捷轮盘');
    menu.style.position = 'fixed';
    menu.style.zIndex = '9976';
    menu.style.display = 'flex';
    menu.style.flexDirection = compact ? 'column' : 'row';
    menu.style.flexWrap = 'wrap';
    menu.style.gap = '6px';
    menu.style.padding = '8px';
    menu.style.borderRadius = '14px';
    menu.style.background = 'rgba(20, 22, 30, 0.96)';
    menu.style.border = '1px solid rgba(255, 255, 255, 0.18)';
    menu.style.boxShadow = '0 8px 24px rgba(0, 0, 0, 0.42)';
    menu.style.width = `${menuW}px`;
    menu.style.maxWidth = `${vw - 16}px`;
    menu.style.boxSizing = 'border-box';
    menu.style.left = `${clampedLeft}px`;
    menu.style.top = `${clampedTop}px`;

    const actions = [
      ['自由掌控', () => globalThis.JinheUniverse?.extensions?.v1?.openControl?.('edit')],
      ['全部应用', () => globalThis.JinheUniverse?.extensions?.v1?.openControl?.('catalog')],
      ['智能管家', () => globalThis.JinheUniverse?.extensions?.v1?.openControl?.('assistant')],
      [docked ? '展开浮钮' : '贴边收纳', () => setDocked(!docked)],
      ['关闭菜单', () => closeWheel()],
    ];
    for (const [text, fn] of actions) {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = text;
      item.style.padding = '8px 12px';
      item.style.minHeight = '42px';
      item.style.borderRadius = '10px';
      item.style.border = '1px solid rgba(255,255,255,0.18)';
      item.style.background = 'rgba(255,255,255,0.08)';
      item.style.color = '#fff';
      item.style.cursor = 'pointer';
      item.style.fontSize = '13px';
      item.style.touchAction = 'manipulation';
      item.addEventListener('click', (ev) => {
        ev.stopPropagation();
        closeWheel();
        fn();
      });
      menu.appendChild(item);
    }
    const dismiss = (ev) => {
      if (!menu.isConnected) {
        globalThis.removeEventListener?.('pointerdown', dismiss, true);
        globalThis.removeEventListener?.('keydown', onKey, true);
        return;
      }
      if (!menu.contains(ev.target) && ev.target !== btn) {
        closeWheel();
        globalThis.removeEventListener?.('pointerdown', dismiss, true);
        globalThis.removeEventListener?.('keydown', onKey, true);
      }
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        closeWheel();
        globalThis.removeEventListener?.('pointerdown', dismiss, true);
        globalThis.removeEventListener?.('keydown', onKey, true);
      }
    };
    globalThis.addEventListener?.('pointerdown', dismiss, true);
    globalThis.addEventListener?.('keydown', onKey, true);
    document.body?.appendChild(menu);
    wheelEl = menu;
    return menu;
  }

  function syncHiddenDom() {
    const shouldHide = hidden || !isJinheSession;
    if (shouldHide) closeWheel();
    if (btn) {
      btn.hidden = shouldHide;
      btn.style.display = shouldHide ? 'none' : '';
      btn.dataset.nonJinheAutoHidden = !hidden && !isJinheSession ? '1' : '0';
    }
    syncDockedDom();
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
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'jinhe-side-artifact-btn';
    btn.className = 'jh-side-artifact';
    btn.setAttribute('aria-label', '打开金河宇宙随身伴侣浮窗（按住可拖拽，右键或在轻伴侣/扩展菜单里可隐藏）');
    // 关键固定定位兜底：无惧浏览器旧 CSS 缓存
    btn.style.position = 'fixed';
    btn.style.zIndex = '9975';

    labelEl = document.createElement('span');
    labelEl.className = 'jh-side-artifact-label';
    labelEl.textContent = '印 金河';
    btn.appendChild(labelEl);

    let hold,pressed=false;
    const cancel=()=>clearTimeout(hold);
    btn.addEventListener('pointerdown',e=>{
      cancel();pressed=false;
      if(e.button!==0)return;
      hold=setTimeout(()=>{
        if(!btn?.isConnected||btn.classList.contains('is-dragging'))return;
        pressed=true;openQuickWheel();
      },600);
    });
    for(const event of ['pointerup','pointerleave','pointercancel'])btn.addEventListener(event,cancel);
    btn.addEventListener('click', () => {
      if(pressed){pressed=false;return;}
      if (dragJustEnded()) return;
      if (docked) { setDocked(false); return; }
      if (typeof onOpen === 'function') onOpen();
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if(!pressed&&e.pointerType!=='touch')setHidden(true);
    });
    parent.appendChild(btn);
    syncHiddenDom();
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
    isJinheSession = typeof cardId === 'string' && cardId.startsWith('jinhe.');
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
      btn.title = `${artifact.hint}（点击展开 · 长按开快捷轮盘与贴边收纳 · 拖拽移动）`;
      lastGlyphText = `${artifact.glyph} 金河`;
      if (labelEl && !docked) labelEl.textContent = lastGlyphText;
    }
    syncHiddenDom();
    return { artifact, display };
  }

  function destroy() {
    closeWheel();
    if (typeof unbindDrag === 'function') unbindDrag();
    unbindDrag = null;
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    btn = null;
    labelEl = null;
  }

  return { mount, update, destroy, isHidden, setHidden, toggleHidden, isDocked, setDocked, openQuickWheel, closeWheel };
}
