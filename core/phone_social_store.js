/**
 * 金河宇宙 OS 7.5 · 九号随身机全 App 按局按分支持久化仓（纯 ESM，零 DOM）
 *
 * 彻底解决「推进一楼对话，刷出来的微博热搜/贴吧盖楼/小红书笔记/抖音弹幕/AI朋友圈全部蒸发」问题：
 * 1. 按 scopeKey（cardId::chatKey::branchKey）严格隔离，切档或新开局绝不串台；
 * 2. 推进正常对话楼层时保留全部已刷内容、玩家发过的帖子/评论、贴吧等级、抖音榜一贡献、美团配送单与通知记录；
 * 3. 自动裁剪单局体积防 localStorage 爆仓，Node 离线测试环境无缝回退内存 Map。
 */

const STORAGE_PREFIX = 'jinhe_phone_os75_state_v1:';
const memBuckets = new Map();
const parsedCache = new Map(); // scopeKey -> { raw: string, state: object }

function cloneState(obj) {
  if (typeof structuredClone === 'function') {
    try { return structuredClone(obj); } catch {}
  }
  return JSON.parse(JSON.stringify(obj));
}

function defaultState() {
  return {
    version: 1,
    updatedAt: 0,
    prefs: {
      ecchiFeed: true, // 默认开启真实擦边内容与夜间氛围
      imageGenMode: 'manual_r2', // 'r2_only' | 'manual_r2' (默认R2+一键现画) | 'auto_ai' (AI刷帖时自动现画)
      imageGenTier: 'ecchi', // 'sfw' | 'ecchi' | 'cosplay' | 'nsfw'
      imageGenTone: 'cinema', // 'cinema' | 'intimate' | 'anime'
      batchCount: 4, // 一次性 AI 生成多少条（1~10）
      stylePreset: 'mixed', // 陌生人物多风格预设
      customImagePromptPrefix: '', // 用户自定义生图正向提示词前缀
      customImagePromptNegative: '', // 用户自定义生图负向提示词
      customTextPrompts: {}, // 分 App 自定义 AI 文案生成提示词 { global, weibo, tieba, xhs, twitter, ins, porn, douyin_live }
    },
    notifications: [],
    sharedToWechat: {}, // { threadKey: [{ id, platform, author, title, preview, imageUrl, note, time }] }
    strangerProfiles: {}, // { accountKey: { name, handle, archetype, visualSeed, avatarUrl, lockedAt } } 一人一档防串脸锁
    weibo: {
      hotList: [],
      posts: [],
      likedIds: [],
      followed: [],
      removedTopics: [],
      promotedTitles: [],
    },
    tieba: {
      signedDate: '',
      signCount: 0,
      exp: 18,
      threads: [],
      savedIntel: [],
    },
    xhs: {
      notes: [],
      likedIds: [],
      collectedIds: [],
      followed: [],
    },
    twitter: {
      tweets: [],
      likedIds: [],
      bookmarkedIds: [],
      followed: [],
    },
    ins: {
      posts: [],
      likedIds: [],
      savedIds: [],
      viewedStories: [],
    },
    porn: {
      videos: [],
      likedIds: [],
      favIds: [],
    },
    douyin: {
      barragesByGirl: {},
      speechByGirl: {},
      rankByGirl: {}, // { girlName: { playerScore, rivalName, rivalScore, topUnlocked } }
      followed: [],
      videoComments: {}, // { key: [{ user, text, time }] }
      likedVideos: [],
    },
    meituan: {
      orders: [],
    },
    moments: {
      aiPosts: [],
      likedIds: [],
    },
  };
}

export function isValidPhoneScopeKey(scopeKey) {
  const clean = String(scopeKey || '').trim();
  if (!clean || clean === 'default_scope') return false;
  if (/^jinhe\.modern\.county::default::main$/.test(clean)) return false;
  return true;
}

function normalizeScopeKey(scopeKey) {
  const clean = String(scopeKey || '').trim();
  return isValidPhoneScopeKey(clean) ? clean : '';
}

function deepMergeDefault(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    prefs: {
      ...base.prefs,
      ...(raw.prefs || {}),
      customTextPrompts: raw.prefs?.customTextPrompts && typeof raw.prefs.customTextPrompts === 'object'
        ? { ...raw.prefs.customTextPrompts }
        : {},
    },
    notifications: Array.isArray(raw.notifications) ? raw.notifications.slice(0, 30) : [],
    sharedToWechat: raw.sharedToWechat && typeof raw.sharedToWechat === 'object' ? raw.sharedToWechat : {},
    strangerProfiles: raw.strangerProfiles && typeof raw.strangerProfiles === 'object' ? { ...raw.strangerProfiles } : {},
    weibo: {
      ...base.weibo,
      ...(raw.weibo || {}),
      hotList: Array.isArray(raw.weibo?.hotList) ? raw.weibo.hotList.slice(0, 14) : [],
      posts: Array.isArray(raw.weibo?.posts) ? raw.weibo.posts.slice(0, 28) : [],
      likedIds: Array.isArray(raw.weibo?.likedIds) ? raw.weibo.likedIds.slice(0, 80) : [],
      followed: Array.isArray(raw.weibo?.followed) ? raw.weibo.followed.slice(0, 40) : [],
      removedTopics: Array.isArray(raw.weibo?.removedTopics) ? raw.weibo.removedTopics.slice(0, 20) : [],
      promotedTitles: Array.isArray(raw.weibo?.promotedTitles) ? raw.weibo.promotedTitles.slice(0, 20) : [],
    },
    tieba: {
      ...base.tieba,
      ...(raw.tieba || {}),
      threads: Array.isArray(raw.tieba?.threads) ? raw.tieba.threads.slice(0, 24) : [],
      savedIntel: Array.isArray(raw.tieba?.savedIntel) ? raw.tieba.savedIntel.slice(0, 30) : [],
    },
    xhs: {
      ...base.xhs,
      ...(raw.xhs || {}),
      notes: Array.isArray(raw.xhs?.notes) ? raw.xhs.notes.slice(0, 28) : [],
      likedIds: Array.isArray(raw.xhs?.likedIds) ? raw.xhs.likedIds.slice(0, 80) : [],
      collectedIds: Array.isArray(raw.xhs?.collectedIds) ? raw.xhs.collectedIds.slice(0, 80) : [],
      followed: Array.isArray(raw.xhs?.followed) ? raw.xhs.followed.slice(0, 40) : [],
    },
    twitter: {
      ...base.twitter,
      ...(raw.twitter || {}),
      tweets: Array.isArray(raw.twitter?.tweets) ? raw.twitter.tweets.slice(0, 28) : [],
      likedIds: Array.isArray(raw.twitter?.likedIds) ? raw.twitter.likedIds.slice(0, 80) : [],
      bookmarkedIds: Array.isArray(raw.twitter?.bookmarkedIds) ? raw.twitter.bookmarkedIds.slice(0, 80) : [],
      followed: Array.isArray(raw.twitter?.followed) ? raw.twitter.followed.slice(0, 40) : [],
    },
    ins: {
      ...base.ins,
      ...(raw.ins || {}),
      posts: Array.isArray(raw.ins?.posts) ? raw.ins.posts.slice(0, 28) : [],
      likedIds: Array.isArray(raw.ins?.likedIds) ? raw.ins.likedIds.slice(0, 80) : [],
      savedIds: Array.isArray(raw.ins?.savedIds) ? raw.ins.savedIds.slice(0, 80) : [],
      viewedStories: Array.isArray(raw.ins?.viewedStories) ? raw.ins.viewedStories.slice(0, 40) : [],
    },
    porn: {
      ...base.porn,
      ...(raw.porn || {}),
      videos: Array.isArray(raw.porn?.videos) ? raw.porn.videos.slice(0, 28) : [],
      likedIds: Array.isArray(raw.porn?.likedIds) ? raw.porn.likedIds.slice(0, 80) : [],
      favIds: Array.isArray(raw.porn?.favIds) ? raw.porn.favIds.slice(0, 80) : [],
    },
    douyin: {
      ...base.douyin,
      ...(raw.douyin || {}),
      barragesByGirl: raw.douyin?.barragesByGirl && typeof raw.douyin.barragesByGirl === 'object' ? raw.douyin.barragesByGirl : {},
      speechByGirl: raw.douyin?.speechByGirl && typeof raw.douyin.speechByGirl === 'object' ? raw.douyin.speechByGirl : {},
      rankByGirl: raw.douyin?.rankByGirl && typeof raw.douyin.rankByGirl === 'object' ? raw.douyin.rankByGirl : {},
      followed: Array.isArray(raw.douyin?.followed) ? raw.douyin.followed.slice(0, 30) : [],
      videoComments: raw.douyin?.videoComments && typeof raw.douyin.videoComments === 'object' ? raw.douyin.videoComments : {},
      likedVideos: Array.isArray(raw.douyin?.likedVideos) ? raw.douyin.likedVideos.slice(0, 80) : [],
    },
    meituan: {
      ...base.meituan,
      ...(raw.meituan || {}),
      orders: Array.isArray(raw.meituan?.orders) ? raw.meituan.orders.slice(0, 20) : [],
    },
    moments: {
      ...base.moments,
      ...(raw.moments || {}),
      aiPosts: Array.isArray(raw.moments?.aiPosts) ? raw.moments.aiPosts.slice(0, 20) : [],
      likedIds: Array.isArray(raw.moments?.likedIds) ? raw.moments.likedIds.slice(0, 80) : [],
    },
  };
}

export function loadPhoneSocialState(scopeKey) {
  const key = normalizeScopeKey(scopeKey);
  if (!key) return defaultState();
  try {
    const raw = globalThis.localStorage?.getItem?.(STORAGE_PREFIX + key);
    if (raw) {
      const hit = parsedCache.get(key);
      if (hit && hit.raw === raw) return hit.state;
      const parsed = deepMergeDefault(JSON.parse(raw));
      parsedCache.set(key, { raw, state: parsed });
      memBuckets.set(key, parsed);
      return parsed;
    }
  } catch {}
  if (memBuckets.has(key)) return memBuckets.get(key);
  const fresh = defaultState();
  memBuckets.set(key, fresh);
  return fresh;
}

export function savePhoneSocialState(scopeKey, state) {
  const key = normalizeScopeKey(scopeKey);
  const clean = deepMergeDefault(state);
  if (!key) return clean;
  clean.updatedAt = Date.now();
  memBuckets.set(key, clean);
  try {
    const serialized = JSON.stringify(clean);
    globalThis.localStorage?.setItem?.(STORAGE_PREFIX + key, serialized);
    parsedCache.set(key, { raw: serialized, state: clean });
  } catch {
    // 若单局空间接近上限，自动裁剪旧帖保底落盘
    clean.weibo.posts = clean.weibo.posts.slice(0, 12);
    clean.tieba.threads = clean.tieba.threads.slice(0, 10);
    clean.xhs.notes = clean.xhs.notes.slice(0, 12);
    clean.moments.aiPosts = clean.moments.aiPosts.slice(0, 8);
    try {
      const serialized = JSON.stringify(clean);
      globalThis.localStorage?.setItem?.(STORAGE_PREFIX + key, serialized);
      parsedCache.set(key, { raw: serialized, state: clean });
    } catch {
      parsedCache.delete(key);
    }
  }
  return clean;
}

export function updatePhoneSocialState(scopeKey, mutator) {
  const cur = cloneState(loadPhoneSocialState(scopeKey));
  const next = typeof mutator === 'function' ? (mutator(cur) || cur) : cur;
  return savePhoneSocialState(scopeKey, next);
}

export function pushPhoneNotification(scopeKey, {
  appId = 'home',
  targetId = '',
  tag = '系统',
  title = '新动态',
  preview = '',
} = {}) {
  return updatePhoneSocialState(scopeKey, (st) => {
    st.notifications.unshift({
      id: `nt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      appId,
      targetId,
      tag,
      title,
      preview: String(preview || '').slice(0, 120),
      time: new Date().toTimeString().slice(0, 5),
      read: false,
    });
    st.notifications = st.notifications.slice(0, 30);
    return st;
  });
}

export function markAllPhoneNotificationsRead(scopeKey) {
  return updatePhoneSocialState(scopeKey, (st) => {
    for (const n of st.notifications) n.read = true;
    return st;
  });
}

export function clearPhoneSocialState(scopeKey) {
  const key = normalizeScopeKey(scopeKey);
  if (!key) return;
  memBuckets.delete(key);
  parsedCache.delete(key);
  try {
    globalThis.localStorage?.removeItem?.(STORAGE_PREFIX + key);
  } catch {}
}

export function computeTiebaLevel(exp = 0) {
  const n = Math.max(0, Number(exp) || 0);
  if (n >= 260) return { level: 12, title: '金河活地图' };
  if (n >= 180) return { level: 10, title: '金河老懂哥' };
  if (n >= 120) return { level: 8, title: '夜场常驻客' };
  if (n >= 70) return { level: 6, title: '解放路熟面孔' };
  if (n >= 35) return { level: 4, title: '县城吃瓜群众' };
  if (n >= 15) return { level: 2, title: '夜市新人' };
  return { level: 1, title: '县城路人' };
}
