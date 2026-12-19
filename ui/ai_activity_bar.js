/**
 * 金河宇宙 OS · 常驻后台 AI 进度细条（纯 DOM，零 innerHTML，空时零开销）
 *
 * 挂在随身伴侣栏顶部，仅当有副手推演/密档细察/生图进行中时显形，支持单条与多条管理及一键终止。
 */

import {
  cancelAiActivity,
  cancelAllAiActivities,
  formatAiPhaseText,
  listCurrentChatAiActivities,
  subscribeAiActivities,
} from '../core/ai_activity.js';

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

export function createAiActivityBar() {
  let listOpen = false;
  let lastSig = '';

  const dotEl = el('span', { className: 'jh-ai-dot' });
  const labelEl = el('strong', { className: 'jh-ai-label', text: '' });
  const phaseEl = el('span', { className: 'jh-ai-phase', text: '' });
  const manageBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '展开',
    hidden: true,
    onClick: () => {
      listOpen = !listOpen;
      sync();
    },
  });
  const stopBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-ai-stop-btn',
    text: '终止',
    onClick: () => {
      const active = listCurrentChatAiActivities();
      if (active.length <= 1) {
        if (active[0]) cancelAiActivity(active[0].id);
      } else {
        cancelAllAiActivities((item) => item.cancelable && item.phase !== 'terminating');
      }
    },
  });

  const barEl = el('div', { className: 'jh-ai-bar', hidden: true, role: 'status' }, [
    dotEl,
    el('span', { className: 'jh-ai-main' }, [labelEl, phaseEl]),
    el('span', { className: 'jh-ai-actions' }, [manageBtn, stopBtn]),
  ]);

  const listEl = el('div', { className: 'jh-ai-list', hidden: true });
  const rootEl = el('div', { className: 'jh-ai-bar-wrap' }, [barEl, listEl]);

  function sync() {
    const active = listCurrentChatAiActivities();
    if (active.length === 0) {
      listOpen = false;
      lastSig = '';
      barEl.hidden = true;
      listEl.hidden = true;
      listEl.textContent = '';
      return;
    }

    const single = active.length === 1;
    if (single) listOpen = false;
    const first = active[0];
    const phaseStr = single ? formatAiPhaseText(first.phase) : `等 ${active.length} 项进行中`;
    const sig = active.map((a) => `${a.id}:${a.label}:${a.phase}`).join('|') + `|${listOpen ? 1 : 0}`;
    if (sig === lastSig) return;
    lastSig = sig;

    barEl.hidden = false;
    labelEl.textContent = first.label;
    phaseEl.textContent = phaseStr;
    manageBtn.hidden = single;
    manageBtn.textContent = listOpen ? '收起' : `管理(${active.length})`;
    const canStop = single ? first.cancelable && first.phase !== 'terminating' : active.some((a) => a.cancelable);
    stopBtn.hidden = !canStop;
    stopBtn.textContent = single ? '终止' : '全停';

    listEl.textContent = '';
    if (!single && listOpen) {
      listEl.hidden = false;
      for (const item of active) {
        const isDone = item.phase === 'terminating';
        listEl.appendChild(
          el('div', { className: `jh-ai-row ${isDone ? 'is-done' : ''}` }, [
            el('span', { className: 'jh-ai-row-dot' }),
            el('strong', { className: 'jh-ai-row-name', text: item.label }),
            el('span', { className: 'jh-ai-row-sub', text: formatAiPhaseText(item.phase) }),
            !isDone && item.cancelable
              ? el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '停',
                  onClick: () => cancelAiActivity(item.id),
                })
              : null,
          ]),
        );
      }
    } else {
      listEl.hidden = true;
    }
  }

  const unsub = subscribeAiActivities(() => sync());
  sync();

  return {
    element: rootEl,
    sync,
    destroy() {
      unsub();
      if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    },
  };
}
