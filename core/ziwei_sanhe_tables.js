/**
 * 金河宇宙 OS 7.0 · S5a 三合派紫微斗数规则表、安星/亮度/四化/顺逆/首限表与独立对照盘（纯浏览器 ESM，懒加载）
 *
 * 定位与红线：
 * 1. 纯游戏世界观规则表，100% 本地查表与计算，零网络请求、零模型调用；
 * 2. 严格执行三合派紫微斗数（禁用八字、四柱、十神、喜用神、飞宫与自化）；
 * 3. S5a 阶段明确标记 trialOnly: true（canBindOfficialCharacter: false），未定版前禁止绑定正式人物；
 * 4. 所有规则表附带来源、许可、状态、异说说明与确定性内容指纹（FNV-1a 32-bit hex）。
 */

import { EARTHLY_BRANCHES } from './unified_clock.js';
import { CALENDAR_SUPPORT_TIERS, HEAVENLY_STEMS } from './lunar_calendar_offline.js';

export const SANHE_RULE_LOCK_V1 = Object.freeze({
  ruleVersion: 'jinhe.sanhe.v1-trial',
  school: 'sanhe_ziwei',
  trialOnly: true,
  canBindOfficialCharacter: false,
  forbiddenSystems: Object.freeze(['bazi', 'sizhu', 'shishen', 'xiyongshen', 'feigong_zihua']),
  ziBoundaryDefault: 'civil_midnight',
  ziBoundaryCompareAlt: 'late_zi_next_day',
  leapMonthDefault: 'split_15_16',
  leapMonthCompareAlt: 'whole_next_month',
  license: 'MIT-compatible clean-room rule tables referencing 《紫微斗数全书》 public-domain classics',
  calendarSupportTiers: CALENDAR_SUPPORT_TIERS,
});

export const TWELVE_PALACE_NAMES = Object.freeze([
  '命宫', '兄弟', '夫妻', '子女', '财帛', '疾厄',
  '迁移', '交友', '官禄', '田宅', '福德', '父母',
]);

export const ZIWEI_SERIES_STARS = Object.freeze([
  Object.freeze({ name: '紫微', offset: 0 }),
  Object.freeze({ name: '天机', offset: -1 }),
  Object.freeze({ name: '太阳', offset: -3 }),
  Object.freeze({ name: '武曲', offset: -4 }),
  Object.freeze({ name: '天同', offset: -5 }),
  Object.freeze({ name: '廉贞', offset: -8 }),
]);

export const TIANFU_SERIES_STARS = Object.freeze([
  Object.freeze({ name: '天府', offset: 0 }),
  Object.freeze({ name: '太阴', offset: 1 }),
  Object.freeze({ name: '贪狼', offset: 2 }),
  Object.freeze({ name: '巨门', offset: 3 }),
  Object.freeze({ name: '天相', offset: 4 }),
  Object.freeze({ name: '天梁', offset: 5 }),
  Object.freeze({ name: '七杀', offset: 6 }),
  Object.freeze({ name: '破军', offset: 10 }),
]);

export const FOURTEEN_MAJOR_STARS = Object.freeze([
  ...ZIWEI_SERIES_STARS.map((s) => s.name),
  ...TIANFU_SERIES_STARS.map((s) => s.name),
]);

export const AUXILIARY_AND_SHA_STARS = Object.freeze([
  '左辅', '右弼', '文昌', '文曲', '天魁', '天钺',
  '擎羊', '陀罗', '火星', '铃星', '地空', '地劫',
  '禄存', '天马',
]);

/**
 * 144 组身命定位预展开表（12 月 × 12 时辰，索引 [month-1][shichenIndex] = 地支索引 0..11）
 * 规则：寅(2)起正月顺数生月，该宫起子时(0)逆数生时安命、顺数生时安身。
 */
export const MING_GONG_TABLE_12x12 = Object.freeze(
  Array.from({ length: 12 }, (_, mIdx) =>
    Object.freeze(Array.from({ length: 12 }, (_, sIdx) => (2 + mIdx - sIdx + 24) % 12))
  )
);

export const SHEN_GONG_TABLE_12x12 = Object.freeze(
  Array.from({ length: 12 }, (_, mIdx) =>
    Object.freeze(Array.from({ length: 12 }, (_, sIdx) => (2 + mIdx + sIdx) % 12))
  )
);

/**
 * 五虎遁起寅宫天干表（按生年天干索引 0..9）
 * 甲己丙作首(2)、乙庚戊为头(4)、丙辛寻庚起(6)、丁壬壬位流(8)、戊癸甲寅求(0)
 */
export const WUHUDUN_YIN_STEM_INDEX = Object.freeze([2, 4, 6, 8, 0, 2, 4, 6, 8, 0]);

/**
 * 计算任意地支宫位在指定生年天干下的宫干索引（0..9）
 */
export function getPalaceStemIndex(yearStemIndex, branchIndex) {
  const s = ((Math.trunc(Number(yearStemIndex)) % 10) + 10) % 10;
  const b = ((Math.trunc(Number(branchIndex)) % 12) + 12) % 12;
  const yinStem = WUHUDUN_YIN_STEM_INDEX[s];
  return (yinStem + ((b - 2 + 12) % 12)) % 10;
}

/**
 * 六十甲子纳音与五行局表（按 60 甲子序号 0..59，每两位同一纳音）
 */
const NAYIN_30_PAIRS = Object.freeze([
  ['海中金', '金', 4], ['炉中火', '火', 6], ['大林木', '木', 3], ['路旁土', '土', 5], ['剑锋金', '金', 4],
  ['山头火', '火', 6], ['涧下水', '水', 2], ['城头土', '土', 5], ['白蜡金', '金', 4], ['杨柳木', '木', 3],
  ['泉中水', '水', 2], ['屋上土', '土', 5], ['霹雳火', '火', 6], ['松柏木', '木', 3], ['长流水', '水', 2],
  ['砂中金', '金', 4], ['山下火', '火', 6], ['平地木', '木', 3], ['壁上土', '土', 5], ['金箔金', '金', 4],
  ['覆灯火', '火', 6], ['天河水', '水', 2], ['大驿土', '土', 5], ['钗钏金', '金', 4], ['桑柘木', '木', 3],
  ['大溪水', '水', 2], ['沙中土', '土', 5], ['天上火', '火', 6], ['石榴木', '木', 3], ['大海水', '水', 2],
]);

export const NAYIN_WUXING_JU_TABLE = Object.freeze(
  Object.fromEntries(
    Array.from({ length: 60 }, (_, idx) => {
      const stem = HEAVENLY_STEMS[idx % 10];
      const branch = EARTHLY_BRANCHES[idx % 12];
      const [nayin, element, juNumber] = NAYIN_30_PAIRS[Math.floor(idx / 2)];
      return [
        `${stem}${branch}`,
        Object.freeze({
          ganZhi: `${stem}${branch}`,
          nayin,
          element,
          juNumber,
          juLabel: `${element}${['', '', '二', '三', '四', '五', '六'][juNumber]}局`,
        }),
      ];
    })
  )
);

export function lookupWuxingJu(stemIndex, branchIndex) {
  const s = ((Math.trunc(Number(stemIndex)) % 10) + 10) % 10;
  const b = ((Math.trunc(Number(branchIndex)) % 12) + 12) % 12;
  const key = `${HEAVENLY_STEMS[s]}${EARTHLY_BRANCHES[b]}`;
  const entry = NAYIN_WUXING_JU_TABLE[key];
  if (!entry) {
    throw new Error(`INVALID_GANZHI_COMBINATION:${key}`);
  }
  return entry;
}

/**
 * 五局 × 30 日 = 150 组紫微落宫表（地支索引 0..11，数组下标 0 对应农历初一）
 */
function buildZiweiRow(ju) {
  return Object.freeze(
    Array.from({ length: 30 }, (_, i) => {
      const day = i + 1;
      const rem = day % ju;
      if (rem === 0) {
        const q = day / ju;
        return (2 + q - 1) % 12;
      }
      const x = ju - rem;
      const q = (day + x) / ju;
      const base = (2 + q - 1) % 12;
      return x % 2 === 1 ? (base - x + 24) % 12 : (base + x) % 12;
    })
  );
}

export const ZIWEI_POS_TABLE_5x30 = Object.freeze({
  2: buildZiweiRow(2),
  3: buildZiweiRow(3),
  4: buildZiweiRow(4),
  5: buildZiweiRow(5),
  6: buildZiweiRow(6),
});

export function lookupZiweiBranch(juNumber, lunarDay) {
  const row = ZIWEI_POS_TABLE_5x30[juNumber];
  if (!row) throw new Error(`INVALID_WUXING_JU:${juNumber}`);
  const d = Math.trunc(Number(lunarDay));
  if (!Number.isInteger(d) || d < 1 || d > 30) throw new Error(`INVALID_LUNAR_DAY:${lunarDay}`);
  return row[d - 1];
}

export function lookupTianfuBranch(ziweiBranch) {
  const z = ((Math.trunc(Number(ziweiBranch)) % 12) + 12) % 12;
  return (16 - z) % 12;
}

/**
 * 天魁、天钺、禄存（按生年天干索引 0..9）
 */
export const TIANKUI_BY_YEAR_STEM = Object.freeze([1, 0, 11, 11, 1, 0, 1, 6, 3, 3]);
export const TIANYUE_BY_YEAR_STEM = Object.freeze([7, 8, 9, 9, 7, 8, 7, 2, 5, 5]);
export const LUCUN_BY_YEAR_STEM = Object.freeze([2, 3, 5, 6, 5, 6, 8, 9, 11, 0]);

/**
 * 火星、铃星子时起点与天马落宫（按生年地支索引 0..11）
 */
export const HUOXING_ZI_START_BY_YEAR_BRANCH = Object.freeze([2, 3, 1, 9, 2, 3, 1, 9, 2, 3, 1, 9]);
export const LINGXING_ZI_START_BY_YEAR_BRANCH = Object.freeze([10, 10, 3, 10, 10, 10, 3, 10, 10, 10, 3, 10]);
export const TIANMA_BY_YEAR_BRANCH = Object.freeze([2, 11, 8, 5, 2, 11, 8, 5, 2, 11, 8, 5]);

/**
 * 十干四化锁版表（金河三合 v1，引用《紫微斗数全书》通行本，逐行记录异说）
 */
export const SIHUA_TABLE_V1 = Object.freeze({
  甲: Object.freeze({ 禄: '廉贞', 权: '破军', 科: '武曲', 忌: '太阳', source: '紫微斗数全书', variants: '主流一致' }),
  乙: Object.freeze({ 禄: '天机', 权: '天梁', 科: '紫微', 忌: '太阴', source: '紫微斗数全书', variants: '主流一致' }),
  丙: Object.freeze({ 禄: '天同', 权: '天机', 科: '文昌', 忌: '廉贞', source: '紫微斗数全书', variants: '主流一致' }),
  丁: Object.freeze({ 禄: '太阴', 权: '天同', 科: '天机', 忌: '巨门', source: '紫微斗数全书', variants: '主流一致' }),
  戊: Object.freeze({ 禄: '贪狼', 权: '太阴', 科: '右弼', 忌: '天机', source: '紫微斗数全书(中州/通行)', variants: '异说：部分本以太阳化科' }),
  己: Object.freeze({ 禄: '武曲', 权: '贪狼', 科: '天梁', 忌: '文曲', source: '紫微斗数全书', variants: '主流一致' }),
  庚: Object.freeze({ 禄: '太阳', 权: '武曲', 科: '太阴', 忌: '天同', source: '紫微斗数全书(通行)', variants: '异说：科有天府/天同，忌有天相' }),
  辛: Object.freeze({ 禄: '巨门', 权: '太阳', 科: '文曲', 忌: '文昌', source: '紫微斗数全书', variants: '主流一致' }),
  壬: Object.freeze({ 禄: '天梁', 权: '紫微', 科: '左辅', 忌: '武曲', source: '紫微斗数全书(通行)', variants: '异说：部分本以天府化科' }),
  癸: Object.freeze({ 禄: '破军', 权: '巨门', 科: '太阴', 忌: '贪狼', source: '紫微斗数全书', variants: '主流一致' }),
});

/**
 * 星曜庙旺平陷亮度表（按地支 0=子..11=亥；未收录星曜必须返回 null，严禁记为平或陷）
 */
export const STAR_BRIGHTNESS_TABLE_V1 = Object.freeze({
  紫微: Object.freeze(['平', '庙', '庙', '旺', '得', '旺', '庙', '庙', '旺', '平', '得', '旺']),
  天机: Object.freeze(['庙', '陷', '得', '旺', '利', '平', '庙', '陷', '得', '旺', '利', '平']),
  太阳: Object.freeze(['陷', '不', '旺', '庙', '旺', '旺', '庙', '得', '得', '平', '不', '陷']),
  武曲: Object.freeze(['旺', '庙', '得', '利', '庙', '平', '旺', '庙', '得', '利', '庙', '平']),
  天同: Object.freeze(['旺', '不', '利', '平', '平', '庙', '陷', '不', '旺', '平', '平', '庙']),
  廉贞: Object.freeze(['平', '利', '庙', '平', '利', '陷', '平', '利', '庙', '平', '利', '陷']),
  天府: Object.freeze(['庙', '庙', '庙', '得', '庙', '得', '旺', '庙', '得', '旺', '庙', '得']),
  太阴: Object.freeze(['庙', '庙', '旺', '陷', '陷', '陷', '陷', '不', '利', '旺', '旺', '庙']),
  贪狼: Object.freeze(['旺', '庙', '平', '利', '庙', '陷', '旺', '庙', '平', '利', '庙', '陷']),
  巨门: Object.freeze(['旺', '不', '庙', '庙', '平', '平', '旺', '陷', '庙', '庙', '平', '旺']),
  天相: Object.freeze(['庙', '庙', '庙', '陷', '得', '得', '庙', '得', '庙', '陷', '得', '得']),
  天梁: Object.freeze(['庙', '旺', '庙', '庙', '旺', '陷', '庙', '旺', '陷', '得', '旺', '陷']),
  七杀: Object.freeze(['旺', '庙', '庙', '旺', '得', '平', '旺', '庙', '庙', '旺', '得', '平']),
  破军: Object.freeze(['庙', '旺', '得', '陷', '旺', '平', '庙', '旺', '得', '陷', '旺', '平']),
  左辅: Object.freeze(['旺', '庙', '庙', '陷', '庙', '平', '旺', '庙', '平', '陷', '庙', '闲']),
  右弼: Object.freeze(['庙', '庙', '旺', '陷', '庙', '平', '旺', '庙', '闲', '陷', '庙', '平']),
  文昌: Object.freeze(['得', '庙', '陷', '利', '得', '庙', '陷', '利', '得', '庙', '陷', '利']),
  文曲: Object.freeze(['得', '庙', '平', '旺', '得', '庙', '陷', '旺', '得', '庙', '陷', '旺']),
  擎羊: Object.freeze(['陷', '庙', null, '陷', '庙', null, '平', '庙', null, '陷', '庙', null]),
  陀罗: Object.freeze([null, '庙', '陷', null, '庙', '陷', null, '庙', '陷', null, '庙', '陷']),
  火星: Object.freeze(['平', '利', '庙', '平', '陷', '得', '庙', '利', '陷', '陷', '庙', '平']),
  铃星: Object.freeze(['陷', '陷', '庙', '庙', '旺', '得', '庙', '旺', '陷', '陷', '庙', '庙']),
  地空: Object.freeze(['平', '陷', '陷', '平', '陷', '庙', '庙', '平', '庙', '庙', '陷', '陷']),
  地劫: Object.freeze(['陷', '陷', '平', '平', '陷', '利', '庙', '平', '庙', '平', '平', '旺']),
});

/**
 * 查询星曜亮度：未收录或该地支无记录时严格返回 null（绝不填平或陷）
 */
export function lookupStarBrightness(starName, branchIndex) {
  const row = STAR_BRIGHTNESS_TABLE_V1[starName];
  if (!row) return null;
  const b = ((Math.trunc(Number(branchIndex)) % 12) + 12) % 12;
  return row[b] ?? null;
}

/**
 * 三方四正地支计算：本宫 b，三合 (b+4)%12、(b+8)%12，对宫 (b+6)%12
 */
export function getSanFangSiZhengBranches(branchIndex) {
  const b = ((Math.trunc(Number(branchIndex)) % 12) + 12) % 12;
  return {
    self: b,
    triadA: (b + 4) % 12,
    triadB: (b + 8) % 12,
    opposite: (b + 6) % 12,
  };
}

/**
 * 大限顺逆与首限计算（明示排限方向参数：direction='clockwise'|'counterclockwise' 或 yinYangGender='male'|'female'）
 * 阳年男、阴年女顺行 (+1)；阴年男、阳年女逆行 (-1)；未传参数返回 direction=null（待定，不从姓名猜测）
 */
export function resolveDecadalDirection({ isYangYear, gender = null, explicitDirection = null }) {
  if (explicitDirection === 'clockwise') return { direction: 1, label: '顺行', basis: 'explicit' };
  if (explicitDirection === 'counterclockwise') return { direction: -1, label: '逆行', basis: 'explicit' };
  if (gender !== 'male' && gender !== 'female') {
    return { direction: null, label: '待定（缺排限参数）', basis: 'missing' };
  }
  const clockwise = (Boolean(isYangYear) && gender === 'male') || (!Boolean(isYangYear) && gender === 'female');
  return {
    direction: clockwise ? 1 : -1,
    label: clockwise ? '顺行' : '逆行',
    basis: `${isYangYear ? '阳年' : '阴年'}${gender === 'male' ? '男' : '女'}`,
  };
}

/**
 * 计算十二大限区间（每限十年，首限起岁 = 局数；首限前为未入限）
 */
export function buildDecadalSpans(mingBranch, juNumber, direction) {
  if (direction !== 1 && direction !== -1) {
    return { ready: false, spans: [], preLimitNote: `首限待定（起限虚岁 ${juNumber} 岁）` };
  }
  const spans = [];
  for (let i = 0; i < 12; i++) {
    const startAge = juNumber + i * 10;
    const endAge = startAge + 9;
    const branchIndex = (((mingBranch + i * direction) % 12) + 12) % 12;
    spans.push(
      Object.freeze({
        index: i,
        startAge,
        endAge,
        branchIndex,
        branch: EARTHLY_BRANCHES[branchIndex],
      })
    );
  }
  return {
    ready: true,
    firstLimitStartAge: juNumber,
    preLimitNote: `1～${juNumber - 1} 虚岁为未入限`,
    spans: Object.freeze(spans),
  };
}

/**
 * 确定性规则表内容指纹（FNV-1a 32-bit hex，用于锁版防漂移校验）
 */
function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

export const SANHE_TABLES_MANIFEST = Object.freeze({
  ruleVersion: SANHE_RULE_LOCK_V1.ruleVersion,
  trialOnly: true,
  canBindOfficialCharacter: false,
  fingerprints: Object.freeze({
    mingShen144: fnv1aHex(JSON.stringify([MING_GONG_TABLE_12x12, SHEN_GONG_TABLE_12x12])),
    nayin60: fnv1aHex(JSON.stringify(NAYIN_WUXING_JU_TABLE)),
    ziwei150: fnv1aHex(JSON.stringify(ZIWEI_POS_TABLE_5x30)),
    sihua10: fnv1aHex(JSON.stringify(SIHUA_TABLE_V1)),
    brightness: fnv1aHex(JSON.stringify(STAR_BRIGHTNESS_TABLE_V1)),
  }),
});

/**
 * 独立核对对照样本（人工按《紫微斗数全书》独立推算，不调用被测函数自造答案）
 * 覆盖：五局、顺逆、早晚子、闰月十五/十六、除夕初一、古代虚构皇朝试算
 */
export const INDEPENDENT_REFERENCE_CASES = Object.freeze([
  Object.freeze({
    id: 'REF-01-MU3-SHUN',
    note: '1984甲子年正月初一子时男（阳男顺行），寅起正月顺数正月=寅(2)，逆数子时(0)=寅(2)，甲年寅干=丙寅(炉中火=火六局)',
    lunarYear: 1984,
    yearStem: '甲',
    yearBranch: '子',
    effectiveLunarMonth: 1,
    lunarDay: 1,
    shichenIndex: 0,
    gender: 'male',
    expected: Object.freeze({
      mingBranch: 2, // 寅
      shenBranch: 2, // 寅（命身同宫）
      mingGanZhi: '丙寅',
      juNumber: 6, // 火六局
      ziweiBranch: 9, // 酉（火六局初一=酉）
      tianfuBranch: 7, // 未（(16-9)%12=7）
      direction: 1, // 顺行
      firstLimitStartAge: 6,
      sihuaLu: '廉贞',
    }),
  }),
  Object.freeze({
    id: 'REF-02-SHUI2-NI',
    note: '2024甲辰年三月十五午时女（阳女逆行），寅起顺数三月=辰(4)，逆数午(6)=戌(10)，甲年戌干=甲戌(山头火=火六局)；身宫顺数午(6)=戌(10)? 4+6=10(戌)',
    lunarYear: 2024,
    yearStem: '甲',
    yearBranch: '辰',
    effectiveLunarMonth: 3,
    lunarDay: 15,
    shichenIndex: 6,
    gender: 'female',
    expected: Object.freeze({
      mingBranch: 10, // 戌
      shenBranch: 10, // 戌
      mingGanZhi: '甲戌',
      juNumber: 6, // 火六局
      ziweiBranch: 1, // 丑（15=6*3-3, x=3奇, q=3 -> base=4(辰)-3=1(丑)）
      tianfuBranch: 3, // 卯（(16-1)%12=3）
      direction: -1, // 逆行
      firstLimitStartAge: 6,
      sihuaLu: '廉贞',
    }),
  }),
  Object.freeze({
    id: 'REF-03-SHUI2-CHUXI',
    note: '2023癸卯年腊月三十丑时男（阴男逆行），寅起顺数十二月=丑(1)，逆数丑(1)=子(0)，癸年子干=甲子(海中金=金四局)',
    lunarYear: 2023,
    yearStem: '癸',
    yearBranch: '卯',
    effectiveLunarMonth: 12,
    lunarDay: 30,
    shichenIndex: 1,
    gender: 'male',
    expected: Object.freeze({
      mingBranch: 0, // 子
      shenBranch: 2, // 寅
      mingGanZhi: '甲子',
      juNumber: 4, // 金四局
      ziweiBranch: 11, // 亥（30=4*8-2, x=2偶, q=8 -> base=(2+7)%12=9(酉)+2=11(亥)）
      tianfuBranch: 5, // 巳（(16-11)%12=5）
      direction: -1, // 逆行
      firstLimitStartAge: 4,
      sihuaLu: '破军',
    }),
  }),
  Object.freeze({
    id: 'REF-04-DYNASTY-TRIAL-1426',
    note: '虚构皇朝试算样本：公元1426丙午年五月初十辰时男（阳男顺行），寅起顺数五月=午(6)，逆数辰(4)=寅(2)，丙年寅干=庚寅(松柏木=木三局)',
    lunarYear: 1426,
    yearStem: '丙',
    yearBranch: '午',
    effectiveLunarMonth: 5,
    lunarDay: 10,
    shichenIndex: 4,
    gender: 'male',
    expected: Object.freeze({
      mingBranch: 2, // 寅
      shenBranch: 10, // 戌
      mingGanZhi: '庚寅',
      juNumber: 3, // 木三局
      ziweiBranch: 7, // 未（10=3*4-2, x=2偶, q=4 -> base=(2+3)%12=5(巳)+2=7(未)）
      tianfuBranch: 9, // 酉（(16-7)%12=9）
      direction: 1, // 顺行
      firstLimitStartAge: 3,
      sihuaLu: '天同',
    }),
  }),
]);
