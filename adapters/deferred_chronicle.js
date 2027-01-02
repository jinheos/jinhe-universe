/**
 * 金河宇宙 OS · 太史令编年史延迟服务（从 adapters/bridge.js 拆出）
 */
import { listHostPromptPresets, normalizeMemoryPromptsConfig, readHostPromptPreset } from '../core/memory_prompts.js';
import { normalizeScribeConfig } from '../core/scribe_assistants.js';
import { DEFAULT_BRANCH_KEY } from '../core/store.js';

export function createService({ chronicleEngine, errResp, getSTContext, getSessionContext, getSessionEpoch, loadDomain, okResp, resolveScopedChatKey, scribeAssistants, store }) {
  return {
      async list(
        { cardId = null, chatKey = null, branchAnchor = undefined, allBranches = false, includeVoided = true } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const resolvedAnchor = allBranches
          ? null
          : branchAnchor !== undefined
            ? branchAnchor
            : ctx.branchKey || null;
        const list = await store.listChronicles({
          cardId: cid,
          chatKey: ckey,
          branchAnchor: resolvedAnchor,
          includeVoided,
        });
        return okResp(requestId, list);
      },

      async getMaxDiaryEndFloor({ cardId = null, chatKey = null, branchAnchor = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const end = await store.getMaxDiaryEndFloor({
          cardId: cid,
          chatKey: ckey,
          branchAnchor: branchAnchor || ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, end);
      },

      async edit(id, patch = {}, { requestId = null } = {}) {
        const res = await chronicleEngine.editEntry(id, patch);
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res);
      },

      async recall(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await chronicleEngine.recall({
          cardId: params.cardId || ctx.cardId,
          chatKey: resolveScopedChatKey(params.chatKey, ctx),
          branchAnchor: params.branchAnchor || ctx.branchKey || 'b.main',
          placeId: params.placeId || '',
          placeName: params.placeName || '',
          presentActorIds: params.presentActorIds || [],
          recentText: params.recentText || ctx.recentText || '',
          currentFloor: params.currentFloor ?? ctx.currentFloor ?? 0,
          campusStage: params.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked),
          mutedIds: params.mutedIds || [],
          topK: params.topK ?? 4,
          liveMessages: params.liveMessages ?? (Array.isArray(ctx.messages) ? ctx.messages : null),
        });
        return okResp(requestId, res);
      },

      async runDiary(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await chronicleEngine.runAsyncDiaryJob({
          cardId: params.cardId || ctx.cardId,
          chatKey: resolveScopedChatKey(params.chatKey, ctx),
          branchAnchor: params.branchAnchor || ctx.branchKey || 'b.main',
          messages: params.messages || ctx.messages || [],
          floorRange: params.floorRange || [0, 0],
          placeId: params.placeId || '',
          presentActorIds: params.presentActorIds || [],
          sessionEpoch: params.sessionEpoch ?? getSessionEpoch(),
          verifySession: params.verifySession || null,
        });
        if (!res.ok) {
          return errResp(requestId, res.discarded ? 'STALE_SESSION' : 'BAD_CODE', res.reason || '起居注任务未落库', false, res);
        }
        return okResp(requestId, res);
      },

      async summarizeRecentNow(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchAnchor || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const messages = Array.isArray(params.messages) ? params.messages : Array.isArray(ctx.messages) ? ctx.messages : [];
        if (!cid || !ckey || messages.length < 2) {
          return errResp(requestId, 'EMPTY', '当前对话楼层不足，暂无可总结的新内容');
        }
        const settings = await store.getSettings();
        const step = Math.max(4, Math.min(20, Number(params.stepSize || settings.scribeAssistants?.stepSize || 10)));
        const lastEnd = await store.getMaxDiaryEndFloor({ cardId: cid, chatKey: ckey, branchAnchor: bkey });
        const startFloor = Math.max(1, lastEnd + 1);
        const endFloor = Math.min(messages.length - 1, startFloor + step - 1);
        if (endFloor < startFloor) {
          return errResp(requestId, 'EMPTY', '最近楼层已全部归入起居注，无需重复总结');
        }
        const res = await chronicleEngine.runAsyncDiaryJob({
          cardId: cid,
          chatKey: ckey,
          branchAnchor: bkey,
          messages,
          floorRange: [startFloor, endFloor],
          placeId: params.placeId || ctx.placeId || '',
          presentActorIds: params.presentActorIds || ctx.presentActorIds || [],
          sessionEpoch: getSessionEpoch(),
        });
        if (!res.ok) {
          return errResp(requestId, res.discarded ? 'STALE_SESSION' : 'BAD_CODE', res.reason || '起居注总结失败', false, res);
        }
        return okResp(requestId, res);
      },

      async mergeGazetteer(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await chronicleEngine.mergeToGazetteer({
          cardId: params.cardId || ctx.cardId,
          chatKey: resolveScopedChatKey(params.chatKey, ctx),
          branchAnchor: params.branchAnchor || ctx.branchKey || 'b.main',
          manualConfirmed: Boolean(params.manualConfirmed),
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res);
      },

      async unmergeGazetteer(gazetteerId, { requestId = null } = {}) {
        const res = await chronicleEngine.unmergeGazetteer(gazetteerId);
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res);
      },

      async draftStone(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'jinhe.ancient.family';
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchAnchor || ctx.branchKey || 'b.main';
        const res = await chronicleEngine.draftStoneFromChronicles({
          cardId: cid,
          era: params.era || ctx.meta?.era || 'ancient',
          chatKey: ckey,
          branchAnchor: bkey,
          timelineId: params.timelineId,
          branchId: params.branchId,
          revision: params.revision,
          parent: params.parent,
          clan: params.clan,
          peakRank: params.peakRank,
          eventId: params.eventId,
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        try {
          const vaultRaw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (vaultRaw && res.data?.stone) {
            const { extractVaultStoneHighlights } = await loadDomain('memory_vault');
            const hl = extractVaultStoneHighlights(vaultRaw, {
              cardId: cid,
              campusStage: ctx.campusStage ?? 0,
              luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
              liveMessages: Array.isArray(ctx.messages) ? ctx.messages : null,
            });
            res.data.vaultHighlights = hl;
            if (hl.heirlooms.length > 0 && Array.isArray(res.data.stone.relics)) {
              const existingNames = new Set(res.data.stone.relics.map((r) => (typeof r === 'string' ? r : r?.name)));
              for (const h of hl.heirlooms) {
                if (!existingNames.has(h.name) && res.data.stone.relics.length < 6) {
                  res.data.stone.relics.push(h.name);
                }
              }
            }
          }
        } catch {
          // 静默兜底
        }
        return okResp(requestId, res.data);
      },

      planSoftFold: (messages, range) => chronicleEngine.planSoftFold(messages, range),
      hasCardStateAnchor: (message, floorIdx) => chronicleEngine.hasCardStateAnchor(message, floorIdx),
      computeFloorFingerprint: (messages, endFloor) => chronicleEngine.computeFloorFingerprint(messages, endFloor),

      async configureAssistants(configPatch = {}, keysPatch = {}, { requestId = null } = {}) {
        const prev = (await store.getSettings()).scribeAssistants;
        const merged = normalizeScribeConfig({
          ...prev,
          ...configPatch,
          memoryPrompts: configPatch.memoryPrompts
            ? { ...(prev.memoryPrompts || {}), ...configPatch.memoryPrompts }
            : prev.memoryPrompts,
          slots: {
            inkSearch: { ...prev.slots.inkSearch, ...(configPatch.slots?.inkSearch || {}) },
            diaryClerk: { ...prev.slots.diaryClerk, ...(configPatch.slots?.diaryClerk || {}) },
            chiefEditor: { ...prev.slots.chiefEditor, ...(configPatch.slots?.chiefEditor || {}) },
            reranker: { ...prev.slots.reranker, ...(configPatch.slots?.reranker || {}) },
          },
        });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        if (keysPatch && typeof keysPatch === 'object') {
          for (const [slotKey, val] of Object.entries(keysPatch)) {
            if (typeof val === 'string') {
              scribeAssistants.vault.setKey(slotKey, val);
            }
          }
        }
        const modelChanged =
          prev.slots.inkSearch.model &&
          merged.slots.inkSearch.model &&
          prev.slots.inkSearch.model !== merged.slots.inkSearch.model;
        return okResp(requestId, {
          config: merged,
          keyPresence: scribeAssistants.vault.getPresenceMap(merged.sharePrimaryKey),
          ownKeyPresence: scribeAssistants.vault.getOwnPresenceMap(),
          cooldowns: {
            inkSearch: scribeAssistants.isCoolingDown('inkSearch'),
            diaryClerk: scribeAssistants.isCoolingDown('diaryClerk'),
            chiefEditor: scribeAssistants.isCoolingDown('chiefEditor'),
            reranker: scribeAssistants.isCoolingDown('reranker'),
          },
          modelChanged: Boolean(modelChanged),
        });
      },

      async rebuildVectorIndex({ requestId = null } = {}) {
        const settings = await store.getSettings();
        const activeModel = settings.scribeAssistants?.slots?.inkSearch?.model || '';
        const removed = await store.clearVectorsForOtherModels(activeModel);
        return okResp(requestId, { activeModel, removedStaleVectors: removed });
      },

      async getAssistantStatus({ requestId = null } = {}) {
        const settings = await store.getSettings();
        const cfg = normalizeScribeConfig(settings.scribeAssistants);
        return okResp(requestId, {
          config: cfg,
          keyPresence: scribeAssistants.vault.getPresenceMap(cfg.sharePrimaryKey),
          ownKeyPresence: scribeAssistants.vault.getOwnPresenceMap(),
          cooldowns: {
            inkSearch: scribeAssistants.isCoolingDown('inkSearch'),
            diaryClerk: scribeAssistants.isCoolingDown('diaryClerk'),
            chiefEditor: scribeAssistants.isCoolingDown('chiefEditor'),
            reranker: scribeAssistants.isCoolingDown('reranker'),
          },
        });
      },

      async fetchAssistantModels({ baseUrl = '', slot = 'diaryClerk', apiKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const cfg = normalizeScribeConfig(settings.scribeAssistants);
        const targetUrl = String(baseUrl || cfg.slots?.[slot]?.baseUrl || '').trim();
        const key = String(apiKey || '').trim() || scribeAssistants.vault.getKey(slot, cfg.sharePrimaryKey);
        const res = await scribeAssistants.fetchModels(targetUrl, key);
        if (!res.ok) {
          return errResp(requestId, res.reason || 'FETCH_MODELS_FAILED', `拉取模型失败（${res.status || res.reason || '网络异常'}）`);
        }
        return okResp(requestId, { models: res.models, latencyMs: res.latencyMs });
      },

      async testAssistantSlot({ slot = 'diaryClerk', configPatch = {}, apiKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizeScribeConfig(settings.scribeAssistants);
        const merged = normalizeScribeConfig({
          ...prev,
          ...configPatch,
          slots: {
            inkSearch: { ...prev.slots.inkSearch, ...(configPatch.slots?.inkSearch || {}) },
            diaryClerk: { ...prev.slots.diaryClerk, ...(configPatch.slots?.diaryClerk || {}) },
            chiefEditor: { ...prev.slots.chiefEditor, ...(configPatch.slots?.chiefEditor || {}) },
            reranker: { ...prev.slots.reranker, ...(configPatch.slots?.reranker || {}) },
          },
        });
        const res = await scribeAssistants.testSlotConnection(slot, merged, { overrideKey: apiKey });
        if (!res.ok) {
          return errResp(requestId, res.reason || 'TEST_FAILED', `连通失败（${res.status || res.reason || '请检查地址/密钥/模型'}）`);
        }
        return okResp(requestId, { modelId: res.modelId, latencyMs: res.latencyMs });
      },

      async clearAssistantCooldown({ slot = null } = {}, { requestId = null } = {}) {
        scribeAssistants.clearCooldown(slot || undefined);
        return okResp(requestId, { cleared: slot || 'all' });
      },

      async listHostPromptPresets({ requestId = null } = {}) {
        const stCtx = getSTContext();
        const listInfo = listHostPromptPresets(stCtx);
        const activePreview = listInfo.available ? readHostPromptPreset(stCtx) : { ok: false, text: '', promptCount: 0 };
        return okResp(requestId, {
          ...listInfo,
          activePreview: activePreview.ok
            ? { presetName: activePreview.presetName, promptCount: activePreview.promptCount, chars: activePreview.text.length }
            : null,
        });
      },

      async importHostPromptPreset({ presetName = '', customName = '', activate = true } = {}, { requestId = null } = {}) {
        const stCtx = getSTContext();
        const hostRes = readHostPromptPreset(stCtx, { presetName });
        if (!hostRes.ok) {
          return errResp(requestId, hostRes.reason || 'HOST_PRESET_UNAVAILABLE', '未能从酒馆读取到有效预设（请确认已在酒馆加载 Chat Completion 预设）');
        }
        const settings = await store.getSettings();
        const prevCfg = normalizeScribeConfig(settings.scribeAssistants);
        const mp = normalizeMemoryPromptsConfig(prevCfg.memoryPrompts);
        const id = `st_imp_${Date.now().toString(36)}`;
        const newPreset = {
          id,
          builtin: false,
          name: String(customName || '').trim().slice(0, 64) || `酒馆导入 · ${hostRes.presetName}`,
          preamble: hostRes.text,
          extraRules: '',
          source: `st:${hostRes.presetName}`,
          updatedAt: Date.now(),
        };
        const nextMp = normalizeMemoryPromptsConfig({
          ...mp,
          mode: activate ? 'preset' : mp.mode,
          activePresetId: activate ? id : mp.activePresetId,
          customPresets: [newPreset, ...mp.customPresets.filter((p) => p.id !== id)],
        });
        const merged = normalizeScribeConfig({ ...prevCfg, memoryPrompts: nextMp });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        return okResp(requestId, {
          preset: nextMp.customPresets.find((p) => p.id === id) || newPreset,
          promptCount: hostRes.promptCount,
          skippedMarkers: hostRes.skippedMarkers,
          memoryPrompts: merged.memoryPrompts,
        });
      },

      async saveMemoryPromptPreset({ id = '', name = '', preamble = '', extraRules = '', activate = false } = {}, { requestId = null } = {}) {
        const cleanName = String(name || '').trim().slice(0, 64);
        if (!cleanName) return errResp(requestId, 'EMPTY_NAME', '请填写预设名称');
        const settings = await store.getSettings();
        const prevCfg = normalizeScribeConfig(settings.scribeAssistants);
        const mp = normalizeMemoryPromptsConfig(prevCfg.memoryPrompts);
        const targetId = String(id || '').trim().replace(/[^a-zA-Z0-9._-]/g, '') || `custom_${Date.now().toString(36)}`;
        const entry = {
          id: targetId,
          builtin: false,
          name: cleanName,
          preamble: String(preamble || '').trim(),
          extraRules: String(extraRules || '').trim(),
          source: 'user',
          updatedAt: Date.now(),
        };
        const listWithout = mp.customPresets.filter((p) => p.id !== targetId);
        const nextMp = normalizeMemoryPromptsConfig({
          ...mp,
          mode: activate ? 'preset' : mp.mode,
          activePresetId: activate ? targetId : mp.activePresetId,
          customPresets: [entry, ...listWithout],
        });
        const merged = normalizeScribeConfig({ ...prevCfg, memoryPrompts: nextMp });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        return okResp(requestId, {
          preset: merged.memoryPrompts.customPresets.find((p) => p.id === targetId) || entry,
          memoryPrompts: merged.memoryPrompts,
        });
      },

      async deleteMemoryPromptPreset({ id = '' } = {}, { requestId = null } = {}) {
        const targetId = String(id || '').trim();
        if (!targetId) return errResp(requestId, 'EMPTY_ID', '缺少预设 ID');
        const settings = await store.getSettings();
        const prevCfg = normalizeScribeConfig(settings.scribeAssistants);
        const mp = normalizeMemoryPromptsConfig(prevCfg.memoryPrompts);
        const nextList = mp.customPresets.filter((p) => p.id !== targetId);
        const nextMp = normalizeMemoryPromptsConfig({
          ...mp,
          activePresetId: mp.activePresetId === targetId ? 'archivist_standard' : mp.activePresetId,
          vaultPresetId: mp.vaultPresetId === targetId ? '' : mp.vaultPresetId,
          diaryPresetId: mp.diaryPresetId === targetId ? '' : mp.diaryPresetId,
          gazetteerPresetId: mp.gazetteerPresetId === targetId ? '' : mp.gazetteerPresetId,
          customPresets: nextList,
        });
        const merged = normalizeScribeConfig({ ...prevCfg, memoryPrompts: nextMp });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        return okResp(requestId, { deletedId: targetId, memoryPrompts: merged.memoryPrompts });
      },
  };
}
