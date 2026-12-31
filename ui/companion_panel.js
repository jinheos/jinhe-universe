/**
 * 金河宇宙 OS · 不挡正文的轻量右侧伴侣栏（纯 DOM，零 innerHTML）
 *
 * 设计目标：
 * 1. 桌面端右侧 360px 贴边浮层（无全屏黑幕遮罩，边看 AI 回复边瞄状态/听风/手账）；
 * 2. 手机端（< 768px）底部半屏抽屉，随时一滑即收；
 * 3. 日常仅保留 3 个高频活标签：「此刻」「听风」「留痕」，右上角一键进「大中枢」；
 * 4. 收起态严格零动态渲染（守死关闭态 0 负载红线）。
 */

import { FLOOR_VAR_STATES, resolveEraArtifact } from '../core/v3_contracts.js';
import { renderWanxiangView } from './wanxiang_view.js';
import { renderTingfengView } from './tingfeng_view.js';
import { renderJournalView } from './journal_view.js';
import { renderUniversalApp } from './phone_universal_apps.js';
import { createAiActivityBar } from './ai_activity_bar.js';
import { bindFloatingDrag, bindFloatingResize, resetAllFloatingPositions } from './floating_drag.js';
import { closeDossierModal } from './dossier_modal.js';
import { closePrivateVisitModal } from './private_visit_modal.js';
import { closeRelationGraphModal } from './relation_graph_modal.js';
import { captureFocusTrigger, focusContainer, restoreFocus } from './modal_a11y.js';

const PREFS_KEY = 'jinhe-companion-prefs-v1';
const COMPANION_POS_KEY = 'jinhe-companion-panel-pos-v1';
const COMPANION_SIZE_KEY = 'jinhe-companion-panel-size-v1';
const COMPANION_SKINS = Object.freeze([
  { id: 'auto', label: '自动时代' },
  { id: 'ancient', label: '宣纸朱砂' },
  { id: 'flirtatious', label: '微醺绯夜' },
  { id: 'modern', label: '现代轻透' },
  { id: 'wasteland', label: '废土荧光' },
]);

function readCompanionPrefs() {
  try {
    const raw = globalThis.localStorage?.getItem?.(PREFS_KEY);
    if (!raw) return { skin: 'auto', fontScale: 100 };
    const parsed = JSON.parse(raw);
    const skin = COMPANION_SKINS.some((s) => s.id === parsed?.skin) ? parsed.skin : 'auto';
    const fs = Number(parsed?.fontScale);
    const fontScale = Number.isFinite(fs) ? Math.max(85, Math.min(125, Math.round(fs))) : 100;
    return { skin, fontScale };
  } catch {
    return { skin: 'auto', fontScale: 100 };
  }
}

function writeCompanionPrefs(prefs) {
  try {
    globalThis.localStorage?.setItem?.(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset' && v && typeof v === 'object') {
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

const COMPANION_TABS = Object.freeze([
  { id: 'now', label: '此刻' },
  { id: 'wind', label: '听风' },
  { id: 'journal', label: '留痕' },
]);

export function createCompanionPanel({
  api,
  getSession,
  onOpenHub,
  onEnterImmersive,
  onOpenTianjige,
  onOpenMediaForActor,
  onOpenMediaForMoment,
  onToggleFloorIllust,
  onHideSideBall,
  onLayerOpen,
  onToast,
} = {}) {
  let panelEl = null;
  let bodyEl = null;
  let titleEl = null;
  let subEl = null;
  let skinSelectEl = null;
  let scaleLabelEl = null;
  let aiBar = null;
  let unbindPanelDrag = null;
  let unbindPanelResize = null;
  let activeTab = 'now';
  let isOpen = false;
  let renderSeq = 0;
  let prefs = readCompanionPrefs();

  function applyVisualPrefs() {
    if (!panelEl) return;
    panelEl.dataset.skin = prefs.skin || 'auto';
    panelEl.style.setProperty('--jh-comp-scale', `${(prefs.fontScale / 100).toFixed(2)}`);
    if (scaleLabelEl) scaleLabelEl.textContent = `${prefs.fontScale}%`;
    if (skinSelectEl && skinSelectEl.value !== prefs.skin) skinSelectEl.value = prefs.skin;
  }

  function stepFontScale(delta) {
    prefs = {
      ...prefs,
      fontScale: Math.max(85, Math.min(125, prefs.fontScale + delta)),
    };
    writeCompanionPrefs(prefs);
    applyVisualPrefs();
  }

  function ensurePanel() {
    if (panelEl) return panelEl;

    titleEl = el('div', { className: 'jh-comp-title', text: '金河伴侣' });
    subEl = el('div', { className: 'jh-comp-sub', text: '随身状态 · 听风 · 手账' });

    const header = el('div', { className: 'jh-comp-head' }, [
      el('div', { className: 'jh-comp-brand' }, [titleEl, subEl]),
      el('div', { className: 'jh-comp-actions' }, [
        typeof onEnterImmersive === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '🎮 沉浸大厅',
              title: '进入金河宇宙 OS 6.0 全屏游戏大厅与沉浸小说舞台（随时可一键退回原生酒馆）',
              onClick: () => {
                closeDossierModal();
                closePrivateVisitModal();
                closeRelationGraphModal();
                close();
                onEnterImmersive('lobby');
              },
            })
          : null,
        typeof onOpenTianjige === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '天机阁',
              title: '打开三合派紫微斗数本地试算与档案盘面（未开不占资源）',
              onClick: () => {
                closeDossierModal();
                closePrivateVisitModal();
                closeRelationGraphModal();
                onOpenTianjige(null);
              },
            })
          : null,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '大中枢',
          title: '打开世界启动器、万世舆图、成就与全部设置',
          onClick: () => {
            closeDossierModal();
            closePrivateVisitModal();
            closeRelationGraphModal();
            close();
            if (typeof onOpenHub === 'function') onOpenHub('overview');
          },
        }),
        typeof onHideSideBall === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '隐藏球',
              title: '关闭桌面悬浮球（可在酒馆「魔法棒扩展菜单」里随时重新显示）',
              onClick: () => {
                onHideSideBall();
                close();
              },
            })
          : null,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '收起',
          onClick: () => close(),
        }),
      ]),
    ]);

    skinSelectEl = el(
      'select',
      {
        className: 'jh-comp-skin-select',
        'aria-label': '切换伴侣氛围皮肤',
        onChange: () => {
          prefs = { ...prefs, skin: skinSelectEl.value || 'auto' };
          writeCompanionPrefs(prefs);
          applyVisualPrefs();
        },
      },
      COMPANION_SKINS.map((s) => {
        const opt = el('option', { value: s.id, text: s.label });
        if (s.id === prefs.skin) opt.selected = true;
        return opt;
      }),
    );

    scaleLabelEl = el('span', { className: 'jh-comp-scale-val', text: `${prefs.fontScale}%` });
    const styleStrip = el('div', { className: 'jh-comp-style-strip' }, [
      el('span', { className: 'jh-comp-style-lbl', text: '氛围' }),
      skinSelectEl,
      el('div', { className: 'jh-comp-scale-group' }, [
        el('button', {
          type: 'button',
          className: 'jh-comp-scale-btn',
          text: 'A-',
          title: '缩小伴侣栏字号',
          onClick: () => stepFontScale(-10),
        }),
        scaleLabelEl,
        el('button', {
          type: 'button',
          className: 'jh-comp-scale-btn',
          text: 'A+',
          title: '放大伴侣栏字号',
          onClick: () => stepFontScale(10),
        }),
        el('button', {
          type: 'button',
          className: 'jh-comp-scale-btn',
          text: '↺',
          title: '一键复位所有浮窗与药丸到默认位置',
          onClick: () => {
            resetAllFloatingPositions();
            if (typeof onToast === 'function') onToast('已复位所有金河浮窗到默认顺手位置');
          },
        }),
      ]),
    ]);

    aiBar = createAiActivityBar();

    const tabsBar = el(
      'div',
      { className: 'jh-comp-tabs', role: 'tablist' },
      COMPANION_TABS.map((t) =>
        el('button', {
          type: 'button',
          className: 'jh-comp-tab',
          role: 'tab',
          dataset: { compTab: t.id },
          text: t.label,
          onClick: () => {
            activeTab = t.id;
            render();
          },
        }),
      ),
    );

    bodyEl = el('div', { className: 'jh-comp-body' });

    panelEl = el('aside', {
      id: 'jinhe-companion-panel',
      className: 'jh-companion',
      hidden: true,
      'aria-label': '金河随身伴侣',
    }, [header, styleStrip, aiBar.element, tabsBar, bodyEl]);

    applyVisualPrefs();
    document.body.appendChild(panelEl);
    header.title = '按住顶部可自由拖动位置，拖拽四边或四角可自由调整大小（双击边缘复位）';
    unbindPanelDrag = bindFloatingDrag(
      header,
      panelEl,
      COMPANION_POS_KEY,
      () => panelEl?.offsetWidth || 368,
      () => panelEl?.offsetHeight || 560,
      {
        onDragStart: () => panelEl?.classList.add('is-dragging'),
        onDragEnd: () => panelEl?.classList.remove('is-dragging'),
      },
    );
    unbindPanelResize = bindFloatingResize(panelEl, COMPANION_SIZE_KEY, {
      minWidth: 280,
      minHeight: 300,
      pad: 8,
      centered: false,
      posKey: COMPANION_POS_KEY,
    });
    return panelEl;
  }

  function handleNavigateFromInside(targetTab) {
    if (targetTab === 'wanxiang' || targetTab === 'now') {
      activeTab = 'now';
      render();
      return;
    }
    if (targetTab === 'tingfeng' || targetTab === 'wind') {
      activeTab = 'wind';
      render();
      return;
    }
    if (targetTab === 'journal') {
      activeTab = 'journal';
      render();
      return;
    }
    close();
    if (typeof onOpenHub === 'function') onOpenHub(targetTab);
  }

  async function render() {
    if (!isOpen) return;
    const panel = ensurePanel();
    const mySeq = ++renderSeq;
    const sess = typeof getSession === 'function' ? getSession() : {};
    const isThirdParty = !sess?.cardId && Boolean(sess?.cardName || sess?.avatar);
    const artifact = resolveEraArtifact(sess?.cardId, sess?.meta?.era);
    panel.dataset.artifact = artifact.id;

    if (titleEl) {
      titleEl.textContent = sess?.meta?.title
        ? `金河 · ${sess.meta.title}`
        : isThirdParty
          ? `${sess.cardName || '当前角色卡'} · 此刻`
          : '金河随身伴侣';
    }
    if (subEl) {
      subEl.textContent = isThirdParty
        ? [sess?.placeName || '', '实时状态 · 立绘 · 本档手记'].filter(Boolean).join(' · ')
        : sess?.placeName
          ? `${sess.placeName} · ${artifact.label}`
          : sess?.cardId
            ? artifact.label
            : '点击「大中枢」可挑金河卡带';
    }

    const allowed = id => !isThirdParty || (id !== 'wind' && (!sess.universalFeatures ||
      sess.universalFeatures.includes(id === 'journal' ? 'notes' : 'actors')));
    if (!allowed(activeTab)) activeTab = ['now','journal'].find(allowed) || '';
    panel.querySelectorAll('.jh-comp-tab').forEach((btn) => {
      const hideTab = !allowed(btn.dataset.compTab);
      btn.hidden = hideTab;
      const selected = btn.dataset.compTab === activeTab;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });

    const stage = el('div', { className: 'jh-comp-stage' });
    if (!activeTab) {
      stage.appendChild(el('p', {text:'这张卡未开启人物或手记。可在「本卡功能」中选择。'}));
    } else if (activeTab === 'now') {
      await renderWanxiangView(stage, {
        api,
        compact: true,
        getSession,
        onNavigate: handleNavigateFromInside,
        onOpenMediaForActor: (actor) => {
          closeDossierModal();
          closePrivateVisitModal();
          closeRelationGraphModal();
          close();
          if (typeof onOpenMediaForActor === 'function') onOpenMediaForActor(actor);
          else if (typeof onOpenHub === 'function') onOpenHub('media');
        },
        onToast,
      });
    } else if (activeTab === 'wind') {
      await renderTingfengView(stage, {
        api,
        compact: true,
        getSession,
        onRefresh: () => render(),
        onToast,
      });
    } else if (activeTab === 'journal') {
      if (isThirdParty) {
        const uRes = renderUniversalApp('u8_notes', { session: sess }, { api, rerender: () => render(), toast: onToast });
        if (uRes?.node) stage.appendChild(uRes.node);
      } else {
        await renderJournalView(stage, {
          api,
          compact: true,
          getSession,
          onNavigate: handleNavigateFromInside,
          onToggleFloorIllust,
          onOpenMediaForMoment: (moment) => {
            closeDossierModal();
            closePrivateVisitModal();
            closeRelationGraphModal();
            close();
            if (typeof onOpenMediaForMoment === 'function') onOpenMediaForMoment(moment);
            else if (typeof onOpenHub === 'function') onOpenHub('media');
          },
          onRefresh: () => render(),
          onToast,
        });
      }
    }

    if (mySeq !== renderSeq || !isOpen) return;
    const scrollTop = bodyEl.dataset.compPage === activeTab ? bodyEl.scrollTop : 0;
    bodyEl.dataset.compPage = activeTab;
    bodyEl.textContent = '';
    while (stage.firstChild) bodyEl.appendChild(stage.firstChild);
    bodyEl.scrollTop = scrollTop;
  }

  let lastFocusTrigger = null;

  function open(tabId = null) {
    if (tabId && COMPANION_TABS.some((t) => t.id === tabId)) {
      activeTab = tabId;
    }
    const panel = ensurePanel();
    if (!isOpen) lastFocusTrigger = captureFocusTrigger();
    isOpen = true;
    panel.hidden = false;
    // 恢复旧版拖动坐标时尺寸可能取自隐藏状态，显示后按真实高度再次限制。
    if (panel.style.top && panel.getBoundingClientRect) {
      const rect = panel.getBoundingClientRect();
      panel.style.top = Math.max(6, Math.min(rect.top, globalThis.innerHeight - rect.height - 6)) + 'px';
    }
    document.body?.classList?.add('jh-companion-open');
    if (typeof onLayerOpen === 'function') onLayerOpen();
    focusContainer(panel);
    applyVisualPrefs();
    render();
  }

  function close() {
    isOpen = false;
    if (panelEl) panelEl.hidden = true;
    document.body?.classList?.remove('jh-companion-open');
    const prev = lastFocusTrigger;
    lastFocusTrigger = null;
    restoreFocus(prev);
  }

  function toggle(tabId = null) {
    if (isOpen && (!tabId || tabId === activeTab)) close();
    else open(tabId || activeTab);
  }

  function refreshIfOpen() {
    if (isOpen) render();
  }

  function checkAlertState() {
    const sess = typeof getSession === 'function' ? getSession() : {};
    if (!sess?.cardId) return false;
    const diag = api?.mvuGuard?.diagnose?.({
      cardId: sess.cardId,
      messages: sess.messages || [],
    });
    if (diag?.data?.state === FLOOR_VAR_STATES.WARN) return true;
    const echoes = api?.tingfeng?.listEchoes?.()?.data || [];
    if (echoes.length > 0 && echoes[0]?.sourceFloorIndex === sess.currentFloor) return true;
    return false;
  }

  globalThis.window?.addEventListener?.('jinhe:universal-prefs-changed', refreshIfOpen);
  function destroy() {
    globalThis.window?.removeEventListener?.('jinhe:universal-prefs-changed', refreshIfOpen);
    close();
    if (typeof unbindPanelDrag === 'function') unbindPanelDrag();
    unbindPanelDrag = null;
    if (typeof unbindPanelResize === 'function') unbindPanelResize();
    unbindPanelResize = null;
    if (aiBar) {
      aiBar.destroy();
      aiBar = null;
    }
    if (panelEl && panelEl.parentNode) panelEl.parentNode.removeChild(panelEl);
    panelEl = null;
    bodyEl = null;
  }

  return {
    open,
    close,
    toggle,
    render,
    refreshIfOpen,
    sessionChanged() {
      renderSeq++;
      if (bodyEl) bodyEl.textContent = '';
      activeTab = 'now';
    },
    checkAlertState,
    isOpen: () => isOpen,
    destroy,
  };
}
