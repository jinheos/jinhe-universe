/**
 * 金河宇宙 OS 7.6 · 公域社交生态多元化、历史去重与防单人霸榜清洗引擎（纯 ESM，零 DOM）
 *
 * 借鉴 yuzuki-phone 公域/私域严格边界与账号生态配比，彻底解决：
 * 1. 单人开场白导致微博/X/Ins/小红书/贴吧全屏只刷这 1 个角色；
 * 2. 模型偷懒在同一批刷新里连续吐出 4 条一模一样的作者/账号；
 * 3. 微博热搜被单个角色名字反复刷屏；
 * 4. X (Twitter) 的「For you」综合流与「福利黄推」高辣流混为一谈。
 */

import { COUNTY_DEFAULT_PORTRAITS } from './county_portrait_pool.js';
import { STRANGER_PERSONAS } from './phone_persona_pool.js';

export const PUBLIC_FEED_APP_IDS = Object.freeze(new Set([
  'weibo',
  'tieba',
  'xhs',
  'twitter',
  'twitter_ecchi',
  'ins',
  'porn',
  'town_batch',
]));

export const EXTRA_STRANGER_ECCHI_PERSONAS = Object.freeze([
  {
    name: '江边微醺DJ米娅',
    handle: '@mia_night_dj',
    insHandle: 'mia.deck.after2',
    archetype: '夜店女DJ氛围博主',
    visualPrompt: '24yo stylish Chinese female nightclub DJ, wavy dark hair with subtle purple highlights, metallic halter top, moody neon booth light, candid flash photo',
  },
  {
    name: '胶片女孩小鹿',
    handle: '@deer_film35mm',
    insHandle: 'deer.film.lab',
    archetype: '私房胶片模特',
    visualPrompt: '22yo artistic Chinese girl, vintage 35mm film grain aesthetic, soft dim hotel window backlight, lacy slip dress, natural relaxed expression',
  },
  {
    name: '网球裙别回头',
    handle: '@tennis_pleat_k',
    insHandle: 'kiki.court.sunset',
    archetype: '元气反差运动妹',
    visualPrompt: '21yo energetic Chinese college girl, high ponytail, crisp white pleated tennis skirt and fitted sports top, golden sunset court glow, candid phone shot',
  },
  {
    name: '墨纹姐姐Suki',
    handle: '@suki_ink_studio',
    insHandle: 'suki.tattoo.room',
    archetype: '冷艳纹身师博主',
    visualPrompt: '26yo cool Chinese tattoo artist woman, sleek bob haircut, artistic arm and collarbone tattoos, fitted black off-shoulder top, moody warm studio lighting',
  },
  {
    name: '红酒丝绒小姐',
    handle: '@velvet_merlot_v',
    insHandle: 'vera.velvet.night',
    archetype: '轻熟礼服纯欲御姐',
    visualPrompt: '28yo alluring mature Chinese woman, glossy chestnut waves, wine-red backless satin dress, dim upscale lounge amber lighting, seductive over-shoulder look',
  },
  {
    name: '汉服反差小棠',
    handle: '@tang_silk_moon',
    insHandle: 'tang.hanfu.glow',
    archetype: '新中式薄纱反差博主',
    visualPrompt: '23yo graceful Chinese girl, delicate classical hairpin, sheer modern translucent silk blouse with subtle lace beneath, warm lantern indoor photography',
  },
  {
    name: '凌晨三点不打烊',
    handle: '@3am_neon_babe',
    insHandle: 'yoyo.3am.club',
    archetype: '深夜蹦迪辣妹',
    visualPrompt: '22yo edgy Chinese party girl, glossy lips, cropped leather bustier and sheer black stockings, corridor neon reflection smartphone selfie',
  },
  {
    name: '薄荷冰美式不加糖',
    handle: '@mint_americano_c',
    insHandle: 'chloe.minimal.fit',
    archetype: '冷淡极简穿搭博主',
    visualPrompt: '24yo chic Chinese fashion blogger, clean sharp makeup, slim knit cardigan unbuttoned lightly over lacy bralette, upscale cafe mirror selfie',
  },
]);

export const ALL_STRANGER_ECCHI_POOL = Object.freeze([
  ...STRANGER_PERSONAS,
  ...EXTRA_STRANGER_ECCHI_PERSONAS,
]);

export const PUBLIC_GENERAL_ACCOUNTS = Object.freeze([
  { name: '江岚都市报', handle: '@jianglan_daily', verified: '本地官方媒体', archetype: '本地官方媒体', category: 'debate' },
  { name: '金河文旅发布', handle: '@jinhe_culture', verified: '金河县官方号', archetype: '城市文旅官方', category: 'life' },
  { name: '金河瓜田第一线', handle: '@jinhe_gossip01', verified: '同城吃瓜营销号', archetype: '同城吃瓜营销号', category: 'meme' },
  { name: '江岚夜生活雷达', handle: '@jl_night_radar', verified: '探店夜场情报号', archetype: '探店夜场情报号', category: 'life' },
  { name: '桥北打工人阿强', handle: '@qiaobei_qiang', verified: '', archetype: '普通上班族路人', category: 'mood' },
  { name: '熬夜冠军小周', handle: '@insomnia_zhou', verified: '', archetype: '深夜碎碎念网友', category: 'mood' },
  { name: '解放路烤串狂魔', handle: '@bbq_nightmarket', verified: '本地美食吃货', archetype: '夜市美食博主', category: 'life' },
  { name: '江岚天气与路况', handle: '@jl_traffic_wx', verified: '民生资讯号', archetype: '民生资讯号', category: 'debate' },
  { name: '县城梗王阿明', handle: '@aming_memes', verified: '', archetype: '段子手/梗图号', category: 'meme' },
  { name: '网吧通宵老K', handle: '@cybercafe_oldk', verified: '', archetype: '游戏/夜猫子网友', category: 'meme' },
  { name: '金街奶茶续命局', handle: '@jinjie_milktea', verified: '', archetype: '同城生活路人', category: 'mood' },
  { name: '江边钓鱼不空军', handle: '@jinshui_angler', verified: '', archetype: '县城吐槽老哥', category: 'debate' },
  { name: '老城胶片散步君', handle: '@oldtown_walk', verified: '同城摄影博主', archetype: '街头摄影博主', category: 'life' },
  { name: '今天也不想加班', handle: '@no_overtime_plz', verified: '', archetype: '打工人情绪号', category: 'mood' },
]);

export const FALLBACK_PUBLIC_HOT_SEARCHES = Object.freeze([
  { title: '金河夜市碳烤生蚝连夜排长队', heat: '246.8万', badge: '爆' },
  { title: '江岚本周末夜雨降温提醒', heat: '198.4万', badge: '热' },
  { title: '滨河大道深夜鬼火炸街整治', heat: '172.1万', badge: '热' },
  { title: '金街新开复古暗房照相馆打卡', heat: '149.6万', badge: '新' },
  { title: '县城凌晨两点的铁板炒饭有多香', heat: '128.3万', badge: '' },
  { title: '金水河畔霓虹夜景航拍出圈', heat: '112.5万', badge: '新' },
  { title: '年轻人回县城创业到底值不值', heat: '96.7万', badge: '沸' },
  { title: '桥北老小区停车位改造引热议', heat: '84.2万', badge: '' },
  { title: '江岚周边温泉私汤周末一房难求', heat: '78.9万', badge: '热' },
  { title: '金河客运站增开夜间班车时刻表', heat: '63.4万', badge: '' },
]);

export const PRESET_CAST_NAMES = Object.freeze(Object.keys(COUNTY_DEFAULT_PORTRAITS));

function normKey(s) {
  return String(s || '').replace(/^@+/, '').replace(/^\d+_/, '').trim().toLowerCase();
}

export function isPresetCastNameOrHandle(author = '', handle = '') {
  const a = String(author || '').replace(/^\d+_/, '').trim();
  const h = String(handle || '').replace(/^@+/, '').trim().toLowerCase();
  if (!a && !h) return false;
  for (const name of PRESET_CAST_NAMES) {
    if (a === name || (a.length >= 2 && (a.includes(name) || name.includes(a)))) return true;
  }
  // 常见拼音/官号变体兜底（如 XiangOfficial / yaqi_official 等避免误判为路人后刷重）
  const pinyinHints = [
    'linyaqi', 'yaqi', 'zhouyurou', 'yurou', 'chenmengyao', 'mengyao',
    'tangshihan', 'shihan', 'suzixuan', 'zixuan', 'songsiyuan', 'siyuan',
    'hanyutang', 'yutang', 'shenxiulian', 'xiulian', 'luman',
    'renxiaoman', 'xiaoman', 'xunan', 'dengatao', 'atao',
    'zhaoxiaoxian', 'xiaoxian', 'xiangofficial', 'qinruowei', 'guqinglan',
  ];
  const combined = `${normKey(a)} ${h}`;
  for (const py of pinyinHints) {
    if (combined.includes(py)) return true;
  }
  return false;
}

function rotatedSlice(arr, count, seed = 0) {
  if (!arr.length || count <= 0) return [];
  const start = Math.abs(Math.floor(seed)) % arr.length;
  const out = [];
  for (let i = 0; i < Math.min(count, arr.length); i += 1) {
    out.push(arr[(start + i) % arr.length]);
  }
  return out;
}

/**
 * 为指定公域 App 生成本次刷新推荐的多元参考账号与历史去重提示（注入 Prompt）
 */
export function buildPublicDiversityPromptBlock({
  appId = 'weibo',
  count = 4,
  recentAuthors = [],
  recentTopics = [],
  seed = Date.now(),
} = {}) {
  const blockedAuthorSet = new Set((Array.isArray(recentAuthors) ? recentAuthors : []).map(normKey).filter(Boolean));
  const ecchiCandidates = ALL_STRANGER_ECCHI_POOL.filter((p) => !blockedAuthorSet.has(normKey(p.name)));
  const generalCandidates = PUBLIC_GENERAL_ACCOUNTS.filter((p) => !blockedAuthorSet.has(normKey(p.name)));
  const ecchiPool = ecchiCandidates.length >= count ? ecchiCandidates : ALL_STRANGER_ECCHI_POOL;
  const generalPool = generalCandidates.length >= count ? generalCandidates : PUBLIC_GENERAL_ACCOUNTS;

  const lines = [];
  lines.push('【公域生态与防单人霸榜铁律（严格遵守）】');
  lines.push('1. 本平台属于公开广场/互联网信息流，严禁整屏围着当前剧情里的单个角色转！');
  lines.push(`2. 本次输出的 ${count} 条内容，每一条的 author（昵称）与 handle（账号）必须 100% 互不相同，严禁任何博主在同一批里出现两次或换马甲重复发帖。`);
  lines.push('3. 严禁把微信私聊、室内私密对话或只有当事人知道的隐私直接搬上公开平台；普通私人角色默认不主动发公开贴，整批里至多允许 0~1 条与同城熟人公开身份擦边相关的轻彩蛋（完全不写熟人也完全可以）。');

  if (appId === 'twitter') {
    const gPick = rotatedSlice(generalPool, Math.max(3, count), seed);
    const ePick = rotatedSlice(ecchiPool, 1, seed + 5);
    lines.push('4. 当前频道为 X「For you 综合广场」，必须呈现鱼龙混杂的真实综合生态，严格混合以下类型（每条标注 category）：');
    lines.push('   - mood（情绪碎碎念/打工人吐槽/深夜随想）');
    lines.push('   - meme（网络热梗/县城吃瓜/荒诞段子）');
    lines.push('   - debate（城市热点/生活议题/观点交锋）');
    lines.push('   - life（探店美食/夜市街拍/夜骑摄影）');
    lines.push('   - sensual（至多 1 条轻擦边穿搭，严禁整屏全是黄推！）');
    lines.push(`   可参考的独立综合账号风格（可自由新起同级网名）：${gPick.map((x) => `${x.name}(${x.archetype})`).join('、')}；若含 1 条轻擦边可参考：${ePick.map((x) => `${x.name}(${x.archetype})`).join('、')}`);
  } else if (appId === 'twitter_ecchi') {
    const ePick = rotatedSlice(ecchiPool, Math.max(4, count), seed + 3);
    lines.push('4. 当前频道为 X「福利黄推高辣专区」，全部聚焦风格各异的独立中文黄推福利姬、反差女大、纹身精神小妹、8D 黑丝、战服 Coser 与深夜私房约拍（每条附带互不相同的英文 imagePrompt）。');
    lines.push(`   请确保每条风格截然不同，可参考或自由衍生不同人设：${ePick.map((x) => `${x.name}[${x.archetype}]`).join('、')}`);
  } else if (appId === 'ins') {
    const ePick = rotatedSlice(ecchiPool, Math.max(4, count), seed + 7);
    const gPick = rotatedSlice(generalPool.filter((x) => x.category === 'life'), 1, seed);
    lines.push('4. Instagram 信息流必须由互不相同的独立穿搭/氛围大片/私房/城市生活博主组成，严禁连续出现同一位人物或同一套拍摄主题，每条必须给出画面完全不同的英文 imagePrompt。');
    lines.push(`   可参考的多元博主方向（可自由起不同英文感 handle）：${[...ePick, ...gPick].map((x) => `${x.name}[${x.archetype}]`).join('、')}`);
  } else if (appId === 'weibo') {
    const gPick = rotatedSlice(generalPool, 4, seed + 2);
    const ePick = rotatedSlice(ecchiPool, 2, seed + 11);
    lines.push('4. 微博热搜 6 条必须多元分布：至少 4~5 条为城市民生/夜市美食/天气交通/网络热梗/本地探店与吃瓜八卦，至多 1 条可涉及同城熟人公开可见话题，严禁多条热搜重复提同一个人名！');
    lines.push(`5. 微博正文须混合官方媒体、吃瓜营销号、普通路人与独立颜值博主，例如：${gPick.map((x) => `${x.name}(${x.archetype})`).join('、')}、${ePick.map((x) => `${x.name}(${x.archetype})`).join('、')}（每条不同人）。`);
  } else if (appId === 'xhs' || appId === 'porn' || appId === 'tieba') {
    const ePick = rotatedSlice(ecchiPool, 3, seed + 13);
    const gPick = rotatedSlice(generalPool, 3, seed + 17);
    lines.push(`4. 每条作者必须互不相同，融合不同圈层普通路人、探店老哥与独立博主（如：${gPick.map((x) => x.name).join('、')}、${ePick.map((x) => `${x.name}[${x.archetype}]`).join('、')}），严禁只围绕单一角色展开。`);
  }

  const cleanAuthors = (Array.isArray(recentAuthors) ? recentAuthors : [])
    .map((x) => String(x || '').trim())
    .filter((x) => x && x !== '我')
    .slice(0, 14);
  const cleanTopics = (Array.isArray(recentTopics) ? recentTopics : [])
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .slice(0, 10);
  if (cleanAuthors.length > 0 || cleanTopics.length > 0) {
    lines.push('【本局历史去重名单（严禁再次复用以下已刷过的博主名或雷同标题）】');
    if (cleanAuthors.length > 0) lines.push(`- 近期已出场博主：${cleanAuthors.join('、')}`);
    if (cleanTopics.length > 0) lines.push(`- 近期已刷热搜/标题：${cleanTopics.join('；')}`);
  }

  return lines.join('\n');
}

function pickUnusedReplacement(pool, usedAuthorKeys, cursorRef) {
  for (let i = 0; i < pool.length; i += 1) {
    const idx = (cursorRef.v + i) % pool.length;
    const cand = pool[idx];
    const k = normKey(cand.name);
    if (!usedAuthorKeys.has(k)) {
      cursorRef.v = idx + 1;
      usedAuthorKeys.add(k);
      return cand;
    }
  }
  const idx = cursorRef.v % pool.length;
  cursorRef.v += 1;
  const base = pool[idx];
  const suffix = 10 + (cursorRef.v % 89);
  const name = `${base.name}_${suffix}`;
  usedAuthorKeys.add(normKey(name));
  return {
    ...base,
    name,
    handle: base.handle ? `${base.handle}_${suffix}` : `@user_${suffix}`,
    insHandle: base.insHandle ? `${base.insHandle}.${suffix}` : `ig.user.${suffix}`,
  };
}

function sanitizePostList(items, {
  appId,
  pool,
  maxPresetCast = 1,
  recentAuthorKeys = new Set(),
  seed = Date.now(),
} = {}) {
  if (!Array.isArray(items) || items.length === 0) return items;
  const usedInBatch = new Set();
  let presetCount = 0;
  const cursorRef = { v: Math.abs(Math.floor(seed)) % Math.max(1, pool.length) };
  const usedForPick = new Set([...recentAuthorKeys]);

  return items.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') return raw;
    const item = { ...raw };
    const origAuthor = String(item.author || '').trim();
    const origHandle = String(item.handle || '').trim();
    const authorKey = normKey(origAuthor);
    const handleKey = normKey(origHandle);
    const isPreset = isPresetCastNameOrHandle(origAuthor, origHandle);

    const isDupAuthor = !authorKey || usedInBatch.has(authorKey) || (handleKey && usedInBatch.has(handleKey));
    const exceedsPresetQuota = isPreset && presetCount >= maxPresetCast;

    if (isDupAuthor || exceedsPresetQuota) {
      const rep = pickUnusedReplacement(pool, usedForPick, cursorRef);
      item.author = rep.name;
      if (appId === 'ins') {
        item.handle = rep.insHandle || `${normKey(rep.handle || rep.name)}.ig`;
      } else if (appId === 'twitter' || appId === 'twitter_ecchi') {
        item.handle = rep.handle || `@${normKey(rep.name).slice(0, 10)}_${idx + 1}`;
      }
      if (rep.archetype) item.archetype = rep.archetype;
      if (rep.verified !== undefined && appId === 'weibo') item.verified = rep.verified;
      if (rep.visualPrompt && (!item.imagePrompt || isPreset)) {
        item.imagePrompt = rep.visualPrompt;
      }
      if (rep.category && appId === 'twitter' && !item.category) {
        item.category = rep.category;
      }
      usedInBatch.add(normKey(item.author));
      if (item.handle) usedInBatch.add(normKey(item.handle));
    } else {
      usedInBatch.add(authorKey);
      if (handleKey) usedInBatch.add(handleKey);
      usedForPick.add(authorKey);
      if (isPreset) presetCount += 1;
    }

    // 频道强制标签对齐
    if (appId === 'twitter') {
      item.feedTab = 'foryou';
      const cat = String(item.category || '').toLowerCase();
      item.isSensitive = cat === 'sensual' || String(item.tierHint || '').toLowerCase() === 'nsfw';
    } else if (appId === 'twitter_ecchi') {
      item.feedTab = 'ecchi';
      item.isSensitive = true;
      if (!item.category) item.category = 'sensual';
    }
    return item;
  });
}

function sanitizeHotSearches(hotList, { recentTopics = [], seed = Date.now() } = {}) {
  if (!Array.isArray(hotList) || hotList.length === 0) return hotList;
  const presetMentionCount = new Map();
  const seenTitles = new Set((Array.isArray(recentTopics) ? recentTopics : []).map(normKey).filter(Boolean));
  const usedInBatch = new Set();
  let fbCursor = Math.abs(Math.floor(seed)) % FALLBACK_PUBLIC_HOT_SEARCHES.length;

  const nextFallback = () => {
    for (let i = 0; i < FALLBACK_PUBLIC_HOT_SEARCHES.length; i += 1) {
      const cand = FALLBACK_PUBLIC_HOT_SEARCHES[(fbCursor + i) % FALLBACK_PUBLIC_HOT_SEARCHES.length];
      const tk = normKey(cand.title);
      if (!usedInBatch.has(tk) && !seenTitles.has(tk)) {
        fbCursor = (fbCursor + i + 1) % FALLBACK_PUBLIC_HOT_SEARCHES.length;
        usedInBatch.add(tk);
        return cand;
      }
    }
    const cand = FALLBACK_PUBLIC_HOT_SEARCHES[fbCursor % FALLBACK_PUBLIC_HOT_SEARCHES.length];
    fbCursor += 1;
    return cand;
  };

  let totalPresetHot = 0;
  return hotList.map((raw, i) => {
    if (!raw || typeof raw !== 'object') return raw;
    const title = String(raw.title || '').trim();
    const tk = normKey(title);
    const mentionedPreset = PRESET_CAST_NAMES.find((nm) => title.includes(nm)) || '';
    const isDupTitle = !title || usedInBatch.has(tk);
    const tooManyForSameCast = mentionedPreset && (presetMentionCount.get(mentionedPreset) || 0) >= 1;
    const tooManyCastOverall = mentionedPreset && totalPresetHot >= 1;

    if (isDupTitle || tooManyForSameCast || tooManyCastOverall) {
      const fb = nextFallback();
      return {
        rank: Number(raw.rank) || i + 1,
        title: fb.title,
        heat: fb.heat,
        badge: fb.badge,
      };
    }
    usedInBatch.add(tk);
    if (mentionedPreset) {
      presetMentionCount.set(mentionedPreset, (presetMentionCount.get(mentionedPreset) || 0) + 1);
      totalPresetHot += 1;
    }
    return raw;
  });
}

/**
 * 后端对 AI 生成结果做硬去重与防单人霸榜清洗（即使弱模型忽略提示词也能 100% 兜底）
 */
export function diversifyPublicFeedPayload(appId, payload, {
  recentAuthors = [],
  recentTopics = [],
  seed = Date.now(),
} = {}) {
  if (!payload || typeof payload !== 'object' || !PUBLIC_FEED_APP_IDS.has(appId)) {
    return payload;
  }
  const out = { ...payload };
  const recentAuthorKeys = new Set((Array.isArray(recentAuthors) ? recentAuthors : []).map(normKey).filter(Boolean));
  const mixedPool = [...PUBLIC_GENERAL_ACCOUNTS, ...ALL_STRANGER_ECCHI_POOL];

  if (appId === 'weibo') {
    if (Array.isArray(out.hotSearches)) {
      out.hotSearches = sanitizeHotSearches(out.hotSearches, { recentTopics, seed });
    }
    if (Array.isArray(out.posts)) {
      out.posts = sanitizePostList(out.posts, { appId: 'weibo', pool: mixedPool, maxPresetCast: 1, recentAuthorKeys, seed });
    }
    return out;
  }
  if (appId === 'twitter') {
    const key = Array.isArray(out.tweets) ? 'tweets' : (Array.isArray(out.posts) ? 'posts' : '');
    if (key) {
      out[key] = sanitizePostList(out[key], { appId: 'twitter', pool: PUBLIC_GENERAL_ACCOUNTS, maxPresetCast: 1, recentAuthorKeys, seed });
    }
    return out;
  }
  if (appId === 'twitter_ecchi') {
    const key = Array.isArray(out.tweets) ? 'tweets' : (Array.isArray(out.posts) ? 'posts' : '');
    if (key) {
      out[key] = sanitizePostList(out[key], { appId: 'twitter_ecchi', pool: ALL_STRANGER_ECCHI_POOL, maxPresetCast: 1, recentAuthorKeys, seed });
    }
    return out;
  }
  if (appId === 'ins') {
    if (Array.isArray(out.posts)) {
      out.posts = sanitizePostList(out.posts, { appId: 'ins', pool: ALL_STRANGER_ECCHI_POOL, maxPresetCast: 1, recentAuthorKeys, seed });
    }
    return out;
  }
  if (appId === 'xhs') {
    if (Array.isArray(out.notes)) {
      out.notes = sanitizePostList(out.notes, { appId: 'xhs', pool: ALL_STRANGER_ECCHI_POOL, maxPresetCast: 1, recentAuthorKeys, seed });
    }
    return out;
  }
  if (appId === 'tieba') {
    if (Array.isArray(out.threads)) {
      out.threads = sanitizePostList(out.threads, { appId: 'tieba', pool: PUBLIC_GENERAL_ACCOUNTS, maxPresetCast: 0, recentAuthorKeys, seed });
    }
    return out;
  }
  if (appId === 'porn') {
    if (Array.isArray(out.videos)) {
      const seenUploader = new Set();
      let cursor = Math.abs(Math.floor(seed)) % ALL_STRANGER_ECCHI_POOL.length;
      out.videos = out.videos.map((v) => {
        if (!v || typeof v !== 'object') return v;
        const item = { ...v };
        const upKey = normKey(item.uploader || item.actor);
        if (!upKey || seenUploader.has(upKey) || isPresetCastNameOrHandle(item.uploader, '')) {
          const rep = ALL_STRANGER_ECCHI_POOL[cursor % ALL_STRANGER_ECCHI_POOL.length];
          cursor += 1;
          item.uploader = `${rep.name}频道`;
          if (isPresetCastNameOrHandle(item.actor, '') && seenUploader.size >= 1) item.actor = '';
          if (!item.imagePrompt) item.imagePrompt = rep.visualPrompt;
        }
        seenUploader.add(normKey(item.uploader));
        return item;
      });
    }
    return out;
  }
  if (appId === 'town_batch') {
    if (out.weibo && typeof out.weibo === 'object') {
      out.weibo = diversifyPublicFeedPayload('weibo', out.weibo, { recentAuthors, recentTopics, seed });
    }
    if (Array.isArray(out.tieba)) {
      out.tieba = sanitizePostList(out.tieba, { appId: 'tieba', pool: PUBLIC_GENERAL_ACCOUNTS, maxPresetCast: 0, recentAuthorKeys, seed: seed + 1 });
    }
    if (Array.isArray(out.xhs)) {
      out.xhs = sanitizePostList(out.xhs, { appId: 'xhs', pool: ALL_STRANGER_ECCHI_POOL, maxPresetCast: 1, recentAuthorKeys, seed: seed + 2 });
    }
    if (Array.isArray(out.twitter)) {
      out.twitter = sanitizePostList(out.twitter, { appId: 'twitter', pool: PUBLIC_GENERAL_ACCOUNTS, maxPresetCast: 1, recentAuthorKeys, seed: seed + 3 });
    }
    if (Array.isArray(out.ins)) {
      out.ins = sanitizePostList(out.ins, { appId: 'ins', pool: ALL_STRANGER_ECCHI_POOL, maxPresetCast: 1, recentAuthorKeys, seed: seed + 4 });
    }
    return out;
  }
  return out;
}
