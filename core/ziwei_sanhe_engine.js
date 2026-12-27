/**
 * 金河宇宙 OS 7.0 · S5b 天机阁纯计算排盘引擎（纯浏览器 ESM，零界面依赖，懒加载）
 *
 * 设计红线：
 * 1. 纯计算无 DOM / 无网络 / 无模型依赖，100% 本地三合派紫微斗数（严禁八字）；
 * 2. 出生事实与人物身份/展示彻底分离，按「归一化输入 + 历表版本 + 规则版本」缓存只读本命盘；
 * 3. 空宫借看只作只读参考标记（borrowedOppositeStars），绝不复制实体星曜；
 * 4. 大限与流年作为独立观察层，绝不改写本命盘、绝不互相覆盖不同层四化；
 * 5. 出生时辰不确切（date_only）输出 12 时辰差异候选，不伪造唯一判词；
 * 6. 千人批量计算支持分片让出主线程、取消即停不回写、快速切聊过期丢弃与游标恢复。
 */

import { EARTHLY_BRANCHES } from './unified_clock.js';
import {
  getLunarYearTable,
  HEAVENLY_STEMS,
  LUNAR_CALENDAR_VERSION,
  normalizeZiweiBirthMoment,
} from './lunar_calendar_offline.js';
import {
  buildDecadalSpans,
  getPalaceStemIndex,
  getSanFangSiZhengBranches,
  HUOXING_ZI_START_BY_YEAR_BRANCH,
  LINGXING_ZI_START_BY_YEAR_BRANCH,
  lookupStarBrightness,
  lookupTianfuBranch,
  lookupWuxingJu,
  lookupZiweiBranch,
  LUCUN_BY_YEAR_STEM,
  MING_GONG_TABLE_12x12,
  resolveDecadalDirection,
  SANHE_RULE_LOCK_V1,
  SANHE_TABLES_MANIFEST,
  SHEN_GONG_TABLE_12x12,
  SIHUA_TABLE_V1,
  TIANFU_SERIES_STARS,
  TIANKUI_BY_YEAR_STEM,
  TIANMA_BY_YEAR_BRANCH,
  TIANYUE_BY_YEAR_STEM,
  TWELVE_PALACE_NAMES,
  ZIWEI_SERIES_STARS,
} from './ziwei_sanhe_tables.js';

export const ZIWEI_ENGINE_VERSION = 'jinhe.ziwei_engine.v1';

const DEFAULT_CACHE_MAX = 512;

export function createZiweiChartCache(maxEntries = DEFAULT_CACHE_MAX) {
  const cacheMap = new Map();
  let hits = 0;
  let misses = 0;
  return {
    get(key) {
      if (!cacheMap.has(key)) {
        misses += 1;
        return null;
      }
      hits += 1;
      const val = cacheMap.get(key);
      // LRU refresh
      cacheMap.delete(key);
      cacheMap.set(key, val);
      return val;
    },
    set(key, value) {
      if (cacheMap.has(key)) cacheMap.delete(key);
      else if (cacheMap.size >= maxEntries) {
        const oldestKey = cacheMap.keys().next().value;
        cacheMap.delete(oldestKey);
      }
      cacheMap.set(key, value);
    },
    clear() {
      cacheMap.clear();
      hits = 0;
      misses = 0;
    },
    stats() {
      return { size: cacheMap.size, maxEntries, hits, misses };
    },
  };
}

const defaultChartCache = createZiweiChartCache();

export function getDefaultZiweiChartCache() {
  return defaultChartCache;
}

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') deepFreeze(val);
  }
  return obj;
}

/**
 * 反向构造某个天干下的「星名 -> 化象」映射表（如 { 廉贞: '禄', 破军: '权', ... }）
 */
export function buildSihuaStarMap(stemChar) {
  const row = SIHUA_TABLE_V1[stemChar];
  if (!row) return Object.freeze({});
  return Object.freeze({
    [row.禄]: '禄',
    [row.权]: '权',
    [row.科]: '科',
    [row.忌]: '忌',
  });
}

/**
 * 构建确定性缓存键（与人物身份/昵称无关，绑定输入与规则/历表版本）
 */
export function buildChartCacheKey({
  ruleVersion = SANHE_RULE_LOCK_V1.ruleVersion,
  calendarVersion = LUNAR_CALENDAR_VERSION,
  effectiveDayNumber,
  shichenIndex,
  ziBoundaryRule = 'civil_midnight',
  leapMonthRule = 'split_15_16',
  direction = null,
}) {
  return [
    ruleVersion,
    calendarVersion,
    `d:${effectiveDayNumber}`,
    `s:${shichenIndex}`,
    `z:${ziBoundaryRule}`,
    `l:${leapMonthRule}`,
    `dir:${direction === null ? 'none' : direction}`,
  ].join('|');
}

/**
 * 按归一化后的农历参数组装 12 宫本命盘（纯计算，无缓存包装）
 */
function assembleNatalChartCore({ normalized, gender = null, explicitDirection = null, ruleVersion }) {
  const r = normalized.resolved;
  const shichenIndex = normalized.shichen.shichenIndex;
  const mingBranch = MING_GONG_TABLE_12x12[r.effectiveLunarMonth - 1][shichenIndex];
  const shenBranch = SHEN_GONG_TABLE_12x12[r.effectiveLunarMonth - 1][shichenIndex];

  const mingStemIndex = getPalaceStemIndex(r.yearStemIndex, mingBranch);
  const wuxingJu = lookupWuxingJu(mingStemIndex, mingBranch);
  const ziweiBranch = lookupZiweiBranch(wuxingJu.juNumber, r.lunarDay);
  const tianfuBranch = lookupTianfuBranch(ziweiBranch);

  const dirInfo = resolveDecadalDirection({
    isYangYear: r.isYangYear,
    gender,
    explicitDirection,
  });
  const decadalSpans = buildDecadalSpans(mingBranch, wuxingJu.juNumber, dirInfo.direction);
  const natalSihuaMap = buildSihuaStarMap(r.yearStem);

  // 初始化 12 地支容器（0=子..11=亥）
  const branchBuckets = Array.from({ length: 12 }, (_, b) => {
    const stemIndex = getPalaceStemIndex(r.yearStemIndex, b);
    const palaceOffset = (mingBranch - b + 12) % 12;
    return {
      branchIndex: b,
      branch: EARTHLY_BRANCHES[b],
      stemIndex,
      stem: HEAVENLY_STEMS[stemIndex],
      ganZhi: `${HEAVENLY_STEMS[stemIndex]}${EARTHLY_BRANCHES[b]}`,
      palaceIndex: palaceOffset,
      palaceName: TWELVE_PALACE_NAMES[palaceOffset],
      isMingPalace: b === mingBranch,
      isShenPalace: b === shenBranch,
      majorStars: [],
      auxStars: [],
      sanFangSiZheng: getSanFangSiZhengBranches(b),
    };
  });

  function placeStar(branchIndex, starName, category) {
    const b = ((branchIndex % 12) + 12) % 12;
    const starObj = {
      name: starName,
      category,
      brightness: lookupStarBrightness(starName, b),
      natalSihua: natalSihuaMap[starName] || null,
    };
    if (category === 'major') branchBuckets[b].majorStars.push(starObj);
    else branchBuckets[b].auxStars.push(starObj);
  }

  // 14 主星安星（紫微系 6 + 天府系 8）
  for (const s of ZIWEI_SERIES_STARS) {
    placeStar(ziweiBranch + s.offset, s.name, 'major');
  }
  for (const s of TIANFU_SERIES_STARS) {
    placeStar(tianfuBranch + s.offset, s.name, 'major');
  }

  // 14 辅煞杂曜安星
  const mIdx = r.effectiveLunarMonth - 1;
  placeStar(4 + mIdx, '左辅', 'aux');
  placeStar(10 - mIdx, '右弼', 'aux');
  placeStar(10 - shichenIndex, '文昌', 'aux');
  placeStar(4 + shichenIndex, '文曲', 'aux');
  placeStar(TIANKUI_BY_YEAR_STEM[r.yearStemIndex], '天魁', 'aux');
  placeStar(TIANYUE_BY_YEAR_STEM[r.yearStemIndex], '天钺', 'aux');

  const lucunBranch = LUCUN_BY_YEAR_STEM[r.yearStemIndex];
  placeStar(lucunBranch, '禄存', 'aux');
  placeStar(lucunBranch + 1, '擎羊', 'sha');
  placeStar(lucunBranch - 1, '陀罗', 'sha');
  placeStar(HUOXING_ZI_START_BY_YEAR_BRANCH[r.yearBranchIndex] + shichenIndex, '火星', 'sha');
  placeStar(LINGXING_ZI_START_BY_YEAR_BRANCH[r.yearBranchIndex] + shichenIndex, '铃星', 'sha');
  placeStar(11 - shichenIndex, '地空', 'sha');
  placeStar(11 + shichenIndex, '地劫', 'sha');
  placeStar(TIANMA_BY_YEAR_BRANCH[r.yearBranchIndex], '天马', 'aux');

  // 空宫借看只读参考（绝不把对宫主星复制到实体 majorStars）
  const palaces = branchBuckets.map((p) => {
    const isEmptyMajor = p.majorStars.length === 0;
    const opp = branchBuckets[p.sanFangSiZheng.opposite];
    return {
      ...p,
      isEmptyMajor,
      borrowedFromOpposite: isEmptyMajor && opp.majorStars.length > 0,
      borrowedOppositeStars:
        isEmptyMajor && opp.majorStars.length > 0
          ? opp.majorStars.map((s) => ({ ...s, borrowed: true, sourceBranchIndex: opp.branchIndex }))
          : [],
    };
  });

  const shenPalaceName = branchBuckets[shenBranch].palaceName;

  return deepFreeze({
    ok: true,
    engineVersion: ZIWEI_ENGINE_VERSION,
    ruleVersion,
    calendarVersion: LUNAR_CALENDAR_VERSION,
    trialOnly: SANHE_RULE_LOCK_V1.trialOnly,
    canBindOfficialCharacter: SANHE_RULE_LOCK_V1.canBindOfficialCharacter,
    tableFingerprints: SANHE_TABLES_MANIFEST.fingerprints,
    birthFact: {
      precision: normalized.precision,
      gregorian: normalized.gregorian,
      tzOffsetMinutes: normalized.tzOffsetMinutes,
      shichen: normalized.shichen,
      ziBoundaryRule: normalized.ziBoundaryRule,
      leapMonthRule: normalized.leapMonthRule,
      lunarYear: r.lunarYear,
      rawLunarMonth: r.rawLunarMonth,
      effectiveLunarMonth: r.effectiveLunarMonth,
      lunarDay: r.lunarDay,
      isLeapMonth: r.isLeapMonth,
      yearStemIndex: r.yearStemIndex,
      yearBranchIndex: r.yearBranchIndex,
      yearStem: r.yearStem,
      yearBranch: r.yearBranch,
      yearGanZhi: r.yearGanZhi,
      isYangYear: r.isYangYear,
      supportTier: r.supportTier,
      ruleComparison: normalized.ruleComparison,
    },
    core: {
      mingBranch,
      mingBranchLabel: EARTHLY_BRANCHES[mingBranch],
      mingGanZhi: branchBuckets[mingBranch].ganZhi,
      shenBranch,
      shenBranchLabel: EARTHLY_BRANCHES[shenBranch],
      shenAttachedPalace: shenPalaceName,
      wuxingJu,
      ziweiBranch,
      tianfuBranch,
      direction: dirInfo,
      natalSihua: SIHUA_TABLE_V1[r.yearStem],
    },
    decadalSpans,
    palacesByBranch: palaces,
    palacesByName: Object.fromEntries(palaces.map((p) => [p.palaceName, p])),
  });
}

/**
 * 出生时辰不确切（date_only）时，计算 12 时辰差异候选，不伪造唯一判词
 */
export function computeTwelveShichenCandidates(birthInput, options = {}) {
  const candidates = [];
  const uniqueMingSignatures = new Set();
  for (let s = 0; s < 12; s++) {
    const res = computeNatalChart(
      {
        ...birthInput,
        precision: 'shichen_only',
        shichenIndex: s,
        subPeriod: s === 0 ? 'early_zi' : 'normal',
      },
      options
    );
    if (res.ok) {
      const mingPalace = res.palacesByBranch[res.core.mingBranch];
      const sig = `${res.core.mingBranchLabel}:${mingPalace.majorStars.map((x) => x.name).join('+') || '空宫'}:${res.core.wuxingJu.juLabel}`;
      uniqueMingSignatures.add(sig);
      candidates.push({
        shichenIndex: s,
        shichenLabel: `${EARTHLY_BRANCHES[s]}时`,
        mingBranch: res.core.mingBranch,
        mingBranchLabel: res.core.mingBranchLabel,
        mingGanZhi: res.core.mingGanZhi,
        wuxingJu: res.core.wuxingJu.juLabel,
        mingMajorStars: mingPalace.majorStars.map((x) => x.name),
        borrowedFromOpposite: mingPalace.borrowedFromOpposite,
        chart: res,
      });
    }
  }
  return {
    ok: true,
    uncertainBirthTime: true,
    precision: 'date_only',
    candidateCount: candidates.length,
    distinctMingSignatureCount: uniqueMingSignatures.size,
    note: '出生时辰未知，提供十二时辰差异候选，不生成唯一正式判词。',
    candidates,
  };
}

/**
 * 主入口：计算三合派紫微本命盘（带只读缓存与精确度分流）
 */
export function computeNatalChart(birthInput = {}, options = {}) {
  const ruleVersion = options.ruleVersion || SANHE_RULE_LOCK_V1.ruleVersion;
  const cache = options.cache === false ? null : options.cache || defaultChartCache;

  const normalized = normalizeZiweiBirthMoment(birthInput);
  if (!normalized.ok) {
    return normalized;
  }

  if (normalized.needsTwelveShichenCandidates) {
    return computeTwelveShichenCandidates(birthInput, options);
  }

  const dirInfo = resolveDecadalDirection({
    isYangYear: normalized.resolved.isYangYear,
    gender: birthInput.gender ?? null,
    explicitDirection: birthInput.explicitDirection ?? null,
  });

  const cacheKey = buildChartCacheKey({
    ruleVersion,
    calendarVersion: normalized.calendarVersion,
    effectiveDayNumber: normalized.resolved.effectiveDayNumber,
    shichenIndex: normalized.shichen.shichenIndex,
    ziBoundaryRule: normalized.ziBoundaryRule,
    leapMonthRule: normalized.leapMonthRule,
    direction: dirInfo.direction,
  });

  if (cache) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return { ...cached, cacheHit: true, cacheKey };
    }
  }

  const chart = assembleNatalChartCore({
    normalized,
    gender: birthInput.gender ?? null,
    explicitDirection: birthInput.explicitDirection ?? null,
    ruleVersion,
  });

  if (cache) {
    cache.set(cacheKey, chart);
  }
  return { ...chart, cacheHit: false, cacheKey };
}

/**
 * 生成独立的大限与流年观察层（绝不修改本命盘，绝不覆盖本命四化，不自动加入未验流月流日）
 */
export function buildLuckObservationLayer(natalChart, { targetLunarYear }) {
  if (!natalChart || !natalChart.ok || !natalChart.core) {
    throw new Error('INVALID_NATAL_CHART');
  }
  const ty = Math.trunc(Number(targetLunarYear));
  const birthYear = natalChart.birthFact.lunarYear;
  const nominalAge = ty - birthYear + 1;
  const targetYearTable = getLunarYearTable(ty, natalChart.birthFact.tzOffsetMinutes);

  if (nominalAge < 1) {
    return deepFreeze({
      ok: true,
      targetLunarYear: ty,
      targetYearGanZhi: targetYearTable.ganZhi,
      nominalAge,
      preBirth: true,
      preLimit: true,
      decadalLayer: null,
      annualLayer: null,
      note: '查询年份早于出生农历年，尚未出生。',
    });
  }

  // 1. 大限层
  let decadalLayer = null;
  let preLimit = false;
  if (!natalChart.decadalSpans.ready) {
    decadalLayer = {
      status: 'direction_pending',
      note: natalChart.decadalSpans.preLimitNote,
    };
  } else if (nominalAge < natalChart.decadalSpans.firstLimitStartAge) {
    preLimit = true;
    decadalLayer = {
      status: 'pre_limit',
      firstLimitStartAge: natalChart.decadalSpans.firstLimitStartAge,
      note: natalChart.decadalSpans.preLimitNote,
    };
  } else {
    const activeSpan =
      natalChart.decadalSpans.spans.find((sp) => nominalAge >= sp.startAge && nominalAge <= sp.endAge) ||
      natalChart.decadalSpans.spans[natalChart.decadalSpans.spans.length - 1];
    const decPalace = natalChart.palacesByBranch[activeSpan.branchIndex];
    const decStem = decPalace.stem;
    decadalLayer = {
      status: 'active',
      spanIndex: activeSpan.index,
      startAge: activeSpan.startAge,
      endAge: activeSpan.endAge,
      mingBranchIndex: activeSpan.branchIndex,
      mingBranch: activeSpan.branch,
      stem: decStem,
      ganZhi: decPalace.ganZhi,
      sihua: SIHUA_TABLE_V1[decStem],
      sihuaByStar: buildSihuaStarMap(decStem),
      sanFangSiZheng: getSanFangSiZhengBranches(activeSpan.branchIndex),
    };
  }

  // 2. 流年层（流年命宫按太岁地支，四化按流年天干，独立于本命与大限四化）
  const annualBranch = targetYearTable.branchIndex;
  const annualStem = targetYearTable.stem;
  const annualLayer = {
    lunarYear: ty,
    stem: annualStem,
    branchIndex: annualBranch,
    branch: targetYearTable.branch,
    ganZhi: targetYearTable.ganZhi,
    mingBranchIndex: annualBranch,
    sihua: SIHUA_TABLE_V1[annualStem],
    sihuaByStar: buildSihuaStarMap(annualStem),
    sanFangSiZheng: getSanFangSiZhengBranches(annualBranch),
  };

  return deepFreeze({
    ok: true,
    targetLunarYear: ty,
    targetYearGanZhi: targetYearTable.ganZhi,
    nominalAge,
    preBirth: false,
    preLimit,
    layersIsolatedFromNatal: true,
    decadalLayer,
    annualLayer,
  });
}

/**
 * 千人批量排盘调度器（分片主动让出界面、可取消不回写、快速切聊过期丢弃、支持游标恢复）
 */
export function createZiweiBatchRunner({
  batchSize = 50,
  yieldFn = () => new Promise((resolve) => setTimeout(resolve, 0)),
  cache = defaultChartCache,
} = {}) {
  let activeSessionToken = 'default';

  return {
    setActiveSession(token) {
      activeSessionToken = String(token || 'default');
    },
    getActiveSession() {
      return activeSessionToken;
    },
    async runBatch({
      items = [],
      startIndex = 0,
      sessionToken = activeSessionToken,
      signal = null,
      onWriteResult = null,
    } = {}) {
      const results = [];
      let cursor = Math.max(0, Math.trunc(Number(startIndex) || 0));
      let batchesRun = 0;
      let cancelled = false;
      let staleSession = false;

      while (cursor < items.length) {
        if (signal?.aborted) {
          cancelled = true;
          break;
        }
        if (String(sessionToken) !== activeSessionToken) {
          staleSession = true;
          break;
        }

        const end = Math.min(items.length, cursor + batchSize);
        const batchOut = [];
        for (let i = cursor; i < end; i++) {
          if (signal?.aborted) {
            cancelled = true;
            break;
          }
          if (String(sessionToken) !== activeSessionToken) {
            staleSession = true;
            break;
          }
          const entry = items[i];
          const chart = computeNatalChart(entry.birthInput, { cache });
          batchOut.push({ id: entry.id ?? `item_${i}`, chart });
          cursor = i + 1;
        }

        // 取消或切聊后严禁回写过期批次结果
        if (cancelled || staleSession) {
          break;
        }

        for (const row of batchOut) {
          results.push(row);
          if (typeof onWriteResult === 'function') {
            onWriteResult(row);
          }
        }
        batchesRun += 1;

        if (cursor < items.length) {
          await yieldFn();
        }
      }

      return {
        completed: !cancelled && !staleSession && cursor >= items.length,
        cancelled,
        staleSession,
        processedCount: results.length,
        nextCursor: cursor,
        totalCount: items.length,
        batchesRun,
        results,
      };
    },
  };
}
