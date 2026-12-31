import {createExtractionControls} from './generation_settings.js';
import {responseOptions} from '../core/prompt_budget_center.js';
/**
 * 金河宇宙 OS 8.2 · 通用卡手机原生高质感 App 套件（纯 DOM，零 innerHTML，严格按当前卡/存档隔离）
 *
 * 包含原生运行在手机屏内的 7 大高频 App（不再弹出外框 #jh82）：
 * - u8_weibo（微博热搜）
 * - u8_xhs（小红书双列瀑布流）
 * - u8_forum（校园/同城论坛）
 * - u8_shop（美团/购物商城）
 * - u8_scout（星探 · 人物档案与羁绊）
 * - u8_wardrobe（时尚衣橱 · OOTD 与真实 AI 生图）
 * - u8_assistant（AI 智能管家 · 手机屏内聊天气泡）
 */

import { discoverCardPortraits } from '../core/universal_portrait_discoverer.js';
import { generatePhoneAppImage, getPhoneImageGenConfig } from '../core/phone_image_gen.js';
import { NAI_MODELS, NAI_DEFAULT_NEGATIVE_PROMPT } from '../core/media_hub.js';
import { WARDROBE_SLOTS, WARDROBE_GENRE_ALIASES, normalizeWardrobe, saveOutfit } from '../core/control_catalog.js';
import { DOSSIER_FIELDS, SCENE_ADDON_FIELDS, normalizePersonDossier, relate, syncPeopleToBranchWorldbook } from '../core/control_people.js';
import { visibleExcerpt, extractPublicPlotSnippet } from '../core/universal_links.js';
import { runDiagnostics } from '../core/diagnostics.js';
import { newInstallId } from '../core/chat_scope.js';
import { openImageLightbox } from './image_lightbox.js';
import { fillActiveComposer } from './composer_bridge.js';
import { getGenrePack, getShopHotKeywords } from '../core/phone_genre_prompts.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked' || k === 'open') {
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
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const subStateMap = new Map();
export function clearUniversalSocialSubState(scopeId) {
  if (scopeId) subStateMap.delete(scopeId);
  else subStateMap.clear();
}
function getSubState(scopeId) {
  let s = subStateMap.get(scopeId);
  if (!s) {
    if (subStateMap.size > 20) subStateMap.clear();
    s = {
      scoutSelectedId: '',
      scoutShowAdd: false,
      wardrobeActor: '',
      wardrobeBusy: false,
      wardrobePromptPreview: '',
      wardrobeShowImgCfg: false,
      xhsActiveId: '',
      xhsTab: 'all',
      weiboTab: 'all',
      weiboRepostId: '',
      weiboCommentOpenId: '',
      weiboMenuOpenId: '',
      weiboShowCompose: false,
      weiboShowScope: false,
      xhsShowScope: false,
      forumShowCompose: false,
      forumShowScope: false,
      forumTab: 'all',
      forumDetailId: '',
      forumOnlyOp: false,
      shopCat: '全部',
      shopTab: 'browse',
      shopQuery: '',
      shopDetailId: '',
      shopSelectedSpec: '',
      aiBusy: false,
      imgBusyId: '',
    };
    subStateMap.set(scopeId, s);
  }
  return s;
}

function getDiscovered(uctx) {
  const list = (k) => uctx.fields?.selected?.[k]?.[0]?.entries || [];
  return discoverCardPortraits({
    cardData: uctx.cardData,
    cardName: uctx.cardName,
    avatar: uctx.avatar,
    messages: uctx.messages,
    manualImages: uctx.local.images || {},
    hiddenUrls: uctx.local.hiddenPortraits || [],
    knownActors: list('actors'),
    allowAutoDiscover: uctx.prefs.autoDiscoverPortrait !== false,
    allowCoverFallback: uctx.prefs.allowCoverFallback !== false,
  });
}

function collectAllActors(uctx, discovered) {
  const sel = uctx.fields?.selected || {};
  const known = sel.actors?.[0]?.entries || [];
  const contacts = sel.contacts?.[0]?.entries || [];
  const custom = Array.isArray(uctx.local?.people) ? uctx.local.people : [];
  const hiddenCustomNames = new Set(
    custom.filter((p) => p && (p.state || p.blocked || p.hidden)).map((p) => String(p.name || '').trim()).filter(Boolean),
  );
  const out = [];
  const seenIds = new Set();
  const claimedNames = new Set();

  const push = (actorId, name, extra = {}) => {
    const id = String(actorId || '').trim();
    const nm = String(name || '').trim();
    if (!id || !nm || seenIds.has(id)) return;
    seenIds.add(id);
    const pics = discovered.byName.get(nm) || [];
    out.push({
      id,
      name: nm,
      avatar: pics[0]?.url || (nm === uctx.cardName ? uctx.coverUrl : ''),
      portraitCount: pics.length,
      ...extra,
    });
  };

  // 1. Local people keep every distinct ID — NEVER merge same-name people by name!
  for (const p of custom) {
    if (!p || p.state || p.blocked || p.hidden) continue;
    const pid = String(p.id || '').trim();
    if (!pid) continue;
    claimedNames.add(String(p.name || '').trim());
    push(pid, p.name, { customId: pid, role: p.role || '本档人物', bio: p.note || '', source: 'custom', sourceLabel: '玩家本档档案' });
  }
  // 2. Card actors/contacts use stable key; only skip if same card key already added or exact unambiguous single local match
  for (const a of known) {
    const nm = String(a?.name || '').trim();
    if (!nm || hiddenCustomNames.has(nm) || claimedNames.has(nm)) continue;
    claimedNames.add(nm);
    push(`card:actor:${a.key || nm}`, nm, { role: a.role || '卡内人物', bio: a.note || '', source: 'card', sourceLabel: '卡内事实' });
  }
  for (const c of contacts) {
    const nm = String(c?.name || '').trim();
    if (!nm || hiddenCustomNames.has(nm) || claimedNames.has(nm)) continue;
    claimedNames.add(nm);
    push(`card:contact:${c.key || nm}`, nm, { role: '联系人', bio: '', source: 'card', sourceLabel: '卡内事实' });
  }
  for (const np of (Array.isArray(uctx.nativePeople) ? uctx.nativePeople : [])) {
    const nm = String(np?.name || '').trim();
    if (!nm || hiddenCustomNames.has(nm) || claimedNames.has(nm)) continue;
    claimedNames.add(nm);
    push(`native:${np.id || nm}`, nm, { avatar: np.avatar || '', role: np.role || '卡内熟人', bio: '', source: 'native', sourceLabel: '卡内熟人' });
  }
  for (const it of discovered.items) {
    if (it.explicitName && !it.isCover) {
      const nm = String(it.name || '').trim();
      if (!nm || hiddenCustomNames.has(nm) || claimedNames.has(nm)) continue;
      claimedNames.add(nm);
      push(`portrait:${nm}`, nm, { role: '立绘人物', bio: '', source: 'portrait', sourceLabel: '立绘识别' });
    }
  }
  if (!out.length) {
    push(`cover:${uctx.cardName || 'main'}`, uctx.cardName || '主角', { role: '当前角色', bio: '', source: 'cover', sourceLabel: '当前角色卡' });
  }
  // Mark duplicate names so UI displays disambiguating ID suffix
  const nameCounts = new Map();
  for (const a of out) nameCounts.set(a.name, (nameCounts.get(a.name) || 0) + 1);
  for (const a of out) {
    a.hasDuplicateName = (nameCounts.get(a.name) || 0) > 1;
    a.displayLabel = a.hasDuplicateName ? `${a.name} (#${a.id.slice(-4)})` : a.name;
  }
  return out;
}

function makeAvatar(url, name, cls = 'jh-u8-real-ava') {
  const init = String(name || '?').trim().slice(0, 1) || '?';
  const fb = () => el('span', { className: `${cls} is-init`, text: init });
  if (!url) return fb();
  const img = el('img', { src: url, alt: name || '', className: cls, loading: 'lazy' });
  img.addEventListener('error', () => img.replaceWith(fb()), { once: true });
  return img;
}

function ensurePersonRecordByActor(local, actor, bio = '') {
  local.people ??= [];
  if (actor?.customId) {
    const byId = local.people.find((p) => p.id === actor.customId && !p.state);
    if (byId) return byId;
  }
  const sourceKey = actor?.id || '';
  if (sourceKey) {
    const bySource = local.people.find((p) => p.sourceKey === sourceKey && !p.state);
    if (bySource) return bySource;
  }
  const rec = {
    id: newInstallId().slice(0, 12),
    name: String(actor?.name || actor || '').trim(),
    sourceKey: sourceKey || undefined,
    note: bio || actor?.bio || '',
    role: actor?.role || '认识的人',
    aliases: [],
    state: '',
  };
  local.people.push(rec);
  return rec;
}

function parseDirectedEdge(edge) {
  if (!edge) return { hasRecord: false, label: '', trust: null, intimacy: null, source: '' };
  const trustRaw = edge?.dimensions?.trust;
  const intRaw = edge?.dimensions?.intimacy;
  return {
    hasRecord: true,
    label: String(edge.label || '').trim(),
    trust: Number.isFinite(Number(trustRaw)) ? Number(trustRaw) : null,
    intimacy: Number.isFinite(Number(intRaw)) ? Number(intRaw) : null,
    source: String(edge.source || '玩家设置'),
  };
}

function getDirectedRelationsForActor(local, actor) {
  const people = Array.isArray(local.people) ? local.people : [];
  const edges = Array.isArray(local.edges) ? local.edges : [];
  let rec = null;
  if (actor?.customId) {
    rec = people.find((p) => p.id === actor.customId && !p.state) || null;
  } else if (actor?.id) {
    rec = people.find((p) => p.sourceKey === actor.id && !p.state) || null;
  }
  if (!rec) {
    return {
      rec: null,
      meToThem: { hasRecord: false, label: '', trust: null, intimacy: null, source: '' },
      themToMe: { hasRecord: false, label: '', trust: null, intimacy: null, source: '' },
    };
  }
  const eOut = edges.find((e) => e.fromId === 'self' && e.toId === rec.id) || null;
  const eIn = edges.find((e) => e.fromId === rec.id && e.toId === 'self') || null;
  return {
    rec,
    meToThem: parseDirectedEdge(eOut),
    themToMe: parseDirectedEdge(eIn),
  };
}

function formatRelationSummary(relDir) {
  if (!relDir?.hasRecord) return '尚未记录';
  const parts = [];
  if (relDir.label) parts.push(relDir.label);
  if (relDir.trust !== null) parts.push(`信任 ${relDir.trust}`);
  if (relDir.intimacy !== null) parts.push(`亲密 ${relDir.intimacy}`);
  return parts.length ? parts.join(' · ') : '尚未记录';
}

export function parseOptionalLikeCount(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

function extractCandidateNames(messages = [], existingNames = []) {
  const exist = new Set(existingNames);
  const hits = new Map();
  const recent = (messages || []).slice(-6).map((m) => visibleExcerpt(m)).filter(Boolean).join('\n');
  const matches = recent.match(/[「“]([\u4e00-\u9fa5]{2,4})[」”]|([\u4e00-\u9fa5]{2,3})(?:笑着|说道|问道|抬头|轻声|皱眉)/g) || [];
  for (const m of matches) {
    const clean = m.replace(/[「“」”笑着说道问道抬头轻声皱眉]/g, '').trim();
    if (clean.length >= 2 && clean.length <= 4 && !exist.has(clean)) {
      hits.set(clean, (hits.get(clean) || 0) + 1);
    }
  }
  return [...hits.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 6);
}

const OUTFIT_PRESETS = Object.freeze([
  { id: 'campus', label: '校园清纯', icon: '🎀', slots: { head: '白色蝴蝶结发带', top: '学院风白衬衫配深蓝领结', bottom: '高腰格纹百褶短裙', outer: '米色针织开衫', shoes: '黑色玛丽珍皮鞋配过膝白袜', accessory: '银色细链锁骨项链', other: '帆布托特包' } },
  { id: 'office', label: '职场通勤', icon: '💼', slots: { head: '珍珠抓夹微卷长发', top: '真丝雪纺白衬衫', bottom: '高腰修身黑色一步裙', outer: '燕麦色廓形小西装', shoes: '裸色细跟高跟鞋配薄黑丝', accessory: '玫瑰金腕表与珍珠耳钉', other: '焦糖色手提公文包' } },
  { id: 'gala', label: '晚宴高定', icon: '✨', slots: { head: '碎钻星芒侧边发卡', top: '酒红色丝绒修身礼服', bottom: '高开叉拖地礼服长裙摆', outer: '奶白色轻软短披肩', shoes: '香槟金水钻一字带高跟鞋', accessory: '星月碎钻颈链与垂坠耳环', other: '珠光贝壳链条手拿包' } },
  { id: 'home', label: '居家慵懒', icon: '☁️', slots: { head: '毛绒兔耳发箍低丸子头', top: '奶杏色宽松露肩针织毛衣', bottom: '浅灰纯棉居家短裤', outer: '软糯法兰绒长开衫', shoes: '奶白色毛绒居家拖鞋', accessory: '细银脚链', other: '温热马克杯' } },
  { id: 'hanfu', label: '古风汉服', icon: '🏮', slots: { head: '羊脂玉步摇流苏发簪', top: '月白绣梅交领琵琶袖短袄', bottom: '绯红织金马面褶裙', outer: '薄雾轻纱大袖披帛', shoes: '云纹绣花翘头布履', accessory: '双鱼青玉佩与银镯', other: '竹影团扇' } },
  { id: 'street', label: '街头潮酷', icon: '🖤', slots: { head: '暗黑金属链条贝雷帽', top: '修身机能风短款上衣', bottom: '高腰复古做旧微喇牛仔裤', outer: '廓形复古黑皮衣', shoes: '厚底机车马丁靴', accessory: '多层银色叠戴项链', other: '铆钉腋下机车包' } },
]);

function extractJsonBlock(raw) {
  const txt = String(raw || '').trim();
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : txt).trim();
  const firstObj = candidate.indexOf('{');
  const lastObj = candidate.lastIndexOf('}');
  if (firstObj >= 0 && lastObj > firstObj) {
    try {
      return JSON.parse(candidate.slice(firstObj, lastObj + 1));
    } catch {}
  }
  return null;
}

export function getRecentPlotSnippet(messages = [], { generating = false } = {}) {
  return extractPublicPlotSnippet(messages, { generating, maxChars: 340 });
}

function matchActorAvatar(name, actors, fallbackUrl = '') {
  const nm = String(name || '').trim();
  if (!nm) return fallbackUrl;
  const hit = actors.find((a) => a.name === nm || nm.includes(a.name) || a.name.includes(nm));
  return hit?.avatar || fallbackUrl;
}

function stripLegacySeeds(list, prefix) {
  if (!Array.isArray(list)) return [];
  return list.filter((it) => !String(it?.id || '').startsWith(prefix));
}

export async function runOneTapAllSocialRefresh(uctx, { api, toast = () => {}, rerender = () => {} } = {}) {
  const { local, saveChat, genre } = uctx;
  const gPack = getGenrePack(genre);
  const discovered = getDiscovered(uctx);
  const actors = collectAllActors(uctx, discovered);
  const place = uctx.fields?.selected?.place?.[0]?.value || uctx.cardName;
  const recentAuthors = [
    ...(Array.isArray(local.weiboPosts) ? local.weiboPosts.slice(0, 4).map((p) => p?.author) : []),
    ...(Array.isArray(local.xhsNotes) ? local.xhsNotes.slice(0, 4).map((n) => n?.author) : []),
  ].filter(Boolean);
  const recentTopics = [
    ...(Array.isArray(local.weiboHotTopics) ? local.weiboHotTopics.slice(0, 4).map((h) => h?.title) : []),
    ...(Array.isArray(local.forumPosts) ? local.forumPosts.slice(0, 4).map((f) => f?.title) : []),
  ].filter(Boolean);
  const res = await api?.phone?.requestUniversalFeedBatch?.({
    platform: 'all_social',
    cardName: uctx.cardName,
    genre,
    place,
    actors: actors.map((a) => a.name),
    recentAuthors,
    recentTopics,
    snippet: getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) }),
  });
  if (!res?.ok || !res.text) {
    toast(res?.error || '未收到模型内容，请检查酒馆模型连接', 'warning');
    return false;
  }
  const parsed = extractJsonBlock(res.text);
  if (!parsed || typeof parsed !== 'object') {
    toast('模型返回格式未能解析，请重试一次', 'warning');
    return false;
  }
  let wbCount = 0;
  let xhsCount = 0;
  let fmCount = 0;
  if (parsed.weibo) {
    local.weiboPosts = stripLegacySeeds(local.weiboPosts, 'wb_seed_');
    if (Array.isArray(parsed.weibo.hotTopics) && parsed.weibo.hotTopics.length) {
      local.weiboHotTopics = parsed.weibo.hotTopics.slice(0, 8).map((ht, i) => ({
        rank: i + 1,
        title: String(ht?.title || ht || '').trim(),
        badge: String(ht?.badge || '').slice(0, 2),
      })).filter((x) => x.title);
    }
    const added = (Array.isArray(parsed.weibo.posts) ? parsed.weibo.posts : []).map((it, idx) => {
      const author = String(it?.author || '匿名博主').trim();
      return {
        id: `wb_${Date.now()}_${idx}`,
        author,
        avatar: matchActorAvatar(author, actors, ''),
        tag: idx === 0 ? '热' : '新',
        time: '刚刚',
        text: String(it?.text || '').trim(),
        likes: parseOptionalLikeCount(it?.likes),
        liked: false,
        comments: Array.isArray(it?.comments) ? it.comments.map((c) => String(c).trim()).filter(Boolean) : [],
        imageUrl: '',
      };
    }).filter((p) => p.text);
    wbCount = added.length;
    if (added.length) local.weiboPosts.unshift(...added);
  }
  if (parsed.xhs && Array.isArray(parsed.xhs.notes)) {
    local.xhsNotes = stripLegacySeeds(local.xhsNotes, 'xhs_seed_');
    const added = parsed.xhs.notes.map((it, idx) => {
      const author = String(it?.author || '匿名博主').trim();
      const ava = matchActorAvatar(author, actors, '');
      const pics = discovered.byName.get(author) || [];
      const tags = Array.isArray(it?.tags)
        ? it.tags.map((t) => String(t || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 6)
        : [];
      const notePlace = String(it?.place || '').trim().slice(0, 24);
      return {
        id: `xhs_${Date.now()}_${idx}`,
        author,
        avatar: ava,
        cover: pics[idx % Math.max(1, pics.length)]?.url || ava || '',
        title: String(it?.title || '').trim() || `${author}的日常笔记`,
        body: String(it?.body || '').trim(),
        tags,
        place: notePlace,
        likes: parseOptionalLikeCount(it?.likes),
        liked: false,
        comments: [],
      };
    }).filter((x) => x.body || x.title);
    xhsCount = added.length;
    if (added.length) local.xhsNotes.unshift(...added);
  }
  if (parsed.forum && Array.isArray(parsed.forum.threads)) {
    local.forumPosts = stripLegacySeeds(local.forumPosts, 'fm_seed_');
    const added = parsed.forum.threads.map((th, idx) => ({
      id: `fm_${Date.now()}_${idx}`,
      tag: String(th?.tag || '热帖').slice(0, 6),
      title: String(th?.title || '').trim() || '匿名新帖',
      author: String(th?.author || `匿名路人 #${100 + idx}`).trim(),
      time: '刚刚',
      body: String(th?.body || '').trim(),
      replies: Array.isArray(th?.replies)
        ? th.replies.map((r, ri) => ({ author: String(r?.author || `${ri + 2}楼`).trim(), text: String(r?.text || '').trim() })).filter((r) => r.text)
        : [],
    })).filter((x) => x.body || x.title);
    fmCount = added.length;
    if (added.length) local.forumPosts.unshift(...added);
  }
  await saveChat(local);
  toast(`1 次 AI 已刷新：${gPack.weibo} ${wbCount} 条 · ${gPack.xhs} ${xhsCount} 篇 · ${gPack.forum} ${fmCount} 帖`, 'info');
  rerender();
  return true;
}

export function renderSimpleImageGenCard({ api, uctx, toast = () => {}, onSaved = () => {} } = {}) {
  const card = el('div', { className: 'jh-phone-card jh-img-cfg-card' });
  card.appendChild(el('div', { className: 'jh-phone-section-title', text: '🎨 生图接口与画师串设置（NAI / /sd / ComfyUI / OpenAI）' }));
  const host = el('div', { className: 'jh-u8-form-stack', text: '正在读取生图配置…' });
  card.appendChild(host);

  let activeCh = 'novel';
  let curCfg = null;
  let keyPresence = {};
  let testBusy = false;
  let previewUrl = '';

  const CHANNELS = [
    { id: 'novel', label: '🎨 NovelAI (NAI)' },
    { id: 'st_sd', label: '🔌 酒馆 /sd' },
    { id: 'comfy', label: '🧩 ComfyUI' },
    { id: 'openai', label: '🌐 OpenAI 兼容' },
  ];

  const renderForm = () => {
    host.textContent = '';
    host.appendChild(
      el('div', { className: 'jh-u8-cap-grid' }, CHANNELS.map((c) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${activeCh === c.id ? ' is-active' : ''}`,
          text: c.label,
          onClick: () => { activeCh = c.id; renderForm(); },
        }),
      )),
    );

    if (activeCh === 'st_sd') {
      host.appendChild(
        el('div', {
          className: 'jh-phone-row-sub',
          text: '直接使用酒馆原生「图片生成 (/sd)」扩展出图，无需重复填 Key。点击保存后衣橱与朋友圈将自动调用酒馆 /sd。',
        }),
      );
      host.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          text: '💾 切换为酒馆自带 /sd',
          onClick: async () => {
            await api?.media?.configure?.({
              enabled: true,
              tasks: { portrait: { channel: '' }, album: { channel: '' }, scene: { channel: '' } },
            });
            toast('已切换为优先调用酒馆自带 /sd 生图', 'info');
            onSaved();
          },
        }),
      );
      return;
    }

    const ch = curCfg?.channels?.[activeCh] || {};
    const hasKey = Boolean(keyPresence?.channels?.[activeCh]);
    const isNai = activeCh === 'novel';
    const isComfy = activeCh === 'comfy';

    const baseInp = el('input', {
      type: 'url',
      className: 'jh-phone-input',
      value: ch.base || '',
      placeholder: isNai
        ? '留空默认官方 https://image.novelai.net/ai/generate-image（支持填反代地址）'
        : isComfy
          ? '例如 http://127.0.0.1:8188'
          : '例如 https://api.openai.com/v1',
    });

    const keyInp = el('input', {
      type: 'password',
      className: 'jh-phone-input',
      value: '',
      placeholder: hasKey
        ? '已安全保存密钥（留空保持不变，填新值则覆盖）'
        : isNai
          ? '填写 NovelAI Persistent API Token (pst-...)'
          : '填写 API Key（仅存本机隔离密钥仓，绝不随导出外泄）',
    });

    let modelEl;
    if (isNai) {
      modelEl = el('select', { className: 'jh-phone-input' }, NAI_MODELS.map((m) =>
        el('option', { value: m.id, text: m.label }),
      ));
      modelEl.value = NAI_MODELS.some((m) => m.id === ch.model) ? ch.model : 'nai-diffusion-4-5-full';
    } else {
      modelEl = el('input', {
        type: 'text',
        className: 'jh-phone-input',
        value: ch.model || '',
        placeholder: isComfy ? '模型名（选填，留空沿用工作流）' : '模型名（如 gpt-image-1 / flux）',
      });
    }

    const artistInp = el('textarea', {
      className: 'jh-phone-input',
      rows: '2',
      value: ch.artistPrompt || '',
      placeholder: '画师串 / 画风串（例如：artist:ciloranko, artist:wlop, best quality, amazing quality）',
    });
    const posInp = el('input', {
      type: 'text',
      className: 'jh-phone-input',
      value: ch.positivePrompt || '',
      placeholder: '正向画质补充词（选填，如 very aesthetic, absurdres）',
    });
    const negInp = el('textarea', {
      className: 'jh-phone-input',
      rows: '2',
      value: ch.negativePrompt || '',
      placeholder: '负向提示词 / UC（选填，点下方按钮可一键填入 NAI 常用防崩负向词）',
    });
    const proxyCb = el('input', { type: 'checkbox', checked: Boolean(ch.useStProxy) });

    host.append(...[
      el('div', { className: 'jh-img-cfg-lbl', text: isNai ? 'NAI 接口地址（可填官方或自定义中转/反代）' : isComfy ? 'ComfyUI 服务地址' : '生图接口地址 (Base URL)' }),
      baseInp,
      !isComfy ? el('div', { className: 'jh-img-cfg-lbl', text: isNai ? 'NAI Token (API Key)' : 'API Key' }) : null,
      !isComfy ? keyInp : null,
      el('div', { className: 'jh-img-cfg-lbl', text: isNai ? 'NAI 模型版本' : '模型名称' }),
      modelEl,
      el('div', { className: 'jh-img-cfg-lbl', text: '✨ 画师串（Artist Tags，生图自动拼入最前）' }),
      artistInp,
      el('div', { className: 'jh-img-cfg-lbl', text: '正向补充词（选填）' }),
      posInp,
      el('div', { className: 'jh-img-cfg-lbl', text: '负向提示词 / UC（选填）' }),
      negInp,
      isNai
        ? el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '一键填入 NAI 默认防崩负向词',
            onClick: () => { negInp.value = NAI_DEFAULT_NEGATIVE_PROMPT; },
          })
        : null,
      el('label', { className: 'jh-img-cfg-check' }, [proxyCb, el('span', { text: '经酒馆反代请求（浏览器直连报错跨域时勾选）' })]),
      el('div', { className: 'jh-u8-cap-grid' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          text: '💾 保存生图与画师串',
          onClick: async () => {
            const patchChannel = {
              ...ch,
              base: baseInp.value.trim(),
              model: modelEl.value.trim(),
              artistPrompt: artistInp.value.trim(),
              positivePrompt: posInp.value.trim(),
              negativePrompt: negInp.value.trim(),
              useStProxy: proxyCb.checked,
            };
            const keysPatch = (!isComfy && keyInp.value.trim()) ? { channels: { [activeCh]: keyInp.value.trim() } } : {};
            const res = await api?.media?.configure?.(
              {
                enabled: true,
                channels: { [activeCh]: patchChannel },
                tasks: {
                  portrait: { channel: activeCh },
                  album: { channel: activeCh },
                  scene: { channel: activeCh },
                },
              },
              keysPatch,
            );
            if (res?.ok) {
              curCfg = res.data?.config || curCfg;
              keyPresence = res.data?.keyPresence || keyPresence;
              toast(`已保存 ${CHANNELS.find((x) => x.id === activeCh)?.label || activeCh} 与画师串配置！`, 'info');
              renderForm();
              onSaved();
            } else {
              toast(res?.message || res?.error || '保存生图配置失败', 'warning');
            }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm',
          disabled: testBusy,
          text: testBusy ? '试画中…' : '🎨 试画一张测试',
          onClick: async () => {
            testBusy = true;
            renderForm();
            try {
              const res = await generatePhoneAppImage({
                api,
                scopeKey: uctx?.viewKey || 'test',
                appLabel: '生图连通性测试',
                actorName: uctx?.cardName || '角色',
                imagePrompt: '1girl, solo, casual stylish outfit, soft sunlight portrait, upper body, detailed eyes',
                placeName: uctx?.cardName || 'city',
                tierOverride: 'sfw',
                usePresetDna: false,
                allowWhenR2Only: true,
              });
              if (res?.ok && res?.data?.url) {
                previewUrl = res.data.url;
                toast('测试出图成功！衣橱与朋友圈都可以直接出图了', 'info');
              } else {
                toast(res?.error?.message || '测试出图未返回图片，请先点保存再检查地址/Token', 'warning');
              }
            } finally {
              testBusy = false;
              renderForm();
            }
          },
        }),
      ]),
      previewUrl
        ? el('img', {
            src: previewUrl,
            alt: '测试出图预览',
            className: 'jh-img-test-preview',
            onClick: () => openImageLightbox(previewUrl, '生图测试预览'),
          })
        : null,
    ].filter(Boolean));
  };

  Promise.resolve(api?.media?.getStatus?.()).then((res) => {
    if (res?.ok && res.data?.config) {
      curCfg = res.data.config;
      keyPresence = res.data.keyPresence || {};
      const taskCh = curCfg.tasks?.portrait?.channel || '';
      if (taskCh && CHANNELS.some((c) => c.id === taskCh)) activeCh = taskCh;
    }
    renderForm();
  }).catch(() => renderForm());

  return card;
}

// 微信只认带身份键的会话。兼容早期商城直接存入的数组和行囊的独立赠礼记录。
export function ensurePhoneThread(local, key) {
  const threads = local.threads ??= {};
  const raw = threads[key];
  if (Array.isArray(raw)) return threads[key] = { lines: raw, draft: '' };
  const thread = raw && typeof raw === 'object' ? raw : (threads[key] = {});
  if (!Array.isArray(thread.lines)) thread.lines = [];
  thread.draft ??= '';
  return thread;
}

export function giftPeer(uctx, name) {
  const contacts = uctx.fields.selected.contacts?.[0]?.entries || [];
  const matches = contacts.filter(c => c.name === name);
  // 同名账号不自动合并，保留已有的手动会话。
  const manual = uctx.local.customContacts?.includes(name);
  const key = !manual && matches.length === 1 ? (matches[0].key || name) : `custom:${name}`;
  return JSON.stringify({ key, name });
}

export function recoverBagGifts(uctx) {
  const { local, cardName } = uctx;
  const oldKey = `card:${cardName}`;
  const legacy = local.chats?.[oldKey];
  if (!Array.isArray(legacy?.lines)) return;
  const gifts = legacy.lines.filter(line => line?.mine && line.text?.startsWith('【赠礼】'));
  if (!gifts.length) return;
  const key = giftPeer(uctx, cardName);
  if (JSON.parse(key).key === `custom:${cardName}`) local.customContacts = [...new Set([...(local.customContacts || []), cardName])];
  ensurePhoneThread(local, key).lines.unshift(...gifts);
  legacy.lines = legacy.lines.filter(line => !gifts.includes(line));
}

export async function sendPhoneGift(uctx, name, text, onSwitchApp) {
  if (!name || !uctx.enabled.includes('device')) return false;
  const { local, saveChat } = uctx;
  const peerKey = giftPeer(uctx, name);
  const prev = local.customContacts;
  if (JSON.parse(peerKey).key === `custom:${name}`) local.customContacts = [...new Set([...(prev || []), name])];
  const thread = ensurePhoneThread(local, peerKey);
  const line = { mine: true, kind: 'text', text, at: Date.now() };
  thread.lines.push(line);
  if (!await saveChat(local)) {
    thread.lines = thread.lines.filter(item => item !== line);
    local.customContacts = prev;
    return false;
  }
  onSwitchApp('u8_chat', { peerName: name, peerKey });
  return true;
}

export function renderUniversalSocialApp(appId, uctx, { api, rerender, toast = () => {}, onSwitchApp = () => {} }) {
  const { local, saveChat, genre } = uctx;
  const gPack = getGenrePack(genre);
  const sub = getSubState(uctx.viewKey);
  const discovered = getDiscovered(uctx);
  const actors = collectAllActors(uctx, discovered);
  const body = el('div', { className: 'jh-phone-body jh-u8-app-body jh-u8-real-app' });

  // ==================== 1. 星探（按稳定 ID 分方向读写关系，绝不编造 50/35 默认值） ====================
  if (appId === 'u8_scout') {
    const activeId = sub.scoutSelectedId;
    const activeActor = activeId ? actors.find((a) => a.id === activeId) : null;

    if (activeActor) {
      const relInfo = getDirectedRelationsForActor(local, activeActor);
      const pics = discovered.byName.get(activeActor.name) || [];

      const hero = el('div', { className: 'jh-scout-detail-hero' }, [
        activeActor.avatar
          ? el('img', { src: activeActor.avatar, alt: '', className: 'jh-scout-hero-bg', 'aria-hidden': 'true' })
          : null,
        el('div', { className: 'jh-scout-hero-top' }, [
          el('span', { className: 'jh-dos-pill', text: `${activeActor.sourceLabel || activeActor.role || '人物'}${pics.length ? ` · ${pics.length}张图` : ''}` }),
        ]),
        el('div', { className: 'jh-scout-hero-main' }, [
          makeAvatar(activeActor.avatar, activeActor.name, 'jh-scout-big-ava'),
          el('div', { className: 'jh-scout-hero-info' }, [
            el('div', { className: 'jh-scout-hero-name', text: activeActor.displayLabel || activeActor.name }),
            el('div', { className: 'jh-scout-hero-tag', text: `我对 TA：${formatRelationSummary(relInfo.meToThem)}` }),
            el('div', { className: 'jh-scout-hero-tag', text: `TA 对我：${formatRelationSummary(relInfo.themToMe)}` }),
          ]),
        ]),
      ]);
      if (activeActor.avatar) {
        hero.querySelector('.jh-scout-big-ava')?.addEventListener('click', () => {
          openImageLightbox(activeActor.avatar, activeActor.name);
        });
      }
      body.appendChild(hero);

      body.appendChild(
        el('div', { className: 'jh-u8-quick-strip' }, [
          el('button', {
            type: 'button',
            className: 'jh-u8-action-pill is-green',
            text: '💬 发微信给 TA',
            onClick: async () => {
              local.customContacts = [...new Set([...(local.customContacts || []), activeActor.name])];
              await saveChat(local);
              onSwitchApp('u8_chat', { peerName: activeActor.name });
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-u8-action-pill is-violet',
            text: '📱 偷看 TA 的手机',
            onClick: () => {
              onSwitchApp('u8_peek', { actorName: activeActor.name });
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-u8-action-pill is-pink',
            text: '👗 给 TA 换装生图',
            onClick: () => {
              sub.wardrobeActor = activeActor.name;
              onSwitchApp('u8_wardrobe');
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-u8-action-pill',
            text: '📚 同步世界书',
            onClick: async () => {
              try {
                const rec = ensurePersonRecordByActor(local, activeActor, activeActor.bio);
                const res = await syncPeopleToBranchWorldbook({
                  ctx: uctx.stCtx,
                  s: uctx.bookScope, isCurrent: uctx.isCurrent,
                  selectedIds: [rec.id],
                  people: local.people || [],
                  edges: local.edges || [],
                  includeSceneAddon: true,
                });
                toast(res?.ok ? `已同步「${activeActor.name}」完整档案（${res.count} 条）至世界书「${res.bookName}」` : (res?.error || '未能同步世界书'), res?.ok ? 'info' : 'warning');
              } catch (e) {
                toast(e?.message || '同步世界书失败', 'warning');
              }
            },
          }),
        ]),
      );

      const renderDirectionEditor = (title, dirKey, dirData) => {
        const lblInp = el('input', {
          type: 'text',
          className: 'jh-phone-input',
          value: dirData.hasRecord ? dirData.label : '',
          placeholder: '称呼（如 朋友 / 同事 / 师姐）',
        });
        const trustInp = el('input', {
          type: 'number',
          min: '0',
          max: '100',
          className: 'jh-phone-input',
          value: dirData.trust !== null ? String(dirData.trust) : '',
          placeholder: '信任 0-100',
        });
        const intimacyInp = el('input', {
          type: 'number',
          min: '0',
          max: '100',
          className: 'jh-phone-input',
          value: dirData.intimacy !== null ? String(dirData.intimacy) : '',
          placeholder: '亲密 0-100（选填）',
        });

        const meterEls = [];
        if (dirData.hasRecord) {
          if (dirData.trust !== null) {
            const fill = el('div', { className: 'jh-scout-bar-fill' });
            fill.style.width = `${Math.max(0, Math.min(100, dirData.trust))}%`;
            fill.style.background = 'linear-gradient(90deg,#38bdf8,#6366f1)';
            meterEls.push(el('div', { className: 'jh-scout-meter-row' }, [
              el('div', { className: 'jh-u8-wx-top' }, [el('span', { text: `信任 ${dirData.trust} / 100` })]),
              el('div', { className: 'jh-scout-bar-track' }, [fill]),
            ]));
          }
          if (dirData.intimacy !== null) {
            const fill = el('div', { className: 'jh-scout-bar-fill' });
            fill.style.width = `${Math.max(0, Math.min(100, dirData.intimacy))}%`;
            fill.style.background = 'linear-gradient(90deg,#fb7185,#ec4899)';
            meterEls.push(el('div', { className: 'jh-scout-meter-row' }, [
              el('div', { className: 'jh-u8-wx-top' }, [el('span', { text: `亲密 ${dirData.intimacy} / 100` })]),
              el('div', { className: 'jh-scout-bar-track' }, [fill]),
            ]));
          }
        } else {
          meterEls.push(el('div', { className: 'jh-phone-row-sub', text: '尚未记录（不会自动填充默认值）' }));
        }

        return el('div', { className: 'jh-phone-card', dataset: { relationDirection: dirKey } }, [
          el('div', { className: 'jh-phone-section-title', text: `${title} · ${formatRelationSummary(dirData)}` }),
          ...meterEls,
          el('div', { className: 'jh-u8-form-stack' }, [
            lblInp,
            el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px;' }, [trustInp, intimacyInp]),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: `保存「${title}」`,
              onClick: async () => {
                const lbl = lblInp.value.trim();
                const tr = Number(trustInp.value);
                if (!lbl || !Number.isFinite(tr) || tr < 0 || tr > 100) {
                  return toast('请填写关系称呼以及 0 至 100 的信任值', 'warning');
                }
                const extra = {};
                if (intimacyInp.value.trim() !== '') {
                  const im = Number(intimacyInp.value);
                  if (!Number.isFinite(im) || im < 0 || im > 100) {
                    return toast('亲密值需在 0 至 100 之间', 'warning');
                  }
                  extra.intimacy = im;
                }
                const rec = ensurePersonRecordByActor(local, activeActor, activeActor.bio);
                const fromId = dirKey === 'meToThem' ? 'self' : rec.id;
                const toId = dirKey === 'meToThem' ? rec.id : 'self';
                const { next } = relate(local.people, local.edges || [], fromId, toId, lbl, tr, extra);
                local.edges = next;
                sub.scoutSelectedId = rec.id;
                if (await saveChat(local)) {
                  toast(`已独立保存「${title}」关系`, 'info');
                  rerender();
                }
              },
            }),
          ]),
        ]);
      };

      body.appendChild(renderDirectionEditor('我对 TA', 'meToThem', relInfo.meToThem));
      body.appendChild(renderDirectionEditor('TA 对我', 'themToMe', relInfo.themToMe));

      const bioInp = el('textarea', { className: 'jh-phone-input', rows: '2', value: relInfo.rec?.note || activeActor.bio || '', placeholder: '记录 TA 的性格或备忘（仅存本档）' });
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '📝 玩家本档手记（与卡内事实分开）' }),
          el('div', { className: 'jh-u8-form-stack' }, [
            bioInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm',
              text: '保存本档手记',
              onClick: async () => {
                const rec = ensurePersonRecordByActor(local, activeActor, bioInp.value.trim());
                rec.note = bioInp.value.trim();
                sub.scoutSelectedId = rec.id;
                if (await saveChat(local)) {
                  toast(`已保存「${activeActor.name}」的本档手记`, 'info');
                  rerender();
                }
              },
            }),
          ]),
        ]),
      );

      const growthLogs = (local.growth || []).filter((g) => (g.personId ? g.personId === activeActor.id : (g.personName === activeActor.name || g.name === activeActor.name))).slice(-6).reverse();
      const noteInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: `记一条关于 ${activeActor.name} 的经历` });
      const lastFloorIdx = Array.isArray(uctx.messages) ? uctx.messages.length - 1 : -1;
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '✨ 人物大事记' }),
          el('div', { className: 'jh-u8-inline-add' }, [
            noteInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '记下',
              onClick: async () => {
                const txt = noteInp.value.trim();
                if (!txt) return;
                (local.growth ??= []).push({
                  id: newInstallId().slice(0, 10),
                  personId: activeActor.id,
                  personName: activeActor.name,
                  text: txt,
                  floor: lastFloorIdx >= 0 ? lastFloorIdx : null,
                  at: Date.now(),
                });
                if (await saveChat(local)) { noteInp.value = ''; rerender(); }
              },
            }),
          ]),
          ...(growthLogs.length
            ? growthLogs.map((g) => el('div', { className: 'jh-scout-log-item' }, [
                el('span', {
                  text: `• ${g.text || g.note}${Number.isFinite(Number(g.floor)) && g.floor !== null ? ` · 记于第${Number(g.floor) + 1}楼来源` : ''}`,
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '撤销',
                  dataset: { growthUndo: g.id || '' },
                  onClick: async () => {
                    const idx = (local.growth || []).findIndex((x) => x && x.id === g.id);
                    if (idx < 0) return;
                    local.growth.splice(idx, 1);
                    if (await saveChat(local)) { toast('已按条撤销这条大事记', 'info'); rerender(); }
                  },
                }),
              ]))
            : [el('div', { className: 'jh-phone-row-sub', text: '尚未记录成长大事。' })]),
        ]),
      );
      // OS 8.3 · P6：共同经历与来源楼层（只读当前正文；最新楼被隐藏/流式中时 visibleExcerpt 返回空，不回补旧楼）
      const sharedMoments = (Array.isArray(uctx.messages) ? uctx.messages : [])
        .map((m, idx) => ({ idx, text: visibleExcerpt(m, 140) }))
        .filter((x) => x.text && x.text.includes(activeActor.name))
        .slice(-6)
        .reverse();
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `🔗 共同经历 · 正文提及 ${activeActor.name} 的最近楼层` }),
          ...(sharedMoments.length
            ? sharedMoments.map((x) => el('div', { className: 'jh-scout-log-item', text: `第 ${x.idx + 1} 楼 · ${x.text.slice(0, 90)}` }))
            : [el('div', { className: 'jh-phone-row-sub', text: '最近的公开正文里还没有直接提到 TA。' })]),
        ]),
      );
      // 完整角色档案卡（主档 + 独立场景附加档）
      const rawRec = (local.people || []).find(p => !p.state && (p.id === activeActor.customId || p.id === activeActor.id || p.sourceKey === activeActor.id));
      const fullDossier = normalizePersonDossier(rawRec?.dossier || {});
      const dossierRows = [];
      if (rawRec?.note) dossierRows.push({ label: '人物简介', value: rawRec.note });
      if (rawRec?.origin) dossierRows.push({ label: '出身背景', value: rawRec.origin });
      if (rawRec?.past) dossierRows.push({ label: '既往经历', value: rawRec.past });
      for (const f of DOSSIER_FIELDS) {
        if (fullDossier[f.key]) dossierRows.push({ label: f.label, value: fullDossier[f.key] });
      }
      if (fullDossier.tags?.length) dossierRows.push({ label: '人设标签', value: fullDossier.tags.join(' / ') });
      if (fullDossier.dialogueExamples?.length) {
        dossierRows.push({ label: '对话示例', value: fullDossier.dialogueExamples.map((q) => `“${q}”`).join(' ｜ ') });
      }
      if (fullDossier.keyEvents?.length) {
        dossierRows.push({
          label: '关键经历',
          value: fullDossier.keyEvents.map((ev) => `${ev.title || (ev.floor !== undefined ? `#${ev.floor}` : '事件')}：${ev.summary}`).join('；'),
        });
      }
      if (dossierRows.length || fullDossier.sceneAddon) {
        const addon = fullDossier.sceneAddon || {};
        const addonRows = SCENE_ADDON_FIELDS.filter((af) => addon[af.key]).map((af) => ({ label: af.label, value: addon[af.key] }));
        if (addon.quotes?.length) addonRows.push({ label: '场景语料', value: addon.quotes.map((q) => `“${q}”`).join(' ｜ ') });
        body.appendChild(
          el('div', { className: 'jh-phone-card' }, [
            el('div', { className: 'jh-phone-section-title', text: '📋 完整角色档案（同步世界书即写入双条目）' }),
            ...dossierRows.map((r) => el('div', { className: 'jh-phone-row-sub', text: `${r.label}：${r.value}` })),
            addonRows.length
              ? el('details', { className: 'jh-u8-form-stack' }, [
                  el('summary', { text: `独立场景附加档案（${addonRows.length} 项）` }),
                  ...addonRows.map((r) => el('div', { className: 'jh-phone-row-sub', text: `${r.label}：${r.value}` })),
                ])
              : null,
          ]),
        );
      }

      return {
        title: activeActor.displayLabel || activeActor.name,
        onBack: () => { sub.scoutSelectedId = ''; rerender(); },
        node: body,
        genre,
      };
    }

    // 星探一级列表页
    body.appendChild(
      el('div', { className: 'jh-u8-app-banner is-scout' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('div', {}, [
            el('div', { className: 'jh-u8-banner-title', text: '🔎 星探 · 人物档案' }),
            el('div', { className: 'jh-u8-banner-sub', text: `已收录 ${actors.length} 位人物 · 全角色卡通用 · 支持正文提取与世界书同步` }),
          ]),
          el('div', { className: 'jh-u8-quick-strip' }, [
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              text: sub.scoutShowExtract ? '收起提取' : '✨ 正文提人 · 输入输出',
              onClick: () => { sub.scoutShowExtract = !sub.scoutShowExtract; sub.scoutShowAdd = false; rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: sub.scoutShowAdd ? '收起' : '＋ 新建',
              onClick: () => { sub.scoutShowAdd = !sub.scoutShowAdd; sub.scoutShowExtract = false; rerender(); },
            }),
          ]),
        ]),
      ]),
    );

    if (sub.scoutShowExtract) {
      const limits = createExtractionControls(api, uctx.messages || []);
      const live = () => body.isConnected && (uctx.isCurrent?.() ?? true);
      const expandChk = el('input', { type: 'checkbox' });
      expandChk.checked = true;
      const customDir = el('textarea', { rows: 2, className: 'jh-phone-input', placeholder: '自定义扩展方向（选填，如：补充门派渊源/日常习惯）' });
      const resWrap = el('div', { className: 'jh-u8-form-stack' });

      const renderExtractPreview = (drafts) => {
        while (resWrap.firstChild) resWrap.removeChild(resWrap.firstChild);
        if (!drafts.length) {
          resWrap.appendChild(el('div', { className: 'jh-phone-row-sub', text: '当前正文范围内未识别到明确出场人物。' }));
          return;
        }
        const picked = new Set(drafts.map((_, i) => i));
        drafts.forEach((d, i) => {
          const cb = el('input', { type: 'checkbox' });
          cb.checked = true;
          cb.onchange = () => { if (cb.checked) picked.add(i); else picked.delete(i); };
          const full = el('details', {}, [el('summary',{text:'查看完整档案'}),el('pre',{text:JSON.stringify(d,null,2)})]);
          full.lastChild.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
          const hasAddon = Boolean(d.dossier?.sceneAddon && Object.keys(d.dossier.sceneAddon).length);
          resWrap.appendChild(
            el('div', { className: 'jh-phone-card' }, [
              el('label', { className: 'jh-phone-section-title' }, [cb, el('span', { text: ` ${d.name}${hasAddon ? ' · 含场景附加档' : ''}` })]),
              d.dossier?.tone ? el('div', { className: 'jh-phone-row-sub', text: `基调：${d.dossier.tone}` }) : null,
              d.dossier?.identity ? el('div', { className: 'jh-phone-row-sub', text: `身份：${d.dossier.identity}` }) : null,
              full,
              d.dossier?.coreTraits ? el('div', { className: 'jh-phone-row-sub', text: `角色核心：${d.dossier.coreTraits}` }) : null,
            ]),
          );
        });
        const commit = async (syncWb) => {
          const chosen = drafts.filter((_, i) => picked.has(i));
          if (!live()) return;
          if (!chosen.length) return toast('请至少勾选一位人物', 'warning');
          const mod = await import('../core/person_extractor.js');
          const m = mod.mergeExtractedCharactersIntoRoster(local.people || [], chosen, { idFactory: () => newInstallId().slice(0, 12) });
          if (!live()) return;
          const prevPeople = local.people;
          local.people = m.nextPeople;
          if ((await saveChat(local)) === false) { local.people = prevPeople; return; }
          if (!live()) return;
          if (syncWb) {
            const wbRes = await syncPeopleToBranchWorldbook({
              ctx: uctx.stCtx,
              s: uctx.bookScope, isCurrent: uctx.isCurrent,
              selectedIds: m.touchedIds,
              people: local.people,
              edges: local.edges || [],
              includeSceneAddon: true,
            });
            toast(wbRes?.ok ? `已入库（新建 ${m.addedCount} / 补全 ${m.updatedCount}）并同步 ${wbRes.count} 条世界书至「${wbRes.bookName}」` : (wbRes?.error || '档案已保存，世界书未写入'), wbRes?.ok ? 'info' : 'warning');
          } else {
            toast(`已入库：新建 ${m.addedCount} 人、补全 ${m.updatedCount} 人`, 'info');
          }
          sub.scoutShowExtract = false;
          rerender();
        };
        resWrap.appendChild(
          el('div', { className: 'jh-u8-quick-strip' }, [
            el('button', { type: 'button', className: 'jh-btn jh-btn-sm jh-btn-primary', text: '入库并同步世界书', onClick: () => commit(true) }),
            el('button', { type: 'button', className: 'jh-btn jh-btn-sm', text: '仅入库', onClick: () => commit(false) }),
          ]),
        );
      };

      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '✨ 从正文提取完整角色档案（含主档 + 独立场景附加档）' }),
          el('div', { className: 'jh-u8-form-stack' }, [
            limits.root,
            el('label', { className: 'jh-phone-row-sub' }, [expandChk, el('span', { text: ' 允许 AI 结合当前世界观合理补全扩展（不留白）' })]),
            customDir,
            el('div', { className: 'jh-u8-quick-strip' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm jh-btn-primary',
                disabled: Boolean(sub.extractBusy),
                text: sub.extractBusy ? '提取中…' : '✨ AI 提取完整档案',
                onClick: async (event) => {
                  if (sub.extractBusy || !live() || uctx.generating) return toast('请等本次生成结束','warning');
                  if (typeof uctx.stCtx?.generateRaw !== 'function') return toast('请先连接酒馆模型，或点右侧本地快扫', 'warning');
                  const button = event.currentTarget;
                  sub.extractBusy = true;
                  button.textContent = '提取中…';
                  button.disabled = true;
                  resWrap.replaceChildren();
                  try {
                    const mod = await import('../core/person_extractor.js');
                    if (!live()) return;
                    const opts = limits.read();
                    const win = mod.collectPublicChatWindow(uctx.messages || [], opts);
                    if (!win.corpus) { toast('当前范围没有可分析的公开正文', 'warning'); return; }
                    const { systemPrompt, prompt } = mod.buildFullDossierExtractionPrompt(win.corpus, local.people || [], {
                      cardName: uctx.cardName || '',
                      allowExpand: expandChk.checked,
                      customDirection: customDir.value, maxPeople: opts.maxPeople,
                    });
                    toast(`正在分析 ${win.floorCount} 楼公开正文…`, 'info');
                    const raw = await uctx.stCtx.generateRaw({ systemPrompt, prompt, ...responseOptions(opts.tokens), quietToLoud: false, trimNames: false });
                    if (live()) renderExtractPreview(mod.parseAiFullDossierBatch(raw,opts));
                  } catch (e) {
                    if(live())toast(e?.message || '提取失败，请检查模型返回格式', 'warning');
                  } finally {
                    sub.extractBusy = false;
                    button.disabled = false;
                    button.textContent = '✨ AI 提取完整档案';
                    if (!body.isConnected && subStateMap.get(uctx.viewKey) === sub && uctx.isCurrent?.()) rerender();
                  }
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm',
                text: '⚡ 本地快扫',
                onClick: async () => {
                  const mod = await import('../core/person_extractor.js');
                  if (!live() || sub.extractBusy || uctx.generating) return toast('请等本次生成结束','warning');
                  try { renderExtractPreview(mod.extractLocalCandidateDossiers(uctx.messages || [], local.people || [], limits.read())); }
                  catch(e) { toast(e.message,'warning'); }
                },
              }),
            ]),
            resWrap,
          ]),
        ]),
      );
    }

    if (sub.scoutShowAdd) {
      const nmInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '输入人物名字（允许同名独立建档）' });
      const bioInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '一句话简介（选填）' });
      const candidates = extractCandidateNames(uctx.messages || [], actors.map((a) => a.name));
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '新建本档人物' }),
          el('div', { className: 'jh-u8-form-stack' }, [
            nmInp,
            bioInp,
            candidates.length
              ? el('div', { className: 'jh-u8-cap-grid' }, [
                  el('span', { className: 'jh-phone-row-sub', text: '公开正文提及：' }),
                  ...candidates.map((c) =>
                    el('button', { type: 'button', className: 'jh-gp-pill', text: `＋ ${c}`, onClick: () => { nmInp.value = c; } }),
                  ),
                ])
              : null,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '确认建档并查看',
              onClick: async () => {
                const nm = nmInp.value.trim();
                if (!nm) return toast('请先输入人物名字', 'warning');
                local.people ??= [];
                const rec = { id: newInstallId().slice(0, 12), name: nm, note: bioInp.value.trim(), role: '认识的人', aliases: [], state: '' };
                local.people.push(rec);
                if (await saveChat(local)) {
                  sub.scoutShowAdd = false;
                  sub.scoutSelectedId = rec.id;
                  rerender();
                }
              },
            }),
          ]),
        ]),
      );
    }

    const scoutGrid = el('div', { className: 'jh-scout-grid' });
    for (const a of actors) {
      const relInfo = getDirectedRelationsForActor(local, a);
      const hasAny = relInfo.meToThem.hasRecord || relInfo.themToMe.hasRecord;
      const badgeTxt = relInfo.meToThem.label || relInfo.themToMe.label || '尚未记录';
      const subTxt = hasAny
        ? `我→TA：${formatRelationSummary(relInfo.meToThem)}`
        : '关系：尚未记录';
      const barVal = relInfo.meToThem.intimacy ?? relInfo.meToThem.trust ?? null;
      const barEl = barVal !== null
        ? (() => {
            const barFill = el('div', { className: 'jh-scout-mini-fill' });
            barFill.style.width = `${Math.max(0, Math.min(100, barVal))}%`;
            return el('div', { className: 'jh-scout-mini-bar' }, [barFill]);
          })()
        : null;
      scoutGrid.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-scout-card',
          dataset: { actorId: a.id },
          onClick: () => { sub.scoutSelectedId = a.id; rerender(); },
        }, [
          el('div', { className: 'jh-scout-card-media' }, [
            a.avatar
              ? el('img', { src: a.avatar, alt: a.name, className: 'jh-scout-card-img', loading: 'lazy' })
              : el('div', { className: 'jh-scout-card-placeholder', text: a.name.slice(0, 1) }),
            el('span', { className: 'jh-scout-card-badge', text: badgeTxt }),
          ]),
          el('div', { className: 'jh-scout-card-foot' }, [
            el('div', { className: 'jh-scout-card-name', text: a.displayLabel || a.name }),
            el('div', { className: 'jh-scout-card-sub', text: subTxt }),
            barEl,
          ]),
        ]),
      );
    }
    body.appendChild(scoutGrid);
    return { title: '星探 · 人物档案', node: body, genre };
  }

  // ==================== 2. 时尚衣橱 · OOTD 与真实 AI 生图 ====================
  if (appId === 'u8_wardrobe') {
    const selectedName = (sub.wardrobeActor && actors.some((a) => a.name === sub.wardrobeActor))
      ? sub.wardrobeActor
      : actors[0].name;
    sub.wardrobeActor = selectedName;
    const actorObj = actors.find((a) => a.name === selectedName) || actors[0];

    local.wardrobe = normalizeWardrobe(local.wardrobe);
    local.wardrobeByActor ??= {};
    const curOutfit = (local.wardrobeByActor[selectedName] ??= {});
    local.wardrobeGallery ??= {};
    const generatedList = Array.isArray(local.wardrobeGallery[selectedName]) ? local.wardrobeGallery[selectedName] : [];
    const latestGen = generatedList[0] || null;

    const aliasMap = WARDROBE_GENRE_ALIASES[genre] || WARDROBE_GENRE_ALIASES.modern;

    body.appendChild(
      el('div', { className: 'jh-dos-actor-strip jh-u8-wardrobe-actors' }, actors.slice(0, 12).map((a) =>
        el('button', {
          type: 'button',
          className: `jh-dos-actor-pill${a.name === selectedName ? ' is-active' : ''}`,
          onClick: () => { sub.wardrobeActor = a.name; sub.wardrobePromptPreview = ''; rerender(); },
        }, [
          makeAvatar(a.avatar, a.name, 'jh-dos-actor-ava'),
          el('span', { text: a.name }),
        ]),
      )),
    );

    const heroUrl = latestGen?.url || actorObj.avatar || uctx.coverUrl;
    const outfitSummary = WARDROBE_SLOTS
      .map((slotId) => (curOutfit[slotId] ? `${aliasMap[slotId] || slotId}:${curOutfit[slotId]}` : ''))
      .filter(Boolean)
      .join('，');

    const imgCfg = getPhoneImageGenConfig(uctx.viewKey);
    const currentPlace = uctx.fields?.selected?.place?.[0]?.value || uctx.cardName;
    const runGenerateOutfit = async () => {
      if (sub.wardrobeBusy) return;
      const outfitDesc = outfitSummary || '现代精致日常时尚穿搭，气质优雅自然';
      const promptText = `${selectedName}，全身时尚穿搭写实立绘（OOTD lookbook portrait），穿搭细节：${outfitDesc}。背景契合「${currentPlace}」氛围，高清电影感柔光，五官精致自然，不要文字水印`;
      sub.wardrobePromptPreview = promptText;
      if (imgCfg?.mode === 'r2_only' || typeof api?.wanxiang?.generateMomentCg !== 'function') {
        sub.wardrobeGenFailed = true;
        toast('未检测到可用生图后端，下方已为你生成穿搭提示词并给出配置入口', 'info');
        rerender();
        return;
      }
      sub.wardrobeBusy = true;
      sub.wardrobeGenFailed = false;
      rerender();
      toast(`正在为「${selectedName}」生成穿搭效果图…`, 'info');
      try {
        const res = await generatePhoneAppImage({
          api,
          scopeKey: uctx.viewKey,
          appLabel: `时尚衣橱 · ${selectedName} OOTD`,
          actorName: selectedName,
          caption: outfitDesc,
          imagePrompt: promptText,
          placeName: currentPlace,
          tierOverride: 'sfw',
          usePresetDna: false,
          allowWhenR2Only: true,
        });
        const imgUrl = res?.data?.url || '';
        if (res?.ok && imgUrl) {
          local.wardrobeGallery[selectedName] = [
            { url: imgUrl, outfit: outfitDesc, at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
            ...generatedList.slice(0, 9),
          ];
          await saveChat(local);
          toast(`「${selectedName}」的新穿搭效果图已生成！`, 'info');
        } else {
          sub.wardrobeGenFailed = true;
          toast(res?.error?.message || '生图未返回图片，请检查生图后端配置或复制下方穿搭提示词', 'warning');
        }
      } catch (e) {
        sub.wardrobeGenFailed = true;
        toast(e?.message || '生图调用失败', 'warning');
      } finally {
        sub.wardrobeBusy = false;
        rerender();
      }
    };

    const stage = el('div', { className: 'jh-wardrobe-stage' }, [
      heroUrl ? el('img', { src: heroUrl, alt: '', className: 'jh-dos-stage-bg', 'aria-hidden': 'true' }) : null,
      heroUrl
        ? el('img', {
            src: heroUrl,
            alt: `${selectedName} 穿搭展示`,
            className: 'jh-wardrobe-stage-img',
            onClick: () => openImageLightbox(heroUrl, `${selectedName} · ${latestGen ? 'AI穿搭效果图' : '当前立绘'}`),
          })
        : el('div', { className: 'jh-wardrobe-empty-img', text: '👗 选好穿搭后点击下方「AI 生成穿搭效果图」' }),
      el('div', { className: 'jh-dos-stage-top' }, [
        el('span', { className: 'jh-dos-pill', text: `${selectedName} · 时尚衣橱` }),
        el('span', { className: 'jh-dos-pill is-accent', text: latestGen ? `AI 穿搭图 (${generatedList.length})` : '默认立绘' }),
      ]),
      el('div', { className: 'jh-wardrobe-stage-foot' }, [
        el('button', {
          type: 'button',
          className: 'jh-wardrobe-gen-btn',
          disabled: sub.wardrobeBusy,
          text: sub.wardrobeBusy ? '✨ 正在绘制穿搭图…' : '✨ AI 生成这套穿搭效果图',
          onClick: runGenerateOutfit,
        }),
        el('button', {
          type: 'button',
          className: 'jh-dos-chip-btn',
          text: '💬 带进剧情',
          onClick: () => {
            const desc = outfitSummary || '一身精致的新穿搭';
            fillActiveComposer(`（${selectedName}换上了新搭配：${desc}）`);
            toast('已把这套穿搭填入聊天输入框，确认即可发送', 'info');
          },
        }),
      ]),
    ]);
    body.appendChild(stage);

    if (sub.wardrobePromptPreview && (sub.wardrobeGenFailed || imgCfg?.mode === 'r2_only')) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-wardrobe-tip' }, [
          el('div', { className: 'jh-phone-section-title', text: '🎨 还没配好 NAI / 生图接口？点下面直接填地址与画师串' }),
          el('div', { className: 'jh-phone-row-sub', text: '支持 NovelAI (NAI 地址/Token/模型/画师串/负向词)、酒馆 /sd、ComfyUI 与 OpenAI 生图，填完保存立刻能出穿搭图：' }),
          el('div', { className: 'jh-wardrobe-prompt-box', text: sub.wardrobePromptPreview }),
          el('div', { className: 'jh-u8-cap-grid' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: sub.wardrobeShowImgCfg ? '收起生图配置' : '🎨 直接配置 NAI / 画师串',
              onClick: () => { sub.wardrobeShowImgCfg = !sub.wardrobeShowImgCfg; rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm',
              text: '📋 复制穿搭提示词',
              onClick: () => {
                navigator.clipboard?.writeText?.(sub.wardrobePromptPreview).catch(() => {});
                toast('已复制完整穿搭生图提示词', 'info');
              },
            }),
          ]),
        ]),
      );
    }

    if (sub.wardrobeShowImgCfg) {
      body.appendChild(renderSimpleImageGenCard({ api, uctx, toast, onSaved: () => { sub.wardrobeGenFailed = false; rerender(); } }));
    }

    body.appendChild(
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-phone-section-title', text: '✨ 一键换装风格模板' }),
        el('div', { className: 'jh-u8-cap-grid' }, OUTFIT_PRESETS.map((pr) =>
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: `${pr.icon} ${pr.label}`,
            onClick: async () => {
              Object.assign(curOutfit, pr.slots);
              local.wardrobe = saveOutfit(local.wardrobe, `${selectedName}·${pr.label}`, curOutfit).wardrobe;
              if (await saveChat(local)) {
                toast(`已为「${selectedName}」换上「${pr.label}」全套穿搭`, 'info');
                rerender();
              }
            },
          }),
        )),
      ]),
    );

    // OS 8.3 · P6：按人保存/复穿/清空穿搭。只写本档 local.wardrobeByActor 与 local.wardrobe.outfits，不扣款、不改原卡库存。
    const savedOutfits = (local.wardrobe.outfits || []).filter((o) => String(o.name || '').startsWith(`${selectedName}·`));
    const saveCurrentOutfit = async () => {
      const nextIndex = (local.wardrobe.outfits || []).length + 1;
      local.wardrobe = saveOutfit(local.wardrobe, `${selectedName}·收藏·${nextIndex}`, curOutfit);
      if (await saveChat(local)) {
        toast('已收藏这套搭配（只保存穿搭记录，不扣款）', 'info');
        rerender();
      }
    };
    const wearSavedOutfit = async (o) => {
      for (const k of WARDROBE_SLOTS) curOutfit[k] = String(o?.slots?.[k] || '');
      if (await saveChat(local)) {
        toast(`已为「${selectedName}」复穿「${String(o.name || '').replace(`${selectedName}·`, '')}」`, 'info');
        rerender();
      }
    };
    body.appendChild(
      el('div', { className: 'jh-phone-card' }, [
        el('div', { className: 'jh-phone-section-title', text: `💾 收藏与复穿 (${savedOutfits.length})` }),
        el('div', { className: 'jh-phone-row-sub', text: '试穿、收藏与复穿只改本档穿搭记录，不扣款、不改原卡库存；清空本套只影响当前选中的这个人。' }),
        el('div', { className: 'jh-u8-cap-grid' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: '💾 收藏当前搭配',
            onClick: saveCurrentOutfit,
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm',
            text: '🧺 清空本套',
            onClick: async () => {
              for (const k of WARDROBE_SLOTS) curOutfit[k] = '';
              if (await saveChat(local)) { toast('已清空本套搭配', 'info'); rerender(); }
            },
          }),
        ]),
        savedOutfits.length > 0
          ? el('div', { className: 'jh-gp-pills' }, savedOutfits.map((o) =>
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: `👗 ${String(o.name || '').replace(`${selectedName}·`, '')}`,
                onClick: () => wearSavedOutfit(o),
              }),
            ))
          : el('div', { className: 'jh-phone-row-sub', text: '还没有收藏搭配，点上方「收藏当前搭配」保存，之后可一键复穿。' }),
      ]),
    );

    const slotIcons = { head: '🎀', top: '👚', bottom: '👖', outer: '🧥', shoes: '👠', accessory: '💍', other: '👜' };
    const slotGrid = el('div', { className: 'jh-wardrobe-slots' });
    for (const slotId of WARDROBE_SLOTS) {
      const lbl = aliasMap[slotId] || slotId;
      const inp = el('input', {
        type: 'text',
        className: 'jh-phone-input',
        value: curOutfit[slotId] || '',
        placeholder: `填写${lbl}…`,
      });
      inp.addEventListener('change', async () => {
        curOutfit[slotId] = inp.value.trim();
        await saveChat(local);
      });
      slotGrid.appendChild(
        el('div', { className: 'jh-wardrobe-slot-card' }, [
          el('div', { className: 'jh-wardrobe-slot-lbl', text: `${slotIcons[slotId] || '✦'} ${lbl}` }),
          inp,
        ]),
      );
    }
    body.appendChild(el('div', { className: 'jh-phone-card' }, [
      el('div', { className: 'jh-u8-wx-top' }, [
        el('div', { className: 'jh-phone-section-title', text: '👗 7 槽单品自定义微调' }),
        el('button', {
          type: 'button',
          className: `jh-gp-pill${sub.wardrobeShowSlots ? ' is-active' : ''}`,
          dataset: { action: 'toggle-wardrobe-slots' },
          text: sub.wardrobeShowSlots ? '收起' : '展开编辑',
          onClick: () => { sub.wardrobeShowSlots = !sub.wardrobeShowSlots; rerender(); },
        }),
      ]),
      sub.wardrobeShowSlots
        ? slotGrid
        : el('div', { className: 'jh-phone-row-sub', text: outfitSummary || '已选好风格模板或点右侧「展开编辑」逐件微调。' }),
    ]));

    if (generatedList.length > 1) {
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `📸 本档历史穿搭图 (${generatedList.length})` }),
          el('div', { className: 'jh-wardrobe-thumbs' }, generatedList.map((g) =>
            el('img', {
              src: g.url,
              alt: g.outfit,
              className: 'jh-wardrobe-thumb',
              onClick: () => openImageLightbox(g.url, `${selectedName} · ${g.outfit}`),
            }),
          )),
        ]),
      );
    }
    return { title: '时尚衣橱 · OOTD', node: body, genre };
  }

  // ==================== 3. 微博热搜（零内置假帖子、零假点赞，信息流优先） ====================
  if (appId === 'u8_weibo') {
    local.weiboPosts = stripLegacySeeds(local.weiboPosts, 'wb_seed_');
    const posts = local.weiboPosts;
    const hotTopics = Array.isArray(local.weiboHotTopics) ? local.weiboHotTopics : (local.weiboHotTopics = []);
    const place = uctx.fields?.selected?.place?.[0]?.value || uctx.cardName;
    const publicSnippet = getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) });
    const topicInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '选填：指定话题（留空按最近公开剧情）' });

    const refreshWeiboAi = async () => {
      if (sub.aiBusy) return;
      sub.aiBusy = true;
      rerender();
      try {
        const res = await api?.phone?.requestUniversalFeedBatch?.({
          platform: 'weibo',
          cardName: uctx.cardName,
          genre,
          place,
          actors: actors.map((a) => a.name),
          recentAuthors: posts.slice(0, 6).map((p) => p?.author).filter(Boolean),
          recentTopics: hotTopics.slice(0, 6).map((h) => h?.title).filter(Boolean),
          snippet: getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) }),
          topic: topicInp.value.trim(),
        });
        if (!res?.ok || !res.text) {
          toast(res?.error || '未收到模型热搜内容，未填充假台词，请检查酒馆模型连接', 'warning');
          return;
        }
        const parsed = extractJsonBlock(res.text);
        if (parsed && (Array.isArray(parsed.posts) || Array.isArray(parsed.hotTopics))) {
          if (Array.isArray(parsed.hotTopics) && parsed.hotTopics.length) {
            local.weiboHotTopics = parsed.hotTopics.slice(0, 8).map((ht, i) => ({
              rank: i + 1,
              title: String(ht?.title || ht || '').trim(),
              badge: String(ht?.badge || '').slice(0, 2),
            })).filter((x) => x.title);
          }
          const added = (Array.isArray(parsed.posts) ? parsed.posts : []).map((it, idx) => {
            const author = String(it?.author || '匿名博主').trim();
            return {
              id: `wb_${Date.now()}_${idx}`,
              author,
              avatar: matchActorAvatar(author, actors, ''),
              tag: idx === 0 ? '热' : '新',
              time: '刚刚',
              text: String(it?.text || '').trim(),
              likes: parseOptionalLikeCount(it?.likes),
              liked: false,
              comments: Array.isArray(it?.comments) ? it.comments.map((c) => String(c).trim()).filter(Boolean) : [],
              imageUrl: '',
            };
          }).filter((p) => p.text);
          if (added.length) posts.unshift(...added);
        } else {
          posts.unshift({
            id: `wb_${Date.now()}`,
            author: `${uctx.cardName}热议`,
            avatar: '',
            tag: '热',
            time: '刚刚',
            text: String(res.text).trim(),
            likes: null,
            liked: false,
            comments: [],
            imageUrl: '',
          });
        }
        await saveChat(local);
        toast(`已按公开剧情刷新${gPack.weibo}`, 'info');
      } finally {
        sub.aiBusy = false;
        rerender();
      }
    };

    body.appendChild(
      el('div', { className: 'jh-u8-app-banner is-weibo' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('div', {}, [
            el('div', { className: 'jh-u8-banner-title', text: `🔥 ${gPack.weibo}` }),
            el('div', { className: 'jh-u8-banner-sub', text: `${uctx.cardName} · ${gPack.weiboSub}` }),
          ]),
          el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, [
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              disabled: sub.aiBusy,
              text: sub.aiBusy ? '刷新中…' : '✨ 刷新热搜',
              onClick: refreshWeiboAi,
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: sub.weiboShowCompose ? '收起' : '✎ 发微博',
              onClick: () => { sub.weiboShowCompose = !sub.weiboShowCompose; rerender(); },
            }),
          ]),
        ]),
      ]),
    );

    if (sub.weiboShowCompose) {
      const postInp = el('textarea', { className: 'jh-phone-input', rows: '2', placeholder: '写一条微博动态…' });
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-u8-form-stack' }, [
            el('label', { className: 'jh-img-cfg-lbl', text: '刷新热搜话题（选填）' }),
            topicInp,
            el('label', { className: 'jh-img-cfg-lbl', text: '发布动态' }),
            postInp,
            el('div', { className: 'jh-u8-cap-grid' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm jh-btn-primary',
                text: '发布动态',
                onClick: async () => {
                  const txt = postInp.value.trim();
                  if (!txt) return;
                  posts.unshift({ id: `wb_u_${Date.now()}`, author: '我', avatar: '', tag: '新', time: '刚刚', text: txt, likes: 0, liked: false, comments: [], imageUrl: '' });
                  sub.weiboShowCompose = false;
                  if (await saveChat(local)) { postInp.value = ''; rerender(); }
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm',
                text: sub.weiboShowScope ? '隐藏取材范围' : '查看公开取材',
                onClick: () => { sub.weiboShowScope = !sub.weiboShowScope; rerender(); },
              }),
            ]),
          ]),
        ]),
      );
    }

    if (sub.weiboShowScope) {
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '本次将使用的公开素材（已排除私密/思考/变量区）' }),
          el('div', { className: 'jh-phone-row-sub', text: publicSnippet || '当前最后一楼没有可用公开正文（不会回退旧楼）。' }),
        ]),
      );
    }

    if (hotTopics.length > 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-wb-hot-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '📈 实时热搜榜' }),
          ...hotTopics.map((ht, i) =>
            el('div', { className: 'jh-wb-hot-row' }, [
              el('span', { className: `jh-wb-rank${i < 3 ? ' is-top' : ''}`, text: String(ht.rank || i + 1) }),
              el('span', { className: 'jh-wb-hot-txt', text: ht.title }),
              ht.badge ? el('span', { className: `jh-wb-badge is-${ht.badge === '爆' ? 'boom' : ht.badge === '热' ? 'hot' : 'new'}`, text: ht.badge }) : null,
            ]),
          ),
        ]),
      );
    }

    const following = Array.isArray(local.weiboFollowing) ? local.weiboFollowing : (local.weiboFollowing = []);
    const wbTab = sub.weiboTab || 'all';
    const followCount = posts.filter((p) => following.includes(p.author)).length;
    const bookmarkedCount = posts.filter((p) => p.bookmarked).length;
    body.appendChild(
      el('div', { className: 'jh-u8-filter-tabs', role: 'tablist' }, [
        el('button', {
          type: 'button',
          className: `jh-u8-filter-tab${wbTab === 'all' ? ' is-active' : ''}`,
          text: `全部 (${posts.length})`,
          onClick: () => { sub.weiboTab = 'all'; rerender(); },
        }),
        el('button', {
          type: 'button',
          className: `jh-u8-filter-tab${wbTab === 'following' ? ' is-active' : ''}`,
          text: `关注 (${followCount})`,
          onClick: () => { sub.weiboTab = 'following'; rerender(); },
        }),
        el('button', {
          type: 'button',
          className: `jh-u8-filter-tab${wbTab === 'bookmarked' ? ' is-active' : ''}`,
          text: `收藏 (${bookmarkedCount})`,
          onClick: () => { sub.weiboTab = 'bookmarked'; rerender(); },
        }),
      ]),
    );

    const filteredPosts = wbTab === 'following'
      ? posts.filter((p) => following.includes(p.author))
      : (wbTab === 'bookmarked' ? posts.filter((p) => p.bookmarked) : posts);

    if (filteredPosts.length === 0) {
      const emptyMsg = wbTab === 'following'
        ? '关注流暂无动态。在「全部」中点击博主右侧「+ 关注」即可订阅。'
        : (wbTab === 'bookmarked'
            ? '收藏夹还是空的。点击任意微博下方的「☆ 收藏」即可收入此处。'
            : '还没有微博内容。点右上角「✨ 刷新热搜」，使用酒馆模型按当前公开剧情生成。');
      body.appendChild(el('div', { className: 'jh-phone-card jh-u8-empty-ai', text: emptyMsg }));
    }

    for (const p of filteredPosts.slice(0, 20)) {
      const cInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '写评论…' });
      const likeVal = parseOptionalLikeCount(p.likes);
      const likeText = likeVal === null ? (p.liked ? '❤️ 1' : '🤍 赞') : `${p.liked ? '❤️' : '🤍'} ${likeVal}`;
      const isFollowed = following.includes(p.author);
      const repostInp = sub.weiboRepostId === p.id
        ? el('input', { type: 'text', className: 'jh-phone-input', placeholder: '写一句转发附言（可留空直接转发）…' })
        : null;
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-wb-post' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('div', { className: 'jh-wb-author-row' }, [
              makeAvatar(p.avatar, p.author, 'jh-u8-msg-avatar'),
              el('div', {}, [
                el('div', { className: 'jh-u8-wx-name', text: p.author }),
                el('div', { className: 'jh-u8-wx-preview', text: p.time || '刚刚' }),
              ]),
            ]),
            el('div', { style: 'display:flex;align-items:center;gap:6px;flex-shrink:0;' }, [
              p.tag ? el('span', { className: 'jh-wb-badge is-hot', text: p.tag }) : null,
              p.author !== '我'
                ? el('button', {
                    type: 'button',
                    className: `jh-wb-follow-btn${isFollowed ? ' is-followed' : ''}`,
                    text: isFollowed ? '已关注' : '+ 关注',
                    onClick: async () => {
                      const idx = following.indexOf(p.author);
                      if (idx >= 0) following.splice(idx, 1);
                      else following.push(p.author);
                      if (await saveChat(local)) {
                        toast(idx >= 0 ? `已取消关注 ${p.author}` : `已关注 ${p.author}`, 'info');
                        rerender();
                      }
                    },
                  })
                : null,
            ]),
          ]),
          el('div', { className: 'jh-wb-body', text: p.text }),
          p.repostOf
            ? el('div', { className: 'jh-wb-repost-card' }, [
                el('div', { className: 'jh-wb-repost-author', text: `@${p.repostOf.author || '匿名'}` }),
                el('div', { className: 'jh-wb-repost-text', text: String(p.repostOf.text || '').slice(0, 220) }),
              ])
            : null,
          p.imageUrl
            ? el('img', { src: p.imageUrl, alt: '微博配图', className: 'jh-wb-photo', onClick: () => openImageLightbox(p.imageUrl, p.author) })
            : null,
          el('div', { className: 'jh-wb-footer-bar', dataset: { wbCleanFooter: '1' } }, [
            el('button', {
              type: 'button',
              className: `jh-wb-act${sub.weiboRepostId === p.id ? ' is-active' : ''}`,
              text: '🔁 转发',
              onClick: () => {
                sub.weiboRepostId = sub.weiboRepostId === p.id ? '' : p.id;
                rerender();
              },
            }),
            el('button', {
              type: 'button',
              className: `jh-wb-act${sub.weiboCommentOpenId === p.id ? ' is-active' : ''}`,
              text: `💬 评论${Array.isArray(p.comments) && p.comments.length ? ` ${p.comments.length}` : ''}`,
              onClick: () => {
                sub.weiboCommentOpenId = sub.weiboCommentOpenId === p.id ? '' : p.id;
                rerender();
              },
            }),
            el('button', {
              type: 'button',
              className: `jh-wb-act${p.liked ? ' is-active' : ''}`,
              text: likeText,
              onClick: async () => {
                const cur = parseOptionalLikeCount(p.likes);
                p.liked = !p.liked;
                p.likes = Math.max(0, (cur ?? 0) + (p.liked ? 1 : -1));
                await saveChat(local);
                rerender();
              },
            }),
            el('button', {
              type: 'button',
              className: `jh-wb-act is-more${sub.weiboMenuOpenId === p.id ? ' is-active' : ''}`,
              'aria-label': '更多操作',
              text: '···',
              onClick: () => {
                sub.weiboMenuOpenId = sub.weiboMenuOpenId === p.id ? '' : p.id;
                rerender();
              },
            }),
          ]),
          sub.weiboMenuOpenId === p.id
            ? el('div', { className: 'jh-wb-more-sheet' }, [
                el('button', {
                  type: 'button',
                  className: 'jh-gp-pill',
                  text: '💬 带进剧情',
                  onClick: () => { sub.weiboMenuOpenId = ''; fillActiveComposer(`（我在微博刷到${p.author}发了一条动态：“${String(p.text).slice(0, 48)}”）`); toast('已填入输入框', 'info'); },
                }),
                el('button', {
                  type: 'button',
                  className: `jh-gp-pill${p.bookmarked ? ' is-active' : ''}`,
                  text: p.bookmarked ? '⭐ 已收藏' : '☆ 收藏',
                  onClick: async () => {
                    p.bookmarked = !p.bookmarked;
                    sub.weiboMenuOpenId = '';
                    await saveChat(local);
                    rerender();
                  },
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-gp-pill',
                  disabled: sub.imgBusyId === p.id,
                  text: sub.imgBusyId === p.id ? '绘图中…' : '🎨 现画配图',
                  onClick: async () => {
                    const cfg = getPhoneImageGenConfig(uctx.viewKey);
                    if (cfg?.mode === 'r2_only') return toast('当前手机生图模式为「仅用图库」，请先开启生图后端', 'info');
                    sub.imgBusyId = p.id;
                    rerender();
                    try {
                      const res = await generatePhoneAppImage({
                        api,
                        scopeKey: uctx.viewKey,
                        appLabel: `${gPack.weibo}配图`,
                        actorName: p.author,
                        imagePrompt: `${gPack.artStyle}，${p.author}的动态配图：${p.text}`,
                        placeName: place,
                        tierOverride: 'sfw',
                        usePresetDna: false,
                      });
                      const imgUrl = res?.data?.url || '';
                      if (res?.ok && imgUrl) { p.imageUrl = imgUrl; await saveChat(local); toast('配图已生成', 'info'); }
                      else toast(res?.error?.message || '生成失败，请检查生图渠道配置', 'warning');
                    } finally { sub.imgBusyId = ''; sub.weiboMenuOpenId = ''; rerender(); }
                  },
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-gp-pill',
                  text: '🔗 分享',
                  onClick: async () => {
                    const shareText = `【微博】${p.author}：${String(p.text || '').slice(0, 120)}`;
                    sub.weiboMenuOpenId = '';
                    try { await navigator.clipboard.writeText(shareText); toast('分享文案已复制', 'info'); }
                    catch { fillActiveComposer(`（分享一条微博：“${String(p.text || '').slice(0, 48)}”）`); toast('已填入输入框', 'info'); }
                  },
                }),
                p.author === '我'
                  ? el('button', {
                      type: 'button',
                      className: 'jh-gp-pill',
                      text: '删除',
                      onClick: async () => {
                        const idx = posts.indexOf(p);
                        if (idx >= 0) posts.splice(idx, 1);
                        sub.weiboMenuOpenId = '';
                        if (await saveChat(local)) { toast('已删除这条微博', 'info'); rerender(); }
                      },
                    })
                  : null,
              ])
            : null,
          repostInp
            ? el('div', { className: 'jh-u8-inline-add jh-wb-repost-compose' }, [
                repostInp,
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-primary',
                  text: '确认转发',
                  onClick: async () => {
                    const note = repostInp.value.trim() || '转发微博';
                    const origin = p.repostOf || { author: p.author, text: p.text };
                    posts.unshift({
                      id: `wb_rp_${Date.now()}`,
                      author: '我',
                      avatar: '',
                      tag: '转发',
                      time: '刚刚',
                      text: p.repostOf ? `${note} //@${p.author}：${String(p.text || '').slice(0, 80)}` : note,
                      repostOf: { author: origin.author, text: String(origin.text || '').slice(0, 220) },
                      likes: null,
                      liked: false,
                      comments: [],
                      imageUrl: '',
                    });
                    sub.weiboRepostId = '';
                    sub.weiboTab = 'all';
                    if (await saveChat(local)) {
                      toast('已转发到微博时间线', 'info');
                      rerender();
                    }
                  },
                }),
              ])
            : null,
          ...(Array.isArray(p.comments) && p.comments.length
            ? [el('div', { className: 'jh-wb-comments' }, (sub.weiboCommentOpenId === p.id ? p.comments : p.comments.slice(0, 2)).map((c) => el('div', { className: 'jh-wb-comment-line', text: c })))]
            : []),
          sub.weiboCommentOpenId === p.id
            ? el('div', { className: 'jh-u8-inline-add' }, [
                cInp,
                el('button', {
                  type: 'button',
                  className: 'jh-gp-pill is-active',
                  text: '发送',
                  onClick: async () => {
                    const c = cInp.value.trim();
                    if (!c) return;
                    (p.comments ??= []).push(`我：${c}`);
                    if (await saveChat(local)) { cInp.value = ''; rerender(); }
                  },
                }),
              ])
            : null,
        ]),
      );
    }
    return { title: gPack.weibo, node: body, genre };
  }

  // ==================== 4. 小红书（零内置假帖子、零假点赞，无图自动排版文字封面） ====================
  if (appId === 'u8_xhs') {
    local.xhsNotes = stripLegacySeeds(local.xhsNotes, 'xhs_seed_');
    const notes = local.xhsNotes;
    const activeNote = sub.xhsActiveId ? notes.find((n) => n.id === sub.xhsActiveId) : null;

    if (activeNote) {
      const activeLikes = parseOptionalLikeCount(activeNote.likes);
      const xhsLikeHeadBtn = el('button', {
        type: 'button',
        className: 'jh-os83-head-btn',
        text: activeLikes === null ? (activeNote.liked ? '❤️ 1' : '🤍') : `${activeNote.liked ? '❤️' : '🤍'} ${activeLikes}`,
        onClick: async () => {
          const cur = parseOptionalLikeCount(activeNote.likes);
          activeNote.liked = !activeNote.liked;
          activeNote.likes = Math.max(0, (cur ?? 0) + (activeNote.liked ? 1 : -1));
          await saveChat(local);
          rerender();
        },
      });
      if (activeNote.cover) {
        body.appendChild(el('img', { src: activeNote.cover, alt: activeNote.title, className: 'jh-xhs-detail-img', onClick: () => openImageLightbox(activeNote.cover, activeNote.title) }));
      }
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-xhs-detail-title', text: activeNote.title }),
          el('div', { className: 'jh-wb-body', text: activeNote.body }),
          (Array.isArray(activeNote.tags) && activeNote.tags.length) || activeNote.place
            ? el('div', { className: 'jh-xhs-meta-row' }, [
                Array.isArray(activeNote.tags) && activeNote.tags.length
                  ? el('span', { className: 'jh-u8-wx-preview', text: activeNote.tags.map((t) => `#${t}`).join(' · ') })
                  : null,
                activeNote.place
                  ? el('button', {
                      type: 'button',
                      className: 'jh-xhs-place-btn',
                      text: `📍 ${activeNote.place}（看地图）`,
                      onClick: () => {
                        toast(`已定位至「${activeNote.place}」`, 'info');
                        onSwitchApp('u8_places');
                      },
                    })
                  : null,
              ])
            : null,
          el('div', { className: 'jh-u8-cap-grid' }, [
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              disabled: sub.imgBusyId === activeNote.id,
              text: sub.imgBusyId === activeNote.id ? '绘图中…' : '🎨 AI 现画新封面',
              onClick: async () => {
                const cfg = getPhoneImageGenConfig(uctx.viewKey);
                if (cfg?.mode === 'r2_only') return toast('当前手机生图模式为「仅用图库」，请先开启生图后端', 'info');
                sub.imgBusyId = activeNote.id;
                rerender();
                try {
                  const res = await generatePhoneAppImage({
                    api,
                    scopeKey: uctx.viewKey,
                    appLabel: `${gPack.xhs}封面`,
                    actorName: activeNote.author,
                    imagePrompt: `${gPack.artStyle}，${activeNote.title}，${activeNote.body}`,
                    placeName: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
                    tierOverride: 'sfw',
                    usePresetDna: false,
                  });
                  const imgUrl = res?.data?.url || '';
                  if (res?.ok && imgUrl) { activeNote.cover = imgUrl; await saveChat(local); toast('笔记封面已更新', 'info'); }
                  else toast(res?.error?.message || '生成失败，请检查生图渠道配置', 'warning');
                } finally { sub.imgBusyId = ''; rerender(); }
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '💬 聊这条笔记',
              onClick: () => { fillActiveComposer(`（我在小红书刷到${activeNote.author}发的笔记《${activeNote.title}》）`); toast('已填入输入框', 'info'); },
            }),
            el('button', {
              type: 'button',
              className: `jh-gp-pill${activeNote.bookmarked ? ' is-active' : ''}`,
              text: activeNote.bookmarked ? '⭐ 已收藏' : '☆ 收藏',
              onClick: async () => {
                activeNote.bookmarked = !activeNote.bookmarked;
                await saveChat(local);
                rerender();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '🔗 分享',
              onClick: async () => {
                const shareText = `【小红书】${activeNote.author}《${activeNote.title}》：${String(activeNote.body || '').slice(0, 100)}`;
                try { await navigator.clipboard.writeText(shareText); toast('分享文案已复制', 'info'); }
                catch { fillActiveComposer(`（分享一篇小红书笔记《${activeNote.title}》）`); toast('当前环境不能写剪贴板，已填入输入框', 'info'); }
              },
            }),
            String(activeNote.author) === '我'
              ? el('button', {
                  type: 'button',
                  className: 'jh-gp-pill',
                  text: '删除笔记',
                  onClick: async () => {
                    const idx = notes.indexOf(activeNote);
                    if (idx >= 0) notes.splice(idx, 1);
                    sub.xhsActiveId = '';
                    if (await saveChat(local)) { toast('已删除这篇笔记', 'info'); rerender(); }
                  },
                })
              : null,
          ]),
        ]),
      );
      // 评论串（与微博同源的本地评论列表；只写本档 local，不发外部请求）
      const xhsCommentInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '写评论…' });
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `评论 (${Array.isArray(activeNote.comments) ? activeNote.comments.length : 0})` }),
          ...(Array.isArray(activeNote.comments) && activeNote.comments.length
            ? [el('div', { className: 'jh-wb-comments' }, activeNote.comments.map((c) => el('div', { className: 'jh-wb-comment-line', text: c })))]
            : [el('div', { className: 'jh-phone-row-sub', text: '还没有评论。写下你的想法，或把这条笔记带进剧情。' })]),
          el('div', { className: 'jh-u8-inline-add' }, [
            xhsCommentInp,
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '评论',
              onClick: async () => {
                const c = xhsCommentInp.value.trim();
                if (!c) return;
                (activeNote.comments ??= []).push(`我：${c}`);
                if (await saveChat(local)) { xhsCommentInp.value = ''; rerender(); }
              },
            }),
          ]),
        ]),
      );
      return {
        title: activeNote.author || gPack.xhs,
        onBack: () => { sub.xhsActiveId = ''; rerender(); },
        headerRight: [xhsLikeHeadBtn],
        node: body,
        genre,
      };
    }

    const refreshXhsAi = async () => {
      if (sub.aiBusy) return;
      sub.aiBusy = true;
      rerender();
      try {
        const res = await api?.phone?.requestUniversalFeedBatch?.({
          platform: 'xhs',
          cardName: uctx.cardName,
          genre,
          place: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
          actors: actors.map((a) => a.name),
          recentAuthors: notes.slice(0, 6).map((n) => n?.author).filter(Boolean),
          recentTopics: notes.slice(0, 6).map((n) => n?.title).filter(Boolean),
          snippet: getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) }),
        });
        if (!res?.ok || !res.text) {
          toast(res?.error || '未收到模型笔记内容，未填充假模板，请检查酒馆模型连接', 'warning');
          return;
        }
        const parsed = extractJsonBlock(res.text);
        const listIn = Array.isArray(parsed?.notes) ? parsed.notes : [];
        if (listIn.length) {
          const added = listIn.map((it, idx) => {
            const author = String(it?.author || '匿名博主').trim();
            const ava = matchActorAvatar(author, actors, '');
            const pics = discovered.byName.get(author) || [];
            const tags = Array.isArray(it?.tags)
              ? it.tags.map((t) => String(t || '').replace(/^#/, '').trim()).filter(Boolean).slice(0, 6)
              : [];
            const notePlace = String(it?.place || '').trim().slice(0, 24);
            return {
              id: `xhs_${Date.now()}_${idx}`,
              author,
              avatar: ava,
              cover: pics[idx % Math.max(1, pics.length)]?.url || ava || '',
              title: String(it?.title || '').trim() || `${author}的日常笔记`,
              body: String(it?.body || '').trim(),
              tags,
              place: notePlace,
              likes: parseOptionalLikeCount(it?.likes),
              liked: false,
              comments: [],
            };
          }).filter((x) => x.body || x.title);
          if (added.length) notes.unshift(...added);
        } else {
          const raw = String(res.text).trim();
          notes.unshift({
            id: `xhs_${Date.now()}`,
            author: `${uctx.cardName}精选`,
            avatar: '',
            cover: '',
            title: raw.split(/[。！？\n]/)[0].slice(0, 26) || '最新笔记',
            body: raw,
            tags: [],
            place: '',
            likes: null,
            liked: false,
            comments: [],
          });
        }
        await saveChat(local);
        toast(`已按公开剧情刷新${gPack.xhs}笔记`, 'info');
      } finally { sub.aiBusy = false; rerender(); }
    };

    body.appendChild(
      el('div', { className: 'jh-u8-app-banner is-xhs' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('div', {}, [
            el('div', { className: 'jh-u8-banner-title', text: `📕 ${gPack.xhs}` }),
            el('div', { className: 'jh-u8-banner-sub', text: `${uctx.cardName} · ${gPack.xhsSub}` }),
          ]),
          el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, [
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: sub.xhsShowCompose ? '收起' : '✎ 写笔记',
              onClick: () => { sub.xhsShowCompose = !sub.xhsShowCompose; rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              disabled: sub.aiBusy,
              text: sub.aiBusy ? '刷新中…' : '✨ 刷新笔记',
              onClick: refreshXhsAi,
            }),
          ]),
        ]),
      ]),
    );

    // OS 8.3 · P4：玩家写笔记（标题/正文/标签/地点），草稿存本档 local.xhsDraft，发布后才进入瀑布流
    if (sub.xhsShowCompose) {
      const draft = local.xhsDraft || {};
      const xTitle = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '笔记标题', value: draft.title || '' });
      const xBody = el('textarea', { className: 'jh-phone-input', rows: '3', placeholder: '写正文…' });
      xBody.value = draft.body || '';
      const xTags = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '#标签（空格或逗号分隔）', value: draft.tags || '' });
      const xPlace = uctx.fields?.selected?.place?.[0]?.value || '';
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: '✎ 写笔记' }),
          el('div', { className: 'jh-u8-form-stack' }, [
            xTitle,
            xBody,
            xTags,
            xPlace ? el('div', { className: 'jh-phone-row-sub', text: `📍 关联地点：${xPlace}` }) : null,
            el('div', { className: 'jh-u8-cap-grid' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm jh-btn-primary',
                text: '发布笔记',
                onClick: async () => {
                  const title = xTitle.value.trim();
                  const bodyText = xBody.value.trim();
                  if (!title && !bodyText) return toast('请先写标题或正文', 'warning');
                  const tags = xTags.value.split(/[\s,，#]+/).map((t) => t.trim()).filter(Boolean).slice(0, 8);
                  notes.unshift({
                    id: `xhs_u_${Date.now()}`,
                    author: '我',
                    avatar: '',
                    cover: '',
                    title: title || bodyText.split(/[。！？\n]/)[0].slice(0, 24) || '我的笔记',
                    body: bodyText,
                    tags,
                    place: xPlace,
                    likes: 0,
                    liked: false,
                    comments: [],
                    mine: true,
                  });
                  delete local.xhsDraft;
                  sub.xhsShowCompose = false;
                  if (await saveChat(local)) { toast('笔记已发布到本档小红书', 'info'); rerender(); }
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm',
                text: '存草稿',
                onClick: async () => {
                  local.xhsDraft = { title: xTitle.value.trim(), body: xBody.value.trim(), tags: xTags.value.trim() };
                  if (await saveChat(local)) toast('笔记草稿已保存到本档', 'info');
                },
              }),
            ]),
          ]),
        ]),
      );
    }

    const xhsTab = sub.xhsTab || 'all';
    const xhsFavCount = notes.filter((n) => n.bookmarked).length;
    body.appendChild(
      el('div', { className: 'jh-u8-filter-tabs', role: 'tablist' }, [
        el('button', {
          type: 'button',
          className: `jh-u8-filter-tab${xhsTab === 'all' ? ' is-active' : ''}`,
          text: `全部 (${notes.length})`,
          onClick: () => { sub.xhsTab = 'all'; rerender(); },
        }),
        el('button', {
          type: 'button',
          className: `jh-u8-filter-tab${xhsTab === 'bookmarked' ? ' is-active' : ''}`,
          text: `收藏夹 (${xhsFavCount})`,
          onClick: () => { sub.xhsTab = 'bookmarked'; rerender(); },
        }),
      ]),
    );

    const visibleNotes = xhsTab === 'bookmarked' ? notes.filter((n) => n.bookmarked) : notes;
    if (visibleNotes.length === 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-u8-empty-ai' }, [
          el('div', {
            text: xhsTab === 'bookmarked'
              ? '收藏夹还是空的。点开任意笔记后点击「☆ 收藏」即可收入此处。'
              : '还没有笔记。点击右上角「✨ 刷新笔记」，使用当前酒馆模型根据最近公开剧情生成。',
          }),
        ]),
      );
    }

    const cardTones = [
      'linear-gradient(145deg,#fef3c7,#fde68a)',
      'linear-gradient(145deg,#e0f2fe,#bae6fd)',
      'linear-gradient(145deg,#fce7f3,#fbcfe8)',
      'linear-gradient(145deg,#dcfce7,#bbf7d0)',
    ];
    const grid = el('div', { className: 'jh-xhs-masonry' });
    visibleNotes.slice(0, 20).forEach((n, idx) => {
      const likeVal = parseOptionalLikeCount(n.likes);
      const quote = String(n.body || n.title || '').trim().slice(0, 34);
      const coverEl = n.cover
        ? el('img', { src: n.cover, alt: n.title, className: 'jh-xhs-cover', loading: 'lazy' })
        : el('div', {
            className: 'jh-xhs-cover-ph is-typo-cover',
            style: `background:${cardTones[idx % cardTones.length]};color:#1f2937;padding:12px;align-items:flex-start;justify-content:space-between;flex-direction:column;text-align:left;`,
          }, [
            el('span', { style: 'font-size:11px;opacity:.7;font-weight:600;', text: n.author || uctx.cardName }),
            el('span', { style: 'font-size:13px;font-weight:700;line-height:1.45;', text: quote || n.title }),
          ]);
      grid.appendChild(
        el('article', { className: 'jh-xhs-card', onClick: () => { sub.xhsActiveId = n.id; rerender(); } }, [
          coverEl,
          el('div', { className: 'jh-xhs-card-body' }, [
            el('div', { className: 'jh-xhs-title', text: n.title }),
            (n.place || (Array.isArray(n.tags) && n.tags.length))
              ? el('div', { className: 'jh-xhs-card-chips' }, [
                  n.place ? el('span', { className: 'jh-xhs-mini-chip is-place', text: `📍 ${n.place}` }) : null,
                  ...(Array.isArray(n.tags) ? n.tags.slice(0, 2).map((t) => el('span', { className: 'jh-xhs-mini-chip', text: `#${t}` })) : []),
                ])
              : null,
            el('div', { className: 'jh-xhs-meta' }, [
              el('span', { className: 'jh-xhs-author' }, [makeAvatar(n.avatar, n.author, 'jh-xhs-mini-ava'), el('span', { text: n.author })]),
              likeVal !== null
                ? el('span', { className: 'jh-xhs-like', text: `${n.liked ? '❤️' : '🤍'} ${likeVal}` })
                : (n.liked ? el('span', { className: 'jh-xhs-like', text: '❤️ 1' }) : null),
            ]),
          ]),
        ]),
      );
    });
    body.appendChild(grid);
    return { title: gPack.xhs, node: body, genre };
  }

  // ==================== 5. 校园 / 同城论坛（完整详情页 + 板块筛选 + 收藏 + AI 续写盖楼 + 跨 App 互通） ====================
  if (appId === 'u8_forum') {
    local.forumPosts = stripLegacySeeds(local.forumPosts, 'fm_seed_');
    const posts = local.forumPosts;
    const boardName = gPack.forum;

    const refreshForumAi = async () => {
      if (sub.aiBusy) return;
      sub.aiBusy = true;
      rerender();
      try {
        const res = await api?.phone?.requestUniversalFeedBatch?.({
          platform: 'forum',
          cardName: uctx.cardName,
          genre,
          place: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
          actors: actors.map((a) => a.name),
          recentAuthors: posts.slice(0, 6).map((p) => p?.author).filter(Boolean),
          recentTopics: posts.slice(0, 6).map((p) => p?.title).filter(Boolean),
          snippet: getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) }),
        });
        if (!res?.ok || !res.text) {
          toast(res?.error || '未收到模型帖子内容，未填充假模板，请检查酒馆模型连接', 'warning');
          return;
        }
        const parsed = extractJsonBlock(res.text);
        const threads = Array.isArray(parsed?.threads) ? parsed.threads : [];
        if (threads.length) {
          const added = threads.map((th, idx) => ({
            id: `fm_${Date.now()}_${idx}`,
            tag: String(th?.tag || '热帖').slice(0, 6),
            title: String(th?.title || '').trim() || '匿名新帖',
            author: String(th?.author || `匿名路人 #${100 + idx}`).trim(),
            time: '刚刚',
            body: String(th?.body || '').trim(),
            replies: Array.isArray(th?.replies)
              ? th.replies.map((r, ri) => ({ author: String(r?.author || `${ri + 2}楼`).trim(), text: String(r?.text || '').trim() })).filter((r) => r.text)
              : [],
          })).filter((x) => x.body || x.title);
          if (added.length) posts.unshift(...added);
        } else {
          const txt = String(res.text).trim();
          posts.unshift({
            id: `fm_${Date.now()}`,
            tag: '新帖',
            title: txt.split(/[。！？\n]/)[0].slice(0, 28) || '匿名热帖',
            author: `匿名路人 #${100 + Math.floor(Math.random() * 899)}`,
            time: '刚刚',
            body: txt,
            replies: [],
          });
        }
        await saveChat(local);
        toast('已按公开剧情刷新论坛讨论', 'info');
      } finally { sub.aiBusy = false; rerender(); }
    };

    const continueForumThreadAi = async (post) => {
      if (sub.aiBusy || !post) return;
      sub.aiBusy = true;
      rerender();
      try {
        const recentRep = (post.replies || []).slice(-4).map((r) => `${r.author}：${r.text}`).join(' | ');
        const res = await api?.phone?.requestUniversalFeedBatch?.({
          platform: 'forum_reply',
          cardName: uctx.cardName,
          genre,
          place: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
          actors: actors.map((a) => a.name),
          topic: `主楼【${post.title}】(${post.author})：${String(post.body || '').slice(0, 140)}${recentRep ? `；最新楼层：${recentRep}` : ''}`,
          recentAuthors: [post.author, ...(post.replies || []).slice(-6).map((r) => r.author)].filter(Boolean),
          snippet: getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) }),
        });
        if (!res?.ok || !res.text) {
          toast(res?.error || '模型未返回续写楼层，请检查连接', 'warning');
          return;
        }
        const parsed = extractJsonBlock(res.text);
        const repList = Array.isArray(parsed?.replies) ? parsed.replies : [];
        const added = repList
          .map((r, ri) => ({ author: String(r?.author || `路人 #${200 + ri}`).trim(), text: String(r?.text || '').trim() }))
          .filter((r) => r.text);
        if (added.length) {
          (post.replies ??= []).push(...added);
          await saveChat(local);
          toast(`已续写 ${added.length} 条新楼层`, 'info');
        } else {
          toast('模型未返回规范楼层回复，请重试', 'warning');
        }
      } finally { sub.aiBusy = false; rerender(); }
    };

    // 帖子详情页（含只看楼主 / 收藏 / 记入线索手记 / 带进剧情 / AI 续楼）
    const activePost = sub.forumDetailId ? posts.find((p) => p.id === sub.forumDetailId) : null;
    if (activePost) {
      const isMine = String(activePost.id || '').startsWith('fm_u_');
      const allReplies = Array.isArray(activePost.replies) ? activePost.replies : [];
      const visibleReplies = sub.forumOnlyOp
        ? allReplies.filter((r) => r.author === activePost.author || String(r.author || '').includes('楼主'))
        : allReplies;
      body.appendChild(
        el('div', { className: 'jh-gp-pills' }, [
          el('button', {
            type: 'button',
            className: `jh-gp-pill${sub.forumOnlyOp ? ' is-active' : ''}`,
            text: sub.forumOnlyOp ? '✓ 只看楼主' : '只看楼主',
            onClick: () => { sub.forumOnlyOp = !sub.forumOnlyOp; rerender(); },
          }),
          el('button', {
            type: 'button',
            className: `jh-gp-pill${activePost.bookmarked ? ' is-active' : ''}`,
            text: activePost.bookmarked ? '★ 已收藏' : '☆ 收藏',
            onClick: async () => {
              activePost.bookmarked = !activePost.bookmarked;
              if (await saveChat(local)) rerender();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '📝 记入线索',
            onClick: async () => {
              (local.notes ??= []).unshift({ text: `【${boardName}线索】《${activePost.title}》：${String(activePost.body || '').slice(0, 140)}`, pinned: false });
              if (await saveChat(local)) toast('已保存到「本档手记」线索本', 'info');
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill',
            text: '💬 带进剧情',
            onClick: () => {
              fillActiveComposer(`（我在「${boardName}」刷到一个热帖《${activePost.title}》：${String(activePost.body || '').slice(0, 90)}）`);
              toast('已把帖子内容填入主剧情输入框', 'info');
            },
          }),
          isMine
            ? el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                text: '删除',
                onClick: async () => {
                  const idx = posts.indexOf(activePost);
                  if (idx >= 0) posts.splice(idx, 1);
                  sub.forumDetailId = '';
                  if (await saveChat(local)) rerender();
                },
              })
            : null,
        ]),
      );
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-fm-post' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('span', { className: 'jh-fm-tag', text: `1楼 · ${activePost.tag || '楼主'}` }),
            el('span', { className: 'jh-u8-wx-preview', text: `${activePost.author} · ${activePost.time || '刚刚'}` }),
          ]),
          el('div', { className: 'jh-fm-title', text: activePost.title }),
          el('div', { className: 'jh-wb-body', text: activePost.body }),
        ]),
      );
      const rInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '盖楼回复…' });
      const p = activePost;
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { text: `全部回复 (${visibleReplies.length})` }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              disabled: sub.aiBusy,
              text: sub.aiBusy ? '续写中…' : '✨ AI 续写盖楼',
              onClick: () => continueForumThreadAi(activePost),
            }),
          ]),
          ...(visibleReplies.length
            ? visibleReplies.map((r, ri) =>
                el('div', { className: 'jh-wb-comment-line' }, [
                  el('strong', { text: `${ri + 2}楼 ${r.author}：` }),
                  el('span', { text: r.text }),
                ]),
              )
            : [el('div', { className: 'jh-phone-row-sub', text: '还没有回复，抢个沙发或点「✨ AI 续写盖楼」看大家怎么说。' })]),
          el('div', { className: 'jh-u8-inline-add', style: 'margin-top:8px;' }, [
            rInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '盖楼',
              onClick: async () => {
                const txt = rInp.value.trim();
                if (!txt) return;
                (p.replies ??= []).push({ author: `${(p.replies.length || 0) + 2}楼 · 我`, text: txt });
                if (await saveChat(local)) { rInp.value = ''; rerender(); }
              },
            }),
          ]),
        ]),
      );
      return {
        title: activePost.title.slice(0, 16) || boardName,
        onBack: () => { sub.forumDetailId = ''; sub.forumOnlyOp = false; rerender(); },
        node: body,
        genre,
      };
    }

    body.appendChild(
      el('div', { className: 'jh-u8-app-banner is-forum' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('div', {}, [
            el('div', { className: 'jh-u8-banner-title', text: `💬 ${boardName}` }),
            el('div', { className: 'jh-u8-banner-sub', text: `${uctx.cardName} · ${posts.length} 个主题` }),
          ]),
          el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, [
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              disabled: sub.aiBusy,
              text: sub.aiBusy ? '刷新中…' : '✨ 刷新讨论',
              onClick: refreshForumAi,
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: sub.forumShowCompose ? '收起' : '✎ 发帖',
              onClick: () => { sub.forumShowCompose = !sub.forumShowCompose; rerender(); },
            }),
          ]),
        ]),
      ]),
    );

    const favCount = posts.filter((p) => p.bookmarked).length;
    const tags = ['all', 'fav', ...new Set(posts.map((p) => p.tag).filter(Boolean)).values()].slice(0, 8);
    body.appendChild(
      el('div', { className: 'jh-u8-cap-grid' }, tags.map((t) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${sub.forumTab === t ? ' is-active' : ''}`,
          text: t === 'all' ? `全部 (${posts.length})` : (t === 'fav' ? `⭐ 收藏 (${favCount})` : t),
          onClick: () => { sub.forumTab = t; rerender(); },
        }),
      )),
    );

    if (sub.forumShowCompose) {
      const tInp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '帖子标题' });
      const tagSel = el('select', { className: 'jh-phone-input' }, ['讨论', '求助', '八卦', '热帖'].map((tg) => el('option', { value: tg, text: `分区：${tg}` })));
      const bInp = el('textarea', { className: 'jh-phone-input', rows: '2', placeholder: '写下想讨论的内容…' });
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-u8-form-stack' }, [
            el('label', { className: 'jh-img-cfg-lbl', text: '匿名发帖' }),
            tagSel,
            tInp,
            bInp,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              text: '发布主题',
              onClick: async () => {
                const title = tInp.value.trim();
                if (!title) return;
                posts.unshift({ id: `fm_u_${Date.now()}`, tag: tagSel.value || '楼主', title, author: '我（匿名）', time: '刚刚', body: bInp.value.trim() || title, replies: [] });
                sub.forumShowCompose = false;
                if (await saveChat(local)) { tInp.value = ''; bInp.value = ''; rerender(); }
              },
            }),
          ]),
        ]),
      );
    }

    const shownPosts = sub.forumTab === 'fav'
      ? posts.filter((p) => p.bookmarked)
      : (sub.forumTab === 'all' ? posts : posts.filter((p) => p.tag === sub.forumTab));
    if (shownPosts.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-card jh-u8-empty-ai', text: posts.length === 0 ? '还没有讨论帖，点右上角「✨ 刷新讨论」看看大家都在聊什么。' : '当前筛选下暂无帖子。' }));
    }

    for (const p of shownPosts.slice(0, 18)) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-fm-post' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('span', { className: 'jh-fm-tag', text: p.tag || '讨论' }),
            el('span', { className: 'jh-u8-wx-preview', text: `${p.author} · ${p.time || '刚刚'}` }),
          ]),
          el('div', {
            className: 'jh-fm-title is-clickable',
            text: p.title,
            onClick: () => { sub.forumDetailId = p.id; sub.forumOnlyOp = false; rerender(); },
          }),
          el('div', {
            className: 'jh-wb-body is-clickable',
            text: p.body,
            onClick: () => { sub.forumDetailId = p.id; sub.forumOnlyOp = false; rerender(); },
          }),
          ...(Array.isArray(p.replies) && p.replies.length
            ? [el('div', { className: 'jh-wb-comments' }, p.replies.slice(0, 2).map((r) => el('div', { className: 'jh-wb-comment-line', text: `${r.author}：${r.text}` })))]
            : []),
          el('div', { className: 'jh-wb-footer-bar jh-feed-footer-bar', dataset: { forumCleanFooter: '1' } }, [
            el('button', { type: 'button', className: 'jh-wb-act', text: `💬 ${(p.replies || []).length} 回复`, onClick: () => { sub.forumDetailId = p.id; sub.forumOnlyOp = false; rerender(); } }),
            el('button', {
              type: 'button',
              className: `jh-wb-act${p.bookmarked ? ' is-active' : ''}`,
              text: p.bookmarked ? '★ 已藏' : '☆ 收藏',
              onClick: async () => { p.bookmarked = !p.bookmarked; if (await saveChat(local)) rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-wb-act',
              disabled: sub.aiBusy,
              text: '✨ 续楼',
              onClick: () => continueForumThreadAi(p),
            }),
          ]),
        ]),
      );
    }
    return { title: boardName, node: body, genre };
  }

  // ==================== 6. 淘宝式 AI 全能商城（搜啥 AI 现搜啥 + 双列瀑布流 + 详情规格买家秀 + 买来送人直达微信 + 购物车 + 订单） ====================
  if (appId === 'u8_shop') {
    const items = Array.isArray(local.shopItems) ? local.shopItems : (local.shopItems = []);
    const cart = Array.isArray(local.shopCart) ? local.shopCart : (local.shopCart = []);
    const orders = Array.isArray(local.shopOrders) ? local.shopOrders : (local.shopOrders = []);
    const hotKeywords = getShopHotKeywords(genre);
    const moneyRow = uctx.fields?.selected?.money?.[0];
    const balanceTxt = moneyRow ? `${moneyRow.value}${moneyRow.unit ? ' ' + moneyRow.unit : ''}` : '原卡结算';

    const normalizeShopList = (listIn, searchTag = '') => listIn.slice(0, 12).map((it, idx) => {
      const rawSpecs = Array.isArray(it?.specs) ? it.specs.map((s) => String(s || '').trim().slice(0, 20)).filter(Boolean) : [];
      const defaultSpec = String(it?.spec || it?.variant || rawSpecs[0] || '').trim().slice(0, 20);
      const specs = rawSpecs.length ? rawSpecs : (defaultSpec ? [defaultSpec] : []);
      const reviews = Array.isArray(it?.reviews)
        ? it.reviews.map((rv) => ({ user: String(rv?.user || '匿名买家').slice(0, 16), text: String(rv?.text || '').trim().slice(0, 120) })).filter((rv) => rv.text)
        : [];
      const tags = Array.isArray(it?.tags)
        ? it.tags.map((tg) => String(tg || '').trim().slice(0, 10)).filter(Boolean).slice(0, 3)
        : [];
      return {
        id: `sh_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        cat: String(it?.cat || (searchTag ? searchTag.slice(0, 6) : '精选')).slice(0, 10),
        shop: String(it?.shop || '本地商户').slice(0, 24),
        item: String(it?.item || '').trim(),
        spec: String(it?.spec || it?.variant || '') || defaultSpec,
        specs,
        price: Number(it?.price) || 0,
        rating: String(it?.rating ?? '').trim().slice(0, 4),
        eta: String(it?.eta ?? '').trim().slice(0, 12),
        tags,
        desc: String(it?.desc || '').trim().slice(0, 200),
        reviews,
        emoji: String(it?.emoji || '🛍️').slice(0, 4),
        imageUrl: String(it?.imageUrl || '').trim(),
        searchTag,
      };
    }).filter((x) => x.item);

    const addToBag = async (it, specOverride = '', qtyToAdd = 1) => {
      local.play ??= { bag: [] };
      const bag = (local.play.bag ??= []);
      // 同名不同规格/商户/单价必须分开计数
      const chosenSpec = String(specOverride || it.spec || '').trim();
      const bagKey = JSON.stringify([it.item, chosenSpec, it.shop || '', Number(it.price) || 0]);
      const ex = bag.find((b) => (b.key ? b.key === bagKey : (b.name === it.item && b.note === `${it.shop}${chosenSpec ? ` · ${chosenSpec}` : ''} ¥${it.price}`)));
      if (ex) ex.qty = (Number(ex.qty) || 1) + qtyToAdd;
      else bag.push(specOverride ? { name: it.item, spec: chosenSpec, key: bagKey, qty: qtyToAdd, note: `${it.shop} · ${chosenSpec} ¥${it.price}` } : { name: it.item, spec: it.spec || '', key: bagKey, qty: qtyToAdd, note: `${it.shop}${chosenSpec ? ` · ${chosenSpec}` : ''} ¥${it.price}` });
      if (await saveChat(local)) toast(`已把「${it.item}${chosenSpec ? `（${chosenSpec}）` : ''}」放进本档背包`, 'info');
    };

    const addToCart = async (it, specOverride = '') => {
      const chosenSpec = String(specOverride || it.spec || '').trim();
      const key = JSON.stringify([it.item, chosenSpec, it.shop || '', Number(it.price) || 0]);
      const ex = cart.find((c) => c.key === key);
      if (ex) ex.qty = (Number(ex.qty) || 1) + 1;
      else cart.unshift({ key, item: it.item, spec: chosenSpec, shop: it.shop || '本地商户', price: Number(it.price) || 0, emoji: it.emoji || '🛍️', qty: 1, checked: true });
      if (await saveChat(local)) {
        toast(`已加入购物车：${it.item}`, 'info');
        rerender();
      }
    };

    const refreshShopAi = async (searchQuery = '') => {
      if (sub.aiBusy) return;
      const q = String(searchQuery || '').trim();
      sub.aiBusy = true;
      rerender();
      try {
        const res = await api?.phone?.requestUniversalFeedBatch?.({
          platform: q ? 'shop_search' : 'shop',
          cardName: uctx.cardName,
          genre,
          place: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
          actors: actors.map((a) => a.name),
          searchQuery: q,
          recentTopics: items.slice(0, 6).map((x) => x?.item).filter(Boolean),
          snippet: getRecentPlotSnippet(uctx.messages, { generating: Boolean(uctx.generating) }),
        });
        if (!res?.ok || !res.text) {
          toast(res?.error || '未收到模型商品列表，未填充假商品，请检查酒馆模型连接', 'warning');
          return;
        }
        const parsed = extractJsonBlock(res.text);
        const listIn = Array.isArray(parsed?.items) ? parsed.items : [];
        const normalized = normalizeShopList(listIn, q);
        if (normalized.length) {
          if (q) {
            const existNames = new Set(normalized.map((x) => `${x.shop}::${x.item}`));
            local.shopItems = [...normalized, ...items.filter((x) => !existNames.has(`${x.shop}::${x.item}`))].slice(0, 48);
            sub.shopQuery = q;
            sub.shopCat = '全部';
            sub.shopTab = 'browse';
          } else {
            local.shopItems = normalized;
            sub.shopQuery = '';
            sub.shopCat = '全部';
          }
          await saveChat(local);
          toast(q ? `AI 已为你搜到 ${normalized.length} 件「${q}」相关商品` : `已按「${uctx.cardName}」世界观刷出 ${normalized.length} 件本地商品`, 'info');
        } else {
          toast('模型未返回规范商品列表，请重试', 'warning');
        }
      } finally { sub.aiBusy = false; rerender(); }
    };

    const cartTotalCount = cart.reduce((acc, c) => acc + (Number(c.qty) || 1), 0);

    // 商品详情页（规格选择 + AI 现画商品图 + 买家秀评价 + 买来送人直达微信 + 底部加购/立即下单）
    const detailItem = sub.shopDetailId ? items.find((x) => x.id === sub.shopDetailId) : null;
    if (detailItem) {
      const specs = Array.isArray(detailItem.specs) && detailItem.specs.length ? detailItem.specs : (detailItem.spec ? [detailItem.spec] : []);
      const activeSpec = specs.includes(sub.shopSelectedSpec) ? sub.shopSelectedSpec : (specs[0] || detailItem.spec || '');
      const isGenImg = sub.imgBusyId === detailItem.id;
      const giftRecipients = [...new Set([...actors.map((a) => a.name), ...(uctx.fields.selected.contacts?.[0]?.entries || []).map(c => c.name), ...(local.customContacts || [])])].filter(Boolean);
      const cartHeadBtn = el('button', {
        type: 'button',
        className: 'jh-os83-head-btn',
        text: `🛒${cartTotalCount > 0 ? ` ${cartTotalCount}` : ''}`,
        'aria-label': '购物车',
        onClick: () => { sub.shopDetailId = ''; sub.shopTab = 'cart'; rerender(); },
      });
      const detailMetaTxt = [detailItem.rating ? `⭐ ${detailItem.rating}` : '', detailItem.eta && detailItem.eta !== '时间以原卡为准' ? detailItem.eta : ''].filter(Boolean).join(' · ');
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-tb-detail-hero' }, [
          detailItem.imageUrl
            ? el('img', { src: detailItem.imageUrl, alt: detailItem.item, className: 'jh-tb-detail-img', onClick: () => openImageLightbox(detailItem.imageUrl, detailItem.item) })
            : el('div', { className: 'jh-tb-detail-emoji', text: detailItem.emoji || '🛍️' }),
          el('div', { className: 'jh-tb-price-bar' }, [
            el('span', { className: 'jh-tb-price-big', text: `¥ ${detailItem.price}` }),
            detailMetaTxt ? el('span', { className: 'jh-u8-wx-preview', text: detailMetaTxt }) : null,
          ]),
          el('div', { className: 'jh-shop-product-title', text: detailItem.item }),
          ...(detailItem.tags?.length ? [el('div', { className: 'jh-gp-pills' }, detailItem.tags.map((t) => el('span', { className: 'jh-tb-tag-chip', text: t })))] : []),
          el('div', { className: 'jh-phone-row-sub', text: detailItem.desc || `${detailItem.shop} 精选好物，适配当前世界观。` }),
          el('div', { className: 'jh-u8-wx-top', style: 'margin-top:6px;' }, [
            el('span', { className: 'jh-u8-wx-tag', text: `🏪 ${detailItem.shop}` }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              disabled: isGenImg,
              text: isGenImg ? '绘制中…' : '🎨 AI 现画商品图',
              onClick: async () => {
                if (sub.imgBusyId) return;
                sub.imgBusyId = detailItem.id;
                rerender();
                try {
                  const gen = await generatePhoneAppImage({
                    api,
                    prompt: `product photography of ${detailItem.item}, ${detailItem.desc || detailItem.cat}, ${gPack.artStyle}, clean studio showcase, high detail`,
                    usePresetDna: false,
                  });
                  if (gen?.ok && gen.data?.url) {
                    detailItem.imageUrl = gen.data.url;
                    await saveChat(local);
                    toast('已为该商品生成实物图', 'info');
                  } else {
                    toast(gen?.error?.message || '生图未成功，请先在设置中配置生图后端', 'warning');
                  }
                } finally { sub.imgBusyId = ''; rerender(); }
              },
            }),
          ]),
        ]),
      );
      if (specs.length) {
        body.appendChild(
          el('div', { className: 'jh-phone-card' }, [
            el('div', { className: 'jh-phone-section-title', text: '选择规格' }),
            el('div', { className: 'jh-gp-pills' }, specs.map((sp) =>
              el('button', {
                type: 'button',
                className: `jh-gp-pill${activeSpec === sp ? ' is-active' : ''}`,
                text: sp,
                onClick: () => { sub.shopSelectedSpec = sp; rerender(); },
              }),
            )),
          ]),
        );
      }
      // 跨 App 互通：买来送给角色（直达微信发礼提案）
      if (giftRecipients.length > 0) {
        const giftSel = el('select', { className: 'jh-phone-input' }, giftRecipients.map((rn) => el('option', { value: rn, text: `送给：${rn}` })));
        body.appendChild(
          el('div', { className: 'jh-phone-card' }, [
            el('div', { className: 'jh-phone-section-title', text: '🎁 买来送给 TA' }),
            el('div', { className: 'jh-u8-inline-add' }, [
              giftSel,
              el('button', {
                type: 'button',
                className: 'jh-gp-pill is-active',
                text: `发到${gPack.channel}`,
                onClick: async () => {
                  if (giftSel.disabled) return;
                  const target = giftSel.value;
                  if (!target) return;
                  const label = detailItem.item + (activeSpec ? `·${activeSpec}` : '');
                  const text = `[礼物提案 ¥${detailItem.price}] 想在「${detailItem.shop}」买「${label}」送你（尚未下单）`;
                  giftSel.disabled = true;
                  try {
                    if (await sendPhoneGift(uctx, target, text, onSwitchApp)) toast(`已发给 ${target}，未扣款`, 'info');
                  } finally { giftSel.disabled = false; }
                },
              }),
            ]),
          ]),
        );
      }
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `宝贝评价 (${(detailItem.reviews || []).length})` }),
          ...((detailItem.reviews || []).length
            ? detailItem.reviews.map((rv) => el('div', { className: 'jh-wb-comment-line' }, [
                el('strong', { text: `${rv.user}：` }),
                el('span', { text: rv.text }),
              ]))
            : [el('div', { className: 'jh-phone-row-sub', text: '暂无买家秀评价。' })]),
        ]),
      );
      body.appendChild(
        el('div', { className: 'jh-tb-buy-dock' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-tb-btn-cart',
            text: '🛒 加购',
            onClick: () => addToCart(detailItem, activeSpec),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-tb-btn-buy',
            text: '🎒 入包', 'aria-label': '🎒 收入本档背包',
            onClick: () => addToBag(detailItem, activeSpec, 1),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: '💬 立即下单',
            onClick: async () => {
              orders.unshift({ id: `ord_${Date.now()}`, time: '刚刚', total: Number(detailItem.price) || 0, items: [{ item: detailItem.item, spec: activeSpec, shop: detailItem.shop, price: detailItem.price, qty: 1 }] });
              await saveChat(local);
              fillActiveComposer(`（我在「${gPack.shop}」的「${detailItem.shop}」下单买了「${detailItem.item}${activeSpec ? ` · ${activeSpec}` : ''}」，总价 ${detailItem.price}）`);
              toast('已记录订单并填入主剧情输入框（原卡钱包由剧情结算）', 'info');
            },
          }),
        ]),
      );
      return {
        title: '商品详情',
        onBack: () => { sub.shopDetailId = ''; rerender(); },
        headerRight: [cartHeadBtn],
        node: body,
        genre,
      };
    }

    // 淘宝风格橙红顶部 + 搜索栏
    const searchInp = el('input', {
      type: 'search',
      className: 'jh-tb-search-inp',
      placeholder: `搜宝贝、店铺…例如「${hotKeywords[0]}」`,
      value: sub.shopQuery || '',
    });
    const runSearch = async (forceAi = false) => {
      const q = String(searchInp.value || '').trim();
      sub.shopQuery = q;
      sub.shopTab = 'browse';
      if (!q) { rerender(); return; }
      const localHits = items.filter((x) => `${x.item} ${x.shop} ${x.cat} ${x.desc || ''} ${x.searchTag || ''}`.toLowerCase().includes(q.toLowerCase()));
      if (forceAi || localHits.length === 0) {
        await refreshShopAi(q);
      } else {
        rerender();
      }
    };
    searchInp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); void runSearch(false); }
    });

    body.appendChild(
      el('div', { className: 'jh-u8-app-banner is-shop jh-shop-header' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('div', {}, [
            el('div', { className: 'jh-u8-banner-title', text: `🛍️ ${gPack.shop}` }),
            el('div', { className: 'jh-u8-banner-sub', text: `余额 ${balanceTxt}` }),
          ]),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill is-active',
            disabled: sub.aiBusy,
            text: sub.aiBusy ? '搜货中…' : '✨ AI刷本地店铺',
            onClick: () => refreshShopAi(''),
          }),
        ]),
        el('div', { className: 'jh-tb-search-row' }, [
          searchInp,
          el('button', {
            type: 'button',
            className: 'jh-tb-search-btn',
            disabled: sub.aiBusy,
            text: sub.aiBusy ? '搜…' : '搜索',
            onClick: () => void runSearch(false),
          }),
        ]),
        el('div', { className: 'jh-tb-hot-row' }, [
          el('span', { className: 'jh-tb-hot-lbl', text: '热搜：' }),
          ...hotKeywords.map((kw) =>
            el('button', {
              type: 'button',
              className: 'jh-tb-hot-chip',
              disabled: sub.aiBusy,
              text: kw,
              onClick: () => { searchInp.value = kw; void runSearch(true); },
            }),
          ),
        ]),
      ]),
    );

    body.appendChild(
      el('div', { className: 'jh-u8-seg-bar' }, [
        el('button', { type: 'button', className: `jh-u8-seg-btn${sub.shopTab === 'browse' ? ' is-active' : ''}`, text: `逛宝贝 (${items.length})`, onClick: () => { sub.shopTab = 'browse'; rerender(); } }),
        el('button', { type: 'button', className: `jh-u8-seg-btn${sub.shopTab === 'cart' ? ' is-active' : ''}`, text: `🛒 购物车 (${cartTotalCount})`, onClick: () => { sub.shopTab = 'cart'; rerender(); } }),
        el('button', { type: 'button', className: `jh-u8-seg-btn${sub.shopTab === 'orders' ? ' is-active' : ''}`, text: `📋 订单 (${orders.length})`, onClick: () => { sub.shopTab = 'orders'; rerender(); } }),
      ]),
    );

    if (sub.shopTab === 'cart') {
      if (cart.length === 0) {
        body.appendChild(el('div', { className: 'jh-phone-card jh-u8-empty-ai', text: '购物车空空如也。去逛宝贝或直接搜索想要的物品加购吧！' }));
      } else {
        const checkedItems = cart.filter((c) => c.checked !== false);
        const totalSum = checkedItems.reduce((s, c) => s + (Number(c.price) || 0) * (Number(c.qty) || 1), 0);
        for (const [ci, c] of cart.entries()) {
          body.appendChild(
            el('div', { className: 'jh-phone-card jh-shop-card' }, [
              el('div', { className: 'jh-shop-row' }, [
                el('input', {
                  type: 'checkbox',
                  checked: c.checked !== false,
                  onChange: async (e) => { c.checked = Boolean(e.target.checked); await saveChat(local); rerender(); },
                }),
                el('div', { className: 'jh-shop-ico', text: c.emoji || '🛍️' }),
                el('div', { className: 'jh-u8-wx-meta' }, [
                  el('div', { className: 'jh-u8-wx-name', text: `${c.item}${c.spec ? `（${c.spec}）` : ''}` }),
                  el('div', { className: 'jh-u8-wx-preview', text: c.shop }),
                  el('div', { className: 'jh-shop-price', text: `¥ ${c.price} × ${c.qty}` }),
                ]),
              ]),
              el('div', { className: 'jh-gp-pills' }, [
                el('button', { type: 'button', className: 'jh-gp-pill', text: '−', onClick: async () => { c.qty = Math.max(1, (Number(c.qty) || 1) - 1); await saveChat(local); rerender(); } }),
                el('button', { type: 'button', className: 'jh-gp-pill', text: '+', onClick: async () => { c.qty = (Number(c.qty) || 1) + 1; await saveChat(local); rerender(); } }),
                el('button', { type: 'button', className: 'jh-gp-pill', text: '移出', onClick: async () => { cart.splice(ci, 1); await saveChat(local); rerender(); } }),
              ]),
            ]),
          );
        }
        body.appendChild(
          el('div', { className: 'jh-phone-card jh-tb-cart-footer' }, [
            el('div', { className: 'jh-u8-wx-top' }, [
              el('strong', { text: `已选 ${checkedItems.length} 种 · 合计 ¥ ${totalSum}` }),
            ]),
            el('div', { className: 'jh-u8-cap-grid' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm',
                disabled: checkedItems.length === 0,
                text: '🎒 选中项收入背包',
                onClick: async () => {
                  for (const c of checkedItems) await addToBag(c, c.spec, Number(c.qty) || 1);
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-sm jh-btn-primary',
                disabled: checkedItems.length === 0,
                text: '💬 合并下单(入剧情)',
                onClick: async () => {
                  const summary = checkedItems.map((c) => `「${c.item}${c.spec ? `·${c.spec}` : ''}」×${c.qty}`).join('、');
                  orders.unshift({ id: `ord_${Date.now()}`, time: '刚刚', total: totalSum, items: checkedItems.map((c) => ({ ...c })) });
                  local.shopCart = cart.filter((c) => c.checked === false);
                  await saveChat(local);
                  fillActiveComposer(`（我在「${gPack.shop}」购物车合并下单买了：${summary}，合计 ${totalSum}。）`);
                  toast('已生成订单并填入主剧情输入框', 'info');
                  sub.shopTab = 'orders';
                  rerender();
                },
              }),
            ]),
          ]),
        );
      }
      return { title: `${gPack.shop} · 购物车`, node: body, genre };
    }

    if (sub.shopTab === 'orders') {
      if (orders.length === 0) {
        body.appendChild(el('div', { className: 'jh-phone-card jh-u8-empty-ai', text: '还没有下单记录。在商品页或购物车点下单后会记在这里。' }));
      } else {
        for (const ord of orders.slice(0, 20)) {
          body.appendChild(
            el('div', { className: 'jh-phone-card' }, [
              el('div', { className: 'jh-u8-wx-top' }, [
                el('strong', { text: `订单 · ${ord.time || '本档'}` }),
                el('span', { className: 'jh-shop-price', text: `¥ ${ord.total}` }),
              ]),
              ...(ord.items || []).map((oi) =>
                el('div', { className: 'jh-phone-row-sub', text: `${oi.shop ? `[${oi.shop}] ` : ''}${oi.item}${oi.spec ? `（${oi.spec}）` : ''} ×${oi.qty || 1}` }),
              ),
            ]),
          );
        }
      }
      return { title: `${gPack.shop} · 我的订单`, node: body, genre };
    }

    const qLower = String(sub.shopQuery || '').trim().toLowerCase();
    const baseItems = qLower
      ? items.filter((x) => `${x.item} ${x.shop} ${x.cat} ${x.desc || ''} ${x.searchTag || ''}`.toLowerCase().includes(qLower))
      : items;
    const cats = ['全部', ...new Set(baseItems.map((x) => x.cat).filter(Boolean))];

    if (qLower) {
      body.appendChild(
        el('div', { className: 'jh-u8-wx-top', style: 'padding:0 2px;' }, [
          el('span', { className: 'jh-phone-row-sub', text: `搜索「${sub.shopQuery}」· 找到 ${baseItems.length} 件` }),
          el('div', { style: 'display:flex;gap:6px;' }, [
            el('button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              disabled: sub.aiBusy,
              text: sub.aiBusy ? 'AI 搜货中…' : `✨ AI再搜「${sub.shopQuery.slice(0, 8)}」`,
              onClick: () => void refreshShopAi(sub.shopQuery),
            }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '清除',
              onClick: () => { sub.shopQuery = ''; rerender(); },
            }),
          ]),
        ]),
      );
    }

    if (items.length === 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-u8-empty-ai' }, [
          el('div', { text: '在上方搜索栏输入任何想买的东西（或点热搜词），AI 会像真淘宝一样按当前世界观实时为你搜出全品类商品！' }),
          el('div', { className: 'jh-u8-cap-grid' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-sm jh-btn-primary',
              disabled: sub.aiBusy,
              text: sub.aiBusy ? 'AI 刷店中…' : '✨ AI 按当前世界刷出商品',
              onClick: () => refreshShopAi(''),
            }),
          ]),
        ]),
      );
    } else {
      body.appendChild(
        el('div', { className: 'jh-u8-cap-grid' }, cats.map((c) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${sub.shopCat === c ? ' is-active' : ''}`,
            text: c,
            onClick: () => { sub.shopCat = c; rerender(); },
          }),
        )),
      );
    }

    const filtered = sub.shopCat === '全部' ? baseItems : baseItems.filter((x) => x.cat === sub.shopCat);
    if (filtered.length > 0) {
      const tbGrid = el('div', { className: 'jh-tb-grid' });
      for (const it of filtered) {
        tbGrid.appendChild(
          el('div', { className: 'jh-phone-card jh-tb-card' }, [
            el('div', {
              className: 'jh-tb-card-cover is-clickable',
              onClick: () => { sub.shopDetailId = it.id; sub.shopSelectedSpec = it.spec || ''; rerender(); },
            }, [
              it.imageUrl
                ? el('img', { src: it.imageUrl, alt: it.item, className: 'jh-tb-card-img' })
                : el('span', { className: 'jh-tb-card-emoji', text: it.emoji || '🛍️' }),
              it.cat ? el('span', { className: 'jh-tb-cat-badge', text: it.cat }) : null,
            ]),
            el('div', {
              className: 'jh-tb-card-title is-clickable',
              text: `${it.item}${it.spec ? `（${it.spec}）` : ''}`,
              onClick: () => { sub.shopDetailId = it.id; sub.shopSelectedSpec = it.spec || ''; rerender(); },
            }),
            el('div', {
              className: 'jh-tb-card-meta',
              text: [it.shop || gPack.shop, it.rating ? `⭐ ${it.rating}` : '', it.eta && it.eta !== '时间以原卡为准' ? it.eta : ''].filter(Boolean).join(' · '),
            }),
            el('div', { className: 'jh-tb-card-foot' }, [
              el('span', { className: 'jh-shop-price', text: `¥ ${it.price}` }),
              el('button', {
                type: 'button',
                className: 'jh-tb-quick-add',
                title: '加入购物车',
                'aria-label': '加入购物车',
                text: '＋',
                onClick: (ev) => { ev.stopPropagation(); void addToCart(it, it.spec); },
              }),
            ]),
          ]),
        );
      }
      body.appendChild(tbGrid);
    }
    return { title: gPack.shop, node: body, genre };
  }

  // ==================== 7. AI 智能管家（手机屏内聊天气泡，不再弹窗！） ====================
  if (appId === 'u8_assistant') {
    const msgs = (local.assistantChat ??= [
      { role: 'bot', text: `你好！我是你的随身 AI 管家。点上方「🩺 一键体检」可检查当前卡适配状态，也可以直接问我玩法、找入口或排障建议（只提建议，绝不擅自改存档）。` },
    ]);

    // OS 8.3 · P7：本地先答「在哪里 / 为什么点不了」——不耗模型，直接给能打开的按钮。
    const localGuidance = (q) => {
      const t = String(q || '');
      if (/为什么.*点不了|点不了|打不开|没反应|灰的|不能点/.test(t)) {
        if (/生图|衣橱|NAI|画师|SD|ComfyUI/i.test(t)) {
          return {
            reply: '衣橱生图打不开时：先点开「🎨 生图配置（NAI / SD / ComfyUI）」并保存可用后端；未配置时会展示穿搭提示词，不会用假图顶替。',
            actions: [{ app: 'u8_wardrobe', label: '打开衣橱' }, { app: 'u8_settings', label: '打开设置' }],
          };
        }
        if (/微信|聊天|回复/.test(t)) {
          return {
            reply: '聊天回复需要酒馆模型可用且本卡启用了对应能力；没有模型时草稿会保留并提示未收到回复，不会塞预设假台词。',
            actions: [{ app: 'u8_chat', label: '打开微信' }, { app: 'u8_settings', label: '查看本卡设置' }],
          };
        }
        return {
          reply: '入口通常受当前卡能力声明或配置影响。先打开本卡设置看「这张卡已开启的功能」，再点「🩺 一键体检」查看实际状态。',
          actions: [{ app: 'u8_settings', label: '打开本卡设置' }],
        };
      }
      if (/在哪|哪里|找不到/.test(t)) {
        if (/设置|生图|配置|NAI/i.test(t)) return { reply: '在手机底部 Dock 点「设置」；生图配置在设置里点「🎨 生图配置（NAI / SD / ComfyUI）」展开。', actions: [{ app: 'u8_settings', label: '打开设置' }] };
        if (/衣橱|衣柜|穿搭/.test(t)) return { reply: '在桌面第二页点「衣橱」；也可从星探人物详情点「👗 给 TA 换装生图」。', actions: [{ app: 'u8_wardrobe', label: '打开衣橱' }] };
        if (/相册|立绘/.test(t)) return { reply: '在桌面第一页点「相册」，会按角色分组展示。', actions: [{ app: 'u8_portrait', label: '打开相册' }] };
        if (/星探|人物|关系/.test(t)) return { reply: '在桌面第一页点「星探」，可查看双向关系、本档手记、人物大事记和共同经历。', actions: [{ app: 'u8_scout', label: '打开星探' }] };
        if (/手记|备忘|日记/.test(t)) return { reply: '在手机底部 Dock 点「手记」。', actions: [{ app: 'u8_notes', label: '打开手记' }] };
        if (/地图|舆图|地点/.test(t)) return { reply: '在手机底部 Dock 点「地图」。', actions: [{ app: 'u8_places', label: '打开地图' }] };
        if (/背包|行囊|购物|商城/.test(t)) return { reply: '在桌面第二页点「背包」查看卡内同步物品、自记道具和本档商城入包；商城在桌面第一页「美团」。', actions: [{ app: 'u8_bag', label: '打开背包' }] };
        if (/居所|布置|住宅/.test(t)) return { reply: '在桌面第二页点「居所」进入本档布置。', actions: [{ app: 'u8_home', label: '打开居所' }] };
      }
      return null;
    };

    const askButler = async (q) => {
      const txt = String(q || '').trim();
      if (!txt || sub.aiBusy) return;
      msgs.push({ role: 'user', text: txt });
      const guide = localGuidance(txt);
      if (guide) {
        msgs.push({ role: 'bot', text: guide.reply, actions: guide.actions });
        await saveChat(local);
        rerender();
        return;
      }
      sub.aiBusy = true;
      rerender();
      try {
        const res = await api?.phone?.requestCardReply?.({
          name: gPack.butler || '金河AI管家',
          mode: 'butler',
          world: uctx.cardName,
          genre,
          place: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
          text: txt,
          history: msgs.slice(0, -1).map((m) => ({ mine: m.role === 'user', text: m.text })),
          butlerMeta: { enabled: uctx.enabled, portraitCount: discovered.stats.total },
        });
        msgs.push({ role: 'bot', text: res?.ok && res.text ? res.text : '当前未收到模型回复，你可以先点击「🩺 一键体检」查看本地诊断结果。' });
        await saveChat(local);
      } finally {
        sub.aiBusy = false;
        rerender();
      }
    };

    body.appendChild(
      el('div', { className: 'jh-u8-app-banner is-butler' }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('div', {}, [
            el('div', { className: 'jh-u8-banner-title', text: `🤖 ${gPack.butler}` }),
            el('div', { className: 'jh-u8-banner-sub', text: '问玩法 · 查问题 · 只提建议不乱改档' }),
          ]),
          el('button', {
            type: 'button',
            className: 'jh-gp-pill is-active',
            text: '🩺 一键体检',
            onClick: async () => {
              let summary = `体检完成：状态读取正常（${uctx.floorSnap.hasStructured ? '已读到变量' : '纯文字/状态栏模式'}），已识别立绘 ${discovered.stats.total} 张，已启用 ${uctx.enabled.length} 项能力。`;
              try {
                const diag = await runDiagnostics({ host: () => uctx.stCtx, session: () => ({ cardName: uctx.cardName }), prefs: uctx.prefs, local });
                if (Array.isArray(diag?.items) && diag.items.length) {
                  summary = diag.items.map((x) => `• ${x.name || x.title}：${x.status || x.detail}`).join('\n');
                }
              } catch {}
              msgs.push({ role: 'bot', text: summary });
              await saveChat(local);
              rerender();
            },
          }),
        ]),
      ]),
    );

    body.appendChild(
      el('div', { className: 'jh-u8-cap-grid' }, [
        '设置在哪里？',
        '为什么衣橱生图点不了？',
        '怎么在衣橱里生图？',
        '帮我总结当前状态和人物',
        '怎样把角色同步到世界书？',
      ].map((q) => el('button', { type: 'button', className: 'jh-gp-pill', text: q, onClick: () => askButler(q) }))),
    );

    const stream = el('div', { className: 'jh-u8-room-feed' });
    for (const m of msgs.slice(-24)) {
      stream.appendChild(
        el('div', { className: `jh-u8-msg-row ${m.role === 'user' ? 'is-mine' : 'is-peer'}` }, [
          el('span', { className: `jh-u8-msg-avatar is-init${m.role === 'user' ? ' is-self' : ''}`, text: m.role === 'user' ? '我' : 'AI' }),
          el('div', { className: 'jh-u8-bubble' }, [
            el('div', { text: m.text }),
            ...(Array.isArray(m.actions) && m.actions.length > 0
              ? [el('div', { className: 'jh-gp-pills' }, m.actions.map((a) =>
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-primary',
                    text: a.label || '打开',
                    onClick: () => onSwitchApp(a.app),
                  }),
                ))]
              : []),
          ]),
        ]),
      );
    }
    body.appendChild(stream);

    const inp = el('input', { type: 'text', className: 'jh-phone-input', placeholder: '问管家任何操作或剧情问题…' });
    body.appendChild(
      el('div', { className: 'jh-u8-inline-add' }, [
        inp,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          disabled: sub.aiBusy,
          text: sub.aiBusy ? '思考中…' : '发送',
          onClick: () => { const q = inp.value; inp.value = ''; askButler(q); },
        }),
      ]),
    );
    return { title: gPack.butler, node: body, genre };
  }

  return null;
}
