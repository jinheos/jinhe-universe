/**
 * 金河宇宙 OS · 多元宇宙与时间线分支延迟服务（从 adapters/bridge.js 拆出）
 */
import { buildTimelineTree, buildUniverseSummary, makeTimelineNodeKey, normalizeTimelineNode, normalizeUniverse } from '../core/multiverse.js';
import { getCardMeta } from '../core/registry.js';
import { DEFAULT_BRANCH_KEY, exploredScopeKey } from '../core/store.js';

export function createService({ api, errResp, getSessionContext, okResp, resolveScopedChatKey, store }) {
  return {
      async touchNode(
        { cardId = null, chatKey = null, branchKey = null, rawChatId = null, lineage = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) {
          return errResp(requestId, 'WRONG_SESSION', '缺少卡片或聊天标识，无法登记时空节点');
        }
        const scopeKey = makeTimelineNodeKey(cid, ckey, bkey);
        const now = Date.now();
        let savedNode = null;
        await store.updateSettings((s) => {
          const map = { ...(s.timelineNodes || {}) };
          const prev = map[scopeKey] ? normalizeTimelineNode(map[scopeKey]) : null;
          const lin = lineage || ctx.lineage || null;
          const next = normalizeTimelineNode({
            ...(prev || {}),
            cardId: cid,
            chatKey: ckey,
            branchKey: bkey,
            rawChatId: rawChatId ?? ctx.rawChatId ?? prev?.rawChatId ?? '',
            rootChatUid: lin?.rootChatUid || prev?.rootChatUid || ckey,
            parentBranchKey: lin?.parentBranchKey ?? prev?.parentBranchKey ?? null,
            forkedAt: lin?.forkedAt ?? prev?.forkedAt ?? null,
            firstSeenAt: prev?.firstSeenAt || now,
            lastSeenAt: now,
          });
          if (next) {
            map[scopeKey] = next;
            savedNode = next;
          }
          s.timelineNodes = map;
          return s;
        });
        return okResp(requestId, savedNode);
      },

      async updateNode(
        { cardId = null, chatKey = null, branchKey = null, label, note, archived } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) {
          return errResp(requestId, 'WRONG_SESSION', '缺少卡片或聊天标识，无法更新时空节点');
        }
        const scopeKey = makeTimelineNodeKey(cid, ckey, bkey);
        const now = Date.now();
        let savedNode = null;
        await store.updateSettings((s) => {
          const map = { ...(s.timelineNodes || {}) };
          const prev = map[scopeKey] ? normalizeTimelineNode(map[scopeKey]) : null;
          const lin = ctx.cardId === cid && ctx.chatKey === ckey && (ctx.branchKey || DEFAULT_BRANCH_KEY) === bkey ? ctx.lineage : null;
          const next = normalizeTimelineNode({
            ...(prev || {}),
            cardId: cid,
            chatKey: ckey,
            branchKey: bkey,
            rawChatId: prev?.rawChatId || (ctx.chatKey === ckey ? ctx.rawChatId || '' : ''),
            rootChatUid: prev?.rootChatUid || lin?.rootChatUid || ckey,
            parentBranchKey: prev?.parentBranchKey ?? lin?.parentBranchKey ?? null,
            forkedAt: prev?.forkedAt ?? lin?.forkedAt ?? null,
            label: label !== undefined ? label : prev?.label || '',
            note: note !== undefined ? note : prev?.note || '',
            archived: typeof archived === 'boolean' ? archived : Boolean(prev?.archived),
            firstSeenAt: prev?.firstSeenAt || now,
            lastSeenAt: now,
          });
          if (next) {
            map[scopeKey] = next;
            savedNode = next;
          }
          s.timelineNodes = map;
          return s;
        });
        return okResp(requestId, savedNode);
      },

      async getTree({ cardId = null, includeArchived = true } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const [settings, bindings, stones] = await Promise.all([
          store.getSettings(),
          store.listBindings(),
          store.listStones(),
        ]);
        const currentScopeKey =
          ctx.cardId && ctx.chatKey
            ? makeTimelineNodeKey(ctx.cardId, ctx.chatKey, ctx.branchKey || DEFAULT_BRANCH_KEY)
            : null;
        const tree = buildTimelineTree(settings.timelineNodes || {}, {
          cardId: cardId || null,
          includeArchived,
          bindings,
          stones,
          exploredNodesByChat: settings.exploredNodesByChat || {},
          currentScopeKey,
        });
        return okResp(requestId, tree);
      },

      async listUniverses({ includeArchived = true } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const [settings, bindings, stones, chronicles] = await Promise.all([
          store.getSettings(),
          store.listBindings(),
          store.listStones(),
          store.listChronicles({ includeVoided: false }),
        ]);
        const currentScopeKey =
          ctx.cardId && ctx.chatKey
            ? makeTimelineNodeKey(ctx.cardId, ctx.chatKey, ctx.branchKey || DEFAULT_BRANCH_KEY)
            : null;
        const list = Object.values(settings.universes || {})
          .map((u) =>
            buildUniverseSummary(u, {
              nodesMap: settings.timelineNodes || {},
              bindings,
              stones,
              exploredNodesByChat: settings.exploredNodesByChat || {},
              chronicles,
              currentScopeKey,
            }),
          )
          .filter((u) => u && (includeArchived || !u.archived))
          .sort((a, b) => {
            if (a.archived !== b.archived) return a.archived ? 1 : -1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
          });
        return okResp(requestId, list);
      },

      async createUniverse({ name, note = '', primaryStoneSha256 = null } = {}, { requestId = null } = {}) {
        const id = `univ_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const norm = normalizeUniverse({
          id,
          name,
          note,
          primaryStoneSha256: primaryStoneSha256 || null,
          archived: false,
          members: {},
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        if (!norm) {
          return errResp(requestId, 'BAD_CODE', '宇宙名称不能为空');
        }
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      async updateUniverse(
        { universeId, name, note, primaryStoneSha256, archived } = {},
        { requestId = null } = {},
      ) {
        const settings = await store.getSettings();
        const existing = settings.universes?.[universeId];
        if (!existing) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        const norm = normalizeUniverse({
          ...existing,
          name: name !== undefined ? name : existing.name,
          note: note !== undefined ? note : existing.note,
          primaryStoneSha256: primaryStoneSha256 !== undefined ? primaryStoneSha256 : existing.primaryStoneSha256,
          archived: typeof archived === 'boolean' ? archived : existing.archived,
          updatedAt: Date.now(),
        });
        if (!norm) {
          return errResp(requestId, 'BAD_CODE', '宇宙名称不能为空');
        }
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      async deleteUniverse({ universeId } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        if (!settings.universes?.[universeId]) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        await store.updateSettings((s) => {
          const next = { ...(s.universes || {}) };
          delete next[universeId];
          s.universes = next;
          return s;
        });
        return okResp(requestId, { deleted: true, universeId });
      },

      async bindMember(
        { universeId, cardId = null, chatKey = null, branchKey = null, rawChatId = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey || !getCardMeta(cid)) {
          return errResp(requestId, 'WRONG_SESSION', '仅支持将已识别的金河角色卡存档编入宇宙');
        }
        const settings = await store.getSettings();
        const existing = settings.universes?.[universeId];
        if (!existing) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        const norm = normalizeUniverse({
          ...existing,
          members: {
            ...(existing.members || {}),
            [cid]: {
              cardId: cid,
              chatKey: ckey,
              branchKey: bkey,
              rawChatId: rawChatId ?? (ctx.chatKey === ckey ? ctx.rawChatId || '' : ''),
              addedAt: Date.now(),
            },
          },
          updatedAt: Date.now(),
        });
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      async removeMember({ universeId, cardId } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const existing = settings.universes?.[universeId];
        if (!existing) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        const nextMembers = { ...(existing.members || {}) };
        delete nextMembers[cardId];
        const norm = normalizeUniverse({
          ...existing,
          members: nextMembers,
          updatedAt: Date.now(),
        });
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      /**
       * 按宇宙锚定石碑为成员存档认碑：
       * 严格红线——仅对「尚未绑定历史」且允许认碑的成员生效，绝不强行覆盖任何已锁定旧局。
       */
      async syncUniverseBindings({ universeId, injectEnabled = false } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const rawUniv = settings.universes?.[universeId];
        const univ = normalizeUniverse(rawUniv);
        if (!univ) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        if (!univ.primaryStoneSha256) {
          return errResp(requestId, 'NO_PRIMARY_STONE', '该宇宙尚未指定锚定石碑，请先选择一枚主线石碑');
        }
        const stone = await store.getStone(univ.primaryStoneSha256);
        if (!stone) {
          return errResp(requestId, 'STONE_NOT_FOUND', '该宇宙指向的锚定石碑不在本机石碑库中');
        }

        const bound = [];
        const skippedLocked = [];
        const skippedIneligible = [];

        for (const m of Object.values(univ.members)) {
          const meta = getCardMeta(m.cardId);
          if (!meta?.canBindHistory) {
            skippedIneligible.push({ cardId: m.cardId, reason: 'CARD_NO_BIND_HISTORY' });
            continue;
          }
          const curBinding = await store.getBinding(m.cardId, m.chatKey, m.branchKey);
          if (curBinding) {
            // 铁律：单个聊天锁定所选版本，续刻或宇宙同步绝不强行覆盖旧局
            skippedLocked.push({
              cardId: m.cardId,
              chatKey: m.chatKey,
              branchKey: m.branchKey,
              lockedStoneSha256: curBinding.stoneSha256 || null,
              originalWorld: Boolean(curBinding.originalWorld),
            });
            continue;
          }
          const r = await api.bind({
            cardId: m.cardId,
            chatKey: m.chatKey,
            branchKey: m.branchKey,
            stoneSha256: univ.primaryStoneSha256,
            injectEnabled: Boolean(injectEnabled),
          });
          if (r.ok) {
            bound.push({ cardId: m.cardId, chatKey: m.chatKey, branchKey: m.branchKey });
          } else {
            skippedIneligible.push({ cardId: m.cardId, reason: r.error?.code || 'BIND_REJECTED' });
          }
        }

        return okResp(requestId, {
          universeId: univ.id,
          stoneSha256: univ.primaryStoneSha256,
          bound,
          skippedLocked,
          skippedIneligible,
        });
      },

      async getAtlasExploredIds(
        { universeId = null, cardId = null, chatKey = null, branchKey = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const ownKey = exploredScopeKey(cid, ckey, bkey);
        const ownIds = Array.isArray(settings.exploredNodesByChat?.[ownKey])
          ? [...settings.exploredNodesByChat[ownKey]]
          : [];
        if (!universeId) {
          return okResp(requestId, {
            mode: 'session',
            universeId: null,
            universeName: null,
            ownCount: ownIds.length,
            universeOnlyCount: 0,
            exploredNodeIds: [...new Set(ownIds)],
            readOnly: true,
          });
        }
        const univ = settings.universes?.[universeId];
        if (!univ) {
          return errResp(requestId, 'UNIVERSE_NOT_FOUND', '指定的跨卡宇宙不存在');
        }
        const [bindings, stones] = await Promise.all([store.listBindings(), store.listStones()]);
        const summary = buildUniverseSummary(univ, {
          nodesMap: settings.timelineNodes || {},
          bindings,
          stones,
          exploredNodesByChat: settings.exploredNodesByChat || {},
          chronicles: [],
        });
        const merged = [...new Set([...ownIds, ...(summary?.exploredNodeIds || [])])];
        return okResp(requestId, {
          mode: 'universe_overlay',
          universeId: univ.id,
          universeName: univ.name,
          ownCount: ownIds.length,
          universeOnlyCount: Math.max(0, merged.length - new Set(ownIds).size),
          exploredNodeIds: merged,
          readOnly: true,
        });
      },
  };
}
