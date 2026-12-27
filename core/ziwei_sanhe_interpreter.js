/**
 * 金河宇宙 OS 7.0 · S5c 三合派规则解释器、本地白话/文言判词与三层权限档案（纯浏览器 ESM，懒加载）
 *
 * 设计红线：
 * 1. 100% 本地确定性规则解释，先产结构结论，再由同一份结论生成白话与文言判词，严禁模型润色或补断；
 * 2. 严格按三合派（本宫 + 三方四正 + 辅煞 + 四化）成格/破格与互斥组裁决，无命中时只给基础盘面说明，不空造格局；
 * 3. 固定人物默认贡献 0 且尊重 lockedFields；生成型人物本命单维 ±20、限年临时 ±10；事件权重仅调合规事件 [0.8, 1.2]，绝不把零资格变合规；
 * 4. 主模型短提示默认 0 字，获准且非静音时单人 <= 100 汉字，绝不泄隐藏生辰或完整盘；
 * 5. 钦天监三层档案严格分离：真实盘(trueChart) / 登记盘(registeredChart) / 奏报(memorialReport)，绝不越权泄露真实盘或覆盖底层事实。
 */

import { EARTHLY_BRANCHES } from './unified_clock.js';
import { computeNatalChart, buildLuckObservationLayer } from './ziwei_sanhe_engine.js';

export const INTERPRETER_RULE_VERSION = 'jinhe.sanhe_interpreter.v1-trial';
export const TRAIT_DIMENSIONS = Object.freeze([
  'decision',
  'risk',
  'social',
  'responsibility',
  'resilience',
  'obsession',
]);

const AUX_BENEFICS = new Set(['左辅', '右弼', '文昌', '文曲', '天魁', '天钺', '禄存']);
const SHA_STARS = new Set(['擎羊', '陀罗', '火星', '铃星', '地空', '地劫']);

function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function collectPalaceAndSanFangStars(chart, branchIndex) {
  const selfP = chart.palacesByBranch[branchIndex];
  const sf = selfP.sanFangSiZheng;
  const triadA = chart.palacesByBranch[sf.triadA];
  const triadB = chart.palacesByBranch[sf.triadB];
  const opp = chart.palacesByBranch[sf.opposite];

  const selfMajor = selfP.majorStars.map((s) => s.name);
  const selfAll = [...selfMajor, ...selfP.auxStars.map((s) => s.name)];
  const triadAll = [
    ...triadA.majorStars.map((s) => s.name),
    ...triadA.auxStars.map((s) => s.name),
    ...triadB.majorStars.map((s) => s.name),
    ...triadB.auxStars.map((s) => s.name),
  ];
  const oppAll = [...opp.majorStars.map((s) => s.name), ...opp.auxStars.map((s) => s.name)];
  const sanFangAll = [...selfAll, ...triadAll, ...oppAll];

  const selfSihua = [...selfP.majorStars, ...selfP.auxStars].filter((s) => s.natalSihua).map((s) => s.natalSihua);
  const sanFangSihua = [selfP, triadA, triadB, opp]
    .flatMap((p) => [...p.majorStars, ...p.auxStars])
    .filter((s) => s.natalSihua)
    .map((s) => s.natalSihua);

  const beneficsInSanFang = sanFangAll.filter((n) => AUX_BENEFICS.has(n));
  const shaInSelf = selfAll.filter((n) => SHA_STARS.has(n));
  const shaInSanFang = sanFangAll.filter((n) => SHA_STARS.has(n));

  return {
    selfP,
    triadA,
    triadB,
    opp,
    selfMajor,
    selfAll,
    triadAll,
    oppAll,
    sanFangAll,
    selfSihua,
    sanFangSihua,
    beneficsInSanFang,
    shaInSelf,
    shaInSanFang,
  };
}

/**
 * 三合派锁版规则集（每条具备成格/破格/互斥组/优先级/白话与文言同源模板）
 * 注：包含蓝图指定的 ZW-DEMO-01 试验示例规则及多条典型三合格局/四化/限年规则。
 */
export const SANHE_INTERPRETATION_RULES_V1 = Object.freeze([
  Object.freeze({
    id: 'ZW-DEMO-01',
    title: '紫府同宫（寅申得辅）',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 100,
    specificity: 4,
    mutexGroup: 'ming_ziwei_tianfu',
    basis: '命宫位于寅或申，紫微与天府同坐，且三方四正见吉辅、本宫无擎羊陀罗空劫冲破。',
    exceptions: '若缺辅曜降格为普通紫府同宫；若本宫见重煞则转为约束提示。',
    check(ctx) {
      const { selfP, selfMajor, beneficsInSanFang, shaInSelf } = ctx.ming;
      const inYinShen = selfP.branchIndex === 2 || selfP.branchIndex === 8;
      const hasBoth = selfMajor.includes('紫微') && selfMajor.includes('天府');
      if (!inYinShen || !hasBoth) return { matched: false, reason: '未满足寅申紫府同宫' };
      if (beneficsInSanFang.length === 0) return { matched: false, reason: '三方四正缺少吉辅曜' };
      if (shaInSelf.length >= 2) return { matched: false, reason: '本宫重煞冲破成格条件' };
      return { matched: true, matchedStars: ['紫微', '天府', ...beneficsInSanFang.slice(0, 2)] };
    },
    traitDeltas: Object.freeze({ decision: 14, responsibility: 12, social: 6 }),
    eventWeightBias: Object.freeze({ governance: 1.15, delegation: 1.12 }),
    vernacular: '遇事倾向先定人选、再分职责，看重格局秩序与稳妥推进。',
    classical: '紫府寅申同度，兼得辅弼相佐，临事每先择人而后授职，气象端凝。',
    strengths: ['善于统筹布局与权衡全局'],
    blindspots: ['偶有顾全大局而决断偏慢之虞'],
    choices: ['先立骨干人手再放权执行'],
  }),
  Object.freeze({
    id: 'ZW-DEMO-01B',
    title: '紫府同宫（常格降级）',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 80,
    specificity: 2,
    mutexGroup: 'ming_ziwei_tianfu',
    basis: '命宫紫微天府同宫，但缺辅曜或见煞约束。',
    exceptions: '若成 ZW-DEMO-01 则被互斥组优胜替代。',
    check(ctx) {
      const { selfMajor } = ctx.ming;
      if (selfMajor.includes('紫微') && selfMajor.includes('天府')) {
        return { matched: true, matchedStars: ['紫微', '天府'] };
      }
      return { matched: false, reason: '命宫非紫府同宫' };
    },
    traitDeltas: Object.freeze({ decision: 8, responsibility: 6 }),
    eventWeightBias: Object.freeze({ governance: 1.06 }),
    vernacular: '处事仍有主见与守成之心，但外部助力不足，须事必躬亲。',
    classical: '紫府虽同度而辅佐未齐，守成有余，开疆仍赖亲力而为。',
    strengths: ['基础稳重，不轻易自乱阵脚'],
    blindspots: ['缺少左膀右臂时易感独木难支'],
    choices: ['先补足可靠副手再扩摊子'],
  }),
  Object.freeze({
    id: 'ZW-SH-02',
    title: '杀破狼三方会照',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 95,
    specificity: 3,
    mutexGroup: 'ming_core_pattern',
    basis: '命宫、财帛、官禄三方会齐七杀、破军、贪狼。',
    exceptions: '无三方齐会时不成立。',
    check(ctx) {
      const sf = ctx.ming.sanFangAll;
      if (sf.includes('七杀') && sf.includes('破军') && sf.includes('贪狼')) {
        return { matched: true, matchedStars: ['七杀', '破军', '贪狼'] };
      }
      return { matched: false, reason: '三方未齐见杀破狼' };
    },
    traitDeltas: Object.freeze({ risk: 15, decision: 10, obsession: 8 }),
    eventWeightBias: Object.freeze({ expedition: 1.18, reform: 1.15, routine: 0.88 }),
    vernacular: '偏爱在变动中寻机破局，面对风险敢于押注，不喜长期困守旧规。',
    classical: '杀破狼三方会照，动中取势，性烈敢断，不甘久居绳墨之下。',
    strengths: ['行动力强，危机中能迅速破局'],
    blindspots: ['连番变阵易透支人手与口碑'],
    choices: ['把大变革拆成可回退的小步'],
  }),
  Object.freeze({
    id: 'ZW-SH-03',
    title: '机月同梁作吏格',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 90,
    specificity: 3,
    mutexGroup: 'ming_core_pattern',
    basis: '命宫三方四正会见天机、太阴、天同、天梁中至少三曜。',
    exceptions: '三方未凑足三曜时不成立。',
    check(ctx) {
      const pool = ['天机', '太阴', '天同', '天梁'];
      const hit = pool.filter((s) => ctx.ming.sanFangAll.includes(s));
      if (hit.length >= 3) return { matched: true, matchedStars: hit };
      return { matched: false, reason: '机月同梁不足三曜' };
    },
    traitDeltas: Object.freeze({ responsibility: 12, social: 8, risk: -8 }),
    eventWeightBias: Object.freeze({ diplomacy: 1.15, bureaucracy: 1.14, gamble: 0.85 }),
    vernacular: '长于条理筹划与依章办事，重视长远稳定，不轻冒孤注一掷之险。',
    classical: '机月同梁汇于三方，擅筹算、重章程，宜参赞谋划而忌躁进。',
    strengths: ['思虑周密，善于协调规章与人情'],
    blindspots: ['面对突发乱局时容易思前想后'],
    choices: ['提前备好两套预案再临场应对'],
  }),
  Object.freeze({
    id: 'ZW-SH-04',
    title: '命宫空宫借看对宫',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 70,
    specificity: 2,
    mutexGroup: 'ming_empty_borrowed',
    basis: '命宫无正曜主星，依三合派规则借看迁移宫主星，实体仍为空宫。',
    exceptions: '命宫有主星时不触发。',
    check(ctx) {
      const p = ctx.ming.selfP;
      if (p.isEmptyMajor && p.borrowedFromOpposite) {
        return { matched: true, matchedStars: p.borrowedOppositeStars.map((s) => `${s.name}(借看)`) };
      }
      return { matched: false, reason: '命宫有主星或对宫亦空' };
    },
    traitDeltas: Object.freeze({ social: 10, resilience: 6 }),
    eventWeightBias: Object.freeze({ travel: 1.12, adaptation: 1.1 }),
    vernacular: '命宫无主星而借看对宫迁移，性情随境而转，外缘与环境对自身影响尤为显著。',
    classical: '命垣无正曜，借照迁移之星，随境迁化，外助与时势每定其向背。',
    strengths: ['适应力强，能顺势融入不同圈层'],
    blindspots: ['缺少主心骨时易受旁人节奏牵引'],
    choices: ['先择良友与好去处，借势成事'],
  }),
  Object.freeze({
    id: 'ZW-SH-05',
    title: '三方见生年化禄',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 65,
    specificity: 2,
    mutexGroup: 'natal_sihua_lu',
    basis: '命宫三方四正得生年化禄照临。',
    exceptions: '三方四正未见生年化禄时不触发。',
    check(ctx) {
      if (ctx.ming.sanFangSihua.includes('禄')) {
        return { matched: true, matchedStars: ['生年化禄'] };
      }
      return { matched: false, reason: '三方四正未见生年化禄' };
    },
    traitDeltas: Object.freeze({ social: 8, resilience: 6 }),
    eventWeightBias: Object.freeze({ trade: 1.12, networking: 1.1 }),
    vernacular: '三方得生年化禄，人缘与财路周转较为顺手，遇事多有转圜余地。',
    classical: '三方逢生年化禄，财源与人情自有活水，逢急多见转机。',
    strengths: ['善于把资源与人情串成活局'],
    blindspots: ['顺境久了易疏于防备暗亏'],
    choices: ['趁顺势留足备用底仓'],
  }),
  Object.freeze({
    id: 'ZW-SH-06',
    title: '本宫见生年化忌制约',
    targetPalace: '命宫',
    layer: 'natal',
    priority: 65,
    specificity: 2,
    mutexGroup: 'natal_sihua_ji',
    basis: '命宫本宫坐生年化忌，主执念较深、易反复推敲。',
    exceptions: '本宫无生年化忌时不触发。',
    check(ctx) {
      if (ctx.ming.selfSihua.includes('忌')) {
        return { matched: true, matchedStars: ['生年化忌'] };
      }
      return { matched: false, reason: '命宫本宫未坐生年化忌' };
    },
    traitDeltas: Object.freeze({ obsession: 12, resilience: -4 }),
    eventWeightBias: Object.freeze({ investigation: 1.12, reconciliation: 0.9 }),
    vernacular: '命宫坐生年化忌，对认定的事容易较真执着，需防钻牛角尖。',
    classical: '生年化忌入命垣，志念深固而易自纠，须防因执生滞。',
    strengths: ['专注力强，查漏补缺极有耐心'],
    blindspots: ['遇逆耳之言或失误时易耿耿于怀'],
    choices: ['定下止损界限，避免在旧账里空耗'],
  }),
  Object.freeze({
    id: 'ZW-DEC-01',
    title: '大限入运承势',
    targetPalace: '大限命宫',
    layer: 'decadal',
    priority: 60,
    specificity: 2,
    mutexGroup: 'decadal_active',
    basis: '当前虚岁已入大限，观察十年背景大限命宫与大限四化。',
    exceptions: '未入限或未传入观察层时不触发。',
    check(ctx) {
      const dec = ctx.luck?.decadalLayer;
      if (dec && dec.status === 'active') {
        return { matched: true, matchedStars: [`大限${dec.mingBranch}宫`, `大限${dec.stem}干四化`] };
      }
      return { matched: false, reason: '未入大限或无观察层' };
    },
    traitDeltas: Object.freeze({ decision: 4, resilience: 4 }),
    eventWeightBias: Object.freeze({ milestone: 1.08 }),
    vernacular: '当前正行十年大限，主调随大限命宫与大限四化展开，宜顺大势调整节奏。',
    classical: '行运既入大限，十年气象以限垣为主，宜审势而动。',
    strengths: ['十年阶段目标相对明晰'],
    blindspots: ['跨限交替期易沿用旧惯性'],
    choices: ['按当前大限重点重新排事务轻重'],
  }),
  Object.freeze({
    id: 'ZW-ANN-01',
    title: '流年太岁引动',
    targetPalace: '流年命宫',
    layer: 'annual',
    priority: 55,
    specificity: 2,
    mutexGroup: 'annual_active',
    basis: '流年太岁地支与流年天干四化引动当年机会与压力。',
    exceptions: '未出生或无流年观察层时不触发。',
    check(ctx) {
      const ann = ctx.luck?.annualLayer;
      if (ann && !ctx.luck?.preBirth) {
        return { matched: true, matchedStars: [`流年${ann.ganZhi}`, `太岁${ann.branch}宫`] };
      }
      return { matched: false, reason: '无有效流年层' };
    },
    traitDeltas: Object.freeze({ risk: 3 }),
    eventWeightBias: Object.freeze({ yearly_opportunity: 1.06 }),
    vernacular: '本年流年太岁引动对应宫位与四化，主当年具体机遇与短期压力，不改本命底色。',
    classical: '岁君临垣，流年四化止主一岁之机变与劳逸，不移本命根基。',
    strengths: ['当年机缘节点清晰可见'],
    blindspots: ['切忌把一年顺逆误作终身定局'],
    choices: ['把握当年发力点，稳住本命基本盘'],
  }),
]);

export const INTERPRETER_MANIFEST = Object.freeze({
  ruleVersion: INTERPRETER_RULE_VERSION,
  ruleCount: SANHE_INTERPRETATION_RULES_V1.length,
  fingerprint: fnv1aHex(
    JSON.stringify(
      SANHE_INTERPRETATION_RULES_V1.map((r) => ({
        id: r.id,
        layer: r.layer,
        priority: r.priority,
        mutexGroup: r.mutexGroup,
        vernacular: r.vernacular,
        classical: r.classical,
      }))
    )
  ),
});

/**
 * 解释三合派本命盘（+ 可选大限/流年观察层），输出同源结构结论、白话与文言判词
 */
export function interpretSanheChart(
  natalChart,
  {
    luckLayer = null,
    showEvidence = true,
    rules = SANHE_INTERPRETATION_RULES_V1,
    characterType = 'fixed', // 'fixed' | 'generated'
    lockedFields = [],
  } = {}
) {
  if (!natalChart || !natalChart.ok || natalChart.uncertainBirthTime) {
    return {
      ok: false,
      code: natalChart?.uncertainBirthTime ? 'UNCERTAIN_BIRTH_TIME_NO_SINGLE_VERDICT' : 'INVALID_NATAL_CHART',
      message: natalChart?.uncertainBirthTime
        ? '出生时辰未定，仅提供十二时辰候选差异，不生成唯一正式判词。'
        : '无效本命盘，无法生成本地判词。',
    };
  }

  const mingCtx = collectPalaceAndSanFangStars(natalChart, natalChart.core.mingBranch);
  const evalCtx = { natalChart, ming: mingCtx, luck: luckLayer };

  // 1. 规则匹配与排除
  const matchedRaw = [];
  const unmatchedLog = [];
  for (const rule of rules) {
    const res = rule.check(evalCtx);
    if (res.matched) {
      matchedRaw.push({ rule, matchedStars: res.matchedStars || [] });
    } else {
      unmatchedLog.push({ ruleId: rule.id, reason: res.reason || '条件不满足' });
    }
  }

  // 2. 按作用层(natal > decadal > annual) -> 具体度 -> 优先级 -> 固定编号排序
  const layerOrder = { natal: 0, decadal: 1, annual: 2 };
  matchedRaw.sort((a, b) => {
    const la = layerOrder[a.rule.layer] ?? 9;
    const lb = layerOrder[b.rule.layer] ?? 9;
    if (la !== lb) return la - lb;
    if ((b.rule.specificity || 0) !== (a.rule.specificity || 0)) return (b.rule.specificity || 0) - (a.rule.specificity || 0);
    if ((b.rule.priority || 0) !== (a.rule.priority || 0)) return (b.rule.priority || 0) - (a.rule.priority || 0);
    return a.rule.id.localeCompare(b.rule.id);
  });

  // 3. 互斥组裁决（保留优胜规则，舍弃项记录理由）
  const kept = [];
  const discardedRules = [];
  const seenMutex = new Map();
  for (const item of matchedRaw) {
    const grp = item.rule.mutexGroup;
    if (grp && seenMutex.has(grp)) {
      discardedRules.push({
        ruleId: item.rule.id,
        mutexGroup: grp,
        supersededBy: seenMutex.get(grp),
        reason: `互斥组 ${grp} 已被更高优先级规则 ${seenMutex.get(grp)} 替代`,
      });
      continue;
    }
    if (grp) seenMutex.set(grp, item.rule.id);
    kept.push(item);
  }

  // 4. 结构化判语条目（白话与文言严格同源，绑定证据链）
  const verdictItems = kept.map(({ rule, matchedStars }) => ({
    ruleId: rule.id,
    title: rule.title,
    layer: rule.layer,
    palaceName: rule.targetPalace,
    vernacular: rule.vernacular,
    classical: rule.classical,
    evidence: showEvidence
      ? {
          ruleId: rule.id,
          layer: rule.layer,
          palaceName: rule.targetPalace,
          branch: EARTHLY_BRANCHES[natalChart.core.mingBranch],
          matchedStars,
          basis: rule.basis,
        }
      : null,
  }));

  // 若无任何格局规则命中，给客观基础盘面说明（严禁空造格局）
  if (verdictItems.length === 0) {
    const mingMajors = mingCtx.selfMajor.length ? mingCtx.selfMajor.join('、') : '空宫（借看对宫）';
    verdictItems.push({
      ruleId: 'ZW-BASE-FALLBACK',
      title: '基础盘面说明',
      layer: 'natal',
      palaceName: '命宫',
      vernacular: `命宫落${natalChart.core.mingGanZhi}（${natalChart.core.wuxingJu.juLabel}），正曜为${mingMajors}，未触发特殊成格规则，按常规盘面参考。`,
      classical: `命垣在${natalChart.core.mingGanZhi}，局属${natalChart.core.wuxingJu.juLabel}，正曜见${mingMajors}，无特格成象，循常理观之。`,
      evidence: showEvidence
        ? {
            ruleId: 'ZW-BASE-FALLBACK',
            layer: 'natal',
            palaceName: '命宫',
            branch: EARTHLY_BRANCHES[natalChart.core.mingBranch],
            matchedStars: mingCtx.selfMajor,
            basis: '基础星位直述，未编造额外格局。',
          }
        : null,
    });
  }

  // 5. 人物性格维度倾向计算（严格遵守 §4 边界：固定人物贡献 0；生成人物本命 ±20、限年 ±10）
  const lockedSet = new Set(Array.isArray(lockedFields) ? lockedFields : []);
  const natalTraits = Object.fromEntries(TRAIT_DIMENSIONS.map((d) => [d, 0]));
  const tempTraits = Object.fromEntries(TRAIT_DIMENSIONS.map((d) => [d, 0]));
  const combinedTraits = Object.fromEntries(TRAIT_DIMENSIONS.map((d) => [d, 0]));
  const eventBiasAccumulator = {};

  for (const { rule } of kept) {
    const deltas = rule.traitDeltas || {};
    for (const [dim, val] of Object.entries(deltas)) {
      if (!(dim in natalTraits)) continue;
      if (rule.layer === 'natal') natalTraits[dim] += val;
      else tempTraits[dim] += val;
    }
    for (const [tag, mult] of Object.entries(rule.eventWeightBias || {})) {
      eventBiasAccumulator[tag] = (eventBiasAccumulator[tag] || 1) * mult;
    }
  }

  for (const dim of TRAIT_DIMENSIONS) {
    if (characterType === 'fixed' || lockedSet.has(dim) || lockedSet.has('personality')) {
      natalTraits[dim] = 0;
      tempTraits[dim] = 0;
      combinedTraits[dim] = 0;
    } else {
      natalTraits[dim] = clamp(natalTraits[dim], -20, 20);
      tempTraits[dim] = clamp(tempTraits[dim], -10, 10);
      combinedTraits[dim] = clamp(natalTraits[dim] + tempTraits[dim], -100, 100);
    }
  }

  // 6. 组装八大正式输出板块（无确定依据明确标缺口）
  const twelvePalacesSummary = natalChart.palacesByBranch.map((p) => ({
    palaceName: p.palaceName,
    ganZhi: p.ganZhi,
    isShenPalace: p.isShenPalace,
    majorStars: p.majorStars.map((s) => `${s.name}${s.brightness ? `(${s.brightness})` : ''}${s.natalSihua ? `[化${s.natalSihua}]` : ''}`),
    borrowedFromOpposite: p.borrowedFromOpposite,
    borrowedStars: p.borrowedOppositeStars.map((s) => `${s.name}(借看)`),
  }));

  const strengths = kept.flatMap((k) => k.rule.strengths || []);
  const blindspots = kept.flatMap((k) => k.rule.blindspots || []);
  const choices = kept.flatMap((k) => k.rule.choices || []);

  const sections = {
    mingShenOverview: {
      mingGanZhi: natalChart.core.mingGanZhi,
      shenAttachedPalace: natalChart.core.shenAttachedPalace,
      wuxingJu: natalChart.core.wuxingJu.juLabel,
      direction: natalChart.core.direction.label,
      vernacular: `命宫${natalChart.core.mingGanZhi}（${natalChart.core.wuxingJu.juLabel}），身宫附于${natalChart.core.shenAttachedPalace}，排限${natalChart.core.direction.label}。`,
      classical: `命坐${natalChart.core.mingGanZhi}，${natalChart.core.wuxingJu.juLabel}，身寄${natalChart.core.shenAttachedPalace}，限运${natalChart.core.direction.label}。`,
    },
    twelvePalaces: twelvePalacesSummary,
    sanFangEvidence: {
      selfBranch: EARTHLY_BRANCHES[mingCtx.selfP.branchIndex],
      triadBranches: [EARTHLY_BRANCHES[mingCtx.triadA.branchIndex], EARTHLY_BRANCHES[mingCtx.triadB.branchIndex]],
      oppositeBranch: EARTHLY_BRANCHES[mingCtx.opp.branchIndex],
      benefics: mingCtx.beneficsInSanFang,
      shaStars: mingCtx.shaInSanFang,
    },
    patternsAndConstraints: {
      verdictItems,
      discardedRules,
    },
    personalityStrengthsAndBlindspots: {
      strengths: strengths.length ? strengths : ['未触发特格，保持中性平稳基准'],
      blindspots: blindspots.length ? blindspots : ['暂无显著格局偏失提示'],
    },
    relationAndAffairTendencies: {
      characterType,
      lockedFields: [...lockedSet],
      natalTraits,
      tempTraits,
      combinedTraits,
    },
    decadalAndAnnual: luckLayer
      ? {
          available: true,
          targetLunarYear: luckLayer.targetLunarYear,
          nominalAge: luckLayer.nominalAge,
          preBirth: luckLayer.preBirth,
          preLimit: luckLayer.preLimit,
          decadalStatus: luckLayer.decadalLayer?.status || 'none',
          annualGanZhi: luckLayer.annualLayer?.ganZhi || null,
        }
      : {
          available: false,
          gapNote: '未提供目标年份观察层，限年分述暂缺。',
        },
    actionableChoices: choices.length ? choices : ['按当前处境与自身意愿稳步决策'],
  };

  return {
    ok: true,
    interpreterVersion: INTERPRETER_RULE_VERSION,
    interpreterFingerprint: INTERPRETER_MANIFEST.fingerprint,
    chartRuleVersion: natalChart.ruleVersion,
    showEvidence: Boolean(showEvidence),
    sameSourceDualStyle: true,
    verdictText: {
      vernacular: verdictItems.map((v) => v.vernacular).join(' '),
      classical: verdictItems.map((v) => v.classical).join(' '),
    },
    sections,
    eventBiasMap: Object.fromEntries(
      Object.entries(eventBiasAccumulator).map(([k, v]) => [k, Number(clamp(v, 0.8, 1.2).toFixed(3))])
    ),
    unmatchedRuleCount: unmatchedLog.length,
  };
}

/**
 * 候选事件权重调节：仅对已合规事件（eligible === true）乘以 [0.8, 1.2]，绝不把零资格变合规
 */
export function applyZiweiEventWeights(candidateEvents = [], interpretation = null) {
  const biasMap = interpretation?.eventBiasMap || {};
  return candidateEvents.map((ev) => {
    const baseWeight = Number(ev.baseWeight ?? 1);
    if (!ev.eligible || baseWeight <= 0) {
      return {
        ...ev,
        eligible: false,
        multiplier: 1,
        finalWeight: 0,
      };
    }
    const rawMult = ev.tag && biasMap[ev.tag] ? biasMap[ev.tag] : 1;
    const multiplier = Number(clamp(rawMult, 0.8, 1.2).toFixed(3));
    return {
      ...ev,
      eligible: true,
      multiplier,
      finalWeight: Number((baseWeight * multiplier).toFixed(4)),
    };
  });
}

/**
 * 主模型短行为提示（默认关闭 0 字；获准且非全局静音时单人 <= 100 汉字，绝不泄生辰或完整盘）
 */
export function buildModelShortHint(
  interpretation,
  { actorName = '此人', enabled = false, globalMuted = false, maxChars = 100 } = {}
) {
  if (!enabled || globalMuted || !interpretation?.ok) return '';
  const limit = Math.min(100, Math.max(10, Math.trunc(Number(maxChars) || 100)));
  const lead = interpretation.sections?.patternsAndConstraints?.verdictItems?.[0]?.vernacular || '';
  const text = `${actorName}行事倾向：${lead}`.replace(/\s+/g, '');
  return text.length > limit ? text.slice(0, limit) : text;
}

/**
 * 钦天监三层盘面权限档案馆：
 * 分列真实盘(trueChart)、礼部登记盘(registeredChart)、钦天监奏报(memorialReport)；
 * 绝不向不知情者泄露真实盘，奏报绝不覆盖底层真实结果。
 */
export function createQintianjianDossier({
  actorId,
  trueBirthInput,
  registeredBirthInput = null,
  targetLunarYear = null,
  authorizedTrueViewers = [],
  memorialBasis = 'registered', // 'registered' | 'true'
}) {
  const trueChart = computeNatalChart(trueBirthInput);
  const trueLuck = targetLunarYear && trueChart.ok ? buildLuckObservationLayer(trueChart, { targetLunarYear }) : null;
  const trueInterp = trueChart.ok ? interpretSanheChart(trueChart, { luckLayer: trueLuck }) : null;

  const regInput = registeredBirthInput || trueBirthInput;
  const registeredChart = computeNatalChart(regInput);
  const regLuck = targetLunarYear && registeredChart.ok ? buildLuckObservationLayer(registeredChart, { targetLunarYear }) : null;
  const regInterp = registeredChart.ok ? interpretSanheChart(registeredChart, { luckLayer: regLuck }) : null;

  const discrepancyDetected = Boolean(
    trueChart.ok &&
      registeredChart.ok &&
      (trueChart.core.mingGanZhi !== registeredChart.core.mingGanZhi ||
        trueChart.birthFact.shichen?.shichenIndex !== registeredChart.birthFact.shichen?.shichenIndex ||
        trueChart.birthFact.lunarDay !== registeredChart.birthFact.lunarDay)
  );

  const memorialSource = memorialBasis === 'true' ? trueInterp : regInterp;
  const memorialReport = Object.freeze({
    basis: memorialBasis,
    verdictClassical: memorialSource?.verdictText?.classical || '资料未备，暂难具奏。',
    verdictVernacular: memorialSource?.verdictText?.vernacular || '资料不全，暂无法出具判语。',
    cannotOverwriteTrueChart: true,
  });

  const viewerSet = new Set(authorizedTrueViewers);

  return {
    actorId,
    discrepancyDetected,
    getViewForViewer({ viewerId, role = 'public' } = {}) {
      const canSeeTrue = role === 'emperor_inner_court' || viewerSet.has(viewerId);
      return {
        actorId,
        viewerId: viewerId || 'anonymous',
        canSeeTrueChart: canSeeTrue,
        trueChart: canSeeTrue ? trueChart : null,
        trueInterpretation: canSeeTrue ? trueInterp : null,
        registeredChart,
        registeredInterpretation: regInterp,
        memorialReport,
        discrepancyVisible: canSeeTrue ? discrepancyDetected : false,
      };
    },
    grantTrueViewer(viewerId) {
      if (viewerId) viewerSet.add(viewerId);
    },
    revokeTrueViewer(viewerId) {
      viewerSet.delete(viewerId);
    },
  };
}
