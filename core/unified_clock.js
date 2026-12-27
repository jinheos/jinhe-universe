/**
 * 金河宇宙 OS 7.0 · 统一历法、世界时钟、年号协议与出生时分规范（S1.5）
 *
 * 设计红线：
 * 1. 纯原生浏览器 ESM，零构建、零外部依赖，绝不借用宿主电脑本地时区或将现代夏令时倒推到古代；
 * 2. 内部采用向前延伸公历（Proleptic Gregorian）的有符号整数日号（1970-01-01 = 0）与日内分钟（0..1439）；
 *    天文年 0 对应公元前 1 年，玩家展示绝不出现「公元 0 年」，支持公元前 ～ 公元 1 年 ～ 公元 2999+，不做地球自转 ΔT 修正；
 * 3. 出生时间支持精确到时分（exact_minute）、仅知时辰（shichen_only，不伪造分钟）、仅知日期（date_only，标明需 12 时辰候选）
 *    与无绝对锚点的相对时间（relative_only，禁算精确年龄与紫微排盘）；
 * 4. 完整支持 12 时辰与早子时（00:00-00:59）/ 晚子时（23:00-23:59）区分，以及半开年号区间、自然推进、手动校时、回退与长跳跃。
 */

export const UNIFIED_CLOCK_SCHEMA_VERSION = 1;
export const DEFAULT_CALENDAR_VERSION = 'jinhe.proleptic_gregorian.v1';
export const DEFAULT_TZ_OFFSET_MINUTES = 480; // UTC+8，固定地点偏移，不读系统时区

export const CLOCK_PRECISIONS = Object.freeze([
  'relative_only',
  'date_only',
  'shichen_only',
  'exact_minute',
]);

export const EARTHLY_BRANCHES = Object.freeze([
  '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥',
]);

export const SHICHEN_LABELS = Object.freeze([
  '子时', '丑时', '寅时', '卯时', '辰时', '巳时',
  '午时', '未时', '申时', '酉时', '戌时', '亥时',
]);

const DAYS_IN_MONTH_COMMON = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * 向前延伸公历闰年判定（支持天文年 <= 0，如 0 = 公元前 1 年为闰年，-4 = 公元前 5 年为闰年）
 */
export function isProlepticLeapYear(astroYear) {
  const y = Math.trunc(Number(astroYear));
  if (!Number.isFinite(y)) return false;
  const mod = (a, b) => ((a % b) + b) % b;
  return (mod(y, 4) === 0 && mod(y, 100) !== 0) || mod(y, 400) === 0;
}

export function daysInProlepticMonth(astroYear, month) {
  const m = Math.trunc(Number(month));
  if (!Number.isInteger(m) || m < 1 || m > 12) return 0;
  if (m === 2 && isProlepticLeapYear(astroYear)) return 29;
  return DAYS_IN_MONTH_COMMON[m - 1];
}

/**
 * 玩家历法年份（无公元 0 年）与内部天文年（0 = 公元前 1 年，-1 = 公元前 2 年）互转
 */
export function historicalYearToAstro(yearNumber, isBce = false) {
  const y = Math.trunc(Number(yearNumber));
  if (!Number.isFinite(y) || y === 0) {
    throw new Error('INVALID_HISTORICAL_YEAR_ZERO');
  }
  if (isBce || y < 0) {
    const absBce = Math.abs(y);
    return 1 - absBce; // 公元前 1 年 -> 0；公元前 221 年 -> -220
  }
  return y;
}

export function astroYearToHistorical(astroYear) {
  const y = Math.trunc(Number(astroYear));
  if (!Number.isFinite(y)) throw new Error('INVALID_ASTRO_YEAR');
  if (y <= 0) {
    return { isBce: true, yearNumber: 1 - y, display: `公元前${1 - y}年` };
  }
  return { isBce: false, yearNumber: y, display: `公元${y}年` };
}

/**
 * 公历年月日（天文年）→ 有符号整数日号（1970-01-01 = 0）
 * 采用 Howard Hinnant 整数算法，无浮点漂移，无 JS Date 范围/时区问题，支持任意公元前至公元 2999+。
 */
export function gregorianToDayNumber(astroYear, month, day) {
  const y0 = Math.trunc(Number(astroYear));
  const m0 = Math.trunc(Number(month));
  const d0 = Math.trunc(Number(day));
  if (!Number.isFinite(y0) || !Number.isInteger(m0) || !Number.isInteger(d0)) {
    throw new Error('INVALID_GREGORIAN_DATE');
  }
  const maxDay = daysInProlepticMonth(y0, m0);
  if (maxDay === 0 || d0 < 1 || d0 > maxDay) {
    throw new Error(`INVALID_GREGORIAN_DATE:${y0}-${m0}-${d0}`);
  }
  const y = y0 - (m0 <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400; // [0, 399]
  const doy = Math.floor((153 * (m0 + (m0 > 2 ? -3 : 9)) + 2) / 5) + d0 - 1; // [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy; // [0, 146096]
  return era * 146097 + doe - 719468;
}

/**
 * 有符号整数日号（1970-01-01 = 0）→ 公历年月日（天文年 + 无公元 0 年展示）
 */
export function dayNumberToGregorian(dayNumber) {
  const z0 = Math.trunc(Number(dayNumber));
  if (!Number.isFinite(z0)) throw new Error('INVALID_DAY_NUMBER');
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097; // [0, 146096]
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  let y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  if (m <= 2) y += 1;
  const hist = astroYearToHistorical(y);
  return {
    astroYear: y,
    month: m,
    day: d,
    isBce: hist.isBce,
    yearNumber: hist.yearNumber,
    displayYear: hist.display,
    isoLike: `${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    displayDate: `${hist.display}${m}月${d}日`,
  };
}

/**
 * 日内分钟（0..1439）→ 十二时辰（区分早子时 00:00-00:59 与晚子时 23:00-23:59）
 */
export function minuteOfDayToShichen(minuteOfDay) {
  const m = Math.trunc(Number(minuteOfDay));
  if (!Number.isInteger(m) || m < 0 || m > 1439) {
    throw new Error(`INVALID_MINUTE_OF_DAY:${minuteOfDay}`);
  }
  const hour = Math.floor(m / 60);
  const minute = m % 60;
  if (hour === 0) {
    return {
      shichenIndex: 0,
      branch: '子',
      label: '子时',
      subPeriod: 'early_zi',
      displayLabel: '早子时',
      hour,
      minute,
      hhmm: `00:${String(minute).padStart(2, '0')}`,
    };
  }
  if (hour === 23) {
    return {
      shichenIndex: 0,
      branch: '子',
      label: '子时',
      subPeriod: 'late_zi',
      displayLabel: '晚子时',
      hour,
      minute,
      hhmm: `23:${String(minute).padStart(2, '0')}`,
    };
  }
  const idx = Math.floor((hour + 1) / 2); // 1..2 -> 1(丑), ..., 21..22 -> 11(亥)
  return {
    shichenIndex: idx,
    branch: EARTHLY_BRANCHES[idx],
    label: SHICHEN_LABELS[idx],
    subPeriod: 'normal',
    displayLabel: SHICHEN_LABELS[idx],
    hour,
    minute,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

/**
 * 跨零点换算：将统一参考日号/分钟加上固定偏移分钟，自动处理跨日进退
 */
export function applyOffsetMinutes({ dayNumber, minuteOfDay = 0, deltaMinutes = 0 }) {
  const baseDay = Math.trunc(Number(dayNumber));
  const baseMin = Math.trunc(Number(minuteOfDay));
  const delta = Math.trunc(Number(deltaMinutes));
  if (!Number.isFinite(baseDay) || !Number.isFinite(baseMin) || !Number.isFinite(delta)) {
    throw new Error('INVALID_TIME_OFFSET_ARGS');
  }
  const total = baseMin + delta;
  const dayShift = Math.floor(total / 1440);
  const nextMin = total - dayShift * 1440; // 保证落在 [0, 1439]
  return {
    dayNumber: baseDay + dayShift,
    minuteOfDay: nextMin,
    dayShift,
  };
}

/**
 * 将「本地墙钟日期+时分+固定地点偏移」转为统一参考 UTC 日号/分钟，及反向换算
 */
export function localCivilToUtcMoment({ astroYear, month, day, hour = 0, minute = 0, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES }) {
  const h = Math.trunc(Number(hour));
  const min = Math.trunc(Number(minute));
  if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(min) || min < 0 || min > 59) {
    throw new Error(`INVALID_HOUR_MINUTE:${hour}:${minute}`);
  }
  const localDay = gregorianToDayNumber(astroYear, month, day);
  const localMin = h * 60 + min;
  const utc = applyOffsetMinutes({
    dayNumber: localDay,
    minuteOfDay: localMin,
    deltaMinutes: -Math.trunc(Number(tzOffsetMinutes) || 0),
  });
  return {
    utcDayNumber: utc.dayNumber,
    utcMinuteOfDay: utc.minuteOfDay,
    localDayNumber: localDay,
    localMinuteOfDay: localMin,
    tzOffsetMinutes: Math.trunc(Number(tzOffsetMinutes) || 0),
  };
}

export function utcMomentToLocalCivil({ utcDayNumber, utcMinuteOfDay = 0, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES }) {
  const offset = Math.trunc(Number(tzOffsetMinutes) || 0);
  const local = applyOffsetMinutes({
    dayNumber: utcDayNumber,
    minuteOfDay: utcMinuteOfDay,
    deltaMinutes: offset,
  });
  const greg = dayNumberToGregorian(local.dayNumber);
  const shichen = minuteOfDayToShichen(local.minuteOfDay);
  return {
    ...greg,
    dayNumber: local.dayNumber,
    minuteOfDay: local.minuteOfDay,
    tzOffsetMinutes: offset,
    ...shichen,
  };
}

/**
 * S1.5 出生资料规范化器（直接服务于 S5 三合派紫微斗数）：
 * - 精确到时分（exact_minute）：保留完整 hour/minute 与早晚子标记，同时给出晚子换日对照日号；
 * - 仅知时辰（shichen_only）：保留时辰序号与早/晚子标记，绝不伪造虚假分钟；
 * - 仅知日期（date_only）：标记未知时辰（needsTwelveShichenCandidates = true），不生成唯一判词；
 * - 相对时间（relative_only）：无绝对锚点，禁止排盘与精确年龄计算。
 */
export function normalizeBirthTimeSpec({
  precision = null,
  astroYear = null,
  year = null,
  isBce = false,
  month = null,
  day = null,
  hour = null,
  minute = null,
  shichenIndex = null,
  ziSubPeriod = null, // 'early_zi' | 'late_zi' | null
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES,
  ziDayBoundary = 'civil_midnight', // 默认民用零点换日：23:00-23:59 用当日，00:00 用新日
  calendarVersion = DEFAULT_CALENDAR_VERSION,
  source = 'player_input',
  reliability = 'confirmed',
  relativeDay = null,
  relativeSlot = '',
} = {}) {
  const hasDate = (astroYear !== null || year !== null) && month !== null && day !== null;
  const hasExactClock = hour !== null && hour !== undefined && minute !== null && minute !== undefined;
  const hasShichen = shichenIndex !== null && shichenIndex !== undefined && Number.isInteger(Number(shichenIndex));

  const resolvedPrecision = precision || (
    !hasDate
      ? 'relative_only'
      : hasExactClock
        ? 'exact_minute'
        : hasShichen
          ? 'shichen_only'
          : 'date_only'
  );

  if (!CLOCK_PRECISIONS.includes(resolvedPrecision)) {
    return { ok: false, error: { code: 'INVALID_PRECISION', message: `不支持的精度类型：${resolvedPrecision}` } };
  }

  if (resolvedPrecision === 'relative_only') {
    return {
      ok: true,
      data: {
        precision: 'relative_only',
        divinationAllowed: false,
        exactAgeAllowed: false,
        needsTwelveShichenCandidates: false,
        relativeDay: Number.isFinite(Number(relativeDay)) ? Math.trunc(Number(relativeDay)) : null,
        relativeSlot: String(relativeSlot || '').trim(),
        calendarVersion,
        source,
        reliability,
      },
    };
  }

  let resolvedAstroYear;
  try {
    resolvedAstroYear = astroYear !== null && astroYear !== undefined
      ? Math.trunc(Number(astroYear))
      : historicalYearToAstro(year, Boolean(isBce));
  } catch (err) {
    return { ok: false, error: { code: 'INVALID_YEAR', message: err.message } };
  }

  let localDayNumber;
  try {
    localDayNumber = gregorianToDayNumber(resolvedAstroYear, month, day);
  } catch (err) {
    return { ok: false, error: { code: 'INVALID_DATE', message: err.message } };
  }

  const greg = dayNumberToGregorian(localDayNumber);
  const offset = Math.trunc(Number(tzOffsetMinutes) || 0);

  if (resolvedPrecision === 'exact_minute') {
    const h = Math.trunc(Number(hour));
    const min = Math.trunc(Number(minute));
    if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(min) || min < 0 || min > 59) {
      return { ok: false, error: { code: 'INVALID_HOUR_MINUTE', message: '出生时分必须为 00:00～23:59 合法整数' } };
    }
    const minuteOfDay = h * 60 + min;
    const sc = minuteOfDayToShichen(minuteOfDay);
    const isLateZi = sc.subPeriod === 'late_zi';
    const effectiveDayNumber =
      isLateZi && ziDayBoundary === 'late_zi_next_day' ? localDayNumber + 1 : localDayNumber;
    const lateZiAlternativeDayNumber = isLateZi ? localDayNumber + 1 : null;
    const utc = applyOffsetMinutes({ dayNumber: localDayNumber, minuteOfDay, deltaMinutes: -offset });

    return {
      ok: true,
      data: {
        precision: 'exact_minute',
        divinationAllowed: true,
        exactAgeAllowed: true,
        needsTwelveShichenCandidates: false,
        dayNumber: localDayNumber,
        effectiveDayNumber,
        lateZiAlternativeDayNumber,
        ziDayBoundary,
        minuteOfDay,
        hour: h,
        minute: min,
        hhmm: sc.hhmm,
        shichenIndex: sc.shichenIndex,
        branch: sc.branch,
        shichenLabel: sc.displayLabel,
        ziSubPeriod: sc.subPeriod,
        tzOffsetMinutes: offset,
        utcDayNumber: utc.dayNumber,
        utcMinuteOfDay: utc.minuteOfDay,
        gregorian: greg,
        displayText: `${greg.displayDate} ${sc.hhmm}（${sc.displayLabel}）`,
        calendarVersion,
        source,
        reliability,
      },
    };
  }

  if (resolvedPrecision === 'shichen_only') {
    const idx = Math.trunc(Number(shichenIndex));
    if (!Number.isInteger(idx) || idx < 0 || idx > 11) {
      return { ok: false, error: { code: 'INVALID_SHICHEN', message: '时辰索引必须为 0（子）至 11（亥）' } };
    }
    const sub = idx === 0 ? (ziSubPeriod === 'late_zi' ? 'late_zi' : ziSubPeriod === 'early_zi' ? 'early_zi' : 'zi_unspecified') : 'normal';
    const label = sub === 'early_zi' ? '早子时' : sub === 'late_zi' ? '晚子时' : SHICHEN_LABELS[idx];
    const effectiveDayNumber = sub === 'late_zi' && ziDayBoundary === 'late_zi_next_day' ? localDayNumber + 1 : localDayNumber;

    return {
      ok: true,
      data: {
        precision: 'shichen_only',
        divinationAllowed: true,
        exactAgeAllowed: true,
        needsTwelveShichenCandidates: false,
        dayNumber: localDayNumber,
        effectiveDayNumber,
        lateZiAlternativeDayNumber: sub === 'late_zi' ? localDayNumber + 1 : null,
        ziDayBoundary,
        minuteOfDay: null, // 严禁为只知时辰的记录伪造虚假分钟
        hour: null,
        minute: null,
        hhmm: null,
        shichenIndex: idx,
        branch: EARTHLY_BRANCHES[idx],
        shichenLabel: label,
        ziSubPeriod: sub,
        tzOffsetMinutes: offset,
        gregorian: greg,
        displayText: `${greg.displayDate} ${label}`,
        calendarVersion,
        source,
        reliability,
      },
    };
  }

  // date_only：未知时辰，S5 排盘应展示 12 时辰候选差异而非唯一判词
  return {
    ok: true,
    data: {
      precision: 'date_only',
      divinationAllowed: true,
      exactAgeAllowed: true,
      needsTwelveShichenCandidates: true,
      dayNumber: localDayNumber,
      effectiveDayNumber: localDayNumber,
      lateZiAlternativeDayNumber: null,
      ziDayBoundary,
      minuteOfDay: null,
      hour: null,
      minute: null,
      hhmm: null,
      shichenIndex: null,
      branch: null,
      shichenLabel: '时辰未知',
      ziSubPeriod: null,
      tzOffsetMinutes: offset,
      gregorian: greg,
      displayText: `${greg.displayDate}（时辰未知）`,
      calendarVersion,
      source,
      reliability,
    },
  };
}

/**
 * 年号区间协议校验（含起点、不含终点 [startDayNumber, endDayNumber)，严禁重叠）
 */
export function validateEraDefinitions(eras = []) {
  if (!Array.isArray(eras)) {
    return { ok: false, error: { code: 'INVALID_ERAS', message: '年号表必须为数组' } };
  }
  const normalized = [];
  for (const raw of eras) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: { code: 'INVALID_ERA_ITEM', message: '年号条目无效' } };
    }
    const id = String(raw.id || '').trim();
    const name = String(raw.name || '').trim();
    const startDay = Math.trunc(Number(raw.startDayNumber));
    const endDay = raw.endDayNumber === null || raw.endDayNumber === undefined
      ? null
      : Math.trunc(Number(raw.endDayNumber));
    if (!id || !name || !Number.isFinite(startDay)) {
      return { ok: false, error: { code: 'MISSING_ERA_FIELDS', message: '年号缺少 id / name / startDayNumber' } };
    }
    if (endDay !== null && endDay <= startDay) {
      return { ok: false, error: { code: 'INVALID_ERA_RANGE', message: `年号 ${name} 结束日必须晚于起始日` } };
    }
    normalized.push({
      id,
      dynasty: String(raw.dynasty || '').trim(),
      name,
      startDayNumber: startDay,
      endDayNumber: endDay,
      reignRule: raw.reignRule || 'accession_day', // 'accession_day' | 'next_year' | 'custom'
      yearIncrementRule: raw.yearIncrementRule || 'gregorian_new_year', // 'gregorian_new_year' | 'custom_day'
      firstYearNumber: Math.max(1, Math.trunc(Number(raw.firstYearNumber) || 1)),
    });
  }

  const sorted = [...normalized].sort((a, b) => a.startDayNumber - b.startDayNumber);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (prev.endDayNumber === null || curr.startDayNumber < prev.endDayNumber) {
      return {
        ok: false,
        error: {
          code: 'ERA_OVERLAP',
          message: `年号区间重叠：${prev.name} 与 ${curr.name}`,
          conflictIds: [prev.id, curr.id],
        },
      };
    }
  }
  return { ok: true, data: sorted };
}

/**
 * 将日号投影为当地年号显示（缺口回退公元或未定年号，绝不反向篡改出生坐标）
 */
export function formatLocalEraDate(dayNumber, eras = []) {
  const greg = dayNumberToGregorian(dayNumber);
  const validRes = validateEraDefinitions(eras);
  if (!validRes.ok) {
    return {
      matched: false,
      era: null,
      eraYear: null,
      display: `${greg.displayDate}（未定年号）`,
      gregorian: greg,
    };
  }
  const matched = validRes.data.find(
    (e) => dayNumber >= e.startDayNumber && (e.endDayNumber === null || dayNumber < e.endDayNumber)
  );
  if (!matched) {
    return {
      matched: false,
      era: null,
      eraYear: null,
      display: `${greg.displayDate}（未定年号）`,
      gregorian: greg,
    };
  }
  const startGreg = dayNumberToGregorian(matched.startDayNumber);
  let eraYear = matched.firstYearNumber;
  if (matched.yearIncrementRule === 'gregorian_new_year') {
    eraYear = matched.firstYearNumber + (greg.astroYear - startGreg.astroYear);
  } else {
    // 兜底按 365 日周期递增（自定义历法）
    eraYear = matched.firstYearNumber + Math.max(0, Math.floor((dayNumber - matched.startDayNumber) / 365));
  }
  const yearLabel = eraYear === 1 ? '元年' : `${eraYear}年`;
  const prefix = matched.dynasty ? `${matched.dynasty}` : '';
  return {
    matched: true,
    era: matched,
    eraYear,
    display: `${prefix}${matched.name}${yearLabel}${greg.month}月${greg.day}日`,
    gregorian: greg,
  };
}

/**
 * 逆向年号输入解析：有歧义（如重名年号）时列出全部候选，绝不自行替玩家挑选
 */
export function parseEraDateToCandidates({ eraName, eraYear = 1, month = 1, day = 1 }, eras = []) {
  const name = String(eraName || '').trim();
  const ey = Math.trunc(Number(eraYear));
  const validRes = validateEraDefinitions(eras);
  if (!validRes.ok) return { ok: false, error: validRes.error };
  if (!name || !Number.isInteger(ey) || ey < 1) {
    return { ok: false, error: { code: 'INVALID_ERA_INPUT', message: '年号或年数无效' } };
  }
  const matches = validRes.data.filter((e) => e.name === name);
  const candidates = [];
  for (const era of matches) {
    const startGreg = dayNumberToGregorian(era.startDayNumber);
    const targetAstroYear = startGreg.astroYear + (ey - era.firstYearNumber);
    try {
      const dn = gregorianToDayNumber(targetAstroYear, month, day);
      if (dn >= era.startDayNumber && (era.endDayNumber === null || dn < era.endDayNumber)) {
        candidates.push({
          eraId: era.id,
          dynasty: era.dynasty,
          eraName: era.name,
          eraYear: ey,
          dayNumber: dn,
          gregorian: dayNumberToGregorian(dn),
        });
      }
    } catch {
      // 该年号对应公历年无此月日（如平年 2 月 29 日），跳过
    }
  }
  return {
    ok: true,
    data: {
      ambiguous: candidates.length > 1,
      candidates,
    },
  };
}

/**
 * 创建单分支世界时钟状态（一局单写入方，严格区分相对时间与绝对坐标）
 */
export function createWorldClockState({
  precision = 'exact_minute',
  dayNumber = null,
  minuteOfDay = 0,
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES,
  relativeDay = 1,
  relativeSlot = '',
  eras = [],
  calendarVersion = DEFAULT_CALENDAR_VERSION,
  source = 'card_anchor',
  writerId = 'card_runtime',
  revision = 1,
} = {}) {
  const eraCheck = validateEraDefinitions(eras);
  const safeEras = eraCheck.ok ? eraCheck.data : [];

  if (precision === 'relative_only' || dayNumber === null || dayNumber === undefined) {
    return {
      schemaVersion: UNIFIED_CLOCK_SCHEMA_VERSION,
      precision: 'relative_only',
      dayNumber: null,
      minuteOfDay: null,
      tzOffsetMinutes: Math.trunc(Number(tzOffsetMinutes) || DEFAULT_TZ_OFFSET_MINUTES),
      relativeDay: Math.max(1, Math.trunc(Number(relativeDay) || 1)),
      relativeSlot: String(relativeSlot || '').trim(),
      eras: safeEras,
      calendarVersion,
      source,
      writerId: String(writerId || 'card_runtime'),
      revision: Math.max(1, Math.trunc(Number(revision) || 1)),
      snapshots: [],
    };
  }

  const dn = Math.trunc(Number(dayNumber));
  const min = precision === 'exact_minute' ? Math.max(0, Math.min(1439, Math.trunc(Number(minuteOfDay) || 0))) : null;
  return {
    schemaVersion: UNIFIED_CLOCK_SCHEMA_VERSION,
    precision,
    dayNumber: dn,
    minuteOfDay: min,
    tzOffsetMinutes: Math.trunc(Number(tzOffsetMinutes) || DEFAULT_TZ_OFFSET_MINUTES),
    relativeDay: Math.max(1, Math.trunc(Number(relativeDay) || 1)),
    relativeSlot: String(relativeSlot || '').trim(),
    eras: safeEras,
    calendarVersion,
    source,
    writerId: String(writerId || 'card_runtime'),
    revision: Math.max(1, Math.trunc(Number(revision) || 1)),
    snapshots: [],
  };
}

/**
 * 统计两个绝对日号之间跨越的公历月界与年界数量（支持长跳跃）
 */
export function computeCalendarBoundariesCrossed(fromDay, toDay) {
  if (toDay <= fromDay) {
    return { crossedDays: 0, crossedMonths: 0, crossedYears: 0 };
  }
  const a = dayNumberToGregorian(fromDay);
  const b = dayNumberToGregorian(toDay);
  const crossedDays = toDay - fromDay;
  const crossedYears = Math.max(0, b.astroYear - a.astroYear);
  const crossedMonths = Math.max(0, (b.astroYear - a.astroYear) * 12 + (b.month - a.month));
  return { crossedDays, crossedMonths, crossedYears };
}

/**
 * 推进 / 校时 / 回退世界时钟：
 * - mode = 'natural'：仅允许向前或停留（时间相同时不重复触发到期事项）；
 * - mode = 'manual_calibrate'：手动校时，向前给出影响清单，回调禁止倒算扣款并标记需建分支/恢复快照；
 * - mode = 'rollback'：按已知快照恢复，不倒算扣款。
 */
export function advanceWorldClock(
  clock,
  {
    mode = 'natural', // 'natural' | 'manual_calibrate' | 'rollback'
    writerId = null,
    deltaMinutes = 0,
    deltaDays = 0,
    targetDayNumber = null,
    targetMinuteOfDay = null,
    targetRelativeDay = null,
    targetRelativeSlot = null,
    rollbackSnapshot = null,
    scheduledItems = [], // [{ id, dueDayNumber, dueMinuteOfDay?, importance?: 'major'|'normal' }]
    source = null,
  } = {},
) {
  if (!clock || typeof clock !== 'object') {
    return { ok: false, error: { code: 'INVALID_CLOCK', message: '缺少有效世界时钟状态' } };
  }
  if (writerId && clock.writerId && writerId !== clock.writerId && mode === 'natural') {
    return {
      ok: false,
      error: {
        code: 'WRITER_CONFLICT',
        message: `写入方冲突：当前分支时钟由 ${clock.writerId} 管理，拒绝 ${writerId} 写入`,
      },
    };
  }

  // 分支回退：直接恢复快照，绝不倒算扣款
  if (mode === 'rollback') {
    if (!rollbackSnapshot || typeof rollbackSnapshot !== 'object') {
      return { ok: false, error: { code: 'MISSING_ROLLBACK_SNAPSHOT', message: '回退操作必须提供已知快照' } };
    }
    const restored = {
      ...clock,
      precision: rollbackSnapshot.precision ?? clock.precision,
      dayNumber: rollbackSnapshot.dayNumber ?? null,
      minuteOfDay: rollbackSnapshot.minuteOfDay ?? null,
      relativeDay: rollbackSnapshot.relativeDay ?? clock.relativeDay,
      relativeSlot: rollbackSnapshot.relativeSlot ?? clock.relativeSlot,
      revision: (Number(clock.revision) || 1) + 1,
      source: source || 'branch_rollback',
    };
    return {
      ok: true,
      data: {
        mode: 'rollback',
        clock: restored,
        crossedMinutes: 0,
        crossedDays: 0,
        crossedMonths: 0,
        crossedYears: 0,
        isLongJump: false,
        noRetroactiveDeduction: true,
        dueMajorItems: [],
        dueNormalItemsMerged: [],
      },
    };
  }

  // 相对时间模式（无绝对锚点旧卡）
  if (clock.precision === 'relative_only') {
    const prevDay = Math.max(1, Math.trunc(Number(clock.relativeDay) || 1));
    const nextDay = targetRelativeDay !== null && targetRelativeDay !== undefined
      ? Math.trunc(Number(targetRelativeDay))
      : prevDay + Math.trunc(Number(deltaDays) || 0);
    if (nextDay < prevDay) {
      if (mode === 'natural') {
        return { ok: false, error: { code: 'BACKWARD_TIME_FORBIDDEN', message: '自然推进不允许时间倒退，请使用分支回退' } };
      }
      return {
        ok: true,
        data: {
          mode: 'manual_calibrate',
          requiresBranchOrSnapshot: true,
          noRetroactiveDeduction: true,
          clock: {
            ...clock,
            relativeDay: Math.max(1, nextDay),
            relativeSlot: targetRelativeSlot !== null ? String(targetRelativeSlot) : clock.relativeSlot,
            revision: (Number(clock.revision) || 1) + 1,
            source: source || 'manual_calibrate',
          },
          crossedMinutes: 0,
          crossedDays: 0,
          crossedMonths: 0,
          crossedYears: 0,
          isLongJump: false,
          dueMajorItems: [],
          dueNormalItemsMerged: [],
        },
      };
    }
    const nextClock = {
      ...clock,
      relativeDay: nextDay,
      relativeSlot: targetRelativeSlot !== null ? String(targetRelativeSlot) : clock.relativeSlot,
      revision: (Number(clock.revision) || 1) + 1,
      source: source || clock.source,
    };
    const crossedDays = nextDay - prevDay;
    return {
      ok: true,
      data: {
        mode,
        clock: nextClock,
        crossedMinutes: 0,
        crossedDays,
        crossedMonths: 0,
        crossedYears: 0,
        isLongJump: crossedDays >= 30,
        dueMajorItems: [],
        dueNormalItemsMerged: [],
      },
    };
  }

  // 绝对时间坐标推进
  const prevDay = Math.trunc(Number(clock.dayNumber));
  const prevMin = clock.minuteOfDay !== null && clock.minuteOfDay !== undefined ? Math.trunc(Number(clock.minuteOfDay)) : 0;

  let nextDay = prevDay;
  let nextMin = prevMin;
  if (targetDayNumber !== null && targetDayNumber !== undefined) {
    nextDay = Math.trunc(Number(targetDayNumber));
    nextMin = targetMinuteOfDay !== null && targetMinuteOfDay !== undefined
      ? Math.max(0, Math.min(1439, Math.trunc(Number(targetMinuteOfDay))))
      : prevMin;
  } else {
    const totalDeltaMin = Math.trunc(Number(deltaDays) || 0) * 1440 + Math.trunc(Number(deltaMinutes) || 0);
    const shifted = applyOffsetMinutes({ dayNumber: prevDay, minuteOfDay: prevMin, deltaMinutes: totalDeltaMin });
    nextDay = shifted.dayNumber;
    nextMin = shifted.minuteOfDay;
  }

  const prevStamp = prevDay * 1440 + prevMin;
  const nextStamp = nextDay * 1440 + nextMin;

  if (nextStamp < prevStamp) {
    if (mode === 'natural') {
      return {
        ok: false,
        error: { code: 'BACKWARD_TIME_FORBIDDEN', message: '自然推进不允许时间倒退，请使用分支回退或手动校时建分支' },
      };
    }
    // 手动回调：标记必须建分支或恢复快照，绝不倒算扣款
    const nextClock = {
      ...clock,
      dayNumber: nextDay,
      minuteOfDay: clock.precision === 'exact_minute' ? nextMin : clock.minuteOfDay,
      revision: (Number(clock.revision) || 1) + 1,
      source: source || 'manual_calibrate_backward',
    };
    return {
      ok: true,
      data: {
        mode: 'manual_calibrate',
        requiresBranchOrSnapshot: true,
        noRetroactiveDeduction: true,
        clock: nextClock,
        crossedMinutes: 0,
        crossedDays: 0,
        crossedMonths: 0,
        crossedYears: 0,
        isLongJump: false,
        dueMajorItems: [],
        dueNormalItemsMerged: [],
      },
    };
  }

  const crossedMinutes = nextStamp - prevStamp;
  const { crossedDays, crossedMonths, crossedYears } = computeCalendarBoundariesCrossed(prevDay, nextDay);
  const isLongJump = crossedDays >= 30;

  // 到期队列扫描：严格 (prevStamp, nextStamp] 左开右闭区间，时间相同时绝不重复触发到期事项
  const dueMajorItems = [];
  const dueNormalItemsMerged = [];
  if (crossedMinutes > 0 && Array.isArray(scheduledItems) && scheduledItems.length > 0) {
    const sorted = [...scheduledItems]
      .filter((it) => it && Number.isFinite(Number(it.dueDayNumber)))
      .sort((a, b) => {
        const sa = Math.trunc(Number(a.dueDayNumber)) * 1440 + Math.trunc(Number(a.dueMinuteOfDay) || 0);
        const sb = Math.trunc(Number(b.dueDayNumber)) * 1440 + Math.trunc(Number(b.dueMinuteOfDay) || 0);
        return sa - sb;
      });
    for (const item of sorted) {
      const stamp = Math.trunc(Number(item.dueDayNumber)) * 1440 + Math.trunc(Number(item.dueMinuteOfDay) || 0);
      if (stamp > prevStamp && stamp <= nextStamp) {
        if (item.importance === 'major') {
          dueMajorItems.push(item);
        } else {
          dueNormalItemsMerged.push(item);
        }
      }
    }
  }

  const nextClock = {
    ...clock,
    dayNumber: nextDay,
    minuteOfDay: clock.precision === 'exact_minute' ? nextMin : clock.minuteOfDay,
    relativeDay: (Number(clock.relativeDay) || 1) + crossedDays,
    revision: (Number(clock.revision) || 1) + 1,
    source: source || clock.source,
  };

  return {
    ok: true,
    data: {
      mode,
      clock: nextClock,
      previousSnapshot: {
        precision: clock.precision,
        dayNumber: prevDay,
        minuteOfDay: clock.minuteOfDay,
        relativeDay: clock.relativeDay,
        relativeSlot: clock.relativeSlot,
      },
      crossedMinutes,
      crossedDays,
      crossedMonths,
      crossedYears,
      isLongJump,
      dueMajorItems,
      dueNormalItemsMerged,
      impactSummary: {
        crossedMinutes,
        crossedDays,
        crossedMonths,
        crossedYears,
        majorCount: dueMajorItems.length,
        normalMergedCount: dueNormalItemsMerged.length,
      },
    },
  };
}

/**
 * 扩展现有 event_bus 的 time 结构：100% 保留原有 calendar/day/slot 字段含义，另附 OS 7.0 精确时间元数据
 */
export function buildEventTimeExtension(clock) {
  if (!clock || clock.precision === 'relative_only' || clock.dayNumber === null) {
    return {
      calendar: 'relative',
      day: clock?.relativeDay ?? null,
      slot: clock?.relativeSlot || '',
      version: UNIFIED_CLOCK_SCHEMA_VERSION,
      source: clock?.source || 'relative',
      precision: 'relative_only',
      tzOffsetMinutes: clock?.tzOffsetMinutes ?? DEFAULT_TZ_OFFSET_MINUTES,
    };
  }
  const eraInfo = formatLocalEraDate(clock.dayNumber, clock.eras || []);
  const sc = clock.minuteOfDay !== null && clock.minuteOfDay !== undefined
    ? minuteOfDayToShichen(clock.minuteOfDay)
    : null;
  return {
    calendar: clock.calendarVersion || DEFAULT_CALENDAR_VERSION,
    day: clock.relativeDay ?? 1,
    slot: sc ? sc.hhmm : (clock.relativeSlot || ''),
    version: UNIFIED_CLOCK_SCHEMA_VERSION,
    source: clock.source || 'world_clock',
    precision: clock.precision,
    tzOffsetMinutes: clock.tzOffsetMinutes ?? DEFAULT_TZ_OFFSET_MINUTES,
    dayNumber: clock.dayNumber,
    minuteOfDay: clock.minuteOfDay,
    shichenIndex: sc ? sc.shichenIndex : null,
    displayText: sc ? `${eraInfo.display} ${sc.hhmm}（${sc.displayLabel}）` : eraInfo.display,
  };
}
