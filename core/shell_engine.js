/**
 * 金河宇宙 OS 6.0 · 沉浸模式壳层与游戏大厅状态机（纯逻辑，零 DOM 依赖）
 *
 * 职责：
 * 1. 管理伴侣模式（companion）与沉浸模式（immersive）双向切换及偏好持久化；
 * 2. 管理沉浸视图（lobby / stage）、阅读排版（novel / chat）、桌面侧栏与移动端 5 Tab；
 * 3. 聚合游戏大厅数据（最近游玩英雄卡、金河系列世界库、已安装第三方角色卡）；
 * 4. 驱动沉浸对话底部 0 额外模型消耗的快捷行动胶囊（复用 memo_goals_engine 本地兜底）。
 */

import { CARD_REGISTRY, detectCardId } from './registry.js';
import { buildLocalActionIdeas } from './memo_goals_engine.js';
import { resolveCountySceneBackdrop } from './county_scene_pool.js';
import { isBuiltinCard, getCardProfile, resolveAncientBackdropUrl } from './card_profiles.js';
import { resolvePluginAssetUrl } from './v3_contracts.js';
import { formatLastPlayedTime, stripJsonlExt } from './launcher.js';

export const SHELL_PREFS_KEY = 'jinhe-os-shell-prefs-v1';

export const SHELL_MODES = Object.freeze(['companion', 'immersive']);
export const SHELL_VIEWS = Object.freeze(['lobby', 'stage']);
export const READING_MODES = Object.freeze(['novel', 'chat']);
export const OS7_THEMES = Object.freeze({
  county_rain: Object.freeze({ id: 'county_rain', name: '县城雨夜', bg: '#142024', ink: '#F1F1E8', accent: '#86D9B5', mode: 'dark', legacyAlias: 'modern', deviceHint: '九号随身机' }),
  campus_day: Object.freeze({ id: 'campus_day', name: '大学晴昼', bg: '#F5F8FB', ink: '#193045', accent: '#315D93', mode: 'light', legacyAlias: 'modern', deviceHint: '校园智机' }),
  club_gold: Object.freeze({ id: 'club_gold', name: '俱乐部暗金', bg: '#201A20', ink: '#F5EADF', accent: '#E7BD83', mode: 'dark', legacyAlias: 'flirtatious', deviceHint: '私人定制机' }),
  family_paper: Object.freeze({ id: 'family_paper', name: '家族素笺', bg: '#F4EBDD', ink: '#30291F', accent: '#814532', mode: 'light', legacyAlias: 'ancient', deviceHint: '家书锦匣' }),
  dynasty_jade: Object.freeze({ id: 'dynasty_jade', name: '皇朝玄玉', bg: '#191E21', ink: '#F0E4CD', accent: '#E5BF76', mode: 'dark', legacyAlias: 'ancient', deviceHint: '天机玉牒' }),
  wasteland_sw: Object.freeze({ id: 'wasteland_sw', name: '废土短波', bg: '#15201D', ink: '#DFE9D9', accent: '#F4BE70', mode: 'dark', legacyAlias: 'wasteland', deviceHint: '93.7 终端' }),
});
export const OS7_THEME_IDS = Object.freeze(Object.keys(OS7_THEMES));
export const SHELL_SKINS = Object.freeze(['auto', 'ancient', 'flirtatious', 'modern', 'wasteland', ...OS7_THEME_IDS]);
export const READING_FONT_FAMILIES = Object.freeze(['system', 'serif', 'sans']);
export const REDUCED_MOTION_MODES = Object.freeze(['system', 'on', 'off']);
export const PHONE_MODES = Object.freeze(['auto', 'jinhe_os', 'card_native']);
export const SIDE_PANES = Object.freeze(['none', 'actors', 'atlas', 'journal', 'wind', 'more']);
export const MOBILE_TABS = Object.freeze(['story', 'actors', 'atlas', 'phone', 'more']);

export const CARD_INTRO_MAP = Object.freeze({
  'jinhe.ancient.family': '明清江南商帮家族经营，开枝散叶、刻碑传世，奠定金河百年基业。',
  'jinhe.modern.county': '千禧年后小县城烟火群像，夜市烧烤、九号随身机与熟人社会日常。',
  'jinhe.modern.campus': '金河大学青春群像，校园日常、社团风云与暗涌的秘密线索。',
  'jinhe.modern.carnation': '都市夜色里的私密会所与名利场，微醺拉扯与多线人际博弈。',
  'jinhe.wasteland.torch': '后启示录锈镇第 99 任镇长，守望 93.7 FM 电台与最后一点火种。',
  'jinhe.history.dynasty': '金河皇朝正史新卷，朝堂权谋与地方世家交织的家国兴衰（企划筹备中）。',
  'jinhe.wuxia.jianghu': '快意恩仇与门派暗流，金河古水畔的江湖侠影与旧案（企划筹备中）。',
  'jinhe.xianxia.cultivation': '金河古水之下灵脉潜流，宗门大比、洞天秘境与因果问道（企划筹备中）。',
  'jinhe.maritime.voyage': '九号船以东的远洋大航海，商团信风、海岛秘境与港口风云（企划筹备中）。',
  'jinhe.shelter.underground': '灾变深处的地下避难所群像，资源配给、秩序重构与微光求生（企划筹备中）。',
  'jinhe.occult.cult': '现代都市表象下的怪谈秘仪与隐秘结社，理性与诡谲的边缘试探（企划筹备中）。',
  'jinhe.meta.realm': '万界源档汇流之所，横跨古今与平行世界线的终极金河界（企划筹备中）。',
});

export const CARD_WATERMARK_MAP = Object.freeze({
  'jinhe.ancient.family': '宗祠',
  'jinhe.modern.county': '夜市',
  'jinhe.modern.campus': '青衿',
  'jinhe.modern.carnation': '暗香',
  'jinhe.wasteland.torch': '余烬',
  'jinhe.history.dynasty': '皇朝',
  'jinhe.wuxia.jianghu': '江湖',
  'jinhe.xianxia.cultivation': '问道',
  'jinhe.maritime.voyage': '沧溟',
  'jinhe.shelter.underground': '避难',
  'jinhe.occult.cult': '秘仪',
  'jinhe.meta.realm': '万界',
});

export function defaultReadingPrefs() {
  return {
    fontSizePx: 18,
    lineHeight: 1.8,
    measureCh: 38,
    fontFamily: 'system',
    zoomScale: 1.0,
    reducedMotion: 'system',
    lowPowerMode: false,
  };
}

export function normalizeReadingPrefs(raw) {
  const base = defaultReadingPrefs();
  if (!raw || typeof raw !== 'object') return base;
  const clampNum = (v, min, max, fallback, digits = 0) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    const clamped = Math.min(max, Math.max(min, n));
    return digits > 0 ? Number(clamped.toFixed(digits)) : Math.round(clamped);
  };
  return {
    fontSizePx: clampNum(raw.fontSizePx, 14, 28, base.fontSizePx, 0),
    lineHeight: clampNum(raw.lineHeight, 1.4, 2.2, base.lineHeight, 2),
    measureCh: clampNum(raw.measureCh, 26, 52, base.measureCh, 0),
    fontFamily: READING_FONT_FAMILIES.includes(raw.fontFamily) ? raw.fontFamily : base.fontFamily,
    zoomScale: clampNum(raw.zoomScale, 1.0, 2.0, base.zoomScale, 2),
    reducedMotion: REDUCED_MOTION_MODES.includes(raw.reducedMotion) ? raw.reducedMotion : base.reducedMotion,
    lowPowerMode: Boolean(raw.lowPowerMode),
  };
}

export function defaultShellPrefs() {
  return {
    mode: 'companion',
    readingMode: 'novel',
    lastView: 'lobby',
    sidePane: 'none',
    skin: 'auto',
    readingPrefs: defaultReadingPrefs(),
    showActionIdeas: false,
    capsulesCollapsed: true,
    globalHudTakeover: true,
    phoneMode: 'auto',
    lastCardId: '',
    lastSnapshots: {},
  };
}

function sanitizeCardSnapshot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const str = (v, max = 48) => String(v || '').trim().slice(0, max);
  const dayRaw = Number(raw.dayCount);
  return {
    dateText: str(raw.dateText, 40),
    timeText: str(raw.timeText, 24),
    weather: str(raw.weather, 24),
    placeName: str(raw.placeName, 40),
    dayCount: Number.isFinite(dayRaw) && dayRaw > 0 ? Math.trunc(dayRaw) : null,
    floorCount: Number.isFinite(Number(raw.floorCount)) ? Math.max(0, Math.trunc(Number(raw.floorCount))) : null,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
  };
}

export function normalizeShellPrefs(raw) {
  const base = defaultShellPrefs();
  if (!raw || typeof raw !== 'object') return base;
  const lastSnapshots = {};
  if (raw.lastSnapshots && typeof raw.lastSnapshots === 'object') {
    for (const [cid, val] of Object.entries(raw.lastSnapshots).slice(0, 24)) {
      const cleanCid = String(cid || '').trim().slice(0, 64);
      const snap = sanitizeCardSnapshot(val);
      if (cleanCid && snap) lastSnapshots[cleanCid] = snap;
    }
  }
  return {
    mode: SHELL_MODES.includes(raw.mode) ? raw.mode : base.mode,
    readingMode: READING_MODES.includes(raw.readingMode) ? raw.readingMode : base.readingMode,
    lastView: SHELL_VIEWS.includes(raw.lastView) ? raw.lastView : base.lastView,
    sidePane: SIDE_PANES.includes(raw.sidePane) ? raw.sidePane : base.sidePane,
    skin: SHELL_SKINS.includes(raw.skin) ? raw.skin : base.skin,
    readingPrefs: normalizeReadingPrefs(raw.readingPrefs),
    showActionIdeas: Boolean(raw.showActionIdeas),
    capsulesCollapsed: raw.capsulesCollapsed !== false,
    globalHudTakeover: raw.globalHudTakeover === undefined ? base.globalHudTakeover : Boolean(raw.globalHudTakeover),
    phoneMode: PHONE_MODES.includes(raw.phoneMode) ? raw.phoneMode : base.phoneMode,
    lastCardId: String(raw.lastCardId || '').trim().slice(0, 64),
    lastSnapshots,
  };
}

export function readShellPrefs(storage = null) {
  const store = storage || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
  if (!store || typeof store.getItem !== 'function') return defaultShellPrefs();
  try {
    const raw = store.getItem(SHELL_PREFS_KEY);
    if (!raw) return defaultShellPrefs();
    return normalizeShellPrefs(JSON.parse(raw));
  } catch {
    return defaultShellPrefs();
  }
}

export function writeShellPrefs(prefs, storage = null) {
  const store = storage || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
  if (!store || typeof store.setItem !== 'function') return false;
  try {
    store.setItem(SHELL_PREFS_KEY, JSON.stringify(normalizeShellPrefs(prefs)));
    return true;
  } catch {
    return false;
  }
}

/**
 * OS 7.0 S2.4：解析六大时代主题（独立于阅读偏好，同时兼容旧皮肤键）
 */
export function resolveOs7Theme(preferredSkin = 'auto', session = null) {
  if (preferredSkin && OS7_THEMES[preferredSkin]) {
    return OS7_THEMES[preferredSkin];
  }
  if (preferredSkin === 'flirtatious') return OS7_THEMES.club_gold;
  if (preferredSkin === 'wasteland') return OS7_THEMES.wasteland_sw;
  if (preferredSkin === 'ancient') return OS7_THEMES.family_paper;
  if (preferredSkin === 'modern') return OS7_THEMES.county_rain;

  const cardId = session?.cardId || '';
  const era = session?.meta?.era || '';
  if (cardId === 'jinhe.modern.county') return OS7_THEMES.county_rain;
  if (cardId === 'jinhe.modern.campus') return OS7_THEMES.campus_day;
  if (cardId === 'jinhe.modern.carnation') return OS7_THEMES.club_gold;
  if (cardId === 'jinhe.ancient.family') return OS7_THEMES.family_paper;
  if (cardId === 'jinhe.history.dynasty' || era === 'dynasty') return OS7_THEMES.dynasty_jade;
  if (era === 'wasteland' || cardId === 'jinhe.wasteland.torch') return OS7_THEMES.wasteland_sw;
  if (era === 'modern') return OS7_THEMES.county_rain;
  const uGenre = String(session?.universalGenre || '');
  if (!cardId && uGenre) {
    if (uGenre === 'xianxia') return OS7_THEMES.dynasty_jade;
    if (uGenre === 'ancient' || uGenre === 'wuxia') return OS7_THEMES.family_paper;
    if (uGenre === 'fantasy') return OS7_THEMES.club_gold;
    if (uGenre === 'waste') return OS7_THEMES.wasteland_sw;
    return OS7_THEMES.county_rain;
  }
  return OS7_THEMES.family_paper;
}

/**
 * 解析当前沉浸壳实际生效的视觉皮肤（保持对旧皮肤键的向后兼容）
 */
export function resolveEffectiveShellSkin(preferredSkin = 'auto', session = null) {
  if (preferredSkin && preferredSkin !== 'auto' && SHELL_SKINS.includes(preferredSkin)) {
    if (OS7_THEMES[preferredSkin]) return OS7_THEMES[preferredSkin].legacyAlias;
    return preferredSkin;
  }
  const cardId = session?.cardId || '';
  const era = session?.meta?.era || '';
  if (cardId === 'jinhe.modern.carnation') return 'flirtatious';
  if (era === 'wasteland' || cardId === 'jinhe.wasteland.torch') return 'wasteland';
  if (era === 'modern') return 'modern';
  return 'ancient';
}

/**
 * OS 7.0 S2.4：窄屏虚拟键盘高度推算（基于 visualViewport，键盘收起返回 0）
 */
export function computeKeyboardInsetPx({ innerHeight = 0, viewportHeight = 0, viewportOffsetTop = 0 } = {}) {
  const ih = Number(innerHeight) || 0;
  const vh = Number(viewportHeight) || 0;
  const ot = Math.max(0, Number(viewportOffsetTop) || 0);
  if (ih <= 0 || vh <= 0) return 0;
  const diff = Math.round(ih - vh - ot);
  return diff >= 100 ? Math.min(diff, Math.round(ih * 0.72)) : 0;
}

/**
 * 从当前会话与万相快照提取简洁的非敏感摘要（供顶栏与大厅英雄卡复用）
 */
export function extractSessionSummary(session = null, wanxiangSnapshot = null) {
  const meta = wanxiangSnapshot?.meta || {};
  const placeName = String(meta.placeName || session?.placeName || '').trim();
  const timeText = String(meta.timeText || '').trim();
  const weather = String(meta.weather || '').trim();
  const dateText = String(meta.dateText || '').trim();
  const stat = session?.mvuStatData || {};
  const sceneObj = stat?.scene || stat?.时空 || stat?.场景 || {};
  const resolvedDate = dateText || String(sceneObj?.日期 || sceneObj?.当前日期 || '').trim();
  const resolvedTime = timeText || String(sceneObj?.时段 || sceneObj?.时间 || '').trim();
  const resolvedWeather = weather || String(sceneObj?.天气 || '').trim();
  const dayNum = Number(sceneObj?.天数 ?? sceneObj?.第几天 ?? stat?.天数 ?? NaN);
  const floorCount = Array.isArray(session?.messages) ? session.messages.length : null;

  return {
    dateText: resolvedDate.slice(0, 40),
    timeText: resolvedTime.slice(0, 24),
    weather: resolvedWeather.slice(0, 24),
    placeName: placeName.slice(0, 40),
    dayCount: Number.isFinite(dayNum) && dayNum > 0 ? Math.trunc(dayNum) : null,
    floorCount,
    updatedAt: Date.now(),
  };
}

/**
 * 格式化沉浸舞台顶栏紧凑状态摘要
 */
export function formatStageStatusLine(summary = null, fallbackTitle = '') {
  if (!summary || typeof summary !== 'object') return fallbackTitle || '金河宇宙 · 沉浸舞台';
  const parts = [];
  if (summary.placeName) parts.push(summary.placeName);
  const dt = [summary.dateText, summary.timeText].filter(Boolean).join(' ');
  if (dt) parts.push(dt);
  if (summary.weather) parts.push(summary.weather);
  if (summary.dayCount) parts.push(`第 ${summary.dayCount} 天`);
  return parts.length > 0 ? parts.join(' · ') : fallbackTitle || '金河宇宙 · 沉浸舞台';
}

/**
 * 扫描已安装的第三方角色卡（过滤金河注册表内卡片）
 */
export function scanThirdPartyCards(stContext) {
  if (!stContext || !Array.isArray(stContext.characters)) return [];
  const activeIdx =
    !stContext.groupId && stContext.characterId !== undefined && stContext.characterId !== null
      ? String(stContext.characterId)
      : null;
  const out = [];
  stContext.characters.forEach((charObj, idx) => {
    if (!charObj || typeof charObj !== 'object') return;
    const detected = detectCardId(charObj);
    if (detected?.cardId) return;
    const name = String(charObj.name || charObj.data?.name || '').trim();
    if (!name) return;
    const lastChatAt = Number(charObj.date_last_chat || 0) || 0;
    out.push({
      characterIndex: String(idx),
      name,
      avatar: String(charObj.avatar || ''),
      lastChatId: stripJsonlExt(charObj.chat || ''),
      lastChatAt,
      lastChatTimeLabel: formatLastPlayedTime(lastChatAt),
      isActive: activeIdx === String(idx),
    });
  });
  out.sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    if (a.lastChatAt !== b.lastChatAt) return b.lastChatAt - a.lastChatAt;
    return a.name.localeCompare(b.name, 'zh-Hans-CN');
  });
  return out;
}

/**
 * 拼装游戏大厅完整数据（英雄卡 + 金河世界库 + 第三方角色卡 + 成就摘要）
 */
export function buildLobbyData({
  launcherSnap = null,
  currentSession = null,
  wanxiangSnapshot = null,
  achievementsData = null,
  stContext = null,
  cachedSnapshots = {},
  lastCardId = '',
} = {}) {
  const snap = launcherSnap || {
    inSillyTavern: false,
    inGroupChat: false,
    currentCardId: currentSession?.cardId || null,
    currentChatId: currentSession?.rawChatId || null,
    installedCount: 0,
    activeReleaseCount: Object.values(CARD_REGISTRY).filter((c) => !c.planned).length,
    plannedCount: Object.values(CARD_REGISTRY).filter((c) => c.planned).length,
    entries: Object.values(CARD_REGISTRY).map((meta) => ({
      cardId: meta.cardId,
      title: meta.title,
      era: meta.era,
      eraLabel: meta.era,
      axis: meta.axis,
      axisLabel: meta.axis,
      epoch: meta.epoch,
      planned: Boolean(meta.planned),
      installed: false,
      isActive: currentSession?.cardId === meta.cardId,
      status: meta.planned ? 'planned' : 'uninstalled',
      characterIndex: null,
      characterName: null,
      avatar: '',
      lastChatId: '',
      lastChatAt: 0,
      lastChatTimeLabel: '',
      matchedCount: 0,
    })),
  };

  const liveSummary = currentSession?.cardId
    ? extractSessionSummary(currentSession, wanxiangSnapshot)
    : null;

  const achList = Array.isArray(achievementsData?.list) ? achievementsData.list : [];
  const achUnlocked = achList.filter((a) => a && a.unlocked).length;
  const achTotal = achList.length;

  const entries = (snap.entries || []).map((entry) => {
    const isCurrent = Boolean(entry.isActive || (currentSession?.cardId && currentSession.cardId === entry.cardId));
    const cached = cachedSnapshots?.[entry.cardId] || null;
    const summary = isCurrent && liveSummary ? liveSummary : cached;
    return {
      ...entry,
      intro: CARD_INTRO_MAP[entry.cardId] || '金河宇宙独立世界线角色卡，支持跨世石碑传承与万世舆图联动。',
      watermark: CARD_WATERMARK_MAP[entry.cardId] || '金河',
      skin: CARD_REGISTRY[entry.cardId]?.skin || entry.era || 'ancient',
      summary: summary || null,
      hasSummary: Boolean(summary && (summary.placeName || summary.dateText || summary.timeText || summary.weather || summary.dayCount)),
    };
  });

  // 英雄卡优先级：当前会话卡 > 最近记录的已装卡 > 按 lastChatAt 最新的已装卡 > 第一张已装卡 > 第一张卡
  const installedEntries = entries.filter((e) => e.installed);
  let heroCard =
    entries.find((e) => e.isActive && e.installed) ||
    (lastCardId ? installedEntries.find((e) => e.cardId === lastCardId) : null) ||
    [...installedEntries].sort((a, b) => (b.lastChatAt || 0) - (a.lastChatAt || 0))[0] ||
    entries[0] ||
    null;

  const thirdPartyCards = scanThirdPartyCards(stContext);
  const activeThirdParty = thirdPartyCards.find((c) => c.isActive) || null;

  return {
    inSillyTavern: Boolean(snap.inSillyTavern),
    inGroupChat: Boolean(snap.inGroupChat),
    currentCardId: currentSession?.cardId || snap.currentCardId || null,
    currentCardName: currentSession?.cardName || currentSession?.meta?.title || activeThirdParty?.name || '',
    hasActiveChat: Boolean(currentSession?.chatKey && currentSession.source !== 'standalone' && currentSession.source !== 'group_disabled'),
    installedCount: snap.installedCount || installedEntries.length,
    activeReleaseCount: snap.activeReleaseCount || 0,
    plannedCount: snap.plannedCount || 0,
    achievements: {
      unlocked: achUnlocked,
      total: achTotal,
    },
    heroCard,
    entries,
    thirdPartyCards,
    activeThirdParty,
  };
}

const CAPSULE_STYLE_ROTATIONS = Object.freeze([
  ['romance', 'travel'],
  ['sensual', 'career'],
  ['secret', 'romance'],
  ['career', 'travel'],
]);

/**
 * 0 额外模型消耗的快捷行动胶囊（最多 3 条，点击仅填入输入框绝不自动发送）
 */
export function buildZeroCostActionCapsules({
  cardId = '',
  era = 'ancient',
  placeName = '',
  actors = [],
  offStageCast = [],
  placeDirectory = [],
  recentText = '',
  floorIndex = 0,
  seedOffset = 0,
} = {}) {
  const idx = Math.abs(Math.trunc(Number(seedOffset) || 0)) % CAPSULE_STYLE_ROTATIONS.length;
  const selectedStyles = CAPSULE_STYLE_ROTATIONS[idx];
  const raw = buildLocalActionIdeas({
    cardId,
    era,
    placeName,
    actors,
    offStageCast,
    placeDirectory,
    selectedStyles,
    recentText,
    seedOffset,
    floorIndex,
  });
  return (Array.isArray(raw) ? raw : []).slice(0, 3).map((item, i) => ({
    id: `cap_${idx}_${i}`,
    kind: String(item.kind || '行动灵感'),
    title: String(item.title || '继续推进'),
    prompt: String(item.prompt || '').trim(),
    actor: String(item.actor || ''),
  })).filter((item) => item.prompt);
}

/**
 * 按当前角色卡能力与时代，自适应决定沉浸舞台左侧工具栏哪些入口该出现、哪些该隐藏
 */
export function resolveStageFeatureVisibility(session = null) {
  const cardId = String(session?.cardId || '').trim();
  const era = String(session?.meta?.era || '').trim();
  const isJinheCard = isBuiltinCard(cardId);
  const isModern = era === 'modern' || /^jinhe\.modern\./i.test(cardId);
  const isCounty = cardId === 'jinhe.modern.county';
  const isAncient = era === 'ancient' || cardId === 'jinhe.ancient.family' || cardId === 'jinhe.history.dynasty';
  const isWasteland = era === 'wasteland' || cardId === 'jinhe.wasteland.torch';
  const prof = getCardProfile(session);

  const allowed = id => !!cardId || !session?.universalFeatures || session.universalFeatures.includes(id);

  return Object.freeze({
    isJinheCard,
    isCounty,
    profileMode: prof.mode,
    showActors: allowed('actors'),
    showPhone: Boolean(allowed('device') && prof.showPhone && (!isJinheCard || isModern)),
    showFamilyHub: cardId === 'jinhe.ancient.family',
    showAtlas: isJinheCard || Boolean(!cardId && session?.universalGenre && allowed('places')),
    showWind: isJinheCard && (isCounty || isAncient || isWasteland || cardId === 'jinhe.modern.carnation'),
    showJournal: true,
    showMore: isJinheCard || Boolean(!cardId && session?.universalGenre && (allowed('notes') || allowed('places') || (allowed('device') && ['portrait','home','apps'].some(allowed)))),
    showDialectToggle: prof.showDialectToggle,
    actorsLabel: prof.actorsLabel,
    windLabel: prof.windLabel,
    phoneLabel: prof.phoneLabel,
    atlasLabel: prof.atlasLabel,
    moreLabel: prof.moreLabel,
    defaultToolApp: prof.defaultToolApp,
    stageThemeHint: prof.stageThemeHint,
  });
}

export function resolveStageBackdropUrl(session = null, { timeText = '', placeId = '', placeName = '', cardCoverUrl = '', sceneSeed = 0 } = {}) {
  const cardId = String(session?.cardId || '').trim();
  const place = String(placeName || session?.placeName || '').trim();
  const pid = String(placeId || session?.placeId || '').trim();
  const isNight = /夜|晚|零点|凌晨|2[0-3]:|0[0-5]:|子时|亥时|戌时/.test(String(timeText || ''));
  const rel = (p) => resolvePluginAssetUrl(p);
  if (cardId === 'jinhe.modern.county') return resolveCountySceneBackdrop({ placeId: pid, placeName: place, sceneSeed });
  if (cardId === 'jinhe.ancient.family') return resolveAncientBackdropUrl({ placeId: pid, placeName: place, sceneSeed });
  if (cardId === 'jinhe.modern.campus') return rel(isNight ? '../assets/maps/jinhe_campus_night.jpg' : '../assets/maps/jinhe_campus_day.jpg');
  if (cardId === 'jinhe.modern.carnation') return rel('../assets/maps/jinhe_carnation_overview.webp');
  return cardCoverUrl || rel('../assets/scroll/rain.webp');
}

/**
 * 阶段 1 移动端「手机」Tab 嗅探：检测原卡自带的九号机 / UniPhone 入口
 */
export function detectCardPhoneEntry(doc = null) {
  const d = doc || (typeof globalThis.document !== 'undefined' ? globalThis.document : null);
  if (!d || typeof d.querySelector !== 'function') {
    return { found: false, kind: null, element: null };
  }
  const selectors = [
    {
      kind: 'ninebot_phone',
      sel: '#jinhe-phone-v142-launch, #jinhe-phone-v142-root button[id*="launch" i], #jh-phone-fab, .jh-phone-fab, [data-jh-phone-toggle], #ninebot-phone-btn',
    },
    { kind: 'uniphone', sel: '#uniphone-fab, .uniphone-toggle, #uniphone_toggle, [data-uniphone-toggle]' },
    { kind: 'card_phone', sel: '[id*="phone-fab" i], [id*="phone_btn" i], [class*="phone-trigger" i]' },
  ];
  for (const item of selectors) {
    const el = d.querySelector(item.sel);
    if (el) return { found: true, kind: item.kind, element: el };
  }
  return { found: false, kind: null, element: null };
}

/**
 * OS 7.0 S2.2：中文/日文/韩文输入法组词回车防误发判定（兼容 Safari/WebKit/移动端 IME）
 * - compositionstart 期间、event.isComposing、keyCode === 229、key === 'Process'
 *   或 compositionend 后极短窗口（默认 80ms）内的 Enter 均视为选词确认，绝不触发发送。
 */
export function shouldSendOnEnterKey(
  event,
  { isComposing = false, lastCompositionEndAt = 0, now = Date.now(), graceMs = 80 } = {},
) {
  if (!event || event.key !== 'Enter') return false;
  if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return false;
  if (isComposing || event.isComposing === true) return false;
  if (event.keyCode === 229 || event.which === 229 || event.key === 'Process') return false;
  const endAt = Number(lastCompositionEndAt) || 0;
  const curNow = Number(now) || Date.now();
  if (endAt > 0 && curNow - endAt >= 0 && curNow - endAt <= graceMs) return false;
  return true;
}

/**
 * 创建沉浸模式状态机控制器
 */
export function createShellEngine({ storage = null, onChange = null } = {}) {
  let prefs = readShellPrefs(storage);
  let state = {
    mode: prefs.mode,
    view: prefs.lastView || 'lobby',
    readingMode: prefs.readingMode,
    sidePane: prefs.sidePane,
    mobileTab: 'story',
    skin: prefs.skin,
    readingPrefs: normalizeReadingPrefs(prefs.readingPrefs),
    showActionIdeas: Boolean(prefs.showActionIdeas),
    capsulesCollapsed: prefs.capsulesCollapsed,
    globalHudTakeover: prefs.globalHudTakeover,
    phoneMode: prefs.phoneMode,
    isGenerating: false,
    lastCardId: prefs.lastCardId,
    lastSnapshots: { ...prefs.lastSnapshots },
  };
  const listeners = new Set();

  function emit() {
    const snap = getState();
    if (typeof onChange === 'function') {
      try {
        onChange(snap);
      } catch {
        // ignore listener errors
      }
    }
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch {
        // ignore listener errors
      }
    }
  }

  function persist() {
    prefs = normalizeShellPrefs({
      mode: state.mode,
      readingMode: state.readingMode,
      lastView: state.view,
      sidePane: state.sidePane,
      skin: state.skin,
      readingPrefs: state.readingPrefs,
      showActionIdeas: state.showActionIdeas,
      capsulesCollapsed: state.capsulesCollapsed,
      globalHudTakeover: state.globalHudTakeover,
      phoneMode: state.phoneMode,
      lastCardId: state.lastCardId,
      lastSnapshots: state.lastSnapshots,
    });
    writeShellPrefs(prefs, storage);
  }

  function getState() {
    return {
      mode: state.mode,
      view: state.view,
      readingMode: state.readingMode,
      sidePane: state.sidePane,
      mobileTab: state.mobileTab,
      skin: state.skin,
      readingPrefs: { ...state.readingPrefs },
      showActionIdeas: state.showActionIdeas,
      capsulesCollapsed: state.capsulesCollapsed,
      globalHudTakeover: state.globalHudTakeover,
      phoneMode: state.phoneMode,
      isGenerating: state.isGenerating,
      lastCardId: state.lastCardId,
      lastSnapshots: { ...state.lastSnapshots },
    };
  }

  return {
    getState,

    setMode(nextMode, { view = null } = {}) {
      if (!SHELL_MODES.includes(nextMode)) return getState();
      state.mode = nextMode;
      if (view && SHELL_VIEWS.includes(view)) {
        state.view = view;
      }
      if (nextMode === 'companion') {
        state.mobileTab = 'story';
      }
      persist();
      emit();
      return getState();
    },

    setView(nextView) {
      if (!SHELL_VIEWS.includes(nextView)) return getState();
      state.view = nextView;
      if (nextView === 'lobby') {
        state.mobileTab = 'story';
      }
      persist();
      emit();
      return getState();
    },

    setReadingMode(nextReading) {
      if (!READING_MODES.includes(nextReading)) return getState();
      state.readingMode = nextReading;
      persist();
      emit();
      return getState();
    },

    setSidePane(nextPane) {
      const normalized = SIDE_PANES.includes(nextPane) ? nextPane : 'none';
      state.sidePane = state.sidePane === normalized ? 'none' : normalized;
      persist();
      emit();
      return getState();
    },

    setSidePaneExact(nextPane) {
      state.sidePane = SIDE_PANES.includes(nextPane) ? nextPane : 'none';
      persist();
      emit();
      return getState();
    },

    setMobileTab(nextTab) {
      if (!MOBILE_TABS.includes(nextTab)) return getState();
      state.mobileTab = nextTab;
      emit();
      return getState();
    },

    setSkin(nextSkin) {
      if (!SHELL_SKINS.includes(nextSkin)) return getState();
      state.skin = nextSkin;
      persist();
      emit();
      return getState();
    },

    setReadingPrefs(patch = {}) {
      if (!patch || typeof patch !== 'object') return getState();
      state.readingPrefs = normalizeReadingPrefs({ ...state.readingPrefs, ...patch });
      persist();
      emit();
      return getState();
    },

    resetReadingPrefs() {
      state.readingPrefs = defaultReadingPrefs();
      persist();
      emit();
      return getState();
    },

    setShowActionIdeas(enabled) {
      const next = Boolean(enabled);
      if (state.showActionIdeas === next) return getState();
      state.showActionIdeas = next;
      if (!next) state.capsulesCollapsed = true;
      persist();
      emit();
      return getState();
    },

    setCapsulesCollapsed(collapsed) {
      state.capsulesCollapsed = Boolean(collapsed);
      persist();
      emit();
      return getState();
    },

    setGlobalHudTakeover(enabled) {
      const next = Boolean(enabled);
      if (state.globalHudTakeover === next) return getState();
      state.globalHudTakeover = next;
      persist();
      emit();
      return getState();
    },

    setPhoneMode(nextPhoneMode) {
      if (!PHONE_MODES.includes(nextPhoneMode)) return getState();
      if (state.phoneMode === nextPhoneMode) return getState();
      state.phoneMode = nextPhoneMode;
      persist();
      emit();
      return getState();
    },

    setGenerating(generating) {
      const next = Boolean(generating);
      if (state.isGenerating === next) return getState();
      state.isGenerating = next;
      emit();
      return getState();
    },

    recordCardSnapshot(cardId, summary) {
      const cleanCid = String(cardId || '').trim();
      if (!cleanCid) return getState();
      const norm = sanitizeCardSnapshot(summary);
      state.lastCardId = cleanCid;
      if (norm) {
        state.lastSnapshots = { ...state.lastSnapshots, [cleanCid]: norm };
      }
      persist();
      return getState();
    },

    resetForChatChange() {
      state.isGenerating = false;
      state.mobileTab = 'story';
      emit();
      return getState();
    },

    subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
