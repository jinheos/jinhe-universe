import {visibleExcerpt} from '../core/universal_links.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from '../core/luanhong_gate.js';
import { captureChatScope } from '../core/chat_scope.js';
import { beginAiActivity } from '../core/ai_activity.js';
import { applyFeaturePromptPreset, resolveFeatureMaxTokens, inputLimits } from '../core/prompt_budget_center.js';
import { DEFAULT_BRANCH_KEY } from '../core/store.js';
import { buildActorVaultContext } from '../core/memory_vault.js';

export function createService({ getSessionContext, errResp, api, store, scribeAssistants, runRoutedCompletion, okResp, sessionMemory, loadDomain, getSTContext }) {
  return {
    async probeActorInner(
        {
          actorName = '',
          actorId = '',
          mode = 'thought', // 'thought' | 'diary'
          diaryMode = 'realistic', // 'realistic' | 'unleashed'
          identity = '',
          currentStatus = '',
          relationLabel = '',
          era = null,
          variant = 0,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const effectiveEra = era || ctx.meta?.era || 'ancient';
        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanName = scrubLuanhongLeak(String(actorName || actorId || '').trim(), vis);
        if (!cleanName || (!vis.visible && /乱红|luanhong/i.test(`${actorName} ${actorId}`))) {
          return errResp(requestId, 'ACTOR_SEALED', '当前人物暂不可探查');
        }

        // 按设置取近期脱敏剧情 + 世界书人设摘要，供真实日记与窥心结合上下文
        const settings = await store.getSettings();
        if (!scopeGuard.isCurrent(getSessionContext())) return errResp(requestId,'STALE','会话已切换');
        const lim = inputLimits(settings.promptBudgetCenter);
        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-(mode === 'diary' ? lim.diaryFloors : lim.probeFloors)) : [];
        const excerpt = scrubLuanhongLeak(rawMsgs.map(visibleExcerpt).filter(Boolean).join('\n').slice(-(mode === 'diary' ? lim.diaryText : lim.probeText)),vis);
        const diaryWorldbook = mode === 'diary'
          ? api.characterStudio._readWorldbookCharacterSnippet(cleanName, { includeNsfw: true, vis, maxChars: lim.diaryBook||Infinity, fullEntries:true })
          : '';

        const scribeCfg = settings.scribeAssistants;
        const isUnleashedDiary = diaryMode === 'unleashed';
        const sysPrompt =
          mode === 'diary'
            ? isUnleashedDiary
              ? '你是金河宇宙的「极密午夜日记（彻底放飞版）」执笔。请严格以该角色第一人称写一篇 350~520 字的真实私密日记：像她深夜反锁房门、彻底卸下白天的防备与体面，写给自己看（死也不能被别人看见）的私密内心独白。结合她的世界书底色、私密癖好与最近跟主角的互动，大胆毫无保留地暴露她的嫉妒、委屈、羞耻感、身体悸动、隐秘色气幻想与对主角的渴念，分 2~4 个自然段，有真实手写温度与口癖。只输出纯 JSON：{"title":"简短日记小标题(6~14字)","dateLabel":"日期与深夜时刻","diary":"350~520字正文(段落用\\n\\n分隔)","vibe":"15~30字落笔神态"}'
              : '你是金河宇宙的「极密午夜日记（写实倾诉版）」执笔。请严格以该角色第一人称写一篇 320~480 字的真实私密日记：像她深夜锁好房门、窝在被窝或台灯下写给自己看（绝不给人看见）的日记。必须自然融入她最近的真实经历、刚才与主角的互动细节、世界书里的性格底色与口癖，毫无保留地暴露她平时死鸭子嘴硬藏在心底的羞耻、嫉妒、委屈、身体悸动或隐秘心事，分 2~4 个自然段，有真实手写感，禁止套话与提纲腔，不要编造尚未发生的重大事件。只输出纯 JSON：{"title":"简短日记小标题(6~14字)","dateLabel":"日期与深夜时刻","diary":"320~480字正文(段落用\\n\\n分隔)","vibe":"15~30字落笔神态"}'
            : '你是金河宇宙的耳畔窥心引擎，请结合刚发生的剧情，写出该角色藏在端庄假面之下极具色气反差的真实心声（50~85字，写呼吸发紧、肌肤/耳根发烫、衣下暗涌与欲拒还迎的拉扯）、气息微澜（18~32字，写眼尾绯红、锁骨起伏、指尖小动作）与下一步暗中撩拨打算（18~35字）。只输出纯 JSON：{"thought":"...","vibe":"...","intention":"..."}';
        const userPrompt = [
          `角色：${cleanName}${identity ? `（${scrubLuanhongLeak(identity, vis)}）` : ''}`,
          relationLabel ? `当前关系：${scrubLuanhongLeak(relationLabel, vis)}` : '',
          currentStatus ? `处境：${scrubLuanhongLeak(currentStatus, vis)}` : '',
          diaryWorldbook ? `人物背景与底色：\n${diaryWorldbook}` : '',
          excerpt ? `最近经历与互动：\n${excerpt}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: mode === 'diary' ? `私密日记 · ${cleanName}` : `问心 · ${cleanName}`,
          phase: 'requesting',
          chatKey: ctx.chatKey || '',
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });
        const probeRegenKey = variant ? `probe_var_${variant}` : requestId || undefined;
        const appliedProbe = applyFeaturePromptPreset(
          'actorProbe',
          { system: sysPrompt, user: userPrompt },
          settings.promptBudgetCenter,
        );
        const probeMaxTokens = mode === 'diary'
          ? Math.max(960, resolveFeatureMaxTokens(settings.promptBudgetCenter, 'actorProbe') || 960)
          : resolveFeatureMaxTokens(settings.promptBudgetCenter, 'actorProbe');
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'dossier',
            'diaryClerk',
            [
              { role: 'system', content: appliedProbe.system },
              { role: 'user', content: appliedProbe.user },
            ],
            scribeCfg,
            { timeoutMs: mode === 'diary' ? 22000 : 12000, maxTokens: probeMaxTokens, temperature: mode === 'diary' ? 0.78 : 0.65, signal: abortCtrl?.signal || null, regenerateKey: probeRegenKey, priority: 'manual' },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'chiefEditor',
              [
                { role: 'system', content: appliedProbe.system },
                { role: 'user', content: appliedProbe.user },
              ],
              scribeCfg,
              { timeoutMs: mode === 'diary' ? 22000 : 12000, maxTokens: probeMaxTokens, temperature: mode === 'diary' ? 0.78 : 0.65, signal: abortCtrl?.signal || null, regenerateKey: probeRegenKey, priority: 'manual' },
            );
          }
        } finally {
          act.end();
        }
        if (subRes?.reason === 'ABORTED') {
          return errResp(requestId, 'ABORTED', '已终止本次推演');
        }
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期推演结果');
        }

        if (subRes?.ok && subRes.text) {
          const jsonMatch = subRes.text.match(/\{[\s\S]*\}/);
          let parsed = null;
          if (jsonMatch) {
            try {
              parsed = JSON.parse(jsonMatch[0]);
            } catch {
              parsed = null;
            }
          }
          const clean = (s) => scrubLuanhongLeak(String(s || '').trim(), vis);
          if (mode === 'diary') {
            const rawDiary = clean(parsed?.diary || subRes.text).slice(0, 1400);
            const diaryEntry = {
              id: `diary_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              mode: 'diary',
              diaryMode: isUnleashedDiary ? 'unleashed' : 'realistic',
              source: 'sub_model',
              modelId: subRes.modelId || '',
              title: clean(parsed?.title || `${cleanName}的深夜锁扣日记`).slice(0, 32),
              dateLabel: clean(parsed?.dateLabel || ctx?.timeText || '深夜 · 熄灯后').slice(0, 36),
              diary: rawDiary,
              vibe: clean(parsed?.vibe || '合上本子前指尖还微微发烫').slice(0, 80),
              imageUrl: '',
              createdAt: Date.now(),
            };
            const actorKey = String(actorId || cleanName || '').trim();
            const entries = await store.appendActorDiary({
              cardId,
              chatKey: ctx.chatKey || 'default',
              branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
              actorKey,
              entry: diaryEntry,
            });
            return okResp(requestId, { ...diaryEntry, entries });
          }
          return okResp(requestId, {
            mode: 'thought',
            source: 'sub_model',
            modelId: subRes.modelId || '',
            thought: clean(parsed?.thought || subRes.text).slice(0, 140),
            vibe: clean(parsed?.vibe || '').slice(0, 60),
            intention: clean(parsed?.intention || '').slice(0, 80),
          });
        }

        // 平滑降级：未配文房副手或请求失败时，走高质量本地 0 耗侧写（含神态微澜与私密手记）
        const safeStatus = scrubLuanhongLeak(String(currentStatus || '').trim(), vis);
        const safeRel = scrubLuanhongLeak(String(relationLabel || '').trim(), vis);
        const idx = Math.abs(Number(variant) || 0);
        if (mode === 'diary') {
          const safePlace = scrubLuanhongLeak(String(ctx?.placeName || '金河县').trim(), vis);
          const safeTime = scrubLuanhongLeak(String(ctx?.timeText || '深夜两点').trim(), vis);
          const safeIdentity = scrubLuanhongLeak(String(identity || '').trim(), vis);
          const recentClip = excerpt ? excerpt.replace(/\s+/g, ' ').slice(-95) : '';
          const recentMention = recentClip
            ? `脑子里还反复倒带刚才那一幕——“${recentClip}”——明明当时嘴上硬撑着装作没当回事，现在一个人关了灯，耳朵尖却热得像要烧起来。`
            : `明明人已经回了屋、把门反锁上了，脑子里却还停在刚才和你对上视线的那一秒，连心跳都慢不下来。`;
          const diaries =
            effectiveEra === 'wasteland'
              ? [
                  `【${safeTime} · ${safePlace} · 加密私录】\n\n值完夜班把铁门闩好，头顶那盏接触不良的灯还在滋滋发响。在这座随时会断电断水的锈镇里，我本来以为自己早就把软肋磨成了铁皮，可今天偏偏又被你弄得心神不宁。\n\n${recentMention}我是${safeIdentity || '镇里摸爬滚打出来的人'}，按理说最该算清楚每一笔利害，跟谁都留三分余地。可面对${safeRel ? `如今这份说不清道不明的「${safeRel}」` : '你那双让人看不透的眼睛'}，我居然在走神的时候偷偷想——要是真有哪天防线塌了，靠在你怀里喘口气是不是也没那么丢人。\n\n不行，明早天亮前必须把这股没出息的躁动压下去。可手指碰在锁骨上时，刚才残留的体温好像还没散干净……真烦，这页写完得藏进铁盒最底层，死也不能被你翻到。`,
                ]
              : effectiveEra === 'modern' || effectiveEra === 'carnation'
                ? [
                    `凌晨两点半，灯全关了，只剩手机屏幕微弱的光照在被子上。把备忘录上了密码锁，才敢跟自己说句大实话：今天我真是彻底丢人了。\n\n${recentMention}在外头当${safeIdentity || '大伙眼里的熟面孔'}久了，什么油腻搭讪、什么画大饼的男人没见过？平时嘴上都能拿话把人怼回去，偏偏碰上你，那些练熟了的防备跟纸糊的一样一戳就破。${safeStatus ? `当时我明明还在「${safeStatus}」，` : ''}可你一凑近说话，我整条背脊都麻了半边，连腿根都悄悄发软，生怕你再多看两秒就发现我耳朵红透了。\n\n我知道现在咱们不过是${safeRel ? `「${safeRel}」` : '刚搭上线'}，可躲在被窝里反复翻着聊天记录的时候，心里那些见不得光的念头根本按不住——要不是怕显得自己太便宜、太好哄，我刚才真想直接扯住你的袖子别让你走。越想越觉得自己没出息，可闭上眼，脑子里全是你刚才低头看我时那股压迫感……明晚要是再撞见你，我可得先稳住呼吸，绝不能再一眼就被你看穿底细。`,
                    `把房门反锁、卸完妆擦着头发坐在床边，忽然觉得这间屋子安静得让人发慌。平时在姐妹和熟客面前装得大大咧咧，其实心里的委屈和那点说不出口的渴念，从来没敢跟任何人讲过。\n\n${recentMention}你大概根本不知道，你随口递过来的一点照应和那道带着侵略性的目光，在我心里掀了多大的浪。${safeStatus ? `哪怕眼下还顶着「${safeStatus}」的壳子，` : ''}我却偷偷照着镜子看了半天自己的锁骨和腰线，心里泛起一阵又羞耻又滚烫的念头：要是今晚屋里多了一个你，要是你真的不管不顾把我按在床边，我恐怕连推开你的力气都装不出来。\n\n真是疯了，才认识多久就把心防卸成这样。删掉重打了好几行，最后还是没舍得全清干净——就当留给深夜的自己一个秘密吧。下次再见面，嘴上还得装得硬气点，可心里早就偷偷把最软的那块留给你了。`,
                  ]
                : [
                    `更深露重，吹熄了案头半截残烛，独坐帐中解开外衫盘扣时，指尖掠过锁骨竟还觉得滚烫。外人皆道我持重守礼、进退有度，却无人知晓这层端庄皮囊之下，此刻正烧着怎样见不得光的暗火。\n\n${recentMention}白日里在人前与你周旋，尚能拿话锋与体面撑住架子；可一旦四下无人，你方才逼近半步时拂过耳畔的气息、落在衣襟与手腕上的灼热目光，便一遍遍在脑海里回放，叫人胸口发紧、腿心发软，连帕子都在掌心里揉得潮湿发皱。\n\n明知眼下不过是${safeRel ? `「${safeRel}」` : '初涉纠葛'}，本该早早收心自持，偏偏提笔落墨时心口止不住地发酸发痒——若哪夜你真敢越过这重帘幕来敲我的门，我嘴上纵然百般斥责，身子怕是早就先一步顺着你的力道软下去了。此纸阅罢当锁入妆奁暗格，万不可落入旁人眼底。`,
                  ];
          const titles = [
            `${cleanName} · 熄灯后的锁扣日记`,
            `${cleanName} · 深夜绝密备忘录`,
          ];
          const diaryEntry = {
            id: `diary_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            mode: 'diary',
            diaryMode: isUnleashedDiary ? 'unleashed' : 'realistic',
            source: 'local',
            degradedReason: subRes?.reason || 'UNCONFIGURED',
            title: isUnleashedDiary ? `${cleanName} · 深夜彻底放飞私录` : titles[idx % titles.length],
            dateLabel: `${safeTime} · ${safePlace}`,
            diary: diaries[idx % diaries.length],
            vibe: '合上日记本时指尖微微发烫，字迹末尾洇开一点浅痕',
            imageUrl: '',
            createdAt: Date.now(),
          };
          const actorKey = String(actorId || cleanName || '').trim();
          const entries = await store.appendActorDiary({
            cardId,
            chatKey: ctx.chatKey || 'default',
            branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
            actorKey,
            entry: diaryEntry,
          });
          return okResp(requestId, { ...diaryEntry, entries });
        }

        const localThoughts =
          effectiveEra === 'wasteland'
            ? [
                {
                  thought: `表面冷静盯着读数，视线却总不自觉落在你的眉眼与手腕上——在这废土里，竟有人让我既想设防，又想靠得更近一点。`,
                  vibe: '呼吸刻意放轻，指节在枪套/案边轻轻敲了两下，耳廓微热',
                  intention: '借着核对物资的由头，再试探你对我的真实偏心',
                },
                {
                  thought: `明明告诉自己只谈利益，可你一靠近，后颈还是微微发紧……真要命，再这样下去，底牌迟早要被你看穿。`,
                  vibe: '眼神短暂掠过你的唇角又迅速移开，喉间微动',
                  intention: '先压下心头躁动，看你接下来会不会主动迈出一步',
                },
              ]
            : effectiveEra === 'modern' || effectiveEra === 'carnation'
              ? [
                  {
                    thought: `嘴上云淡风轻地接话，心里其实早因为你刚才那句挑逗乱了拍子——要是现在被你看出耳根泛红，可就太丢面子了。`,
                    vibe: '指尖无意识绕着发梢/杯沿轻转，眼尾带了点藏不住的湿润微光',
                    intention: '装作不经意把距离拉近半寸，看你敢不敢接招',
                  },
                  {
                    thought: `表面上还维持着「${safeRel || '分寸'}」，其实你一凑近，身上那股气息就让人有点走神……真想看看你失控时的样子。`,
                    vibe: '轻咬了下唇角，呼吸微微发浅，目光在灯光下泛着一点暗火',
                    intention: '留个暧昧的话茬，等你顺着话头自己靠近',
                  },
                ]
              : [
                  {
                    thought: `面上还端着大家闺秀的清冷体面，衣襟底下的心口却早撞得生疼——你那视线肆无忌惮地从唇角滑到锁骨，叫人颈侧发烫、指尖发软，偏偏越想装镇定越忍不住想让你再逼近半寸。`,
                    vibe: '眼尾泛起一抹勾人薄红，锁骨随急促呼吸微微起伏，袖中指尖悄悄攥紧了湿润帕子',
                    intention: '故意俯身凑近递茶/摊契，让暗香拂过你鼻尖，看你定力能撑几息',
                  },
                  {
                    thought: `外人皆道我冰冷难攀，唯有自己知晓方才你指节擦过手背那一刻，整条腰背都窜起一股酥麻滚烫——若真有胆色，不妨趁四下无人，把刚才没说完的话凑到我耳边再讲一遍？`,
                    vibe: '唇珠微微润湿，白玉簪轻颤，耳根连着颈侧染开一抹藏不住的绯色潮热',
                    intention: '借商议私事支开旁人，留一线暗影试探你敢不敢主动伸手',
                  },
                ];
        const picked = localThoughts[idx % localThoughts.length];
        return okResp(requestId, {
          mode: 'thought',
          source: 'local',
          degradedReason: subRes?.reason || 'UNCONFIGURED',
          ...picked,
        });
      },
    async listActorDiaries({ actorId = '', actorName = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const entries = await store.listActorDiaries({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
        });
        return okResp(requestId, { actorKey, entries });
      },
    async attachDiaryImage({ actorId = '', actorName = '', diaryId = '', imageUrl = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey || !diaryId) return errResp(requestId, 'BAD_PARAMS', '缺少日记编号');
        const res = await store.updateActorDiaryImage({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
          diaryId,
          imageUrl,
        });
        return okResp(requestId, res);
      },
    async deleteActorDiary({ actorId = '', actorName = '', diaryId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey || !diaryId) return errResp(requestId, 'BAD_PARAMS', '缺少日记编号');
        const res = await store.deleteActorDiary({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
          diaryId,
        });
        return okResp(requestId, res);
      },
    async generateMomentCg(
        { actorKey = '', actorName = '', scenePrompt = '', theme = 'allure', aspect = 'portrait', allowNsfwTheme = false } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = ctx.cardId || 'global';
        return api.characterStudio.generatePortrait(
          {
            cardId: cid,
            actorKey: actorKey || `actor:${actorName}`,
            name: actorName,
            preset: aspect === 'landscape' ? 'default' : 'halfbody',
            theme,
            aspect,
            allowNsfwTheme: Boolean(allowNsfwTheme),
            extraPrompt: String(scenePrompt || '').slice(0, 360),
          },
          { requestId },
        );
      },
    async listActorDossiers({ actorId = '', actorName = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const history = await store.listActorDossiers({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
        });
        return okResp(requestId, { actorKey, history });
      },
    async deleteActorDossier({ actorId = '', actorName = '', index = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const res = await store.deleteActorDossier({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
          index,
        });
        return okResp(requestId, res);
      },
    async investigateActor(
        {
          actorName = '',
          actorId = '',
          actorProfile = {},
          era = null,
          spiceLevel = 'full',
          direction = 'grounded',
          continueFromIndex = null,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const effectiveEra = era || ctx.meta?.era || 'ancient';

        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanName = scrubLuanhongLeak(String(actorName || actorId || '').trim(), vis);
        const actorKey = String(actorId || cleanName || '').trim();
        if (!cleanName || (!vis.visible && /乱红|luanhong/i.test(`${actorName} ${actorId}`))) {
          return errResp(requestId, 'ACTOR_SEALED', '当前人物暂不可细察');
        }

        const existingHistory = await store.listActorDossiers({ cardId, chatKey, branchKey, actorKey });
        const baseline =
          continueFromIndex !== null &&
          continueFromIndex !== undefined &&
          Number.isInteger(continueFromIndex) &&
          existingHistory[continueFromIndex]
            ? existingHistory[continueFromIndex]
            : null;

        const settings = await store.getSettings();
        if (!scopeGuard.isCurrent(getSessionContext())) return errResp(requestId,'STALE','会话已切换');
        const lim = inputLimits(settings.promptBudgetCenter);
        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-(lim.dossierFloors)) : [];
        const recentExcerpt = scrubLuanhongLeak(rawMsgs.map(visibleExcerpt).filter(Boolean).join('\n').slice(-(lim.dossierText)),vis);
        // 1) 从当前角色卡自带世界书抽取与该人物相关的档案与背景（发散模式同时纳入人物 NSFW/私密世界书设定）
        const isCreativeSpicy = direction === 'creative_spicy';
        const worldbookExcerpt = api.characterStudio._readWorldbookCharacterSnippet(cleanName, {
          includeNsfw: isCreativeSpicy,
          vis,
          maxChars: (isCreativeSpicy ? lim.creativeBook : lim.dossierBook)||Infinity, fullEntries:true,
        });

        // 2) 汇总本局记忆：会话记忆 + 结构化记忆表 v2 + 太史令起居注/卷宗 + 约定锦囊 + 暗室私访记录（严格隔离当前聊与分支）
        const [memory, vaultRaw, chronicles, commitments, privateTurns] = await Promise.all([
          sessionMemory.collect(ctx),
          store.getMemoryVault({ cardId, chatKey, branchKey }).catch(() => null),
          store.listChronicles({ cardId, chatKey, branchAnchor: branchKey, includeVoided: false }).catch(() => []),
          store.listCommitments({ cardId, chatKey, branchKey }).catch(() => []),
          store.listPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey }).catch(() => []),
        ]);
        if (!scopeGuard.isCurrent(getSessionContext()) || (memory.same && !memory.same())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，请重新打开细察。');
        }

        const related = memory.items.filter((x) => x.fact.includes(cleanName)).slice(0, 6);
        const memoryLines = [];
        const vaultActorCtx = buildActorVaultContext(vaultRaw, cleanName, {
          cardId,
          maxChars: 380,
          campusStage: ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
          liveMessages: Array.isArray(ctx.messages) ? ctx.messages : null,
        });
        if (vaultActorCtx) {
          memoryLines.push(`· [结构化记忆] ${vaultActorCtx}`);
        }
        for (const item of related.filter((x) => !x.localOnly)) {
          memoryLines.push(`· [本局经历] ${item.fact}`);
        }
        const matchedChronicles = (Array.isArray(chronicles) ? chronicles : [])
          .filter((ch) => {
            const hay = `${ch.title || ''} ${ch.summary || ''} ${ch.body || ''} ${(ch.actors || []).join(' ')} ${(ch.tags || []).join(' ')}`;
            return hay.includes(cleanName);
          })
          .slice(-6);
        for (const ch of matchedChronicles) {
          const text = scrubLuanhongLeak(String(ch.summary || ch.body || ch.title || '').replace(/\s+/g, ' ').trim(), vis);
          if (text) memoryLines.push(`· [太史令记忆] ${text.slice(0, 160)}`);
        }
        const matchedCommitments = (Array.isArray(commitments) ? commitments : [])
          .filter((cm) => `${cm.actorName || ''} ${cm.title || ''} ${cm.summary || ''}`.includes(cleanName))
          .slice(-4);
        for (const cm of matchedCommitments) {
          const text = scrubLuanhongLeak(String(cm.summary || cm.title || '').trim(), vis);
          if (text) memoryLines.push(`· [约定/${cm.status || '进行中'}] ${text.slice(0, 120)}`);
        }
        const recentPrivate = (Array.isArray(privateTurns) ? privateTurns : []).slice(-3);
        for (const pt of recentPrivate) {
          const u = scrubLuanhongLeak(String(pt.userText || '').trim().slice(0, 60), vis);
          const a = scrubLuanhongLeak(String(pt.replyText || '').trim().slice(0, 120), vis);
          if (u || a) memoryLines.push(`· [暗室私访] ${u ? `问：${u} ` : ''}${a ? `答：${a}` : ''}`);
        }
        const memoryExcerpt = memoryLines.join('\n').slice(0,lim.dossierMemory||Infinity);

        const {
          buildDossierPrompt,
          buildLocalRichDossier,
          extractDossierDiff,
          mergeDossierDiff,
        } = await loadDomain('dossier_engine');
        const prompt = buildDossierPrompt({
          actorName: cleanName,
          actorProfile,
          era: effectiveEra,
          spiceLevel,
          direction,
          continueBaseline: baseline?.source === 'local' ? null : baseline,
          worldbookExcerpt,
          memoryExcerpt,
          recentExcerpt,
        });

        if (!scopeGuard.isCurrent(getSessionContext()) || (memory.same && !memory.same())) {
          return errResp(requestId, 'CHAT_CHANGED', '本局已变化，请重新打开细察。');
        }
        const scribeCfg = settings.scribeAssistants;
        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: baseline ? `接续细察 · ${cleanName}` : `细察密档 · ${cleanName}`,
          phase: 'requesting',
          chatKey,
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });

        const appliedDossier = applyFeaturePromptPreset(
          'dossier',
          { system: prompt.system, user: prompt.user },
          settings.promptBudgetCenter,
        );
        const dossierMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'dossier');
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'dossier',
            'chiefEditor',
            [
              { role: 'system', content: appliedDossier.system },
              { role: 'user', content: appliedDossier.user },
            ],
            scribeCfg,
            { timeoutMs: 28000, maxTokens: dossierMaxTokens, temperature: isCreativeSpicy ? 0.85 : 0.65, signal: abortCtrl?.signal || null },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'diaryClerk',
              [
                { role: 'system', content: appliedDossier.system },
                { role: 'user', content: appliedDossier.user },
              ],
              scribeCfg,
              { timeoutMs: 28000, maxTokens: dossierMaxTokens, temperature: isCreativeSpicy ? 0.85 : 0.65, signal: abortCtrl?.signal || null },
            );
          }
        } finally {
          act.end();
        }

        if (subRes?.reason === 'ABORTED') {
          return errResp(requestId, 'ABORTED', '已终止本次细察');
        }

        // 防切聊写串：生成完毕复核会话归属与纪元
        const liveAfter = getSessionContext();
        if (!scopeGuard.isCurrent(liveAfter) || (memory.same && !memory.same())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期细察结果');
        }

        let finalContent = '';
        let source = 'local';
        let mode = baseline ? 'continue' : 'full';
        let modelId = '';

        if (subRes?.ok && subRes.text) {
          const scrubbed = scrubLuanhongLeak(subRes.text, vis);
          if (baseline && baseline.source !== 'local') {
            const diff = extractDossierDiff(scrubbed);
            finalContent = diff
              ? mergeDossierDiff(baseline.content, diff.diff, diff.neu)
              : scrubbed;
          } else {
            finalContent = scrubbed;
          }
          if (/【(?:综合品级|品级)】[^\n]*冰肌暗涌/.test(finalContent)) {
            const title = [cleanName,actorProfile.identity,actorProfile.emotion || actorProfile.relationLabel]
              .filter(Boolean).join(' · ').replace(/[【】<>\n]/g,' ').slice(0,48);
            finalContent = finalContent.replace(/【(?:综合品级|品级)】[^\n]*/g, ()=>'【综合品级】'+title);
          }
          source = 'sub_model';
          modelId = subRes.modelId || '';
        } else {
          // 逐次按当前人物资料重建，旧卷不动，副手旧文不冒充本轮新发现。
          finalContent = buildLocalRichDossier({actorName:cleanName,actorProfile,related,era:effectiveEra,spiceLevel});
        }

        const timeLabel =
          [ctx.statData?.scene?.日期, ctx.statData?.scene?.时段].filter(Boolean).join(' · ') ||
          ctx.placeName ||
          new Date().toLocaleString('zh-CN');

        const entry = {
          id: `dos_${Date.now()}`,
          actorName: cleanName,
          era: effectiveEra,
          spiceLevel,
          mode,
          source,
          modelId,
          timestamp: timeLabel,
          localFacts: source === 'local',
          content: scrubLuanhongLeak(finalContent, vis),
        };

        const history = await store.appendActorDossier({
          cardId,
          chatKey,
          branchKey,
          actorKey,
          entry,
        });

        return okResp(requestId, { entry, history });
      },
    async listPrivateVisits({ actorId = '', actorName = '', partnerId = '', partnerName = '', theaterId = '', era = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const baseActorKey = String(actorId || actorName || '').trim();
        if (!baseActorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const partnerKey = String(partnerId || partnerName || '').trim();
        const effectiveEra = era || ctx.meta?.era || 'ancient';
        const { buildPrivateVisitSessionKey, readPrivateVisitHistory } = await loadDomain('private_visit_engine');
        const sessionKey = buildPrivateVisitSessionKey({ actorKey: baseActorKey, partnerKey, theaterId, era: effectiveEra });
        const turns = await store.listPrivateVisitTurns({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey: sessionKey,
        });
        return okResp(requestId, { actorKey: sessionKey, turns: readPrivateVisitHistory(turns, actorName, partnerName) });
      },
    async clearPrivateVisit({ actorId = '', actorName = '', partnerId = '', partnerName = '', theaterId = '', era = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const baseActorKey = String(actorId || actorName || '').trim();
        if (!baseActorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const partnerKey = String(partnerId || partnerName || '').trim();
        const effectiveEra = era || ctx.meta?.era || 'ancient';
        const { buildPrivateVisitSessionKey } = await loadDomain('private_visit_engine');
        const sessionKey = buildPrivateVisitSessionKey({ actorKey: baseActorKey, partnerKey, theaterId, era: effectiveEra });
        await store.clearPrivateVisitTurns({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey: sessionKey,
        });
        return okResp(requestId, { cleared: true, actorKey: sessionKey, turns: [] });
      },
    async privateVisit(
        {
          actorName = '',
          actorId = '',
          actorProfile = {},
          partnerName = '',
          partnerId = '',
          partnerProfile = {},
          era = null,
          spiceLevel = 'intimate',
          theaterId = '',
          customScene = '',
          userLine = '',
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const effectiveEra = era || ctx.meta?.era || 'ancient';

        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanName = scrubLuanhongLeak(String(actorName || actorId || '').trim(), vis);
        const baseActorKey = String(actorId || cleanName || '').trim();
        if (!cleanName || (!vis.visible && /乱红|luanhong/i.test(`${actorName} ${actorId}`))) {
          return errResp(requestId, 'ACTOR_SEALED', '当前人物暂不可私访');
        }
        const rawPartnerName = String(partnerName || partnerId || '').trim();
        if (rawPartnerName && !vis.visible && /乱红|luanhong/i.test(`${partnerName} ${partnerId}`)) {
          return errResp(requestId, 'ACTOR_SEALED', '当前搭档人物暂不可私访');
        }
        const cleanPartnerName = rawPartnerName ? scrubLuanhongLeak(rawPartnerName, vis) : '';
        const partnerKey = cleanPartnerName && cleanPartnerName !== cleanName ? String(partnerId || cleanPartnerName).trim() : '';
        const isDuo = Boolean(partnerKey);
        const {
          buildLocalPrivateVisitTurns,
          buildPrivateVisitPrompt,
          buildPrivateVisitSessionKey,
          filterPrivateVisitReply,
          parsePrivateVisitTurns,
          readPrivateVisitHistory,
        } = await loadDomain('private_visit_engine');
        const sessionKey = buildPrivateVisitSessionKey({ actorKey: baseActorKey, partnerKey, theaterId, era: effectiveEra });

        const prevTurns = readPrivateVisitHistory(
          await store.listPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey: sessionKey }),
          cleanName,
          isDuo ? cleanPartnerName : '',
        );
        const cleanUserLine = scrubLuanhongLeak(String(userLine || '').trim(), vis);
        const settings = await store.getSettings();
        if (!scopeGuard.isCurrent(getSessionContext())) return errResp(requestId,'STALE','会话已切换');
        const lim = inputLimits(settings.promptBudgetCenter);
        const cleanCustomScene = scrubLuanhongLeak(String(customScene || '').trim().slice(0,lim.visitScene||Infinity),vis);
        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-(lim.visitFloors)) : [];
        const recentExcerpt = scrubLuanhongLeak(rawMsgs.map(visibleExcerpt).filter(Boolean).join('\n').slice(-(lim.visitText)),vis);
        const extractActorContext = async (targetName, maxWb, maxMem) => {
          let wb = '';
          let mem = '';
          try {
            const stCtx = getSTContext();
            const charObj = Array.isArray(stCtx?.characters) && stCtx.characterId != null
              ? stCtx.characters[stCtx.characterId]
              : null;
            const book = charObj?.data?.character_book || charObj?.character_book;
            const entries = Array.isArray(book?.entries)
              ? book.entries
              : book?.entries && typeof book.entries === 'object'
                ? Object.values(book.entries)
                : [];
            const hit = entries.find((ent) => {
              if (!ent || ent.enabled === false) return false;
              const title = String(ent.comment || ent.name || '');
              if (/^\[InitVar\]|\[mvu_update\]|变量/i.test(title)) return false;
              return title.includes(targetName);
            });
            if (hit?.content) {
              wb = scrubLuanhongLeak(
                String(hit.content).replace(/<%[\s\S]*?%>/g, ' ').replace(/\s+/g, ' ').trim(),
                vis,
              ).slice(0, maxWb);
            }
          } catch {
            wb = '';
          }
          try {
            const [vaultRaw, chronicles] = await Promise.all([
              store.getMemoryVault({ cardId, chatKey, branchKey }).catch(() => null),
              store.listChronicles({ cardId, chatKey, branchAnchor: branchKey, includeVoided: false }),
            ]);
            const vaultCtx = buildActorVaultContext(vaultRaw, targetName, {
              cardId,
              maxChars: Math.floor(maxMem * 0.65),
              campusStage: ctx.campusStage ?? 0,
              luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
              liveMessages: Array.isArray(ctx.messages) ? ctx.messages : null,
            });
            const chronCtx = (Array.isArray(chronicles) ? chronicles : [])
              .filter((ch) => `${ch.title || ''} ${ch.truthText || ch.summary || ''} ${(ch.anchors || ch.actors || []).join(' ')}`.includes(targetName))
              .slice(-3)
              .map((ch) => scrubLuanhongLeak(String(ch.truthText || ch.summary || ch.title || '').replace(/\s+/g, ' ').trim(), vis))
              .filter(Boolean)
              .join('\n');
            mem = [vaultCtx, chronCtx].filter(Boolean).join('\n').slice(0, maxMem);
          } catch {
            mem = '';
          }
          return { wb, mem };
        };

        const primaryCtx = await extractActorContext(cleanName, isDuo ? 300 : 420, isDuo ? 240 : 360);
        const partnerCtx = isDuo ? await extractActorContext(cleanPartnerName, 300, 240) : { wb: '', mem: '' };

        const prompt = buildPrivateVisitPrompt({
          actorName: cleanName,
          actorProfile,
          partnerName: isDuo ? cleanPartnerName : '',
          partnerProfile: isDuo ? partnerProfile : {},
          era: effectiveEra,
          spiceLevel,
          theaterId,
          customScene: cleanCustomScene,
          worldbookExcerpt: primaryCtx.wb,
          partnerWorldbookExcerpt: partnerCtx.wb,
          memoryExcerpt: primaryCtx.mem,
          partnerMemoryExcerpt: partnerCtx.mem,
          historyTurns: prevTurns,
          userLine: cleanUserLine,
          recentExcerpt,
        });

        const scribeCfg = settings.scribeAssistants;
        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: isDuo ? `双人小剧场 · ${cleanName}×${cleanPartnerName}` : `小剧场 · ${cleanName}`,
          phase: 'requesting',
          chatKey,
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });

        const visitRegenKey = requestId || `pv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const appliedVisit = applyFeaturePromptPreset(
          'privateVisit',
          { system: prompt.system, user: prompt.user },
          settings.promptBudgetCenter,
        );
        const tokenBudget = resolveFeatureMaxTokens(
          settings.promptBudgetCenter,
          isDuo ? 'privateVisitDuo' : 'privateVisit',
        );
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'privateVisit',
            'diaryClerk',
            [
              { role: 'system', content: appliedVisit.system },
              { role: 'user', content: appliedVisit.user },
            ],
            scribeCfg,
            { timeoutMs: 18000, maxTokens: tokenBudget, temperature: 0.78, signal: abortCtrl?.signal || null, regenerateKey: visitRegenKey, priority: 'manual' },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'chiefEditor',
              [
                { role: 'system', content: appliedVisit.system },
                { role: 'user', content: appliedVisit.user },
              ],
              scribeCfg,
              { timeoutMs: 18000, maxTokens: tokenBudget, temperature: 0.78, signal: abortCtrl?.signal || null, regenerateKey: visitRegenKey, priority: 'manual' },
            );
          }
        } finally {
          act.end();
        }

        if (subRes?.reason === 'ABORTED') {
          return errResp(requestId, 'ABORTED', '已终止本次私访');
        }

        const liveAfter = getSessionContext();
        if (!scopeGuard.isCurrent(liveAfter)) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期私访回应');
        }

        let replyTurns = [];
        let source = 'local';
        if (subRes?.ok && subRes.text) {
          const parsed = parsePrivateVisitTurns(scrubLuanhongLeak(subRes.text, vis), cleanName, isDuo ? cleanPartnerName : '');
          replyTurns = filterPrivateVisitReply(parsed, cleanUserLine, prevTurns);
          if (!replyTurns.some((t) => t.kind === 'speech' || t.kind === 'whisper')) {
            return errResp(requestId, 'INVALID_VISIT_REPLY', '这次回应不完整或重复，未记入私访。可以再试一次。');
          }
          source = 'sub_model';
        }
        if (replyTurns.length === 0) {
          replyTurns = buildLocalPrivateVisitTurns({
            actorName: cleanName,
            partnerName: isDuo ? cleanPartnerName : '',
            era: effectiveEra,
            spiceLevel,
            userLine: cleanUserLine,
            roundIndex: Math.floor(prevTurns.length / 3),
          });
        }

        const batch = [
          ...(cleanUserLine ? [{ kind: 'user', speaker: '你', text: cleanUserLine }] : []),
          ...replyTurns.map((t) => ({ ...t, text: scrubLuanhongLeak(t.text, vis) })),
        ];
        const allTurns = await store.appendPrivateVisitTurns({
          cardId,
          chatKey,
          branchKey,
          actorKey: sessionKey,
          turns: batch,
        });

        return okResp(requestId, {
          source,
          mainlineIsolated: true,
          sessionKey,
          turns: readPrivateVisitHistory(allTurns, cleanName, isDuo ? cleanPartnerName : ''),
        });
      }
  };
}
