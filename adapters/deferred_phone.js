/**
 * 金河宇宙 OS · 随身机异步端点延迟服务（从 adapters/bridge.js 拆出）
 */
import { captureChatScope } from '../core/chat_scope.js';
import { getRecentLedgerSummary } from '../core/ledger_format.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from '../core/luanhong_gate.js';
import { buildPhoneReplyDraft, buildPhoneStateModel } from '../core/phone_engine.js';
import { inputLimits, resolveFeatureMaxTokens } from '../core/prompt_budget_center.js';
import { getCardMeta, parseCardDeclaration } from '../core/registry.js';
import { stripReasoningTags } from '../core/scribe_assistants.js';
import { computeMessageContentHash as phoneSourceHash } from '../core/source_validity.js';
import { DEFAULT_BRANCH_KEY, exploredScopeKey } from '../core/store.js';
import { buildWanxiangSnapshot } from '../core/wanxiang_engine.js';

export function createService({ api, errResp, feedPending, getSTContext, getSessionContext, livingWorldStateByScope, loadDomain, okResp, persistScope, phoneInstantMessagesByScope, phoneQueuedDraftsByScope, resolveScopedChatKey, runPhoneAiCompletion, runRoutedCompletion, scribeAssistants, shellEngine, store }) {
  return {
      async polishLine({threadId,id,stamp}={}) {
        const scope=api.phone.countyScope();
        const snapshot=await api.countyControl.freshPhone.snapshot();
        const ph=snapshot.data;
        const m=ph?.threads?.[threadId]?.find(row=>row.id===id && row.sender===threadId && !row.source && !row.recalled);
        if(!m || !ph.social || stamp!==scope?.stamp || stamp!==api.phone.countyScope()?.stamp)
          return errResp(null,'STALE_TARGET','这条消息无法润色');
        // 只选口语停顿，不允许模型自行添加人物、金额、承诺或其他事实。
        const choices=[m.text,m.text.replaceAll('。','～'),m.text.replaceAll('。','').replaceAll('，',' ')];
        const cfg=(await store.getSettings()).scribeAssistants||{};
        if(stamp!==api.phone.countyScope()?.stamp) return errResp(null,'STALE_TARGET','已切换聊天');
        const result=await runRoutedCompletion('tingfeng','diaryClerk',[
          {role:'system',content:'选择读起来最自然的一条短信。只输出序号 0、1 或 2。'},
          {role:'user',content:JSON.stringify(choices)}
        ],cfg,{timeoutMs:6000,maxTokens:8,temperature:0.2});
        const n=String(result?.text||'').trim();
        const latest=await api.countyControl.freshPhone.snapshot();
        if(stamp!==api.phone.countyScope()?.stamp||!latest.data?.threads?.[threadId]?.some(x=>x.id===id))
          return errResp(null,'STALE_TARGET','联系人已改变');
        return okResp(null,{text:result?.ok&&/^[012]$/.test(n)?choices[Number(n)]:m.text});
      },
      async sendInstantReply({ recipient = '', content = '', threadId = '' } = {}, { requestId = null } = {}) {
        if(api.phone.countyScope()?.stage>=2) return errResp(requestId,'LOCAL_ONLY','请从本局微聊会话发送。');
        const ctx = getSessionContext();
        const cleanRecipient = String(recipient || '').trim().slice(0, 32) || '对方';
        if (api.countyControl.getPresetFilter().hit(cleanRecipient))
          return errResp(requestId, 'HIDDEN_PRESET', '这位联系人已隐藏。');
        const resolvedThreadId = String(threadId || '').trim() || `direct:${cleanRecipient}`;
        const scopeGuard = captureChatScope(ctx);
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        const settings = await store.getSettings();
        if (!scopeGuard.isCurrent(getSessionContext())) return errResp(requestId,'STALE','会话已切换');
        const lim = inputLimits(settings.promptBudgetCenter);
        const cleanContent = String(content || '').trim().slice(0,lim.instant||Infinity);
        if (!cleanContent) return errResp(requestId, 'EMPTY_CONTENT', '消息内容不能为空');
        const maxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter,'instant');
        const scribeCfg = settings.scribeAssistants || {};
        const contractRes = api.phone.getContract();
        const deviceTitle = contractRes?.ok ? contractRes.data?.deviceTitle || '随身机' : '随身机';
        const visibility = evaluateLuanhongVisibility({
          cardId: ctx?.cardId || null,
          campusStage: ctx?.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx?.luanhongUnlocked),
        });

        const existingList = phoneInstantMessagesByScope.get(scopeKey) || [];
        const recentHistory = existingList
          .filter((m) => m.threadId === resolvedThreadId)
          .slice(-lim.instantRows)
          .map((m) => `${m.sender}：${m.text}`)
          .join('\n');

        const castFilter = api.countyControl.getPresetFilter(ctx);
        const promptMessages = [
          {
            role: 'system',
            content: `你正在扮演角色「${cleanRecipient}」，在「${deviceTitle}」里给玩家回一条自然口语化的即时消息。保持角色性格与当前世界氛围，不要输出旁白、标题或思考过程，直接输出消息正文。`,
          },
          {
            role: 'user',
            content: [
              ctx?.placeName ? `当前主剧情地点：${ctx.placeName}` : '',
              recentHistory ? `刚才手机里的聊天：\n${recentHistory}` : '',
              `玩家刚刚发来消息：「${cleanContent}」`,
              `请以「${cleanRecipient}」的身份直接回复：`,
            ]
              .filter(Boolean)
              .join('\n\n'),
          },
        ];

        for (const row of promptMessages) row.content = castFilter.mask(row.content);
        let subRes = await runRoutedCompletion('tingfeng', 'diaryClerk', promptMessages, scribeCfg, {
          timeoutMs: 14000,
          maxTokens,
          temperature: 0.78,
        });
        if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
          subRes = await scribeAssistants.runCompletion('chiefEditor', promptMessages, scribeCfg, {
            timeoutMs: 14000,
            maxTokens,
            temperature: 0.78,
          });
        }
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'SESSION_CHANGED', '聊天会话已切换，已丢弃过期即时回复');
        }
        if (!subRes?.ok || !String(subRes.text || '').trim()) {
          const reasonCode = subRes?.reason === 'UNCONFIGURED' ? 'UNCONFIGURED' : 'INSTANT_REPLY_FAILED';
          const msg =
            reasonCode === 'UNCONFIGURED'
              ? '尚未配置副手模型：请在「中枢 → 通用设置」配置轻量副模型，或切回 0 消耗的「轻量模式」'
              : subRes?.error || '副手模型暂时未能回复，可改用轻量模式写入主剧情';
          return errResp(requestId, reasonCode, msg);
        }

        const cleanedReply = scrubLuanhongLeak(stripReasoningTags(String(subRes.text || '')).trim(), visibility).slice(0, lim.instantReply||Infinity);
        const liveFilter = api.countyControl.getPresetFilter();
        if (liveFilter.hit(cleanRecipient) || liveFilter.hit(cleanedReply))
          return errResp(requestId, 'HIDDEN_PRESET', '回复涉及本局已隐藏人物，已取消发送。');
        if (!cleanedReply) {
          return errResp(requestId, 'EMPTY_REPLY', '模型仅返回空内容，请重试或改用轻量模式');
        }

        const now = Date.now();
        const floorRef = Math.max(0, Number(ctx?.currentFloor) || 0);
        const userEntry = {
          id: `pi_u_${now}`,
          floorId: floorRef,
          kind: resolvedThreadId.startsWith('group:') ? 'group' : 'direct',
          tag: '即时微聊',
          threadId: resolvedThreadId,
          threadTitle: cleanRecipient,
          sender: '我',
          isSelf: true,
          isInstant: true,
          text: scrubLuanhongLeak(cleanContent, visibility),
          createdAt: now,
        };
        const replyEntry = {
          id: `pi_r_${now + 1}`,
          floorId: floorRef,
          kind: resolvedThreadId.startsWith('group:') ? 'group' : 'direct',
          tag: '即时微聊',
          threadId: resolvedThreadId,
          threadTitle: cleanRecipient,
          sender: cleanRecipient,
          isSelf: false,
          isInstant: true,
          text: cleanedReply,
          createdAt: now + 1,
        };
        const updatedList = [...existingList, userEntry, replyEntry].slice(-40);
        phoneInstantMessagesByScope.set(scopeKey, updatedList);
        persistScope('phoneInstantMessages', scopeKey, updatedList.slice(-40));

        return okResp(requestId, {
          reply: cleanedReply,
          userEntry,
          replyEntry,
          syncDraft: `（刚才我在${deviceTitle}里给${cleanRecipient}发了「${cleanContent}」，对方回我说：「${cleanedReply}」）`,
        });
      },

      async generateNpcCommentReply(
        {
          actorId = '',
          actorName = '',
          postAuthor = '',
          postText = '',
          userComment = '',
          existingComments = [],
          platformName = '微信朋友圈',
          isPublicPlatform = false,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const castFilter = api.countyControl.getPresetFilter(ctx);
        const targetName = String(actorName || postAuthor || '').trim();
        if (targetName && castFilter.hit(targetName)) {
          return errResp(requestId, 'HIDDEN_PRESET', '这位人物已隐藏。');
        }
        const stamp = api.phone.countyScope()?.stamp;
        const host = getSTContext();
        const npcCtx = await loadDomain('npc_dialogue_context');
        const stillHere = () => stamp === api.phone.countyScope()?.stamp &&
          ctx.chatKey === getSessionContext()?.chatKey && ctx.cardId === getSessionContext()?.cardId;
        if (!stillHere() || castFilter.hit(JSON.stringify([actorId,postAuthor,postText,userComment,existingComments]))) {
          return errResp(requestId, 'STALE', '本局或可见范围已变化');
        }
        const snapRes = api.countyControl.getMvuSnapshot?.();
        const stat = snapRes?.ok ? snapRes.data?.rawStatData : null;
        const dMode = api.countyControl.getDialogueLanguage()?.data?.mode || 'bilingual';
        const persona = npcCtx.buildNpcPersonaProfile(stat, actorId || targetName, dMode, {name:targetName});
        const prompts = npcCtx.buildMomentCommentReplyPrompts({
          persona,
          postAuthor: postAuthor || persona.name,
          postText,
          userComment,
          existingComments: Array.isArray(existingComments) ? existingComments : [],
          isPublicPlatform: Boolean(isPublicPlatform),
          platformName,
          dialogueLanguage: dMode,
        });
        const aiRes = await runPhoneAiCompletion({
          systemPrompt: prompts.systemPrompt,
          prompt: prompts.prompt,
          feature: 'comment',
          timeoutMs: 45000,
          preferAssistant: false,
          allowQuietFallback: false,
        });
        if (!aiRes.ok) {
          return errResp(requestId, aiRes.code || 'MODEL_UNAVAILABLE', aiRes.error || '当前酒馆模型暂不可用');
        }
        const commentLimit = inputLimits((await store.getSettings()).promptBudgetCenter).commentReply;
        const cleaned = String(aiRes.text || '').replace(/^[「“"']|[」”"']$/g, '').trim().slice(0, commentLimit||Infinity);
        if (!stillHere() || !cleaned || castFilter.hit(cleaned) || /[<>]/.test(cleaned)) {
          return errResp(requestId, 'MODEL_UNAVAILABLE', '当前酒馆模型暂不可用');
        }
        return okResp(requestId, { user: persona.name, reply: cleaned, stageLabel: persona.stageLabel, source: aiRes.source });
      },

      async getWorldbookSyncState({ requestId = null } = {}) {
        const m = await import('../core/phone_worldbook_context.js');
        return okResp(requestId, await m.getWorldbookSyncStateForHost(getSTContext(), getSessionContext()));
      },

      async saveWorldbookSyncConfig(patch = {}, { requestId = null } = {}) {
        const m = await import('../core/phone_worldbook_context.js');
        return okResp(requestId, await m.saveWorldbookSyncConfigForHost(getSTContext(), getSessionContext(), patch));
      },

      async generateSocialAppFeed(
        { appId = 'moments', targetActor = '', topic = '', userAction = '', count = 4, customPrompt = '', stylePreset = '', recentAuthors = [], recentTopics = [] } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const castFilter = api.countyControl.getPresetFilter(ctx);
        if (castFilter.hit(targetActor)) return errResp(requestId, 'HIDDEN_PRESET', '这位人物已隐藏。');
        const stCtx = getSTContext();
        const scopeGuard = captureChatScope(ctx);
        const requestKey=JSON.stringify([ctx.cardId,ctx.chatKey,ctx.branchKey,appId,targetActor,topic,userAction]);
        if(feedPending.has(requestKey))return errResp(requestId,'IN_PROGRESS','这条内容正在生成');
        feedPending.add(requestKey);
        try{
        const settings = await store.getSettings();
        const scribeCfg = settings.scribeAssistants || {};
        const visibility = evaluateLuanhongVisibility({
          cardId: ctx?.cardId || null,
          campusStage: ctx?.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx?.luanhongUnlocked),
        });
        const scrub = (s) => scrubLuanhongLeak(String(s || ''), visibility);

        const {
          PUBLIC_FEED_APP_IDS,
          composeSocialFeedPrompts,
          diversifyPublicFeedPayload,
          parseRobustAiJson,
        } = await import('../core/phone_feed_diversity.js');
        const isPublicFeed = PUBLIC_FEED_APP_IDS.has(appId);

        let worldbookBlock = '';
        if (isPublicFeed) {
          try {
            const m = await import('../core/phone_worldbook_context.js');
            const rawWb = await m.resolveWorldbookPromptBlockForHost(stCtx, ctx);
            if (rawWb) worldbookBlock = castFilter.mask(scrub(rawWb));
          } catch {}
        }

        const reaction=/reply|comments|live|bounty/.test(appId);
        const snapRes = api.wanxiang?.buildSnapshot?.();
        const actors = Array.isArray(snapRes?.data?.actors) ? snapRes.data.actors : [];
        const castLine = (reaction || isPublicFeed)
          ? ''
          : actors
              .slice(0, 8)
              .map((a) => `${scrub(a.name)}${a.present ? '(在场)' : ''}${a.identity ? `-${scrub(a.identity)}` : ''}`)
              .join('、');
        const optionalPublicCameo = isPublicFeed && !reaction && actors.length > 0
          ? actors.slice(0, 4).map((a) => scrub(a.name)).filter(Boolean).join('、')
          : '';
        const placeName = scrub(ctx?.placeName || snapRes?.data?.placeName || '本地');
        const timeText = scrub(ctx?.timeText || snapRes?.data?.timeText || '今晚');

        const {feedFormats}=await import('./services/county_feed_formats.js');
        const schemaByApp=feedFormats(scrub,targetActor);
        const spec = schemaByApp[appId] || {
          role: `${appId} 平台真实网友与同城内容流`,
          guide:
            '生成多条符合该平台原生语境、作者互不相同的新鲜帖子或动态与评论。严格输出纯 JSON 对象：{"posts":[{"author":"发布者","title":"标题","timeLabel":"刚刚","content":"正文","stats":"赞 128 · 评 32","comments":[{"user":"网友","text":"评论"}]}]}',
        };

        const isBatchTown = appId === 'town_batch';
        const wantCount = Math.max(1, Math.min(10, Number(count) || (isBatchTown ? 2 : 4)));

        const hubMod = await import('../core/phone_ai_hub.js');
        const dMode = api.countyControl.getDialogueLanguage()?.data?.mode || 'bilingual';
        const townBrief = hubMod.buildPublicTownBrief({
          timeText,
          placeName,
          actors,
          echoRumors: [],
          dialogueLanguage: dMode,
          visibilityFilter: castFilter,
        });

        const gpSnap = ctx?.cardId==='jinhe.modern.county' && ctx.chatKey ? (await api.countyControl?.getGameplayStateAsync?.({
          scopeKey: exploredScopeKey(ctx.cardId, ctx.chatKey, ctx.branchKey),
        }))?.data : null;
        const echoLines = !reaction&&Array.isArray(gpSnap?.echoRumors) && gpSnap.echoRumors.length > 0
          ? gpSnap.echoRumors.slice(0, 3).map((r, i) => `${i + 1}. ${scrub(r.text)}`).join('\n')
          : '';

        const built = composeSocialFeedPrompts({
          appId,
          cardId: ctx?.cardId || '',
          spec,
          isBatchTown,
          isPublicFeed,
          reaction,
          wantCount,
          langRule: townBrief.langRule,
          worldbookBlock,
          stylePreset,
          customPrompt,
          recentAuthors,
          recentTopics,
          timeText,
          placeName,
          castLine,
          optionalPublicCameo,
          targetActor,
          topic,
          userAction,
          echoLines,
          scrub,
        });
        const systemContent = built.systemContent;
        const userContent = castFilter.mask(built.userContent);

        if(!scopeGuard.isCurrent(getSessionContext()))return errResp(requestId,'STALE','已切档');
        const aiRes = await runPhoneAiCompletion({
          systemPrompt: systemContent,
          prompt: userContent,
          feature: 'townFeed',
          timeoutMs: isBatchTown ? 55000 : 36000,
          preferAssistant: true,
          allowQuietFallback: true,
        });

        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'SESSION_CHANGED', '聊天会话已切换，已丢弃过期动态');
        }
        if (!aiRes.ok || !String(aiRes.text || '').trim()) {
          return errResp(
            requestId,
            aiRes.code || 'AI_UNAVAILABLE',
            aiRes.error || '未检测到可用 AI 模型：请确认酒馆主模型已连接，或在「金河中枢 → 文房副手」配置轻量副模型后再刷新真实动态。',
          );
        }
        const aiSource = aiRes.source || 'assistant';
        const rawOut = String(aiRes.text);

        const cleaned = scrub(stripReasoningTags(rawOut)).trim();
        const parsedRes = parseRobustAiJson(cleaned, appId);
        if (!parsedRes.ok) {
          console.warn('[JinheOS][SocialFeed] JSON解析失败:', appId, parsedRes.reason, 'rawLen=', rawOut.length, 'head=', cleaned.slice(0, 220), 'tail=', cleaned.slice(-180));
          return errResp(requestId, 'BAD_AI_JSON', parsedRes.error || '模型返回的 JSON 解析失败，请重试');
        }
        let payload = parsedRes.data;

        if (isPublicFeed) {
          payload = diversifyPublicFeedPayload(appId, payload, {
            cardId: ctx?.cardId || '',
            recentAuthors,
            recentTopics,
          });
        }

        return okResp(requestId, {
          appId,
          source: aiSource,
          generatedAt: Date.now(),
          payload: api.countyControl.getPresetFilter().view(payload),
        });
        }finally{feedPending.delete(requestKey);}
      },

      async buildReplyDraft({ recipient = '', content = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const contractRes = api.phone.getContract();
        const deviceType = contractRes?.ok ? contractRes.data?.deviceType : 'phone';
        let ledger = null;
        try {
          const cid = ctx?.cardId || 'none';
          const ckey = resolveScopedChatKey(null, ctx) || 'standalone';
          const bkey = ctx?.branchKey || DEFAULT_BRANCH_KEY;
          ledger = (await store.getLedger?.(cid, ckey, bkey)) || null;
        } catch {
          ledger = null;
        }
        const draft = buildPhoneReplyDraft({ recipient, content, deviceType, ledger });
        if (!draft.ok) return errResp(requestId, 'EMPTY_CONTENT', '消息内容不能为空');
        return okResp(requestId, draft);
      },

      async getRecentLedgerSummary({ limit = 6, sinceTs = 0 } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        let ledger = null;
        try {
          const cid = ctx?.cardId || 'none';
          const ckey = resolveScopedChatKey(null, ctx) || 'standalone';
          const bkey = ctx?.branchKey || DEFAULT_BRANCH_KEY;
          ledger = (await store.getLedger?.(cid, ckey, bkey)) || null;
        } catch {
          ledger = null;
        }
        return okResp(requestId, getRecentLedgerSummary(ledger, { limit, sinceTs }));
      },

      async parseFloorUnified(rawText, opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_pipeline');
        return okResp(requestId, mod.parseFloorCommunicationUnified(rawText, {
          floorId: opts.floorId ?? 0,
          cardId: opts.cardId ?? ctx?.cardId ?? '',
          campusStage: opts.campusStage ?? ctx?.campusStage ?? 0,
          explicitlyUnlocked: Boolean(opts.explicitlyUnlocked ?? ctx?.luanhongUnlocked),
          luanhongVisibility: opts.luanhongVisibility,
        }));
      },

      async getDesktopApps(opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const contractRes = api.phone.getContract();
        const meta = getCardMeta(opts.cardId || ctx?.cardId || '');
        const mod = await loadDomain('phone_pipeline');
        const bucketStore = (api._phoneBucketStore ||= mod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        const bucket = bucketStore.getBucket(scopeKey);
        return okResp(requestId, mod.buildSocialPhoneDesktopApps({
          phoneContract: opts.phoneContract || (contractRes?.ok ? contractRes.data : null),
          desktopLayout: opts.desktopLayout ?? bucket.desktopLayout,
          era: opts.era ?? meta?.era ?? '',
          cardId: opts.cardId ?? ctx?.cardId ?? '',
          socialDeclared: opts.socialDeclared ?? null,
          socialUserOverride: opts.socialUserOverride ?? null,
          unreadTotal: opts.unreadTotal ?? 0,
          momentsCount: opts.momentsCount ?? 0,
          platformCounts: opts.platformCounts || {},
        }));
      },

      async setDesktopLayout(mode, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_pipeline');
        const bucketStore = (api._phoneBucketStore ||= mod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        const next = bucketStore.setDesktopLayout(scopeKey, mode);
        return okResp(requestId, { desktopLayout: next });
      },

      async markThreadRead({ threadId, lastReadFloorId = 0, lastReadSeq = 0 } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_pipeline');
        const bucketStore = (api._phoneBucketStore ||= mod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        const cursor = bucketStore.markThreadRead(scopeKey, threadId, { lastReadFloorId, lastReadSeq });
        return okResp(requestId, { threadId, cursor });
      },

      async saveDraft({ threadId, text = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_pipeline');
        const bucketStore = (api._phoneBucketStore ||= mod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        return okResp(requestId, { threadId, draft: bucketStore.saveDraft(scopeKey, threadId, text) });
      },

      async restoreDraft({ threadId } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_pipeline');
        const bucketStore = (api._phoneBucketStore ||= mod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        return okResp(requestId, { threadId, text: bucketStore.restoreDraft(scopeKey, threadId) });
      },

      async setPaused(paused, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_pipeline');
        const bucketStore = (api._phoneBucketStore ||= mod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        return okResp(requestId, { paused: bucketStore.setPaused(scopeKey, paused) });
      },

      async getAvailableDevices(opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const meta = getCardMeta(opts.cardId || ctx?.cardId || '');
        const mod = await loadDomain('social_identity');
        return okResp(requestId, mod.listAvailablePhoneDevices({
          era: opts.era ?? meta?.era ?? '',
          cardId: opts.cardId ?? ctx?.cardId ?? '',
        }));
      },

      async evaluateUnifiedActivation(opts = {}, { requestId = null } = {}) {
        const mod = await loadDomain('social_identity');
        return okResp(requestId, mod.evaluateUnifiedPhoneActivation(opts));
      },

      async listSocialIdentities(opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('social_identity');
        const reg = (api._socialIdentityRegistry ||= mod.createSocialIdentityRegistry({
          cardId: opts.cardId ?? ctx?.cardId ?? '',
          campusStage: opts.campusStage ?? ctx?.campusStage ?? 0,
          explicitlyUnlocked: Boolean(opts.explicitlyUnlocked ?? ctx?.luanhongUnlocked),
        }));
        if (opts.legacyVars) reg.importLegacyNetIdentityReadOnly(opts.legacyVars);
        return okResp(requestId, {
          identities: reg.listIdentities(),
          standaloneFabEnabled: mod.STANDALONE_IDENTITY_FAB_ENABLED,
        });
      },

      async suggestReadPage(prompt){
        const ctx=getSessionContext(),guard=captureChatScope(ctx);
        if(!ctx.instanceId||ctx.cardId||!ctx.universalFeatures?.includes('apps')||
           typeof prompt!=='string'||!prompt.trim()||prompt.length>300)return null;
        const result=await runPhoneAiCompletion({
          systemPrompt:'只用一个 JSON 对象设计只读页面。title 为短标题，source 选 inventory/equipment/quests/place/skills/actors/notes/places 之一，view 选 list/cards/shelf 之一，action 选 search/note/draft 之一，filter 为文字筛选词，默认空字符串。禁止其他键、脚本或网址。',
          prompt,feature:'readPage'});
        if(!result?.ok||!guard.isCurrent(getSessionContext()))return null;
        const {validatePage}=await import('../core/universal_pack.js');
        try{return validatePage(JSON.parse(result.text.trim().replace(/^```(?:json)?|```$/gi,'').trim()));}
        catch{return null;}
      },
      async reviewFields(prompt) {
        const guard=captureChatScope(getSessionContext());
        if(typeof prompt!=='string'||prompt.length>3600)return {ok:false};
        const result=await runPhoneAiCompletion({systemPrompt:'仅检查以下字段的类别是否合适。简短说明，不写代码。',prompt,feature:'review'});
        return guard.isCurrent(getSessionContext())?result:{ok:false};
      },
      async generateAdapterRules(prompt) {
        const guard = captureChatScope(getSessionContext());
        if (!guard.instanceId || !guard.rawChatId || guard.cardId || typeof prompt !== 'string' || prompt.length > 3600) return { ok: false };
        try { if (!Array.isArray(JSON.parse(prompt).variableSchema)) return {ok:false}; } catch { return {ok:false}; }
        const systemPrompt = [
          '你是角色卡只读适配规则生成器。根据给出的公开世界书摘要与变量路径骨架，只输出一个严格 JSON 对象，不要输出任何额外解释或代码块以外的文字。',
          'JSON 格式：{"genre":"modern|ancient|wuxia|xianxia|fantasy|scifi|waste|neutral","deviceLabel":"不超过10字的题材设备名","bindings":[{"domain":"availableDomains中的键","path":["严格来自variableSchema的路径段"],"type":"number|string|object"}],"places":[{"name":"真实地标名(2-8字)","kind":"town|home|shop|sect|wild|water","desc":"一句话简介"}],"contacts":[{"name":"公开主要人物名","role":"身份"}]}。',
          '铁律：bindings 只能选择 variableSchema 中真实存在的公开路径，禁止编造路径；places 必须是真实地名，禁止把人名或句子当地名；contacts 仅列公开主要人物，禁止泄露反派阴谋或隐藏剧透。',
        ].join('\n');
        const result = await runPhoneAiCompletion({
          systemPrompt,
          prompt,
          feature: 'adapter',
          temperature: 0.2,
          allowQuietFallback: false,
        });
        return guard.isCurrent(getSessionContext()) ? result : { ok: false, code: 'STALE', error: '会话已切换，已取消本次规则生成' };
      },
      async requestPublicPost({ channel, topic = '', cardName = '', genre = 'modern', place = '' } = {}) {
        const ctx = getSessionContext(), guard = captureChatScope(ctx);
        if (!ctx.instanceId || !ctx.rawChatId || ctx.cardId || ctx.isGroup || !ctx.universalFeatures?.includes('device') ||
            !['朋友圈','坊间邸报','江湖百晓','宗门玉璧','公会布告','星网动态','短波频道','见闻动态'].includes(channel)) return {ok:false};
        const lim = inputLimits((await store.getSettings()).promptBudgetCenter);
        if (!guard.isCurrent(getSessionContext())) return {ok:false,code:'STALE'};
        const { buildUniversalPublicPostPrompt } = await import('../core/phone_genre_prompts.js');
        const { sanitizePublicPlotText } = await import('../core/universal_links.js');
        const result = await runPhoneAiCompletion({
          systemPrompt: buildUniversalPublicPostPrompt({
            channel,
            genre: genre || 'modern',
            world: String(cardName || ctx.cardName || '').slice(0, 60),
            place: sanitizePublicPlotText(place, 60),
          }),
          prompt: JSON.stringify({ channel, topic: sanitizePublicPlotText(topic,lim.topic||Infinity) }),
          feature: 'publicPost',
        });
        if (!guard.isCurrent(getSessionContext())) return { ok: false, code: 'STALE' };
        if (result?.ok && result.text) return { ...result, text: stripReasoningTags(String(result.text)).trim() };
        return result;
      },
      async collectDueLetters({sent = []} = {}) {
        const ctx = getSessionContext(), guard = captureChatScope(ctx);
        if (!ctx?.cardId || !ctx.chatKey) return { dispatched: [] };
        const snap = buildWanxiangSnapshot({cardId:ctx.cardId,messages:ctx.messages});
        const stat=ctx.mvuStatData || {};
        const todos=stat.commitments || stat.scene?.commitments || stat['约定'];
        const day=Number(stat.scene?.day ?? stat.day ?? stat['天数']);
        if (!Number.isSafeInteger(day) || !Array.isArray(todos)) return { dispatched: [] };
        const actors=[...(snap.cast||[]),...(snap.offStageCast||[])].filter(a=>a.name && !a.hidden && !a.locked)
          .map(a=>({...a,actorName:a.name}));
        const outreach = await loadDomain('proactive_outreach');
        return outreach.evaluateAndDispatchProactiveMessages({
          ...ctx, currentDay:day, actors, maxPerTurn:1, dispatchedTriggerIds:new Set(sent),
          todoQueue:todos.filter(x=>x?.id && (x.title || x.summary) && x.dueDay != null && Number.isFinite(Number(x.dueDay)) && !x.private && !x.hidden && !x.done && !x.cancelled && (!x.status || x.status==='open')),
          stillCurrent:()=>guard.isCurrent(getSessionContext()),
          assistantEnabled:true, assistantClient:async req=>{
            const r=await runPhoneAiCompletion({systemPrompt:'仅以当事人的口吻写一句约定提醒。只使用给出的事实，不代玩家决定。',prompt:JSON.stringify(req),feature:'reminder'});
            return r?.ok ? r.text : '';
          }
        });
      },
      async evaluateProactiveOutreach(opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const [outreachMod, pipeMod] = await Promise.all([
          loadDomain('proactive_outreach'),
          loadDomain('phone_pipeline'),
        ]);
        const bucketStore = (api._phoneBucketStore ||= pipeMod.createPhoneSessionBucketStore());
        const scopeKey = `${ctx?.cardId || 'none'}::${resolveScopedChatKey(null, ctx) || 'standalone'}::${ctx?.branchKey || DEFAULT_BRANCH_KEY}`;
        const res = await outreachMod.evaluateAndDispatchProactiveMessages({
          ...opts,
          scopeKey: opts.scopeKey || scopeKey,
          cardId: opts.cardId ?? ctx?.cardId ?? '',
          campusStage: opts.campusStage ?? ctx?.campusStage ?? 0,
          luanhongUnlocked: Boolean(opts.luanhongUnlocked ?? ctx?.luanhongUnlocked),
          bucketStore: opts.bucketStore || bucketStore,
        });
        return okResp(requestId, res);
      },

      async buildSocialCardFeed(opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_media_suite');
        return okResp(requestId, mod.buildPhoneSocialCardFeed(opts.rawText || '', {
          cardId: opts.cardId ?? ctx?.cardId ?? 'jinhe.modern.county',
          campusStage: opts.campusStage ?? ctx?.campusStage ?? 0,
          luanhongUnlocked: Boolean(opts.luanhongUnlocked ?? ctx?.luanhongUnlocked),
        }));
      },

      async searchOffline(opts = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mod = await loadDomain('phone_media_suite');
        return okResp(requestId, mod.searchUnifiedSuiteOffline({
          ...opts,
          cardId: opts.cardId ?? ctx?.cardId ?? null,
          campusStage: opts.campusStage ?? ctx?.campusStage ?? 0,
          luanhongUnlocked: Boolean(opts.luanhongUnlocked ?? ctx?.luanhongUnlocked),
        }));
      },

      async getMediaSuiteModules({ requestId = null } = {}) {
        const mod = await loadDomain('phone_media_suite');
        return okResp(requestId, mod.PHONE_MEDIA_SUITE_MODULES);
      },
  };
}
