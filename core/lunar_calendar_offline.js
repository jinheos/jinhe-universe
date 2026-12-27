/**
 * 金河宇宙 OS 7.0 · S5a 离线超长基准农历引擎（无地球自转 ΔT 修正，纯浏览器 ESM）
 *
 * 设计红线与锁定口径：
 * 1. 纯原生浏览器 ESM，零网络请求、零外部运行依赖、零 Node API，绝不借用系统本地时区；
 * 2. 复接 core/unified_clock.js 的向前延伸公历整数日号（1970-01-01 = 0），支持公元前 1000 年（天文年 -999）
 *    至公元 3000 年（+3000），严格按作者决策「不做地球自转 ΔT 修正」，以东八区（UTC+8）民用日界定朔定气；
 * 3. 显式区分三份支持范围表（公历坐标范围、基准农历可换算范围、独立对照盘已核验范围），
 *    超界、无效闰月、小月 30 日一律抛出结构化错误，绝不静默平移年代或联网补算；
 * 4. 完整支持紫微三合 v1 口径与对照差异：
 *    - 定年：基准农历正月初一换年；
 *    - 子时：默认民用零点换日（23:00-23:59 用当日，00:00 换日），同步给出晚子换日对照差异；
 *    - 闰月：默认初一至十五按同名月、十六起按下一月（闰十二月后半取正月、生年不变），同步给出整月作次月对照差异。
 */

import {
  astroYearToHistorical,
  dayNumberToGregorian,
  DEFAULT_TZ_OFFSET_MINUTES,
  EARTHLY_BRANCHES,
  gregorianToDayNumber,
  minuteOfDayToShichen,
} from './unified_clock.js';

export const LUNAR_CALENDAR_VERSION = 'jinhe.offline_lunar_no_delta_t.v1';
export const LUNAR_LICENSE_NOTICE = 'Internal offline astronomy formula (Meeus mean-anomaly / no-DeltaT), MIT-compatible clean-room implementation.';

export const LUNAR_MIN_ASTRO_YEAR = -999; // 公元前 1000 年
export const LUNAR_MAX_ASTRO_YEAR = 3000; // 公元 3000 年

export const HEAVENLY_STEMS = Object.freeze([
  '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸',
]);

/**
 * 三份独立支持范围声明（03_统一历法与三合派紫微斗数.md §2.1）
 */
export const CALENDAR_SUPPORT_TIERS = Object.freeze({
  gregorianCoordinate: Object.freeze({
    id: 'proleptic_gregorian_day_number',
    minAstroYear: -9999,
    maxAstroYear: 9999,
    noYearZero: true,
    deltaTApplied: false,
    note: '向前延伸公历整数日号，玩家显示无公元 0 年。',
  }),
  lunarConversion: Object.freeze({
    id: LUNAR_CALENDAR_VERSION,
    minAstroYear: LUNAR_MIN_ASTRO_YEAR,
    maxAstroYear: LUNAR_MAX_ASTRO_YEAR,
    verifiedModernRange: Object.freeze({ minYear: 1901, maxYear: 2100, reference: 'HKO 1901-2100 交叉核验区（无 ΔT 东八区定朔定气）' }),
    extrapolatedHistoricalRange: Object.freeze({ minAstroYear: -999, maxAstroYear: 1900, status: 'extrapolated_no_delta_t' }),
    extrapolatedFutureRange: Object.freeze({ minAstroYear: 2101, maxAstroYear: 3000, status: 'extrapolated_no_delta_t' }),
    deltaTApplied: false,
    tzOffsetMinutes: DEFAULT_TZ_OFFSET_MINUTES,
    note: '超界明确拒绝；古代皇朝正式开卡前由作者确认是否采信无 ΔT 推算区或提供架空月表。',
  }),
  chartVerifiedRange: Object.freeze({
    ruleVersion: 'jinhe.sanhe.v1-trial',
    trialOnly: true,
    canBindOfficialCharacter: false,
    verifiedSampleSpan: '1901-2100 现代对照样盘 + 虚构皇朝试算样盘（明标试算，未绑定正式人物）',
  }),
});

const RAD = Math.PI / 180;
// Unix 1970-01-01 00:00 UTC 对应的儒略日 JD = 2440587.5
const JD_UNIX_EPOCH = 2440587.5;
const J2000_JD = 2451545.0;

/**
 * 儒略日（UTC）→ 东八区（或指定固定偏移）当地整数日号（1970-01-01 = 0）
 */
function jdUtcToLocalDayNumber(jdUtc, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  return Math.floor(jdUtc - JD_UNIX_EPOCH + tzOffsetMinutes / 1440);
}

/**
 * 太阳视黄经（度，[0, 360)），基于 Meeus 低误差精简公式（无 ΔT 修正，直接以 JD_UTC 作为 T）
 */
export function solarLongitudeDeg(jdUtc) {
  const T = (jdUtc - J2000_JD) / 36525;
  const T2 = T * T;
  const L0 = (280.46646 + 36000.76983 * T + 0.0003032 * T2) % 360;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T2) % 360;
  const Mr = M * RAD;
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T2) * Math.sin(Mr) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * Mr) +
    0.000289 * Math.sin(3 * Mr);
  const omega = (125.04 - 1934.136 * T) * RAD;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega);
  return ((lambda % 360) + 360) % 360;
}

/**
 * 太阳黄经所在 30° 中气/节气段索引（0: 0°春分..30°, ..., 9: 270°冬至..300°, 11: 330°..360°）
 */
function majorSolarTermIndex(jdUtc) {
  return Math.floor(solarLongitudeDeg(jdUtc) / 30);
}

/**
 * 计算第 k 次朔（New Moon，k=0 为 2000-01-06 附近）的儒略日（UTC，无 ΔT）
 * 基于 Meeus《Astronomical Algorithms》Ch.49 新月公式
 */
export function newMoonJdUtc(k) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;

  let JDE =
    2451550.09766 +
    29.530588861 * k +
    0.00015437 * T2 -
    0.000000150 * T3 +
    0.00000000073 * T4;

  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = (2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3) * RAD;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * RAD;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * RAD;
  const Omega = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * RAD;

  const corr =
    -0.40720 * Math.sin(Mp) +
    0.17241 * E * Math.sin(M) +
    0.01608 * Math.sin(2 * Mp) +
    0.01039 * Math.sin(2 * F) +
    0.00739 * E * Math.sin(Mp - M) -
    0.00514 * E * Math.sin(Mp + M) +
    0.00208 * E * E * Math.sin(2 * M) -
    0.00111 * Math.sin(Mp - 2 * F) -
    0.00057 * Math.sin(Mp + 2 * F) +
    0.00056 * E * Math.sin(2 * Mp + M) -
    0.00042 * Math.sin(3 * Mp) +
    0.00042 * E * Math.sin(M + 2 * F) +
    0.00038 * E * Math.sin(M - 2 * F) -
    0.00024 * E * Math.sin(2 * Mp - M) -
    0.00017 * Math.sin(Omega) -
    0.00007 * Math.sin(Mp + 2 * M) +
    0.00004 * Math.sin(2 * Mp - 2 * F) +
    0.00004 * Math.sin(3 * M) +
    0.00003 * Math.sin(Mp + M - 2 * F) +
    0.00003 * Math.sin(2 * Mp + 2 * F) -
    0.00003 * Math.sin(Mp + M + 2 * F) +
    0.00003 * Math.sin(Mp - M + 2 * F) -
    0.00002 * Math.sin(Mp - M - 2 * F) -
    0.00002 * Math.sin(3 * Mp + M) +
    0.00002 * Math.sin(4 * Mp);

  // 行星摄动项（Ch.49 A1..A5 主项，提升临界日准确度）
  const A1 = (299.77 + 0.107408 * k - 0.009173 * T2) * RAD;
  const A2 = (251.88 + 0.016321 * k) * RAD;
  const A3 = (251.83 + 26.651886 * k) * RAD;
  const A4 = (349.42 + 36.412478 * k) * RAD;
  const A5 = (84.66 + 18.206239 * k) * RAD;
  const planetary =
    0.000325 * Math.sin(A1) +
    0.000165 * Math.sin(A2) +
    0.000164 * Math.sin(A3) +
    0.000126 * Math.sin(A4) +
    0.000110 * Math.sin(A5);

  return JDE + corr + planetary;
}

/**
 * 求指定天文年冬至（太阳黄经 270°）的当地日号（牛顿迭代，收敛到 1 秒内）
 */
function winterSolsticeLocalDay(astroYear, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  // 粗估：该年 12 月 21 日中午 UTC
  let jd = gregorianToDayNumber(astroYear, 12, 21) + JD_UNIX_EPOCH + 0.5;
  for (let i = 0; i < 6; i++) {
    const lon = solarLongitudeDeg(jd);
    let diff = 270 - lon;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    jd += (diff / 360) * 365.2422;
    if (Math.abs(diff) < 1e-6) break;
  }
  return jdUtcToLocalDayNumber(jd, tzOffsetMinutes);
}

/**
 * 找到当地日号 <= targetDay 的最大朔月序数 k 及对应当地日号
 */
function findNewMoonOnOrBefore(targetDay, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const approxJd = targetDay + JD_UNIX_EPOCH - tzOffsetMinutes / 1440 + 0.5;
  let k = Math.floor((approxJd - 2451550.09766) / 29.530588861);
  while (jdUtcToLocalDayNumber(newMoonJdUtc(k + 1), tzOffsetMinutes) <= targetDay) {
    k += 1;
  }
  while (jdUtcToLocalDayNumber(newMoonJdUtc(k), tzOffsetMinutes) > targetDay) {
    k -= 1;
  }
  return { k, dayNumber: jdUtcToLocalDayNumber(newMoonJdUtc(k), tzOffsetMinutes) };
}

/**
 * 判断以当地日号 startDay..endDay-1 为边界的朔望月是否不含中气
 * 中气对应太阳黄经 0°, 30°, 60°, ..., 330°（按东八区当日 00:00 到次朔当日 00:00 跨段判定）
 */
function monthHasNoMajorSolarTerm(startDay, endDay, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const jdStart = startDay + JD_UNIX_EPOCH - tzOffsetMinutes / 1440;
  const jdEnd = endDay + JD_UNIX_EPOCH - tzOffsetMinutes / 1440;
  const idxStart = majorSolarTermIndex(jdStart);
  const idxEnd = majorSolarTermIndex(jdEnd);
  return idxStart === idxEnd;
}

const suiCache = new Map();
const lunarYearCache = new Map();

/**
 * 构建一个「岁」（从上一年冬至所在十一月到当年冬至所在十一月前）的月序列
 */
function buildSuiMonths(astroYear, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const cacheKey = `${astroYear}@${tzOffsetMinutes}`;
  if (suiCache.has(cacheKey)) return suiCache.get(cacheKey);

  const wsPrev = winterSolsticeLocalDay(astroYear - 1, tzOffsetMinutes);
  const wsCurr = winterSolsticeLocalDay(astroYear, tzOffsetMinutes);
  const nmPrev = findNewMoonOnOrBefore(wsPrev, tzOffsetMinutes);
  const nmCurr = findNewMoonOnOrBefore(wsCurr, tzOffsetMinutes);

  const count = nmCurr.k - nmPrev.k; // 12 或 13
  const starts = [];
  for (let i = 0; i <= count; i++) {
    starts.push(jdUtcToLocalDayNumber(newMoonJdUtc(nmPrev.k + i), tzOffsetMinutes));
  }

  let leapIdx = -1;
  if (count === 13) {
    // 两个冬至月之间有 13 个月，首个不含中气的月（跳过下标 0 的冬至月）为闰月
    for (let i = 1; i < count; i++) {
      if (monthHasNoMajorSolarTerm(starts[i], starts[i + 1], tzOffsetMinutes)) {
        leapIdx = i;
        break;
      }
    }
    if (leapIdx === -1) leapIdx = 1;
  }

  const months = [];
  let monthNum = 11;
  let yearOfMonth = astroYear - 1;
  for (let i = 0; i < count; i++) {
    const startDay = starts[i];
    const endDay = starts[i + 1];
    const days = endDay - startDay;
    if (i === leapIdx) {
      // 闰月沿用前一个月的月序与年份
      const prev = months[months.length - 1];
      months.push({
        lunarYear: prev.lunarYear,
        lunarMonth: prev.lunarMonth,
        isLeap: true,
        startDay,
        endDay,
        days,
      });
    } else {
      months.push({
        lunarYear: yearOfMonth,
        lunarMonth: monthNum,
        isLeap: false,
        startDay,
        endDay,
        days,
      });
      monthNum += 1;
      if (monthNum > 12) {
        monthNum = 1;
        yearOfMonth += 1;
      }
    }
  }

  const result = Object.freeze({ astroYear, count, leapIdx, months: Object.freeze(months) });
  suiCache.set(cacheKey, result);
  return result;
}

/**
 * 构建指定农历年（正月初一至腊月最后一日）的完整月表
 */
export function getLunarYearTable(lunarAstroYear, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const y = Math.trunc(Number(lunarAstroYear));
  if (!Number.isFinite(y) || y < LUNAR_MIN_ASTRO_YEAR || y > LUNAR_MAX_ASTRO_YEAR) {
    throw new Error(`LUNAR_YEAR_OUT_OF_RANGE:${lunarAstroYear}:supported[${LUNAR_MIN_ASTRO_YEAR}..${LUNAR_MAX_ASTRO_YEAR}]`);
  }
  const cacheKey = `${y}@${tzOffsetMinutes}`;
  if (lunarYearCache.has(cacheKey)) return lunarYearCache.get(cacheKey);

  const suiCurr = buildSuiMonths(y, tzOffsetMinutes);
  const suiNext = buildSuiMonths(y + 1, tzOffsetMinutes);
  const months = [
    ...suiCurr.months.filter((m) => m.lunarYear === y),
    ...suiNext.months.filter((m) => m.lunarYear === y),
  ];

  const leapMonthObj = months.find((m) => m.isLeap) || null;
  const yearStartDay = months[0].startDay;
  const yearEndDay = months[months.length - 1].endDay - 1;
  const totalDays = yearEndDay - yearStartDay + 1;

  // 干支：基准公元 1984 = 甲子年（index 0）
  const stemIndex = (((y - 4) % 10) + 10) % 10;
  const branchIndex = (((y - 4) % 12) + 12) % 12;

  const table = Object.freeze({
    lunarYear: y,
    historicalYear: astroYearToHistorical(y),
    stemIndex,
    branchIndex,
    stem: HEAVENLY_STEMS[stemIndex],
    branch: EARTHLY_BRANCHES[branchIndex],
    ganZhi: `${HEAVENLY_STEMS[stemIndex]}${EARTHLY_BRANCHES[branchIndex]}`,
    isYangYear: stemIndex % 2 === 0,
    leapMonth: leapMonthObj ? leapMonthObj.lunarMonth : 0,
    yearStartDay,
    yearEndDay,
    totalDays,
    months: Object.freeze(months.map((m) => Object.freeze({ ...m }))),
    supportTier:
      y >= 1901 && y <= 2100 ? 'verified_modern_1901_2100' : 'extrapolated_no_delta_t',
  });
  lunarYearCache.set(cacheKey, table);
  return table;
}

/**
 * 整数日号 → 基准农历日期
 */
export function dayNumberToLunar(dayNumber, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const d = Math.trunc(Number(dayNumber));
  if (!Number.isFinite(d)) throw new Error('INVALID_DAY_NUMBER');
  const g = dayNumberToGregorian(d);
  if (g.astroYear < LUNAR_MIN_ASTRO_YEAR || g.astroYear > LUNAR_MAX_ASTRO_YEAR) {
    throw new Error(`LUNAR_DATE_OUT_OF_RANGE:${g.isoLike}:supported[${LUNAR_MIN_ASTRO_YEAR}..${LUNAR_MAX_ASTRO_YEAR}]`);
  }

  // 农历年可能等于 g.astroYear 或 g.astroYear - 1（公历 1-2 月春节前）
  let yearTable = getLunarYearTable(g.astroYear, tzOffsetMinutes);
  if (d < yearTable.yearStartDay) {
    yearTable = getLunarYearTable(g.astroYear - 1, tzOffsetMinutes);
  } else if (d > yearTable.yearEndDay) {
    yearTable = getLunarYearTable(g.astroYear + 1, tzOffsetMinutes);
  }

  const m = yearTable.months.find((x) => d >= x.startDay && d < x.endDay);
  if (!m) {
    throw new Error(`LUNAR_MONTH_RESOLUTION_FAILED:${d}`);
  }
  const lunarDay = d - m.startDay + 1;
  return {
    dayNumber: d,
    gregorian: g,
    lunarYear: yearTable.lunarYear,
    historicalYear: yearTable.historicalYear,
    lunarMonth: m.lunarMonth,
    lunarDay,
    isLeapMonth: m.isLeap,
    monthDays: m.days,
    yearStemIndex: yearTable.stemIndex,
    yearBranchIndex: yearTable.branchIndex,
    yearStem: yearTable.stem,
    yearBranch: yearTable.branch,
    yearGanZhi: yearTable.ganZhi,
    isYangYear: yearTable.isYangYear,
    calendarVersion: LUNAR_CALENDAR_VERSION,
    supportTier: yearTable.supportTier,
    tzOffsetMinutes,
  };
}

/**
 * 公历年月日 → 基准农历日期
 */
export function gregorianToLunar(astroYear, month, day, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const y = Math.trunc(Number(astroYear));
  if (y < LUNAR_MIN_ASTRO_YEAR || y > LUNAR_MAX_ASTRO_YEAR) {
    throw new Error(`LUNAR_DATE_OUT_OF_RANGE:${astroYear}-${month}-${day}:supported[${LUNAR_MIN_ASTRO_YEAR}..${LUNAR_MAX_ASTRO_YEAR}]`);
  }
  const dayNumber = gregorianToDayNumber(y, month, day);
  return dayNumberToLunar(dayNumber, tzOffsetMinutes);
}

/**
 * 基准农历年月日（含闰月标记）→ 公历日期与整数日号
 */
export function lunarToGregorian(lunarAstroYear, lunarMonth, lunarDay, isLeapMonth = false, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const y = Math.trunc(Number(lunarAstroYear));
  const m = Math.trunc(Number(lunarMonth));
  const d = Math.trunc(Number(lunarDay));
  if (!Number.isInteger(m) || m < 1 || m > 12) {
    throw new Error(`INVALID_LUNAR_MONTH:${lunarMonth}`);
  }
  const yearTable = getLunarYearTable(y, tzOffsetMinutes);
  const target = yearTable.months.find((x) => x.lunarMonth === m && x.isLeap === Boolean(isLeapMonth));
  if (!target) {
    throw new Error(`INVALID_LUNAR_LEAP_OR_MONTH:${y}-${isLeapMonth ? 'L' : ''}${m}`);
  }
  if (!Number.isInteger(d) || d < 1 || d > target.days) {
    throw new Error(`INVALID_LUNAR_DAY:${y}-${isLeapMonth ? 'L' : ''}${m}-${d}:max=${target.days}`);
  }
  const dayNumber = target.startDay + d - 1;
  return {
    dayNumber,
    gregorian: dayNumberToGregorian(dayNumber),
    lunar: dayNumberToLunar(dayNumber, tzOffsetMinutes),
  };
}

/**
 * 紫微三合 v1 出生时刻归一化：
 * - 处理 4 种时间精度（exact_minute / shichen_only / date_only / relative_only）
 * - 处理早子时/晚子时（默认 civil_midnight 零点换日，同时计算 late_zi_next_day 差异）
 * - 处理闰月（默认 split_15_16 初一~十五按同名月、十六起按下一月，同时计算 whole_next_month 差异）
 */
export function normalizeZiweiBirthMoment(input = {}) {
  const precision = input.precision || 'exact_minute';
  if (precision === 'relative_only') {
    return {
      ok: false,
      code: 'RELATIVE_TIME_UNSUPPORTED_FOR_ZIWEI',
      message: '相对时间无绝对公元锚点，禁算精确年龄与紫微排盘。',
      precision,
    };
  }

  const tzOffsetMinutes = Number.isFinite(Number(input.tzOffsetMinutes))
    ? Math.trunc(Number(input.tzOffsetMinutes))
    : DEFAULT_TZ_OFFSET_MINUTES;
  const ziBoundaryRule = input.ziBoundaryRule === 'late_zi_next_day' ? 'late_zi_next_day' : 'civil_midnight';
  const leapMonthRule = input.leapMonthRule === 'whole_next_month' ? 'whole_next_month' : 'split_15_16';

  let baseDayNumber;
  if (input.lunarInput) {
    const res = lunarToGregorian(
      input.lunarInput.lunarYear,
      input.lunarInput.lunarMonth,
      input.lunarInput.lunarDay,
      Boolean(input.lunarInput.isLeapMonth),
      tzOffsetMinutes
    );
    baseDayNumber = res.dayNumber;
  } else {
    baseDayNumber = gregorianToDayNumber(input.astroYear, input.month, input.day);
  }

  let shichenInfo = null;
  let isLateZi = false;
  if (precision === 'exact_minute') {
    const hour = Math.trunc(Number(input.hour ?? 0));
    const minute = Math.trunc(Number(input.minute ?? 0));
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
      throw new Error(`INVALID_CLOCK_HHMM:${hour}:${minute}`);
    }
    shichenInfo = minuteOfDayToShichen(hour * 60 + minute);
    isLateZi = shichenInfo.subPeriod === 'late_zi';
  } else if (precision === 'shichen_only') {
    const idx = Math.trunc(Number(input.shichenIndex));
    if (!Number.isInteger(idx) || idx < 0 || idx > 11) {
      throw new Error(`INVALID_SHICHEN_INDEX:${input.shichenIndex}`);
    }
    isLateZi = idx === 0 && input.subPeriod === 'late_zi';
    shichenInfo = {
      shichenIndex: idx,
      branch: EARTHLY_BRANCHES[idx],
      label: `${EARTHLY_BRANCHES[idx]}时`,
      subPeriod: idx === 0 ? (isLateZi ? 'late_zi' : 'early_zi') : 'normal',
      displayLabel: idx === 0 ? (isLateZi ? '晚子时' : '早子时') : `${EARTHLY_BRANCHES[idx]}时`,
      hour: null,
      minute: null,
      hhmm: null,
    };
  }

  function resolveForRules(zRule, lRule) {
    const effDayNumber = isLateZi && zRule === 'late_zi_next_day' ? baseDayNumber + 1 : baseDayNumber;
    const lunar = dayNumberToLunar(effDayNumber, tzOffsetMinutes);
    let effectiveLunarMonth = lunar.lunarMonth;
    if (lunar.isLeapMonth) {
      if (lRule === 'whole_next_month') {
        effectiveLunarMonth = (lunar.lunarMonth % 12) + 1;
      } else if (lunar.lunarDay >= 16) {
        effectiveLunarMonth = (lunar.lunarMonth % 12) + 1;
      }
    }
    return {
      effectiveDayNumber: effDayNumber,
      lunarYear: lunar.lunarYear,
      rawLunarMonth: lunar.lunarMonth,
      isLeapMonth: lunar.isLeapMonth,
      effectiveLunarMonth,
      lunarDay: lunar.lunarDay,
      yearStemIndex: lunar.yearStemIndex,
      yearBranchIndex: lunar.yearBranchIndex,
      yearStem: lunar.yearStem,
      yearBranch: lunar.yearBranch,
      yearGanZhi: lunar.yearGanZhi,
      isYangYear: lunar.isYangYear,
      supportTier: lunar.supportTier,
    };
  }

  const primary = resolveForRules(ziBoundaryRule, leapMonthRule);
  const altZiRule = ziBoundaryRule === 'civil_midnight' ? 'late_zi_next_day' : 'civil_midnight';
  const altLeapRule = leapMonthRule === 'split_15_16' ? 'whole_next_month' : 'split_15_16';

  const compareLateZiDiff = isLateZi ? resolveForRules(altZiRule, leapMonthRule) : null;
  const compareLeapMonthDiff = primary.isLeapMonth ? resolveForRules(ziBoundaryRule, altLeapRule) : null;

  return {
    ok: true,
    precision,
    needsTwelveShichenCandidates: precision === 'date_only',
    calendarVersion: LUNAR_CALENDAR_VERSION,
    tzOffsetMinutes,
    ziBoundaryRule,
    leapMonthRule,
    baseDayNumber,
    gregorian: dayNumberToGregorian(baseDayNumber),
    shichen: shichenInfo,
    resolved: primary,
    ruleComparison: {
      lateZiAlternate: compareLateZiDiff,
      leapMonthAlternate: compareLeapMonthDiff,
    },
  };
}
