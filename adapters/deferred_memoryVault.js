/**
 * 金河宇宙 OS · 记忆金库延迟服务（从 adapters/bridge.js 拆出）
 */
import { beginAiActivity } from '../core/ai_activity.js';
import { classifyScribeDegradeReason } from '../core/memory_prompts.js';
import { resolveFeatureMaxTokens } from '../core/prompt_budget_center.js';
import { normalizeScribeConfig } from '../core/scribe_assistants.js';
import { DEFAULT_BRANCH_KEY } from '../core/store.js';

export function createService({ errResp, getSTContext, getSessionContext, getSessionEpoch, hostMode, loadDomain, okResp, resolveScopedChatKey, resolveScopedMemoryBudgets, runRoutedCompletion, scribeAssistants, store, withVaultLock }) {
  return {
      async get(params = {}, { requestId = null } = {}) {
        const { normalizeVault, filterVaultByLiveMessages } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return okResp(requestId, { vault: normalizeVault(null), filtered: normalizeVault(null), hiddenByFloorOrSwipe: 0 });
        const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const vault = normalizeVault(raw);
        const liveMessages = params.liveMessages ?? (Array.isArray(ctx.messages) ? ctx.messages : null);
        const { filtered, hiddenCount } = filterVaultByLiveMessages(vault, liveMessages);
        return okResp(requestId, { vault, filtered, hiddenByFloorOrSwipe: hiddenCount });
      },

      async upsertItem(params = {}, { requestId = null } = {}) {
        const { upsertVaultRow } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = upsertVaultRow(raw, params.table, { ...(params.item || {}), source: params.item?.source || 'manual' });
          if (!res.ok) return errResp(requestId, res.reason || 'INVALID_ROW', '条目内容为空或表名无效');
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { vault: res.vault, row: res.row });
        });
      },

      async deleteItem(params = {}, { requestId = null } = {}) {
        const { deleteVaultRow } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = deleteVaultRow(raw, params.table, params.id);
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { deleted: res.ok, vault: res.vault });
        });
      },

      async setPlayerMemo(params = {}, { requestId = null } = {}) {
        const { normalizeVault } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        const hasAppend = Object.prototype.hasOwnProperty.call(params, 'appendEntry') && params.appendEntry !== undefined;
        const hasMemo = Object.prototype.hasOwnProperty.call(params, 'memo') && params.memo !== undefined;
        const hasPlayerMemo = Object.prototype.hasOwnProperty.call(params, 'playerMemo') && params.playerMemo !== undefined;
        if (!hasAppend && !hasMemo && !hasPlayerMemo) {
          return errResp(requestId, 'MISSING_MEMO', '缺少 memo / playerMemo / appendEntry 参数，已拒绝覆写已有备忘');
        }
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const existingMemo = String(raw?.playerMemo || '').trim();
          if (hasAppend) {
            const cleanEntry = normalizeVault({ playerMemo: String(params.appendEntry || '') }).playerMemo.replace(/\n+/g, ' ').trim();
            if (!cleanEntry) {
              return errResp(requestId, 'EMPTY_MEMO_ENTRY', '备忘条目清洗后为空，未写入');
            }
            const candidate = existingMemo ? `${existingMemo}\n- ${cleanEntry}` : `- ${cleanEntry}`;
            if (candidate.length > 600) {
              return errResp(requestId, 'MEMO_LIMIT_EXCEEDED', '常驻备忘剩余字数不足以完整写入本条（上限 600 字），请先精简旧备忘');
            }
            const vault = normalizeVault({ ...(raw || {}), playerMemo: candidate, updatedAt: Date.now() });
            await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault });
            return okResp(requestId, { vault, truncated: false, writtenLength: vault.playerMemo.length });
          }
          const rawText = String(hasMemo ? params.memo : params.playerMemo);
          const cleanedFull = normalizeVault({ playerMemo: rawText }).playerMemo;
          let finalMemo = cleanedFull;
          let truncated = rawText.length > 600 || cleanedFull.length > 600;
          if (rawText.length > 600 && rawText.includes('\n')) {
            // 按完整行裁剪，防止末尾只剩几字时截出半行假新增
            const lines = rawText.split(/\r?\n/);
            const kept = [];
            let acc = 0;
            for (const line of lines) {
              const add = (kept.length ? 1 : 0) + line.length;
              if (acc + add > 600) break;
              kept.push(line);
              acc += add;
            }
            finalMemo = normalizeVault({ playerMemo: kept.join('\n') }).playerMemo;
            truncated = true;
            // 若首行本身超 600 字导致整行裁剪后为空，直接拒写并保留原备忘
            if (!finalMemo) {
              return errResp(requestId, 'MEMO_LIMIT_EXCEEDED', '首行已超过常驻备忘 600 字上限，未写入并已保留原备忘');
            }
          }
          if (!finalMemo && existingMemo && params.allowClear !== true) {
            return errResp(requestId, 'CLEAR_CONFIRM_REQUIRED', '输入清洗后为空，清空已有备忘需显式传入 allowClear: true');
          }
          const vault = normalizeVault({ ...(raw || {}), playerMemo: finalMemo, updatedAt: Date.now() });
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault });
          return okResp(requestId, { vault, truncated, writtenLength: vault.playerMemo.length });
        });
      },

      async syncMvuNow(params = {}, { requestId = null } = {}) {
        const { extractMvuDiffToVault } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        const statData = params.statData || ctx.mvuStatData || ctx.statData || null;
        if (!statData || typeof statData !== 'object') {
          return okResp(requestId, { synced: false, reason: 'NO_MVU', changes: [], diffSummary: '', anchors: { date: '', place: '', presentActors: [] } });
        }
        const stChat = Array.isArray(getSTContext?.()?.chat) ? getSTContext().chat : [];
        const liveMessages = Array.isArray(params.messages) ? params.messages : Array.isArray(ctx.messages) ? ctx.messages : stChat;
        const latestLiveFloor = liveMessages.length > 0 ? liveMessages.length - 1 : null;
        const floor = params.floor ?? (latestLiveFloor !== null ? latestLiveFloor : ctx.currentFloor ?? 0);
        const swipeId = params.swipeId ?? (liveMessages[floor]?.swipe_id ?? null);
        // 真实删楼后（当前有效顶楼回退到目标楼）允许主动重建快照，而延迟旧楼回包仍拦截
        const isActiveFloorRollback =
          params.allowFloorRollback === true ||
          (latestLiveFloor !== null && Number(floor) === latestLiveFloor);
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const diff = extractMvuDiffToVault(raw, statData, {
            floor,
            swipeId,
            recordUndo: Boolean(params.recordUndo),
            allowFloorRollback: isActiveFloorRollback,
            cardId: cid,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
          });
          if (diff.skippedStaleFloor) {
            return okResp(requestId, { synced: false, ...diff });
          }
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: diff.vault });
          return okResp(requestId, { synced: true, ...diff });
        });
      },

      async supplementRecentNow(params = {}, { requestId = null } = {}) {
        const {
          applySupplementToVault,
          buildCompactMvuSnapshot,
          buildVaultSupplementPrompt,
          computeFloorFingerprint,
          extractLocalVaultSupplement,
          extractMvuDiffToVault,
          normalizeVault,
          parseVaultSupplementJson,
        } = await loadDomain('memory_vault');
        const epochAtStart = getSessionEpoch();
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const stChat = Array.isArray(getSTContext?.()?.chat) ? getSTContext().chat : [];
        const messages = Array.isArray(params.messages) ? params.messages : Array.isArray(ctx.messages) ? ctx.messages : stChat;
        if (!cid || !ckey || messages.length < 2) {
          return errResp(requestId, 'EMPTY', '当前对话楼层不足，暂无可补记的新内容');
        }
        const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
        let vault = normalizeVault(raw);
        const startVaultSnapSig = JSON.stringify(vault.lastMvuSnapshot || null);
        const endFloorMax = messages.length - 1;
        const swipeId = messages[endFloorMax]?.swipe_id ?? null;

        // 1) 先跑 0 耗本地 MVU 差分，避免副模型重复抄写数值
        const statData = params.statData || ctx.mvuStatData || ctx.statData || null;
        const mvuVisOpts = {
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
        };
        const requestStatSig = statData && typeof statData === 'object' ? JSON.stringify(buildCompactMvuSnapshot(statData, mvuVisOpts) || null) : null;
        let mvuChanges = [];
        let mvuDiffSummary = '';
        let anchors = { date: '', place: params.placeName || ctx.placeName || '', presentActors: params.presentActorNames || [] };
        if (statData && typeof statData === 'object') {
          const diff = extractMvuDiffToVault(vault, statData, {
            floor: endFloorMax,
            swipeId,
            recordUndo: false,
            cardId: cid,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
          });
          vault = diff.vault;
          mvuChanges = diff.changes;
          mvuDiffSummary = diff.diffSummary;
          anchors = { ...anchors, ...diff.anchors };
        }

        const step = Math.max(4, Math.min(12, Number(params.stepSize || 6)));
        let startFloor = Math.max(1, vault.lastSupplementFloor + 1);
        let endFloor = Math.min(endFloorMax, startFloor + step - 1);
        if (endFloor < startFloor) {
          // 允许手动重新整理最近几楼
          startFloor = Math.max(1, endFloorMax - step + 1);
          endFloor = endFloorMax;
        }
        const floorRange = [startFloor, endFloor];
        // 发起异步补记前冻结来源楼层指纹，等待回包后必须逐楼复验未修改/重抽/切聊
        const sourceFloors = [];
        for (let fi = startFloor; fi <= endFloor; fi += 1) {
          if (messages[fi]) {
            sourceFloors.push({
              floor: fi,
              swipeId: messages[fi]?.swipe_id ?? null,
              hash: computeFloorFingerprint(messages[fi]),
            });
          }
        }
        const settings = await store.getSettings();
        const scribeCfg = normalizeScribeConfig(settings.scribeAssistants || {});
        const promptPack = buildVaultSupplementPrompt({
          messages,
          floorRange,
          mvuDiffSummary,
          anchors,
          cardId: cid,
          campusStage: params.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked),
          memoryPrompts: scribeCfg.memoryPrompts,
          stContext: getSTContext(),
        });

        let parsedSupplement = null;
        let usedAssistant = false;
        let modelId = '';
        let degradeReason = '';
        const act = beginAiActivity({
          label: `结构化补记 · ${startFloor}~${endFloor}楼`,
          phase: 'requesting',
          chatKey: ckey,
        });
        try {
          const vaultSupMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'vaultSupplement');
          let subRes = await runRoutedCompletion(
            'diaryClerk',
            'diaryClerk',
            promptPack.messages,
            scribeCfg,
            { timeoutMs: 18000, maxTokens: vaultSupMaxTokens, temperature: 0.3 },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'chiefEditor',
              promptPack.messages,
              scribeCfg,
              { timeoutMs: 18000, maxTokens: vaultSupMaxTokens, temperature: 0.3 },
            );
          }
          if (subRes?.ok && subRes.text) {
            parsedSupplement = parseVaultSupplementJson(subRes.text, {
              cardId: cid,
              campusStage: params.campusStage ?? 0,
              luanhongUnlocked: Boolean(params.luanhongUnlocked),
            });
            if (parsedSupplement) {
              usedAssistant = true;
              modelId = subRes.modelId || '';
            }
          }
          degradeReason = classifyScribeDegradeReason(subRes, Boolean(parsedSupplement));
        } finally {
          act.end();
        }

        if (!parsedSupplement) {
          parsedSupplement = extractLocalVaultSupplement({
            messages,
            floorRange,
            anchors,
            cardId: cid,
            campusStage: params.campusStage ?? 0,
            luanhongUnlocked: Boolean(params.luanhongUnlocked),
          });
        }

        const verifySessionAndSources = () => {
          const latestCtx = getSessionContext();
          const liveChatKey = latestCtx?.chatKey || resolveScopedChatKey(null, latestCtx);
          const liveBranchKey = latestCtx?.branchKey || DEFAULT_BRANCH_KEY;
          const cardSwitched = !params.cardId && latestCtx.cardId && latestCtx.cardId !== cid;
          const chatSwitched = !params.chatKey && liveChatKey && liveChatKey !== ckey;
          const ctxEpochSwitched = ctx.sessionEpoch != null && latestCtx.sessionEpoch != null && latestCtx.sessionEpoch !== ctx.sessionEpoch;
          if (
            getSessionEpoch() !== epochAtStart ||
            ctxEpochSwitched ||
            cardSwitched ||
            chatSwitched ||
            (hostMode && (latestCtx.cardId !== cid || liveChatKey !== ckey || liveBranchKey !== bkey))
          ) {
            return errResp(requestId, 'STALE_SESSION', '补记等待期间会话已切换，已丢弃过期补记', false);
          }
          const liveMsgsNow = Array.isArray(params.getLiveMessages?.())
            ? params.getLiveMessages()
            : Array.isArray(latestCtx.messages)
              ? latestCtx.messages
              : Array.isArray(params.messages)
                ? params.messages
                : null;
          if (Array.isArray(liveMsgsNow)) {
            for (const sf of sourceFloors) {
              const liveMsg = liveMsgsNow[sf.floor];
              if (!liveMsg) {
                return errResp(requestId, 'STALE_SOURCE', `补记等待期间第 ${sf.floor} 楼已删除，已丢弃过期补记`, false);
              }
              const liveSwipe = liveMsg?.swipe_id ?? null;
              const liveHash = computeFloorFingerprint(liveMsg);
              if (liveSwipe !== sf.swipeId || liveHash !== sf.hash) {
                return errResp(requestId, 'STALE_SOURCE', `补记等待期间第 ${sf.floor} 楼已修改或重抽，已丢弃过期补记`, false);
              }
            }
          }
          return null;
        };

        // 异步回包写入前先验一次
        const preLockErr = verifySessionAndSources();
        if (preLockErr) return preLockErr;

        const applied = await withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const latestRaw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          // 锁内读完最新记忆库后再做最后一次会话与来源复验，防止等待读取期间切聊漏写
          const inLockErr = verifySessionAndSources();
          if (inLockErr) return { aborted: inLockErr };
          let latestVault = normalizeVault(latestRaw);
          const latestVaultSnapSig = JSON.stringify(latestVault.lastMvuSnapshot || null);
          const sameFloorAdvancedElsewhere =
            latestVault.lastMvuFloor != null &&
            Number(latestVault.lastMvuFloor) === Number(endFloorMax) &&
            latestVaultSnapSig !== startVaultSnapSig &&
            latestVaultSnapSig !== requestStatSig;
          // 禁止旧楼层或同楼已被更新的旧变量快照回退最新 MVU 快照
          if (
            statData &&
            typeof statData === 'object' &&
            (latestVault.lastMvuFloor == null || endFloorMax >= latestVault.lastMvuFloor) &&
            !sameFloorAdvancedElsewhere
          ) {
            const latestDiff = extractMvuDiffToVault(latestVault, statData, {
              floor: endFloorMax,
              swipeId,
              recordUndo: false,
              cardId: cid,
              campusStage: params.campusStage ?? ctx.campusStage ?? 0,
              luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
            });
            latestVault = latestDiff.vault;
            if (latestDiff.changes.length) mvuChanges = latestDiff.changes;
          }
          const merged = applySupplementToVault(latestVault, parsedSupplement, {
            source: usedAssistant ? 'sub_model' : 'local',
            floor: endFloor,
            swipeId: messages[endFloor]?.swipe_id ?? null,
            sourceFloors,
            recordUndo: true,
          });
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: merged.vault });
          return merged;
        });
        if (applied?.aborted) return applied.aborted;
        return okResp(requestId, {
          vault: applied.vault,
          usedAssistant,
          modelId,
          degradeReason,
          promptPreset: promptPack.resolvedPreset,
          floorRange,
          mvuChanges,
          addedCount: applied.addedCount,
          updatedCount: applied.updatedCount,
        });
      },

      async undoLastBatch(params = {}, { requestId = null } = {}) {
        const { undoLastVaultBatch } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = undoLastVaultBatch(raw);
          if (!res.ok) return errResp(requestId, 'NO_UNDO', '当前没有可撤销的自动更新记录');
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { vault: res.vault, undoneReason: res.undoneReason });
        });
      },

      async previewInjection(params = {}, { requestId = null } = {}) {
        const { buildVaultPromptInjection } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const raw = cid && ckey ? await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey }) : null;
        const scopedMem = resolveScopedMemoryBudgets(settings, params.budgetPreset || null);
        const preview = buildVaultPromptInjection({
          vault: raw,
          cardId: cid,
          budgetPreset: scopedMem.budgetPreset,
          maxChars: params.maxChars ?? scopedMem.vaultMaxChars,
          presentActorNames: params.presentActorNames || ctx.presentActorNames || [],
          placeName: params.placeName || ctx.placeName || '',
          recentText: params.recentText || ctx.recentText || '',
          liveMessages: params.liveMessages ?? (Array.isArray(ctx.messages) ? ctx.messages : null),
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
        });
        return okResp(requestId, preview);
      },

      async compactEvents(params = {}, { requestId = null } = {}) {
        const { compactOldVaultEvents } = await loadDomain('memory_vault');
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = compactOldVaultEvents(raw, { keepRecent: Number(params.keepRecent) || 10, recordUndo: true });
          if (!res.ok) return errResp(requestId, res.reason || 'NOT_ENOUGH_EVENTS', '当前未锁定的剧情细录不足，无需合并精简');
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { vault: res.vault, mergedCount: res.mergedCount, summaryRow: res.summaryRow });
        });
      },
  };
}
