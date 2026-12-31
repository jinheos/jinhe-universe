/**
 * 金河宇宙 OS 8.4 · 「查 TA 的手机」通用只读视角应用（懒加载，纯 DOM，零 innerHTML）
 *
 * 铁律：
 * 1. 绝不写入原始角色卡，所有翻看结果严格按当前账号/卡/存档/分支保存在 local.peekDevices；
 * 2. 零静默后台调用：仅在玩家主动点击「翻看 TA 的手机」时调用一次 AI（严格清洗公开正文，不泄露 <private>/<think>/<UpdateVariable>）；
 * 3. 与我的手机视觉明显区分：顶部常驻独立视角横幅「正在查看 · [角色名]的手机」+ 一键「退出」；
 * 4. 5 大酒馆高频窥私模块：备忘录/废稿日记（成稿 + 带删线真心话废稿）、搜索记录、TA 的私聊与对我的秘密备注、购物车/心愿单、相册收藏；
 * 5. 每条发现均可一键「拿去问 TA」（填入正文输入框或跳转微信直接发给对方）。
 */

import { discoverCardPortraits } from '../core/universal_portrait_discoverer.js';
import { extractPublicPlotSnippet } from '../core/universal_links.js';
import { generatePhoneAppImage, getPhoneImageGenConfig } from '../core/phone_image_gen.js';
import { getGenrePack } from '../core/phone_genre_prompts.js';
import { PEEK_KNOWLEDGE_BOUNDARY } from '../core/phone_v85_peek.js';
import { fillActiveComposer } from './composer_bridge.js';
import { openImageLightbox } from './image_lightbox.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked') {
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

const peekUiState = new Map();
function getPeekUi(scopeKey) {
  let st = peekUiState.get(scopeKey);
  if (!st) {
    if (peekUiState.size > 16) peekUiState.clear();
    st = {
      actorName: '',
      tab: 'memos', // memos | searches | chats | cart | album
      showDrafts: true,
      busy: false,
    };
    peekUiState.set(scopeKey, st);
  }
  return st;
}

export function parsePeekPhoneResponse(rawText) {
  const src = String(rawText || '').trim();
  if (!src) return null;
  const cleaned = src.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  let obj = null;
  try {
    obj = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { obj = JSON.parse(cleaned.slice(start, end + 1)); } catch { obj = null; }
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const memos = (Array.isArray(obj.memos) ? obj.memos : []).slice(0, 6).map((m, idx) => ({
    id: `pm_${Date.now()}_${idx}`,
    title: String(m?.title || '未命名备忘').trim().slice(0, 28),
    time: String(m?.time || '最近').trim().slice(0, 14),
    finalText: String(m?.finalText || m?.text || '').trim().slice(0, 240),
    crossedText: String(m?.crossedText || m?.draft || '').trim().slice(0, 160),
  })).filter((m) => m.finalText || m.crossedText);

  const searches = (Array.isArray(obj.searches) ? obj.searches : []).slice(0, 10).map((s) => ({
    query: String(typeof s === 'string' ? s : (s?.query || s?.q || '')).trim().slice(0, 60),
    time: String(s?.time || '最近').trim().slice(0, 12),
    note: String(s?.note || '').trim().slice(0, 60),
  })).filter((s) => s.query);

  const privateChats = (Array.isArray(obj.privateChats) ? obj.privateChats : []).slice(0, 5).map((c) => ({
    peer: String(c?.peer || '好友').trim().slice(0, 20),
    relation: String(c?.relation || '').trim().slice(0, 16),
    time: String(c?.time || '不久前').trim().slice(0, 14),
    lines: (Array.isArray(c?.lines) ? c.lines : []).slice(0, 6).map((l) => ({
      from: l?.from === 'self' ? 'self' : 'peer',
      text: String(l?.text || '').trim().slice(0, 140),
    })).filter((l) => l.text),
  })).filter((c) => c.lines.length > 0);

  const cart = (Array.isArray(obj.cart) ? obj.cart : []).slice(0, 6).map((it) => ({
    item: String(it?.item || it?.name || '').trim().slice(0, 40),
    shop: String(it?.shop || '').trim().slice(0, 24),
    price: Number(it?.price) || 0,
    note: String(it?.note || '').trim().slice(0, 60),
  })).filter((it) => it.item);

  const albumNotes = (Array.isArray(obj.albumNotes) ? obj.albumNotes : []).slice(0, 6).map((a) => ({
    title: String(a?.title || '相册收藏').trim().slice(0, 24),
    caption: String(a?.caption || a?.text || '').trim().slice(0, 140),
    imageUrl: String(a?.imageUrl || '').trim(),
  })).filter((a) => a.caption || a.title);

  const playlist = (Array.isArray(obj.playlist) ? obj.playlist : []).slice(0, 6).map((pl) => ({
    title: String(pl?.title || pl?.song || '').trim().slice(0, 32),
    artist: String(pl?.artist || '').trim().slice(0, 24),
    plays: String(pl?.plays || pl?.count || '').trim().slice(0, 18),
    note: String(pl?.note || '').trim().slice(0, 80),
  })).filter((pl) => pl.title);

  return {
    remarkForUser: String(obj.remarkForUser || '').trim().slice(0, 18),
    statusText: String(obj.statusText || '').trim().slice(0, 60),
    memos,
    searches,
    privateChats,
    cart,
    playlist,
    albumNotes,
  };
}

function collectPeekCandidates(uctx, discovered) {
  const out = [];
  const seen = new Set();
  const push = (name, avatar = '') => {
    const nm = String(name || '').trim();
    if (!nm || seen.has(nm)) return;
    seen.add(nm);
    const pics = discovered?.byName?.get?.(nm) || [];
    out.push({ name: nm, avatar: avatar || pics[0]?.url || (nm === uctx.cardName ? uctx.coverUrl : '') });
  };
  for (const np of (Array.isArray(uctx.nativePeople) ? uctx.nativePeople : [])) {
    if (np && np.name) push(np.name, np.avatar || '');
  }
  push(uctx.cardName, uctx.coverUrl);
  for (const a of (uctx.fields?.selected?.actors?.[0]?.entries || [])) push(a?.name);
  for (const c of (uctx.fields?.selected?.contacts?.[0]?.entries || [])) push(c?.name);
  for (const c of (uctx.local?.customContacts || [])) push(c);
  for (const p of (uctx.local?.people || [])) {
    if (p && !p.hidden && !p.blocked && !p.state) push(p.name, p.avatar || '');
  }
  return out;
}

export function renderPeekCharacterPhoneApp(uctx, { api, appOpts = null, rerender, toast = () => {}, onSwitchApp = () => {} }) {
  const { local, saveChat, genre } = uctx;
  const st = getPeekUi(uctx.viewKey);
  const discovered = discoverCardPortraits({
    cardData: uctx.cardData,
    cardName: uctx.cardName,
    avatar: uctx.avatar,
    messages: uctx.messages,
    manualImages: local.images || {},
    hiddenUrls: local.hiddenPortraits || [],
    knownActors: uctx.fields?.selected?.actors?.[0]?.entries || [],
    allowAutoDiscover: uctx.prefs?.autoDiscoverPortrait !== false,
    allowCoverFallback: uctx.prefs?.allowCoverFallback !== false,
  });
  const candidates = collectPeekCandidates(uctx, discovered);
  if (appOpts?.actorName) {
    st.actorName = String(appOpts.actorName).trim();
  }
  if (!st.actorName || !candidates.some((c) => c.name === st.actorName)) {
    st.actorName = candidates[0]?.name || uctx.cardName || '对方';
  }
  const activeActor = candidates.find((c) => c.name === st.actorName) || { name: st.actorName, avatar: '' };
  const devices = (local.peekDevices ??= {});
  const data = devices[activeActor.name] || null;
  const peerKeyGuess = Object.keys(local.threads || {}).find((k) => {
    try { return JSON.parse(k)?.name === activeActor.name; } catch { return k === activeActor.name; }
  });
  const syncedRemark = (local.peerRemarks && peerKeyGuess && local.peerRemarks[peerKeyGuess]) || data?.remarkForUser || '';

  const body = el('div', { className: 'jh-phone-body jh-u8-app-body jh-peek-body', dataset: { peekDevice: '1', peekActor: activeActor.name } });

  const askInMainStory = (promptLine) => {
    fillActiveComposer(promptLine, { append: true, focus: true, onToast: toast, toastMsg: '已填入主线输入框，可随时发给 TA' });
  };
  const askInWeChat = async (promptLine) => {
    local.customContacts = [...new Set([...(local.customContacts || []), activeActor.name])];
    const pKey = peerKeyGuess || JSON.stringify({ key: `custom:${activeActor.name}`, name: activeActor.name });
    local.threads ??= {};
    local.threads[pKey] ??= { lines: [], draft: '' };
    local.threads[pKey].draft = promptLine;
    await saveChat(local);
    onSwitchApp('u8_chat', { peerName: activeActor.name, peerKey: pKey });
    toast(`已带入与「${activeActor.name}」的聊天输入框`, 'info');
  };

  const saveClueToNotes = async (clueText) => {
    const clean = String(clueText || '').trim().slice(0, 180);
    if (!clean) return;
    (local.notes ??= []).unshift({ text: `【查手机线索 · ${activeActor.name}】${clean}`, pinned: false });
    if (await saveChat(local)) toast('已记入「本档手记」线索本', 'info');
  };

  const makeConfrontRow = (label, storyText, chatText, clueText = '') =>
    el('div', { className: 'jh-peek-item-acts' }, [
      clueText
        ? el('button', {
            type: 'button',
            className: 'jh-peek-act-btn',
            text: '📌 记线索',
            onClick: () => void saveClueToNotes(clueText),
          })
        : null,
      el('button', {
        type: 'button',
        className: 'jh-peek-act-btn',
        text: label || '💬 拿去问 TA',
        onClick: () => askInMainStory(storyText),
      }),
      el('button', {
        type: 'button',
        className: 'jh-peek-act-btn is-wx',
        text: '微信发问',
        onClick: () => void askInWeChat(chatText || storyText),
      }),
    ]);

  const runPeekRefresh = async () => {
    if (st.busy) return;
    st.busy = true;
    rerender();
    try {
      const place = uctx.fields?.selected?.place?.[0]?.value || '';
      const rel = (local.relations && local.relations[activeActor.name]) || '';
      const recentPlot = extractPublicPlotSnippet(uctx.messages, { maxChars: 420, excludeGenerating: Boolean(uctx.generating) });
      const res = await api?.phone?.requestPeekCharacterPhone?.({
        actorName: activeActor.name,
        cardName: uctx.cardName,
        genre,
        place,
        relation: rel,
        recentPlot,
      });
      if (!res?.ok || !res.text) {
        toast(res?.error || '未收到模型内容，请检查酒馆模型连接', 'warning');
        return;
      }
      const parsed = parsePeekPhoneResponse(res.text);
      if (!parsed) {
        toast('返回格式异常，本次未写入', 'warning');
        return;
      }
      devices[activeActor.name] = {
        actorName: activeActor.name,
        lastPeekAt: Date.now(),
        ...parsed,
      };
      if (parsed.remarkForUser) {
        const rk = peerKeyGuess || JSON.stringify({ key: `custom:${activeActor.name}`, name: activeActor.name });
        (local.peerRemarks ??= {})[rk] = parsed.remarkForUser;
      }
      await saveChat(local);
      toast(`已翻看「${activeActor.name}」的手机（仅存本档）`, 'info');
    } finally {
      st.busy = false;
      rerender();
    }
  };

  // 1. 专属只读视角顶栏（与我的手机视觉明显区分）
  body.appendChild(
    el('div', { className: 'jh-peek-banner', dataset: { peekBanner: '1' } }, [
      el('div', { className: 'jh-peek-banner-top' }, [
        el('div', { className: 'jh-peek-banner-left' }, [
          activeActor.avatar
            ? el('img', { src: activeActor.avatar, alt: activeActor.name, className: 'jh-peek-ava' })
            : el('span', { className: 'jh-peek-ava is-init', text: activeActor.name.slice(0, 1) }),
          el('div', {}, [
            el('div', { className: 'jh-peek-banner-title', text: `正在查看 · ${activeActor.name}的手机` }),
            el('div', {
              className: 'jh-peek-banner-sub',
              text: data?.statusText || (syncedRemark ? `TA 给我的备注：「${syncedRemark}」` : '只读视角 · 不会惊动对方'),
            }),
          ]),
        ]),
        el('button', {
          type: 'button',
          className: 'jh-peek-exit-btn',
          text: '退出',
          onClick: () => onSwitchApp('home'),
        }),
      ]),
      el('div', { className: 'jh-peek-banner-bar' }, [
        candidates.length > 1
          ? (() => {
              const selEl = el('select', { className: 'jh-peek-actor-sel', 'aria-label': '切换要查看的角色' }, candidates.map((c) =>
                el('option', { value: c.name, text: `📱 ${c.name}的手机` }),
              ));
              selEl.value = activeActor.name;
              selEl.addEventListener('change', () => {
                st.actorName = selEl.value;
                rerender();
              });
              return selEl;
            })()
          : el('span', { className: 'jh-peek-remark-chip', text: syncedRemark ? `给我的备注：${syncedRemark}` : '秘密视角' }),
        el('button', {
          type: 'button',
          className: 'jh-peek-refresh-btn',
          disabled: st.busy,
          text: st.busy ? '翻看中…' : (data ? '✨ 重新翻看' : '✨ 翻看 TA 的手机'),
          onClick: runPeekRefresh,
        }),
      ]),
    ]),
  );

  if (PEEK_KNOWLEDGE_BOUNDARY.playerKnowsSeparatesFromProtagonist) {
    body.appendChild(
      el('div', { className: 'jh-v85-peek-boundary', dataset: { peekBoundary: 'player_only' } }, [
        el('strong', { text: '视角提示 · 玩家知道 ≠ 主角知道' }),
        el('span', { text: '当前仅玩家只读查看，不会自动写入主角认知或太史令；点击「拿去问 TA」才会生成可编辑草稿。' }),
      ]),
    );
  }

  // 2. 六大酒馆高频窥私分栏（备忘废稿 / 搜索记录 / 私聊 / 购物车 / 最近在听 / 相册）
  const tabs = [
    ['memos', '📝 备忘废稿'],
    ['searches', '🔍 搜索记录'],
    ['chats', '💬 TA的私聊'],
    ['cart', '🛒 购物车'],
    ['playlist', '🎵 最近在听'],
    ['album', '🖼️ 相册'],
  ];
  body.appendChild(
    el('div', { className: 'jh-peek-tabs', role: 'tablist' }, tabs.map(([id, lbl]) =>
      el('button', {
        type: 'button',
        className: `jh-peek-tab${st.tab === id ? ' is-active' : ''}`,
        dataset: { peekTab: id },
        text: lbl,
        onClick: () => { st.tab = id; rerender(); },
      }),
    )),
  );

  const actorPics = discovered?.byName?.get?.(activeActor.name) || [];

  if (!data && st.tab !== 'album') {
    body.appendChild(
      el('div', { className: 'jh-phone-card jh-peek-empty' }, [
        el('div', { className: 'jh-peek-empty-ico', text: '🔐' }),
        el('div', { className: 'jh-peek-empty-title', text: `解开「${activeActor.name}」的锁屏` }),
        el('div', {
          className: 'jh-phone-row-sub',
          text: '点击上方「✨ 翻看 TA 的手机」，将结合当前剧情与角色性格，生成 TA 藏起来的备忘废稿、最近搜索记录、私聊碎片、购物车和给你的秘密备注（仅保存于本档，不改动原卡）。',
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          disabled: st.busy,
          text: st.busy ? '正在解锁翻看…' : `✨ 翻看 ${activeActor.name} 的手机`,
          onClick: runPeekRefresh,
        }),
      ]),
    );
    return { title: `${activeActor.name}的手机`, hideShellHeader: true, node: body, genre };
  }

  // Tab 1: 备忘录与带划改废稿日记
  if (st.tab === 'memos') {
    body.appendChild(
      el('div', { className: 'jh-peek-subbar' }, [
        el('span', { className: 'jh-phone-row-sub', text: `共 ${(data.memos || []).length} 篇备忘` }),
        el('button', {
          type: 'button',
          className: `jh-gp-pill${st.showDrafts ? ' is-active' : ''}`,
          text: st.showDrafts ? '✏️ 已显示划改废稿' : '只看成稿',
          onClick: () => { st.showDrafts = !st.showDrafts; rerender(); },
        }),
      ]),
    );
    for (const m of (data.memos || [])) {
      body.appendChild(
        el('div', { className: 'jh-peek-paper-card' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { className: 'jh-peek-paper-title', text: m.title }),
            el('span', { className: 'jh-u8-wx-preview', text: m.time }),
          ]),
          m.finalText ? el('div', { className: 'jh-peek-paper-body', text: m.finalText }) : null,
          st.showDrafts && m.crossedText
            ? el('div', { className: 'jh-peek-crossed' }, [
                el('span', { className: 'jh-peek-crossed-tag', text: '划掉的废稿' }),
                el('del', { text: m.crossedText }),
              ])
            : null,
          makeConfrontRow(
            '💬 拿去问 TA',
            `（我偶然瞥见${activeActor.name}手机备忘录里写着：“${(m.crossedText || m.finalText).slice(0, 56)}”，若有所思地看向对方。）`,
            `我刚刚好像看到你备忘录里写着「${(m.crossedText || m.finalText).slice(0, 40)}」…？`,
            `备忘录《${m.title}》：${m.crossedText ? `（废稿）${m.crossedText}` : m.finalText}`,
          ),
        ]),
      );
    }
  } else if (st.tab === 'searches') {
    const listWrap = el('div', { className: 'jh-phone-card jh-peek-search-list' }, [
      el('div', { className: 'jh-phone-section-title', text: '浏览器最近搜索' }),
      ...(data.searches || []).map((s) =>
        el('div', { className: 'jh-peek-search-row' }, [
          el('div', { className: 'jh-peek-search-main' }, [
            el('div', { className: 'jh-peek-search-q', text: `🔍 ${s.query}` }),
            el('div', { className: 'jh-u8-wx-preview', text: [s.time, s.note].filter(Boolean).join(' · ') }),
          ]),
          makeConfrontRow(
            '💬 调侃 TA',
            `（我看着${activeActor.name}，故作随意地提起：“你最近怎么在搜‘${s.query}’？”）`,
            `问你个事，你最近是不是搜过「${s.query}」？`,
            `搜过「${s.query}」${s.note ? `（${s.note}）` : ''}`,
          ),
        ]),
      ),
    ]);
    body.appendChild(listWrap);
  } else if (st.tab === 'chats') {
    if (syncedRemark) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-peek-remark-card' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('span', { className: 'jh-phone-row-sub', text: 'TA 通讯录里给我的秘密备注' }),
            el('strong', { className: 'jh-peek-remark-val', text: `「${syncedRemark}」` }),
          ]),
          makeConfrontRow(
            '💬 问备注',
            `（我挑眉看向${activeActor.name}：“你手机里给我存的备注叫‘${syncedRemark}’？”）`,
            `你给我起的微信备注叫「${syncedRemark}」？`,
          ),
        ]),
      );
    }
    for (const c of (data.privateChats || [])) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-peek-chat-card' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { text: `${c.peer}${c.relation ? `（${c.relation}）` : ''}` }),
            el('span', { className: 'jh-u8-wx-preview', text: c.time }),
          ]),
          el('div', { className: 'jh-peek-mini-feed' }, c.lines.map((l) =>
            el('div', { className: `jh-peek-mini-line ${l.from === 'self' ? 'is-actor' : 'is-other'}` }, [
              el('span', { className: 'jh-peek-mini-who', text: l.from === 'self' ? activeActor.name : c.peer }),
              el('span', { className: 'jh-peek-mini-txt', text: l.text }),
            ]),
          )),
          makeConfrontRow(
            '💬 顺口提起',
            `（我想到${activeActor.name}和${c.peer}聊过的内容，顺口试探地问起这件事。）`,
            `刚才你跟${c.peer}聊什么呢？`,
          ),
        ]),
      );
    }
  } else if (st.tab === 'cart') {
    for (const it of (data.cart || [])) {
      body.appendChild(
        el('div', { className: 'jh-phone-card jh-peek-cart-card' }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { text: it.item }),
            it.price > 0 ? el('span', { className: 'jh-shop-price', text: `¥ ${it.price}` }) : null,
          ]),
          el('div', { className: 'jh-u8-wx-preview', text: [it.shop, it.note].filter(Boolean).join(' · ') }),
          makeConfrontRow(
            '🎁 提起这件',
            `（我注意到${activeActor.name}似乎挺在意「${it.item}」，便不动声色地提了一句。）`,
            `你最近是不是想买「${it.item}」？`,
          ),
        ]),
      );
    }
  } else if (st.tab === 'playlist') {
    const songs = Array.isArray(data.playlist) ? data.playlist : [];
    if (songs.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-card', text: '这次还没翻到 TA 的歌单，点上方「✨ 重新翻看」即可刷出 TA 深夜常听的曲目。' }));
    } else {
      for (const pl of songs) {
        body.appendChild(
          el('div', { className: 'jh-phone-card jh-peek-song-card' }, [
            el('div', { className: 'jh-peek-song-top' }, [
              el('span', { className: 'jh-peek-disc', text: '💿' }),
              el('div', { className: 'jh-u8-wx-meta' }, [
                el('div', { className: 'jh-u8-wx-name', text: pl.title }),
                el('div', { className: 'jh-u8-wx-preview', text: [pl.artist, pl.plays].filter(Boolean).join(' · ') }),
              ]),
            ]),
            pl.note ? el('div', { className: 'jh-peek-song-note', text: `“${pl.note}”` }) : null,
            makeConfrontRow(
              '🎵 聊这首歌',
              `（我随口哼起${activeActor.name}歌单里循环的那首《${pl.title}》：“你最近一直在听这首？”）`,
              `你最近是不是老在循环《${pl.title}》？`,
              `常听《${pl.title}》${pl.plays ? `（${pl.plays}）` : ''}`,
            ),
          ]),
        );
      }
    }
  } else if (st.tab === 'album') {
    if (actorPics.length > 0) {
      body.appendChild(
        el('div', { className: 'jh-phone-card' }, [
          el('div', { className: 'jh-phone-section-title', text: `${activeActor.name} 的相册照片 (${actorPics.length})` }),
          el('div', { className: 'jh-peek-album-grid' }, actorPics.slice(0, 12).map((p) =>
            el('img', {
              src: p.url,
              alt: p.label || activeActor.name,
              className: 'jh-peek-album-img',
              onClick: () => openImageLightbox(p.url, p.label || activeActor.name),
            }),
          )),
        ]),
      );
    }
    const notes = data?.albumNotes || [];
    const gPack = getGenrePack(genre);
    if (notes.length > 0) {
      for (const a of notes) {
        body.appendChild(
          el('div', { className: 'jh-phone-card jh-peek-album-note' }, [
            el('div', { className: 'jh-u8-wx-top' }, [
              el('strong', { text: `📌 ${a.title}` }),
              el('button', {
                type: 'button',
                className: 'jh-gp-pill',
                disabled: st.imgBusyTitle === a.title,
                text: st.imgBusyTitle === a.title ? '绘图中…' : '🎨 AI 现画这张',
                onClick: async () => {
                  const cfg = getPhoneImageGenConfig(uctx.viewKey);
                  if (cfg?.mode === 'r2_only') return toast('当前生图模式为「仅用图库」，请先在设置里开启生图后端', 'info');
                  st.imgBusyTitle = a.title;
                  rerender();
                  try {
                    const res = await generatePhoneAppImage({
                      api,
                      scopeKey: uctx.viewKey,
                      appLabel: `${activeActor.name}相册`,
                      actorName: activeActor.name,
                      imagePrompt: `${gPack.artStyle}，${a.title}：${a.caption}`,
                      placeName: uctx.fields?.selected?.place?.[0]?.value || uctx.cardName,
                      tierOverride: 'sfw',
                      usePresetDna: false,
                    });
                    const imgUrl = res?.data?.url || '';
                    if (res?.ok && imgUrl) {
                      a.imageUrl = imgUrl;
                      await saveChat(local);
                      toast('已绘出这张相册照片', 'info');
                    } else {
                      toast(res?.error?.message || '生成失败，请检查生图配置', 'warning');
                    }
                  } finally {
                    st.imgBusyTitle = '';
                    rerender();
                  }
                },
              }),
            ]),
            a.imageUrl
              ? el('img', {
                  src: a.imageUrl,
                  alt: a.title,
                  className: 'jh-wb-photo',
                  onClick: () => openImageLightbox(a.imageUrl, `${activeActor.name} · ${a.title}`),
                })
              : null,
            el('div', { className: 'jh-phone-row-sub', text: a.caption }),
          ]),
        );
      }
    } else if (actorPics.length === 0) {
      body.appendChild(el('div', { className: 'jh-phone-card', text: '相册里暂时空空的，点上方「✨ 翻看 TA 的手机」可生成 TA 收藏的照片配文。' }));
    }
  }

  return { title: `${activeActor.name}的手机`, hideShellHeader: true, node: body, genre };
}
