/**
 * 金河宇宙 OS 7.0 (S7.2) — `/扩展/milkyway_history` 银河史料小样本（纯浏览器 ESM，零 DOM 依赖）
 * - 小样本覆盖：同一时期两地区（明代江南 / 帖木儿河中）、跨年边界、一个有争议日期
 * - 严格保留原历、精度与来源出处，绝不抹平争议或擅自定论
 * - 默认只读对照（readonly_compare）；仅当玩家明确确认切换至交汇（converge）后，
 *   才允许卡片提出物件（item）、知识（knowledge）或人物（actor）到达事件
 * - 原始史料（referenceHistory）只读冻结，与衍生历史（derivedHistory）严格分离
 * - 按年代与地区只读所需数据片，单次查询 <= 2 片，屏蔽未来史料与禁见地名
 */

import {
  DLC_ROUTE_PREFIX,
  installDlcPack,
  planDlcShardQuery,
  recordBranchDlcConsequence,
  verifyDlcShardFingerprint,
} from './dlc_engine.js';
import { sha256Hex, toCanonicalJson, utf8ToBytes } from './protocol_v1.js';

export const MILKYWAY_HISTORY_DLC_ID = 'milkyway_history';
export const MILKYWAY_HISTORY_ROUTE = `${DLC_ROUTE_PREFIX}${MILKYWAY_HISTORY_DLC_ID}`;
export const MILKYWAY_MODES = Object.freeze(['readonly_compare', 'converge']);
export const CONVERGENCE_CATEGORIES = Object.freeze(['item', 'knowledge', 'actor']);

export const MILKYWAY_SHARD_SHA256 = Object.freeze({
  mw_jiangnan_1425_1427: '3b50aa1c89d7cc0a4e3d012490785f3b26d125fc0862371fce09a600170313ad',
  mw_transoxiana_1425_1427: 'd9d206ded1ed505eeeedaa51a9a7c1655136fc6db1ddd52cec3f19810f4b659b',
  mw_future_1600: '9c32001718d4fbd01ecaf9505785e8bf8ae4865d5e21c61cbbca66ffc1c0cd97',
});

export const MILKYWAY_HISTORY_MANIFEST = Object.freeze({
  dlcId: MILKYWAY_HISTORY_DLC_ID,
  route: MILKYWAY_HISTORY_ROUTE,
  title: '银河史料对照（小样本）',
  kind: 'history_pack',
  scope: 'cross_card',
  version: '1.0.0',
  source: Object.freeze({
    origin: 'author_pack',
    author: 'jinhe_os_sample',
    repository: 'local://data/packs/milkyway_history',
    channel: 'offline',
  }),
  license: Object.freeze({
    spdx: 'CC-BY-4.0',
    notice: '银河史料小样本仅作同时期跨地域只读对照与交汇机制验证，保留原历、精度与出处。',
    attributionRequired: true,
    redistribution: 'allowed_with_notice',
  }),
  eraPlace: Object.freeze({
    eraStartYear: 1425,
    eraEndYear: 1610,
    calendarSystem: 'multi_calendar_crosswalk',
    regions: Object.freeze(['明代江南', '帖木儿河中']),
    forbiddenPlaces: Object.freeze(['现代金河县', '未来星港']),
  }),
  capabilities: Object.freeze(['history_shards', 'calendar_crosswalk', 'convergence_proposal']),
  requires: Object.freeze([]),
  conflictsWith: Object.freeze([]),
  mutexGroup: '',
  indexMeta: Object.freeze({
    lazy: true,
    entryCount: 5,
    indexPath: 'data/packs/milkyway_history/index.json',
    fingerprint: 'a472d2261d11da62efadc60c767b4d5eb5a6d0b03246524167a73495f33e8a99',
    pageSize: 2,
  }),
  maxShardsPerQuery: 2,
  shards: Object.freeze([
    Object.freeze({
      shardId: 'mw_jiangnan_1425_1427',
      path: 'data/packs/milkyway_history/shards/mw_jiangnan_1425_1427.json',
      sha256: MILKYWAY_SHARD_SHA256.mw_jiangnan_1425_1427,
      bytes: 1958,
      eraStartYear: 1425,
      eraEndYear: 1427,
      regions: Object.freeze(['明代江南']),
      optional: false,
    }),
    Object.freeze({
      shardId: 'mw_transoxiana_1425_1427',
      path: 'data/packs/milkyway_history/shards/mw_transoxiana_1425_1427.json',
      sha256: MILKYWAY_SHARD_SHA256.mw_transoxiana_1425_1427,
      bytes: 2426,
      eraStartYear: 1425,
      eraEndYear: 1427,
      regions: Object.freeze(['帖木儿河中']),
      optional: false,
    }),
    Object.freeze({
      shardId: 'mw_future_1600',
      path: 'data/packs/milkyway_history/shards/mw_future_1600.json',
      sha256: MILKYWAY_SHARD_SHA256.mw_future_1600,
      bytes: 890,
      eraStartYear: 1600,
      eraEndYear: 1610,
      regions: Object.freeze(['明代江南']),
      optional: true,
    }),
  ]),
  tags: Object.freeze(['历史对照', '跨地域', '跨年边界', '争议日期']),
  summary: '1425–1427 年明代江南与帖木儿河中同时期小样本，支持只读对照与玩家确认后的交汇提案。',
  worldbookKeys: Object.freeze(['dlc_milkyway_history_sample']),
  promptSlice: '【银河史料对照】当前仅在玩家开启本局史料包时提供同时期只读对照，禁止剧透未来年代与禁见地名。',
  defaultEnabled: false,
});

const SAMPLE_SHARD_DATA = Object.freeze({
  mw_jiangnan_1425_1427: Object.freeze([
    Object.freeze({
      entryId: 'mh_jn_1425_cross_year',
      shardId: 'mw_jiangnan_1425_1427',
      region: '明代江南',
      eraYear: 1425,
      gregorianYear: 1426,
      crossYearBoundary: true,
      crossYearNote: '明代农历仍属洪熙元年（1425 岁末腊月），公历已跨入 1426 年 2 月初。',
      originalCalendar: '明代大统历（洪熙元年腊月）',
      originalDateText: '洪熙元年腊月廿八',
      gregorianRange: Object.freeze({ start: '1426-02-05', end: '1426-02-06' }),
      precision: 'day',
      disputed: false,
      disputedOpinions: Object.freeze([]),
      title: '岁末河道封冻与岁贡待发',
      summary: '江南运河岁末短时凌汛，官民商船候冰解待春启航，账簿仍记洪熙元年。',
      source: Object.freeze({
        title: '明实录·宣宗实录（小样本摘录）',
        edition: '校点本样例',
        citation: '卷十二·洪熙元年腊月条',
      }),
    }),
    Object.freeze({
      entryId: 'mh_jn_1426_xuande_summer',
      shardId: 'mw_jiangnan_1425_1427',
      region: '明代江南',
      eraYear: 1426,
      gregorianYear: 1426,
      crossYearBoundary: false,
      crossYearNote: '',
      originalCalendar: '明代大统历（宣德元年）',
      originalDateText: '宣德元年五月',
      gregorianRange: Object.freeze({ start: '1426-06-06', end: '1426-07-04' }),
      precision: 'month',
      disputed: false,
      disputedOpinions: Object.freeze([]),
      title: '宣德初年江南丝绸与市舶采办',
      summary: '宣德改元首夏，苏州织造与港埠商行恢复例行采办，偶有西域玻璃器与香料经陆海转口入市。',
      source: Object.freeze({
        title: '江南漕运与市舶见闻（小样本摘录）',
        edition: '地方志样例',
        citation: '卷三·宣德元年夏',
      }),
    }),
  ]),
  mw_transoxiana_1425_1427: Object.freeze([
    Object.freeze({
      entryId: 'mh_tx_1426_observatory',
      shardId: 'mw_transoxiana_1425_1427',
      region: '帖木儿河中',
      eraYear: 1426,
      gregorianYear: 1426,
      crossYearBoundary: false,
      crossYearNote: '',
      originalCalendar: '伊斯兰希吉拉历（AH 829）',
      originalDateText: 'AH 829 赖哲卜月（约公历 1426 年 5 月）',
      gregorianRange: Object.freeze({ start: '1426-05-09', end: '1426-06-07' }),
      precision: 'month',
      disputed: false,
      disputedOpinions: Object.freeze([]),
      title: '撒马尔罕天文台观测与星表校订',
      summary: '兀鲁伯主持的河中天文台持续观测恒星黄经与历算参数，吸引中亚与波斯学者讲学。',
      source: Object.freeze({
        title: '撒马尔罕天文与商旅纪事（小样本摘录）',
        edition: '波斯文译注样例',
        citation: '第四节·AH 829',
      }),
    }),
    Object.freeze({
      entryId: 'mh_tx_1426_caravan_disputed',
      shardId: 'mw_transoxiana_1425_1427',
      region: '帖木儿河中',
      eraYear: 1426,
      gregorianYear: 1426,
      crossYearBoundary: false,
      crossYearNote: '',
      originalCalendar: '伊斯兰希吉拉历 / 明代大统历对勘',
      originalDateText: 'AH 829 年秋末或宣德元年冬初（两说并存）',
      gregorianRange: Object.freeze({ start: '1426-09-01', end: '1426-12-31' }),
      precision: 'disputed_range',
      disputed: true,
      disputedOpinions: Object.freeze([
        Object.freeze({
          source: '河中行记抄本（样例）',
          originalDateText: 'AH 829 祖勒盖尔德月（1426-09）',
          note: '记商队于秋末自撒马尔罕东发。',
        }),
        Object.freeze({
          source: '西域贡使录（样例）',
          originalDateText: '宣德元年十一月（1426-12）',
          note: '记该批使商于冬初方抵河西关口。',
        }),
      ]),
      title: '撒马尔罕东行商队启程与抵关日期之争',
      summary: '两部史料对携带星盘图样与青金石的东行商队起讫日期记载相差约三月，保留两说以供对勘。',
      source: Object.freeze({
        title: '河中与明初使商对勘札记（小样本摘录）',
        edition: '校勘样例',
        citation: '附考一·争议日期',
      }),
    }),
  ]),
  mw_future_1600: Object.freeze([
    Object.freeze({
      entryId: 'mh_jn_1605_future',
      shardId: 'mw_future_1600',
      region: '明代江南',
      eraYear: 1605,
      gregorianYear: 1605,
      crossYearBoundary: false,
      crossYearNote: '',
      originalCalendar: '明代大统历（万历三十三年）',
      originalDateText: '万历三十三年',
      gregorianRange: Object.freeze({ start: '1605-01-01', end: '1605-12-31' }),
      precision: 'year',
      disputed: false,
      disputedOpinions: Object.freeze([]),
      title: '万历后期江南市镇见闻（未来防穿帮测试条目）',
      summary: '用于验证 1426 年会话严禁读取未来年代史料。',
      source: Object.freeze({
        title: '未来年代隔离测试样本',
        edition: '测试样例',
        citation: '防剧透条目',
      }),
    }),
  ]),
});

/**
 * 便捷安装 `/扩展/milkyway_history` 到四层治理状态与注册表（绝不自动启用）
 */
export function installMilkywayHistorySample(lifecycleState, { registry = null, installedAt = '2026-12-24T00:00:00Z' } = {}) {
  return installDlcPack(lifecycleState, MILKYWAY_HISTORY_MANIFEST, { registry, installedAt });
}

function findReferenceEntryById(entryId) {
  const id = String(entryId || '').trim();
  for (const entries of Object.values(SAMPLE_SHARD_DATA)) {
    const found = entries.find((e) => e.entryId === id);
    if (found) return found;
  }
  return null;
}

/**
 * 创建银河史料对照会话：默认只读对照，史料与衍生历史彻底分开
 */
export function createMilkywayHistorySession({
  cardId = 'jinhe.ancient.dynasty',
  saveId = 'save_default',
  branchId = 'main',
  currentYear = 1426,
  manifest = MILKYWAY_HISTORY_MANIFEST,
  shardDataMap = null,
} = {}) {
  const activeShardData = shardDataMap && typeof shardDataMap === 'object' ? shardDataMap : SAMPLE_SHARD_DATA;
  let mode = 'readonly_compare';
  let modeConfirmedAt = null;
  let proposalSeq = 0;
  const derivedHistory = [];

  function queryComparison({
    eraYear = currentYear,
    region = null,
    page = 1,
    pageSize = 2,
    includeCrossYearBoundary = true,
    corruptedShardIds = [],
    actualShardSha256Map = MILKYWAY_SHARD_SHA256,
  } = {}) {
    const queryYear = Number.isFinite(Number(eraYear)) ? Number(eraYear) : currentYear;
    if (queryYear > currentYear) {
      return {
        ok: true,
        mode,
        futureBlocked: true,
        blockedReason: 'future_era_forbidden',
        currentYear,
        requestedYear: queryYear,
        selectedShards: [],
        degradedShards: [],
        entries: [],
        hasMore: false,
      };
    }

    const plan = planDlcShardQuery(manifest, {
      eraYear: queryYear,
      region,
      page,
      pageSize,
      maxShards: 2,
    });
    if (!plan.ok) {
      return { ok: false, reason: plan.reason, entries: [] };
    }
    if (plan.blockedByForbiddenPlace) {
      return {
        ok: true,
        mode,
        futureBlocked: false,
        blockedByForbiddenPlace: true,
        selectedShards: [],
        degradedShards: [],
        entries: [],
        hasMore: false,
      };
    }

    const corruptSet = new Set(Array.isArray(corruptedShardIds) ? corruptedShardIds : []);
    const degradedShards = [];
    const entries = [];

    for (const shard of plan.selectedShards) {
      if (corruptSet.has(shard.shardId)) {
        degradedShards.push({ shardId: shard.shardId, reason: 'shard_corrupted_or_missing' });
        continue;
      }
      const fpCheck = verifyDlcShardFingerprint(manifest, shard.shardId, actualShardSha256Map?.[shard.shardId]);
      if (!fpCheck.ok) {
        degradedShards.push({ shardId: shard.shardId, reason: fpCheck.reason });
        continue;
      }
      const shardEntries = activeShardData[shard.shardId] || [];
      for (const item of shardEntries) {
        // 严防未来史料穿帮（同时照顾跨年边界：农历岁末 1425 对应公历 1426 初，当 currentYear >= item.eraYear 且不超前超过跨年边界）
        if (item.eraYear > currentYear) continue;
        if (!item.crossYearBoundary && item.gregorianYear > currentYear) continue;
        if (item.crossYearBoundary && !includeCrossYearBoundary && item.eraYear !== queryYear) continue;
        if (region && item.region !== region) continue;
        entries.push({
          ...item,
          source: { ...item.source },
          gregorianRange: { ...item.gregorianRange },
          disputedOpinions: item.disputedOpinions.map((op) => ({ ...op })),
        });
      }
    }

    return {
      ok: true,
      mode,
      futureBlocked: false,
      blockedByForbiddenPlace: false,
      indexLazy: plan.indexLazy,
      maxShardsPerQuery: plan.maxShardsPerQuery,
      selectedShards: plan.selectedShards.map((s) => s.shardId),
      degradedShards,
      entries,
      page: plan.page,
      hasMore: plan.hasMore,
      referenceHistoryReadOnly: true,
    };
  }

  function setConvergenceMode({ nextMode, playerConfirmed = false, confirmedAt = '2026-12-24T00:00:00Z' } = {}) {
    if (!MILKYWAY_MODES.includes(nextMode)) {
      return { ok: false, reason: 'invalid_mode', mode };
    }
    if (nextMode === 'converge' && playerConfirmed !== true) {
      return { ok: false, reason: 'player_confirmation_required', mode };
    }
    mode = nextMode;
    modeConfirmedAt = nextMode === 'converge' ? confirmedAt : null;
    return { ok: true, mode, modeConfirmedAt };
  }

  function proposeConvergenceArrival({
    category,
    sourceEntryId,
    title,
    summary,
    targetActorOrPlace = '',
    proposedAt = '2026-12-24T00:00:00Z',
  } = {}) {
    if (mode !== 'converge') {
      return { ok: false, reason: 'readonly_compare_mode_blocks_convergence', mode };
    }
    if (!CONVERGENCE_CATEGORIES.includes(category)) {
      return { ok: false, reason: 'invalid_convergence_category' };
    }
    const refEntry = findReferenceEntryById(sourceEntryId);
    if (!refEntry) {
      return { ok: false, reason: 'source_entry_not_found' };
    }
    if (refEntry.eraYear > currentYear || (!refEntry.crossYearBoundary && refEntry.gregorianYear > currentYear)) {
      return { ok: false, reason: 'future_source_entry_blocked' };
    }
    if (Array.isArray(manifest.eraPlace?.forbiddenPlaces) && manifest.eraPlace.forbiddenPlaces.includes(targetActorOrPlace)) {
      return { ok: false, reason: 'forbidden_place_blocked' };
    }

    proposalSeq += 1;
    const proposal = {
      proposalId: `mw_conv_${proposalSeq}`,
      dlcId: MILKYWAY_HISTORY_DLC_ID,
      layer: 'derived_history',
      status: 'proposed',
      category,
      sourceEntryId: refEntry.entryId,
      sourceOriginalCalendar: refEntry.originalCalendar,
      sourceOriginalDateText: refEntry.originalDateText,
      sourcePrecision: refEntry.precision,
      sourceCitation: { ...refEntry.source },
      title: String(title || '').trim(),
      summary: String(summary || '').trim(),
      targetActorOrPlace: String(targetActorOrPlace || '').trim(),
      proposedAt,
      confirmedAt: null,
    };
    derivedHistory.push(proposal);
    return { ok: true, proposal: { ...proposal } };
  }

  function confirmConvergenceArrival(proposalId, { lifecycleState = null, confirmedAt = '2026-12-24T00:00:00Z' } = {}) {
    const target = derivedHistory.find((p) => p.proposalId === String(proposalId || '').trim());
    if (!target) {
      return { ok: false, reason: 'proposal_not_found', lifecycleState };
    }
    target.status = 'confirmed';
    target.confirmedAt = confirmedAt;
    let nextLifecycleState = lifecycleState;
    if (lifecycleState) {
      const rec = recordBranchDlcConsequence(lifecycleState, {
        cardId,
        saveId,
        branchId,
        dlcId: MILKYWAY_HISTORY_DLC_ID,
        packVersion: manifest.version,
        eventId: target.proposalId,
        summary: `[${target.category}] ${target.title}`,
        payload: {
          layer: 'derived_history',
          category: target.category,
          sourceEntryId: target.sourceEntryId,
          targetActorOrPlace: target.targetActorOrPlace,
        },
        confirmedAt,
      });
      if (rec.ok) nextLifecycleState = rec.lifecycleState;
    }
    return { ok: true, proposal: { ...target }, lifecycleState: nextLifecycleState };
  }

  function getSeparatedState() {
    const referenceEntries = Object.values(SAMPLE_SHARD_DATA).flat();
    return {
      dlcId: MILKYWAY_HISTORY_DLC_ID,
      route: MILKYWAY_HISTORY_ROUTE,
      mode,
      currentYear,
      referenceHistoryReadOnly: true,
      referenceEntryCount: referenceEntries.length,
      derivedHistoryCount: derivedHistory.length,
      derivedHistory: derivedHistory.map((item) => ({ ...item })),
    };
  }

  return {
    queryComparison,
    setConvergenceMode,
    proposeConvergenceArrival,
    confirmConvergenceArrival,
    getSeparatedState,
  };
}

/**
 * U4：使用真实 sha256Hex + toCanonicalJson 计算分片内容指纹（零假哈希）
 */
export async function computeShardEntriesSha256(entries) {
  return sha256Hex(utf8ToBytes(toCanonicalJson(Array.isArray(entries) ? entries : [])));
}

/**
 * U4：从外部 JSON 清单/索引/分片加载并逐片做真实 SHA-256 校验（浏览器 fetch / 离线自定义 loader 通用）
 */
export async function loadAndVerifyMilkywayPack({
  baseUrl = '../data/packs/milkyway_history',
  loadJson = null,
} = {}) {
  const reader = typeof loadJson === 'function'
    ? loadJson
    : async (relPath) => {
        const url = new URL(`${baseUrl.replace(/\/+$/, '')}/${relPath.replace(/^\/+/, '')}`, import.meta.url);
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP_${resp.status}`);
        return resp.json();
      };

  const manifest = await reader('manifest.json');
  const indexDoc = await reader('index.json');
  const indexDigest = await sha256Hex(utf8ToBytes(toCanonicalJson(indexDoc)));
  const indexVerified = indexDigest === manifest?.indexMeta?.fingerprint;

  const shardDataMap = {};
  const actualShardSha256Map = {};
  const failedShards = [];

  for (const shard of Array.isArray(manifest?.shards) ? manifest.shards : []) {
    const relShardPath = `shards/${shard.shardId}.json`;
    try {
      const shardDoc = await reader(relShardPath);
      const entries = Array.isArray(shardDoc?.entries) ? shardDoc.entries : [];
      const actualSha = await computeShardEntriesSha256(entries);
      actualShardSha256Map[shard.shardId] = actualSha;
      if (actualSha === shard.sha256) {
        shardDataMap[shard.shardId] = entries;
      } else {
        failedShards.push({ shardId: shard.shardId, reason: 'sha256_mismatch', expected: shard.sha256, actual: actualSha });
      }
    } catch (err) {
      failedShards.push({ shardId: shard.shardId, reason: 'shard_read_failed', error: String(err?.message || err) });
    }
  }

  return {
    ok: indexVerified && failedShards.length === 0,
    manifest,
    indexDoc,
    indexVerified,
    shardDataMap,
    actualShardSha256Map,
    failedShards,
  };
}
