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

export function captureChatScope(ctx = {}) {
  const captured = {
    epoch: scopeEpoch,
    cardId: String(ctx?.cardId || ''),
    chatKey: String(ctx?.chatKey || ''),
    branchKey: String(ctx?.branchKey || ''),
  };

  return {
    ...captured,
    isCurrent(liveCtx = {}) {
      if (scopeEpoch !== captured.epoch) return false;
      if (!liveCtx || typeof liveCtx !== 'object') return false;
      if (liveCtx.isGroup === true || liveCtx.blocked === true || liveCtx.mode === 'disabled') return false;
      const liveCard = String(liveCtx?.cardId || '');
      const liveChat = String(liveCtx?.chatKey || '');
      const liveBranch = String(liveCtx?.branchKey || '');
      if (captured.cardId && liveCard !== captured.cardId) return false;
      if (captured.chatKey && liveChat !== captured.chatKey) return false;
      if (captured.branchKey && liveBranch && liveBranch !== captured.branchKey) return false;
      return true;
    },
  };
}
