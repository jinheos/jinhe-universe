/**
 * 金河宇宙 OS 8.5 · P4 熟人与同城平台事件传播引擎（懒加载，零 DOM）
 *
 * 五步闭环：发生 → 谁知道 → 谁可能行动 → 在哪显示 → 原话怎么来
 * + 八类朋友圈选题筛选与连续同类降权。
 */

export const MOMENTS_EIGHT_TOPICS = Object.freeze([
  '破防瞬间',
  '晒物晒生活',
  '深夜心事',
  '感情线',
  '求助提问',
  '吃喝玩乐',
  '抽象发疯',
  '工作与排班',
]);

const FORBIDDEN_PUBLIC_SOURCES = new Set([
  'private_chat',
  'wallet_receipt',
  'peek_phone',
  'private_memo',
  'hidden_floor',
]);

/**
 * 步骤 1-4：本地确定性事件过滤、知情判定、候选排序与平台去重
 */
export function runEventCirculation({
  events = [],
  actors = [],
  pendingReplyActorIds = [],
  interactions = [],
  currentGameTime = 0,
  platform = 'moments',
} = {}) {
  const pendingSet = new Set(pendingReplyActorIds.map(String));
  const actorMap = new Map((Array.isArray(actors) ? actors : []).map((a) => [String(a.id), a]));

  // 1. 过滤已撤回与绝不可进入公开渠道的私密来源
  const validEvents = (Array.isArray(events) ? events : []).filter((ev) => {
    if (!ev || ev.retracted) return false;
    if (FORBIDDEN_PUBLIC_SOURCES.has(String(ev.sourceKind || ''))) return false;
    if (ev.visibilityScope === 'private' || ev.visibilityScope === 'self_only') return false;
    return true;
  });

  // 2. 知情筛选（共同好友不自动构成知情，必须有亲历/在场/群成员/公开依据）
  const resolveKnowers = (ev) => {
    const out = [];
    const participantSet = new Set((ev.participants || []).map(String));
    const witnessSet = new Set((ev.witnessIds || []).map(String));
    const audienceSet = Array.isArray(ev.allowedAudienceIds) ? new Set(ev.allowedAudienceIds.map(String)) : null;

    for (const actor of actorMap.values()) {
      if (actor.hidden || actor.blocked) continue;
      if (audienceSet && !audienceSet.has(String(actor.id))) continue;
      const knows =
        ev.visibilityScope === 'public'
        || participantSet.has(String(actor.id))
        || witnessSet.has(String(actor.id));
      if (knows) out.push(actor);
    }
    return out;
  };

  // 3. 候选行动者确定性排序（待回优先，确定性平分采用 eventId + actorId）
  const pendingTasks = [];
  const feedItems = [];
  const seenKeys = new Set();

  for (const ev of validEvents) {
    const knowers = resolveKnowers(ev);
    const ranked = [...knowers].sort((a, b) => {
      const aPending = pendingSet.has(String(a.id)) ? 1 : 0;
      const bPending = pendingSet.has(String(b.id)) ? 1 : 0;
      if (aPending !== bPending) return bPending - aPending;
      const aScore = (ev.participants?.includes(a.id) ? 30 : 0)
        + (Number(a.sharedHistoryCount) || 0) * 2
        - (Number(a.recentInviteCount) || 0) * 5;
      const bScore = (ev.participants?.includes(b.id) ? 30 : 0)
        + (Number(b.sharedHistoryCount) || 0) * 2
        - (Number(b.recentInviteCount) || 0) * 5;
      if (aScore !== bScore) return bScore - aScore;
      return `${ev.id}:${a.id}`.localeCompare(`${ev.id}:${b.id}`);
    });

    if (ranked.length > 0 && ev.allowOutreachTask) {
      pendingTasks.push({
        eventId: String(ev.id),
        actorId: String(ranked[0].id),
        reason: pendingSet.has(String(ranked[0].id)) ? 'pending_reply_first' : 'top_knower',
      });
    }

    // 4. 平台去重：来源 + 可见范围 + 平台 + 作者 + 内容类型
    const authorId = String(ev.authorId || '');
    const author = actorMap.get(authorId);
    if (author && (author.hidden || author.blocked)) continue;
    const dedupeKey = `${ev.sourceRef || ev.id}|${ev.visibilityScope || 'public'}|${platform}|${authorId}|${ev.contentType || 'post'}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    // 热度仅计算去重的获准公开互动，游戏时间衰减；时钟倒退时按 0 衰减不崩溃
    const evInteractions = (Array.isArray(interactions) ? interactions : []).filter((it) => {
      if (!it || it.retracted || String(it.eventId) !== String(ev.id)) return false;
      const ia = actorMap.get(String(it.actorId || ''));
      if (ia && (ia.hidden || ia.blocked)) return false;
      return it.visibilityScope === 'public';
    });
    const uniqueActors = new Set(evInteractions.map((it) => `${it.actorId}:${it.kind || 'like'}`));
    const ageHours = (currentGameTime > 0 && Number(ev.gameTime) > 0 && currentGameTime >= Number(ev.gameTime))
      ? (currentGameTime - Number(ev.gameTime)) / 60
      : 0;
    const hotScore = uniqueActors.size > 0
      ? Number((uniqueActors.size / (1 + ageHours * 0.15)).toFixed(3))
      : 0;

    feedItems.push({
      eventId: String(ev.id),
      sourceRef: String(ev.sourceRef || ev.id),
      platform,
      authorId,
      visibilityScope: String(ev.visibilityScope || 'public'),
      placeName: ev.knownPlace ? String(ev.placeName || '') : '',
      hasMapPin: Boolean(ev.knownPlace && ev.placeName),
      hotScore,
      interactionCount: uniqueActors.size,
      knowerIds: knowers.map((k) => String(k.id)),
      text: String(ev.text || ''),
    });
  }

  // 零样本不造排名
  const hotRanking = feedItems
    .filter((f) => f.interactionCount > 0 && f.visibilityScope === 'public')
    .sort((a, b) => b.hotScore - a.hotScore || a.eventId.localeCompare(b.eventId));

  return {
    feedItems,
    hotRanking,
    pendingTasks,
    modelCalls: 0,
  };
}

/**
 * 朋友圈八类选题筛选器：
 * - 排除与已知事实冲突的选题；
 * - 连续两次同类降权；
 * - 仅有工作信息时才选「工作与排班」，且「排班」绝不影响收发消息。
 */
export function selectMomentsTopic({
  recentTopics = [],
  knownFacts = {},
  hasWorkInfo = false,
  conflictTopics = [],
} = {}) {
  const conflictSet = new Set(conflictTopics);
  const lastTwo = (Array.isArray(recentTopics) ? recentTopics : []).slice(-2);
  const repeatedTwice = lastTwo.length === 2 && lastTwo[0] === lastTwo[1] ? lastTwo[0] : '';

  const candidates = MOMENTS_EIGHT_TOPICS
    .filter((t) => !conflictSet.has(t))
    .filter((t) => (t === '工作与排班' ? Boolean(hasWorkInfo) : true))
    .map((topic, idx) => ({
      topic,
      weight: topic === repeatedTwice ? 1 : (knownFacts.preferredTopic === topic ? 12 : 10),
      idx,
    }))
    .sort((a, b) => b.weight - a.weight || a.idx - b.idx);

  return {
    selected: candidates[0]?.topic || '',
    candidates: candidates.map((c) => c.topic),
    blocksMessaging: false,
  };
}
