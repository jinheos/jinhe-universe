/**
 * 金河宇宙 OS 8.5 · P5 查 TA 手机与不在场视角分离引擎（懒加载，零 DOM）
 *
 * 复用同一只读设备模型服务通用机与九号机：
 * - 一次仅开一人视角；撤权/隐藏立即关闭并丢弃迟到生成；
 * - 4 个条件入口仅渲染有内容或有权主动创作的项；
 * - 无私密读取许可时仅留共同记录，绝不泄露锁住的真实条数、预览或人物名；
 * - 严格区分「已发生(occurred)」与「独立番外(side_story)」，番外绝不推进主线或泄入主角/公开知识；
 * - 问 TA 仅生成可编辑草稿，绝不自动发送。
 */

/** 查 TA 手机默认不占手机桌面图标，入口挂在人物名片与微信聊天详情 */
export const PEEK_ENTRY_POINTS = Object.freeze(['actor_card', 'wechat_chat_detail']);

/** 区分「玩家知道」与「主角知道」，防止特殊玩法越界变成主角上帝视角 */
export const PEEK_KNOWLEDGE_BOUNDARY = Object.freeze({
  defaultDesktopIcon: false,
  playerKnowsSeparatesFromProtagonist: true,
  autoInjectIntoProtagonistKnowledge: false,
});

export function createPeekDeviceSession() {
  let activeActorId = '';
  let sessionEpoch = 0;
  let closed = true;

  return {
    open({
      actor = null,
      permissions = {},
      sharedHistory = [],
      privateData = null,
      updates = null,
      confirmedRelations = [],
      sideStories = [],
      modelEnabled = true,
    } = {}) {
      sessionEpoch += 1;
      const myEpoch = sessionEpoch;

      if (!actor || !actor.id || actor.hidden || permissions.revoked) {
        activeActorId = '';
        closed = true;
        return { ok: false, closed: true, code: 'ACCESS_DENIED', entries: [], visibleCounts: {} };
      }

      activeActorId = String(actor.id);
      closed = false;

      const allowPrivate = Boolean(permissions.allowPrivatePhone);
      const allowSideStory = Boolean(permissions.allowSideStory);
      const entries = [];

      // 1. 她的手机（按资料独立开关；无许可时绝不泄露私密条数与预览）
      if (allowPrivate && privateData) {
        const sections = {};
        if (permissions.memos && Array.isArray(privateData.memos)) sections.memos = privateData.memos.map((x) => ({ ...x, sourceGrade: 'occurred' }));
        if (permissions.searches && Array.isArray(privateData.searches)) sections.searches = privateData.searches.map((x) => ({ ...x, sourceGrade: 'occurred' }));
        if (permissions.chats && Array.isArray(privateData.chats)) sections.chats = privateData.chats.map((x) => ({ ...x, sourceGrade: 'occurred' }));
        if (permissions.cart && Array.isArray(privateData.cart)) sections.cart = privateData.cart.map((x) => ({ ...x, sourceGrade: 'occurred' }));
        if (permissions.music && Array.isArray(privateData.music)) sections.music = privateData.music.map((x) => ({ ...x, sourceGrade: 'occurred' }));
        if (permissions.album && Array.isArray(privateData.album)) sections.album = privateData.album.map((x) => ({ ...x, sourceGrade: 'occurred' }));
        if (Object.keys(sections).length > 0) {
          entries.push({ id: 'her_phone', title: '她的手机', readOnly: true, sections });
        }
      }

      // 2. 她的近况（历史位置不绘成实时坐标，未知仅显示最后已知时间）
      if (updates && (updates.statusText || updates.lastKnownPlace || updates.lastMeeting)) {
        entries.push({
          id: 'her_updates',
          title: '她的近况',
          readOnly: true,
          statusText: String(updates.statusText || ''),
          lastKnownPlace: String(updates.lastKnownPlace || ''),
          lastKnownTime: String(updates.lastKnownTime || ''),
          isLiveCoordinate: false,
          lastMeeting: updates.lastMeeting ? { ...updates.lastMeeting } : null,
        });
      }

      // 3. 她的朋友圈子（仅展示已确认关系，绝不按同姓/同群/好感捏造）
      const safeRelations = (Array.isArray(confirmedRelations) ? confirmedRelations : [])
        .filter((r) => r && r.confirmed === true && !r.hidden);
      if (safeRelations.length > 0) {
        entries.push({
          id: 'her_circle',
          title: '她的朋友圈子',
          readOnly: true,
          relations: safeRelations.map((r) => ({
            actorId: String(r.actorId),
            name: String(r.name || ''),
            relationLabel: String(r.relationLabel || ''),
            confirmed: true,
          })),
        });
      }

      // 4. 我不在的时候（已发生获准旁观 vs 独立番外）
      const gradedClips = (Array.isArray(sideStories) ? sideStories : [])
        .filter((c) => c && !c.hidden)
        .map((c) => ({
          id: String(c.id || ''),
          sourceGrade: c.sourceFactId ? 'occurred' : 'side_story',
          sourceFactId: c.sourceFactId || null,
          text: String(c.text || ''),
          advancesMainline: false,
          leaksToProtagonist: false,
          leaksToPublic: false,
          canQuoteToChat: Boolean(c.canQuoteToChat),
        }));
      if (gradedClips.length > 0 || (allowSideStory && modelEnabled)) {
        entries.push({
          id: 'while_away',
          title: '我不在的时候',
          readOnly: true,
          canGenerateSideStory: Boolean(allowSideStory && modelEnabled),
          clips: gradedClips,
        });
      }

      // 共同记录始终安全可见
      const safeShared = (Array.isArray(sharedHistory) ? sharedHistory : []).map((h) => ({ ...h, sourceGrade: 'occurred' }));

      return {
        ok: true,
        closed: false,
        epoch: myEpoch,
        actorId: activeActorId,
        actorName: String(actor.name || ''),
        scopeLabel: allowPrivate ? '获准只读资料' : '仅共同记录',
        entries,
        sharedHistory: safeShared,
        remarks: {
          playerRemarkForActor: String(actor.playerRemark || ''),
          actorSecretRemarkForPlayer: allowPrivate ? String(actor.secretRemark || '') : '',
          innerVoice: allowPrivate && permissions.innerVoice ? String(actor.innerVoice || '') : '',
        },
        lockedCountsExposed: false,
        sideEffects: { unreadChanged: false, promptInjected: false, exportedPrivate: false },
      };
    },

    acceptLateGeneration(epoch, actorId, generatedClip) {
      if (closed || epoch !== sessionEpoch || String(actorId || '') !== activeActorId) {
        return { accepted: false, discarded: true, reason: '视角已关闭、切换或撤权，已丢弃迟到结果' };
      }
      return {
        accepted: true,
        discarded: false,
        clip: {
          ...generatedClip,
          sourceGrade: 'side_story',
          advancesMainline: false,
          leaksToProtagonist: false,
          leaksToPublic: false,
        },
      };
    },

    prepareAskHerDraft({ snippet, recipientId, recipientName }) {
      if (!snippet || !snippet.canQuoteToChat) {
        return { ok: false, code: 'QUOTE_NOT_ALLOWED', error: '该片段未获转述权，禁止复制进私聊、正文或共享手记' };
      }
      return {
        ok: true,
        autoSent: false,
        editable: true,
        recipientId: String(recipientId || activeActorId),
        recipientName: String(recipientName || ''),
        draftText: `我看到一件相关的事：「${String(snippet.text || '').slice(0, 80)}」，方便聊聊吗？`,
      };
    },

    revokeOrClose() {
      sessionEpoch += 1;
      activeActorId = '';
      closed = true;
      return { closed: true, epoch: sessionEpoch, promptCleared: true };
    },

    isOpen() {
      return !closed;
    },
  };
}
