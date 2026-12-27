import {exchange,repliesFor} from './county_comments.js';
/**
 * 金河宇宙 OS 7.5 · 原汁原味深度互动「微博」与「百度贴吧 · 金河县吧」（纯 DOM，零 innerHTML）
 *
 * 深度特性：
 * 1. 全部按局按分支持久化在 core/phone_social_store.js，推进楼层绝不蒸发；
 * 2. 真实中国县城夜间烟火气 + 擦边颜值自拍（直连 3,271 张 R2 图库，自动跳过已标废图与 6.1 屏蔽角色）；
 * 3. 微博：四标签 + 点热搜进真实「话题广场」+ 自己发微博 + 详情页评论对线/AI翻牌 + 博主主页私信 + 微博公关（撤热搜/匿名爆料）；
 * 4. 贴吧：吧内签到等级成长 + 5 分区 + 自己发帖与「悬赏打听内幕」+ 只看楼主 + 真盖楼与楼中楼 + 一键收线报入戏。
 */

import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { resolveCountySceneBackdrop } from '../core/county_scene_pool.js';
import {
  computeTiebaLevel,
  loadPhoneSocialState,
  pushPhoneNotification,
  updatePhoneSocialState,
} from '../core/phone_social_store.js';
import { openImageLightbox } from './image_lightbox.js';
import { generatePhoneAppImage, getPhoneImageGenConfig } from '../core/phone_image_gen.js';
import { DEFAULT_APP_TEXT_PROMPTS, PHONE_STYLE_PRESETS } from '../core/phone_persona_pool.js';
import { openForwardToWechatSheet } from './phone_forward.js';
import { openChoiceSheet, openConfirmSheet, openInputSheet } from './phone_sheet.js';

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

export function createWeiboTiebaController({
  api,
  getScopeKey,
  alive,
  visibleCast,
  getCandidateGirls,
  pickGirlR2Photos,
  pickAnyR2Photos,
  getParsedPlatformFeed,
  onToast,
  onFillInput,
  onOpenWechatThread,
  getDoc,
}) {
  // 微博局部视图导航态
  let weiboTab = 'hot'; // 'hot' | 'feed' | 'ecchi' | 'pr'
  let weiboTopic = ''; // 非空时进入该热搜词条广场页
  let weiboDetailPostId = ''; // 非空时进入单条微博评论详情页
  let weiboProfileAuthor = ''; // 非空时进入博主主页
  let weiboBusy = false;

  // 贴吧局部视图导航态
  let tiebaCategory = '全部';
  let tiebaActiveThreadId = '';
  let tiebaOnlyOp = false;
  let tiebaBusy = false;
  const genBusyIds = new Set();

  async function runGenPhoto({ scopeKey, itemId, appLabel, actorName, caption, placeName, onApply, rerender }) {
    if (genBusyIds.has(itemId)) return;
    genBusyIds.add(itemId);
    rerender();
    try {
      const res = await generatePhoneAppImage({ api, scopeKey, appLabel, actorName, caption, placeName });
      if (!alive()) return;
      if (!res.ok) {
        onToast(res.error?.message || '生图失败', 'warning');
        return;
      }
      onApply(res.data.url);
      onToast(`已为「${actorName || appLabel}」现画配图并保存`, 'info');
    } finally {
      genBusyIds.delete(itemId);
      rerender();
    }
  }

  function ensureWeiboSeed(model, scopeKey) {
    const st = loadPhoneSocialState(scopeKey);
    if (st.weibo.hotList.length > 0 && st.weibo.posts.length > 0) return st;

    const place = model?.statusBar?.placeName || '解放路夜市';
    const girls = getCandidateGirls(model);
    const g0 = girls[0]?.name || '林雅琪';
    const g1 = girls[1]?.name || g0;
    const g2 = girls[2]?.name || g1;
    const ecchiOn = st.prefs?.ecchiFeed !== false;

    const p0 = pickGirlR2Photos(g0, { preferTier: ecchiOn ? 'ecchi' : 'sfw', count: 2 });
    const p1 = pickGirlR2Photos(g1, { preferTier: ecchiOn ? 'cosplay' : 'sfw', count: 2 });
    const p2 = pickGirlR2Photos(g2, { preferTier: ecchiOn ? 'ecchi' : 'sfw', count: 1 });

    const seedHot = [
      { rank: 1, title: `${place}深夜偶遇黑丝长腿神颜`, heat: '192.6万', badge: '爆' },
      { rank: 2, title: '金河县皇冠二楼包厢晚班新穿搭出圈', heat: '148.3万', badge: '热' },
      { rank: 3, title: '夜巴黎卡座神秘大佬豪点神龙套', heat: '112.9万', badge: '沸' },
      { rank: 4, title: '今夜滨河路临检点位与绕行提示', heat: '86.4万', badge: '新' },
      { rank: 5, title: '金水湾半山私汤深夜温泉照流出', heat: '61.2万', badge: '热' },
      { rank: 6, title: '金街深夜穿搭测评：吊带丝袜怎么搭最撩', heat: '43.8万', badge: '' },
    ];

    const seedPosts = [
      {
        id: 'wb_seed_1',
        author: g0,
        verified: '金河颜值穿搭博主',
        avatar: resolveCountyBuiltinPortrait(g0),
        device: 'iPhone 16 Pro',
        timeLabel: '8分钟前 · 江岚',
        topic: `${place}深夜偶遇黑丝长腿神颜`,
        tier: ecchiOn ? 'ecchi' : 'sfw',
        content: ecchiOn
          ? `#${place}深夜偶遇黑丝长腿神颜# 刚换好今晚这套黑丝吊带准备出门，${place}这会儿风有点凉，有没有开好车的大哥顺路接一下嘛？私信门槛懂的都懂～`
          : `#${place}深夜偶遇黑丝长腿神颜# 刚在${place}附近忙完，今晚吹吹夜风挺舒服，有人一起吃顿夜宵吗？`,
        photos: p0.length > 0 ? p0 : [resolveCountyBuiltinPortrait(g0)].filter(Boolean),
        reposts: 38,
        comments: 64,
        likes: 412,
        replies: [
          { user: '滨河夜行侠', text: '这腿配这套黑丝在金河属实降维打击了，坐标发一下！' },
          { user: '解放路老陈', text: '刚才好像在台球厅门口瞄见真人了，比照片还勾人' },
        ],
      },
      {
        id: 'wb_seed_2',
        author: g1,
        verified: '深夜私房氛围感博主',
        avatar: resolveCountyBuiltinPortrait(g1),
        device: 'iPhone 15 Pro Max',
        timeLabel: '19分钟前 · 江岚',
        topic: '金河县皇冠二楼包厢晚班新穿搭出圈',
        tier: ecchiOn ? 'cosplay' : 'sfw',
        content: ecchiOn
          ? '#金河县皇冠二楼包厢晚班新穿搭出圈# 试了套新到的紧身战服，领口好像买小了一码……算了，反正是晚班老熟客包厢，谁懂这种半遮半露的感觉？'
          : '#金河县皇冠二楼包厢晚班新穿搭出圈# 今晚新换了套穿搭试拍两张，大家觉得怎么样？',
        photos: p1.length > 0 ? p1 : [resolveCountyBuiltinPortrait(g1)].filter(Boolean),
        reposts: 27,
        comments: 53,
        likes: 329,
        replies: [
          { user: '皇冠二楼VIP', text: '别换了就穿这身！今晚包厢我全包了' },
        ],
      },
      {
        id: 'wb_seed_3',
        author: '金河县同城爆料君',
        verified: '金河本地吃瓜大V',
        avatar: '',
        device: '微博轻享版',
        timeLabel: '31分钟前 · 江岚',
        topic: '夜巴黎卡座神秘大佬豪点神龙套',
        tier: 'sfw',
        content: `#夜巴黎卡座神秘大佬豪点神龙套# 据前线网友投稿，今晚${place}和夜巴黎那边气氛彻底炸了，听说连${g2}都在打听是谁刚来金河出手这么阔绰。有知情老哥评论区细说！`,
        photos: [resolveCountySceneBackdrop({ placeName: place }), ...p2].filter(Boolean).slice(0, 2),
        reposts: 44,
        comments: 82,
        likes: 518,
        replies: [
          { user: '江岚小灵通', text: '听说人刚到县城没两天，出手比城西那帮拆迁户稳多了' },
        ],
      },
    ];

    return updatePhoneSocialState(scopeKey, (s) => {
      if (s.weibo.hotList.length === 0) s.weibo.hotList = seedHot;
      if (s.weibo.posts.length === 0) s.weibo.posts = seedPosts;
      return s;
    });
  }

  function ensureTiebaSeed(model, scopeKey) {
    const st = loadPhoneSocialState(scopeKey);
    if (st.tieba.threads.length > 0) return st;

    const place = model?.statusBar?.placeName || '解放路夜市';
    const girls = getCandidateGirls(model);
    const g0 = girls[0]?.name || '林雅琪';
    const g1 = girls[1]?.name || g0;

    const seedThreads = [
      {
        id: 'tb_seed_1',
        category: '实拍爆料',
        title: `【实拍打听】昨晚在${place}撞见个穿黑丝的极品小妹，老哥们认得是哪家店的吗？`,
        author: '金河老懂哥',
        level: 10,
        timeLabel: '16分钟前',
        repliesCount: 48,
        preview: `十点多路过${place}，霓虹灯下面站着个穿搭贼火辣的小妹，身材前凸后翘，有熟客指个路不？`,
        floors: [
          {
            floor: 1,
            author: '金河老懂哥',
            level: 10,
            ip: '江岚',
            isOp: true,
            text: `昨晚十点多路过${place}，看见个穿超短裙配黑丝的姑娘在门口抽果味电子烟，那腰臀比绝了。问下吧里各位老炮，她是哪家店的，晚上几点去能碰上？`,
            subReplies: [{ user: '解放路车神', text: '看你描述大概率是常去皇冠二楼和夜巴黎那圈的' }],
          },
          {
            floor: 2,
            author: '台球只打黑八',
            level: 8,
            ip: '江岚',
            isOp: false,
            text: `别瞎猜了，就是${g0}那一拨的。提醒楼主一句，她现在挑客得很，开电驴去的基本不搭理，最好直接点二楼磨砂包厢或者开辆像样的车过去。`,
            subReplies: [{ user: '金河老懂哥', text: '懂了老哥，谢指点！今晚就去探探路' }],
          },
          {
            floor: 3,
            author: '龙腾常驻VIP',
            level: 11,
            ip: '江岚',
            isOp: false,
            text: `顺带给吧友避个雷：今晚滨河那边听说有便衣蹲点，想找${g1}或者去龙腾暗灯包间加钟的，尽量晚十一点后再走后巷进。`,
            subReplies: [],
          },
        ],
      },
      {
        id: 'tb_seed_2',
        category: '探店避雷',
        title: '【2026金河夜场暗语红黑榜】皇冠二楼 / 龙腾暗灯 / 丝足会馆实测，懂的进',
        author: '滨河浪子',
        level: 12,
        timeLabel: '42分钟前',
        repliesCount: 93,
        preview: '汇总一下最近金河几个能上二三楼的隐秘场子，哪些只走正规哪些熟客能解锁隐藏服务，别再花冤枉钱。',
        floors: [
          {
            floor: 1,
            author: '滨河浪子',
            level: 12,
            ip: '江岚',
            isOp: true,
            text: '最近吧里好多新来的外地兄弟问金河晚上哪儿好玩，我直接说大实话：1. 皇冠二楼磨砂包房，熟客点助教陪杆能贴身教；2. 龙腾足疗晚班找老熟人上二楼暗灯单间；3. 夜巴黎最里侧卡座，消费够了氛围直接拉满。',
            subReplies: [{ user: '夜游神', text: '收藏了，老哥是真金河活地图' }],
          },
          {
            floor: 2,
            author: '丝袜鉴赏家',
            level: 9,
            ip: '江岚',
            isOp: false,
            text: '补充一条：青禾照相馆晚上关卷帘门后的私房约拍才叫绝，不过得先混熟才肯接单。',
            subReplies: [],
          },
        ],
      },
    ];

    return updatePhoneSocialState(scopeKey, (s) => {
      if (s.tieba.threads.length === 0) s.tieba.threads = seedThreads;
      return s;
    });
  }

  // ==================== 1. 深度「微博」App ====================
  function renderWeiboApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = ensureWeiboSeed(model, scopeKey);
    const ecchiOn = st.prefs?.ecchiFeed !== false;
    const filter = visibleCast();
    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-weibo', dataset: { nativeApp: 'weibo' } });

    if(model.centerPost){weiboProfileAuthor='';weiboTopic='';weiboDetailPostId=model.centerPost;weiboTab='feed';}
    const allPosts = (st.weibo.posts || []).filter((p) => !filter?.blocked(p) && !filter?.hit(p.author));
    const likedSet = new Set(st.weibo.likedIds || []);
    const followedSet = new Set(st.weibo.followed || []);

    async function refreshWeiboAi({ topicName = '' } = {}) {
      if (weiboBusy) return;
      if (typeof api?.phone?.generateSocialAppFeed !== 'function') {
        onToast('当前环境未接入 AI 动态生成接口', 'error');
        return;
      }
      weiboBusy = true;
      rerender();
      try {
        const cfg = getPhoneImageGenConfig(scopeKey);
        const styleObj = PHONE_STYLE_PRESETS.find((x) => x.id === cfg.stylePreset) || PHONE_STYLE_PRESETS[0];
        const customPrompt = [
          cfg.customTextPrompts?.global || DEFAULT_APP_TEXT_PROMPTS.global,
          cfg.customTextPrompts?.weibo || DEFAULT_APP_TEXT_PROMPTS.weibo,
        ].filter(Boolean).join('\n');
        const res = await api.phone.generateSocialAppFeed({
          appId: topicName ? 'weibo_topic' : 'weibo',
          topic: topicName,
          count: cfg.batchCount,
          stylePreset: styleObj.label,
          customPrompt,
          userAction: ecchiOn ? '偏真实县城夜生活与陌生擦边颜值穿搭风格' : '偏日常县城烟火气风格',
        });
        if (!alive()) return;
        if (!res?.ok) {
          onToast(res?.error?.message || 'AI 刷新微博失败', 'error');
          return;
        }
        const payload = res.data?.payload || {};
        updatePhoneSocialState(scopeKey, (s) => {
          if (!topicName && Array.isArray(payload.hotSearches) && payload.hotSearches.length > 0) {
            const removed = new Set(s.weibo.removedTopics || []);
            s.weibo.hotList = payload.hotSearches
              .map((it, i) => ({
                rank: Number(it.rank) || i + 1,
                title: String(it.title || '').trim(),
                heat: String(it.heat || `${Math.max(18, 175 - i * 22)}.${i}万`),
                badge: String(it.badge || '').trim().slice(0, 1),
              }))
              .filter((x) => x.title && !removed.has(x.title));
          }
          if (Array.isArray(payload.posts) && payload.posts.length > 0) {
            const mapped = payload.posts.map((p, idx) => {
              const author = String(p.author || '金河网友').trim();
              const tierHint = String(p.tierHint || (ecchiOn ? 'ecchi' : 'sfw'));
              const r2Pics = pickGirlR2Photos(author, { preferTier: ecchiOn ? tierHint : 'sfw', count: 2 });
              const av = resolveCountyBuiltinPortrait(author);
              return {
                id: `wb_ai_${Date.now()}_${idx}`,
                author,
                verified: String(p.verified || ''),
                avatar: av,
                device: String(p.device || 'iPhone 16 Pro'),
                timeLabel: `${String(p.timeLabel || '刚刚')} · 江岚`,
                topic: topicName || '',
                tier: tierHint,
                content: String(p.content || ''),
                photos: r2Pics.length > 0 ? r2Pics : (av ? [av] : (idx === 0 ? [resolveCountySceneBackdrop({ placeName: model?.statusBar?.placeName || '解放路夜市' })] : [])),
                reposts: Number(p.reposts) || 21,
                comments: Number(p.comments) || 48,
                likes: Number(p.likes) || 296,
                replies: Array.isArray(p.replies) ? p.replies : [],
                isAi: true,
              };
            });
            s.weibo.posts = [...mapped, ...(s.weibo.posts || [])].slice(0, 28);
          }
          return s;
        });
        if (getPhoneImageGenConfig(scopeKey).mode === 'auto_ai') {
          const latestPost = loadPhoneSocialState(scopeKey).weibo.posts?.[0];
          if (latestPost) {
            const g = await generatePhoneAppImage({
              api,
              scopeKey,
              appLabel: '微博配图',
              actorName: latestPost.isMine ? '' : latestPost.author,
              caption: latestPost.content,
              placeName: model?.statusBar?.placeName || '金河县',
            });
            if (alive() && g.ok) {
              updatePhoneSocialState(scopeKey, (s) => {
                const t = s.weibo.posts.find((x) => x.id === latestPost.id);
                if (t) t.photos = [g.data.url, ...(t.photos || [])].slice(0, 4);
                return s;
              });
            }
          }
        }
        onToast(topicName ? `已刷新「#${topicName}#」广场讨论` : '已按当前剧情刷新微博热搜与擦边信息流（已持久化保存）', 'info');
      } finally {
        weiboBusy = false;
        rerender();
      }
    }

    async function openComposeWeiboSheet(presetTopic = '') {
      const inp = await openInputSheet(wrap, {
        title: '发一条新微博',
        subtitle: presetTopic ? `自动带上话题 #${presetTopic}#` : '发布后可立刻呼唤 AI 网友与相关小妹来评论区围观',
        fields: [
          { key: 'topic', label: '话题标签（可选）', value: presetTopic, placeholder: '例如：金河夜生活 / 解放路夜市' },
          { key: 'content', label: '微博正文', placeholder: '写点什么炫耀、吃瓜或暗撩的话…', multiline: true, rows: 3 },
        ],
        confirmText: '发布微博',
      });
      if (!inp?.content || !alive()) return;
      const tagText = inp.topic ? `#${inp.topic.replace(/#/g, '')}# ` : '';
      const newPost = {
        id: `wb_me_${Date.now()}`,
        author: '我',
        verified: '金河新贵',
        avatar: '',
        device: '九号随身机 OS',
        timeLabel: '刚刚 · 江岚',
        topic: inp.topic.replace(/#/g, ''),
        tier: 'sfw',
        content: `${tagText}${inp.content}`,
        photos: [],
        reposts: 1,
        comments: 0,
        likes: 3,
        replies: [],
        isMine: true,
      };
      updatePhoneSocialState(scopeKey, (s) => {
        s.weibo.posts.unshift(newPost);
        return s;
      });
      await exchange(api,model,'app_weibo',newPost.id,'我',newPost.content,alive,onToast,newPost.content);
      if(!alive())return;
      weiboDetailPostId = newPost.id;
      onToast('微博已发出，可点「等网友/小妹来评」触发实时评论', 'info');
      rerender();
    }

    async function triggerWeiboReplies(post, playerComment = '') {
      if (weiboBusy) return;
      weiboBusy = true;
      rerender();
      try {
        const res = await api?.phone?.generateSocialAppFeed?.({
          appId: 'weibo_reply',
          targetActor: post.isMine ? '' : post.author,
          topic: post.topic || post.content.slice(0, 40),
          userAction: playerComment
            ? `玩家在「${post.author}」的微博（${post.content.slice(0, 80)}）下评论：「${playerComment}」`
            : `玩家刚发了一条微博：「${post.content.slice(0, 120)}」`,
        });
        if (!alive()) return;
        if (!res?.ok) {
          onToast(res?.error?.message || 'AI 生成回复失败', 'error');
          return;
        }
        const replies = res.data?.payload?.replies || [];
        if (replies.length > 0) {
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.weibo.posts.find((x) => x.id === post.id);
            if (target) {
              target.replies = [
                ...(target.replies || []),
                ...replies.map((r) => ({ user: String(r.user || '同城网友'), isAuthor: Boolean(r.isAuthor), text: String(r.text || '') })),
              ].slice(-20);
              target.comments = (target.comments || 0) + replies.length;
              target.likes = (target.likes || 0) + replies.length * 9;
            }
            return s;
          });
          pushPhoneNotification(scopeKey, {
            appId: 'app_weibo',
            tag: '微博评论',
            title: `${replies[0].user} 回复了你`,
            preview: replies[0].text,
          });
          onToast(`收到 ${replies.length} 条新微博回复`, 'info');
        }
      } finally {
        weiboBusy = false;
        rerender();
      }
    }

    function renderWeiboCard(post, { showCommentsPreview = true } = {}) {
      const liked = likedSet.has(post.id);
      const photos = Array.isArray(post.photos) ? post.photos.filter(Boolean) : (post.photo ? [post.photo] : []);
      return h(doc, 'article', { className: 'jh-wb-card' }, [
        h(doc, 'div', { className: 'jh-wb-user-row' }, [
          post.avatar
            ? h(doc, 'img', {
                src: post.avatar,
                alt: post.author,
                className: 'jh-wb-avatar is-clickable',
                onClick: () => { weiboProfileAuthor = post.author; weiboDetailPostId = ''; rerender(); },
              })
            : h(doc, 'span', {
                className: 'jh-wb-avatar is-fallback',
                text: post.author.slice(0, 1),
                onClick: () => { weiboProfileAuthor = post.author; weiboDetailPostId = ''; rerender(); },
              }),
          h(doc, 'div', { className: 'jh-wb-user-meta' }, [
            h(doc, 'div', { className: 'jh-wb-name-line' }, [
              h(doc, 'strong', {
                text: post.author,
                onClick: () => { weiboProfileAuthor = post.author; weiboDetailPostId = ''; rerender(); },
              }),
              post.verified ? h(doc, 'span', { className: 'jh-wb-vbadge', text: 'V' }) : null,
              post.tier === 'ecchi' || post.tier === 'cosplay' ? h(doc, 'span', { className: 'jh-wb-ecchi-tag', text: '深夜福利' }) : null,
              post.isAi ? h(doc, 'span', { className: 'jh-wb-ai-tag', text: '实时' }) : null,
            ]),
            h(doc, 'span', { className: 'jh-wb-meta', text: `${post.timeLabel || '刚刚'} · 来自 ${post.device || '智能手机'}` }),
          ]),
          !post.isMine
            ? h(doc, 'button', {
                type: 'button',
                className: `jh-wb-follow-pill${followedSet.has(post.author) ? ' is-done' : ''}`,
                text: followedSet.has(post.author) ? '已关注' : '+ 关注',
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.weibo.followed || []);
                    if (set.has(post.author)) set.delete(post.author);
                    else set.add(post.author);
                    s.weibo.followed = [...set];
                    return s;
                  });
                  rerender();
                },
              })
            : null,
        ]),
        h(doc, 'p', {
          className: 'jh-wb-text is-clickable',
          text: post.content,
          onClick: () => { weiboDetailPostId = post.id; rerender(); },
        }),
        photos.length > 0
          ? h(doc, 'div', { className: `jh-media-grid is-cnt-${Math.min(3, photos.length)}` }, photos.slice(0, 3).map((u) =>
              h(doc, 'img', {
                src: u,
                alt: `${post.author} 微博配图`,
                className: 'jh-media-full-img',
                loading: 'lazy',
                onClick: () => openImageLightbox(u, `${post.author} 的微博配图`),
              }),
            ))
          : null,
        showCommentsPreview && Array.isArray(post.replies) && post.replies.length > 0
          ? h(doc, 'div', { className: 'jh-wb-replies', onClick: () => { weiboDetailPostId = post.id; rerender(); } }, post.replies.slice(0, 2).map((r) =>
              h(doc, 'div', { className: 'jh-wb-reply-line' }, [
                h(doc, 'strong', { text: `${r.user}：` }),
                h(doc, 'span', { text: r.text }),
              ]),
            ))
          : null,
        h(doc, 'div', { className: 'jh-wb-foot' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-foot-btn',
            text: '转微信',
            onClick: () => openForwardToWechatSheet(wrap, {
              api,
              model,
              scopeKey,
              platform: '微博',
              author: post.author,
              title: post.content.slice(0, 56),
              preview: post.content,
              imageUrl: photos[0] || '',
              onToast,
              onFillInput,
              onOpenWechatThread,
            }),
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-foot-btn',
            text: `评论 ${(post.comments || 0) + (post.replies?.length ? 0 : 0)}`,
            onClick: () => { weiboDetailPostId = post.id; rerender(); },
          }),
          h(doc, 'button', {
            type: 'button',
            className: `jh-wb-foot-btn${liked ? ' is-liked' : ''}`,
            text: `${liked ? '已赞' : '赞'} ${(post.likes || 0) + (liked ? 1 : 0)}`,
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => {
                const set = new Set(s.weibo.likedIds || []);
                if (set.has(post.id)) set.delete(post.id);
                else set.add(post.id);
                s.weibo.likedIds = [...set];
                return s;
              });
              rerender();
            },
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-foot-btn is-gen',
            disabled: genBusyIds.has(post.id),
            text: genBusyIds.has(post.id) ? '生图中…' : '现画配图',
            onClick: () => runGenPhoto({
              scopeKey,
              itemId: post.id,
              appLabel: '微博实拍配图',
              actorName: post.isMine ? '' : post.author,
              caption: post.content,
              placeName: model?.statusBar?.placeName || '金河县',
              onApply: (url) => updatePhoneSocialState(scopeKey, (s) => {
                const target = s.weibo.posts.find((x) => x.id === post.id);
                if (target) target.photos = [url, ...(target.photos || [])].slice(0, 4);
                return s;
              }),
              rerender,
            }),
          }),
        ]),
      ]);
    }

    // 1) 博主主页视图
    if (weiboProfileAuthor) {
      const matches=(model?.countyPhone?.people||[]).filter(p=>p.friend&&!p.blocked&&p.name===weiboProfileAuthor);
      const contact=matches.length===1&&onOpenWechatThread?matches[0]:null;
      const authorPosts = allPosts.filter((p) => p.author === weiboProfileAuthor);
      const av = resolveCountyBuiltinPortrait(weiboProfileAuthor);
      wrap.appendChild(
        h(doc, 'div', { className: 'jh-wb-topbar' }, [
          h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 返回微博', onClick: () => { weiboProfileAuthor = ''; rerender(); } }),
          h(doc, 'strong', { text: `${weiboProfileAuthor} 的主页` }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            text: contact?'微信私聊':'私信剧情草稿',
            onClick: () => contact?onOpenWechatThread(contact.id,contact.name):onFillInput?.(`（我点进「${weiboProfileAuthor}」的微博主页翻了翻她的照片，顺手发了条带点试探和夸奖的微博私信过去。）`),
          }),
        ]),
      );
      const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-wb-profile-hero' }, [
          av ? h(doc, 'img', { src: av, alt: weiboProfileAuthor, className: 'jh-wb-profile-av', onClick: () => openImageLightbox(av, weiboProfileAuthor) }) : null,
          h(doc, 'div', { className: 'jh-wb-profile-meta' }, [
            h(doc, 'strong', { text: weiboProfileAuthor }),
            h(doc, 'span', { text: `IP属地：江岚 · 关注 ${followedSet.has(weiboProfileAuthor) ? '已互关' : '同城活跃'} · 微博 ${authorPosts.length} 条` }),
          ]),
        ]),
      );
      for (const p of authorPosts) scroll.appendChild(renderWeiboCard(p));
      wrap.appendChild(scroll);
      return wrap;
    }

    // 2) 单条微博评论对线详情页
    if (weiboDetailPostId) {
      const post = allPosts.find((p) => p.id === weiboDetailPostId);
      if (!post) {
        weiboDetailPostId = '';
      } else {
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-wb-topbar' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 返回', onClick: () => { weiboDetailPostId = ''; rerender(); } }),
            h(doc, 'strong', { text: '微博详情与评论' }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-wb-ai-btn',
              disabled: weiboBusy,
              text: weiboBusy ? '网友回复中…' : '等网友/博主回复',
              onClick: () => triggerWeiboReplies(post),
            }),
          ]),
        );
        const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
        scroll.appendChild(renderWeiboCard(post, { showCommentsPreview: false }));
        scroll.appendChild(h(doc, 'div', { className: 'jh-wb-section-bar', text: `评论区（${(post.replies || []).length+repliesFor(model,'app_weibo',post.id).length}）` }));
        for (const r of [...(post.replies||[]),...repliesFor(model,'app_weibo',post.id)]) {
          scroll.appendChild(
            h(doc, 'div', { className: `jh-wb-cmt-card${r.isAuthor ? ' is-author' : ''}` }, [
              h(doc, 'div', { className: 'jh-wb-name-line' }, [
                h(doc, 'strong', { text: r.user }),
                r.isAuthor ? h(doc, 'span', { className: 'jh-wb-ai-tag', text: '作者翻牌' }) : null,
              ]),
              h(doc, 'p', { className: 'jh-wb-text', text: r.text }),
            ]),
          );
        }
        wrap.appendChild(scroll);

        const cmtInp = h(doc, 'input', { type: 'text', className: 'jh-wx-input', placeholder: '写条评论调侃、夸身材或吃瓜对线…' });
        const sendCmt = async (askAi) => {
          const val = String(cmtInp.value || '').trim();
          if (!val) return;
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.weibo.posts.find((x) => x.id === post.id);
            if (target) {
              target.replies = [...(target.replies || []), { user: '我', text: val }];
              target.comments = (target.comments || 0) + 1;
            }
            return s;
          });
          cmtInp.value = '';
          if(!askAi)await exchange(api,model,'app_weibo',post.id,post.author,val,alive,onToast,post.content);
          if(!alive())return;
          rerender();
          if (askAi) await triggerWeiboReplies(post, val);
        };
        cmtInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') void sendCmt(false); });
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-wx-compose-row jh-wb-cmt-dock' }, [
            cmtInp,
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '仅发评', onClick: () => sendCmt(false) }),
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary', disabled: weiboBusy, text: '评并等翻牌', onClick: () => sendCmt(true) }),
          ]),
        );
        return wrap;
      }
    }

    // 3) 单个热搜话题广场页
    if (weiboTopic) {
      const topicPosts = allPosts.filter((p) => p.topic === weiboTopic || p.content.includes(weiboTopic));
      wrap.appendChild(
        h(doc, 'div', { className: 'jh-wb-topbar' }, [
          h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 热搜榜', onClick: () => { weiboTopic = ''; rerender(); } }),
          h(doc, 'strong', { text: '话题广场' }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            disabled: weiboBusy,
            text: weiboBusy ? '刷广场中…' : 'AI 刷本话题',
            onClick: () => refreshWeiboAi({ topicName: weiboTopic }),
          }),
        ]),
      );
      const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-wb-hot-banner' }, [
          h(doc, 'strong', { text: `#${weiboTopic}#` }),
          h(doc, 'span', { text: '金河同城热议广场 · 可直接发博、撤词条或带入剧情聊这个瓜' }),
          h(doc, 'div', { className: 'jh-row-actions' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary', text: '参与话题发博', onClick: () => openComposeWeiboSheet(weiboTopic) }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '带入主剧情吃瓜',
              onClick: () => onFillInput?.(`（我刷着微博热搜「#${weiboTopic}#」广场里的爆料讨论，顺手把手机屏幕递过去跟身边的人聊起这事。）`),
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-danger-soft',
              text: '花钱公关撤热搜',
              onClick: async () => {
                const ok = await openConfirmSheet(wrap, {
                  title: '公关压撤热搜词条',
                  message: `联系水军与平台渠道将「#${weiboTopic}#」移出金河热搜榜，并同步填入压风声剧情草稿。`,
                  confirmText: '执行撤词条',
                });
                if (!ok || !alive()) return;
                const targetT = weiboTopic;
                updatePhoneSocialState(scopeKey, (s) => {
                  s.weibo.removedTopics = [...new Set([...(s.weibo.removedTopics || []), targetT])];
                  s.weibo.hotList = (s.weibo.hotList || []).filter((x) => x.title !== targetT);
                  return s;
                });
                pushPhoneNotification(scopeKey, { appId: 'app_weibo', tag: '公关回执', title: '热搜已压撤', preview: `词条 #${targetT}# 已从热搜榜移除` });
                weiboTopic = '';
                onToast(`已将「#${targetT}#」从热搜榜撤下`, 'info');
                onFillInput?.(`（我找同城公关渠道花钱把微博热搜「#${targetT}#」压了下去，免得风声越闹越大。）`);
                rerender();
              },
            }),
          ]),
        ]),
      );
      if (topicPosts.length === 0) {
        scroll.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '该话题广场暂无收录微博，点右上角「AI 刷本话题」立刻生成多方爆料与小号回应！' }));
      } else {
        for (const p of topicPosts) scroll.appendChild(renderWeiboCard(p));
      }
      wrap.appendChild(scroll);
      return wrap;
    }

    // 4) 微博主顶栏（4 标签 + 发博 + AI 刷新）
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-wb-topbar' }, [
        h(doc, 'div', { className: 'jh-wb-tabs' }, [
          ['hot', '热搜'],
          ['feed', '同城'],
          ['ecchi', '深夜擦边'],
          ['pr', '公关'],
        ].map(([tid, label]) =>
          h(doc, 'button', {
            type: 'button',
            className: `jh-wb-tab${weiboTab === tid ? ' is-active' : ''}`,
            text: label,
            onClick: () => { weiboTab = tid; rerender(); },
          }),
        )),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          h(doc, 'button', { type: 'button', className: 'jh-wb-ai-btn', text: '+ 发博', onClick: () => openComposeWeiboSheet('') }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            disabled: weiboBusy,
            text: weiboBusy ? '刷新中…' : 'AI刷新',
            onClick: () => refreshWeiboAi({}),
          }),
        ]),
      ]),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });

    const chatWeibo = getParsedPlatformFeed(model, ['weibo', 'hotsearch']);
    if (chatWeibo.length > 0 && weiboTab !== 'pr') {
      scroll.appendChild(h(doc, 'div', { className: 'jh-wb-section-bar', text: `剧情原文同步（${chatWeibo.length} 条）` }));
      for (const item of chatWeibo) {
        scroll.appendChild(
          h(doc, 'div', { className: 'jh-wb-card' }, [
            h(doc, 'strong', { text: item.title || item.platformLabel }),
            h(doc, 'p', { className: 'jh-wb-text', text: item.preview || '' }),
          ]),
        );
      }
    }

    if (weiboTab === 'hot') {
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-wb-hot-banner' }, [
          h(doc, 'strong', { text: '金河微博热搜榜' }),
          h(doc, 'span', { text: '点任意词条进入话题广场看多方爆料、评论对线或花钱撤热搜' }),
        ]),
      );
      const hotList = h(doc, 'div', { className: 'jh-wb-hot-list' });
      for (const item of st.weibo.hotList || []) {
        const badgeCls = item.badge === '爆' ? 'is-bao' : item.badge === '热' ? 'is-re' : item.badge === '新' ? 'is-xin' : item.badge === '沸' ? 'is-fei' : '';
        hotList.appendChild(
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-hot-row',
            onClick: () => { weiboTopic = item.title; rerender(); },
          }, [
            h(doc, 'span', { className: `jh-wb-rank${item.rank <= 3 ? ' is-top3' : ''}`, text: String(item.rank) }),
            h(doc, 'span', { className: 'jh-wb-hot-title', text: item.title }),
            h(doc, 'span', { className: 'jh-wb-hot-heat', text: item.heat }),
            item.badge ? h(doc, 'span', { className: `jh-wb-hot-badge ${badgeCls}`, text: item.badge }) : null,
          ]),
        );
      }
      scroll.appendChild(hotList);
    } else if (weiboTab === 'pr') {
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-wb-card' }, [
          h(doc, 'strong', { text: '金河同城微博公关中心' }),
          h(doc, 'p', { className: 'jh-wb-text', text: '掌控县城舆论风向：可匿名向爆料号递料制造热搜，或压撤对自己不利的负面词条。' }),
          h(doc, 'div', { className: 'jh-row-actions' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '匿名向爆料君递料上热搜',
              onClick: async () => {
                const inp = await openInputSheet(wrap, {
                  title: '匿名投稿 · 制造金河热搜',
                  fields: [
                    { key: 'title', label: '热搜词条标题', placeholder: '例如：皇冠台球厅神秘老板大手笔包场' },
                    { key: 'body', label: '爆料详情', multiline: true, placeholder: '写明想让全城热议的八卦细节…' },
                  ],
                  confirmText: '匿名投递',
                });
                if (!inp?.title || !alive()) return;
                updatePhoneSocialState(scopeKey, (s) => {
                  s.weibo.hotList = [
                    { rank: 1, title: inp.title, heat: '216.8万', badge: '爆' },
                    ...(s.weibo.hotList || []).map((x, idx) => ({ ...x, rank: idx + 2 })),
                  ].slice(0, 10);
                  s.weibo.posts.unshift({
                    id: `wb_leak_${Date.now()}`,
                    author: '金河县同城爆料君',
                    verified: '金河本地吃瓜大V',
                    avatar: '',
                    device: '微博轻享版',
                    timeLabel: '刚刚 · 匿名投稿',
                    topic: inp.title,
                    tier: 'sfw',
                    content: `#${inp.title}# 【网友匿名爆料】${inp.body || inp.title}`,
                    photos: [],
                    reposts: 56,
                    comments: 112,
                    likes: 640,
                    replies: [{ user: '解放路吃瓜王', text: '卧槽真假的？这就去现场蹲一手！' }],
                  });
                  return s;
                });
                pushPhoneNotification(scopeKey, { appId: 'app_weibo', tag: '热搜登顶', title: `#${inp.title}#`, preview: '匿名爆料已冲上金河热搜第一！' });
                weiboTab = 'hot';
                onToast('匿名爆料已冲上热搜第一', 'info');
                rerender();
              },
            }),
          ]),
        ]),
      );
      if ((st.weibo.removedTopics || []).length > 0) {
        scroll.appendChild(h(doc, 'div', { className: 'jh-wb-section-bar', text: `已压撤词条记录 (${st.weibo.removedTopics.length})` }));
        for (const rt of st.weibo.removedTopics) {
          scroll.appendChild(h(doc, 'div', { className: 'jh-phone-card-row', text: `已公关压撤：#${rt}#` }));
        }
      }
    } else {
      const list = weiboTab === 'ecchi'
        ? allPosts.filter((p) => p.tier === 'ecchi' || p.tier === 'cosplay' || (p.photos && p.photos.length > 0))
        : allPosts;
      for (const post of list) scroll.appendChild(renderWeiboCard(post));
    }

    wrap.appendChild(scroll);
    return wrap;
  }

  // ==================== 2. 深度「百度贴吧 · 金河县吧」App ====================
  function renderTiebaApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = ensureTiebaSeed(model, scopeKey);
    const filter = visibleCast();
    const lvInfo = computeTiebaLevel(st.tieba.exp);
    const todayKey = new Date().toISOString().slice(0, 10);
    const signedToday = st.tieba.signedDate === todayKey;
    if(model.centerPost){tiebaActiveThreadId=model.centerPost;tiebaOnlyOp=false;tiebaCategory='全部';}
    const threads = (st.tieba.threads || []).filter((t) => !filter?.blocked(t));

    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-tieba', dataset: { nativeApp: 'tieba' } });

    async function askTiebaAiReplies(thread, userPrompt, isBounty = false) {
      if (tiebaBusy) return;
      tiebaBusy = true;
      rerender();
      try {
        const res = await api?.phone?.generateSocialAppFeed?.({
          appId: isBounty ? 'tieba_bounty' : 'tieba',
          topic: thread.title,
          userAction: userPrompt,
        });
        if (!alive()) return;
        if (!res?.ok) {
          onToast(res?.error?.message || 'AI 续写贴吧楼层失败', 'error');
          return;
        }
        const payload = res.data?.payload || {};
        const newFloors = Array.isArray(payload.floors)
          ? payload.floors
          : (Array.isArray(payload.threads?.[0]?.floors) ? payload.threads[0].floors : []);
        if (newFloors.length > 0) {
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.tieba.threads.find((t) => t.id === thread.id);
            if (target) {
              const baseNo = (target.floors?.length || 0) + 1;
              for (let i = 0; i < newFloors.length; i += 1) {
                const f = newFloors[i];
                target.floors.push({
                  floor: baseNo + i,
                  author: String(f.author || `金河老哥${baseNo + i}`),
                  level: Number(f.level) || 9,
                  ip: String(f.ip || '江岚'),
                  isOp: false,
                  text: String(f.text || ''),
                  subReplies: Array.isArray(f.subReplies) ? f.subReplies : [],
                });
              }
              target.repliesCount = (target.repliesCount || 0) + newFloors.length;
            }
            if (payload.intel) {
              s.tieba.savedIntel = [
                { id: `intel_${Date.now()}`, title: thread.title, text: String(payload.intel) },
                ...(s.tieba.savedIntel || []),
              ].slice(0, 30);
            }
            return s;
          });
          pushPhoneNotification(scopeKey, {
            appId: 'app_tieba',
            tag: '贴吧回帖',
            title: `${newFloors[0].author || '本地老哥'} 回复了你的帖子`,
            preview: String(payload.intel || newFloors[0].text || '').slice(0, 80),
          });
          onToast(payload.intel ? `老哥爆出真料并已存入线报：${String(payload.intel).slice(0, 28)}` : `新增 ${newFloors.length} 层贴吧老哥盖楼`, 'info');
        }
      } finally {
        tiebaBusy = false;
        rerender();
      }
    }

    async function openNewTiebaPostSheet() {
      const inp = await openInputSheet(wrap, {
        title: '在「金河县吧」发新帖 / 悬赏打听',
        subtitle: `当前等级 Lv.${lvInfo.level} ${lvInfo.title} · 写悬赏打听贴可触发老哥爆猛料`,
        fields: [
          { key: 'title', label: '帖子标题', placeholder: '例如：【悬赏打听】皇冠二楼那个双马尾小妹底细？' },
          { key: 'body', label: '一楼正文', multiline: true, rows: 3, placeholder: '把想打听的人物、场子、查房风声或八卦细节写出来…' },
          { key: 'bounty', label: '悬赏类型（填 普通 / 悬赏¥50 / 悬赏¥150）', value: '悬赏¥50' },
        ],
        quickChips: [
          { label: '打听小妹底细', value: '【悬赏打听】有人知道金河县皇冠/夜巴黎最火的小妹私下好约吗？' },
          { label: '打听今晚风声', value: '【急问】今晚滨河路和解放路查得严不严？哪家暗灯包厢安全？' },
        ],
        confirmText: '立即发帖',
      });
      if (!inp?.title || !alive()) return;
      const isBounty = inp.bounty && inp.bounty !== '普通';
      const newThread = {
        id: `tb_me_${Date.now()}`,
        category: isBounty ? '悬赏打听' : '情感八卦',
        title: isBounty ? `[${inp.bounty}] ${inp.title}` : inp.title,
        author: '我',
        level: lvInfo.level,
        timeLabel: '刚刚',
        repliesCount: 1,
        preview: inp.body || inp.title,
        isMine: true,
        isBounty,
        floors: [
          {
            floor: 1,
            author: '我',
            level: lvInfo.level,
            ip: '江岚',
            isOp: true,
            text: inp.body || inp.title,
            subReplies: [],
          },
        ],
      };
      updatePhoneSocialState(scopeKey, (s) => {
        s.tieba.threads.unshift(newThread);
        s.tieba.exp = (s.tieba.exp || 0) + 15;
        return s;
      });
      if(!isBounty)await exchange(api,model,'app_tieba',newThread.id,'我',newThread.title,alive,onToast,newThread.title);
      if(!alive())return;
      tiebaActiveThreadId = newThread.id;
      onToast('发帖成功（经验 +15），正为你召唤金河老哥盖楼…', 'info');
      rerender();
      if (isBounty) {
        await askTiebaAiReplies(newThread, `玩家在金河县吧发了悬赏帖（${inp.bounty}）：标题「${inp.title}」，内容「${inp.body || inp.title}」`, true);
      }
    }

    // 贴吧蓝头
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-tb-header' }, [
        h(doc, 'div', { className: 'jh-tb-bar-info' }, [
          h(doc, 'span', { className: 'jh-tb-badge', text: '吧' }),
          h(doc, 'div', {}, [
            h(doc, 'strong', { text: '金河县吧' }),
            h(doc, 'span', { text: `Lv.${lvInfo.level} ${lvInfo.title} · 线报 ${(st.tieba.savedIntel || []).length}` }),
          ]),
        ]),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          h(doc, 'button', {
            type: 'button',
            className: `jh-tb-sign-btn${signedToday ? ' is-done' : ''}`,
            text: signedToday ? `已签(${st.tieba.signCount})` : '签到+12',
            onClick: () => {
              if (signedToday) return;
              updatePhoneSocialState(scopeKey, (s) => {
                s.tieba.signedDate = todayKey;
                s.tieba.signCount = (s.tieba.signCount || 0) + 1;
                s.tieba.exp = (s.tieba.exp || 0) + 12;
                return s;
              });
              onToast('金河县吧签到成功，经验 +12！', 'info');
              rerender();
            },
          }),
          h(doc, 'button', { type: 'button', className: 'jh-tb-sign-btn', text: '+ 发帖', onClick: openNewTiebaPostSheet }),
        ]),
      ]),
    );

    // 帖子详情页（只看楼主 + 真盖楼 + 真楼中楼 + 收为线报）
    if (tiebaActiveThreadId) {
      const th = threads.find((t) => t.id === tiebaActiveThreadId);
      if (!th) {
        tiebaActiveThreadId = '';
      } else {
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-tb-subbar' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 返回吧列表', onClick: () => { tiebaActiveThreadId = ''; tiebaOnlyOp = false; rerender(); } }),
            h(doc, 'button', {
              type: 'button',
              className: `jh-btn jh-btn-xs${tiebaOnlyOp ? ' jh-btn-primary' : ' jh-btn-ghost'}`,
              text: tiebaOnlyOp ? '已只看楼主' : '只看楼主',
              onClick: () => { tiebaOnlyOp = !tiebaOnlyOp; rerender(); },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-wb-ai-btn',
              disabled: tiebaBusy,
              text: tiebaBusy ? '老哥打字中…' : '老哥续盖3楼',
              onClick: () => askTiebaAiReplies(th, `继续围绕帖子「${th.title}」的已有楼层深度吃瓜、爆料或反转`, Boolean(th.isBounty)),
            }),
          ]),
        );

        const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
        scroll.appendChild(h(doc, 'div', { className: 'jh-tb-detail-title', text: th.title }));

        const allFloors=[...(th.floors||[]),...repliesFor(model,'app_tieba',th.id).map((r,i)=>({
          author:r.user,level:1,ip:'江岚',isOp:r.isAuthor,text:r.text,floor:(th.floors||[]).length+i+1,subReplies:[]
        }))];
        const visibleFloors=tiebaOnlyOp?allFloors.filter(f=>f.isOp||f.author===th.author):allFloors;
        for (const fl of visibleFloors) {
          scroll.appendChild(
            h(doc, 'div', { className: 'jh-tb-floor' }, [
              h(doc, 'div', { className: 'jh-tb-floor-head' }, [
                h(doc, 'strong', { text: fl.author }),
                fl.isOp ? h(doc, 'span', { className: 'jh-tb-op-tag', text: '楼主' }) : null,
                h(doc, 'span', { className: 'jh-tb-lv-tag', text: `Lv.${fl.level || 8}` }),
                h(doc, 'span', { className: 'jh-tb-floor-no', text: `${fl.floor}楼 · IP:${fl.ip || '江岚'}` }),
              ]),
              h(doc, 'p', { className: 'jh-tb-floor-text', text: fl.text }),
              fl.photo
                ? h(doc, 'img', {
                    src: fl.photo,
                    alt: `${fl.author} 贴吧实拍`,
                    className: 'jh-wb-photo',
                    loading: 'lazy',
                    onClick: () => openImageLightbox(fl.photo, `${fl.author} · 金河县吧实拍图`),
                  })
                : null,
              Array.isArray(fl.subReplies) && fl.subReplies.length > 0
                ? h(doc, 'div', { className: 'jh-tb-lzl' }, fl.subReplies.map((sr) =>
                    h(doc, 'div', { className: 'jh-tb-lzl-row' }, [
                      h(doc, 'strong', { text: `${sr.user}：` }),
                      h(doc, 'span', { text: sr.text }),
                    ]),
                  ))
                : null,
              h(doc, 'div', { className: 'jh-row-actions' }, [
                h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '楼中楼回复',
                  onClick: async () => {
                    const inp = await openInputSheet(wrap, {
                      title: `回复 ${fl.floor}楼 · ${fl.author}`,
                      fields: [{ key: 'reply', label: '楼中楼内容', placeholder: '追问细节、怼回去或求指路…' }],
                      confirmText: '回复该楼',
                    });
                    if (!inp?.reply || !alive()) return;
                    updatePhoneSocialState(scopeKey, (s) => {
                      const target = s.tieba.threads.find((t) => t.id === th.id);
                      const fObj = target?.floors?.find((x) => x.floor === fl.floor);
                      if (fObj) {
                        fObj.subReplies = [...(fObj.subReplies || []), { user: '我', text: inp.reply }];
                      }
                      s.tieba.exp = (s.tieba.exp || 0) + 4;
                      return s;
                    });
                    rerender();
                  },
                }),
                h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  disabled: genBusyIds.has(`${th.id}_${fl.floor}`),
                  text: genBusyIds.has(`${th.id}_${fl.floor}`) ? '生图中…' : '现画实拍图',
                  onClick: () => runGenPhoto({
                    scopeKey,
                    itemId: `${th.id}_${fl.floor}`,
                    appLabel: '金河县吧实拍图',
                    actorName: '',
                    caption: `${th.title} - ${fl.text}`,
                    placeName: model?.statusBar?.placeName || '金河县',
                    onApply: (url) => updatePhoneSocialState(scopeKey, (s) => {
                      const t = s.tieba.threads.find((x) => x.id === th.id);
                      const fObj = t?.floors?.find((x) => x.floor === fl.floor);
                      if (fObj) fObj.photo = url;
                      return s;
                    }),
                    rerender,
                  }),
                }),
                h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '收为线报/入戏',
                  onClick: () => {
                    updatePhoneSocialState(scopeKey, (s) => {
                      s.tieba.savedIntel = [
                        { id: `intel_${Date.now()}`, title: th.title, text: `${fl.author}：${fl.text.slice(0, 90)}` },
                        ...(s.tieba.savedIntel || []),
                      ].slice(0, 30);
                      return s;
                    });
                    onFillInput?.(`（我把金河县吧里「${fl.author}」刚爆的料记在心里：「${fl.text.slice(0, 70)}」，打算待会儿顺着这条线索去试探验证一下。）`);
                  },
                }),
              ]),
            ]),
          );
        }
        wrap.appendChild(scroll);

        const replyInp = h(doc, 'input', { type: 'text', className: 'jh-wx-input', placeholder: '在帖子里插一楼盖楼追问…' });
        const sendFloor = async (askAi) => {
          const val = String(replyInp.value || '').trim();
          if (!val) return;
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.tieba.threads.find((t) => t.id === th.id);
            if (target) {
              target.floors.push({
                floor: (target.floors?.length || 0) + 1,
                author: '我',
                level: lvInfo.level,
                ip: '江岚',
                isOp: Boolean(target.isMine),
                text: val,
                subReplies: [],
              });
              target.repliesCount = (target.repliesCount || 0) + 1;
            }
            s.tieba.exp = (s.tieba.exp || 0) + 6;
            return s;
          });
          replyInp.value = '';
          if(!askAi)await exchange(api,model,'app_tieba',th.id,th.author,val,alive,onToast,[th.title,th.floors?.[0]?.text].filter(Boolean).join(' · '));
          if(!alive())return;
          rerender();
          if (askAi) await askTiebaAiReplies(th, `玩家刚在帖子「${th.title}」盖楼追问：「${val}」`, true);
        };
        replyInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') void sendFloor(false); });
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-wx-compose-row jh-wb-cmt-dock' }, [
            replyInp,
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '盖楼', onClick: () => sendFloor(false) }),
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary', disabled: tiebaBusy, text: '追问等爆猛料', onClick: () => sendFloor(true) }),
          ]),
        );
        return wrap;
      }
    }

    // 吧主列表页：5 分区 + AI 刷帖
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-tb-subbar' }, [
        h(doc, 'div', { className: 'jh-gp-pills' }, ['全部', '实拍爆料', '探店避雷', '情感八卦', '悬赏打听'].map((cat) =>
          h(doc, 'button', {
            type: 'button',
            className: `jh-gp-pill${tiebaCategory === cat ? ' is-active' : ''}`,
            text: cat,
            onClick: () => { tiebaCategory = cat; rerender(); },
          }),
        )),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-wb-ai-btn',
          disabled: tiebaBusy,
          text: tiebaBusy ? '刷帖中…' : 'AI刷贴吧',
          onClick: async () => {
            if (tiebaBusy) return;
            tiebaBusy = true;
            rerender();
            try {
              const cfg = getPhoneImageGenConfig(scopeKey);
              const customPrompt = [
                cfg.customTextPrompts?.global || DEFAULT_APP_TEXT_PROMPTS.global,
                cfg.customTextPrompts?.tieba || DEFAULT_APP_TEXT_PROMPTS.tieba,
              ].filter(Boolean).join('\n');
              const res = await api?.phone?.generateSocialAppFeed?.({
                appId: 'tieba',
                topic: tiebaCategory === '全部' ? '' : tiebaCategory,
                count: cfg.batchCount,
                customPrompt,
              });
              if (!alive()) return;
              if (!res?.ok) {
                onToast(res?.error?.message || 'AI 刷新贴吧失败', 'error');
                return;
              }
              const list = res.data?.payload?.threads || [];
              if (list.length > 0) {
                updatePhoneSocialState(scopeKey, (s) => {
                  const mapped = list.map((t, i) => ({
                    id: `tb_ai_${Date.now()}_${i}`,
                    category: String(t.category || '实拍爆料'),
                    title: String(t.title || '金河热帖'),
                    author: String(t.author || '本地老哥'),
                    level: Number(t.level) || 9,
                    timeLabel: String(t.timeLabel || '刚刚'),
                    repliesCount: Number(t.repliesCount) || 24,
                    preview: String(t.preview || ''),
                    floors: Array.isArray(t.floors) ? t.floors : [],
                  }));
                  s.tieba.threads = [...mapped, ...(s.tieba.threads || [])].slice(0, 24);
                  return s;
                });
                onToast(`已刷新 ${list.length} 个金河县吧热帖`, 'info');
              }
            } finally {
              tiebaBusy = false;
              rerender();
            }
          },
        }),
      ]),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
    const filtered = tiebaCategory === '全部' ? threads : threads.filter((t) => t.category === tiebaCategory);
    for (const th of filtered) {
      scroll.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: 'jh-tb-thread-card',
          onClick: () => { tiebaActiveThreadId = th.id; rerender(); },
        }, [
          h(doc, 'div', { className: 'jh-tb-thread-title' }, [
            h(doc, 'span', { className: 'jh-tb-cat-tag', text: th.category || '热议' }),
            h(doc, 'span', { text: th.title }),
          ]),
          h(doc, 'p', { className: 'jh-tb-thread-preview', text: th.preview || th.floors?.[0]?.text || '' }),
          h(doc, 'div', { className: 'jh-tb-thread-meta' }, [
            h(doc, 'span', { text: `${th.author} · Lv.${th.level || 8}` }),
            h(doc, 'span', { text: `${th.timeLabel || '刚刚'} · 回帖 ${th.repliesCount || th.floors?.length || 1}` }),
          ]),
        ]),
      );
    }
    wrap.appendChild(scroll);
    return wrap;
  }

  return {
    renderWeiboApp,
    renderTiebaApp,
  };
}
