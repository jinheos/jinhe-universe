/**
 * 金河宇宙 OS 7.5 · 手机内原生半屏抽屉组件（纯 DOM，零 innerHTML）
 *
 * 彻底替代全手机所有浏览器原生 window.prompt / window.confirm / window.alert，
 * 挂载在 .jh-phone-screen 内部，不跳出手机硬件框体，保持沉浸式智能手机交互体验。
 */

function node(doc, tag, attrs = {}, children = []) {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else if (k === 'value') el.value = String(v);
    else if (k === 'disabled' || k === 'checked' || k === 'hidden') {
      el[k] = Boolean(v);
      if (v) el.setAttribute(k, '');
    } else if (k.startsWith('on') && typeof v === 'function') {
      el.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return el;
}

function resolveHost(anchorEl) {
  if (!anchorEl) return typeof document !== 'undefined' ? document.body : null;
  const closestScreen = anchorEl.closest?.('.jh-phone-screen');
  if (closestScreen) return closestScreen;
  return anchorEl.ownerDocument?.querySelector?.('.jh-phone-screen') || anchorEl.ownerDocument?.body || null;
}

function mountSheet(anchorEl, { title = '', subtitle = '', bodyNodes = [], footerNodes = [], onCancel = null } = {}) {
  const host = resolveHost(anchorEl);
  if (!host) return { close: () => {} };
  const doc = host.ownerDocument || document;
  host.querySelectorAll?.('.jh-psheet-backdrop')?.forEach((n) => n.remove());

  let closed = false;
  const onKeyDown = (e) => {
    if (e.key !== 'Escape' || closed) return;
    e.stopPropagation();
    close();
    onCancel?.();
  };
  const close = () => {
    if (closed) return;
    closed = true;
    try { doc.removeEventListener('keydown', onKeyDown, true); } catch {}
    try { backdrop.remove(); } catch {}
  };
  try { doc.addEventListener('keydown', onKeyDown, true); } catch {}

  const sheet = node(doc, 'div', {
    className: 'jh-psheet-card',
    role: 'dialog',
    'aria-modal': 'true',
    onClick: (e) => e.stopPropagation(),
  }, [
    node(doc, 'div', { className: 'jh-psheet-handle' }),
    node(doc, 'div', { className: 'jh-psheet-head' }, [
      node(doc, 'div', { className: 'jh-psheet-titles' }, [
        node(doc, 'strong', { text: title }),
        subtitle ? node(doc, 'span', { className: 'jh-psheet-sub', text: subtitle }) : null,
      ]),
      node(doc, 'button', {
        type: 'button',
        className: 'jh-psheet-close',
        text: '×',
        onClick: () => { close(); onCancel?.(); },
      }),
    ]),
    node(doc, 'div', { className: 'jh-psheet-body' }, bodyNodes),
    footerNodes.length > 0 ? node(doc, 'div', { className: 'jh-psheet-foot' }, footerNodes) : null,
  ]);

  const backdrop = node(doc, 'div', {
    className: 'jh-psheet-backdrop',
    onClick: () => { close(); onCancel?.(); },
  }, [sheet]);

  host.appendChild(backdrop);
  return { close, sheet, backdrop };
}

export function openConfirmSheet(anchorEl, {
  title = '请确认',
  message = '',
  details = [],
  confirmText = '确认',
  cancelText = '取消',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      handle.close();
      resolve(val);
    };
    const host = resolveHost(anchorEl);
    if (!host) return resolve(false);
    const doc = host.ownerDocument || document;
    const bodyNodes = [];
    if (message) bodyNodes.push(node(doc, 'p', { className: 'jh-psheet-msg', text: message }));
    for (const line of Array.isArray(details) ? details : []) {
      if (line) bodyNodes.push(node(doc, 'div', { className: 'jh-psheet-detail', text: line }));
    }
    const handle = mountSheet(anchorEl, {
      title,
      bodyNodes,
      footerNodes: [
        node(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-ghost', text: cancelText, onClick: () => finish(false) }),
        node(doc, 'button', {
          type: 'button',
          className: `jh-btn ${danger ? 'jh-btn-danger-soft' : 'jh-btn-primary'}`,
          text: confirmText,
          onClick: () => finish(true),
        }),
      ],
      onCancel: () => finish(false),
    });
  });
}

export function openInputSheet(anchorEl, {
  title = '填写信息',
  subtitle = '',
  fields = [],
  quickChips = [],
  confirmText = '确认',
  cancelText = '取消',
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const host = resolveHost(anchorEl);
    if (!host) return resolve(null);
    const doc = host.ownerDocument || document;
    const inputs = new Map();
    const bodyNodes = [];

    for (const f of fields) {
      const inp = f.multiline
        ? node(doc, 'textarea', {
            className: 'jh-psheet-textarea',
            placeholder: f.placeholder || '',
            rows: f.rows || 3,
            maxlength: f.maxlength || 500,
          })
        : node(doc, 'input', {
            type: f.type || 'text',
            className: 'jh-psheet-input',
            placeholder: f.placeholder || '',
            value: f.value ?? '',
            maxlength: f.maxlength || 200,
          });
      if (f.multiline && f.value) inp.value = String(f.value);
      inputs.set(f.key, inp);
      bodyNodes.push(
        node(doc, 'label', { className: 'jh-psheet-field' }, [
          f.label ? node(doc, 'span', { className: 'jh-psheet-flabel', text: f.label }) : null,
          inp,
        ]),
      );
    }

    if (quickChips.length > 0 && fields[0]) {
      const firstInp = inputs.get(fields[0].key);
      bodyNodes.push(
        node(doc, 'div', { className: 'jh-psheet-chips' }, quickChips.map((chip) =>
          node(doc, 'button', {
            type: 'button',
            className: 'jh-phone-chip',
            text: chip.label || String(chip),
            onClick: () => {
              if (firstInp) firstInp.value = String(chip.value ?? chip);
            },
          }),
        )),
      );
    }

    const finish = (val) => {
      if (settled) return;
      settled = true;
      handle.close();
      resolve(val);
    };

    const submit = () => {
      const out = {};
      for (const [k, inp] of inputs.entries()) out[k] = String(inp.value ?? '').trim();
      finish(out);
    };

    const handle = mountSheet(anchorEl, {
      title,
      subtitle,
      bodyNodes,
      footerNodes: [
        node(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-ghost', text: cancelText, onClick: () => finish(null) }),
        node(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-primary', text: confirmText, onClick: submit }),
      ],
      onCancel: () => finish(null),
    });

    const firstEl = inputs.values().next().value;
    if (firstEl) setTimeout(() => firstEl.focus?.(), 20);
  });
}

export function openPhotoPickerSheet(anchorEl, {
  title = '选择本局照片',
  subtitle = '',
  photos = [],
  emptyText = '本局相册暂时为空，可先去相机拍照或向角色索要自拍。',
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const host = resolveHost(anchorEl);
    if (!host) return resolve(null);
    const doc = host.ownerDocument || document;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      handle.close();
      resolve(val);
    };
    const bodyNodes = photos.length === 0
      ? [node(doc, 'div', { className: 'jh-phone-empty', text: emptyText })]
      : [
          node(doc, 'div', { className: 'jh-psheet-photo-grid' }, photos.map((p) =>
            node(doc, 'button', {
              type: 'button',
              className: 'jh-psheet-photo-cell',
              onClick: () => finish(p),
            }, [
              node(doc, 'img', { src: p.url, alt: p.title || '照片', loading: 'lazy' }),
              node(doc, 'span', { text: p.title || '照片' }),
            ]),
          )),
        ];
    const handle = mountSheet(anchorEl, {
      title,
      subtitle,
      bodyNodes,
      footerNodes: [
        node(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-ghost', text: '取消', onClick: () => finish(null) }),
      ],
      onCancel: () => finish(null),
    });
  });
}

export function openChoiceSheet(anchorEl, {
  title = '选择操作',
  subtitle = '',
  options = [],
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const host = resolveHost(anchorEl);
    if (!host) return resolve(null);
    const doc = host.ownerDocument || document;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      handle.close();
      resolve(val);
    };
    const bodyNodes = [
      node(doc, 'div', { className: 'jh-psheet-opt-list' }, options.map((opt) =>
        node(doc, 'button', {
          type: 'button',
          className: `jh-psheet-opt${opt.danger ? ' is-danger' : ''}`,
          onClick: () => finish(opt.id),
        }, [
          node(doc, 'strong', { text: opt.label }),
          opt.desc ? node(doc, 'span', { text: opt.desc }) : null,
        ]),
      )),
    ];
    const handle = mountSheet(anchorEl, {
      title,
      subtitle,
      bodyNodes,
      footerNodes: [
        node(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-ghost', text: '取消', onClick: () => finish(null) }),
      ],
      onCancel: () => finish(null),
    });
  });
}


// 只分批挂载气泡，不裁剪存档。锚定第一条可见旧消息，图片加载和新消息仍由原会话处理。
export function mountPhoneHistory(stream, count, renderRange) {
  const pageSize = 40;
  let end = count;
  const earlier = stream.ownerDocument.createElement('button');
  earlier.type = 'button';
  earlier.className = 'jh-phone-earlier';
  function prepend() {
    const anchor = earlier.nextElementSibling;
    const before = anchor?.getBoundingClientRect().top;
    const start = Math.max(0, end - pageSize);
    const batch = stream.ownerDocument.createDocumentFragment();
    renderRange(batch, start, end);
    stream.insertBefore(batch, anchor || null);
    end = start;
    if (end) earlier.textContent = `加载更早的 ${Math.min(end, pageSize)} 条消息`;
    else earlier.remove();
    if (anchor) stream.scrollTop += anchor.getBoundingClientRect().top - before;
  }
  earlier.addEventListener('click', prepend);
  stream.appendChild(earlier);
  prepend();
}
