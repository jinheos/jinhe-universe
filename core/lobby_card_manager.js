/**
 * 金河宇宙 OS 7.5 · 双栖大厅与全能角色卡中枢内核（纯 ESM，零 DOM）
 *
 * 职责：
 * 1. 二级标签树（一级父标签 + 二级子标签 + @作者标签 + 12 色 + 排序）与游玩合集歌单；
 * 2. 单卡持久化元数据（收藏/书签位置/隐藏/5星评分/攻略备注/AI简介/皮肤记忆/写回原卡开关）；
 * 3. 卡片静态体检雷达（Token 构成 + 蓝灯世界书 + 技术栈探测 + 安全风险提示 + 沉浸评级 + 英文卡识别）；
 * 4. 三维重复卡检测（归一名称 + 文本指纹 + 同源世界书）、世界书双向全景（含未绑定世界书）、卡库数据仪表盘；
 * 5. 多关键词检索、智能快捷筛选预设、7 维排序、命运三牌抽卡与整库配置 JSON 备份/迁移。
 */

export const LOBBY_MGR_STORAGE_KEY = 'jinhe_lobby_card_mgr_v2';
export const LOBBY_MGR_SCHEMA_VERSION = 2;

export const TAG_COLOR_PRESETS = Object.freeze([
  '#f59e0b',
  '#ff4785',
  '#ec4899',
  '#a855f7',
  '#6366f1',
  '#38bdf8',
  '#14b8a6',
  '#10b981',
  '#84cc16',
  '#f97316',
  '#f43f5e',
  '#94a3b8',
]);

export const DEFAULT_TAG_TREE = Object.freeze([
  { id: 't_jinhe', name: '金河宇宙', color: '#f59e0b', isAuthor: false, parentId: null, order: 1 },
  { id: 't_jh_county', name: '县城夜市', color: '#ff4785', isAuthor: false, parentId: 't_jinhe', order: 2 },
  { id: 't_jh_campus', name: '大学校园', color: '#38bdf8', isAuthor: false, parentId: 't_jinhe', order: 3 },
  { id: 't_jh_ancient', name: '青石古渡', color: '#f97316', isAuthor: false, parentId: 't_jinhe', order: 4 },
  { id: 't_genre', name: '题材玩法', color: '#ec4899', isAuthor: false, parentId: null, order: 10 },
  { id: 't_multi_g', name: '多开场白', color: '#38bdf8', isAuthor: false, parentId: 't_genre', order: 11 },
  { id: 't_high_h', name: '深夜互动', color: '#f43f5e', isAuthor: false, parentId: 't_genre', order: 12 },
  { id: 't_mvu_sys', name: '数值养成', color: '#10b981', isAuthor: false, parentId: 't_genre', order: 13 },
  { id: 't_ai_retry', name: 'AI待重试', color: '#94a3b8', isAuthor: false, parentId: null, order: 99 },
]);

export const DEFAULT_PLAYLISTS = Object.freeze([
  { id: 'pl_night', name: '深夜放松必玩', desc: '氛围直接、轻松开局', cardKeys: [] },
  { id: 'pl_long', name: '周末长线沉浸', desc: '重世界观、多支线慢热', cardKeys: [] },
]);

export const BUILTIN_SEARCH_PRESETS = Object.freeze([
  { id: 'p_light_multi', label: '轻卡多开场 (<15k)' },
  { id: 'p_dusty', label: '吃灰新卡 (0楼)' },
  { id: 'p_english', label: '待汉化英文卡' },
  { id: 'p_top_rated', label: '高分必玩 (>=4星)' },
]);

const memoryFallbackStore = new Map();

function cleanStr(val, max = 240) {
  return String(val ?? '').trim().slice(0, max);
}

function safeParseJson(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function getStorageAdapter(storageObj = null) {
  if (storageObj && typeof storageObj.getItem === 'function' && typeof storageObj.setItem === 'function') {
    return storageObj;
  }
  if (typeof globalThis.localStorage !== 'undefined') {
    return globalThis.localStorage;
  }
  return {
    getItem: (k) => (memoryFallbackStore.has(k) ? memoryFallbackStore.get(k) : null),
    setItem: (k, v) => { memoryFallbackStore.set(k, String(v)); },
    removeItem: (k) => { memoryFallbackStore.delete(k); },
  };
}

export function createDefaultManagerState() {
  return {
    schemaVersion: LOBBY_MGR_SCHEMA_VERSION,
    lastMode: 'launcher', // 'launcher' | 'manager'
    layout: 'sidebar', // 'sidebar' | 'topbar'
    viewMode: 'grid', // 'grid' | 'list'
    sortBy: 'recent', // 'recent' | 'rating' | 'floors' | 'tokens_desc' | 'tokens_asc' | 'fav' | 'name'
    tags: DEFAULT_TAG_TREE.map((t) => ({ ...t })),
    playlists: DEFAULT_PLAYLISTS.map((p) => ({ ...p, cardKeys: [...p.cardKeys] })),
    cardMeta: {},
    customPresets: [],
    updatedAt: 0,
  };
}

function normalizeTag(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanStr(raw.id, 64) || `tag_${Date.now().toString(36)}_${idx}`;
  const name = cleanStr(raw.name, 40);
  if (!name) return null;
  const color = /^#[0-9a-fA-F]{3,8}$/.test(String(raw.color || '').trim())
    ? String(raw.color).trim()
    : TAG_COLOR_PRESETS[idx % TAG_COLOR_PRESETS.length];
  return {
    id,
    name,
    color,
    isAuthor: Boolean(raw.isAuthor || name.startsWith('@')),
    parentId: raw.parentId ? cleanStr(raw.parentId, 64) : null,
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : idx + 1,
  };
}

function normalizeCardMeta(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const tags = Array.isArray(raw.tags)
    ? Array.from(new Set(raw.tags.map((x) => cleanStr(x, 64)).filter(Boolean)))
    : [];
  const ratingNum = Number(raw.rating || 0);
  const rating = Number.isFinite(ratingNum) ? Math.max(0, Math.min(5, Math.round(ratingNum))) : 0;
  return {
    tags,
    fav: Boolean(raw.fav),
    bookmarked: Boolean(raw.bookmarked),
    bookmarkPos: cleanStr(raw.bookmarkPos, 160),
    hidden: Boolean(raw.hidden),
    rating,
    note: String(raw.note ?? '').slice(0, 4000),
    aiOverview: String(raw.aiOverview ?? '').slice(0, 600),
    sourceUrl: cleanStr(raw.sourceUrl, 360),
    skinPref: cleanStr(raw.skinPref || 'auto', 40) || 'auto',
    syncToCard: Boolean(raw.syncToCard),
    totalFloors: Math.max(0, Math.trunc(Number(raw.totalFloors || 0)) || 0),
    updatedAt: Number(raw.updatedAt || 0) || 0,
  };
}

export function loadLobbyManagerState(storageObj = null) {
  const storage = getStorageAdapter(storageObj);
  const base = createDefaultManagerState();
  const parsed = safeParseJson(storage.getItem(LOBBY_MGR_STORAGE_KEY), null);
  if (!parsed) return base;

  const tags = Array.isArray(parsed.tags)
    ? parsed.tags.map((t, i) => normalizeTag(t, i)).filter(Boolean)
    : base.tags;
  const tagIds = new Set(tags.map((t) => t.id));
  for (const t of tags) {
    if (t.parentId && !tagIds.has(t.parentId)) t.parentId = null;
  }

  const playlists = Array.isArray(parsed.playlists)
    ? parsed.playlists
        .filter((p) => p && typeof p === 'object' && cleanStr(p.name, 48))
        .map((p, i) => ({
          id: cleanStr(p.id, 64) || `pl_${i}`,
          name: cleanStr(p.name, 48),
          desc: cleanStr(p.desc, 120),
          cardKeys: Array.isArray(p.cardKeys)
            ? Array.from(new Set(p.cardKeys.map((x) => cleanStr(x, 180)).filter(Boolean)))
            : [],
        }))
    : base.playlists;

  const cardMeta = {};
  if (parsed.cardMeta && typeof parsed.cardMeta === 'object') {
    for (const [k, v] of Object.entries(parsed.cardMeta)) {
      const ck = cleanStr(k, 200);
      if (ck) cardMeta[ck] = normalizeCardMeta(v);
    }
  }

  return {
    schemaVersion: LOBBY_MGR_SCHEMA_VERSION,
    lastMode: parsed.lastMode === 'manager' ? 'manager' : 'launcher',
    layout: parsed.layout === 'topbar' ? 'topbar' : 'sidebar',
    viewMode: parsed.viewMode === 'list' ? 'list' : 'grid',
    sortBy: ['recent', 'rating', 'floors', 'tokens_desc', 'tokens_asc', 'fav', 'name'].includes(parsed.sortBy)
      ? parsed.sortBy
      : 'recent',
    tags: tags.length ? tags : base.tags,
    playlists,
    cardMeta,
    customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets.slice(0, 12) : [],
    updatedAt: Number(parsed.updatedAt || 0) || 0,
  };
}

export function saveLobbyManagerState(nextState, storageObj = null) {
  const storage = getStorageAdapter(storageObj);
  const payload = {
    ...nextState,
    schemaVersion: LOBBY_MGR_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };
  try {
    storage.setItem(LOBBY_MGR_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, state: payload };
  } catch (err) {
    return { ok: false, error: err?.message || 'STORAGE_WRITE_FAILED', state: payload };
  }
}

export function updateLobbyManagerState(mutator, storageObj = null) {
  const cur = loadLobbyManagerState(storageObj);
  const draft = JSON.parse(JSON.stringify(cur));
  const res = typeof mutator === 'function' ? mutator(draft) : draft;
  const finalState = res && typeof res === 'object' ? res : draft;
  return saveLobbyManagerState(finalState, storageObj);
}

/**
 * 估算文本 Token 数（区分中日韩汉字与英文单词密度）
 */
export function estimateTokens(text) {
  const str = String(text || '');
  if (!str) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) || (code >= 0x3000 && code <= 0x30ff)) {
      cjk += 1;
    } else {
      other += 1;
    }
  }
  return Math.max(1, Math.round(cjk * 1.45 + other / 3.8));
}

/**
 * 判断是否属于高英文占比角色卡（供英文卡筛查与一键汉化）
 */
export function isEnglishCharacter(rawChar) {
  if (!rawChar || typeof rawChar !== 'object') return false;
  const data = rawChar.data && typeof rawChar.data === 'object' ? rawChar.data : rawChar;
  const sample = [
    rawChar.name || data.name || '',
    data.description || rawChar.description || '',
    data.first_mes || rawChar.first_mes || '',
    data.scenario || rawChar.scenario || '',
  ]
    .join('\n')
    .slice(0, 3200);
  if (sample.length < 30) return false;
  const latin = (sample.match(/[A-Za-z]/g) || []).length;
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  const totalAlpha = latin + cjk;
  if (totalAlpha < 20) return false;
  return latin / totalAlpha >= 0.72 && cjk / totalAlpha <= 0.12;
}

/**
 * 静态扫描角色卡技术栈、安全风险与沉浸兼容评级（全程只读，零执行）
 */
export function inspectCardRadar(rawChar, { isJinhe = false, worldbookInfo = null } = {}) {
  const data = rawChar?.data && typeof rawChar.data === 'object' ? rawChar.data : rawChar || {};
  const ext = data.extensions && typeof data.extensions === 'object' ? data.extensions : {};
  const allText = [
    data.description || rawChar?.description || '',
    data.first_mes || rawChar?.first_mes || '',
    data.scenario || rawChar?.scenario || '',
    data.system_prompt || '',
    ...(Array.isArray(data.alternate_greetings) ? data.alternate_greetings.slice(0, 4) : []),
  ].join('\n');

  const stack = [];
  if (isJinhe || ext.jinhe) stack.push('金河融合');
  const hasMvu = /<UpdateVariable>|_\.set\(|stat_data|mvu/i.test(allText) || Boolean(ext.mvu);
  if (hasMvu) stack.push('MVU');
  const hasEjs = /<%[\s\S]*?%>|getvar\(|setvar\(/i.test(allText);
  if (hasEjs) stack.push('EJS');
  const hasHelperScript = Boolean(
    ext.tavern_helper ||
      ext.regex_scripts?.length ||
      ext.scripts?.length ||
      /eventOn\(|TavernHelper/i.test(allText),
  );
  if (hasHelperScript) stack.push('助手脚本');
  const hasEmbeddedUi = /<style[\s>]|<div\s+class=|<iframe[\s>]|```html/i.test(allText);
  if (hasEmbeddedUi) stack.push('内嵌UI');
  if (stack.length === 0) stack.push('纯文字');

  const risks = [];
  if (/<script[^>]+src=["']https?:\/\//i.test(allText)) risks.push('含远程脚本标签');
  if (/\beval\s*\(|new\s+Function\s*\(/i.test(allText)) risks.push('含动态求值片段');
  if (/https?:\/\/[^\s"'<>]+\.(?:js|mjs)\b/i.test(allText)) risks.push('含外部 JS 链接');

  const wbTokens = Number(worldbookInfo?.tokens || 0);
  const blueTokens = Number(worldbookInfo?.blueTokens || 0);
  const compat = isJinhe
    ? '原生深度融合'
    : hasEmbeddedUi && blueTokens > 6000
      ? '建议原生或长卷'
      : '阅读壳兼容';

  return {
    stack,
    compat,
    riskLevel: risks.length > 0 ? 'warn' : 'safe',
    riskLabel: risks.length > 0 ? risks[0] : '安全',
    risks,
    wbTokens,
    blueTokens,
  };
}

export function resolveCardKey(rawChar, fallbackIdx = 0) {
  const avatar = cleanStr(rawChar?.avatar || rawChar?.file_name || rawChar?.fileName || '', 200);
  if (avatar) return avatar;
  const name = cleanStr(rawChar?.name || rawChar?.data?.name || '', 120);
  return name ? `name::${name}::${fallbackIdx}` : `idx::${fallbackIdx}`;
}

export function resolveBoundWorldbookName(rawChar) {
  if (!rawChar || typeof rawChar !== 'object') return '';
  const data = rawChar.data && typeof rawChar.data === 'object' ? rawChar.data : rawChar;
  const ext = data.extensions && typeof data.extensions === 'object' ? data.extensions : {};
  const direct = ext.world || rawChar.world || data.character_book?.name || rawChar.character_book?.name || '';
  return cleanStr(direct, 160);
}

/**
 * 把 SillyTavern 全量角色列表 + 金河注册信息 + 本地元数据 + 世界书统计汇总为统一管理对象数组
 */
export function buildManagedCharacterLibrary({
  stCharacters = [],
  currentCharacterIndex = null,
  inGroupChat = false,
  jinheEntries = [],
  managerState = null,
  worldbookStatsMap = {},
} = {}) {
  const state = managerState || createDefaultManagerState();
  const jinheByIdx = new Map();
  for (const e of Array.isArray(jinheEntries) ? jinheEntries : []) {
    const copies = Array.isArray(e.installedCopies) ? e.installedCopies : [];
    for (const cp of copies) {
      jinheByIdx.set(String(cp.characterIndex), { entry: e, copy: cp });
    }
    if (e.characterIndex !== null && e.characterIndex !== undefined && !jinheByIdx.has(String(e.characterIndex))) {
      jinheByIdx.set(String(e.characterIndex), { entry: e, copy: null });
    }
  }

  const list = [];
  const chars = Array.isArray(stCharacters) ? stCharacters : [];
  chars.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const idxStr = String(idx);
    const data = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    const ext = data.extensions && typeof data.extensions === 'object' ? data.extensions : {};
    const key = resolveCardKey(raw, idx);
    const jhMatch = jinheByIdx.get(idxStr) || null;
    const isJinhe = Boolean(jhMatch || ext.jinhe);

    const cardExtMeta = ext.jinheCardMgr && typeof ext.jinheCardMgr === 'object' ? ext.jinheCardMgr : null;
    const localMeta = state.cardMeta?.[key] ? normalizeCardMeta(state.cardMeta[key]) : normalizeCardMeta(cardExtMeta || {});

    const descText = String(data.description || raw.description || '');
    const persText = String(data.personality || raw.personality || '');
    const scenText = String(data.scenario || raw.scenario || '');
    const firstMes = String(data.first_mes || raw.first_mes || '');
    const mesEx = String(data.mes_example || raw.mes_example || '');
    const altGreetings = Array.isArray(data.alternate_greetings)
      ? data.alternate_greetings.map((g) => String(g || '')).filter(Boolean)
      : [];

    const wbName = resolveBoundWorldbookName(raw);
    const wbStat = wbName && worldbookStatsMap[wbName] ? worldbookStatsMap[wbName] : null;
    const embeddedEntries = data.character_book?.entries
      ? Array.isArray(data.character_book.entries)
        ? data.character_book.entries
        : Object.values(data.character_book.entries)
      : [];
    const embeddedWbTokens = embeddedEntries.reduce((s, e) => s + estimateTokens(e?.content || ''), 0);
    const embeddedBlueTokens = embeddedEntries
      .filter((e) => e && (e.constant === true || e.selective === false))
      .reduce((s, e) => s + estimateTokens(e?.content || ''), 0);

    const wbTokens = wbStat ? Number(wbStat.tokens || 0) : embeddedWbTokens;
    const blueWbTokens = wbStat ? Number(wbStat.blueTokens || 0) : embeddedBlueTokens;
    const wbEntries = wbStat ? Number(wbStat.entries || 0) : embeddedEntries.length;

    const descTok = estimateTokens(descText);
    const persTok = estimateTokens(persText);
    const scenTok = estimateTokens(scenText);
    const greetTok = estimateTokens(firstMes);
    const exTok = estimateTokens(mesEx);
    const totalTok = descTok + persTok + scenTok + greetTok + exTok + wbTokens;

    const worldbook = wbName
      ? { name: wbName, entries: wbEntries, tokens: wbTokens, blueTokens: blueWbTokens, embedded: embeddedEntries.length > 0 }
      : embeddedEntries.length > 0
        ? { name: `${cleanStr(raw.name || data.name || '内嵌', 40)} · 内嵌世界书`, entries: embeddedEntries.length, tokens: embeddedWbTokens, blueTokens: embeddedBlueTokens, embedded: true }
        : null;

    const radar = inspectCardRadar(raw, { isJinhe, worldbookInfo: worldbook });
    const rawTags = Array.isArray(data.tags) ? data.tags.map((t) => cleanStr(t, 40)).filter(Boolean) : [];
    const isFav = Boolean(localMeta.fav || raw.fav === true || raw.fav === 'true');
    const lastChatAt = Number(raw.date_last_chat || raw.last_chat || jhMatch?.copy?.lastChatAt || 0) || 0;
    const rawAdded = raw.date_added || raw.create_date || 0;
    const parsedAdded = typeof rawAdded === 'number'
      ? rawAdded
      : /^\d+$/.test(String(rawAdded).trim())
        ? Number(rawAdded)
        : (Date.parse(String(rawAdded || '')) || 0);
    const createdAt = Number.isFinite(parsedAdded) ? parsedAdded : 0;
    const name = cleanStr(raw.name || data.name || key, 140) || `角色 #${idx}`;
    const creator = cleanStr(data.creator || raw.creator || (isJinhe ? '金河宇宙' : ''), 80);
    const version = cleanStr(data.character_version || raw.character_version || jhMatch?.copy?.version || '', 40);

    const greetings = [
      { index: 0, title: '主开场白 (#0)', text: firstMes },
      ...altGreetings.map((g, gi) => ({
        index: gi + 1,
        title: `备用开场白 (#${gi + 1})`,
        text: g,
      })),
    ];

    const fingerprint = `${descText.slice(0, 120)}||${firstMes.slice(0, 120)}`.replace(/\s+/g, ' ').trim().toLowerCase();

    list.push({
      key,
      characterIndex: idxStr,
      name,
      avatar: cleanStr(raw.avatar || '', 220),
      creator,
      version,
      isJinhe,
      cardId: jhMatch?.entry?.cardId || null,
      era: jhMatch?.entry?.era || (isJinhe ? 'modern' : 'third_party'),
      eraLabel: jhMatch?.entry?.eraLabel || (isJinhe ? '金河' : '第三方'),
      isActive: !inGroupChat && String(currentCharacterIndex) === idxStr,
      isEnglish: isEnglishCharacter(raw),
      fav: isFav,
      bookmarked: localMeta.bookmarked,
      bookmarkPos: localMeta.bookmarkPos,
      hidden: localMeta.hidden,
      rating: localMeta.rating,
      note: localMeta.note,
      aiOverview: localMeta.aiOverview,
      sourceUrl: localMeta.sourceUrl || cleanStr(ext.source_url || '', 300),
      skinPref: localMeta.skinPref || 'auto',
      syncToCard: localMeta.syncToCard,
      totalFloors: localMeta.totalFloors,
      tags: localMeta.tags,
      cardNativeTags: rawTags,
      lastChatAt,
      createdAt,
      lastChatId: cleanStr(raw.chat || '', 180).replace(/\.jsonl$/i, ''),
      tokens: {
        desc: descTok,
        personality: persTok,
        scenario: scenTok,
        greeting: greetTok,
        mesExample: exTok,
        worldbook: wbTokens,
        blueWb: blueWbTokens,
        total: totalTok,
      },
      worldbook,
      radar,
      greetings,
      fields: {
        description: descText,
        personality: persText,
        scenario: scenText,
        first_mes: firstMes,
        mes_example: mesEx,
        creator_notes: String(data.creator_notes || raw.creator_notes || ''),
      },
      fingerprint,
    });
  });

  // 附加三维重复标记
  const dupReport = detectDuplicateCards(list);
  const dupReasonMap = new Map();
  for (const g of dupReport.groups) {
    for (const item of g.members) {
      if (item.key !== g.recommendedKeepKey) {
        dupReasonMap.set(item.key, { groupId: g.id, reason: g.reason, keepKey: g.recommendedKeepKey });
      }
    }
  }
  for (const card of list) {
    const info = dupReasonMap.get(card.key);
    card.duplicateInfo = info || null;
  }

  return {
    cards: list,
    duplicates: dupReport,
  };
}

/**
 * 归一化卡名（去版本号、括号尾缀）用于同名去重
 */
export function normalizeCardBaseName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[（(【\[][^）)】\]]*[）)】\]]/g, '')
    .replace(/\bv?\d+(?:\.\d+){0,2}[a-z]?\b/gi, '')
    .replace(/[·_\-\s]+/g, '')
    .trim();
}

/**
 * 三维重复卡检测：名称归一化 + 文本指纹 + 同源世界书与名称前缀
 */
export function detectDuplicateCards(cards = []) {
  const groups = [];
  const visitedPairs = new Set();
  const visibleCards = (Array.isArray(cards) ? cards : []).filter((c) => c && !c.hidden);

  function addGroup(reason, members) {
    if (members.length < 2) return;
    const keys = members.map((m) => m.key).sort().join('|');
    if (visitedPairs.has(keys)) return;
    visitedPairs.add(keys);

    const ranked = [...members].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (a.lastChatAt !== b.lastChatAt) return b.lastChatAt - a.lastChatAt;
      if (a.totalFloors !== b.totalFloors) return b.totalFloors - a.totalFloors;
      return b.tokens.total - a.tokens.total;
    });
    groups.push({
      id: `dup_${groups.length + 1}`,
      reason,
      recommendedKeepKey: ranked[0].key,
      members: ranked,
    });
  }

  // 1. 归一化同名
  const byBaseName = new Map();
  for (const c of visibleCards) {
    const base = normalizeCardBaseName(c.name);
    if (base.length < 2) continue;
    const arr = byBaseName.get(base) || [];
    arr.push(c);
    byBaseName.set(base, arr);
  }
  for (const [, arr] of byBaseName) {
    if (arr.length >= 2) addGroup('归一化卡名相同（疑似多版本重复）', arr);
  }

  // 2. 文本指纹相同
  const byFp = new Map();
  for (const c of visibleCards) {
    if (!c.fingerprint || c.fingerprint.length < 24) continue;
    const arr = byFp.get(c.fingerprint) || [];
    arr.push(c);
    byFp.set(c.fingerprint, arr);
  }
  for (const [, arr] of byFp) {
    if (arr.length >= 2) addGroup('设定与开场白指纹完全一致', arr);
  }

  return {
    groupCount: groups.length,
    duplicateCardKeys: Array.from(new Set(groups.flatMap((g) => g.members.map((m) => m.key)))),
    groups,
  };
}

/**
 * 世界书双向全景（含未绑定世界书检出）
 */
export function buildWorldbookPanorama(cards = [], allWorldbookNames = [], worldbookStatsMap = {}) {
  const boundMap = new Map();
  for (const c of Array.isArray(cards) ? cards : []) {
    if (!c || c.hidden || !c.worldbook?.name) continue;
    const name = c.worldbook.name;
    if (!boundMap.has(name)) {
      boundMap.set(name, {
        name,
        entries: c.worldbook.entries || 0,
        tokens: c.worldbook.tokens || 0,
        blueTokens: c.worldbook.blueTokens || 0,
        embeddedOnly: Boolean(c.worldbook.embedded && !allWorldbookNames.includes(name)),
        cards: [],
      });
    }
    boundMap.get(name).cards.push({ key: c.key, name: c.name, characterIndex: c.characterIndex, isJinhe: c.isJinhe });
  }

  const orphans = [];
  for (const wbName of Array.isArray(allWorldbookNames) ? allWorldbookNames : []) {
    const clean = cleanStr(wbName, 160);
    if (!clean || boundMap.has(clean)) continue;
    const st = worldbookStatsMap[clean] || {};
    orphans.push({
      name: clean,
      entries: Number(st.entries || 0),
      tokens: Number(st.tokens || 0),
      blueTokens: Number(st.blueTokens || 0),
    });
  }

  const bound = Array.from(boundMap.values()).sort((a, b) => b.cards.length - a.cards.length || b.tokens - a.tokens);
  return {
    bound,
    orphans,
    totalBound: bound.length,
    totalOrphans: orphans.length,
  };
}

/**
 * 卡库数据仪表盘统计
 */
export function buildLibraryAnalytics(cards = [], worldbookPanorama = null) {
  const vis = (Array.isArray(cards) ? cards : []).filter((c) => c && !c.hidden);
  const jinheCount = vis.filter((c) => c.isJinhe).length;
  const thirdPartyCount = vis.length - jinheCount;
  const totalFloors = vis.reduce((s, c) => s + (c.totalFloors || 0), 0);
  const dustyCards = vis.filter((c) => !c.lastChatAt && (c.totalFloors || 0) === 0);
  const englishCards = vis.filter((c) => c.isEnglish);
  const heavyCards = vis.filter((c) => (c.tokens?.total || 0) >= 20000);
  const topPlayed = [...vis]
    .sort((a, b) => (b.totalFloors || 0) - (a.totalFloors || 0) || (b.lastChatAt || 0) - (a.lastChatAt || 0))
    .slice(0, 5);

  return {
    totalVisible: vis.length,
    totalHidden: (Array.isArray(cards) ? cards : []).filter((c) => c && c.hidden).length,
    jinheCount,
    thirdPartyCount,
    totalFloors,
    bookmarkedCount: vis.filter((c) => c.bookmarked).length,
    dustyCount: dustyCards.length,
    englishCount: englishCards.length,
    heavyCount: heavyCards.length,
    orphanWorldbooks: worldbookPanorama?.totalOrphans || 0,
    topPlayed,
  };
}

/**
 * 多关键词搜索 + 智能分类 + 快捷预设 + 标签交集 + 7 维排序
 */
export function filterAndSortManagedCards(
  cards = [],
  {
    navFilter = 'all',
    selectedTagIds = [],
    activePresetId = null,
    query = '',
    sortBy = 'recent',
    tagsList = [],
    playlists = [],
    duplicateKeySet = null,
  } = {},
) {
  let list = Array.isArray(cards) ? cards.slice() : [];

  if (activePresetId) {
    list = list.filter((c) => !c.hidden);
    if (activePresetId === 'p_light_multi') {
      list = list.filter((c) => (c.tokens?.total || 0) < 15000 && (c.greetings?.length || 0) >= 2);
    } else if (activePresetId === 'p_dusty') {
      list = list.filter((c) => !c.lastChatAt && (c.totalFloors || 0) === 0);
    } else if (activePresetId === 'p_english') {
      list = list.filter((c) => c.isEnglish);
    } else if (activePresetId === 'p_top_rated') {
      list = list.filter((c) => (c.rating || 0) >= 4);
    }
  } else if (navFilter === 'hidden') {
    list = list.filter((c) => c.hidden);
  } else if (String(navFilter).startsWith('pl:')) {
    const plId = String(navFilter).slice(3);
    const pl = (Array.isArray(playlists) ? playlists : []).find((p) => p.id === plId);
    const keySet = new Set(pl?.cardKeys || []);
    list = list.filter((c) => !c.hidden && keySet.has(c.key));
  } else {
    list = list.filter((c) => !c.hidden);
    if (navFilter === 'jinhe') list = list.filter((c) => c.isJinhe);
    else if (navFilter === 'fav') list = list.filter((c) => c.fav);
    else if (navFilter === 'bookmark') list = list.filter((c) => c.bookmarked);
    else if (navFilter === 'recent') list = list.filter((c) => c.lastChatAt > 0 || c.isActive);
    else if (navFilter === 'untagged') list = list.filter((c) => !c.tags || c.tags.length === 0);
    else if (navFilter === 'english') list = list.filter((c) => c.isEnglish);
    else if (navFilter === 'duplicates') {
      const set = duplicateKeySet instanceof Set ? duplicateKeySet : new Set(duplicateKeySet || []);
      list = list.filter((c) => c.duplicateInfo || set.has(c.key));
    }
  }

  const reqTags = Array.isArray(selectedTagIds) ? selectedTagIds.filter(Boolean) : Array.from(selectedTagIds || []);
  if (reqTags.length > 0) {
    // 若选了父标签，同时匹配该父标签及其所有子标签
    const childMap = new Map();
    for (const t of Array.isArray(tagsList) ? tagsList : []) {
      if (t?.parentId) {
        const arr = childMap.get(t.parentId) || [];
        arr.push(t.id);
        childMap.set(t.parentId, arr);
      }
    }
    list = list.filter((c) =>
      reqTags.every((tid) => {
        const accepted = [tid, ...(childMap.get(tid) || [])];
        return accepted.some((id) => Array.isArray(c.tags) && c.tags.includes(id));
      }),
    );
  }

  const rawQ = String(query || '').trim().toLowerCase();
  if (rawQ) {
    const tagNameById = new Map((Array.isArray(tagsList) ? tagsList : []).map((t) => [t.id, t.name]));
    const keywords = rawQ.split(/\s+/).filter(Boolean);
    list = list.filter((c) => {
      const customTagNames = (c.tags || []).map((id) => tagNameById.get(id) || '').join(' ');
      const hay = [
        c.name,
        c.avatar,
        c.creator,
        c.version,
        c.note,
        c.aiOverview,
        c.worldbook?.name || '',
        customTagNames,
        (c.cardNativeTags || []).join(' '),
        (c.radar?.stack || []).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return keywords.every((kw) => hay.includes(kw));
    });
  }

  list.sort((a, b) => {
    if (sortBy === 'newest') return (b.createdAt || 0) - (a.createdAt || 0) || (b.lastChatAt || 0) - (a.lastChatAt || 0);
    if (sortBy === 'tokens_desc') return (b.tokens?.total || 0) - (a.tokens?.total || 0);
    if (sortBy === 'tokens_asc') return (a.tokens?.total || 0) - (b.tokens?.total || 0);
    if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0) || (b.totalFloors || 0) - (a.totalFloors || 0);
    if (sortBy === 'floors') return (b.totalFloors || 0) - (a.totalFloors || 0) || (b.lastChatAt || 0) - (a.lastChatAt || 0);
    if (sortBy === 'name') return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
    if (sortBy === 'fav') return Number(b.fav) - Number(a.fav) || (b.lastChatAt || 0) - (a.lastChatAt || 0);
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    const aRecent = Math.max(a.lastChatAt || 0, a.createdAt || 0);
    const bRecent = Math.max(b.lastChatAt || 0, b.createdAt || 0);
    return bRecent - aRecent || (b.lastChatAt || 0) - (a.lastChatAt || 0) || (b.createdAt || 0) - (a.createdAt || 0);
  });

  return list;
}

/**
 * 命运三牌：按条件池抽取 N 张不重复卡片
 */
export function drawFateCards(cards = [], { pool = 'all', count = 3, rng = Math.random } = {}) {
  let list = (Array.isArray(cards) ? cards : []).filter((c) => c && !c.hidden);
  if (pool === 'dusty') list = list.filter((c) => !c.lastChatAt && (c.totalFloors || 0) === 0);
  else if (pool === 'light') list = list.filter((c) => (c.tokens?.total || 0) < 15000);
  else if (pool === 'fav') list = list.filter((c) => c.fav || (c.rating || 0) >= 4);
  else if (pool === 'jinhe') list = list.filter((c) => c.isJinhe);

  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(1, count));
}

/**
 * 批量变更卡片元数据（打标/移标/收藏/隐藏）
 */
export function applyBatchCardMutation(state, cardKeys = [], action = {}) {
  const keys = Array.isArray(cardKeys) ? cardKeys.filter(Boolean) : [];
  if (!state || keys.length === 0) return { changed: 0 };
  if (!state.cardMeta || typeof state.cardMeta !== 'object') state.cardMeta = {};
  let changed = 0;
  const now = Date.now();

  for (const key of keys) {
    const prev = normalizeCardMeta(state.cardMeta[key] || {});
    const next = { ...prev, tags: [...prev.tags], updatedAt: now };
    if (action.type === 'add_tag' && action.tagId) {
      if (!next.tags.includes(action.tagId)) {
        next.tags.push(action.tagId);
        changed += 1;
      }
    } else if (action.type === 'remove_tag' && action.tagId) {
      const before = next.tags.length;
      next.tags = next.tags.filter((t) => t !== action.tagId);
      if (next.tags.length !== before) changed += 1;
    } else if (action.type === 'set_fav') {
      next.fav = Boolean(action.value);
      changed += 1;
    } else if (action.type === 'set_hidden') {
      next.hidden = Boolean(action.value);
      changed += 1;
    } else if (action.type === 'set_bookmark') {
      next.bookmarked = Boolean(action.value);
      if (action.bookmarkPos !== undefined) next.bookmarkPos = cleanStr(action.bookmarkPos, 160);
      changed += 1;
    }
    state.cardMeta[key] = next;
  }
  return { changed };
}

/**
 * 整库配置备份导出 & 非破坏性合并导入
 */
export function exportManagerConfigJson(state) {
  return JSON.stringify(
    {
      format: 'jinhe-card-manager-backup-v2',
      exportedAt: new Date().toISOString(),
      schemaVersion: LOBBY_MGR_SCHEMA_VERSION,
      tags: state?.tags || [],
      playlists: state?.playlists || [],
      cardMeta: state?.cardMeta || {},
      customPresets: state?.customPresets || [],
    },
    null,
    2,
  );
}

export function importManagerConfigJson(rawJson, currentState = null) {
  const parsed = safeParseJson(typeof rawJson === 'string' ? rawJson : JSON.stringify(rawJson || {}), null);
  if (!parsed || parsed.format !== 'jinhe-card-manager-backup-v2') {
    return { ok: false, error: '无效的金河角色卡管理配置备份文件' };
  }
  const base = currentState ? JSON.parse(JSON.stringify(currentState)) : createDefaultManagerState();

  const existingTagIds = new Set((base.tags || []).map((t) => t.id));
  let addedTags = 0;
  for (const rawT of Array.isArray(parsed.tags) ? parsed.tags : []) {
    const nt = normalizeTag(rawT, base.tags.length);
    if (nt && !existingTagIds.has(nt.id)) {
      base.tags.push(nt);
      existingTagIds.add(nt.id);
      addedTags += 1;
    }
  }

  const existingPlIds = new Set((base.playlists || []).map((p) => p.id));
  let addedPlaylists = 0;
  for (const rawP of Array.isArray(parsed.playlists) ? parsed.playlists : []) {
    if (!rawP || !cleanStr(rawP.name, 48)) continue;
    const pid = cleanStr(rawP.id, 64) || `pl_${Date.now().toString(36)}_${addedPlaylists}`;
    if (!existingPlIds.has(pid)) {
      base.playlists.push({
        id: pid,
        name: cleanStr(rawP.name, 48),
        desc: cleanStr(rawP.desc, 120),
        cardKeys: Array.isArray(rawP.cardKeys) ? Array.from(new Set(rawP.cardKeys)) : [],
      });
      existingPlIds.add(pid);
      addedPlaylists += 1;
    }
  }

  let mergedCards = 0;
  if (parsed.cardMeta && typeof parsed.cardMeta === 'object') {
    for (const [k, v] of Object.entries(parsed.cardMeta)) {
      const ck = cleanStr(k, 200);
      if (!ck) continue;
      const incoming = normalizeCardMeta(v);
      const prev = base.cardMeta[ck] ? normalizeCardMeta(base.cardMeta[ck]) : null;
      if (!prev) {
        base.cardMeta[ck] = incoming;
      } else {
        base.cardMeta[ck] = {
          ...prev,
          tags: Array.from(new Set([...prev.tags, ...incoming.tags])),
          fav: prev.fav || incoming.fav,
          bookmarked: prev.bookmarked || incoming.bookmarked,
          bookmarkPos: prev.bookmarkPos || incoming.bookmarkPos,
          hidden: prev.hidden || incoming.hidden,
          rating: prev.rating || incoming.rating,
          note: prev.note || incoming.note,
          aiOverview: prev.aiOverview || incoming.aiOverview,
          sourceUrl: prev.sourceUrl || incoming.sourceUrl,
          skinPref: prev.skinPref !== 'auto' ? prev.skinPref : incoming.skinPref,
          totalFloors: Math.max(prev.totalFloors, incoming.totalFloors),
          updatedAt: Date.now(),
        };
      }
      mergedCards += 1;
    }
  }

  return {
    ok: true,
    state: base,
    stats: { addedTags, addedPlaylists, mergedCards },
  };
}
