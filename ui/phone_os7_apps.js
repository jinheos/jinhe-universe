/**
 * 金河宇宙 OS 7.0 (U3) · 随身机真实应用套件（纯 DOM，零 innerHTML，增量接入 ui/phone_shell.js）
 *
 * 真正把以下七大 OS 7.0 核心模块装配为随身机可交互界面，并通过 api.os7Runtime 落盘到 IDB v5：
 * 1. core/phone_pipeline.js（会话分桶存储、已读游标、双模式桌面规范）
 * 2. core/social_identity.js（一真名→多平台网名→独立头像，并入通讯录，严禁悬浮球）
 * 3. core/proactive_outreach.js（角色主动来信合同队列、0 Token 兜底、落盘未读）
 * 4. core/wallet_settlement.js（五步交易结算协调器与世界副作用校验）
 * 5. core/map_projection.js（单卡地图投影与历史地名版本展示）
 * 6. core/phone_media_suite.js（社交媒介流与离线全端搜索）
 * 7. core/app_store_and_tools.js（应用商城安装/卸载、金手指控制台、脱敏诊断 + 随身机直达天机阁）
 */

import {
  createPhoneSessionBucketStore,
  normalizeDesktopLayout,
} from '../core/phone_pipeline.js';
import {
  createSocialIdentityRegistry,
  STANDALONE_IDENTITY_FAB_ENABLED,
} from '../core/social_identity.js';
import { evaluateAndDispatchProactiveMessages } from '../core/proactive_outreach.js';
import { createLedger } from '../core/ledger_engine.js';
import {
  createSettlementCoordinator,
  createWalletWorldEffects,
} from '../core/wallet_settlement.js';
import {
  createCardMapProjection,
  resolvePlaceNameAtVersion,
} from '../core/map_projection.js';
import {
  buildPhoneSocialCardFeed,
  searchUnifiedSuiteOffline,
} from '../core/phone_media_suite.js';
import {
  buildOs7RedactedDiagnosticSnapshot,
  createAppStoreRuntime,
  createCheatConsole,
} from '../core/app_store_and_tools.js';

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'checked' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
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

export function createPhoneOs7AppController({
  api = null,
  getSession = () => ({}),
  onToast = () => {},
  onFillInput = null,
  getDoc = () => (typeof document !== 'undefined' ? document : null),
} = {}) {
  const bucketStore = createPhoneSessionBucketStore();
  const appStore = createAppStoreRuntime();
  const cheatConsole = createCheatConsole({ enabled: false, initialState: { mood: 60, stamina: 80 } });
  const worldEffects = createWalletWorldEffects();
  const os7Ledger = createLedger({
    worldId: 'jinhe.modern.campus',
    currencyId: 'modern_fen',
    initialAccounts: {
      player: { ownerId: 'player', scope: 'private', label: '随身机钱包', balanceMinor: 120000 },
      shop_nightmarket: { ownerId: 'merchant', scope: 'public', label: '河堤夜市摊', balanceMinor: 20000 },
    },
  });
  const settlement = createSettlementCoordinator({
    ledger: os7Ledger,
    worldEffects,
    cardSettler: async ({ actionId }) => ({ approved: true, txId: `os7_tx_${actionId}` }),
  });

  let identityRecords = [];
  let outreachHistory = [];
  let settlementReceipts = [];
  let hydratedScopeKey = '';

  function resolveScope() {
    const s = getSession?.() || {};
    return {
      cardId: s.cardId || 'generic',
      chatKey: s.chatKey || 'standalone',
      branchKey: s.branchKey || 'b.main',
    };
  }

  function scopeKeyOf(sc) {
    return `${sc.cardId}::${sc.chatKey}::${sc.branchKey}`;
  }

  async function hydrateFromStorage() {
    const sc = resolveScope();
    const sk = scopeKeyOf(sc);
    if (hydratedScopeKey === sk) return { ok: true, cached: true };
    hydratedScopeKey = sk;

    if (api?.os7Runtime?.getSocialIdentities) {
      try {
        const res = await api.os7Runtime.getSocialIdentities(sc);
        const recList = res?.data?.identities?.records;
        if (res?.ok && Array.isArray(recList)) {
          identityRecords = recList.map((r) => ({ ...r }));
        } else {
          identityRecords = [];
        }
      } catch {
        identityRecords = [];
      }
    }

    if (api?.os7Runtime?.getPhoneBucket) {
      try {
        const res = await api.os7Runtime.getPhoneBucket({ ...sc, bucketId: 'os7_outreach' });
        const msgList = res?.data?.bucket?.messages;
        if (res?.ok && Array.isArray(msgList)) {
          outreachHistory = msgList.map((m) => ({ ...m }));
        } else {
          outreachHistory = [];
        }
      } catch {
        outreachHistory = [];
      }
    }
    return { ok: true, hydrated: true };
  }

  async function persistIdentities() {
    const sc = resolveScope();
    if (!api?.os7Runtime?.saveSocialIdentities) return { ok: false };
    return api.os7Runtime.saveSocialIdentities({
      ...sc,
      identities: {
        records: identityRecords,
        updatedAt: new Date().toISOString(),
      },
    });
  }

  async function persistOutreachBucket() {
    const sc = resolveScope();
    if (!api?.os7Runtime?.savePhoneBucket) return { ok: false };
    return api.os7Runtime.savePhoneBucket({
      ...sc,
      bucketId: 'os7_outreach',
      bucket: {
        messages: outreachHistory,
        unreadCount: outreachHistory.filter((m) => !m.read).length,
        updatedAt: new Date().toISOString(),
      },
    });
  }

  function getExtraApps(model) {
    const unreadOutreach = outreachHistory.filter((m) => !m.read).length;
    const layoutMode = normalizeDesktopLayout(model?.desktopLayout);
    return [
      { id: 'os7_outreach', title: '主动来信', icon: '✉️', badge: unreadOutreach, builtIn: true, layoutMode },
      { id: 'os7_identities', title: '平台身份', icon: '🪪', badge: 0, builtIn: true, layoutMode },
      { id: 'os7_media', title: '全端搜索', icon: '🔎', badge: 0, builtIn: true, layoutMode },
      { id: 'os7_store', title: '应用工坊', icon: '🛍️', badge: 0, builtIn: true, layoutMode },
    ];
  }

  function renderIdentityPanel(model, doc) {
    const sc = resolveScope();
    const registry = createSocialIdentityRegistry({ cardId: sc.cardId });
    for (const rec of identityRecords) {
      registry.registerActor({ actorId: rec.actorId, realName: rec.realName });
      for (const [pid, handle] of Object.entries(rec.platformHandles || {})) {
        registry.setPlatformHandle(rec.actorId, pid, handle, { realName: rec.realName, source: 'os7' });
      }
    }

    const wrap = h(doc, 'div', { className: 'jh-phone-os7-section', dataset: { os7Module: 'social_identity' } });
    wrap.appendChild(h(doc, 'div', { className: 'jh-phone-card-title', text: '多平台网名与独立身份（已并入通讯录，无悬浮球）' }));
    wrap.appendChild(h(doc, 'div', {
      className: 'jh-phone-card-sub',
      text: `独立悬浮球状态：${STANDALONE_IDENTITY_FAB_ENABLED ? '开启' : '已关闭（统一归入通讯录）'}`,
    }));

    const firstRealActor = (Array.isArray(model?.contacts) ? model.contacts : []).find((c) => c?.name)?.name || '';
    const defaultActorName = firstRealActor || '林小桃';
    const defaultHandle = firstRealActor ? `金河_${firstRealActor}` : '河堤小桃';

    const nameInput = h(doc, 'input', { type: 'text', placeholder: '人物真名', value: defaultActorName, 'aria-label': '人物真名' });
    const platInput = h(doc, 'input', { type: 'text', placeholder: '平台（wechat/weibo/xhs）', value: 'weibo', 'aria-label': '平台标识' });
    const handleInput = h(doc, 'input', { type: 'text', placeholder: '该平台网名', value: defaultHandle, 'aria-label': '平台网名' });

    const listBox = h(doc, 'div', { className: 'jh-phone-os7-list' });
    function paintList() {
      listBox.textContent = '';
      if (identityRecords.length === 0) {
        listBox.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '尚未登记多平台网名。' }));
        return;
      }
      for (const rec of identityRecords) {
        const pairs = Object.entries(rec.platformHandles || {}).map(([p, n]) => `${p}:${n}`).join(' / ') || '仅真名';
        listBox.appendChild(h(doc, 'div', { className: 'jh-phone-os7-row' }, [
          h(doc, 'strong', { text: rec.realName }),
          h(doc, 'span', { text: ` · ${pairs}` }),
        ]));
      }
    }
    paintList();

    const saveBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '保存多平台身份',
      onClick: async () => {
        const realName = String(nameInput.value || '').trim();
        const pid = String(platInput.value || '').trim().toLowerCase();
        const handle = String(handleInput.value || '').trim();
        if (!realName || !pid || !handle) return;
        const actorId = `actor_${realName}`;
        registry.setPlatformHandle(actorId, pid, handle, { realName, source: 'os7' });
        const existing = identityRecords.find((r) => r.actorId === actorId);
        if (existing) {
          existing.realName = realName;
          existing.platformHandles = { ...(existing.platformHandles || {}), [pid]: handle };
        } else {
          identityRecords.push({ actorId, realName, platformHandles: { [pid]: handle } });
        }
        await persistIdentities();
        paintList();
        onToast(`已将「${realName}」的 ${pid} 网名「${handle}」写入本档存储`, 'info');
      },
    });

    wrap.appendChild(h(doc, 'div', { className: 'jh-phone-os7-form' }, [nameInput, platInput, handleInput, saveBtn]));
    wrap.appendChild(listBox);
    return wrap;
  }

  function renderOutreachApp(model, doc) {
    const sc = resolveScope();
    const wrap = h(doc, 'div', { className: 'jh-phone-body jh-phone-os7-app', dataset: { os7Module: 'proactive_outreach' } });
    const listBox = h(doc, 'div', { className: 'jh-phone-os7-list' });

    function paintMessages() {
      listBox.textContent = '';
      if (outreachHistory.length === 0) {
        listBox.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '暂无角色主动来信，可点击下方演练一次 0 Token 约定提醒。' }));
        return;
      }
      for (const item of outreachHistory) {
        listBox.appendChild(h(doc, 'div', { className: 'jh-phone-moment-card', dataset: { outreachId: item.id || '' } }, [
          h(doc, 'div', { className: 'jh-phone-moment-head' }, [
            h(doc, 'strong', { text: item.sender || '熟人' }),
            h(doc, 'span', { text: item.read ? '已读' : '未读' }),
          ]),
          h(doc, 'div', { className: 'jh-phone-moment-body', text: item.text || '' }),
        ]));
      }
    }
    paintMessages();

    const dispatchBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '检视并拉取角色主动来信',
      onClick: async () => {
        const realContacts = Array.isArray(model?.contacts) ? model.contacts.filter((c) => c?.name) : [];
        const leadName = realContacts[0]?.name || '林小桃';
        const leadPlace = model?.statusBar?.placeName || '河堤夜市摊';
        const res = await evaluateAndDispatchProactiveMessages({
          scopeKey: scopeKeyOf(sc),
          cardId: sc.cardId,
          currentDay: 1,
          currentFloor: 1,
          phoneOpen: true,
          proactiveEnabled: true,
          assistantEnabled: false,
          actors: [{ actorId: `actor_${leadName}`, actorName: leadName, status: 'active' }],
          todoQueue: [{
            id: `todo_${Date.now()}`,
            actorName: leadName,
            summary: realContacts.length > 0 ? `晚点在${leadPlace}碰个面` : '晚七点河堤夜市摊见面',
            dueDay: 1,
          }],
          bucketStore,
        });
        const newItems = Array.isArray(res?.dispatched) ? res.dispatched : [];
        for (const d of newItems) {
          outreachHistory.unshift({
            id: d.id || `outreach_${Date.now()}`,
            sender: d.actorName || leadName,
            text: d.text || '',
            triggerKind: d.triggerKind || 'appointment',
            read: false,
          });
        }
        await persistOutreachBucket();
        paintMessages();
        onToast(`已拉取 ${newItems.length} 条角色主动来信（0 Token 本地兜底）`, 'info');
      },
    });

    const markReadBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: '全部标为已读',
      onClick: async () => {
        for (const m of outreachHistory) m.read = true;
        await persistOutreachBucket();
        paintMessages();
      },
    });

    wrap.appendChild(h(doc, 'div', { className: 'jh-row-actions' }, [dispatchBtn, markReadBtn]));
    wrap.appendChild(listBox);
    return wrap;
  }

  function renderOs7WalletAddon(model, container) {
    const doc = container?.ownerDocument || getDoc();
    if (!doc || !container) return;
    const box = h(doc, 'div', { className: 'jh-phone-os7-section', dataset: { os7Module: 'wallet_settlement' } });
    const receiptBox = h(doc, 'div', { className: 'jh-phone-os7-list' });

    function paintReceipts() {
      receiptBox.textContent = '';
      if (settlementReceipts.length === 0) {
        receiptBox.appendChild(h(doc, 'div', { className: 'jh-phone-card-sub', text: '五步原子结算器已就绪（预检→扣款→副作用→入账→凭证）。' }));
        return;
      }
      for (const r of settlementReceipts) {
        receiptBox.appendChild(h(doc, 'div', { className: 'jh-phone-os7-row' }, [
          h(doc, 'strong', { text: `${r.label} · ${r.status}` }),
          h(doc, 'span', { text: ` 余额 ${(r.balanceAfterMinor / 100).toFixed(2)} 元` }),
        ]));
      }
    }
    paintReceipts();

    const payBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '演练五步结算（夜市小吃 25 元）',
      onClick: async () => {
        const actId = `act_nightmarket_${Date.now()}_${settlementReceipts.length + 1}`;
        const reserved = settlement.reserve({
          actionId: actId,
          category: 'shopping',
          payerId: 'player',
          payeeId: 'shop_nightmarket',
          amountMinor: 2500,
          summary: '夜市烤串',
          sideEffects: { itemName: '夜市烤串' },
        });
        const confirmed = reserved?.ok
          ? await settlement.confirm(reserved.reservation.resId)
          : { ok: false, code: reserved?.code || 'RESERVE_FAILED' };
        const balanceNow = settlement.getLedger()?.accounts?.player?.balanceMinor ?? 0;
        settlementReceipts.unshift({
          label: '夜市小吃',
          status: confirmed?.ok ? `已成交(${confirmed.voucher?.voucherId || 'vch'})` : (confirmed?.code || '已回滚'),
          balanceAfterMinor: balanceNow,
        });
        paintReceipts();
        onToast(confirmed?.ok ? '五步结算已成交并生成防篡改凭证' : '结算未通过校验，已安全回滚', 'info');
      },
    });

    box.appendChild(h(doc, 'div', { className: 'jh-phone-card-title', text: 'OS 7.0 原子交易结算' }));
    box.appendChild(payBtn);
    box.appendChild(receiptBox);
    container.appendChild(box);
  }

  function renderOs7MapAddon(model, container) {
    const doc = container?.ownerDocument || getDoc();
    if (!doc || !container) return;
    const sc = resolveScope();
    const projection = createCardMapProjection({
      cardId: sc.cardId,
      overlayPins: [
        { id: 'pin_river', name: '金河老堤', zone: '河畔区', x: 120, y: 80 },
        { id: 'pin_market', name: '西河桥夜市', zone: '老城区', x: 240, y: 150 },
      ],
    });
    const historicalLabel = resolvePlaceNameAtVersion({
      projection: null,
      placeId: 'pin_river_v0',
      fallbackName: '古渡口',
    });
    const currentLabel = resolvePlaceNameAtVersion({
      projection,
      placeId: 'pin_river',
      fallbackName: '金河老堤',
    });

    const box = h(doc, 'div', { className: 'jh-phone-os7-section', dataset: { os7Module: 'map_projection' } }, [
      h(doc, 'div', { className: 'jh-phone-card-title', text: `单卡地图投影（${sc.cardId} · ${projection.nodes.length} 个地标）` }),
      h(doc, 'div', { className: 'jh-phone-card-sub', text: `地标版本对照：现称「${currentLabel}」 / 旧志「${historicalLabel}」` }),
    ]);
    container.appendChild(box);
  }

  function renderOs7ContactsAddon(model, container) {
    const doc = container?.ownerDocument || getDoc();
    if (!doc || !container) return;
    container.appendChild(renderIdentityPanel(model, doc));
  }

  function renderMediaSearchApp(model, doc) {
    const sc = resolveScope();
    const rawFeedText = (model?.feedItems || []).map((f) => f?.preview || '').filter(Boolean).join('\n');
    const feed = buildPhoneSocialCardFeed(rawFeedText, { cardId: sc.cardId });
    const wrap = h(doc, 'div', { className: 'jh-phone-body jh-phone-os7-app', dataset: { os7Module: 'phone_media_suite' } });
    const qInput = h(doc, 'input', { type: 'text', placeholder: '离线全端搜索（聊天/动态/档案）', value: '夜市', 'aria-label': '全端搜索关键词' });
    const resultBox = h(doc, 'div', { className: 'jh-phone-os7-list' });

    function doSearch() {
      const q = String(qInput.value || '').trim();
      const res = searchUnifiedSuiteOffline({
        query: q,
        memories: outreachHistory.map((m) => ({ id: m.id, title: m.sender, summary: m.text })),
        dossiers: identityRecords.map((r) => ({ id: r.actorId, name: r.realName, bio: Object.values(r.platformHandles || {}).join(' ') })),
        socialCards: [...(feed.buckets?.moments || []), ...(feed.buckets?.localSquare || []), ...(feed.buckets?.marketplace || [])],
      });
      resultBox.textContent = '';
      const hits = Array.isArray(res?.hits) ? res.hits : Array.isArray(res?.results) ? res.results : [];
      resultBox.appendChild(h(doc, 'div', { className: 'jh-phone-card-sub', text: `离线命中 ${hits.length} 条记录（0 模型调用）` }));
      for (const hit of hits.slice(0, 12)) {
        resultBox.appendChild(h(doc, 'div', { className: 'jh-phone-os7-row', text: `[${hit.source || hit.bucket || 'hit'}] ${hit.title || hit.preview || hit.text || ''}` }));
      }
    }

    const searchBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '执行离线搜索',
      onClick: doSearch,
    });
    doSearch();

    wrap.appendChild(h(doc, 'div', { className: 'jh-phone-os7-form' }, [qInput, searchBtn]));
    wrap.appendChild(resultBox);
    return wrap;
  }

  function renderStoreAndToolsApp(model, doc) {
    const sc = resolveScope();
    const wrap = h(doc, 'div', { className: 'jh-phone-body jh-phone-os7-app', dataset: { os7Module: 'app_store_and_tools' } });
    const diag = buildOs7RedactedDiagnosticSnapshot({
      cardId: sc.cardId,
      storeRuntime: appStore,
    });

    const tianjigeBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '打开天机阁（随身机入口）',
      onClick: async () => {
        const mod = await import('./tianjige_modal.js');
        await mod.openTianjigeModal({
          api,
          getSession,
          entrySource: 'phone',
          onToast,
          doc,
        });
      },
    });

    const installBtn = h(doc, 'button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: '安装示例扩展「西河便民日历」',
      onClick: () => {
        const result = appStore.installApp({
          appId: 'westbridge_calendar',
          displayName: '西河便民日历',
          version: '1.0.0',
          permissions: [],
        });
        if(!result.ok)return onToast(result.message,'warning');
        onToast('已在随身机应用商城安装「西河便民日历」', 'info');
      },
    });

    wrap.appendChild(h(doc, 'div', { className: 'jh-phone-card-title', text: 'OS 7.0 应用商城、金手指与脱敏诊断' }));
    wrap.appendChild(h(doc, 'div', { className: 'jh-row-actions' }, [tianjigeBtn, installBtn]));
    wrap.appendChild(h(doc, 'div', {
      className: 'jh-phone-card-sub',
      text: `诊断快照版本：${diag?.support?.osVersion || '7.0.0'} · 已装应用：${appStore.listApps().length} · 金手指：${cheatConsole.isEnabled() ? '开启' : '关闭'}`,
    }));
    return wrap;
  }

  function renderOs7App(appId, model) {
    const doc = getDoc();
    if (!doc) return null;
    if (appId === 'os7_outreach') return { title: '主动来信', node: renderOutreachApp(model, doc) };
    if (appId === 'os7_identities') return { title: '平台身份', node: h(doc, 'div', { className: 'jh-phone-body' }, [renderIdentityPanel(model, doc)]) };
    if (appId === 'os7_media') return { title: '全端搜索', node: renderMediaSearchApp(model, doc) };
    if (appId === 'os7_store') return { title: '应用与工具', node: renderStoreAndToolsApp(model, doc) };
    return null;
  }

  return {
    hydrateFromStorage,
    getExtraApps,
    renderOs7WalletAddon,
    renderOs7MapAddon,
    renderOs7ContactsAddon,
    renderOs7App,
  };
}
