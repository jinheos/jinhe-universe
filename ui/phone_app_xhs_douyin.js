import {exchange,repliesFor} from './county_comments.js';
/**
 * 金河宇宙 OS 7.5 · 原汁原味深度互动「小红书」与「抖音 15 人直播/短视频」（纯 DOM，零 innerHTML）
 *
 * 深度特性：
 * 1. 全量按局按分支持久化在 core/phone_social_store.js，推进楼层零丢失；
 * 2. 小红书：4 分区 + 关键词搜索 + 多图滑动笔记详情（直连 3,271 张 R2 擦边/战服/日常图库）+ 评论翻牌 + 博主主页私信 + **读取真实车库豪车/名下房产发炫富打卡帖钓妹**；
 * 3. 抖音：补齐全部 15 位女主（含 DLC1 秦若微/顾清岚）+ 恢复新档 AI 弹幕口播 + **本场榜一大哥争夺与登顶私约彩蛋** + PK 氛围条 + R2 高清机位切换 + 同城短视频真实评论抽屉；
 * 4. 100% 兼容 verify_phone_apps.py 既有自动化断言（.jh-dy-viewers-pill / .jh-dy-icon-btn.is-heart / .is-gift / .jh-dy-gift-cell）。
 */

import {
  resolveCountyBuiltinPortrait,
  resolveCountyLiveMedia,
  saveCustomLiveMediaUrl,
} from '../core/county_portrait_pool.js';
import {
  loadPhoneSocialState,
  pushPhoneNotification,
  updatePhoneSocialState,
} from '../core/phone_social_store.js';
import { openImageLightbox } from './image_lightbox.js';
import { generatePhoneAppImage, getPhoneImageGenConfig } from '../core/phone_image_gen.js';
import { DEFAULT_APP_TEXT_PROMPTS, PHONE_STYLE_PRESETS } from '../core/phone_persona_pool.js';
import { openForwardToWechatSheet } from './phone_forward.js';
import { openInputSheet } from './phone_sheet.js';

const LIVE_ROOM_META_15 = Object.freeze({
  林雅琪: { title: '皇冠二楼包厢偷闲唠嗑', viewers: 342, likes: '1.8万', rank: '金河人气榜 No.2', rival: '皇冠张少', rivalScore: 188, speech: '“刚把二楼台球桌擦完，哥你进来了咋不说话嘛？刷个跑车我待会儿换套你点的战服给你看～”' },
  周雨柔: { title: '龙腾下班前吹风闲聊', viewers: 289, likes: '1.2万', rank: '温柔陪伴榜 No.4', rival: '老城李哥', rivalScore: 120, speech: '“刚换下工装歇口气，今晚雨有点凉，谢谢榜上哥哥送的小红心呀。”' },
  陈梦瑶: { title: '夜巴黎卡座摇骰子现场', viewers: 518, likes: '3.6万', rank: '金河热聊榜 No.1', rival: '滨河王总', rivalScore: 320, speech: '“卡座低消刚凑齐，懂事的大哥直接冲榜一，今晚来夜巴黎报我名字免开台费！”' },
  唐诗涵: { title: '解放路夜市试新衣', viewers: 264, likes: '9820', rank: '同城穿搭榜 No.5', rival: '江岚小陈', rivalScore: 98, speech: '“帮我挑挑这件黑吊带还是紧身针织好看呀？别光盯着领口看嘛！”' },
  苏梓萱: { title: '桥北深夜情感电台', viewers: 196, likes: '7410', rank: '深夜声控榜 No.6', rival: '夜听风', rivalScore: 88, speech: '“这么晚还没睡的哥哥在想谁呢？上榜一的话下播我发段专属语音给你听。”' },
  宋思媛: { title: '夜色清吧驻唱点歌台', viewers: 612, likes: '4.9万', rank: '金河才艺榜 No.1', rival: '云顶周少', rivalScore: 420, speech: '“今晚清吧人不多，刚调完一杯微醺特调。老规矩，榜一大哥直接点歌，下播留位。”' },
  韩予棠: { title: '金街炫完夜宵唠十块钱的', viewers: 311, likes: '1.4万', rank: '同城话痨榜 No.3', rival: '金街土豪', rivalScore: 138, speech: '“俺跟你们讲今天在金街碰到个贼帅的大哥！哎呀别瞎猜啦，快点点关注！”' },
  沈秀莲: { title: '居家听老歌聊家常', viewers: 174, likes: '6230', rank: '温婉生活榜 No.8', rival: '城东老刘', rivalScore: 76, speech: '“家里刚收拾完换了身宽松居家裙，开会儿播跟大家聊聊天，年轻人晚上少熬夜。”' },
  陆曼: { title: '雅韵琴行关门前弹一曲', viewers: 408, likes: '2.7万', rank: '国风乐器榜 No.2', rival: '墨客先生', rivalScore: 220, speech: '“琴行刚送走最后一名学生，拉上帘子给大家弹一首，摘了眼镜是不是不太习惯？”' },
  任小满: { title: '金河大桥机车夜骑直播', viewers: 445, likes: '2.9万', rank: '同城户外榜 No.2', rival: '鬼火队长', rivalScore: 198, speech: '“桥上风贼带劲！老铁们双击，谁敢坐我后座兜一圈金河环线？”' },
  许楠: { title: '皇冠晚班看店 · 教架杆', viewers: 472, likes: '3.1万', rank: '金河人气榜 No.3', rival: '洛阳老乡', rivalScore: 240, speech: '“二楼靠窗包厢刚空出来，黑丝刚换的新款。哥你来不来打两杆？俺手把手教你架杆。”' },
  邓阿桃: { title: '金街奶茶店关灯前自拍', viewers: 388, likes: '2.3万', rank: '同城甜妹榜 No.1', rival: '甜心守护', rivalScore: 168, speech: '“嘻嘻刚下晚班换了短卫衣，哥哥们看我新换的灰丝显不显腿长嘛～”' },
  赵小弦: { title: '青禾照相馆深夜修图吐槽', viewers: 531, likes: '3.8万', rank: '同城颜值榜 No.1', rival: '镜头大师', rivalScore: 268, speech: '“修完这组私房客片我就收工，想看未修原片花絮的榜一直接私信扣 1。”' },
  秦若微: { title: '省城盛华高层 · 深夜红酒微醺连线', viewers: 892, likes: '8.6万', rank: '高端名媛榜 No.1', rival: '省城林董', rivalScore: 580, speech: '“刚结束金河的并购晚宴，回云顶套房喝杯红酒透口气。能坐上我榜一的人，眼光应该不会太差吧？”' },
  顾清岚: { title: '暗夜清吧单间 · 静坐品威士忌', viewers: 764, likes: '6.9万', rank: '冷艳御姐榜 No.1', rival: '黑金会员', rivalScore: 520, speech: '“别刷那些廉价花哨的特效。真有本事，就把榜一拿下来，让我看看你够不够格跟我说话。”' },
});

const DOUYIN_GIFTS = Object.freeze([
  { id: 'heart', label: '小心心', icon: '💗', price: 1 },
  { id: 'rose', label: '红玫瑰', icon: '🌹', price: 9 },
  { id: 'milktea', label: '杨枝甘露', icon: '🧋', price: 28 },
  { id: 'glowstick', label: '霓虹应援棒', icon: '✨', price: 52 },
  { id: 'sunglasses', label: '私人墨镜', icon: '🕶', price: 66 },
  { id: 'firework', label: '县城烟花', icon: '🎆', price: 88 },
  { id: 'car', label: '跑车进场', icon: '🏎', price: 188 },
  { id: 'pink_car', label: '粉红超跑', icon: '🚘', price: 299 },
  { id: 'rocket', label: '嘉年华', icon: '👑', price: 520 },
  { id: 'ring', label: '皇冠钻戒', icon: '💍', price: 888 },
  { id: 'yacht', label: '江景游艇', icon: '🛥', price: 1314 },
  { id: 'cosmos', label: '金河宇宙之心', icon: '🌌', price: 2888 },
]);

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

export function createXhsDouyinController({
  api,
  getScopeKey,
  alive,
  visibleCast,
  getCandidateGirls,
  pickGirlR2Photos,
  pickAnyR2Photos,
  extractCash,
  payAction,
  onToast,
  onFillInput,
  onOpenWechatThread,
  onCloseApp,
  getDoc,
}) {
  // 小红书局部视图状态
  let xhsCategory = '发现';
  let xhsQuery = '';
  let xhsActiveNoteId = '';
  let xhsPhotoIdx = 0;
  let xhsProfileAuthor = '';
  let xhsBusy = false;

  // 抖音局部视图状态
  let douyinMode = 'live'; // 'live' | 'video'
  let liveGirl = '';
  let liveStyleIdx = 0;
  let liveGiftDrawerOpen = false;
  let liveMediaDrawerOpen = false;
  let livePkActive = false;
  let liveAiBusy = false;
  let videoIndex = 0;
  let videoCommentsOpen = false;
  let videoAiBusy = false;
  const genBusyIds = new Set();
  const customLiveGenUrl = new Map();

  function ensureXhsSeed(model, scopeKey) {
    const st = loadPhoneSocialState(scopeKey);
    if (st.xhs.notes.length > 0) return st;

    const place = model?.statusBar?.placeName || '解放路夜市';
    const girls = getCandidateGirls(model);
    const ecchiOn = st.prefs?.ecchiFeed !== false;
    const g0 = girls[0]?.name || '林雅琪';
    const g1 = girls[1]?.name || g0;
    const g2 = girls[2]?.name || g1;
    const g3 = girls[3]?.name || g0;

    const seedNotes = [
      {
        id: 'xhs_seed_1',
        category: '纯欲穿搭',
        author: g0,
        title: ecchiOn ? '今晚穿这套黑丝去二楼，大哥视线根本移不开' : `${place}晚班显瘦穿搭分享`,
        content: ecchiOn
          ? `刚在镜子前试了新买的超薄黑丝配深 V 短裙，腰身收得贼紧！今晚在${place}附近上班，路过的懂事哥哥可以来找我喝两杯～`
          : `今晚在${place}附近随便拍了两张 OOTD，灯光拍出来还挺有氛围感的！`,
        tags: ['金河同城', '纯欲穿搭', '黑丝', place],
        photos: pickGirlR2Photos(g0, { preferTier: ecchiOn ? 'ecchi' : 'sfw', count: 3 }),
        likes: 528,
        collects: 164,
        location: `金河县 · ${place}`,
        comments: [
          { user: '甜妹观察员', text: '姐妹求黑丝链接！这腿也太绝了' },
          { user: '滨河夜猫', text: '已私信，今晚二楼包厢约一局？' },
        ],
      },
      {
        id: 'xhs_seed_2',
        category: '纯欲穿搭',
        author: g1,
        title: ecchiOn ? '酒店浴袍微醺对镜拍｜谁懂这种刚洗完澡的氛围' : '下班后终于能舒舒服服泡个澡啦',
        content: ecchiOn
          ? '刚洗完澡头发还湿着，系带松松垮垮系了一下，镜子起了层薄雾拍出来氛围感直接拉满。今晚不想一个人待着……'
          : '忙碌了一晚上回屋放松一下，今晚金河的夜景真好看。',
        tags: ['氛围感私房', '金河同城', '微醺'],
        photos: pickGirlR2Photos(g1, { preferTier: ecchiOn ? 'ecchi' : 'sfw', count: 3 }),
        likes: 416,
        collects: 129,
        location: '金河县 · 桥北',
        comments: [{ user: '江岚摄影师', text: '这种微醺光影太顶了，有空约一套私房不？' }],
      },
      {
        id: 'xhs_seed_3',
        category: '金河同城',
        author: g2,
        title: ecchiOn ? '换上新战服在夜巴黎卡座营业，猜今晚谁买单' : '夜巴黎周末局，氛围拉满',
        content: '灯光一暗下来整个人都放开了，卡座低消刚凑齐，今天想认识点大方不装的同城朋友。',
        tags: ['夜巴黎', '夜店战袍', '金河夜生活'],
        photos: pickGirlR2Photos(g2, { preferTier: ecchiOn ? 'cosplay' : 'sfw', count: 3 }),
        likes: 642,
        collects: 210,
        location: '金河县 · 滨河商业区',
        comments: [{ user: '解放路老马', text: '这套战服属实杀疯了' }],
      },
      {
        id: 'xhs_seed_4',
        category: '探店打卡',
        author: g3,
        title: '金河县深夜私藏去处清单｜云顶私汤和青禾暗房太出片',
        content: '别老去街边挤啦，云顶江景和青禾照相馆晚上人少又私密，穿点贴身小裙子怎么拍都像电影剧照。',
        tags: ['金河探店', '私密去处', '约拍'],
        photos: pickGirlR2Photos(g3, { preferTier: ecchiOn ? 'ecchi' : 'sfw', count: 2 }),
        likes: 389,
        collects: 194,
        location: '金河县 · 金水湾',
        comments: [{ user: '金河吃货', text: '码住了，周末带妹去' }],
      },
    ];

    return updatePhoneSocialState(scopeKey, (s) => {
      if (s.xhs.notes.length === 0) s.xhs.notes = seedNotes;
      return s;
    });
  }

  // ==================== 1. 深度「小红书」App ====================
  function renderXhsApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = ensureXhsSeed(model, scopeKey);
    const ecchiOn = st.prefs?.ecchiFeed !== false;
    const filter = visibleCast();
    if(model.centerPost){xhsProfileAuthor='';xhsActiveNoteId=model.centerPost;xhsPhotoIdx=0;}
    const notes = (st.xhs.notes || []).filter((n) => !filter?.blocked(n) && !filter?.hit(n.author));
    const likedSet = new Set(st.xhs.likedIds || []);
    const collectedSet = new Set(st.xhs.collectedIds || []);

    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-xhs', dataset: { nativeApp: 'xhs' } });

    async function openFlexNoteSheet() {
      // 自动读取玩家车库载具与名下房产用于真实炫富打卡！
      let ownedHint = '解放路夜市偶遇与夜场打卡';
      try {
        const gp = api?.countyControl?.getGameplayState?.({ scopeKey })?.data;
        const activeCar = gp?.vehicles?.activeVehicleName || '';
        const ownedProps = gp?.ownedPropertyCount || 0;
        if (activeCar || ownedProps > 0) {
          ownedHint = [activeCar ? `座驾：${activeCar}` : '', ownedProps > 0 ? `名下产业 ${ownedProps} 处` : ''].filter(Boolean).join(' · ');
        }
      } catch {}

      const inp = await openInputSheet(wrap, {
        title: '发小红书炫富 / 打卡笔记（同城钓妹）',
        subtitle: `当前真实资产背景：${ownedHint}`,
        fields: [
          { key: 'title', label: '吸睛标题', placeholder: '例如：深夜开豪车逛金河夜市，有人副驾兜风吗？' },
          { key: 'content', label: '笔记正文', multiline: true, rows: 3, placeholder: '晒车钥匙、云顶江景套房、包场卡座或深夜独酌，吸引同城小妹主动留言…' },
          { key: 'tags', label: '标签（空格分隔）', value: '金河同城 深夜兜风 云顶江景' },
        ],
        quickChips: [
          { label: '晒豪车副驾空位', value: '深夜滨河兜风，副驾还空着，金河同城有没睡的妹妹吗？' },
          { label: '云顶江景套房微醺', value: '云顶江景壹号落地窗夜景，开了瓶香槟有点无聊，同城约个局' },
        ],
        confirmText: '发布并坐等评论搭讪',
      });
      if (!inp?.title || !alive()) return;
      const newNote = {
        id: `xhs_me_${Date.now()}`,
        category: '金河同城',
        author: '我',
        title: inp.title,
        content: inp.content || inp.title,
        tags: String(inp.tags || '金河同城').split(/[\s,，#]+/).filter(Boolean).slice(0, 5),
        photos: [],
        likes: 12,
        collects: 4,
        location: `金河县 · ${model?.statusBar?.placeName || '解放路'}`,
        comments: [],
        isMine: true,
      };
      updatePhoneSocialState(scopeKey, (s) => {
        s.xhs.notes.unshift(newNote);
        return s;
      });
      xhsActiveNoteId = newNote.id;
      xhsPhotoIdx = 0;
      onToast('笔记已发布，正在推送给金河同城美女…', 'info');
      rerender();

      if(model.countyPhone?.social){
        await exchange(api,model,'app_xhs',newNote.id,'我',newNote.title+' '+newNote.content,alive,onToast,newNote.title);
        if(alive())rerender();
        return;
      }
      // 普通手机保留原有生成方式
      xhsBusy = true;
      rerender();
      try {
        const res = await api?.phone?.generateSocialAppFeed?.({
          appId: 'xhs_flex',
          topic: inp.title,
          userAction: `玩家在小红书发了炫富打卡笔记（资产背景：${ownedHint}）：标题「${inp.title}」，正文「${inp.content || inp.title}」`,
        });
        if (!alive()) return;
        if (res?.ok && res.data?.payload) {
          const p = res.data.payload;
          const cmts = Array.isArray(p.comments) ? p.comments : [];
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.xhs.notes.find((n) => n.id === newNote.id);
            if (target) {
              target.likes = Number(p.likes) || 328;
              target.collects = Number(p.collects) || 74;
              target.comments = cmts.map((c) => ({ user: String(c.user || '同城美女'), isGirl: Boolean(c.isGirl), text: String(c.text || '') }));
            }
            return s;
          });
          if (cmts[0]) {
            pushPhoneNotification(scopeKey, {
              appId: 'app_xhs',
              tag: '小红书搭讪',
              title: `${cmts[0].user} 评论了你的笔记`,
              preview: cmts[0].text,
            });
          }
          onToast(`你的炫富笔记火了！收到 ${cmts.length} 条同城美女留言`, 'info');
        }
      } finally {
        xhsBusy = false;
        rerender();
      }
    }

    // 1) 博主主页视图
    if (xhsProfileAuthor) {
      const matches=(model?.countyPhone?.people||[]).filter(p=>p.friend&&!p.blocked&&p.name===xhsProfileAuthor);
      const contact=matches.length===1&&onOpenWechatThread?matches[0]:null;
      const aNotes = notes.filter((n) => n.author === xhsProfileAuthor);
      const av = resolveCountyBuiltinPortrait(xhsProfileAuthor);
      wrap.appendChild(
        h(doc, 'div', { className: 'jh-xhs-top' }, [
          h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 返回小红书', onClick: () => { xhsProfileAuthor = ''; rerender(); } }),
          h(doc, 'strong', { text: `${xhsProfileAuthor} 的主页` }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            text: contact?'微信私聊':'私信剧情草稿',
            onClick: () => contact?onOpenWechatThread(contact.id,contact.name):onFillInput?.(`（我在小红书上翻遍了「${xhsProfileAuthor}」发的擦边穿搭笔记，直接给她发了条私信夸她身材好并约今晚见面。）`),
          }),
        ]),
      );
      const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
      scroll.appendChild(
        h(doc, 'div', { className: 'jh-wb-profile-hero' }, [
          av ? h(doc, 'img', { src: av, alt: xhsProfileAuthor, className: 'jh-wb-profile-av', onClick: () => openImageLightbox(av, xhsProfileAuthor) }) : null,
          h(doc, 'div', { className: 'jh-wb-profile-meta' }, [
            h(doc, 'strong', { text: xhsProfileAuthor }),
            h(doc, 'span', { text: `小红书号：JH_${xhsProfileAuthor.length}092 · 笔记 ${aNotes.length} 篇` }),
          ]),
        ]),
      );
      const grid = h(doc, 'div', { className: 'jh-xhs-masonry' });
      for (const n of aNotes) {
        const cov = n.photos?.[0] || resolveCountyBuiltinPortrait(n.author);
        grid.appendChild(
          h(doc, 'button', { type: 'button', className: 'jh-xhs-card', onClick: () => { xhsProfileAuthor = ''; xhsActiveNoteId = n.id; xhsPhotoIdx = 0; rerender(); } }, [
            cov ? h(doc, 'img', { src: cov, alt: n.title, className: 'jh-xhs-cover' }) : null,
            h(doc, 'div', { className: 'jh-xhs-card-body' }, [h(doc, 'strong', { text: n.title })]),
          ]),
        );
      }
      scroll.appendChild(grid);
      wrap.appendChild(scroll);
      return wrap;
    }

    // 2) 多图滑动笔记详情页
    if (xhsActiveNoteId) {
      const note = notes.find((n) => n.id === xhsActiveNoteId);
      if (!note) {
        xhsActiveNoteId = '';
      } else {
        const photos = (Array.isArray(note.photos) ? note.photos : []).filter(Boolean);
        const safeIdx = photos.length > 0 ? ((xhsPhotoIdx % photos.length) + photos.length) % photos.length : 0;
        const curImg = photos[safeIdx] || '';
        const liked = likedSet.has(note.id);
        const collected = collectedSet.has(note.id);

        wrap.appendChild(
          h(doc, 'div', { className: 'jh-xhs-top' }, [
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '← 返回发现', onClick: () => { xhsActiveNoteId = ''; rerender(); } }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-xhs-author-btn',
              text: `@${note.author}`,
              onClick: () => { xhsProfileAuthor = note.author; xhsActiveNoteId = ''; rerender(); },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-wb-ai-btn',
              text: '带入剧情',
              onClick: () => onFillInput?.(`（我刷到「${note.author}」在小红书发的那篇《${note.title}》，私信夸了她两句顺势约她出来。）`),
            }),
          ]),
        );

        const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
        if (curImg) {
          scroll.appendChild(
            h(doc, 'div', { className: 'jh-xhs-carousel' }, [
              h(doc, 'img', {
                src: curImg,
                alt: note.title,
                className: 'jh-xhs-detail-img',
                onClick: () => openImageLightbox(curImg, `${note.author} · ${note.title}`),
              }),
              photos.length > 1
                ? h(doc, 'div', { className: 'jh-xhs-carousel-bar' }, [
                    h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '上一张', onClick: () => { xhsPhotoIdx -= 1; rerender(); } }),
                    h(doc, 'span', { text: `${safeIdx + 1} / ${photos.length}` }),
                    h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '下一张', onClick: () => { xhsPhotoIdx += 1; rerender(); } }),
                  ])
                : null,
            ]),
          );
        }

        scroll.appendChild(
          h(doc, 'div', { className: 'jh-xhs-detail-body' }, [
            h(doc, 'h4', { text: note.title }),
            h(doc, 'p', { text: note.content }),
            h(doc, 'div', { className: 'jh-xhs-tags' }, (note.tags || []).map((tg) => h(doc, 'span', { text: `#${tg}` }))),
            h(doc, 'div', { className: 'jh-row-actions' }, [
              h(doc, 'button', {
                type: 'button',
                className: `jh-btn jh-btn-xs${liked ? ' jh-btn-primary' : ''}`,
                text: `${liked ? '已赞' : '赞'} ${(note.likes || 0) + (liked ? 1 : 0)}`,
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.xhs.likedIds || []);
                    if (set.has(note.id)) set.delete(note.id);
                    else set.add(note.id);
                    s.xhs.likedIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: `jh-btn jh-btn-xs${collected ? ' jh-btn-primary' : ''}`,
                text: `${collected ? '已收藏' : '收藏'} ${(note.collects || 0) + (collected ? 1 : 0)}`,
                onClick: () => {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const set = new Set(s.xhs.collectedIds || []);
                    if (set.has(note.id)) set.delete(note.id);
                    else set.add(note.id);
                    s.xhs.collectedIds = [...set];
                    return s;
                  });
                  rerender();
                },
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '转发微信',
                onClick: () => openForwardToWechatSheet(wrap, {
                  api,
                  model,
                  scopeKey,
                  platform: '小红书',
                  author: note.author,
                  title: note.title,
                  preview: note.content,
                  imageUrl: curImg,
                  onToast,
                  onFillInput,
                  onOpenWechatThread,
                }),
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                disabled: genBusyIds.has(note.id),
                text: genBusyIds.has(note.id) ? '生图中…' : '现画配图',
                onClick: async () => {
                  if (genBusyIds.has(note.id)) return;
                  genBusyIds.add(note.id);
                  rerender();
                  try {
                    const g = await generatePhoneAppImage({
                      api,
                      scopeKey,
                      appLabel: '小红书纯欲穿搭大片',
                      actorName: note.isMine ? '' : note.author,
                      caption: `${note.title} ${note.content}`,
                      placeName: note.location || model?.statusBar?.placeName || '金河县',
                    });
                    if (!alive()) return;
                    if (!g.ok) return onToast(g.error?.message || '生图失败', 'warning');
                    updatePhoneSocialState(scopeKey, (s) => {
                      const target = s.xhs.notes.find((x) => x.id === note.id);
                      if (target) target.photos = [g.data.url, ...(target.photos || [])].slice(0, 5);
                      return s;
                    });
                    xhsPhotoIdx = 0;
                    onToast('已现画小红书配图并置于首图', 'info');
                  } finally {
                    genBusyIds.delete(note.id);
                    rerender();
                  }
                },
              }),
            ]),
            h(doc, 'div', { className: 'jh-wb-section-bar', text: `笔记评论 (${(note.comments || []).length+repliesFor(model,'app_xhs',note.id).length})` }),
            ...[...(note.comments||[]),...repliesFor(model,'app_xhs',note.id)].map((c) =>
              h(doc, 'div', { className: 'jh-wb-cmt-card' }, [
                h(doc, 'strong', { text: c.user }),
                h(doc, 'p', { className: 'jh-wb-text', text: c.text }),
              ]),
            ),
          ]),
        );
        wrap.appendChild(scroll);

        const cInp = h(doc, 'input', { type: 'text', className: 'jh-wx-input', placeholder: '说点什么（夸穿搭/问坐标/求私信）…' });
        const sendC = async (askAi) => {
          const val = String(cInp.value || '').trim();
          if (!val) return;
          updatePhoneSocialState(scopeKey, (s) => {
            const target = s.xhs.notes.find((x) => x.id === note.id);
            if (target) target.comments = [...(target.comments || []), { user: '我', text: val }];
            return s;
          });
          cInp.value = '';
          if(!askAi)await exchange(api,model,'app_xhs',note.id,note.author,val,alive,onToast,[note.title,note.content].filter(Boolean).join(' · '));
          if(!alive())return;
          rerender();
          if (askAi) {
            xhsBusy = true;
            rerender();
            try {
              const res = await api?.phone?.generateSocialAppFeed?.({
                appId: 'weibo_reply',
                targetActor: note.isMine ? '' : note.author,
                topic: note.title,
                userAction: `玩家在小红书笔记《${note.title}》评论：「${val}」`,
              });
              if (alive() && res?.ok && Array.isArray(res.data?.payload?.replies)) {
                updatePhoneSocialState(scopeKey, (s) => {
                  const target = s.xhs.notes.find((x) => x.id === note.id);
                  if (target) {
                    target.comments = [
                      ...(target.comments || []),
                      ...res.data.payload.replies.map((r) => ({ user: String(r.user || note.author), text: String(r.text || '') })),
                    ];
                  }
                  return s;
                });
              }
            } finally {
              xhsBusy = false;
              rerender();
            }
          }
        };
        cInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') void sendC(false); });
        wrap.appendChild(
          h(doc, 'div', { className: 'jh-wx-compose-row jh-wb-cmt-dock' }, [
            cInp,
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '评论', onClick: () => sendC(false) }),
            h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-primary', disabled: xhsBusy, text: '等翻牌', onClick: () => sendC(true) }),
          ]),
        );
        return wrap;
      }
    }

    // 3) 小红书主双列瀑布流
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-xhs-top' }, [
        h(doc, 'strong', { className: 'jh-xhs-brand', text: '小红书' }),
        h(doc, 'div', { className: 'jh-row-actions' }, [
          h(doc, 'button', { type: 'button', className: 'jh-wb-ai-btn', text: '+ 炫富发帖', onClick: openFlexNoteSheet }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-wb-ai-btn',
            disabled: xhsBusy,
            text: xhsBusy ? '刷笔记中…' : 'AI刷笔记',
            onClick: async () => {
              if (xhsBusy) return;
              xhsBusy = true;
              rerender();
              try {
                const cfg = getPhoneImageGenConfig(scopeKey);
                const styleObj = PHONE_STYLE_PRESETS.find((x) => x.id === cfg.stylePreset) || PHONE_STYLE_PRESETS[0];
                const customPrompt = [
                  cfg.customTextPrompts?.global || DEFAULT_APP_TEXT_PROMPTS.global,
                  cfg.customTextPrompts?.xhs || DEFAULT_APP_TEXT_PROMPTS.xhs,
                ].filter(Boolean).join('\n');
                const res = await api?.phone?.generateSocialAppFeed?.({
                  appId: 'xhs',
                  topic: xhsCategory === '发现' ? '' : xhsCategory,
                  count: cfg.batchCount,
                  stylePreset: styleObj.label,
                  customPrompt,
                });
                if (!alive()) return;
                if (!res?.ok) {
                  onToast(res?.error?.message || 'AI 刷新小红书失败', 'error');
                  return;
                }
                const list = res.data?.payload?.notes || [];
                if (list.length > 0) {
                  updatePhoneSocialState(scopeKey, (s) => {
                    const mapped = list.map((n, i) => {
                      const author = String(n.author || '金河薯友').trim();
                      const tierHint = String(n.tierHint || (ecchiOn ? 'ecchi' : 'sfw'));
                      return {
                        id: `xhs_ai_${Date.now()}_${i}`,
                        category: String(n.category || '纯欲穿搭'),
                        author,
                        title: String(n.title || '金河同城穿搭'),
                        content: String(n.content || ''),
                        tags: Array.isArray(n.tags) ? n.tags : ['金河同城'],
                        photos: pickGirlR2Photos(author, { preferTier: ecchiOn ? tierHint : 'sfw', count: 3 }),
                        likes: Number(n.likes) || 320,
                        collects: Number(n.collects) || 88,
                        location: String(n.location || '金河县'),
                        comments: Array.isArray(n.comments) ? n.comments : [],
                      };
                    });
                    s.xhs.notes = [...mapped, ...(s.xhs.notes || [])].slice(0, 28);
                    return s;
                  });
                  if (getPhoneImageGenConfig(scopeKey).mode === 'auto_ai') {
                    const firstNote = loadPhoneSocialState(scopeKey).xhs.notes?.[0];
                    if (firstNote) {
                      const g = await generatePhoneAppImage({
                        api,
                        scopeKey,
                        appLabel: '小红书封面图',
                        actorName: firstNote.author,
                        caption: `${firstNote.title} ${firstNote.content}`,
                        placeName: firstNote.location || '金河县',
                      });
                      if (alive() && g.ok) {
                        updatePhoneSocialState(scopeKey, (s) => {
                          const target = s.xhs.notes.find((x) => x.id === firstNote.id);
                          if (target) target.photos = [g.data.url, ...(target.photos || [])].slice(0, 5);
                          return s;
                        });
                      }
                    }
                  }
                  onToast(`已刷新 ${list.length} 篇小红书笔记（已持久化保存）`, 'info');
                }
              } finally {
                xhsBusy = false;
                rerender();
              }
            },
          }),
        ]),
      ]),
    );

    const searchInp = h(doc, 'input', {
      type: 'text',
      className: 'jh-wx-search',
      value: xhsQuery,
      placeholder: '搜索黑丝 / 穿搭 / 博主 / 地点…',
    });
    searchInp.addEventListener('input', () => { xhsQuery = searchInp.value; rerender(); });

    const catRow = h(doc, 'div', { className: 'jh-gp-pills jh-xhs-cats' }, ['发现', '金河同城', '纯欲穿搭', '探店打卡', '我收藏的'].map((cat) =>
      h(doc, 'button', {
        type: 'button',
        className: `jh-gp-pill${xhsCategory === cat ? ' is-active' : ''}`,
        text: cat,
        onClick: () => { xhsCategory = cat; rerender(); },
      }),
    ));
    wrap.append(catRow, searchInp);

    const scroll = h(doc, 'div', { className: 'jh-app-scroll' });
    const qLower = xhsQuery.trim().toLowerCase();
    const visibleNotes = notes.filter((n) => {
      if (xhsCategory === '我收藏的' && !collectedSet.has(n.id)) return false;
      if (xhsCategory !== '发现' && xhsCategory !== '我收藏的' && n.category !== xhsCategory) return false;
      if (qLower && !`${n.title} ${n.content} ${n.author} ${(n.tags || []).join(' ')}`.toLowerCase().includes(qLower)) return false;
      return true;
    });

    const masonry = h(doc, 'div', { className: 'jh-xhs-masonry' });
    for (const n of visibleNotes) {
      const cov = n.photos?.[0] || resolveCountyBuiltinPortrait(n.author);
      masonry.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: 'jh-xhs-card',
          onClick: () => { xhsActiveNoteId = n.id; xhsPhotoIdx = 0; rerender(); },
        }, [
          cov ? h(doc, 'img', { src: cov, alt: n.title, className: 'jh-xhs-cover', loading: 'lazy' }) : null,
          n.photos?.length > 1 ? h(doc, 'span', { className: 'jh-xhs-multi-badge', text: `${n.photos.length}图` }) : null,
          h(doc, 'div', { className: 'jh-xhs-card-body' }, [
            h(doc, 'strong', { text: n.title }),
            h(doc, 'div', { className: 'jh-xhs-card-foot' }, [
              h(doc, 'span', { text: n.author }),
              h(doc, 'span', { text: `赞 ${(n.likes || 0) + (likedSet.has(n.id) ? 1 : 0)}` }),
            ]),
          ]),
        ]),
      );
    }
    scroll.appendChild(masonry);
    wrap.appendChild(scroll);
    return wrap;
  }

  // ==================== 2. 深度「抖音 15 人直播 & 同城短视频」App ====================
  function renderDouyinApp(model, rerender) {
    const doc = getDoc();
    const scopeKey = getScopeKey(model);
    const st = loadPhoneSocialState(scopeKey);
    const ecchiOn = st.prefs?.ecchiFeed !== false;
    const girls = getCandidateGirls(model);
    if(model.centerPost){
      const idx=Array.from({length:girls.length*8},(_,i)=>i).find(i=>
        girls[i%girls.length].name+'_'+(i%8)===model.centerPost);
      if(idx!==undefined){videoIndex=idx;douyinMode='video';videoCommentsOpen=true;}
    }
    if (!liveGirl || !girls.some((g) => g.name === liveGirl)) {
      liveGirl = girls[0]?.name || '林雅琪';
    }
    const girlIdx = Math.max(0, girls.findIndex((g) => g.name === liveGirl));
    const meta = LIVE_ROOM_META_15[liveGirl] || {
      title: `${liveGirl} 的金河直播间`,
      viewers: 260,
      likes: '1.1万',
      rank: '金河同城榜',
      rival: '同城大哥',
      rivalScore: 150,
      speech: `“欢迎进直播间的哥哥，点个关注不迷路，想看我换哪套穿搭直接打在公屏上～”`,
    };

    const r2Gallery = pickGirlR2Photos(liveGirl, { preferTier: ecchiOn ? 'ecchi' : 'sfw', count: 16 });
    const liveMedia = resolveCountyLiveMedia(liveGirl);
    const useMotionClip = liveStyleIdx === 0 && liveMedia.isMotion && !customLiveGenUrl.has(liveGirl);
    const coverUrl = customLiveGenUrl.get(liveGirl) || (useMotionClip
      ? liveMedia.url
      : (r2Gallery.length > 0
          ? r2Gallery[Math.max(0, liveStyleIdx - (liveMedia.isMotion ? 1 : 0)) % r2Gallery.length]
          : liveMedia.url || resolveCountyBuiltinPortrait(liveGirl)));

    const cash = extractCash(model);
    const rankData = st.douyin.rankByGirl?.[liveGirl] || {
      playerScore: 0,
      rivalName: meta.rival || '滨河土豪',
      rivalScore: meta.rivalScore || 188,
      topUnlocked: false,
    };
    const isTopOne = rankData.playerScore >= rankData.rivalScore;
    const currentSpeech = st.douyin.speechByGirl?.[liveGirl] || meta.speech;
    const followedSet = new Set(st.douyin.followed || []);
    const followed = followedSet.has(liveGirl);

    const msgs = Array.isArray(st.douyin.barragesByGirl?.[liveGirl]) && st.douyin.barragesByGirl[liveGirl].length > 0
      ? st.douyin.barragesByGirl[liveGirl].slice()
      : [
          { user: '解放路老陈', level: 'Lv.16', text: `今天${liveGirl}这身穿搭属实县城天花板！` },
          { user: rankData.rivalName, level: 'Lv.28', text: '主播把镜头往下压一点，等会儿给你刷跑车' },
          { user: '同城夜猫', level: 'Lv.11', text: '刚从微博摸过来的，真人比照片还辣' },
        ];

    if (model.countyPhone) {
      const room = model.countyPhone.people.find((g) => g.name === liveGirl);
      for (const r of (model.countyPhone.receipts || []).slice(0, 20).reverse()) {
        if (r.kind === 'live' && r.actorId === room?.id && !msgs.some((m) => m.orderId === r.id)) {
          msgs.push({ orderId: r.id, user: '你', level: '榜上大哥', text: `送出了 ${DOUYIN_GIFTS.find((g) => g.id === r.sku)?.label || '礼物'}`, isGift: true, isSelf: true });
        }
      }
    }

    const canvas = h(doc, 'div', { className: 'jh-dy-fullscreen', dataset: { nativeApp: 'douyin', douyinMode } });

    // ===== 同城短视频模式（15 人真实 R2 图库 + 差异化文案 + 真实评论抽屉 + 上下翻看） =====
    if (douyinMode === 'video') {
      const totalVideoSlots = Math.max(1, girls.length) * 8;
      const safeVideoIdx = ((videoIndex % totalVideoSlots) + totalVideoSlots) % totalVideoSlots;
      videoIndex = safeVideoIdx;
      const goPrevVideo = () => {
        videoIndex = (safeVideoIdx - 1 + totalVideoSlots) % totalVideoSlots;
        videoCommentsOpen = false;
        rerender();
      };
      const goNextVideo = () => {
        videoIndex = (safeVideoIdx + 1) % totalVideoSlots;
        videoCommentsOpen = false;
        rerender();
      };

      const clipGirl = girls[safeVideoIdx % Math.max(1, girls.length)] || { name: liveGirl };
      const clipMeta = LIVE_ROOM_META_15[clipGirl.name] || meta;
      const clipPhotos = pickGirlR2Photos(clipGirl.name, { preferTier: ecchiOn ? 'ecchi' : 'cosplay', count: 8 });
      const clipUrl = clipPhotos[safeVideoIdx % Math.max(1, clipPhotos.length)] || resolveCountyBuiltinPortrait(clipGirl.name);
      const vidKey = `${clipGirl.name}_${safeVideoIdx % 8}`;
      const likedVid = (st.douyin.likedVideos || []).includes(vidKey);
      const vidComments = st.douyin.videoComments?.[vidKey] || [
        { user: '金河黑丝鉴赏家', likes: 94, text: `救命，${clipGirl.name}这套穿搭谁顶得住啊` },
        { user: '解放路老熟客', likes: 41, text: '同城刷到了，今晚去店里捧场！' },
      ];

      let swipeStartY = 0;
      let swipeActive = false;
      const bgImg = h(doc, 'img', {
        src: clipUrl,
        alt: `${clipGirl.name} 短视频`,
        className: 'jh-dy-bg',
        onClick: () => { if (videoCommentsOpen) { videoCommentsOpen = false; rerender(); } },
      });
      canvas.addEventListener('pointerdown', (e) => {
        if (videoCommentsOpen || e.target?.closest?.('button, input, .jh-dy-vcmt-sheet')) return;
        swipeStartY = e.clientY;
        swipeActive = true;
      });
      canvas.addEventListener('pointerup', (e) => {
        if (!swipeActive) return;
        swipeActive = false;
        const dy = e.clientY - swipeStartY;
        if (dy <= -42) goNextVideo();
        else if (dy >= 42) goPrevVideo();
      });
      canvas.addEventListener('pointercancel', () => { swipeActive = false; });
      canvas.addEventListener('wheel', (e) => {
        if (videoCommentsOpen || e.target?.closest?.('.jh-dy-vcmt-sheet')) return;
        if (Math.abs(e.deltaY) < 28) return;
        e.preventDefault();
        if (e.deltaY > 0) goNextVideo();
        else goPrevVideo();
      }, { passive: false });

      canvas.appendChild(bgImg);
      canvas.appendChild(h(doc, 'div', { className: 'jh-dy-vignette' }));
      canvas.appendChild(
        h(doc, 'div', { className: 'jh-dy-top-overlay' }, [
          h(doc, 'div', { className: 'jh-dy-mode-tabs' }, [
            h(doc, 'button', { type: 'button', className: 'jh-dy-mtab', text: '直播', onClick: () => { douyinMode = 'live'; videoCommentsOpen = false; rerender(); } }),
            h(doc, 'button', { type: 'button', className: 'jh-dy-mtab is-active', text: '同城短视频', onClick: () => {} }),
          ]),
          h(doc, 'button', { type: 'button', className: 'jh-dy-close-x', text: '×', 'aria-label': '退出抖音', onClick: () => onCloseApp?.() }),
        ]),
      );

      canvas.appendChild(
        h(doc, 'div', { className: 'jh-dy-right-rail' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-dy-rail-avatar-wrap',
            title: '进入她的直播间',
            onClick: () => { liveGirl = clipGirl.name; douyinMode = 'live'; videoCommentsOpen = false; rerender(); },
          }, [
            h(doc, 'img', { src: resolveCountyBuiltinPortrait(clipGirl.name), alt: clipGirl.name }),
            h(doc, 'span', { className: 'jh-dy-rail-plus', text: '播' }),
          ]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-dy-rail-btn',
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => {
                const set = new Set(s.douyin.likedVideos || []);
                if (set.has(vidKey)) set.delete(vidKey);
                else set.add(vidKey);
                s.douyin.likedVideos = [...set];
                return s;
              });
              rerender();
            },
          }, [h(doc, 'span', { text: likedVid ? '已赞' : '赞' }), h(doc, 'small', { text: String(1480 + (likedVid ? 1 : 0)) })]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-dy-rail-btn',
            onClick: () => { videoCommentsOpen = !videoCommentsOpen; rerender(); },
          }, [h(doc, 'span', { text: '评' }), h(doc, 'small', { text: String(vidComments.length+repliesFor(model,'app_douyin',vidKey).length) })]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-dy-rail-btn',
            onClick: () => openForwardToWechatSheet(canvas, {
              api,
              model,
              scopeKey,
              platform: '抖音短视频',
              author: clipGirl.name,
              title: clipMeta.title,
              preview: `@${clipGirl.name} 的金河同城短视频`,
              imageUrl: clipUrl,
              onToast,
              onFillInput,
              onOpenWechatThread,
            }),
          }, [h(doc, 'span', { text: '转' }), h(doc, 'small', { text: '发微信' })]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-dy-rail-btn',
            title: '回看上一条短视频（也可向下滑动）',
            onClick: goPrevVideo,
          }, [h(doc, 'span', { text: '▲' }), h(doc, 'small', { text: '上一条' })]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-dy-rail-btn',
            title: '翻看下一条短视频（也可向上滑动）',
            onClick: goNextVideo,
          }, [h(doc, 'span', { text: '▼' }), h(doc, 'small', { text: '下一条' })]),
        ]),
      );

      canvas.appendChild(
        h(doc, 'div', { className: 'jh-dy-video-info' }, [
          h(doc, 'strong', { text: `@${clipGirl.name}` }),
          h(doc, 'p', { text: `${clipMeta.title}｜今晚这套衣服显不显身材？#金河同城 #纯欲穿搭 #夜生活` }),
          h(doc, 'span', { className: 'jh-dy-bgm', text: `原声 - ${clipGirl.name} 的金河午夜` }),
        ]),
      );

      if (videoCommentsOpen) {
        const vInp = h(doc, 'input', { type: 'text', className: 'jh-dy-input', placeholder: '留一条热评撩她一下…' });
        const sendVC = async (askAi) => {
          const val = String(vInp.value || '').trim();
          if (!val && !askAi) return;
          if (val) {
            updatePhoneSocialState(scopeKey, (s) => {
              const arr = s.douyin.videoComments[vidKey] || [...vidComments];
              arr.unshift({ user: '我', likes: 1, text: val });
              s.douyin.videoComments[vidKey] = arr.slice(0, 20);
              return s;
            });
            vInp.value = '';
            if(!askAi)await exchange(api,model,'app_douyin',vidKey,clipGirl.name,val,alive,onToast,clipMeta.title);
            if(!alive())return;
            rerender();
          }
          if (askAi && !videoAiBusy) {
            videoAiBusy = true;
            rerender();
            try {
              const res = await api?.phone?.generateSocialAppFeed?.({
                appId: 'douyin_video_comments',
                targetActor: clipGirl.name,
                topic: clipMeta.title,
                userAction: val ? `玩家在${clipGirl.name}的同城擦边短视频底下评论：「${val}」` : `玩家打开了${clipGirl.name}短视频评论区`,
              });
              if (alive() && res?.ok && Array.isArray(res.data?.payload?.comments)) {
                updatePhoneSocialState(scopeKey, (s) => {
                  const arr = s.douyin.videoComments[vidKey] || [...vidComments];
                  s.douyin.videoComments[vidKey] = [
                    ...res.data.payload.comments.map((c) => ({ user: String(c.user || '抖友'), isAuthor: Boolean(c.isAuthor), likes: Number(c.likes) || 32, text: String(c.text || '') })),
                    ...arr,
                  ].slice(0, 24);
                  return s;
                });
              }
            } finally {
              videoAiBusy = false;
              rerender();
            }
          }
        };
        canvas.appendChild(
          h(doc, 'div', { className: 'jh-dy-gift-sheet jh-dy-vcmt-sheet' }, [
            h(doc, 'div', { className: 'jh-dy-gift-head' }, [
              h(doc, 'strong', { text: `${vidComments.length+repliesFor(model,'app_douyin',vidKey).length} 条同城热评` }),
              h(doc, 'div', { className: 'jh-row-actions' }, [
                h(doc, 'button', { type: 'button', className: 'jh-dy-mini-pill', disabled: videoAiBusy, text: videoAiBusy ? '刷评中…' : 'AI刷热评', onClick: () => sendVC(true) }),
                h(doc, 'button', { type: 'button', className: 'jh-dy-mini-pill', text: '×', onClick: () => { videoCommentsOpen = false; rerender(); } }),
              ]),
            ]),
            h(doc, 'div', { className: 'jh-dy-vcmt-list' }, [...repliesFor(model,'app_douyin',vidKey).reverse(),...vidComments].map((c) =>
              h(doc, 'div', { className: 'jh-dy-vcmt-row' }, [
                h(doc, 'strong', { text: `${c.user}${c.isAuthor ? ' [作者]' : ''}：` }),
                h(doc, 'span', { text: c.text }),
              ]),
            )),
            h(doc, 'div', { className: 'jh-dy-action-bar' }, [
              vInp,
              h(doc, 'button', { type: 'button', className: 'jh-dy-icon-btn is-send', text: '评', onClick: () => sendVC(false) }),
            ]),
          ]),
        );
      }
      return canvas;
    }

    // ===== 真实 9:16 直播间画面 =====
    if (coverUrl) {
      if (useMotionClip && liveMedia.kind === 'video') {
        const videoEl = h(doc, 'video', {
          src: coverUrl,
          poster: liveMedia.poster || '',
          className: 'jh-dy-bg is-live-video',
          autoplay: true,
          muted: true,
          loop: true,
          playsinline: true,
          onClick: () => {
            if (liveGiftDrawerOpen || liveMediaDrawerOpen) {
              liveGiftDrawerOpen = false;
              liveMediaDrawerOpen = false;
              rerender();
            }
          },
        });
        videoEl.muted = true;
        videoEl.loop = true;
        videoEl.autoplay = true;
        videoEl.playsInline = true;
        canvas.appendChild(videoEl);
      } else {
        canvas.appendChild(
          h(doc, 'img', {
            src: coverUrl,
            alt: `${liveGirl} 直播画面`,
            className: 'jh-dy-bg',
            onClick: () => {
              if (liveGiftDrawerOpen || liveMediaDrawerOpen) {
                liveGiftDrawerOpen = false;
                liveMediaDrawerOpen = false;
                rerender();
              }
            },
          }),
        );
      }
    }
    canvas.appendChild(h(doc, 'div', { className: 'jh-dy-vignette' }));

    // 顶栏主播胶囊 + 观众人数（严格保留 .jh-dy-viewers-pill 契约）
    canvas.appendChild(
      h(doc, 'div', { className: 'jh-dy-live-header' }, [
        h(doc, 'div', { className: 'jh-dy-streamer-pill' }, [
          h(doc, 'img', {
            src: resolveCountyBuiltinPortrait(liveGirl),
            alt: liveGirl,
            className: 'jh-dy-streamer-av',
            onClick: () => openImageLightbox(coverUrl, `${liveGirl} · 直播间`),
          }),
          h(doc, 'div', { className: 'jh-dy-streamer-meta' }, [
            h(doc, 'strong', { text: liveGirl }),
            h(doc, 'span', { text: `${meta.likes}赞 · ${isTopOne ? '你是榜一' : `榜一:${rankData.rivalName}`}` }),
          ]),
          h(doc, 'button', {
            type: 'button',
            className: `jh-dy-follow-btn${followed ? ' is-followed' : ''}`,
            text: followed ? '已关注' : '+ 关注',
            onClick: () => {
              updatePhoneSocialState(scopeKey, (s) => {
                const set = new Set(s.douyin.followed || []);
                if (set.has(liveGirl)) set.delete(liveGirl);
                else set.add(liveGirl);
                s.douyin.followed = [...set];
                return s;
              });
              rerender();
            },
          }),
        ]),
        h(doc, 'div', { className: 'jh-dy-top-right' }, [
          h(doc, 'span', { className: 'jh-dy-viewers-pill', text: `${meta.viewers}人` }),
          h(doc, 'button', { type: 'button', className: 'jh-dy-close-x', text: '×', 'aria-label': '退出直播间', onClick: () => onCloseApp?.() }),
        ]),
      ]),
    );

    // 第二行悬浮条：榜一进度 + 划换 15 位主播 + 换 R2 机位 + PK + 动效源 + 短视频
    canvas.appendChild(
      h(doc, 'div', { className: 'jh-dy-rank-strip' }, [
        h(doc, 'span', {
          className: `jh-dy-rank-pill${isTopOne ? ' is-top1' : ''}`,
          text: isTopOne ? `榜一大哥 · 你 (¥${rankData.playerScore})` : `距榜一还差 ¥${Math.max(1, rankData.rivalScore - rankData.playerScore)}`,
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-mini-pill',
          text: `换主播(${girlIdx + 1}/${Math.max(1, girls.length)})`,
          onClick: () => {
            const next = girls[(girlIdx + 1) % Math.max(1, girls.length)];
            if (next) liveGirl = next.name;
            liveStyleIdx = 0;
            liveGiftDrawerOpen = false;
            liveMediaDrawerOpen = false;
            rerender();
          },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-mini-pill',
          text: '换机位',
          onClick: () => { customLiveGenUrl.delete(liveGirl); liveStyleIdx = (liveStyleIdx + 1) % Math.max(2, r2Gallery.length + 1); rerender(); },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-mini-pill',
          disabled: genBusyIds.has(`dy_${liveGirl}`),
          text: genBusyIds.has(`dy_${liveGirl}`) ? '现画中…' : '现画机位',
          onClick: async () => {
            const k = `dy_${liveGirl}`;
            if (genBusyIds.has(k)) return;
            genBusyIds.add(k);
            rerender();
            try {
              const g = await generatePhoneAppImage({
                api,
                scopeKey,
                appLabel: '抖音9:16竖屏擦边直播画面',
                actorName: liveGirl,
                caption: `${meta.title}，主播正对着手机补光灯直播互动`,
                placeName: model?.statusBar?.placeName || '金河县',
              });
              if (!alive()) return;
              if (!g.ok) return onToast(g.error?.message || '生图失败', 'warning');
              customLiveGenUrl.set(liveGirl, g.data.url);
              onToast(`已现画 ${liveGirl} 最新直播间画面`, 'info');
            } finally {
              genBusyIds.delete(k);
              rerender();
            }
          },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-mini-pill',
          text: livePkActive ? '关PK' : '连麦PK',
          onClick: () => { livePkActive = !livePkActive; rerender(); },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-mini-pill',
          text: '动效源',
          onClick: () => { liveMediaDrawerOpen = !liveMediaDrawerOpen; liveGiftDrawerOpen = false; rerender(); },
        }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-mini-pill',
          text: '短视频',
          onClick: () => { douyinMode = 'video'; rerender(); },
        }),
      ]),
    );

    if (livePkActive) {
      const myPct = Math.min(88, Math.max(25, Math.round((rankData.playerScore + 120) / (rankData.playerScore + 280) * 100)));
      canvas.appendChild(
        h(doc, 'div', { className: 'jh-dy-pk-bar' }, [
          h(doc, 'div', { className: 'jh-dy-pk-left', style: `width:${myPct}%`, text: `${liveGirl} ${rankData.playerScore + 120}` }),
          h(doc, 'div', { className: 'jh-dy-pk-right', text: `省城PK对手 160` }),
        ]),
      );
    }

    const bottomOverlay = h(doc, 'div', { className: 'jh-dy-bottom-overlay' });

    if (isTopOne) {
      bottomOverlay.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-top1-banner',
          text: `榜一特权已解锁：点此让 ${liveGirl} 下播私聊 / 换战服单独见`,
          onClick: () => onFillInput?.(`（我直接在抖音直播间冲上了${liveGirl}的榜一大哥，她兴奋地冲镜头飞了个吻，下播后立刻给我发来微聊问今晚想看她穿哪套战服。）`),
        }),
      );
    }

    bottomOverlay.appendChild(
      h(doc, 'div', { className: 'jh-dy-speech-bubble' }, [
        h(doc, 'span', { className: 'jh-dy-speech-tag', text: liveAiBusy ? '主播回应中…' : '主播口播' }),
        h(doc, 'span', { text: currentSpeech }),
      ]),
    );

    const barrageStream = h(doc, 'div', { className: 'jh-dy-barrage-stream' });
    for (const m of msgs.slice(-5)) {
      barrageStream.appendChild(
        h(doc, 'div', { className: `jh-dy-barrage-item${m.isGift ? ' is-gift' : ''}${m.isSelf ? ' is-self' : ''}` }, [
          h(doc, 'span', { className: 'jh-dy-lv', text: m.level || 'Lv.12' }),
          h(doc, 'strong', { text: `${m.user} ` }),
          h(doc, 'span', { text: m.text }),
        ]),
      );
    }
    bottomOverlay.appendChild(barrageStream);

    async function triggerLiveAiReaction(actionDesc) {
      if (liveAiBusy || typeof api?.phone?.generateSocialAppFeed !== 'function') return;
      liveAiBusy = true;
      rerender();
      try {
        const res = await api.phone.generateSocialAppFeed({
          appId: 'douyin_live',
          targetActor: liveGirl,
          userAction: actionDesc,
        });
        if (!alive()) return;
        if (!res?.ok) {
          onToast(res?.error?.message || 'AI 主播互动暂不可用', 'error');
          return;
        }
        const p = res.data?.payload || {};
        updatePhoneSocialState(scopeKey, (s) => {
          if (p.streamerSpeech) s.douyin.speechByGirl[liveGirl] = String(p.streamerSpeech);
          const list = Array.isArray(s.douyin.barragesByGirl[liveGirl]) ? s.douyin.barragesByGirl[liveGirl] : [...msgs];
          if (Array.isArray(p.barrages)) {
            for (const b of p.barrages.slice(0, 4)) {
              list.push({ user: String(b.user || '同城观众'), level: String(b.level || 'Lv.15'), text: String(b.text || '') });
            }
          }
          s.douyin.barragesByGirl[liveGirl] = list.slice(-24);
          return s;
        });
      } finally {
        liveAiBusy = false;
        rerender();
      }
    }

    if (liveMediaDrawerOpen) {
      const urlInput = h(doc, 'input', {
        type: 'url',
        className: 'jh-dy-input',
        value: liveMedia.source === 'custom_r2' ? liveMedia.url : '',
        placeholder: '粘贴 R2 图床 .mp4 / .gif / 动图 .webp 链接…',
      });
      bottomOverlay.appendChild(
        h(doc, 'div', { className: 'jh-dy-gift-sheet' }, [
          h(doc, 'div', { className: 'jh-dy-gift-head' }, [
            h(doc, 'strong', { text: `${liveGirl} · 直播动效源` }),
            h(doc, 'button', { type: 'button', className: 'jh-dy-mini-pill', text: '收起', onClick: () => { liveMediaDrawerOpen = false; rerender(); } }),
          ]),
          urlInput,
          h(doc, 'div', { className: 'jh-row-actions' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '保存并循环播放',
              onClick: () => {
                saveCustomLiveMediaUrl(liveGirl, String(urlInput.value || '').trim());
                liveStyleIdx = 0;
                liveMediaDrawerOpen = false;
                onToast(`已更新 ${liveGirl} 直播动效源`, 'info');
                rerender();
              },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '恢复默认',
              onClick: () => {
                saveCustomLiveMediaUrl(liveGirl, '');
                liveStyleIdx = 0;
                liveMediaDrawerOpen = false;
                rerender();
              },
            }),
          ]),
        ]),
      );
    }

    if (liveGiftDrawerOpen) {
      bottomOverlay.appendChild(
        h(doc, 'div', { className: 'jh-dy-gift-sheet' }, [
          h(doc, 'div', { className: 'jh-dy-gift-head' }, [
            h(doc, 'strong', { text: `送给 ${liveGirl} 的礼物` }),
            h(doc, 'span', { text: cash !== null ? `余额 ¥${cash}` : '按当前现金结算' }),
            h(doc, 'button', { type: 'button', className: 'jh-dy-mini-pill', text: '收起', onClick: () => { liveGiftDrawerOpen = false; rerender(); } }),
          ]),
          h(doc, 'div', { className: 'jh-dy-gift-grid' }, DOUYIN_GIFTS.map((gift) =>
            h(doc, 'button', {
              type: 'button',
              className: 'jh-dy-gift-cell',
              onClick: async () => {
                if (!alive()) return;
                if (!model.countyPhone?.money) {
                  onToast('当前卡未开启实时打赏结算，未扣款（可点「入戏」把刷礼写入主剧情）', 'info');
                  return;
                }
                const rooms = model.countyPhone.people.filter((g) => g.name === liveGirl);
                if (rooms.length !== 1 || douyinMode !== 'live') return onToast('无法确认直播对象', 'warning');
                const roomName = liveGirl;
                await payAction(
                  model,
                  { kind: 'live', sku: gift.id, actorId: rooms[0].id, amount: gift.price * 100 },
                  `${roomName} · ${gift.label}`,
                  rerender,
                  async () => {
                    let reachedTop = false;
                    updatePhoneSocialState(scopeKey, (s) => {
                      const prev = s.douyin.rankByGirl[roomName] || { playerScore: 0, rivalName: rankData.rivalName, rivalScore: rankData.rivalScore, topUnlocked: false };
                      prev.playerScore = (prev.playerScore || 0) + gift.price;
                      if (!prev.topUnlocked && prev.playerScore >= prev.rivalScore) {
                        prev.topUnlocked = true;
                        reachedTop = true;
                      }
                      s.douyin.rankByGirl[roomName] = prev;
                      return s;
                    });
                    if (reachedTop) {
                      pushPhoneNotification(scopeKey, {
                        appId: 'app_douyin',
                        tag: '榜一登顶',
                        title: `你已登上 ${roomName} 榜一大哥！`,
                        preview: `${roomName} 激动念出你的名字并解锁了下播私聊特权`,
                      });
                    }
                    if (roomName === liveGirl) liveGiftDrawerOpen = false;
                    await triggerLiveAiReaction(`玩家刚刷了「${gift.label}（¥${gift.price}）」${reachedTop ? '，一举冲上了榜一大哥！' : ''}`);
                  },
                );
              },
            }, [
              h(doc, 'span', { className: 'jh-dy-gift-ico', text: gift.icon }),
              h(doc, 'span', { className: 'jh-dy-gift-name', text: gift.label }),
              h(doc, 'span', { className: 'jh-dy-gift-price', text: `¥${gift.price}` }),
            ]),
          )),
        ]),
      );
    }

    const input = h(doc, 'input', { type: 'text', className: 'jh-dy-input', placeholder: '发弹幕撩她、点歌或点换战服…' });
    const sendBarrage = async () => {
      const val = String(input.value || '').trim();
      if (!val) return;
      updatePhoneSocialState(scopeKey, (s) => {
        const list = Array.isArray(s.douyin.barragesByGirl[liveGirl]) ? s.douyin.barragesByGirl[liveGirl] : [...msgs];
        list.push({ user: '你', level: isTopOne ? '榜一' : 'Lv.24', text: val, isSelf: true });
        s.douyin.barragesByGirl[liveGirl] = list.slice(-24);
        return s;
      });
      input.value = '';
      rerender();
      await triggerLiveAiReaction(`玩家在${liveGirl}直播间公屏发弹幕说：「${val}」`);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') void sendBarrage(); });

    bottomOverlay.appendChild(
      h(doc, 'div', { className: 'jh-dy-action-bar' }, [
        input,
        h(doc, 'button', { type: 'button', className: 'jh-dy-icon-btn is-send', text: '发', onClick: sendBarrage }),
        h(doc, 'button', { type: 'button', className: 'jh-dy-icon-btn is-gift', text: '礼', title: '礼物托盘', onClick: () => { liveGiftDrawerOpen = !liveGiftDrawerOpen; liveMediaDrawerOpen = false; rerender(); } }),
        h(doc, 'button', { type: 'button', className: 'jh-dy-icon-btn is-heart', text: '赞', title: '点亮小红心', onClick: () => { onToast(`给 ${liveGirl} 点亮了小红心`, 'info'); } }),
        h(doc, 'button', {
          type: 'button',
          className: 'jh-dy-icon-btn is-plot',
          text: '入戏',
          onClick: () => {
            const lastSelf = [...msgs].reverse().find((m) => m.isSelf);
            const part = lastSelf ? `刚在公屏发了「${lastSelf.text}」` : '正蹲在她的抖音同城直播间里看她互动';
            onFillInput?.(`（我打开抖音溜进${liveGirl}的同城直播间，${part}，看着屏幕里她对着镜头的撩人反应忍不住笑了。）`);
          },
        }),
      ]),
    );

    canvas.appendChild(bottomOverlay);
    return canvas;
  }

  return {
    renderXhsApp,
    renderDouyinApp,
  };
}
