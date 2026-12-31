import { createComfyControls } from './comfy_controls.js';
/**
 * 金河宇宙 OS · 无人物双皮肤中枢抽屉 & 灵动行动胶囊
 *
 * 安全底线：100% 纯文本 DOM 构造（零 innerHTML 拼接外部文本，杜绝 XSS）。
 * 美学定调：宣纸墨韵（浅）/ 玄墨鎏金（深）双皮肤，主界面零人物插画，320px 窄屏友好。
 */

import { captureChatScope } from '../core/chat_scope.js';
import { ANCHOR_CLASSES, CARD_REGISTRY } from '../core/registry.js';
import { buildHistoricalDistortions } from '../core/transformer.js';
import { SCRIBE_PRESETS } from '../core/scribe_assistants.js';
import {
  ASPECT_RATIOS,
  MEDIA_CHANNELS,
  MEDIA_JOBS,
  NAI_DEFAULT_NEGATIVE_PROMPT,
  NAI_DEFAULT_QUALITY_PROMPT,
  NAI_MODELS,
  NAI_NOISE_SCHEDULES,
  NAI_SAMPLERS,
} from '../core/media_hub.js';
import { ACHIEVEMENT_CATEGORIES, renderScrollToPngBlob } from '../core/chronicle_scroll.js';
import { createAtlasView } from './atlas_view.js';
import { hints, normalizeActiveTabV3, PRIMARY_NAV_V3, resolvePrimaryForTab, resolveVisibleSubTabs } from './nav_v3.js';
import { renderWanxiangView } from './wanxiang_view.js';
import { renderTingfengView } from './tingfeng_view.js';
import { renderJournalView } from './journal_view.js';
import { renderBackupDoctorPanel } from './panels/backup_doctor_panel.js';
import { renderCharacterHubPanel, selectCharacterInHub } from './panels/character_hub_panel.js';
import { renderChronicleHubPanel } from './panels/chronicle_hub_panel.js';
import { renderAnnalsPanel, resetAnnalsPanelTransientState } from './panels/annals_panel.js';
import { captureFocusTrigger, enhanceImageEl, focusContainer, restoreFocus } from './modal_a11y.js';
import { bindFloatingDrag, bindFloatingResize } from './floating_drag.js';

const SAFE_MEDIA_DOWNLOAD_URL_RE = /^(?:https?:\/\/|\/|blob:|data:image\/(?:png|jpe?g|webp|gif);base64,)/i;

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') {
      node.value = v === null || v === undefined ? '' : String(v);
    } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'style' && v && typeof v === 'object') {
      Object.assign(node.style, v);
    } else if (k === 'attrs' && v && typeof v === 'object') {
      for (const [ak, av] of Object.entries(v)) {
        if (av !== null && av !== undefined && av !== false) {
          node.setAttribute(ak, av === true ? '' : String(av));
        }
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
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

const TABS = [
  { id: 'overview', label: '世界启动器' },
  { id: 'stones', label: '万世留痕' },
  { id: 'chronicle', label: '金河太史令' },
  { id: 'atlas', label: '万世舆图' },
  { id: 'workshop', label: '创意工坊' },
  { id: 'scroll', label: '万世列传' },
  { id: 'media', label: '立绘与场景' },
  { id: 'settings', label: '通用设置' },
  { id: 'doctor', label: '诊断医生' },
  { id: 'pawnshop', label: '本卡剧情', feature: 'pawnshop' },
];

export function createJinheDrawer({ api, getSession, onBindingChanged, onOpenCompanion, onEnterImmersive, onLayerOpen, onToggleFloorIllust, onToast }) {
  let rootOverlay = null;
  let bodyHost = null;
  let capsuleEl = null;
  let unbindDrawerResize = null;
  let activeTab = 'overview';
  let darkSkin = false;
  let scrollSkin = 'paper';
  let scrollPreviewUrl = null;
  let selectedDistortionHash = null;
  let pendingConflictCode = '';
  let renderSeq = 0;
  let pendingScrollTargetId = '';
  let openMediaAdvanced = false;
  let selectedScribePreset = 'siliconflow_free';
  const fetchedSlotModels = {};
  const slotTestResults = {};
  const fetchedMediaModels = {};
  let launcherFilter = 'all';
  let expandedChatsCardId = null;
  const MAX_PAST_CHATS_CACHE = 8;
  const pastChatsCache = new Map();
  function setPastChatsCacheEntry(cardId, entry) {
    if (pastChatsCache.has(cardId)) pastChatsCache.delete(cardId);
    pastChatsCache.set(cardId, entry);
    while (pastChatsCache.size > MAX_PAST_CHATS_CACHE) {
      const oldestKey = pastChatsCache.keys().next().value;
      if (oldestKey === undefined) break;
      pastChatsCache.delete(oldestKey);
    }
  }
  let overviewSubTab = 'launcher'; // 'launcher' | 'timelines' | 'universes'
  let timelineCardScope = 'current'; // 'current' | 'all'
  let timelineShowArchived = true;
  let editingTimelineScopeKey = null;
  let editingPastChatKey = null;
  let universeShowArchived = true;
  let showQuickUnivWizard = false;

  // v2.0.1 成就殿筛选状态
  let achStatusFilter = 'all'; // 'all' | 'unlocked' | 'locked'
  let achCategoryFilter = 'all';

  // v4.0.7 立绘与场景子视图：人物管理中心 vs 场景/遗物工坊与渠道配置
  let mediaSubView = 'characters'; // 'characters' | 'studio'
  // v2.0.1 角色立绘与场景工坊状态
  let studioMode = 'character'; // 'character' | 'scene' | 'relic'
  let studioSelectedSubjectId = '';
  let studioStyleId = '';
  let studioAspect = 'portrait';
  let studioTrack = 'auto';
  let studioChannel = 'openai';
  let studioPositive = '';
  let studioNegative = '';
  let studioExtraPrompt = '';
  let studioFromMoment = false;
  let studioPromptDirty = false;
  let studioPreviewUrl = '';
  let studioLastResult = null;
  let studioGenerating = false;
  let studioProgress = '';
  let studioGalleryFilter = '';
  let studioSubjectCacheKey = '';
  let studioSubjectData = null;

  function syncOverlayViewportHeight() {
    if (!rootOverlay || typeof window === 'undefined') return;
    const vh = Math.max(240, Math.round(window.visualViewport?.height || window.innerHeight || 640));
    rootOverlay.style.setProperty('--jh-vh', `${vh}px`);
    rootOverlay.style.height = `${vh}px`;
    rootOverlay.style.top = '0px';
  }

  function revokeScrollPreview() {
    if (scrollPreviewUrl) {
      URL.revokeObjectURL(scrollPreviewUrl);
      scrollPreviewUrl = null;
    }
  }
  const atlasView = createAtlasView({
    api,
    getSession,
    toast: (msg, kind) => {
      if (typeof onToast === 'function') onToast(msg, kind);
    },
  });

  function toast(msg, kind = 'info') {
    if (typeof onToast === 'function') onToast(msg, kind);
  }

  function ensureOverlay() {
    if (rootOverlay) return rootOverlay;
    rootOverlay = el('div', { id: 'jinhe-os-overlay', className: 'jh-overlay', hidden: true });
    rootOverlay.addEventListener('click', (e) => {
      if (e.target === rootOverlay) close();
    });

    const panel = el('div', { id: 'jinhe-os-panel', className: 'jh-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '金河宇宙 · 万世留痕' });
    let fullscreenBtn = null;
    const syncFullscreenBtn = (isFs) => {
      if (!fullscreenBtn) return;
      fullscreenBtn.textContent = isFs ? '还原尺寸' : '全屏';
      fullscreenBtn.title = isFs
        ? '退出全屏并恢复自定义/默认尺寸（也可拖拽任意边缘自由缩放）'
        : '切换全屏展开（也可拖拽四边或四角自由调整大小，双击边缘复位）';
    };

    fullscreenBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-ghost',
      text: '全屏',
      title: '切换全屏展开（也可拖拽四边或四角自由调整大小，双击边缘复位）',
      onClick: () => {
        const next = !panel.classList.contains('is-fullscreen');
        panel.classList.toggle('is-fullscreen', next);
        if (next) {
          panel.style.position = '';
          panel.style.left = '';
          panel.style.top = '';
          panel.style.right = '';
          panel.style.bottom = '';
        }
        syncFullscreenBtn(next);
      },
    });

    const header = el('div', { className: 'jh-header' }, [
      el('div', { className: 'jh-brand' }, [
        el('span', { className: 'jh-seal', text: '金河' }),
        el('div', {}, [
          el('div', { className: 'jh-title', text: '金河宇宙 · 万世留痕' }),
          el('div', { className: 'jh-subtitle', text: '世界舆图 · 历史收藏 · 跨世记忆' }),
        ]),
      ]),
      el('div', { className: 'jh-header-actions' }, [
        typeof onEnterImmersive === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-primary',
              text: '🎮 沉浸大厅',
              title: '进入金河宇宙 OS 6.0 全屏游戏大厅与沉浸小说舞台',
              onClick: () => {
                close();
                onEnterImmersive('lobby');
              },
            })
          : null,
        typeof onOpenCompanion === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-primary',
              text: '轻浮窗',
              title: '收起全屏大中枢，切回不挡正文的可拖拽随身伴侣栏',
              onClick: () => {
                close();
                onOpenCompanion('now');
              },
            })
          : null,
        fullscreenBtn,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-ghost',
          text: '宣纸 / 玄墨',
          onClick: () => {
            darkSkin = !darkSkin;
            panel.classList.toggle('jh-dark', darkSkin);
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-ghost',
          text: '关闭',
          onClick: () => close(),
        }),
      ]),
    ]);

    const primaryNav = el('div', { className: 'jh-primary-nav', role: 'navigation', 'aria-label': '金河主导航' });
    const subNav = el('div', { className: 'jh-tabs jh-subtabs', role: 'tablist' });
    bodyHost = el('div', { className: 'jh-body' });

    panel.appendChild(header);
    panel.appendChild(primaryNav);
    panel.appendChild(subNav);
    panel.appendChild(bodyHost);
    rootOverlay.appendChild(panel);
    document.body.appendChild(rootOverlay);
    header.title = '按住顶部标题栏可自由拖动窗口位置';
    bindFloatingDrag(
      header,
      panel,
      'jinhe-drawer-pos-v1',
      () => panel.offsetWidth || 880,
      () => panel.offsetHeight || 620,
      {
        detachToFixed: true,
        onDragStart: () => panel.classList.add('is-dragging'),
        onDragEnd: () => panel.classList.remove('is-dragging'),
      },
    );
    unbindDrawerResize = bindFloatingResize(panel, 'jinhe-drawer-size-v1', {
      minWidth: 380,
      minHeight: 360,
      pad: 12,
      centered: true,
      onResizeStart: () => syncFullscreenBtn(false),
      onResizeEnd: () => syncFullscreenBtn(panel.classList.contains('is-fullscreen')),
    });
    syncOverlayViewportHeight();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', syncOverlayViewportHeight);
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncOverlayViewportHeight);
      }
    }
    return rootOverlay;
  }

  function ensureCapsule() {
    if (capsuleEl) return capsuleEl;
    capsuleEl = el('div', { id: 'jinhe-os-capsule', className: 'jh-capsule', hidden: true });
    document.body.appendChild(capsuleEl);
    return capsuleEl;
  }

  let capsuleSeq = 0;
  async function refreshCapsule() {
    capsuleSeq += 1;
    // v3.1 起统一由右侧可拖拽「随身器物药丸」作为日常入口，不再在右上角常驻旧版「〔金河〕…」长条胶囊
    if (capsuleEl) {
      capsuleEl.hidden = true;
      capsuleEl.textContent = '';
    }
  }

  async function renderOverview(container) {
    const sess = getSession();
    const stones = await api.store.listStones();
    const histRes = await api.history.read({ cardId: sess.cardId, chatKey: sess.chatKey, branchKey: sess.branchKey });
    const behRes = await api.behavior.get({ cardId: sess.cardId, chatKey: sess.chatKey, branchKey: sess.branchKey });
    const binding = histRes.data?.binding;
    const stone = histRes.data?.stone;
    const effBeh = behRes.data?.effective;

    const currentCardBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '我正在玩的这一局' }),
      el('div', {
        className: 'jh-kv',
        text: `当前世界：${sess.meta ? `${sess.meta.title}` : '未识别为金河系列卡（仅本地收藏与世界启动器可用）'}`,
      }),
      sess.cardId
        ? el('div', {
            className: 'jh-kv',
            text: `分支与记忆：${sess.isForkedBranch ? `派生分支 ${sess.branchKey}` : `主线 ${sess.branchKey || 'b.main'}`} ｜ 记忆模式：${effBeh?.memoryModeLabel || '仅跨世历史（推荐）'}`,
          })
        : null,
      el('div', {
        className: 'jh-kv',
        text: `历史绑定：${
          binding?.originalWorld
            ? '原初金河（不继承外来历史）'
            : stone
              ? `${stone.clan}氏 · ${stone.peakRank} · ${stone.timelineId}/${stone.branchId} v${stone.revision}（叙事注入：${binding.injectEnabled ? '已开启' : '仅本地查看'}）`
              : '尚未绑定历史（默认静默，0 Token 注入）'
        }`,
      }),
    ]);

    if (sess.cardId) {
      currentCardBox.appendChild(
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '进入此刻状态栏',
            onClick: () => { activeTab = 'wanxiang'; render(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '世间听风',
            onClick: () => { activeTab = 'tingfeng'; render(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '随身手账',
            onClick: () => { activeTab = 'journal'; render(); },
          }),
        ]),
      );
    }

    if (sess.cardId && binding) {
      currentCardBox.appendChild(
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: binding.injectEnabled ? '关闭叙事注入（退回纯本地）' : '允许本局按需注入（≤240字）',
            onClick: async () => {
              await api.bind({
                ...binding,
                injectEnabled: !binding.injectEnabled,
              });
              if (onBindingChanged) await onBindingChanged();
              toast(binding.injectEnabled ? '已关闭本局叙事注入' : '已开启本局按需史料注入');
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-warn',
            text: '忘碑（解除绑定）',
            onClick: async () => {
              await api.unbind({ cardId: sess.cardId, chatKey: sess.chatKey, branchKey: sess.branchKey });
              if (onBindingChanged) await onBindingChanged();
              toast('已解除当前聊天的历史绑定');
              render();
            },
          }),
        ]),
      );
    }

    container.appendChild(currentCardBox);

    // v1.4 子视图切换条（保持 9 个公共页签不膨胀，320px 窄屏友好）
    const subNav = el('div', { className: 'jh-subnav' }, [
      el('button', {
        type: 'button',
        className: `jh-chip-btn${overviewSubTab === 'launcher' ? ' is-active' : ''}`,
        text: '卡带启动器',
        onClick: () => {
          overviewSubTab = 'launcher';
          render();
        },
      }),
      el('button', {
        type: 'button',
        className: `jh-chip-btn${overviewSubTab === 'timelines' ? ' is-active' : ''}`,
        text: '平行时空树',
        onClick: () => {
          overviewSubTab = 'timelines';
          render();
        },
      }),
      el('button', {
        type: 'button',
        className: `jh-chip-btn${overviewSubTab === 'universes' ? ' is-active' : ''}`,
        text: '跨卡宇宙',
        onClick: () => {
          overviewSubTab = 'universes';
          render();
        },
      }),
    ]);
    container.appendChild(subNav);
    container.appendChild(el('div',{className:'jh-guide-note',text:hints[overviewSubTab]}));

    if (overviewSubTab === 'timelines') {
      await renderTimelineTreeView(container, sess);
      return;
    }
    if (overviewSubTab === 'universes') {
      await renderUniversesView(container, sess, stones);
      return;
    }

    // v1.3 世界启动器（World Launcher）
    const snapRes = api.launcher?.listCards
      ? api.launcher.listCards({ currentCardId: sess.cardId, currentChatId: sess.rawChatId })
      : { ok: false, data: null };
    const snap = snapRes?.data || {
      inSillyTavern: false,
      inGroupChat: false,
      installedCount: 0,
      activeReleaseCount: Object.values(CARD_REGISTRY).filter((c) => !c.planned).length,
      plannedCount: Object.values(CARD_REGISTRY).filter((c) => c.planned).length,
      entries: Object.values(CARD_REGISTRY).map((c) => ({
        cardId: c.cardId,
        title: c.title,
        era: c.era,
        eraLabel: c.era,
        axis: c.axis,
        axisLabel: c.axis,
        planned: Boolean(c.planned),
        installed: false,
        isActive: sess.cardId === c.cardId,
        status: c.planned ? 'planned' : 'uninstalled',
        characterName: null,
        lastChatId: '',
        matchedCount: 0,
      })),
    };

    const loadPastChatsFor = async (cardId, force = false) => {
      if (!force && pastChatsCache.has(cardId) && !pastChatsCache.get(cardId)?.loading) {
        render();
        return;
      }
      const pending = { loading: true, error: null, chats: [] };
      setPastChatsCacheEntry(cardId, pending);
      render();
      const res = await api.launcher.listPastChats({ cardId }).catch(() => ({ ok: false }));
      if (pastChatsCache.get(cardId) !== pending) return;
      if (!res.ok) {
        setPastChatsCacheEntry(cardId, { loading: false, error: res.error?.message || '读取历史存档失败', chats: [] });
      } else {
        setPastChatsCacheEntry(cardId, { loading: false, error: null, avatar: res.data?.avatar, chats: res.data?.chats || [] });
      }
      render();
    };

    const filterDefs = [
      { id: 'all', label: `全部 (${snap.entries.length})` },
      { id: 'installed', label: `已安装 (${snap.installedCount})` },
      { id: 'uninstalled', label: `未安装 (${snap.entries.filter((e) => e.status === 'uninstalled').length})` },
      { id: 'planned', label: `筹备中 (${snap.plannedCount})` },
    ];

    const filteredEntries = snap.entries.filter((e) => {
      if (launcherFilter === 'installed') return e.installed;
      if (launcherFilter === 'uninstalled') return e.status === 'uninstalled';
      if (launcherFilter === 'planned') return e.planned && !e.installed;
      return true;
    });

    const statusBadgeText = {
      active: '当前会话',
      installed: '已安装',
      uninstalled: '未安装',
      planned: '筹备中',
    };

    const launcherBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-launcher-head' }, [
        el('div', {
          className: 'jh-card-title',
          text: `金河世界启动器（已装 ${snap.installedCount} / ${snap.activeReleaseCount} 现役卡 · 石碑 ${stones.length} 枚）`,
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-ghost',
          text: '刷新卡库',
          onClick: () => {
            pastChatsCache.clear();
            render();
            toast('已刷新酒馆角色卡列表');
          },
        }),
      ]),
      el(
        'div',
        { className: 'jh-launcher-filters' },
        filterDefs.map((f) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${launcherFilter === f.id ? ' is-active' : ''}`,
            text: f.label,
            onClick: () => {
              launcherFilter = f.id;
              render();
            },
          }),
        ),
      ),
      !snap.inSillyTavern
        ? el('div', {
            className: 'jh-muted',
            text: '当前未在 SillyTavern 宿主环境中，仅展示金河世界树卡带目录。',
          })
        : null,
      snap.inGroupChat
        ? el('div', {
            className: 'jh-muted',
            text: '当前处于群聊（金河默认静默）；点击下方已安装角色卡可直接切入对应单人聊天。',
          })
        : null,
    ]);

    // v2.0.1 卡带辅助元数据：绑定石碑、所属宇宙、历史档自定义别名
    const [allBindings, allSettings, univListRes] = await Promise.all([
      api.store.listBindings(),
      api.store.getSettings(),
      api.multiverse?.listUniverses ? api.multiverse.listUniverses({ includeArchived: false }) : Promise.resolve({ ok: true, data: [] }),
    ]);
    const stoneMap = new Map((stones || []).map((rec) => [rec.sha256, rec]));
    const activeUniverses = univListRes?.ok && Array.isArray(univListRes.data) ? univListRes.data : [];
    const timelineNodeList = Object.values(allSettings?.timelineNodes || {});

    const describeCardStone = (cardId) => {
      const matched = (allBindings || []).filter((b) => b.cardId === cardId);
      if (!matched.length) return '未认碑';
      const latest = [...matched].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
      if (latest.originalWorld) return '原初金河';
      const rec = latest.stoneSha256 ? stoneMap.get(latest.stoneSha256) : null;
      return rec ? `${rec.stone.clan}氏 v${rec.stone.revision}` : '已锁碑';
    };

    const describeCardUniverses = (cardId) => {
      const names = activeUniverses
        .filter((u) => (u.chain || []).some((m) => m.cardId === cardId))
        .map((u) => u.name);
      return names.length ? names.join('、') : '未编入宇宙';
    };

    const findAliasForPastChat = (cardId, chatId) => {
      const found = timelineNodeList.find(
        (n) => n.cardId === cardId && (n.rawChatId === chatId || n.chatKey === chatId) && n.label,
      );
      return found?.label || '';
    };

    if (!filteredEntries.length) {
      launcherBox.appendChild(el('div', { className: 'jh-muted', text: '当前筛选条件下暂无角色卡。' }));
    } else {
      const grid = el('div', { className: 'jh-launcher-grid' });
      for (const c of filteredEntries) {
        const cardEl = el('div', {
          className: `jh-launcher-card is-${c.status}`,
        });

        cardEl.appendChild(
          el('div', { className: 'jh-launcher-card-top' }, [
            el('div', { className: 'jh-launcher-title', text: c.title }),
            el('span', {
              className: `jh-status-badge is-${c.status}`,
              text: statusBadgeText[c.status] || c.status,
            }),
          ]),
        );

        const metaParts = [`${c.eraLabel} · ${c.axisLabel}`];
        if (c.installed && c.characterName && c.characterName !== c.title) {
          metaParts.push(`酒馆卡名：${c.characterName}`);
        }
        if (c.matchedCount > 1) {
          metaParts.push(`检测到 ${c.matchedCount} 份同卡`);
        }
        cardEl.appendChild(
          el('div', {
            className: 'jh-launcher-meta',
            title: `卡片标识：${c.cardId}`,
            text: metaParts.join(' ｜ '),
          }),
        );

        if (c.installed) {
          const lastAlias = c.lastChatId ? findAliasForPastChat(c.cardId, c.lastChatId) : '';
          const lastTimeText = c.lastChatTimeLabel || (c.lastChatId ? '已记录' : '尚无记录');
          const stoneText = describeCardStone(c.cardId);
          const univText = describeCardUniverses(c.cardId);
          cardEl.appendChild(
            el('div', {
              className: 'jh-launcher-last',
              text: `上次游玩：${lastTimeText}${lastAlias ? `（${lastAlias}）` : ''} ｜ 石碑：${stoneText} ｜ 宇宙：${univText}`,
            }),
          );

          const isExpanded = expandedChatsCardId === c.cardId;
          cardEl.appendChild(
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: `jh-btn${c.isActive ? '' : ' jh-btn-primary'}`,
                text: c.isActive ? '继续上次（当前）' : '继续上次',
                onClick: async () => {
                  if (c.isActive && !snap.inGroupChat) {
                    close();
                    return;
                  }
                  const res = await api.launcher.enterCard({ cardId: c.cardId });
                  if (!res.ok) {
                    toast(res.error?.message || '切换角色卡失败', 'error');
                    return;
                  }
                  toast(`已进入「${c.title}」`);
                  close();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn',
                text: '开启新档',
                onClick: async () => {
                  const res = await api.launcher.startNewChat({ cardId: c.cardId });
                  if (!res.ok) {
                    toast(res.error?.message || '开启新档失败', 'error');
                    return;
                  }
                  pastChatsCache.delete(c.cardId);
                  if (onBindingChanged) await onBindingChanged();
                  toast(`已为「${c.title}」开启新档（旧存档已安全保留）`);
                  close();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-ghost',
                text: isExpanded ? '收起历史档' : '挑历史档',
                onClick: async () => {
                  if (isExpanded) {
                    expandedChatsCardId = null;
                    render();
                    return;
                  }
                  expandedChatsCardId = c.cardId;
                  await loadPastChatsFor(c.cardId, false);
                },
              }),
            ]),
          );

          if (isExpanded) {
            const cache = pastChatsCache.get(c.cardId) || { loading: false, error: null, chats: [] };
            const chatsPanel = el('div', { className: 'jh-launcher-chats' }, [
              el('div', { className: 'jh-launcher-chats-head' }, [
                el('span', { className: 'jh-muted', text: `历史存档 · 删除当前档前请先切换` }),
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-ghost jh-btn-xs',
                  text: '刷新列表',
                  onClick: () => loadPastChatsFor(c.cardId, true),
                }),
              ]),
            ]);

            if (cache.loading) {
              chatsPanel.appendChild(el('div', { className: 'jh-muted', text: '正在读取该卡的历史存档…' }));
            } else if (cache.error) {
              chatsPanel.appendChild(el('div', { className: 'jh-muted', text: `读取失败：${cache.error}` }));
            } else if (!cache.chats.length) {
              chatsPanel.appendChild(el('div', { className: 'jh-muted', text: '暂未读取到历史聊天记录。' }));
            } else {
              for (const chat of cache.chats) {
                const subParts = [];
                if (chat.messageCount !== null) subParts.push(`${chat.messageCount} 楼`);
                if (chat.lastMessageLabel) subParts.push(chat.lastMessageLabel);
                const customAlias = findAliasForPastChat(c.cardId, chat.chatId);
                const rowEditKey = `${c.cardId}::${chat.chatId}`;
                const isEditingAlias = editingPastChatKey === rowEditKey;

                const rowWrap = el('div', { className: `jh-launcher-chat-row${chat.isCurrent ? ' is-current' : ''}` }, [
                  el('div', { className: 'jh-launcher-chat-info' }, [
                    el('div', {
                      className: 'jh-launcher-chat-name',
                      title: `原存档名：${chat.chatId}`,
                      text: `${customAlias || chat.chatId}${chat.isCurrent ? '（当前）' : ''}`,
                    }),
                    subParts.length
                      ? el('div', { className: 'jh-muted', text: subParts.join(' · ') })
                      : null,
                    chat.preview
                      ? el('div', { className: 'jh-launcher-chat-preview', text: chat.preview })
                      : null,
                  ]),
                  el('div', { className: 'jh-row-actions' }, [
                    el('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-ghost',
                      text: isEditingAlias ? '取消' : '改别名',
                      onClick: () => {
                        editingPastChatKey = isEditingAlias ? null : rowEditKey;
                        render();
                      },
                    }),
                    !chat.isCurrent && cache.avatar && api.launcher.deleteChat ? el('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-chat-delete',
                      text: '删除存档',
                      onClick: async (event) => {
                        const button = event.currentTarget;
                        if (button.disabled || pastChatsCache.get(c.cardId) !== cache) return;
                        button.disabled = true;
                        try {
                          const res = await api.launcher.deleteChat({
                            cardId: c.cardId, chatId: chat.chatId, avatar: cache.avatar, alias: customAlias,
                            messageCount: chat.messageCount, sortTs: chat.sortTs,
                          });
                          if (res.error?.code === 'CANCELLED') return;
                          if (!res.ok) toast(res.error?.message || '删除存档失败', 'error');
                          else toast('已删除存档「' + (customAlias || chat.chatId) + '」');
                          if (editingPastChatKey === rowEditKey) editingPastChatKey = null;
                          if (res.ok && pastChatsCache.get(c.cardId) === cache) {
                            setPastChatsCacheEntry(c.cardId, { loading: false, error: null, avatar: cache.avatar, chats: res.data.chats });
                            render();
                          } else if (pastChatsCache.has(c.cardId)) {
                            await loadPastChatsFor(c.cardId, true);
                          }
                        } catch {
                          toast('无法确认删除结果，请刷新列表核对', 'error');
                        } finally {
                          button.disabled = false;
                        }
                      },
                    }) : null,
                    el('button', {
                      type: 'button',
                      className: `jh-btn jh-btn-xs${chat.isCurrent ? '' : ' jh-btn-primary'}`,
                      text: chat.isCurrent ? '当前档' : '进入',
                      disabled: chat.isCurrent,
                      onClick: async () => {
                        const res = await api.launcher.openChat({ cardId: c.cardId, chatId: chat.chatId });
                        if (!res.ok) {
                          toast(res.error?.message || '切换历史存档失败', 'error');
                          return;
                        }
                        await api.scroll?.recordMetric?.('pastChatOpened', true);
                        toast(`已切换至「${c.title}」存档：${customAlias || chat.chatId}`);
                        close();
                      },
                    }),
                  ]),
                ]);
                chatsPanel.appendChild(rowWrap);

                if (isEditingAlias) {
                  const aliasInput = el('input', {
                    type: 'text',
                    className: 'jh-input',
                    value: customAlias,
                    placeholder: '输入好记的存档别名（如：陈氏建桥线 / 夜市首富线）',
                  });
                  chatsPanel.appendChild(
                    el('div', { className: 'jh-inline-form' }, [
                      aliasInput,
                      el('button', {
                        type: 'button',
                        className: 'jh-btn jh-btn-xs jh-btn-primary',
                        text: '保存别名',
                        onClick: async () => {
                          const existingNode = timelineNodeList.find(
                            (n) => n.cardId === c.cardId && (n.rawChatId === chat.chatId || n.chatKey === chat.chatId),
                          );
                          const targetChatKey = existingNode?.chatKey || (chat.isCurrent && sess.chatKey ? sess.chatKey : chat.chatId);
                          const targetBranchKey = existingNode?.branchKey || (chat.isCurrent && sess.branchKey ? sess.branchKey : 'b.main');
                          const r = await api.multiverse.updateNode({
                            cardId: c.cardId,
                            chatKey: targetChatKey,
                            branchKey: targetBranchKey,
                            rawChatId: chat.chatId,
                            label: aliasInput.value.trim(),
                          });
                          if (r.ok) {
                            editingPastChatKey = null;
                            toast('历史存档别名已保存');
                            render();
                          } else {
                            toast(r.error?.message || '保存别名失败', 'error');
                          }
                        },
                      }),
                    ]),
                  );
                }
              }
            }
            cardEl.appendChild(chatsPanel);
          }
        } else if (c.planned) {
          cardEl.appendChild(
            el('div', { className: 'jh-muted', text: '企划筹备中，已预留金河世界树坐标。' }),
          );
        } else {
          cardEl.appendChild(
            el('div', {
              className: 'jh-muted',
              text: '酒馆尚未导入此卡；导入对应角色卡 PNG 后即可在此一键进入与切换存档。',
            }),
          );
        }

        grid.appendChild(cardEl);
      }
      launcherBox.appendChild(grid);
    }

    container.appendChild(launcherBox);
  }

  function buildMultiversePlainGuide() {
    return el('details', { className: 'jh-guide-box' }, [
      el('summary', { className: 'jh-guide-summary', text: '📖 3 步大白话图解：怎么玩转平行时空与跨卡宇宙？（点此展开/收起）' }),
      el('div', { className: 'jh-guide-steps' }, [
        el('div', {
          className: 'jh-guide-step',
          text: '① 建分支自动长树不串档：在酒馆点“创建分支”或“检查点”后，金河会自动把旧线和新线分开记，互相绝不覆盖石碑。',
        }),
        el('div', {
          className: 'jh-guide-step',
          text: '② 起别名与封存管理：给每条线起个好记的名字（比如“夜市首富线”），暂时不玩的旧线可以点“封存”藏起来，原聊天一点不动。',
        }),
        el('div', {
          className: 'jh-guide-step',
          text: '③ 一键组跨卡宇宙联动：把古代、现代、废土的不同存档编进同一个宇宙，就能在万世舆图叠看多世足迹、给未绑碑成员同步认碑。',
        }),
      ]),
    ]);
  }

  function buildQuickUniverseWizard(sess, stones, universes) {
    if (!sess.cardId || !sess.chatKey) return null;
    const cardLabel = sess.meta?.title || sess.cardId;
    const wrap = el('div', { className: 'jh-card jh-quick-wizard' }, [
      el('div', { className: 'jh-launcher-head' }, [
        el('div', { className: 'jh-card-title', text: '✨ 快捷向导：一键把当前存档加入或新建宇宙' }),
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${showQuickUnivWizard ? '' : ' jh-btn-primary'}`,
          text: showQuickUnivWizard ? '收起向导' : '一键加入/新建宇宙',
          onClick: () => {
            showQuickUnivWizard = !showQuickUnivWizard;
            render();
          },
        }),
      ]),
      el('div', {
        className: 'jh-muted',
        text: `当前存档：${cardLabel}（只需点一下，即可把本局串联进跨卡宇宙，无需手动填复杂表格）`,
      }),
    ]);

    if (!showQuickUnivWizard) return wrap;

    const activeUnivs = (universes || []).filter((u) => !u.archived);
    if (activeUnivs.length > 0) {
      const joinSelect = el('select', { className: 'jh-select', 'aria-label': '选择要加入的宇宙' }, [
        ...activeUnivs.map((u) => el('option', { value: u.id, text: `${u.name}（已有 ${u.memberCount} 张卡）` })),
      ]);
      wrap.appendChild(
        el('div', { className: 'jh-inline-form' }, [
          joinSelect,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '加入所选宇宙',
            onClick: async () => {
              const res = await api.multiverse.bindMember({
                universeId: joinSelect.value,
                cardId: sess.cardId,
                chatKey: sess.chatKey,
                branchKey: sess.branchKey,
                rawChatId: sess.rawChatId,
              });
              if (!res.ok) {
                toast(res.error?.message || '加入失败', 'error');
                return;
              }
              showQuickUnivWizard = false;
              toast(`已将「${cardLabel}」当前存档编入所选宇宙`);
              render();
            },
          }),
        ]),
      );
    }

    const quickNameIn = el('input', {
      type: 'text',
      className: 'jh-input',
      value: `我的金河宇宙 #${activeUnivs.length + 1}`,
      placeholder: '输入新宇宙名字（如：林氏三世长歌）',
    });
    wrap.appendChild(
      el('div', { className: 'jh-inline-form' }, [
        quickNameIn,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '新建宇宙并立即编入当前存档',
          onClick: async () => {
            const hist = await api.history.read({ cardId: sess.cardId, chatKey: sess.chatKey, branchKey: sess.branchKey });
            const primaryStoneSha256 = hist?.data?.binding?.stoneSha256 || stones?.[0]?.sha256 || null;
            const created = await api.multiverse.createUniverse({
              name: quickNameIn.value.trim() || `我的金河宇宙 #${activeUnivs.length + 1}`,
              note: `由「${cardLabel}」一键创建`,
              primaryStoneSha256,
            });
            if (!created.ok) {
              toast(created.error?.message || '创建宇宙失败', 'error');
              return;
            }
            await api.multiverse.bindMember({
              universeId: created.data.id,
              cardId: sess.cardId,
              chatKey: sess.chatKey,
              branchKey: sess.branchKey,
              rawChatId: sess.rawChatId,
            });
            showQuickUnivWizard = false;
            overviewSubTab = 'universes';
            toast(`已新建「${created.data.name}」并编入当前存档`);
            render();
          },
        }),
      ]),
    );

    return wrap;
  }

  async function renderTimelineTreeView(container, sess) {
    const filterCardId = timelineCardScope === 'current' && sess.cardId ? sess.cardId : null;
    const [treeRes, stones, univRes] = await Promise.all([
      api.multiverse.getTree({
        cardId: filterCardId,
        includeArchived: timelineShowArchived,
      }),
      api.store.listStones(),
      api.multiverse.listUniverses({ includeArchived: false }),
    ]);
    const tree = treeRes.data || { totalNodes: 0, archivedCount: 0, roots: [] };

    container.appendChild(buildMultiversePlainGuide());
    const quickWizard = buildQuickUniverseWizard(sess, stones, univRes?.data || []);
    if (quickWizard) container.appendChild(quickWizard);

    const headBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-launcher-head' }, [
        el('div', {
          className: 'jh-card-title',
          text: `平行时空树（共 ${tree.totalNodes} 条故事线 · 已封存 ${tree.archivedCount}）`,
        }),
        el('div', { className: 'jh-launcher-filters' }, [
          sess.cardId
            ? el('button', {
                type: 'button',
                className: `jh-chip-btn${timelineCardScope === 'current' ? ' is-active' : ''}`,
                text: '仅当前卡',
                onClick: () => {
                  timelineCardScope = 'current';
                  render();
                },
              })
            : null,
          el('button', {
            type: 'button',
            className: `jh-chip-btn${timelineCardScope === 'all' || !sess.cardId ? ' is-active' : ''}`,
            text: '全部金河卡',
            onClick: () => {
              timelineCardScope = 'all';
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: `jh-chip-btn${timelineShowArchived ? ' is-active' : ''}`,
            text: timelineShowArchived ? '含已封存' : '隐藏已封存',
            onClick: () => {
              timelineShowArchived = !timelineShowArchived;
              render();
            },
          }),
        ]),
      ]),
      el('div', {
        className: 'jh-muted',
        text: '每条分支独立隔离，起别名或封存绝不改动任何存档已锁定的石碑版本。',
      }),
    ]);

    if (!tree.roots.length) {
      headBox.appendChild(
        el('div', {
          className: 'jh-muted',
          text: '暂无故事线记录；进入任意金河角色卡单聊或创建分支/检查点后将自动登记。',
        }),
      );
      container.appendChild(headBox);
      return;
    }

    const renderNodeItem = (node, depth = 0) => {
      const techTooltip = `内部标识：${node.branchKey}${node.parentBranchKey ? `（源自 ${node.parentBranchKey}）` : '（主线）'}`;
      const wrap = el('div', {
        className: `jh-tree-node${depth > 0 ? ' is-child' : ''}${node.isCurrent ? ' is-current' : ''}${node.archived ? ' is-archived' : ''}`,
        style: `margin-left: ${Math.min(depth, 4) * 16}px`,
        title: techTooltip,
      });

      const badges = [];
      if (node.isCurrent) badges.push(el('span', { className: 'jh-status-badge is-active', text: '正在玩' }));
      if (node.parentBranchKey) badges.push(el('span', { className: 'jh-status-badge is-installed', text: '派生分支' }));
      else badges.push(el('span', { className: 'jh-status-badge', text: '主线' }));
      if (node.archived) badges.push(el('span', { className: 'jh-status-badge', text: '已封存' }));

      wrap.appendChild(
        el('div', { className: 'jh-launcher-card-top' }, [
          el('div', {
            className: 'jh-tree-title',
            text: `${depth > 0 ? '└─ ' : ''}${node.displayLabel}`,
          }),
          el('div', { className: 'jh-tree-badges' }, badges),
        ]),
      );

      const lockText = node.bindingSummary ? `绑定石碑：${node.bindingSummary.label}` : '尚未认碑';
      wrap.appendChild(
        el('div', {
          className: 'jh-launcher-meta',
          title: techTooltip,
          text: `角色卡：${node.cardTitle} ｜ ${lockText} ｜ 已探地标 ${node.exploredCount} 处`,
        }),
      );

      if (node.note) {
        wrap.appendChild(el('div', { className: 'jh-tree-note', text: `备注：${node.note}` }));
      }

      const isEditing = editingTimelineScopeKey === node.scopeKey;
      wrap.appendChild(
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: isEditing ? '收起编辑' : '命名 / 备注',
            onClick: () => {
              editingTimelineScopeKey = isEditing ? null : node.scopeKey;
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: node.archived ? '取消封存' : '封存',
            onClick: async () => {
              const res = await api.multiverse.updateNode({
                cardId: node.cardId,
                chatKey: node.chatKey,
                branchKey: node.branchKey,
                archived: !node.archived,
              });
              if (res.ok) {
                toast(node.archived ? '已取消封存该时空节点' : '已封存该时空节点（原聊天不受影响）');
                render();
              }
            },
          }),
          node.rawChatId && !node.isCurrent
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '进入此存档',
                onClick: async () => {
                  const res = await api.launcher.openChat({ cardId: node.cardId, chatId: node.rawChatId });
                  if (!res.ok) {
                    toast(res.error?.message || '切换存档失败', 'error');
                    return;
                  }
                  toast(`已切换至「${node.displayLabel}」`);
                  close();
                },
              })
            : null,
        ]),
      );

      if (isEditing) {
        const labelInput = el('input', {
          type: 'text',
          className: 'jh-input',
          value: node.label || '',
          placeholder: '给此存档起个名字（如：林氏北伐线 / 夜市创业线）',
        });
        const noteInput = el('input', {
          type: 'text',
          className: 'jh-input',
          value: node.note || '',
          placeholder: '可选备注（如：关键抉择、结局走向）',
        });
        wrap.appendChild(
          el('div', { className: 'jh-tree-edit' }, [
            labelInput,
            noteInput,
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '保存命名与备注',
                onClick: async () => {
                  const res = await api.multiverse.updateNode({
                    cardId: node.cardId,
                    chatKey: node.chatKey,
                    branchKey: node.branchKey,
                    label: labelInput.value,
                    note: noteInput.value,
                  });
                  if (res.ok) {
                    editingTimelineScopeKey = null;
                    toast('时空节点信息已更新');
                    render();
                  }
                },
              }),
            ]),
          ]),
        );
      }

      const frag = el('div', { className: 'jh-tree-branch' }, [wrap]);
      for (const child of node.children || []) {
        frag.appendChild(renderNodeItem(child, depth + 1));
      }
      return frag;
    };

    const listWrap = el('div', { className: 'jh-tree-list' });
    for (const root of tree.roots) {
      listWrap.appendChild(renderNodeItem(root, 0));
    }
    headBox.appendChild(listWrap);
    container.appendChild(headBox);
  }

  async function renderUniversesView(container, sess, stones) {
    const univRes = await api.multiverse.listUniverses({ includeArchived: universeShowArchived });
    const universes = univRes.data || [];

    container.appendChild(buildMultiversePlainGuide());
    const quickWizard = buildQuickUniverseWizard(sess, stones, universes);
    if (quickWizard) container.appendChild(quickWizard);

    // 新建宇宙表单
    const nameInput = el('input', {
      type: 'text',
      className: 'jh-input',
      placeholder: '新宇宙名称（如：宇宙 A · 林氏长歌）',
    });
    const noteInput = el('input', {
      type: 'text',
      className: 'jh-input',
      placeholder: '可选简介（如：古代建桥 → 夜市旧址 → 废土出土）',
    });
    const stoneSelect = el('select', { className: 'jh-select', 'aria-label': '宇宙锚定石碑' }, [
      el('option', { value: '', text: '暂不指定锚定石碑（可稍后绑定）' }),
      ...(stones || []).map((rec) =>
        el('option', {
          value: rec.sha256,
          text: `${rec.stone.clan}氏 v${rec.stone.revision} · ${rec.stone.timelineId}/${rec.stone.branchId} [${rec.shortHash}]`,
        }),
      ),
    ]);

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-launcher-head' }, [
          el('div', { className: 'jh-card-title', text: '新建跨卡宇宙（串联多时代存档）' }),
          el('button', {
            type: 'button',
            className: `jh-chip-btn${universeShowArchived ? ' is-active' : ''}`,
            text: universeShowArchived ? '含已封存宇宙' : '隐藏已封存',
            onClick: () => {
              universeShowArchived = !universeShowArchived;
              render();
            },
          }),
        ]),
        nameInput,
        noteInput,
        stoneSelect,
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '创建跨卡宇宙',
            onClick: async () => {
              const res = await api.multiverse.createUniverse({
                name: nameInput.value,
                note: noteInput.value,
                primaryStoneSha256: stoneSelect.value || null,
              });
              if (!res.ok) {
                toast(res.error?.message || '创建失败', 'error');
                return;
              }
              toast(`已创建跨卡宇宙「${res.data.name}」`);
              render();
            },
          }),
        ]),
      ]),
    );

    if (!universes.length) {
      container.appendChild(
        el('div', { className: 'jh-card' }, [
          el('div', {
            className: 'jh-muted',
            text: '尚未创建跨卡宇宙。创建后可将不同金河角色卡的指定存档编入同一宇宙，联动石碑传承与跨时代地图留痕。',
          }),
        ]),
      );
      return;
    }

    for (const u of universes) {
      const card = el('div', { className: `jh-card${u.archived ? ' is-archived' : ''}` }, [
        el('div', { className: 'jh-launcher-card-top' }, [
          el('div', { className: 'jh-card-title', text: u.name }),
          el('div', { className: 'jh-tree-badges' }, [
            el('span', { className: 'jh-status-badge is-installed', text: `${u.memberCount} 张卡` }),
            el('span', { className: 'jh-status-badge', text: `留痕地标 ${u.totalExploredNodes}` }),
            u.archived ? el('span', { className: 'jh-status-badge', text: '已封存' }) : null,
          ]),
        ]),
        u.note ? el('div', { className: 'jh-muted', text: u.note }) : null,
        el('div', {
          className: 'jh-kv',
          text: `锚定石碑：${u.primaryStoneSummary ? u.primaryStoneSummary.label : '未指定'} ｜ 关联石碑数：${u.linkedStoneCount}`,
        }),
      ]);

      // 时代链路展示（古代 -> 现代 -> 废土）
      if (u.chain.length > 0) {
        const chainEl = el('div', { className: 'jh-univ-chain' });
        for (const m of u.chain) {
          chainEl.appendChild(
            el('div', { className: `jh-launcher-chat-row${m.isCurrent ? ' is-current' : ''}` }, [
              el('div', { className: 'jh-launcher-chat-info' }, [
                el('div', {
                  className: 'jh-launcher-chat-name',
                  text: `${m.cardTitle} · ${m.displayLabel}${m.isCurrent ? '（当前）' : ''}`,
                }),
                el('div', {
                  className: 'jh-muted',
                  text: `${m.bindingSummary ? `🔒 ${m.bindingSummary.label}` : '未认碑'} · 已探地标 ${m.exploredCount} · 卷宗 ${m.chronicleCount}`,
                }),
              ]),
              el('div', { className: 'jh-row-actions' }, [
                m.rawChatId && !m.isCurrent
                  ? el('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-primary',
                      text: '进入',
                      onClick: async () => {
                        const res = await api.launcher.openChat({ cardId: m.cardId, chatId: m.rawChatId });
                        if (!res.ok) {
                          toast(res.error?.message || '切换失败', 'error');
                          return;
                        }
                        toast(`已切入「${m.cardTitle}」存档`);
                        close();
                      },
                    })
                  : null,
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '移出',
                  onClick: async () => {
                    await api.multiverse.removeMember({ universeId: u.id, cardId: m.cardId });
                    toast(`已将「${m.cardTitle}」移出该宇宙`);
                    render();
                  },
                }),
              ]),
            ]),
          );
        }
        card.appendChild(chainEl);
      } else {
        card.appendChild(el('div', { className: 'jh-muted', text: '该宇宙尚未编入任何存档，进入金河角色卡后点击下方按钮即可加入。' }));
      }

      card.appendChild(
        el('div', { className: 'jh-row-actions' }, [
          sess.cardId && sess.chatKey
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-primary',
                text: '将当前存档编入此宇宙',
                onClick: async () => {
                  const res = await api.multiverse.bindMember({
                    universeId: u.id,
                    cardId: sess.cardId,
                    chatKey: sess.chatKey,
                    branchKey: sess.branchKey,
                    rawChatId: sess.rawChatId,
                  });
                  if (!res.ok) {
                    toast(res.error?.message || '编入失败', 'error');
                    return;
                  }
                  toast(`已将当前「${sess.meta?.title || sess.cardId}」存档编入「${u.name}」`);
                  render();
                },
              })
            : null,
          u.primaryStoneSha256 && u.chain.length > 0
            ? el('button', {
                type: 'button',
                className: 'jh-btn',
                text: '为未绑碑成员认领锚定石碑',
                onClick: async () => {
                  const res = await api.multiverse.syncUniverseBindings({
                    universeId: u.id,
                    injectEnabled: false,
                  });
                  if (!res.ok) {
                    toast(res.error?.message || '认领失败', 'error');
                    return;
                  }
                  const { bound, skippedLocked } = res.data;
                  if (onBindingChanged && bound.length > 0) await onBindingChanged();
                  toast(
                    `已为 ${bound.length} 个未绑碑成员认领石碑` +
                      (skippedLocked.length ? `（安全跳过 ${skippedLocked.length} 个已锁定旧局，绝不覆盖）` : ''),
                  );
                  render();
                },
              })
            : null,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-ghost',
            text: u.archived ? '取消封存' : '封存宇宙',
            onClick: async () => {
              await api.multiverse.updateUniverse({ universeId: u.id, archived: !u.archived });
              toast(u.archived ? '已取消封存宇宙' : '已封存宇宙');
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-warn',
            text: '删除宇宙',
            onClick: async () => {
              await api.multiverse.deleteUniverse({ universeId: u.id });
              toast(`已删除宇宙「${u.name}」（各卡原聊天与石碑不受影响）`);
              render();
            },
          }),
        ]),
      );

      container.appendChild(card);
    }
  }

  async function renderStones(container) {
    const sess = getSession();
    const stones = await api.store.listStones();
    const settings = await api.store.getSettings();
    const guestSet = new Set(settings.guestStoneHashes || []);

    // 导入石碑码 / 石碑文件面板
    const textarea = el('textarea', {
      className: 'jh-textarea',
      rows: 3,
      value: pendingConflictCode,
      placeholder: '在此粘贴 JH1.<正文>.<16位校验> 石碑码，或粘贴 / 导入 .jinhe-stone.json 石碑文件（自动执行 SHA-256 与字段一致性校验）',
    });
    const fileInput = el('input', {
      type: 'file',
      accept: '.json,.jinhe-stone.json,application/json',
      style: { display: 'none' },
    });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        textarea.value = text;
        const res = await api.heritage.import(text);
        if (!res.ok) {
          if (res.error.code === 'CONFLICT') {
            pendingConflictCode = text.trim();
            toast('发现同号异容冲突：已拒绝覆盖，可点击「以独立外来槽位隔离收藏」并存', 'error');
            render();
            return;
          }
          toast(`文件导入拒绝 [${res.error.code}]：${res.error.message}`, 'error');
          return;
        }
        pendingConflictCode = '';
        textarea.value = '';
        toast(`已从文件收藏：${res.data.record.stone.clan}氏 v${res.data.record.stone.revision}`);
        render();
      } catch (err) {
        toast(`读取石碑文件失败：${err?.message || err}`, 'error');
      }
    });
    const importBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '导入 / 收藏石碑（JH1 石碑码或 .jinhe-stone.json）' }),
      textarea,
      fileInput,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '校验并收藏石碑',
          onClick: async () => {
            const rawCode = textarea.value;
            const res = await api.heritage.import(rawCode);
            if (!res.ok) {
              if (res.error.code === 'CONFLICT') {
                pendingConflictCode = rawCode.trim();
                toast('发现同号异容冲突：已拒绝覆盖，可点击「以独立外来槽位隔离收藏」并存', 'error');
                render();
                return;
              }
              toast(`导入拒绝 [${res.error.code}]：${res.error.message}`, 'error');
              return;
            }
            pendingConflictCode = '';
            textarea.value = '';
            toast(`已收藏：${res.data.record.stone.clan}氏 v${res.data.record.stone.revision}`);
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '从文件导入 (.json)',
          onClick: () => fileInput.click(),
        }),
        pendingConflictCode
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-warn',
              text: '以独立外来槽位隔离收藏',
              onClick: async () => {
                const res = await api.heritage.import(pendingConflictCode, { forceForeignSlot: true });
                if (!res.ok) {
                  toast(`隔离收藏失败 [${res.error.code}]：${res.error.message}`, 'error');
                  return;
                }
                pendingConflictCode = '';
                toast('已隔离收藏至独立外来槽位，不覆盖原有分支头');
                render();
              },
            })
          : null,
        sess.cardId && sess.meta?.canBindHistory
          ? el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '本局选择「原初金河」',
              onClick: async () => {
                await api.bind({
                  cardId: sess.cardId,
                  chatKey: sess.chatKey,
                  branchKey: sess.branchKey,
                  originalWorld: true,
                  injectEnabled: false,
                });
                if (onBindingChanged) await onBindingChanged();
                toast('已设定本局为原初金河');
                render();
              },
            })
          : null,
      ]),
    ]);
    container.appendChild(importBox);

    // 收藏列表
    const listBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: `本机石碑库（${stones.length} 枚 · 异客客串槽 ${guestSet.size}/5）` }),
    ]);

    if (!stones.length) {
      listBox.appendChild(el('div', { className: 'jh-muted', text: '尚无收藏石碑，可粘贴其他金河故事导出的石碑码。' }));
    } else {
      for (const rec of stones) {
        const s = rec.stone;
        const isGuest = guestSet.has(rec.sha256);
        const item = el('div', { className: 'jh-stone-item' }, [
          el('div', {
            className: 'jh-stone-head',
            text: `${s.clan}氏 · ${s.peakRank} · ${s.timelineId}/${s.branchId} v${s.revision} [${rec.shortHash}]`,
          }),
          el('div', {
            className: 'jh-muted',
            text: `地标：${(s.sites || []).map((x) => x.name).join('、') || '无'} ｜ 传世物：${s.relic ? `${s.relic.owner}的${s.relic.name}` : '无'}`,
          }),
          s.law ? el('div', { className: 'jh-muted', text: `祖训：「${s.law.text}」` }) : null,
          el('div', { className: 'jh-row-actions' }, [
            sess.cardId && sess.meta?.canBindHistory
              ? el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-primary',
                  text: '本局认此碑',
                  onClick: async () => {
                    const res = await api.bind({
                      cardId: sess.cardId,
                      chatKey: sess.chatKey,
                      branchKey: sess.branchKey,
                      stoneSha256: rec.sha256,
                      injectEnabled: false,
                    });
                    if (!res.ok) {
                      toast(`认碑受限 [${res.error.code}]：${res.error.message}`, 'error');
                      return;
                    }
                    if (onBindingChanged) await onBindingChanged();
                    toast(`已将本局绑定至 ${s.clan}氏 v${s.revision}（默认本地查阅，可按需开启叙事注入）`);
                    render();
                  },
                })
              : null,
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: isGuest ? '移出异客池' : '加入异客池',
              onClick: async () => {
                try {
                  await api.store.toggleGuestStone(rec.sha256, !isGuest);
                  toast(isGuest ? '已移出异客客串池' : '已加入异客客串池');
                  render();
                } catch (err) {
                  toast(err.message, 'error');
                }
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '看四重史书失真',
              onClick: () => {
                selectedDistortionHash = selectedDistortionHash === rec.sha256 ? null : rec.sha256;
                render();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '复制石碑码',
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(rec.code);
                  toast('石碑码已复制到剪贴板');
                } catch {
                  textarea.value = rec.code;
                  toast('剪贴板不可用，已将石碑码填入上方文本框供手动复制');
                }
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '导出石碑文件',
              onClick: () => {
                try {
                  const payload = JSON.stringify(
                    { format: 'jinhe-stone-v1', sha256: rec.sha256, code: rec.code, stone: s },
                    null,
                    2,
                  );
                  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${(s.clan || 'jinhe').replace(/[\\/:*?"<>|]/g, '_')}-${String(rec.sha256 || '').slice(0, 8)}.jinhe-stone.json`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  toast('已导出石碑文件 (.jinhe-stone.json)');
                } catch (err) {
                  toast(err?.message || '导出失败', 'error');
                }
              },
            }),
          ]),
        ]);

        if (selectedDistortionHash === rec.sha256) {
          const distList = buildHistoricalDistortions(s);
          const distWrap = el('div', { className: 'jh-distort-box' });
          for (const d of distList) {
            distWrap.appendChild(
              el('div', { className: 'jh-distort-item' }, [
                el('div', { className: 'jh-distort-title', text: d.title }),
                el('div', { text: `【真相】${d.truth}` }),
                el('div', { text: `【正史】${d.official}` }),
                el('div', { text: `【黑料】${d.rival}` }),
                el('div', { text: `【野史】${d.folklore}` }),
              ]),
            );
          }
          item.appendChild(distWrap);
        }
        listBox.appendChild(item);
      }
    }
    container.appendChild(listBox);
  }

  async function renderAtlas(container) {
    const sess = getSession();
    const canvasHost = el('div', { className: 'jh-atlas-wrap' });
    container.appendChild(canvasHost);
    await atlasView.renderInto(canvasHost);

    const landmarksRes = await api.landmarks.resolve({
      cardId: sess.cardId,
      chatKey: sess.chatKey,
      branchKey: sess.branchKey,
    });
    const markedSites = landmarksRes.data || [];
    if (!markedSites.length) return;
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '本局公开留痕 · 保留记录时的称呼' }),
        el(
          'div',
          { className: 'jh-grid' },
          Object.entries(ANCHOR_CLASSES).filter(([key]) => markedSites.some(s => s.anchorClass === key)).map(([key, info]) => {
            const hits = markedSites.filter((s) => s.anchorClass === key);
            return el('div', { className: `jh-mini-card${hits.length ? ' is-stamped' : ''}` }, [
              el('div', { className: 'jh-mini-title', text: `${info.label.split(' · ')[0]} · 留痕 ${hits.length}` }),
              el('div', {
                className: 'jh-mini-sub',
                text: hits[0].text,
              }),
            ]);
          }),
        ),
      ]),
    );
  }

  async function renderDirector(container) {
    const settings = await api.store.getSettings();
    const d = settings.director;

    const features = api.currentCapabilities();
    const specs = [
      {
        key: 'romanceMode',
        feature: 'relationship',
        label: '感情路线',
        opts: [
          ['monogamy', '专一深耕'],
          ['balanced', '默认自然'],
          ['harem', '多线并进'],
        ],
      },
      {
        key: 'conflictLevel',
        label: '冲突强度',
        opts: [
          ['low', '克制温和'],
          ['medium', '标准张力'],
          ['high', '激烈冲突'],
        ],
      },
      {
        key: 'economyStyle',
        feature: 'economy',
        label: '经营算账比重',
        opts: [
          ['story', '轻经营重人情'],
          ['balanced', '平衡'],
          ['hardcore', '硬核账本约束'],
        ],
      },
      {
        key: 'proactivity',
        label: '人物主动性',
        opts: [
          ['low', '偏内敛'],
          ['medium', '标准'],
          ['high', '主动行动'],
        ],
      },
      {
        key: 'tone',
        label: '文风基调',
        opts: [
          ['default', '随卡默认'],
          ['gritty', '写实冷峻'],
          ['warm', '烟火温情'],
          ['dramatic', '强戏剧反转'],
        ],
      },
    ];

    const box = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '全宇宙导演调音台（全默认占 0 Token；调整后仅注入 ≤55 字定调词）' }),
    ]);

    for (const sp of specs) {
      if (sp.feature && !features.includes(sp.feature)) continue;
      const sel = el(
        'select',
        {
          className: 'jh-select',
          onChange: async (e) => {
            await api.store.updateSettings((s) => {
              s.director[sp.key] = e.target.value;
              return s;
            });
            if (onBindingChanged) await onBindingChanged();
            toast(`已更新导演调音：${sp.label}`);
            render();
          },
        },
        sp.opts.map(([v, label]) => el('option', { value: v, text: label, selected: d[sp.key] === v })),
      );
      box.appendChild(
        el('div', { className: 'jh-setting-row' }, [el('span', { text: sp.label }), sel]),
      );
    }

    container.appendChild(box);
  }

  async function renderRadar(container) {
    const tel = api.getLastTelemetry();
    const settings = await api.store.getSettings();

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '省 Token 场景雷达透视镜（可当场单条屏蔽）' }),
        el('div', {
          className: 'jh-kv',
          text: tel
            ? `最近一轮判定：${tel.reason} ｜ 史料 ${tel.historyChars} 字 ｜ 合计估算 ${tel.estimatedTokens} Token${tel.chronicleDegraded ? ' ｜ 已自动切换回纯本地检索' : ''}`
            : '尚无本轮注入记录（未触发聊天生成或未命中历史地点）。',
        }),
        tel?.promptText
          ? el('pre', { className: 'jh-pre', text: tel.promptText })
          : el('div', { className: 'jh-muted', text: '当前注入内容为空（0 Token 零负担）。' }),
        ...(tel?.matchedItems || []).map((item) =>
          el('div', { className: 'jh-setting-row' }, [
            el('span', { className: 'jh-muted', text: `${item.sourceLabel}（${item.entityId}）` }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-warn',
              text: '屏蔽此条',
              onClick: async () => {
                await api.store.updateSettings((s) => {
                  const set = new Set(s.mutedEntityIds || []);
                  set.add(item.entityId);
                  s.mutedEntityIds = Array.from(set);
                  return s;
                });
                if (onBindingChanged) await onBindingChanged();
                toast(`已屏蔽条目：${item.entityId}`);
                render();
              },
            }),
          ]),
        ),
        (settings.mutedEntityIds || []).length > 0
          ? el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn',
                text: `恢复全部已屏蔽条目（${settings.mutedEntityIds.length}）`,
                onClick: async () => {
                  await api.store.updateSettings((s) => {
                    s.mutedEntityIds = [];
                    return s;
                  });
                  if (onBindingChanged) await onBindingChanged();
                  toast('已清空屏蔽列表');
                  render();
                },
              }),
            ])
          : null,
      ]),
    );

  }

  async function renderCapsules(container) {
    const sess = getSession();
    if (!sess.cardId || !sess.chatKey) return;
    const settings = await api.store.getSettings();
    const histRes = await api.history.read({
      cardId: sess.cardId,
      chatKey: sess.chatKey,
      branchKey: sess.branchKey,
    });
    const stone = histRes.data?.stone;
    // 跨世时间胶囊
    const noteInput = el('input', {
      type: 'text',
      className: 'jh-input',
      maxLength: 100,
      placeholder: '写一句留给几百年后自己的话（≤100字）',
    });
    const siteInput = el('input', {
      type: 'text',
      className: 'jh-input',
      maxLength: 28,
      value: '西河石桥',
      placeholder: '埋藏地标名',
    });

    const capBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: `跨世时间胶囊（已封存 ${(settings.capsules || []).length} 枚）` }),
      el('div', { className: 'jh-inline-form' }, [siteInput, noteInput]),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '封存入地基',
          onClick: async () => {
            const tl = stone?.timelineId || 'w.local';
            const res = await api.store.buryCapsule({
              timelineId: tl,
              siteId: 'xihe.bridge',
              siteName: siteInput.value,
              authorNote: noteInput.value,
              buriedEra: sess.meta?.era || 'ancient',
            });
            if (!res.ok) {
              toast(res.error.message, 'error');
              return;
            }
            noteInput.value = '';
            toast('时间胶囊已封存，后世经过同地标时将触发出土线索');
            render();
          },
        }),
      ]),
    ]);

    for (const cap of (settings.capsules || []).slice(0, 5)) {
      capBox.appendChild(
        el('div', {
          className: 'jh-muted',
          text: `· [${cap.timelineId} · ${cap.siteName}] 「${cap.authorNote}」`,
        }),
      );
    }
    container.appendChild(capBox);
  }

  async function renderDoctor(container) {
    return renderBackupDoctorPanel({
      container,
      api,
      getSession,
      el,
      toast,
      onRenderRequested: () => render(),
    });
  }

  async function renderChronicle(container) {
    const sess = getSession();
    return renderChronicleHubPanel({
      container,
      el,
      api,
      sess,
      toast,
      onRefresh: () => render(),
      onBindingChanged,
      pendingScrollTargetId,
    });
  }

  async function renderScroll(container) {
    const sess = getSession();
    const res = await api.scroll.build({
      skin: scrollSkin,
      cardId: sess.cardId,
      chatKey: sess.chatKey || 'standalone',
      branchKey: sess.branchKey || 'b.main',
    });
    const data = res.data;
    const ach = data.achievements;

    function downloadBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = el('a', { href: url, download: filename });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '万世列传 · 无人物纪念长卷（0 Token · 浏览器本地铸卷）' }),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: `jh-btn${scrollSkin === 'paper' ? ' jh-btn-primary' : ''}`,
            text: '宣纸青绿卷',
            onClick: () => {
              scrollSkin = 'paper';
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: `jh-btn${scrollSkin === 'dark' ? ' jh-btn-primary' : ''}`,
            text: '玄墨鎏金卷',
            onClick: () => {
              scrollSkin = 'dark';
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '导出长图（PNG / SVG 回退）',
            onClick: async () => {
              const out = await renderScrollToPngBlob(data.svg, data.width, data.height);
              await api.scroll?.recordMetric?.('scrollExported', true);
              if (scrollSkin === 'dark') await api.scroll?.recordMetric?.('darkScrollExported', true);
              if (!out.blob) {
                downloadBlob(new Blob([data.svg], { type: 'image/svg+xml;charset=utf-8' }), `jinhe-scroll-${Date.now()}.svg`);
                toast('已导出矢量长卷 SVG');
                return;
              }
              downloadBlob(out.blob, `jinhe-scroll-${Date.now()}.${out.format}`);
              toast(`已导出无人物纪念长图（.${out.format}）`);
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '导出离线电子卷（HTML）',
            onClick: async () => {
              await api.scroll?.recordMetric?.('scrollExported', true);
              if (scrollSkin === 'dark') await api.scroll?.recordMetric?.('darkScrollExported', true);
              downloadBlob(new Blob([data.html], { type: 'text/html;charset=utf-8' }), `jinhe-scroll-${Date.now()}.html`);
              toast('已导出可离线打开的《万世列传》单页卷轴');
            },
          }),
        ]),
      ]),
    );

    // 跨世成就殿（万世百零八刻 · 108 项 · 总进度条 + 稀有度标签 + 状态/板块筛选）
    const filteredAchs = (ach.list || []).filter((a) => {
      if (achStatusFilter === 'unlocked' && !a.unlocked) return false;
      if (achStatusFilter === 'locked' && a.unlocked) return false;
      if (achCategoryFilter !== 'all' && a.category !== achCategoryFilter) return false;
      return true;
    });

    const pct = ach.percent ?? (ach.totalCount ? Math.round((ach.unlockedCount / ach.totalCount) * 100) : 0);
    const achCard = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-launcher-head' }, [
        el('div', {
          className: 'jh-card-title',
          text: `跨世成就殿 · 万世百零八刻（已点亮 ${ach.unlockedCount} / ${ach.totalCount} · ${pct}%）`,
        }),
      ]),
      el('div', { className: 'jh-progress-track', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, [
        el('div', { className: 'jh-progress-fill', style: `width: ${pct}%` }),
      ]),
      el('div', { className: 'jh-launcher-filters' }, [
        ...[
          { id: 'all', label: `全部 (${ach.totalCount})` },
          { id: 'unlocked', label: `已解锁 (${ach.unlockedCount})` },
          { id: 'locked', label: `未解锁 (${ach.totalCount - ach.unlockedCount})` },
        ].map((st) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${achStatusFilter === st.id ? ' is-active' : ''}`,
            text: st.label,
            onClick: () => {
              achStatusFilter = st.id;
              render();
            },
          }),
        ),
      ]),
      el('div', { className: 'jh-launcher-filters' }, [
        el('button', {
          type: 'button',
          className: `jh-chip-btn${achCategoryFilter === 'all' ? ' is-active' : ''}`,
          text: '全部板块',
          onClick: () => {
            achCategoryFilter = 'all';
            render();
          },
        }),
        ...(ach.byCategory || ACHIEVEMENT_CATEGORIES.map((c) => ({ ...c, unlocked: 0, total: 0 }))).map((cat) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${achCategoryFilter === cat.id ? ' is-active' : ''}`,
            text: `${cat.label} (${cat.unlocked}/${cat.total})`,
            onClick: () => {
              achCategoryFilter = cat.id;
              render();
            },
          }),
        ),
      ]),
      filteredAchs.length
        ? el(
            'div',
            { className: 'jh-grid' },
            filteredAchs.map((a) =>
              el('div', { className: `jh-mini-card${a.unlocked ? ' is-stamped' : ''}` }, [
                el('div', { className: 'jh-launcher-card-top' }, [
                  el('div', { className: 'jh-mini-title', text: `${a.unlocked ? '◆ ' : '◇ '}${a.title}` }),
                  el('span', { className: `jh-rarity-badge is-${a.rarity || 'common'}`, text: a.rarityLabel || '凡品' }),
                ]),
                el('div', { className: 'jh-mini-sub', text: a.desc }),
                el('div', { className: 'jh-ach-cat-tag', text: a.categoryLabel || '' }),
              ]),
            ),
          )
        : el('div', { className: 'jh-muted', text: '当前筛选条件下暂无成就条目。' }),
    ]);
    container.appendChild(achCard);

    // 零 innerHTML 安全 SVG 沙盒预览（使用 Blob URL + <img> 彻底隔离脚本）
    if (scrollPreviewUrl) {
      URL.revokeObjectURL(scrollPreviewUrl);
      scrollPreviewUrl = null;
    }
    scrollPreviewUrl = URL.createObjectURL(new Blob([data.svg], { type: 'image/svg+xml;charset=utf-8' }));
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '长卷实时预览（无人物版）' }),
        el('div', { className: 'jh-scroll-preview' }, [
          enhanceImageEl(el('img', { src: scrollPreviewUrl, alt: '金河宇宙万世列传无人物长卷预览', className: 'jh-scroll-img' }), { fallbackText: '长卷预览加载失败' }),
        ]),
      ]),
    );
  }

  async function renderMedia(container) {
    const sess = getSession();
    const [statusRes, stylesRes, galleryRes] = await Promise.all([
      api.media.getStatus(),
      api.media.listStyles({ cardId: sess.cardId }),
      mediaSubView === 'studio' ? api.media.listGallery({ cardId: sess.cardId || 'global' }) : null,
    ]);
    const { config, keyPresence, legacyAdoptedAt } = statusRes.data;
    const allStyles = stylesRes?.data || config.styles || [];
    const galleryItems = galleryRes?.data || [];
    const legacyCheck = sess.meta?.legacyTakeover && api.store.inspectLegacyCountyStorage();

    // 顶部模式切换：角色名册与档案 / 场景画册与渠道配置（避免与外层子标签“人物与立绘”重复）
    container.appendChild(
      el('div', { className: 'jh-char-segbar is-2col', attrs: { role: 'tablist', 'aria-label': '人物与画册模式切换' } }, [
        el('button', {
          type: 'button',
          className: `jh-char-segbtn${mediaSubView === 'characters' ? ' is-active' : ''}`,
          attrs: { role: 'tab', 'aria-selected': String(mediaSubView === 'characters') },
          text: '👤 角色名册与档案',
          onClick: () => {
            mediaSubView = 'characters';
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: `jh-char-segbtn${mediaSubView === 'studio' ? ' is-active' : ''}`,
          attrs: { role: 'tab', 'aria-selected': String(mediaSubView === 'studio') },
          text: '⚙ 场景画册与渠道配置',
          onClick: () => {
            mediaSubView = 'studio';
            render();
          },
        }),
      ]),
    );

    if (mediaSubView === 'characters') {
      await renderCharacterHubPanel(container, {
        onReturnToBook: close,
        api,
        sess,
        styles: allStyles,
        mediaConfig: config,
        onRefresh: () => render(),
        onToast: toast,
      });
      return;
    }

    // 只读读取当前角色卡本体、自带世界书人物档案（严过乱红 0 阶段过滤）与当前楼层在场人物/地点
    const cacheKey = `${sess.cardId || 'none'}::${sess.chatKey || 'none'}::${sess.currentFloor || 0}::${sess.campusStage || 0}`;
    if (!studioSubjectData || studioSubjectCacheKey !== cacheKey) {
      const subRes = await api.media.inspectCardSubjects();
      studioSubjectData = subRes?.ok ? subRes.data : { characters: [], scenes: [], relics: [], currentPlace: '', filteredCount: 0 };
      studioSubjectCacheKey = cacheKey;
    }

    const modeList =
      studioMode === 'character'
        ? studioSubjectData.characters || []
        : studioMode === 'relic'
          ? studioSubjectData.relics || []
          : studioSubjectData.scenes || [];

    if (!modeList.some((s) => s.id === studioSelectedSubjectId)) {
      studioSelectedSubjectId = modeList[0]?.id || '';
      studioPromptDirty = false;
    }
    const activeSubject = modeList.find((s) => s.id === studioSelectedSubjectId) || modeList[0] || null;

    const preferredCardStyleId = config?.cardProfiles?.[sess.cardId]?.style || '';
    if (!allStyles.some((st) => st.id === studioStyleId)) {
      const preferred = preferredCardStyleId ? allStyles.find((st) => st.id === preferredCardStyleId) : null;
      studioStyleId = preferred?.id || allStyles[0]?.id || '';
    }
    const activeStyle = allStyles.find((st) => st.id === studioStyleId) || allStyles[0] || null;

    const studioScope = captureChatScope(sess);
    const characterSubject = studioMode === 'character' && activeSubject
      ? { cardId: sess.cardId || '', actorKey: activeSubject.id, name: activeSubject.name }
      : null;
    const syncAutoPrompt = () => {
      const built = api.media.buildPrompt({
        mode: studioMode,
        subject: activeSubject,
        style: activeStyle,
        aspect: studioAspect,
        extraPrompt: studioExtraPrompt,
      });
      if (built?.ok && built.data) {
        studioPositive = built.data.prompt;
        studioNegative = built.data.negativePrompt;
        studioPromptDirty = false;
      }
    };
    if (!studioPromptDirty) syncAutoPrompt();
    let studioReference = null;
    if (characterSubject && api.characterStudio?.applyFixedDna) {
      const original = studioPositive;
      const prepared = await api.characterStudio.applyFixedDna({ ...characterSubject, prompt: original });
      if (prepared.ok && studioScope.isCurrent(getSession()) && original === studioPositive && studioSelectedSubjectId === characterSubject.actorKey) {
        studioPositive = prepared.data.prompt;
        studioReference = prepared.data.reference;
      }
    }

    // === 三步傻瓜出图工作台 ===
    const studioCard = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-launcher-head' }, [
        el('div', { className: 'jh-card-title', text: '角色立绘与场景工坊（3 步出图 · 纯只读不改原卡）' }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-ghost jh-btn-xs',
          text: '重新读取当前卡',
          onClick: async () => {
            studioSubjectCacheKey = '';
            studioPromptDirty = false;
            studioPositive = '';
            toast('已重新读取当前角色卡与世界书人物档案');
            render();
          },
        }),
      ]),
      el('div', {
        className: 'jh-muted',
        text: `主抽屉始终坚持无人物美学，立绘仅在本工坊与图鉴内展开。${studioSubjectData.currentPlace ? `当前地点：${studioSubjectData.currentPlace}` : ''}`,
      }),
    ]);

    // 第 1 步：选对象（角色 / 场景 / 传世重器）
    studioCard.appendChild(el('div', { className: 'jh-studio-step-label', text: '第 1 步：选择要画的对象（已自动读取当前卡与世界书）' }));
    studioCard.appendChild(
      el('div', { className: 'jh-launcher-filters' }, [
        ...[
          { id: 'character', label: `画角色立绘 (${(studioSubjectData.characters || []).length})` },
          { id: 'scene', label: `画当前场景 (${(studioSubjectData.scenes || []).length})` },
          { id: 'relic', label: `画传世重器 (${(studioSubjectData.relics || []).length})` },
        ].map((m) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${studioMode === m.id ? ' is-active' : ''}`,
            text: m.label,
            onClick: () => {
              studioMode = m.id;
              studioAspect = m.id === 'character' ? 'portrait' : 'landscape';
              studioSelectedSubjectId = '';
              studioExtraPrompt = '';
              studioFromMoment = false;
              studioPromptDirty = false;
              studioPositive = '';
              render();
            },
          }),
        ),
      ]),
    );

    if (modeList.length) {
      studioCard.appendChild(
        el(
          'div',
          { className: 'jh-launcher-filters' },
          modeList.slice(0, 24).map((sub) =>
            el('button', {
              type: 'button',
              className: `jh-chip-btn${studioSelectedSubjectId === sub.id ? ' is-active' : ''}`,
              title: `${sub.sourceLabel}：${sub.traits}`,
              text: `${sub.isPresent ? '● ' : ''}${sub.name}${sub.isPresent ? '（在场）' : ''}`,
              onClick: () => {
                studioSelectedSubjectId = sub.id;
                studioExtraPrompt = '';
                studioFromMoment = false;
                studioPromptDirty = false;
                studioPositive = '';
                render();
              },
            }),
          ),
        ),
      );
    } else {
      studioCard.appendChild(
        el('div', {
          className: 'jh-muted',
          text: '当前未检测到角色卡本体或世界书人物条目；可直接进入任意角色卡，或在下方手工微调提示词生图。',
        }),
      );
    }

    // 第 2 步：选画风 / 画幅 / 自动抽词微调
    studioCard.appendChild(el('div', { className: 'jh-studio-step-label', text: '第 2 步：选画风与画幅（已融合创意工坊画风包）' }));
    const styleSelect = el(
      'select',
      {
        className: 'jh-select',
        'aria-label': '选择画风模板',
        onChange: (e) => {
          studioStyleId = e.target.value;
          studioPromptDirty = false;
          studioPositive = '';
          render();
        },
      },
      allStyles.map((st) =>
        el('option', {
          value: st.id,
          selected: st.id === studioStyleId,
          text: st.packTitle ? `${st.name}〔工坊：${st.packTitle}〕` : st.name,
        }),
      ),
    );
    const trackSelect = el(
      'select',
      {
        className: 'jh-select',
        'aria-label': '选择生图通道',
        onChange: (e) => {
          studioTrack = e.target.value;
          render();
        },
      },
      [
        el('option', { value: 'auto', selected: studioTrack === 'auto', text: '双轨自动（已配渠道优先，否则直连酒馆 /sd）' }),
        el('option', { value: 'st_sd', selected: studioTrack === 'st_sd', text: '零配置直连酒馆自带 /sd 命令' }),
        el('option', { value: 'channel', selected: studioTrack === 'channel', text: '使用金河独立渠道密钥仓' }),
      ],
    );

    const row2Controls = [styleSelect, trackSelect];
    if (studioTrack === 'channel') {
      row2Controls.push(
        el(
          'select',
          {
            className: 'jh-select',
            'aria-label': '指定独立生图渠道',
            onChange: (e) => {
              studioChannel = e.target.value;
            },
          },
          MEDIA_CHANNELS.map((cid) =>
            el('option', {
              value: cid,
              selected: studioChannel === cid,
              text: cid==='comfy' ? (config.channels.comfy?.comfyWorkflow ? 'ComfyUI（已配工作流）':'ComfyUI（检查工作流）') : `${cid}（${config.channels[cid]?.base ? '已配地址' : '未配地址'}）`,
            }),
          ),
        ),
      );
    }
    studioCard.appendChild(el('div', { className: 'jh-inline-form' }, row2Controls));

    studioCard.appendChild(
      el(
        'div',
        { className: 'jh-launcher-filters' },
        [
          ...Object.values(ASPECT_RATIOS),
          { id: 'channel_default', label: '跟随渠道默认尺寸' },
        ].map((r) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${studioAspect === r.id ? ' is-active' : ''}`,
            text: r.label,
            onClick: () => {
              studioAspect = r.id;
              render();
            },
          }),
        ),
      ),
    );

    const posArea = el('textarea', {
      className: 'jh-textarea',
      rows: 3,
      placeholder: '正向提示词（已根据角色与画风自动生成，可自由微调）',
      onInput: (e) => {
        studioPositive = e.target.value;
        studioPromptDirty = true;
      },
    });
    posArea.value = studioPositive;

    const negArea = el('textarea', {
      className: 'jh-textarea',
      rows: 2,
      placeholder: '负向提示词（可选）',
      onInput: (e) => {
        studioNegative = e.target.value;
        studioPromptDirty = true;
      },
    });
    negArea.value = studioNegative;

    if (studioReference) {
      studioCard.appendChild(el('div', { className: 'jh-muted',
        text: '已锁定人物参考图 · ' + studioReference.label + '。生成时会发送给生图渠道，可在「角色名册与档案」解除。' }));
    }
    studioCard.appendChild(posArea);
    studioCard.appendChild(negArea);

    // 第 3 步：一键生图 + 预览 + 下载 + 收入立绘库
    studioCard.appendChild(el('div', { className: 'jh-studio-step-label', text: '第 3 步：一键生图、预览与收藏' }));
    const useChannelDefaultSize = studioAspect === 'channel_default';
    const ratioObj = ASPECT_RATIOS[studioAspect] || ASPECT_RATIOS.portrait;
    studioCard.appendChild(
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          disabled: studioGenerating,
          text: studioGenerating ? (studioProgress || '正在生图中…') : '一键生图',
          'data-jh-generate':'studio',
          onClick: async () => {
            if (studioGenerating) return;
            studioGenerating = true;
            studioProgress = '任务排队中…';
            render();
            try {
              const studioTask =
                studioMode === 'character'
                  ? 'portrait'
                  : studioMode === 'relic'
                    ? 'relic'
                    : studioFromMoment
                      ? 'album'
                      : 'scene';
              const res = await api.media.generateImage({
                characterSubject,
                task: studioTask,
                track: studioTrack,
                onProgress: message => {
                  if (!studioScope.isCurrent(getSession())) return;
                  studioProgress = message;
                  const button = document.querySelector('[data-jh-generate="studio"]');
                  if (button?.disabled) button.textContent = message;
                },
                channel: studioTrack === 'channel' ? studioChannel : '',
                prompt: posArea.value,
                negativePrompt: negArea.value,
                width: useChannelDefaultSize ? null : ratioObj.width,
                height: useChannelDefaultSize ? null : ratioObj.height,
                regenerateKey: `studio_${studioMode}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              });
              if (!res?.ok) {
                toast(res?.error?.message || '生图失败', 'error');
                return;
              }
              if (!studioScope.isCurrent(getSession())) return;
              studioLastResult = res.data;
              studioPreviewUrl = res.data.imageUrl || '';
              toast(
                studioPreviewUrl
                  ? `生图完成（通道：${res.data.channel}）`
                  : `已通过酒馆 /sd 发起生图（请查看聊天区或配置返回图片路径）`,
              );
            } catch (err) {
              toast(`生图异常：${err?.message || '未知错误'}`, 'error');
            } finally {
              studioGenerating = false;
              studioProgress = '';
              render();
            }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '重新抽词',
          onClick: () => {
            studioPromptDirty = false;
            syncAutoPrompt();
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '复制提示词',
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(posArea.value);
              toast('已复制正向提示词');
            } catch {
              toast('复制失败，请手动全选文本框复制', 'error');
            }
          },
        }),
      ]),
    );

    if (studioPreviewUrl) {
      studioCard.appendChild(
        el('div', { className: 'jh-studio-preview' }, [
          enhanceImageEl(el('img', {
            src: studioPreviewUrl,
            alt: activeSubject?.name || '工坊生成预览图',
            className: 'jh-studio-preview-img',
          }), { fallbackText: '生成预览加载失败' }),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-primary',
              text: '下载 PNG',
              onClick: async () => {
                const rawUrl = String(studioPreviewUrl || '').trim();
                if (!SAFE_MEDIA_DOWNLOAD_URL_RE.test(rawUrl)) {
                  toast('当前图片地址协议不安全，已拦截下载', 'error');
                  return;
                }
                const fileName = `jinhe-${(activeSubject?.name || 'art').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}-${Date.now()}.png`;
                if (/^https?:\/\//i.test(rawUrl) && typeof globalThis.fetch === 'function' && typeof URL?.createObjectURL === 'function') {
                  try {
                    const resp = await globalThis.fetch(rawUrl);
                    if (resp?.ok) {
                      const blob = await resp.blob();
                      const objUrl = URL.createObjectURL(blob);
                      const a = el('a', { href: objUrl, download: fileName });
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
                      return;
                    }
                  } catch {
                    // 跨域受限时安全新标签页打开，避免当前页离开酒馆
                  }
                  const a = el('a', { href: rawUrl, target: '_blank', rel: 'noopener noreferrer' });
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  return;
                }
                const a = el('a', { href: rawUrl, download: fileName });
                document.body.appendChild(a);
                a.click();
                a.remove();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '按角色收进本卡立绘库',
              onClick: async () => {
                const saved = await api.media.saveGalleryItem({
                  cardId: sess.cardId || 'global',
                  subjectName: activeSubject?.name || '未命名对象',
                  mode: studioMode,
                  styleName: activeStyle?.name || '自定义画风',
                  aspect: studioAspect,
                  prompt: posArea.value,
                  imageUrl: studioPreviewUrl,
                });
                if (saved.ok) {
                  toast(`已收录至「${saved.data.subjectName}」立绘库`);
                  render();
                }
              },
            }),
          ]),
        ]),
      );
    }

    container.appendChild(studioCard);

    // === 本卡轻量立绘库（按角色筛选） ===
    const gallerySubjects = [...new Set(galleryItems.map((it) => it.subjectName).filter(Boolean))];
    const filteredGallery = studioGalleryFilter
      ? galleryItems.filter((it) => it.subjectName === studioGalleryFilter)
      : galleryItems;

    const galleryCard = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: `本卡轻量立绘库（已收藏 ${galleryItems.length} 张 · 仅在工坊内展示）` }),
      gallerySubjects.length > 1
        ? el('div', { className: 'jh-launcher-filters' }, [
            el('button', {
              type: 'button',
              className: `jh-chip-btn${!studioGalleryFilter ? ' is-active' : ''}`,
              text: '全部角色',
              onClick: () => {
                studioGalleryFilter = '';
                render();
              },
            }),
            ...gallerySubjects.map((name) =>
              el('button', {
                type: 'button',
                className: `jh-chip-btn${studioGalleryFilter === name ? ' is-active' : ''}`,
                text: name,
                onClick: () => {
                  studioGalleryFilter = name;
                  render();
                },
              }),
            ),
          ])
        : null,
      filteredGallery.length
        ? el(
            'div',
            { className: 'jh-grid' },
            filteredGallery.slice(0, 24).map((it) =>
              el('div', { className: 'jh-mini-card' }, [
                it.imageUrl
                  ? enhanceImageEl(el('img', { src: it.imageUrl, alt: it.subjectName, className: 'jh-gallery-thumb' }), { fallbackText: `${it.subjectName || '立绘'}加载失败` })
                  : null,
                el('div', { className: 'jh-mini-title', text: it.subjectName }),
                el('div', { className: 'jh-mini-sub', text: it.styleName || it.mode }),
                el('div', { className: 'jh-row-actions' }, [
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-warn',
                    text: '移除',
                    onClick: async () => {
                      await api.media.deleteGalleryItem(it.id);
                      toast('已从本卡立绘库移除');
                      render();
                    },
                  }),
                ]),
              ]),
            ),
          )
        : el('div', { className: 'jh-muted', text: '尚未收藏立绘；在上方生成图片后点击「按角色收进本卡立绘库」即可保存。' }),
    ]);
    container.appendChild(galleryCard);

    // === 底部折叠区：高级生图渠道与旧版收编（完整参数：地址/模型/协议/宽高/步数/CFG/按任务分配） ===
    const channelLabels = {
      novel: 'NovelAI (novel)',
      openai: 'OpenAI 兼容生图 (openai)',
      comfy: 'ComfyUI 本地/远程 (comfy)',
      chatu8: 'Chatu8 兼容 API（独立接口）',
      baibai: 'Baibai 渠道 (baibai)',
    };
    const taskLabels = {
      scene: '场景绘卷',
      portrait: '人物立绘',
      relic: '器物图鉴',
      album: '手账留影',
    };
    const inputs = {};
    const taskInputs = {};
    const advancedBody = el('div', { className: 'jh-advanced-body' }, [
      el('div', {
        className: 'jh-muted',
        text: '说明：API Key 仅写入本机独立密钥仓 jinhe-os-media-secrets-v1，绝不写入导出备份、石碑码或诊断医生日志。',
      }),
      legacyCheck?.detected
        ? el('div', {
            className: 'jh-kv',
            text: `检测到《金河县的精神小妹们》旧配置，只读收编绝不修改原件。${legacyAdoptedAt ? '（已收编过）' : ''}`,
          })
        : null,
      el('div', { className: 'jh-row-actions' }, [
        legacyCheck?.detected
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-primary',
              text: '一键只读收编旧配置（自动剥离密钥入独立仓）',
              onClick: async () => {
                const r = await api.media.adoptLegacyCounty();
                if (!r.ok) {
                  toast(r.error.message, 'error');
                  return;
                }
                toast(
                  `收编完成：渠道密钥 ${r.data.stats.adoptedChannelKeys} 项、AI 预设 ${r.data.stats.presetCount} 项、画风 ${r.data.stats.styleCount} 项`,
                );
                render();
              },
            })
          : null,
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: `日常/瑟瑟快切：当前【${config.sceneSwitch.current === 'nsfw' ? '瑟瑟' : '日常'}】`,
          onClick: async () => {
            const nextMode = config.sceneSwitch.current === 'nsfw' ? 'daily' : 'nsfw';
            await api.media.configure({ sceneSwitch: { enabled: true, current: nextMode } });
            toast(`已切换场景档位至：${nextMode === 'nsfw' ? '瑟瑟' : '日常'}`);
            render();
          },
        }),
      ]),
    ]);

    for (const cid of MEDIA_CHANNELS) {
      const ch = config.channels[cid];
      const isNai = cid === 'novel';
      const baseIn = el('input', {
        type: 'text',
        className: 'jh-input',
        value: ch.base,
        placeholder: isNai ? 'NAI 接口地址（官方或反代，留空前请填完整地址）' : '接口地址 Base URL',
      });
      const listId = `jh-media-models-${cid}`;
      const modelOptions = isNai
        ? []
        : (fetchedMediaModels[cid] || []).map((m) => el('option', { value: m }));
      const modelIn = el('input', {
        type: 'text',
        className: 'jh-input',
        ...(isNai ? {} : { list: listId }),
        value: ch.model,
        placeholder: isNai ? '自定义 NAI 模型 ID（如 nai-diffusion-5-full）' : '模型名 Model',
      });
      const modelList = isNai ? null : el('datalist', { id: listId }, modelOptions);
      let naiModelSel = null;
      let naiModelHint = null;
      if (isNai) {
        const knownNai = NAI_MODELS.some((m) => m.id === ch.model);
        const describeNaiModel = (id) => {
          if (/^nai-diffusion-5(?:-|$)/i.test(id)) return 'V5 系列：支持多角色分轨（Character 1 Prompt | centers: B3），自动关闭 V3 SMEA';
          if (/^nai-diffusion-4-5-(?:full|curated)$/i.test(id)) return 'V4.5 系列：支持多角色分轨与精准参考，推荐默认档';
          if (/^nai-diffusion-4(?:-|$)/i.test(id)) return 'V4 系列：支持多角色分轨（Character 1 Prompt），自动关闭 V3 SMEA';
          if (/^nai-diffusion-(?:furry-)?3$/i.test(id)) return 'V3 系列：经典动画/兽人模型，支持 SMEA / SMEA DYN 增强';
          return '自定义 NAI 模型 ID：将按输入值直发给接口';
        };
        naiModelHint = el('div', { className: 'jh-muted', text: describeNaiModel(ch.model || 'nai-diffusion-4-5-full') });
        naiModelSel = el(
          'select',
          {
            className: 'jh-select',
            'aria-label': 'NovelAI 模型选择',
            onChange: () => {
              if (naiModelSel.value === '__custom__') {
                modelIn.style.display = '';
                modelIn.focus();
              } else {
                modelIn.value = naiModelSel.value;
                modelIn.style.display = 'none';
              }
              naiModelHint.textContent = describeNaiModel(modelIn.value);
            },
          },
          [
            ...NAI_MODELS.map((m) =>
              el('option', { value: m.id, text: `${m.label} (${m.id})`, selected: (ch.model || 'nai-diffusion-4-5-full') === m.id }),
            ),
            el('option', { value: '__custom__', text: '自定义模型 ID（手动填写）', selected: Boolean(ch.model && !knownNai) }),
          ],
        );
        if (knownNai || !ch.model) {
          if (!ch.model) modelIn.value = 'nai-diffusion-4-5-full';
          modelIn.style.display = 'none';
        }
        modelIn.addEventListener('input', () => {
          naiModelHint.textContent = describeNaiModel(modelIn.value);
        });
      }
      const keyIn = el('input', {
        type: 'password',
        className: 'jh-input',
        placeholder: keyPresence.channels[cid]
          ? '密钥已保存（留空不变）'
          : isNai
            ? 'NovelAI Persistent API Token (pst-...)'
            : '可选 API Key',
      });
      const eyeBtn = el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-mini',
        text: '显',
        title: '切换显示/隐藏密钥',
        onClick: () => {
          const show = keyIn.type === 'password';
          keyIn.type = show ? 'text' : 'password';
          eyeBtn.textContent = show ? '隐' : '显';
        },
      });
      const methodSel = el(
        'select',
        { className: 'jh-select', 'aria-label': `${cid} 请求协议` },
        [
          el('option', { value: 'image', text: '标准生图 (/images)', selected: ch.method !== 'chat' }),
          el('option', { value: 'chat', text: '对话多模态 (/chat)', selected: ch.method === 'chat' }),
        ],
      );
      const widthIn = el('input', { type: 'number', className: 'jh-input', min: 256, max: 2048, step: 64, value: String(ch.width ?? 832) });
      const heightIn = el('input', { type: 'number', className: 'jh-input', min: 256, max: 2048, step: 64, value: String(ch.height ?? 1216) });
      const stepsIn = el('input', { type: 'number', className: 'jh-input', min: 1, max: 60, value: String(ch.steps ?? 28) });
      const scaleIn = el('input', { type: 'number', className: 'jh-input', min: 1, max: 30, step: 0.5, value: String(ch.scale ?? (isNai ? 5.5 : 6)) });

      const artistIn = el('textarea', {
        className: 'jh-textarea',
        rows: 2,
        placeholder: isNai
          ? '画师串（Artist Tags，如 {artist:wlop}, [[artist:ask]], 1.5::artist:xxx::；自动拼在正向最前）'
          : '可选画师串 / 风格前缀（自动拼在正向最前）',
      });
      artistIn.value = ch.artistPrompt || '';
      const posIn = el('textarea', {
        className: 'jh-textarea',
        rows: 2,
        placeholder: isNai
          ? '固定正向 / 质量词（如 best quality, amazing quality, very aesthetic, absurdres）'
          : '固定正向提示词 / 质量词（每次生图自动附加）',
      });
      posIn.value = ch.positivePrompt || '';
      const negIn = el('textarea', {
        className: 'jh-textarea',
        rows: 2,
        placeholder: isNai
          ? '固定负向 / UC 词（如 lowres, worst quality, bad anatomy, bad hands...）'
          : '固定负向提示词（每次生图自动附加）',
      });
      negIn.value = ch.negativePrompt || '';

      let naiControls = null;
      let naiBlock = null;
      if (isNai) {
        const samplerSel = el(
          'select',
          { className: 'jh-select', 'aria-label': 'NAI 采样器' },
          NAI_SAMPLERS.map((s) => el('option', { value: s.id, text: s.label, selected: (ch.sampler || 'k_euler_ancestral') === s.id })),
        );
        const schedSel = el(
          'select',
          { className: 'jh-select', 'aria-label': 'NAI 噪声调度' },
          NAI_NOISE_SCHEDULES.map((s) => el('option', { value: s.id, text: s.label, selected: (ch.noiseSchedule || 'karras') === s.id })),
        );
        const ucSel = el(
          'select',
          { className: 'jh-select', 'aria-label': 'NAI UC 预设' },
          [
            el('option', { value: '0', text: '重度 (Heavy)', selected: (ch.ucPreset ?? 0) === 0 }),
            el('option', { value: '1', text: '轻度 (Light)', selected: ch.ucPreset === 1 }),
            el('option', { value: '2', text: '仅人像 (Human)', selected: ch.ucPreset === 2 }),
            el('option', { value: '3', text: '关闭 (None)', selected: ch.ucPreset === 3 }),
          ],
        );
        const rescaleIn = el('input', {
          type: 'number',
          className: 'jh-input',
          min: 0,
          max: 1,
          step: 0.05,
          value: String(ch.cfgRescale ?? 0),
        });
        const smChk = el('input', { type: 'checkbox', checked: Boolean(ch.sm) });
        const smDynChk = el('input', { type: 'checkbox', checked: Boolean(ch.smDyn) });
        const decrispChk = el('input', { type: 'checkbox', checked: Boolean(ch.dynamicThresholding) });
        const qualityChk = el('input', { type: 'checkbox', checked: ch.qualityToggle !== false });

        naiControls = { samplerSel, schedSel, ucSel, rescaleIn, smChk, smDynChk, decrispChk, qualityChk };
        naiBlock = el('div', { className: 'jh-nai-block' }, [
          naiModelHint,
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-mini',
              text: '填入酒馆常用 NAI 正负向与参数',
              onClick: () => {
                if (!baseIn.value.trim()) baseIn.value = 'https://image.novelai.net';
                if (!modelIn.value.trim()) {
                  modelIn.value = 'nai-diffusion-4-5-full';
                  if (naiModelSel) naiModelSel.value = 'nai-diffusion-4-5-full';
                }
                if (!posIn.value.trim()) posIn.value = NAI_DEFAULT_QUALITY_PROMPT;
                if (!negIn.value.trim()) negIn.value = NAI_DEFAULT_NEGATIVE_PROMPT;
                samplerSel.value = 'k_euler_ancestral';
                schedSel.value = 'karras';
                widthIn.value = '832';
                heightIn.value = '1216';
                stepsIn.value = '28';
                scaleIn.value = '5.5';
                rescaleIn.value = '0';
                qualityChk.checked = true;
                toast('已填入酒馆常用 NAI 质量词、负向防崩词与推荐采样参数（点下方保存生效；注意浏览器直连官方域名可能受 CORS 限制，建议填支持跨域的反代/中转并核对所选模型名）');
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-mini',
              text: '832×1216 竖',
              onClick: () => {
                widthIn.value = '832';
                heightIn.value = '1216';
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-mini',
              text: '1216×832 横',
              onClick: () => {
                widthIn.value = '1216';
                heightIn.value = '832';
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-mini',
              text: '1024×1024 方',
              onClick: () => {
                widthIn.value = '1024';
                heightIn.value = '1024';
              },
            }),
          ]),
          el('div', { className: 'jh-param-grid' }, [
            el('label', { className: 'jh-param-field' }, [el('span', { text: '采样器 Sampler' }), samplerSel]),
            el('label', { className: 'jh-param-field' }, [el('span', { text: '噪声调度 Schedule' }), schedSel]),
            el('label', { className: 'jh-param-field' }, [el('span', { text: 'UC 预设档位' }), ucSel]),
            el('label', { className: 'jh-param-field' }, [el('span', { text: 'CFG Rescale (0~1)' }), rescaleIn]),
          ]),
          el('div', { className: 'jh-row-actions' }, [
            el('label', { className: 'jh-check-inline' }, [qualityChk, el('span', { text: '自动质量词' })]),
            el('label', { className: 'jh-check-inline' }, [smChk, el('span', { text: 'SMEA (V3)' })]),
            el('label', { className: 'jh-check-inline' }, [smDynChk, el('span', { text: 'SMEA DYN (V3)' })]),
            el('label', { className: 'jh-check-inline' }, [decrispChk, el('span', { text: 'Decrisp 防过曝' })]),
          ]),
        ]);
      }

      const isComfy = cid === 'comfy';
      let comfyControls = null;
      let comfyBlock = null;
      if (isComfy) {
        comfyControls = createComfyControls({el,ch,baseIn,modelIn,modelList,keyIn});
        comfyBlock = comfyControls.block;
      }
      inputs[cid] = { baseIn, modelIn, keyIn, methodSel, widthIn, heightIn, stepsIn, scaleIn, artistIn, posIn, negIn, naiControls, comfyControls };
      advancedBody.appendChild(
        el('div', { className: 'jh-stone-item' }, [
          el('div', { className: 'jh-setting-row' }, [
            el('span', { className: 'jh-stone-head', text: channelLabels[cid] }),
            el('div', { className: 'jh-row-actions' }, [
              el('span', { className: `jh-status-pill${keyPresence.channels[cid] ? ' is-ok' : ''}`, text: keyPresence.channels[cid] ? 'Key 已配' : isComfy ? '本地免 Key' : '未配 Key' }),
              cid === 'openai'
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-mini',
                    text: '拉取模型',
                    onClick: async () => {
                      const r = await api.media.fetchChannelModels?.({
                        baseUrl: baseIn.value,
                        channelId: cid,
                        apiKey: keyIn.value.trim(),
                      });
                      if (!r?.ok) {
                        toast(r?.error?.message || '拉取模型失败', 'error');
                      } else {
                        fetchedMediaModels[cid] = r.data.models || [];
                        openMediaAdvanced = true;
                        toast(`已拉取 ${fetchedMediaModels[cid].length} 个模型（${r.data.latencyMs}ms）`);
                        render();
                      }
                    },
                  })
                : null,
              keyPresence.channels[cid]
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-mini',
                    text: '清除 Key',
                    onClick: async () => {
                      openMediaAdvanced = true;
                      await api.media.configure({}, { channels: { [cid]: '' } });
                      toast(`已清除 ${channelLabels[cid]} 的 API Key`);
                      render();
                    },
                  })
                : null,
            ]),
          ]),
          el('div', { className: 'jh-inline-form' }, isNai ? [baseIn, naiModelSel, modelIn] : [baseIn, modelIn, modelList]),
          el('div', { className: 'jh-secret-row' }, [keyIn, eyeBtn]),
          el('div', { className: 'jh-param-grid' }, [
            !isNai && !isComfy ? el('label', { className: 'jh-param-field' }, [el('span', { text: '请求协议' }), methodSel]) : null,
            el('label', { className: 'jh-param-field' }, [el('span', { text: '默认宽 (px)' }), widthIn]),
            el('label', { className: 'jh-param-field' }, [el('span', { text: '默认高 (px)' }), heightIn]),
            el('label', { className: 'jh-param-field' }, [el('span', { text: '步数 Steps' }), stepsIn]),
            el('label', { className: 'jh-param-field' }, [el('span', { text: '引导 CFG' }), scaleIn]),
          ]),
          naiBlock,
          comfyBlock,
          cid === 'chatu8' ? el('div',{className:'jh-muted',text:'这里需要能直接返回图片的完整接口地址。要使用智绘姬的 ComfyUI，请在上方 ComfyUI 栏点击「读取智绘姬配置」。'}) : null,
          el('label', { className: 'jh-param-field' }, [el('span', { text: isNai ? '画师串（Artist Tags）' : '画师串 / 风格前缀（可选）' }), artistIn]),
          el('label', { className: 'jh-param-field' }, [el('span', { text: isNai ? '固定正向提示词 / 质量词' : '固定正向提示词（可选）' }), posIn]),
          el('label', { className: 'jh-param-field' }, [el('span', { text: isNai ? '固定负向提示词 / UC 词' : '固定负向提示词（可选）' }), negIn]),
        ]),
      );
    }

    const taskGrid = el('div', { className: 'jh-param-grid' });
    for (const job of MEDIA_JOBS) {
      const cur = config.tasks?.[job]?.channel || '';
      const sel = el(
        'select',
        { className: 'jh-select' },
        [
          el('option', { value: '', text: '跟随当前渠道', selected: !cur }),
          ...MEDIA_CHANNELS.map((cid) => el('option', { value: cid, text: channelLabels[cid], selected: cur === cid })),
        ],
      );
      taskInputs[job] = sel;
      taskGrid.appendChild(el('label', { className: 'jh-param-field' }, [el('span', { text: `${taskLabels[job] || job}默认渠道` }), sel]));
    }
    advancedBody.appendChild(
      el('div', { className: 'jh-stone-item' }, [
        el('div', { className: 'jh-stone-head', text: '按生图任务分配默认渠道（可选）' }),
        taskGrid,
      ]),
    );

    advancedBody.appendChild(
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '保存五渠道生图设置',
          onClick: async () => {
            try { inputs.comfy?.comfyControls?.validate(); }
            catch(err) { toast(err.message,'error'); return; }
            const channelsPatch = {};
            const channelKeysPatch = {};
            const tasksPatch = {};
            for (const cid of MEDIA_CHANNELS) {
              const item = inputs[cid];
              const nc = item.naiControls;
              channelsPatch[cid] = {
                ...config.channels[cid],
                base: item.baseIn.value,
                model: item.modelIn.value,
                method: item.methodSel.value === 'chat' ? 'chat' : 'image',
                width: Number(item.widthIn.value) || 832,
                height: Number(item.heightIn.value) || 1216,
                steps: Number(item.stepsIn.value) || 28,
                scale: Number(item.scaleIn.value) || (cid === 'novel' ? 5.5 : 6),
                artistPrompt: item.artistIn.value,
                positivePrompt: item.posIn.value,
                negativePrompt: item.negIn.value,
                ...(nc
                  ? {
                      sampler: nc.samplerSel.value,
                      noiseSchedule: nc.schedSel.value,
                      ucPreset: Number(nc.ucSel.value),
                      cfgRescale: Number(nc.rescaleIn.value) || 0,
                      sm: nc.smChk.checked,
                      smDyn: nc.smDynChk.checked,
                      dynamicThresholding: nc.decrispChk.checked,
                      qualityToggle: nc.qualityChk.checked,
                    }
                  : {}),
                ...(item.comfyControls
                  ? {
                      useStProxy: item.comfyControls.stProxyChk.checked,
                      comfyWorkflow: item.comfyControls.wfArea.value.trim(),
                    }
                  : {}),
              };
              if (!item.keyIn.disabled && item.keyIn.value.trim()) {
                channelKeysPatch[cid] = item.keyIn.value.trim();
              }
            }
            for (const job of MEDIA_JOBS) {
              tasksPatch[job] = { ...(config.tasks?.[job] || {}), channel: taskInputs[job].value };
            }
            openMediaAdvanced = true;
            const saved=await api.media.configure({ enabled: true, channels: channelsPatch, tasks: tasksPatch }, { channels: channelKeysPatch });
            if (!saved?.ok) {toast(saved?.error?.message||'生图设置未保存','error');return;}
            toast('五渠道生图设置已保存（含画师串、正负向与 NAI 参数，Key 已入独立密钥仓）');
            render();
          },
        }),
      ]),
    );

    const detailsBox = el(
      'details',
      {
        id: 'jh-media-advanced-box',
        className: 'jh-card jh-guide-box',
        open: openMediaAdvanced || false,
        onToggle: (e) => {
          openMediaAdvanced = Boolean(e.currentTarget?.open);
        },
      },
      [
        el('summary', { className: 'jh-guide-summary', text: '⚙️ 高级生图渠道与旧版收编（五渠道参数 / 协议与尺寸 / 任务路由 / 旧卡收编）' }),
        advancedBody,
      ],
    );
    container.appendChild(detailsBox);
  }

  let behaviorEditScope = 'global';

  async function renderSettings(container) {
    const sess = getSession();
    const settings = await api.store.getSettings();
    const behRes = await api.behavior.get({
      cardId: sess.cardId,
      chatKey: sess.chatKey,
      branchKey: sess.branchKey,
    });
    const eff = behRes.data.effective;
    const modeInfo = api.behavior.modeInfo;

    if (behaviorEditScope === 'card' && !sess.cardId) behaviorEditScope = 'global';
    if (behaviorEditScope === 'session' && (!sess.cardId || !sess.chatKey)) behaviorEditScope = 'global';

    const scopeChoices = [
      { id: 'global', label: '全局默认' },
      ...(sess.cardId ? [{ id: 'card', label: `按卡覆盖（${sess.meta?.title || sess.cardId}）` }] : []),
      ...(sess.cardId && sess.chatKey ? [{ id: 'session', label: `按存档覆盖（${sess.branchKey || 'b.main'}）` }] : []),
    ];

    const scopeSelect = el(
      'select',
      {
        className: 'jh-select',
        onChange: () => {
          behaviorEditScope = scopeSelect.value;
          render();
        },
      },
      scopeChoices.map((opt) =>
        el('option', {
          value: opt.id,
          text: opt.label,
          selected: opt.id === behaviorEditScope,
        }),
      ),
    );

    const modeSelect = el(
      'select',
      {
        className: 'jh-select',
        onChange: async () => {
          await api.behavior.configure({
            scope: behaviorEditScope,
            cardId: sess.cardId,
            chatKey: sess.chatKey,
            branchKey: sess.branchKey,
            patch: { memoryMode: modeSelect.value },
          });
          toast(`已切换金河记忆模式为：${modeInfo[modeSelect.value]?.label || modeSelect.value}`);
          render();
        },
      },
      api.behavior.modes.map((m) =>
        el('option', {
          value: m,
          text: modeInfo[m]?.label || m,
          selected: m === eff.memoryMode,
        }),
      ),
    );

    const switchRows = [
      { key: 'autoSummarize', label: '自动补记近期细节（结构化记忆表）', val: eff.switches.autoSummarize },
      { key: 'autoFold', label: '自动收卷历史消息（生成副本软收卷）', val: eff.switches.autoFold },
      { key: 'autoRecallChronicles', label: '自动注入结构化记忆（按预算分层）', val: eff.switches.autoRecallChronicles },
      { key: 'unifiedBubbles', label: '统一气泡渲染（仅声明 bubbles 的卡）', val: eff.switches.unifiedBubbles },
    ];

    const compatCard = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '兼容与行为设置（仅管理金河自身开关）' }),
      el('div', {
        className: 'jh-muted',
        text: '外部记忆插件、生图插件、原卡控制台/手机/状态栏默认全部保留，绝不自动隐藏或强行接管。',
      }),
      el('div', { className: 'jh-setting-row' }, [
        el('span', { text: '生效范围' }),
        scopeSelect,
      ]),
      el('div', { className: 'jh-setting-row' }, [
        el('span', { text: '金河记忆模式' }),
        modeSelect,
      ]),
      el('div', {
        className: 'jh-muted',
        text: modeInfo[eff.memoryMode]?.desc || '',
      }),
      ...switchRows.map((sw) =>
        el('div', { className: 'jh-setting-row' }, [
          el('span', { text: sw.label }),
          el('button', {
            type: 'button',
            className: `jh-btn${sw.val ? ' jh-btn-primary' : ''}`,
            text: sw.val ? '已开启' : '已关闭',
            onClick: async () => {
              await api.behavior.configure({
                scope: behaviorEditScope,
                cardId: sess.cardId,
                chatKey: sess.chatKey,
                branchKey: sess.branchKey,
                patch: { switches: { [sw.key]: !sw.val } },
              });
              toast(`${sw.label}：${!sw.val ? '已开启' : '已关闭'}`);
              render();
            },
          }),
        ]),
      ),
      el('div', { className: 'jh-setting-row' }, [
        el('span', { text: '原卡兼容：保留原卡控制台 / 手机 / 状态栏' }),
        el('button', {
          type: 'button',
          className: `jh-btn${eff.preserveOriginalCardUI ? ' jh-btn-primary' : ''}`,
          text: eff.preserveOriginalCardUI ? '已保留（默认）' : '已关闭保留',
          onClick: async () => {
            const nextKeep = !eff.preserveOriginalCardUI;
            await api.behavior.configure({
              scope: behaviorEditScope,
              cardId: sess.cardId,
              chatKey: sess.chatKey,
              branchKey: sess.branchKey,
              patch: { preserveOriginalCardUI: nextKeep },
            });
            toast(nextKeep ? '已明确保留原卡控制台、手机与状态栏' : '已更新原卡兼容偏好');
            render();
          },
        }),
      ]),
      ...(behaviorEditScope !== 'global'
        ? [
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn',
                text: behaviorEditScope === 'session' ? '清除本存档覆盖（回退上级）' : '清除本卡覆盖（回退全局）',
                onClick: async () => {
                  await api.behavior.clearOverride({
                    scope: behaviorEditScope,
                    cardId: sess.cardId,
                    chatKey: sess.chatKey,
                    branchKey: sess.branchKey,
                  });
                  toast('已清除当前作用域覆盖');
                  render();
                },
              }),
            ]),
          ]
        : []),
    ]);

    container.appendChild(compatCard);

    // 1.5 模型与生图配置总览直达卡片
    const [scribeSummaryRes, mediaSummaryRes] = await Promise.all([
      api.chronicle.getAssistantStatus(),
      api.media.getStatus(),
    ]);
    const scribeSlots = scribeSummaryRes?.data?.config?.slots || {};
    const enabledSlotsCount = Object.values(scribeSlots).filter((s) => s?.enabled).length;
    const scribeHasKey = Boolean(scribeSummaryRes?.data?.keyPresence?.primary) ||
      Object.entries(scribeSummaryRes?.data?.keyPresence || {}).some(([k, v]) => k !== 'primary' && v);
    const mediaChannelsCfg = mediaSummaryRes?.data?.config?.channels || {};
    const configuredMediaCount = MEDIA_CHANNELS.filter((cid) => Boolean(mediaChannelsCfg[cid]?.base || mediaSummaryRes?.data?.keyPresence?.channels?.[cid])).length;

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '模型与生图配置总览' }),
        el('div', {
          className: 'jh-kv',
          text: `文房副手：已启用 ${enabledSlotsCount}/4 槽（密钥：${scribeHasKey ? '已配' : '纯本地兜底'}） · 独立生图渠道：已配 ${configuredMediaCount}/5 路`,
        }),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '配置文房副手（文本 / 向量 / 重排）',
            onClick: () => {
              activeTab = 'chronicle';
              pendingScrollTargetId = 'jh-scribe-config-box';
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '配置生图渠道与参数（五渠道 / 协议 / 尺寸）',
            onClick: () => {
              mediaSubView = 'studio';
              activeTab = 'media';
              openMediaAdvanced = true;
              pendingScrollTargetId = 'jh-media-advanced-box';
              render();
            },
          }),
        ]),
      ]),
    );

    // 2. 轻拟音氛围开关（默认静音，0 大文件）
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '轻拟音氛围总线（纯 Web Audio 合成 · 零音频大文件）' }),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: `jh-btn${settings.soundEnabled ? ' jh-btn-primary' : ''}`,
            text: settings.soundEnabled ? '轻拟音：已开启' : '轻拟音：已静音（默认）',
            onClick: async () => {
              const nextOn = !settings.soundEnabled;
              await api.sound.setEnabled(nextOn);
              if (nextOn) api.sound.play('seal');
              toast(nextOn ? '已开启轻拟音（落印/翻页/启封/银簪）' : '已切换为静音');
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '试听落印声',
            onClick: () => api.sound.play('seal'),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '试听银簪声',
            onClick: () => api.sound.play('relic'),
          }),
        ]),
      ]),
    );

    await renderDirector(container);
  }

  async function renderPawnshop(container) {
    const sess = getSession();
    // 信诚跨界当铺（严格服从乱红总闸，大学 0 阶段绝不剧透）
    const pawnRes = await api.pawnshop.inspect({
      cardId: sess.cardId,
      chatKey: sess.chatKey || 'standalone',
      branchKey: sess.branchKey || 'b.main',
      campusStage: sess.campusStage ?? 0,
      luanhongUnlocked: Boolean(sess.luanhongUnlocked),
    });
    if (!pawnRes.ok) return;
    const pawn = pawnRes.data;
    const pawnBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: pawn.shopTitle }),
      el('div', {
        className: 'jh-muted',
        text: pawn.unlocked
          ? `掌柜：${pawn.keeperAlias} ｜ 仅串联真实跨世凭条与旧物留底，绝不直接发放现金或超模装备。`
          : `当前处于静默封印状态（${pawn.sealedReason}），未满足本卡揭示条件前不展开任何跨界剧透。`,
      }),
    ]);
    if (pawn.unlocked) {
      if (!pawn.items.length) {
        pawnBox.appendChild(el('div', { className: 'jh-muted', text: '柜中尚无已留痕的跨世重器凭条。' }));
      } else {
        for (const it of pawn.items) {
          pawnBox.appendChild(
            el('div', { className: 'jh-stone-item' }, [
              el('div', { className: 'jh-stone-head', text: `${it.name}（${it.owner} · ${it.state}）` }),
              el('div', { className: 'jh-muted', text: it.voucherText }),
            ]),
          );
        }
      }
    }
    container.appendChild(pawnBox);

  }

  async function renderWorkshop(container) {
    const sess = getSession();
    const [packsRes, demosRes, activeRes, stones] = await Promise.all([
      api.packs.list(),
      Promise.resolve(api.packs.listOfficialDemos()),
      api.packs.getActiveContent({ cardId: sess.cardId }),
      api.store.listStones(),
    ]);
    const packs = packsRes.data || [];
    const demos = demosRes.data || [];
    const active = activeRes.data || { enabledPackCount: 0, places: [], styles: [], presetStoneCodes: [], dialects: [], events: [] };
    const installedIds = new Set(packs.map((p) => p.packId));

    // 顶部大白话用途与安全红线说明
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '金河创意工坊 · 纯数据扩展包（热插拔 · 零脚本安全红线）' }),
        el('div', {
          className: 'jh-muted',
          text: '扩展包（.jinhe-pack.json）仅包含纯数据，绝不含任何可执行脚本或提示词注入。启用后立即真实生效：地标直达「万世舆图」、画风直达「立绘与场景工坊」、示范石碑支持一键导入收藏、方言与民俗事件按需供给。',
        }),
        el('div', {
          className: 'jh-kv',
          text: `当前生效汇总：已启用 ${active.enabledPackCount} 包 ｜ 舆图地标 +${active.places.length} ｜ 工坊画风 +${active.styles.length} ｜ 示范石碑 ${active.presetStoneCodes.length} ｜ 方言 ${active.dialects.length} / 事件 ${active.events.length}`,
        }),
      ]),
    );

    // 内置 3 个一键可装官方示范包
    const demoBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '官方示范包（一键安装体验真实联动）' }),
    ]);
    for (const demo of demos) {
      const isInstalled = installedIds.has(demo.packId);
      demoBox.appendChild(
        el('div', { className: 'jh-launcher-chat-row' }, [
          el('div', { className: 'jh-launcher-chat-info' }, [
            el('div', { className: 'jh-launcher-chat-name', text: demo.title }),
            el('div', { className: 'jh-muted', text: demo.summary }),
          ]),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${isInstalled ? '' : ' jh-btn-primary'}`,
            text: isInstalled ? '已安装（重装）' : '一键安装',
            onClick: async () => {
              const r = await api.packs.installOfficialDemo(demo.packId);
              if (!r.ok) {
                toast(r.error?.message || '安装失败', 'error');
                return;
              }
              api.sound.play('seal');
              toast(`已安装官方示范包「${demo.title}」，对应地标/画风/石碑已生效`);
              render();
            },
          }),
        ]),
      );
    }
    container.appendChild(demoBox);

    // 已安装扩展包管理 + 手动粘贴安装
    const packTextarea = el('textarea', {
      className: 'jh-textarea',
      rows: 3,
      placeholder: '粘贴自定义 .jinhe-pack.json 纯数据扩展包 JSON（严禁脚本与提示词注入，上限 256 KiB）',
    });
    const packBox = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: `已安装扩展包（${packs.length} 个）与手动导入` }),
      packTextarea,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '校验并安装扩展包',
          onClick: async () => {
            const r = await api.packs.install(packTextarea.value);
            if (!r.ok) {
              toast(`扩展包拒绝 [${r.error.code}]：${r.error.message}`, 'error');
              return;
            }
            packTextarea.value = '';
            api.sound.play('seal');
            toast(`已安装纯数据扩展包：${r.data.title}`);
            render();
          },
        }),
      ]),
    ]);
    for (const p of packs) {
      const enabled = p.enabled !== false;
      const statsText = `地标 ${(p.places || []).length} · 画风 ${(p.styles || []).length} · 石碑 ${(p.presetStoneCodes || []).length} · 方言 ${(p.dialects || []).length} · 事件 ${(p.events || []).length}`;
      packBox.appendChild(
        el('div', { className: 'jh-launcher-chat-row' }, [
          el('div', { className: 'jh-launcher-chat-info' }, [
            el('div', {
              className: 'jh-launcher-chat-name',
              text: `${p.title}（${enabled ? '已启用' : '已停用'}）`,
            }),
            el('div', { className: 'jh-muted', text: `${p.author || '创作者'} · v${p.packVersion} · ${statsText}` }),
          ]),
          el('div', { className: 'jh-row-actions' }, [
            ...(p.presetStoneCodes || []).length > 0
              ? [
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-primary',
                    text: '一键导入示范石碑',
                    onClick: async () => {
                      let imported = 0;
                      for (const code of p.presetStoneCodes || []) {
                        const ir = await api.heritage.import(code);
                        if (ir.ok) imported += 1;
                      }
                      toast(`已从「${p.title}」导入 ${imported} 枚示范石碑至万世留痕收藏库`);
                      render();
                    },
                  }),
                ]
              : [],
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: enabled ? '停用' : '启用',
              onClick: async () => {
                await api.packs.toggle(p.packId, !enabled);
                toast(`${enabled ? '已停用' : '已启用'}扩展包：${p.title}`);
                render();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-warn',
              text: '卸载',
              onClick: async () => {
                await api.packs.remove(p.packId);
                toast(`已卸载扩展包：${p.title}`);
                render();
              },
            }),
          ]),
        ]),
      );
    }
    container.appendChild(packBox);

    // 一键打包导出我的扩展包
    const exportTitleIn = el('input', {
      type: 'text',
      className: 'jh-input',
      value: '我的金河风物分享包',
      placeholder: '自定义扩展包标题',
    });
    const exportAuthorIn = el('input', {
      type: 'text',
      className: 'jh-input',
      value: '金河旅人',
      placeholder: '作者署名',
    });
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '一键打包导出我的扩展包（.jinhe-pack.json）' }),
        el('div', {
          className: 'jh-muted',
          text: `自动打包本机前 ${Math.min(5, stones.length)} 枚已收藏石碑与当前启用风物画风，绝不含任何 API Key 或私人聊天记录。`,
        }),
        el('div', { className: 'jh-inline-form' }, [exportTitleIn, exportAuthorIn]),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '一键打包导出 .jinhe-pack.json',
            onClick: async () => {
              const r = await api.packs.exportCustomPack({
                title: exportTitleIn.value.trim() || '我的金河风物分享包',
                author: exportAuthorIn.value.trim() || '金河旅人',
                presetStoneCodes: (stones || []).slice(0, 5).map((s) => s.code).filter(Boolean),
                places: active.places.slice(0, 10),
                styles: active.styles.slice(0, 6),
              });
              if (!r.ok) {
                toast(r.error?.message || '打包导出失败', 'error');
                return;
              }
              const blob = new Blob([r.data.json], { type: 'application/json;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = el('a', { href: url, download: r.data.filename });
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              toast(`已导出自定义扩展包：${r.data.filename}`);
            },
          }),
        ]),
      ]),
    );
  }

  async function render() {
    if (rootOverlay && rootOverlay.hidden) return;
    ensureOverlay();
    if (rootOverlay.hidden) return;
    const mySeq = ++renderSeq;
    const capabilities = api.currentCapabilities();
    activeTab = normalizeActiveTabV3(activeTab, capabilities);
    const primaryGroup = resolvePrimaryForTab(activeTab);
    const subTabs = resolveVisibleSubTabs(primaryGroup.id, capabilities).filter(
      (t) => !t.feature || capabilities.includes(t.feature),
    );

    const nav = rootOverlay.querySelector('.jh-tabs');
    const subSig = `${primaryGroup.id}:${subTabs.map((t) => t.id).join('|')}`;
    if (nav.dataset.layout !== subSig) {
      nav.replaceChildren(...subTabs.map((t) => el('button', {
        type: 'button', className: 'jh-tab', role: 'tab',
        dataset: { tab: t.id }, text: t.label, title:hints[t.id],
        onClick: () => { activeTab = t.id; render(); },
      })));
      nav.dataset.layout = subSig;
    }
    nav.hidden = subTabs.length <= 1;
    nav.querySelectorAll('.jh-tab').forEach((b) => {
      const selected = b.dataset.tab === activeTab;
      b.classList.toggle('is-active', selected);
      b.setAttribute('aria-selected', String(selected));
    });

    const primaryNav = rootOverlay.querySelector('.jh-primary-nav');
    if (primaryNav && primaryNav.dataset.built !== '1') {
      primaryNav.replaceChildren(...PRIMARY_NAV_V3.map((g) => el('button', {
        type: 'button',
        className: 'jh-primary-tab',
        dataset: { primary: g.id },
        text: g.label,
        title: hints[g.defaultTab],
        onClick: () => {
          activeTab = g.defaultTab;
          render();
        },
      })));
      primaryNav.dataset.built = '1';
    }
    if (primaryNav) {
      primaryNav.querySelectorAll('.jh-primary-tab').forEach((b) => {
        const selected = b.dataset.primary === primaryGroup.id;
        b.classList.toggle('is-active', selected);
        b.setAttribute('aria-current', selected ? 'page' : 'false');
      });
    }

    if (activeTab !== 'scroll') revokeScrollPreview();

    // 使用离屏容器渲染完成后再原子切换，避免连点页签产生异步竞态串页
    const stage = el('div', { className: 'jh-stage-inner' });
    if (hints[activeTab]) stage.appendChild(el('div',{className:'jh-guide-note',text:hints[activeTab]}));
    if (activeTab === 'wanxiang') {
      await renderWanxiangView(stage, {
        api,
        getSession,
        onOpenPhone: (appId) => { close(); api?.openUniversalApp?.(appId || 'home'); },
        onNavigate: (targetTab) => { activeTab = targetTab; render(); },

        onOpenMediaForActor: (actor) => {
          mediaSubView = 'characters';
          studioMode = 'character';
          studioSelectedSubjectId = actor?.actorId || '';
          selectCharacterInHub(actor?.actorId || (actor?.name ? `actor:${actor.name}` : ''));
          activeTab = 'media';
          render();
        },
        onToast: toast,
      });
    } else if (activeTab === 'tingfeng') {
      await renderTingfengView(stage, {
        api,
        getSession,
        onRefresh: () => render(),
        onToast: toast,
      });
    } else if (activeTab === 'journal') {
      await renderJournalView(stage, {
        api,
        getSession,
        onNavigate: (targetTab) => { activeTab = targetTab; render(); },
        onToggleFloorIllust,
        onOpenMediaForMoment: (moment) => {
          mediaSubView = 'studio';
          studioMode = 'scene';
          studioAspect = 'landscape';
          studioSelectedSubjectId = 'scene_current';
          studioFromMoment = true;
          studioExtraPrompt = [moment?.placeName, moment?.quote || moment?.summary || moment?.title].filter(Boolean).join('，');
          studioPromptDirty = false;
          studioPositive = '';
          activeTab = 'media';
          render();
        },
        onRefresh: () => render(),
        onToast: toast,
      });
    } else if (activeTab === 'overview') await renderOverview(stage);
    else if (activeTab === 'annals') {
      await renderAnnalsPanel({
        container: stage,
        api,
        getSession,
        el,
        toast,
        onRenderRequested: () => render(),
      });
    }
    else if (activeTab === 'stones') {
      await renderStones(stage);
      if (mySeq === renderSeq) await renderCapsules(stage);
    }
    else if (activeTab === 'chronicle') await renderChronicle(stage);
    else if (activeTab === 'atlas') await renderAtlas(stage);
    else if (activeTab === 'pawnshop') await renderPawnshop(stage);
    else if (activeTab === 'workshop') await renderWorkshop(stage);
    else if (activeTab === 'scroll') await renderScroll(stage);
    else if (activeTab === 'media') await renderMedia(stage);
    else if (activeTab === 'settings') await renderSettings(stage);
    else if (activeTab === 'doctor') {
      await renderDoctor(stage);
      if (mySeq === renderSeq) await renderRadar(stage);
    }

    if (mySeq !== renderSeq) return;
    const sameTab = bodyHost.dataset?.page === activeTab;
    const prevScrollTop = sameTab ? bodyHost.scrollTop : 0;
    bodyHost.textContent = '';
    bodyHost.dataset.page = activeTab;
    while (stage.firstChild) bodyHost.appendChild(stage.firstChild);
    bodyHost.scrollTop = sameTab ? prevScrollTop : 0;
    if (pendingScrollTargetId) {
      const targetEl = bodyHost.querySelector(`#${pendingScrollTargetId}`);
      pendingScrollTargetId = '';
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    await refreshCapsule();
  }

  let lastFocusTrigger = null;

  function open(tabId) {
    if (tabId) activeTab = tabId;
    const overlay = ensureOverlay();
    if (overlay.hidden) {
      lastFocusTrigger = captureFocusTrigger();
      onLayerOpen?.();
    }
    overlay.hidden = false;
    syncOverlayViewportHeight();
    const panelEl = overlay.querySelector?.('.jh-panel');
    if (panelEl) focusContainer(panelEl);
    render();
  }

  function close() {
    revokeScrollPreview();
    pastChatsCache.clear();
    if (rootOverlay) rootOverlay.hidden = true;
    const prev = lastFocusTrigger;
    lastFocusTrigger = null;
    restoreFocus(prev);
  }

  function sessionChanged() {
    renderSeq++;
    capsuleSeq++;
    activeTab = 'overview';
    pendingConflictCode = '';
    selectedDistortionHash = null;
    pastChatsCache.clear();
    studioSubjectData = null;
    studioSubjectCacheKey = '';
    studioPositive = studioNegative = '';
    studioPromptDirty = false;
    studioPreviewUrl = '';
    studioLastResult = null;
    revokeScrollPreview();
    resetAnnalsPanelTransientState();
    if (capsuleEl) capsuleEl.hidden = true;
    if (!rootOverlay) return;
    bodyHost.replaceChildren();
    rootOverlay.querySelector('.jh-tabs').scrollLeft = 0;
    if (!rootOverlay.hidden) return render();
  }

  function openMediaForActor(actor) {
    mediaSubView = 'characters';
    studioMode = 'character';
    studioSelectedSubjectId = actor?.actorId || '';
    selectCharacterInHub(actor?.actorId || (actor?.name ? `actor:${actor.name}` : ''));
    open('media');
  }

  function openMediaForMoment(moment) {
    mediaSubView = 'studio';
    studioMode = 'scene';
    studioAspect = 'landscape';
    studioSelectedSubjectId = 'scene_current';
    studioFromMoment = true;
    studioExtraPrompt = [moment?.placeName, moment?.quote || moment?.summary || moment?.title].filter(Boolean).join('，');
    studioPromptDirty = false;
    studioPositive = '';
    open('media');
  }

  function destroy() {
    close();
    if (typeof unbindDrawerResize === 'function') {
      unbindDrawerResize();
      unbindDrawerResize = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', syncOverlayViewportHeight);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', syncOverlayViewportHeight);
      }
    }
    if (rootOverlay) {
      rootOverlay.remove();
      rootOverlay = null;
    }
    if (capsuleEl) {
      capsuleEl.remove();
      capsuleEl = null;
    }
    bodyHost = null;
  }

  return { open, close, destroy, render, refreshCapsule, sessionChanged, openMediaForActor, openMediaForMoment };
}
