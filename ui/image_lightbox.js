/**
 * 金河宇宙 OS · 流光画廊灯箱（纯 DOM，零 innerHTML）
 *
 * 支持：顶层赏图、按钮缩放（60% ~ 240%）、左右切图、查看画面提示词、一键收入手账、Esc 关闭。
 */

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

let activeLightbox = null;
let activeKeyHandler = null;
let refreshAfterClose = null;

export function closeImageLightbox() {
  if (activeKeyHandler && typeof document !== 'undefined') {
    document.removeEventListener?.('keydown', activeKeyHandler);
  }
  activeKeyHandler = null;
  const box = activeLightbox;
  const refresh = refreshAfterClose;
  refreshAfterClose = null;
  activeLightbox = null;
  if (box?.open) box.close?.();
  if (box?.parentNode) box.parentNode.removeChild(box);
  refresh?.();
}

const SAFE_LIGHTBOX_URL_RE = /^(?:https?:\/\/|\/(?!\/)|data:image\/(?:png|jpe?g|webp|gif|avif);base64,|blob:)/i;

function pickSafeLightboxSrc(item) {
  const raw = String(item?.imageUrl || item?.dataUrl || item?.url || '').trim();
  return SAFE_LIGHTBOX_URL_RE.test(raw) ? raw : '';
}

export function openImageLightbox({ items = [], startIndex = 0, onCollect, onToast, onSetAvatar, onAvatarChanged, avatarUrl = '' } = {}) {
  closeImageLightbox();
  const list = (Array.isArray(items) ? items : []).filter((x) => x && Boolean(pickSafeLightboxSrc(x)));
  if (list.length === 0) return null;

  let idx = Math.max(0, Math.min(list.length - 1, Number(startIndex) || 0));
  let zoom = 1;

  const imgEl = el('img', { className: 'jh-lb-img', alt: '金河绘卷大图' });
  const titleEl = el('strong', { className: 'jh-lb-title', text: '' });
  const promptEl = el('div', { className: 'jh-lb-prompt', text: '' });
  const countEl = el('span', { className: 'jh-lb-count', text: '' });
  const avatarPreview = typeof onSetAvatar === 'function'
    ? el('img', { className: 'jh-lb-avatar-preview', alt: '头像裁切预览', decoding: 'async' }) : null;
  const stage = el('div', { className: 'jh-lb-stage', onClick: (e) => e.stopPropagation() }, [imgEl]);
  let saving = false;
  const avatarBtn = typeof onSetAvatar === 'function' ? el('button', {
    type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary',
    onClick: async () => {
      if (saving) return;
      const slide = list[idx];
      saving = true;
      updateAvatarButton();
      try {
        if (await onSetAvatar(slide)) {
          avatarUrl = slide.imageUrl;
          if (activeLightbox === overlay) refreshAfterClose = onAvatarChanged;
          else onAvatarChanged?.();
        }
      } finally {
        saving = false;
        updateAvatarButton();
      }
    },
  }) : null;

  function updateAvatarButton() {
    if (!avatarBtn) return;
    const selected = list[idx].imageUrl === avatarUrl;
    avatarBtn.disabled = saving || selected;
    avatarBtn.textContent = saving ? '保存中…' : selected ? '当前头像' : '设为头像';
  }

  function resizeImage() {
    // 用真实内容尺寸形成滚动范围，放大后四边都能拖到。
    const size = Math.round(zoom * 100) + '%';
    imgEl.style.width = size;
    imgEl.style.height = size;
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
    stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
  }

  function renderSlide() {
    const cur = list[idx];
    const src = cur.imageUrl || cur.dataUrl || cur.url;
    imgEl.setAttribute('src', src);
    avatarPreview?.setAttribute('src', src);
    updateAvatarButton();
    titleEl.textContent = cur.title || (cur.floorId !== undefined ? `第 ${cur.floorId} 楼绘卷` : '金河绘卷');
    promptEl.textContent = cur.prompt || cur.caption || '';
    countEl.textContent = `${idx + 1} / ${list.length}`;
    resizeImage();
  }

  const prevBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '← 上一张',
    hidden: list.length <= 1,
    onClick: (e) => {
      e.stopPropagation();
      idx = (idx - 1 + list.length) % list.length;
      zoom = 1;
      renderSlide();
    },
  });

  const nextBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '下一张 →',
    hidden: list.length <= 1,
    onClick: (e) => {
      e.stopPropagation();
      idx = (idx + 1) % list.length;
      zoom = 1;
      renderSlide();
    },
  });

  const toolbar = el('div', { className: 'jh-lb-bar', onClick: (e) => e.stopPropagation() }, [
    el('div', { className: 'jh-lb-bar-left' }, [avatarPreview, titleEl, countEl,
      el('button', {
        type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '× 关闭', onClick: closeImageLightbox,
      }),
    ]),
    el('div', { className: 'jh-lb-bar-right' }, [
      prevBtn,
      nextBtn,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '缩小',
        onClick: () => {
          zoom = Math.max(0.6, Number((zoom - 0.25).toFixed(2)));
          resizeImage();
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '放大',
        onClick: () => {
          zoom = Math.min(2.4, Number((zoom + 0.25).toFixed(2)));
          resizeImage();
        },
      }),
      typeof onCollect === 'function'
        ? el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '★ 收入手账',
            onClick: async () => {
              await onCollect(list[idx]);
              if (typeof onToast === 'function') onToast('已将此幅绘卷收入手账');
            },
          })
        : null,
      avatarBtn,
    ]),
  ]);

  const overlay = el('dialog', {
    id: 'jinhe-lightbox-overlay',
    className: 'jh-lb-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': '金河绘卷灯箱',
    onClick: () => closeImageLightbox(),
    onCancel: (e) => {
      e.preventDefault();
      if (activeLightbox === overlay) closeImageLightbox();
    },
    onClose: () => {
      if (activeLightbox === overlay) closeImageLightbox();
    },
  }, [stage, promptEl, toolbar]);

  activeKeyHandler = (e) => {
    if (e.key === 'Escape') closeImageLightbox();
    else if (e.key === 'ArrowLeft' && list.length > 1) {
      idx = (idx - 1 + list.length) % list.length;
      zoom = 1;
      renderSlide();
    } else if (e.key === 'ArrowRight' && list.length > 1) {
      idx = (idx + 1) % list.length;
      zoom = 1;
      renderSlide();
    }
  };
  document.addEventListener?.('keydown', activeKeyHandler);

  activeLightbox = overlay;
  document.body.appendChild(overlay);
  // 原生模态层高于酒馆导航及已打开的 popover，旧 WebView 回退到固定全屏。
  try {
    overlay.showModal();
  } catch {
    overlay.setAttribute('open', '');
  }
  renderSlide();
  return { close: () => { if (activeLightbox === overlay) closeImageLightbox(); } };
}
