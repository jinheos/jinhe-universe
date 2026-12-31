import { DEFAULT_BRANCH_KEY, resolveEffectiveBehavior } from '../core/store.js';
import { FORBIDDEN_SEAL_CARDS, normalizeAnnalsPromptConfig, normalizeChronicleSeal, computeSealSha256, ANNALS_MAX_TOKEN_PRESETS, normalizeEraEvolutionCanon, buildDeterministicEraCanon, appendRelicDetail, relicDetail } from '../core/annals_schema.js';
import { captureChatScope } from '../core/chat_scope.js';
import { getCardMeta } from '../core/registry.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from '../core/luanhong_gate.js';
import { applyFeaturePromptPreset, resolveFeatureMaxTokens } from '../core/prompt_budget_center.js';

export function createService({ getSessionContext, errResp, hostMode, resolveScopedChatKey, store, loadDomain, runRoutedCompletion, scribeAssistants, draftScopes, okResp, currentCapabilities, getSTContext, api }) {
  return {
    async collectSealDraft(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        if (ctx.source === 'group_disabled' || ctx.isGroup) {
          return errResp(requestId, 'GROUP_CHAT_DISABLED', '群聊模式下暂不支持封存史志以防多卡串史');
        }
        const cid = hostMode && ctx.cardId
          ? ctx.cardId
          : (params.cardId || ctx.cardId || 'generic');
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (FORBIDDEN_SEAL_CARDS.includes(cid) || (hostMode && FORBIDDEN_SEAL_CARDS.includes(ctx.cardId))) {
          return errResp(requestId, 'FORBIDDEN_SEAL_CARD', '隐私隔离作品禁止将私密关系封存进公开史志');
        }
        if (hostMode && (!ctx.cardId || !ctx.chatKey || ckey !== ctx.chatKey || bkey !== (ctx.branchKey || DEFAULT_BRANCH_KEY))) {
          return errResp(requestId, 'STALE_SESSION', '只能采集当前聊天和当前分支');
        }
        const scopeGuard = captureChatScope(ctx);
        const meta = getCardMeta(cid);
        const era = params.era || meta?.era || 'ancient';
        const vault = params.vault ?? (await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey }));
        // 手账按用户整库存放，来源不明的历史记录不能自动发布到当前存档。
        const journalEntries = params.journalEntries ?? (await store.loadJournalEntries()).filter(j =>
          j?.cardId === cid && j.chatKey === ckey && (j.branchKey || DEFAULT_BRANCH_KEY) === bkey);
        const binding = await store.getBinding(cid, ckey, bkey);
        const stoneRecord = binding?.stoneSha256 ? await store.getStone(binding.stoneSha256) : null;
        const {
          buildSealCompilationPrompt,
          collectSealCandidates,
          parseAndValidateSealResponse,
        } = await loadDomain('era_evolution_engine');
        const mvuStat = params.mvuStat ?? ctx.mvuStatData ?? ctx.statData ?? null;
        let draft = collectSealCandidates({
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          era,
          universeId: params.universeId || binding?.universeId || `univ_${cid.replace(/[^a-z0-9]/gi, '_')}`,
          timelineId: params.timelineId || binding?.timelineId || 'w.main',
          branchId: bkey,
          protagonistName: params.protagonistName || '',
          spanLabel: params.spanLabel || '',
          vault,
          journalEntries,
          mvuStat,
          stoneRecord,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked),
        });
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'STALE_SESSION', '采集期间已切换聊天，已取消本次采集');
        }
        let usedModel = false;
        if (params.useModel) {
          const settings = await store.getSettings();
          const storedPromptCfg = normalizeAnnalsPromptConfig(params.promptConfig || (await store.getAnnalsPromptConfig()));
          const vis = evaluateLuanhongVisibility({
            cardId: cid,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            explicitlyUnlocked: Boolean(params.luanhongUnlocked),
          });
          const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
          const rawSealMsgs = buildSealCompilationPrompt(draft, { luanhongSealed, promptConfig: storedPromptCfg });
          const appliedSeal = !params.promptConfig && !storedPromptCfg.sealSystemPrompt && !storedPromptCfg.sealUserPromptTemplate
            ? applyFeaturePromptPreset(
                'chronicleSeal',
                {
                  system: rawSealMsgs.find((m) => m.role === 'system')?.content || '',
                  user: rawSealMsgs.find((m) => m.role === 'user')?.content || '',
                },
                settings.promptBudgetCenter,
              )
            : null;
          const messages = appliedSeal
            ? [{ role: 'system', content: appliedSeal.system }, { role: 'user', content: appliedSeal.user }]
            : rawSealMsgs;
          const resolvedMaxTokens = params.maxTokens !== undefined
            ? Number(params.maxTokens)
            : (storedPromptCfg.sealMaxTokens > 0
                ? storedPromptCfg.sealMaxTokens
                : resolveFeatureMaxTokens(settings.promptBudgetCenter, 'chronicleSeal'));
          const sealCtrl = typeof AbortController === 'function' ? new AbortController() : null;
          if (sealCtrl) this._activeControllers.add(sealCtrl);
          let subRes = null;
          try {
            subRes = await runRoutedCompletion('chronicleSeal', 'chiefEditor', messages, settings.scribeAssistants, {
              label: '封存此生·史志编纂',
              priority: 'manual',
              maxTokens: Number.isFinite(resolvedMaxTokens) ? resolvedMaxTokens : 0,
              timeoutMs: 120000,
              temperature: 0.35,
              signal: sealCtrl?.signal,
            });
          } finally {
            if (sealCtrl) this._activeControllers.delete(sealCtrl);
          }
          if (!scopeGuard.isCurrent(getSessionContext())) {
            return errResp(requestId, 'STALE_SESSION', '史志编纂期间已切换聊天，已取消结果回写');
          }
          if (subRes?.ok && subRes.text) {
            const parsed = parseAndValidateSealResponse(subRes.text, draft, { luanhongSealed, visibility: vis });
            if (parsed.ok && parsed.seal) {
              draft = parsed.seal;
              usedModel = true;
            }
          }
        }
        if (hostMode) draftScopes.set(draft, scopeGuard);
        return okResp(requestId, { draft, usedModel });
      },
    async commitSeal(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        if (ctx.source === 'group_disabled' || ctx.isGroup) {
          return errResp(requestId, 'GROUP_CHAT_DISABLED', '群聊模式下暂不支持封存史志以防多卡串史');
        }
        const rawDraft = params.draft || params.seal || params;
        const cid = hostMode && ctx.cardId
          ? ctx.cardId
          : (rawDraft?.source?.cardId || params.cardId || ctx.cardId || 'generic');
        if (FORBIDDEN_SEAL_CARDS.includes(cid) || FORBIDDEN_SEAL_CARDS.includes(rawDraft?.source?.cardId) || (hostMode && FORBIDDEN_SEAL_CARDS.includes(ctx.cardId))) {
          return errResp(requestId, 'FORBIDDEN_SEAL_CARD', '《康乃馨俱乐部》严守隐私隔离红线，禁止封存进公开史志');
        }
        if (hostMode && (draftScopes.get(rawDraft)?.isCurrent(ctx) === false ||
            (rawDraft.source?.cardId && rawDraft.source.cardId !== cid) ||
            (rawDraft.branchId && rawDraft.branchId !== (ctx.branchKey || DEFAULT_BRANCH_KEY)))) {
          return errResp(requestId, 'STALE_SESSION', '史志草稿与当前卡或分支不一致，请重新采集');
        }
        const scopeGuard = captureChatScope(ctx);
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const normalized = normalizeChronicleSeal(
          {
            ...rawDraft,
            source: { ...(rawDraft?.source || {}), cardId: cid },
            revision: params.parentSealSha256 ? Math.max(2, Number(rawDraft?.revision || 1) + 1) : (rawDraft?.revision || 1),
            parentSealSha256: params.parentSealSha256 || rawDraft?.parentSealSha256 || null,
            linkedStoneSha256: params.linkedStoneSha256 || rawDraft?.linkedStoneSha256 || null,
          },
          { luanhongSealed, visibility: vis },
        );
        const sealSha256 = await computeSealSha256(normalized);
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'STALE_SESSION', '封存期间已切换聊天，请重新采集');
        }
        const finalSeal = { ...normalized, sealSha256 };
        const saved = await store.saveAnnalsSeal(finalSeal);
        return okResp(requestId, { seal: saved });
      },
    async getPromptConfig(_params = {}, { requestId = null } = {}) {
        const {
          DEFAULT_ERA_EVOLUTION_USER_TEMPLATE,
          DEFAULT_SEAL_COMPILATION_USER_TEMPLATE,
          getDefaultEraEvolutionSystemPrompt,
          getDefaultSealCompilationSystemPrompt,
        } = await loadDomain('era_evolution_engine');
        const raw = await store.getAnnalsPromptConfig();
        const config = normalizeAnnalsPromptConfig(raw);
        return okResp(requestId, {
          config,
          defaults: {
            evolutionSystemPrompt: getDefaultEraEvolutionSystemPrompt({ luanhongSealed: false }),
            evolutionUserPromptTemplate: DEFAULT_ERA_EVOLUTION_USER_TEMPLATE,
            sealSystemPrompt: getDefaultSealCompilationSystemPrompt({ luanhongSealed: false }),
            sealUserPromptTemplate: DEFAULT_SEAL_COMPILATION_USER_TEMPLATE,
            maxTokenPresets: ANNALS_MAX_TOKEN_PRESETS,
          },
        });
      },
    async previewEvolution(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const seal = params.seal || (params.sealId ? await store.getAnnalsSeal(params.sealId) : null);
        if (!seal) return errResp(requestId, 'SEAL_NOT_FOUND', '未找到指定源史志');
        const universeId = params.universeId || seal.universeId || 'univ_default';
        const targetEra = params.targetEra || (seal.source?.era === 'ancient' ? 'modern' : 'wasteland');
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const customDirections = Array.isArray(params.customDirections)
          ? params.customDirections
          : await store.listCustomAnnalsDirections();

        if (!params.forceRecompute) {
          const existingLocked = await store.getEraCanonByUniverseEra(universeId, targetEra);
          if (existingLocked) {
            const { canon: scrubbed } = normalizeEraEvolutionCanon(existingLocked, { luanhongSealed, visibility: vis });
            return okResp(requestId, { canon: scrubbed, reusedLocked: true, warnings: [], source: 'locked_canon' });
          }
        }

        if (params.useModel) {
          const { buildEraEvolutionPrompt, parseAndValidateCanonResponse } = await loadDomain('era_evolution_engine');
          const settings = await store.getSettings();
          const storedPromptCfg = normalizeAnnalsPromptConfig(params.promptConfig || (await store.getAnnalsPromptConfig()));
          const rawEvoMsgs = buildEraEvolutionPrompt({
            seal,
            targetEra,
            directionPreset: params.directionPreset || 'auto',
            customDirections,
            authorNote: params.authorNote || '',
            luanhongSealed,
            promptConfig: storedPromptCfg,
          });
          const appliedEvo = !params.promptConfig && !storedPromptCfg.evolutionSystemPrompt && !storedPromptCfg.evolutionUserPromptTemplate
            ? applyFeaturePromptPreset(
                'eraEvolution',
                {
                  system: rawEvoMsgs.find((m) => m.role === 'system')?.content || '',
                  user: rawEvoMsgs.find((m) => m.role === 'user')?.content || '',
                },
                settings.promptBudgetCenter,
              )
            : null;
          const messages = appliedEvo
            ? [{ role: 'system', content: appliedEvo.system }, { role: 'user', content: appliedEvo.user }]
            : rawEvoMsgs;
          const resolvedMaxTokens = params.maxTokens !== undefined
            ? Number(params.maxTokens)
            : (storedPromptCfg.evolutionMaxTokens > 0
                ? storedPromptCfg.evolutionMaxTokens
                : resolveFeatureMaxTokens(settings.promptBudgetCenter, 'eraEvolution'));
          const evoScopeGuard = captureChatScope(ctx);
          const evoCtrl = typeof AbortController === 'function' ? new AbortController() : null;
          if (evoCtrl) this._activeControllers.add(evoCtrl);
          let subRes = null;
          try {
            subRes = await runRoutedCompletion('eraEvolution', 'chiefEditor', messages, settings.scribeAssistants, {
              label: '岁月推演·跨世演化',
              priority: 'manual',
              regenerateKey: params.forceRecompute ? `recompute_${Date.now()}` : undefined,
              maxTokens: Number.isFinite(resolvedMaxTokens) ? resolvedMaxTokens : 0,
              timeoutMs: 120000,
              temperature: 0.4,
              signal: evoCtrl?.signal,
            });
          } finally {
            if (evoCtrl) this._activeControllers.delete(evoCtrl);
          }
          if (!evoScopeGuard.isCurrent(getSessionContext())) {
            return errResp(requestId, 'STALE_SESSION', '岁月推演期间已切换聊天，已取消迟到结果回写');
          }
          if (!subRes?.ok) {
            if (params.autoFallbackOnError) {
              const localRes = buildDeterministicEraCanon({
                seal,
                universeId,
                targetEra,
                directionPreset: params.directionPreset || 'auto',
                customDirections,
                authorNote: params.authorNote || '',
                luanhongSealed,
                visibility: vis,
              });
              return okResp(requestId, {
                canon: localRes.canon,
                warnings: localRes.warnings,
                reusedLocked: false,
                source: 'local_fallback',
                degradedFromModel: subRes?.reason || 'MODEL_UNAVAILABLE',
              });
            }
            return errResp(requestId, subRes?.reason || 'MODEL_EVOLUTION_FAILED', '副模型推演未完成（不自动重发），可改用本地规则立即兜底生成', false, {
              fallbackAvailable: true,
              jobStatus: subRes?.job?.status || (subRes?.reason === 'TIMEOUT' ? 'unknown' : 'failed'),
            });
          }
          const parsed = parseAndValidateCanonResponse(subRes.text, {
            seal,
            universeId,
            targetEra,
            modelLabel: subRes.modelId || subRes.model || 'submodel',
            luanhongSealed,
            visibility: vis,
          });
          if (!parsed.ok) {
            return errResp(requestId, parsed.error || 'INVALID_MODEL_JSON', '副模型返回格式异常，请手动重试或点击本地规则立即兜底生成', false, {
              fallbackAvailable: true,
              rawError: parsed.error,
            });
          }
          return okResp(requestId, {
            canon: parsed.canon,
            warnings: parsed.warnings,
            reusedLocked: false,
            source: 'model',
          });
        }

        const localRes = buildDeterministicEraCanon({
          seal,
          universeId,
          targetEra,
          directionPreset: params.directionPreset || 'auto',
          customDirections,
          authorNote: params.authorNote || '',
          luanhongSealed,
          visibility: vis,
        });
        return okResp(requestId, {
          canon: localRes.canon,
          warnings: localRes.warnings,
          reusedLocked: false,
          source: 'local',
        });
      },
    async commitCanon({ canon = null, lock = true, campusStage = null, luanhongUnlocked = false } = {}, { requestId = null } = {}) {
        if (!canon || typeof canon !== 'object') return errResp(requestId, 'INVALID_CANON', '缺少时代定史对象');
        const ctx = getSessionContext();
        const cid = ctx.cardId || 'generic';
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const { canon: normalized, warnings } = normalizeEraEvolutionCanon(
          { ...canon, locked: Boolean(lock) },
          { luanhongSealed, visibility: vis },
        );
        const saved = await store.saveEraCanon(normalized);
        return okResp(requestId, { canon: saved, warnings });
      },
    async compileWorldbook(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const canon = params.canon || (params.canonKey ? await store.getEraCanonByKey(params.canonKey) : null);
        if (!canon) return errResp(requestId, 'CANON_NOT_FOUND', '未找到指定时代定史');
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const binding = await store.getBinding(cid, ckey, bkey);
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const { compileCanonToWorldbook } = await loadDomain('worldbook_compiler');
        const compiled = compileCanonToWorldbook(canon, {
          frequency: params.frequency || 'natural',
          lengthMode: params.lengthMode || 'unlimited',
          allowCrossEraHistory: params.allowCrossEraHistory ?? effective.allowCrossEraHistory,
          originalWorld: params.originalWorld ?? Boolean(binding?.originalWorld),
          cardId: cid,
          luanhongSealed: cid === 'jinhe.modern.campus' && !vis.canMentionName,
          visibility: vis,
          unlockedSealedIds: params.unlockedSealedIds || [],
        });
        return okResp(requestId, { compiled });
      },
    async bindWorldbook(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const canon = params.canon || (params.canonKey ? await store.getEraCanonByKey(params.canonKey) : null);
        if (!canon) return errResp(requestId, 'CANON_NOT_FOUND', '未找到指定时代定史');
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const binding = await store.getBinding(cid, ckey, bkey);
        const prevWbBinding = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const allowCrossEraHistory = params.allowCrossEraHistory ?? effective.allowCrossEraHistory;
        const originalWorld = params.originalWorld ?? Boolean(binding?.originalWorld);
        const frequency = params.frequency || 'natural';
        const previousUnlocks = prevWbBinding?.canonKey === canon.canonKey ? prevWbBinding.unlockedSealedIds : null;
        const unlockedSealedIds = params.unlockedSealedIds ?? previousUnlocks ?? [];
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const { compileCanonToWorldbook } = await loadDomain('worldbook_compiler');
        const compiled = compileCanonToWorldbook(canon, {
          frequency,
          lengthMode: params.lengthMode || 'unlimited',
          allowCrossEraHistory,
          originalWorld,
          cardId: cid,
          luanhongSealed: cid === 'jinhe.modern.campus' && !vis.canMentionName,
          visibility: vis,
          unlockedSealedIds,
        });
        const { syncWorldbookToHost } = await loadDomain('worldbook_sync');
        const syncRes = await syncWorldbookToHost({
          stContext: params.stContext ?? getSTContext(),
          fetchImpl: params.fetchImpl || null,
          compiledBook: compiled,
          canon,
          frequency,
          mode: params.mode || 'auto',
          lengthMode: params.lengthMode || prevWbBinding?.lengthMode || 'unlimited',
          branchKey: bkey,
          allowCrossEraHistory,
          originalWorld,
          prevBinding: prevWbBinding,
        });
        if (!syncRes.ok) {
          return errResp(requestId, syncRes.code || 'WORLDBOOK_SYNC_FAILED', syncRes.error || '世界书绑定未完成', false, {
            needsChoice: Boolean(syncRes.needsChoice),
            existingName: syncRes.existingName || '',
            options: syncRes.options || [],
          });
        }
        const storedRecord = await store.saveWorldbookBinding({
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          record: {
            ...syncRes.bindingRecord,
            unlockedSealedIds,
          },
        });
        return okResp(requestId, {
          ...syncRes,
          binding: storedRecord,
          compiledMeta: compiled.meta,
        });
      },
    async unbindWorldbook(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const prev = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const { unbindWorldbookFromHost } = await loadDomain('worldbook_sync');
        const unbindRes = await unbindWorldbookFromHost({
          stContext: params.stContext ?? getSTContext(),
          fetchImpl: params.fetchImpl || null,
          bindingRecord: prev,
        });
        if (!unbindRes.ok) {
          return errResp(requestId, unbindRes.code || 'WORLDBOOK_UNBIND_FAILED', unbindRes.error || '卸载世界书失败');
        }
        await store.deleteWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        return okResp(requestId, unbindRes);
      },
    async setFrequency(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const prev = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        if (!prev || !prev.canonKey) {
          return errResp(requestId, 'NO_ACTIVE_WORLDBOOK_BINDING', '当前聊天尚未绑定史志世界书');
        }
        return api.annals.bindWorldbook({
          ...params,
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          canonKey: prev.canonKey,
          mode: prev.mode === 'off' ? 'builtin_b2' : prev.mode,
          frequency: params.frequency || 'natural',
          lengthMode: params.lengthMode ?? prev.lengthMode ?? 'unlimited',
          unlockedSealedIds: params.unlockedSealedIds ?? prev.unlockedSealedIds ?? [],
        }, { requestId });
      },
    async getBindingStatus(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const binding = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const { inspectChatWorldbookSlot } = await loadDomain('worldbook_sync');
        const slot = inspectChatWorldbookSlot(params.stContext ?? getSTContext());
        return okResp(requestId, { binding, slot });
      },
    async exportWorldbookJson(params = {}, { requestId = null } = {}) {
        const compRes = await api.annals.compileWorldbook(params, { requestId });
        if (!compRes.ok) return compRes;
        const { buildWorldbookExportPayload } = await loadDomain('worldbook_sync');
        const payload = buildWorldbookExportPayload(compRes.data.compiled, {
          filenameBase: params.filenameBase || `金河史志_${compRes.data.compiled.meta?.canonKey || 'export'}`,
        });
        return okResp(requestId, payload);
      },
    async unsealItem({ sealId = '', category = '', itemId = '', unlockNote = '' } = {}, { requestId = null } = {}) {
        if (!sealId || !category || !itemId) {
          return errResp(requestId, 'INVALID_UNSEAL_PARAMS', '缺少史志 ID、分类或条目 ID');
        }
        const seals = await store.listAnnalsSeals();
        const targetSeal = seals.find((s) => s.sealId === sealId);
        if (!targetSeal) return errResp(requestId, 'SEAL_NOT_FOUND', '未找到指定史志卷宗');
        const list = targetSeal.annals?.[category];
        if (!Array.isArray(list)) return errResp(requestId, 'INVALID_CATEGORY', '未找到指定史志分类');
        const idx = list.findIndex((it) => it && it.id === itemId);
        if (idx < 0) return errResp(requestId, 'ITEM_NOT_FOUND', '未找到指定密封条目');
        const prevItem = list[idx];
        if (prevItem.visibility !== 'sealed') {
          return errResp(requestId, 'NOT_SEALED', '该条目未密封或已经启封');
        }
        const cleanNote = String(unlockNote || '').trim() || '玩家考据启封';
        const unsealedAt = new Date().toISOString();
        const nextList = list.map((it, i) => (i === idx ? { ...it, visibility: 'public', unsealedAt, unsealNote: cleanNote } : it));
        const updatedDraft = {
          ...targetSeal,
          revision: Math.max(1, Number(targetSeal.revision || 1)) + 1,
          annals: {
            ...targetSeal.annals,
            [category]: nextList,
          },
        };
        const sealSha256 = await computeSealSha256(updatedDraft);
        const savedSeal = await store.saveAnnalsSeal({ ...updatedDraft, sealSha256 });

        const unlockedCanonKeys = [];
        const allCanons = await store.listEraCanons();
        // 不同卷内允许相同标题和局部 ID。仅修改该卷对应器物，旧版无源 ID 时只认精确 ID。
        const isRelic = category === 'relics' || category === 'slices';
        for (const c of allCanons) {
          if (!isRelic || c.sourceSealId !== sealId) continue;
          const relics = Array.isArray(c.relicEvolutions) ? c.relicEvolutions : [];
          let touched = false;
          const nextRelics = relics.map((r) => {
            if (r?.visibility === 'sealed' && (r.sourceRelicId || r.id) === itemId) {
              touched = true;
              const missing = ['destroyed', 'lost'].includes(r.currentState);
              const discoveryHook = missing ? r.discoveryHook : appendRelicDetail(r.discoveryHook || '', relicDetail(prevItem));
              return { ...r, discoveryHook, visibility: 'public', unsealedAt, unsealNote: cleanNote };
            }
            return r;
          });
          if (touched) {
            await store.saveEraCanon({ ...c, relicEvolutions: nextRelics });
            unlockedCanonKeys.push(c.canonKey);
          }
        }
        let resyncedWorldbook = false;
        if (unlockedCanonKeys.length > 0) {
          const ctxNow = getSessionContext();
          const cidNow = ctxNow.cardId || 'generic';
          const ckeyNow = resolveScopedChatKey(null, ctxNow) || 'default';
          const bkeyNow = ctxNow.branchKey || DEFAULT_BRANCH_KEY;
          const activeBind = await store.getWorldbookBinding({ cardId: cidNow, chatKey: ckeyNow, branchKey: bkeyNow });
          if (activeBind && unlockedCanonKeys.includes(activeBind.canonKey) && activeBind.mode !== 'off') {
            const mergedUnlocked = Array.from(new Set([...(activeBind.unlockedSealedIds || []), itemId]));
            const syncAgain = await api.annals.bindWorldbook({
              cardId: cidNow,
              chatKey: ckeyNow,
              branchKey: bkeyNow,
              canonKey: activeBind.canonKey,
              mode: activeBind.mode,
              frequency: activeBind.frequency || 'natural',
              lengthMode: activeBind.lengthMode || 'unlimited',
              unlockedSealedIds: mergedUnlocked,
            });
            resyncedWorldbook = Boolean(syncAgain?.ok);
          }
        }
        return okResp(requestId, {
          seal: savedSeal,
          unsealedItem: nextList[idx],
          unlockedCanonKeys,
          resyncedWorldbook,
        });
      },
    async generateRootSeekingPrompt({ canonKey = '', targetType = 'auto', targetId = '', cardId = null, chatKey = null, branchKey = null, campusStage = null, luanhongUnlocked = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'default';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const eff = resolveEffectiveBehavior(settings, { cardId: cid, chatKey: ckey, branchKey: bkey });
        if (eff.memoryMode === 'off' || !eff.allowCrossEraHistory) {
          return errResp(requestId, 'CROSS_ERA_DISABLED', '当前聊天已关闭跨世记忆或处于原味模式，无法发起主动寻根');
        }
        let canon = canonKey ? await store.getEraCanonByKey(canonKey) : null;
        if (!canon) {
          const all = await store.listEraCanons();
          canon = all[0] || null;
        }
        if (!canon) return errResp(requestId, 'CANON_NOT_FOUND', '请先锁盘一份时代定史后再发起主动寻根');

        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(luanhongUnlocked ?? ctx.luanhongUnlocked),
        });
        const safe = (t) => scrubLuanhongLeak(String(t || '').trim(), vis);
        const clanName = safe(canon.familyFate?.clanName || '旧族');
        const era = canon.targetEra || 'modern';

        const descs = Array.isArray(canon.descendants) ? canon.descendants : [];
        const places = Array.isArray(canon.placeEvolutions) ? canon.placeEvolutions : [];
        const relics = Array.isArray(canon.relicEvolutions) ? canon.relicEvolutions : [];
        const folks = Array.isArray(canon.folkloreAndDisputes) ? canon.folkloreAndDisputes : [];

        let pickedType = targetType;
        if (pickedType === 'auto') {
          if (places.length > 0) pickedType = 'place';
          else if (descs.length > 0) pickedType = 'descendant';
          else if (relics.length > 0) pickedType = 'relic';
          else pickedType = 'folklore';
        }

        let title = '';
        let promptText = '';
        let hint = '';

        if (pickedType === 'descendant' && descs.length > 0) {
          const d = (targetId && descs.find((x) => x.id === targetId)) || descs[0];
          const placeStr = Array.isArray(d.encounterPlaces) && d.encounterPlaces[0] ? safe(d.encounterPlaces[0]) : (era === 'wasteland' ? '锈镇集市' : '金河老街');
          title = `寻访后人 · ${safe(d.name)}`;
          hint = `目标：${safe(d.name)}（${safe(d.occupation || '市井后人')}）`;
          promptText = era === 'wasteland'
            ? `（我在${placeStr}一带打听旧城旧族「${clanName}」的下落，听说有个叫${safe(d.name)}的人偶尔会在附近落脚，便顺着旧货摊和拾荒者的口风去碰碰运气。）`
            : `（我特意绕道去了一趟${placeStr}，顺口向附近熟人打听起当年「${clanName}」留下的老街旧事，看看能不能偶遇听说还留在这一带的${safe(d.name)}。）`;
        } else if (pickedType === 'relic' && relics.length > 0) {
          const r = (targetId && relics.find((x) => x.id === targetId)) || relics[0];
          title = `考据旧物 · ${safe(r.name)}`;
          hint = r.visibility === 'sealed' ? safe(r.unlockHint || '尚未启封') : safe(r.discoveryHook || '按旧物线索顺藤摸瓜');
          promptText = era === 'wasteland'
            ? `（我在黑市旧货堆和残骸拾荒摊之间翻找线索，想打听一件与旧时代「${clanName}」有关的残物——「${safe(r.name)}」是否真有人见过。）`
            : `（我走进老城区旧书店与古玩摊，随口向老板打听起「${clanName}」流传下来的那件旧物「${safe(r.name)}」，想看看地方志或老街坊里有没有它的下落。）`;
        } else if (pickedType === 'folklore' && folks.length > 0) {
          const f = (targetId && folks.find((x) => x.id === targetId)) || folks[0];
          title = `查证旧闻 · ${safe(f.title)}`;
          hint = '比对官修旧志与民间传闻';
          promptText = `（我翻出地方志里关于「${clanName}」的零星记载，顺便向身边熟悉老城掌故的人聊起「${safe(f.title)}」这桩旧闻，想听听民间流传的版本究竟和正史差了多少。）`;
        } else {
          const p = (targetId && places.find((x) => x.id === targetId)) || places[0];
          const pName = p ? safe(p.modernName) : (era === 'wasteland' ? '旧城渡口废墟' : '金河老街旧址');
          title = `踏勘旧迹 · ${pName}`;
          hint = p?.description ? safe(p.description) : '实地寻访百年地标变迁';
          promptText = era === 'wasteland'
            ? `（我沿着旧地图的残缺坐标摸到「${pName}」外围，仔细打量风化的砖石与残留招牌，想看看当年「${clanName}」留下的痕迹如今变成了什么模样。）`
            : `（闲来无事，我顺着老城路牌走到了「${pName}」，一边打量周遭早已变样的街景，一边随口向路边小店或老街坊打听这里百年前和「${clanName}」的渊源。）`;
        }

        return okResp(requestId, {
          canonKey: canon.canonKey,
          targetEra: era,
          targetType: pickedType,
          title,
          hint,
          promptText: safe(promptText),
        });
      },
    async getLineageGraph({ universeId = '', cardId = null, campusStage = null, luanhongUnlocked = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'generic';
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(luanhongUnlocked ?? ctx.luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const [seals, canons] = await Promise.all([
          store.listAnnalsSeals(),
          store.listEraCanons(),
        ]);
        const { buildAnnalsLineageGraph } = await loadDomain('annals_lineage_graph');
        const graph = buildAnnalsLineageGraph({
          seals,
          canons,
          universeId,
          luanhongSealed,
          visibility: vis,
        });
        return okResp(requestId, { graph });
      }
  };
}
