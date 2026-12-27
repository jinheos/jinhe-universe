/**
 * 金河宇宙 OS · 楼层旁「🖼 绘此一幕」小画印控制器（默认严格关闭，纯 DOM，零 innerHTML）
 *
 * 工程防坑纪律（吸收 unified-statusbar/story-image-floor-button.ts）：
 * 1. 默认严格关闭（jinhe-floor-illust-enabled-v1 === 'true' 才激活）；关闭态零 MutationObserver、零 DOM 注入；
 * 2. 启用后使用 200ms trailing 防抖 + 600ms 最大等待 + 增量楼层集合，流式输出期绝不卡主线程；
 * 3. 智能避让 AI 润色等其他插件底部按钮（检测到 .ai-polisher-floor-button-bottom 自动左移到 right:96px）；
 * 4. 成图仅以可收起卡片附着在楼层下方，绝不改写原聊天正文；点击放大进入流光灯箱。
 */

import { findMatchingParagraphElement } from '../core/story_images.js';
import { openImageLightbox } from './image_lightbox.js';
import { enhanceImageEl } from './modal_a11y.js';

const ENABLE_KEY = 'jinhe-floor-illust-enabled-v1';
const BTN_CLASS = 'jh-floor-illust-btn';
const BOTTOM_CLASS = 'jh-floor-illust-btn-bottom';
const CARD_CLASS = 'jh-floor-illust-card';
const POLISHER_BOTTOM_CLASS = 'ai-polisher-floor-button-bottom';

let memEnabled = false;

export function isFloorIllustEnabled() {
  try {
    const raw = globalThis.localStorage?.getItem?.(ENABLE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return memEnabled;
}

export function setFloorIllustEnabled(enabled) {
  memEnabled = Boolean(enabled);
  try {
    globalThis.localStorage?.setItem?.(ENABLE_KEY, memEnabled ? 'true' : 'false');
  } catch {
    // ignore
  }
  return memEnabled;
}

function isAiFloor(node) {
  if (!node || typeof node.getAttribute !== 'function') return false;
  const mesId = Number(node.getAttribute('mesid'));
  if (!Number.isInteger(mesId) || mesId < 0) return false;
  if (node.getAttribute('is_user') === 'true' || node.getAttribute('is_system') === 'true') return false;
  return true;
}

export function createFloorIllustController({ api, getSession, onToast } = {}) {
  let observer = null;
  let debounceTimer = null;
  let maxWaitTimer = null;
  let pending = null;
  const busyFloors = new Set();

  function removeAllButtons() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll?.(`.${BTN_CLASS}`)?.forEach((n) => n.remove());
  }

  function applyBottomOffset(btn, floor) {
    btn.style.right = floor.querySelector?.(`.${POLISHER_BOTTOM_CLASS}`) ? '96px' : '72px';
  }

  function mountFloorImageCard(floor, item, allItems = []) {
    if (!floor || !item?.imageUrl) return;
    const old = floor.querySelector?.(`.${CARD_CLASS}`);
    if (old) old.remove();

    const card = document.createElement('div');
    card.className = CARD_CLASS;

    const head = document.createElement('div');
    head.className = 'jh-floor-illust-head';
    const title = document.createElement('span');
    title.textContent = `🖼 第 ${item.floorId} 楼绘卷`;
    const actions = document.createElement('div');
    actions.className = 'jh-floor-illust-actions';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'jh-btn jh-btn-xs jh-btn-ghost';
    delBtn.textContent = '收起';
    delBtn.addEventListener('click', () => card.remove());

    actions.appendChild(delBtn);
    head.appendChild(title);
    head.appendChild(actions);

    const img = document.createElement('img');
    img.className = 'jh-floor-illust-img';
    img.setAttribute('src', item.imageUrl);
    img.setAttribute('alt', `第 ${item.floorId} 楼剧情绘卷`);
    enhanceImageEl(img, { fallbackText: `第 ${item.floorId} 楼绘卷加载失败` });
    img.addEventListener('click', () => {
      const list = allItems.length > 0 ? allItems : [item];
      const idx = Math.max(0, list.findIndex((x) => x.floorId === item.floorId));
      openImageLightbox({
        items: list,
        startIndex: idx,
        onCollect: async (it) => {
          await api?.journal?.addMoment?.({
            title: `第 ${it.floorId} 楼绘卷`,
            quote: it.caption || it.prompt || '此幕光景已绘卷珍藏',
            tags: ['剧情绘卷'],
          });
        },
        onToast,
      });
    });

    card.appendChild(head);
    card.appendChild(img);
    const mesText = floor.querySelector?.('.mes_text');
    const anchorPara = item.position && mesText?.querySelectorAll
      ? findMatchingParagraphElement(mesText.querySelectorAll('p'), item.position)
      : null;
    if (anchorPara && anchorPara.parentNode) {
      anchorPara.parentNode.insertBefore(card, anchorPara.nextSibling);
    } else if (mesText && mesText.parentNode) {
      mesText.parentNode.insertBefore(card, mesText.nextSibling);
    } else {
      floor.appendChild(card);
    }
  }

  function mountFloorRetryCard(floor, mesId, errorMsg) {
    if (!floor || typeof document === 'undefined') return;
    const old = floor.querySelector?.(`.${CARD_CLASS}`);
    if (old) old.remove();
    const card = document.createElement('div');
    card.className = `${CARD_CLASS} is-retry`;
    const head = document.createElement('div');
    head.className = 'jh-floor-illust-head';
    const title = document.createElement('span');
    title.textContent = `🖼 第 ${mesId} 楼绘卷未生成：${errorMsg || '渠道暂时不可用'}`;
    const actions = document.createElement('div');
    actions.className = 'jh-floor-illust-actions';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'jh-btn jh-btn-xs jh-btn-primary';
    retryBtn.textContent = '原位重试';
    retryBtn.addEventListener('click', () => handleFloorClick(mesId, floor));
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'jh-btn jh-btn-xs jh-btn-ghost';
    closeBtn.textContent = '收起';
    closeBtn.addEventListener('click', () => card.remove());
    actions.appendChild(retryBtn);
    actions.appendChild(closeBtn);
    head.appendChild(title);
    head.appendChild(actions);
    card.appendChild(head);
    const mesText = floor.querySelector?.('.mes_text');
    if (mesText && mesText.parentNode) mesText.parentNode.insertBefore(card, mesText.nextSibling);
    else floor.appendChild(card);
  }

  async function handleFloorClick(mesId, floor) {
    if (busyFloors.has(mesId)) return;
    busyFloors.add(mesId);
    const startSess = typeof getSession === 'function' ? getSession() : null;
    const startKey = startSess
      ? `${startSess.cardId || ''}::${startSess.chatKey || ''}::${startSess.branchKey || ''}`
      : '';
    try {
      const textNode = floor.querySelector?.('.mes_text');
      const rawText = String(textNode?.textContent || '').trim();
      const res = await api?.media?.generateFloorIllustration?.({
        floorId: mesId,
        mesText: rawText,
      });
      const nowSess = typeof getSession === 'function' ? getSession() : null;
      const nowKey = nowSess
        ? `${nowSess.cardId || ''}::${nowSess.chatKey || ''}::${nowSess.branchKey || ''}`
        : '';
      if (startKey && nowKey !== startKey) return;
      if (floor && floor.isConnected === false) return;
      if (res?.ok && res.data?.item) {
        mountFloorImageCard(floor, res.data.item, res.data.history || [res.data.item]);
        if (typeof onToast === 'function') onToast(`第 ${mesId} 楼绘卷已成`);
      } else {
        const msg = res?.error?.message || '生图未成功';
        mountFloorRetryCard(floor, mesId, msg);
        if (typeof onToast === 'function') onToast(msg);
      }
    } finally {
      busyFloors.delete(mesId);
    }
  }

  function createBtn(mesId, floor, location) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.floorId = String(mesId);
    btn.title = '金河 · 绘此一幕（手动触发，默认不自动消耗）';
    btn.setAttribute('aria-label', `为第 ${mesId} 楼生成剧情插图`);
    if (location === 'top') {
      btn.className = `mes_button ${BTN_CLASS}`;
      btn.textContent = '🖼';
    } else {
      btn.className = `${BTN_CLASS} ${BOTTOM_CLASS}`;
      btn.textContent = '🖼';
      applyBottomOffset(btn, floor);
    }
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleFloorClick(mesId, floor);
    });
    return btn;
  }

  function refreshFloors(nodes = []) {
    const enabled = isFloorIllustEnabled();
    if (!enabled) {
      removeAllButtons();
      return;
    }
    for (const node of nodes) {
      const existing = node.querySelectorAll?.(`.${BTN_CLASS}`) || [];
      if (!isAiFloor(node)) {
        existing.forEach((b) => b.remove());
        continue;
      }
      if (existing.length >= 2) {
        const bottom = node.querySelector?.(`.${BOTTOM_CLASS}`);
        if (bottom) applyBottomOffset(bottom, node);
        continue;
      }
      existing.forEach((b) => b.remove());
      const mesId = Number(node.getAttribute('mesid'));
      const area = node.querySelector?.('.mes_buttons');
      if (area) {
        const topBtn = createBtn(mesId, node, 'top');
        const editBtn = area.querySelector?.('.mes_edit');
        if (editBtn) area.insertBefore(topBtn, editBtn);
        else area.appendChild(topBtn);
      }
      const bottomBtn = createBtn(mesId, node, 'bottom');
      const swipe = node.querySelector?.('.swipeRightBlock');
      if (swipe && swipe.parentNode) swipe.parentNode.insertBefore(bottomBtn, swipe);
      else (node.querySelector?.('.mes_block') || node).appendChild(bottomBtn);
    }
  }

  function refreshAll() {
    if (typeof document === 'undefined') return;
    if (!isFloorIllustEnabled()) {
      removeAllButtons();
      return;
    }
    const nodes = Array.from(document.querySelectorAll?.('#chat > .mes[mesid]') || []);
    refreshFloors(nodes);
  }

  function flushPending() {
    if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
    if (maxWaitTimer) { clearTimeout(maxWaitTimer); maxWaitTimer = null; }
    const batch = pending;
    pending = null;
    if (batch && !batch.full && batch.floors.size > 0 && batch.floors.size <= 24) {
      refreshFloors(Array.from(batch.floors));
    } else {
      refreshAll();
    }
  }

  function scheduleFromRecords(records) {
    if (!pending) pending = { full: false, floors: new Set() };
    const chat = document.getElementById?.('chat') || null;
    for (const r of records || []) {
      if (pending.full) break;
      if (!r.addedNodes || r.addedNodes.length === 0) continue;
      const target = r.target;
      const floor = target && target !== chat && typeof target.closest === 'function' ? target.closest('.mes') : null;
      if (!floor) {
        pending.full = true;
        break;
      }
      pending.floors.add(floor);
    }
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(flushPending, 200);
    if (!maxWaitTimer) maxWaitTimer = setTimeout(flushPending, 600);
  }

  function startObserverIfEnabled() {
    stopObserver();
    if (!isFloorIllustEnabled()) {
      removeAllButtons();
      return;
    }
    refreshAll();
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    const chat = document.getElementById?.('chat');
    if (!chat) return;
    observer = new MutationObserver((records) => scheduleFromRecords(records));
    observer.observe(chat, { childList: true, subtree: true });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
    if (maxWaitTimer) { clearTimeout(maxWaitTimer); maxWaitTimer = null; }
    pending = null;
  }

  function setEnabled(next) {
    setFloorIllustEnabled(Boolean(next));
    startObserverIfEnabled();
    return isFloorIllustEnabled();
  }

  function syncSavedCards() {
    if (typeof document === 'undefined') return;
    const sess = typeof getSession === 'function' ? getSession() : null;
    if (!sess?.cardId) return;
    const startCardId = sess.cardId;
    const startChatKey = sess.chatKey || '';
    const startBranchKey = sess.branchKey || '';
    api?.media?.listFloorIllustrations?.().then((res) => {
      const live = typeof getSession === 'function' ? getSession() : null;
      if (!live || live.cardId !== startCardId || (live.chatKey || '') !== startChatKey || (live.branchKey || '') !== startBranchKey) {
        return;
      }
      if (!res?.ok || !Array.isArray(res.data?.history) || res.data.history.length === 0) return;
      for (const item of res.data.history) {
        const fid = Number(item?.floorId);
        if (!Number.isInteger(fid) || fid < 0) continue;
        const floor = document.querySelector?.(`#chat > .mes[mesid="${fid}"]`);
        if (floor && !floor.querySelector?.(`.${CARD_CLASS}`)) {
          mountFloorImageCard(floor, item, res.data.history);
        }
      }
    }).catch(() => {});
  }

  return {
    isEnabled: isFloorIllustEnabled,
    setEnabled,
    startObserverIfEnabled,
    refreshAll,
    syncSavedCards,
    destroy() {
      stopObserver();
      removeAllButtons();
    },
  };
}
