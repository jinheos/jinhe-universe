/**
 * 金河宇宙 OS · 平行时空树与跨卡宇宙管理核（v1.4.0）
 *
 * 铁律：
 * 1. 基于 v1.2.1 的 chatKey + branchKey + lineage 建立平行时空树，支持给存档命名、加备注、封存；
 * 2. 允许把不同角色卡的指定存档编入同一“宇宙”，按时代顺序串联石碑传承与地图留痕；
 * 3. 严格遵守“单个聊天锁定所选版本，续刻或宇宙同步绝不强行覆盖已绑定旧局”。
 */

import { CARD_REGISTRY, getCardMeta } from './registry.js';
import { sanitizeLoreText } from './protocol_v1.js';
import { DEFAULT_BRANCH_KEY, exploredScopeKey } from './store.js';

export function makeTimelineNodeKey(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
  const cid = String(cardId || '').trim();
  const ckey = String(chatKey || '').trim();
  const bkey = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
  if (!cid || !ckey) return '';
  return `${cid}::${ckey}::${bkey}`;
}

export function normalizeTimelineNode(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cardId = String(raw.cardId || '').trim();
  const chatKey = String(raw.chatKey || '').trim();
  const branchKey = String(raw.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
  if (!cardId || !chatKey) return null;

  const scopeKey = makeTimelineNodeKey(cardId, chatKey, branchKey);
  const rootChatUid = String(raw.rootChatUid || chatKey).trim() || chatKey;
  const parentBranchKey = raw.parentBranchKey ? String(raw.parentBranchKey).trim() : null;
  const parentScopeKey =
    parentBranchKey && parentBranchKey !== branchKey
      ? makeTimelineNodeKey(cardId, rootChatUid, parentBranchKey)
      : null;

  return {
    scopeKey,
    cardId,
    chatKey,
    branchKey,
    rawChatId: raw.rawChatId ? sanitizeLoreText(String(raw.rawChatId), 80) : '',
    rootChatUid,
    parentBranchKey: parentScopeKey ? parentBranchKey : null,
    parentScopeKey,
    label: raw.label ? sanitizeLoreText(String(raw.label), 32) : '',
    note: raw.note ? sanitizeLoreText(String(raw.note), 120) : '',
    archived: Boolean(raw.archived),
    forkedAt: Number(raw.forkedAt) || null,
    firstSeenAt: Number(raw.firstSeenAt) || Date.now(),
    lastSeenAt: Number(raw.lastSeenAt) || Date.now(),
  };
}

export function normalizeUniverse(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const name = sanitizeLoreText(String(raw.name || ''), 28);
  if (!id || !name) return null;

  const members = {};
  if (raw.members && typeof raw.members === 'object') {
    for (const [cid, m] of Object.entries(raw.members)) {
      const cleanCid = String(m?.cardId || cid || '').trim();
      const chatKey = String(m?.chatKey || '').trim();
      const branchKey = String(m?.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
      if (!cleanCid || !chatKey || !getCardMeta(cleanCid)) continue;
      members[cleanCid] = {
        cardId: cleanCid,
        chatKey,
        branchKey,
        rawChatId: m?.rawChatId ? sanitizeLoreText(String(m.rawChatId), 80) : '',
        scopeKey: makeTimelineNodeKey(cleanCid, chatKey, branchKey),
        addedAt: Number(m?.addedAt) || Date.now(),
      };
    }
  }

  return {
    id,
    name,
    note: raw.note ? sanitizeLoreText(String(raw.note), 120) : '',
    primaryStoneSha256: raw.primaryStoneSha256 ? String(raw.primaryStoneSha256).trim() : null,
    archived: Boolean(raw.archived),
    members,
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function summarizeBinding(binding, stoneMap) {
  if (!binding) return null;
  if (binding.originalWorld) {
    return {
      originalWorld: true,
      stoneSha256: null,
      injectEnabled: false,
      label: '原初金河',
    };
  }
  const rec = binding.stoneSha256 ? stoneMap.get(binding.stoneSha256) : null;
  return {
    originalWorld: false,
    stoneSha256: binding.stoneSha256 || null,
    injectEnabled: Boolean(binding.injectEnabled),
    clan: rec?.stone?.clan || null,
    revision: rec?.stone?.revision || null,
    timelineId: rec?.stone?.timelineId || null,
    branchId: rec?.stone?.branchId || null,
    shortHash: rec?.shortHash || (binding.stoneSha256 ? binding.stoneSha256.slice(0, 8) : null),
    label: rec
      ? `${rec.stone.clan}氏 v${rec.stone.revision} [${rec.shortHash}]`
      : binding.stoneSha256
        ? `石碑 ${binding.stoneSha256.slice(0, 8)}`
        : '未认碑',
  };
}

/**
 * 构建平行时空父子分支树（自动防环、按 cardId/rootChatUid 分组、挂载锁定石碑信息）
 */
export function buildTimelineTree(
  nodesMap = {},
  {
    cardId = null,
    includeArchived = true,
    bindings = [],
    stones = [],
    exploredNodesByChat = {},
    currentScopeKey = null,
  } = {},
) {
  const stoneMap = new Map((stones || []).map((s) => [s.sha256, s]));
  const bindingMap = new Map();
  for (const b of bindings || []) {
    if (!b?.cardId || !b?.chatKey) continue;
    bindingMap.set(makeTimelineNodeKey(b.cardId, b.chatKey, b.branchKey || DEFAULT_BRANCH_KEY), b);
  }

  const allNodes = new Map();
  for (const raw of Object.values(nodesMap || {})) {
    const norm = normalizeTimelineNode(raw);
    if (!norm) continue;
    if (cardId && norm.cardId !== cardId) continue;
    if (!includeArchived && norm.archived) continue;
    const binding = bindingMap.get(norm.scopeKey) || null;
    const expKey = exploredScopeKey(norm.cardId, norm.chatKey, norm.branchKey);
    const exploredCount = Array.isArray(exploredNodesByChat?.[expKey]) ? exploredNodesByChat[expKey].length : 0;
    const meta = getCardMeta(norm.cardId);

    allNodes.set(norm.scopeKey, {
      ...norm,
      cardTitle: meta?.title || norm.cardId,
      era: meta?.era || 'modern',
      displayLabel: norm.label || norm.rawChatId || (norm.branchKey === DEFAULT_BRANCH_KEY ? '主线存档' : norm.branchKey),
      isCurrent: Boolean(currentScopeKey && currentScopeKey === norm.scopeKey),
      bindingSummary: summarizeBinding(binding, stoneMap),
      exploredCount,
      children: [],
    });
  }

  // 建立父子引用（检测并阻断异常自环）
  const roots = [];
  const hasCycle = (node, candidateParentKey) => {
    let cur = allNodes.get(candidateParentKey);
    const seen = new Set([node.scopeKey]);
    while (cur) {
      if (seen.has(cur.scopeKey)) return true;
      seen.add(cur.scopeKey);
      cur = cur.parentScopeKey ? allNodes.get(cur.parentScopeKey) : null;
    }
    return false;
  };

  for (const node of allNodes.values()) {
    const parent = node.parentScopeKey ? allNodes.get(node.parentScopeKey) : null;
    if (parent && !hasCycle(node, parent.scopeKey)) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortTree = (list) => {
    list.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a.archived !== b.archived) return a.archived ? 1 : -1;
      return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
    });
    for (const item of list) {
      if (item.children.length > 0) sortTree(item.children);
    }
  };
  sortTree(roots);

  return {
    totalNodes: allNodes.size,
    archivedCount: Array.from(allNodes.values()).filter((n) => n.archived).length,
    roots,
  };
}

/**
 * 汇总单个跨卡宇宙的时代链路、石碑传承态与全宇宙探索留痕
 */
export function buildUniverseSummary(
  universe,
  {
    nodesMap = {},
    bindings = [],
    stones = [],
    exploredNodesByChat = {},
    chronicles = [],
    currentScopeKey = null,
  } = {},
) {
  const norm = normalizeUniverse(universe);
  if (!norm) return null;

  const stoneMap = new Map((stones || []).map((s) => [s.sha256, s]));
  const bindingMap = new Map();
  for (const b of bindings || []) {
    if (!b?.cardId || !b?.chatKey) continue;
    bindingMap.set(makeTimelineNodeKey(b.cardId, b.chatKey, b.branchKey || DEFAULT_BRANCH_KEY), b);
  }

  const allExploredSet = new Set();
  const linkedStoneHashes = new Set();
  if (norm.primaryStoneSha256 && stoneMap.has(norm.primaryStoneSha256)) {
    linkedStoneHashes.add(norm.primaryStoneSha256);
  }

  const chain = Object.values(norm.members)
    .map((m) => {
      const meta = CARD_REGISTRY[m.cardId] || getCardMeta(m.cardId);
      const node = normalizeTimelineNode(nodesMap?.[m.scopeKey]);
      const binding = bindingMap.get(m.scopeKey) || null;
      const bindingSummary = summarizeBinding(binding, stoneMap);
      if (binding?.stoneSha256 && stoneMap.has(binding.stoneSha256)) {
        linkedStoneHashes.add(binding.stoneSha256);
      }

      const expKey = exploredScopeKey(m.cardId, m.chatKey, m.branchKey);
      const exploredIds = Array.isArray(exploredNodesByChat?.[expKey]) ? exploredNodesByChat[expKey] : [];
      for (const eid of exploredIds) allExploredSet.add(eid);

      const chronicleCount = (chronicles || []).filter(
        (c) =>
          c &&
          !c.voided &&
          c.cardId === m.cardId &&
          c.chatKey === m.chatKey &&
          (c.branchAnchor || DEFAULT_BRANCH_KEY) === m.branchKey,
      ).length;

      return {
        ...m,
        cardTitle: meta?.title || m.cardId,
        era: meta?.era || 'modern',
        epoch: meta?.epoch ?? 500,
        canBindHistory: Boolean(meta?.canBindHistory),
        canPublish: Boolean(meta?.canPublish),
        displayLabel:
          node?.label || m.rawChatId || (m.branchKey === DEFAULT_BRANCH_KEY ? '主线存档' : m.branchKey),
        note: node?.note || '',
        archived: Boolean(node?.archived),
        isCurrent: Boolean(currentScopeKey && currentScopeKey === m.scopeKey),
        bindingSummary,
        exploredCount: exploredIds.length,
        chronicleCount,
      };
    })
    .sort((a, b) => a.epoch - b.epoch || a.cardId.localeCompare(b.cardId));

  const primaryStone = norm.primaryStoneSha256 ? stoneMap.get(norm.primaryStoneSha256) || null : null;

  return {
    ...norm,
    memberCount: chain.length,
    chain,
    primaryStoneSummary: primaryStone
      ? {
          sha256: primaryStone.sha256,
          shortHash: primaryStone.shortHash,
          clan: primaryStone.stone.clan,
          revision: primaryStone.stone.revision,
          label: `${primaryStone.stone.clan}氏 v${primaryStone.stone.revision} [${primaryStone.shortHash}]`,
        }
      : null,
    linkedStoneCount: linkedStoneHashes.size,
    totalExploredNodes: allExploredSet.size,
    exploredNodeIds: Array.from(allExploredSet),
  };
}
