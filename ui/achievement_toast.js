/**
 * 金河宇宙 OS · 108 成就四档流光弹窗栈（纯 DOM，零 innerHTML，纯 CSS 动效）
 *
 * 借鉴 unified-statusbar/renderers/achievement-notify.ts：
 * - 四档稀有度卡片（r0 凡品 / r1 雅韵 / r2 传世 / r3 镇河金印），视觉密度与边框流光逐档递进；
 * - 同批解锁 >= 5 条时自动合并为一张最高档汇总卡，绝不刷屏；
 * - 纯 CSS 渐变描边，无 JS 粒子循环，点卡片关闭，点「前往留痕 →」直达成就簿。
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

export const ACHIEVEMENT_TIERS = Object.freeze({
  0: { id: 'r0', label: '凡品留痕', glyph: '◆' },
  1: { id: 'r1', label: '雅韵记闻', glyph: '❖' },
  2: { id: 'r2', label: '传世铭刻', glyph: '✦' },
  3: { id: 'r3', label: '镇河金印', glyph: '印' },
});

export function resolveAchievementTier(ach = {}) {
  if (typeof ach.rarity === 'number' && ach.rarity >= 0 && ach.rarity <= 3) return ach.rarity;
  const weight = Number(ach.points || ach.score || 0);
  if (ach.legendary || ach.tier === 'legendary' || weight >= 50) return 3;
  if (ach.epic || ach.tier === 'epic' || weight >= 25) return 2;
  if (ach.rare || ach.tier === 'rare' || weight >= 10) return 1;
  return 0;
}

export function createAchievementToastStack({ onGotoArchive, mountParent } = {}) {
  let stackEl = null;

  function ensureStack() {
    if (stackEl && stackEl.parentNode) return stackEl;
    const parent = mountParent || (typeof document !== 'undefined' ? document.body : null);
    if (!parent) return null;
    stackEl = document.getElementById?.('jinhe-ach-toast-stack') || null;
    if (!stackEl) {
      stackEl = el('div', {
        id: 'jinhe-ach-toast-stack',
        className: 'jh-ach-toast-stack',
        'aria-live': 'polite',
      });
      parent.appendChild(stackEl);
    }
    return stackEl;
  }

  function dismissCard(card) {
    if (!card) return;
    card.classList.add('is-leaving');
    setTimeout(() => {
      if (card.parentNode) card.parentNode.removeChild(card);
    }, 220);
  }

  function buildCard(item, tierNum) {
    const tier = ACHIEVEMENT_TIERS[tierNum] || ACHIEVEMENT_TIERS[0];
    const card = el('div', {
      className: `jh-ach-toast ${tier.id}`,
      role: 'status',
      onClick: () => dismissCard(card),
    }, [
      el('button', {
        type: 'button',
        className: 'jh-ach-toast-close',
        text: '×',
        'aria-label': '关闭成就提示',
        onClick: (e) => {
          e.stopPropagation();
          dismissCard(card);
        },
      }),
      el('div', { className: 'jh-ach-toast-head' }, [
        el('span', { className: 'jh-ach-toast-glyph', text: tier.glyph }),
        el('span', { className: 'jh-ach-toast-tier', text: tier.label }),
      ]),
      el('div', { className: 'jh-ach-toast-title', text: item.title || item.name || '金河新成就' }),
      item.desc || item.quote
        ? el('div', { className: 'jh-ach-toast-quote', text: `「${item.quote || item.desc}」` })
        : null,
      el('div', { className: 'jh-ach-toast-foot' }, [
        el('span', { className: 'jh-ach-toast-cat', text: item.category || '金河万世录' }),
        typeof onGotoArchive === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-ach-toast-goto',
              text: '成就簿 →',
              onClick: (e) => {
                e.stopPropagation();
                dismissCard(card);
                onGotoArchive(item);
              },
            })
          : null,
      ]),
    ]);
    return card;
  }

  function pushUnlocks(items = []) {
    const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
    if (list.length === 0) return [];
    const stack = ensureStack();
    if (!stack) return [];

    // 同批 >= 5 条自动合并为最高档汇总卡，避免刷屏
    if (list.length >= 5) {
      let maxTier = 0;
      for (const it of list) maxTier = Math.max(maxTier, resolveAchievementTier(it));
      const names = list.slice(0, 3).map((x) => x.title || x.name || '无名留痕').join('、');
      const card = buildCard(
        {
          title: `连解 ${list.length} 项金河留痕`,
          quote: `${names} 等 ${list.length} 项已镌入万世名录`,
          category: '批量铭刻汇总',
        },
        maxTier,
      );
      stack.appendChild(card);
      return [card];
    }

    const cards = [];
    for (const item of list) {
      const card = buildCard(item, resolveAchievementTier(item));
      stack.appendChild(card);
      cards.push(card);
    }
    return cards;
  }

  function destroy() {
    if (stackEl && stackEl.parentNode) stackEl.parentNode.removeChild(stackEl);
    stackEl = null;
  }

  return { pushUnlocks, destroy };
}
