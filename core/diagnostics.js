import { DEFAULT_BRANCH_KEY, resolveEffectiveBehavior } from './store.js';
import { redactSensitiveText } from './doctor.js';

export async function runDiagnostics({
  store,
  assistants = null,
  mediaVault = null,
  hostInfo = {},
  activeCard = null,
  lastTelemetry = null,
  capabilities = null,
  hostMode = false,
  runtimeMetrics = null,
  storageObj = globalThis.localStorage,
} = {}) {
  const stones = await store.listStones();
  const heads = await store.listHeads();
  const bindings = await store.listBindings();
  const chronicles = await store.listChronicles({ includeVoided: true });
  const vectors = await store.listVectors();
  const packs = await store.listPacks();
  const settings = await store.getSettings();
  const legacy = store.inspectLegacyCountyStorage(storageObj);

  const issues = [];
  const stoneHashSet = new Set(stones.map((s) => s.sha256));

  // 检查是否存在悬空绑定
  for (const b of bindings) {
    if (!b.originalWorld && b.stoneSha256 && !stoneHashSet.has(b.stoneSha256)) {
      issues.push({
        level: 'warn',
        code: 'DANGLING_BINDING',
        message: `卡片 ${b.cardId} 的某条聊天绑定指向缺失的石碑指纹，建议重新认碑或解绑。`,
      });
    }
  }

  // 检查是否与《金河县的精神小妹们》旧控制台并存
  if (legacy.detected && !settings.legacyAdoptedAt) {
    issues.push({
      level: 'info',
      code: 'LEGACY_COUNTY_DETECTED',
      message: `检测到本机《金河县的精神小妹们》旧版配置（${legacy.keys.length} 项），当前 OS 已启用兼容共存模式，可按需迁移。`,
    });
  }

  // 检查本机存储环境
  if (typeof globalThis.indexedDB === 'undefined') {
    issues.push({
      level: 'info',
      code: 'MEMORY_DRIVER_ACTIVE',
      message: '当前运行在无 IndexedDB 环境（如离线测试），数据仅保存在内存。',
    });
  }

  // 绝不输出任何明文 apiKey，仅报告布尔配置态
  const keyPresence = assistants?.vault
    ? assistants.vault.getPresenceMap(settings.scribeAssistants?.sharePrimaryKey)
    : { primary: false, inkSearch: false, diaryClerk: false, chiefEditor: false, reranker: false };
  const mediaKeyPresence = mediaVault
    ? mediaVault.getPresenceSummary()
    : { channels: {}, routerPresetKeyCount: 0 };

  const authorizedCapabilities = Array.isArray(capabilities) ? [...capabilities] : [];
  const effectiveBehavior = resolveEffectiveBehavior(settings, {
    cardId: activeCard?.cardId || null,
    chatKey: activeCard?.chatKey || null,
    branchKey: activeCard?.branchKey || DEFAULT_BRANCH_KEY,
    capabilities: authorizedCapabilities,
    hostMode: Boolean(hostMode),
  });

  const telExtraReq = Number(lastTelemetry?.extraModelRequests || 0);
  const telTotalChars = Number(lastTelemetry?.totalChars ?? (lastTelemetry?.promptText || '').length);
  const telHistoryChars = Number(lastTelemetry?.historyChars || 0);
  const dailyZeroExtraModelPass =
    effectiveBehavior.memoryMode === 'cross_era_only' || effectiveBehavior.memoryMode === 'off'
      ? telExtraReq === 0
      : true;
  const disabledModuleZeroTokenPass =
    effectiveBehavior.memoryMode === 'off' ? telTotalChars === 0 : true;
  const historyWithinLimit = telHistoryChars <= 240;
  const originalCardUIPreserved = effectiveBehavior.preserveOriginalCardUI !== false;
  const hasClosedDrawerMetric = typeof runtimeMetrics?.closedDrawerRenderCount === 'number';
  const closedDrawerZeroDynamicRender = hasClosedDrawerMetric
    ? runtimeMetrics.closedDrawerRenderCount === 0
    : null;
  const hasExternalBlockingMetric = typeof runtimeMetrics?.externalMemoryBlockingCount === 'number';
  const externalMemoryNonBlocking = hasExternalBlockingMetric
    ? runtimeMetrics.externalMemoryBlockingCount === 0
    : null;

  const staticGuardsPassed =
    dailyZeroExtraModelPass &&
    disabledModuleZeroTokenPass &&
    historyWithinLimit &&
    originalCardUIPreserved;
  const unmeasuredCount = (hasClosedDrawerMetric ? 0 : 1) + (hasExternalBlockingMetric ? 0 : 1);
  const allGuardsPassed =
    staticGuardsPassed &&
    closedDrawerZeroDynamicRender === true &&
    externalMemoryNonBlocking === true;
  const overallStatus = allGuardsPassed
    ? '全部达标'
    : staticGuardsPassed && unmeasuredCount > 0
      ? `部分未检测（${unmeasuredCount} 项待实机采样）`
      : '存在关注项';

  const performanceGuards = {
    dailyExtraModelRequests: telExtraReq,
    dailyZeroExtraModelPass,
    disabledModuleZeroTokenPass,
    closedDrawerZeroDynamicRender,
    externalMemoryNonBlocking,
    measurementStatus: {
      closedDrawerZeroDynamicRender: hasClosedDrawerMetric ? 'measured' : '未检测',
      externalMemoryNonBlocking: hasExternalBlockingMetric ? 'measured' : '未检测',
    },
    unmeasuredCount,
    overallStatus,
    originalCardUIPreserved,
    historyCharBudget: {
      used: telHistoryChars,
      limit: 240,
      withinLimit: historyWithinLimit,
    },
    allGuardsPassed,
  };

  return {
    ok: issues.every((i) => i.level !== 'error'),
    checkedAt: new Date().toISOString(),
    osVersion: '2.0.1',
    protocolVersion: 1,
    host: {
      inSillyTavern: Boolean(hostInfo.inSillyTavern),
      targetStVersion: '1.19.1',
      hasSetExtensionPrompt: Boolean(hostInfo.hasSetExtensionPrompt),
      hasEventSource: Boolean(hostInfo.hasEventSource),
      hasGenerateInterceptor: typeof globalThis.jinheUniverseGenerateInterceptor === 'function',
      currentCardId: activeCard?.cardId || null,
      detectSource: activeCard?.source || 'unknown',
    },
    session: {
      cardId: activeCard?.cardId || null,
      chatKey: activeCard?.chatKey || null,
      branchKey: activeCard?.branchKey || DEFAULT_BRANCH_KEY,
      isForkedBranch: Boolean(activeCard?.isForkedBranch),
      parentBranchKey: activeCard?.lineage?.parentBranchKey || null,
      campusStage: activeCard?.cardId === 'jinhe.modern.campus' ? (activeCard?.campusStage ?? 0) : null,
      campusStageLabel:
        activeCard?.cardId === 'jinhe.modern.campus' ? (activeCard?.campusStageLabel || '彻底隐身') : null,
    },
    authorizedCapabilities,
    behavior: effectiveBehavior,
    externalExtensions: {
      status: 'unknown',
      note: '未知（金河不扫描其他第三方扩展或读取外部插件私有库，外部记忆与原卡控制台/手机/状态栏默认独立保留）',
    },
    counts: {
      stones: stones.length,
      timelines: new Set(heads.map((h) => h.timelineId)).size,
      bindings: bindings.length,
      guestStones: (settings.guestStoneHashes || []).length,
      capsules: (settings.capsules || []).length,
      chronicles: chronicles.length,
      activeChronicles: chronicles.filter((c) => !c.voided).length,
      vectors: vectors.length,
      packs: packs.length,
      timelineNodes: Object.keys(settings.timelineNodes || {}).length,
      universes: Object.keys(settings.universes || {}).length,
    },
    performanceGuards,
    scribeAssistants: {
      retrievalTimeoutMs: settings.scribeAssistants?.retrievalTimeoutMs ?? 1200,
      keyPresence,
      enabledSlots: Object.entries(settings.scribeAssistants?.slots || {})
        .filter(([, cfg]) => cfg?.enabled)
        .map(([k]) => k),
    },
    mediaHub: {
      enabled: Boolean(settings.mediaHub?.enabled),
      sceneMode: settings.mediaHub?.sceneSwitch?.current || 'daily',
      presetCount: (settings.aiRouter?.presets || settings.mediaHub?.aiRouter?.presets || []).length,
      styleCount: (settings.mediaHub?.styles || []).length,
      keyPresence: mediaKeyPresence,
    },
    legacy,
    lastTelemetry: lastTelemetry
      ? {
          reason: lastTelemetry.reason,
          promptText: redactSensitiveText(lastTelemetry.promptText || '', 600),
          historyChars: lastTelemetry.historyChars,
          totalChars: lastTelemetry.totalChars ?? (lastTelemetry.promptText || '').length,
          estimatedTokens: lastTelemetry.estimatedTokens,
          matchedCount: (lastTelemetry.matchedItems || []).length,
          extraModelRequests: Number(lastTelemetry.extraModelRequests || 0),
          usedEmbedding: Boolean(lastTelemetry.usedEmbedding),
          usedReranker: Boolean(lastTelemetry.usedReranker),
          memoryMode: lastTelemetry.memoryMode || effectiveBehavior.memoryMode,
          capsuleSummary: redactSensitiveText(lastTelemetry.capsuleSummary || '', 120),
        }
      : {
          reason: 'IDLE',
          promptText: '',
          historyChars: 0,
          totalChars: 0,
          estimatedTokens: 0,
          matchedCount: 0,
          extraModelRequests: 0,
          usedEmbedding: false,
          usedReranker: false,
          memoryMode: effectiveBehavior.memoryMode,
          capsuleSummary: '',
        },
    issues,
  };
}
