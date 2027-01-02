/**
 * 金河宇宙 OS · 主生成上下文构建延迟服务（从 adapters/bridge.js 拆出）
 */
import { dedupeMemoryInjections } from '../core/chronicle.js';
import { buildSceneContext } from '../core/context_radar.js';
import { evaluateLuanhongVisibility } from '../core/luanhong_gate.js';
import { DEFAULT_BRANCH_KEY, resolveEffectiveBehavior } from '../core/store.js';

export function createService({ chronicleEngine, crossCard, currentCapabilities, getSessionContext, getSessionEpoch, hostMode, loadDomain, okResp, resolveScopedChatKey, resolveScopedMemoryBudgets, setLastTelemetry, store }) {
  return {
      async build(scene = {}, { requestId = null } = {}) {
        const epochAtStart = getSessionEpoch();
        const ctx = getSessionContext();
        const cid = scene.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(scene.chatKey, ctx);
        const bkey = scene.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const features = hostMode ? currentCapabilities() : null;
        const effectiveBehavior = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: features,
          hostMode,
        });
        const applyBehavior = Boolean(hostMode || effectiveBehavior.configured || scene.respectBehavior);
        const allowCrossEraHistory = applyBehavior ? effectiveBehavior.allowCrossEraHistory : true;

        const binding = cid && ckey ? await store.getBinding(cid, ckey, bkey) : null;
        const stoneRecord =
          allowCrossEraHistory &&
          binding &&
          !binding.originalWorld &&
          binding.rebindStatus !== 'pending_rebind' &&
          binding.stoneSha256
            ? await store.getStone(binding.stoneSha256)
            : null;
        const guestStoneRecords = [];
        if (allowCrossEraHistory) {
          for (const gh of settings.guestStoneHashes || []) {
            const gr = await store.getStone(gh);
            if (gr) guestStoneRecords.push(gr);
          }
        }
        const mutedAll = Array.from(
          new Set([...(settings.mutedEntityIds || []), ...(scene.mutedEntityIds || [])]),
        );
        // 同步通过《金河太史令》召回本局县志卷宗与起居注（按 cardId+chatKey+branchKey 严格隔离 + 超时熔断降级）
        const scopedMem = resolveScopedMemoryBudgets(settings, scene.memoryBudget || null);
        const activeBudget = scopedMem.radarBudget;
        let chronicleRecall = { items: [], degraded: false, usedEmbedding: false, usedReranker: false };
        const allowRecallByBehavior = applyBehavior ? effectiveBehavior.autoRecallChronicles : true;
        if (cid && ckey && scene.includeChronicles !== false && allowRecallByBehavior) {
          chronicleRecall = await chronicleEngine.recall({
            cardId: cid,
            chatKey: ckey,
            branchAnchor: scene.branchAnchor || bkey || DEFAULT_BRANCH_KEY,
            placeId: scene.placeId || '',
            placeName: scene.placeName || '',
            presentActorIds: scene.presentActorIds || [],
            recentText: scene.recentText || '',
            currentFloor: scene.currentFloor ?? ctx.currentFloor ?? 0,
            campusStage: scene.campusStage ?? 0,
            luanhongUnlocked: Boolean(scene.luanhongUnlocked),
            mutedIds: mutedAll,
            topK: activeBudget.chronicleMaxItems,
            liveMessages: scene.messages ?? (Array.isArray(ctx.messages) ? ctx.messages : null),
          });
        }
        const directorConfig = { ...settings.director };
        if (features && !features.includes('relationship')) delete directorConfig.romanceMode;
        if (features && !features.includes('economy')) delete directorConfig.economyStyle;
        let annalsBuiltinWorldbook = null;
        let annalsWorldbookMode = null;
        let annalsFrequency = 'off';
        if (cid && ckey) {
          const wbBinding = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (wbBinding) {
            annalsWorldbookMode = wbBinding.mode || null;
            annalsFrequency = wbBinding.frequency || 'natural';
            if (allowCrossEraHistory && !binding?.originalWorld && wbBinding.mode === 'builtin_b2' && wbBinding.frequency !== 'off' && wbBinding.canonKey) {
              const lockedCanon = await store.getEraCanonByKey(wbBinding.canonKey);
              if (lockedCanon) {
                const lVis = evaluateLuanhongVisibility({
                  cardId: cid,
                  campusStage: scene.campusStage ?? 0,
                  explicitlyUnlocked: Boolean(scene.luanhongUnlocked),
                });
                const { compileCanonToWorldbook } = await loadDomain('worldbook_compiler');
                annalsBuiltinWorldbook = compileCanonToWorldbook(lockedCanon, {
                  frequency: wbBinding.frequency,
                  allowCrossEraHistory,
                  originalWorld: Boolean(binding?.originalWorld),
                  cardId: cid,
                  luanhongSealed: cid === 'jinhe.modern.campus' && !lVis.canMentionName,
                  visibility: lVis,
                  unlockedSealedIds: wbBinding.unlockedSealedIds || [],
                });
              }
            }
          }
        }
        const telemetry = buildSceneContext({
          cardId: cid,
          stoneRecord,
          guestStoneRecords,
          binding,
          placeId: scene.placeId || '',
          placeName: scene.placeName || '',
          recentText: scene.recentText || '',
          directorConfig,
          campusStage: scene.campusStage ?? 0,
          luanhongUnlocked: Boolean(scene.luanhongUnlocked),
          capsules: allowCrossEraHistory ? settings.capsules || [] : [],
          chronicleItems: dedupeMemoryInjections(chronicleRecall.items || []),
          mutedEntityIds: mutedAll,
          pinnedEntityIds: scene.pinnedEntityIds || [],
          allowCrossEraHistory,
          memoryBudget: activeBudget,
          annalsBuiltinWorldbook,
          annalsWorldbookMode,
          annalsFrequency,
          annalsSeed: `${cid}::${ckey}::${scene.currentFloor ?? ctx.currentFloor ?? 0}`,
        });
        if (allowCrossEraHistory && binding?.injectEnabled !== false && !binding?.originalWorld && !telemetry.matchedItems?.length) {
          const shared=await crossCard.preview({cardId:cid,chatKey:ckey,branchKey:bkey});
          if(shared?.allowed && shared.promptText) {
            telemetry.promptText=[telemetry.promptText,shared.promptText].filter(Boolean).join('\n');
            telemetry.historyChars=shared.chars;
            telemetry.totalChars=telemetry.promptText.length;
            telemetry.estimatedTokens=Math.ceil(telemetry.totalChars/1.5);
            telemetry.matchedItems=shared.items.map(item=>({...item,entityId:item.id,kind:'same_era',sourceLabel:'同代公开旁读'}));
          }
        }
        // 叠加金河结构化记忆引擎 v2（有内容时按预算分层注入，空表或关闭模式严格 0 字）
        if (cid && ckey && scene.includeChronicles !== false && allowRecallByBehavior) {
          try {
            const { extractMvuDiffToVault, buildVaultPromptInjection } = await loadDomain('memory_vault');
            const liveStat = scene.statData || ctx.mvuStatData || ctx.statData || null;
            const liveMsgs = scene.messages ?? (Array.isArray(ctx.messages) ? ctx.messages : null);
            let rawVault = null;
            if (liveStat && typeof liveStat === 'object') {
              rawVault = await withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
                let currentVault = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
                const curFloor = scene.currentFloor ?? (Array.isArray(liveMsgs) && liveMsgs.length ? liveMsgs.length - 1 : ctx.currentFloor ?? 0);
                const curSwipe = Array.isArray(liveMsgs) && liveMsgs[curFloor] ? liveMsgs[curFloor].swipe_id ?? null : null;
                const diff = extractMvuDiffToVault(currentVault, liveStat, {
                  floor: curFloor,
                  swipeId: curSwipe,
                  recordUndo: false,
                  cardId: cid,
                  campusStage: scene.campusStage ?? ctx.campusStage ?? 0,
                  luanhongUnlocked: Boolean(scene.luanhongUnlocked ?? ctx.luanhongUnlocked),
                });
                if (diff.changes.length > 0 || !currentVault?.lastMvuSnapshot) {
                  if (getSessionEpoch() === epochAtStart) {
                    currentVault = diff.vault;
                    await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: currentVault });
                  }
                }
                return currentVault;
              });
            } else {
              rawVault = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
            }
            if (rawVault) {
              const vaultInj = buildVaultPromptInjection({
                vault: rawVault,
                budgetPreset: scopedMem.budgetPreset,
                maxChars: scopedMem.vaultMaxChars,
                presentActorNames: scene.presentActorNames || scene.presentActorIds || [],
                placeName: scene.placeName || '',
                recentText: scene.recentText || '',
                liveMessages: liveMsgs,
                cardId: cid,
                campusStage: scene.campusStage ?? 0,
                luanhongUnlocked: Boolean(scene.luanhongUnlocked),
              });
              if (vaultInj.promptText) {
                telemetry.promptText = [telemetry.promptText, vaultInj.promptText].filter(Boolean).join('\n');
                telemetry.chronicleChars = (telemetry.chronicleChars || 0) + vaultInj.totalChars;
                telemetry.totalChars = telemetry.promptText.length;
                telemetry.estimatedTokens = Math.ceil(telemetry.totalChars / 1.5);
                telemetry.vaultSummary = {
                  totalChars: vaultInj.totalChars,
                  estimatedTokens: vaultInj.estimatedTokens,
                  includedCount: vaultInj.included.length,
                  blockedByEarmusiCount: vaultInj.blockedByEarmusi.length,
                  hiddenByFloorOrSwipe: vaultInj.hiddenByFloorOrSwipe,
                };
              }
            }
          } catch {
            // 结构化记忆读取异常时静默降级，绝不阻断主对话
          }
        }
        telemetry.chronicleDegraded = Boolean(chronicleRecall.degraded);
        telemetry.usedEmbedding = Boolean(chronicleRecall.usedEmbedding);
        telemetry.usedReranker = Boolean(chronicleRecall.usedReranker);
        telemetry.extraModelRequests =
          (telemetry.usedEmbedding ? 1 : 0) + (telemetry.usedReranker ? 1 : 0);
        telemetry.memoryMode = effectiveBehavior.memoryMode;
        const liveNow = getSessionContext();
        const sessionDrifted =
          epochAtStart !== getSessionEpoch() ||
          (liveNow?.cardId && cid && liveNow.cardId !== cid) ||
          (liveNow?.chatKey && ckey && liveNow.chatKey !== ckey) ||
          (liveNow?.branchKey && bkey && liveNow.branchKey !== bkey);
        telemetry.stale = Boolean(sessionDrifted);
        if (!telemetry.stale) {
          setLastTelemetry(telemetry);
        }
        return okResp(requestId, telemetry);
      },
  };
}
