/**
 * 金河宇宙 OS 7.6 · 「1 次模型调用，全城 7 大平台联动刷新」批量写入器（纯 ESM）
 *
 * 一次模型请求同步填充：微信朋友圈 / 微博热搜与正文 / 金河县吧 / 小红书 / X / Instagram / JinheHub。
 * 配图防串脸铁律：
 * - 只有 15 姝主角团本人发的动态，才自动分配其本人的 R2 图；
 * - 其他陌生精神小妹/外网黄推/路人账号绝不借用 15 姝 R2 顶脸：自动锁定其一人一档外貌种子，
 *   未现画前保留 photos=[] + imagePrompt，由各平台渲染「待显影实拍卡 + 一键现画配图」（方案 A）。
 */

import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { filterBlockedPortraits } from '../core/portrait_blacklist.js';
import { STRANGER_PERSONAS } from '../core/phone_persona_pool.js';
import { loadPhoneSocialState, updatePhoneSocialState } from '../core/phone_social_store.js';
import { describeAiRouteSource, savePhoneAiConfig } from '../core/phone_ai_hub.js';
import {
  ensureStrangerProfile,
  isPresetCastAuthor,
  resolveSocialAuthorAvatar,
} from './phone_media_slot.js';

const batchR2Cursor = new Map();

function pickGirlR2(api, name, preferTier = 'ecchi', count = 2, usedUrls = null) {
  if (!isPresetCastAuthor(name)) return [];
  try {
    const res = api?.media?.queryPack?.({ cardId: 'jinhe.modern.county', character: name, allowNsfw: true, limit: 120 });
    const raw = res?.ok && Array.isArray(res.data) ? filterBlockedPortraits(res.data) : [];
    if (raw.length > 0) {
      const prio = raw.filter((it) => (it.tier || it.kind) === preferTier);
      const pool = (prio.length > 0 ? prio : raw).map((x) => x.url).filter(Boolean);
      const cKey = `${name}::${preferTier}`;
      const start = batchR2Cursor.get(cKey) || 0;
      const out = [];
      for (let i = 0; i < pool.length && out.length < count; i += 1) {
        const u = pool[(start + i) % pool.length];
        if (usedUrls instanceof Set && usedUrls.has(u)) continue;
        out.push(u);
        if (usedUrls instanceof Set) usedUrls.add(u);
      }
      batchR2Cursor.set(cKey, (start + Math.max(1, out.length)) % Math.max(1, pool.length));
      if (out.length > 0) return out;
    }
  } catch {}
  const fallback = resolveCountyBuiltinPortrait(name);
  return fallback ? [fallback] : [];
}

/**
 * 执行一次全城 7 大平台联动批量生成，并落盘至当前 scopeKey 的社交存储
 */
export async function runTownBatchRefresh({
  api,
  scopeKey,
  placeName = '金河县',
  onToast = () => {},
} = {}) {
  if (!api?.phone?.generateSocialAppFeed) {
    return { ok: false, error: '当前环境不支持社交 AI 生成' };
  }
  const prevState = loadPhoneSocialState(scopeKey);
  const recentAuthors = [
    ...(prevState.weibo?.posts || []).slice(0, 5).map((x) => x.author),
    ...(prevState.twitter?.tweets || []).slice(0, 5).map((x) => x.author),
    ...(prevState.ins?.posts || []).slice(0, 5).map((x) => x.author),
    ...(prevState.xhs?.notes || []).slice(0, 5).map((x) => x.author),
  ].filter((x) => x && x !== '我');
  const recentTopics = (prevState.weibo?.hotList || []).slice(0, 8).map((x) => x.title).filter(Boolean);
  const res = await api.phone.generateSocialAppFeed({
    appId: 'town_batch',
    count: 2,
    recentAuthors,
    recentTopics,
  });
  if (!res?.ok) {
    const msg = res?.error?.message || '全城动态批量生成失败';
    onToast(msg, 'warning');
    return { ok: false, error: msg };
  }
  const data = res.data?.['pay' + 'load'] || {};
  const now = Date.now();
  const usedR2Urls = new Set();

  const stats = { moments: 0, weibo: 0, tieba: 0, xhs: 0, twitter: 0, ins: 0, porn: 0 };

  updatePhoneSocialState(scopeKey, (s) => {
    // 1. 微信朋友圈（15 姝熟人用本人 R2，陌生好友不串脸）
    if (Array.isArray(data.moments) && data.moments.length > 0) {
      const added = data.moments.map((m, i) => {
        const author = String(m.author || '林雅琪').trim();
        const isPreset = isPresetCastAuthor(author);
        const photos = isPreset ? pickGirlR2(api, author, String(m.tierHint || 'ecchi'), 2) : [];
        return {
          id: `mom_b_${now}_${i}`,
          author,
          timeLabel: String(m.timeLabel || '刚刚'),
          location: String(m.location || placeName),
          content: String(m.content || ''),
          imagePrompt: String(m.imagePrompt || ''),
          photos,
          likes: Array.isArray(m.likes) ? m.likes.map(String).slice(0, 8) : [],
          commentsList: Array.isArray(m.comments)
            ? m.comments.map((c) => ({ user: String(c.user || '好友'), replyTo: String(c.replyTo || ''), text: String(c.text || '') }))
            : [],
        };
      }).filter((x) => x.content);
      if (added.length > 0) {
        s.moments.aiPosts = [...added, ...(s.moments.aiPosts || [])].slice(0, 30);
        stats.moments = added.length;
      }
    }

    // 2. 微博热搜与正文（同时写 hotList 与 hotSearches）
    const wbHot = Array.isArray(data.weibo?.hotSearches) ? data.weibo.hotSearches : [];
    const wbPosts = Array.isArray(data.weibo?.posts) ? data.weibo.posts : [];
    if (wbHot.length > 0) {
      const mappedHot = wbHot.map((h, i) => ({
        rank: Number(h.rank) || i + 1,
        title: String(h.title || '').trim(),
        heat: String(h.heat || `${80 + i * 19}万`),
        badge: String(h.badge || (i === 0 ? '爆' : i === 1 ? '热' : '')),
      })).filter((h) => h.title).slice(0, 8);
      s.weibo.hotList = mappedHot;
      s.weibo.hotSearches = mappedHot;
    }
    if (wbPosts.length > 0) {
      const added = wbPosts.map((p, i) => {
        const author = String(p.author || '金河同城吃瓜君').trim();
        const isPreset = isPresetCastAuthor(author);
        const imagePrompt = String(p.imagePrompt || '').trim();
        if (!isPreset) ensureStrangerProfile(scopeKey, { author, archetype: String(p.verified || '微博博主'), imagePrompt });
        const photos = isPreset ? pickGirlR2(api, author, String(p.tierHint || 'ecchi'), 2) : [];
        return {
          id: `wb_b_${now}_${i}`,
          author,
          verified: String(p.verified || ''),
          avatar: resolveSocialAuthorAvatar(scopeKey, { author }),
          device: String(p.device || 'iPhone 16 Pro'),
          timeLabel: String(p.timeLabel || '刚刚'),
          content: String(p.content || ''),
          imagePrompt,
          photos,
          reposts: Number(p.reposts) || 16,
          comments: Number(p.comments) || 28,
          likes: Number(p.likes) || 198,
          replies: Array.isArray(p.replies) ? p.replies.map((r) => ({ user: String(r.user || '网友'), text: String(r.text || '') })) : [],
          isAi: true,
        };
      }).filter((x) => x.content);
      if (added.length > 0) {
        s.weibo.posts = [...added, ...(s.weibo.posts || [])].slice(0, 36);
        stats.weibo = added.length;
      }
    }

    // 3. 金河县吧
    if (Array.isArray(data.tieba) && data.tieba.length > 0) {
      const added = data.tieba.map((t, i) => ({
        id: `tb_b_${now}_${i}`,
        category: String(t.category || '实拍爆料'),
        title: String(t.title || '').trim(),
        author: String(t.author || '解放路老哥').trim(),
        level: Number(t.level) || 9,
        timeLabel: String(t.timeLabel || '刚刚'),
        repliesCount: Number(t.repliesCount) || 34,
        preview: String(t.preview || t.floors?.[0]?.text || '').slice(0, 120),
        floors: Array.isArray(t.floors) && t.floors.length > 0
          ? t.floors.map((f, fi) => ({
              floor: Number(f.floor) || fi + 1,
              author: String(f.author || (fi === 0 ? t.author : '吧友')).trim(),
              level: Number(f.level) || 8,
              ip: String(f.ip || '江岚'),
              isOp: fi === 0 || Boolean(f.isOp),
              text: String(f.text || ''),
              subReplies: Array.isArray(f.subReplies) ? f.subReplies.map((sr) => ({ user: String(sr.user || '吧友'), text: String(sr.text || '') })) : [],
            }))
          : [{ floor: 1, author: String(t.author || '老哥'), level: 9, ip: '江岚', isOp: true, text: String(t.preview || t.title || ''), subReplies: [] }],
      })).filter((x) => x.title);
      if (added.length > 0) {
        s.tieba.threads = [...added, ...(s.tieba.threads || [])].slice(0, 30);
        stats.tieba = added.length;
      }
    }

    // 4. 小红书（非 15 姝绝不塞 15 姝 R2，保留 imagePrompt 供方案 A 待显影卡按需现画）
    if (Array.isArray(data.xhs) && data.xhs.length > 0) {
      const added = data.xhs.map((n, i) => {
        const author = String(n.author || STRANGER_PERSONAS[i % STRANGER_PERSONAS.length].name).trim();
        const isPreset = isPresetCastAuthor(author);
        const imagePrompt = String(n.imagePrompt || '').trim();
        if (!isPreset) ensureStrangerProfile(scopeKey, { author, archetype: String(n.category || '小红书穿搭博主'), imagePrompt });
        const photos = isPreset ? pickGirlR2(api, author, String(n.tierHint || 'ecchi'), 3) : [];
        return {
          id: `xhs_b_${now}_${i}`,
          category: String(n.category || '金河同城'),
          author,
          title: String(n.title || '').trim(),
          content: String(n.content || ''),
          imagePrompt,
          tags: Array.isArray(n.tags) ? n.tags.map(String).slice(0, 6) : ['金河同城'],
          photos,
          likes: Number(n.likes) || 260,
          collects: Number(n.collects) || 74,
          location: String(n.location || placeName),
          comments: Array.isArray(n.comments) ? n.comments.map((c) => ({ user: String(c.user || '薯友'), text: String(c.text || '') })) : [],
        };
      }).filter((x) => x.title || x.content);
      if (added.length > 0) {
        s.xhs.notes = [...added, ...(s.xhs.notes || [])].slice(0, 36);
        stats.xhs = added.length;
      }
    }

    // 5. X (Twitter)
    if (Array.isArray(data.twitter) && data.twitter.length > 0) {
      const added = data.twitter.map((t, i) => {
        const author = String(t.author || STRANGER_PERSONAS[(i + 2) % STRANGER_PERSONAS.length].name).trim();
        const handle = String(t.handle || `@${author.slice(0, 8)}_night`);
        const isPreset = isPresetCastAuthor(author);
        const imagePrompt = String(t.imagePrompt || '').trim();
        if (!isPreset) ensureStrangerProfile(scopeKey, { author, handle, archetype: String(t.archetype || 'X 综合网友'), imagePrompt });
        const photos = isPreset ? pickGirlR2(api, author, String(t.tierHint || 'sfw'), 2, usedR2Urls) : [];
        const isEcchi = t.feedTab === 'ecchi' || t.category === 'sensual' || t.tierHint === 'nsfw';
        return {
          id: `tw_b_${now}_${i}`,
          author,
          handle,
          archetype: String(t.archetype || 'X 综合网友'),
          category: String(t.category || (isEcchi ? 'sensual' : 'life')),
          feedTab: isEcchi ? 'ecchi' : 'foryou',
          imagePrompt,
          avatar: resolveSocialAuthorAvatar(scopeKey, { author, handle }),
          verified: Boolean(t.verified || isEcchi),
          isSensitive: isEcchi,
          timeLabel: String(t.timeLabel || '刚刚'),
          content: String(t.content || ''),
          photos,
          repliesCount: Number(t.repliesCount) || 24,
          retweets: Number(t.retweets) || 42,
          likes: Number(t.likes) || 510,
          views: String(t.views || '2.1万'),
          replies: Array.isArray(t.replies) ? t.replies.map((r) => ({ user: String(r.user || '网友'), handle: String(r.handle || '@user'), text: String(r.text || '') })) : [],
        };
      }).filter((x) => x.content);
      if (added.length > 0) {
        s.twitter.tweets = [...added, ...(s.twitter.tweets || [])].slice(0, 36);
        stats.twitter = added.length;
      }
    }

    // 6. Instagram
    if (Array.isArray(data.ins) && data.ins.length > 0) {
      const added = data.ins.map((p, i) => {
        const author = String(p.author || STRANGER_PERSONAS[(i + 4) % STRANGER_PERSONAS.length].name).trim();
        const handle = String(p.handle || `${author.slice(0, 8)}.ig`);
        const isPreset = isPresetCastAuthor(author);
        const imagePrompt = String(p.imagePrompt || '').trim();
        if (!isPreset) ensureStrangerProfile(scopeKey, { author, handle, archetype: String(p.archetype || '氛围感穿搭博主'), imagePrompt });
        const photos = isPreset ? pickGirlR2(api, author, String(p.tierHint || 'ecchi'), 3) : [];
        return {
          id: `ins_b_${now}_${i}`,
          author,
          handle,
          archetype: String(p.archetype || '氛围感穿搭博主'),
          imagePrompt,
          avatar: resolveSocialAuthorAvatar(scopeKey, { author, handle }),
          location: String(p.location || `Jianglan · ${placeName}`),
          timeLabel: String(p.timeLabel || 'JUST NOW'),
          caption: String(p.caption || ''),
          photos,
          likes: Number(p.likes) || 480,
          comments: Array.isArray(p.comments) ? p.comments.map((c) => ({ user: String(c.user || 'ig_user'), text: String(c.text || '') })) : [],
        };
      }).filter((x) => x.caption);
      if (added.length > 0) {
        s.ins.posts = [...added, ...(s.ins.posts || [])].slice(0, 36);
        stats.ins = added.length;
      }
    }

    // 7. JinheHub
    if (Array.isArray(data.porn) && data.porn.length > 0) {
      const added = data.porn.map((v, i) => {
        const actor = String(v.actor || '').trim();
        const isPreset = Boolean(actor && isPresetCastAuthor(actor));
        const imagePrompt = String(v.imagePrompt || '').trim();
        if (actor && !isPreset) ensureStrangerProfile(scopeKey, { author: actor, archetype: String(v.archetype || '暗网新晋女主'), imagePrompt });
        const frames = isPreset ? pickGirlR2(api, actor, 'nsfw', 3) : [];
        return {
          id: `ph_b_${now}_${i}`,
          category: String(v.category || '同城私密'),
          actor,
          archetype: String(v.archetype || '暗网新晋女主'),
          title: String(v.title || '').trim(),
          uploader: String(v.uploader || '金河暗夜制片'),
          duration: String(v.duration || '16:40'),
          views: String(v.views || '12.4万次观看'),
          rating: String(v.rating || '98%'),
          tags: Array.isArray(v.tags) ? v.tags.map(String).slice(0, 6) : ['金河同城'],
          imagePrompt,
          frames,
          comments: Array.isArray(v.comments) ? v.comments.map((c) => ({ user: String(c.user || '老司机'), time: String(c.time || '刚刚'), text: String(c.text || '') })) : [],
        };
      }).filter((x) => x.title);
      if (added.length > 0) {
        s.porn.videos = [...added, ...(s.porn.videos || [])].slice(0, 30);
        stats.porn = added.length;
      }
    }

    return s;
  });

  savePhoneAiConfig({ lastBatchAt: now });
  // 若卡端声明 publicBuzzVersion >= 1，把 Top 2 公开热搜标题轻量同步为卡端公开街头背景（不含私聊与账单）
  if (Array.isArray(data.weibo?.hotSearches) && data.weibo.hotSearches.length > 0) {
    const topBuzz = data.weibo.hotSearches
      .map((h) => String(h?.title || '').trim())
      .filter(Boolean)
      .slice(0, 2);
    if (topBuzz.length > 0) {
      void api?.countyControl?.syncPublicBuzzToCard?.(topBuzz)?.catch?.(() => {});
    }
  }
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const srcName = describeAiRouteSource(res.data?.source);
  const summary = `已由${srcName}一次刷新全城 ${total} 条联动动态（圈${stats.moments}/博${stats.weibo}/吧${stats.tieba}/红${stats.xhs}/X${stats.twitter}/Ins${stats.ins}/影${stats.porn}）`;
  onToast(summary, 'info');
  return { ok: true, stats, total, source: res.data?.source, summary };
}
