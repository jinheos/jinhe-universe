/**
 * 金河宇宙 OS 7.0 · S6.3 皇朝最小验证卷沙箱（仅用于插件侧能力验证，不冒充正式皇朝卡）
 *
 * 硬红线：
 * 1. 纯浏览器原生 ESM，零 DOM、零 Node 内置依赖、零网络、零模型调用。
 * 2. 正式国号、初始年代、开局身份与剧情不由插件决定——本卷所有测试年号/人物均由调用方传入或标为虚构测试样本。
 * 3. 直接复用 S1.5 unified_clock、S5b/S5c/S5d 天机阁与钦天监底座，绝不复制第二套设备或排盘算法。
 * 4. 覆盖：日期、年号、宫廷设备、密函送达、尚未到达的公文、出生、钦天监查盘、资料造假、身份与知情分层、跨年及分支。
 */

import {
  gregorianToDayNumber,
  validateEraDefinitions,
  formatLocalEraDate,
} from './unified_clock.js';
import {
  computeNatalChart,
  buildLuckObservationLayer,
} from './ziwei_sanhe_engine.js';
import { createQintianjianDossier } from './ziwei_sanhe_interpreter.js';
import {
  TIANJIGE_ENTRY_POINTS,
  openTianjigeEntry,
} from './tianjige_hub.js';

export const DYNASTY_SCROLL_VERSION = 'jinhe.dynasty_minimal_scroll.v1';

export const DYNASTY_MINIMAL_SCROLL_META = Object.freeze({
  version: DYNASTY_SCROLL_VERSION,
  isMinimalTestScroll: true,
  isOfficialDynastyCard: false,
  officialDynastyCardAuthorized: false,
  pluginDecidesOfficialLore: false,
  reusesSharedPluginDevices: true,
  copiesDeviceOrAlgorithm: false,
  note: '最小验证卷仅用于证明新时代无需复制设备和算法；正式国号、初始年代、开局身份与剧情须由未来获授权的皇朝卡声明决定。',
});

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function cloneJson(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

/**
 * 创建皇朝最小验证卷会话（完全复用统一时钟 + 宫廷设备 + 钦天监三层盘面）
 */
export function createDynastyScrollSession({
  initialDate = { astroYear: 1426, month: 7, day: 1 },
  eras = [],
  branchId = 'main',
} = {}) {
  const eraCheck = validateEraDefinitions(eras);
  if (!eraCheck.ok) {
    throw new Error(`INVALID_ERA_DEFINITIONS: ${eraCheck.error?.message || '年号表校验失败'}`);
  }

  let currentDayNumber = gregorianToDayNumber(
    initialDate.astroYear,
    initialDate.month,
    initialDate.day,
  );
  let activeBranchId = String(branchId || 'main');

  // 宫廷设备公文/密函队列（按送达日门控，未到达公文严禁提前泄露）
  const dispatchList = [];
  // 人物出生与钦天监档案表（不命名保留词）
  const dossierRegistry = new Map();
  // 角色知情分层表：viewerId -> Set<factId>
  const knowledgeTiers = new Map();

  function getDateView() {
    const eraInfo = formatLocalEraDate(currentDayNumber, eraCheck.data);
    return deepFreeze({
      branchId: activeBranchId,
      dayNumber: currentDayNumber,
      gregorian: eraInfo.gregorian,
      eraMatched: eraInfo.matched,
      eraYear: eraInfo.eraYear,
      eraDisplay: eraInfo.display,
      deviceSurface: 'court_shared_device',
      reusesUnifiedClock: true,
    });
  }

  /**
   * 发出密函或公文（携带发送日与预计送达日；当前日早于送达日时严格处于在途态）
   */
  function sendCourtDispatch({
    id,
    kind = 'secret_letter', // 'secret_letter' | 'official_edict'
    title = '',
    body = '',
    senderId = '',
    recipientIds = [],
    sendDayNumber = currentDayNumber,
    transitDays = 3,
    clearance = 'secret', // 'secret' | 'court' | 'public'
  } = {}) {
    if (!id) throw new Error('MISSING_DISPATCH_ID');
    const arriveDayNumber = Math.trunc(sendDayNumber) + Math.max(0, Math.trunc(Number(transitDays) || 0));
    const item = {
      id: String(id),
      kind,
      title: String(title || ''),
      body: String(body || ''),
      senderId: String(senderId || ''),
      recipientIds: Array.isArray(recipientIds) ? recipientIds.map(String) : [],
      sendDayNumber: Math.trunc(sendDayNumber),
      arriveDayNumber,
      clearance,
    };
    dispatchList.push(item);
    return deepFreeze({
      ...item,
      status: currentDayNumber >= arriveDayNumber ? 'delivered' : 'in_transit',
    });
  }

  /**
   * 按身份与当前时间读取宫廷设备收件箱：
   * - 尚未到达的公文（currentDayNumber < arriveDayNumber）绝不出现在收件箱中
   * - 无收件/知情权限的角色不可见密函正文
   */
  function readCourtInbox({ viewerId, role = 'public' } = {}) {
    const delivered = [];
    let inTransitHiddenCount = 0;

    for (const d of dispatchList) {
      if (currentDayNumber < d.arriveDayNumber) {
        inTransitHiddenCount += 1;
        continue;
      }
      const isRecipient = d.recipientIds.includes(viewerId);
      const canReadByRole = (
        d.clearance === 'public'
        || (d.clearance === 'court' && (role === 'emperor_inner_court' || role === 'qintianjian' || role === 'court_official'))
        || (d.clearance === 'secret' && (role === 'emperor_inner_court' || isRecipient))
      );
      if (canReadByRole) {
        delivered.push({
          ...d,
          status: 'delivered',
        });
      }
    }

    return deepFreeze({
      viewerId: String(viewerId || 'anonymous'),
      role,
      currentDayNumber,
      delivered,
      inTransitHiddenCount,
    });
  }

  /**
   * 登记出生、钦天监查盘与资料造假演练（直接复用 S5c createQintianjianDossier + S5d openTianjigeEntry）
   */
  function registerBirthAndInspect({
    actorId,
    displayName = '',
    trueBirthInput,
    registeredBirthInput = null,
    authorizedTrueViewers = ['emperor'],
  } = {}) {
    if (!actorId || !trueBirthInput) {
      throw new Error('MISSING_BIRTH_RECORD_INPUT');
    }
    const targetLunarYear = trueBirthInput.astroYear;
    const dossier = createQintianjianDossier({
      actorId,
      trueBirthInput,
      registeredBirthInput: registeredBirthInput || trueBirthInput,
      targetLunarYear,
      authorizedTrueViewers,
      memorialBasis: 'registered',
    });

    // 通过共用天机阁设备入口校验复用，不另建排盘算法
    const sharedEntry = openTianjigeEntry({
      entrySource: TIANJIGE_ENTRY_POINTS.DEVICE,
      actorId,
      displayName,
      mode: 'trial',
      birthInput: trueBirthInput,
    });

    const trueNatal = computeNatalChart(trueBirthInput, { cache: false });
    const entry = {
      actorId,
      displayName: String(displayName || ''),
      trueBirthInput: cloneJson(trueBirthInput),
      registeredBirthInput: cloneJson(registeredBirthInput || trueBirthInput),
      authorizedTrueViewers: [...authorizedTrueViewers],
      forgeryDetected: dossier.discrepancyDetected,
      sharedHubVersion: sharedEntry.sharedHubVersion,
      trueNatal,
      dossier,
    };
    dossierRegistry.set(actorId, entry);

    return deepFreeze({
      ok: true,
      actorId,
      forgeryDetected: dossier.discrepancyDetected,
      sharedHubVersion: sharedEntry.sharedHubVersion,
      reusedTianjigeDevice: true,
    });
  }

  /**
   * 按身份与知情分层查看钦天监查盘结果
   */
  function inspectDossierAs({ actorId, viewerId, role = 'public' } = {}) {
    const entry = dossierRegistry.get(actorId);
    if (!entry) throw new Error(`ACTOR_DOSSIER_NOT_FOUND:${actorId}`);
    const view = entry.dossier.getViewForViewer({ viewerId, role });
    const knownFacts = knowledgeTiers.get(viewerId) ? [...knowledgeTiers.get(viewerId)] : [];
    return deepFreeze({
      actorId,
      viewerId: view.viewerId,
      role,
      canSeeTrueChart: view.canSeeTrueChart,
      trueChart: view.trueChart,
      registeredChart: view.registeredChart,
      memorialReport: view.memorialReport,
      forgeryVisible: view.discrepancyVisible,
      knownFacts,
    });
  }

  function recordKnowledgeFact(viewerId, factId) {
    if (!viewerId || !factId) return;
    const set = knowledgeTiers.get(viewerId) || new Set();
    set.add(String(factId));
    knowledgeTiers.set(viewerId, set);
  }

  /**
   * 推进日期（支持跨年）并计算指定人物的当前流年/大限观察层（绝不改写本命盘）
   */
  function advanceToDate({ astroYear, month, day }, { inspectActorId = null } = {}) {
    const nextDay = gregorianToDayNumber(astroYear, month, day);
    if (nextDay < currentDayNumber) {
      throw new Error('BACKWARD_TIME_REQUIRES_BRANCH_RESTORE: 回调时间必须走分支快照恢复');
    }
    currentDayNumber = nextDay;
    const dateView = getDateView();

    let luckLayer = null;
    if (inspectActorId && dossierRegistry.has(inspectActorId)) {
      const entry = dossierRegistry.get(inspectActorId);
      luckLayer = buildLuckObservationLayer(entry.trueNatal, { targetLunarYear: astroYear });
    }

    return deepFreeze({
      dateView,
      luckLayer,
    });
  }

  function createBranchSnapshot(label = 'snapshot') {
    const knowledgeDump = [];
    for (const [viewerId, set] of knowledgeTiers.entries()) {
      knowledgeDump.push([viewerId, [...set]]);
    }
    const dossiersDump = [];
    for (const [actorId, entry] of dossierRegistry.entries()) {
      dossiersDump.push([
        actorId,
        {
          actorId: entry.actorId,
          displayName: entry.displayName,
          trueBirthInput: cloneJson(entry.trueBirthInput),
          registeredBirthInput: cloneJson(entry.registeredBirthInput),
          authorizedTrueViewers: [...entry.authorizedTrueViewers],
        },
      ]);
    }
    return deepFreeze({
      label: String(label || 'snapshot'),
      branchId: activeBranchId,
      currentDayNumber,
      dispatches: cloneJson(dispatchList),
      knowledgeDump,
      dossiersDump,
    });
  }

  function switchBranch(newBranchId) {
    activeBranchId = String(newBranchId || 'branch');
    return activeBranchId;
  }

  function restoreBranchSnapshot(snapshot) {
    if (!snapshot || typeof snapshot.currentDayNumber !== 'number') {
      throw new Error('INVALID_BRANCH_SNAPSHOT');
    }
    activeBranchId = snapshot.branchId;
    currentDayNumber = snapshot.currentDayNumber;
    dispatchList.length = 0;
    for (const d of (snapshot.dispatches || [])) {
      dispatchList.push(cloneJson(d));
    }
    knowledgeTiers.clear();
    for (const [viewerId, arr] of (snapshot.knowledgeDump || [])) {
      knowledgeTiers.set(viewerId, new Set(arr));
    }
    dossierRegistry.clear();
    for (const [, cfg] of (snapshot.dossiersDump || [])) {
      registerBirthAndInspect(cfg);
    }
    return getDateView();
  }

  return Object.freeze({
    meta: DYNASTY_MINIMAL_SCROLL_META,
    getDateView,
    sendCourtDispatch,
    readCourtInbox,
    registerBirthAndInspect,
    inspectDossierAs,
    recordKnowledgeFact,
    advanceToDate,
    createBranchSnapshot,
    switchBranch,
    restoreBranchSnapshot,
  });
}
