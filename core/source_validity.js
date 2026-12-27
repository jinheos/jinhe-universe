/**
 * 金河宇宙 OS · v4.0 统一来源有效性校验模块（core/source_validity.js）
 *
 * 职责：
 * - 为听风回响、约定锦囊、起居注/卷宗检索、上下文提示注入与延迟异步任务提供统一的来源有效性判断；
 * - 识别同楼重抽（swipe_id 变化）、保持同回复编号的原位编辑（contentHash 变化）、删中间楼后的楼层位移；
 * - 联合 chat_scope.js 的会话代次（epoch）拦截切卡、切聊再切回同名聊天、群聊、关闭入口与删原消息后的迟到任务。
 */

import { captureChatScope, getChatScopeEpoch } from './chat_scope.js';

function fnv1a32(str, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * 同步计算单楼正文的确定性指纹（双 32-bit FNV-1a，共 16 位十六进制），零异步开销。
 */
export function computeMessageContentHash(text) {
  const normalized = String(text || '').replace(/\r\n/g, '\n').trim();
  const h1 = fnv1a32(normalized, 2166136261);
  const h2 = fnv1a32(`${normalized.length}:${normalized}`, 33554467);
  return `${h1}${h2}`;
}

function readMessageId(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const raw = msg.id ?? msg.mes_id ?? msg.message_id ?? msg.extra?.mes_id ?? null;
  return raw === null || raw === undefined || raw === '' ? null : String(raw);
}

/**
 * 从当前消息列表构造单楼来源锚点。
 */
export function buildMessageSourceRef(messages, floorIndex) {
  if (!Array.isArray(messages)) return null;
  const idx = Number(floorIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= messages.length) return null;
  const msg = messages[idx];
  if (!msg || typeof msg !== 'object') return null;
  return {
    floorIndex: idx,
    swipeId: Number(msg.swipe_id ?? 0) || 0,
    contentHash: computeMessageContentHash(msg.mes),
    messageId: readMessageId(msg),
  };
}

/**
 * 预构建当前会话的消息来源索引（供同步过滤与位移对齐使用）。
 */
export function buildLiveSourceIndex(messages) {
  if (!Array.isArray(messages)) {
    return {
      hasMessages: false,
      length: 0,
      maxFloorIndex: undefined,
      floorSwipeMap: {},
      floorHashMap: {},
      entries: [],
    };
  }
  const floorSwipeMap = {};
  const floorHashMap = {};
  const entries = [];
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object') continue;
    const swipeId = Number(msg.swipe_id ?? 0) || 0;
    const contentHash = computeMessageContentHash(msg.mes);
    const messageId = readMessageId(msg);
    floorSwipeMap[i] = swipeId;
    floorHashMap[i] = contentHash;
    entries.push({ floorIndex: i, swipeId, contentHash, messageId });
  }
  return {
    hasMessages: true,
    length: messages.length,
    maxFloorIndex: messages.length - 1,
    floorSwipeMap,
    floorHashMap,
    entries,
  };
}

/**
 * 统一来源有效性校验：
 * - 返回 { valid, shifted, resolvedFloorIndex, reason }
 * - 支持传入 liveSession 对象（含 messages 或 sourceIndex/floorHashMap/floorSwipeMap）或直接传入 messages 数组
 */
export function resolveSourceValidity(sourceRef, liveSessionOrMessages = null) {
  if (!sourceRef || typeof sourceRef !== 'object') {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'MISSING_SOURCE_REF' };
  }

  const isArrayInput = Array.isArray(liveSessionOrMessages);
  const liveSession = isArrayInput ? { messages: liveSessionOrMessages } : (liveSessionOrMessages || {});

  if (liveSession.blocked === true || liveSession.isGroup === true || liveSession.mode === 'disabled') {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'SESSION_BLOCKED_OR_GROUP' };
  }
  if (liveSession.cardId && sourceRef.cardId && sourceRef.cardId !== liveSession.cardId) {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'CARD_MISMATCH' };
  }
  if (liveSession.chatKey && sourceRef.chatKey && sourceRef.chatKey !== liveSession.chatKey) {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'CHAT_MISMATCH' };
  }
  if (liveSession.branchKey && sourceRef.branchKey && sourceRef.branchKey !== liveSession.branchKey) {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'BRANCH_MISMATCH' };
  }

  const floorIndex = sourceRef.floorIndex ?? sourceRef.sourceFloorIndex;
  const hasFloor = floorIndex !== undefined && floorIndex !== null && floorIndex !== '' && Number.isFinite(Number(floorIndex));
  const numFloor = hasFloor ? Number(floorIndex) : -1;
  const swipeId = sourceRef.swipeId ?? sourceRef.sourceSwipeId;
  const hasSwipe = swipeId !== undefined && swipeId !== null && swipeId !== '' && Number.isFinite(Number(swipeId));
  const numSwipe = hasSwipe ? Number(swipeId) : null;
  const contentHash = sourceRef.contentHash || sourceRef.sourceContentHash || null;
  const messageId = sourceRef.messageId || sourceRef.sourceMessageId || null;

  const sourceIndex = liveSession.sourceIndex ||
    (Array.isArray(liveSession.messages) ? buildLiveSourceIndex(liveSession.messages) : null);

  // 1. 优先使用完整消息索引（支持同 swipe_id 原位编辑检测 + 删中间楼防错位）
  if (sourceIndex && sourceIndex.hasMessages) {
    if (sourceIndex.length === 0) {
      return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'EMPTY_MESSAGES' };
    }
    if (contentHash) {
      // 1a. 先检查原楼层是否精确命中
      if (hasFloor && numFloor >= 0 && numFloor < sourceIndex.length) {
        const curHash = sourceIndex.floorHashMap[numFloor];
        const curSwipe = sourceIndex.floorSwipeMap[numFloor];
        const swipeOk = !hasSwipe || curSwipe === numSwipe;
        if (curHash === contentHash && swipeOk) {
          return { valid: true, shifted: false, resolvedFloorIndex: numFloor, reason: 'EXACT_MATCH' };
        }
      }
      // 1b. 若原楼层不匹配，排查是否因删除中间楼导致该楼左移（防后续消息错位）
      const candidates = sourceIndex.entries.filter((e) => {
        if (e.contentHash !== contentHash) return false;
        if (hasSwipe && e.swipeId !== numSwipe) return false;
        return true;
      });
      if (candidates.length > 0) {
        let best = null;
        if (messageId) {
          best = candidates.find((c) => c.messageId === messageId) || null;
        }
        if (!best && hasFloor) {
          // 优先取 <= 原楼层且距离最近的候选（对应删中间楼向左位移）
          const leftCandidates = candidates.filter((c) => c.floorIndex <= numFloor);
          if (leftCandidates.length > 0) {
            best = leftCandidates[leftCandidates.length - 1];
          }
        }
        if (!best && candidates.length === 1) {
          best = candidates[0];
        }
        if (best) {
          return {
            valid: true,
            shifted: best.floorIndex !== numFloor,
            resolvedFloorIndex: best.floorIndex,
            reason: best.floorIndex === numFloor ? 'EXACT_MATCH' : 'SHIFTED_AFTER_MIDDLE_DELETE',
          };
        }
      }
      return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'SOURCE_EDITED_OR_DELETED' };
    }

    // 1c. 兼容无 contentHash 的旧记录：检查楼层范围与 swipeId
    if (hasFloor) {
      if (numFloor < 0 || numFloor > sourceIndex.maxFloorIndex) {
        return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'FLOOR_OUT_OF_RANGE' };
      }
      if (hasSwipe && sourceIndex.floorSwipeMap[numFloor] !== undefined && sourceIndex.floorSwipeMap[numFloor] !== numSwipe) {
        return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'SWIPE_MISMATCH' };
      }
    }
    return { valid: true, shifted: false, resolvedFloorIndex: numFloor, reason: 'LEGACY_FLOOR_MATCH' };
  }

  // 2. 兼容仅传入 maxFloorIndex / floorSwipeMap / floorHashMap 的轻量 liveSession
  if (
    liveSession.maxFloorIndex !== undefined &&
    liveSession.maxFloorIndex !== null &&
    Number.isFinite(Number(liveSession.maxFloorIndex)) &&
    hasFloor &&
    (Number(liveSession.maxFloorIndex) < 0 || numFloor > Number(liveSession.maxFloorIndex))
  ) {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'FLOOR_OUT_OF_RANGE' };
  }
  if (
    liveSession.floorSwipeMap &&
    hasFloor &&
    hasSwipe &&
    liveSession.floorSwipeMap[numFloor] !== undefined &&
    Number(liveSession.floorSwipeMap[numFloor]) !== numSwipe
  ) {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'SWIPE_MISMATCH' };
  }
  if (
    liveSession.floorHashMap &&
    hasFloor &&
    contentHash &&
    liveSession.floorHashMap[numFloor] !== undefined &&
    liveSession.floorHashMap[numFloor] !== contentHash
  ) {
    return { valid: false, shifted: false, resolvedFloorIndex: -1, reason: 'SOURCE_EDITED_OR_DELETED' };
  }

  return { valid: true, shifted: false, resolvedFloorIndex: numFloor, reason: 'OK' };
}

/**
 * 为延迟回调与异步副手任务构造统一的代次 + 会话 + 来源守卫。
 * 一旦发生切卡、切聊再切回同名聊天（代次变化）、进入群聊、关闭入口、删原消息或编辑原消息，isCurrent() 立即返回 false。
 */
export function createDeferredTaskGuard({
  getSession,
  sourceRef = null,
  checkEnabled = null,
} = {}) {
  const initialSession = typeof getSession === 'function' ? getSession() : {};
  const scope = captureChatScope(initialSession);
  const capturedEpoch = getChatScopeEpoch();

  function isCurrent(overrideSession = null) {
    if (getChatScopeEpoch() !== capturedEpoch) return false;
    const live = overrideSession || (typeof getSession === 'function' ? getSession() : null);
    if (!live || typeof live !== 'object') return false;
    if (live.blocked === true || live.isGroup === true || live.mode === 'disabled') return false;
    if (!scope.isCurrent(live)) return false;
    if (typeof checkEnabled === 'function' && !checkEnabled(live)) return false;
    if (sourceRef) {
      const check = resolveSourceValidity(sourceRef, live);
      if (!check.valid) return false;
    }
    return true;
  }

  return {
    epoch: capturedEpoch,
    cardId: scope.cardId,
    chatKey: scope.chatKey,
    branchKey: scope.branchKey,
    sourceRef,
    isCurrent,
  };
}

/**
 * S1.4：异步变量（如 MVU stat_data）未就绪时的有界事件等待器。
 * - 若已就绪立即返回 mode: 'ready'；
 * - 若等待期间发生切聊/删楼/重抽（guard 失效），立即中止并返回 mode: 'stale'；
 * - 超过有界超时 timeoutMs 仍未就绪，安全降级为 mode: 'readonly_fallback'（readOnly: true），绝不阻塞或错写。
 */
export async function waitForBoundedVariableReady({
  getSnapshot,
  isReady = (snap) => Boolean(snap && snap.latestHasStat),
  subscribe = null,
  timeoutMs = 600,
  pollIntervalMs = 20,
  guard = null,
} = {}) {
  const start = Date.now();
  const safeTimeout = Math.max(20, Math.min(3000, Number(timeoutMs) || 600));
  const safePoll = Math.max(5, Math.min(200, Number(pollIntervalMs) || 20));

  const readSnap = () => (typeof getSnapshot === 'function' ? getSnapshot() : null);
  const checkGuard = () => (!guard || typeof guard.isCurrent !== 'function' ? true : guard.isCurrent());

  if (!checkGuard()) {
    return {
      ok: false,
      mode: 'stale',
      readOnly: true,
      timedOut: false,
      waitedMs: 0,
      snapshot: null,
      reason: 'SCOPE_INVALIDATED',
    };
  }

  const initial = readSnap();
  if (isReady(initial)) {
    return {
      ok: true,
      mode: 'ready',
      readOnly: false,
      timedOut: false,
      waitedMs: 0,
      snapshot: initial,
      reason: 'READY',
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    let pollTimer = null;
    let timeoutTimer = null;
    let unsub = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (typeof unsub === 'function') {
        try {
          unsub();
        } catch {
          // 退订异常不影响主流程
        }
      }
      resolve(result);
    };

    const probe = () => {
      if (settled) return;
      if (!checkGuard()) {
        finish({
          ok: false,
          mode: 'stale',
          readOnly: true,
          timedOut: false,
          waitedMs: Date.now() - start,
          snapshot: null,
          reason: 'SCOPE_INVALIDATED',
        });
        return;
      }
      const snap = readSnap();
      if (isReady(snap)) {
        finish({
          ok: true,
          mode: 'ready',
          readOnly: false,
          timedOut: false,
          waitedMs: Date.now() - start,
          snapshot: snap,
          reason: 'READY',
        });
      }
    };

    if (typeof subscribe === 'function') {
      try {
        unsub = subscribe(() => probe());
      } catch {
        unsub = null;
      }
    }

    pollTimer = setInterval(probe, safePoll);
    timeoutTimer = setTimeout(() => {
      if (!checkGuard()) {
        finish({
          ok: false,
          mode: 'stale',
          readOnly: true,
          timedOut: false,
          waitedMs: Date.now() - start,
          snapshot: null,
          reason: 'SCOPE_INVALIDATED',
        });
        return;
      }
      finish({
        ok: true,
        mode: 'readonly_fallback',
        readOnly: true,
        timedOut: true,
        waitedMs: Date.now() - start,
        snapshot: readSnap(),
        reason: 'ASYNC_VARS_TIMEOUT_READONLY',
      });
    }, safeTimeout);
  });
}

/**
 * S1.4：回合提交资格统一门禁（区分可正式提交 / 仅只读降级 / 必须作废中止）。
 */
export function evaluateTurnCommitEligibility({
  sourceRef = null,
  liveSession = null,
  guard = null,
  varWaitResult = null,
} = {}) {
  if (guard && typeof guard.isCurrent === 'function' && !guard.isCurrent(liveSession || null)) {
    return { commitAllowed: false, readOnly: true, aborted: true, reason: 'SCOPE_INVALIDATED' };
  }
  if (sourceRef && liveSession) {
    const srcCheck = resolveSourceValidity(sourceRef, liveSession);
    if (!srcCheck.valid) {
      return { commitAllowed: false, readOnly: true, aborted: true, reason: srcCheck.reason };
    }
  }
  if (varWaitResult) {
    if (varWaitResult.mode === 'stale' || varWaitResult.ok === false) {
      return {
        commitAllowed: false,
        readOnly: true,
        aborted: true,
        reason: varWaitResult.reason || 'SCOPE_INVALIDATED',
      };
    }
    if (varWaitResult.timedOut || varWaitResult.readOnly || varWaitResult.mode === 'readonly_fallback') {
      return {
        commitAllowed: false,
        readOnly: true,
        aborted: false,
        reason: varWaitResult.reason || 'ASYNC_VARS_TIMEOUT_READONLY',
      };
    }
  }
  return { commitAllowed: true, readOnly: false, aborted: false, reason: 'READY' };
}
