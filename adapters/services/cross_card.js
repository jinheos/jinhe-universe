import { createSameEraAuthorization } from '../../core/registry.js';
import { resolveSourceValidity } from '../../core/source_validity.js';
import { pruneInvalidCommitments } from '../../core/memo_goals_engine.js';

let _contextRadarPromise = null;
function loadContextRadar() {
  if (!_contextRadarPromise) _contextRadarPromise = import('../../core/context_radar.js');
  return _contextRadarPromise;
}

const MODERN_PEERS = ['jinhe.modern.county', 'jinhe.modern.campus', 'jinhe.modern.carnation'];

function scope(ctx) {
  if (!ctx?.cardId || !ctx.chatKey || ctx.isGroup || ctx.isGroupChat) return null;
  return { cardId: ctx.cardId, chatKey: ctx.chatKey, branchKey: ctx.branchKey || 'b.main' };
}

const same = (a, b) =>
  Boolean(a && b && a.cardId === b.cardId && a.chatKey === b.chatKey && a.branchKey === b.branchKey);

const eligible = (e) => e?.visibility === 'public' && e.status === 'confirmed' && e.summary && !e.voided;

// One explicitly selected public event per window. The two grants expire on reload or after 1 hour.
export function createCrossCard({
  store,
  context,
  eventBus,
  tingfengEngine = null,
  refresh,
  nowFn = () => Date.now(),
  scheduleExpiry = true,
}) {
  let grant = null;
  let expiryTimer = null;

  function clearTimer() {
    if (expiryTimer) {
      clearTimeout(expiryTimer);
      expiryTimer = null;
    }
  }

  function revoke() {
    clearTimer();
    const hadGrant = Boolean(grant);
    grant = null;
    if (hadGrant) refresh?.();
  }

  function armExpiryTimer() {
    clearTimer();
    if (!scheduleExpiry || !grant) return;
    const delay = Math.max(1, grant.expires - nowFn());
    expiryTimer = setTimeout(() => {
      expiryTimer = null;
      if (grant && grant.expires <= nowFn()) {
        revoke();
      }
    }, delay);
    if (typeof expiryTimer?.unref === 'function') {
      expiryTimer.unref();
    }
  }

  function expireIfNeeded() {
    if (grant && grant.expires <= nowFn()) {
      revoke();
      return true;
    }
    return false;
  }

  function state() {
    expireIfNeeded();
    const here = scope(context());
    if (!MODERN_PEERS.includes(here?.cardId)) return 'disabled';
    if (!grant) return 'offer';
    if (same(here, grant.from) || same(here, grant.to)) return 'revoke';
    return !grant.to && here.cardId !== grant.from.cardId && (!grant.target || here.cardId === grant.target)
      ? 'accept'
      : 'unrelated';
  }

  async function offer(eventId, targetCardId = null) {
    expireIfNeeded();
    const from = scope(context());
    if (state() !== 'offer' || !eventId) return false;
    const event = await store.getEvent({ ...from, eventId });
    if (!eligible(event) || state() !== 'offer' || !same(scope(context()), from)) return false;
    let explicitTarget = null;
    if (targetCardId !== null && targetCardId !== undefined && targetCardId !== '') {
      if (!MODERN_PEERS.includes(targetCardId) || targetCardId === from.cardId) {
        return false;
      }
      explicitTarget = targetCardId;
    }
    grant = {
      from,
      eventId,
      revision: event.revision,
      hash: event.source?.contentHash,
      summary: event.summary,
      target: explicitTarget,
      expires: nowFn() + 3600000,
    };
    armExpiryTimer();
    refresh?.();
    return true;
  }

  function accept() {
    expireIfNeeded();
    if (state() !== 'accept') return false;
    const to = scope(context());
    const auth = createSameEraAuthorization({
      sourceCardId: grant.from.cardId,
      targetCardId: to.cardId,
      sourceOptIn: true,
      targetOptIn: true,
    });
    if (!auth.ok) return false;
    grant = { ...grant, to, auth: auth.authorization };
    armExpiryTimer();
    refresh?.();
    return true;
  }

  async function preview(target) {
    if (expireIfNeeded()) return null;
    const active = grant;
    if (!active?.auth || !same(target, active.to) || !same(scope(context()), target)) return null;
    const event = await store.getEvent({ ...active.from, eventId: active.eventId });
    if (expireIfNeeded()) return null;
    if (
      active !== grant ||
      !same(scope(context()), target) ||
      !eligible(event) ||
      active.revision !== event.revision ||
      active.hash !== event.source?.contentHash ||
      active.summary !== event.summary
    ) {
      return null;
    }
    const { buildSameEraPublicPreview } = await loadContextRadar();
    return buildSameEraPublicPreview({
      sourceCardId: active.from.cardId,
      targetCardId: active.to.cardId,
      sameEraAuth: active.auth,
      publicItems: [{ id: event.eventId, text: event.summary, scope: 'public' }],
      campusStage: context().campusStage,
      luanhongUnlocked: context().luanhongUnlocked,
    });
  }

  async function reconcile() {
    expireIfNeeded();
    const ctx = context();
    const here = scope(ctx);
    if (!here || !Array.isArray(ctx.messages)) return [];
    const liveMessages = ctx.messages;

    const events = await store.listEvents(here);
    if (!same(scope(context()), here)) return [];

    const ids = [];
    for (const e of events) {
      if (!same(scope(context()), here)) return ids;
      if (!e.source?.contentHash) continue;
      if (resolveSourceValidity(e.source, liveMessages).valid) continue;
      await eventBus.invalidateBySource(
        { eventId: e.eventId, expectedRevision: e.revision, expectedHash: e.source.contentHash },
        here,
      );
      ids.push(e.eventId);
      if (same(grant?.from, here) && grant.eventId === e.eventId) revoke();
    }

    // 同步清理非事件总线直出的听风回响（原楼层重抽、编辑、删楼后即时失效）
    if (same(scope(context()), here) && typeof tingfengEngine?.listEchoes === 'function') {
      const echoes = tingfengEngine.listEchoes() || [];
      for (const echo of echoes) {
        if (!echo || echo.cardId !== here.cardId || echo.chatKey !== here.chatKey) continue;
        if ((echo.branchKey || 'b.main') !== here.branchKey) continue;
        if (!echo.sourceContentHash) continue;
        const valid = resolveSourceValidity(
          {
            floorIndex: echo.sourceFloorIndex,
            swipeId: echo.sourceSwipeId,
            contentHash: echo.sourceContentHash,
            messageId: echo.sourceMessageId || null,
          },
          liveMessages,
        ).valid;
        if (!valid) {
          tingfengEngine.invalidateEcho({
            echoId: echo.id,
            cardId: here.cardId,
            chatKey: here.chatKey,
            branchKey: here.branchKey,
          });
        }
      }
    }

    if (!same(scope(context()), here)) return ids;
    const items = await store.listCommitments(here);
    if (!same(scope(context()), here)) return ids;
    const { removed } = pruneInvalidCommitments(items, { voidedEventIds: ids });
    for (const c of items) {
      if (!same(scope(context()), here)) return ids;
      if (
        removed.some((r) => r.id === c.id) ||
        (c.sourceContentHash && !resolveSourceValidity(c, liveMessages).valid)
      ) {
        await store.deleteCommitment({ ...here, id: c.id });
      }
    }
    return ids;
  }

  function destroy() {
    clearTimer();
    grant = null;
  }

  return { state, offer, accept, revoke, preview, reconcile, destroy };
}
