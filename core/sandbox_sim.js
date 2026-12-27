/**
 * 金河宇宙 OS · 活世界自治与双速沙盘推演核（0 Token 本地确定性步进 · v4.0 E1）
 *
 * 职责：
 * 1. 双速时空与确定性重放：同输入、种子、规则版本产出完全一致的结果，按地区/人物/周期隔离随机源，绝不直接改传入对象；
 * 2. 日历、带有效期天气与跨日单次换班：支持 minute/hour/day/month/season 步长，跨日边界仅换班一次；
 * 3. 同期多节点排队与无损续跑：同一步多项按期初/期末、优先级降序、稳定编号升序排队，同一周期最多结算一次资金，
 *    现金不足必停在扣款前，中断恢复不漏后续节点；
 * 4. 候选交还卡侧：所有推演结果与幕后日程仅输出候选（authority: 'candidate'），绝不越权改写正式账本或角色卡状态；
 * 5. 懒加载火漆信封：后台外地事件仅生成 0 Token 信封外壳，拆封时再触发 AI 展信。
 */

import { sanitizeLoreText } from './protocol_v1.js';

// Mulberry32 确定性伪随机（保证同分支同日期可重放）
export function createSeededRng(seedInput = 1) {
  let seed = 0;
  const s = String(seedInput);
  for (let i = 0; i < s.length; i += 1) {
    seed = (Math.imul(31, seed) + s.charCodeAt(i)) | 0;
  }
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 分域确定性随机源：按地区(region)、人物(actor)、周期(period)隔离随机流，
 * 重试或增删无关角色/地区不会影响其他域的抽奖结果。
 */
export function createScopedRng({
  seed = 'jinhe-sim',
  rulesVersion = 'v4.0',
  scope = 'period',
  key = 'default',
  step = 1,
} = {}) {
  return createSeededRng(`${seed}|rv:${rulesVersion}|${scope}:${key}|s:${step}`);
}

export const ERA_EVENT_POOLS = {
  ancient: {
    weathers: ['春雨微寒', '晴暖宜航', '伏夏枯水', '秋高丰收', '霜降风紧', '大雪封道'],
    subjects: ['西河渡口货单', '长明街铺租', '南岗早桃行情', '县衙粮税风声', '金水湾雅集拜帖'],
    origins: ['江州', '西河渡口', '州府', '长明街', '南岗果庄'],
    obstacles: ['同行压价抢单', '枯水浅滩延误', '地方同行争利', '官差例行核契', '旧债到期催兑'],
    opportunities: ['外埠客商追加长约', '新开集市免租三月', '名师过境可邀讲学', '低价急售商铺契约'],
  },
  modern: {
    weathers: ['微风晴夜', '闷热夏夜', '细雨微潮', '金水薄雾', '爽朗晴空'],
    subjects: ['夜市摊位调档', '电子厂发薪潮', '金街店面转让', '滨河路临检风声', '西河老集鲜货'],
    origins: ['解放路夜市', '金街', '城南园区', '金水湾', '西河镇'],
    obstacles: ['房东临时提租', '同街新店打折分流', '熟人临时借钱周转', '暴雨夜客流骤减'],
    opportunities: ['周末文旅夜游引流', '熟客拉来团购大单', '老街旧铺低价盘出'],
  },
  wasteland: {
    weathers: ['低辐射阴沉', '灰环风沙', '血月微潮', '酸雨过境', '难得晴窗'],
    subjects: ['一号荒地墒情', '黑市硬通货行市', '赤轨商队停靠', '桥北电厂零件', '禁区边缘异动'],
    origins: ['金水湾堡垒', '鬼火黑市', '桥北电厂', '镇西站台', '龙城南线'],
    obstacles: ['血月辐射潮预警', '外域流民聚众讨粮', '柴油机磨损停机', '商盟加收过境税'],
    opportunities: ['赤轨列车捎来旧纪元零件', '低辐射地块测出净水脉', '流浪技师愿签驻镇契约'],
  },
};

/**
 * E1 三套无真实存档的示范规则样例（夜市/古代/废土）
 */
export const SANDBOX_SAMPLE_RULES = Object.freeze({
  night_market: Object.freeze({
    rulesVersion: 'v4.0-sample-nm',
    era: 'modern',
    stepUnit: 'hour',
    stepSize: 1,
    regionId: 'night_market',
    weatherRules: [
      { condition: '微风晴夜', durationSteps: 4, travelPenalty: 0, encounterModifier: 1.1 },
      { condition: '细雨微潮', durationSteps: 3, travelPenalty: 1, encounterModifier: 0.85 },
      { condition: '闷热夏夜', durationSteps: 4, travelPenalty: 0, encounterModifier: 1.0 },
    ],
    scheduleRules: [
      {
        actorId: 'sample_nm_vendor',
        name: '样例摊主',
        shifts: [
          { shiftId: 'day_prep', label: '备货班', startHour: 14, endHour: 18, locationId: 'west_market' },
          { shiftId: 'night_stall', label: '夜市档', startHour: 18, endHour: 24, locationId: 'night_market' },
          { shiftId: 'late_cleanup', label: '收摊后休整', startHour: 0, endHour: 14, locationId: 'old_street_home' },
        ],
      },
    ],
  }),
  ancient: Object.freeze({
    rulesVersion: 'v4.0-sample-ancient',
    era: 'ancient',
    stepUnit: 'month',
    stepSize: 1,
    regionId: 'xihe_dyke',
    weatherRules: [
      { condition: '晴暖宜航', durationSteps: 2, travelPenalty: 0, encounterModifier: 1.0 },
      { condition: '春雨微寒', durationSteps: 2, travelPenalty: 1, encounterModifier: 0.9 },
      { condition: '伏夏枯水', durationSteps: 2, travelPenalty: 2, encounterModifier: 0.8 },
    ],
    scheduleRules: [
      {
        actorId: 'sample_anc_steward',
        name: '样例账房',
        shifts: [
          { shiftId: 'spring_summer', label: '春夏理账', startMonth: 1, endMonth: 6, locationId: 'changming_street' },
          { shiftId: 'autumn_winter', label: '秋冬核租', startMonth: 7, endMonth: 12, locationId: 'xihe_dyke' },
        ],
      },
    ],
  }),
  wasteland: Object.freeze({
    rulesVersion: 'v4.0-sample-wasteland',
    era: 'wasteland',
    stepUnit: 'day',
    stepSize: 1,
    regionId: 'town_hall',
    weatherRules: [
      { condition: '低辐射阴沉', durationSteps: 3, travelPenalty: 0, encounterModifier: 1.0 },
      { condition: '灰环风沙', durationSteps: 2, travelPenalty: 2, encounterModifier: 0.7 },
      { condition: '难得晴窗', durationSteps: 2, travelPenalty: 0, encounterModifier: 1.15 },
    ],
    scheduleRules: [
      {
        actorId: 'sample_wl_patrol',
        name: '样例巡逻队',
        shifts: [
          { shiftId: 'odd_day_patrol', label: '北桥巡逻班', parity: 'odd', locationId: 'river_bridge' },
          { shiftId: 'even_day_guard', label: '堡垒轮防班', parity: 'even', locationId: 'jinshui_fort' },
        ],
      },
    ],
  }),
});

function cloneData(val) {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  return JSON.parse(JSON.stringify(val));
}

function pick(rng, list) {
  if (!Array.isArray(list) || list.length === 0) return '';
  return list[Math.floor(rng() * list.length)];
}

function defaultStepUnitForEra(era) {
  if (era === 'modern') return 'hour';
  if (era === 'wasteland') return 'day';
  return 'month';
}

function normalizeClock(clock, era = 'ancient') {
  const baseYear = era === 'wasteland' ? 2169 : era === 'modern' ? 2026 : 1;
  return {
    year: Number.isFinite(Number(clock?.year)) ? Math.floor(Number(clock.year)) : baseYear,
    month: Number.isFinite(Number(clock?.month)) ? Math.max(1, Math.min(12, Math.floor(Number(clock.month)))) : 1,
    day: Number.isFinite(Number(clock?.day)) ? Math.max(1, Math.min(30, Math.floor(Number(clock.day)))) : 1,
    hour: Number.isFinite(Number(clock?.hour)) ? Math.max(0, Math.min(23, Math.floor(Number(clock.hour)))) : 8,
    minute: Number.isFinite(Number(clock?.minute)) ? Math.max(0, Math.min(59, Math.floor(Number(clock.minute)))) : 0,
  };
}

export function formatClockKeys(clock) {
  const y = String(clock.year);
  const m = String(clock.month).padStart(2, '0');
  const d = String(clock.day).padStart(2, '0');
  const season = Math.floor((clock.month - 1) / 3) + 1;
  return {
    dayKey: `${y}-${m}-${d}`,
    monthKey: `${y}-${m}`,
    seasonKey: `${y}-S${season}`,
  };
}

/**
 * 纯函数日历步进：返回新时钟与边界穿越标记，绝不修改原时钟对象
 */
export function advanceCalendarClock(clock, stepUnit = 'month', stepSize = 1) {
  const prev = normalizeClock(clock);
  const next = { ...prev };
  const size = Math.max(1, Math.floor(Number(stepSize) || 1));

  if (stepUnit === 'minute') {
    next.minute += size;
    while (next.minute >= 60) {
      next.minute -= 60;
      next.hour += 1;
    }
  } else if (stepUnit === 'hour') {
    next.hour += size;
  } else if (stepUnit === 'day') {
    next.day += size;
  } else if (stepUnit === 'season') {
    next.month += size * 3;
  } else {
    // 默认 month
    next.month += size;
  }

  while (next.hour >= 24) {
    next.hour -= 24;
    next.day += 1;
  }
  while (next.day > 30) {
    next.day -= 30;
    next.month += 1;
  }
  while (next.month > 12) {
    next.month -= 12;
    next.year += 1;
  }

  const prevKeys = formatClockKeys(prev);
  const nextKeys = formatClockKeys(next);
  return {
    clock: next,
    ...nextKeys,
    crossedDay: prevKeys.dayKey !== nextKeys.dayKey,
    crossedMonth: prevKeys.monthKey !== nextKeys.monthKey,
    crossedSeason: prevKeys.seasonKey !== nextKeys.seasonKey,
  };
}

/**
 * 带有效期的天气解析：未过有效期保持原天气，不重复重抽
 */
export function resolveActiveWeather({
  activeWeather = null,
  step = 1,
  era = 'ancient',
  seed = 'jinhe-sim',
  rulesVersion = 'v4.0',
  regionId = 'default',
  weatherRules = null,
  customPool = null,
} = {}) {
  if (
    activeWeather &&
    typeof activeWeather === 'object' &&
    activeWeather.regionId === regionId &&
    Number(activeWeather.expiresAtStep) > step
  ) {
    return { weather: { ...activeWeather }, rolled: false };
  }
  const rng = createScopedRng({ seed, rulesVersion, scope: 'region', key: regionId, step });
  if (Array.isArray(weatherRules) && weatherRules.length > 0) {
    const picked = pick(rng, weatherRules);
    const dur = Math.max(1, Math.floor(Number(picked.durationSteps) || 3));
    return {
      rolled: true,
      weather: {
        condition: String(picked.condition || '晴'),
        startedAtStep: step,
        expiresAtStep: step + dur,
        travelPenalty: Number(picked.travelPenalty) || 0,
        encounterModifier: Number.isFinite(Number(picked.encounterModifier)) ? Number(picked.encounterModifier) : 1,
        regionId,
      },
    };
  }
  const pool = customPool || ERA_EVENT_POOLS[era] || ERA_EVENT_POOLS.ancient;
  const condition = pick(rng, pool.weathers) || '晴';
  return {
    rolled: true,
    weather: {
      condition,
      startedAtStep: step,
      expiresAtStep: step + 3,
      travelPenalty: 0,
      encounterModifier: 1,
      regionId,
    },
  };
}

function matchActorShift(shifts, clock) {
  if (!Array.isArray(shifts) || shifts.length === 0) return null;
  for (const s of shifts) {
    if (s.parity === 'odd' && clock.day % 2 === 1) return s;
    if (s.parity === 'even' && clock.day % 2 === 0) return s;
    if (Number.isFinite(Number(s.startHour)) && Number.isFinite(Number(s.endHour))) {
      const h = clock.hour;
      if (h >= Number(s.startHour) && h < Number(s.endHour)) return s;
    }
    if (Number.isFinite(Number(s.startMonth)) && Number.isFinite(Number(s.endMonth))) {
      const m = clock.month;
      if (m >= Number(s.startMonth) && m <= Number(s.endMonth)) return s;
    }
  }
  return shifts[0];
}

function evaluateActorSchedules({ scheduleRules, clock, step, seed, rulesVersion, weather }) {
  if (!Array.isArray(scheduleRules) || scheduleRules.length === 0) return [];
  const assignments = [];
  for (const rule of scheduleRules) {
    const actorId = String(rule?.actorId || '').trim();
    if (!actorId) continue;
    const rng = createScopedRng({ seed, rulesVersion, scope: 'actor', key: actorId, step });
    const shift = matchActorShift(rule.shifts, clock);
    const encounterRoll = rng();
    const baseChance = Number.isFinite(Number(rule.baseEncounterChance)) ? Number(rule.baseEncounterChance) : 0.6;
    const mod = Number.isFinite(Number(weather?.encounterModifier)) ? Number(weather.encounterModifier) : 1;
    assignments.push({
      actorId,
      name: String(rule.name || actorId),
      shiftId: shift?.shiftId || 'default',
      shiftLabel: shift?.label || '常规班次',
      locationId: shift?.locationId || null,
      encounterLikely: encounterRoll < Math.min(1, Math.max(0, baseChance * mod)),
      authority: 'candidate',
      requiresCardConfirmation: true,
    });
  }
  return assignments;
}

function sortHooksDeterministically(hooks) {
  return [...hooks].sort((a, b) => {
    const pa = Number.isFinite(Number(a?.priority)) ? Number(a.priority) : 0;
    const pb = Number.isFinite(Number(b?.priority)) ? Number(b.priority) : 0;
    if (pb !== pa) return pb - pa;
    const ida = String(a?.id || '');
    const idb = String(b?.id || '');
    return ida < idb ? -1 : ida > idb ? 1 : 0;
  });
}

/**
 * 组合式事件生成（纯本地 0 Token，支持自定义词表扩展）
 */
export function rollCompositeEvent({
  era = 'ancient',
  seed = 'default',
  stepIndex = 1,
  rulesVersion = 'v4.0',
  customPool = null,
} = {}) {
  const pool = customPool || ERA_EVENT_POOLS[era] || ERA_EVENT_POOLS.ancient;
  const rng = createScopedRng({ seed, rulesVersion, scope: 'period', key: era, step: stepIndex });
  const weather = pick(rng, pool.weathers);
  const subject = pick(rng, pool.subjects);
  const origin = pick(rng, pool.origins);
  const isCrisis = rng() < 0.35;
  const beat = isCrisis ? pick(rng, pool.obstacles) : pick(rng, pool.opportunities);
  const urgency = isCrisis && rng() < 0.55 ? '急' : '常';

  return {
    id: `ev.sim.${era}.${stepIndex}`,
    stepIndex,
    weather,
    subject,
    origin,
    kind: isCrisis ? 'obstacle' : 'opportunity',
    urgency,
    authority: 'candidate',
    requiresCardConfirmation: true,
    summary: sanitizeLoreText(`${origin}传来「${subject}」动向：${beat}（天时：${weather}）。`, 100),
    // 紧急事件自动产出 0 Token 懒加载火漆信封
    envelope:
      urgency === '急'
        ? {
            id: `env.sim.${stepIndex}`,
            from: `${origin}执事`,
            origin,
            urgency: '急',
            subject,
            sealedBody: '',
            lazy: true,
          }
        : null,
  };
}

/**
 * 双速沙盘推演（零 Token 按步快进，遇现金缺口/紧急事件/同期多节点立刻急刹车，支持无损续跑）
 *
 * 严格遵循设计 E1：
 * - 不修改入参 state / rules；
 * - 推进顺序：日历边界 → 天气与可达性 → 跨日单次换班与日程 → 期初节点 → 周期资金试算(单周期只结一次，不足停在扣款前) → 期末节点 → 派生候选事件；
 * - 同一步多个节点按 priority 降序 + id 升序排队，中断恢复绝不漏后续节点、绝不重复扣款或重复换班。
 */
export function runDualSpeedSandbox({
  era = 'ancient',
  seed = 'jinhe-sim',
  rulesVersion = 'v4.0',
  state = {},
  rules = null,
  steps = 1,
  stopOnUrgentEvent = true,
  customPool = null,
  preview = true,
} = {}) {
  const inputCopy = cloneData(state || {});
  const safeRules = rules ? cloneData(rules) : {};
  const effectiveEra = safeRules.era || era || 'ancient';
  const effectiveRulesVersion = String(safeRules.rulesVersion || rulesVersion || 'v4.0');
  const stepUnit = safeRules.stepUnit || inputCopy.stepUnit || defaultStepUnitForEra(effectiveEra);
  const stepSize = Math.max(1, Math.floor(Number(safeRules.stepSize || inputCopy.stepSize || 1)));
  const regionId = String(safeRules.regionId || inputCopy.regionId || 'default');
  const maxBudget = Number.isFinite(Number(safeRules.maxStepBudget))
    ? Math.max(1, Math.min(120, Math.floor(Number(safeRules.maxStepBudget))))
    : 120;
  const safeSteps = Math.max(1, Math.min(maxBudget, Math.floor(Number(steps) || 1)));

  let curStep = Math.max(0, Math.floor(Number(inputCopy.step) || 0));
  const startStep = curStep;
  let cashMinor = Math.round(Number(inputCopy.cashMinor) || 0);
  const startCashMinor = cashMinor;
  const incomeMinor = Math.round(Number(inputCopy.monthlyIncomeMinor) || 0);
  const expenseMinor = Math.round(Number(inputCopy.monthlyExpenseMinor) || 0);
  const scheduledHooks = Array.isArray(inputCopy.scheduledHooks) ? inputCopy.scheduledHooks : [];

  let clock = normalizeClock(inputCopy.clock, effectiveEra);
  const cursor = inputCopy._simCursor ? cloneData(inputCopy._simCursor) : {};
  const settledSteps = new Set(Array.isArray(cursor.settledSteps) ? cursor.settledSteps : []);
  const clockAdvancedSteps = new Set(Array.isArray(cursor.clockAdvancedSteps) ? cursor.clockAdvancedSteps : []);
  const eventRolledSteps = new Set(Array.isArray(cursor.eventRolledSteps) ? cursor.eventRolledSteps : []);
  const completedHookIdsByStep =
    cursor.completedHookIdsByStep && typeof cursor.completedHookIdsByStep === 'object'
      ? cursor.completedHookIdsByStep
      : {};
  let lastShiftChangeDayKey = cursor.lastShiftChangeDayKey || formatClockKeys(clock).dayKey;
  let activeWeather = cursor.activeWeather || inputCopy.activeWeather || null;
  let pendingStep = Number.isFinite(Number(cursor.pendingStep)) ? Number(cursor.pendingStep) : null;

  const logs = [];
  const envelopes = [];
  const candidateEvents = [];
  const candidateActions = [];
  const shiftTransitions = [];
  let interrupted = false;
  let interruptReason = null;
  let interruptDetail = null;
  let nextPendingChoice = null;
  let pendingSameStepHooks = [];
  let stepsCompleted = 0;
  let lastScheduleSnapshot = Array.isArray(cursor.lastScheduleSnapshot) ? cursor.lastScheduleSnapshot : [];

  const getCompletedHookSet = (stepNum) => {
    const key = String(stepNum);
    if (!Array.isArray(completedHookIdsByStep[key])) completedHookIdsByStep[key] = [];
    return completedHookIdsByStep[key];
  };

  const getUncompletedHooks = (stepNum, phase) => {
    const done = new Set(getCompletedHookSet(stepNum));
    const list = scheduledHooks.filter((h) => {
      if (Number(h?.atStep) !== stepNum) return false;
      const hPhase = h?.phase === 'start' ? 'start' : 'end';
      if (hPhase !== phase) return false;
      const hid = String(h?.id || `hook.${stepNum}`);
      return !done.has(hid);
    });
    return sortHooksDeterministically(list);
  };

  // 单步处理子程序：返回 true 表示触发了急刹车暂停
  const processStep = (targetStep) => {
    // 1. 确定日历边界（同一步续跑时不重复推进日历）
    let crossedDay = false;
    let dayKey = formatClockKeys(clock).dayKey;
    if (!clockAdvancedSteps.has(targetStep)) {
      const cal = advanceCalendarClock(clock, stepUnit, stepSize);
      clock = cal.clock;
      crossedDay = cal.crossedDay;
      dayKey = cal.dayKey;
      clockAdvancedSteps.add(targetStep);
    }

    // 2. 计算带有效期的天气和地点可达性
    const weatherRes = resolveActiveWeather({
      activeWeather,
      step: targetStep,
      era: effectiveEra,
      seed,
      rulesVersion: effectiveRulesVersion,
      regionId,
      weatherRules: safeRules.weatherRules,
      customPool,
    });
    activeWeather = weatherRes.weather;

    // 3. 跨日换班（每个新自然日边界严格只换班一次）与日程快照
    if (crossedDay && dayKey !== lastShiftChangeDayKey) {
      lastShiftChangeDayKey = dayKey;
      const schedule = evaluateActorSchedules({
        scheduleRules: safeRules.scheduleRules,
        clock,
        step: targetStep,
        seed,
        rulesVersion: effectiveRulesVersion,
        weather: activeWeather,
      });
      lastScheduleSnapshot = schedule;
      shiftTransitions.push({
        atStep: targetStep,
        dayKey,
        clock: { ...clock },
        assignments: schedule,
      });
      candidateEvents.push({
        id: `ev.shift.${dayKey}`,
        kind: 'shift_change',
        atStep: targetStep,
        dayKey,
        authority: 'candidate',
        requiresCardConfirmation: true,
        summary: `跨入 ${dayKey}，班次轮换 1 次。`,
      });
    } else if (Array.isArray(safeRules.scheduleRules) && safeRules.scheduleRules.length > 0 && lastScheduleSnapshot.length === 0) {
      lastScheduleSnapshot = evaluateActorSchedules({
        scheduleRules: safeRules.scheduleRules,
        clock,
        step: targetStep,
        seed,
        rulesVersion: effectiveRulesVersion,
        weather: activeWeather,
      });
    }

    // 4. 期初既定节点（phase === 'start'，在扣款前触发，按优先级+稳定编号排队）
    const startHooks = getUncompletedHooks(targetStep, 'start');
    if (startHooks.length > 0) {
      const hit = startHooks[0];
      const hid = String(hit.id || `hook.${targetStep}`);
      getCompletedHookSet(targetStep).push(hid);
      const remainingAtStep = [...startHooks.slice(1), ...getUncompletedHooks(targetStep, 'end')];
      pendingStep = targetStep;
      logs.push({
        step: targetStep,
        cashMinor,
        netMinor: 0,
        weather: activeWeather.condition,
        note: sanitizeLoreText(hit.title || hit.summary || '期初既定关口到期', 80),
      });
      interrupted = true;
      interruptReason = 'SCHEDULED_MILESTONE';
      interruptDetail = {
        atStep: targetStep,
        phase: 'start',
        hookId: hid,
        title: sanitizeLoreText(hit.title || '重大关口', 40),
        message: sanitizeLoreText(hit.summary || `第 ${targetStep} 期期初到达重大节点，请推门入戏裁决。`, 120),
      };
      nextPendingChoice = { ...interruptDetail, authority: 'candidate', requiresCardConfirmation: true };
      pendingSameStepHooks = remainingAtStep.map((h) => ({
        id: String(h.id || `hook.${targetStep}`),
        phase: h.phase === 'start' ? 'start' : 'end',
        priority: Number(h.priority) || 0,
        title: sanitizeLoreText(h.title || '待决节点', 40),
      }));
      return true;
    }

    // 5. 周期经济试算（同一周期只能结算一次；资金不足必停在扣款前）
    let net = 0;
    if (!settledSteps.has(targetStep)) {
      net = incomeMinor - expenseMinor;
      if (cashMinor + net < 0) {
        const deficitMinor = -(cashMinor + net);
        pendingStep = targetStep;
        interrupted = true;
        interruptReason = 'CASH_SHORTFALL';
        interruptDetail = {
          atStep: targetStep,
          deficitMinor,
          cashBeforeMinor: cashMinor,
          netMinor: net,
          message: `推进至第 ${targetStep} 期时现金不足（尚差 ${deficitMinor} 最小记账单位），沙盘已急刹车，请决定如何处理资金缺口。`,
        };
        nextPendingChoice = {
          kind: 'cash_shortfall',
          atStep: targetStep,
          deficitMinor,
          authority: 'candidate',
          requiresCardConfirmation: true,
        };
        return true;
      }

      cashMinor += net;
      settledSteps.add(targetStep);
      curStep = targetStep;
      stepsCompleted += 1;
      if (net !== 0) {
        candidateActions.push({
          actionId: `sim.period.${seed}.${targetStep}`,
          kind: net > 0 ? 'income' : 'expense',
          atStep: targetStep,
          amountMinor: Math.abs(net),
          authority: 'candidate',
          requiresCardConfirmation: true,
        });
      }
    }

    // 6. 期末既定节点（phase !== 'start'，按优先级+稳定编号排队，续跑不漏后续节点）
    const endHooks = getUncompletedHooks(targetStep, 'end');
    if (endHooks.length > 0) {
      const hit = endHooks[0];
      const hid = String(hit.id || `hook.${targetStep}`);
      getCompletedHookSet(targetStep).push(hid);
      const rest = endHooks.slice(1);
      pendingStep = rest.length > 0 || !eventRolledSteps.has(targetStep) ? targetStep : null;
      logs.push({
        step: targetStep,
        cashMinor,
        netMinor: net,
        weather: activeWeather.condition,
        note: sanitizeLoreText(hit.title || hit.summary || '重大既定关口到期', 80),
      });
      interrupted = true;
      interruptReason = 'SCHEDULED_MILESTONE';
      interruptDetail = {
        atStep: targetStep,
        phase: 'end',
        hookId: hid,
        title: sanitizeLoreText(hit.title || '重大关口', 40),
        message: sanitizeLoreText(hit.summary || `第 ${targetStep} 期到达重大节点，请推门入戏裁决。`, 120),
      };
      nextPendingChoice = { ...interruptDetail, authority: 'candidate', requiresCardConfirmation: true };
      pendingSameStepHooks = rest.map((h) => ({
        id: String(h.id || `hook.${targetStep}`),
        phase: 'end',
        priority: Number(h.priority) || 0,
        title: sanitizeLoreText(h.title || '待决节点', 40),
      }));
      return true;
    }

    // 7. 组合事件滚动（同一步只滚一次）
    if (!eventRolledSteps.has(targetStep)) {
      eventRolledSteps.add(targetStep);
      const ev = rollCompositeEvent({
        era: effectiveEra,
        seed,
        stepIndex: targetStep,
        rulesVersion: effectiveRulesVersion,
        customPool,
      });
      // 用带有效期的区域天气覆盖展示，保证步内一致
      ev.weather = activeWeather.condition;
      candidateEvents.push(ev);
      logs.push({
        step: targetStep,
        cashMinor,
        netMinor: net,
        weather: activeWeather.condition,
        note: ev.summary,
      });
      if (ev.envelope) envelopes.push(ev.envelope);

      if (stopOnUrgentEvent && ev.urgency === '急') {
        pendingStep = null;
        interrupted = true;
        interruptReason = 'URGENT_EVENT';
        interruptDetail = {
          atStep: targetStep,
          eventId: ev.id,
          title: ev.subject,
          message: ev.summary,
          envelope: ev.envelope,
        };
        nextPendingChoice = { ...interruptDetail, authority: 'candidate', requiresCardConfirmation: true };
        return true;
      }
    }

    pendingStep = null;
    return false;
  };

  // 若上次在同一周期内因多节点或期初节点暂停，先续跑该未完结周期（不重复扣款/换班）
  if (pendingStep !== null && (pendingStep === curStep || pendingStep === curStep + 1)) {
    const paused = processStep(pendingStep);
    if (paused) {
      // 如果本次仅消化了当前已结算步的剩余排队节点，remainingSteps 保持为 safeSteps - stepsCompleted
    }
  }

  // 继续推进后续新周期，直到完成 safeSteps 步或触发急刹车
  while (!interrupted && stepsCompleted < safeSteps) {
    const nextStep = curStep + 1;
    const paused = processStep(nextStep);
    if (paused) break;
  }

  const remainingSteps = Math.max(0, safeSteps - stepsCompleted);
  const lastLog = logs[logs.length - 1];
  const entryPromptBrief = sanitizeLoreText(
    interrupted
      ? `【推门入戏】沙盘自第 ${startStep} 期推至第 ${curStep} 期（余 ${remainingSteps} 期暂停）。触发关口：${interruptDetail?.message || interruptReason}。当前结余 ${cashMinor}。`
      : `【推演摘要】已平稳推进 ${stepsCompleted} 期至第 ${curStep} 期，结余 ${cashMinor}。近况：${lastLog?.note || '平稳无波'}。`,
    150,
  );

  const nextCursor = {
    pendingStep,
    settledSteps: Array.from(settledSteps).sort((a, b) => a - b),
    clockAdvancedSteps: Array.from(clockAdvancedSteps).sort((a, b) => a - b),
    eventRolledSteps: Array.from(eventRolledSteps).sort((a, b) => a - b),
    completedHookIdsByStep,
    lastShiftChangeDayKey,
    activeWeather,
    lastScheduleSnapshot,
  };

  return {
    ok: true,
    preview: Boolean(preview),
    authority: 'candidate',
    requiresCardConfirmation: true,
    rulesVersion: effectiveRulesVersion,
    nextState: {
      ...inputCopy,
      step: curStep,
      cashMinor,
      clock,
      activeWeather,
      _simCursor: nextCursor,
    },
    stepsRequested: safeSteps,
    stepsCompleted,
    remainingSteps,
    interrupted,
    interruptReason,
    interruptDetail,
    stopAtStep: interruptDetail?.atStep || curStep,
    stopClock: clock,
    nextPendingChoice,
    pendingSameStepHooks,
    cashDeltaMinor: cashMinor - startCashMinor,
    cashDeficitMinor: interruptReason === 'CASH_SHORTFALL' ? interruptDetail?.deficitMinor || 0 : 0,
    activeWeather,
    shiftTransitions,
    scheduleSnapshot: lastScheduleSnapshot,
    candidateEvents,
    candidateActions,
    envelopes,
    logs,
    resumeCursor: nextCursor,
    entryPromptBrief,
  };
}
