import { buildMessageSourceRef } from '../core/source_validity.js';
import { DEFAULT_BRANCH_KEY, resolveEffectiveBehavior } from '../core/store.js';
import { getCardMeta } from '../core/registry.js';

export function createService({ getSessionContext, sessionMemory, tingfengEngine, buildLiveTingfengSession, api, resolveScopedChatKey, okResp, store, hostMode, currentCapabilities }) {
  return {
    async listen(session) {
        const ctx = session || getSessionContext();
        const found = await sessionMemory.collect(session);
        const seen = new Set(tingfengEngine.listEchoes(buildLiveTingfengSession()).map(e => e.eventId));
        const item = found.items.find(x => !seen.has(x.eventId));
        if (!item || !found.same()) {
          if (found.same()) {
            const canonEcho = await api.tingfeng.generateEraCanonEcho({
              cardId: ctx?.cardId,
              chatKey: ctx?.chatKey,
              branchKey: ctx?.branchKey,
              campusStage: ctx?.campusStage,
              luanhongUnlocked: ctx?.luanhongUnlocked,
            });
            if (canonEcho?.ok && !canonEcho.data?.skipped) return canonEcho;
          }
          return { ok:true, data:{skipped:true,
            reason:item || !found.items.length ? 'NO_PUBLIC_EVENT_EVIDENCE' : 'EVENT_ALREADY_GENERATED', status:found.status} };
        }
        const srcRef = buildMessageSourceRef(ctx?.messages, item.floor);
        return api.tingfeng.generateStreetGossip({
          floorIndex:item.floor, swipeId:item.swipe,
          sourceContentHash: srcRef?.contentHash || null,
          sourceMessageId: srcRef?.messageId || null,
          eventId:item.eventId, scope:'public',
          publicFacts:item.prior && !item.prior.localOnly ? [item.fact,item.prior.fact] : [item.fact],
          evidence:item, isCurrent:found.same, userInitiated:true,
        });
      },
    async generateStreetGossip(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const autoRef =
          params.sourceContentHash === undefined &&
          Array.isArray(ctx.messages) &&
          Number.isInteger(Number(params.floorIndex))
            ? buildMessageSourceRef(ctx.messages, Number(params.floorIndex))
            : null;
        const res = await tingfengEngine.generateStreetGossip({
          cardId: params.cardId ?? ctx.cardId ?? null,
          era: params.era ?? ctx.meta?.era ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          sourceContentHash: params.sourceContentHash ?? autoRef?.contentHash ?? null,
          sourceMessageId: params.sourceMessageId ?? autoRef?.messageId ?? null,
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
    async generateAfterParting(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await tingfengEngine.generateAfterParting({
          cardId: params.cardId ?? ctx.cardId ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
    async generateCircleReaction(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await tingfengEngine.generateCircleReaction({
          cardId: params.cardId ?? ctx.cardId ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
    async generateYearsLaterEcho(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await tingfengEngine.generateYearsLaterEcho({
          cardId: params.cardId ?? ctx.cardId ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
    async generateEraCanonEcho(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId ?? ctx.cardId ?? 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const allowCrossEraHistory = params.allowCrossEraHistory ?? Boolean(effective.allowCrossEraHistory);
        let canon = params.canon || null;
        if (!canon && params.canonKey && store.getEraCanonByKey) {
          canon = await store.getEraCanonByKey(params.canonKey);
        }
        if (!canon && store.getWorldbookBinding) {
          const wb = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (wb?.canonKey && store.getEraCanonByKey) {
            canon = await store.getEraCanonByKey(wb.canonKey);
          }
        }
        if (!canon && store.listEraCanons) {
          const cardEra = getCardMeta(cid)?.era || (cid === 'jinhe.wasteland.torch' ? 'wasteland' : 'modern');
          const all = await store.listEraCanons();
          canon = all.find((c) => c.locked && c.targetEra === cardEra) || all[0] || null;
        }
        const res = await tingfengEngine.generateEraCanonEcho({
          cardId: cid,
          era: params.era ?? getCardMeta(cid)?.era ?? ctx.meta?.era ?? null,
          chatKey: ckey,
          branchKey: bkey,
          floorIndex: params.floorIndex ?? ctx.floorIndex ?? 0,
          swipeId: params.swipeId ?? ctx.swipeId ?? 0,
          canon,
          hookIndex: params.hookIndex ?? null,
          allowCrossEraHistory,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          localForbiddenTerms: params.localForbiddenTerms || [],
        });
        return okResp(requestId, res);
      }
  };
}
