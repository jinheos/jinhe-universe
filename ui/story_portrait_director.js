import { readUniversalState, activeFeatures } from '../core/chat_scope.js';
/**
 * 金河宇宙 OS 7.5 · 正文场景标签无框插画 + 侧边 Galgame 双模式导演（纯 DOM，零 innerHTML）
 *
 * 升级要点：
 * 1. 支持正文内轻量场景标签 `[场景立绘:人物名|尺度|场景关键词]`：插件在展示层原地隐藏标签文本，
 *    绝不修改原聊天数据 chat[i].mes；
 * 2. 每楼默认仅在最核心场景标签所在段落原地插入 1 张大气无框轻小说级插画（告别旧版小图+工具条丑卡片），
 *    并在图上支持点击左右半区切图 + 顶部极轻悬浮场景点胶囊一键切换本楼命中过的全部场景/人物；
 * 3. 无标签的历史楼层自动回退为智能核心段落匹配，同样享受无框大图与多场景/多人物切换；
 * 4. 严格通过 v6.1 人物显隐过滤器（countyFilter）与废图黑名单（portrait_blacklist），被拉黑图一键秒切。
 */

import {
  SCENE_PORTRAIT_TAG_RE,
  buildFloorSceneClips,
  scorePortraitCandidates,
} from '../core/scene_portrait_matcher.js';
import {
  PORTRAIT_BLACKLIST_EVENT,
  blockPortrait,
} from '../core/portrait_blacklist.js';
import { countyFilter } from '../core/county_visibility.js';
import { openImageLightbox } from './image_lightbox.js';
import { enhanceImageEl } from './modal_a11y.js';
import { discoverCardPortraits } from '../core/universal_portrait_discoverer.js';

const MODE_STORAGE_KEY = 'jinhe_story_portrait_mode_v2';
const QUICK_SETUP_PREFS_KEY = 'jinhe_os_quick_setup_prefs_v1';
const PHONE_SOCIAL_PREFIX = 'jinhe_phone_os75_state_v1:';
const VALID_MODES = Object.freeze(['inline', 'both', 'galgame', 'off']);
const MODE_LABELS = Object.freeze({
  inline: '立绘:正文无框',
  both: '立绘:正文+侧边',
  galgame: '立绘:仅侧边',
  off: '立绘:关',
});
const TIER_ORDER = Object.freeze(['auto', 'sfw', 'ecchi', 'cosplay', 'nsfw']);
const TIER_SHORT = Object.freeze({
  auto: '自动',
  sfw: '日常',
  ecchi: '擦边',
  cosplay: '战服',
  nsfw: '私密',
});

const INLINE_CARD_CLASS = 'jh-story-portrait-stage';
const INLINE_EXPAND_CLASS = 'jh-story-portrait-expand';
const TAG_HIDDEN_CLASS = 'jh-sp-tag-hidden';
const GALGAME_DOCK_ID = 'jinhe-galgame-portrait-dock';

function el(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'hidden' || k === 'disabled') {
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

export function getStoryPortraitMode() {
  try {
    const saved = globalThis.localStorage?.getItem?.(MODE_STORAGE_KEY);
    if (saved && VALID_MODES.includes(saved)) return saved;
  } catch {}
  return 'inline';
}

export function setStoryPortraitMode(mode) {
  const next = VALID_MODES.includes(mode) ? mode : 'inline';
  try {
    globalThis.localStorage?.setItem?.(MODE_STORAGE_KEY, next);
    if (typeof globalThis.window?.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
      globalThis.window.dispatchEvent(new globalThis.CustomEvent('jinhe:story-portrait-prefs-changed', { detail: { mode: next } }));
    }
  } catch {}
  return next;
}

export function getStoryPortraitModeLabel(mode) {
  return MODE_LABELS[mode] || MODE_LABELS.inline;
}

export function nextStoryPortraitMode(cur) {
  const idx = VALID_MODES.indexOf(cur);
  return VALID_MODES[(idx + 1) % VALID_MODES.length];
}

/**
 * 在 .mes_text 内部只读隐藏 [场景立绘:...] 原始标签文字，并返回各标签锚点元素（不污染 chat 数据）
 */
function hideSceneTagsInMesText(doc, mesText) {
  const anchors = [];
  if (!doc || !mesText || typeof doc.createTreeWalker !== 'function') return anchors;

  // 先把已隐藏过的占位 span 收集出来，避免重复包裹
  const existing = Array.from(mesText.querySelectorAll?.(`.${TAG_HIDDEN_CLASS}`) || []);
  for (const sp of existing) {
    anchors.push({ rawTag: sp.dataset?.rawTag || sp.textContent || '', node: sp });
  }

  const textNodes = [];
  const walker = doc.createTreeWalker(mesText, 4); // NodeFilter.SHOW_TEXT = 4
  let cur;
  while ((cur = walker.nextNode())) {
    const parent = cur.parentNode;
    if (!parent || parent.classList?.contains?.(TAG_HIDDEN_CLASS)) continue;
    if (cur.nodeValue && /\[(?:场景立绘|立绘)\s*[:：]/.test(cur.nodeValue)) {
      textNodes.push(cur);
    }
  }

  for (const tn of textNodes) {
    const src = String(tn.nodeValue || '');
    const re = new RegExp(SCENE_PORTRAIT_TAG_RE.source, 'g');
    let lastIdx = 0;
    let match;
    const frag = doc.createDocumentFragment ? doc.createDocumentFragment() : null;
    if (!frag) continue;
    let found = false;
    while ((match = re.exec(src)) !== null) {
      found = true;
      if (match.index > lastIdx) {
        frag.appendChild(doc.createTextNode(src.slice(lastIdx, match.index)));
      }
      const hiddenSpan = el(doc, 'span', {
        className: TAG_HIDDEN_CLASS,
        hidden: true,
        dataset: { rawTag: match[0] },
        text: match[0],
      });
      frag.appendChild(hiddenSpan);
      anchors.push({ rawTag: match[0], node: hiddenSpan });
      lastIdx = match.index + match[0].length;
    }
    if (found) {
      if (lastIdx < src.length) {
        frag.appendChild(doc.createTextNode(src.slice(lastIdx)));
      }
      tn.parentNode?.replaceChild(frag, tn);
    }
  }
  return anchors;
}

function extractPureStoryText(mesText) {
  if (!mesText) return '';
  let text = '';
  try {
    if (typeof mesText.cloneNode === 'function') {
      const clone = mesText.cloneNode(true);
      clone.querySelectorAll?.(
        `.${INLINE_CARD_CLASS}, .${INLINE_EXPAND_CLASS}, .jh-story-portrait-card, details, script, style, iframe, pre, code, .mes_reasoning_details, [data-jh-folded], [class*="status-bar"], [class*="statusbar"], [id*="status"]`,
      )?.forEach((n) => n.remove());
      text = String(clone.textContent || '');
    } else {
      text = String(mesText.textContent || '');
    }
  } catch {
    text = String(mesText.textContent || '');
  }
  return text
    .replace(/<UpdateVariable[\s\S]*?<\/UpdateVariable>/gi, '')
    .replace(/<status[\s\S]*?<\/status>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
}

/**
 * 找到承载该标签的段落级块节点（p/div/blockquote），用于原地无框插画挂载
 */
function findParagraphAnchor(mesText, anchorNode) {
  if (!mesText || !anchorNode) return null;
  let cur = anchorNode;
  while (cur && cur.parentNode && cur.parentNode !== mesText) {
    cur = cur.parentNode;
  }
  return cur && cur.parentNode === mesText ? cur : null;
}

/**
 * 无显式标签的历史楼层：自动寻找最核心提及该人物或情感/场景词的段落，在该段落后自然插入插画
 */
function findBestFallbackParagraph(mesText, charName) {
  if (!mesText) return null;
  const blocks = Array.from(mesText.children || []).filter((n) => {
    if (!n || n.classList?.contains?.(INLINE_CARD_CLASS) || n.classList?.contains?.(INLINE_EXPAND_CLASS)) return false;
    const tag = String(n.tagName || '').toUpperCase();
    if (['SCRIPT', 'STYLE', 'IFRAME'].includes(tag)) return false;
    return String(n.textContent || '').trim().length >= 8;
  });
  if (blocks.length === 0) return null;
  // 优先选包含角色名且位于中后段的段落，阅读节奏最像轻小说插画
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    if (charName && String(blocks[i].textContent || '').includes(charName)) {
      return blocks[i];
    }
  }
  return blocks[Math.floor(blocks.length / 2)] || blocks[blocks.length - 1];
}

export function createStoryPortraitDirector({
  api = null,
  getSession = () => ({}),
  onToast = () => {},
  getDoc = () => (typeof document !== 'undefined' ? document : null),
} = {}) {
  let mode = getStoryPortraitMode();
  let galgameDockEl = null;
  let galgameCollapsed = false;
  let galgameCharOverride = '';
  let galgameTierOverride = 'auto';
  let galgameCandidateIdx = 0;

  // 每楼局部交互态：clipIdx / tierOverride / idx / collapsed / forceExpanded
  const floorPrefs = new Map();
  let lastChatKey = '';
  let lastHostParent = null;

  const onBlacklistChanged = () => {
    sync(lastHostParent);
  };
  const onPrefsChanged = (ev) => {
    const nextMode = ev?.detail?.mode;
    if (nextMode && VALID_MODES.includes(nextMode)) mode = nextMode;
    sync(lastHostParent);
  };
  try {
    globalThis.window?.addEventListener?.(PORTRAIT_BLACKLIST_EVENT, onBlacklistChanged);
    globalThis.window?.addEventListener?.('jinhe:story-portrait-prefs-changed', onPrefsChanged);
    globalThis.window?.addEventListener?.('jinhe:universal-prefs-changed', onBlacklistChanged);
  } catch {}

  function isCountyCard() {
    const sess = typeof getSession === 'function' ? getSession() : {};
    const cid = String(sess?.cardId || '').toLowerCase();
    return cid === 'jinhe.modern.county' || cid === 'jinhe_nightmarket';
  }

  function readUniversalPortraitBindings() {
    try {
      const ls = globalThis.localStorage;
      if (!ls) return null;
      const sess = typeof getSession === 'function' ? getSession() : {};
      // 严守按卡隔离：有金河官方 cardId 的卡不走第三方通用立绘发现通道
      if (sess?.cardId) return null;
      if (!sess?.instanceId || !sess?.rawChatId) return null;
      const stCtx = globalThis.SillyTavern?.getContext?.() || null;
      const state = readUniversalState(sess, sess.integrity ?? stCtx?.chatMetadata?.integrity, ls);
      if (!activeFeatures(state).includes('portrait')) return null;
      const { prefs: cardPrefs, local } = state;
      const inImmersiveStage = Boolean(getDoc()?.body?.classList?.contains?.('jh-immersive-stage'));
      const featureExplicit = Boolean(
        cardPrefs?.enabled && Array.isArray(cardPrefs.features) && cardPrefs.features.includes('portrait'),
      );
      // 零入侵守则：原生酒馆未开沉浸舞台且未主动开启本卡「立绘」功能时，不静默往原生聊天里塞插画
      if (!featureExplicit && !inImmersiveStage) return null;
      const charObj = Array.isArray(stCtx?.characters) ? stCtx.characters[stCtx.characterId] : null;
      const discovered = discoverCardPortraits({
        cardData: charObj?.data || null,
        cardName: sess.cardName || charObj?.name || '',
        avatar: sess.avatar || charObj?.avatar || '',
        messages: Array.isArray(stCtx?.chat) ? stCtx.chat : [],
        manualImages: local.images || {},
        hiddenUrls: local.hiddenPortraits || [],
        allowAutoDiscover: cardPrefs.autoDiscoverPortrait !== false,
        allowCoverFallback: cardPrefs.allowCoverFallback !== false,
      });
      return discovered.items.length > 0 ? discovered : null;
    } catch {
      return null;
    }
  }

  function resolveUniversalFloorMatch(floorId, floorText, discovered, existingFloorUrls = new Set()) {
    if (!discovered || !Array.isArray(discovered.items) || discovered.items.length === 0) return null;
    const text = String(floorText || '');
    const globalTier = getGlobalContentTier();
    const rawUsable = discovered.items.filter((it) => !existingFloorUrls.has(it.url));
    const usable = globalTier === 'sfw'
      ? rawUsable.filter((it) => !it.isNsfwVariant || it.source === 'manual')
      : rawUsable;
    if (usable.length === 0) return null;

    // 按角色名分组，优先命中本楼正文中实际提到的人物名或别名
    const groups = new Map();
    for (const it of usable) {
      const grpName = it.name || '主角';
      if (!groups.has(grpName)) groups.set(grpName, { name: grpName, isCoverOnly: true, items: [], aliases: new Set() });
      const g = groups.get(grpName);
      g.items.push(it);
      if (!it.isCover) g.isCoverOnly = false;
      g.aliases.add(grpName);
      for (const al of it.aliases || []) g.aliases.add(al);
    }

    const matchedGroups = [];
    for (const g of groups.values()) {
      if (g.items.every((it) => it.key === 'card' && it.isCover)) continue;
      let hit = false;
      for (const nm of g.aliases) {
        if (nm && nm.length >= 2 && text.includes(nm)) {
          hit = true;
          break;
        }
      }
      if (hit) matchedGroups.push(g);
    }

    const fallbackGroups = matchedGroups.length > 0
      ? matchedGroups
      : Array.from(groups.values()).slice(0, 4);
    if (fallbackGroups.length === 0) return null;

    const textSig = text.replace(/\s+/g, ' ').slice(0, 80);
    const savedPref = floorPrefs.get(floorId);
    const pref = savedPref && savedPref.textSig === textSig
      ? savedPref
      : { textSig, clipIdx: 0, tierOverride: 'auto', idx: 0, collapsed: false, forceExpanded: false };
    if (savedPref && savedPref.textSig !== textSig) floorPrefs.set(floorId, pref);

    const clips = fallbackGroups.map((g, i) => ({
      clipId: `u8_${i}`,
      fromTag: false,
      rawTag: '',
      offset: -1,
      character: g.name,
      detectedTier: 'sfw',
      detectedVenues: [],
      detectedActions: [],
      sceneHint: g.items[0]?.sourceLabel || '卡内立绘',
      priority: 10 - i,
    }));
    const safeClipIdx = ((Number.isInteger(pref.clipIdx) ? pref.clipIdx : 0) % clips.length + clips.length) % clips.length;
    const activeGroup = fallbackGroups[safeClipIdx];
    const strictSfw = pref.tierOverride === 'sfw' || (pref.tierOverride === 'auto' && globalTier === 'sfw');
    const filteredGroupItems = strictSfw
      ? activeGroup.items.filter((it) => !it.isNsfwVariant || it.source === 'manual')
      : activeGroup.items;
    if (filteredGroupItems.length === 0) return null;
    const candidates = filteredGroupItems.map((it, idx) => ({
      item: { id: it.id, url: it.url, title: `${it.name} · ${it.sourceLabel}` },
      source: it.source || 'auto',
      score: it.priority - idx,
      reason: it.sourceLabel || '卡内立绘',
      tier: it.isNsfwVariant ? 'nsfw' : 'sfw',
    }));
    const safeIdx = ((Number.isInteger(pref.idx) ? pref.idx : 0) % candidates.length + candidates.length) % candidates.length;
    return {
      isUniversal: true,
      built: { hasExplicitTags: false, clips, primaryIndex: 0 },
      signals: {
        characters: fallbackGroups.map((g) => g.name),
        primaryChar: fallbackGroups[0].name,
        detectedTier: 'sfw',
        detectedVenues: [],
        detectedActions: [],
      },
      clips,
      safeClipIdx,
      activeClip: clips[safeClipIdx],
      pref,
      chosenChar: activeGroup.name,
      candidates,
      picked: candidates[safeIdx],
      safeIdx,
    };
  }

  function getVisibilityFilter() {
    try {
      if (typeof api?.countyControl?.getPresetFilter === 'function') {
        return api.countyControl.getPresetFilter();
      }
      const hidden = api?.countyControl?.getPresetVisibility?.()?.hidden;
      if (Array.isArray(hidden) && hidden.length > 0) return countyFilter(hidden);
    } catch {}
    return countyFilter([]);
  }

  function getMvuSceneAndGirls() {
    try {
      const snap = api?.countyControl?.getMvuSnapshot?.()?.data;
      if (snap && snap.available) {
        return {
          locationName: snap.locationName || '',
          spaceLevel: snap.spaceLevel || '',
          contentMode: snap.contentMode || '',
          activeGirls: Array.isArray(snap.activeGirls) ? snap.activeGirls : [],
        };
      }
    } catch {}
    return { locationName: '', spaceLevel: '', contentMode: '', activeGirls: [] };
  }

  function getGlobalContentTier() {
    try {
      const ls = globalThis.localStorage;
      if (!ls) return 'auto';
      const sess = typeof getSession === 'function' ? getSession() : {};
      const scopeCandidates = [
        `${sess?.cardId || 'jinhe.modern.county'}::${sess?.chatKey || 'default'}::${sess?.branchKey || 'main'}`,
        `${sess?.cardId || 'jinhe.modern.county'}::${sess?.chatKey || 'default'}`,
        'default',
      ];
      for (const sk of scopeCandidates) {
        const raw = ls.getItem?.(PHONE_SOCIAL_PREFIX + sk);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const p = parsed?.prefs;
        if (p && typeof p === 'object') {
          if (p.ecchiFeed === false || p.imageGenTier === 'sfw') return 'sfw';
          if (['ecchi', 'cosplay', 'nsfw'].includes(String(p.imageGenTier || '').toLowerCase())) {
            return String(p.imageGenTier).toLowerCase();
          }
        }
      }
      const qRaw = ls.getItem?.(QUICK_SETUP_PREFS_KEY);
      if (qRaw) {
        const q = JSON.parse(qRaw);
        const ct = String(q?.contentTier || '').toLowerCase();
        if (['sfw', 'ecchi', 'cosplay', 'nsfw'].includes(ct)) return ct;
      }
    } catch {}
    return 'auto';
  }

  function queryPackItemsForChar(charName, { allowNsfw = true } = {}) {
    try {
      const res = api?.media?.queryPack?.({
        cardId: 'jinhe.modern.county',
        character: charName,
        allowNsfw,
        limit: 400,
      });
      if (res?.ok && Array.isArray(res.data) && res.data.length > 0) {
        return res.data;
      }
    } catch {}
    return [];
  }

  function resolveFloorMatch(floorId, floorText, recentUrls = []) {
    const mvu = getMvuSceneAndGirls();
    const visFilter = getVisibilityFilter();
    const built = buildFloorSceneClips({
      floorText,
      locationName: mvu.locationName,
      spaceLevel: mvu.spaceLevel,
      contentMode: mvu.contentMode,
      activeGirls: mvu.activeGirls,
      visibilityFilter: visFilter,
    });
    if (!built.clips.length) return null;

    const textSig = String(floorText || '').replace(/\s+/g, ' ').slice(0, 80);
    const savedPref = floorPrefs.get(floorId);
    const pref = savedPref && savedPref.textSig === textSig
      ? savedPref
      : {
          textSig,
          clipIdx: built.primaryIndex,
          tierOverride: 'auto',
          idx: 0,
          collapsed: false,
          forceExpanded: false,
        };
    if (savedPref && savedPref.textSig !== textSig) {
      floorPrefs.set(floorId, pref);
    }
    const safeClipIdx = ((Number.isInteger(pref.clipIdx) ? pref.clipIdx : built.primaryIndex) % built.clips.length + built.clips.length) % built.clips.length;
    const activeClip = built.clips[safeClipIdx];

    const globalTier = getGlobalContentTier();
    const effectiveOverride = pref.tierOverride || 'auto';
    const allowNsfw = !(effectiveOverride === 'sfw' || (effectiveOverride === 'auto' && globalTier === 'sfw'));
    const packItems = queryPackItemsForChar(activeClip.character, { allowNsfw });
    const candidates = scorePortraitCandidates({
      items: packItems,
      characterName: activeClip.character,
      detectedTier: activeClip.detectedTier,
      tierOverride: effectiveOverride,
      defaultTier: globalTier,
      detectedVenues: activeClip.detectedVenues,
      detectedActions: activeClip.detectedActions,
      recentUrls,
      limit: 24,
    });
    if (candidates.length === 0) return null;

    const safeIdx = ((pref.idx || 0) % candidates.length + candidates.length) % candidates.length;
    return {
      built,
      signals: built.baseSignals,
      clips: built.clips,
      safeClipIdx,
      activeClip,
      pref,
      chosenChar: activeClip.character,
      candidates,
      picked: candidates[safeIdx],
      safeIdx,
    };
  }

  function removeInlineNodes(doc) {
    if (!doc) return;
    doc.querySelectorAll?.(`.${INLINE_CARD_CLASS}, .${INLINE_EXPAND_CLASS}, .jh-story-portrait-card`)?.forEach((n) => n.remove());
  }

  function removeGalgameDock() {
    if (galgameDockEl) {
      try { galgameDockEl.remove(); } catch {}
      galgameDockEl = null;
    }
  }

  function renderInlineStageForFloor(doc, floorNode, floorId, match, anchors, onRerender) {
    floorNode.querySelectorAll?.(`.${INLINE_CARD_CLASS}, .${INLINE_EXPAND_CLASS}, .jh-story-portrait-card`)?.forEach((n) => n.remove());

    const { clips, safeClipIdx, activeClip, pref, chosenChar, candidates, picked } = match;
    const mesText = floorNode.querySelector?.('.mes_text');

    // 找到挂载点：优先原地挂在当前核心场景标签所在段落之后；无标签则挂在正文最核心提及段落之后
    let paragraphAnchor = null;
    if (mesText) {
      if (activeClip.fromTag && activeClip.rawTag && anchors.length > 0) {
        const hitAnchor = anchors.find((a) => a.rawTag === activeClip.rawTag) || anchors[anchors.length - 1];
        paragraphAnchor = findParagraphAnchor(mesText, hitAnchor?.node);
      }
      if (!paragraphAnchor) {
        paragraphAnchor = findBestFallbackParagraph(mesText, chosenChar);
      }
    }

    const mountTarget = (node) => {
      if (paragraphAnchor && paragraphAnchor.parentNode) {
        paragraphAnchor.parentNode.insertBefore(node, paragraphAnchor.nextSibling);
      } else if (mesText && mesText.parentNode) {
        mesText.parentNode.insertBefore(node, mesText.nextSibling);
      } else {
        floorNode.appendChild(node);
      }
    };

    const sceneLabel = activeClip.sceneHint || picked.reason || TIER_SHORT[picked.tier] || '此刻场景';

    if (pref.collapsed) {
      const expandBtn = el(doc, 'button', {
        type: 'button',
        className: INLINE_EXPAND_CLASS,
        text: `展开此刻插画 · ${chosenChar}（${sceneLabel}）`,
        onClick: () => {
          floorPrefs.set(floorId, { ...pref, collapsed: false, forceExpanded: true });
          onRerender();
        },
      });
      mountTarget(expandBtn);
      return;
    }

    const img = el(doc, 'img', {
      className: 'jh-sp-stage-img',
      src: picked.item.url,
      alt: `${chosenChar} · ${sceneLabel}`,
      loading: 'lazy',
      decoding: 'async',
    });
    enhanceImageEl(img, { fallbackText: `${chosenChar}场景立绘加载中` });

    const stepPrev = (e) => {
      e?.stopPropagation?.();
      if (clips.length > 1 && e?.shiftKey) {
        floorPrefs.set(floorId, { ...pref, clipIdx: safeClipIdx - 1, idx: 0, forceExpanded: true });
      } else {
        floorPrefs.set(floorId, { ...pref, idx: (pref.idx || 0) - 1, forceExpanded: true });
      }
      onRerender();
    };
    const stepNext = (e) => {
      e?.stopPropagation?.();
      if (clips.length > 1 && e?.shiftKey) {
        floorPrefs.set(floorId, { ...pref, clipIdx: safeClipIdx + 1, idx: 0, forceExpanded: true });
      } else {
        floorPrefs.set(floorId, { ...pref, idx: (pref.idx || 0) + 1, forceExpanded: true });
      }
      onRerender();
    };

    // 顶部图外单行横滑多场景/人物切换胶囊（仅本楼命中 >=2 场景/人物时出现，绝不遮挡人物面部）
    const uniqueScenes = new Set(clips.map((c) => String(c.sceneHint || '').trim()).filter(Boolean));
    const sameSceneAll = uniqueScenes.size <= 1;
    const sceneTabs = clips.length > 1
      ? el(doc, 'div', { className: 'jh-sp-stage-tabs', role: 'tablist', 'aria-label': '切换本楼场景与人物' }, clips.map((cl, i) => {
          const shortLbl = sameSceneAll
            ? cl.character
            : cl.sceneHint && cl.sceneHint !== cl.character
              ? `${cl.character} · ${cl.sceneHint.slice(0, 6)}`
              : `${cl.character} · ${TIER_SHORT[cl.detectedTier] || '场景'}`;
          return el(doc, 'button', {
            type: 'button',
            className: `jh-sp-stage-tab${i === safeClipIdx ? ' is-active' : ''}`,
            text: shortLbl,
            onClick: (e) => {
              e.stopPropagation();
              floorPrefs.set(floorId, { ...pref, clipIdx: i, idx: 0, tierOverride: 'auto', forceExpanded: true });
              onRerender();
            },
          });
        }))
      : null;

    const curTier = pref.tierOverride || 'auto';
    const stageCard = el(doc, 'figure', {
      className: INLINE_CARD_CLASS,
      dataset: {
        floorId: String(floorId),
        character: chosenChar,
        tier: picked.tier,
        fromTag: activeClip.fromTag ? '1' : '0',
      },
    }, [
      el(doc, 'div', { className: 'jh-sp-stage-frame' }, [
        sceneTabs,
        el(doc, 'div', { className: 'jh-sp-stage-media' }, [
          img,
          // 左右隐形轻触切图区（仅作用于纯净画面区，不盖顶部名字栏与底部操作栏）
          el(doc, 'button', {
            type: 'button',
            className: 'jh-sp-nav-zone is-prev',
            title: '上一张同场景立绘',
            'aria-label': '上一张同场景立绘',
            onClick: stepPrev,
          }, [el(doc, 'span', { className: 'jh-sp-nav-arrow', text: '‹' })]),
          el(doc, 'button', {
            type: 'button',
            className: 'jh-sp-nav-zone is-next',
            title: '下一张同场景立绘',
            'aria-label': '下一张同场景立绘',
            onClick: stepNext,
          }, [el(doc, 'span', { className: 'jh-sp-nav-arrow', text: '›' })]),
          // 中心轻点放大看全图
          el(doc, 'button', {
            type: 'button',
            className: 'jh-sp-zoom-hit',
            title: '点击查看大图',
            'aria-label': '查看大图',
            onClick: () => openImageLightbox(picked.item.url, `${chosenChar} · ${sceneLabel}`),
          }),
        ]),
        // 底部图外紧凑信息与操作栏（绝不盖住画面下半部分）
        el(doc, 'figcaption', { className: 'jh-sp-stage-bar' }, [
          el(doc, 'div', { className: 'jh-sp-stage-caption' }, [
            el(doc, 'strong', { text: chosenChar }),
            el(doc, 'span', { className: `jh-sp-dot-tier is-${picked.tier}`, text: TIER_SHORT[picked.tier] || '场景' }),
            el(doc, 'span', { className: 'jh-sp-stage-scene', text: `${sceneLabel} (${match.safeIdx + 1}/${candidates.length})` }),
          ]),
          el(doc, 'div', { className: 'jh-sp-stage-ops' }, [
            match.isUniversal
              ? null
              : el(doc, 'button', {
                  type: 'button',
                  className: 'jh-sp-op-pill',
                  text: `尺度:${TIER_SHORT[curTier] || '自动'}`,
                  title: '切换尺度：自动 → 日常 → 擦边 → 战服 → 私密',
                  onClick: (e) => {
                    e.stopPropagation();
                    const nextT = TIER_ORDER[(TIER_ORDER.indexOf(curTier) + 1) % TIER_ORDER.length];
                    floorPrefs.set(floorId, { ...pref, tierOverride: nextT, idx: 0, forceExpanded: true });
                    onRerender();
                  },
                }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-sp-op-pill',
              text: '大图',
              onClick: (e) => {
                e.stopPropagation();
                openImageLightbox(picked.item.url, `${chosenChar} · ${sceneLabel}`);
              },
            }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-sp-op-pill',
              text: '收起',
              onClick: (e) => {
                e.stopPropagation();
                floorPrefs.set(floorId, { ...pref, collapsed: true });
                onRerender();
              },
            }),
            match.isUniversal
              ? null
              : el(doc, 'button', {
                  type: 'button',
                  className: 'jh-sp-op-pill is-danger is-del',
                  text: '×',
                  'aria-label': '标废图并删除',
                  title: '标废图：永久拉黑这张废图并自动切下一张',
                  onClick: (e) => {
                    e.stopPropagation();
                    const res = blockPortrait({
                      url: picked.item.url,
                      file: picked.item.file || '',
                      id: picked.item.id || '',
                      character: chosenChar,
                      title: picked.item.title || sceneLabel,
                      tier: picked.tier || '',
                    });
                    floorPrefs.set(floorId, { ...pref, idx: 0, forceExpanded: true });
                    onToast(`已永久拉黑该废图并切下一张（废图箱共 ${res.count} 张）`, 'info');
                    onRerender();
                  },
                }),
          ]),
        ]),
      ]),
    ]);

    mountTarget(stageCard);
  }

  function renderGalgameDock(doc, hostParent, latestMatch) {
    if (!doc || !latestMatch || (mode !== 'galgame' && mode !== 'both')) {
      removeGalgameDock();
      return;
    }

    const { signals, activeClip } = latestMatch;
    const chosenChar = galgameCharOverride && signals.characters.includes(galgameCharOverride)
      ? galgameCharOverride
      : (activeClip?.character || signals.primaryChar);
    let candidates = [];
    if (latestMatch.isUniversal) {
      candidates = Array.isArray(latestMatch.candidates) ? latestMatch.candidates : [];
    } else {
      const globalTier = getGlobalContentTier();
      const allowNsfw = !(galgameTierOverride === 'sfw' || (galgameTierOverride === 'auto' && globalTier === 'sfw'));
      const packItems = queryPackItemsForChar(chosenChar, { allowNsfw });
      candidates = scorePortraitCandidates({
        items: packItems,
        characterName: chosenChar,
        detectedTier: activeClip?.detectedTier || signals.detectedTier,
        tierOverride: galgameTierOverride,
        defaultTier: globalTier,
        detectedVenues: activeClip?.detectedVenues || signals.detectedVenues,
        detectedActions: activeClip?.detectedActions || signals.detectedActions,
        limit: 24,
      });
    }
    if (candidates.length === 0) {
      removeGalgameDock();
      return;
    }
    const safeIdx = ((galgameCandidateIdx % candidates.length) + candidates.length) % candidates.length;
    const picked = candidates[safeIdx];

    if (!galgameDockEl) {
      galgameDockEl = el(doc, 'aside', {
        id: GALGAME_DOCK_ID,
        className: 'jh-galgame-dock',
        'aria-label': '舞台侧边随剧情立绘',
      });
      (hostParent || doc.body)?.appendChild(galgameDockEl);
    }
    galgameDockEl.textContent = '';
    galgameDockEl.classList.toggle('is-collapsed', galgameCollapsed);
    galgameDockEl.dataset.character = chosenChar;
    galgameDockEl.dataset.tier = picked.tier;

    if (galgameCollapsed) {
      galgameDockEl.appendChild(
        el(doc, 'button', {
          type: 'button',
          className: 'jh-galgame-reopen',
          text: chosenChar,
          title: '展开侧边立绘',
          onClick: () => { galgameCollapsed = false; sync(hostParent); },
        }),
      );
      return;
    }

    const img = el(doc, 'img', {
      className: 'jh-galgame-img',
      src: picked.item.url,
      alt: `${chosenChar} · ${picked.reason}`,
      onClick: () => openImageLightbox(picked.item.url, `${chosenChar} · ${picked.item.title || picked.reason}`),
    });
    enhanceImageEl(img, { fallbackText: `${chosenChar}立绘待上传R2后显示` });

    const charTabs = signals.characters.length > 1
      ? el(doc, 'div', { className: 'jh-galgame-chars' }, signals.characters.slice(0, 4).map((nm) =>
          el(doc, 'button', {
            type: 'button',
            className: `jh-sp-char-pill${nm === chosenChar ? ' is-active' : ''}`,
            text: nm,
            onClick: () => { galgameCharOverride = nm; galgameCandidateIdx = 0; sync(hostParent); },
          }),
        ))
      : null;

    galgameDockEl.appendChild(
      el(doc, 'div', { className: 'jh-galgame-frame' }, [
        img,
        el(doc, 'div', { className: 'jh-galgame-top' }, [
          el(doc, 'span', { className: `jh-sp-tier-badge is-${picked.tier}`, text: `${chosenChar} · ${TIER_SHORT[picked.tier] || '场景'}` }),
          el(doc, 'button', {
            type: 'button',
            className: 'jh-galgame-mini-btn',
            text: '—',
            title: '收起到侧边角标',
            onClick: () => { galgameCollapsed = true; sync(hostParent); },
          }),
        ]),
        el(doc, 'div', { className: 'jh-galgame-foot' }, [
          el(doc, 'div', { className: 'jh-galgame-scene-lbl', text: picked.reason }),
          charTabs,
          el(doc, 'div', { className: 'jh-galgame-ops' }, [
            el(doc, 'button', {
              type: 'button',
              className: 'jh-galgame-mini-btn',
              text: '换图',
              onClick: () => { galgameCandidateIdx += 1; sync(hostParent); },
            }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-galgame-mini-btn',
              text: TIER_SHORT[galgameTierOverride] || '自动',
              onClick: () => {
                galgameTierOverride = TIER_ORDER[(TIER_ORDER.indexOf(galgameTierOverride) + 1) % TIER_ORDER.length];
                galgameCandidateIdx = 0;
                sync(hostParent);
              },
            }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-galgame-mini-btn',
              text: '大图',
              title: '放大欣赏',
              onClick: () => openImageLightbox(picked.item.url, `${chosenChar} · ${picked.item.title || picked.reason}`),
            }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-galgame-mini-btn is-danger',
              text: '×',
              'aria-label': '标废图并删除',
              title: '标废图：永久拉黑这张废图并立刻切换下一张',
              onClick: () => {
                const res = blockPortrait({
                  url: picked.item.url,
                  file: picked.item.file || '',
                  id: picked.item.id || '',
                  character: chosenChar,
                  title: picked.item.title || picked.reason || '',
                  tier: picked.tier || '',
                });
                galgameCandidateIdx = 0;
                onToast(`已永久拉黑该废图并切下一张（废图箱共 ${res.count} 张）`, 'info');
                sync(hostParent);
              },
            }),
          ]),
        ]),
      ]),
    );
  }

  function sync(hostParent = null) {
    if (hostParent) lastHostParent = hostParent;
    const doc = getDoc();
    if (!doc) return;

    const sess = typeof getSession === 'function' ? getSession() : {};
    const curChatKey = `${sess?.cardId || ''}::${sess?.chatKey || ''}`;
    if (curChatKey !== lastChatKey) {
      lastChatKey = curChatKey;
      floorPrefs.clear();
      galgameCharOverride = '';
      galgameCandidateIdx = 0;
    }

    const countyMode = isCountyCard();
    const universalBindings = countyMode ? null : readUniversalPortraitBindings();
    const enabled = mode !== 'off' && (countyMode || Boolean(universalBindings));
    try {
      // 严守按卡隔离：仅县城卡才同步县城专属的场景立绘提示词，绝不向第三方卡注入县城提示词
      api?.countyControl?.syncScenePortraitPrompt?.({ enabled: mode !== 'off' && countyMode });
    } catch {}

    if (!enabled) {
      removeInlineNodes(doc);
      removeGalgameDock();
      return;
    }

    const chatEl = doc.getElementById?.('chat');
    if (!chatEl) {
      removeGalgameDock();
      return;
    }

    const allMes = Array.from(chatEl.querySelectorAll?.('.mes') || []).filter((n) => {
      if (n.getAttribute('is_user') === 'true' || n.getAttribute('is_system') === 'true') return false;
      const mid = Number(n.getAttribute('mesid'));
      return Number.isInteger(mid) && mid >= 0;
    });

    if (allMes.length === 0) {
      removeInlineNodes(doc);
      removeGalgameDock();
      return;
    }

    const wantInline = mode === 'inline' || mode === 'both';
    if (!wantInline) removeInlineNodes(doc);

    const recentUrls = [];
    let latestMatch = null;
    const autoOpenCutoff = Math.max(0, allMes.length - 3);

    for (let i = 0; i < allMes.length; i += 1) {
      const floorNode = allMes[i];
      const floorId = Number(floorNode.getAttribute('mesid'));
      const mesText = floorNode.querySelector?.('.mes_text');
      const rawText = extractPureStoryText(mesText);
      const anchors = wantInline && countyMode ? hideSceneTagsInMesText(doc, mesText) : [];
      const existingFloorUrls = new Set();
      let hasCardNativeIllust = false;
      if (!countyMode && mesText) {
        for (const imgEl of Array.from(mesText.querySelectorAll?.('img') || [])) {
          if (imgEl.closest?.(`.${INLINE_CARD_CLASS}`)) continue;
          const srcAttr = String(imgEl.getAttribute?.('src') || imgEl.src || '').trim();
          if (srcAttr) existingFloorUrls.add(srcAttr);
          const nw = Number(imgEl.naturalWidth || 0);
          const nh = Number(imgEl.naturalHeight || 0);
          const rw = Number(imgEl.clientWidth || imgEl.width || 0);
          const rh = Number(imgEl.clientHeight || imgEl.height || 0);
          const isTiny = (nw > 0 && nw < 72 && nh > 0 && nh < 72) || (nw === 0 && rw > 0 && rw < 72 && rh > 0 && rh < 72);
          const looksIcon = /(?:^|\/|_|-)(?:icon|emoji|sticker|badge|favicon|btn|button)(?:\.|\/|_|-|$)/i.test(srcAttr);
          if (srcAttr && !isTiny && !looksIcon) hasCardNativeIllust = true;
        }
      }
      const match = countyMode
        ? resolveFloorMatch(floorId, rawText, recentUrls.slice(-5))
        : resolveUniversalFloorMatch(floorId, rawText, universalBindings, existingFloorUrls);
      if (!match) continue;

      if (i === allMes.length - 1) latestMatch = match;
      recentUrls.push(match.picked.item.url);

      // 第三方卡原楼层自带插图时，不重复再塞第二张正文插画（仅玩家手动覆盖时才强插），侧边立绘仍可正常联动
      const skipInlineForNativeIllust = !countyMode && hasCardNativeIllust && match.picked?.source !== 'manual';
      if (skipInlineForNativeIllust) {
        floorNode.querySelectorAll?.(`.${INLINE_CARD_CLASS}, .${INLINE_EXPAND_CLASS}`)?.forEach((n) => n.remove());
      } else if (wantInline) {
        const isRecent = i >= autoOpenCutoff;
        const pref = match.pref;
        if (!isRecent && !pref.forceExpanded) {
          renderInlineStageForFloor(doc, floorNode, floorId, { ...match, pref: { ...pref, collapsed: true } }, anchors, () => sync(hostParent));
        } else {
          renderInlineStageForFloor(doc, floorNode, floorId, match, anchors, () => sync(hostParent));
        }
      }
    }

    renderGalgameDock(doc, hostParent, latestMatch);
  }

  function cycleMode(hostParent = null) {
    mode = setStoryPortraitMode(nextStoryPortraitMode(mode));
    sync(hostParent);
    onToast(`正文场景立绘已切换：${getStoryPortraitModeLabel(mode)}`, 'info');
    return mode;
  }

  function hide() {
    api?.countyControl?.syncScenePortraitPrompt?.({ enabled: false });
    const doc = getDoc();
    removeInlineNodes(doc);
    removeGalgameDock();
  }

  function destroy() {
    try {
      globalThis.window?.removeEventListener?.(PORTRAIT_BLACKLIST_EVENT, onBlacklistChanged);
      globalThis.window?.removeEventListener?.('jinhe:story-portrait-prefs-changed', onPrefsChanged);
      globalThis.window?.removeEventListener?.('jinhe:universal-prefs-changed', onBlacklistChanged);
    } catch {}
    hide();
    floorPrefs.clear();
  }

  return {
    getMode: () => mode,
    getModeLabel: () => getStoryPortraitModeLabel(mode),
    setMode: (nextMode, hostParent = null) => {
      mode = setStoryPortraitMode(nextMode);
      sync(hostParent);
      return mode;
    },
    cycleMode,
    sync,
    hide,
    destroy,
  };
}
