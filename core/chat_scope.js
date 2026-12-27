/**
 * 金河宇宙 OS · 切聊防串台会话守卫（纯内存，零外部依赖）
 *
 * 纪律：
 * - 任何异步副手/生图/密档/私访请求发起前调用 captureChatScope(ctx)；
 * - 当玩家切换聊天、删楼或切分支时调用 bumpChatScopeEpoch()；
 * - 异步结果写回前调用 scope.isCurrent(liveCtx)，一旦归属变化立即静默作废，绝不把 A 卡内容写进 B 卡！
 */

let scopeEpoch = 1;

export function bumpChatScopeEpoch() {
  scopeEpoch += 1;
  return scopeEpoch;
}

export function getChatScopeEpoch() {
  return scopeEpoch;
}

const RUNTIME_TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function getRuntimeTabId() {
  return RUNTIME_TAB_ID;
}

export function inspectScopeInvalidation(captured, liveCtx = {}) {
  if (!captured || typeof captured !== 'object') {
    return { valid: false, reason: 'MISSING_CAPTURED_SCOPE' };
  }
  if (scopeEpoch !== captured.epoch) {
    return { valid: false, reason: 'EPOCH_CHANGED' };
  }
  if (!liveCtx || typeof liveCtx !== 'object') {
    return { valid: false, reason: 'MISSING_LIVE_CONTEXT' };
  }
  if (liveCtx.isGroup === true || liveCtx.blocked === true || liveCtx.mode === 'disabled') {
    return { valid: false, reason: 'GROUP_OR_BLOCKED' };
  }
  const liveCard = String(liveCtx?.cardId || '');
  const liveChat = String(liveCtx?.chatKey || '');
  const liveBranch = String(liveCtx?.branchKey || '');
  if (captured.cardId && liveCard !== captured.cardId) {
    return { valid: false, reason: 'CARD_MISMATCH' };
  }
  if (captured.chatKey && liveChat !== captured.chatKey) {
    return { valid: false, reason: 'CHAT_MISMATCH' };
  }
  if (captured.branchKey && liveBranch !== captured.branchKey) {
    return { valid: false, reason: 'BRANCH_MISMATCH' };
  }
  return { valid: true, reason: 'OK' };
}

export function captureChatScope(ctx = {}) {
  const captured = {
    epoch: scopeEpoch,
    tabId: RUNTIME_TAB_ID,
    cardId: String(ctx?.cardId || ''),
    chatKey: String(ctx?.chatKey || ''),
    branchKey: String(ctx?.branchKey || ''),
  };

  return {
    ...captured,
    inspect(liveCtx = {}) {
      return inspectScopeInvalidation(captured, liveCtx);
    },
    isCurrent(liveCtx = {}) {
      return inspectScopeInvalidation(captured, liveCtx).valid;
    },
  };
}
