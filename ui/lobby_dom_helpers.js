/**
 * 金河宇宙 OS 7.5 · 双栖大厅纯 DOM 工具与内置确认弹窗（纯 DOM 构建，零原生弹窗）
 */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = v === null || v === undefined ? '' : String(v);
    else if (k === 'disabled' || k === 'selected' || k === 'open' || k === 'hidden' || k === 'checked' || k === 'multiple') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
      else if (typeof node.removeAttribute === 'function') node.removeAttribute(k);
    } else if (k === 'style' && v && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sv !== null && sv !== undefined) node.style[sk] = String(sv);
      }
    } else if (k === 'dataset' && v && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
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

export function formatTok(n) {
  const num = Number(n || 0);
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(Math.max(0, Math.round(num)));
}

export function tokLevelClass(n) {
  const num = Number(n || 0);
  if (num >= 20000) return 'is-heavy';
  if (num >= 10000) return 'is-mid';
  return 'is-light';
}

export function formatStars(r) {
  const n = Math.max(0, Math.min(5, Math.round(Number(r || 0))));
  return n > 0 ? `${'★'.repeat(n)}${'☆'.repeat(5 - n)}` : '未评分';
}

export function downloadTextFile(fileName, content, mime = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return false;
  const blob = new Blob([String(content || '')], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

/**
 * 渲染支持高亮匹配词的纯 DOM 片段（纯文本节点拼装）
 */
export function buildHighlightedTextNodes(text, keyword, { caseSensitive = false } = {}) {
  const frag = document.createDocumentFragment();
  const str = String(text || '');
  const kw = String(keyword || '');
  if (!kw) {
    frag.appendChild(document.createTextNode(str));
    return frag;
  }
  const hay = caseSensitive ? str : str.toLowerCase();
  const needle = caseSensitive ? kw : kw.toLowerCase();
  let pos = 0;
  let guard = 0;
  while (pos < str.length && guard < 80) {
    guard += 1;
    const hit = hay.indexOf(needle, pos);
    if (hit === -1) {
      frag.appendChild(document.createTextNode(str.slice(pos)));
      break;
    }
    if (hit > pos) frag.appendChild(document.createTextNode(str.slice(pos, hit)));
    frag.appendChild(el('mark', { className: 'jh-cm-mark', text: str.slice(hit, hit + kw.length) }));
    pos = hit + kw.length;
  }
  return frag;
}

/**
 * 内置二次确认弹窗（支持可选复选框，例如“同时删除历史聊天记录”）
 */
export function openConfirmSheet(
  mountParent,
  {
    title = '请确认操作',
    message = '',
    checkboxLabel = '',
    checkboxDefault = false,
    confirmText = '确认执行',
    danger = false,
  } = {},
) {
  return new Promise((resolve) => {
    const parent = mountParent || document.body;
    let checkEl = null;
    const close = (result) => {
      overlay.remove();
      resolve(result);
    };

    const bodyNodes = [el('p', { className: 'jh-cm-confirm-msg', text: message })];
    if (checkboxLabel) {
      checkEl = el('input', { type: 'checkbox', checked: checkboxDefault });
      bodyNodes.push(
        el('label', { className: 'jh-cm-check-row' }, [checkEl, el('span', { text: checkboxLabel })]),
      );
    }

    const overlay = el(
      'div',
      {
        className: 'jh-cm-modal-overlay is-confirm',
        onClick: (ev) => {
          if (ev.target === overlay) close({ confirmed: false, checked: false });
        },
      },
      [
        el('div', { className: 'jh-cm-modal-card is-narrow', role: 'dialog', 'aria-modal': 'true' }, [
          el('div', { className: 'jh-cm-modal-head' }, [
            el('h3', { className: 'jh-cm-modal-title', text: title }),
            el('button', {
              type: 'button',
              className: 'jh-cm-close-btn',
              text: '×',
              onClick: () => close({ confirmed: false, checked: false }),
            }),
          ]),
          el('div', { className: 'jh-cm-modal-body' }, bodyNodes),
          el('div', { className: 'jh-cm-modal-foot' }, [
            el('button', {
              type: 'button',
              className: 'jh-cm-btn',
              text: '取消',
              onClick: () => close({ confirmed: false, checked: false }),
            }),
            el('button', {
              type: 'button',
              className: `jh-cm-btn ${danger ? 'is-danger' : 'is-primary'}`,
              text: confirmText,
              onClick: () => close({ confirmed: true, checked: Boolean(checkEl?.checked) }),
            }),
          ]),
        ]),
      ],
    );
    parent.appendChild(overlay);
  });
}
