/**
 * 金河宇宙 OS v5.0「万世流芳」· 蓝绿灯世界书编译器（Worldbook Compiler）
 *
 * 职责：
 * 1. 将 EraEvolutionCanonV1 编译为 SillyTavern 1.19.1 原生兼容的 World Info JSON；
 * 2. 严格执行五档触发频率映射（faint / natural / fated / investigate / off）与全局静音叠加铁律；
 * 3. 严格执行字数与条数硬红线（蓝灯 ≤ 1 条且 ≤ 100 汉字，绿灯单条 ≤ 220 汉字，总数 ≤ 18 条）；
 * 4. 提供模式 B1 安全无损追加 / 精准忘碑卸载纯函数；
 * 5. 提供模式 B2（插件内置蓝绿灯引擎）离线确定性匹配器。
 *
 * 硬红线：纯浏览器 ESM，严禁动态 HTML 注入、动态代码求值或 Node 模块依赖。
 */

import { scrubLuanhongLeak } from './luanhong_gate.js';
import { sanitizeLoreText } from './protocol_v1.js';

function sanitizeAnnalsText(raw, maxLen = Infinity) {
  const limit = Number.isFinite(maxLen) ? maxLen : Infinity;
  const base = sanitizeLoreText(String(raw ?? ''), limit);
  const cleaned = base
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/<%[\s\S]*?%>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Number.isFinite(limit) ? cleaned.slice(0, limit) : cleaned;
}

export const MANAGED_COMMENT_PREFIX = '[金河史志';
export const MAX_BACKDROP_CHARS = 100;
export const MAX_GREEN_ENTRY_CHARS = 220;
export const MAX_WORLDBOOK_ENTRIES = 18;

export const WORLDBOOK_LENGTH_MODES = Object.freeze({
  unlimited: Object.freeze({ id: 'unlimited', label: '不限字数（默认，完整保留）', desc: '不截断蓝绿灯正文与条目数，保留完整丰厚细节' }),
  compact: Object.freeze({ id: 'compact', label: '省流精简（按短条限字）', desc: '蓝灯 ≤100 字、绿灯 ≤220 字、最多 18 条，适合极限省 Token' }),
});

export const INVESTIGATE_KEYWORDS = Object.freeze(['调查', '打听', '档案', '族谱', '搜寻']);

export const WORLDBOOK_FREQUENCIES = Object.freeze({
  faint: Object.freeze({ id: 'faint', label: '淡淡留痕', desc: '纯世界底色，玩很久才偶然刷到一次' }),
  natural: Object.freeze({ id: 'natural', label: '自然交织（默认）', desc: '蓝灯极简底色 + 适度绿灯，走到对应场景自然交汇' }),
  fated: Object.freeze({ id: 'fated', label: '命运相逢', desc: '高概率撞见家族后人、旧物与历史争议' }),
  investigate: Object.freeze({ id: 'investigate', label: '主动寻根', desc: '100% 触发并追加寻根词，同时点亮密封条' }),
  off: Object.freeze({ id: 'off', label: '完全关闭', desc: '严格 0 字注入，完全不受前世影响' }),
});

export const WORLDBOOK_FREQUENCY_IDS = Object.freeze(Object.keys(WORLDBOOK_FREQUENCIES));

function scrubText(text, maxChars = Infinity, { luanhongSealed = false, visibility = null } = {}) {
  const limit = Number.isFinite(maxChars) && maxChars > 0 ? maxChars : Infinity;
  let clean = sanitizeAnnalsText(text, limit);
  if (luanhongSealed) {
    clean = scrubLuanhongLeak(clean, { canMentionName: false });
  } else if (visibility) {
    clean = scrubLuanhongLeak(clean, visibility);
  }
  return Number.isFinite(limit) ? clean.slice(0, limit) : clean;
}

function dedupeKeywords(list, { luanhongSealed = false, visibility = null } = {}) {
  const out = [];
  const seen = new Set();
  for (const item of list || []) {
    const k = scrubText(item, 18, { luanhongSealed, visibility });
    if (!k) continue;
    const low = k.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(k);
  }
  return out;
}

function makeEntry({
  uid,
  key,
  comment,
  content,
  constant = false,
  order = 125,
  disable = false,
  probability = 60,
  group = '',
  canonKey = '',
  entryKind = 'lore',
  sourceSeal = '',
}) {
  return {
    uid,
    key,
    keysecondary: [],
    comment,
    content,
    constant: Boolean(constant),
    vectorized: false,
    selective: true,
    selectiveLogic: 0,
    addMemo: true,
    order,
    position: 4,
    depth: 4,
    role: 0,
    disable: Boolean(disable),
    probability: Math.max(0, Math.min(100, Math.round(Number(probability) || 0))),
    useProbability: true,
    group,
    extensions: {
      jinhe_managed: true,
      jinhe_schema: 1,
      jinhe_canon_key: canonKey,
      jinhe_entry_kind: entryKind,
      jinhe_source_seal: sourceSeal,
    },
  };
}

/**
 * 将 EraEvolutionCanonV1 编译为标准 SillyTavern 1.19.1 World Info JSON
 */
export function compileCanonToWorldbook(
  canon,
  {
    frequency = 'natural',
    lengthMode = 'unlimited',
    allowCrossEraHistory = true,
    originalWorld = false,
    cardId = '',
    luanhongSealed = false,
    visibility = null,
    unlockedSealedIds = [],
  } = {},
) {
  const reqFreq = WORLDBOOK_FREQUENCY_IDS.includes(frequency) ? frequency : 'natural';
  const effectiveFrequency = !allowCrossEraHistory || originalWorld ? 'off' : reqFreq;
  const isOff = effectiveFrequency === 'off';
  const isCompact = lengthMode === 'compact';
  const backdropLimit = isCompact ? MAX_BACKDROP_CHARS : Infinity;
  const greenLimit = isCompact ? MAX_GREEN_ENTRY_CHARS : Infinity;
  const maxEntries = isCompact ? MAX_WORLDBOOK_ENTRIES : Infinity;
  const unlockedSet = new Set(Array.isArray(unlockedSealedIds) ? unlockedSealedIds : []);
  const scrubOpts = { luanhongSealed, visibility };

  const canonKey = String(canon?.canonKey || 'univ_default::modern::local');
  const sourceSeal = String(canon?.sourceSealId || '');
  const clanName = scrubText(canon?.familyFate?.clanName || '旧族', Infinity, scrubOpts);

  // 五档频率参数表
  const freqProfile = {
    faint: { backdropConstant: false, backdropProb: 30, greenProb: 30, sealedEnabled: false, sealedProb: 0, addInvestigateKeys: false },
    natural: { backdropConstant: true, backdropProb: 100, greenProb: 62, sealedEnabled: false, sealedProb: 0, addInvestigateKeys: false },
    fated: { backdropConstant: true, backdropProb: 100, greenProb: 95, sealedEnabled: true, sealedProb: 60, addInvestigateKeys: false },
    investigate: { backdropConstant: true, backdropProb: 100, greenProb: 100, sealedEnabled: true, sealedProb: 100, addInvestigateKeys: true },
    off: { backdropConstant: false, backdropProb: 0, greenProb: 0, sealedEnabled: false, sealedProb: 0, addInvestigateKeys: false },
  }[effectiveFrequency];

  const entries = {};
  let uid = 0;

  const pushEntry = (spec) => {
    if (Number.isFinite(maxEntries) && uid >= maxEntries) return;
    entries[String(uid)] = makeEntry({
      ...spec,
      uid,
      canonKey,
      sourceSeal,
    });
    uid += 1;
  };

  // 1. 蓝灯底色条目（默认完整保留；compact 模式下限 ≤ 100 汉字）
  const rawBackdrop = canon?.familyFate?.worldBackdrop || canon?.familyFate?.presentStatus || `${clanName}曾在金河留下旧迹，日常不必刻意强提。`;
  const backdropBody = scrubText(rawBackdrop, backdropLimit, scrubOpts);
  const backdropKeys = dedupeKeywords(
    ['金河', '老街', '历史', clanName, ...(freqProfile.addInvestigateKeys ? INVESTIGATE_KEYWORDS : [])],
    scrubOpts,
  );
  pushEntry({
    key: backdropKeys,
    comment: scrubText(`${MANAGED_COMMENT_PREFIX}·底色] ${clanName}时代余脉总览`, Infinity, scrubOpts),
    content: backdropBody,
    constant: isOff ? false : freqProfile.backdropConstant,
    order: 120,
    disable: isOff,
    probability: isOff ? 0 : freqProfile.backdropProb,
    group: '',
    entryKind: 'backdrop',
  });

  // 2. 家族现状 / 脉络（绿灯）
  if (canon?.familyFate?.presentStatus) {
    const timelineList = isCompact ? (canon.timelineSummary || []).slice(0, 2) : (canon.timelineSummary || []);
    const timelineBrief = timelineList
      .map((t) => `${t.period}：${t.summary}`)
      .join('；');
    const body = scrubText(
      `【${clanName}·${canon.familyFate.outcomeLabel || '余脉'}】${canon.familyFate.presentStatus}${timelineBrief ? `（脉络：${timelineBrief}）` : ''}仅作背景参考，不强行触发。`,
      greenLimit,
      scrubOpts,
    );
    const keys = dedupeKeywords(
      [clanName, '家族', '祖上', '旁系', '老一辈', ...(freqProfile.addInvestigateKeys ? INVESTIGATE_KEYWORDS : [])],
      scrubOpts,
    );
    pushEntry({
      key: keys,
      comment: scrubText(`${MANAGED_COMMENT_PREFIX}·世家] ${clanName}现状与脉络`, Infinity, scrubOpts),
      content: body,
      constant: false,
      order: 124,
      disable: isOff,
      probability: isOff ? 0 : freqProfile.greenProb,
      group: '',
      entryKind: 'clan',
    });
  }

  // 3. 独立后人条目（绿灯，严禁改写预设人物）
  const descList = isCompact ? (canon?.descendants || []).slice(0, 4) : (canon?.descendants || []);
  for (const desc of descList) {
    const dName = scrubText(desc.name || '', Infinity, scrubOpts);
    if (!dName) continue;
    const places = (desc.encounterPlaces || []).join('、');
    const body = scrubText(
      `【独立可遇人物·非原卡预设】${dName}（${desc.gender || ''}${desc.ageHint ? `，${desc.ageHint}` : ''}，${desc.occupation || '本地普通人'}；认知：${desc.awarenessLabel || '略有耳闻'}）。${desc.personaHook || ''}${places ? `常在${places}一带偶遇。` : ''}`,
      greenLimit,
      scrubOpts,
    );
    const keys = dedupeKeywords(
      [dName, ...(desc.keywords || []), ...(desc.encounterPlaces || []), ...(freqProfile.addInvestigateKeys ? INVESTIGATE_KEYWORDS : [])],
      scrubOpts,
    );
    pushEntry({
      key: keys,
      comment: scrubText(`${MANAGED_COMMENT_PREFIX}·后人] ${dName}`, Infinity, scrubOpts),
      content: body,
      constant: false,
      order: 126,
      disable: isOff,
      probability: isOff ? 0 : freqProfile.greenProb,
      group: '',
      entryKind: 'descendant',
    });
  }

  // 4. 地标演化条目（绿灯，按当前 cardId 优先取 cardAngles）
  const placeList = isCompact ? (canon?.placeEvolutions || []).slice(0, 5) : (canon?.placeEvolutions || []);
  for (const place of placeList) {
    const pName = scrubText(place.modernName || '', Infinity, scrubOpts);
    if (!pName) continue;
    const angle = cardId && place.cardAngles?.[cardId] ? place.cardAngles[cardId] : '';
    const body = scrubText(
      `【旧迹地标·${pName}】${angle || place.description || ''}仅作环境风貌参考。`,
      greenLimit,
      scrubOpts,
    );
    const keys = dedupeKeywords(
      [pName, ...(place.keywords || []), ...(freqProfile.addInvestigateKeys ? INVESTIGATE_KEYWORDS : [])],
      scrubOpts,
    );
    pushEntry({
      key: keys,
      comment: scrubText(`${MANAGED_COMMENT_PREFIX}·山河] ${pName}`, Infinity, scrubOpts),
      content: body,
      constant: false,
      order: 130,
      disable: isOff,
      probability: isOff ? 0 : freqProfile.greenProb,
      group: '',
      entryKind: 'place',
    });
  }

  // 5. 器物与《浮生录》风化条目（区分 public 与 sealed）
  const relicList = isCompact ? (canon?.relicEvolutions || []).slice(0, 5) : (canon?.relicEvolutions || []);
  for (const relic of relicList) {
    const rName = scrubText(relic.name || '', Infinity, scrubOpts);
    if (!rName) continue;
    const isSealed = relic.visibility === 'sealed' && !unlockedSet.has(relic.id) && !unlockedSet.has(relic.sourceRelicId);
    const hasClues = Boolean((relic.keywords && relic.keywords.length > 0) || relic.unlockHint);
    let entryDisable = isOff;
    let entryProb = isOff ? 0 : freqProfile.greenProb;

    if (isSealed) {
      if (isOff) {
        entryDisable = true;
        entryProb = 0;
      } else if (effectiveFrequency === 'faint' || effectiveFrequency === 'natural') {
        entryDisable = true;
        entryProb = 0;
      } else if (effectiveFrequency === 'fated') {
        entryDisable = !hasClues;
        entryProb = hasClues ? freqProfile.sealedProb : 0;
      } else if (effectiveFrequency === 'investigate') {
        entryDisable = false;
        entryProb = freqProfile.sealedProb;
      }
    }

    const body = scrubText(
      isSealed
        ? `【密封旧物线索·${rName}】${relic.weatheringNote || '旧物尚在密封状态，仅留外观与传闻痕迹。'}（解锁线索：${relic.unlockHint || '待后续机缘或特定考据触发，切勿提前剧透密封内情，不直接发放物品或改写变量'}）`
        : `【旧物与浮生残迹·${rName}】${relic.weatheringNote || ''}${relic.discoveryHook || ''}（仅作叙事线索，不直接发放物品或改写变量）`,
      greenLimit,
      scrubOpts,
    );
    const keys = dedupeKeywords(
      [rName, ...(relic.keywords || []), ...(isSealed && relic.unlockHint ? [relic.unlockHint] : []), ...(freqProfile.addInvestigateKeys ? INVESTIGATE_KEYWORDS : [])],
      scrubOpts,
    );
    pushEntry({
      key: keys,
      comment: scrubText(`${MANAGED_COMMENT_PREFIX}·${isSealed ? '密封' : '器物'}] ${rName}`, Infinity, scrubOpts),
      content: body,
      constant: false,
      order: isSealed ? 138 : 134,
      disable: entryDisable,
      probability: entryProb,
      group: '',
      entryKind: isSealed ? 'sealed_relic' : 'relic',
    });
  }

  // 6. 民间传说与历史争议（绿灯）
  const folkList = isCompact ? (canon?.folkloreAndDisputes || []).slice(0, 3) : (canon?.folkloreAndDisputes || []);
  for (const folk of folkList) {
    const fTitle = scrubText(folk.title || '', Infinity, scrubOpts);
    if (!fTitle) continue;
    const body = scrubText(
      `【民间传闻与争议·${fTitle}】官修说法：${folk.officialVersion || '记载简略'}；民间/网络说法：${folk.popularVersion || '众说纷纭'}。`,
      greenLimit,
      scrubOpts,
    );
    const keys = dedupeKeywords(
      [fTitle, ...(folk.keywords || []), ...(freqProfile.addInvestigateKeys ? INVESTIGATE_KEYWORDS : [])],
      scrubOpts,
    );
    pushEntry({
      key: keys,
      comment: scrubText(`${MANAGED_COMMENT_PREFIX}·传闻] ${fTitle}`, Infinity, scrubOpts),
      content: body,
      constant: false,
      order: 136,
      disable: isOff,
      probability: isOff ? 0 : freqProfile.greenProb,
      group: '',
      entryKind: 'folklore',
    });
  }

  const allList = Object.values(entries);
  const activeCount = allList.filter((e) => !e.disable).length;
  const blueCount = allList.filter((e) => !e.disable && e.constant).length;

  return {
    entries,
    meta: {
      canonKey,
      sourceSeal,
      requestedFrequency: reqFreq,
      effectiveFrequency,
      lengthMode: isCompact ? 'compact' : 'unlimited',
      globalMuted: !allowCrossEraHistory || originalWorld,
      totalEntries: allList.length,
      activeEntries: activeCount,
      blueEntries: blueCount,
      compiledAt: Date.now(),
    },
  };
}

/**
 * 判断一条世界书条目是否为金河托管条目
 */
export function isManagedJinheEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const comment = String(entry.comment || '');
  return entry.extensions?.jinhe_managed === true && comment.startsWith(MANAGED_COMMENT_PREFIX);
}

/**
 * 模式 B1：无损追加托管条目到已有玩家聊天世界书
 * - 逐字节保留全部非金河托管条目及其原始 uid；
 * - 仅替换同 canonKey 的旧托管条目，为新条目分配不冲突的 uid。
 */
export function mergeManagedEntriesIntoWorldbook(existingBook, compiledBook, canonKey = '') {
  const baseEntries = existingBook && typeof existingBook === 'object' && existingBook.entries && typeof existingBook.entries === 'object'
    ? existingBook.entries
    : {};
  const mergedEntries = {};
  let maxUid = -1;

  for (const [k, rawEntry] of Object.entries(baseEntries)) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    if (isManagedJinheEntry(rawEntry)) {
      if (!canonKey || rawEntry.extensions?.jinhe_canon_key === canonKey) {
        continue;
      }
    }
    const cloned = JSON.parse(JSON.stringify(rawEntry));
    mergedEntries[k] = cloned;
    const numericUid = Number(cloned.uid);
    if (Number.isInteger(numericUid) && numericUid > maxUid) maxUid = numericUid;
    const keyNum = Number(k);
    if (Number.isInteger(keyNum) && keyNum > maxUid) maxUid = keyNum;
  }

  const incoming = compiledBook?.entries && typeof compiledBook.entries === 'object'
    ? Object.values(compiledBook.entries)
    : [];
  let nextUid = maxUid + 1;
  for (const item of incoming) {
    const copy = JSON.parse(JSON.stringify(item));
    copy.uid = nextUid;
    mergedEntries[String(nextUid)] = copy;
    nextUid += 1;
  }

  const baseCopy = existingBook && typeof existingBook === 'object' ? JSON.parse(JSON.stringify(existingBook)) : {};
  return {
    ...baseCopy,
    entries: mergedEntries,
  };
}

/**
 * 模式 B1 忘碑/卸载：精准移除金河托管条目，玩家原条目逐字节保留
 */
export function stripManagedEntriesFromWorldbook(existingBook, { canonKey = null } = {}) {
  const baseEntries = existingBook && typeof existingBook === 'object' && existingBook.entries && typeof existingBook.entries === 'object'
    ? existingBook.entries
    : {};
  const nextEntries = {};
  let removedCount = 0;
  let preservedCount = 0;

  for (const [k, rawEntry] of Object.entries(baseEntries)) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const isManaged = isManagedJinheEntry(rawEntry);
    const matchCanon = !canonKey || rawEntry.extensions?.jinhe_canon_key === canonKey;
    if (isManaged && matchCanon) {
      removedCount += 1;
      continue;
    }
    nextEntries[k] = JSON.parse(JSON.stringify(rawEntry));
    preservedCount += 1;
  }

  const baseCopy = existingBook && typeof existingBook === 'object' ? JSON.parse(JSON.stringify(existingBook)) : {};
  return {
    book: { ...baseCopy, entries: nextEntries },
    removedCount,
    preservedCount,
  };
}

function deterministicRoll100(seedStr) {
  let h = 2166136261;
  const s = String(seedStr || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100;
}

/**
 * 模式 B2：插件内置蓝绿灯引擎求值器（供 context_radar.js 调用）
 */
export function evaluateBuiltinWorldbookEntries(
  compiledBook,
  {
    recentText = '',
    placeName = '',
    seed = '',
    maxItems = 2,
    maxChars = 240,
    allowCrossEraHistory = true,
    originalWorld = false,
    frequency = 'natural',
    visibility = null,
    luanhongSealed = false,
  } = {},
) {
  if (!allowCrossEraHistory || originalWorld || frequency === 'off' || !compiledBook?.entries) {
    return { items: [], promptText: '', chars: 0 };
  }
  if (compiledBook.meta?.effectiveFrequency === 'off') {
    return { items: [], promptText: '', chars: 0 };
  }

  const haystack = `${placeName || ''} ${recentText || ''}`.toLowerCase();
  const candidates = [];

  for (const entry of Object.values(compiledBook.entries)) {
    if (!entry || entry.disable) continue;
    const prob = Number(entry.probability ?? 100);
    if (prob <= 0) continue;

    let matched = false;
    let score = 0;
    if (entry.constant) {
      matched = true;
      score = 50;
    } else {
      const keys = Array.isArray(entry.key) ? entry.key : [];
      for (const kw of keys) {
        if (!kw) continue;
        if (haystack.includes(String(kw).toLowerCase())) {
          matched = true;
          score += kw.length >= 3 ? 30 : 15;
        }
      }
    }
    if (!matched) continue;

    if (prob < 100) {
      const roll = deterministicRoll100(`${seed}::${entry.uid}::${entry.comment}`);
      if (roll >= prob) continue;
    }
    candidates.push({ entry, score: score + (entry.constant ? 10 : 20) });
  }

  candidates.sort((a, b) => b.score - a.score);

  const effMaxItems = !Number.isFinite(Number(maxItems)) || Number(maxItems) <= 0 ? Infinity : Number(maxItems);
  const effMaxChars = !Number.isFinite(Number(maxChars)) || Number(maxChars) <= 0 ? Infinity : Number(maxChars);

  const items = [];
  let chars = 0;
  for (const c of candidates) {
    if (items.length >= effMaxItems) break;
    const label = scrubText(c.entry.comment || '金河史志', 32, { luanhongSealed, visibility });
    const bodyLimit = Number.isFinite(effMaxChars) ? Math.min(MAX_GREEN_ENTRY_CHARS, effMaxChars) : Infinity;
    const body = scrubText(c.entry.content || '', bodyLimit, { luanhongSealed, visibility });
    const line = `· [${label}] ${body}`;
    if (chars + line.length > effMaxChars) {
      if (items.length === 0) {
        const clipped = Number.isFinite(effMaxChars) ? line.slice(0, effMaxChars) : line;
        items.push({
          ruleId: 'annals.builtin_wb.v1',
          entityId: `wb.${c.entry.extensions?.jinhe_canon_key || 'canon'}.${c.entry.uid}`,
          kind: 'annals_builtin',
          sourceLabel: label,
          rendered: clipped,
          score: c.score,
        });
        chars += clipped.length;
      }
      break;
    }
    items.push({
      ruleId: 'annals.builtin_wb.v1',
      entityId: `wb.${c.entry.extensions?.jinhe_canon_key || 'canon'}.${c.entry.uid}`,
      kind: 'annals_builtin',
      sourceLabel: label,
      rendered: line,
      score: c.score,
    });
    chars += line.length;
  }

  const promptText = items.length > 0
    ? `[金河史志·内置蓝绿灯背景，仅作叙事氛围与偶遇参考，不具改写变量效力]\n${items.map((i) => i.rendered).join('\n')}`
    : '';

  return { items, promptText, chars };
}
