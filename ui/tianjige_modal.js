/**
 * 金河宇宙 OS 7.0 (U2) · 天机阁真实交互弹层控制器（纯 DOM，零 innerHTML，按需懒加载）
 *
 * 作用：把 core/tianjige_hub.js + ui/tianjige_view.js + api.os7Runtime.saveDivinationDossier
 * 真正装配为玩家可从伴侣栏、人物档案、随身机直接打开的交互式排盘与档案界面。
 */

import { ensureStyleSheet } from '../core/style_loader.js';
import { runTrialCalculation } from '../core/tianjige_hub.js';
import { mountTianjigeView } from './tianjige_view.js';

const OVERLAY_ID = 'jinhe-tianjige-overlay';

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

export function isTianjigeModalOpen(doc = typeof document !== 'undefined' ? document : null) {
  return Boolean(doc && doc.getElementById?.(OVERLAY_ID));
}

export function closeTianjigeModal(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return false;
  const existing = doc.getElementById?.(OVERLAY_ID);
  if (!existing) return false;
  existing.remove();
  return true;
}

/**
 * 打开天机阁弹层：支持试算、加载已持久化档案、保存快照到 IDB v5（divination_charts）
 */
export async function openTianjigeModal({
  api = null,
  getSession = () => ({}),
  actor = null,
  entrySource = 'companion_panel',
  birthInput = null,
  onToast = null,
  doc = typeof document !== 'undefined' ? document : null,
} = {}) {
  if (!doc || !doc.body) {
    return { ok: false, reason: 'no_dom' };
  }

  ensureStyleSheet('tianjige').catch(() => {});
  closeTianjigeModal(doc);

  const sess = getSession?.() || {};
  const actorId = String(actor?.id || actor?.actorId || 'trial_guest').trim();
  const displayName = String(actor?.name || actor?.displayName || '访客试算').trim();

  // 先尝试读取当前存档下已持久化的天机阁档案
  let persistedDossier = null;
  if (api?.os7Runtime?.getDivinationDossier) {
    try {
      const res = await api.os7Runtime.getDivinationDossier({
        cardId: sess.cardId || 'generic',
        chatKey: sess.chatKey || 'standalone',
        branchKey: sess.branchKey || 'b.main',
        actorId,
      });
      if (res?.ok && res.data?.dossier) {
        persistedDossier = res.data.dossier;
      }
    } catch {
      // ignore storage errors in offline/headless fallback
    }
  }

  const defaultBirth = birthInput || persistedDossier?.birthInput || {
    astroYear: 1426,
    month: 6,
    day: 15,
    precision: 'exact_minute',
    hour: 9,
    minute: 30,
    gender: 'male',
    tzOffsetMinutes: 480,
    birthplace: '金河演练地',
  };
  const initialYear = Number(defaultBirth.astroYear ?? defaultBirth.year ?? 1426);

  let currentCalc = runTrialCalculation({
    entrySource,
    birthInput: { ...defaultBirth, astroYear: initialYear },
    luckQuery: { targetLunarYear: initialYear + 20 },
  });

  const bodyHost = h(doc, 'div', { className: 'jh-tjg-dialog-body' });
  const viewport = typeof window !== 'undefined' && window.innerWidth <= 768 ? 'narrow' : 'wide';

  let mountedView = null;
  function renderViewFromCalc(calcResult) {
    bodyHost.textContent = '';
    mountedView = mountTianjigeView(bodyHost, {
      viewport,
      mode: 'trial',
      status: calcResult?.status || 'ok',
      entrySource,
      actorId,
      displayName,
      chart: calcResult?.chart || null,
      luckLayer: calcResult?.luckLayer || null,
      interpretation: calcResult?.interpretation || null,
      versionStamp: calcResult?.versionStamp || null,
    }, { doc });
  }

  renderViewFromCalc(currentCalc);

  const yearInput = h(doc, 'input', {
    type: 'number',
    value: String(initialYear),
    'aria-label': '出生年份',
    style: 'width:86px;',
  });
  const monthInput = h(doc, 'input', {
    type: 'number',
    min: '1',
    max: '12',
    value: String(defaultBirth.month || 6),
    'aria-label': '出生月份',
    style: 'width:58px;',
  });
  const dayInput = h(doc, 'input', {
    type: 'number',
    min: '1',
    max: '31',
    value: String(defaultBirth.day || 15),
    'aria-label': '出生日期',
    style: 'width:58px;',
  });

  const recalcBtn = h(doc, 'button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-primary',
    text: '本地试算排盘',
    onClick: () => {
      const nextYear = Number(yearInput.value) || initialYear;
      const nextBirth = {
        ...defaultBirth,
        astroYear: nextYear,
        month: Math.max(1, Math.min(12, Number(monthInput.value) || 6)),
        day: Math.max(1, Math.min(31, Number(dayInput.value) || 15)),
      };
      currentCalc = runTrialCalculation({
        entrySource,
        birthInput: nextBirth,
        luckQuery: { targetLunarYear: nextYear + 20 },
      });
      renderViewFromCalc(currentCalc);
      if (typeof onToast === 'function') onToast(`已完成「${displayName}」三合派紫微本地试算`);
    },
  });

  const saveBtn = h(doc, 'button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '保存盘面快照',
    onClick: async () => {
      if (!api?.os7Runtime?.saveDivinationDossier) {
        if (typeof onToast === 'function') onToast('当前未连接持久化存储，仅本地试算预览');
        return;
      }
      const res = await api.os7Runtime.saveDivinationDossier({
        cardId: sess.cardId || 'generic',
        chatKey: sess.chatKey || 'standalone',
        branchKey: sess.branchKey || 'b.main',
        actorId,
        dossier: {
          actorId,
          displayName,
          entrySource,
          birthInput: {
            ...defaultBirth,
            astroYear: Number(yearInput.value) || initialYear,
            month: Number(monthInput.value) || defaultBirth.month,
            day: Number(dayInput.value) || defaultBirth.day,
          },
          ruleVersion: currentCalc?.versionStamp?.ruleVersion || 'jinhe.sanhe.v1-trial',
          mingBranch: currentCalc?.chart?.core?.mingBranch ?? null,
          savedAt: new Date().toISOString(),
        },
      });
      if (res?.ok && typeof onToast === 'function') {
        onToast(`已将「${displayName}」天机阁盘面快照写入本档存储`);
      }
    },
  });

  const closeBtn = h(doc, 'button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '关闭',
    onClick: () => closeTianjigeModal(doc),
  });

  const dialog = h(doc, 'div', { className: 'jh-tjg-dialog', role: 'dialog', 'aria-label': '天机阁 · 三合派紫微斗数' }, [
    h(doc, 'div', { className: 'jh-tjg-dialog-head' }, [
      h(doc, 'div', { className: 'jh-tjg-dialog-title', text: `天机阁 · ${displayName}` }),
      closeBtn,
    ]),
    h(doc, 'div', { className: 'jh-tjg-dialog-controls' }, [
      h(doc, 'span', { text: '年' }),
      yearInput,
      h(doc, 'span', { text: '月' }),
      monthInput,
      h(doc, 'span', { text: '日' }),
      dayInput,
      recalcBtn,
      saveBtn,
    ]),
    bodyHost,
  ]);

  const overlay = h(doc, 'div', {
    id: OVERLAY_ID,
    'data-entry-source': entrySource,
    onClick: e => { if (e.target === overlay) closeTianjigeModal(doc); },
  }, [dialog]);
  // 多个入口并发等待档案时，只保留一个可关闭的面板。
  closeTianjigeModal(doc);
  doc.body.appendChild(overlay);
  if (typeof doc.defaultView?.CustomEvent === 'function') {
    doc.dispatchEvent(new doc.defaultView.CustomEvent('jinhe:tianjige-open'));
  }

  return {
    ok: true,
    overlay,
    mountedView,
    persistedLoaded: Boolean(persistedDossier),
    close: () => closeTianjigeModal(doc),
  };
}
