/**
 * 金河宇宙 OS · 「听风」世间回响引擎（v3.0.1 Phase 2 第一层：街谈巷议）
 *
 * 严格对齐第 11.3 节封版规范：
 * - 四档成本模式：silent / local（默认 0 耗）/ on_demand / active
 * - 5 级信息传播范围硬门禁：private/internal/circle 严禁流入街谈巷议，无明确公开依据宁可不生成
 * - 副模型极简语料包 <= 280 字：仅含载体 + <=3 条公开事实 + 2 句时代口吻示范；
 *   严禁将禁提词表发给外部副模型，改为「请求前本地过滤 → 生成后本地二次扫描拦截」
 * - 触发过滤与硬限额：日常小事不触发、同事件仅一次、冷却 >= 5 轮、每日预算上限、失败自动降级本地 0 耗
 * - 铁律：绝不反写正式事实/存档；切聊/Swipe/删楼自动校验楼层有效性
 */

import { WIND_PROPAGATION_SCOPES } from './v3_contracts.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { computeMessageContentHash, resolveSourceValidity } from './source_validity.js';

export const TINGFENG_MODES = Object.freeze(['silent', 'local', 'on_demand', 'active']);

export const DEFAULT_TINGFENG_CONFIG = Object.freeze({
  mode: 'local', // 默认推荐：本地听风 0 耗
  afterPartingEnabled: false, // 第二层「人散之后」默认关闭，由玩家按需开启
  cooldownRounds: 5,
  dailyBudget: 12,
  maxCorpusChars: 280,
});

export const MAJOR_EVENT_TAGS = Object.freeze([
  'wedding',
  'confession',
  'landmark',
  'promotion',
  'settlement',
  'prestige',
  'announcement',
  'crisis',
  'trial',
  'celebration',
]);

export const ROUTINE_EVENT_PATTERNS = [
  /吃饭|用餐|走路|散步|睡觉|闲聊|发呆|喝水|买菜|路过/,
];

export const ERA_GOSSIP_CARRIERS = Object.freeze({
  ancient: {
    id: 'teahouse_xihe',
    title: '西河茶楼 · 午后闲谈',
    speakerA: '靠窗老茶客',
    speakerB: '跑堂伙计',
    fewShot: [
      '「听说了么？桥北那桩大事今早贴出告示了，街坊都在议论。」',
      '「可不是嘛，咱们西河头一回见这般阵仗，茶钱都顾不上算啦。」',
    ],
    template: (place, fact) =>
      `西河茶楼靠窗一桌压低了声音：「听说了么？${place ? place + '那边，' : ''}${fact}。」跑堂提着铜壶接茬：「可不是，半条街都在传呢。」`,
  },
  modern_county: {
    id: 'county_group_chat',
    title: '金河县吃瓜群 · 刚刚',
    speakerA: '桥北小灵通',
    speakerB: '夜市烧烤老周',
    fewShot: [
      '「卧槽真假啊？刚才路过差点没认出来，群里都刷屏了！」',
      '「真的假的，我表哥就在现场，说围了一圈人拍视频。」',
    ],
    template: (place, fact) =>
      `【金河吃瓜群】桥北小灵通：「刚刷到消息，${place ? place + '那边，' : ''}${fact}。」夜市老周：「我也瞧见通知了，街上都在议论这事。」`,
  },
  modern_campus: {
    id: 'campus_wall',
    title: '金河大学匿名表白墙 · 热帖',
    speakerA: '匿名同学 #402',
    speakerB: '前排吃瓜',
    fewShot: [
      '「墙墙捞一下！今天在南门看到的场面也太离谱了吧，是真的吗？」',
      '「前排蹲后续，刚下高数课刷到这条直接清醒了。」',
    ],
    template: (place, fact) =>
      `【匿名表白墙 #热议】「墙墙速看！${place ? place + '刚刚发生的事：' : ''}${fact}，全校都在转！」评论 1F：「前排围观，保真吗？」`,
  },
  wasteland: {
    id: 'rust_radio_937',
    title: '锈镇地下电台 93.7 FM · 杂音播报',
    speakerA: '夜班播音员',
    speakerB: '拾荒频道回执',
    fewShot: [
      '「滋——这里是 93.7，废墟里的各位听好了，北线刚传来一条硬消息。」',
      '「管它真假，在这世道能传开的风声，多半带着火药味。」',
    ],
    template: (place, fact) =>
      `[93.7 FM 滋滋声]「废墟各频段注意，${place ? place + '方向传回消息：' : ''}${fact}。重复一遍，这不是演习。」`,
  },
  carnation: {
    id: 'salon_whisper',
    title: '酒会耳语 · 暗流',
    speakerA: '露台宾客',
    speakerB: '老牌掮客',
    fewShot: [
      '「香槟还没倒满呢，圈里就已经把今晚的风向传遍了。」',
      '「别急着站队，先听听明早头版怎么写。」',
    ],
    template: (place, fact) =>
      `【酒会低语】露台边有人轻晃酒杯：「${place ? place + '那边的风声听说了吗？' : ''}${fact}。」身旁人微微一笑：「看来这局要变天了。」`,
  },
});

export const CIRCLE_PROFILES = Object.freeze({
  family: {
    id: 'family',
    title: '宗族内院 · 族老议事',
    template: (fact, reliability = 'confirmed') =>
      reliability === 'relayed_unconfirmed'
        ? `【宗族内议 · 未证实转述】祠堂后厢有人转述风声：「${fact}」（消息尚未证实，暂作圈内留意，不可当作实情外传）。`
        : `【宗族内议】祠堂后厢灯火未歇，几位族老低声议论：「${fact}，此事关乎门第体面，须从长计议。」`,
  },
  guild: {
    id: 'guild',
    title: '西河商会 · 掌柜风向',
    template: (fact, reliability = 'confirmed') =>
      reliability === 'relayed_unconfirmed'
        ? `【商会风声 · 未证实转述】席间有人转述来信称：「${fact}」（尚待核实，仅限圈内互通消息）。`
        : `【商会风声】几家大掌柜合上账簿交换眼色：「${fact}，下季渡口货船的契价怕是要重谈了。」`,
  },
  official: {
    id: 'official',
    title: '县衙公房 · 幕僚私议',
    template: (fact, reliability = 'confirmed') =>
      reliability === 'relayed_unconfirmed'
        ? `【官府动向 · 未证实转述】幕僚低声转述外头递来的话：「${fact}」（尚未核查落档，切勿轻传）。`
        : `【官府动向】二堂书吏将卷宗归档，轻声叹道：「${fact}，大人已记在考评簿上。」`,
  },
  campus: {
    id: 'campus',
    title: '社团小群 · 内部刷屏',
    template: (fact, reliability = 'confirmed') =>
      reliability === 'relayed_unconfirmed'
        ? `【社团内部群 · 未证实转述】群里有人转述称：「${fact}」（来源未证实，仅限圈内留意，别当实情外传）。`
        : `【社团内部群】群里热议：「${fact}，大伙儿先把这事压在群里别外传。」`,
  },
  survivors: {
    id: 'survivors',
    title: '聚落议会 · 哨长简报',
    template: (fact, reliability = 'confirmed') =>
      reliability === 'relayed_unconfirmed'
        ? `[聚落内网 · 未证实转述] 哨站转述未核实讯息：「${fact}」（尚待复核，暂不对外广播）。`
        : `[聚落内网] 各哨站负责人已签收简报：「${fact}」，外围警戒等级同步微调。`,
  },
});

export const YEARS_LATER_ERA_TEMPLATES = Object.freeze({
  dynasty: {
    title: '多年之后 · 皇朝地方志',
    template: (landmark, fact) =>
      `《金河县志·舆地篇》载：昔年所立「${landmark}」，至今石基犹存。旧老相传：${fact}。`,
  },
  republic: {
    title: '多年之后 · 民国商路旧闻',
    template: (landmark, fact) =>
      `民国二十三年《西河商报》副刊追记：渡口「${landmark}」仍为南北商旅必经之地，老船工犹道当年${fact}。`,
  },
  modern: {
    title: '多年之后 · 现代县城与大学论坛',
    template: (landmark, fact) =>
      `【金河老照片贴吧 · 精华】路过「${landmark}」遗址拍了张照，查县志才知道百年前曾有此事：${fact}。`,
  },
  wasteland: {
    title: '多年之后 · 废土拾荒者残碑录',
    template: (landmark, fact) =>
      `[残碑拓片 #ARCHIVE] 拾荒者在「${landmark}」风化基座下掘出半截铭文，隐约可辨：${fact}。`,
  },
});

export function resolveGossipCarrier(cardId, era = null) {
  if (cardId === 'jinhe.modern.campus') return ERA_GOSSIP_CARRIERS.modern_campus;
  if (cardId === 'jinhe.modern.county') return ERA_GOSSIP_CARRIERS.modern_county;
  if (cardId === 'jinhe.modern.carnation') return ERA_GOSSIP_CARRIERS.carnation;
  if (cardId === 'jinhe.wasteland.torch' || era === 'wasteland') return ERA_GOSSIP_CARRIERS.wasteland;
  if (cardId === 'jinhe.ancient.family' || era === 'ancient') return ERA_GOSSIP_CARRIERS.ancient;
  return ERA_GOSSIP_CARRIERS.modern_county;
}

export function normalizeTingfengConfig(raw = {}) {
  const mode = TINGFENG_MODES.includes(raw?.mode) ? raw.mode : DEFAULT_TINGFENG_CONFIG.mode;
  const afterPartingEnabled = Boolean(raw?.afterPartingEnabled);
  const cooldownRounds = Math.max(1, Math.min(50, Number(raw?.cooldownRounds) || DEFAULT_TINGFENG_CONFIG.cooldownRounds));
  const dailyBudget = Math.max(0, Math.min(100, Number(raw?.dailyBudget ?? DEFAULT_TINGFENG_CONFIG.dailyBudget)));
  return {
    mode,
    afterPartingEnabled,
    cooldownRounds,
    dailyBudget,
    maxCorpusChars: DEFAULT_TINGFENG_CONFIG.maxCorpusChars,
  };
}

function containsForbiddenLocalTerm(text, forbiddenTerms = []) {
  const src = String(text || '');
  for (const term of forbiddenTerms || []) {
    const clean = String(term || '').trim();
    if (clean && src.includes(clean)) return true;
  }
  return false;
}

function sanitizeTextLocal(text, luanhongVis, forbiddenTerms = []) {
  let out = scrubLuanhongLeak(String(text || '').trim(), luanhongVis);
  for (const term of forbiddenTerms || []) {
    const clean = String(term || '').trim();
    if (clean) {
      out = out.split(clean).join('某事');
    }
  }
  return out;
}

/**
 * 构建发送给副模型的极简结构化语料包（严格 <= 280 字，绝对不包含任何禁提词表）
 */
export function buildStreetGossipCorpusPack({
  cardId,
  era = null,
  publicFacts = [],
  campusStage = 0,
  luanhongUnlocked = false,
  localForbiddenTerms = [],
} = {}) {
  const carrier = resolveGossipCarrier(cardId, era);
  const vis = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });

  // 请求前本地过滤：只允许经过严格公开依据核验的公开事实，命中本地禁提词、私密/未发生/转述或未解封乱红的条目直接剔除，绝不把禁提词本身发给模型
  const safeFacts = (publicFacts || [])
    .map((f) => String(f || '').trim())
    .filter(Boolean)
    .filter((f) => {
      if (!isPubliclyPropagatableFact(f)) return false;
      if (!vis.canMentionName && (/乱红|jinhe\.person\.luanhong/i.test(f))) return false;
      if (containsForbiddenLocalTerm(f, localForbiddenTerms)) return false;
      return true;
    })
    .slice(0, 3)
    .map((f) => (f.length > 42 ? `${f.slice(0, 41)}…` : f));

  if (safeFacts.length === 0) {
    return { ok: false, reason: 'NO_SAFE_PUBLIC_FACTS', promptText: '', charCount: 0, carrier };
  }

  const lines = [
    `载体：${carrier.title}`,
    '公开事实：',
    ...safeFacts.map((f, i) => `${i + 1}.${f}`),
    '口吻示范：',
    carrier.fewShot[0],
    carrier.fewShot[1],
  ];
  let promptText = lines.join('\n');
  if (promptText.length > DEFAULT_TINGFENG_CONFIG.maxCorpusChars) {
    promptText = promptText.slice(0, DEFAULT_TINGFENG_CONFIG.maxCorpusChars);
  }

  return {
    ok: true,
    carrier,
    safeFacts,
    promptText,
    charCount: promptText.length,
    containsForbiddenList: false,
  };
}

/**
 * 构建第二层「人散之后」极简语料包（硬准入：必须提供 1～2 句 voiceSample + 人物已解封且在场，<= 280 字）
 */
export function buildAfterPartingCorpusPack({
  cardId,
  actorName = '',
  actorId = '',
  actorPresent = false,
  actorUnlocked = true,
  voiceSamples = [],
  sceneFact = '',
  campusStage = 0,
  luanhongUnlocked = false,
  localForbiddenTerms = [],
} = {}) {
  const cleanName = String(actorName || '').trim();
  const cleanId = String(actorId || '').trim();
  if (!cleanName && !cleanId) {
    return { ok: false, reason: 'MISSING_ACTOR', promptText: '', charCount: 0 };
  }
  if (!actorPresent) {
    return { ok: false, reason: 'ACTOR_NOT_PRESENT', promptText: '', charCount: 0 };
  }

  const vis = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  const isLuanhong = /乱红|luanhong/i.test(cleanId) || /乱红/.test(cleanName);
  if (!actorUnlocked || (isLuanhong && !vis.canMentionName)) {
    return { ok: false, reason: 'ACTOR_NOT_UNLOCKED', promptText: '', charCount: 0 };
  }

  // 防 OOC 硬准入门槛：显式提供 1～2 句非空 voiceSample
  const samples = Array.isArray(voiceSamples)
    ? voiceSamples.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  if (samples.length < 1 || samples.length > 2) {
    return { ok: false, reason: 'INVALID_VOICE_SAMPLE_COUNT', promptText: '', charCount: 0 };
  }

  const fact = String(sceneFact || '').trim();
  if (!fact) {
    return { ok: false, reason: 'MISSING_SCENE_FACT', promptText: '', charCount: 0 };
  }
  if (
    (!vis.canMentionName && /乱红|jinhe\.person\.luanhong/i.test(fact)) ||
    containsForbiddenLocalTerm(fact, localForbiddenTerms) ||
    samples.some((s) => containsForbiddenLocalTerm(s, localForbiddenTerms))
  ) {
    return { ok: false, reason: 'LOCAL_FORBIDDEN_FILTERED', promptText: '', charCount: 0 };
  }

  const lines = [
    `人物：${cleanName || cleanId}`,
    `刚发生的私下片段：${fact.length > 60 ? `${fact.slice(0, 59)}…` : fact}`,
    '口癖示范：',
    ...samples.map((s, i) => `${i + 1}.${s.length > 48 ? `${s.slice(0, 47)}…` : s}`),
  ];
  let promptText = lines.join('\n');
  if (promptText.length > DEFAULT_TINGFENG_CONFIG.maxCorpusChars) {
    promptText = promptText.slice(0, DEFAULT_TINGFENG_CONFIG.maxCorpusChars);
  }

  return {
    ok: true,
    actorName: cleanName || cleanId,
    samples,
    fact,
    promptText,
    charCount: promptText.length,
    containsForbiddenList: false,
  };
}

const PRIVATE_PLOT_SIGNAL_RE =
  /私下|密室|绝不(?:告诉|告知|外传|泄密|让旁人|对外)|不(?:要|可|准|能|许|必)(?:告诉|让|给)(?:旁人|外人|别人|他人|任何人)|(?:没|未|不)给任何人看|私人(?:日记|账单|信件|信物|笔记|手记|开销|债务|借款|收支)|日记(?:里|中|本)?(?:写道|写着|记着|记录)?|这页纸只有(?:她|他|我|你)自己看过|只有(?:她|他|我|你)自己(?:看过|知道|明白)|(?:个人|私人|桌上的|抽屉里的)?账单|锁好(?:的)?(?:日记|抽屉|匣子|箱子)|只有(?:你我|咱们俩|两人)知道|秘密(?:约定|契约|交易|计划|协议)|悄悄(?:约定|藏|写|记|说|商量)|偷偷(?:写|记|藏|约|商量)|背着(?:众人|大家|所有人)|切莫外传|不可对外人言|天知地知|无人知晓|藏在心底|保密(?:期|协议|条款|阶段)?|尚未公开|暂未公开|并未公开|未公开|不公开|不得披露|不可披露|严禁披露|禁止披露|禁止外泄|严禁外传|不得外传|不得泄露|谁也没说|没跟任何人说|未向任何人提起|没人知道|私聊|私信|私密|私访|密谈|心声|机密|密约|别告诉|不外传|未对外|不对外|没有公开|并非公开|尚未公布|不曾公开|未公布|仅限(?:内部|圈内|小群|几人)|独自(?:在房|在屋|一人|思考|思索|想着|念着|默念|写下)|心里(?:想着|默念|暗想|盘算)|暗自(?:盘算|思忖|嘀咕|琢磨)|内心独白|自言自语/i;

const PUBLIC_ANNOUNCEMENT_VERB_RE =
  /当众(?:宣布|公布|发布|表白|宣读)|公开(?:宣布|公布|发布|招标|表白|牵手|亮相)|正式(?:宣布|公布|发布|通车|开业|开张|落成|竣工|开幕)|(?:发布|贴出|发出|下发)(?:公告|告示|布告|通告|喜报|悬赏|通缉)|官宣/;

const NEGATION_SIGNAL_RE =
  /(?:没有|并未|未曾|不曾|从未|并非|不是|并无|毫无|没能|未能|取消(?:了)?|作罢|告吹|辟谣|子虚乌有|纯属谣言|并未举行|没有举行|没有举办|没有发生|没有公开|没有表白|没有通车|未举行|未举办|未通车|未开张|未开业)/;

const CONDITIONAL_SIGNAL_RE =
  /(?:如果|假如|假设|要是|倘若|假使|万一|若(?:是|非)|除非)/;

const INTENTION_SIGNAL_RE =
  /(?:明天|明日|改天|回头|日后|以后|下周|下月|打算|准备|计划(?:中)?|想要|想去|想向|想在|正要|正打算|将要|尚未决定|还没决定|还在考虑)/;

const CITATION_QUOTE_SIGNAL_RE =
  /(?:引用(?:了)?|摘录(?:了)?|转引|旧文章|旧报纸|旧闻|旧书|书中写着|书上说|史书载|往年旧事|多年前的旧闻|翻出旧报|念起旧文)/;

const UNCONFIRMED_RUMOR_SIGNAL_RE =
  /(?:未证实|尚未证实|未经证实|真假难辨|不知真假|小道消息|转述|听说|据传|传闻|坊间传言|朋友小群|小群里|群里有人说|有人私下传)/;

// 严格公开事件动作信号：禁止仅凭地名（夜市/茶楼/广场/礼堂/祠堂等）或人物出现就判定为已公开事件
const PUBLIC_EVENT_SIGNAL_RE =
  /救灾|停业|封路|直播|公开|当众|宣布|公布|发布|公告|告示|布告|通告|喜报|悬赏|通缉|众人围观|围观|全城|全校|乡里|修桥|通车|亮灯|点亮|信号塔|开张|开业|落成|竣工|立碑|碑刻|剪彩|举办|开幕|晚会|诗会|庆典|仪式|大婚|喜宴|婚宴|流水席|封爵|加官|升迁|晋升|中举|科举|表白墙|热搜|刷屏|新闻|广播|电台|贴吧|传开|传遍|目击|人山人海|公审|开庭|拍卖|比武|出粮|出资|筹资|让利|中标|招标|签约|签下合伙|动工|夺冠|获胜|官宣/i;

export function containsPrivatePlotSignal(text) {
  return PRIVATE_PLOT_SIGNAL_RE.test(String(text || ''));
}

export function isUnconfirmedRumorSignal(text) {
  return UNCONFIRMED_RUMOR_SIGNAL_RE.test(String(text || ''));
}

export function hasPublicEventSignal(text) {
  return PUBLIC_EVENT_SIGNAL_RE.test(String(text || ''));
}

/**
 * 统一公开传播依据评估：区分私密、否定未发生、条件假设、未来意向、引用旧文、未证实转述与真实公开事件。
 */
export function evaluatePublicFactEvidence(text, { allowCircleRumor = false } = {}) {
  const clean = String(text || '').trim();
  if (!clean) {
    return {
      ok: false,
      reason: 'MISSING_FACT',
      isPrivate: false,
      isNegated: false,
      isConditional: false,
      isIntention: false,
      isCitationOrQuote: false,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'unknown',
    };
  }
  const isPrivate = containsPrivatePlotSignal(clean);
  if (isPrivate) {
    return {
      ok: false,
      reason: 'PRIVATE_PLOT_DETECTED',
      isPrivate: true,
      isNegated: false,
      isConditional: false,
      isIntention: false,
      isCitationOrQuote: false,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'private',
    };
  }
  const isNegated = NEGATION_SIGNAL_RE.test(clean);
  if (isNegated) {
    return {
      ok: false,
      reason: 'NEGATED_OR_NON_OCCURRED',
      isPrivate: false,
      isNegated: true,
      isConditional: false,
      isIntention: false,
      isCitationOrQuote: false,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'non_occurred',
    };
  }
  const isConditional = CONDITIONAL_SIGNAL_RE.test(clean);
  if (isConditional) {
    return {
      ok: false,
      reason: 'CONDITIONAL_OR_HYPOTHETICAL',
      isPrivate: false,
      isNegated: false,
      isConditional: true,
      isIntention: false,
      isCitationOrQuote: false,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'hypothetical',
    };
  }
  const isCitationOrQuote = CITATION_QUOTE_SIGNAL_RE.test(clean);
  if (isCitationOrQuote) {
    return {
      ok: false,
      reason: 'QUOTED_OR_RETROSPECTIVE_REFERENCE',
      isPrivate: false,
      isNegated: false,
      isConditional: false,
      isIntention: false,
      isCitationOrQuote: true,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'citation',
    };
  }
  const hasOfficialAnnouncement = PUBLIC_ANNOUNCEMENT_VERB_RE.test(clean);
  const isIntention = INTENTION_SIGNAL_RE.test(clean) && !hasOfficialAnnouncement;
  if (isIntention) {
    return {
      ok: false,
      reason: 'UNEXECUTED_INTENTION',
      isPrivate: false,
      isNegated: false,
      isConditional: false,
      isIntention: true,
      isCitationOrQuote: false,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'intention',
    };
  }
  const isUnconfirmedRumor = isUnconfirmedRumorSignal(clean);
  if (isUnconfirmedRumor) {
    if (allowCircleRumor) {
      return {
        ok: true,
        reason: null,
        isPrivate: false,
        isNegated: false,
        isConditional: false,
        isIntention: false,
        isCitationOrQuote: false,
        isUnconfirmedRumor: true,
        hasPublicEvidence: false,
        reliability: 'relayed_unconfirmed',
      };
    }
    return {
      ok: false,
      reason: 'UNCONFIRMED_OR_RELAYED_RUMOR',
      isPrivate: false,
      isNegated: false,
      isConditional: false,
      isIntention: false,
      isCitationOrQuote: false,
      isUnconfirmedRumor: true,
      hasPublicEvidence: false,
      reliability: 'relayed_unconfirmed',
    };
  }
  const hasPublicEvidence = hasPublicEventSignal(clean);
  if (!hasPublicEvidence) {
    return {
      ok: false,
      reason: 'NO_PUBLIC_EVENT_EVIDENCE',
      isPrivate: false,
      isNegated: false,
      isConditional: false,
      isIntention: false,
      isCitationOrQuote: false,
      isUnconfirmedRumor: false,
      hasPublicEvidence: false,
      reliability: 'unknown',
    };
  }
  return {
    ok: true,
    reason: null,
    isPrivate: false,
    isNegated: false,
    isConditional: false,
    isIntention: false,
    isCitationOrQuote: false,
    isUnconfirmedRumor: false,
    hasPublicEvidence: true,
    reliability: hasOfficialAnnouncement ? 'official' : 'confirmed',
  };
}

export function isPubliclyPropagatableFact(text) {
  return evaluatePublicFactEvidence(text, { allowCircleRumor: false }).ok;
}

export function extractPublicEventSentences(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return [];
  return text
    .split(/[。！？!?；;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6 && isPubliclyPropagatableFact(s));
}

const AUTO_STREET_GOSSIP_RULES = Object.freeze([
  { tag: 'wedding', re: /成婚|婚礼|拜堂|大婚|喜帖|下聘|婚宴|喜宴/ },
  { tag: 'promotion', re: /放榜|高中|解元|状元|升迁|加官|任命|中举|封爵/ },
  { tag: 'landmark', re: /落成|建成|修桥|开工|动工|立碑|剪彩|通车|亮灯|点亮|竣工/ },
  { tag: 'confession', re: /表白|示爱|定情|公开牵手|官宣/ },
  { tag: 'settlement', re: /聚落|建镇|同化|立威|结盟|契约|开业|开张|招标|中标/ },
  { tag: 'crisis', re: /警报|血月|断粮|失守|暴乱|围城|救灾|封路|停业/ },
]);

/**
 * 供自动听风入口复用的公开事件句提取器：先清洗标签，再按句通过严格公开依据核验。
 */
export function extractAutoStreetGossipCandidate(rawText) {
  const cleaned = String(rawText || '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '\n')
    .replace(/<think>[\s\S]*?<\/think>/gi, '\n')
    .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, '\n')
    .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, '\n')
    .replace(/<private>[\s\S]*?<\/private>/gi, '\n')
    .replace(/<[^>]+>/g, '\n')
    .trim();
  if (!cleaned) return null;

  const sentences = cleaned
    .split(/[。！？!?；;\n]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 8 && s.length <= 80);

  for (const sentence of sentences) {
    const rule = AUTO_STREET_GOSSIP_RULES.find((r) => r.re.test(sentence));
    if (!rule) continue;
    const ev = evaluatePublicFactEvidence(sentence, { allowCircleRumor: false });
    if (ev.ok) {
      return { tag: rule.tag, snippet: sentence, evidence: ev };
    }
  }
  return null;
}

/**
 * 校验单条听风回响在当前会话/楼层/Swipe/内容指纹/圈子权限下是否仍然有效
 */
export function isEchoValidForSession(echo, liveSession = {}) {
  if (!echo || typeof echo !== 'object') return false;
  if (liveSession.publicOnly === true && echo.layer !== 'street_gossip' && echo.layer !== 'years_later' && echo.layer !== 'era_canon_echo') {
    return false;
  }
  if (echo.layer === 'circle_reaction') {
    if (liveSession.viewerInCircle === false) return false;
    const viewer = liveSession.viewerId || liveSession.askerId || null;
    if (viewer && Array.isArray(echo.circleMembers) && echo.circleMembers.length > 0 && !echo.circleMembers.includes(viewer)) {
      return false;
    }
  }
  return resolveSourceValidity(echo, liveSession).valid;
}

/**
 * 创建「听风」引擎实例（管理冷却、去重、每日预算、副模型调用与自动本地降级）
 */
export function createTingfengEngine({ config = {}, callSubModel = null, budgetStore = null } = {}) {
  let cfg = normalizeTingfengConfig(config);
  const seenEventIds = new Set();
  const echoes = [];
  const lastTriggerMetaByScope = new Map();
  let lastTriggerFloor = -999;
  let dailyDateKey = new Date().toISOString().slice(0, 10);
  let dailyUsed = budgetStore?.getDailyUsage ? Number(budgetStore.getDailyUsage(dailyDateKey)) || 0 : 0;

  function cooldownScopeKey(cardId, chatKey, branchKey) {
    return `${cardId || 'generic'}::${chatKey || 'default'}::${branchKey || 'b.main'}`;
  }

  function getScopeLastTriggerMeta(cardId, chatKey, branchKey) {
    const key = cooldownScopeKey(cardId, chatKey, branchKey);
    return lastTriggerMetaByScope.has(key) ? lastTriggerMetaByScope.get(key) : null;
  }

  function setScopeLastTriggerFloor(cardId, chatKey, branchKey, floorIndex, swipeId = 0, sourceHash = '') {
    const num = Number(floorIndex) || 0;
    lastTriggerMetaByScope.set(cooldownScopeKey(cardId, chatKey, branchKey), {
      floorIndex: num,
      swipeId: Number(swipeId) || 0,
      sourceHash: String(sourceHash || ''),
    });
    lastTriggerFloor = num;
  }

  function resetDailyIfNeeded(nowDateKey) {
    const key = nowDateKey || new Date().toISOString().slice(0, 10);
    if (key !== dailyDateKey) {
      dailyDateKey = key;
      dailyUsed = budgetStore?.getDailyUsage ? Number(budgetStore.getDailyUsage(key)) || 0 : 0;
    } else if (budgetStore?.getDailyUsage) {
      dailyUsed = Math.max(dailyUsed, Number(budgetStore.getDailyUsage(key)) || 0);
    }
  }

  function consumeDailyBudget() {
    dailyUsed += 1;
    if (budgetStore?.setDailyUsage) {
      budgetStore.setDailyUsage(dailyDateKey, dailyUsed);
    }
  }

  function getConfig() {
    return { ...cfg, dailyUsed, dailyDateKey, lastTriggerFloor };
  }

  function configure(patch = {}) {
    cfg = normalizeTingfengConfig({ ...cfg, ...patch });
    return getConfig();
  }

  function listEchoes(liveSession = null) {
    if (!liveSession) return echoes.map((e) => ({ ...e }));
    const out = [];
    for (const e of echoes) {
      if (liveSession.publicOnly === true && e.layer !== 'street_gossip' && e.layer !== 'years_later' && e.layer !== 'era_canon_echo') continue;
      if (e.layer === 'circle_reaction') {
        if (liveSession.viewerInCircle === false) continue;
        const viewer = liveSession.viewerId || liveSession.askerId || null;
        if (viewer && Array.isArray(e.circleMembers) && e.circleMembers.length > 0 && !e.circleMembers.includes(viewer)) {
          continue;
        }
      }
      const check = resolveSourceValidity(e, liveSession);
      if (!check.valid) continue;
      out.push(
        check.shifted && check.resolvedFloorIndex >= 0
          ? { ...e, sourceFloorIndex: check.resolvedFloorIndex, shiftedFromFloorIndex: e.sourceFloorIndex }
          : { ...e },
      );
    }
    return out;
  }

  /**
   * 尝试生成一条第一层「街谈巷议」回响
   */
  async function generateStreetGossip({
    evidence = null,
    isCurrent = null,
    cardId,
    era = null,
    chatKey = 'default',
    branchKey = 'b.main',
    floorIndex = 0,
    swipeId = 0,
    sourceContentHash = null,
    sourceMessageId = null,
    eventId = '',
    eventTag = '',
    scope = 'private',
    placeName = '',
    publicFacts = [],
    campusStage = 0,
    luanhongUnlocked = false,
    localForbiddenTerms = [],
    userInitiated = false,
    dateKey = null,
  } = {}) {
    resetDailyIfNeeded(dateKey);

    // 0. 发起前先检查会话守卫（切卡/换聊/关入口/群聊/删原消息绝不启动任务）
    if (isCurrent && !isCurrent()) {
      return { ok: true, skipped: true, reason: 'CHAT_CHANGED', extraModelRequests: 0 };
    }

    // 1. 模式门禁
    if (cfg.mode === 'silent') {
      return { ok: true, skipped: true, reason: 'SILENT_MODE', extraModelRequests: 0 };
    }
    if (cfg.mode === 'on_demand' && !userInitiated) {
      return { ok: true, skipped: true, reason: 'ON_DEMAND_REQUIRES_CLICK', extraModelRequests: 0 };
    }

    // 2. 5 级信息传播范围硬门禁：只有 public / history 允许进入街谈巷议
    const scopeDef = WIND_PROPAGATION_SCOPES[String(scope || '').trim()];
    if (!scopeDef || !scopeDef.allowPublicGossip) {
      return {
        ok: true,
        skipped: true,
        reason: 'SCOPE_FORBIDS_PUBLIC_GOSSIP',
        extraModelRequests: 0,
      };
    }

    // 3. 重大节点过滤：日常小事不触发
    const factJoined = (publicFacts || []).join(' ');
    const isMajorTag = MAJOR_EVENT_TAGS.includes(String(eventTag || '').trim());
    if (!isMajorTag && ROUTINE_EVENT_PATTERNS.some((re) => re.test(factJoined))) {
      return { ok: true, skipped: true, reason: 'ROUTINE_EVENT_IGNORED', extraModelRequests: 0 };
    }

    // 4. 同一事件按「会话 + eventId + 来源内容指纹」去重：
    //    同楼重抽到不同回复 B（文本/主体不同）时允许为 B 生成；切回原回复 A 或重复提交同内容时命中去重，0 重复付费
    const factFingerprint = computeMessageContentHash((publicFacts || []).join('\n'));
    const effectiveSourceHash = sourceContentHash ? String(sourceContentHash) : factFingerprint;
    const dedupeKey = eventId
      ? `${cooldownScopeKey(cardId, chatKey, branchKey)}::${eventId}::h${effectiveSourceHash}`
      : '';
    if (dedupeKey && seenEventIds.has(dedupeKey)) {
      const existingEcho = echoes.find(
        (e) =>
          e.eventId === eventId &&
          e.cardId === (cardId || 'generic') &&
          e.chatKey === chatKey &&
          e.branchKey === branchKey &&
          Number(e.sourceSwipeId) === (Number(swipeId) || 0) &&
          (!sourceContentHash || e.sourceContentHash === String(sourceContentHash)),
      );
      return {
        ok: true,
        skipped: true,
        reason: 'EVENT_ALREADY_GENERATED',
        existingEcho: existingEcho || null,
        extraModelRequests: 0,
      };
    }

    // 5. 自动触发冷却（>= 5 轮，按卡片+聊天+分支隔离；同楼重抽不同回复/改写不误触冷却）
    const lastMeta = getScopeLastTriggerMeta(cardId, chatKey, branchKey);
    const numFloor = Number(floorIndex) || 0;
    const numSwipe = Number(swipeId) || 0;
    const isSameFloorDifferentVariant =
      lastMeta &&
      numFloor === lastMeta.floorIndex &&
      (numSwipe !== lastMeta.swipeId || effectiveSourceHash !== lastMeta.sourceHash);
    if (
      !userInitiated &&
      !isSameFloorDifferentVariant &&
      lastMeta &&
      numFloor - lastMeta.floorIndex < cfg.cooldownRounds
    ) {
      return { ok: true, skipped: true, reason: 'COOLDOWN_ACTIVE', extraModelRequests: 0 };
    }

    // 6. 请求前严格核验公开依据（私密/否定/条件/意向/引用旧文/未证实转述均直接拦截，绝不进入语料包与副模型）
    if (!Array.isArray(publicFacts) || publicFacts.length === 0) {
      return { ok: true, skipped: true, reason: 'NO_PUBLIC_EVENT_EVIDENCE', extraModelRequests: 0 };
    }
    for (const rawFact of publicFacts) {
      const ev = evaluatePublicFactEvidence(rawFact, { allowCircleRumor: false });
      if (!ev.ok) {
        return { ok: true, skipped: true, reason: ev.reason, extraModelRequests: 0 };
      }
    }

    // 6.5 请求前本地过滤 & 构建 <= 280 字语料包
    const vis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });
    const corpus = buildStreetGossipCorpusPack({
      cardId,
      era,
      publicFacts,
      campusStage,
      luanhongUnlocked,
      localForbiddenTerms,
    });
    if (!corpus.ok) {
      return { ok: true, skipped: true, reason: corpus.reason, extraModelRequests: 0 };
    }

    // 7. 生成内容（默认本地 0 耗；on_demand/active 在预算内可调副模型，失败自动降级本地）
    let text = '';
    let source = 'local_template';
    let extraModelRequests = 0;
    let degraded = false;

    const wantSubModel =
      (cfg.mode === 'active' || (cfg.mode === 'on_demand' && userInitiated)) &&
      typeof callSubModel === 'function' &&
      dailyUsed < cfg.dailyBudget;

    if (wantSubModel && !evidence?.localOnly) {
      try {
        extraModelRequests = 1;
        consumeDailyBudget();
        const rawOut = await callSubModel({
          promptText: corpus.promptText,
          carrierId: corpus.carrier.id,
          maxChars: 140,
        });
        const candidate = typeof rawOut === 'string' ? rawOut.trim() : String(rawOut?.text || '').trim();
        if (candidate) {
          // 生成后本地二次扫描拦截（防剧透/禁提词）
          text = sanitizeTextLocal(candidate, vis, localForbiddenTerms);
          source = 'sub_model';
        }
      } catch {
        degraded = true;
      }
    }

    if (!text) {
      const safePlace = sanitizeTextLocal(placeName, vis, localForbiddenTerms);
      const fact = corpus.safeFacts[0] || sanitizeTextLocal(evidence ? publicFacts[0] : '', vis, localForbiddenTerms);
      const responses = {
        交通营造: '往后赶路，哪条道更省脚程？',
        生意往来: '这桩买卖落定，谁家先来谈下一笔？',
        喜事: '你猜谁会头一个上门道喜？',
        声望: '下次再露面，怕是有不少人要认出来了。',
        公共动向: '后头怎么个走向，还得看当事人下一步。'
      };
      const response = evidence?.prior
        ? '还记得么？先前就有这件事：'+evidence.prior.fact+'。'
        : /拍卖|中标/.test(fact) ? '接下来谁能接得住这笔生意？'
        : /开张|开业/.test(fact) ? '新开张的地方，你想去瞧瞧吗？'
        : /封路|停业/.test(fact) ? '这几天得换个去处了。'
        : /比赛|夺冠/.test(fact) ? '下回比赛，谁能接得住这一手？'
        : responses[evidence?.tag];
      text = evidence && response
        ? corpus.carrier.speakerA + '「' + fact + '。」\n' + corpus.carrier.speakerB + '「' + response + '」'
        : corpus.carrier.template(safePlace, fact);
      text = sanitizeTextLocal(text, vis, localForbiddenTerms);
      if (extraModelRequests) degraded = true;
      source = 'local_template';
    }

    if (isCurrent && !isCurrent()) return { ok: true, skipped: true, reason: 'CHAT_CHANGED', extraModelRequests };
    if (dedupeKey) seenEventIds.add(dedupeKey);
    setScopeLastTriggerFloor(cardId, chatKey, branchKey, floorIndex, swipeId, effectiveSourceHash);

    const echo = Object.freeze({
      id: `tf_${Date.now().toString(36)}_${echoes.length + 1}`,
      layer: 'street_gossip',
      evidence: evidence ? { label: evidence.label, tag: evidence.tag, prior: !extraModelRequests && evidence.prior ? evidence.prior.label+' #'+evidence.prior.floor : '' } : null,
      carrierId: corpus.carrier.id,
      carrierTitle: corpus.carrier.title,
      scope: scopeDef.code,
      text,
      source,
      degraded,
      readOnlyRumor: true,
      canMutateOfficialFacts: false,
      cardId: cardId || 'generic',
      chatKey,
      branchKey,
      sourceFloorIndex: Number(floorIndex) || 0,
      sourceSwipeId: Number(swipeId) || 0,
      sourceContentHash: sourceContentHash ? String(sourceContentHash) : null,
      sourceMessageId: sourceMessageId ? String(sourceMessageId) : null,
      eventId: eventId || null,
      dedupeKey: dedupeKey || null,
      createdAt: new Date().toISOString(),
    });
    echoes.unshift(echo);
    if (echoes.length > 40) echoes.length = 40;

    return {
      ok: true,
      skipped: false,
      echo,
      corpusChars: corpus.charCount,
      extraModelRequests,
      degraded,
    };
  }

  /**
   * 尝试生成一条第二层「人散之后」侧记（需玩家开启开关 + 1～2 句 voiceSample + 人物已解封且在场）
   */
  async function generateAfterParting({
    cardId,
    chatKey = 'default',
    branchKey = 'b.main',
    floorIndex = 0,
    swipeId = 0,
    eventId = '',
    scope = 'private',
    actorId = '',
    actorName = '',
    actorPresent = false,
    actorUnlocked = true,
    voiceSamples = [],
    sceneFact = '',
    campusStage = 0,
    luanhongUnlocked = false,
    localForbiddenTerms = [],
    userInitiated = false,
    dateKey = null,
  } = {}) {
    resetDailyIfNeeded(dateKey);

    if (cfg.mode === 'silent') {
      return { ok: true, skipped: true, reason: 'SILENT_MODE', extraModelRequests: 0 };
    }
    if (!cfg.afterPartingEnabled) {
      return { ok: true, skipped: true, reason: 'AFTER_PARTING_DISABLED', extraModelRequests: 0 };
    }
    if (cfg.mode === 'on_demand' && !userInitiated) {
      return { ok: true, skipped: true, reason: 'ON_DEMAND_REQUIRES_CLICK', extraModelRequests: 0 };
    }

    const scopeDef = WIND_PROPAGATION_SCOPES[String(scope || 'private').trim()];
    if (!scopeDef || !scopeDef.allowedLayers.includes('after_parting')) {
      return { ok: true, skipped: true, reason: 'SCOPE_FORBIDS_AFTER_PARTING', extraModelRequests: 0 };
    }

    const dedupeKey = eventId ? `${cooldownScopeKey(cardId, chatKey, branchKey)}::ap::${eventId}` : '';
    if (dedupeKey && seenEventIds.has(dedupeKey)) {
      return { ok: true, skipped: true, reason: 'EVENT_ALREADY_GENERATED', extraModelRequests: 0 };
    }
    const apLastMeta = getScopeLastTriggerMeta(cardId, chatKey, branchKey);
    if (!userInitiated && apLastMeta && Number(floorIndex) - apLastMeta.floorIndex < cfg.cooldownRounds) {
      return { ok: true, skipped: true, reason: 'COOLDOWN_ACTIVE', extraModelRequests: 0 };
    }

    const corpus = buildAfterPartingCorpusPack({
      cardId,
      actorId,
      actorName,
      actorPresent,
      actorUnlocked,
      voiceSamples,
      sceneFact,
      campusStage,
      luanhongUnlocked,
      localForbiddenTerms,
    });
    if (!corpus.ok) {
      return { ok: true, skipped: true, reason: corpus.reason, extraModelRequests: 0 };
    }

    const vis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });

    let text = '';
    let source = 'local_template';
    let extraModelRequests = 0;
    let degraded = false;

    const wantSubModel =
      (cfg.mode === 'active' || (cfg.mode === 'on_demand' && userInitiated)) &&
      typeof callSubModel === 'function' &&
      dailyUsed < cfg.dailyBudget;

    if (wantSubModel) {
      try {
        extraModelRequests = 1;
        consumeDailyBudget();
        const rawOut = await callSubModel({
          promptText: corpus.promptText,
          carrierId: 'after_parting',
          maxChars: 120,
        });
        const candidate = typeof rawOut === 'string' ? rawOut.trim() : String(rawOut?.text || '').trim();
        if (candidate) {
          text = sanitizeTextLocal(candidate, vis, localForbiddenTerms);
          source = 'sub_model';
        }
      } catch {
        degraded = true;
      }
    }

    if (!text) {
      text = `人散之后，${corpus.actorName}独坐片刻，望着方才留下的痕迹轻声自语：「${corpus.samples[0]}」（念及：${corpus.fact}）`;
      text = sanitizeTextLocal(text, vis, localForbiddenTerms);
      if (wantSubModel) degraded = true;
      source = 'local_template';
    }

    if (dedupeKey) seenEventIds.add(dedupeKey);
    setScopeLastTriggerFloor(cardId, chatKey, branchKey, floorIndex);

    const echo = Object.freeze({
      id: `ap_${Date.now().toString(36)}_${echoes.length + 1}`,
      layer: 'after_parting',
      carrierId: 'after_parting',
      carrierTitle: `人散之后 · ${corpus.actorName}`,
      sideNoteBadge: '侧记 · 不入正史',
      scope: scopeDef.code,
      actorId: actorId || corpus.actorName,
      actorName: corpus.actorName,
      text,
      source,
      degraded,
      readOnlyRumor: true,
      canMutateOfficialFacts: false,
      cardId: cardId || 'generic',
      chatKey,
      branchKey,
      sourceFloorIndex: Number(floorIndex) || 0,
      sourceSwipeId: Number(swipeId) || 0,
      eventId: eventId || null,
      dedupeKey: dedupeKey || null,
      createdAt: new Date().toISOString(),
    });
    echoes.unshift(echo);
    if (echoes.length > 40) echoes.length = 40;

    return {
      ok: true,
      skipped: false,
      echo,
      corpusChars: corpus.charCount,
      extraModelRequests,
      degraded,
    };
  }

  /**
   * 第三层「特定圈子反应」：严格按 5 级传播范围（仅 internal / circle / public 允许，严禁 private 密室谈话外泄）
   */
  async function generateCircleReaction({
    cardId,
    chatKey = 'default',
    branchKey = 'b.main',
    floorIndex = 0,
    swipeId = 0,
    eventId = '',
    scope = 'circle',
    circleId = 'guild',
    fact = '',
    reliability = null,
    circleMembers = null,
    askerId = null,
    viewerInCircle = true,
    campusStage = 0,
    luanhongUnlocked = false,
    localForbiddenTerms = [],
  } = {}) {
    if (cfg.mode === 'silent') {
      return { ok: true, skipped: true, reason: 'SILENT_MODE', extraModelRequests: 0 };
    }
    const scopeDef = WIND_PROPAGATION_SCOPES[String(scope || '').trim()];
    if (!scopeDef || !scopeDef.allowedLayers.includes('circle_reaction')) {
      return { ok: true, skipped: true, reason: 'SCOPE_FORBIDS_CIRCLE_REACTION', extraModelRequests: 0 };
    }
    if (viewerInCircle === false) {
      return { ok: true, skipped: true, reason: 'OUTSIDER_FORBIDDEN_FROM_CIRCLE', extraModelRequests: 0 };
    }
    const membersList = Array.isArray(circleMembers)
      ? circleMembers.map((m) => String(m || '').trim()).filter(Boolean)
      : null;
    if (askerId && membersList && membersList.length > 0 && !membersList.includes(String(askerId).trim())) {
      return { ok: true, skipped: true, reason: 'OUTSIDER_FORBIDDEN_FROM_CIRCLE', extraModelRequests: 0 };
    }

    const dedupeKey = eventId ? `${cooldownScopeKey(cardId, chatKey, branchKey)}::circle::${circleId}::${eventId}` : '';
    if (dedupeKey && seenEventIds.has(dedupeKey)) {
      return { ok: true, skipped: true, reason: 'EVENT_ALREADY_GENERATED', extraModelRequests: 0 };
    }

    const vis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });
    const rawFact = String(fact || '').trim();
    if (!rawFact) {
      return { ok: true, skipped: true, reason: 'MISSING_FACT', extraModelRequests: 0 };
    }
    const allowCircleRumor = scopeDef.code === 'circle' || scopeDef.code === 'internal';
    const ev = evaluatePublicFactEvidence(rawFact, { allowCircleRumor });
    if (!ev.ok) {
      // 圈内允许明确标注为未证实转述的小道消息（由调用方显式传 reliability='relayed_unconfirmed'）
      if (!(allowCircleRumor && reliability === 'relayed_unconfirmed' && ev.reason === 'NO_PUBLIC_EVENT_EVIDENCE')) {
        return { ok: true, skipped: true, reason: ev.reason, extraModelRequests: 0 };
      }
    }
    if ((!vis.canMentionName && /乱红|jinhe\.person\.luanhong/i.test(rawFact)) || containsForbiddenLocalTerm(rawFact, localForbiddenTerms)) {
      return { ok: true, skipped: true, reason: 'LOCAL_FORBIDDEN_FILTERED', extraModelRequests: 0 };
    }

    const effectiveReliability =
      reliability === 'relayed_unconfirmed' || ev.isUnconfirmedRumor
        ? 'relayed_unconfirmed'
        : reliability || ev.reliability || 'confirmed';
    const circle = CIRCLE_PROFILES[circleId] || CIRCLE_PROFILES.guild;
    const text = sanitizeTextLocal(circle.template(rawFact, effectiveReliability), vis, localForbiddenTerms);
    if (dedupeKey) seenEventIds.add(dedupeKey);

    const echo = Object.freeze({
      id: `cr_${Date.now().toString(36)}_${echoes.length + 1}`,
      layer: 'circle_reaction',
      carrierId: circle.id,
      carrierTitle: circle.title,
      sideNoteBadge: effectiveReliability === 'relayed_unconfirmed' ? '圈内转述 · 未证实 · 不入正史' : '圈内风声 · 不入正史',
      scope: scopeDef.code,
      reliability: effectiveReliability,
      unconfirmed: effectiveReliability === 'relayed_unconfirmed',
      circleMembers: membersList ? Object.freeze([...membersList]) : null,
      text,
      source: 'local_template',
      degraded: false,
      readOnlyRumor: true,
      canMutateOfficialFacts: false,
      cardId: cardId || 'generic',
      chatKey,
      branchKey,
      sourceFloorIndex: Number(floorIndex) || 0,
      sourceSwipeId: Number(swipeId) || 0,
      eventId: eventId || null,
      dedupeKey: dedupeKey || null,
      createdAt: new Date().toISOString(),
    });
    echoes.unshift(echo);
    if (echoes.length > 40) echoes.length = 40;

    return { ok: true, skipped: false, echo, extraModelRequests: 0 };
  }

  /**
   * 第四层「多年之后」跨世回响：联动万世留痕（仅允许 history 范围，按目标时代自动演进叙述）
   */
  async function generateYearsLaterEcho({
    cardId,
    chatKey = 'default',
    branchKey = 'b.main',
    floorIndex = 0,
    swipeId = 0,
    eventId = '',
    scope = 'history',
    targetEra = 'modern',
    landmarkName = '',
    fact = '',
    campusStage = 0,
    luanhongUnlocked = false,
    localForbiddenTerms = [],
  } = {}) {
    if (cfg.mode === 'silent') {
      return { ok: true, skipped: true, reason: 'SILENT_MODE', extraModelRequests: 0 };
    }
    const scopeDef = WIND_PROPAGATION_SCOPES[String(scope || '').trim()];
    if (!scopeDef || !scopeDef.allowedLayers.includes('years_later')) {
      return { ok: true, skipped: true, reason: 'SCOPE_FORBIDS_YEARS_LATER', extraModelRequests: 0 };
    }

    const dedupeKey = eventId ? `${cooldownScopeKey(cardId, chatKey, branchKey)}::yl::${targetEra}::${eventId}` : '';
    if (dedupeKey && seenEventIds.has(dedupeKey)) {
      return { ok: true, skipped: true, reason: 'EVENT_ALREADY_GENERATED', extraModelRequests: 0 };
    }

    const vis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });
    const cleanLandmark = sanitizeTextLocal(landmarkName || '旧日遗迹', vis, localForbiddenTerms);
    const rawFact = String(fact || '').trim();
    if (!rawFact) {
      return { ok: true, skipped: true, reason: 'MISSING_FACT', extraModelRequests: 0 };
    }
    const ev = evaluatePublicFactEvidence(rawFact, { allowCircleRumor: false });
    if (!ev.ok) {
      return { ok: true, skipped: true, reason: ev.reason, extraModelRequests: 0 };
    }
    if ((!vis.canMentionName && /乱红|jinhe\.person\.luanhong/i.test(rawFact)) || containsForbiddenLocalTerm(rawFact, localForbiddenTerms)) {
      return { ok: true, skipped: true, reason: 'LOCAL_FORBIDDEN_FILTERED', extraModelRequests: 0 };
    }

    const tpl = YEARS_LATER_ERA_TEMPLATES[targetEra] || YEARS_LATER_ERA_TEMPLATES.modern;
    const text = sanitizeTextLocal(tpl.template(cleanLandmark, rawFact), vis, localForbiddenTerms);
    if (dedupeKey) seenEventIds.add(dedupeKey);

    const echo = Object.freeze({
      id: `yl_${Date.now().toString(36)}_${echoes.length + 1}`,
      layer: 'years_later',
      carrierId: `years_later_${targetEra}`,
      carrierTitle: tpl.title,
      sideNoteBadge: '跨世回响 · 不改旧档',
      scope: scopeDef.code,
      targetEra,
      text,
      source: 'local_template',
      degraded: false,
      readOnlyRumor: true,
      canMutateOfficialFacts: false,
      cardId: cardId || 'generic',
      chatKey,
      branchKey,
      sourceFloorIndex: Number(floorIndex) || 0,
      sourceSwipeId: Number(swipeId) || 0,
      eventId: eventId || null,
      dedupeKey: dedupeKey || null,
      createdAt: new Date().toISOString(),
    });
    echoes.unshift(echo);
    if (echoes.length > 40) echoes.length = 40;

    return { ok: true, skipped: false, echo, extraModelRequests: 0 };
  }

  function invalidateEcho({ echoId = null, eventId = null, cardId = null, chatKey = null, branchKey = null } = {}) {
    const removed = [];
    for (let i = echoes.length - 1; i >= 0; i -= 1) {
      const e = echoes[i];
      if (!e) continue;
      if (cardId && e.cardId !== cardId) continue;
      if (chatKey && e.chatKey !== chatKey) continue;
      if (branchKey && e.branchKey !== branchKey) continue;
      const matchEchoId = echoId && e.id === echoId;
      const matchEventId = eventId && e.eventId === eventId;
      if (!matchEchoId && !matchEventId) continue;
      removed.push(e);
      echoes.splice(i, 1);
      if (e.dedupeKey) {
        seenEventIds.delete(e.dedupeKey);
      }
      if (e.eventId) {
        seenEventIds.delete(e.eventId);
        const baseScope = cooldownScopeKey(e.cardId, e.chatKey, e.branchKey);
        const evStr = String(e.eventId);
        const exactMatches = new Set([
          evStr,
          `${baseScope}::ap::${evStr}`,
        ]);
        const scopedPrefixes = [
          `${baseScope}::${evStr}::`,
          `${baseScope}::circle::`,
          `${baseScope}::yl::`,
          `${baseScope}::canon::`,
        ];
        for (const key of Array.from(seenEventIds)) {
          if (
            exactMatches.has(key) ||
            (key.startsWith(`${baseScope}::${evStr}::`)) ||
            (scopedPrefixes.slice(1).some((p) => key.startsWith(p)) && key.endsWith(`::${evStr}`))
          ) {
            seenEventIds.delete(key);
          }
        }
      }
    }
    return { removedCount: removed.length, removedIds: removed.map((r) => r.id) };
  }

  /**
   * Phase 2 (v5.1) 岁月定史日常渗透：将 EraEvolutionCanonV1 的 gossipHooks / folkloreAndDisputes
   * 以当前时代听风载体（现代吃瓜群 / 大学表白墙 / 废土 93.7 FM / 酒会耳语 / 西河茶楼）0 耗注入听风流。
   */
  async function generateEraCanonEcho({
    cardId,
    era = null,
    chatKey = 'default',
    branchKey = 'b.main',
    floorIndex = 0,
    swipeId = 0,
    canon = null,
    hookIndex = null,
    allowCrossEraHistory = true,
    campusStage = 0,
    luanhongUnlocked = false,
    localForbiddenTerms = [],
  } = {}) {
    if (cfg.mode === 'silent') {
      return { ok: true, skipped: true, reason: 'SILENT_MODE', extraModelRequests: 0 };
    }
    if (allowCrossEraHistory === false) {
      return { ok: true, skipped: true, reason: 'CROSS_ERA_MUTED', extraModelRequests: 0 };
    }
    if (!canon || typeof canon !== 'object') {
      return { ok: true, skipped: true, reason: 'MISSING_CANON', extraModelRequests: 0 };
    }

    const vis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });
    const carrier = resolveGossipCarrier(cardId, era || canon.targetEra || null);
    const clanName = sanitizeTextLocal(canon.familyFate?.clanName || '旧族', vis, localForbiddenTerms);

    const candidates = [];
    for (const g of Array.isArray(canon.gossipHooks) ? canon.gossipHooks : []) {
      const txt = String(g?.text || '').trim();
      if (!txt) continue;
      if ((!vis.canMentionName && /乱红|jinhe\.person\.luanhong/i.test(txt)) || containsForbiddenLocalTerm(txt, localForbiddenTerms)) {
        continue;
      }
      candidates.push({
        key: `g::${g.id || txt.slice(0, 20)}`,
        kind: 'gossip',
        channelHint: String(g.channel || '').trim(),
        text: sanitizeTextLocal(txt, vis, localForbiddenTerms),
      });
    }
    for (const f of Array.isArray(canon.folkloreAndDisputes) ? canon.folkloreAndDisputes : []) {
      const title = String(f?.title || '').trim();
      const pop = String(f?.popularVersion || f?.officialVersion || '').trim();
      if (!title && !pop) continue;
      const combined = title && pop ? `关于「${title}」，民间传言：${pop}` : (pop || title);
      if ((!vis.canMentionName && /乱红|jinhe\.person\.luanhong/i.test(combined)) || containsForbiddenLocalTerm(combined, localForbiddenTerms)) {
        continue;
      }
      candidates.push({
        key: `f::${f.id || title.slice(0, 20)}`,
        kind: 'dispute',
        channelHint: '',
        text: sanitizeTextLocal(combined, vis, localForbiddenTerms),
      });
    }

    if (candidates.length === 0) {
      return { ok: true, skipped: true, reason: 'NO_ELIGIBLE_CANON_GOSSIP', extraModelRequests: 0 };
    }

    const scopePrefix = cooldownScopeKey(cardId, chatKey, branchKey);
    let chosen = null;
    if (Number.isInteger(hookIndex) && hookIndex >= 0 && hookIndex < candidates.length) {
      chosen = candidates[hookIndex];
    } else {
      chosen = candidates.find((c) => !seenEventIds.has(`${scopePrefix}::canon::${canon.canonKey || 'c'}::${c.key}`)) || candidates[0];
    }
    const dedupeKey = `${scopePrefix}::canon::${canon.canonKey || 'c'}::${chosen.key}`;
    if (seenEventIds.has(dedupeKey) && !Number.isInteger(hookIndex)) {
      return { ok: true, skipped: true, reason: 'EVENT_ALREADY_GENERATED', extraModelRequests: 0 };
    }

    let formatted = '';
    if (carrier.id === 'rust_radio_937') {
      formatted = `[93.7 FM · 旧城残档]「滋——各位频段，刚收到一段关于${clanName}的旧世传闻：${chosen.text}。信不信由你，别拿命去赌。」`;
    } else if (carrier.id === 'campus_wall') {
      formatted = `【金河大学匿名表白墙 · 地方志考古】「最近翻旧志看到${clanName}的事：${chosen.text}，有本地同学知道真假吗？」`;
    } else if (carrier.id === 'salon_whisper') {
      formatted = `【酒会耳语 · 旧族余韵】「提起${clanName}，席间倒有人笑谈过一句：${chosen.text}。」`;
    } else if (carrier.id === 'teahouse_xihe') {
      formatted = `西河茶楼老茶客呷了口茶：「说起${clanName}，坊间至今还传着：${chosen.text}。」`;
    } else {
      formatted = `【金河县吃瓜群 · 岁月余音】桥北小灵通：「诶你们听说过${clanName}没？老街坊都在聊：${chosen.text}。」`;
    }

    const finalText = sanitizeTextLocal(formatted, vis, localForbiddenTerms);
    seenEventIds.add(dedupeKey);

    const echo = Object.freeze({
      id: `ce_${Date.now().toString(36)}_${echoes.length + 1}`,
      layer: 'era_canon_echo',
      carrierId: carrier.id,
      carrierTitle: `${carrier.title} · 岁月余音`,
      sideNoteBadge: '岁月余音 · 跨世风声',
      scope: 'history',
      canonKey: canon.canonKey || null,
      targetEra: canon.targetEra || era || null,
      text: finalText,
      source: 'era_canon_local',
      degraded: false,
      readOnlyRumor: true,
      canMutateOfficialFacts: false,
      cardId: cardId || 'generic',
      chatKey,
      branchKey,
      sourceFloorIndex: Number(floorIndex) || 0,
      sourceSwipeId: Number(swipeId) || 0,
      eventId: dedupeKey,
      dedupeKey,
      createdAt: new Date().toISOString(),
    });
    echoes.unshift(echo);
    if (echoes.length > 40) echoes.length = 40;

    return { ok: true, skipped: false, echo, extraModelRequests: 0 };
  }

  return {
    getConfig,
    configure,
    listEchoes,
    invalidateEcho,
    generateStreetGossip,
    generateAfterParting,
    generateCircleReaction,
    generateYearsLaterEcho,
    generateEraCanonEcho,
  };
}
