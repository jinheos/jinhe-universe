/**
 * 金河宇宙 OS 6.1 · 全局唯一 0 层实时状态栏 & 历史楼层快照回查（纯 DOM，零 innerHTML）
 *
 * 工程纪律：
 * 1. 全局仅实例化 1 份 0 层状态栏，按哈希 diff 增量修补变更节点（严禁整块重绘）；
 * 2. 严格遵守三条件互斥协议：仅在「沉浸舞台激活 && 玩家允许接管 && 当前卡声明支持」时
 *    给 body 挂 jh-suppress-floor-hud；退出沉浸或关闭接管时 100% 清理零残留；
 * 3. 历史楼层仅挂载轻量「📊 当时状态」只读回查按钮，点击只读 stContext.chat[floorId].variables，
 *    绝不写回聊天记录，零额外模型消耗。
 */

import { diffGlobalHudModels } from '../core/global_hud_engine.js';

const FLOOR_BTN_CLASS = 'jh-floor-snap-btn';
const MODAL_ID = 'jinhe-floor-snapshot-modal';
const SUPPRESS_BODY_CLASS = 'jh-suppress-floor-hud';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'hidden' || k === 'disabled') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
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

function removeNode(node) {
  if (!node) return;
  if (typeof node.remove === 'function') node.remove();
  else if (node.parentNode) node.parentNode.removeChild(node);
}

function isAiFloorNode(node) {
  if (!node || typeof node.getAttribute !== 'function') return false;
  const mesId = Number(node.getAttribute('mesid'));
  if (!Number.isInteger(mesId) || mesId < 0) return false;
  if (node.getAttribute('is_user') === 'true' || node.getAttribute('is_system') === 'true') return false;
  return true;
}

export function createGlobalHudBar({
  api,
  onOpenActors,
  onOpenAtlas,
  onLayerOpen,
  onToast,
} = {}) {
  let rootEl = null;
  let locTextEl = null;
  let clockTextEl = null;
  let weatherPillEl = null;
  let metricsWrapEl = null;
  let castWrapEl = null;
  let policyBtnEl = null;
  let modalEl = null;
  let visible = false;
  let lastModel = null;
  let observer = null;
  let scanTimer = null;

  const metricNodes = new Map();
  let patchCount = 0;
  let skippedCount = 0;
  let metricPatchCount = 0;
  const slotPatchCounts = { location: 0, clock: 0, weather: 0, metrics: 0, cast: 0, policy: 0 };

  function toast(msg, kind = 'info') {
    if (typeof onToast === 'function') onToast(msg, kind);
  }

  function applySuppressionClass(shouldSuppress) {
    if (typeof document === 'undefined' || !document.body?.classList) return;
    document.body.classList.toggle(SUPPRESS_BODY_CLASS, Boolean(shouldSuppress && visible));
  }

  function ensureRoot() {
    if (rootEl) return rootEl;

    locTextEl = el('span', { className: 'jh-ghud-loc-text', text: '未登记地点' });
    clockTextEl = el('span', { className: 'jh-ghud-clock-text', text: '时空同步中' });
    weatherPillEl = el('span', { className: 'jh-ghud-weather', hidden: true });
    metricsWrapEl = el('div', { className: 'jh-ghud-metrics', role: 'list', 'aria-label': '核心状态指标' });
    castWrapEl = el('div', { className: 'jh-ghud-cast', 'aria-label': '在场人物' });

    policyBtnEl = el('button', {
      type: 'button',
      className: 'jh-ghud-policy-btn',
      text: '接管中',
      title: '切换是否由全局 0 层状态栏接管并收起原卡楼层状态栏',
      onClick: () => {
        const cur = Boolean(api?.shell?.getState?.()?.data?.globalHudTakeover);
        api?.shell?.setGlobalHudTakeover?.(!cur);
        sync({ force: true });
        toast(!cur ? '已开启全局状态栏接管（符合协议的卡片将收起楼层状态栏）' : '已关闭全局接管，已立即恢复原卡楼层状态栏');
      },
    });

    const locBtn = el('button', {
      type: 'button',
      className: 'jh-ghud-loc-btn',
      title: '点击打开万世舆图',
      onClick: () => {
        if (typeof onOpenAtlas === 'function') onOpenAtlas();
        else api?.shell?.setSidePane?.('atlas');
      },
    }, [
      el('span', { className: 'jh-ghud-pin', text: '◇', 'aria-hidden': 'true' }),
      locTextEl,
    ]);

    const clockChip = el('div', { className: 'jh-ghud-clock' }, [clockTextEl, weatherPillEl]);

    rootEl = el(
      'section',
      {
        id: 'jinhe-global-hud-bar',
        className: 'jh-global-hud-bar',
        hidden: true,
        role: 'region',
        'aria-label': '金河全局实时状态栏',
      },
      [
        el('div', { className: 'jh-ghud-left' }, [locBtn, clockChip]),
        metricsWrapEl,
        el('div', { className: 'jh-ghud-right' }, [castWrapEl, policyBtnEl]),
      ],
    );
    return rootEl;
  }

  function createMetricChip(m) {
    const labelEl = el('span', { className: 'jh-ghud-metric-lbl', text: m.label });
    const valueEl = el('span', { className: 'jh-ghud-metric-val', text: m.value });
    const barFillEl = el('span', { className: 'jh-ghud-metric-fill' });
    const barEl = el('span', { className: 'jh-ghud-metric-bar', hidden: m.percent === null }, [barFillEl]);
    if (m.percent !== null && barFillEl.style) {
      barFillEl.style.width = `${m.percent}%`;
    }
    const chipEl = el('div', {
      className: 'jh-ghud-metric',
      role: 'listitem',
      dataset: { metricId: m.id },
    }, [labelEl, valueEl, barEl]);
    chipEl.hidden = m.value === '—' || m.value === '';
    return { chipEl, labelEl, valueEl, barEl, barFillEl };
  }

  function patchMetricChip(entry, m) {
    if (entry.labelEl.textContent !== m.label) entry.labelEl.textContent = m.label;
    if (entry.valueEl.textContent !== m.value) entry.valueEl.textContent = m.value;
    entry.chipEl.hidden = m.value === '—' || m.value === '';
    const hasMeter = m.percent !== null;
    entry.barEl.hidden = !hasMeter;
    if (hasMeter && entry.barFillEl.style) {
      entry.barFillEl.style.width = `${m.percent}%`;
    }
    metricPatchCount += 1;
  }

  function patchMetrics(nextModel, diff) {
    if (!metricsWrapEl) return;
    const nextList = Array.isArray(nextModel.metrics) ? nextModel.metrics : [];

    for (const removedId of diff.removedMetricIds) {
      const old = metricNodes.get(removedId);
      if (old) {
        removeNode(old.chipEl);
        metricNodes.delete(removedId);
      }
    }

    const changedSet = new Set(diff.changedMetricIds);
    const orderChanged = !lastModel || lastModel.hashes?.metricsOrder !== nextModel.hashes?.metricsOrder;

    for (const m of nextList) {
      let entry = metricNodes.get(m.id);
      if (!entry) {
        entry = createMetricChip(m);
        metricNodes.set(m.id, entry);
        metricsWrapEl.appendChild(entry.chipEl);
        metricPatchCount += 1;
      } else {
        if (changedSet.has(m.id)) {
          patchMetricChip(entry, m);
        }
        if (orderChanged) {
          metricsWrapEl.appendChild(entry.chipEl);
        }
      }
    }
  }

  function patchCast(nextModel) {
    if (!castWrapEl) return;
    castWrapEl.textContent = '';
    const cast = Array.isArray(nextModel.presentCast) ? nextModel.presentCast : [];
    if (cast.length === 0) {
      castWrapEl.hidden = true;
      return;
    }
    castWrapEl.hidden = false;
    for (const actor of cast.slice(0, 4)) {
      castWrapEl.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-ghud-cast-pill',
          title: [actor.name, actor.relation, actor.mood].filter(Boolean).join(' · '),
          text: actor.name,
          onClick: () => {
            if (typeof onOpenActors === 'function') onOpenActors(actor);
            else api?.shell?.setSidePane?.('actors');
          },
        }),
      );
    }
  }

  function patchPolicy(nextModel) {
    if (!policyBtnEl) return;
    const p = nextModel.policy || {};
    if (p.suppress) {
      policyBtnEl.textContent = '全局状态';
      policyBtnEl.classList.add('is-active');
      policyBtnEl.classList.remove('is-standby');
    } else if (!p.cardSupports) {
      policyBtnEl.textContent = '随读';
      policyBtnEl.classList.remove('is-active');
      policyBtnEl.classList.add('is-standby');
    } else {
      policyBtnEl.textContent = '原生楼层';
      policyBtnEl.classList.remove('is-active');
      policyBtnEl.classList.remove('is-standby');
    }
  }

  function closeModal() {
    if (modalEl) {
      removeNode(modalEl);
      modalEl = null;
      return true;
    }
    const stray = typeof document !== 'undefined' ? document.getElementById?.(MODAL_ID) : null;
    if (stray) {
      removeNode(stray);
      return true;
    }
    return false;
  }

  function openFloorSnapshotModal(floorId) {
    const res = api?.shell?.getFloorSnapshot?.({ floorId });
    if (!res?.ok || !res.data?.ok) {
      toast(res?.data?.message || res?.error?.message || `第 ${floorId} 楼暂无可回查状态快照`, 'info');
      return false;
    }
    closeModal();
    const snap = res.data;
    const unavailable = snap.snapshotAvailable === false || snap.snapshotStatus === 'unavailable';
    const m = !unavailable && snap.model ? snap.model : {};

    let card = null;
    if (unavailable) {
      const reasonText = snap.unavailableReason || '本楼及此前楼层均未保存历史状态快照，无法还原当时数值（绝不以当前数值回填）';
      card = el('div', {
        className: 'jh-fsnap-card is-unavailable',
        role: 'dialog',
        'aria-label': `第 ${snap.floorId} 楼历史快照不可用`,
        onClick: (e) => e.stopPropagation(),
      }, [
        el('div', { className: 'jh-fsnap-head' }, [
          el('div', { className: 'jh-fsnap-title-wrap' }, [
            el('strong', { className: 'jh-fsnap-title', text: `📊 第 ${snap.floorId} 楼 · 历史快照不可用` }),
            el('span', { className: 'jh-fsnap-sub', text: [snap.speaker, snap.sendDate].filter(Boolean).join(' · ') || '未记录历史变量' }),
          ]),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '关闭',
            onClick: () => closeModal(),
          }),
        ]),
        el('div', { className: 'jh-fsnap-empty jh-fsnap-unavailable', text: reasonText }),
        el('div', { className: 'jh-fsnap-foot', text: '只读回查 · 严格禁止用当前最新数值回填历史楼层' }),
      ]);
    } else {
      const metricList = el('div', { className: 'jh-fsnap-metrics' });
      for (const item of m.metrics || []) {
        metricList.appendChild(
          el('div', { className: 'jh-fsnap-metric-card' }, [
            el('span', { className: 'jh-fsnap-metric-lbl', text: item.label }),
            el('strong', { className: 'jh-fsnap-metric-val', text: item.value }),
          ]),
        );
      }

      const castList = el('div', { className: 'jh-fsnap-cast' });
      if (Array.isArray(m.presentCast) && m.presentCast.length > 0) {
        for (const a of m.presentCast) {
          castList.appendChild(
            el('span', {
              className: 'jh-fsnap-cast-chip',
              text: [a.name, a.mood].filter(Boolean).join(' · '),
            }),
          );
        }
      } else {
        castList.appendChild(el('span', { className: 'jh-fsnap-empty', text: '本楼未记录在场人物' }));
      }

      const rawRows = el('div', { className: 'jh-fsnap-raw-list' });
      for (const r of snap.rawStatSummary || []) {
        rawRows.appendChild(
          el('div', { className: 'jh-fsnap-raw-row' }, [
            el('span', { className: 'jh-fsnap-raw-k', text: r.key }),
            el('span', { className: 'jh-fsnap-raw-v', text: r.value }),
          ]),
        );
      }

      const sourceHint = snap.hasDirectFloorVars
        ? `只读回查 · 第 ${snap.floorId} 楼原始变量快照（零额外消耗）`
        : `只读回查 · 本楼未写入独立变量，沿用第 ${snap.effectiveFloorIndex} 楼最近快照`;

      card = el('div', {
        className: 'jh-fsnap-card',
        role: 'dialog',
        'aria-label': `第 ${snap.floorId} 楼当时状态快照`,
        onClick: (e) => e.stopPropagation(),
      }, [
        el('div', { className: 'jh-fsnap-head' }, [
          el('div', { className: 'jh-fsnap-title-wrap' }, [
            el('strong', { className: 'jh-fsnap-title', text: `📊 第 ${snap.floorId} 楼 · 当时状态` }),
            el('span', { className: 'jh-fsnap-sub', text: [snap.speaker, snap.sendDate].filter(Boolean).join(' · ') || sourceHint }),
          ]),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '关闭',
            onClick: () => closeModal(),
          }),
        ]),
        el('div', { className: 'jh-fsnap-meta' }, [
          el('span', { text: `📍 ${m.location || '未登记地点'}` }),
          el('span', { text: `🕒 ${m.clock || '时空同步中'}` }),
          m.weather ? el('span', { text: `☁ ${m.weather}` }) : null,
        ]),
        metricList,
        el('div', { className: 'jh-fsnap-sec-title', text: '当时在场人物' }),
        castList,
        rawRows.childNodes.length > 0 ? el('div', { className: 'jh-fsnap-sec-title', text: '变量快照摘录（只读）' }) : null,
        rawRows.childNodes.length > 0 ? rawRows : null,
        el('div', { className: 'jh-fsnap-foot', text: sourceHint }),
      ]);
    }

    modalEl = el('div', {
      id: MODAL_ID,
      className: 'jh-fsnap-overlay',
      onClick: () => closeModal(),
    }, [card]);

    document.body.appendChild(modalEl);
    if (typeof onLayerOpen === 'function') onLayerOpen();
    return true;
  }

  function removeAllFloorButtons() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll(`.${FLOOR_BTN_CLASS}`).forEach((btn) => removeNode(btn));
    document.querySelectorAll('iframe[data-jh-floor-hud-iframe="true"]').forEach((frame) => {
      frame.removeAttribute('data-jh-floor-hud-iframe');
    });
  }

  function tagCardFloorHudIframes(floorNode) {
    if (!floorNode || typeof floorNode.querySelectorAll !== 'function') return;
    const frames = floorNode.querySelectorAll('iframe');
    for (const frame of frames) {
      if (frame.getAttribute('data-jh-floor-hud-iframe') === 'true') continue;
      let htmlHint = String(frame.getAttribute('srcdoc') || '');
      if (!htmlHint) {
        try {
          const doc = frame.contentDocument, jc = doc?.getElementById?.('jc-shell');
          if (jc) {
            if (String(doc?.getElementById?.('summary')?.textContent || '').includes('开族待定')) continue;
            if (jc.getAttribute('data-jh-family-v2') === 'true') htmlHint = 'jh-card-floor-hud';
          } else if (doc?.getElementById?.('csg-hud-root') || doc?.querySelector?.('.csg-hud,.jh-card-floor-hud,[data-jh-floor-hud],.mvu-status-bar')) htmlHint = 'csg-hud-root';
        } catch {}
      }
      if (!htmlHint) {
        if (frame.dataset && frame.dataset.jhHudWatch !== '1' && typeof frame.addEventListener === 'function') {
          frame.dataset.jhHudWatch = '1';
          frame.addEventListener('load', () => tagCardFloorHudIframes(floorNode), { once: true });
        }
        continue;
      }
      if (htmlHint.includes('jinhe-opening')) continue;
      if (/(?:csg-hud-root|csg-hud|jh-card-floor-hud|data-jh-floor-hud|data-jh-family-v2|mvu-status-bar)/i.test(htmlHint)) {
        frame.setAttribute('data-jh-floor-hud-iframe', 'true');
      }
    }
  }

  function stampFloorNode(floorNode) {
    if (!visible || !isAiFloorNode(floorNode)) return false;
    tagCardFloorHudIframes(floorNode);
    if (floorNode.querySelector?.(`.${FLOOR_BTN_CLASS}`)) return false;
    const floorId = Number(floorNode.getAttribute('mesid'));
    const btn = el('button', {
      type: 'button',
      className: FLOOR_BTN_CLASS,
      dataset: { floorId: String(floorId) },
      text: '📊 当时状态',
      title: `只读回查第 ${floorId} 楼的当时状态快照`,
      onClick: (e) => {
        e.stopPropagation();
        openFloorSnapshotModal(floorId);
      },
    });
    const anchor = floorNode.querySelector?.('.mes_buttons') || floorNode.querySelector?.('.mes_block') || floorNode;
    anchor.appendChild(btn);
    return true;
  }

  function scanFloorButtonsNow() {
    if (!visible || typeof document === 'undefined') return 0;
    const chat = document.getElementById?.('chat');
    if (!chat || typeof chat.querySelectorAll !== 'function') return 0;
    let added = 0;
    const floors = chat.querySelectorAll('.mes');
    for (const floor of floors) {
      if (stampFloorNode(floor)) added += 1;
    }
    return added;
  }

  function scheduleFloorScan() {
    if (!visible) return;
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFloorButtonsNow();
    }, 180);
  }

  function startFloorObserver() {
    if (observer || typeof document === 'undefined' || typeof MutationObserver !== 'function') return;
    const chat = document.getElementById?.('chat');
    if (!chat) return;
    observer = new MutationObserver(() => scheduleFloorScan());
    observer.observe(chat, { childList: true, subtree: true });
  }

  function stopFloorObserver() {
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function sync({ force = false } = {}) {
    if (!visible) return { patched: false, suppressed: false };
    ensureRoot();
    const res = api?.shell?.getGlobalHudModel?.();
    const nextModel = res?.ok ? res.data : null;
    if (!nextModel) {
      applySuppressionClass(false);
      return { patched: false, suppressed: false };
    }

    applySuppressionClass(Boolean(nextModel.policy?.suppress));
    const diff = diffGlobalHudModels(force ? null : lastModel, nextModel);

    if (!diff.changed) {
      skippedCount += 1;
      return { patched: false, suppressed: Boolean(nextModel.policy?.suppress), diff };
    }

    const slotSet = new Set(diff.changedSlots);
    if (slotSet.has('location') && locTextEl) {
      locTextEl.textContent = (!nextModel.location || nextModel.location === '未登记地点') ? '金河舆图' : nextModel.location;
      slotPatchCounts.location += 1;
    }
    if (slotSet.has('clock') && clockTextEl) {
      const suffix = nextModel.isFallbackFloor ? '（沿用上楼）' : '';
      clockTextEl.textContent = nextModel.clock && nextModel.clock !== '时空同步中' ? `${nextModel.clock}${suffix}` : '';
      slotPatchCounts.clock += 1;
    }
    if (slotSet.has('weather') && weatherPillEl) {
      if (nextModel.weather) {
        weatherPillEl.textContent = nextModel.weather;
        weatherPillEl.hidden = false;
      } else {
        weatherPillEl.textContent = '';
        weatherPillEl.hidden = true;
      }
      slotPatchCounts.weather += 1;
    }
    if (slotSet.has('metrics')) {
      patchMetrics(nextModel, diff);
      const family=api?.family?.summary?.();
      if(metricsWrapEl){
        let badge=metricsWrapEl.querySelector?.('[data-family-summary]');
        if(family){
          if(!badge){badge=el('span',{className:'jh-ghud-metric','data-family-summary':'1'});metricsWrapEl.appendChild(badge)}
          badge.textContent=family.clan+' · 急件 '+family.urgent+' · 待复 '+family.pending;
        }else badge?.remove();
      }
      slotPatchCounts.metrics += 1;
    }
    if (slotSet.has('cast')) {
      patchCast(nextModel);
      slotPatchCounts.cast += 1;
    }
    if (slotSet.has('policy')) {
      patchPolicy(nextModel);
      slotPatchCounts.policy += 1;
    }

    lastModel = nextModel;
    patchCount += 1;
    scanFloorButtonsNow();
    return { patched: true, suppressed: Boolean(nextModel.policy?.suppress), diff };
  }

  function mount(parentEl) {
    const root = ensureRoot();
    if (parentEl && root.parentNode !== parentEl) {
      parentEl.appendChild(root);
    }
    return root;
  }

  function show() {
    const root = ensureRoot();
    visible = true;
    root.hidden = false;
    startFloorObserver();
    sync({ force: !lastModel });
  }

  function hide() {
    visible = false;
    if (rootEl) rootEl.hidden = true;
    stopFloorObserver();
    closeModal();
    removeAllFloorButtons();
    applySuppressionClass(false);
  }

  function destroy() {
    hide();
    metricNodes.clear();
    lastModel = null;
    if (rootEl) removeNode(rootEl);
    rootEl = null;
    locTextEl = null;
    clockTextEl = null;
    weatherPillEl = null;
    metricsWrapEl = null;
    castWrapEl = null;
    policyBtnEl = null;
  }

  return {
    mount,
    show,
    hide,
    sync,
    openFloorSnapshotModal,
    closeModal,
    hasOpenModal: () => Boolean(modalEl),
    scanFloorButtonsNow,
    getStats: () => ({
      patchCount,
      skippedCount,
      metricPatchCount,
      slotPatchCounts: { ...slotPatchCounts },
      mountedMetrics: metricNodes.size,
      mountedFloorButtons:
        typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'
          ? document.querySelectorAll(`.${FLOOR_BTN_CLASS}`).length
          : 0,
    }),
    destroy,
  };
}
