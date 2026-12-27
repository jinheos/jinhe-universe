/**
 * 金河宇宙 OS 7.0 · 现代社交与媒介卡片纯 DOM 渲染器（S2.5）
 *
 * 授权复用自 changkaishe-hue/sillytavern-social-renderer（v3.1.2）交互与卡片概念，保留署名。
 * 红线：
 * 1. 100% 纯 DOM / DocumentFragment 构建，零 .innerHTML / .outerHTML / insertAdjacentHTML；
 * 2. 卡片根节点严格标记 .ms-card 与 data-gh-keep="1"；
 * 3. 单卡无损还原：挂载前缓存原始 DOM 节点，卸载/关闭时原样还原；
 * 4. 严格豁免 <iframe>、.TH-render、<pre>、<code>、<video>、<audio>、<svg>、<canvas>、.ms-card、.jh-bubble-host；
 * 5. [红包]/[转账] 仅为纯剧情展示预览，点击绝不调用账本或改写余额。
 */

import { parseSocialCardBlocks } from '../core/social_card_parser.js';

const EXEMPT_TAGS = new Set([
  'IFRAME',
  'PRE',
  'CODE',
  'VIDEO',
  'AUDIO',
  'SVG',
  'CANVAS',
  'SCRIPT',
  'STYLE',
]);

const EXEMPT_CLASSES = ['TH-render', 'ms-card', 'jh-bubble-host'];

/** @type {WeakMap<object, { originalNodes: any[], cards: any[] }>} */
const RESTORE_REGISTRY = new WeakMap();

function getDocument(explicitDoc) {
  if (explicitDoc) return explicitDoc;
  return typeof document !== 'undefined' ? document : null;
}

function hasClass(el, cls) {
  if (!el) return false;
  if (el.classList && typeof el.classList.contains === 'function') {
    return el.classList.contains(cls);
  }
  const raw = String(el.className || '');
  return raw.split(/\s+/).includes(cls);
}

export function isExemptNode(node) {
  if (!node) return false;
  const tag = String(node.tagName || '').toUpperCase();
  if (EXEMPT_TAGS.has(tag)) return true;
  for (const cls of EXEMPT_CLASSES) {
    if (hasClass(node, cls)) return true;
  }
  return false;
}

export function containsExemptSubtree(container) {
  if (!container) return false;
  if (isExemptNode(container)) return true;
  const children = Array.from(container.childNodes || []);
  for (const child of children) {
    if (containsExemptSubtree(child)) return true;
  }
  return false;
}

function el(doc, tag, className = '', text = null) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function buildTokenElement(doc, token, { onDecorativeInteract } = {}) {
  if (token.decorativeOnly) {
    const btn = el(doc, 'button', `ms-token ms-token--${token.kind} ms-token--decorative`);
    btn.type = 'button';
    btn.setAttribute('data-jh-decorative-only', '1');
    btn.setAttribute('data-jh-ledger-write', '0');
    btn.setAttribute('data-jh-opened', '0');

    const head = el(doc, 'span', 'ms-token-title', `${token.rawKind} · ${token.label}`);
    const note = el(doc, 'span', 'ms-token-badge', '仅剧情展示 · 不计入账本');
    btn.appendChild(head);
    btn.appendChild(note);

    if (typeof btn.addEventListener === 'function') {
      btn.addEventListener('click', () => {
        const opened = btn.getAttribute('data-jh-opened') === '1';
        const next = opened ? '0' : '1';
        btn.setAttribute('data-jh-opened', next);
        note.textContent = next === '1'
          ? `已展开预览（纯展示，未记账）${token.extra ? ` · ${token.extra}` : ''}`
          : '仅剧情展示 · 不计入账本';
        if (typeof onDecorativeInteract === 'function') {
          onDecorativeInteract({
            kind: token.kind,
            label: token.label,
            opened: next === '1',
            ledgerMutated: false,
          });
        }
      });
    }
    return btn;
  }

  if (token.kind === 'fold') {
    const wrap = el(doc, 'div', 'ms-token ms-token--fold');
    const toggle = el(doc, 'button', 'ms-fold-toggle', `展开折叠内容`);
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    const body = el(doc, 'div', 'ms-fold-body', token.label + (token.extra ? ` · ${token.extra}` : ''));
    body.hidden = true;
    if (typeof toggle.addEventListener === 'function') {
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        toggle.textContent = expanded ? '展开折叠内容' : '收起折叠内容';
        body.hidden = expanded;
      });
    }
    wrap.appendChild(toggle);
    wrap.appendChild(body);
    return wrap;
  }

  const chip = el(doc, 'span', `ms-token ms-token--${token.kind}`);
  const summary = token.extra ? `${token.rawKind}：${token.label}（${token.extra}）` : `${token.rawKind}：${token.label}`;
  chip.textContent = summary;
  return chip;
}

export function renderSocialCardElement(block, { doc: explicitDoc = null, onDecorativeInteract = null } = {}) {
  const doc = getDocument(explicitDoc);
  if (!doc) return null;

  const card = el(doc, 'section', `ms-card ms-card--${block.platformId} ms-cat--${block.category}`);
  card.setAttribute('data-gh-keep', '1');
  card.setAttribute('data-jh-social-card', '1');
  card.setAttribute('data-jh-social-platform', block.platformId);
  card.setAttribute('data-jh-social-category', block.category);
  card.setAttribute('aria-label', `${block.platformLabel} 卡片`);

  // 头部
  const header = el(doc, 'header', 'ms-card-header');
  const badge = el(doc, 'span', 'ms-card-platform', block.platformLabel);
  const titleWrap = el(doc, 'div', 'ms-card-title-wrap');
  const title = el(doc, 'div', 'ms-card-title', block.title || block.platformLabel);
  titleWrap.appendChild(title);
  if (block.subtitle) {
    titleWrap.appendChild(el(doc, 'div', 'ms-card-subtitle', block.subtitle));
  }
  header.appendChild(badge);
  header.appendChild(titleWrap);
  card.appendChild(header);

  // 主体列表
  const body = el(doc, 'div', 'ms-card-body');
  for (const entry of block.entries || []) {
    if (entry.type === 'divider') {
      body.appendChild(el(doc, 'div', 'ms-card-divider'));
      continue;
    }

    const rowClasses = ['ms-entry'];
    if (entry.isSelf) rowClasses.push('ms-entry--self');
    if (entry.replyLevel === 1) rowClasses.push('ms-entry--reply-1');
    if (entry.replyLevel >= 2) rowClasses.push('ms-entry--reply-2');

    const row = el(doc, 'div', rowClasses.join(' '));
    if (entry.sender) {
      row.appendChild(el(doc, 'div', 'ms-entry-sender', entry.sender));
    }

    const content = el(doc, 'div', 'ms-entry-content');
    if (entry.text) {
      content.appendChild(el(doc, 'p', 'ms-entry-text', entry.text));
    }

    if (Array.isArray(entry.tokens) && entry.tokens.length > 0) {
      const tokenRow = el(doc, 'div', 'ms-entry-tokens');
      for (const token of entry.tokens) {
        tokenRow.appendChild(buildTokenElement(doc, token, { onDecorativeInteract }));
      }
      content.appendChild(tokenRow);
    }

    if (entry.likeCount) {
      content.appendChild(el(doc, 'span', 'ms-entry-likes', `赞 ${entry.likeCount}`));
    }

    row.appendChild(content);
    body.appendChild(row);
  }
  card.appendChild(body);

  // 底部统计栏
  if (Array.isArray(block.metaStats) && block.metaStats.length > 0) {
    const footer = el(doc, 'footer', 'ms-card-stats');
    for (const st of block.metaStats) {
      const item = el(doc, 'span', 'ms-stat-item', st.key ? `${st.key} ${st.value}` : st.value);
      footer.appendChild(item);
    }
    card.appendChild(footer);
  }

  return card;
}

/**
 * 将容器内的社交卡片文本渲染为纯 DOM `.ms-card` 节点，同时无损缓存原始节点以支持一键还原。
 * 若容器本身或内部包含豁免节点（iframe / .TH-render / pre / code / video / audio 等），直接安全跳过不触碰。
 */
export function mountSocialCardsIntoElement(container, options = {}) {
  const doc = getDocument(options.doc);
  if (!container || !doc) {
    return { ok: false, mounted: false, reason: 'NO_CONTAINER_OR_DOC', cards: [], parsed: null };
  }

  if (RESTORE_REGISTRY.has(container)) {
    const existing = RESTORE_REGISTRY.get(container);
    return { ok: true, mounted: true, reason: 'ALREADY_MOUNTED', cards: existing.cards, parsed: null };
  }

  // 严格豁免检查：绝不触碰 iframe / .TH-render / pre / code / video / audio / svg / canvas / .ms-card
  if (containsExemptSubtree(container)) {
    return { ok: true, mounted: false, reason: 'EXEMPT_SUBTREE', cards: [], parsed: null };
  }

  const rawText = String(options.rawText ?? container.textContent ?? '');
  const parsed = options.parsed || parseSocialCardBlocks(rawText, options);
  if (!parsed || !parsed.blocks || parsed.blocks.length === 0) {
    return { ok: true, mounted: false, reason: 'NO_SOCIAL_BLOCKS', cards: [], parsed };
  }

  // 缓存原始子节点（无损还原依据）
  const originalNodes = Array.from(container.childNodes || []);
  const frag = typeof doc.createDocumentFragment === 'function' ? doc.createDocumentFragment() : null;
  const cards = [];

  for (const block of parsed.blocks) {
    const cardEl = renderSocialCardElement(block, {
      doc,
      onDecorativeInteract: options.onDecorativeInteract,
    });
    if (cardEl) {
      cards.push(cardEl);
      if (frag) frag.appendChild(cardEl);
    }
  }

  // 移除原始子节点（不销毁引用，保留在 originalNodes 中）
  for (const node of originalNodes) {
    if (typeof container.removeChild === 'function') {
      container.removeChild(node);
    }
  }

  if (frag) {
    container.appendChild(frag);
  } else {
    for (const cardEl of cards) container.appendChild(cardEl);
  }

  RESTORE_REGISTRY.set(container, { originalNodes, cards });

  return {
    ok: true,
    mounted: true,
    reason: 'MOUNTED',
    cards,
    parsed,
  };
}

/**
 * 单卡无损还原：移除已挂载的 .ms-card，原样恢复原始 DOM 节点。
 */
export function restoreSocialCards(container) {
  if (!container || !RESTORE_REGISTRY.has(container)) {
    return { ok: true, restored: false, reason: 'NOT_MOUNTED' };
  }
  const entry = RESTORE_REGISTRY.get(container);
  RESTORE_REGISTRY.delete(container);

  for (const card of entry.cards || []) {
    if (typeof container.removeChild === 'function' && card.parentNode === container) {
      container.removeChild(card);
    } else if (typeof card.remove === 'function') {
      card.remove();
    }
  }

  for (const orig of entry.originalNodes || []) {
    container.appendChild(orig);
  }

  return {
    ok: true,
    restored: true,
    restoredNodeCount: entry.originalNodes.length,
  };
}

export function isSocialCardsMounted(container) {
  return Boolean(container && RESTORE_REGISTRY.has(container));
}
