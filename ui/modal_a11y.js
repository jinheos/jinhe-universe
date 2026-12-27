/**
 * 金河宇宙 OS · 浮层键盘无障碍（Esc 逐层关闭 / 焦点移入与归还）与图片懒加载破图兜底
 *
 * 设计约束：
 * - 纯 DOM、零 innerHTML、零外部依赖；
 * - 兼容 Node 离线测试桩（无 document / HTMLElement 时静默降级）。
 */

/**
 * 安装全局 Escape 逐层关闭监听（仅在确实关闭了金河浮层时拦截事件，绝不干扰酒馆自身快捷键）
 * @param {() => Array<{ isOpen: () => boolean, close: () => void }>} getCloseStack
 */
export function installGlobalEscStack(getCloseStack) {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
    return { uninstall() {} };
  }
  const onKeyDown = (e) => {
    if (!e || e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
    const stack = typeof getCloseStack === 'function' ? getCloseStack() : [];
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      const layer = stack[i];
      try {
        if (layer && typeof layer.isOpen === 'function' && layer.isOpen()) {
          if (typeof layer.close === 'function') layer.close();
          e.preventDefault?.();
          e.stopPropagation?.();
          return;
        }
      } catch {
        // 单个浮层状态异常不影响继续检查下层
      }
    }
  };
  document.addEventListener('keydown', onKeyDown, true);
  return {
    uninstall() {
      document.removeEventListener?.('keydown', onKeyDown, true);
    },
  };
}

export function captureFocusTrigger() {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  return el;
}

export function focusContainer(containerEl) {
  if (!containerEl || typeof containerEl.focus !== 'function') return;
  try {
    if (typeof document !== 'undefined' && containerEl.contains?.(document.activeElement)) return;
    if (!containerEl.hasAttribute?.('tabindex')) {
      containerEl.setAttribute?.('tabindex', '-1');
    }
    containerEl.focus({ preventScroll: true });
  } catch {
    try {
      containerEl.focus();
    } catch {
      // ignore
    }
  }
}

export function restoreFocus(prevEl) {
  if (!prevEl || typeof prevEl.focus !== 'function') return;
  if (prevEl.isConnected === false) return;
  try {
    prevEl.focus({ preventScroll: true });
  } catch {
    try {
      prevEl.focus();
    } catch {
      // ignore
    }
  }
}

/**
 * OS 7.0 S2.2：捕获当前焦点与输入光标选区（供场景切换/静读/返回酒馆无损还原）
 */
export function captureInputFocusState(preferredInputEl = null) {
  const active = captureFocusTrigger();
  const target = active || preferredInputEl || null;
  if (!target) return null;
  const snap = {
    element: target,
    id: String(target.id || ''),
    wasFocused: Boolean(active && target === active),
    selectionStart: typeof target.selectionStart === 'number' ? target.selectionStart : null,
    selectionEnd: typeof target.selectionEnd === 'number' ? target.selectionEnd : null,
  };
  return snap;
}

/**
 * OS 7.0 S2.2：恢复先前保存的焦点与输入光标选区
 */
export function restoreInputFocusState(snapshot, fallbackEl = null) {
  const target =
    snapshot?.element && snapshot.element.isConnected !== false
      ? snapshot.element
      : fallbackEl && fallbackEl.isConnected !== false
        ? fallbackEl
        : null;
  if (!target) return false;
  if (snapshot && snapshot.wasFocused === false && !fallbackEl) return false;
  restoreFocus(target);
  if (
    typeof snapshot?.selectionStart === 'number' &&
    typeof snapshot?.selectionEnd === 'number' &&
    typeof target.setSelectionRange === 'function'
  ) {
    try {
      target.setSelectionRange(snapshot.selectionStart, snapshot.selectionEnd);
    } catch {
      // ignore non-selectable elements
    }
  }
  return true;
}

/**
 * 为图片节点统一开启懒加载、异步解码与破图优雅兜底（带重试按钮）
 */
export function enhanceImageEl(imgEl, { fallbackText = '绘卷暂未加载成功' } = {}) {
  if (!imgEl || typeof imgEl.setAttribute !== 'function') return imgEl;
  if (!imgEl.getAttribute?.('loading')) {
    imgEl.setAttribute('loading', 'lazy');
  }
  if (!imgEl.getAttribute?.('decoding')) {
    imgEl.setAttribute('decoding', 'async');
  }
  if (imgEl.dataset?.jhImgEnhanced === '1') return imgEl;
  if (imgEl.dataset) imgEl.dataset.jhImgEnhanced = '1';

  imgEl.addEventListener?.('error', () => {
    if (imgEl.dataset?.jhImgBroken === '1') return;
    if (imgEl.dataset) imgEl.dataset.jhImgBroken = '1';
    imgEl.hidden = true;
    const parent = imgEl.parentNode;
    if (!parent || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const existing = parent.querySelector?.('.jh-img-fallback');
    if (existing) return;

    const box = document.createElement('div');
    box.className = 'jh-img-fallback';
    box.setAttribute('role', 'status');

    const msg = document.createElement('span');
    msg.className = 'jh-img-fallback-text';
    msg.textContent = fallbackText;

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'jh-btn jh-btn-xs jh-btn-ghost';
    retryBtn.textContent = '重试加载';
    retryBtn.addEventListener('click', (ev) => {
      ev.stopPropagation?.();
      const rawSrc = imgEl.getAttribute('src') || '';
      box.remove();
      if (imgEl.dataset) delete imgEl.dataset.jhImgBroken;
      imgEl.hidden = false;
      if (rawSrc && !rawSrc.startsWith('data:') && !rawSrc.startsWith('blob:')) {
        try {
          const base = typeof window !== 'undefined' && window.location?.href ? window.location.href : 'http://localhost/';
          const parsedUrl = new URL(rawSrc, base);
          parsedUrl.searchParams.set('_jhRetry', String(Date.now()));
          const nextSrc = /^https?:\/\//i.test(rawSrc)
            ? parsedUrl.href
            : `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
          imgEl.setAttribute('src', nextSrc);
        } catch {
          const hashIdx = rawSrc.indexOf('#');
          const noHash = hashIdx >= 0 ? rawSrc.slice(0, hashIdx) : rawSrc;
          const hashPart = hashIdx >= 0 ? rawSrc.slice(hashIdx) : '';
          const cleaned = noHash.replace(/([?&])_jhRetry=\d+(&?)/, (_, p1, p2) => (p1 === '?' && p2 ? '?' : p2 ? p1 : ''));
          const sep = cleaned.includes('?') ? '&' : '?';
          imgEl.setAttribute('src', `${cleaned}${sep}_jhRetry=${Date.now()}${hashPart}`);
        }
      } else {
        imgEl.setAttribute('src', rawSrc);
      }
    });

    box.appendChild(msg);
    box.appendChild(retryBtn);
    parent.insertBefore(box, imgEl.nextSibling);
  });

  return imgEl;
}
