import { countyFilter } from './county_visibility.js';
/**
 * 金河宇宙 OS 6.3/6.4 · 活态世界回合运行器（纯浏览器 ESM，零 DOM，0 额外模型调用）
 *
 * 职责：
 * 1. 每回合在 generate_interceptor 链路中 0-Token 结算 NPC 自主人生线与熟人传闻；
 * 2. 将新触发的 NPC 自主生活变化转化为通用随身机「朋友圈 / 同城动态」条目；
 * 3. 输出受限（最多 4 人）且经 luanhong_gate 脱敏的近景提示词切片；
 * 4. 严格按 cardId::chatKey::branchKey 隔离，绝不跨卡/跨存档串味。
 */

import { advanceLifeArcs, buildLifeArcPromptSlice } from './life_arc_engine.js';
import {
  createAcquaintanceGraph,
  propagateRumorStep,
  recordActorKnowledge,
  upsertAcquaintanceEdge,
} from './acquaintance_graph.js';

export const MAX_AUTONOMOUS_MOMENTS = 24;

/**
 * 从 MVU / 场景状态安全提取当前剧情天数（确定性，不依赖模型）
 */
export function extractCurrentDayFromStatData(statData = null, currentFloor = 0) {
  const candidates = [
    statData?.scene?.day,
    statData?.world?.day,
    statData?.世界?.天数,
    statData?.时间?.天数,
    statData?.time?.day,
    statData?.day,
  ];
  for (const val of candidates) {
    const n = Number(val);
    if (Number.isFinite(n) && n >= 1) return Math.trunc(n);
  }
  const floorNum = Math.max(0, Math.trunc(Number(currentFloor) || 0));
  return Math.max(1, 1 + Math.floor(floorNum / 6));
}

/**
 * 内置标杆卡活态世界种子（目前重点打磨《现代 · 金河县的精神小妹们》，其他卡默认空种子 0 打扰）
 */
export function getBuiltInLivingWorldSeed(cardId) {
  if (cardId !== 'jinhe.modern.county') {
    return {
      arcs: [],
      graph: createAcquaintanceGraph(),
      lastContactDay: {},
      autonomousMoments: [],
      processedEventIds: [],
    };
  }

  let graph = createAcquaintanceGraph();
  const presetEdges = [
    // 桥北合租 & 皇冠台球厅圈
    { from: '许楠', to: '邓阿桃', kind: 'bestie', strength: 90, label: '桥北合租闺蜜' },
    { from: '许楠', to: '林雅琪', kind: 'colleague', strength: 76, label: '皇冠台球厅同事' },
    { from: '任小满', to: '许楠', kind: 'colleague', strength: 72, label: '球厅兼职熟人' },
    { from: '任小满', to: '邓阿桃', kind: 'hometown', strength: 68, label: '桥北与夜市熟人' },
    { from: '任小满', to: '赵小弦', kind: 'hometown', strength: 58, label: '桥北合租邻居' },
    // 金街商圈（奶茶店 / 买手店 / 照相馆 / 美发店 / 琴行）
    { from: '邓阿桃', to: '唐诗涵', kind: 'colleague', strength: 82, label: '金街奶茶店同事' },
    { from: '唐诗涵', to: '陈梦瑶', kind: 'bestie', strength: 74, label: '金街穿搭拍片搭子' },
    { from: '陈梦瑶', to: '赵小弦', kind: 'business', strength: 70, label: '金街约拍与穿搭合作' },
    { from: '陈梦瑶', to: '苏梓萱', kind: 'colleague', strength: 62, label: '金街同商圈熟人' },
    { from: '赵小弦', to: '陆曼', kind: 'hometown', strength: 52, label: '金街照相馆与琴行熟人' },
    // 家庭 / 零工 / 夜班川渝老乡圈
    { from: '韩予棠', to: '沈秀莲', kind: 'relative', strength: 95, label: '母女' },
    { from: '韩予棠', to: '邓阿桃', kind: 'colleague', strength: 64, label: '奶茶店零工熟人' },
    { from: '韩予棠', to: '林雅琪', kind: 'colleague', strength: 60, label: '台球厅零工熟人' },
    { from: '周雨柔', to: '宋思媛', kind: 'hometown', strength: 66, label: '川渝老乡与夜班熟人' },
    { from: '周雨柔', to: '林雅琪', kind: 'hometown', strength: 56, label: '川渝老乡' },
  ];
  for (const edge of presetEdges) {
    graph = upsertAcquaintanceEdge(graph, { ...edge, bidirectional: true });
  }

  const arcs = [
    {
      id: 'county_ren_xiaoman_shift',
      actorName: '任小满',
      title: '换班试工与夜市新圈子',
      triggerDay: 3,
      expireDay: 4,
      priority: 85,
      activeSummary: '任小满正盘算辞掉客运站便利店替班，打算去金街找份稳定晚班，顺便给粉色九号电驴换套新贴纸。',
      playerIntervention: '你陪任小满在金街谈妥了新班次，她顺手把你的号码留成紧急联系人，晚上还骑粉色九号电驴带你去解放路夜市吃了烧烤。',
      autonomousOutcome: '连着几天没见你消息，任小满自己辞了客运站便利店替班，跟许楠、邓阿桃一起在金街找到新活干，还在朋友圈晒出新工牌和解放路夜市夜宵。',
      tags: ['事业', '社交', '朋友圈'],
    },
    {
      id: 'county_deng_tao_milktea_promo',
      actorName: '邓阿桃',
      title: '金街奶茶店新品上新',
      triggerDay: 4,
      expireDay: 6,
      priority: 78,
      activeSummary: '邓阿桃在金街奶茶店盘算着推一款夏日果茶新品，正拉着同店兼职的唐诗涵拍短视频预热。',
      playerIntervention: '你帮邓阿桃试喝定版了果茶配方并拍了试营业短片，奶茶店周末排队排到金街拐角。',
      autonomousOutcome: '邓阿桃和唐诗涵自己拍了一支金街奶茶店新品跳舞视频，发完快手就引来不少熟客，下班后还跑去皇冠台球厅找许楠吃烤冷面庆祝。',
      tags: ['金街', '奶茶店', '同城'],
    },
    {
      id: 'county_xu_nan_billiards_cup',
      actorName: '许楠',
      title: '皇冠台球厅周末业余赛',
      triggerDay: 5,
      expireDay: 7,
      priority: 74,
      activeSummary: '皇冠台球厅准备办一场周末县城业余赛，许楠和林雅琪正忙着张罗报名表和晚班排班。',
      playerIntervention: '你帮许楠把皇冠台球厅的赛程表和奖品都理顺了，她特意给你留了场边观赛位。',
      autonomousOutcome: '许楠和林雅琪顶着连轴晚班把皇冠台球厅业余赛办了起来，赛后拉着邓阿桃、任小满在夜市摊碰了杯，朋友圈全是台球厅赛况照。',
      tags: ['台球厅', '社交', '朋友圈'],
    },
    {
      id: 'county_chen_mengyao_lookbook',
      actorName: '陈梦瑶',
      title: '潮牌买手店换季约拍',
      triggerDay: 6,
      expireDay: 8,
      priority: 70,
      activeSummary: '陈梦瑶的潮牌买手店到了换季新款，正打算找青禾照相馆的赵小弦约拍一组金街街拍图。',
      playerIntervention: '你帮陈梦瑶和赵小弦踩点了老棉纺厂天台机位，成片一发同城圈里都在问穿搭链接。',
      autonomousOutcome: '陈梦瑶自己约了赵小弦在老棉纺厂家属院顶楼露台拍完换季穿搭，还拉了苏梓萱帮忙打理造型，发了九宫格同城动态。',
      tags: ['穿搭', '约拍', '同城'],
    },
  ];

  return {
    arcs,
    graph,
    lastContactDay: {},
    autonomousMoments: [],
    processedEventIds: [],
  };
}

function cloneGraphSafe(graph) {
  if (!graph || typeof graph !== 'object') return createAcquaintanceGraph();
  try {
    return JSON.parse(JSON.stringify(graph));
  } catch {
    return createAcquaintanceGraph();
  }
}

/**
 * 规范化或初始化单会话活态状态（隔离克隆，确保预览态绝不污染基准状态）
 */
export function ensureLivingWorldState(rawState = null, cardId = null) {
  if (rawState && typeof rawState === 'object' && Array.isArray(rawState.arcs) && rawState.graph) {
    return {
      arcs: rawState.arcs.map((a) => ({ ...a, tags: Array.isArray(a?.tags) ? [...a.tags] : [] })),
      graph: cloneGraphSafe(rawState.graph),
      lastContactDay: { ...(rawState.lastContactDay || {}) },
      autonomousMoments: Array.isArray(rawState.autonomousMoments) ? rawState.autonomousMoments.map((m) => ({ ...m })) : [],
      processedEventIds: Array.isArray(rawState.processedEventIds) ? [...rawState.processedEventIds] : [],
      committedTurnKeys: Array.isArray(rawState.committedTurnKeys) ? [...rawState.committedTurnKeys] : [],
    };
  }
  return {
    ...getBuiltInLivingWorldSeed(cardId),
    committedTurnKeys: [],
  };
}

/**
 * 每回合 0-Token 活态世界结算：
 * - 自动推进人生线；
 * - 登记本人认知并沿熟人网传播传闻（严格带 source 凭证）；
 * - 自动生成朋友圈/同城动态供通用随身机读取；
 * - 生成近景提示词切片（最多 4 人 + luanhong_gate）。
 */
export function stepLivingWorldTurn(
  rawState = null,
  {
    cardId = null,
    currentDay = 1,
    presentActorNames = [],
    playerAction = '',
    worldState = {},
    campusStage = 0,
    luanhongUnlocked = false,
    hiddenIds = [],
    castFilter = null,
    maxActors = 4,
  } = {},
) {
  const day = Math.max(1, Math.trunc(Number(currentDay) || 1));
  const state = ensureLivingWorldState(rawState, cardId);
  const filter = castFilter || countyFilter(cardId === 'jinhe.modern.county' ? hiddenIds : []);
  // 涉及被隐藏者的固定合演暂停。原始事件和关系图保留，恢复后继续。
  const visible = state.arcs.filter(arc => !filter.hit(JSON.stringify(arc)));
  if (visible.length === 0) {
    return {
      state,
      currentDay: day,
      changedCount: 0,
      momentsAdded: [],
      promptText: '',
      activeCount: 0,
    };
  }

  // 只看当轮玩家明确做完的事。在场、转述、计划和旧聊天都不算。
  const deeds = {
    county_ren_xiaoman_shift: /谈(?:妥|好|了).{0,6}(?:班次|排班)|敲定.{0,6}班次/u,
    county_deng_tao_milktea_promo: /试喝.{0,10}(?:果茶|配方)|定(?:版|好|了).{0,6}配方/u,
    county_xu_nan_billiards_cup: /(?:排好|理顺|敲定|安排了).{0,8}赛程|赛程.{0,10}(?:排好|理顺|敲定)/u,
    county_chen_mengyao_lookbook: /踩(?:好|完|了)?点.{0,8}(?:机位|天台|棉纺厂)|(?:机位|天台|棉纺厂).{0,8}踩(?:好|完|了)点/u,
  };
  const actions = String(playerAction || '').split(/[。！\n]/u).filter(s =>
    /^(?:我(?:已经|刚才|刚刚|刚)?|)(?:陪|帮|替|和|跟|带)/u.test(s.trim()) &&
    !/没|不|别|想|打算|准备|计划|要不要|听说|如果|明天|下次|[?？“”「」]/u.test(s));
  const intervenedMap = {};
  for (const arc of visible) {
    if (arc.status === 'active' && actions.some(s => s.includes(arc.actorName) && deeds[arc.id]?.test(s))) {
      state.lastContactDay[arc.actorName] = day;
      intervenedMap[arc.id] = true;
    }
  }

  const adv = advanceLifeArcs(visible, {
    currentDay: day,
    worldState,
    intervenedMap,
  });
  const byId = new Map(adv.arcs.map(arc => [arc.id, arc]));
  state.arcs = state.arcs.map(arc => byId.get(arc.id) || arc);

  const processedSet = new Set(state.processedEventIds);
  const momentsAdded = [];

  for (const ch of adv.changed) {
    const arc = state.arcs.find((a) => a.id === ch.id);
    if (!arc) continue;
    // 事件的名称和节点落点不同。同一回合可同时激活和到期。
    const target = { activated: 'active', autonomous_resolved: 'resolved', intervened: 'intervened' }[ch.transition];
    if (!target) continue;
    const eventKey = `${arc.id}:${target}`;
    if (processedSet.has(eventKey)) continue;
    processedSet.add(eventKey);

    const summaryText =
      target === 'resolved' || target === 'intervened'
        ? arc.resolvedOutcome || arc.autonomousOutcome || arc.activeSummary || arc.title
        : arc.activeSummary || arc.title;

    // 1. 本人登记一手经历凭证（使用 acquaintance_graph 合法的 witnessed 来源）
    const knowRes = recordActorKnowledge(state.graph, {
      actorName: arc.actorName,
      eventId: eventKey,
      summary: summaryText,
      source: 'witnessed',
      stage: 'witnessed',
      distorted: false,
    });
    if (knowRes.ok) state.graph = knowRes.graph;

    // 2. 沿熟人关系网扩散一步传闻（闺蜜/同事/老乡，陌生人绝不可越权获知）
    const edges = state.graph.edges;
    const rumorRes = propagateRumorStep(filter.active
      ? { ...state.graph, edges: edges.filter(e => !filter.blocked(e)) }
      : state.graph, {
      originActor: arc.actorName,
      eventId: eventKey,
      summary: summaryText,
      minStrength: 40,
      maxRecipients: 4,
      seed: day * 31 + arc.id.length,
    });
    if (rumorRes.ok) state.graph = { ...rumorRes.graph, edges };

    // 3. 当节点完成自主演化（resolved）或玩家介入（intervened）时，自动发一条朋友圈/同城动态
    if (target === 'resolved' || target === 'intervened') {
      const moment = {
        id: `lw_moment_${arc.id}_${target}_d${day}`,
        author: arc.actorName,
        speaker: arc.actorName,
        title: arc.title,
        text: summaryText,
        timeText: `第 ${day} 天 · 刚刚`,
        source: target === 'resolved' ? '自主生活动态' : '近期近况',
        tags: arc.tags || [],
      };
      state.autonomousMoments = [
        moment,
        ...state.autonomousMoments.filter((m) => m.id !== moment.id),
      ].slice(0, MAX_AUTONOMOUS_MOMENTS);
      momentsAdded.push(moment);
    }
  }

  state.processedEventIds = Array.from(processedSet).slice(-120);

  const slice = buildLifeArcPromptSlice(adv.arcs, {
    currentDay: day,
    maxActors,
    cardId,
    campusStage,
    luanhongUnlocked,
  });

  return {
    state,
    currentDay: day,
    changedCount: adv.changed.length,
    momentsAdded,
    promptText: slice.promptBlock || '',
    activeCount: slice.actorCount || 0,
  };
}

/**
 * S1.4：生成准备阶段仅运行只读预览，绝不写回或推进基准活态世界状态。
 * 若生成被玩家取消、重抽或切聊，基准状态原封不动。
 */
export function previewLivingWorldTurn(rawState = null, opts = {}) {
  const preview = stepLivingWorldTurn(rawState, opts);
  const previewToken = `lw_prev_${preview.currentDay}_${preview.changedCount}_${Date.now().toString(36)}`;
  return {
    mode: 'preview',
    committed: false,
    previewToken,
    previewState: preview.state,
    currentDay: preview.currentDay,
    changedCount: preview.changedCount,
    momentsAdded: preview.momentsAdded,
    promptText: preview.promptText,
    activeCount: preview.activeCount,
  };
}

/**
 * S1.4：仅在确认回合后正式提交活态世界演化，并按 turnKey 严格幂等去重。
 */
export function commitLivingWorldTurn(rawState = null, { turnKey = null, ...opts } = {}) {
  const base = ensureLivingWorldState(rawState, opts.cardId || null);
  const cleanTurnKey = turnKey ? String(turnKey).trim() : '';
  if (cleanTurnKey && base.committedTurnKeys.includes(cleanTurnKey)) {
    return {
      mode: 'commit',
      committed: false,
      deduped: true,
      turnKey: cleanTurnKey,
      state: base,
      currentDay: Math.max(1, Math.trunc(Number(opts.currentDay) || 1)),
      changedCount: 0,
      momentsAdded: [],
      promptText: '',
      activeCount: 0,
    };
  }
  const res = stepLivingWorldTurn(base, opts);
  if (cleanTurnKey) {
    res.state.committedTurnKeys = [...(res.state.committedTurnKeys || []), cleanTurnKey].slice(-120);
  }
  return {
    mode: 'commit',
    committed: true,
    deduped: false,
    turnKey: cleanTurnKey || null,
    ...res,
  };
}
