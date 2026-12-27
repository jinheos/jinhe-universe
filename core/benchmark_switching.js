/**
 * 金河宇宙 OS 7.0 · S6.4 两张标杆卡连续切换与认领历史传承隔离模块
 *
 * 硬红线：
 * 1. 纯浏览器原生 ESM，零 DOM、零 Node 内置依赖、零网络、零模型调用。
 * 2. 两张标杆卡（县城新版沙箱 <-> 皇朝最小验证卷，及旧版原卡）连续切换时，
 *    会话令牌单调递增、过期异步结果丢弃、绝不启动第二部手机、天机阁未开绝不加载。
 * 3. 旧碑与公开历史严格按玩家认领的历史版本（claimedHistoryVersionId）进入后世。
 * 4. 私信、密函与真实出生资料默认绝不传承至后世。
 */

export const BENCHMARK_SWITCHING_VERSION = 'jinhe.benchmark_switching.v1';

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
 * 连续切换控制器：管理标杆卡（及旧卡）之间的连续切换、会话令牌与陈旧结果丢弃
 */
export function createBenchmarkSwitchController() {
  let sessionToken = 0;
  let activeSession = null;
  const switchHistory = [];

  function switchTo({
    cardId,
    cardTrack = 'benchmark', // 'county_v7_sandbox' | 'dynasty_minimal_scroll' | 'legacy_original'
    cardCopyHash = '',
    chatId = '',
    tianjigeOpened = false,
  } = {}) {
    if (!cardId) throw new Error('MISSING_CARD_ID');
    sessionToken += 1;
    const prev = activeSession;
    activeSession = {
      sessionToken,
      cardId: String(cardId),
      cardTrack: String(cardTrack),
      cardCopyHash: String(cardCopyHash || `copy:${cardId}`),
      chatId: String(chatId || 'default'),
      launchSecondPhone: false,
      loadTianjigeResources: Boolean(tianjigeOpened),
      onlineBridgeEnabled: false,
      previousCardId: prev ? prev.cardId : null,
      previousSessionToken: prev ? prev.sessionToken : 0,
    };
    switchHistory.push({ ...activeSession });
    return deepFreeze({ ...activeSession });
  }

  function isSessionCurrent(token) {
    return Number(token) === sessionToken;
  }

  function acceptAsyncResult({ fromSessionToken, payload }) {
    if (!isSessionCurrent(fromSessionToken)) {
      return deepFreeze({
        accepted: false,
        discardedAsStale: true,
        currentSessionToken: sessionToken,
        fromSessionToken,
      });
    }
    return deepFreeze({
      accepted: true,
      discardedAsStale: false,
      currentSessionToken: sessionToken,
      payload: cloneJson(payload),
    });
  }

  return Object.freeze({
    switchTo,
    isSessionCurrent,
    acceptAsyncResult,
    getActiveSession: () => (activeSession ? deepFreeze({ ...activeSession }) : null),
    getSwitchCount: () => switchHistory.length,
    getSwitchHistory: () => deepFreeze(switchHistory.map((s) => ({ ...s }))),
  });
}

/**
 * 构建后世传承数据包：
 * - 仅允许匹配玩家认领历史版本（claimedHistoryVersionId）的旧碑与公开历史进入后世
 * - 私信（privateMessages）、密函（secretLetters）、真实出生资料（trueBirthRecords）默认 100% 拦截不传承
 */
export function buildInheritedHistoryPackage({
  sourceCardId = '',
  targetCardId = '',
  claimedHistoryVersionId,
  oldSteles = [],
  publicHistory = [],
  privateMessages = [],
  secretLetters = [],
  trueBirthRecords = [],
} = {}) {
  if (!claimedHistoryVersionId || typeof claimedHistoryVersionId !== 'string') {
    throw new Error('CLAIMED_HISTORY_VERSION_REQUIRED: 必须明确指定玩家认领的历史版本');
  }

  const inheritedSteles = [];
  const excludedSteles = [];
  for (const s of (Array.isArray(oldSteles) ? oldSteles : [])) {
    if (!s || typeof s !== 'object') continue;
    if (s.historyVersionId === claimedHistoryVersionId) {
      inheritedSteles.push(cloneJson(s));
    } else {
      excludedSteles.push(s.id || null);
    }
  }

  const inheritedPublicHistory = [];
  const excludedPublicHistory = [];
  for (const h of (Array.isArray(publicHistory) ? publicHistory : [])) {
    if (!h || typeof h !== 'object') continue;
    // 即使混入标记为私密/密函/真实生辰的条目，也强制剔除
    const isSensitiveRecord = Boolean(
      h.isPrivate
      || h.kind === 'private_message'
      || h.kind === 'secret_letter'
      || h.kind === 'true_birth_record',
    );
    if (isSensitiveRecord) {
      excludedPublicHistory.push(h.id || null);
      continue;
    }
    if (h.historyVersionId === claimedHistoryVersionId) {
      inheritedPublicHistory.push(cloneJson(h));
    } else {
      excludedPublicHistory.push(h.id || null);
    }
  }

  const blockedPrivateCount = Array.isArray(privateMessages) ? privateMessages.length : 0;
  const blockedSecretLetterCount = Array.isArray(secretLetters) ? secretLetters.length : 0;
  const blockedTrueBirthCount = Array.isArray(trueBirthRecords) ? trueBirthRecords.length : 0;

  return deepFreeze({
    version: BENCHMARK_SWITCHING_VERSION,
    sourceCardId: String(sourceCardId || ''),
    targetCardId: String(targetCardId || ''),
    claimedHistoryVersionId,
    inheritedSteles,
    inheritedPublicHistory,
    excludedUnclaimedCount: excludedSteles.length + excludedPublicHistory.length,
    // 私信、密函与真实出生资料默认绝不传承
    inheritedPrivateMessages: [],
    inheritedSecretLetters: [],
    inheritedTrueBirthRecords: [],
    blockedDefaults: {
      privateMessages: blockedPrivateCount,
      secretLetters: blockedSecretLetterCount,
      trueBirthRecords: blockedTrueBirthCount,
    },
    zeroSensitiveLeak: true,
  });
}

/**
 * S6 阶段收官核验汇总：诚实区分离线已过项与未验证的隔离宿主/实机/单卡授权项
 */
export function evaluateS6Readiness() {
  return deepFreeze({
    version: BENCHMARK_SWITCHING_VERSION,
    offlineSubsteps: {
      S6_1_five_cards_coexistence: 'PASS_OFFLINE',
      S6_2_county_retirement_sandbox: 'PASS_OFFLINE',
      S6_3_dynasty_minimal_scroll: 'PASS_OFFLINE',
      S6_4_benchmark_switching_inheritance: 'PASS_OFFLINE',
    },
    prerequisites: {
      s4LegacyRetirementSignoff: 'BLOCKED_RETAIN_LEGACY_PHONE',
      s5ZiweiRuleLock: 'TRIAL_ONLY',
    },
    hostVerification: 'UNVERIFIED',
    realDeviceVerification: 'UNVERIFIED',
    officialSingleCardModificationAuthorized: false,
    note: 'S6.1–S6.4 插件侧离线校验全部通过；五张现役原卡零改动；正式县城改版与皇朝制卡仍须另行授权并完成隔离宿主/实机实测。',
  });
}
