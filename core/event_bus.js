/**
 * 金河宇宙 OS v4.0 · 统一事件总线与消费者回执引擎（设计 C · R2.2）
 *
 * 职责边界：
 * - 存储模块（core/store.js）持有 events 与 event_receipts 表；
 * - 本模块负责统一事件规范化、权限与来源校验、幂等/替代/作废流转、消费者回执管理与界面订阅释放；
 * - 副手文本/模型输出（origin 为 submodel / assistant_text / scribe）严禁自行调用发布；
 * - 消费者按 (scope, consumerId, eventId, revision) 独立记录回执，支持断连重启后只补漏不重复。
 */

import { computeMessageContentHash } from './source_validity.js';
import { evaluatePublicFactEvidence } from './tingfeng_engine.js';

export const EVENT_SCHEMA_VERSION = 1;
export const EVENT_STATUSES = Object.freeze([
  'candidate',
  'confirmed',
  'superseded',
  'voided',
  'disputed',
]);
export const EVENT_VISIBILITIES = Object.freeze(['private', 'circle', 'public']);

const FORBIDDEN_PUBLISH_ORIGINS = new Set([
  'submodel',
  'assistant_text',
  'scribe',
  'llm_raw',
  'rumor',
  'private_visit',
]);

function cleanStr(v, maxLen = 160) {
  return String(v ?? '').trim().slice(0, maxLen);
}

function cleanList(arr, maxItems = 12, maxLen = 48) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    const s = cleanStr(item, maxLen);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function normalizeEvidence(raw = []) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(0, 10)
    .map((item) => ({
      type: cleanStr(item.type || 'narrative', 32),
      ref: cleanStr(item.ref || '', 80),
      ...(item.excerpt ? { excerpt: cleanStr(item.excerpt, 160) } : {}),
    }))
    .filter((item) => item.type);
}

export function buildScopeKey({ userSpace = 'default', cardId = 'generic', chatKey = 'default', branchKey = 'b.main' } = {}) {
  return `${cleanStr(userSpace || 'default', 40)}::${cleanStr(cardId || 'generic', 64)}::${cleanStr(chatKey || 'default', 80)}::${cleanStr(branchKey || 'b.main', 64)}`;
}

export function buildDeterministicEventId({ cardId, chatKey, branchKey = 'b.main', kind, messageKey, floorIndex = 0, swipeId = 0, revision = 1 }) {
  const scopeHash = computeMessageContentHash(`${cardId || 'generic'}|${chatKey || 'default'}|${branchKey || 'b.main'}|${kind || 'event'}`).slice(0, 8);
  const msgPart = cleanStr(messageKey || `f${Number(floorIndex) || 0}`, 32).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `evt.${scopeHash}.${msgPart}.${Number(swipeId) || 0}.${Math.max(1, Number(revision) || 1)}`;
}

export function normalizeUnifiedEvent(input = {}, scope = {}) {
  const userSpace = cleanStr(scope.userSpace || input.scope?.userSpace || 'default', 40) || 'default';
  const cardId = cleanStr(scope.cardId || input.scope?.cardId || '', 64);
  const chatKey = cleanStr(scope.chatKey || input.scope?.chatKey || '', 80);
  const branchKey = cleanStr(scope.branchKey || input.scope?.branchKey || 'b.main', 64) || 'b.main';
  const kind = cleanStr(input.kind || '', 64);
  const status = EVENT_STATUSES.includes(input.status) ? input.status : 'confirmed';
  const visibility = EVENT_VISIBILITIES.includes(input.visibility) ? input.visibility : 'private';

  const rawSource = input.source && typeof input.source === 'object' ? input.source : {};
  const floorIndex = Number.isInteger(Number(rawSource.floorIndex)) ? Number(rawSource.floorIndex) : 0;
  const swipeId = Number.isInteger(Number(rawSource.swipeId)) ? Number(rawSource.swipeId) : 0;
  const generation = Number.isInteger(Number(rawSource.generation)) ? Number(rawSource.generation) : 0;
  const rawText = cleanStr(input.rawText || input.sourceText || '', 600);
  const summary = cleanStr(input.summary || rawText, 160);
  const contentHash =
    cleanStr(rawSource.contentHash || '', 64) ||
    computeMessageContentHash(rawText || summary || `${kind}:${floorIndex}:${swipeId}`);
  const messageKey = cleanStr(rawSource.messageKey || rawSource.messageId || `floor_${floorIndex}`, 64);
  const revision = Math.max(1, Number(input.revision) || 1);

  const eventId =
    cleanStr(input.eventId || '', 96) ||
    buildDeterministicEventId({ cardId, chatKey, branchKey, kind, messageKey, floorIndex, swipeId, revision });

  const rawTime = input.time && typeof input.time === 'object' ? input.time : {};
  const time = {
    calendar: cleanStr(rawTime.calendar || 'default', 32) || 'default',
    day: Number.isFinite(Number(rawTime.day)) ? Number(rawTime.day) : null,
    slot: cleanStr(rawTime.slot || '', 32),
  };

  return {
    schema: EVENT_SCHEMA_VERSION,
    eventId,
    scope: { userSpace, cardId, chatKey, branchKey },
    source: { messageKey, floorIndex, swipeId, contentHash, generation },
    kind,
    status,
    time,
    placeId: cleanStr(input.placeId || '', 64),
    actors: cleanList(input.actors, 12, 48),
    witnesses: cleanList(input.witnesses, 12, 48),
    visibility,
    evidence: normalizeEvidence(input.evidence),
    summary,
    rawText,
    revision,
    supersedes: input.supersedes ? cleanStr(input.supersedes, 96) : null,
    createdAt: Number(input.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
}

export function validateEventSubmission(input = {}, ctx = {}) {
  if (!input || typeof input !== 'object') {
    return { ok: false, code: 'INVALID_EVENT', message: '事件参数必须为对象' };
  }
  const origin = cleanStr(input.origin || input.submitter || 'host', 32).toLowerCase();
  if (FORBIDDEN_PUBLISH_ORIGINS.has(origin)) {
    return {
      ok: false,
      code: 'SUBMODEL_PUBLISH_FORBIDDEN',
      message: '副手文本、传闻或私访内容不能自行调用统一事件发布',
    };
  }
  if (ctx.isGroupChat) {
    return { ok: false, code: 'GROUP_CHAT_FORBIDDEN', message: '群聊下禁止提交单聊统一事件' };
  }
  const kind = cleanStr(input.kind || '', 64);
  if (!kind) {
    return { ok: false, code: 'MISSING_EVENT_KIND', message: '缺少事件类型 kind' };
  }
  const cardId = cleanStr(ctx.cardId || input.scope?.cardId || '', 64);
  const chatKey = cleanStr(ctx.chatKey || input.scope?.chatKey || '', 80);
  if (!cardId || !chatKey) {
    return { ok: false, code: 'MISSING_SCOPE', message: '缺少当前会话归属（cardId/chatKey）' };
  }
  const visibility = EVENT_VISIBILITIES.includes(input.visibility) ? input.visibility : 'private';
  const evidence = normalizeEvidence(input.evidence);
  const hasCardReceipt = evidence.some((e) => e.type === 'card_receipt' || e.type === 'verified_fact');
  const rawText = cleanStr(input.rawText || input.sourceText || input.summary || '', 600);
  if (visibility === 'public' && !hasCardReceipt && rawText) {
    const check = evaluatePublicFactEvidence(rawText, { allowCircleRumor: false });
    if (!check.ok) {
      return {
        ok: false,
        code: check.reason || 'NO_PUBLIC_EVENT_EVIDENCE',
        message: '缺少有效的公开事实依据，禁止以公开权限发布',
      };
    }
  }
  return { ok: true };
}

/**
 * 创建统一事件调度器：
 * - 事件与消费回执持久化在 store（events / event_receipts）
 * - 支持消费者动态注册/断开/重启补漏（syncPendingEvents）
 * - 支持界面按会话订阅与关闭/切聊自动退订
 */
export function createUnifiedEventBus({ store }) {
  const consumers = new Map(); // consumerId -> { id, connected: boolean, consume(event, ctx), invalidate(event, receipt, ctx) }
  const subscribers = new Map(); // subId -> { scopeKey, listener }
  let nextSubId = 1;

  function notifySubscribers(scopeKey, payload) {
    for (const sub of subscribers.values()) {
      if (sub.scopeKey && scopeKey && sub.scopeKey !== scopeKey) continue;
      try {
        sub.listener(payload);
      } catch {
        // 界面订阅异常不得阻断核心事件流
      }
    }
  }

  function registerConsumer(consumer) {
    if (!consumer || !consumer.id || typeof consumer.consume !== 'function') {
      throw new Error('INVALID_EVENT_CONSUMER');
    }
    const id = String(consumer.id).trim();
    consumers.set(id, {
      id,
      connected: consumer.connected !== false,
      consume: consumer.consume,
      invalidate: typeof consumer.invalidate === 'function' ? consumer.invalidate : async () => {},
    });
    return id;
  }

  function setConsumerConnected(consumerId, connected) {
    const c = consumers.get(String(consumerId || '').trim());
    if (!c) return false;
    c.connected = Boolean(connected);
    return true;
  }

  function listConsumers() {
    return Array.from(consumers.values()).map((c) => ({ id: c.id, connected: c.connected }));
  }

  function subscribe(listener, { scopeKey = null } = {}) {
    if (typeof listener !== 'function') return () => {};
    const id = `sub_${nextSubId++}`;
    subscribers.set(id, { scopeKey: scopeKey || null, listener });
    return () => {
      subscribers.delete(id);
    };
  }

  function clearScopeSubscriptions(scopeKey = null) {
    let removed = 0;
    for (const [id, sub] of Array.from(subscribers.entries())) {
      if (!scopeKey || sub.scopeKey === scopeKey) {
        subscribers.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  function getSubscriberCount(scopeKey = null) {
    if (!scopeKey) return subscribers.size;
    let count = 0;
    for (const sub of subscribers.values()) {
      if (sub.scopeKey === scopeKey) count += 1;
    }
    return count;
  }

  async function invalidateEventReceipts(event, dispatchCtx = {}) {
    const receipts = await store.listEventReceipts({
      cardId: event.scope.cardId,
      chatKey: event.scope.chatKey,
      branchKey: event.scope.branchKey,
      eventId: event.eventId,
    });
    const voidedReceipts = [];
    for (const r of receipts) {
      if (r.status === 'voided') continue;
      const consumer = consumers.get(r.consumerId);
      if (consumer && typeof consumer.invalidate === 'function') {
        try {
          await consumer.invalidate(event, r, dispatchCtx);
        } catch { /* isolate consumer invalidate error */ }
      }
      const updated = await store.putEventReceipt({
        ...r,
        status: 'voided',
      });
      voidedReceipts.push(updated);
    }
    return voidedReceipts;
  }

  async function dispatchEventToConsumers(event, { consumerIds = null, dispatchCtx = {} } = {}) {
    const results = {};
    if (event.status !== 'confirmed') return results;
    const targets = consumerIds
      ? consumerIds.map((id) => consumers.get(id)).filter(Boolean)
      : Array.from(consumers.values());

    for (const consumer of targets) {
      if (!consumer.connected) {
        results[consumer.id] = { status: 'disconnected', skipped: true };
        continue;
      }
      const existingReceipt = await store.getEventReceipt({
        cardId: event.scope.cardId,
        chatKey: event.scope.chatKey,
        branchKey: event.scope.branchKey,
        consumerId: consumer.id,
        eventId: event.eventId,
        eventRevision: event.revision,
      });
      if (existingReceipt && existingReceipt.status !== 'voided') {
        results[consumer.id] = { status: 'already_consumed', receipt: existingReceipt };
        continue;
      }
      let outcome;
      try {
        outcome = await consumer.consume(event, dispatchCtx);
      } catch (err) {
        results[consumer.id] = { status: 'error', error: err?.message || 'CONSUMER_ERROR' };
        continue;
      }
      const receipt = await store.putEventReceipt({
        scope: event.scope,
        consumerId: consumer.id,
        eventId: event.eventId,
        eventRevision: event.revision,
        targetId: outcome?.targetId || null,
        status: outcome?.applied ? 'applied' : 'skipped',
        skippedReason: outcome?.applied ? null : outcome?.skippedReason || 'NO_OUTPUT',
      });
      results[consumer.id] = { status: receipt.status, receipt, output: outcome?.output ?? null };
    }
    return results;
  }

  async function submitEvent(input = {}, scopeCtx = {}, dispatchCtx = {}) {
    const check = validateEventSubmission(input, scopeCtx);
    if (!check.ok) {
      return { ok: false, error: { code: check.code, message: check.message } };
    }
    const scope = {
      userSpace: store.userSpace,
      cardId: scopeCtx.cardId || input.scope?.cardId,
      chatKey: scopeCtx.chatKey || input.scope?.chatKey,
      branchKey: scopeCtx.branchKey || input.scope?.branchKey || 'b.main',
    };
    const draft = normalizeUnifiedEvent(input, scope);
    const existingList = await store.listEvents({
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey,
      kind: draft.kind,
      includeInactive: false,
    });
    const sameSourceActive = existingList.find(
      (e) => e.source?.messageKey === draft.source.messageKey,
    );

    // 1. 同一来源同一内容指纹：幂等重放（不新建事件，仅给未消费过的已连接消费者补跑）
    if (
      sameSourceActive &&
      sameSourceActive.source?.contentHash === draft.source.contentHash &&
      Number(sameSourceActive.source?.swipeId || 0) === Number(draft.source.swipeId || 0)
    ) {
      const dispatch = await dispatchEventToConsumers(sameSourceActive, { dispatchCtx });
      const scopeKey = buildScopeKey(scope);
      notifySubscribers(scopeKey, { type: 'event.replayed', event: sameSourceActive, dispatch });
      return {
        ok: true,
        data: {
          event: sameSourceActive,
          deduped: true,
          supersededEventId: null,
          dispatch,
        },
      };
    }

    // 2. 同一来源但正文/重抽变体变化：旧事件置为 superseded 并回收其派生结果，新事件递增 revision
    let supersededEventId = null;
    let nextRevision = 1;
    if (sameSourceActive) {
      supersededEventId = sameSourceActive.eventId;
      nextRevision = (Number(sameSourceActive.revision) || 1) + 1;
      const markedOld = await store.putEvent({
        ...sameSourceActive,
        status: 'superseded',
      });
      await invalidateEventReceipts(markedOld, dispatchCtx);
    }

    const nextEvent = normalizeUnifiedEvent(
      {
        ...input,
        eventId: input.eventId || buildDeterministicEventId({
          cardId: scope.cardId,
          chatKey: scope.chatKey,
          branchKey: scope.branchKey,
          kind: draft.kind,
          messageKey: draft.source.messageKey,
          floorIndex: draft.source.floorIndex,
          swipeId: draft.source.swipeId,
          revision: nextRevision,
        }),
        revision: nextRevision,
        supersedes: supersededEventId,
      },
      scope,
    );
    const storedEvent = await store.putEvent(nextEvent);
    const dispatch = await dispatchEventToConsumers(storedEvent, { dispatchCtx });
    const scopeKey = buildScopeKey(scope);
    notifySubscribers(scopeKey, {
      type: supersededEventId ? 'event.superseded' : 'event.submitted',
      event: storedEvent,
      supersededEventId,
      dispatch,
    });
    return {
      ok: true,
      data: {
        event: storedEvent,
        deduped: false,
        supersededEventId,
        dispatch,
      },
    };
  }

  async function invalidateBySource(
    { messageKey = null, floorIndex = null, contentHash = null, eventId = null, expectedRevision = null, expectedHash = null } = {},
    scopeCtx = {},
    dispatchCtx = {},
  ) {
    const scope = {
      userSpace: store.userSpace,
      cardId: scopeCtx.cardId,
      chatKey: scopeCtx.chatKey,
      branchKey: scopeCtx.branchKey || 'b.main',
    };
    const active = await store.listEvents({
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey,
      includeInactive: false,
    });
    const voidedEvents = [];
    for (const ev of active) {
      if ((expectedRevision!=null && ev.revision!==expectedRevision) || (expectedHash && ev.source?.contentHash!==expectedHash)) continue;
      const matchId = eventId && ev.eventId === eventId;
      const matchMsgKey = messageKey && ev.source?.messageKey === messageKey;
      const matchFloor =
        floorIndex !== null &&
        floorIndex !== undefined &&
        Number(ev.source?.floorIndex) === Number(floorIndex);
      const matchHash = contentHash && ev.source?.contentHash === contentHash;
      if (!matchId && !matchMsgKey && !matchFloor && !matchHash) continue;
      const updated = await store.putEvent({ ...ev, status: 'voided' });
      const voidedReceipts = await invalidateEventReceipts(updated, dispatchCtx);
      voidedEvents.push({ event: updated, voidedReceiptCount: voidedReceipts.length });
    }
    const scopeKey = buildScopeKey(scope);
    if (voidedEvents.length > 0) {
      notifySubscribers(scopeKey, { type: 'event.voided', voidedEvents });
    }
    return { ok: true, data: { voidedCount: voidedEvents.length, voidedEvents } };
  }

  async function syncPendingEvents(consumerId = null, scopeCtx = {}, dispatchCtx = {}) {
    const scope = {
      userSpace: store.userSpace,
      cardId: scopeCtx.cardId,
      chatKey: scopeCtx.chatKey,
      branchKey: scopeCtx.branchKey || 'b.main',
    };
    const active = await store.listEvents({
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey,
      includeInactive: false,
    });
    const targetIds = consumerId ? [String(consumerId).trim()] : null;
    const synced = [];
    for (const ev of active) {
      if (ev.status !== 'confirmed') continue;
      const dispatch = await dispatchEventToConsumers(ev, { consumerIds: targetIds, dispatchCtx });
      const newlyHandled = Object.entries(dispatch).filter(
        ([, r]) => r.status === 'applied' || r.status === 'skipped',
      );
      if (newlyHandled.length > 0) {
        synced.push({ eventId: ev.eventId, revision: ev.revision, dispatch });
      }
    }
    return { ok: true, data: { syncedCount: synced.length, synced } };
  }

  async function listEvents(filter = {}, scopeCtx = {}) {
    const list = await store.listEvents({
      cardId: filter.cardId ?? scopeCtx.cardId ?? null,
      chatKey: filter.chatKey ?? scopeCtx.chatKey ?? null,
      branchKey: filter.branchKey ?? scopeCtx.branchKey ?? 'b.main',
      kind: filter.kind ?? null,
      includeInactive: Boolean(filter.includeInactive),
    });
    return { ok: true, data: { events: list } };
  }

  async function listReceipts(filter = {}, scopeCtx = {}) {
    const list = await store.listEventReceipts({
      cardId: filter.cardId ?? scopeCtx.cardId ?? null,
      chatKey: filter.chatKey ?? scopeCtx.chatKey ?? null,
      branchKey: filter.branchKey ?? scopeCtx.branchKey ?? 'b.main',
      consumerId: filter.consumerId ?? null,
      eventId: filter.eventId ?? null,
      status: filter.status ?? null,
    });
    return { ok: true, data: { receipts: list } };
  }

  return {
    registerConsumer,
    setConsumerConnected,
    listConsumers,
    subscribe,
    clearScopeSubscriptions,
    getSubscriberCount,
    submitEvent,
    invalidateBySource,
    syncPendingEvents,
    listEvents,
    listReceipts,
  };
}
