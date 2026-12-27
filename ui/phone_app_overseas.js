import {exchange,repliesFor} from './county_comments.js';
/**
 * 金河宇宙 OS 7.5 · 1:1 复刻真实外网与深夜暗面三大 App（纯 DOM，零 innerHTML）
 *
 * 1. app_twitter · X (Twitter) 真实黑底蓝V结构：
 *    - 顶栏居中 X 标志 + For You / 福利黄推 / 书签 蓝条导航 + 顶部条数快选（1~10条）+ 悬浮蓝+发推钮；
 *    - 默认展示风格各异的陌生黄推/纹身精神小妹/反差女大/御姐（绝不默认全塞预设熟人）；
 *    - 全宽自适应高清大图 + 完整 5 连互动栏（评 / 转微信 / 赞 / 书签 / 现画配图）。
 * 2. app_ins     · Instagram 真实暗黑极简结构：
 *    - 顶栏 Instagram + 发帖/AI刷(条数快选) + 顶部彩虹渐变 Stories 横条（陌生网红 + 同城熟人混合）；
 *    - 无边距全宽 4:5 大图信息流 + 经典 4 键栏（赞 / 评论 / 纸飞机转发微信 / 书签）+ 现画配图 + 底部 5 格导航栏。
 * 3. app_porn    · JinheHub 经典黑橙成人站点结构：
 *    - 黑底橙标 Jinhe[Hub] 顶栏 + 频道横条 + 条数快选 + 满宽 16:9 高清封面卡片（大屏不矮小）+ 播放页模拟进度条 + 点赞率绿条 + 转发微信 + 现画4K剧照。
 */

import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import {
  DEFAULT_APP_TEXT_PROMPTS,
  PHONE_STYLE_PRESETS,
  STRANGER_PERSONAS,
  findStrangerPersona,
  pickRandomStrangers,
} from '../core/phone_persona_pool.js';
import {
  loadPhoneSocialState,
  pushPhoneNotification,
  updatePhoneSocialState,
} from '../core/phone_social_store.js';
import { generatePhoneAppImage, getPhoneImageGenConfig } from '../core/phone_image_gen.js';
import { openImageLightbox } from './image_lightbox.js';
import { openForwardToWechatSheet } from './phone_forward.js';
import { openInputSheet } from './phone_sheet.js';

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

const BATCH_CYCLE = [1, 2, 3, 4, 6, 8, 10];

export function createOverseasAppsController({
  api,
  getScopeKey,
  alive,
  visibleCast,
  getCandidateGirls,
  pickGirlR2Photos,
  pickAnyR2Photos,
  onToast,
  onFillInput,
  onOpenWechatThread,
  getDoc,
}) {
  let twTab = 'foryou';
  let twDetailId = '';
  let twBusy = false;

  let insActiveStory = null; // { name, handle, archetype, visualPrompt, avatar }
  let insDetailId = '';
  let insPhotoIdx = 0;
  const insPhotoIdxByPost = new Map();
  let insBusy = false;

  let pornCat = '全部';
  let pornDetailId = '';
  let pornFrameIdx = 0;
  let pornBusy = false;

  const genBusyIds = new Set();

  function buildCustomPromptFor(scopeKey, appKey) {
    const cfg = getPhoneImageGenConfig(scopeKey);
    const gPrompt = cfg.customTextPrompts?.global || DEFAULT_APP_TEXT_PROMPTS.global;
    const aPrompt = cfg.customTextPrompts?.[appKey] || DEFAULT_APP_TEXT_PROMPTS[appKey] || '';
    return [gPrompt, aPrompt].filter(Boolean).join('\n');
  }

  function makeBatchPill(doc, scopeKey, rerender) {
    const cfg = getPhoneImageGenConfig(scopeKey);
    return h(doc, 'button', {
      type: 'button',
      className: 'jh-batch-pill',
      title: '点击切换 AI 一次性生成条数（1~10 条）',
      text: `${cfg.batchCount}条▾`,
      onClick: () => {
        const idx = BATCH_CYCLE.indexOf(cfg.batchCount);
        const next = BATCH_CYCLE[(idx + 1) % BATCH_CYCLE.length];
        updatePhoneSocialState(scopeKey, (s) => { s.prefs.batchCount = next; return s; });
        onToast(`已切换每次 AI 生成 ${next} 条`, 'info');
        rerender();
      },
    });
  }

  async function runInlineImageGen({ scopeKey, itemId, appLabel, actorName, caption, imagePrompt, placeName, tierOverride, onApply, rerender }) {
    if (genBusyIds.has(itemId)) return;
    genBusyIds.add(itemId);
    rerender();
    try {
      const res = await generatePhoneAppImage({
        api,
        scopeKey,
        appLabel,
        actorName,
        caption,
        imagePrompt,
        placeName,
        tierOverride,
      });
      if (!alive()) return;
      if (!res.ok) {
        onToast(res.error?.message || '生图失败', 'warning');
        return;
      }
      onApply(res.data.url);
      onToast(`已按「${actorName || appLabel}」风格现画配图并保存`, 'info');
    } finally {
      genBusyIds.delete(itemId);
      rerender();
    }
  }

  function ensureTwitterSeed(model, scopeKey) {
    const st = loadPhoneSocialState(scopeKey);
    if (st.twitter.tweets.length > 0) return st;
    const strangers = pickRandomStrangers(4, 0);
    const r2Ecchi = pickAnyR2Photos({ preferTier: 'ecchi', count: 8 });
    const r2Cos = pickAnyR2Photos({ preferTier: 'cosplay', count: 4 });

    const seed = [
      {
        id: 'tw_seed_1',
        author: strangers[0].name,
        handle: strangers[0].handle,
        archetype: strangers[0].archetype,
        imagePrompt: strangers[0].visualPrompt,
        avatar: r2Ecchi[0] || '',
        verified: true,
        isSensitive: true,
        timeLabel: '9m',
        content: `刚洗完澡换上撕破黑丝对镜拍了两张，锁骨纹身刚好被吊带勒出红痕…今晚江岚下雨不想一个人睡，门槛 288 懂事的哥哥直接私信发坐标。#黄推 #纹身小妹 #黑丝`,
        photos: [r2Ecchi[0], r2Ecchi[1]].filter(Boolean),
        repliesCount: 68,
        retweets: 114,
        likes: 1420,
        views: '5.6万',
        replies: [
          { user: '江岚夜行老哥', handle: '@jl_night', text: '这锁骨纹身配破洞黑丝杀疯了，已私信求门槛！' },
          { user: '黑丝鉴赏员', handle: '@8d_silk', text: '姐姐这腰臀比绝了，点现画再多看两张不同姿势！' },
        ],
      },
      {
        id: 'tw_seed_2',
        author: strangers[1].name,
        handle: strangers[1].handle,
        archetype: strangers[1].archetype,
        imagePrompt: strangers[1].visualPrompt,
        avatar: r2Ecchi[2] || '',
        verified: true,
        isSensitive: true,
        timeLabel: '24m',
        content: `白天在图书馆装乖女大，回寝室偷偷把白衬衫扣子全解开换上白丝吊带袜…室友都睡了偷偷录了一小段，转发过 200 抽两位哥哥发原图。#反差女大 #白丝 #小号`,
        photos: [r2Ecchi[2]].filter(Boolean),
        repliesCount: 132,
        retweets: 248,
        likes: 2890,
        views: '11.4万',
        replies: [{ user: '大学城老学长', handle: '@campus_x', text: '反差女大永远的神，已转已赞求翻牌！' }],
      },
      {
        id: 'tw_seed_3',
        author: strangers[3].name,
        handle: strangers[3].handle,
        archetype: strangers[3].archetype,
        imagePrompt: strangers[3].visualPrompt,
        avatar: r2Cos[0] || '',
        verified: true,
        isSensitive: true,
        timeLabel: '47m',
        content: `暗黑蕾丝修女战服试拍花絮～胸口挖空剪得太低了差点走光，完整高辣套图今晚发福利群。你们更想看修女还是兔女郎？评论区投票！ #福利姬 #修女战服 #COS`,
        photos: [r2Cos[0], r2Cos[1]].filter(Boolean),
        repliesCount: 95,
        retweets: 166,
        likes: 1980,
        views: '7.9万',
        replies: [],
      },
      {
        id: 'tw_seed_4',
        author: strangers[2].name,
        handle: strangers[2].handle,
        archetype: strangers[2].archetype,
        imagePrompt: strangers[2].visualPrompt,
        avatar: r2Ecchi[3] || '',
        verified: false,
        isSensitive: true,
        timeLabel: '1h',
        content: `微胖轻熟真的比干瘦好抱多了吧？刚喝完半杯红酒，丝绸睡裙粘在身上滑溜溜的…江岚同城有靠谱的大方弟弟今晚来陪姐姐微醺吗？ #丰腴御姐 #纯欲`,
        photos: [r2Ecchi[3]].filter(Boolean),
        repliesCount: 54,
        retweets: 41,
        likes: 876,
        views: '3.3万',
        replies: [],
      },
    ];
    return updatePhoneSocialState(scopeKey, (s) => {
      if (s.twitter.tweets.length === 0) s.twitter.tweets = seed;
      return s;
    });
  }

  function ensureInsSeed(model, scopeKey) {
    const st = loadPhoneSocialState(scopeKey);
    if (st.ins.posts.length > 0) return st;
    const strangers = pickRandomStrangers(4, 4);
    const r2Ecchi = pickAnyR2Photos({ preferTier: 'ecchi', count: 8 });
    const r2Cos = pickAnyR2Photos({ preferTier: 'cosplay', count: 4 });

    const seed = [
      {
        id: 'ins_seed_1',
        author: strangers[0].name,
        handle: strangers[0].insHandle,
        archetype: strangers[0].archetype,
        imagePrompt: strangers[0].visualPrompt,
        avatar: r2Ecchi[4] || '',
        location: 'Jianglan · Midnight Lounge',
        timeLabel: '14 MINUTES AGO',
        caption: '8D oily black pantyhose + 10cm stilettos. Tonight flash photo test. 谁说县城拍不出高级暗黑丝足感？ #stockings #nightvibes',
        photos: [r2Ecchi[4], r2Ecchi[5]].filter(Boolean),
        likes: 1842,
        comments: [
          { user: 'velvet_club', text: '这双腿的油亮黑丝质感绝了' },
          { user: 'jinhe_rich', text: '已私信，周末来云顶约拍一套？' },
        ],
      },
      {
        id: 'ins_seed_2',
        author: strangers[1].name,
        handle: strangers[1].insHandle,
        archetype: strangers[1].archetype,
        imagePrompt: strangers[1].visualPrompt,
        avatar: r2Ecchi[6] || '',
        location: '24H Pilates Studio',
        timeLabel: '39 MINUTES AGO',
        caption: '深夜十一点的空健身房拉伸打卡，汗流浃背紧身瑜伽裤贴在身上太显蜜桃臀了。',
        photos: [r2Ecchi[6], r2Ecchi[7]].filter(Boolean),
        likes: 1320,
        comments: [{ user: 'fit_bro99', text: '这臀腿比例属实离谱' }],
      },
      {
        id: 'ins_seed_3',
        author: strangers[2].name,
        handle: strangers[2].insHandle,
        archetype: strangers[2].archetype,
        imagePrompt: strangers[2].visualPrompt,
        avatar: r2Cos[2] || '',
        location: 'Jinhe Ring Road',
        timeLabel: '1 HOUR AGO',
        caption: '敞怀皮衣 + 破洞渔网袜夜骑江岚环线，风太大吹得头发乱飞，谁敢坐我后座？ #bikergirl #nightride',
        photos: [r2Cos[2]].filter(Boolean),
        likes: 2156,
        comments: [],
      },
    ];
    return updatePhoneSocialState(scopeKey, (s) => {
      if (s.ins.posts.length === 0) s.ins.posts = seed;
      return s;
    });
  }

  function ensurePornSeed(model, scopeKey) {
    const st = loadPhoneSocialState(scopeKey);
    if (st.porn.videos.length > 0) return st;
    const strangers = pickRandomStrangers(4, 7);
    const r2Nsfw = pickAnyR2Photos({ preferTier: 'nsfw', count: 8 });
    const r2Ecchi = pickAnyR2Photos({ preferTier: 'ecchi', count: 4 });
    const pickFrames = (offset) => [r2Nsfw[offset], r2Nsfw[offset + 1], r2Ecchi[offset % 4]].filter(Boolean);

    const seed = [
      {
        id: 'ph_seed_1',
        category: '反差OL',
        actor: strangers[0].name,
        archetype: strangers[0].archetype,
        imagePrompt: strangers[0].visualPrompt,
        title: `【4K未删减 · 下班反差】省城金融写字楼冷艳黑丝女秘书，关灯后解开衬衫主动跪姿侍奉`,
        uploader: '暗夜探花PRO',
        duration: '22:18',
        views: '28.4万次观看',
        rating: '98%',
        quality: '4K HD',
        tags: ['反差OL', '黑丝撕裆', '口活', '无码'],
        frames: pickFrames(0),
        comments: [
          { user: '金河鉴片官', time: '8分钟前', text: '这眼镜一戴反差感拉满，黑丝撕开那声听得人骨头酥了！' },
          { user: '江岚VIP', time: '22分钟前', text: '点「现画4K剧照」可以刷出更多角度，神作！' },
        ],
      },
      {
        id: 'ph_seed_2',
        category: '同城私密',
        actor: strangers[1].name,
        archetype: strangers[1].archetype,
        imagePrompt: strangers[1].visualPrompt,
        title: `【新中式旗袍 · 清吧暗房】高开叉墨绿真丝旗袍美人，醉酒微醺被按在红木台球桌后入潮吹`,
        uploader: '江岚午夜档',
        duration: '19:45',
        views: '34.1万次观看',
        rating: '99%',
        quality: '4K VR',
        tags: ['高开叉旗袍', '后入', '高潮', '同城流出'],
        frames: pickFrames(2),
        comments: [
          { user: '老司机007', time: '14分钟前', text: '旗袍配油亮丝袜真是人类史上最伟大的发明' },
        ],
      },
      {
        id: 'ph_seed_3',
        category: '豪车酒店',
        actor: strangers[2].name,
        archetype: strangers[2].archetype,
        imagePrompt: strangers[2].visualPrompt,
        title: `【江景落地窗 · 浴袍湿身】刚洗完澡滑落浴袍，在落地镜前骑乘摇到腿软全程无码`,
        uploader: '云顶匿名大神',
        duration: '16:52',
        views: '21.9万次观看',
        rating: '97%',
        quality: '4K HD',
        tags: ['落地窗', '浴袍', '骑乘', '高清实拍'],
        frames: pickFrames(4),
        comments: [],
      },
      {
        id: 'ph_seed_4',
        category: '精神小妹',
        actor: strangers[3].name,
        archetype: strangers[3].archetype,
        imagePrompt: strangers[3].visualPrompt,
        title: `【甜辣精神小妹 · 灰丝百褶】158娇小叛逆纹身小太妹，带着脐环和项圈被按在出租屋软榻狂顶`,
        uploader: '县城暗网频道',
        duration: '25:10',
        views: '42.6万次观看',
        rating: '99%',
        quality: '4K HD',
        tags: ['精神小妹', '灰丝', '纹身', '调教'],
        frames: pickFrames(6),
        comments: [{ user: '解放路老炮', time: '5分钟前', text: '这小太妹叫得太真实了，已转发给兄弟鉴定！' }],
      },
    ];
    return updatePhoneSocialState(scopeKey, (s) => {
      if (s.porn.videos.length === 0) s.porn.videos = seed;
      return s;
    });
  }

  // ==================== 1. 1:1 复刻 X / Twitter ====================
  function renderTwitterApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = ensureTwitterSeed(model, scopeKey);
    const cfg = getPhoneImageGenConfig(scopeKey);
    const filter = visibleCast();
    if(model.centerPost)twDetailId=model.centerPost;
    const tweets = (st.twitter.tweets || []).filter((t) => !filter?.blocked(t) && !filter?.hit(t.author));
    const likedSet = new Set(st.twitter.likedIds || []);
    const bookSet = new Set(st.twitter.bookmarkedIds || []);
    const placeName = model?.statusBar?.placeName || '金河县';

    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-twitter', dataset: { nativeApp: 'twitter' } });

    async function refreshTwitterAi() {
      if (twBusy) return;
      twBusy = true;
      rerender();
      try {
        const styleObj = PHONE_STYLE_PRESETS.find((x) => x.id === cfg.stylePreset) || PHONE_STYLE_PRESETS[0];
        const res = await api?.phone?.generateSocialAppFeed?.({
          appId: 'twitter',
          count: cfg.batchCount,
          stylePreset: styleObj.label,
          customPrompt: buildCustomPromptFor(scopeKey, 'twitter'),
        });
        if (!alive()) return;
        if (!res?.ok) {
          onToast(res?.error?.message || 'AI 刷新 X 推文失败', 'error');
          return;
        }
        const list = res.data?.payload?.tweets || res.data?.payload?.posts || [];
        if (list.length > 0) {
          const fallbackPool = pickAnyR2Photos({ preferTier: 'ecchi', count: Math.max(8, list.length * 2) });
          const mapped = list.map((t, i) => {
            const author = String(t.author || STRANGER_PERSONAS[i % STRANGER_PERSONAS.length].name).trim();
            const isPreset = Boolean(resolveCountyBuiltinPortrait(author));
            const tierHint = String(t.tierHint || 'ecchi');
            const photos = isPreset
              ? pickGirlR2Photos(author, { preferTier: tierHint, count: 2 })
              : [fallbackPool[i % Math.max(1, fallbackPool.length)]].filter(Boolean);
            return {
              id: `tw_ai_${Date.now()}_${i}`,
              author,
              handle: String(t.handle || `@${author.slice(0, 8)}_${10 + i}`),
              archetype: String(t.archetype || '外网黄推福利博主'),
              imagePrompt: String(t.imagePrompt || ''),
              avatar: isPreset ? resolveCountyBuiltinPortrait(author) : (photos[0] || ''),
              verified: true,
              isSensitive: true,
              timeLabel: String(t.timeLabel || '刚刚'),
              content: String(t.content || ''),
              photos,
              repliesCount: Number(t.repliesCount) || 42,
              retweets: Number(t.retweets) || 78,
              likes: Number(t.likes) || 980,
              views: String(t.views || '3.8万'),
              replies: Array.isArray(t.replies) ? t.replies : [],
            };
          });
          if (cfg.mode === 'auto_ai') {
            for (const item of mapped.slice(0, Math.min(2, mapped.length))) {
              const g = await generatePhoneAppImage({
                api,
                scopeKey,
                appLabel: 'X 黄推福利自拍',
                actorName: item.author,
                caption: item.content,
                imagePrompt: item.imagePrompt,
                placeName,
              });
              if (alive() && g.ok) {
                item.photos = [g.data.url];
                if (!item.avatar) item.avatar = g.data.url;
              }
            }
          }
          updatePhoneSocialState(scopeKey, (s) => {
            s.twitter.tweets = [...mapped, ...(s.twitter.tweets || [])].slice(0, 32);
            return s;
          });
          onToast(`已按自定义设定刷出 ${mapped.length} 条全新 X 推文`, 'info');
        }
      } finally {
        twBusy = false;
        rerender();
      }
    }

    async function openComposeTweetSheet() {
      const inp = await openInputSheet(wrap, {
        title: '发布新推文（X）',
        subtitle: '发完可一键现画配图、转发微信或等网友回复',
        fields: [{ key: 'content', label: '推文内容', multiline: true, rows: 3, placeholder: '晒车、深夜暗语、约拍或带 #金河同城 #黄推…' }],
        confirmText: '发布',
      });
      if (!inp?.content || !alive()) return;
      const nt = {
        id: `tw_me_${Date.now()}`,
        author: '我',
        handle: `@${String(loadPhoneSocialState(scopeKey)?.twitter?.myHandle || loadPhoneSocialState(scopeKey)?.ins?.myHandle || 'jinhe_boss').replace(/^@+/, '')}`,
        verified: true,
        isSensitive: false,
        timeLabel: '刚刚',
        content: inp.content,
        photos: [],
        repliesCount: 0,
        retweets: 1,
        likes: 6,
        views: '420',
        replies: [],
        isMine: true,
      };
      updatePhoneSocialState(scopeKey, (s) => { s.twitter.tweets.unshift(nt); return s; });
      twDetailId = nt.id;
      rerender();
    }

    function renderTweetCard(tw, isDetail = false) {
      const liked = likedSet.has(tw.id);
      const booked = bookSet.has(tw.id);
      const av = tw.avatar || resolveCountyBuiltinPortrait(tw.author);
      const photos = (tw.photos || []).filter(Boolean);
      const isGen = genBusyIds.has(tw.id);

      return h(doc, 'article', { className: 'jh-tw-card' }, [
        h(doc, 'div', { className: 'jh-tw-row' }, [
          av ? h(doc, 'img', { src: av, alt: tw.author, className: 'jh-tw-av' }) : h(doc, 'span', { className: 'jh-tw-av is-fallback', text: tw.author.slice(0, 1) }),
          h(doc, 'div', { className: 'jh-tw-main' }, [
            h(doc, 'div', { className: 'jh-tw-head' }, [
              h(doc, 'strong', { text: tw.author }),
              tw.verified ? h(doc, 'span', { className: 'jh-tw-bluev', text: '✓' }) : null,
              h(doc, 'span', { className: 'jh-tw-handle', text: `${tw.handle || ''} · ${tw.timeLabel || ''}` }),
              tw.archetype ? h(doc, 'span', { className: 'jh-archetype-chip', text: tw.archetype }) : null,
            ]),
            h(doc, 'p', {
              className: 'jh-tw-text',
              text: tw.content,
              onClick: () => { if (!isDetail) { twDetailId = tw.id; rerender(); } },
            }),
            photos.length > 0
              ? h(doc, 'div', { className: `jh-media-grid is-cnt-${Math.min(4, photos.length)}` }, photos.slice(0, 4).map((u) =>
                  h(doc, 'img', { src: u, alt: tw.author, className: 'jh-media-full-img', loading: 'lazy', onClick: () => openImageLightbox(u, `${tw.author} · X 推文配图`) }),
                ))
              : null,
            h(doc, 'div', { className: 'jh-tw-ops' }, [
              h(doc, 'button', { type: 'button', className: 'jh-tw-op', text: `评 ${tw.repliesCount || 0}`, onClick: () => { twDetailId = tw.id; rerender(); } }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-tw-op',
                text: '转微信',
                onClick: () => openForwardToWechatSheet(wrap, {
                  api,
                  model,
                  scopeKey,
                  platform: 'X 推特',
                  author: tw.author,
                  title: tw.content.slice(0, 60),
                  preview: tw.content,
                  imageUrl: photos[0] || '',
                  onToast,
                  onFillInput,
                  onOpenWechatThread,
                }),
              }),
              h(doc, 'button', {
                type: 'button',
                className: `jh-tw-op${liked ? ' is-liked' : ''}`,
                text: `赞 ${(tw.likes || 0) + (liked ? 1 : 0)}`,
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.twitter.likedIds || []);
                    if (set.has(tw.id)) set.delete(tw.id);
                    else set.add(tw.id);
                    s.twitter.likedIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: `jh-tw-op${booked ? ' is-liked' : ''}`,
                text: booked ? '已藏' : '书签',
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.twitter.bookmarkedIds || []);
                    if (set.has(tw.id)) set.delete(tw.id);
                    else set.add(tw.id);
                    s.twitter.bookmarkedIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-tw-op is-gen',
                disabled: isGen,
                text: isGen ? '生图中…' : '现画',
                onClick: () => runInlineImageGen({
                  scopeKey,
                  itemId: tw.id,
                  appLabel: 'X 黄推福利图',
                  actorName: tw.isMine ? '' : tw.author,
                  caption: tw.content,
                  imagePrompt: tw.imagePrompt || '',
                  placeName,
                  onApply: (url) => updatePhoneSocialState(scopeKey, (s) => {
                    const target = s.twitter.tweets.find((x) => x.id === tw.id);
                    if (target) {
                      target.photos = [url, ...(target.photos || [])].slice(0, 4);
                      if (!target.avatar) target.avatar = url;
                    }
                    return s;
                  }),
                  rerender,
                }),
              }),
            ]),
          ]),
        ]),
      ]);
    }

    if (twDetailId) {
      const tw = tweets.find((x) => x.id === twDetailId);
      if (!tw) twDetailId = '';
      else {
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-tw-brand-bar' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← X', onClick: () => { twDetailId = ''; rerender(); } }),
            h(doc, 'strong', { text: 'Post' }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '转发到微信',
              onClick: () => openForwardToWechatSheet(wrap, {
                api,
                model,
                scopeKey,
                platform: 'X 推特',
                author: tw.author,
                title: tw.content.slice(0, 60),
                preview: tw.content,
                imageUrl: tw.photos?.[0] || '',
                onToast,
                onFillInput,
                onOpenWechatThread,
              }),
            }),
          ]),
        );
        const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
        scroll.appendChild(renderTweetCard(tw, true));
        for (const r of [...(tw.replies||[]),...repliesFor(model,'app_twitter',tw.id)]) {
          scroll.appendChild(
            h(doc, 'div', { className: 'jh-tw-reply-row' }, [
              h(doc, 'strong', { text: `${r.user} ` }),
              h(doc, 'span', { className: 'jh-tw-handle', text: r.handle || '' }),
              h(doc, 'p', { className: 'jh-tw-text', text: r.text }),
            ]),
          );
        }
        wrap.appendChild(scroll);

        const rInp = h(doc, 'input', { type: 'text', className: 'jh-wx-input', placeholder: 'Post your reply…' });
        const sendR = async (askAi) => {
          const val = String(rInp.value || '').trim();
          if (!val && !askAi) return;
          if (val) {
            updatePhoneSocialState(scopeKey, (s) => {
              const t = s.twitter.tweets.find((x) => x.id === tw.id);
              const myTwHandle = `@${String(s.twitter?.myHandle || s.ins?.myHandle || 'jinhe_boss').replace(/^@+/, '')}`;
              if (t) {
                t.replies = [...(t.replies || []), { user: '我', handle: myTwHandle, text: val }];
                t.repliesCount = (t.repliesCount || 0) + 1;
              }
              return s;
            });
            rInp.value = '';
            if(!askAi)await exchange(api,model,'app_twitter',tw.id,tw.author,val,alive,onToast,tw.content);
            if(!alive())return;
            rerender();
          }
          if (askAi && !twBusy) {
            twBusy = true;
            rerender();
            try {
              const res = await api?.phone?.generateSocialAppFeed?.({
                appId: 'weibo_reply',
                targetActor: tw.isMine ? '' : tw.author,
                topic: tw.content.slice(0, 40),
                userAction: val ? `玩家在 X 推文下回复：「${val}」` : `玩家刚发推文：「${tw.content}」`,
              });
              if (alive() && res?.ok && Array.isArray(res.data?.payload?.replies)) {
                updatePhoneSocialState(scopeKey, (s) => {
                  const t = s.twitter.tweets.find((x) => x.id === tw.id);
                  if (t) {
                    t.replies = [
                      ...(t.replies || []),
                      ...res.data.payload.replies.map((r) => ({ user: String(r.user || tw.author), handle: r.isAuthor ? tw.handle : '@x_user', text: String(r.text || '') })),
                    ];
                  }
                  return s;
                });
              }
            } finally {
              twBusy = false;
              rerender();
            }
          }
        };
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-wx-compose-row jh-wb-cmt-dock' }, [
            rInp,
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '回推', onClick: () => sendR(false) }),
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary', disabled: twBusy, text: '等翻牌', onClick: () => sendR(true) }),
          ]),
        );
        return wrap;
      }
    }

    // 真实 X 顶栏：居中 X Logo + 右侧条数快选与刷新 + 下方蓝色下划线标签
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-tw-brand-bar' }, [
        h(doc, 'span', { className: 'jh-tw-me-dot', text: '我' }),
        h(doc, 'strong', { className: 'jh-tw-logo', text: '𝕏' }),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          makeBatchPill(doc, scopeKey, rerender),
          h(doc, 'button', { type: 'button', className: 'jh-tw-refresh-btn', disabled: twBusy, text: twBusy ? '刷推中…' : 'AI刷推', onClick: refreshTwitterAi }),
        ]),
      ]),
    );
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-tw-underline-tabs' }, [
        ['foryou', 'For you'],
        ['ecchi', '福利黄推'],
        ['bookmarked', 'Bookmarks'],
      ].map(([id, label]) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-tw-utab${twTab === id ? ' is-active' : ''}`,
          text: label,
          onClick: () => { twTab = id; rerender(); },
        }),
      )),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
    const list = twTab === 'bookmarked'
      ? tweets.filter((t) => bookSet.has(t.id))
      : twTab === 'ecchi'
        ? tweets.filter((t) => t.isSensitive || (t.photos && t.photos.length > 0))
        : tweets;
    for (const tw of list) scroll.appendChild(renderTweetCard(tw));
    wrap.appendChild(scroll);

    // 真实 X 右下角悬浮蓝色 + 发推 FAB
    wrap.appendChild(
      h(doc, 'button', {
        type: 'button',
        className: 'jh-tw-fab',
        title: '发布新推文',
        text: '+',
        onClick: openComposeTweetSheet,
      }),
    );
    return wrap;
  }

  // ==================== 2. 1:1 复刻 Instagram ====================
  function renderInsApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = ensureInsSeed(model, scopeKey);
    const cfg = getPhoneImageGenConfig(scopeKey);
    const filter = visibleCast();
    const posts = (st.ins.posts || []).filter((p) => !filter?.blocked(p) && !filter?.hit(p.author));
    const likedSet = new Set(st.ins.likedIds || []);
    const savedSet = new Set(st.ins.savedIds || []);
    const viewedStories = new Set(st.ins.viewedStories || []);
    const placeName = model?.statusBar?.placeName || '金河县';

    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-ins', dataset: { nativeApp: 'ins' } });

    if (insActiveStory) {
      const s = insActiveStory;
      const fallbackPics = pickAnyR2Photos({ preferTier: 'ecchi', count: 6 });
      const curPic = s.customUrl || fallbackPics[insPhotoIdx % Math.max(1, fallbackPics.length)] || s.avatar;
      const storyBusyId = `story_${s.name}`;
      wrap.appendChild(
        h(doc, 'div', { className: 'jh-ins-story-viewer' }, [
          h(doc, 'div', { className: 'jh-ins-story-progress' }, [h(doc, 'span', {})]),
          h(doc, 'img', { src: curPic, alt: s.name, className: 'jh-ins-story-bg', onClick: () => { insPhotoIdx += 1; rerender(); } }),
          h(doc, 'div', { className: 'jh-ins-story-top' }, [
            h(doc, 'strong', { text: `${s.handle} · ${s.archetype || '24h Story'}` }),
            h(doc, 'button', { type: 'button', className: 'jh-dy-close-x', text: '×', onClick: () => { insActiveStory = null; rerender(); } }),
          ]),
          h(doc, 'div', { className: 'jh-ins-story-foot' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '下一张', onClick: () => { s.customUrl = ''; insPhotoIdx += 1; rerender(); } }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              disabled: genBusyIds.has(storyBusyId),
              text: genBusyIds.has(storyBusyId) ? '现画快拍中…' : '现画限时快拍',
              onClick: () => runInlineImageGen({
                scopeKey,
                itemId: storyBusyId,
                appLabel: 'Instagram 深夜限时快拍',
                actorName: s.name,
                caption: `${s.name}（${s.archetype || ''}）深夜微醺限时快拍`,
                imagePrompt: s.visualPrompt || '',
                placeName,
                onApply: (url) => { s.customUrl = url; },
                rerender,
              }),
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '转发微信',
              onClick: () => openForwardToWechatSheet(wrap, {
                api,
                model,
                scopeKey,
                platform: 'Instagram 快拍',
                author: s.name,
                title: `${s.handle} 的深夜限时快拍`,
                preview: s.archetype || 'Instagram 限时快拍',
                imageUrl: curPic,
                onToast,
                onFillInput,
                onOpenWechatThread,
              }),
            }),
          ]),
        ]),
      );
      return wrap;
    }

    // 真实 Instagram 顶栏
    const myInsHandle = String(st.ins?.myHandle || 'jinhe_boss').trim() || 'jinhe_boss';
    const triggerInsModelReplies = async (postObj, { userComment = '', isNewPost = false } = {}) => {
      if (!postObj || !alive()) return;
      const availGirls = getCandidateGirls(model).filter((g) => !filter?.hit(g.name));
      const responders = [];
      if (!postObj.isMine && postObj.author && postObj.author !== '我' && !filter?.hit(postObj.author)) {
        responders.push({
          actorId: (model?.countyPhone?.people || []).find((x) => x.name === postObj.author)?.id || '',
          name: postObj.author,
        });
      }
      if (isNewPost || responders.length === 0) {
        const shuffled = [...availGirls].sort((a, b) => (b.present ? 1 : 0) - (a.present ? 1 : 0) || (b.affinity || 0) - (a.affinity || 0));
        for (const g of shuffled.slice(0, isNewPost ? 2 : 1)) {
          if (!responders.some((r) => r.name === g.name)) {
            responders.push({
              actorId: (model?.countyPhone?.people || []).find((x) => x.name === g.name)?.id || '',
              name: g.name,
            });
          }
        }
      }
      if (responders.length === 0) {
        responders.push({ actorId: '', name: '林雅琪' });
      }
      onToast(isNewPost ? '动态已发出，正在召唤模型实时互动回复…' : '评论已发出，正在等待模型回复…', 'info');
      let gotAny = false;
      for (const target of responders) {
        if (!alive()) return;
        let replyText = '';
        if (typeof api?.phone?.generateNpcCommentReply === 'function') {
          const aiRep = await api.phone.generateNpcCommentReply({
            actorId: target.actorId,
            actorName: target.name,
            postAuthor: postObj.isMine ? myInsHandle : (postObj.handle || postObj.author),
            postText: postObj.caption || '',
            userComment: userComment || (isNewPost ? `我刚在 Instagram 发了新动态：「${postObj.caption}」（地点：${postObj.location || placeName}）` : ''),
            existingComments: (postObj.comments || []).slice(0, 6).map((c) => ({ who: c.user, text: c.text })),
            platformName: 'Instagram',
            isPublicPlatform: true,
          }).catch(() => null);
          if (aiRep?.ok && aiRep.data?.reply) {
            replyText = String(aiRep.data.reply).trim();
          }
        }
        if (!replyText) {
          const fallbackPool = isNewPost
            ? [`刷到你新动态了，${postObj.location || placeName}这会儿氛围不错嘛`, `半夜发 Ins 不带我一起？等会儿私聊找你`]
            : [`刚看到你的评论，你嘴是真甜哈哈`, `记住了，下次碰面可别装不认识`];
          replyText = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
        }
        if (!alive()) return;
        updatePhoneSocialState(scopeKey, (s) => {
          const targetPost = (s.ins.posts || []).find((x) => x.id === postObj.id);
          if (targetPost) {
            targetPost.comments = [{ user: target.name, text: replyText }, ...(targetPost.comments || [])].slice(0, 30);
            targetPost.likes = (targetPost.likes || 0) + (isNewPost ? 3 : 1);
          }
          return s;
        });
        gotAny = true;
        rerender();
      }
      if (gotAny && alive()) {
        onToast(`收到 ${responders.map((r) => r.name).join('、')} 的 Instagram 新回复`, 'info');
      }
    };
    const openInsHandleEditor = async () => {
      const inp = await openInputSheet(wrap, {
        title: '自定义我的 Instagram 昵称',
        fields: [
          { key: 'handle', label: '账号昵称（显示在所有自己发的帖子上）', value: myInsHandle, placeholder: '例如：jinhe_nights / 你的专属昵称' },
        ],
        confirmText: '保存昵称',
      });
      const nextHandle = String(inp?.handle || '').trim().replace(/^@+/, '').slice(0, 28);
      if (!nextHandle || !alive()) return;
      updatePhoneSocialState(scopeKey, (s) => {
        s.ins.myHandle = nextHandle;
        for (const post of s.ins.posts || []) {
          if (post.isMine) post.handle = nextHandle;
        }
        return s;
      });
      onToast(`Instagram 昵称已更新为 ${nextHandle}`, 'info');
      rerender();
    };
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-ins-topbar' }, [
        h(doc, 'strong', { className: 'jh-ins-logo', text: 'Instagram' }),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          makeBatchPill(doc, scopeKey, rerender),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '改昵称',
            title: `当前昵称：${myInsHandle}（点击自定义）`,
            onClick: openInsHandleEditor,
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            text: '+ 发帖',
            onClick: async () => {
              const inp = await openInputSheet(wrap, {
                title: '发布 Instagram 大片',
                fields: [
                  { key: 'handle', label: '我的昵称', value: myInsHandle, placeholder: '自定义发帖昵称' },
                  { key: 'caption', label: '文案', multiline: true, rows: 2, placeholder: 'Midnight glow in Jianglan…' },
                  { key: 'location', label: '地点', value: `Jianglan · ${placeName}` },
                ],
                confirmText: '发布',
              });
              if (!inp?.caption || !alive()) return;
              const chosenHandle = String(inp.handle || myInsHandle).trim().replace(/^@+/, '').slice(0, 28) || myInsHandle;
              const np = {
                id: `ins_me_${Date.now()}`,
                author: '我',
                handle: chosenHandle,
                location: inp.location || placeName,
                timeLabel: 'JUST NOW',
                caption: inp.caption,
                photos: [],
                likes: 26,
                comments: [],
                isMine: true,
              };
              updatePhoneSocialState(scopeKey, (s) => {
                s.ins.myHandle = chosenHandle;
                for (const post of s.ins.posts || []) {
                  if (post.isMine) post.handle = chosenHandle;
                }
                s.ins.posts.unshift(np);
                return s;
              });
              rerender();
              await exchange(api,model,'app_ins',np.id,'我',np.caption,alive,onToast,np.caption);
              if (!alive()) return;
              await triggerInsModelReplies(np, { isNewPost: true });
            },
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            disabled: insBusy,
            text: insBusy ? '刷新中…' : 'AI刷Ins',
            onClick: async () => {
              if (insBusy) return;
              insBusy = true;
              rerender();
              try {
                const styleObj = PHONE_STYLE_PRESETS.find((x) => x.id === cfg.stylePreset) || PHONE_STYLE_PRESETS[0];
                const res = await api?.phone?.generateSocialAppFeed?.({
                  appId: 'ins',
                  count: cfg.batchCount,
                  stylePreset: styleObj.label,
                  customPrompt: buildCustomPromptFor(scopeKey, 'ins'),
                });
                if (!alive()) return;
                if (!res?.ok) return onToast(res?.error?.message || 'AI 刷新 Instagram 失败', 'error');
                const list = res.data?.payload?.posts || [];
                if (list.length > 0) {
                  const fallbackPool = pickAnyR2Photos({ preferTier: 'ecchi', count: Math.max(8, list.length * 2) });
                  const mapped = list.map((p, i) => {
                    const author = String(p.author || STRANGER_PERSONAS[(i + 4) % STRANGER_PERSONAS.length].name).trim();
                    const isPreset = Boolean(resolveCountyBuiltinPortrait(author));
                    const photos = isPreset
                      ? pickGirlR2Photos(author, { preferTier: String(p.tierHint || 'ecchi'), count: 3 })
                      : [fallbackPool[i % Math.max(1, fallbackPool.length)]].filter(Boolean);
                    return {
                      id: `ins_ai_${Date.now()}_${i}`,
                      author,
                      handle: String(p.handle || `${author.slice(0, 8)}.ig`),
                      archetype: String(p.archetype || '氛围感穿搭博主'),
                      imagePrompt: String(p.imagePrompt || ''),
                      avatar: isPreset ? resolveCountyBuiltinPortrait(author) : (photos[0] || ''),
                      location: String(p.location || `Jianglan · ${placeName}`),
                      timeLabel: String(p.timeLabel || 'JUST NOW'),
                      caption: String(p.caption || p.content || ''),
                      photos,
                      likes: Number(p.likes) || 1240,
                      comments: Array.isArray(p.comments) ? p.comments : [],
                    };
                  });
                  if (cfg.mode === 'auto_ai') {
                    for (const item of mapped.slice(0, Math.min(2, mapped.length))) {
                      const g = await generatePhoneAppImage({
                        api,
                        scopeKey,
                        appLabel: 'Instagram 氛围大片',
                        actorName: item.author,
                        caption: item.caption,
                        imagePrompt: item.imagePrompt,
                        placeName,
                      });
                      if (alive() && g.ok) {
                        item.photos = [g.data.url];
                        if (!item.avatar) item.avatar = g.data.url;
                      }
                    }
                  }
                  updatePhoneSocialState(scopeKey, (s) => {
                    s.ins.posts = [...mapped, ...(s.ins.posts || [])].slice(0, 32);
                    return s;
                  });
                  onToast(`已刷出 ${mapped.length} 条全新 Instagram 大片`, 'info');
                }
              } finally {
                insBusy = false;
                rerender();
              }
            },
          }),
        ]),
      ]),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });

    // Stories：以陌生多风格博主为主 + 少量熟人混合
    const storyPool = pickAnyR2Photos({ preferTier: 'ecchi', count: 12 });
    const storyActors = [
      ...STRANGER_PERSONAS.slice(0, 8).map((sp, idx) => ({
        name: sp.name,
        handle: sp.insHandle,
        archetype: sp.archetype,
        visualPrompt: sp.visualPrompt,
        avatar: storyPool[idx % Math.max(1, storyPool.length)] || '',
      })),
      ...getCandidateGirls(model).slice(0, 3).map((g) => ({
        name: g.name,
        handle: `${g.name}.official`,
        archetype: '同城熟人',
        visualPrompt: '',
        avatar: resolveCountyBuiltinPortrait(g.name),
      })),
    ];

    scroll.appendChild(
      h(doc, 'div', { className: 'jh-ins-stories' }, storyActors.map((sa) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-ins-story-pill${viewedStories.has(sa.name) ? ' is-seen' : ''}`,
          onClick: () => {
            insActiveStory = { ...sa };
            insPhotoIdx = 0;
            updatePhoneSocialState(scopeKey, (s) => {
              s.ins.viewedStories = [...new Set([...(s.ins.viewedStories || []), sa.name])];
              return s;
            });
            rerender();
          },
        }, [
          h(doc, 'span', { className: 'jh-ins-story-ring' }, [
            sa.avatar ? h(doc, 'img', { src: sa.avatar, alt: sa.name, loading: 'lazy' }) : null,
          ]),
          h(doc, 'span', { className: 'jh-ins-story-name', text: sa.name }),
        ]),
      )),
    );

    // 无左右边距全宽 4:5 大图信息流
    for (const p of posts) {
      const photos = (p.photos || []).filter(Boolean);
      const savedIdx = insPhotoIdxByPost.get(p.id) || 0;
      let idx = photos.length > 0 ? ((savedIdx % photos.length) + photos.length) % photos.length : 0;
      let curUrl = photos[idx] || '';
      const liked = likedSet.has(p.id);
      const saved = savedSet.has(p.id);
      const isGen = genBusyIds.has(p.id);
      const av = p.avatar || resolveCountyBuiltinPortrait(p.author);
      const postImgEl = curUrl
        ? h(doc, 'img', {
            src: curUrl,
            alt: p.author,
            className: 'jh-ins-media-full',
            loading: 'lazy',
            onClick: () => openImageLightbox(curUrl, `${p.author} · Instagram`),
          })
        : null;
      const nextPicBtn = photos.length > 1
        ? h(doc, 'button', {
            type: 'button',
            className: 'jh-ins-next-pic',
            text: `${idx + 1}/${photos.length} 下一张`,
            onClick: (ev) => {
              ev.stopPropagation();
              idx = (idx + 1) % photos.length;
              insPhotoIdxByPost.set(p.id, idx);
              curUrl = photos[idx] || '';
              if (postImgEl && curUrl) postImgEl.src = curUrl;
              nextPicBtn.textContent = `${idx + 1}/${photos.length} 下一张`;
            },
          })
        : null;

      scroll.appendChild(
        h(doc, 'article', { className: 'jh-ins-post',dataset:{socialPost:p.id} }, [
          h(doc, 'div', { className: 'jh-ins-post-hd' }, [
            av ? h(doc, 'img', { src: av, alt: p.author, className: 'jh-ins-hd-av' }) : h(doc, 'span', { className: 'jh-ins-hd-av is-fallback', text: p.author.slice(0, 1) }),
            h(doc, 'div', { className: 'jh-ins-hd-meta' }, [
              h(doc, 'strong', {
                text: p.isMine ? (myInsHandle || p.handle || p.author) : (p.handle || p.author),
                title: p.isMine ? '点击自定义我的 Instagram 昵称' : '',
                style: p.isMine ? 'cursor:pointer;text-decoration:underline dotted rgba(255,255,255,0.45);' : '',
                onClick: p.isMine ? openInsHandleEditor : undefined,
              }),
              h(doc, 'span', { text: `${p.location || 'Jianglan'}${p.archetype ? ` · ${p.archetype}` : ''}` }),
            ]),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              disabled: isGen,
              text: isGen ? '生图中…' : '现画大片',
              onClick: () => runInlineImageGen({
                scopeKey,
                itemId: p.id,
                appLabel: 'Instagram 4:5 擦边大片',
                actorName: p.isMine ? '' : p.author,
                caption: p.caption,
                imagePrompt: p.imagePrompt || '',
                placeName: p.location || placeName,
                onApply: (url) => updatePhoneSocialState(scopeKey, (s) => {
                  const target = s.ins.posts.find((x) => x.id === p.id);
                  if (target) {
                    target.photos = [url, ...(target.photos || [])].slice(0, 4);
                    if (!target.avatar) target.avatar = url;
                  }
                  return s;
                }),
                rerender,
              }),
            }),
          ]),
          postImgEl
            ? h(doc, 'div', { className: 'jh-ins-media-wrap' }, [
                postImgEl,
                nextPicBtn,
              ])
            : null,
          h(doc, 'div', { className: 'jh-ins-action-bar' }, [
            h(doc, 'div', { className: 'jh-row-actions' }, [
              h(doc, 'button', {
                type: 'button',
                className: `jh-ins-icon-btn${liked ? ' is-liked' : ''}`,
                text: liked ? '♥ 已赞' : '♡ 赞',
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.ins.likedIds || []);
                    if (set.has(p.id)) set.delete(p.id);
                    else set.add(p.id);
                    s.ins.likedIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-ins-icon-btn',
                text: '转发微信',
                onClick: () => openForwardToWechatSheet(wrap, {
                  api,
                  model,
                  scopeKey,
                  platform: 'Instagram',
                  author: p.author,
                  title: p.caption.slice(0, 56),
                  preview: p.caption,
                  imageUrl: curUrl,
                  onToast,
                  onFillInput,
                  onOpenWechatThread,
                }),
              }),
            ]),
            h(doc, 'button', {
              type: 'button',
              className: `jh-ins-icon-btn${saved ? ' is-liked' : ''}`,
              text: saved ? '已收藏' : '收藏',
              onClick: () => {
                updatePhoneSocialState(scopeKey, (s) => {
                  const set = new Set(s.ins.savedIds || []);
                  if (set.has(p.id)) set.delete(p.id);
                  else set.add(p.id);
                  s.ins.savedIds = [...set];
                  return s;
                });
                rerender();
              },
            }),
          ]),
          h(doc, 'div', { className: 'jh-ins-post-body' }, [
            h(doc, 'strong', { className: 'jh-ins-likes-cnt', text: `${((p.likes || 0) + (liked ? 1 : 0)).toLocaleString()} likes` }),
            h(doc, 'p', { className: 'jh-wb-text', text: `${p.handle || p.author}  ${p.caption}` }),
            h(doc, 'div', { className: 'jh-row-actions', style: 'margin:4px 0;' }, [
              h(doc,'button',{type:'button',className:'jh-btn jh-btn-xs',text:'写评论',onClick:async()=>{
                const input=await openInputSheet(wrap,{title:'评论这张照片',fields:[{key:'text',label:'评论内容'}],confirmText:'发评论'});
                const val=String(input?.text||'').trim();
                if(!val||!alive())return;
                updatePhoneSocialState(scopeKey,s=>{
                  const post=s.ins.posts.find(x=>x.id===p.id);
                  if(post)post.comments=[{user:myInsHandle,text:val},...(post.comments||[])].slice(0,30);
                  return s;
                });
                rerender();
                await exchange(api,model,'app_ins',p.id,p.author,val,alive,onToast,p.caption);
                if (!alive()) return;
                await triggerInsModelReplies(p, { userComment: val, isNewPost: false });
              }}),
              h(doc,'button',{type:'button',className:'jh-btn jh-btn-xs jh-btn-ghost',text:'唤AI来评',onClick:async()=>{
                await triggerInsModelReplies(p, { isNewPost: Boolean(p.isMine) });
              }}),
            ]),
            ...[...repliesFor(model,'app_ins',p.id).reverse().slice(0,4),...(p.comments||[]).slice(0,6)].map((c) =>
              h(doc, 'div', { className: 'jh-wb-reply-line' }, [
                h(doc, 'strong', { text: `${c.user} ` }),
                h(doc, 'span', { text: c.text }),
              ]),
            ),
          ]),
        ]),
      );
    }

    wrap.appendChild(scroll);
    return wrap;
  }

  // ==================== 3. 1:1 复刻黑橙成人影院 JinheHub ====================
  function renderPornApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = ensurePornSeed(model, scopeKey);
    const cfg = getPhoneImageGenConfig(scopeKey);
    const filter = visibleCast();
    const videos = (st.porn.videos || []).filter((v) => !filter?.blocked(v) && !filter?.hit(v.actor));
    const likedSet = new Set(st.porn.likedIds || []);
    const favSet = new Set(st.porn.favIds || []);
    const placeName = model?.statusBar?.placeName || '金河县';

    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-porn', dataset: { nativeApp: 'porn' } });

    if (pornDetailId) {
      const vid = videos.find((v) => v.id === pornDetailId);
      if (!vid) pornDetailId = '';
      else {
        const frames = (vid.frames || []).filter(Boolean);
        const safeIdx = frames.length > 0 ? ((pornFrameIdx % frames.length) + frames.length) % frames.length : 0;
        const curFrame = frames[safeIdx] || '';
        const liked = likedSet.has(vid.id);
        const faved = favSet.has(vid.id);
        const isGen = genBusyIds.has(vid.id);
        const pct = Math.round(((safeIdx + 1) / Math.max(1, frames.length)) * 100);

        wrap.appendChild(
          h(doc, 'div', { className: 'jh-ph-topbar' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 首页', onClick: () => { pornDetailId = ''; rerender(); } }),
            h(doc, 'div', { className: 'jh-ph-logo' }, [h(doc, 'span', { text: 'Jinhe' }), h(doc, 'b', { text: 'Hub' })]),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-ph-orange-btn',
              disabled: isGen,
              text: isGen ? '现画4K中…' : '现画4K剧照',
              onClick: () => runInlineImageGen({
                scopeKey,
                itemId: vid.id,
                appLabel: '暗网私密影院 4K 剧照',
                actorName: vid.actor,
                caption: vid.title,
                imagePrompt: vid.imagePrompt || '',
                placeName,
                tierOverride: 'nsfw',
                onApply: (url) => updatePhoneSocialState(scopeKey, (s) => {
                  const target = s.porn.videos.find((x) => x.id === vid.id);
                  if (target) target.frames = [url, ...(target.frames || [])].slice(0, 6);
                  pornFrameIdx = 0;
                  return s;
                }),
                rerender,
              }),
            }),
          ]),
        );

        const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
        scroll.appendChild(
          h(doc, 'div', { className: 'jh-ph-player' }, [
            curFrame ? h(doc, 'img', { src: curFrame, alt: vid.title, className: 'jh-ph-player-full', onClick: () => openImageLightbox(curFrame, vid.title) }) : null,
            h(doc, 'span', { className: 'jh-ph-hd-badge', text: vid.quality || '4K HD' }),
            h(doc, 'span', { className: 'jh-ph-dur-badge', text: vid.duration || '18:00' }),
            h(doc, 'div', { className: 'jh-ph-timeline-track' }, [h(doc, 'span', { className: 'jh-ph-timeline-fill', style: `width:${pct}%` })]),
            frames.length > 1
              ? h(doc, 'div', { className: 'jh-ph-scrub-bar' }, [
                  h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '上一帧', onClick: () => { pornFrameIdx -= 1; rerender(); } }),
                  h(doc, 'span', { text: `关键帧 ${safeIdx + 1} / ${frames.length}` }),
                  h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '下一帧', onClick: () => { pornFrameIdx += 1; rerender(); } }),
                ])
              : null,
          ]),
        );

        scroll.appendChild(
          h(doc, 'div', { className: 'jh-ph-detail-body' }, [
            h(doc, 'h4', { className: 'jh-ph-title', text: vid.title }),
            h(doc, 'div', { className: 'jh-ph-meta-line', text: `${vid.views || '10万+'} · 好评 ${vid.rating || '98%'} · ${vid.uploader || '暗网频道'}` }),
            h(doc, 'div', { className: 'jh-ph-rating-bar' }, [h(doc, 'span', { style: `width:${parseInt(vid.rating, 10) || 98}%` })]),
            h(doc, 'div', { className: 'jh-xhs-tags' }, (vid.tags || []).map((t) => h(doc, 'span', { text: t }))),
            h(doc, 'div', { className: 'jh-row-actions' }, [
              h(doc, 'button', {
                type: 'button',
                className: `jh-btn jh-btn-xs${liked ? ' jh-btn-primary' : ''}`,
                text: liked ? '已顶' : '顶一个',
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.porn.likedIds || []);
                    if (set.has(vid.id)) set.delete(vid.id);
                    else set.add(vid.id);
                    s.porn.likedIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: `jh-btn jh-btn-xs${faved ? ' jh-btn-primary' : ''}`,
                text: faved ? '已收片单' : '收藏片单',
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.porn.favIds || []);
                    if (set.has(vid.id)) set.delete(vid.id);
                    else set.add(vid.id);
                    s.porn.favIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-ph-orange-btn',
                text: '转发视频到微信',
                onClick: () => openForwardToWechatSheet(wrap, {
                  api,
                  model,
                  scopeKey,
                  platform: 'JinheHub 影院',
                  author: vid.uploader || vid.actor || '暗网频道',
                  title: vid.title,
                  preview: `${vid.duration} · ${vid.views}`,
                  imageUrl: curFrame,
                  onToast,
                  onFillInput,
                  onOpenWechatThread,
                }),
              }),
            ]),
            h(doc, 'div', { className: 'jh-wb-section-bar', text: `评论区 (${(vid.comments || []).length})` }),
            ...(vid.comments || []).map((c) =>
              h(doc, 'div', { className: 'jh-wb-cmt-card' }, [
                h(doc, 'strong', { text: `${c.user} · ${c.time || '刚刚'}` }),
                h(doc, 'p', { className: 'jh-wb-text', text: c.text }),
              ]),
            ),
          ]),
        );
        wrap.appendChild(scroll);

        const pInp = h(doc, 'input', { type: 'text', className: 'jh-wx-input', placeholder: '评论求片名、认场景或打分…' });
        const sendPC = () => {
          const val = String(pInp.value || '').trim();
          if (!val) return;
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.porn.videos.find((x) => x.id === vid.id);
            if (target) target.comments = [{ user: '我', time: '刚刚', text: val }, ...(target.comments || [])];
            return s;
          });
          pInp.value = '';
          rerender();
        };
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-wx-compose-row jh-wb-cmt-dock' }, [
            pInp,
            h(doc, 'button', { type: 'button', className: 'jh-ph-orange-btn', text: '发评', onClick: sendPC }),
          ]),
        );
        return wrap;
      }
    }

    wrap.appendChild(
      h(doc, 'div', { className: 'jh-ph-topbar' }, [
        h(doc, 'div', { className: 'jh-ph-logo' }, [h(doc, 'span', { text: 'Jinhe' }), h(doc, 'b', { text: 'Hub' })]),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          makeBatchPill(doc, scopeKey, rerender),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-ph-orange-btn',
            disabled: pornBusy,
            text: pornBusy ? '上新中…' : 'AI刷暗网新片',
            onClick: async () => {
              if (pornBusy) return;
              pornBusy = true;
              rerender();
              try {
                const styleObj = PHONE_STYLE_PRESETS.find((x) => x.id === cfg.stylePreset) || PHONE_STYLE_PRESETS[0];
                const res = await api?.phone?.generateSocialAppFeed?.({
                  appId: 'porn',
                  topic: pornCat === '全部' ? '' : pornCat,
                  count: cfg.batchCount,
                  stylePreset: styleObj.label,
                  customPrompt: buildCustomPromptFor(scopeKey, 'porn'),
                });
                if (!alive()) return;
                if (!res?.ok) return onToast(res?.error?.message || 'AI 刷新暗网影院失败', 'error');
                const list = res.data?.payload?.videos || [];
                if (list.length > 0) {
                  const fallbackPool = pickAnyR2Photos({ preferTier: 'nsfw', count: Math.max(8, list.length * 2) });
                  const mapped = list.map((v, i) => {
                    const actor = String(v.actor || STRANGER_PERSONAS[(i + 6) % STRANGER_PERSONAS.length].name).trim();
                    const isPreset = Boolean(resolveCountyBuiltinPortrait(actor));
                    const frames = isPreset
                      ? pickGirlR2Photos(actor, { preferTier: 'nsfw', count: 3 })
                      : [fallbackPool[i % Math.max(1, fallbackPool.length)]].filter(Boolean);
                    return {
                      id: `ph_ai_${Date.now()}_${i}`,
                      category: String(v.category || '同城私密'),
                      actor,
                      archetype: String(v.archetype || '暗网新晋女主'),
                      imagePrompt: String(v.imagePrompt || ''),
                      title: String(v.title || '暗网流出4K高清未删减'),
                      uploader: String(v.uploader || '暗网匿名客'),
                      duration: String(v.duration || '19:24'),
                      views: String(v.views || '18.6万次观看'),
                      rating: String(v.rating || '98%'),
                      quality: '4K HD',
                      tags: Array.isArray(v.tags) ? v.tags : ['高清', '黑丝', '无码'],
                      frames,
                      comments: Array.isArray(v.comments) ? v.comments : [],
                    };
                  });
                  if (cfg.mode === 'auto_ai') {
                    for (const item of mapped.slice(0, Math.min(2, mapped.length))) {
                      const g = await generatePhoneAppImage({
                        api,
                        scopeKey,
                        appLabel: '暗网私密影院 4K 封面',
                        actorName: item.actor,
                        caption: item.title,
                        imagePrompt: item.imagePrompt,
                        placeName,
                        tierOverride: 'nsfw',
                      });
                      if (alive() && g.ok) item.frames = [g.data.url, ...(item.frames || [])].slice(0, 4);
                    }
                  }
                  updatePhoneSocialState(scopeKey, (s) => {
                    s.porn.videos = [...mapped, ...(s.porn.videos || [])].slice(0, 32);
                    return s;
                  });
                  pushPhoneNotification(scopeKey, { appId: 'app_porn', tag: 'JinheHub', title: `暗网影院上新 ${mapped.length} 部`, preview: mapped[0].title });
                  onToast(`已按设定上新 ${mapped.length} 部高清影片`, 'info');
                }
              } finally {
                pornBusy = false;
                rerender();
              }
            },
          }),
        ]),
      ]),
    );

    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-pills jh-xhs-cats' }, ['全部', '同城私密', '反差OL', '精神小妹', '豪车酒店', '我的片单'].map((c) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-gp-pill${pornCat === c ? ' is-active' : ''}`,
          text: c,
          onClick: () => { pornCat = c; rerender(); },
        }),
      )),
    );

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
    const list = videos.filter((v) => {
      if (pornCat === '我的片单') return favSet.has(v.id);
      if (pornCat !== '全部' && v.category !== pornCat) return false;
      return true;
    });
    for (const v of list) {
      const cov = v.frames?.[0] || '';
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-ph-card' }, [
          h(doc, 'div', { className: 'jh-ph-thumb-wrap', onClick: () => { pornDetailId = v.id; pornFrameIdx = 0; rerender(); } }, [
            cov ? h(doc, 'img', { src: cov, alt: v.title, className: 'jh-ph-thumb-full', loading: 'lazy' }) : null,
            h(doc, 'span', { className: 'jh-ph-hd-badge', text: v.quality || '4K HD' }),
            h(doc, 'span', { className: 'jh-ph-dur-badge', text: v.duration || '18:00' }),
          ]),
          h(doc, 'div', { className: 'jh-ph-card-info' }, [
            h(doc, 'strong', { text: v.title, onClick: () => { pornDetailId = v.id; pornFrameIdx = 0; rerender(); } }),
            h(doc, 'div', { className: 'jh-ph-card-foot' }, [
              h(doc, 'span', { text: `${v.uploader || '暗网频道'} · ${v.views || '10万+'} · ${v.rating || '98%'}` }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '转发微信',
                onClick: () => openForwardToWechatSheet(wrap, {
                  api,
                  model,
                  scopeKey,
                  platform: 'JinheHub 影院',
                  author: v.uploader || v.actor || '暗网频道',
                  title: v.title,
                  preview: `${v.duration} · ${v.views}`,
                  imageUrl: cov,
                  onToast,
                  onFillInput,
                  onOpenWechatThread,
                }),
              }),
            ]),
          ]),
        ]),
      );
    }
    wrap.appendChild(scroll);
    return wrap;
  }

  return {
    renderTwitterApp,
    renderInsApp,
    renderPornApp,
  };
}
