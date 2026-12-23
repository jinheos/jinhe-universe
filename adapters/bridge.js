/**
 * 金河宇宙 · 统一卡片接入桥（Jinhe Protocol v1 API）
 *
 * 暴露标准接口供古代/现代/废土及未来全部金河卡调用，同时对外声明宿主接管标志 __jinheOS。
 * 响应统一为 { ok, requestId, data, error }，支持基于 requestId 的严格幂等回执。
 */

import { decodeStoneV1, encodeStoneV1, sha256Hex, toCanonicalJson, utf8ToBytes } from '../core/protocol_v1.js';
import {
  cardCapabilities,
  CARD_REGISTRY,
  computeVoyageRoute,
  DEFAULT_RUNTIME_AUTHORITY,
  evaluateInheritancePolicy,
  getCardMeta,
  parseCardDeclaration,
} from '../core/registry.js';
import {
  DEFAULT_BRANCH_KEY,
  exploredScopeKey,
  makeBehaviorSessionScopeKey,
  MEMORY_MODES,
  MEMORY_MODE_INFO,
  normalizeBehaviorConfig,
  resolveEffectiveBehavior,
} from '../core/store.js';
import { buildHistoricalDistortions, resolveStoneForCard } from '../core/transformer.js';
import { buildSceneContext, resolveMemoryBudget } from '../core/context_radar.js';
import {
  createSnapshotGuard,
  diagnoseFloorVariableState,
  hashContentFingerprint,
  verifyEventFreshness,
} from '../core/mvu_guard.js';
import {
  resolveEffectiveDisplayMode,
  resolveEraArtifact,
  V3_CONTRACT_VERSION,
} from '../core/v3_contracts.js';
import { buildWanxiangSnapshot, getCardPreset } from '../core/wanxiang_engine.js';
import {
  buildAfterPartingCorpusPack,
  buildStreetGossipCorpusPack,
  createTingfengEngine,
  resolveGossipCarrier,
  TINGFENG_MODES,
} from '../core/tingfeng_engine.js';
import { createJournalEngine } from '../core/journal_engine.js';
import { beginAiActivity } from '../core/ai_activity.js';
import { buildLiveSourceIndex, buildMessageSourceRef, resolveSourceValidity } from '../core/source_validity.js';
import {
  buildDossierPrompt,
  buildLocalRichDossier,
  extractDossierDiff,
  mergeDossierDiff,
} from '../core/dossier_engine.js';
import {
  buildLocalPrivateVisitTurns,
  buildPrivateVisitPrompt,
  buildPrivateVisitSessionKey,
  filterPrivateVisitReply,
  parsePrivateVisitTurns,
  readPrivateVisitHistory,
} from '../core/private_visit_engine.js';
import {
  buildActionIdeasPrompt,
  buildLocalActionIdeas,
  extractEventCommitmentCandidate,
  parseActionIdeas,
} from '../core/memo_goals_engine.js';
import { buildScopeKey, createUnifiedEventBus } from '../core/event_bus.js';
import { createBackupDoctorService } from './services/backup_doctor_service.js';
import { createSessionMemory } from '../core/session_memory.js';
import {jobHistory,scheduledModels} from './services/scheduled_models.js';
import { captureChatScope } from '../core/chat_scope.js';
import {
  applySupplementToVault,
  buildActorVaultContext,
  buildCompactMvuSnapshot,
  buildVaultPromptInjection,
  buildVaultSupplementPrompt,
  compactOldVaultEvents,
  computeFloorFingerprint,
  deleteVaultRow,
  extractLocalVaultSupplement,
  extractMvuDiffToVault,
  extractVaultStoneHighlights,
  filterVaultByLiveMessages,
  normalizeVault,
  parseVaultSupplementJson,
  undoLastVaultBatch,
  upsertVaultRow,
} from '../core/memory_vault.js';

const _vaultLocks = new Map();
async function withVaultLock(lockKey, fn) {
  const prev = _vaultLocks.get(lockKey) || Promise.resolve();
  let release;
  const next = new Promise((r) => { release = r; });
  const chain = prev.catch(() => {}).then(() => next);
  _vaultLocks.set(lockKey, chain);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (_vaultLocks.get(lockKey) === chain) _vaultLocks.delete(lockKey);
  }
}
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from '../core/luanhong_gate.js';
import { AI_ROUTER_FEATURES, buildScribeConfigWithRoute, normalizeAiRouterConfig, resolveFeatureAiRoute } from '../core/ai_router.js';
import {
  ANNALS_MAX_TOKEN_PRESETS,
  buildDeterministicEraCanon,
  appendRelicDetail,
  relicDetail,
  computeSealSha256,
  DIRECTION_PRESETS,
  FORBIDDEN_SEAL_CARDS,
  normalizeAnnalsPromptConfig,
  normalizeChronicleSeal,
  normalizeCustomDirection,
  normalizeEraEvolutionCanon,
} from '../core/annals_schema.js';
import { buildAnnalsLineageGraph } from '../core/annals_lineage_graph.js';
import {
  buildEraEvolutionPrompt,
  buildSealCompilationPrompt,
  collectSealCandidates,
  DEFAULT_ERA_EVOLUTION_USER_TEMPLATE,
  DEFAULT_SEAL_COMPILATION_USER_TEMPLATE,
  getDefaultEraEvolutionSystemPrompt,
  getDefaultSealCompilationSystemPrompt,
  parseAndValidateCanonResponse,
  parseAndValidateSealResponse,
} from '../core/era_evolution_engine.js';
import { compileCanonToWorldbook } from '../core/worldbook_compiler.js';
import {
  buildWorldbookExportPayload,
  inspectChatWorldbookSlot,
  syncWorldbookToHost,
  unbindWorldbookFromHost,
} from './services/worldbook_sync.js';
import {
  classifyScribeDegradeReason,
  listHostPromptPresets,
  normalizeMemoryPromptsConfig,
  readHostPromptPreset,
} from '../core/memory_prompts.js';
import { exportPresetBundle, parsePresetBundle } from '../core/preset_bundle.js';
import {
  applyFeaturePromptPreset,
  BUDGET_FEATURE_SPECS,
  defaultPromptBudgetCenterConfig,
  deletePromptPreset,
  normalizePromptBudgetCenterConfig,
  PROMPT_FEATURE_SPECS,
  resolveFeatureMaxTokens,
  setActivePromptPreset,
  upsertPromptPreset,
} from '../core/prompt_budget_center.js';
import {
  createModelJobScheduler,
  createScribeAssistants,
  MODEL_JOB_STATUSES,
  normalizeScribeConfig,
} from '../core/scribe_assistants.js';
import {createCrossCard} from './services/cross_card.js';
import { createChronicleEngine, dedupeMemoryInjections } from '../core/chronicle.js';
import {
  buildAtlasOverlayState,
  computeFullVoyageRoute,
  loadAtlasData,
  mergeCardOverlayPlaces,
  searchAtlasNodes,
  suggestAdvisoryRoute,
} from '../core/atlas_engine.js';
import { computeProposalFingerprint, parseJinheBubbleCards, stripJinheMetaBlocks } from '../core/bubble_renderer.js';
import {
  adoptLegacyCountyConfig,
  ASPECT_RATIOS,
  buildStudioPrompt,
  canDeleteMediaAsset,
  createDerivedThumbnailSpec,
  DEFAULT_CARD_STYLES,
  executeImageGeneration,
  extractCardSubjects,
  importMediaAsset,
  MEDIA_CHANNELS,
  MediaSecretVault,
  normalizeMediaHubConfig,
  MAX_GALLERY_DATA_URL_CHARS,
  MAX_GALLERY_INLINE_DATA_URL_CHARS,
  normalizePortraitGalleryItem,
  resolveActorMediaAsset,
  resolveFiveLevelStylePrompt,
  validateMediaBinary,
  verifyMediaBundleRestore,
} from '../core/media_hub.js';
import { createMediaPackRegistry } from '../core/media_pack_loader.js';
import {
  ACHIEVEMENT_CATEGORIES,
  buildChronicleScrollHtml,
  buildChronicleScrollSvg,
  evaluateCrossEraAchievements,
} from '../core/chronicle_scroll.js';
import { rollCompositeEvent, runDualSpeedSandbox, SANDBOX_SAMPLE_RULES } from '../core/sandbox_sim.js';
import {
  commitLedgerAction,
  createLedger,
  formatMinorAmount,
  lookupLedgerReceipt,
  parseMajorAmountToMinor,
  reverseLedgerAction,
  rollbackLedgerToRevision,
} from '../core/ledger_engine.js';
import {
  buildOnionBondSlice,
  detectShurabaSparks,
  normalizeBondRecord,
  normalizeDirectedRelation,
  queryDirectedRelations,
} from '../core/bond_network.js';
import { buildRelationGraphData, searchRelationGraph } from '../core/relation_graph.js';
import { buildPawnshopInventory } from '../core/pawnshop.js';
import {
  aggregateEnabledPacks,
  buildCustomPackJson,
  OFFICIAL_DEMO_PACKS,
  validateJinhePack,
} from '../core/pack_workshop.js';
import { createSoundBus } from '../core/sound_fx.js';
import { createWorldLauncher } from '../core/launcher.js';
import {
  buildTimelineTree,
  buildUniverseSummary,
  makeTimelineNodeKey,
  normalizeTimelineNode,
  normalizeUniverse,
} from '../core/multiverse.js';
import {
  addCharacterPortrait,
  applyCharacterOutfit,
  applyPromptPresetToPrompt,
  applyVisualDiffChanges,
  buildCharacterPortraitPrompt,
  withFixedDna,
  buildVisualDiffExtractionMessages,
  BUILT_IN_OUTFIT_TEMPLATES,
  BUILT_IN_PROMPT_PRESETS,
  CHARACTER_STUDIO_KEY_PREFIX,
  CHARACTER_VISUAL_GROUPS,
  createBlankCharacterRecord,
  bindOutfitPreviewImage,
  deleteCharacterOutfit,
  resolveStudioCardScope,
  toggleCharacterOutfitFavorite,
  extractLocalDnaSuggestion,
  extractLocalVisualDiffCandidates,
  listCharacterOutfits,
  mergePromptPresets,
  normalizeActorKey,
  normalizeCharacterRecord,
  normalizeCharacterStudioStore,
  buildStudioRoster,
  normalizePromptPreset,
  parseVisualDiffCandidates,
  PORTRAIT_EMOTIONS,
  PORTRAIT_PRESETS,
  PORTRAIT_THEMES,
  PROTAGONIST_ACTOR_KEY,
  removeCharacterPortrait,
  resolveDisplayedPortrait,
  saveCharacterOutfit,
  setCurrentPortrait,
  toggleRandomPoolPortrait,
} from '../core/character_studio.js';
import { buildCharacterGalleryZip } from '../core/zip_pack.js';

function okResp(requestId, data) {
  return { ok: true, requestId: requestId || null, data, error: null };
}

function errResp(requestId, code, message, retryable = false, extra = {}) {
  return {
    ok: false,
    requestId: requestId || null,
    data: null,
    error: { code, message, retryable, ...extra },
  };
}

export function createJinheUniverseAPI({
  store,
  assistants = null,
  modelJobScheduler = null,
  mediaVault = null,
  launcher = null,
  getSTContext = () => null,
  getSessionContext = () => ({}),
  hostMode = false,
  onCapabilitiesChanged = null,
}) {
  // 只跟踪面板仍持有的草稿，不把聊天标识写入可导出的史志。
  const draftScopes = new WeakMap();
  const rawAssistants = assistants || createScribeAssistants();
  const jobScheduler =
    modelJobScheduler ||
    createModelJobScheduler({
      jobStore: jobHistory(store),
      onActivityStart: ({ label, chatKey, cancel }) =>
        beginAiActivity({ label, phase: 'requesting', chatKey, cancelable: true, cancel }),
    });
  const {assistants:scribeAssistants,generate:generateScheduledImage}=scheduledModels(rawAssistants,executeImageGeneration,jobScheduler,getSessionContext);
  function syncDailyBudgetFromSettings(st) {
    const pbc = normalizePromptBudgetCenterConfig(st?.promptBudgetCenter);
    if (typeof jobScheduler?.setDailyBudget === 'function') {
      jobScheduler.setDailyBudget(pbc.budgets.dailyJobBudget);
    }
    return pbc;
  }

  function resolveScopedMemoryBudgets(st, explicitBudget = null) {
    const pbc = normalizePromptBudgetCenterConfig(st?.promptBudgetCenter);
    const presetId = explicitBudget || st?.scribeAssistants?.memoryBudgetPreset || 'balanced';
    const useCustom = presetId === 'custom' || (pbc.budgets.memoryInjection.mode === 'custom' && !explicitBudget);
    if (useCustom) {
      const m = pbc.budgets.memoryInjection;
      return {
        radarBudget: resolveMemoryBudget({
          id: 'custom',
          label: '自定义预算',
          stoneMaxItems: m.stoneMaxItems,
          stoneMaxChars: m.stoneMaxChars,
          chronicleMaxItems: m.chronicleMaxItems,
          chronicleMaxChars: m.chronicleMaxChars,
          itemMaxChars: m.itemMaxChars,
        }),
        vaultMaxChars: m.vaultBudgetChars,
        budgetPreset: 'custom',
      };
    }
    return {
      radarBudget: resolveMemoryBudget(presetId),
      vaultMaxChars: null,
      budgetPreset: typeof presetId === 'string' ? presetId : 'balanced',
    };
  }

  async function runRoutedCompletion(featureKey, fallbackSlot, messages, baseScribeCfg, opts = {}, routerOverride = null) {
    let routerCfg = routerOverride;
    let sceneMode = 'daily';
    const st = await store.getSettings();
    syncDailyBudgetFromSettings(st);
    if (!routerCfg) {
      routerCfg = st.aiRouter;
      sceneMode = st.mediaHub?.sceneSwitch?.current || 'daily';
    }
    const route = resolveFeatureAiRoute(routerCfg, featureKey, { sceneMode });
    const { slot, scribeCfg } = buildScribeConfigWithRoute(baseScribeCfg, route, fallbackSlot);
    return scribeAssistants.runCompletion(slot, messages, scribeCfg, opts);
  }
  const mediaSecretVault = mediaVault || new MediaSecretVault();
  const mediaPackRegistry = createMediaPackRegistry();
  const autoLoadedMediaPackUrls = new Set();
  const MEDIA_PACK_URLS_KEY = 'jinhe-os-media-pack-urls-v1';
  const BUILTIN_CARD_MEDIA_PACKS = {
    'jinhe.modern.county': [
      'https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/manifest.json',
    ],
  };

  function readSavedMediaPackUrls() {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(MEDIA_PACK_URLS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((u) => String(u || '').trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function saveMediaPackUrl(url) {
    try {
      if (typeof localStorage === 'undefined' || !url) return;
      const list = readSavedMediaPackUrls();
      if (!list.includes(url)) {
        list.push(url);
        localStorage.setItem(MEDIA_PACK_URLS_KEY, JSON.stringify(list.slice(-20)));
      }
    } catch {}
  }
  const chronicleEngine = createChronicleEngine({ store, assistants: scribeAssistants, getSTContext });
  const worldLauncher = launcher || createWorldLauncher();
  let cachedSoundEnabled = false;
  const soundBus = createSoundBus({ isEnabled: () => cachedSoundEnabled });
  // 一次只承认当前聊天的声明，返回给卡的副本不能反向修改这里。
  let registration = null;
  // 经济归卡（authority.economy === 'card'）时的本局授权业务号与卡侧回执表（按 cardId::chatKey::branchKey 严格隔离）
  const cardSettlementSessions = new Map();

  function cardSettlementScopeKey(cid, ckey, bkey) {
    return `${cid || 'none'}::${ckey || 'standalone'}::${bkey || DEFAULT_BRANCH_KEY}`;
  }

  function getCardSettlementMap(cid, ckey, bkey) {
    const sk = cardSettlementScopeKey(cid, ckey, bkey);
    if (!cardSettlementSessions.has(sk)) cardSettlementSessions.set(sk, new Map());
    return cardSettlementSessions.get(sk);
  }

  function resolveCurrentRuntime(ctx = getSessionContext(), settings = null) {
    const isGroup = Boolean(ctx?.isGroup || ctx?.source === 'group_disabled');
    if (!ctx || !ctx.cardId || !ctx.chatKey || isGroup) {
      const disabledReasons = [];
      if (isGroup) disabledReasons.push({ target: 'session', code: 'GROUP_CHAT', reason: '群聊默认关闭专属玩法' });
      else disabledReasons.push({ target: 'session', code: 'NO_SESSION', reason: '当前未处于已识别单人聊天会话' });
      return {
        level: 'L0',
        cardId: ctx?.cardId || null,
        protocolVersion: 1,
        schemaVersion: null,
        declarationSource: 'none',
        capabilities: [],
        authority: { ...DEFAULT_RUNTIME_AUTHORITY },
        storage: {
          location: store?.driver?.constructor?.name === 'IndexedDbDriver' ? 'browser_indexeddb' : 'memory',
          backendConnected: false,
        },
        disabledReasons,
        unknownCapabilities: [],
        unknownFields: [],
        invalidFields: [],
        fields: null,
        currency: null,
        simulation: null,
      };
    }

    const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
    const hasMatchingReg =
      registration &&
      registration.cardId === ctx.cardId &&
      registration.chatKey === ctx.chatKey &&
      (registration.branchKey || DEFAULT_BRANCH_KEY) === branchKey;

    let declarationSource = 'none';
    let parsed;
    if (hasMatchingReg) {
      declarationSource = 'dynamic';
      parsed = registration.parsed;
    } else if (ctx.declaration && typeof ctx.declaration === 'object') {
      declarationSource = 'static';
      parsed = parseCardDeclaration(ctx.declaration, ctx.cardId);
    } else {
      parsed = parseCardDeclaration(null, ctx.cardId);
    }

    const disabledReasons = [...(parsed.disabledReasons || [])];
    let effectiveCaps = parsed.valid ? [...parsed.capabilities] : [];
    const authority = { ...(parsed.authority || DEFAULT_RUNTIME_AUTHORITY) };

    // 若传入 settings，叠加玩家行为开关约束（例如玩家手动关闭气泡或自动记事）
    if (settings && typeof settings === 'object') {
      const effBeh = resolveEffectiveBehavior(settings, {
        cardId: ctx.cardId,
        chatKey: ctx.chatKey,
        branchKey,
        capabilities: effectiveCaps,
        hostMode,
      });
      if (effectiveCaps.includes('bubbles') && effBeh.unifiedBubbles === false) {
        effectiveCaps = effectiveCaps.filter((c) => c !== 'bubbles');
        disabledReasons.push({ target: 'bubbles', code: 'PLAYER_SWITCH_OFF', reason: '玩家已关闭统一气泡卡' });
      }
      if (effectiveCaps.includes('chronicle.auto') && effBeh.autoSummarize === false) {
        effectiveCaps = effectiveCaps.filter((c) => c !== 'chronicle.auto');
        disabledReasons.push({ target: 'chronicle.auto', code: 'PLAYER_SWITCH_OFF', reason: '玩家已关闭自动修史/太史令开关' });
      }
    }

    // 剧情封印状态透明说明（大学 0 阶段当铺封印，不授予提前解锁权限）
    if (
      ctx.cardId === 'jinhe.modern.campus' &&
      (ctx.campusStage ?? 0) < 2 &&
      ctx.luanhongUnlocked !== true &&
      effectiveCaps.includes('pawnshop')
    ) {
      disabledReasons.push({ target: 'pawnshop', code: 'STORY_SEALED', reason: '金河大学当前剧情阶段尚未解封当铺暗线' });
    }

    return {
      level: parsed.valid ? parsed.level : 'L1',
      cardId: ctx.cardId,
      protocolVersion: parsed.protocolVersion || 1,
      schemaVersion: parsed.schemaVersion || null,
      declarationSource,
      capabilities: effectiveCaps,
      authority,
      storage: {
        location: store?.driver?.constructor?.name === 'IndexedDbDriver' ? 'browser_indexeddb' : 'memory',
        backendConnected: false,
      },
      disabledReasons,
      unknownCapabilities: [...(parsed.unknownCapabilities || [])],
      unknownFields: [...(parsed.unknownFields || [])],
      invalidFields: [...(parsed.invalidFields || [])],
      fields: parsed.fields ? JSON.parse(JSON.stringify(parsed.fields)) : null,
      currency: parsed.currency ? { ...parsed.currency } : null,
      simulation: parsed.simulation ? { ...parsed.simulation } : null,
    };
  }

  function currentCapabilities() {
    const ctx = getSessionContext();
    if (!ctx.cardId || !ctx.chatKey || ctx.isGroup || ctx.source === 'group_disabled') return [];
    return [...resolveCurrentRuntime(ctx).capabilities];
  }
  let sessionEpoch = 1;
  let lastTelemetry = null;
  let lastFoldStats = null;

  async function withIdempotency(requestId, action, payload, executor) {
    if (!requestId) return executor();
    const fpBytes = utf8ToBytes(toCanonicalJson({ action, payload: payload ?? null }));
    const fp = await sha256Hex(fpBytes);
    const check = await store.checkReceipt(requestId, fp);
    if (check.hit) {
      if (check.conflict) {
        return errResp(requestId, 'CONFLICT', check.error.message, false);
      }
      return check.response;
    }
    const resp = await executor();
    if (resp && resp.ok) {
      await store.saveReceipt(requestId, fp, resp);
    }
    return resp;
  }

  function invalidateSessionEpoch() {
    sessionEpoch += 1;
    return sessionEpoch;
  }

  function resolveScopedChatKey(explicitKey, ctx) {
    if (explicitKey !== null && explicitKey !== undefined && explicitKey !== '') {
      if (ctx?.rawChatId && String(explicitKey) === String(ctx.rawChatId) && ctx.chatKey) {
        return ctx.chatKey;
      }
      return String(explicitKey);
    }
    return ctx?.chatKey || null;
  }

  const snapshotGuard = createSnapshotGuard({
    storageObj: typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null,
  });

  async function callTingfengSubModel({ promptText, carrierId, maxChars = 140 } = {}) {
    const ctx = getSessionContext();
    const scopeGuard = captureChatScope(ctx);
    const settings = await store.getSettings();
    if (!scopeGuard.isCurrent(getSessionContext())) return '';
    const scribeCfg = settings.scribeAssistants;
    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const act = beginAiActivity({
      label: carrierId === 'after_parting' ? '人散之后 · 侧记' : '听风 · 市井风声',
      phase: 'requesting',
      chatKey: ctx.chatKey || '',
      cancelable: Boolean(abortCtrl),
      cancel: abortCtrl ? () => abortCtrl.abort() : null,
    });
    try {
      const appliedTf = applyFeaturePromptPreset(
        'tingfeng',
        {
          system: `你是金河宇宙的世间回响采风笔手。严格只基于给定公开事实，写一段不超过 ${maxChars} 字的沉浸式简短回响，绝不编造未提及的隐私或设定，不输出标题与解释。`,
          user: String(promptText || ''),
        },
        settings.promptBudgetCenter,
      );
      const messages = [
        { role: 'system', content: appliedTf.system },
        { role: 'user', content: appliedTf.user },
      ];
      const tfMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'tingfeng');
      let subRes = await runRoutedCompletion('tingfeng', 'diaryClerk', messages, scribeCfg, {
        timeoutMs: 12000,
        maxTokens: tfMaxTokens,
        temperature: 0.72,
        signal: abortCtrl?.signal || null,
      });
      if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
        subRes = await scribeAssistants.runCompletion('chiefEditor', messages, scribeCfg, {
          timeoutMs: 12000,
          maxTokens: tfMaxTokens,
          temperature: 0.72,
          signal: abortCtrl?.signal || null,
        });
      }
      if (!scopeGuard.isCurrent(getSessionContext())) return '';
      if (subRes?.ok && subRes.text) return String(subRes.text).trim();
      return '';
    } finally {
      act.end();
    }
  }

  function buildLiveTingfengSession(explicit = null) {
    const ctx = getSessionContext();
    const stCtx = getSTContext();
    const isGroup = Boolean(ctx?.isGroup || stCtx?.groupId || ctx?.mode === 'disabled');
    if (explicit && typeof explicit === 'object') {
      if (explicit.blocked || explicit.isGroup || isGroup) {
        return { ...explicit, blocked: true, isGroup: true, maxFloorIndex: -1 };
      }
      if (explicit.cardId !== undefined || explicit.chatKey !== undefined) {
        return {
          ...explicit,
          chatKey: explicit.chatKey !== undefined ? (resolveScopedChatKey(explicit.chatKey, ctx) || explicit.chatKey) : explicit.chatKey,
        };
      }
    }
    if (isGroup || (!ctx?.cardId && !ctx?.chatKey)) {
      return {
        blocked: true,
        isGroup,
        cardId: null,
        chatKey: null,
        branchKey: DEFAULT_BRANCH_KEY,
        maxFloorIndex: -1,
        floorSwipeMap: {},
      };
    }
    const hasMsgs = Array.isArray(ctx.messages) || Array.isArray(stCtx?.chat);
    const msgs = Array.isArray(ctx.messages)
      ? ctx.messages
      : Array.isArray(stCtx?.chat)
        ? stCtx.chat
        : [];
    const sourceIndex = hasMsgs ? buildLiveSourceIndex(msgs) : null;
    return {
      blocked: false,
      isGroup: false,
      mode: ctx.mode || null,
      cardId: ctx.cardId || null,
      chatKey: ctx.chatKey || null,
      branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
      maxFloorIndex: hasMsgs ? msgs.length - 1 : undefined,
      floorSwipeMap: sourceIndex ? sourceIndex.floorSwipeMap : {},
      floorHashMap: sourceIndex ? sourceIndex.floorHashMap : {},
      sourceIndex,
      messages: hasMsgs ? msgs : null,
      ...(explicit && typeof explicit === 'object' ? explicit : {}),
    };
  }

  const tingfengEngine = createTingfengEngine({
    callSubModel: callTingfengSubModel,
  });
  const journalEngine = createJournalEngine({
    initialEntries: typeof store?.getJournalEntriesSync === 'function' ? store.getJournalEntriesSync() : null,
    storageObj: typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null,
    onPersist: (snapshot) => {
      if (typeof store?.saveJournalEntries === 'function') {
        store.saveJournalEntries(snapshot).catch(() => {});
      }
    },
  });
  const journalHydratePromise =
    typeof store?.loadJournalEntries === 'function'
      ? store
          .loadJournalEntries()
          .then((saved) => {
            if (Array.isArray(saved) && saved.length > 0) {
              journalEngine.hydrate(saved);
            }
          })
          .catch(() => {})
      : Promise.resolve();

  const sessionMemory = createSessionMemory({ store, getSessionContext, getSTContext });
  const eventBus = createUnifiedEventBus({ store });
  const crossCard = createCrossCard({
    store,
    eventBus,
    tingfengEngine,
    context: getSessionContext,
    refresh: () => {
      sessionEpoch++;
      lastTelemetry = null;
      onCapabilitiesChanged?.();
    },
  });

  // 消费者 1：听风引擎（仅消费已核实的公开事件，例如 social.confession）
  eventBus.registerConsumer({
    id: 'tingfeng',
    async consume(event) {
      if (event.status !== 'confirmed' || event.visibility !== 'public') {
        return { applied: false, skippedReason: 'NOT_PUBLIC_CONFIRMED' };
      }
      const ctx = getSessionContext();
      const factText = String(event.rawText || event.summary || '').trim();
      if (!factText) return { applied: false, skippedReason: 'EMPTY_FACT' };
      const res = await tingfengEngine.generateStreetGossip({
        cardId: event.scope.cardId,
        era: ctx.meta?.era || (event.scope.cardId?.includes('modern') ? 'modern' : 'ancient'),
        chatKey: event.scope.chatKey,
        branchKey: event.scope.branchKey,
        floorIndex: event.source?.floorIndex ?? 0,
        swipeId: event.source?.swipeId ?? 0,
        sourceContentHash: event.source?.contentHash || null,
        sourceMessageId: event.source?.messageKey || null,
        eventId: event.eventId,
        eventTag: event.kind === 'social.confession' ? 'confession' : '',
        scope: 'public',
        publicFacts: [factText],
        userInitiated: true,
        campusStage: ctx.campusStage ?? 0,
        luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
      });
      if (res?.ok && !res.skipped && res.echo) {
        return { applied: true, targetId: res.echo.id, output: res.echo };
      }
      if (res?.existingEcho) {
        return { applied: true, targetId: res.existingEcho.id, output: res.existingEcho };
      }
      return { applied: false, skippedReason: res?.reason || 'TINGFENG_SKIPPED' };
    },
    async invalidate(event, receipt) {
      tingfengEngine.invalidateEcho({
        echoId: receipt?.targetId || null,
        eventId: event?.eventId || null,
        cardId: event?.scope?.cardId || null,
        chatKey: event?.scope?.chatKey || null,
        branchKey: event?.scope?.branchKey || null,
      });
    },
  });

  // 消费者 2：约定锦囊（仅当事件含明确约定/见面依据时产生约定候选，无依据不强造提醒）
  eventBus.registerConsumer({
    id: 'memo_goals',
    async consume(event) {
      const candidate = extractEventCommitmentCandidate(event);
      if (!candidate) {
        return { applied: false, skippedReason: 'NO_COMMITMENT_EVIDENCE' };
      }
      const item = {
        id: `memo_evt_${event.eventId}_r${event.revision}`,
        actorName: candidate.actorName,
        text: candidate.text,
        dueDate: candidate.dueDate,
        createdDate: event.time?.slot || '',
        sourceEventId: event.eventId,
        sourceEventRevision: event.revision,
        sourceFloorIndex: candidate.sourceFloorIndex,
        sourceSwipeId: candidate.sourceSwipeId,
        sourceContentHash: candidate.sourceContentHash,
        sourceMessageId: candidate.sourceMessageId,
        done: false,
        createdAt: Date.now(),
      };
      await store.addCommitment({
        cardId: event.scope.cardId,
        chatKey: event.scope.chatKey,
        branchKey: event.scope.branchKey,
        item,
      });
      return { applied: true, targetId: item.id, output: item };
    },
    async invalidate(event, receipt) {
      if (!receipt?.targetId) return;
      await store.deleteCommitment({
        cardId: event?.scope?.cardId || 'generic',
        chatKey: event?.scope?.chatKey || 'default',
        branchKey: event?.scope?.branchKey || DEFAULT_BRANCH_KEY,
        id: receipt.targetId,
      });
    },
  });

  const backupDoctorService = createBackupDoctorService({
    store,
    scribeAssistants,
    mediaSecretVault,
    getSessionContext,
    getLastTelemetry: () => lastTelemetry,
    getCurrentCapabilities: () => currentCapabilities(),
    getApiMeta: () => ({ version: api.version, protocolVersion: api.protocolVersion }),
    onStoreRestored: async () => {
      if (typeof store?.loadJournalEntries === 'function') {
        const saved = await store.loadJournalEntries().catch(() => null);
        journalEngine.replaceAll(Array.isArray(saved) ? saved : []);
      }
      registration = null;
      await api.hydrateRuntimePrefs().catch(() => {});
      sessionEpoch++;
      lastTelemetry = null;
      onCapabilitiesChanged?.();
    },
    hostMode,
    okResp,
    errResp,
  });

  const api = {
    sessionMemory,
    version: '5.0.1',
    protocolVersion: 1,
    isJinheOS: true,

    invalidateSessionEpoch,
    getSessionEpoch: () => sessionEpoch,
    currentCapabilities,
    clearCardRegistration() { registration = null; },
    getLastTelemetry: () => lastTelemetry,
    clearLastTelemetry: () => {
      lastTelemetry = null;
    },
    getLastFoldStats: () => lastFoldStats,
    setLastFoldStats: (stats) => {
      lastFoldStats = stats || null;
    },

    async hydrateRuntimePrefs() {
      const settings = await store.getSettings();
      cachedSoundEnabled = Boolean(settings.soundEnabled);
      syncDailyBudgetFromSettings(settings);
      if (typeof store?.loadJournalEntries === 'function') {
        const saved = await store.loadJournalEntries().catch(() => null);
        journalEngine.replaceAll(Array.isArray(saved) ? saved : []);
      }
      return okResp(null, {
        soundEnabled: cachedSoundEnabled,
        luanhongUnlocked: Boolean(settings.luanhongGlobalUnlocked),
      });
    },

    async setLuanhongUnlocked(unlocked, { requestId = null } = {}) {
      const flag = Boolean(unlocked);
      if (hostMode && flag) {
        const ctx = getSessionContext();
        const stage = Number(ctx.campusStage) || 0;
        const canUnlock = ctx.cardId === 'jinhe.modern.campus' && stage > 0 && (stage >= 2 || Boolean(ctx.luanhongUnlocked));
        if (!canUnlock) {
          return errResp(requestId, 'FORBIDDEN_UNLOCK', '仅在金河大学推进至解封阶段后才允许开启跨世解封态');
        }
      }
      await store.updateSettings((s) => {
        s.luanhongGlobalUnlocked = flag;
        return s;
      });
      return okResp(requestId, { luanhongUnlocked: flag });
    },

    behavior: {
      modes: MEMORY_MODES,
      modeInfo: MEMORY_MODE_INFO,

      async get({ cardId = null, chatKey = null, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const config = normalizeBehaviorConfig(settings.behavior);
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        return okResp(requestId, { config, effective });
      },

      async configure(
        { scope = 'global', cardId = null, chatKey = null, branchKey = null, patch = {} } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;

        if (scope === 'card' && !cid) {
          return errResp(requestId, 'BAD_CODE', '按卡覆盖需要有效的 cardId');
        }
        if (scope === 'session' && (!cid || !ckey)) {
          return errResp(requestId, 'BAD_CODE', '按存档覆盖需要有效的 cardId 与 chatKey');
        }

        const updated = await store.updateSettings((s) => {
          const cur = normalizeBehaviorConfig(s.behavior);
          cur.configured = true;

          const applyPatchToTarget = (target) => {
            if (typeof patch.memoryMode === 'string' && MEMORY_MODES.includes(patch.memoryMode)) {
              target.memoryMode = patch.memoryMode;
            }
            if (patch.switches && typeof patch.switches === 'object') {
              target.switches = { ...(target.switches || {}) };
              for (const k of ['autoSummarize', 'autoFold', 'autoRecallChronicles', 'unifiedBubbles']) {
                if (patch.switches[k] === true || patch.switches[k] === false || patch.switches[k] === null) {
                  target.switches[k] = patch.switches[k];
                }
              }
            }
            if (typeof patch.preserveOriginalCardUI === 'boolean') {
              target.preserveOriginalCardUI = patch.preserveOriginalCardUI;
            }
          };

          if (scope === 'card') {
            const prev = { ...(cur.cardOverrides[cid] || {}) };
            applyPatchToTarget(prev);
            cur.cardOverrides[cid] = prev;
          } else if (scope === 'session') {
            const sk = makeBehaviorSessionScopeKey(cid, ckey, bkey);
            const prev = { ...(cur.sessionOverrides[sk] || {}) };
            applyPatchToTarget(prev);
            cur.sessionOverrides[sk] = prev;
          } else {
            applyPatchToTarget(cur);
          }

          s.behavior = normalizeBehaviorConfig(cur);
          return s;
        });

        onCapabilitiesChanged?.();
        const effective = resolveEffectiveBehavior(updated, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        // 全局或当前会话切入 off 时，主动卸载已绑定的原生世界书防残留注入
        if (!effective.allowCrossEraHistory && cid && ckey) {
          const prevWb = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (prevWb && (prevWb.mode === 'standalone_a' || prevWb.mode === 'append_b1')) {
            const unbindRes = await unbindWorldbookFromHost({ stContext: getSTContext(), bindingRecord: prevWb });
            if (unbindRes?.ok) {
              await store.saveWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey }, {
                ...prevWb,
                mode: 'off',
                bookName: null,
                frequency: 'off',
                updatedAt: Date.now(),
              });
            }
          }
        }
        return okResp(requestId, { config: updated.behavior, effective });
      },

      async clearOverride(
        { scope = 'session', cardId = null, chatKey = null, branchKey = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const updated = await store.updateSettings((s) => {
          const cur = normalizeBehaviorConfig(s.behavior);
          if (scope === 'card' && cid) {
            delete cur.cardOverrides[cid];
          } else if (scope === 'session' && cid && ckey) {
            delete cur.sessionOverrides[makeBehaviorSessionScopeKey(cid, ckey, bkey)];
          }
          s.behavior = normalizeBehaviorConfig(cur);
          return s;
        });
        onCapabilitiesChanged?.();
        const effective = resolveEffectiveBehavior(updated, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        // 全局或当前会话切入 off 时，主动卸载已绑定的原生世界书防残留注入
        if (!effective.allowCrossEraHistory && cid && ckey) {
          const prevWb = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (prevWb && (prevWb.mode === 'standalone_a' || prevWb.mode === 'append_b1')) {
            const unbindRes = await unbindWorldbookFromHost({ stContext: getSTContext(), bindingRecord: prevWb });
            if (unbindRes?.ok) {
              await store.saveWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey }, {
                ...prevWb,
                mode: 'off',
                bookName: null,
                frequency: 'off',
                updatedAt: Date.now(),
              });
            }
          }
        }
        return okResp(requestId, { config: updated.behavior, effective });
      },
    },

    /**
     * 注册当前会话角色卡，返回带会话纪元句柄
     */
    registerCard(config = {}, { requestId = null } = {}) {
      const cardId = config?.cardId;
      const meta = getCardMeta(cardId);
      if (!cardId || !meta) {
        return errResp(requestId, 'UNKNOWN_CARD', `未登记的金河卡编号：${cardId || '(空)'}`);
      }
      if (config.protocolVersion !== undefined && config.protocolVersion !== 1) {
        return errResp(requestId, 'UNSUPPORTED', `不支持的协议版本：${config.protocolVersion}`);
      }
      const ctx = getSessionContext();
      if (hostMode && (ctx.cardId !== cardId || !ctx.chatKey || ctx.isGroup || ctx.source === 'group_disabled')) {
        return errResp(requestId, 'WRONG_SESSION', '请在对应角色卡的单人聊天中注册');
      }
      if (config.universe !== undefined && config.universe !== 'jinhe') {
        return errResp(requestId, 'UNSUPPORTED', '不支持的系列声明');
      }
      const parsed = parseCardDeclaration(config, cardId);
      const handle = {
        token: `jh_sess_${sessionEpoch}_${Math.random().toString(36).slice(2, 10)}`,
        epoch: sessionEpoch,
        cardId,
        era: meta.era,
        axis: meta.axis,
        level: parsed.level,
        schemaVersion: parsed.schemaVersion,
        capabilities: [...parsed.capabilities],
        authority: { ...parsed.authority },
        registeredAt: Date.now(),
      };
      if (ctx.cardId === cardId && ctx.chatKey && !ctx.isGroup && ctx.source !== 'group_disabled') {
        registration = {
          cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          epoch: sessionEpoch,
          parsed,
          names: [...parsed.capabilities],
        };
        onCapabilitiesChanged?.();
        const declaredPacks = Array.isArray(config?.mediaPacks) ? config.mediaPacks : [];
        for (const packUrl of declaredPacks) {
          const u = String(packUrl || '').trim();
          if (!u || autoLoadedMediaPackUrls.has(u)) continue;
          autoLoadedMediaPackUrls.add(u);
          api.media.registerPack(u).catch(() => {
            autoLoadedMediaPackUrls.delete(u);
          });
        }
      }
      return okResp(requestId, { handle, meta });
    },

    crossCard,
    runtime: {
      async describe({ requestId = null } = {}) {
        const ctx = getSessionContext();
        const settings = await store.getSettings().catch(() => null);
        return okResp(requestId, resolveCurrentRuntime(ctx, settings));
      },
    },

    events: {
      async submit(input = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await eventBus.submitEvent(input, {
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          isGroupChat: Boolean(ctx.isGroupChat || ctx.isGroup || ctx.source === 'group_disabled'),
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res.data);
      },

      async list(filter = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await eventBus.listEvents(filter, {
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, res.data);
      },

      async invalidate(selector = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await eventBus.invalidateBySource(selector, {
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, res.data);
      },

      async receipts(filter = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await eventBus.listReceipts(filter, {
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, res.data);
      },

      async syncPending(consumerId = null, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await eventBus.syncPendingEvents(consumerId, {
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, res.data);
      },

      setConsumerConnected(consumerId, connected) {
        return eventBus.setConsumerConnected(consumerId, connected);
      },

      listConsumers() {
        return eventBus.listConsumers();
      },

      subscribe(listener, { scopeKey = null } = {}) {
        const ctx = getSessionContext();
        const key = scopeKey || buildScopeKey({
          userSpace: store.userSpace,
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return eventBus.subscribe(listener, { scopeKey: key });
      },

      clearSubscriptions(scopeKey = null) {
        return eventBus.clearScopeSubscriptions(scopeKey);
      },

      getSubscriberCount(scopeKey = null) {
        return eventBus.getSubscriberCount(scopeKey);
      },
    },

    heritage: {
      /**
       * 预览刻碑草稿（只校验、算指纹与失真预览，绝不写入）
       */
      async preview(stoneDraft, { requestId = null } = {}) {
        const encoded = await encodeStoneV1(stoneDraft);
        if (!encoded.ok) {
          return errResp(requestId, encoded.error.code, encoded.error.message, false, {
            errors: encoded.error.errors,
          });
        }
        return okResp(requestId, {
          ...encoded.data,
          distortions: buildHistoricalDistortions(encoded.data.stone),
        });
      },

      /**
       * 正式刻碑（幂等写库，仅存入本机收藏，绝不自动改绑其他旧聊天）
       */
      async publish(stoneObj, { expectedParent = undefined, requestId = null } = {}) {
        const epochAtStart = sessionEpoch;
        const startCtx = hostMode ? getSessionContext() : null;
        return withIdempotency(requestId, 'heritage.publish', { stoneObj, expectedParent }, async () => {
          // 内核级隐私红线拦截：凡 canPublish === false 的卡片严禁导出公开石碑；《康乃馨俱乐部》允许发布公开街区石碑但强制剥离私密/会员字段
          const srcCardId = stoneObj?.source?.cardId || (hostMode ? startCtx?.cardId : null);
          const srcMeta = getCardMeta(srcCardId);
          if (srcMeta && srcMeta.canPublish === false) {
            return errResp(
              requestId,
              'FORBIDDEN_PUBLISH',
              `卡片「${srcMeta.title}」已锁定隐私保护红线，禁止刻录公开石碑`,
              false,
            );
          }
          if (hostMode) {
            const ctx = getSessionContext();
            if (
              sessionEpoch !== epochAtStart ||
              !ctx.cardId ||
              !ctx.chatKey ||
              ctx.isGroup ||
              ctx.source === 'group_disabled' ||
              (startCtx && (ctx.cardId !== startCtx.cardId || ctx.chatKey !== startCtx.chatKey))
            ) {
              return errResp(requestId, 'WRONG_SESSION', '仅允许在有效且未切换的单人会话中刻录石碑', false);
            }
            const curMeta = getCardMeta(ctx.cardId);
            if (curMeta && curMeta.canPublish === false) {
              return errResp(requestId, 'FORBIDDEN_PUBLISH', `当前卡片「${curMeta.title}」禁止刻录公开石碑`, false);
            }
            if (stoneObj?.source?.cardId && stoneObj.source.cardId !== ctx.cardId) {
              return errResp(requestId, 'WRONG_SESSION', '石碑来源卡片与当前会话卡片不一致，已拒绝跨卡刻碑', false);
            }
            if (!currentCapabilities().includes('heritage.publish')) {
              return errResp(requestId, 'NOT_ENABLED', '当前会话未启用 heritage.publish 刻碑能力', false);
            }
            // 写入前再次核验会话未发生切换且能力仍在
            const latestCtx = getSessionContext();
            if (
              sessionEpoch !== epochAtStart ||
              latestCtx.cardId !== ctx.cardId ||
              latestCtx.chatKey !== ctx.chatKey ||
              !currentCapabilities().includes('heritage.publish')
            ) {
              return errResp(requestId, 'WRONG_SESSION', '刻碑前检测到会话或授权状态变化，已取消写入', false);
            }
          }
          const verifySession = hostMode
            ? () => {
                const cur = getSessionContext();
                return (
                  sessionEpoch === epochAtStart &&
                  Boolean(startCtx) &&
                  cur.cardId === startCtx.cardId &&
                  cur.chatKey === startCtx.chatKey &&
                  currentCapabilities().includes('heritage.publish')
                );
              }
            : null;
          let sanitizedStoneObj = stoneObj;
          if (srcCardId === 'jinhe.modern.carnation' && stoneObj && typeof stoneObj === 'object') {
            const PRIVATE_CARNATION_TEST_RE = /(?:私密|包厢|会员名单|陪侍|暗室|秘约|VIP|私人关系|过夜|交易记录)/i;
            const PRIVATE_CARNATION_REPLACE_RE = /(?:私密|包厢|会员名单|陪侍|暗室|秘约|VIP|私人关系|过夜|交易记录)/gi;
            const scrubCarnationText = (val) => String(val ?? '').replace(PRIVATE_CARNATION_REPLACE_RE, '（公开街区传闻）');
            sanitizedStoneObj = JSON.parse(JSON.stringify(stoneObj));
            if (typeof sanitizedStoneObj.summary === 'string') sanitizedStoneObj.summary = scrubCarnationText(sanitizedStoneObj.summary);
            if (typeof sanitizedStoneObj.law === 'string') sanitizedStoneObj.law = scrubCarnationText(sanitizedStoneObj.law);
            else if (sanitizedStoneObj.law && typeof sanitizedStoneObj.law === 'object' && typeof sanitizedStoneObj.law.text === 'string') {
              sanitizedStoneObj.law.text = scrubCarnationText(sanitizedStoneObj.law.text);
            }
            if (Array.isArray(sanitizedStoneObj.sites)) {
              sanitizedStoneObj.sites = sanitizedStoneObj.sites
                .filter((s) => !(s && (s.isPrivate || s.private || PRIVATE_CARNATION_TEST_RE.test(String(typeof s === 'string' ? s : s.name || '')))))
                .map((s) => {
                  if (typeof s === 'string') return scrubCarnationText(s);
                  const next = { ...s };
                  if (typeof next.name === 'string') next.name = scrubCarnationText(next.name);
                  if (typeof next.note === 'string') next.note = scrubCarnationText(next.note);
                  return next;
                });
            }
            if (Array.isArray(sanitizedStoneObj.relics)) {
              sanitizedStoneObj.relics = sanitizedStoneObj.relics
                .filter((r) => !(r && (r.isPrivate || r.private || PRIVATE_CARNATION_TEST_RE.test(String(typeof r === 'string' ? r : r.name || '')))))
                .map((r) => {
                  if (typeof r === 'string') return scrubCarnationText(r);
                  const next = { ...r };
                  if (typeof next.name === 'string') next.name = scrubCarnationText(next.name);
                  return next;
                });
            }
            if (Array.isArray(sanitizedStoneObj.events)) {
              sanitizedStoneObj.events = sanitizedStoneObj.events
                .filter((ev) => !(ev && (ev.isPrivate || ev.private)))
                .map((ev) => {
                  if (typeof ev === 'string') return scrubCarnationText(ev);
                  const next = { ...ev };
                  if (typeof next.title === 'string') next.title = scrubCarnationText(next.title);
                  if (typeof next.text === 'string') next.text = scrubCarnationText(next.text);
                  return next;
                });
            }
          }
          const res = await store.saveStone(sanitizedStoneObj, { origin: 'local', expectedParent, verifySession });
          if (!res.ok) {
            return errResp(requestId, res.error.code, res.error.message, Boolean(res.error.retryable), res.error);
          }
          return okResp(requestId, res.data);
        });
      },

      async getBranchHead({ timelineId = '', branchId = 'main' } = {}, { requestId = null } = {}) {
        const tl = String(timelineId || '').trim();
        const br = String(branchId || 'main').trim() || 'main';
        if (!tl) return errResp(requestId, 'BAD_PARAMS', '缺少 timelineId');
        const head = await store.getHead(tl, br);
        return okResp(requestId, { head: head || null });
      },

      async export(sha256, { requestId = null } = {}) {
        const rec = await store.getStone(sha256);
        if (!rec) return errResp(requestId, 'BAD_CODE', '未找到指定石碑指纹');
        return okResp(requestId, { code: rec.code, sha256: rec.sha256, byteLength: rec.byteLength, stone: rec.stone });
      },

      async import(rawCode, { forceForeignSlot = false, requestId = null } = {}) {
        return withIdempotency(requestId, 'heritage.import', { rawCode, forceForeignSlot }, async () => {
          let codeToDecode = rawCode;
          let declaredSha256 = null;
          let declaredStone = null;
          if (rawCode && typeof rawCode === 'object') {
            codeToDecode = rawCode.code;
            declaredSha256 = rawCode.sha256 || null;
            declaredStone = rawCode.stone || null;
          } else if (typeof rawCode === 'string' && rawCode.trim().startsWith('{')) {
            try {
              const parsed = JSON.parse(rawCode.trim());
              if (parsed && typeof parsed === 'object' && typeof parsed.code === 'string') {
                if (parsed.format && parsed.format !== 'jinhe-stone-v1') {
                  return errResp(requestId, 'BAD_CODE', `不支持的石碑文件格式：${parsed.format}`);
                }
                codeToDecode = parsed.code;
                declaredSha256 = parsed.sha256 || null;
                declaredStone = parsed.stone || null;
              }
            } catch {
              return errResp(requestId, 'BAD_CODE', '石碑 JSON 文件格式损坏，无法解析');
            }
          }
          const decoded = await decodeStoneV1(codeToDecode);
          if (!decoded.ok) {
            return errResp(requestId, decoded.error.code, decoded.error.message, false, decoded.error);
          }
          if (declaredSha256 && String(declaredSha256).toLowerCase() !== String(decoded.data.sha256).toLowerCase()) {
            return errResp(requestId, 'BAD_CODE', '石碑文件中的 sha256 与石碑码内容不一致，已拒绝导入');
          }
          if (declaredStone && typeof declaredStone === 'object') {
            const reEnc = await encodeStoneV1(declaredStone);
            if (!reEnc.ok || reEnc.data.sha256 !== decoded.data.sha256) {
              return errResp(requestId, 'BAD_CODE', '石碑文件中的明文 stone 与石碑码不一致，已拒绝导入');
            }
          }
          const saved = await store.saveStone(decoded.data.stone, {
            origin: 'imported',
            forceForeignSlot,
          });
          if (!saved.ok) {
            return errResp(requestId, saved.error.code, saved.error.message, false, saved.error);
          }
          return okResp(requestId, {
            ...saved.data,
            distortions: buildHistoricalDistortions(decoded.data.stone),
          });
        });
      },
    },

    async bind(
      { cardId, chatKey, branchKey = null, stoneSha256 = null, originalWorld = false, injectEnabled = false, allowCrossAxis = false },
      { requestId = null } = {},
    ) {
      const ctx = getSessionContext();
      const cid = cardId || ctx.cardId;
      const ckey = resolveScopedChatKey(chatKey, ctx);
      const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
      return withIdempotency(
        requestId,
        'bind',
        { cardId: cid, chatKey: ckey, branchKey: bkey, stoneSha256, originalWorld, injectEnabled, allowCrossAxis },
        async () => {
          if (!originalWorld && stoneSha256) {
            const rec = await store.getStone(stoneSha256);
            if (!rec) return errResp(requestId, 'BAD_CODE', '指定石碑不存在');
            const policy = evaluateInheritancePolicy(rec.stone.source.cardId, cid, { allowCrossAxis });
            if (!policy.allowed) {
              return errResp(
                requestId,
                policy.reason === 'CROSS_AXIS_DISABLED' ? 'WRONG_ERA' : policy.reason,
                `当前卡片(${cid})不允许绑定来自 ${rec.stone.source.cardId} 的此条历史（${policy.reason}）`,
              );
            }
          }
          const res = await store.bindChat({
            cardId: cid,
            chatKey: ckey,
            branchKey: bkey,
            stoneSha256,
            originalWorld,
            injectEnabled,
            allowCrossAxis,
          });
          if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
          if (originalWorld && cid && ckey) {
            const prevWb = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
            if (prevWb && (prevWb.mode === 'standalone_a' || prevWb.mode === 'append_b1')) {
              const unbindRes = await unbindWorldbookFromHost({ stContext: getSTContext(), bindingRecord: prevWb });
              if (unbindRes?.ok) {
                await store.saveWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey }, {
                  ...prevWb,
                  mode: 'off',
                  bookName: null,
                  frequency: 'off',
                  updatedAt: Date.now(),
                });
              }
            }
          }
          return okResp(requestId, res.data);
        },
      );
    },

    async unbind({ cardId, chatKey, branchKey = null }, { requestId = null } = {}) {
      const ctx = getSessionContext();
      const cid = cardId || ctx.cardId;
      const ckey = resolveScopedChatKey(chatKey, ctx);
      const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
      const res = await store.unbindChat(cid, ckey, bkey);
      return okResp(requestId, res.data);
    },

    history: {
      async read({ cardId, chatKey, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return okResp(requestId, null);
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          hostMode,
          capabilities: hostMode ? currentCapabilities() : null,
        });
        const binding = await store.getBinding(cid, ckey, bkey);
        if (!binding || binding.originalWorld || binding.rebindStatus === 'pending_rebind' || !binding.stoneSha256) {
          return okResp(requestId, {
            binding: binding || null,
            stone: null,
            sha256: null,
            distortions: [],
            pendingRebind: Boolean(binding?.rebindStatus === 'pending_rebind'),
            effective: { allowCrossEraHistory: effective.allowCrossEraHistory, memoryMode: effective.memoryMode },
            session: { cardId: cid, chatKey: ckey, branchKey: bkey },
          });
        }
        const rec = await store.getStone(binding.stoneSha256);
        return okResp(requestId, {
          binding,
          stone: rec ? rec.stone : null,
          sha256: rec ? rec.sha256 : null,
          distortions: rec ? buildHistoricalDistortions(rec.stone) : [],
          effective: { allowCrossEraHistory: effective.allowCrossEraHistory, memoryMode: effective.memoryMode },
          session: { cardId: cid, chatKey: ckey, branchKey: bkey },
        });
      },

      /**
       * 接收卡内小应用（九号随身机、UniPhone、青绿家乘等）已落账大事，幂等记入县志卷宗
       */
      async append(event = {}, { requestId = null } = {}) {
        return withIdempotency(requestId, 'history.append', event, async () => {
          const ctx = getSessionContext();
          const ckey = resolveScopedChatKey(event.chatKey, ctx) || '';
          const res = await chronicleEngine.appendEntry({
            tier: event.tier === 'diary' ? 'diary' : 'gazetteer',
            cardId: event.cardId || ctx.cardId || '',
            chatKey: ckey,
            branchAnchor: event.branchAnchor || ctx.branchKey || 'b.main',
            floorRange: event.floorRange || [ctx.currentFloor || 0, ctx.currentFloor || 0],
            anchors: event.anchors || [],
            witnesses: event.witnesses || ['player'],
            truthText: event.truthText || event.summary || '',
            publicMask: event.publicMask || '',
            inkWeight: event.inkWeight ?? 80,
            locked: Boolean(event.locked),
            source: event.source || 'card_app',
          });
          if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
          return okResp(requestId, res.data);
        });
      },
    },

    chronicle: {
      async list(
        { cardId = null, chatKey = null, branchAnchor = undefined, allBranches = false, includeVoided = true } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const resolvedAnchor = allBranches
          ? null
          : branchAnchor !== undefined
            ? branchAnchor
            : ctx.branchKey || null;
        const list = await store.listChronicles({
          cardId: cid,
          chatKey: ckey,
          branchAnchor: resolvedAnchor,
          includeVoided,
        });
        return okResp(requestId, list);
      },

      async getMaxDiaryEndFloor({ cardId = null, chatKey = null, branchAnchor = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const end = await store.getMaxDiaryEndFloor({
          cardId: cid,
          chatKey: ckey,
          branchAnchor: branchAnchor || ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, end);
      },

      async edit(id, patch = {}, { requestId = null } = {}) {
        const res = await chronicleEngine.editEntry(id, patch);
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res);
      },

      async recall(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await chronicleEngine.recall({
          cardId: params.cardId || ctx.cardId,
          chatKey: resolveScopedChatKey(params.chatKey, ctx),
          branchAnchor: params.branchAnchor || ctx.branchKey || 'b.main',
          placeId: params.placeId || '',
          placeName: params.placeName || '',
          presentActorIds: params.presentActorIds || [],
          recentText: params.recentText || ctx.recentText || '',
          currentFloor: params.currentFloor ?? ctx.currentFloor ?? 0,
          campusStage: params.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked),
          mutedIds: params.mutedIds || [],
          topK: params.topK ?? 4,
          liveMessages: params.liveMessages ?? (Array.isArray(ctx.messages) ? ctx.messages : null),
        });
        return okResp(requestId, res);
      },

      async runDiary(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await chronicleEngine.runAsyncDiaryJob({
          cardId: params.cardId || ctx.cardId,
          chatKey: resolveScopedChatKey(params.chatKey, ctx),
          branchAnchor: params.branchAnchor || ctx.branchKey || 'b.main',
          messages: params.messages || ctx.messages || [],
          floorRange: params.floorRange || [0, 0],
          placeId: params.placeId || '',
          presentActorIds: params.presentActorIds || [],
          sessionEpoch: params.sessionEpoch ?? sessionEpoch,
          verifySession: params.verifySession || null,
        });
        if (!res.ok) {
          return errResp(requestId, res.discarded ? 'STALE_SESSION' : 'BAD_CODE', res.reason || '起居注任务未落库', false, res);
        }
        return okResp(requestId, res);
      },

      async summarizeRecentNow(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchAnchor || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const messages = Array.isArray(params.messages) ? params.messages : Array.isArray(ctx.messages) ? ctx.messages : [];
        if (!cid || !ckey || messages.length < 2) {
          return errResp(requestId, 'EMPTY', '当前对话楼层不足，暂无可总结的新内容');
        }
        const settings = await store.getSettings();
        const step = Math.max(4, Math.min(20, Number(params.stepSize || settings.scribeAssistants?.stepSize || 10)));
        const lastEnd = await store.getMaxDiaryEndFloor({ cardId: cid, chatKey: ckey, branchAnchor: bkey });
        const startFloor = Math.max(1, lastEnd + 1);
        const endFloor = Math.min(messages.length - 1, startFloor + step - 1);
        if (endFloor < startFloor) {
          return errResp(requestId, 'EMPTY', '最近楼层已全部归入起居注，无需重复总结');
        }
        const res = await chronicleEngine.runAsyncDiaryJob({
          cardId: cid,
          chatKey: ckey,
          branchAnchor: bkey,
          messages,
          floorRange: [startFloor, endFloor],
          placeId: params.placeId || ctx.placeId || '',
          presentActorIds: params.presentActorIds || ctx.presentActorIds || [],
          sessionEpoch,
        });
        if (!res.ok) {
          return errResp(requestId, res.discarded ? 'STALE_SESSION' : 'BAD_CODE', res.reason || '起居注总结失败', false, res);
        }
        return okResp(requestId, res);
      },

      async mergeGazetteer(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await chronicleEngine.mergeToGazetteer({
          cardId: params.cardId || ctx.cardId,
          chatKey: resolveScopedChatKey(params.chatKey, ctx),
          branchAnchor: params.branchAnchor || ctx.branchKey || 'b.main',
          manualConfirmed: Boolean(params.manualConfirmed),
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res);
      },

      async unmergeGazetteer(gazetteerId, { requestId = null } = {}) {
        const res = await chronicleEngine.unmergeGazetteer(gazetteerId);
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res);
      },

      async draftStone(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'jinhe.ancient.family';
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchAnchor || ctx.branchKey || 'b.main';
        const res = await chronicleEngine.draftStoneFromChronicles({
          cardId: cid,
          era: params.era || ctx.meta?.era || 'ancient',
          chatKey: ckey,
          branchAnchor: bkey,
          timelineId: params.timelineId,
          branchId: params.branchId,
          revision: params.revision,
          parent: params.parent,
          clan: params.clan,
          peakRank: params.peakRank,
          eventId: params.eventId,
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        try {
          const vaultRaw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (vaultRaw && res.data?.stone) {
            const hl = extractVaultStoneHighlights(vaultRaw, {
              cardId: cid,
              campusStage: ctx.campusStage ?? 0,
              luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
              liveMessages: Array.isArray(ctx.messages) ? ctx.messages : null,
            });
            res.data.vaultHighlights = hl;
            if (hl.heirlooms.length > 0 && Array.isArray(res.data.stone.relics)) {
              const existingNames = new Set(res.data.stone.relics.map((r) => (typeof r === 'string' ? r : r?.name)));
              for (const h of hl.heirlooms) {
                if (!existingNames.has(h.name) && res.data.stone.relics.length < 6) {
                  res.data.stone.relics.push(h.name);
                }
              }
            }
          }
        } catch {
          // 静默兜底
        }
        return okResp(requestId, res.data);
      },

      planSoftFold: (messages, range) => chronicleEngine.planSoftFold(messages, range),
      hasCardStateAnchor: (message, floorIdx) => chronicleEngine.hasCardStateAnchor(message, floorIdx),
      computeFloorFingerprint: (messages, endFloor) => chronicleEngine.computeFloorFingerprint(messages, endFloor),

      async configureAssistants(configPatch = {}, keysPatch = {}, { requestId = null } = {}) {
        const prev = (await store.getSettings()).scribeAssistants;
        const merged = normalizeScribeConfig({
          ...prev,
          ...configPatch,
          memoryPrompts: configPatch.memoryPrompts
            ? { ...(prev.memoryPrompts || {}), ...configPatch.memoryPrompts }
            : prev.memoryPrompts,
          slots: {
            inkSearch: { ...prev.slots.inkSearch, ...(configPatch.slots?.inkSearch || {}) },
            diaryClerk: { ...prev.slots.diaryClerk, ...(configPatch.slots?.diaryClerk || {}) },
            chiefEditor: { ...prev.slots.chiefEditor, ...(configPatch.slots?.chiefEditor || {}) },
            reranker: { ...prev.slots.reranker, ...(configPatch.slots?.reranker || {}) },
          },
        });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        if (keysPatch && typeof keysPatch === 'object') {
          for (const [slotKey, val] of Object.entries(keysPatch)) {
            if (typeof val === 'string') {
              scribeAssistants.vault.setKey(slotKey, val);
            }
          }
        }
        const modelChanged =
          prev.slots.inkSearch.model &&
          merged.slots.inkSearch.model &&
          prev.slots.inkSearch.model !== merged.slots.inkSearch.model;
        return okResp(requestId, {
          config: merged,
          keyPresence: scribeAssistants.vault.getPresenceMap(merged.sharePrimaryKey),
          ownKeyPresence: scribeAssistants.vault.getOwnPresenceMap(),
          cooldowns: {
            inkSearch: scribeAssistants.isCoolingDown('inkSearch'),
            diaryClerk: scribeAssistants.isCoolingDown('diaryClerk'),
            chiefEditor: scribeAssistants.isCoolingDown('chiefEditor'),
            reranker: scribeAssistants.isCoolingDown('reranker'),
          },
          modelChanged: Boolean(modelChanged),
        });
      },

      async rebuildVectorIndex({ requestId = null } = {}) {
        const settings = await store.getSettings();
        const activeModel = settings.scribeAssistants?.slots?.inkSearch?.model || '';
        const removed = await store.clearVectorsForOtherModels(activeModel);
        return okResp(requestId, { activeModel, removedStaleVectors: removed });
      },

      async getAssistantStatus({ requestId = null } = {}) {
        const settings = await store.getSettings();
        const cfg = normalizeScribeConfig(settings.scribeAssistants);
        return okResp(requestId, {
          config: cfg,
          keyPresence: scribeAssistants.vault.getPresenceMap(cfg.sharePrimaryKey),
          ownKeyPresence: scribeAssistants.vault.getOwnPresenceMap(),
          cooldowns: {
            inkSearch: scribeAssistants.isCoolingDown('inkSearch'),
            diaryClerk: scribeAssistants.isCoolingDown('diaryClerk'),
            chiefEditor: scribeAssistants.isCoolingDown('chiefEditor'),
            reranker: scribeAssistants.isCoolingDown('reranker'),
          },
        });
      },

      async fetchAssistantModels({ baseUrl = '', slot = 'diaryClerk', apiKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const cfg = normalizeScribeConfig(settings.scribeAssistants);
        const targetUrl = String(baseUrl || cfg.slots?.[slot]?.baseUrl || '').trim();
        const key = String(apiKey || '').trim() || scribeAssistants.vault.getKey(slot, cfg.sharePrimaryKey);
        const res = await scribeAssistants.fetchModels(targetUrl, key);
        if (!res.ok) {
          return errResp(requestId, res.reason || 'FETCH_MODELS_FAILED', `拉取模型失败（${res.status || res.reason || '网络异常'}）`);
        }
        return okResp(requestId, { models: res.models, latencyMs: res.latencyMs });
      },

      async testAssistantSlot({ slot = 'diaryClerk', configPatch = {}, apiKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizeScribeConfig(settings.scribeAssistants);
        const merged = normalizeScribeConfig({
          ...prev,
          ...configPatch,
          slots: {
            inkSearch: { ...prev.slots.inkSearch, ...(configPatch.slots?.inkSearch || {}) },
            diaryClerk: { ...prev.slots.diaryClerk, ...(configPatch.slots?.diaryClerk || {}) },
            chiefEditor: { ...prev.slots.chiefEditor, ...(configPatch.slots?.chiefEditor || {}) },
            reranker: { ...prev.slots.reranker, ...(configPatch.slots?.reranker || {}) },
          },
        });
        const res = await scribeAssistants.testSlotConnection(slot, merged, { overrideKey: apiKey });
        if (!res.ok) {
          return errResp(requestId, res.reason || 'TEST_FAILED', `连通失败（${res.status || res.reason || '请检查地址/密钥/模型'}）`);
        }
        return okResp(requestId, { modelId: res.modelId, latencyMs: res.latencyMs });
      },

      async clearAssistantCooldown({ slot = null } = {}, { requestId = null } = {}) {
        scribeAssistants.clearCooldown(slot || undefined);
        return okResp(requestId, { cleared: slot || 'all' });
      },

      async listHostPromptPresets({ requestId = null } = {}) {
        const stCtx = getSTContext();
        const listInfo = listHostPromptPresets(stCtx);
        const activePreview = listInfo.available ? readHostPromptPreset(stCtx) : { ok: false, text: '', promptCount: 0 };
        return okResp(requestId, {
          ...listInfo,
          activePreview: activePreview.ok
            ? { presetName: activePreview.presetName, promptCount: activePreview.promptCount, chars: activePreview.text.length }
            : null,
        });
      },

      async importHostPromptPreset({ presetName = '', customName = '', activate = true } = {}, { requestId = null } = {}) {
        const stCtx = getSTContext();
        const hostRes = readHostPromptPreset(stCtx, { presetName });
        if (!hostRes.ok) {
          return errResp(requestId, hostRes.reason || 'HOST_PRESET_UNAVAILABLE', '未能从酒馆读取到有效预设（请确认已在酒馆加载 Chat Completion 预设）');
        }
        const settings = await store.getSettings();
        const prevCfg = normalizeScribeConfig(settings.scribeAssistants);
        const mp = normalizeMemoryPromptsConfig(prevCfg.memoryPrompts);
        const id = `st_imp_${Date.now().toString(36)}`;
        const newPreset = {
          id,
          builtin: false,
          name: String(customName || '').trim().slice(0, 64) || `酒馆导入 · ${hostRes.presetName}`,
          preamble: hostRes.text,
          extraRules: '',
          source: `st:${hostRes.presetName}`,
          updatedAt: Date.now(),
        };
        const nextMp = normalizeMemoryPromptsConfig({
          ...mp,
          mode: activate ? 'preset' : mp.mode,
          activePresetId: activate ? id : mp.activePresetId,
          customPresets: [newPreset, ...mp.customPresets.filter((p) => p.id !== id)],
        });
        const merged = normalizeScribeConfig({ ...prevCfg, memoryPrompts: nextMp });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        return okResp(requestId, {
          preset: nextMp.customPresets.find((p) => p.id === id) || newPreset,
          promptCount: hostRes.promptCount,
          skippedMarkers: hostRes.skippedMarkers,
          memoryPrompts: merged.memoryPrompts,
        });
      },

      async saveMemoryPromptPreset({ id = '', name = '', preamble = '', extraRules = '', activate = false } = {}, { requestId = null } = {}) {
        const cleanName = String(name || '').trim().slice(0, 64);
        if (!cleanName) return errResp(requestId, 'EMPTY_NAME', '请填写预设名称');
        const settings = await store.getSettings();
        const prevCfg = normalizeScribeConfig(settings.scribeAssistants);
        const mp = normalizeMemoryPromptsConfig(prevCfg.memoryPrompts);
        const targetId = String(id || '').trim().replace(/[^a-zA-Z0-9._-]/g, '') || `custom_${Date.now().toString(36)}`;
        const entry = {
          id: targetId,
          builtin: false,
          name: cleanName,
          preamble: String(preamble || '').trim(),
          extraRules: String(extraRules || '').trim(),
          source: 'user',
          updatedAt: Date.now(),
        };
        const listWithout = mp.customPresets.filter((p) => p.id !== targetId);
        const nextMp = normalizeMemoryPromptsConfig({
          ...mp,
          mode: activate ? 'preset' : mp.mode,
          activePresetId: activate ? targetId : mp.activePresetId,
          customPresets: [entry, ...listWithout],
        });
        const merged = normalizeScribeConfig({ ...prevCfg, memoryPrompts: nextMp });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        return okResp(requestId, {
          preset: merged.memoryPrompts.customPresets.find((p) => p.id === targetId) || entry,
          memoryPrompts: merged.memoryPrompts,
        });
      },

      async deleteMemoryPromptPreset({ id = '' } = {}, { requestId = null } = {}) {
        const targetId = String(id || '').trim();
        if (!targetId) return errResp(requestId, 'EMPTY_ID', '缺少预设 ID');
        const settings = await store.getSettings();
        const prevCfg = normalizeScribeConfig(settings.scribeAssistants);
        const mp = normalizeMemoryPromptsConfig(prevCfg.memoryPrompts);
        const nextList = mp.customPresets.filter((p) => p.id !== targetId);
        const nextMp = normalizeMemoryPromptsConfig({
          ...mp,
          activePresetId: mp.activePresetId === targetId ? 'archivist_standard' : mp.activePresetId,
          vaultPresetId: mp.vaultPresetId === targetId ? '' : mp.vaultPresetId,
          diaryPresetId: mp.diaryPresetId === targetId ? '' : mp.diaryPresetId,
          gazetteerPresetId: mp.gazetteerPresetId === targetId ? '' : mp.gazetteerPresetId,
          customPresets: nextList,
        });
        const merged = normalizeScribeConfig({ ...prevCfg, memoryPrompts: nextMp });
        await store.updateSettings((s) => {
          s.scribeAssistants = merged;
          return s;
        });
        return okResp(requestId, { deletedId: targetId, memoryPrompts: merged.memoryPrompts });
      },
    },

    landmarks: {
      async resolve({ cardId, chatKey, branchKey = null, forPromptInjection = false } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const binding = await store.getBinding(cid, ckey, bkey);
        if (!binding || binding.originalWorld || binding.rebindStatus === 'pending_rebind' || !binding.stoneSha256) {
          return okResp(requestId, []);
        }
        if (forPromptInjection) {
          if (!binding.injectEnabled) return okResp(requestId, []);
          const settings = await store.getSettings();
          const effective = resolveEffectiveBehavior(settings, {
            cardId: cid,
            chatKey: ckey,
            branchKey: bkey,
            hostMode,
            capabilities: hostMode ? currentCapabilities() : null,
          });
          if (!effective.allowCrossEraHistory) return okResp(requestId, []);
        }
        const rec = await store.getStone(binding.stoneSha256);
        if (!rec) return okResp(requestId, []);
        const resolved = resolveStoneForCard(rec.stone, cid, { allowCrossAxis: binding.allowCrossAxis });
        return okResp(requestId, resolved.sites);
      },
    },

    memoryVault: {
      async get(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return okResp(requestId, { vault: normalizeVault(null), filtered: normalizeVault(null), hiddenByFloorOrSwipe: 0 });
        const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const vault = normalizeVault(raw);
        const liveMessages = params.liveMessages ?? (Array.isArray(ctx.messages) ? ctx.messages : null);
        const { filtered, hiddenCount } = filterVaultByLiveMessages(vault, liveMessages);
        return okResp(requestId, { vault, filtered, hiddenByFloorOrSwipe: hiddenCount });
      },

      async upsertItem(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = upsertVaultRow(raw, params.table, { ...(params.item || {}), source: params.item?.source || 'manual' });
          if (!res.ok) return errResp(requestId, res.reason || 'INVALID_ROW', '条目内容为空或表名无效');
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { vault: res.vault, row: res.row });
        });
      },

      async deleteItem(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = deleteVaultRow(raw, params.table, params.id);
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { deleted: res.ok, vault: res.vault });
        });
      },

      async setPlayerMemo(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        const hasAppend = Object.prototype.hasOwnProperty.call(params, 'appendEntry') && params.appendEntry !== undefined;
        const hasMemo = Object.prototype.hasOwnProperty.call(params, 'memo') && params.memo !== undefined;
        const hasPlayerMemo = Object.prototype.hasOwnProperty.call(params, 'playerMemo') && params.playerMemo !== undefined;
        if (!hasAppend && !hasMemo && !hasPlayerMemo) {
          return errResp(requestId, 'MISSING_MEMO', '缺少 memo / playerMemo / appendEntry 参数，已拒绝覆写已有备忘');
        }
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const existingMemo = String(raw?.playerMemo || '').trim();
          if (hasAppend) {
            const cleanEntry = normalizeVault({ playerMemo: String(params.appendEntry || '') }).playerMemo.replace(/\n+/g, ' ').trim();
            if (!cleanEntry) {
              return errResp(requestId, 'EMPTY_MEMO_ENTRY', '备忘条目清洗后为空，未写入');
            }
            const candidate = existingMemo ? `${existingMemo}\n- ${cleanEntry}` : `- ${cleanEntry}`;
            if (candidate.length > 600) {
              return errResp(requestId, 'MEMO_LIMIT_EXCEEDED', '常驻备忘剩余字数不足以完整写入本条（上限 600 字），请先精简旧备忘');
            }
            const vault = normalizeVault({ ...(raw || {}), playerMemo: candidate, updatedAt: Date.now() });
            await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault });
            return okResp(requestId, { vault, truncated: false, writtenLength: vault.playerMemo.length });
          }
          const rawText = String(hasMemo ? params.memo : params.playerMemo);
          const cleanedFull = normalizeVault({ playerMemo: rawText }).playerMemo;
          let finalMemo = cleanedFull;
          let truncated = rawText.length > 600 || cleanedFull.length > 600;
          if (rawText.length > 600 && rawText.includes('\n')) {
            // 按完整行裁剪，防止末尾只剩几字时截出半行假新增
            const lines = rawText.split(/\r?\n/);
            const kept = [];
            let acc = 0;
            for (const line of lines) {
              const add = (kept.length ? 1 : 0) + line.length;
              if (acc + add > 600) break;
              kept.push(line);
              acc += add;
            }
            finalMemo = normalizeVault({ playerMemo: kept.join('\n') }).playerMemo;
            truncated = true;
            // 若首行本身超 600 字导致整行裁剪后为空，直接拒写并保留原备忘
            if (!finalMemo) {
              return errResp(requestId, 'MEMO_LIMIT_EXCEEDED', '首行已超过常驻备忘 600 字上限，未写入并已保留原备忘');
            }
          }
          if (!finalMemo && existingMemo && params.allowClear !== true) {
            return errResp(requestId, 'CLEAR_CONFIRM_REQUIRED', '输入清洗后为空，清空已有备忘需显式传入 allowClear: true');
          }
          const vault = normalizeVault({ ...(raw || {}), playerMemo: finalMemo, updatedAt: Date.now() });
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault });
          return okResp(requestId, { vault, truncated, writtenLength: vault.playerMemo.length });
        });
      },

      async syncMvuNow(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        const statData = params.statData || ctx.mvuStatData || ctx.statData || null;
        if (!statData || typeof statData !== 'object') {
          return okResp(requestId, { synced: false, reason: 'NO_MVU', changes: [], diffSummary: '', anchors: { date: '', place: '', presentActors: [] } });
        }
        const stChat = Array.isArray(getSTContext?.()?.chat) ? getSTContext().chat : [];
        const liveMessages = Array.isArray(params.messages) ? params.messages : Array.isArray(ctx.messages) ? ctx.messages : stChat;
        const latestLiveFloor = liveMessages.length > 0 ? liveMessages.length - 1 : null;
        const floor = params.floor ?? (latestLiveFloor !== null ? latestLiveFloor : ctx.currentFloor ?? 0);
        const swipeId = params.swipeId ?? (liveMessages[floor]?.swipe_id ?? null);
        // 真实删楼后（当前有效顶楼回退到目标楼）允许主动重建快照，而延迟旧楼回包仍拦截
        const isActiveFloorRollback =
          params.allowFloorRollback === true ||
          (latestLiveFloor !== null && Number(floor) === latestLiveFloor);
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const diff = extractMvuDiffToVault(raw, statData, {
            floor,
            swipeId,
            recordUndo: Boolean(params.recordUndo),
            allowFloorRollback: isActiveFloorRollback,
            cardId: cid,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
          });
          if (diff.skippedStaleFloor) {
            return okResp(requestId, { synced: false, ...diff });
          }
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: diff.vault });
          return okResp(requestId, { synced: true, ...diff });
        });
      },

      async supplementRecentNow(params = {}, { requestId = null } = {}) {
        const epochAtStart = sessionEpoch;
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const stChat = Array.isArray(getSTContext?.()?.chat) ? getSTContext().chat : [];
        const messages = Array.isArray(params.messages) ? params.messages : Array.isArray(ctx.messages) ? ctx.messages : stChat;
        if (!cid || !ckey || messages.length < 2) {
          return errResp(requestId, 'EMPTY', '当前对话楼层不足，暂无可补记的新内容');
        }
        const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
        let vault = normalizeVault(raw);
        const startVaultSnapSig = JSON.stringify(vault.lastMvuSnapshot || null);
        const endFloorMax = messages.length - 1;
        const swipeId = messages[endFloorMax]?.swipe_id ?? null;

        // 1) 先跑 0 耗本地 MVU 差分，避免副模型重复抄写数值
        const statData = params.statData || ctx.mvuStatData || ctx.statData || null;
        const mvuVisOpts = {
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
        };
        const requestStatSig = statData && typeof statData === 'object' ? JSON.stringify(buildCompactMvuSnapshot(statData, mvuVisOpts) || null) : null;
        let mvuChanges = [];
        let mvuDiffSummary = '';
        let anchors = { date: '', place: params.placeName || ctx.placeName || '', presentActors: params.presentActorNames || [] };
        if (statData && typeof statData === 'object') {
          const diff = extractMvuDiffToVault(vault, statData, {
            floor: endFloorMax,
            swipeId,
            recordUndo: false,
            cardId: cid,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
          });
          vault = diff.vault;
          mvuChanges = diff.changes;
          mvuDiffSummary = diff.diffSummary;
          anchors = { ...anchors, ...diff.anchors };
        }

        const step = Math.max(4, Math.min(12, Number(params.stepSize || 6)));
        let startFloor = Math.max(1, vault.lastSupplementFloor + 1);
        let endFloor = Math.min(endFloorMax, startFloor + step - 1);
        if (endFloor < startFloor) {
          // 允许手动重新整理最近几楼
          startFloor = Math.max(1, endFloorMax - step + 1);
          endFloor = endFloorMax;
        }
        const floorRange = [startFloor, endFloor];
        // 发起异步补记前冻结来源楼层指纹，等待回包后必须逐楼复验未修改/重抽/切聊
        const sourceFloors = [];
        for (let fi = startFloor; fi <= endFloor; fi += 1) {
          if (messages[fi]) {
            sourceFloors.push({
              floor: fi,
              swipeId: messages[fi]?.swipe_id ?? null,
              hash: computeFloorFingerprint(messages[fi]),
            });
          }
        }
        const settings = await store.getSettings();
        const scribeCfg = normalizeScribeConfig(settings.scribeAssistants || {});
        const promptPack = buildVaultSupplementPrompt({
          messages,
          floorRange,
          mvuDiffSummary,
          anchors,
          cardId: cid,
          campusStage: params.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked),
          memoryPrompts: scribeCfg.memoryPrompts,
          stContext: getSTContext(),
        });

        let parsedSupplement = null;
        let usedAssistant = false;
        let modelId = '';
        let degradeReason = '';
        const act = beginAiActivity({
          label: `结构化补记 · ${startFloor}~${endFloor}楼`,
          phase: 'requesting',
          chatKey: ckey,
        });
        try {
          const vaultSupMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'vaultSupplement');
          let subRes = await runRoutedCompletion(
            'diaryClerk',
            'diaryClerk',
            promptPack.messages,
            scribeCfg,
            { timeoutMs: 18000, maxTokens: vaultSupMaxTokens, temperature: 0.3 },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'chiefEditor',
              promptPack.messages,
              scribeCfg,
              { timeoutMs: 18000, maxTokens: vaultSupMaxTokens, temperature: 0.3 },
            );
          }
          if (subRes?.ok && subRes.text) {
            parsedSupplement = parseVaultSupplementJson(subRes.text, {
              cardId: cid,
              campusStage: params.campusStage ?? 0,
              luanhongUnlocked: Boolean(params.luanhongUnlocked),
            });
            if (parsedSupplement) {
              usedAssistant = true;
              modelId = subRes.modelId || '';
            }
          }
          degradeReason = classifyScribeDegradeReason(subRes, Boolean(parsedSupplement));
        } finally {
          act.end();
        }

        if (!parsedSupplement) {
          parsedSupplement = extractLocalVaultSupplement({
            messages,
            floorRange,
            anchors,
            cardId: cid,
            campusStage: params.campusStage ?? 0,
            luanhongUnlocked: Boolean(params.luanhongUnlocked),
          });
        }

        const verifySessionAndSources = () => {
          const latestCtx = getSessionContext();
          const liveChatKey = latestCtx?.chatKey || resolveScopedChatKey(null, latestCtx);
          const liveBranchKey = latestCtx?.branchKey || DEFAULT_BRANCH_KEY;
          const cardSwitched = !params.cardId && latestCtx.cardId && latestCtx.cardId !== cid;
          const chatSwitched = !params.chatKey && liveChatKey && liveChatKey !== ckey;
          const ctxEpochSwitched = ctx.sessionEpoch != null && latestCtx.sessionEpoch != null && latestCtx.sessionEpoch !== ctx.sessionEpoch;
          if (
            sessionEpoch !== epochAtStart ||
            ctxEpochSwitched ||
            cardSwitched ||
            chatSwitched ||
            (hostMode && (latestCtx.cardId !== cid || liveChatKey !== ckey || liveBranchKey !== bkey))
          ) {
            return errResp(requestId, 'STALE_SESSION', '补记等待期间会话已切换，已丢弃过期补记', false);
          }
          const liveMsgsNow = Array.isArray(params.getLiveMessages?.())
            ? params.getLiveMessages()
            : Array.isArray(latestCtx.messages)
              ? latestCtx.messages
              : Array.isArray(params.messages)
                ? params.messages
                : null;
          if (Array.isArray(liveMsgsNow)) {
            for (const sf of sourceFloors) {
              const liveMsg = liveMsgsNow[sf.floor];
              if (!liveMsg) {
                return errResp(requestId, 'STALE_SOURCE', `补记等待期间第 ${sf.floor} 楼已删除，已丢弃过期补记`, false);
              }
              const liveSwipe = liveMsg?.swipe_id ?? null;
              const liveHash = computeFloorFingerprint(liveMsg);
              if (liveSwipe !== sf.swipeId || liveHash !== sf.hash) {
                return errResp(requestId, 'STALE_SOURCE', `补记等待期间第 ${sf.floor} 楼已修改或重抽，已丢弃过期补记`, false);
              }
            }
          }
          return null;
        };

        // 异步回包写入前先验一次
        const preLockErr = verifySessionAndSources();
        if (preLockErr) return preLockErr;

        const applied = await withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const latestRaw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          // 锁内读完最新记忆库后再做最后一次会话与来源复验，防止等待读取期间切聊漏写
          const inLockErr = verifySessionAndSources();
          if (inLockErr) return { aborted: inLockErr };
          let latestVault = normalizeVault(latestRaw);
          const latestVaultSnapSig = JSON.stringify(latestVault.lastMvuSnapshot || null);
          const sameFloorAdvancedElsewhere =
            latestVault.lastMvuFloor != null &&
            Number(latestVault.lastMvuFloor) === Number(endFloorMax) &&
            latestVaultSnapSig !== startVaultSnapSig &&
            latestVaultSnapSig !== requestStatSig;
          // 禁止旧楼层或同楼已被更新的旧变量快照回退最新 MVU 快照
          if (
            statData &&
            typeof statData === 'object' &&
            (latestVault.lastMvuFloor == null || endFloorMax >= latestVault.lastMvuFloor) &&
            !sameFloorAdvancedElsewhere
          ) {
            const latestDiff = extractMvuDiffToVault(latestVault, statData, {
              floor: endFloorMax,
              swipeId,
              recordUndo: false,
              cardId: cid,
              campusStage: params.campusStage ?? ctx.campusStage ?? 0,
              luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
            });
            latestVault = latestDiff.vault;
            if (latestDiff.changes.length) mvuChanges = latestDiff.changes;
          }
          const merged = applySupplementToVault(latestVault, parsedSupplement, {
            source: usedAssistant ? 'sub_model' : 'local',
            floor: endFloor,
            swipeId: messages[endFloor]?.swipe_id ?? null,
            sourceFloors,
            recordUndo: true,
          });
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: merged.vault });
          return merged;
        });
        if (applied?.aborted) return applied.aborted;
        return okResp(requestId, {
          vault: applied.vault,
          usedAssistant,
          modelId,
          degradeReason,
          promptPreset: promptPack.resolvedPreset,
          floorRange,
          mvuChanges,
          addedCount: applied.addedCount,
          updatedCount: applied.updatedCount,
        });
      },

      async undoLastBatch(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = undoLastVaultBatch(raw);
          if (!res.ok) return errResp(requestId, 'NO_UNDO', '当前没有可撤销的自动更新记录');
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { vault: res.vault, undoneReason: res.undoneReason });
        });
      },

      async previewInjection(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const raw = cid && ckey ? await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey }) : null;
        const scopedMem = resolveScopedMemoryBudgets(settings, params.budgetPreset || null);
        const preview = buildVaultPromptInjection({
          vault: raw,
          cardId: cid,
          budgetPreset: scopedMem.budgetPreset,
          maxChars: params.maxChars ?? scopedMem.vaultMaxChars,
          presentActorNames: params.presentActorNames || ctx.presentActorNames || [],
          placeName: params.placeName || ctx.placeName || '',
          recentText: params.recentText || ctx.recentText || '',
          liveMessages: params.liveMessages ?? (Array.isArray(ctx.messages) ? ctx.messages : null),
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked ?? ctx.luanhongUnlocked),
        });
        return okResp(requestId, preview);
      },

      async compactEvents(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(params.chatKey, ctx);
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) return errResp(requestId, 'NO_SESSION', '请先打开金河角色卡会话');
        return withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
          const raw = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
          const res = compactOldVaultEvents(raw, { keepRecent: Number(params.keepRecent) || 10, recordUndo: true });
          if (!res.ok) return errResp(requestId, res.reason || 'NOT_ENOUGH_EVENTS', '当前未锁定的剧情细录不足，无需合并精简');
          await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: res.vault });
          return okResp(requestId, { vault: res.vault, mergedCount: res.mergedCount, summaryRow: res.summaryRow });
        });
      },
    },

    relics: {
      async query({ cardId, chatKey, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const binding = await store.getBinding(cid, ckey, branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY);
        if (!binding || binding.originalWorld || binding.rebindStatus === 'pending_rebind' || !binding.stoneSha256) {
          return okResp(requestId, []);
        }
        const rec = await store.getStone(binding.stoneSha256);
        if (!rec) return okResp(requestId, []);
        const resolved = resolveStoneForCard(rec.stone, cid, { allowCrossAxis: binding.allowCrossAxis });
        return okResp(requestId, resolved.relics);
      },
    },

    context: {
      async build(scene = {}, { requestId = null } = {}) {
        const epochAtStart = sessionEpoch;
        const ctx = getSessionContext();
        const cid = scene.cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(scene.chatKey, ctx);
        const bkey = scene.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const features = hostMode ? currentCapabilities() : null;
        const effectiveBehavior = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: features,
          hostMode,
        });
        const applyBehavior = Boolean(hostMode || effectiveBehavior.configured || scene.respectBehavior);
        const allowCrossEraHistory = applyBehavior ? effectiveBehavior.allowCrossEraHistory : true;

        const binding = cid && ckey ? await store.getBinding(cid, ckey, bkey) : null;
        const stoneRecord =
          allowCrossEraHistory &&
          binding &&
          !binding.originalWorld &&
          binding.rebindStatus !== 'pending_rebind' &&
          binding.stoneSha256
            ? await store.getStone(binding.stoneSha256)
            : null;
        const guestStoneRecords = [];
        if (allowCrossEraHistory) {
          for (const gh of settings.guestStoneHashes || []) {
            const gr = await store.getStone(gh);
            if (gr) guestStoneRecords.push(gr);
          }
        }
        const mutedAll = Array.from(
          new Set([...(settings.mutedEntityIds || []), ...(scene.mutedEntityIds || [])]),
        );
        // 同步通过《金河太史令》召回本局县志卷宗与起居注（按 cardId+chatKey+branchKey 严格隔离 + 超时熔断降级）
        const scopedMem = resolveScopedMemoryBudgets(settings, scene.memoryBudget || null);
        const activeBudget = scopedMem.radarBudget;
        let chronicleRecall = { items: [], degraded: false, usedEmbedding: false, usedReranker: false };
        const allowRecallByBehavior = applyBehavior ? effectiveBehavior.autoRecallChronicles : true;
        if (cid && ckey && scene.includeChronicles !== false && allowRecallByBehavior) {
          chronicleRecall = await chronicleEngine.recall({
            cardId: cid,
            chatKey: ckey,
            branchAnchor: scene.branchAnchor || bkey || DEFAULT_BRANCH_KEY,
            placeId: scene.placeId || '',
            placeName: scene.placeName || '',
            presentActorIds: scene.presentActorIds || [],
            recentText: scene.recentText || '',
            currentFloor: scene.currentFloor ?? ctx.currentFloor ?? 0,
            campusStage: scene.campusStage ?? 0,
            luanhongUnlocked: Boolean(scene.luanhongUnlocked),
            mutedIds: mutedAll,
            topK: activeBudget.chronicleMaxItems,
            liveMessages: scene.messages ?? (Array.isArray(ctx.messages) ? ctx.messages : null),
          });
        }
        const directorConfig = { ...settings.director };
        if (features && !features.includes('relationship')) delete directorConfig.romanceMode;
        if (features && !features.includes('economy')) delete directorConfig.economyStyle;
        let annalsBuiltinWorldbook = null;
        let annalsWorldbookMode = null;
        let annalsFrequency = 'off';
        if (cid && ckey) {
          const wbBinding = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (wbBinding) {
            annalsWorldbookMode = wbBinding.mode || null;
            annalsFrequency = wbBinding.frequency || 'natural';
            if (allowCrossEraHistory && !binding?.originalWorld && wbBinding.mode === 'builtin_b2' && wbBinding.frequency !== 'off' && wbBinding.canonKey) {
              const lockedCanon = await store.getEraCanonByKey(wbBinding.canonKey);
              if (lockedCanon) {
                const lVis = evaluateLuanhongVisibility({
                  cardId: cid,
                  campusStage: scene.campusStage ?? 0,
                  explicitlyUnlocked: Boolean(scene.luanhongUnlocked),
                });
                annalsBuiltinWorldbook = compileCanonToWorldbook(lockedCanon, {
                  frequency: wbBinding.frequency,
                  allowCrossEraHistory,
                  originalWorld: Boolean(binding?.originalWorld),
                  cardId: cid,
                  luanhongSealed: cid === 'jinhe.modern.campus' && !lVis.canMentionName,
                  visibility: lVis,
                  unlockedSealedIds: wbBinding.unlockedSealedIds || [],
                });
              }
            }
          }
        }
        const telemetry = buildSceneContext({
          cardId: cid,
          stoneRecord,
          guestStoneRecords,
          binding,
          placeId: scene.placeId || '',
          placeName: scene.placeName || '',
          recentText: scene.recentText || '',
          directorConfig,
          campusStage: scene.campusStage ?? 0,
          luanhongUnlocked: Boolean(scene.luanhongUnlocked),
          capsules: allowCrossEraHistory ? settings.capsules || [] : [],
          chronicleItems: dedupeMemoryInjections(chronicleRecall.items || []),
          mutedEntityIds: mutedAll,
          pinnedEntityIds: scene.pinnedEntityIds || [],
          allowCrossEraHistory,
          memoryBudget: activeBudget,
          annalsBuiltinWorldbook,
          annalsWorldbookMode,
          annalsFrequency,
          annalsSeed: `${cid}::${ckey}::${scene.currentFloor ?? ctx.currentFloor ?? 0}`,
        });
        if (allowCrossEraHistory && binding?.injectEnabled !== false && !binding?.originalWorld && !telemetry.matchedItems?.length) {
          const shared=await crossCard.preview({cardId:cid,chatKey:ckey,branchKey:bkey});
          if(shared?.allowed && shared.promptText) {
            telemetry.promptText=[telemetry.promptText,shared.promptText].filter(Boolean).join('\n');
            telemetry.historyChars=shared.chars;
            telemetry.totalChars=telemetry.promptText.length;
            telemetry.estimatedTokens=Math.ceil(telemetry.totalChars/1.5);
            telemetry.matchedItems=shared.items.map(item=>({...item,entityId:item.id,kind:'same_era',sourceLabel:'同代公开旁读'}));
          }
        }
        // 叠加金河结构化记忆引擎 v2（有内容时按预算分层注入，空表或关闭模式严格 0 字）
        if (cid && ckey && scene.includeChronicles !== false && allowRecallByBehavior) {
          try {
            const liveStat = scene.statData || ctx.mvuStatData || ctx.statData || null;
            const liveMsgs = scene.messages ?? (Array.isArray(ctx.messages) ? ctx.messages : null);
            let rawVault = null;
            if (liveStat && typeof liveStat === 'object') {
              rawVault = await withVaultLock(`${cid}::${ckey}::${bkey}`, async () => {
                let currentVault = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
                const curFloor = scene.currentFloor ?? (Array.isArray(liveMsgs) && liveMsgs.length ? liveMsgs.length - 1 : ctx.currentFloor ?? 0);
                const curSwipe = Array.isArray(liveMsgs) && liveMsgs[curFloor] ? liveMsgs[curFloor].swipe_id ?? null : null;
                const diff = extractMvuDiffToVault(currentVault, liveStat, {
                  floor: curFloor,
                  swipeId: curSwipe,
                  recordUndo: false,
                  cardId: cid,
                  campusStage: scene.campusStage ?? ctx.campusStage ?? 0,
                  luanhongUnlocked: Boolean(scene.luanhongUnlocked ?? ctx.luanhongUnlocked),
                });
                if (diff.changes.length > 0 || !currentVault?.lastMvuSnapshot) {
                  if (sessionEpoch === epochAtStart) {
                    currentVault = diff.vault;
                    await store.saveMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey, vault: currentVault });
                  }
                }
                return currentVault;
              });
            } else {
              rawVault = await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey });
            }
            if (rawVault) {
              const vaultInj = buildVaultPromptInjection({
                vault: rawVault,
                budgetPreset: scopedMem.budgetPreset,
                maxChars: scopedMem.vaultMaxChars,
                presentActorNames: scene.presentActorNames || scene.presentActorIds || [],
                placeName: scene.placeName || '',
                recentText: scene.recentText || '',
                liveMessages: liveMsgs,
                cardId: cid,
                campusStage: scene.campusStage ?? 0,
                luanhongUnlocked: Boolean(scene.luanhongUnlocked),
              });
              if (vaultInj.promptText) {
                telemetry.promptText = [telemetry.promptText, vaultInj.promptText].filter(Boolean).join('\n');
                telemetry.chronicleChars = (telemetry.chronicleChars || 0) + vaultInj.totalChars;
                telemetry.totalChars = telemetry.promptText.length;
                telemetry.estimatedTokens = Math.ceil(telemetry.totalChars / 1.5);
                telemetry.vaultSummary = {
                  totalChars: vaultInj.totalChars,
                  estimatedTokens: vaultInj.estimatedTokens,
                  includedCount: vaultInj.included.length,
                  blockedByEarmusiCount: vaultInj.blockedByEarmusi.length,
                  hiddenByFloorOrSwipe: vaultInj.hiddenByFloorOrSwipe,
                };
              }
            }
          } catch {
            // 结构化记忆读取异常时静默降级，绝不阻断主对话
          }
        }
        telemetry.chronicleDegraded = Boolean(chronicleRecall.degraded);
        telemetry.usedEmbedding = Boolean(chronicleRecall.usedEmbedding);
        telemetry.usedReranker = Boolean(chronicleRecall.usedReranker);
        telemetry.extraModelRequests =
          (telemetry.usedEmbedding ? 1 : 0) + (telemetry.usedReranker ? 1 : 0);
        telemetry.memoryMode = effectiveBehavior.memoryMode;
        const liveNow = getSessionContext();
        const sessionDrifted =
          epochAtStart !== sessionEpoch ||
          (liveNow?.cardId && cid && liveNow.cardId !== cid) ||
          (liveNow?.chatKey && ckey && liveNow.chatKey !== ckey) ||
          (liveNow?.branchKey && bkey && liveNow.branchKey !== bkey);
        telemetry.stale = Boolean(sessionDrifted);
        if (!telemetry.stale) {
          lastTelemetry = telemetry;
        }
        return okResp(requestId, telemetry);
      },
    },

    atlas: {
      computeVoyage: (from, to, season) => computeVoyageRoute(from, to, season),
      cards: () => Object.values(CARD_REGISTRY),
      async load() {
        const data = await loadAtlasData();
        return okResp(null, data);
      },
      async computeFullVoyage(fromId, toId, season = '全部') {
        const atlas = await loadAtlasData();
        return okResp(null, computeFullVoyageRoute(atlas, fromId, toId, season));
      },
      async getLocalMapImageUrls({ requestId = null } = {}) {
        const settings = await store.getSettings();
        return okResp(requestId, { ...(settings.localMapImageUrls || {}) });
      },
      async getLocalMapNightImageUrls({ requestId = null } = {}) {
        const settings = await store.getSettings();
        return okResp(requestId, { ...(settings.localMapNightImageUrls || {}) });
      },
      async setLocalMapImageUrl({ mapId = '', url = '', variant = 'day' } = {}, { requestId = null } = {}) {
        const cleanId = String(mapId || '').trim().slice(0, 48);
        if (!cleanId || cleanId === '__proto__' || cleanId === 'constructor' || cleanId === 'prototype') {
          return errResp(requestId, 'BAD_CODE', '缺少有效的地图编号');
        }
        const isNight = String(variant || 'day').trim().toLowerCase() === 'night';
        const storeKey = isNight ? 'localMapNightImageUrls' : 'localMapImageUrls';
        const rawUrl = String(url || '').trim().replace(/\\/g, '/').slice(0, 600);
        if (rawUrl) {
          const safe =
            !rawUrl.startsWith('//') &&
            !/(?:^|\/)\.\.(?:\/|$)/.test(rawUrl) &&
            !/^(?:javascript|vbscript|file):/i.test(rawUrl) &&
            !/\.svg(?:[?#]|$)/i.test(rawUrl) &&
            !/svg\+xml/i.test(rawUrl) &&
            (/^(?:https?:\/\/|\/(?!\/))/i.test(rawUrl) || /^assets\/[A-Za-z0-9_.\-\/]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(rawUrl));
          if (!safe) {
            return errResp(requestId, 'UNSAFE_URL', '请输入合法的 http(s) 图床图片外链或站内图片路径（不支持 svg 或脚本协议）');
          }
        }
        const updated = await store.updateSettings((s) => {
          const map = s[storeKey] && typeof s[storeKey] === 'object' ? { ...s[storeKey] } : {};
          if (rawUrl) map[cleanId] = rawUrl;
          else delete map[cleanId];
          s[storeKey] = map;
          return s;
        });
        return okResp(requestId, { mapId: cleanId, variant: isNight ? 'night' : 'day', url: updated[storeKey]?.[cleanId] || '' });
      },
      async markExplored({ cardId, chatKey, branchKey = null, nodeId }, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await store.markExploredNode({
          cardId: cardId || ctx.cardId || 'none',
          chatKey: resolveScopedChatKey(chatKey, ctx) || 'standalone',
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
          nodeId,
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res.data);
      },
      async getOverlayState({
        cardId,
        chatKey,
        branchKey = null,
        creatorFullView = false,
        volumeIndex,
        campusStage,
        luanhongUnlocked,
      } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'jinhe.modern.county';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const [atlas, lmRes, chList, settings, wbBind, allCanons] = await Promise.all([
          loadAtlasData(),
          api.landmarks.resolve({ cardId: cid, chatKey: ckey, branchKey: bkey }),
          store.listChronicles({ cardId: cid, chatKey: ckey, branchAnchor: bkey, includeVoided: false }),
          store.getSettings(),
          store.getWorldbookBinding ? store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey }) : Promise.resolve(null),
          store.listEraCanons ? store.listEraCanons() : Promise.resolve([]),
        ]);
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const allowCrossEra = Boolean(effective.allowCrossEraHistory);
        const cardEra = getCardMeta(cid)?.era || (cid === 'jinhe.wasteland.torch' ? 'wasteland' : 'modern');
        let eraCanons = [];
        if (allowCrossEra && Array.isArray(allCanons) && allCanons.length > 0) {
          if (wbBind?.canonKey) {
            const bound = allCanons.find((c) => c.canonKey === wbBind.canonKey);
            if (bound) eraCanons = [bound];
          } else {
            eraCanons = allCanons.filter((c) => c.locked && c.targetEra === cardEra);
          }
        }
        const exploredNodeIds = settings.exploredNodesByChat?.[exploredScopeKey(cid, ckey, bkey)] || [];
        return okResp(
          null,
          buildAtlasOverlayState({
            atlas,
            cardId: cid,
            landmarks: lmRes.data || [],
            chronicles: chList || [],
            capsules: settings.capsules || [],
            eraCanons,
            allowCrossEraHistory: allowCrossEra,
            exploredNodeIds,
            creatorFullView,
            ...(volumeIndex !== undefined ? { volumeIndex } : {}),
            campusStage: campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          }),
        );
      },
      async search(params = {}) {
        const atlas = await loadAtlasData();
        return okResp(null, searchAtlasNodes({ atlas, ...params }));
      },
    },

    bubbles: {
      parse: (rawText) => parseJinheBubbleCards(rawText),
      stripMeta: (rawText) => stripJinheMetaBlocks(rawText),
      async listSealed({ cardId, chatKey, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const list = await store.listEffects({
          cardId: cardId || ctx.cardId || 'none',
          chatKey: resolveScopedChatKey(chatKey, ctx) || 'standalone',
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
          effectType: 'proposal_seal',
          status: 'committed',
        });
        return okResp(requestId, list.map((e) => e.entityId));
      },
      async listSealedMap({ cardId, chatKey, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const list = await store.listEffects({
          cardId: cardId || ctx.cardId || 'none',
          chatKey: resolveScopedChatKey(chatKey, ctx) || 'standalone',
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
          effectType: 'proposal_seal',
          status: 'committed',
        });
        const map = {};
        for (const e of list) {
          map[e.entityId] = e.termsFingerprint || '';
        }
        return okResp(requestId, map);
      },
      async confirmProposal(
        { cardId, chatKey, branchKey = null, proposal },
        { requestId = null } = {},
      ) {
        if (!proposal || !proposal.id) {
          return errResp(requestId, 'BAD_CODE', '缺少有效的契书提案编号');
        }
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const termsFingerprint = proposal.termsFingerprint || computeProposalFingerprint(proposal);
        const effRes = await store.recordEffect({
          cardId: cid,
          chatKey: ckey,
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
          effectType: 'proposal_seal',
          entityId: proposal.id,
          status: 'committed',
          txId: requestId || `seal_${Date.now().toString(36)}`,
          termsFingerprint,
        });
        if (!effRes.ok) {
          return errResp(requestId, effRes.error.code, effRes.error.message, false, effRes.error);
        }
        return okResp(requestId, {
          sealed: true,
          proposalId: proposal.id,
          termsFingerprint,
          action: proposal.action,
          effect: effRes.data,
        });
      },
    },

    media: {
      async registerPack(manifestOrUrl, { baseUrl = '', requestId = null } = {}) {
        try {
          let raw = manifestOrUrl;
          let inferredBase = baseUrl;
          if (typeof manifestOrUrl === 'string') {
            const url = manifestOrUrl.trim();
            if (!url) return errResp(requestId, 'MEDIA_PACK_URL_EMPTY', '图包索引地址为空');
            if (!/^(?:https?:\/\/|\/(?!\/))/i.test(url)) {
              return errResp(requestId, 'MEDIA_PACK_UNSAFE_URL', '图包索引地址仅允许 http(s):// 或同源相对路径');
            }
            const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch {} }, 10000) : null;
            let res;
            try {
              res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
            } finally {
              if (timer) clearTimeout(timer);
            }
            if (!res.ok) return errResp(requestId, 'MEDIA_PACK_FETCH_FAILED', `加载图包索引失败 (${res.status})`);
            const text = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
            if (text.length > 4 * 1024 * 1024) {
              return errResp(requestId, 'MEDIA_PACK_TOO_LARGE', '图包索引体积超过 4 MiB 上限');
            }
            raw = JSON.parse(text);
            if (!inferredBase && url.includes('/')) {
              inferredBase = url.slice(0, url.lastIndexOf('/'));
            }
          }
          const pack = mediaPackRegistry.register(raw, { baseUrl: inferredBase });
          if (typeof manifestOrUrl === 'string') {
            const trimmed = manifestOrUrl.trim();
            if (trimmed) {
              autoLoadedMediaPackUrls.add(trimmed);
              saveMediaPackUrl(trimmed);
            }
          }
          return okResp(requestId, {
            packId: pack.packId,
            cardId: pack.cardId,
            title: pack.title,
            baseUrl: pack.baseUrl,
            counts: pack.counts,
          });
        } catch (err) {
          return errResp(requestId, 'MEDIA_PACK_REGISTER_FAILED', err?.message || '图包注册失败');
        }
      },

      async ensureCardPacks({ cardId = '', requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = String(cardId || ctx?.cardId || '').trim();
        const builtin = BUILTIN_CARD_MEDIA_PACKS[cid] || [];
        const saved = readSavedMediaPackUrls();
        const urls = [...new Set([...builtin, ...saved])];
        const pending = [];
        for (const u of urls) {
          if (!u || autoLoadedMediaPackUrls.has(u)) continue;
          autoLoadedMediaPackUrls.add(u);
          pending.push(
            api.media.registerPack(u).catch(() => {
              autoLoadedMediaPackUrls.delete(u);
            }),
          );
        }
        if (pending.length) await Promise.all(pending);
        return okResp(requestId, mediaPackRegistry.list({}));
      },

      listPacks({ cardId = '', requestId = null } = {}) {
        return okResp(requestId, mediaPackRegistry.list({ cardId }));
      },

      queryPack(query = {}, { requestId = null } = {}) {
        return okResp(requestId, mediaPackRegistry.query(query));
      },

      pickPortrait(query = {}, { requestId = null } = {}) {
        return okResp(requestId, mediaPackRegistry.pick(query));
      },

      async getStatus({ requestId = null } = {}) {
        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        return okResp(requestId, {
          config: cfg,
          keyPresence: mediaSecretVault.getPresenceSummary(),
          legacyAdoptedAt: settings.legacyAdoptedAt || null,
        });
      },

      async configure(configPatch = {}, keysPatch = {}, { requestId = null } = {}) {
        const prev = (await store.getSettings()).mediaHub;
        const merged = normalizeMediaHubConfig({
          ...prev,
          ...configPatch,
          channels: { ...(prev?.channels || {}), ...(configPatch.channels || {}) },
          tasks: { ...(prev?.tasks || {}), ...(configPatch.tasks || {}) },
          cardProfiles: { ...(prev?.cardProfiles || {}), ...(configPatch.cardProfiles || {}) },
          aiRouter: { ...(prev?.aiRouter || {}), ...(configPatch.aiRouter || {}) },
          sceneSwitch: { ...(prev?.sceneSwitch || {}), ...(configPatch.sceneSwitch || {}) },
        });
        await store.updateSettings((s) => {
          s.mediaHub = merged;
          return s;
        });
        if (keysPatch?.channels && typeof keysPatch.channels === 'object') {
          for (const [cid, keyVal] of Object.entries(keysPatch.channels)) {
            if (typeof keyVal === 'string') mediaSecretVault.setChannelKey(cid, keyVal);
          }
        }
        if (keysPatch?.router && typeof keysPatch.router === 'object') {
          for (const [pid, keyVal] of Object.entries(keysPatch.router)) {
            if (typeof keyVal === 'string') mediaSecretVault.setRouterKey(pid, keyVal);
          }
        }
        return okResp(requestId, {
          config: merged,
          keyPresence: mediaSecretVault.getPresenceSummary(),
        });
      },

      async fetchChannelModels({ baseUrl = '', channelId = 'openai', apiKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const targetUrl = String(baseUrl || cfg.channels?.[channelId]?.base || '').trim();
        const key = String(apiKey || '').trim() || mediaSecretVault.getChannelKey(channelId);
        const res = await scribeAssistants.fetchModels(targetUrl, key);
        if (!res.ok) {
          return errResp(requestId, res.reason || 'FETCH_MODELS_FAILED', `拉取模型失败（${res.status || res.reason || '网络异常'}）`);
        }
        return okResp(requestId, { models: res.models, latencyMs: res.latencyMs });
      },

      async adoptLegacyCounty({ storageObj = null } = {}, { requestId = null } = {}) {
        const res = adoptLegacyCountyConfig({ storageObj, vault: mediaSecretVault });
        if (!res.adopted) {
          return errResp(requestId, 'NOT_FOUND', `未检测到可收编的《金河县的精神小妹们》旧配置（${res.reason}）`);
        }
        await store.updateSettings((s) => {
          s.mediaHub = res.config;
          s.legacyAdoptedAt = new Date().toISOString();
          return s;
        });
        return okResp(requestId, {
          adopted: true,
          stats: res.stats,
          config: res.config,
          keyPresence: mediaSecretVault.getPresenceSummary(),
        });
      },

      aspectRatios: ASPECT_RATIOS,

      async inspectCardSubjects(
        {
          cardId = null,
          campusStage = null,
          luanhongUnlocked = null,
          presentActorIds = null,
          placeName = null,
          stContext = null,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const stones = await store.listStones();
        const cid = cardId ?? ctx.cardId ?? null;
        const stage = campusStage ?? ctx.campusStage ?? 0;
        const unlocked = luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked);
        const actors = presentActorIds ?? ctx.presentActorIds ?? [];
        const place = placeName ?? ctx.placeName ?? '';
        const liveST = stContext || getSTContext();
        const data = extractCardSubjects(liveST, {
          cardId: cid,
          campusStage: stage,
          luanhongUnlocked: unlocked,
          presentActorIds: actors,
          placeName: place,
          stones,
        });
        return okResp(requestId, data);
      },

      async listStyles({ cardId = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const [settings, packs] = await Promise.all([store.getSettings(), store.listPacks()]);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const packAgg = aggregateEnabledPacks(packs, { cardId: cid });
        const merged = [];
        const seen = new Set();
        for (const st of cfg.styles || []) {
          if (!st?.id || seen.has(st.id)) continue;
          seen.add(st.id);
          merged.push({ ...st, source: 'builtin' });
        }
        for (const pst of packAgg.styles || []) {
          if (!pst?.id || seen.has(pst.id)) continue;
          seen.add(pst.id);
          merged.push({ ...pst, source: 'pack' });
        }
        return okResp(requestId, merged);
      },

      buildPrompt(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        return okResp(
          requestId,
          buildStudioPrompt({
            cardId: ctx.cardId || null,
            campusStage: ctx.campusStage ?? 0,
            luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
            ...params,
          }),
        );
      },

      async generateImage(
        {
          characterSubject = null,
          isPortrait = false,
          task = '',
          track = 'auto',
          channel = '',
          prompt = '',
          negativePrompt = '',
          width = null,
          height = null,
          steps = 28,
          scale = 6,
          seed = null,
          regenerateKey = null,
          requestId: paramRequestId = null,
          referenceImageBase64 = '',
          referenceStrength = null,
          referenceFidelity = null,
          referenceType = '',
          stContext = null,
          fetchImpl = null,
        } = {},
        { requestId = null } = {},
      ) {
        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const liveST = stContext || getSTContext();
        if (characterSubject) {
          const prepared = await api.characterStudio.applyFixedDna({ ...characterSubject, prompt });
          if (!prepared.ok) return prepared;
          prompt = prepared.data.prompt;
          if (prepared.data.reference) {
            referenceImageBase64 = prepared.data.reference.image;
            referenceType = referenceType || prepared.data.reference.type || 'character';
            referenceStrength = referenceStrength ?? prepared.data.reference.strength ?? 1;
            referenceFidelity = referenceFidelity ?? prepared.data.reference.fidelity ?? 1;
          }
        }
        const resolvedRefType = referenceType || 'character&style';
        const resolvedRefStrength = referenceStrength ?? 0.6;
        const resolvedRefFidelity = referenceFidelity ?? 0.6;
        const resolvedTask = task || (isPortrait || characterSubject ? 'portrait' : '');
        if (!channel) {
          channel =
            (resolvedTask && cfg.tasks?.[resolvedTask]?.channel) ||
            cfg.cardProfiles?.[getSessionContext().cardId]?.channel ||
            '';
        }
        const effectiveReqId = paramRequestId ?? requestId ?? null;
        if (referenceImageBase64) {
          const refHash = await sha256Hex(new TextEncoder().encode(referenceImageBase64));
          regenerateKey = (regenerateKey || effectiveReqId || '') + ':ref:' + refHash;
        }
        const res = await generateScheduledImage({
          track,
          channel,
          prompt,
          negativePrompt,
          width,
          height,
          steps,
          scale,
          seed,
          regenerateKey,
          requestId: effectiveReqId,
          referenceImageBase64,
          referenceStrength: resolvedRefStrength,
          referenceFidelity: resolvedRefFidelity,
          referenceType: resolvedRefType,
          config: cfg,
          vault: mediaSecretVault,
          stContext: liveST,
          fetchImpl,
        });
        if (!res.ok) {
          return errResp(requestId, res.code || 'MEDIA_ERROR', res.message || '生图失败');
        }
        await store.updateSettings((s) => {
          s.achievementMetrics = { ...(s.achievementMetrics || {}), imageGenerated: true };
          return s;
        });
        return okResp(requestId, res);
      },

      async saveGalleryItem(rawItem = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const rawImg = typeof rawItem?.imageUrl === 'string' ? rawItem.imageUrl.trim() : '';
        if (rawImg.startsWith('data:image/') && rawImg.length > MAX_GALLERY_DATA_URL_CHARS) {
          return errResp(requestId, 'MEDIA_TOO_LARGE', '单张内联图片超过 10 MiB 上限，已拒绝静默截断');
        }
        const item = normalizePortraitGalleryItem({
          ...rawItem,
          cardId: rawItem.cardId || ctx.cardId || 'global',
        });
        let storedItem = item;
        const embedded = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i.exec(item.imageUrl || '');
        if (embedded && item.imageUrl.length > MAX_GALLERY_INLINE_DATA_URL_CHARS) {
          const mimeType = embedded[1];
          const bytesBase64 = embedded[2];
          let bytes;
          if (typeof Buffer !== 'undefined') {
            bytes = new Uint8Array(Buffer.from(bytesBase64, 'base64'));
          } else {
            const bin = globalThis.atob(bytesBase64);
            bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          }
          const digest = await sha256Hex(bytes);
          const originalsKey = `${store.userSpace}::backupOriginals`;
          const curOriginals = (await store.driver.get('settings', originalsKey))?.assets || [];
          const nextAssets = curOriginals.filter((a) => a && a.id !== item.id);
          nextAssets.push({
            id: item.id,
            name: item.subjectName,
            mimeType,
            bytesBase64,
            sha256: digest,
          });
          await store.driver.put('settings', originalsKey, {
            userSpace: store.userSpace,
            assets: nextAssets,
          });
          item.originalSha256 = digest;
          item.originalAssetId = item.id;
          // 设置表仅存轻元数据指针，原件完整保存在 backupOriginals（listGallery 与 v4 备份自动无损回读）
          storedItem = { ...item, imageUrl: '' };
        }
        await store.updateSettings((s) => {
          const list = Array.isArray(s.portraitGallery) ? [...s.portraitGallery] : [];
          list.unshift(storedItem);
          s.portraitGallery = list.slice(0, 60);
          return s;
        });
        return okResp(requestId, item);
      },

      async listGallery({ cardId = null, subjectName = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const list = Array.isArray(settings.portraitGallery) ? settings.portraitGallery : [];
        const filtered = list.filter(it => (!cardId || it.cardId === cardId) &&
          (!subjectName || (it.mode === 'character' && it.subjectName === subjectName)));
        const needsHydrate = filtered.some((it) => it?.originalAssetId && !it.imageUrl);
        if (!needsHydrate) return okResp(requestId, filtered);
        const originalsKey = `${store.userSpace}::backupOriginals`;
        const assets = (await store.driver.get('settings', originalsKey))?.assets || [];
        const byId = new Map(assets.map((a) => [a.id, a]));
        const hydrated = filtered.map((it) => {
          if (it?.originalAssetId && !it.imageUrl) {
            const orig = byId.get(it.originalAssetId);
            if (orig?.mimeType && orig?.bytesBase64) {
              return { ...it, imageUrl: `data:${orig.mimeType};base64,${orig.bytesBase64}` };
            }
          }
          return it;
        });
        return okResp(requestId, hydrated);
      },

      async deleteGalleryItem(id, { requestId = null } = {}) {
        let removedAssetIds = [];
        let remainingAssetIds = new Set();
        await store.updateSettings((s) => {
          const prev = Array.isArray(s.portraitGallery) ? s.portraitGallery : [];
          const next = [];
          for (const it of prev) {
            if (it.id === id) {
              if (it.originalAssetId) removedAssetIds.push(it.originalAssetId);
            } else {
              next.push(it);
              if (it.originalAssetId) remainingAssetIds.add(it.originalAssetId);
            }
          }
          s.portraitGallery = next;
          return s;
        });
        const orphanIds = removedAssetIds.filter((aid) => !remainingAssetIds.has(aid));
        if (orphanIds.length > 0) {
          const originalsKey = `${store.userSpace}::backupOriginals`;
          const curOriginals = (await store.driver.get('settings', originalsKey))?.assets || [];
          const nextAssets = curOriginals.filter((a) => a && !orphanIds.includes(a.id));
          await store.driver.put('settings', originalsKey, {
            userSpace: store.userSpace,
            assets: nextAssets,
          });
        }
        return okResp(requestId, { deleted: true, id });
      },

      validateBinary(params = {}, { requestId = null } = {}) {
        const res = validateMediaBinary(params);
        if (!res.ok) return errResp(requestId, res.code, res.message);
        return okResp(requestId, res);
      },

      async importAsset(params = {}, { requestId = null } = {}) {
        const res = await importMediaAsset(params);
        if (!res.ok) return errResp(requestId, res.code, res.message);
        return okResp(requestId, res.asset);
      },

      createThumbnailSpec(originalAsset, opts = {}, { requestId = null } = {}) {
        const spec = createDerivedThumbnailSpec(originalAsset, opts);
        if (!spec) return errResp(requestId, 'BAD_CODE', '缺少合法的原件元数据');
        return okResp(requestId, spec);
      },

      resolveActorPortrait({ actor, assets = [], ownerId = 'local', stage = '', selectedAssetId = '' } = {}, { requestId = null } = {}) {
        return okResp(requestId, resolveActorMediaAsset(actor, assets, { ownerId, stage, selectedAssetId }));
      },

      previewFiveLevelStyle(levels = {}, { requestId = null } = {}) {
        return okResp(requestId, resolveFiveLevelStylePrompt(levels));
      },

      checkDeleteAsset(assetId, collections = {}, { requestId = null } = {}) {
        const res = canDeleteMediaAsset(assetId, collections);
        if (!res.ok) return errResp(requestId, res.code, res.message, false, { references: res.references });
        return okResp(requestId, res);
      },

      async verifyRestore(restoredEntries = [], { requestId = null } = {}) {
        return okResp(requestId, await verifyMediaBundleRestore(restoredEntries));
      },

      async listFloorIllustrations({ requestId = null } = {}) {
        const ctx = getSessionContext();
        const history = await store.listFloorIllustrations({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, { history });
      },

      async deleteFloorIllustration(floorId, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const history = await store.deleteFloorIllustration({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          floorId: Number(floorId),
        });
        return okResp(requestId, { deleted: true, history });
      },

      async generateFloorIllustration(
        { floorId = 0, mesText = '', track = 'auto', channel = '', regenerateKey = null, seed = null, fetchImpl = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanScene = scrubLuanhongLeak(
          String(mesText || '')
            .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
            .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220),
          vis,
        );

        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const liveST = getSTContext();

        const sceneStyleId = cfg.tasks?.scene?.style || cfg.cardProfiles?.[ctx.cardId]?.style || '';
        const activeStyle =
          (cfg.styles || []).find((s) => s.id === sceneStyleId) || DEFAULT_CARD_STYLES[sceneStyleId] || null;
        const resolvedChannel = channel || cfg.tasks?.scene?.channel || cfg.cardProfiles?.[ctx.cardId]?.channel || '';

        // 融入在场人物固定文字 DNA（最多取 2 位避免提示词过长）；仅单人在场且目标渠道支持时附带参考图
        const presentNames = [
          ...new Set(
            [...(ctx.presentActorNames || []), ...(ctx.presentActorIds || [])]
              .map((x) => String(x || '').trim())
              .filter((x) => x && x !== 'player'),
          ),
        ];
        let characterDna = '';
        let floorRef = null;
        if (presentNames.length > 0 && api.characterStudio?._loadStore) {
          const studioCid = api.characterStudio._resolveScopeId(ctx.cardId, ctx);
          const { data: studioData } = await api.characterStudio._loadStore(studioCid);
          const matchedRecords = [];
          for (const pName of presentNames) {
            const recKey = api.characterStudio._resolveRecordKey(studioData.records, `actor:${pName}`, pName);
            const rec = recKey ? studioData.records[recKey] : null;
            if (rec && !matchedRecords.includes(rec)) matchedRecords.push(rec);
          }
          const dnaParts = [];
          for (const rec of matchedRecords.slice(0, 2)) {
            if (rec.useCharTags === false || (rec.fanwork && (rec.fanTags?.character || rec.fanTags?.copyright))) continue;
            const tags = [rec.charTags?.appearance, rec.charTags?.body].filter(Boolean).join(', ');
            if (tags) dnaParts.push(tags);
          }
          characterDna = dnaParts.join(', ');
          const singlePresent = presentNames.length === 1 && matchedRecords.length === 1;
          const singleRec = singlePresent ? matchedRecords[0] : null;
          const refBlockedByLuanhong =
            singleRec &&
            !vis.canMentionName &&
            /(?:乱红|绯鸢|luanhong)/i.test(`${singleRec.name || ''} ${singleRec.actorKey || ''}`);
          if (singleRec?.dnaReference?.image && !refBlockedByLuanhong) {
            floorRef = singleRec.dnaReference;
          }
        }

        const isChannelReady = (cid) => {
          const c = cfg.channels?.[cid];
          if (!c) return false;
          if (cid === 'comfy' && c.useStProxy) return Boolean(c.base || c.comfyWorkflow);
          return Boolean(c.base);
        };
        const effectiveChannel =
          resolvedChannel && isChannelReady(resolvedChannel)
            ? resolvedChannel
            : MEDIA_CHANNELS.find((cid) => isChannelReady(cid)) || '';
        const canUseFloorRef = (() => {
          if (!floorRef || track === 'st_sd' || !cfg.enabled || !effectiveChannel) return false;
          const chCfg = cfg.channels?.[effectiveChannel];
          if (!chCfg?.base) return false;
          if (effectiveChannel === 'novel') {
            return /^nai-diffusion-(?:4-5|5)(?:-|$)/i.test(chCfg.model || 'nai-diffusion-4-5-full');
          }
          if (effectiveChannel === 'openai') {
            if (/wavespeed/i.test(chCfg.base) || /wavespeed[-_]?ai\//i.test(chCfg.model || '')) return false;
            if (chCfg.method === 'chat') return true;
            return !/^dall-e/i.test(chCfg.model || '');
          }
          return false;
        })();

        const built = buildStudioPrompt({
          cardId: ctx.cardId || null,
          campusStage: ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
          mode: 'scene',
          style: activeStyle,
          aspect: 'landscape',
          sceneNote: cleanScene || ctx.placeName || '金河剧情一幕',
          characterDna,
        });

        const act = beginAiActivity({
          label: `第 ${floorId} 楼绘卷`,
          phase: 'requesting',
          chatKey,
          cancelable: false,
        });
        const effRegenKey =
          regenerateKey || `floor_${floorId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const effSeed =
          seed !== null && seed !== undefined && Number.isInteger(Number(seed)) && Number(seed) >= 0
            ? Number(seed)
            : Math.floor(Math.random() * 2147483647);
        let res = null;
        try {
          res = await generateScheduledImage({
            track,
            channel: resolvedChannel,
            prompt: built?.prompt || cleanScene || 'cinematic eastern illustration',
            negativePrompt: built?.negativePrompt || '',
            width: 1024,
            height: 768,
            steps: 24,
            scale: 6,
            seed: effSeed,
            regenerateKey: effRegenKey,
            referenceImageBase64: canUseFloorRef ? floorRef.image : '',
            referenceType: canUseFloorRef ? floorRef.type || 'character' : 'character',
            referenceStrength: canUseFloorRef ? floorRef.strength ?? 1 : 0.6,
            referenceFidelity: canUseFloorRef ? floorRef.fidelity ?? 1 : 0.6,
            config: cfg,
            vault: mediaSecretVault,
            stContext: liveST,
            fetchImpl,
          });
        } finally {
          act.end();
        }
        if (!res?.ok) {
          return errResp(requestId, res?.code || 'MEDIA_ERROR', res?.message || '请先在「大中枢 → 立绘与场景」配置生图通道');
        }
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'STALE_SESSION', '生图期间已切换聊天或分支，已丢弃迟到绘卷防串聊');
        }
        const finalImageUrl = String(res.imageUrl || res.dataUrl || res.url || '').trim();
        if (!finalImageUrl) {
          return errResp(requestId, 'MEDIA_EMPTY_IMAGE', '本次生图未返回有效图片地址，已保留该楼层原有绘卷');
        }
        const item = {
          id: `fl_${floorId}_${Date.now()}`,
          floorId: Number(floorId),
          imageUrl: finalImageUrl,
          prompt: built?.prompt || '',
          caption: cleanScene.slice(0, 80),
          createdAt: Date.now(),
        };
        const history = await store.saveFloorIllustration({ cardId, chatKey, branchKey, item });
        return okResp(requestId, { item, history });
      },
    },

    characterStudio: {
      presets: PORTRAIT_PRESETS,
      themes: PORTRAIT_THEMES,
      emotions: PORTRAIT_EMOTIONS,
      visualGroups: CHARACTER_VISUAL_GROUPS,

      _resolveScopeId(cardId, ctx = getSessionContext()) {
        const st = getSTContext();
        const stChar = Array.isArray(st?.characters) ? st.characters[st.characterId] : null;
        const fallbackName = ctx?.cardName || stChar?.name || stChar?.data?.name || '';
        return resolveStudioCardScope(cardId || ctx?.cardId, fallbackName);
      },

      async _loadStore(cardId) {
        const cid = api.characterStudio._resolveScopeId(cardId);
        const key = `${store.userSpace}::${CHARACTER_STUDIO_KEY_PREFIX}${cid}`;
        const raw = await store.driver.get('settings', key);
        return { key, data: normalizeCharacterStudioStore(raw) };
      },

      async _saveStore(key, data) {
        await store.driver.put('settings', key, normalizeCharacterStudioStore(data));
      },

      async list({ cardId = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(cardId, ctx);
        const { data } = await api.characterStudio._loadStore(cid);
        const inspected = await api.media.inspectCardSubjects({ cardId: cid });
        const subjects = inspected?.ok ? inspected.data?.characters || [] : [];
        return okResp(requestId, { cardId: cid, ...buildStudioRoster(data, subjects) });
      },

      async manageRoster({ cardId = null, action, actorKeys, expected = [] } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(null, ctx);
        const scope = captureChatScope(ctx);
        const stale = () => errResp(requestId, 'STALE_SESSION', '会话已切换，请重新打开人物名册');
        const scopeMatches = (passedId, resolvedCid, liveCtx) => {
          if (!passedId || passedId === resolvedCid) return true;
          if (passedId === 'global' && !liveCtx?.cardId) return true;
          return false;
        };
        if (!scopeMatches(cardId, cid, ctx) || ctx.source === 'group_disabled' || !scope.isCurrent(ctx)) return stale();
        const keys = [...new Set(Array.isArray(actorKeys) ? actorKeys : [])];
        if (!['hide', 'restore', 'reset', 'delete'].includes(action) || !keys.length || !Array.isArray(expected) ||
            keys.some(key => !key || key !== normalizeActorKey(key))) {
          return errResp(requestId, 'BAD_ROSTER_ACTION', '请选择人物和有效操作');
        }
        const inspected = await api.media.inspectCardSubjects({ cardId: cid });
        if (!inspected?.ok) return errResp(requestId, 'ROSTER_UNAVAILABLE', '暂时无法核对人物来源，请稍后重试');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const live = getSessionContext();
        if (!scope.isCurrent(live) || api.characterStudio._resolveScopeId(null, live) !== cid || live.source === 'group_disabled') return stale();
        const roster = buildStudioRoster(data, inspected.data?.characters || []);
        const rows = action === 'restore' ? roster.hiddenActors : roster.characters;
        const byKey = new Map(rows.map(row => [row.actorKey, row]));
        const selected = keys.map(key => byKey.get(key));
        // 整批校验通过后才写入一次，防止部分成功或确认期间误删新生成的立绘。
        if (selected.some(row => !row) || expected.some(({ actorKey, name, updatedAt }) => {
          const row = byKey.get(actorKey);
          return !row || row.name !== name || row.updatedAt !== updatedAt;
        })) return errResp(requestId, 'ROSTER_CHANGED', '人物资料已变动，请刷新后重新选择');
        if (action === 'delete' && selected.some(row => !row.manual)) {
          return errResp(requestId, 'PROTECTED_ACTOR', '只能删除手动新增的人物。主角和自动识别的人物可以隐藏或重置。');
        }
        if (action === 'restore') {
          const chosen = new Set(keys);
          data.hiddenActors = data.hiddenActors.filter(row => !chosen.has(row.actorKey));
        } else if (action === 'hide') {
          data.hiddenActors.push(...selected.map(({ actorKey, name }) => ({ actorKey, name })));
        } else {
          for (const row of selected) {
            if (action === 'reset' && !row.automatic) {
              data.records[row.actorKey] = createBlankCharacterRecord(row.actorKey, row.name, row.role);
            } else {
              delete data.records[row.actorKey];
            }
          }
        }
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { action, count: keys.length });
      },

      async get({ cardId = null, actorKey = '', name = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = data.records[key] || createBlankCharacterRecord(key, name);
        return okResp(requestId, rec);
      },

      async saveProfile({ cardId = null, actorKey = '', patch = {} } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const profileScope = captureChatScope(ctx);
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey || patch.actorKey, patch.name);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const existing = data.records[key] || createBlankCharacterRecord(key, patch.name, patch.role);
        const merged = normalizeCharacterRecord({
          ...existing,
          ...patch,
          actorKey: key,
          charTags: patch.charTags ? { ...existing.charTags, ...patch.charTags, updatedAt: Date.now() } : existing.charTags,
          fanTags: patch.fanTags ? { ...existing.fanTags, ...patch.fanTags } : existing.fanTags,
          visualFields: patch.visualFields ? { ...existing.visualFields, ...patch.visualFields } : existing.visualFields,
          updatedAt: Date.now(),
        }, key);
        if (['packAvatarUrl', 'dnaReference', 'charTags'].some(k => Object.hasOwn(patch, k)) &&
            ((ctx.cardId && ctx.cardId !== cid) || !profileScope.isCurrent(getSessionContext()))) {
          return errResp(requestId, 'STALE_SESSION', '会话已切换，请重新选择人物');
        }
        if (patch.packAvatarUrl && !merged.packAvatarUrl) {
          return errResp(requestId, 'INVALID_AVATAR', '该图片没有可长期保存的图包地址');
        }
        if (patch.dnaReference && !merged.dnaReference) {
          return errResp(requestId, 'INVALID_REFERENCE', '参考图无效或过大，请重新选择');
        }
        data.records[key] = merged;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, merged);
      },

      async suggestDna({ cardId = null, actorKey = '', name = '', summary = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = (key && data.records[key]) || createBlankCharacterRecord(key || 'actor:tmp', name);
        const suggestion = extractLocalDnaSuggestion({
          name: rec.name || name,
          summary: summary || rec.summary,
          visualFields: rec.visualFields,
        });
        return okResp(requestId, suggestion);
      },

      async applyFixedDna({ cardId, actorKey, name, prompt } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(null, ctx);
        const scope = captureChatScope(ctx);
        const scopeMatches = (passedId, resolvedCid, liveCtx) => {
          if (!passedId || passedId === resolvedCid) return true;
          if (passedId === 'global' && !liveCtx?.cardId) return true;
          return false;
        };
        if (!scopeMatches(cardId, cid, ctx)) return errResp(requestId, 'STALE_SESSION', '请重新选择当前卡的人物');
        const { data } = await api.characterStudio._loadStore(cid);
        if (!scope.isCurrent(getSessionContext())) return errResp(requestId, 'STALE_SESSION', '聊天已切换，请重新选择人物');
        // 在场人物的序号会变动，按姓名匹配新档和旧档，避免沿用上一个人的特征。
        const raw = /^present_\d+$/.test(actorKey) && name ? 'present:' + name : normalizeActorKey(actorKey, name);
        const key = api.characterStudio._resolveRecordKey(data.records, raw, name);
        const rec = data.records[key];
        const match = rec && (!name || rec.name === name) ? rec : null;
        return okResp(requestId, { prompt: withFixedDna(prompt, match, ctx), reference: match?.dnaReference || null });
      },

      async buildPortraitPrompt(
        {
          cardId = null,
          actorKey = '',
          name = '',
          preset = 'halfbody',
          theme = 'default',
          emotion = 'auto',
          styleId = '',
          promptPresetId = '',
          outfitId = '',
          includeProtagonist = false,
          allowNsfwTheme = false,
          extraPrompt = '',
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        const { data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name) || rawKey;
        const rec = (key && data.records[key]) || createBlankCharacterRecord(key || 'actor:tmp', name);
        const protagonistRec = data.records[PROTAGONIST_ACTOR_KEY] || null;
        const stylesRes = await api.media.listStyles({ cardId: cid });
        const allStyles = stylesRes?.ok ? stylesRes.data || [] : [];
        const styleObj = allStyles.find((s) => s.id === styleId) || allStyles[0] || null;
        let built = buildCharacterPortraitPrompt({
          record: rec,
          cardId: cid,
          preset,
          theme,
          emotion,
          style: styleObj,
          outfitId,
          includeProtagonist: Boolean(includeProtagonist),
          allowNsfwTheme: Boolean(allowNsfwTheme),
          extraPrompt,
          recentContext: ctx.recentText || '',
          protagonistInfo: protagonistRec,
          campusStage: ctx.campusStage || 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        if (promptPresetId) {
          const pRes = await api.characterStudio.listPromptPresets();
          const foundPreset = (pRes?.data?.all || []).find((p) => p.id === promptPresetId);
          if (foundPreset) built = applyPromptPresetToPrompt(built, foundPreset);
        }
        return okResp(requestId, built);
      },

      async generatePortrait(
        {
          cardId = null,
          actorKey = '',
          name = '',
          preset = 'halfbody',
          theme = 'default',
          emotion = 'auto',
          styleId = '',
          promptPresetId = '',
          outfitId = '',
          aspect = '',
          includeProtagonist = false,
          allowNsfwTheme = false,
          extraPrompt = '',
          customPrompt = '',
          customNegative = '',
          track = 'auto',
          channel = '',
          regenerateKey = null,
          seed = -1,
          fetchImpl = null,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const scope = captureChatScope(ctx);
        const preLoaded = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(preLoaded.data.records, rawKey, name) || rawKey;
        const builtRes = await api.characterStudio.buildPortraitPrompt({
          cardId: cid,
          actorKey: key,
          name,
          preset,
          theme,
          emotion,
          styleId,
          promptPresetId,
          outfitId,
          includeProtagonist,
          allowNsfwTheme,
          extraPrompt,
        });
        const built = builtRes.data;
        const finalPrompt = withFixedDna(String(customPrompt || '').trim() || built.prompt, preLoaded.data.records[key], ctx);
        const finalNegative = String(customNegative || built.negativePrompt || '').trim();
        const finalAspect = aspect || built.aspect || 'portrait';
        const aspectDims =
          finalAspect === 'square'
            ? { width: 1024, height: 1024 }
            : finalAspect === 'landscape'
              ? { width: 1216, height: 832 }
              : { width: 832, height: 1216 };
        if (!scope.isCurrent(getSessionContext())) return errResp(requestId, 'STALE_SESSION', '会话已切换，已取消生图');
        const reference = preLoaded.data.records[key]?.dnaReference;
        const genRes = await api.media.generateImage(
          {
            prompt: finalPrompt,
            isPortrait: true,
            task: 'portrait',
            referenceImageBase64: reference?.image || '',
            referenceType: reference?.type || 'character',
            referenceStrength: reference?.strength ?? 1,
            referenceFidelity: reference?.fidelity ?? 1,
            negativePrompt: finalNegative,
            width: aspectDims.width,
            height: aspectDims.height,
            track,
            channel,
            seed,
            regenerateKey: regenerateKey || requestId || null,
            fetchImpl,
          },
          { requestId },
        );
        if (!genRes?.ok) return genRes;
        const imageUrl = String(genRes.data?.imageUrl || '').trim();
        if (!imageUrl) return errResp(requestId, 'MEDIA_EMPTY_IMAGE', '生图未返回有效图片');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!scope.isCurrent(getSessionContext())) return errResp(requestId, 'STALE_SESSION', '会话已切换，未写入图库');
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const { record: updated, added } = addCharacterPortrait(existing, {
          imageUrl,
          preset: built.preset,
          theme: built.theme,
          emotion: built.emotion,
          aspect: finalAspect,
          includeProtagonist: built.includeProtagonist,
          nsfw: built.nsfw,
          styleName: styleId || '',
          gen: {
            prompt: finalPrompt,
            negativePrompt: finalNegative,
            channel: genRes.data?.channel || channel || '',
            model: genRes.data?.model || '',
            width: genRes.data?.width || aspectDims.width,
            height: genRes.data?.height || aspectDims.height,
            steps: genRes.data?.steps || 0,
            cfgScale: genRes.data?.cfgScale || 0,
            seed: genRes.data?.seed ?? -1,
          },
        });
        if (!added) return errResp(requestId, 'IMAGE_NOT_SAVED', '图片过大或格式不支持，未写入图库，请调小出图尺寸');
        data.records[key] = updated;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: updated, portrait: added, track: genRes.data?.track || '', usedReference: Boolean(reference) });
      },

      async setCurrentPortrait({ cardId = null, actorKey = '', portraitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!data.records[key]) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        data.records[key] = setCurrentPortrait(data.records[key], portraitId);
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, data.records[key]);
      },

      async toggleRandomPool({ cardId = null, actorKey = '', portraitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!data.records[key]) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        data.records[key] = toggleRandomPoolPortrait(data.records[key], portraitId);
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, data.records[key]);
      },

      async deletePortrait({ cardId = null, actorKey = '', portraitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!data.records[key]) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        data.records[key] = removeCharacterPortrait(data.records[key], portraitId);
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, data.records[key]);
      },

      async getDisplayedPortrait({ cardId = null, actorKey = '', name = '', rng = Math.random } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        const cleanName = String(name || '').trim();
        const { data } = await api.characterStudio._loadStore(cid);
        const rec =
          (key && data.records[key]) ||
          (cleanName && data.records[`actor:${cleanName}`]) ||
          (cleanName && Object.values(data.records || {}).find((r) => r && r.name === cleanName)) ||
          null;
        if (!rec) return okResp(requestId, null);
        return okResp(requestId, resolveDisplayedPortrait(rec, { rng }));
      },

      // ── 二期：画师串与正负向命名预设 ──
      async listPromptPresets({ requestId = null } = {}) {
        const settings = await store.getSettings();
        const merged = mergePromptPresets(settings.characterPromptPresets);
        return okResp(requestId, {
          ...merged,
          activePresetId: typeof settings.characterActivePromptPresetId === 'string' ? settings.characterActivePromptPresetId : '',
        });
      },

      async savePromptPreset(rawPreset = {}, { requestId = null } = {}) {
        const item = normalizePromptPreset({ ...rawPreset, builtIn: false });
        if (!item) return errResp(requestId, 'BAD_PRESET', '请填写有效的预设名称');
        if (BUILT_IN_PROMPT_PRESETS.some((b) => b.id === item.id)) {
          return errResp(requestId, 'PRESET_READONLY', '内置预设不可覆盖，请另存为新名称');
        }
        let savedAll = null;
        await store.updateSettings((s) => {
          const prev = Array.isArray(s.characterPromptPresets) ? s.characterPromptPresets : [];
          const next = [item, ...prev.filter((x) => x && x.id !== item.id)].slice(0, 30);
          s.characterPromptPresets = next;
          savedAll = mergePromptPresets(next);
          return s;
        });
        return okResp(requestId, { preset: item, ...savedAll });
      },

      async deletePromptPreset({ id = '' } = {}, { requestId = null } = {}) {
        const cleanId = String(id || '').trim();
        if (!cleanId) return errResp(requestId, 'BAD_PRESET', '缺少预设编号');
        if (BUILT_IN_PROMPT_PRESETS.some((b) => b.id === cleanId)) {
          return errResp(requestId, 'PRESET_READONLY', '内置预设不可删除');
        }
        let savedAll = null;
        await store.updateSettings((s) => {
          const prev = Array.isArray(s.characterPromptPresets) ? s.characterPromptPresets : [];
          const next = prev.filter((x) => x && x.id !== cleanId);
          s.characterPromptPresets = next;
          if (s.characterActivePromptPresetId === cleanId) s.characterActivePromptPresetId = '';
          savedAll = mergePromptPresets(next);
          return s;
        });
        return okResp(requestId, savedAll);
      },

      async applyPromptPreset({ id = '', channel = '' } = {}, { requestId = null } = {}) {
        const listRes = await api.characterStudio.listPromptPresets();
        const all = listRes?.data?.all || [];
        const target = id ? all.find((p) => p.id === id) : null;
        if (id && !target) return errResp(requestId, 'NOT_FOUND', '未找到指定命名预设');
        await store.updateSettings((s) => {
          s.characterActivePromptPresetId = target ? target.id : '';
          return s;
        });
        let appliedChannel = '';
        if (target && channel && ['novel', 'openai', 'comfy', 'chatu8', 'baibai'].includes(channel)) {
          const curStatus = await api.media.getStatus();
          const prevCh = curStatus?.data?.config?.channels?.[channel] || {};
          await api.media.configure({
            channels: {
              [channel]: {
                ...prevCh,
                artistPrompt: target.artistPrompt,
                positivePrompt: target.positivePrompt,
                negativePrompt: target.negativePrompt,
              },
            },
          });
          appliedChannel = channel;
        }
        return okResp(requestId, { activePresetId: target ? target.id : '', preset: target, appliedChannel });
      },

      // ── 二期：近几楼正文外貌/穿搭差异提炼（文房副手 + 本地兜底） ──
      async extractVisualDiff(
        { cardId = null, actorKey = '', name = '', recentMessages = null, maxFloors = 6, slot = 'diaryClerk', stContext = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = data.records[key] || createBlankCharacterRecord(key, name);
        const charName = rec.name || name;

        let msgs = Array.isArray(recentMessages) ? recentMessages : null;
        if (!msgs) {
          const liveST = stContext || getSTContext();
          const rawChat = Array.isArray(liveST?.chat) ? liveST.chat : [];
          const limit = Math.max(1, Math.min(12, Number(maxFloors) || 6));
          msgs = rawChat
            .map((m, idx) => ({ floor: idx, text: String(m?.mes || m?.text || '').trim(), isSystem: Boolean(m?.is_system) }))
            .filter((m) => m.text && !m.isSystem)
            .slice(-limit);
        }
        if (!msgs.length) {
          return okResp(requestId, { mode: 'empty', reason: 'NO_RECENT_MESSAGES', candidates: [] });
        }

        const settings = await store.getSettings();
        const rawPromptMsgs = buildVisualDiffExtractionMessages({ characterName: charName, record: rec, recentMessages: msgs });
        const appliedDiff = applyFeaturePromptPreset(
          'portraitDiff',
          {
            system: rawPromptMsgs.find((m) => m.role === 'system')?.content || '',
            user: rawPromptMsgs.find((m) => m.role === 'user')?.content || '',
          },
          settings.promptBudgetCenter,
        );
        const promptMsgs = [
          { role: 'system', content: appliedDiff.system },
          { role: 'user', content: appliedDiff.user },
        ];
        const diffMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'portraitDiff');
        const trySlots = slot === 'chiefEditor' ? ['chiefEditor', 'diaryClerk'] : ['diaryClerk', 'chiefEditor'];
        let lastReason = 'UNCONFIGURED';
        for (const sName of trySlots) {
          try {
            const aiRes = await runRoutedCompletion('portraitDiff', sName, promptMsgs, settings.scribeAssistants, {
              timeoutMs: 18000,
              maxTokens: diffMaxTokens,
              temperature: 0.2,
            }, settings.aiRouter);
            if (aiRes?.ok && aiRes.text) {
              const candidates = parseVisualDiffCandidates(aiRes.text, rec, msgs, {
                campusStage: ctx.campusStage || 0,
                luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
              });
              return okResp(requestId, {
                mode: 'scribe',
                slot: sName,
                modelId: aiRes.modelId || '',
                candidates,
                scannedFloors: msgs.length,
              });
            }
            lastReason = aiRes?.reason || 'DEGRADED';
          } catch {
            lastReason = 'EXCEPTION';
          }
        }

        const localCandidates = extractLocalVisualDiffCandidates({
          characterName: charName,
          record: rec,
          recentMessages: msgs,
          campusStage: ctx.campusStage || 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        return okResp(requestId, {
          mode: 'local_fallback',
          reason: lastReason,
          candidates: localCandidates,
          scannedFloors: msgs.length,
        });
      },

      async applyVisualDiff({ cardId = null, actorKey = '', changes = [] } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const existing = data.records[key] || createBlankCharacterRecord(key, '');
        const { record: updated, appliedCount } = applyVisualDiffChanges(existing, changes);
        data.records[key] = updated;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: updated, appliedCount });
      },

      // ── 二期：单角色图库多选批量 ZIP 打包导出 ──
      async exportPortraitsZip({ cardId = null, actorKey = '', portraitIds = null, fetchImpl = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = data.records[key];
        if (!rec || !rec.portraits?.length) return errResp(requestId, 'EMPTY_GALLERY', '该人物暂无可导出的立绘');
        const zipRes = await buildCharacterGalleryZip({
          characterName: rec.name,
          actorKey: rec.actorKey,
          portraits: rec.portraits,
          selectedIds: Array.isArray(portraitIds) && portraitIds.length ? portraitIds : null,
          fetchImpl,
        });
        return okResp(requestId, zipRes);
      },

      _resolveRecordKey(records, rawKey, name = '') {
        if (!records || typeof records !== 'object') return rawKey;
        if (rawKey && records[rawKey]) return rawKey;
        if (rawKey && !rawKey.startsWith('actor:') && records[`actor:${rawKey}`]) return `actor:${rawKey}`;
        if (rawKey && rawKey.startsWith('actor:') && records[rawKey.slice(6)]) return rawKey.slice(6);
        const cleanName = String(name || (!rawKey?.includes(':') ? rawKey : '') || '').trim();
        if (cleanName) {
          const matches = Object.keys(records).filter((k) => String(records[k]?.name || '').trim() === cleanName);
          if (matches.length === 1) return matches[0];
        }
        return rawKey;
      },

      // ── 三期：角色轻量穿搭套组 ──
      async listOutfits({ cardId = null, actorKey = '', name = '', category = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const rec = data.records[key] || createBlankCharacterRecord(key, name);
        const listed = listCharacterOutfits(rec, { category });
        const mapOutfit = (o) => ({
          ...o,
          isFavorite: Boolean(o.favorite),
          prompt: [o.clothing, o.accessories, o.tags].filter(Boolean).join(', '),
        });
        const outfits = (listed.all || []).map(mapOutfit);
        return okResp(requestId, {
          actorKey: key,
          outfits,
          custom: (listed.custom || []).map(mapOutfit),
          builtIn: (listed.builtIn || []).map(mapOutfit),
          categories: listed.categories || [],
        });
      },

      async saveOutfit({ cardId = null, actorKey = '', name = '', outfit = {} } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const res = saveCharacterOutfit(existing, outfit);
        if (!res.ok) return errResp(requestId, 'BAD_OUTFIT', res.error || '保存穿搭套组失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },

      async deleteOutfit({ cardId = null, actorKey = '', name = '', outfitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key];
        if (!existing) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        const res = deleteCharacterOutfit(existing, outfitId);
        if (!res.ok) return errResp(requestId, 'OUTFIT_READONLY', res.error || '删除穿搭套组失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: res.record, outfits: listCharacterOutfits(res.record) });
      },

      async applyOutfit({ cardId = null, actorKey = '', name = '', outfitId = '', writeToVisualFields = false } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const res = applyCharacterOutfit(existing, outfitId, { writeToVisualFields: Boolean(writeToVisualFields) });
        if (!res.ok) return errResp(requestId, 'NOT_FOUND', res.error || '未找到该穿搭套组');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },

      async toggleOutfitFavorite({ cardId = null, actorKey = '', name = '', outfitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key];
        if (!existing) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        const res = toggleCharacterOutfitFavorite(existing, outfitId);
        if (!res.ok) return errResp(requestId, 'OUTFIT_READONLY', res.error || '切换收藏失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },

      async bindOutfitPreview({ cardId = null, actorKey = '', name = '', outfitId = '', imageId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key];
        if (!existing) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        const res = bindOutfitPreviewImage(existing, outfitId, imageId);
        if (!res.ok) return errResp(requestId, 'NOT_FOUND', res.error || '绑定衣柜定妆照失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },

      // ── 三期：万相人物卡与细察/私访浮窗直连立绘映射（含随机池轮换） ──
      async resolveActorPortraitMap({ cardId = null, rng = Math.random } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const { data } = await api.characterStudio._loadStore(cid);
        const byKey = {};
        const byName = {};
        for (const rec of Object.values(data.records || {})) {
          if (!rec || (!rec.packAvatarUrl && !rec.portraits?.length)) continue;
          const displayed = resolveDisplayedPortrait(rec, { rng });
          if (!displayed?.imageUrl) continue;
          const entry = {
            actorKey: rec.actorKey,
            name: rec.name,
            imageUrl: displayed.imageUrl,
            portrait: displayed,
            poolSize: rec.randomPoolIds?.length || 0,
          };
          byKey[rec.actorKey] = entry;
          if (rec.name) byName[rec.name] = entry;
        }
        return okResp(requestId, { byKey, byName });
      },
    },

    scroll: {
      categories: ACHIEVEMENT_CATEGORIES,

      async recordMetric(key, value = true, { requestId = null } = {}) {
        const cleanKey = String(key || '').trim();
        if (!cleanKey) return errResp(requestId, 'BAD_CODE', '缺少指标键名');
        await store.updateSettings((s) => {
          s.achievementMetrics = { ...(s.achievementMetrics || {}), [cleanKey]: value };
          return s;
        });
        return okResp(requestId, { key: cleanKey, value });
      },

      async achievements(
        { cardId = null, chatKey = null, branchKey = null, campusStage = null, luanhongUnlocked = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const [stones, chronicles, allChronicles, bindings, packs, settings] = await Promise.all([
          store.listStones(),
          store.listChronicles({ cardId: cid, chatKey: ckey, branchAnchor: bkey, includeVoided: false }),
          store.listChronicles({ includeVoided: true }),
          store.listBindings(),
          store.listPacks(),
          store.getSettings(),
        ]);
        const ownExploredIds = settings.exploredNodesByChat?.[exploredScopeKey(cid, ckey, bkey)] || [];
        const allExploredIds = Object.values(settings.exploredNodesByChat || {}).flat();
        const launcherSnap = worldLauncher?.listCards ? worldLauncher.listCards() : null;
        const installedCardIds = (launcherSnap?.entries || []).filter((e) => e.installed).map((e) => e.cardId);
        return okResp(
          requestId,
          evaluateCrossEraAchievements({
            stones,
            chronicles,
            allChronicles,
            capsules: settings.capsules || [],
            exploredCount: ownExploredIds.length,
            exploredIds: ownExploredIds,
            allExploredIds,
            bindings,
            timelineNodes: settings.timelineNodes || {},
            universes: settings.universes || {},
            packs,
            gallery: settings.portraitGallery || [],
            installedCardIds,
            settings,
            cardId: cid === 'none' ? null : cid,
            campusStage: campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          }),
        );
      },

      async build(
        { stoneSha256 = null, skin = 'paper', cardId = null, chatKey = null, branchKey = null, campusStage = null, luanhongUnlocked = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || null;
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const [stones, chronicles, allChronicles, bindings, packs, settings] = await Promise.all([
          store.listStones(),
          store.listChronicles({ cardId: cid, chatKey: ckey, branchAnchor: bkey, includeVoided: false }),
          store.listChronicles({ includeVoided: true }),
          store.listBindings(),
          store.listPacks(),
          store.getSettings(),
        ]);
        let stoneRecord = null;
        if (stoneSha256) {
          stoneRecord = await store.getStone(stoneSha256);
        } else if (cid && ckey) {
          const binding = await store.getBinding(cid, ckey, bkey);
          if (binding?.stoneSha256) stoneRecord = await store.getStone(binding.stoneSha256);
        }
        if (!stoneRecord && stones.length > 0) stoneRecord = stones[0];
        const ownExploredIds = settings.exploredNodesByChat?.[exploredScopeKey(cid || 'none', ckey, bkey)] || [];
        const allExploredIds = Object.values(settings.exploredNodesByChat || {}).flat();
        const launcherSnap = worldLauncher?.listCards ? worldLauncher.listCards() : null;
        const installedCardIds = (launcherSnap?.entries || []).filter((e) => e.installed).map((e) => e.cardId);
        const params = {
          stoneRecord,
          stones,
          chronicles,
          allChronicles,
          capsules: settings.capsules || [],
          exploredCount: ownExploredIds.length,
          exploredIds: ownExploredIds,
          allExploredIds,
          bindings,
          timelineNodes: settings.timelineNodes || {},
          universes: settings.universes || {},
          packs,
          gallery: settings.portraitGallery || [],
          installedCardIds,
          settings,
          skin,
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
        };
        const svgRes = buildChronicleScrollSvg(params);
        const html = buildChronicleScrollHtml(params);
        return okResp(requestId, { ...svgRes, html });
      },
    },

    sandbox: {
      rollEvent: (params) => okResp(null, rollCompositeEvent(params)),
      advance(params = {}, { requestId = null } = {}) {
        const res = runDualSpeedSandbox(params);
        return okResp(requestId, res);
      },
      preview(params = {}, { requestId = null } = {}) {
        const res = runDualSpeedSandbox({ ...params, preview: true });
        return okResp(requestId, res);
      },
      getSampleRules(presetKey = null, { requestId = null } = {}) {
        if (presetKey) {
          const preset = SANDBOX_SAMPLE_RULES[presetKey] || null;
          if (!preset) return errResp(requestId, 'NOT_FOUND', `未知沙盘样例规则：${presetKey}`);
          return okResp(requestId, JSON.parse(JSON.stringify(preset)));
        }
        return okResp(requestId, JSON.parse(JSON.stringify(SANDBOX_SAMPLE_RULES)));
      },
      async mergeMapOverlay({ atlas = null, customPlaces = [], layerId = 'county', volumeIndex = 1 } = {}, { requestId = null } = {}) {
        const data = atlas || (await loadAtlasData());
        return okResp(requestId, mergeCardOverlayPlaces({ atlas: data, customPlaces, layerId, volumeIndex }));
      },
      async suggestRoute({ atlas = null, fromId, toId, season = '全部' } = {}, { requestId = null } = {}) {
        const data = atlas || (await loadAtlasData());
        return okResp(requestId, suggestAdvisoryRoute({ atlas: data, fromId, toId, season }));
      },
    },

    ledger: {
      format: (minor, currencyId) => formatMinorAmount(minor, currencyId),
      async init(
        { cardId, chatKey, branchKey = null, currencyId = 'ancient_wen', initialAccounts = {}, initialAssets = [] },
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），插件仅提供试算，禁止由插件初始化正式账本', false, {
            conflict: { domain: 'economy', expectedAuthority: 'plugin', actualAuthority: rt.authority.economy },
          });
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (existing) => {
          // 仅空账可新建；重复初始化返回现状，严禁清空旧余额、产权、流水或回执
          if (existing) {
            return { ok: true, write: false, created: false, ledger: existing };
          }
          const fresh = createLedger({
            worldId: `${cid}:${ckey}`,
            branchId: bkey,
            currencyId,
            initialAccounts,
            initialAssets,
          });
          return { ok: true, write: true, created: true, ledger: fresh };
        });
        return okResp(requestId, res.ledger);
      },

      async get({ cardId, chatKey, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const rec = await store.getLedger(cid, ckey, bkey);
        return okResp(requestId, rec);
      },

      async preview(
        { cardId, chatKey, branchKey = null, snapshot = null, currencyId = 'modern_fen', action } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const rt = resolveCurrentRuntime(ctx);
        let baseLedger = null;
        if (snapshot && typeof snapshot === 'object') {
          baseLedger = snapshot.accounts
            ? JSON.parse(JSON.stringify(snapshot))
            : createLedger({
                worldId: `${cid}:${ckey}`,
                branchId: bkey,
                currencyId: snapshot.currencyId || currencyId,
                initialAccounts: snapshot.initialAccounts || { player: { balanceMinor: Number(snapshot.balanceMinor || 0) } },
                initialAssets: Array.isArray(snapshot.initialAssets) ? snapshot.initialAssets : [],
              });
        } else {
          const stored = await store.getLedger(cid, ckey, bkey);
          baseLedger = stored ? JSON.parse(JSON.stringify(stored)) : null;
        }
        if (!baseLedger) {
          return errResp(requestId, 'NOT_FOUND', '缺少可供试算的账本快照', false);
        }
        const sim = commitLedgerAction(baseLedger, action);
        if (!sim.ok) {
          const { code, message, retryable, ...extra } = sim.error;
          return errResp(requestId, code, message, Boolean(retryable), { ...extra, status: 'preview_rejected', authority: rt.authority.economy });
        }
        return okResp(requestId, {
          status: 'preview',
          authority: rt.authority.economy,
          actionId: action?.actionId || null,
          revision: sim.ledger.revision,
          receiptId: null,
          projectedAccounts: sim.ledger.accounts,
          projectedAssets: sim.ledger.assets,
          committed: false,
        });
      },

      async requestCardSettlement(
        { cardId, chatKey, branchKey = null, action, dispatcher, timeoutMs = 1500 } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const rt = resolveCurrentRuntime(ctx);
        if (rt.authority.economy !== 'card') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方不是角色卡（card），请改用对应归属入口', false, {
            conflict: { domain: 'economy', expectedAuthority: 'card', actualAuthority: rt.authority.economy },
          });
        }
        const actionId = typeof action?.actionId === 'string' ? action.actionId.trim() : '';
        if (!actionId) {
          return errResp(requestId, 'BAD_CODE', '卡侧结算请求必须提供非空 actionId', false);
        }
        const summary = JSON.stringify({
          kind: action.kind || '',
          payerId: action.payerId || '',
          payeeId: action.payeeId || '',
          amountMinor: Number(action.amountMinor || 0),
          assetId: action.assetId || '',
        });
        const table = getCardSettlementMap(cid, ckey, bkey);
        const existing = table.get(actionId);
        if (existing) {
          if (existing.summary !== summary) {
            return errResp(requestId, 'ID_REUSE_MISMATCH', `业务号 ${actionId} 已被用于不同内容，禁止重复提交`, false, {
              existingSummary: existing.summary,
              incomingSummary: summary,
            });
          }
          if (existing.status === 'confirmed') {
            return okResp(requestId, {
              status: 'confirmed',
              actionId,
              revision: existing.revision,
              receiptId: existing.receiptId,
              authority: 'card',
              replayed: true,
              settledCount: existing.settledCount,
            });
          }
          return okResp(requestId, {
            status: 'pending_confirmation',
            code: 'PENDING_CONFIRMATION',
            actionId,
            revision: null,
            receiptId: null,
            authority: 'card',
            requiresReconciliation: true,
            settledCount: existing.settledCount,
            message: '该笔业务仍在待核对中，请先读取卡侧回执，绝不执行第二次结算',
          });
        }

        const record = {
          actionId,
          summary,
          status: 'pending_confirmation',
          receiptId: null,
          revision: null,
          settledCount: 0,
          authorizedAt: Date.now(),
        };
        table.set(actionId, record);

        if (typeof dispatcher !== 'function') {
          return okResp(requestId, {
            status: 'pending_confirmation',
            code: 'PENDING_CONFIRMATION',
            actionId,
            revision: null,
            receiptId: null,
            authority: 'card',
            requiresReconciliation: true,
            settledCount: 0,
            message: '已登记待核对请求，等待卡侧返回回执',
          });
        }

        let timer = null;
        try {
          const raceRes = await Promise.race([
            Promise.resolve().then(() => dispatcher({ ...action, actionId })),
            new Promise((resolve) => {
              timer = setTimeout(() => resolve({ __timeout: true }), Math.max(10, Number(timeoutMs) || 1500));
            }),
          ]);
          if (timer) clearTimeout(timer);
          if (!raceRes || raceRes.__timeout || !raceRes.receiptId) {
            record.status = 'pending_confirmation';
            return okResp(requestId, {
              status: 'pending_confirmation',
              code: 'PENDING_CONFIRMATION',
              actionId,
              revision: null,
              receiptId: null,
              authority: 'card',
              requiresReconciliation: true,
              settledCount: record.settledCount,
              message: '卡侧回执超时，当前显示待核对；恢复后请读取回执核销，切勿重复扣款',
            });
          }
          record.status = 'confirmed';
          record.receiptId = String(raceRes.receiptId);
          record.revision = Number.isFinite(Number(raceRes.revision)) ? Number(raceRes.revision) : 1;
          record.settledCount = 1;
          return okResp(requestId, {
            status: 'confirmed',
            actionId,
            revision: record.revision,
            receiptId: record.receiptId,
            authority: 'card',
            replayed: false,
            settledCount: record.settledCount,
          });
        } catch {
          if (timer) clearTimeout(timer);
          record.status = 'pending_confirmation';
          return okResp(requestId, {
            status: 'pending_confirmation',
            code: 'PENDING_CONFIRMATION',
            actionId,
            revision: null,
            receiptId: null,
            authority: 'card',
            requiresReconciliation: true,
            settledCount: record.settledCount,
            message: '卡侧通道中断，交易处于待核对状态，请待恢复后核查回执',
          });
        }
      },

      async reconcileCardReceipt(
        { cardId, chatKey, branchKey = null, receipt } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const actionId = typeof receipt?.actionId === 'string' ? receipt.actionId.trim() : '';
        const receiptId = typeof receipt?.receiptId === 'string' ? receipt.receiptId.trim() : '';
        if (!actionId || !receiptId) {
          return errResp(requestId, 'BAD_CODE', '卡侧回执缺少合法的 actionId 或 receiptId', false);
        }
        const table = getCardSettlementMap(cid, ckey, bkey);
        const existing = table.get(actionId);
        if (!existing) {
          return errResp(requestId, 'UNAUTHORIZED_ACTION', `拒绝未授权业务号 ${actionId} 的回执`, false, { actionId });
        }
        if (existing.status === 'confirmed') {
          if (existing.receiptId !== receiptId) {
            return errResp(requestId, 'ID_REUSE_MISMATCH', `业务号 ${actionId} 回执编号冲突`, false, {
              existingReceiptId: existing.receiptId,
              incomingReceiptId: receiptId,
            });
          }
          return okResp(requestId, {
            status: 'confirmed',
            actionId,
            revision: existing.revision,
            receiptId: existing.receiptId,
            authority: 'card',
            reconciled: true,
            replayed: true,
            settledCount: existing.settledCount,
          });
        }
        existing.status = 'confirmed';
        existing.receiptId = receiptId;
        existing.revision = Number.isFinite(Number(receipt.revision)) ? Number(receipt.revision) : 1;
        existing.settledCount = 1;
        return okResp(requestId, {
          status: 'confirmed',
          actionId,
          revision: existing.revision,
          receiptId: existing.receiptId,
          authority: 'card',
          reconciled: true,
          replayed: false,
          settledCount: existing.settledCount,
        });
      },

      async getCardSettlementStatus(
        { cardId, chatKey, branchKey = null, actionId } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const cleanId = typeof actionId === 'string' ? actionId.trim() : '';
        const table = getCardSettlementMap(cid, ckey, bkey);
        const rec = cleanId ? table.get(cleanId) || null : null;
        return okResp(requestId, rec ? { ...rec } : null);
      },

      parseMajorAmount(rawMajor, currencyId = 'modern_fen', { requestId = null } = {}) {
        const res = parseMajorAmountToMinor(rawMajor, currencyId);
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, { amountMinor: res.amountMinor, currencyId: res.currencyId });
      },

      async lookupReceipt({ cardId, chatKey, branchKey = null, actionId } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const current = await store.getLedger(cid, ckey, bkey);
        if (!current) return okResp(requestId, null);
        return okResp(requestId, lookupLedgerReceipt(current, actionId));
      },

      async reverse(
        { cardId, chatKey, branchKey = null, originalActionId, actionId, baseRevision = undefined, memo = '' } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），禁止插件直接冲正', false);
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (current) => {
          if (!current) {
            return { ok: false, write: false, error: { code: 'NOT_FOUND', message: '当前会话尚未初始化通用账本' } };
          }
          const r = reverseLedgerAction(current, { originalActionId, actionId, baseRevision, memo });
          if (!r.ok) return { ok: false, write: false, error: r.error };
          return {
            ok: true,
            write: !r.idempotentHit,
            idempotentHit: r.idempotentHit,
            receipt: r.receipt,
            ledger: r.ledger,
          };
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message, Boolean(res.error.retryable));
        return okResp(requestId, {
          status: 'confirmed',
          actionId: res.receipt.actionId,
          receiptId: `${res.receipt.actionId}@r${res.receipt.revision}`,
          idempotentHit: res.idempotentHit,
          revision: res.ledger.revision,
          receipt: res.receipt,
          ledger: res.ledger,
        });
      },

      async commit({ cardId, chatKey, branchKey = null, action }, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），插件仅提供试算，禁止直接扣款入账', false, {
            conflict: { domain: 'economy', expectedAuthority: 'plugin', actualAuthority: rt.authority.economy },
          });
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (current) => {
          if (!current) {
            return {
              ok: false,
              write: false,
              error: { code: 'NOT_FOUND', message: '当前会话尚未初始化通用账本', retryable: false },
            };
          }
          const r = commitLedgerAction(current, action);
          if (!r.ok) {
            return { ok: false, write: false, error: r.error };
          }
          return {
            ok: true,
            write: !r.idempotentHit,
            idempotentHit: r.idempotentHit,
            receipt: r.receipt,
            ledger: r.ledger,
          };
        });
        if (!res.ok) {
          const { code, message, retryable, ...extra } = res.error;
          return errResp(requestId, code, message, Boolean(retryable), extra);
        }
        return okResp(requestId, {
          status: 'confirmed',
          actionId: res.receipt?.actionId || action?.actionId || null,
          receiptId: res.receipt?.receiptId || res.receipt?.actionId || null,
          idempotentHit: res.idempotentHit,
          revision: res.ledger.revision,
          receipt: res.receipt,
          ledger: res.ledger,
        });
      },

      async rollback(
        { cardId, chatKey, branchKey = null, targetRevision, baseRevision = undefined },
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），禁止插件回滚卡侧正式账本', false, {
            conflict: { domain: 'economy', expectedAuthority: 'plugin', actualAuthority: rt.authority.economy },
          });
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (current) => {
          if (!current) {
            return {
              ok: false,
              write: false,
              error: { code: 'NOT_FOUND', message: '当前会话尚未初始化通用账本', retryable: false },
            };
          }
          const r = rollbackLedgerToRevision(current, targetRevision, { baseRevision });
          if (!r.ok) {
            return { ok: false, write: false, error: r.error };
          }
          return { ok: true, write: true, ledger: r.ledger };
        });
        if (!res.ok) {
          const { code, message, retryable, ...extra } = res.error;
          return errResp(requestId, code, message, Boolean(retryable), extra);
        }
        return okResp(requestId, res.ledger);
      },
    },

    bonds: {
      async upsert(rawBond = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const bkey = rawBond.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const norm = normalizeBondRecord({
          ...rawBond,
          cardId: rawBond.cardId || ctx.cardId || 'none',
          chatKey: resolveScopedChatKey(rawBond.chatKey, ctx) || 'standalone',
        });
        norm.branchKey = bkey;
        if (!norm.id) return errResp(requestId, 'BAD_CODE', '人物羁绊记录缺少稳定 id');
        const saved = await store.putBond(norm);
        return okResp(requestId, saved);
      },

      async list({ cardId = null, chatKey = null, branchKey = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const list = await store.listBonds({
          cardId: cardId ?? ctx.cardId ?? 'none',
          chatKey: resolveScopedChatKey(chatKey, ctx) ?? 'standalone',
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, list);
      },

      async inspectScene({ cardId = null, chatKey = null, branchKey = null, presentIds = [] } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const list = await store.listBonds({
          cardId: cardId ?? ctx.cardId ?? 'none',
          chatKey: resolveScopedChatKey(chatKey, ctx) ?? 'standalone',
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
        });
        return okResp(requestId, {
          onionSlices: buildOnionBondSlice(list, presentIds),
          sparks: detectShurabaSparks(list),
        });
      },

      async upsertDirected(rawRel = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = rawRel.cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(rawRel.chatKey, ctx) || 'standalone';
        const bkey = rawRel.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const norm = normalizeDirectedRelation({ ...rawRel, cardId: cid, chatKey: ckey, branchKey: bkey });
        if (!norm.ok) return errResp(requestId, norm.error.code, norm.error.message);
        const scopedKey = `${store.userSpace}::directed_relations:${cid}:${ckey}:${bkey}`;
        const legacyKey = `directed_relations:${cid}:${ckey}:${bkey}`;
        const list = (await store.driver.get('settings', scopedKey)) || (await store.driver.get('settings', legacyKey)) || [];
        const next = list.filter((r) => r.id !== norm.relation.id);
        next.push(norm.relation);
        await store.driver.put('settings', scopedKey, next);
        return okResp(requestId, norm.relation);
      },

      async listDirected(
        { cardId = null, chatKey = null, branchKey = null, fromId = null, toId = null, includeHidden = false } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) ?? 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const scopedKey = `${store.userSpace}::directed_relations:${cid}:${ckey}:${bkey}`;
        const list = (await store.driver.get('settings', scopedKey)) || (await store.driver.get('settings', `directed_relations:${cid}:${ckey}:${bkey}`)) || [];
        return okResp(requestId, queryDirectedRelations(list, { fromId, toId, includeHidden }));
      },

      async searchDirected(
        { cardId = null, chatKey = null, branchKey = null, query = '', includeHidden = false } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) ?? 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const scopedKey = `${store.userSpace}::directed_relations:${cid}:${ckey}:${bkey}`;
        const list = (await store.driver.get('settings', scopedKey)) || (await store.driver.get('settings', `directed_relations:${cid}:${ckey}:${bkey}`)) || [];
        return okResp(requestId, queryDirectedRelations(list, { query, includeHidden }));
      },

      async buildGraph(
        { snapshot = {}, cardId = null, chatKey = null, branchKey = null, protagonistName = '你', includeHidden = false } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) ?? 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const scopedKey = `${store.userSpace}::directed_relations:${cid}:${ckey}:${bkey}`;
        const directedRelations = (await store.driver.get('settings', scopedKey)) || (await store.driver.get('settings', `directed_relations:${cid}:${ckey}:${bkey}`)) || [];
        return okResp(
          requestId,
          buildRelationGraphData(snapshot, { protagonistName, directedRelations, includeHidden }),
        );
      },

      async searchGraph(
        { snapshot = {}, cardId = null, chatKey = null, branchKey = null, query = '', protagonistName = '你' } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) ?? 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const scopedKey = `${store.userSpace}::directed_relations:${cid}:${ckey}:${bkey}`;
        const directedRelations = (await store.driver.get('settings', scopedKey)) || (await store.driver.get('settings', `directed_relations:${cid}:${ckey}:${bkey}`)) || [];
        const graph = buildRelationGraphData(snapshot, { protagonistName, directedRelations, includeHidden: false });
        return okResp(requestId, searchRelationGraph(graph, query));
      },
    },

    pawnshop: {
      async inspect(
        { cardId = null, chatKey = null, branchKey = null, campusStage = 0, luanhongUnlocked = false } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || null;
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const [stones, chronicles] = await Promise.all([
          store.listStones(),
          store.listChronicles({ cardId: cid, chatKey: ckey, branchAnchor: bkey, includeVoided: false }),
        ]);
        return okResp(
          requestId,
          buildPawnshopInventory({
            cardId: cid,
            campusStage,
            luanhongUnlocked,
            stones,
            chronicles,
          }),
        );
      },
    },

    packs: {
      async install(rawPack, { requestId = null } = {}) {
        const check = validateJinhePack(rawPack);
        if (!check.ok) {
          await store.updateSettings((s) => {
            s.achievementMetrics = { ...(s.achievementMetrics || {}), packRejected: true };
            return s;
          });
          return errResp(requestId, check.error.code, check.error.message, false, check.error);
        }
        const saved = await store.putPack(check.data);
        return okResp(requestId, saved);
      },

      async list({ requestId = null } = {}) {
        return okResp(requestId, await store.listPacks());
      },

      async toggle(packId, enabled, { requestId = null } = {}) {
        const list = await store.listPacks();
        const found = list.find((p) => p.packId === packId);
        if (!found) return errResp(requestId, 'NOT_FOUND', `未找到扩展包：${packId}`);
        const updated = await store.putPack({ ...found, enabled: Boolean(enabled) });
        return okResp(requestId, updated);
      },

      listOfficialDemos({ requestId = null } = {}) {
        return okResp(requestId, OFFICIAL_DEMO_PACKS);
      },

      async installOfficialDemo(packId, { requestId = null } = {}) {
        const demo = OFFICIAL_DEMO_PACKS.find((p) => p.packId === packId);
        if (!demo) return errResp(requestId, 'NOT_FOUND', `未找到内置示范包：${packId}`);
        const check = validateJinhePack(demo);
        if (!check.ok) return errResp(requestId, check.error.code, check.error.message, false, check.error);
        const saved = await store.putPack(check.data);
        return okResp(requestId, saved);
      },

      async getActiveContent({ cardId = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const packs = await store.listPacks();
        return okResp(requestId, aggregateEnabledPacks(packs, { cardId: cid }));
      },

      async exportCustomPack(draft = {}, { requestId = null } = {}) {
        const res = buildCustomPackJson(draft);
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message, false, res.error);
        await store.updateSettings((s) => {
          s.achievementMetrics = { ...(s.achievementMetrics || {}), packExported: true };
          return s;
        });
        return okResp(requestId, res.data);
      },

      async remove(packId, { requestId = null } = {}) {
        return okResp(requestId, await store.deletePack(packId));
      },
    },

    sound: {
      async setEnabled(enabled) {
        cachedSoundEnabled = Boolean(enabled);
        await store.updateSettings((s) => {
          s.soundEnabled = cachedSoundEnabled;
          return s;
        });
        return okResp(null, { soundEnabled: cachedSoundEnabled });
      },
      play: (kind) => soundBus.play(kind),
      suspend: () => soundBus.suspend(),
      dispose: () => soundBus.dispose(),
    },

    launcher: {
      listCards({ currentCardId = null, currentChatId = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const data = worldLauncher.listCards({
          currentCardId: currentCardId ?? ctx?.cardId ?? null,
          currentChatId: currentChatId ?? ctx?.rawChatId ?? null,
        });
        return okResp(requestId, data);
      },

      async enterCard({ cardId } = {}, { requestId = null } = {}) {
        const res = await worldLauncher.enterCard(cardId);
        if (!res.ok) return errResp(requestId, res.code || 'LAUNCHER_ERROR', res.message || '切换角色卡失败');
        return okResp(requestId, res.data);
      },

      async startNewChat({ cardId } = {}, { requestId = null } = {}) {
        const res = await worldLauncher.startNewChat(cardId);
        if (!res.ok) return errResp(requestId, res.code || 'LAUNCHER_ERROR', res.message || '开启新存档失败');
        return okResp(requestId, res.data);
      },

      async listPastChats({ cardId } = {}, { requestId = null } = {}) {
        const res = await worldLauncher.listPastChats(cardId);
        if (!res.ok) return errResp(requestId, res.code || 'LAUNCHER_ERROR', res.message || '读取历史存档失败');
        return okResp(requestId, res.data);
      },

      async deleteChat(params = {}, { requestId = null } = {}) {
        const res = await worldLauncher.deleteChat(params);
        if (!res.ok) return errResp(requestId, res.code || 'LAUNCHER_ERROR', res.message || '删除存档失败');
        return okResp(requestId, res.data);
      },

      async openChat({ cardId, chatId } = {}, { requestId = null } = {}) {
        const res = await worldLauncher.openChat(cardId, chatId);
        if (!res.ok) return errResp(requestId, res.code || 'LAUNCHER_ERROR', res.message || '切换历史存档失败');
        return okResp(requestId, res.data);
      },
    },

    multiverse: {
      async touchNode(
        { cardId = null, chatKey = null, branchKey = null, rawChatId = null, lineage = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) {
          return errResp(requestId, 'WRONG_SESSION', '缺少卡片或聊天标识，无法登记时空节点');
        }
        const scopeKey = makeTimelineNodeKey(cid, ckey, bkey);
        const now = Date.now();
        let savedNode = null;
        await store.updateSettings((s) => {
          const map = { ...(s.timelineNodes || {}) };
          const prev = map[scopeKey] ? normalizeTimelineNode(map[scopeKey]) : null;
          const lin = lineage || ctx.lineage || null;
          const next = normalizeTimelineNode({
            ...(prev || {}),
            cardId: cid,
            chatKey: ckey,
            branchKey: bkey,
            rawChatId: rawChatId ?? ctx.rawChatId ?? prev?.rawChatId ?? '',
            rootChatUid: lin?.rootChatUid || prev?.rootChatUid || ckey,
            parentBranchKey: lin?.parentBranchKey ?? prev?.parentBranchKey ?? null,
            forkedAt: lin?.forkedAt ?? prev?.forkedAt ?? null,
            firstSeenAt: prev?.firstSeenAt || now,
            lastSeenAt: now,
          });
          if (next) {
            map[scopeKey] = next;
            savedNode = next;
          }
          s.timelineNodes = map;
          return s;
        });
        return okResp(requestId, savedNode);
      },

      async updateNode(
        { cardId = null, chatKey = null, branchKey = null, label, note, archived } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey) {
          return errResp(requestId, 'WRONG_SESSION', '缺少卡片或聊天标识，无法更新时空节点');
        }
        const scopeKey = makeTimelineNodeKey(cid, ckey, bkey);
        const now = Date.now();
        let savedNode = null;
        await store.updateSettings((s) => {
          const map = { ...(s.timelineNodes || {}) };
          const prev = map[scopeKey] ? normalizeTimelineNode(map[scopeKey]) : null;
          const lin = ctx.cardId === cid && ctx.chatKey === ckey && (ctx.branchKey || DEFAULT_BRANCH_KEY) === bkey ? ctx.lineage : null;
          const next = normalizeTimelineNode({
            ...(prev || {}),
            cardId: cid,
            chatKey: ckey,
            branchKey: bkey,
            rawChatId: prev?.rawChatId || (ctx.chatKey === ckey ? ctx.rawChatId || '' : ''),
            rootChatUid: prev?.rootChatUid || lin?.rootChatUid || ckey,
            parentBranchKey: prev?.parentBranchKey ?? lin?.parentBranchKey ?? null,
            forkedAt: prev?.forkedAt ?? lin?.forkedAt ?? null,
            label: label !== undefined ? label : prev?.label || '',
            note: note !== undefined ? note : prev?.note || '',
            archived: typeof archived === 'boolean' ? archived : Boolean(prev?.archived),
            firstSeenAt: prev?.firstSeenAt || now,
            lastSeenAt: now,
          });
          if (next) {
            map[scopeKey] = next;
            savedNode = next;
          }
          s.timelineNodes = map;
          return s;
        });
        return okResp(requestId, savedNode);
      },

      async getTree({ cardId = null, includeArchived = true } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const [settings, bindings, stones] = await Promise.all([
          store.getSettings(),
          store.listBindings(),
          store.listStones(),
        ]);
        const currentScopeKey =
          ctx.cardId && ctx.chatKey
            ? makeTimelineNodeKey(ctx.cardId, ctx.chatKey, ctx.branchKey || DEFAULT_BRANCH_KEY)
            : null;
        const tree = buildTimelineTree(settings.timelineNodes || {}, {
          cardId: cardId || null,
          includeArchived,
          bindings,
          stones,
          exploredNodesByChat: settings.exploredNodesByChat || {},
          currentScopeKey,
        });
        return okResp(requestId, tree);
      },

      async listUniverses({ includeArchived = true } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const [settings, bindings, stones, chronicles] = await Promise.all([
          store.getSettings(),
          store.listBindings(),
          store.listStones(),
          store.listChronicles({ includeVoided: false }),
        ]);
        const currentScopeKey =
          ctx.cardId && ctx.chatKey
            ? makeTimelineNodeKey(ctx.cardId, ctx.chatKey, ctx.branchKey || DEFAULT_BRANCH_KEY)
            : null;
        const list = Object.values(settings.universes || {})
          .map((u) =>
            buildUniverseSummary(u, {
              nodesMap: settings.timelineNodes || {},
              bindings,
              stones,
              exploredNodesByChat: settings.exploredNodesByChat || {},
              chronicles,
              currentScopeKey,
            }),
          )
          .filter((u) => u && (includeArchived || !u.archived))
          .sort((a, b) => {
            if (a.archived !== b.archived) return a.archived ? 1 : -1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
          });
        return okResp(requestId, list);
      },

      async createUniverse({ name, note = '', primaryStoneSha256 = null } = {}, { requestId = null } = {}) {
        const id = `univ_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const norm = normalizeUniverse({
          id,
          name,
          note,
          primaryStoneSha256: primaryStoneSha256 || null,
          archived: false,
          members: {},
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        if (!norm) {
          return errResp(requestId, 'BAD_CODE', '宇宙名称不能为空');
        }
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      async updateUniverse(
        { universeId, name, note, primaryStoneSha256, archived } = {},
        { requestId = null } = {},
      ) {
        const settings = await store.getSettings();
        const existing = settings.universes?.[universeId];
        if (!existing) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        const norm = normalizeUniverse({
          ...existing,
          name: name !== undefined ? name : existing.name,
          note: note !== undefined ? note : existing.note,
          primaryStoneSha256: primaryStoneSha256 !== undefined ? primaryStoneSha256 : existing.primaryStoneSha256,
          archived: typeof archived === 'boolean' ? archived : existing.archived,
          updatedAt: Date.now(),
        });
        if (!norm) {
          return errResp(requestId, 'BAD_CODE', '宇宙名称不能为空');
        }
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      async deleteUniverse({ universeId } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        if (!settings.universes?.[universeId]) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        await store.updateSettings((s) => {
          const next = { ...(s.universes || {}) };
          delete next[universeId];
          s.universes = next;
          return s;
        });
        return okResp(requestId, { deleted: true, universeId });
      },

      async bindMember(
        { universeId, cardId = null, chatKey = null, branchKey = null, rawChatId = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId;
        const ckey = resolveScopedChatKey(chatKey, ctx);
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (!cid || !ckey || !getCardMeta(cid)) {
          return errResp(requestId, 'WRONG_SESSION', '仅支持将已识别的金河角色卡存档编入宇宙');
        }
        const settings = await store.getSettings();
        const existing = settings.universes?.[universeId];
        if (!existing) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        const norm = normalizeUniverse({
          ...existing,
          members: {
            ...(existing.members || {}),
            [cid]: {
              cardId: cid,
              chatKey: ckey,
              branchKey: bkey,
              rawChatId: rawChatId ?? (ctx.chatKey === ckey ? ctx.rawChatId || '' : ''),
              addedAt: Date.now(),
            },
          },
          updatedAt: Date.now(),
        });
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      async removeMember({ universeId, cardId } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const existing = settings.universes?.[universeId];
        if (!existing) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        const nextMembers = { ...(existing.members || {}) };
        delete nextMembers[cardId];
        const norm = normalizeUniverse({
          ...existing,
          members: nextMembers,
          updatedAt: Date.now(),
        });
        await store.updateSettings((s) => {
          s.universes = { ...(s.universes || {}), [norm.id]: norm };
          return s;
        });
        return okResp(requestId, norm);
      },

      /**
       * 按宇宙锚定石碑为成员存档认碑：
       * 严格红线——仅对「尚未绑定历史」且允许认碑的成员生效，绝不强行覆盖任何已锁定旧局。
       */
      async syncUniverseBindings({ universeId, injectEnabled = false } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const rawUniv = settings.universes?.[universeId];
        const univ = normalizeUniverse(rawUniv);
        if (!univ) {
          return errResp(requestId, 'NOT_FOUND', `未找到指定宇宙：${universeId || '(空)'}`);
        }
        if (!univ.primaryStoneSha256) {
          return errResp(requestId, 'NO_PRIMARY_STONE', '该宇宙尚未指定锚定石碑，请先选择一枚主线石碑');
        }
        const stone = await store.getStone(univ.primaryStoneSha256);
        if (!stone) {
          return errResp(requestId, 'STONE_NOT_FOUND', '该宇宙指向的锚定石碑不在本机石碑库中');
        }

        const bound = [];
        const skippedLocked = [];
        const skippedIneligible = [];

        for (const m of Object.values(univ.members)) {
          const meta = getCardMeta(m.cardId);
          if (!meta?.canBindHistory) {
            skippedIneligible.push({ cardId: m.cardId, reason: 'CARD_NO_BIND_HISTORY' });
            continue;
          }
          const curBinding = await store.getBinding(m.cardId, m.chatKey, m.branchKey);
          if (curBinding) {
            // 铁律：单个聊天锁定所选版本，续刻或宇宙同步绝不强行覆盖旧局
            skippedLocked.push({
              cardId: m.cardId,
              chatKey: m.chatKey,
              branchKey: m.branchKey,
              lockedStoneSha256: curBinding.stoneSha256 || null,
              originalWorld: Boolean(curBinding.originalWorld),
            });
            continue;
          }
          const r = await api.bind({
            cardId: m.cardId,
            chatKey: m.chatKey,
            branchKey: m.branchKey,
            stoneSha256: univ.primaryStoneSha256,
            injectEnabled: Boolean(injectEnabled),
          });
          if (r.ok) {
            bound.push({ cardId: m.cardId, chatKey: m.chatKey, branchKey: m.branchKey });
          } else {
            skippedIneligible.push({ cardId: m.cardId, reason: r.error?.code || 'BIND_REJECTED' });
          }
        }

        return okResp(requestId, {
          universeId: univ.id,
          stoneSha256: univ.primaryStoneSha256,
          bound,
          skippedLocked,
          skippedIneligible,
        });
      },

      async getAtlasExploredIds(
        { universeId = null, cardId = null, chatKey = null, branchKey = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const ownKey = exploredScopeKey(cid, ckey, bkey);
        const ownIds = Array.isArray(settings.exploredNodesByChat?.[ownKey])
          ? [...settings.exploredNodesByChat[ownKey]]
          : [];
        if (!universeId) {
          return okResp(requestId, {
            mode: 'session',
            universeId: null,
            universeName: null,
            ownCount: ownIds.length,
            universeOnlyCount: 0,
            exploredNodeIds: [...new Set(ownIds)],
            readOnly: true,
          });
        }
        const univ = settings.universes?.[universeId];
        if (!univ) {
          return errResp(requestId, 'UNIVERSE_NOT_FOUND', '指定的跨卡宇宙不存在');
        }
        const [bindings, stones] = await Promise.all([store.listBindings(), store.listStones()]);
        const summary = buildUniverseSummary(univ, {
          nodesMap: settings.timelineNodes || {},
          bindings,
          stones,
          exploredNodesByChat: settings.exploredNodesByChat || {},
          chronicles: [],
        });
        const merged = [...new Set([...ownIds, ...(summary?.exploredNodeIds || [])])];
        return okResp(requestId, {
          mode: 'universe_overlay',
          universeId: univ.id,
          universeName: univ.name,
          ownCount: ownIds.length,
          universeOnlyCount: Math.max(0, merged.length - new Set(ownIds).size),
          exploredNodeIds: merged,
          readOnly: true,
        });
      },
    },

    archive: backupDoctorService.archive,

    backup: backupDoctorService.backup,

    mvuGuard: {
      contractVersion: V3_CONTRACT_VERSION,
      diagnose(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const diag = diagnoseFloorVariableState({
          cardId: params.cardId ?? ctx.cardId ?? null,
          messages: Array.isArray(params.messages) ? params.messages : [],
          mvuRuntime: params.mvuRuntime ?? globalThis.Mvu ?? null,
          isPendingMvu: Boolean(params.isPendingMvu),
          pendingSinceMs: Number(params.pendingSinceMs || 0),
          nowMs: params.nowMs ?? Date.now(),
          graceWindowMs: params.graceWindowMs ?? 20000,
          switchedTooFast: Boolean(params.switchedTooFast),
          explicitError: params.explicitError || null,
        });
        return okResp(requestId, diag);
      },
      verifyEventFreshness(params = {}, { requestId = null } = {}) {
        return okResp(requestId, verifyEventFreshness(params));
      },
      previewRollback(params = {}, { requestId = null } = {}) {
        const res = snapshotGuard.previewRollback(params);
        if (!res.ok) return errResp(requestId, res.error?.code || 'PREVIEW_FAILED', res.error?.message || '预览失败');
        return okResp(requestId, res.data);
      },
      executeSafeRollback(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = snapshotGuard.executeSafeRollback({
          ...params,
          cardId: params.cardId ?? ctx.cardId ?? null,
        });
        if (!res.ok) return errResp(requestId, res.error?.code || 'ROLLBACK_BLOCKED', res.error?.message || '回退已拦截');
        return okResp(requestId, res.data);
      },
      undoLastRollback(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = snapshotGuard.undoLastRollback({
          ...params,
          cardId: params.cardId ?? ctx.cardId ?? null,
        });
        if (!res.ok) return errResp(requestId, res.error?.code || 'UNDO_FAILED', res.error?.message || '撤销失败');
        return okResp(requestId, res.data);
      },
      hasUndoSnapshot(chatKey, branchKey) {
        return snapshotGuard.hasUndoSnapshot(chatKey, branchKey);
      },
      hashContentFingerprint,
      resolveDisplayMode: resolveEffectiveDisplayMode,
      resolveEraArtifact,
    },

    wanxiang: {
      openActor: null, // 宿主 UI 启动后由 index.js 挂载实机跳转实现
      getCardPreset(cardId = null, { requestId = null } = {}) {
        const ctx = getSessionContext();
        return okResp(requestId, getCardPreset(cardId || ctx.cardId));
      },
      buildSnapshot(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const st = getSTContext();
        const targetCardId = params.cardId ?? ctx.cardId ?? null;
        const regMatches =
          registration &&
          registration.cardId === targetCardId &&
          registration.chatKey === ctx.chatKey &&
          registration.epoch === sessionEpoch;
        const staticDecl =
          ctx.characterObj?.data?.extensions?.jinhe &&
          (!targetCardId || ctx.characterObj.data.extensions.jinhe.cardId === targetCardId)
            ? parseCardDeclaration(ctx.characterObj.data.extensions.jinhe, targetCardId)
            : null;
        const activePlaceDirectory =
          params.placeDirectory ??
          (regMatches && registration.parsed?.placeDirectory?.length > 0
            ? registration.parsed.placeDirectory
            : staticDecl?.valid && staticDecl.placeDirectory?.length > 0
              ? staticDecl.placeDirectory
              : []);
        const activeActorPlaces =
          params.actorPlaces ??
          (regMatches && registration.parsed?.actorPlaces && Object.keys(registration.parsed.actorPlaces).length > 0
            ? registration.parsed.actorPlaces
            : staticDecl?.valid && staticDecl.actorPlaces
              ? staticDecl.actorPlaces
              : {});
        const activeLocalMaps =
          params.localMaps ??
          (regMatches && registration.parsed?.localMaps?.length > 0
            ? registration.parsed.localMaps
            : staticDecl?.valid && staticDecl.localMaps?.length > 0
              ? staticDecl.localMaps
              : []);
        const activeActorFields =
          params.actorFields ??
          (regMatches && registration.parsed?.actorFields
            ? registration.parsed.actorFields
            : staticDecl?.valid && staticDecl.actorFields
              ? staticDecl.actorFields
              : null);
        const snap = buildWanxiangSnapshot({
          cardId: targetCardId,
          messages: params.messages ?? st?.chat ?? [],
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          placeDirectory: activePlaceDirectory,
          actorPlaces: activeActorPlaces,
          localMaps: activeLocalMaps,
          actorFields: activeActorFields,
          ...params,
        });
        return okResp(requestId, snap);
      },

      /**
       * 问心 / 私记推演（策略 B：优先调用已配置的文房副手结合最新 1～2 楼正文真推演，未配置或超时自动平滑降级本地 0 耗）
       * 严格服从 luanhong_gate 0 阶段防剧透保护，绝不反写正式存档。
       */
      async probeActorInner(
        {
          actorName = '',
          actorId = '',
          mode = 'thought', // 'thought' | 'diary'
          identity = '',
          currentStatus = '',
          relationLabel = '',
          era = null,
          variant = 0,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const effectiveEra = era || ctx.meta?.era || 'ancient';
        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanName = scrubLuanhongLeak(String(actorName || actorId || '').trim(), vis);
        if (!cleanName || (!vis.visible && /乱红|luanhong/i.test(`${actorName} ${actorId}`))) {
          return errResp(requestId, 'ACTOR_SEALED', '当前人物暂不可探查');
        }

        // 仅取最近 1～2 楼脱敏纯文本片段（<= 420 字），绝不发整本世界书
        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-2) : [];
        const excerpt = scrubLuanhongLeak(
          rawMsgs
            .map((m) =>
              String(m?.mes || '')
                .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
                .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
                .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, ' ')
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim(),
            )
            .filter(Boolean)
            .join('\n')
            .slice(-420),
          vis,
        );

        const settings = await store.getSettings();
        const scribeCfg = settings.scribeAssistants;
        const sysPrompt =
          mode === 'diary'
            ? '你是金河宇宙的私密手记执笔，请以该角色第一人称写一段 70~115 字极具感官张力与反差色气的深夜私记：写她卸下外衣或独处熄灯后，回味你眼神、气息、指尖温度时的心跳失控、耳根颈侧发烫与口嫌体正直的隐秘渴念，不要暴露未发生剧情。只输出纯 JSON：{"diary":"...","vibe":"..."}'
            : '你是金河宇宙的耳畔窥心引擎，请结合刚发生的剧情，写出该角色藏在端庄假面之下极具色气反差的真实心声（50~85字，写呼吸发紧、肌肤/耳根发烫、衣下暗涌与欲拒还迎的拉扯）、气息微澜（18~32字，写眼尾绯红、锁骨起伏、指尖小动作）与下一步暗中撩拨打算（18~35字）。只输出纯 JSON：{"thought":"...","vibe":"...","intention":"..."}';
        const userPrompt = [
          `角色：${cleanName}${identity ? `（${scrubLuanhongLeak(identity, vis)}）` : ''}`,
          relationLabel ? `当前关系：${scrubLuanhongLeak(relationLabel, vis)}` : '',
          currentStatus ? `处境：${scrubLuanhongLeak(currentStatus, vis)}` : '',
          excerpt ? `刚刚发生：\n${excerpt}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: mode === 'diary' ? `闺房私记 · ${cleanName}` : `问心 · ${cleanName}`,
          phase: 'requesting',
          chatKey: ctx.chatKey || '',
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });
        const probeRegenKey = variant ? `probe_var_${variant}` : requestId || undefined;
        const appliedProbe = applyFeaturePromptPreset(
          'actorProbe',
          { system: sysPrompt, user: userPrompt },
          settings.promptBudgetCenter,
        );
        const probeMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'actorProbe');
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'dossier',
            'diaryClerk',
            [
              { role: 'system', content: appliedProbe.system },
              { role: 'user', content: appliedProbe.user },
            ],
            scribeCfg,
            { timeoutMs: 12000, maxTokens: probeMaxTokens, temperature: 0.65, signal: abortCtrl?.signal || null, regenerateKey: probeRegenKey, priority: 'manual' },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'chiefEditor',
              [
                { role: 'system', content: appliedProbe.system },
                { role: 'user', content: appliedProbe.user },
              ],
              scribeCfg,
              { timeoutMs: 12000, maxTokens: probeMaxTokens, temperature: 0.65, signal: abortCtrl?.signal || null, regenerateKey: probeRegenKey, priority: 'manual' },
            );
          }
        } finally {
          act.end();
        }
        if (subRes?.reason === 'ABORTED') {
          return errResp(requestId, 'ABORTED', '已终止本次推演');
        }
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期推演结果');
        }

        if (subRes?.ok && subRes.text) {
          const jsonMatch = subRes.text.match(/\{[\s\S]*\}/);
          let parsed = null;
          if (jsonMatch) {
            try {
              parsed = JSON.parse(jsonMatch[0]);
            } catch {
              parsed = null;
            }
          }
          const clean = (s) => scrubLuanhongLeak(String(s || '').trim(), vis);
          if (mode === 'diary') {
            return okResp(requestId, {
              mode: 'diary',
              source: 'sub_model',
              modelId: subRes.modelId || '',
              diary: clean(parsed?.diary || subRes.text).slice(0, 180),
              vibe: clean(parsed?.vibe || '').slice(0, 60),
            });
          }
          return okResp(requestId, {
            mode: 'thought',
            source: 'sub_model',
            modelId: subRes.modelId || '',
            thought: clean(parsed?.thought || subRes.text).slice(0, 140),
            vibe: clean(parsed?.vibe || '').slice(0, 60),
            intention: clean(parsed?.intention || '').slice(0, 80),
          });
        }

        // 平滑降级：未配文房副手或请求失败时，走高质量本地 0 耗侧写（含神态微澜与私密手记）
        const safeStatus = scrubLuanhongLeak(String(currentStatus || '').trim(), vis);
        const safeRel = scrubLuanhongLeak(String(relationLabel || '').trim(), vis);
        const idx = Math.abs(Number(variant) || 0);
        if (mode === 'diary') {
          const diaries =
            effectiveEra === 'wasteland'
              ? [
                  `夜班换岗前的空档，指尖还留着刚才交谈时的余温。在这座锈镇里，我原以为早就学会把心锁死，可${safeRel ? `面对这个「${safeRel}」的人，` : ''}偏偏还是忍不住多看了一眼。`,
                  `油灯晃了一下，纸页边角沾了点灰。刚才那番试探说不清是谁占了上风，只是心跳比平时乱了半拍——下次见面，得把呼吸稳住才行。`,
                ]
              : effectiveEra === 'modern' || effectiveEra === 'carnation'
                ? [
                    `手机屏幕暗下去又亮起来，刚刚那几句话一直在脑子里打转。明明装作若无其事，耳根却悄悄发烫——真讨厌，怎么偏偏被你牵着情绪走。`,
                    `锁好门靠在桌边才敢轻轻吐出口气。嘴上说着${safeRel ? `只是「${safeRel}」` : '没什么特别'}，可指尖摩挲着衣角时，心里早把下一次独处留好了位置。`,
                  ]
                : [
                    `熄灯前解开春衫盘扣，指尖掠过锁骨竟还觉得发烫。白天在桌案前装得多端方持重，唯有自己知道被你那道带钩子的目光扫过衣襟时，腿心与心口同时酥麻了一瞬……真是坏透了。`,
                    `夜风吹不散颈侧那点潮热，帕子在掌心里揉得发皱。外人皆道我冷静自持，偏偏你靠过来半寸，连呼吸都乱得不成体统——下回再敢那样盯着我看，我可未必还能忍住不拉你入帐。`,
                  ];
          return okResp(requestId, {
            mode: 'diary',
            source: 'local',
            degradedReason: subRes?.reason || 'UNCONFIGURED',
            diary: diaries[idx % diaries.length],
            vibe: '笔尖微顿，墨痕在纸页边晕开半点暗色',
          });
        }

        const localThoughts =
          effectiveEra === 'wasteland'
            ? [
                {
                  thought: `表面冷静盯着读数，视线却总不自觉落在你的眉眼与手腕上——在这废土里，竟有人让我既想设防，又想靠得更近一点。`,
                  vibe: '呼吸刻意放轻，指节在枪套/案边轻轻敲了两下，耳廓微热',
                  intention: '借着核对物资的由头，再试探你对我的真实偏心',
                },
                {
                  thought: `明明告诉自己只谈利益，可你一靠近，后颈还是微微发紧……真要命，再这样下去，底牌迟早要被你看穿。`,
                  vibe: '眼神短暂掠过你的唇角又迅速移开，喉间微动',
                  intention: '先压下心头躁动，看你接下来会不会主动迈出一步',
                },
              ]
            : effectiveEra === 'modern' || effectiveEra === 'carnation'
              ? [
                  {
                    thought: `嘴上云淡风轻地接话，心里其实早因为你刚才那句挑逗乱了拍子——要是现在被你看出耳根泛红，可就太丢面子了。`,
                    vibe: '指尖无意识绕着发梢/杯沿轻转，眼尾带了点藏不住的湿润微光',
                    intention: '装作不经意把距离拉近半寸，看你敢不敢接招',
                  },
                  {
                    thought: `表面上还维持着「${safeRel || '分寸'}」，其实你一凑近，身上那股气息就让人有点走神……真想看看你失控时的样子。`,
                    vibe: '轻咬了下唇角，呼吸微微发浅，目光在灯光下泛着一点暗火',
                    intention: '留个暧昧的话茬，等你顺着话头自己靠近',
                  },
                ]
              : [
                  {
                    thought: `面上还端着大家闺秀的清冷体面，衣襟底下的心口却早撞得生疼——你那视线肆无忌惮地从唇角滑到锁骨，叫人颈侧发烫、指尖发软，偏偏越想装镇定越忍不住想让你再逼近半寸。`,
                    vibe: '眼尾泛起一抹勾人薄红，锁骨随急促呼吸微微起伏，袖中指尖悄悄攥紧了湿润帕子',
                    intention: '故意俯身凑近递茶/摊契，让暗香拂过你鼻尖，看你定力能撑几息',
                  },
                  {
                    thought: `外人皆道我冰冷难攀，唯有自己知晓方才你指节擦过手背那一刻，整条腰背都窜起一股酥麻滚烫——若真有胆色，不妨趁四下无人，把刚才没说完的话凑到我耳边再讲一遍？`,
                    vibe: '唇珠微微润湿，白玉簪轻颤，耳根连着颈侧染开一抹藏不住的绯色潮热',
                    intention: '借商议私事支开旁人，留一线暗影试探你敢不敢主动伸手',
                  },
                ];
        const picked = localThoughts[idx % localThoughts.length];
        return okResp(requestId, {
          mode: 'thought',
          source: 'local',
          degradedReason: subRes?.reason || 'UNCONFIGURED',
          ...picked,
        });
      },

      async listActorDossiers({ actorId = '', actorName = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const history = await store.listActorDossiers({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
        });
        return okResp(requestId, { actorKey, history });
      },

      async deleteActorDossier({ actorId = '', actorName = '', index = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const actorKey = String(actorId || actorName || '').trim();
        if (!actorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const res = await store.deleteActorDossier({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey,
          index,
        });
        return okResp(requestId, res);
      },

      /**
       * 「细察密档」全量 / 接续生成（借鉴 unified-statusbar 大调查模式）：
       * - 已配置文房副手时走真实副模型，支持 <DIFF>/<NEW> 接续演化；
       * - 未配置或超时降级为基于真实 MVU 数据的本地完整初勘卷宗；
       * - 严格执行 luanhong_gate 防剧透与 chatKey 归属守卫，绝不篡改原卡 MVU 或世界书。
       */
      async investigateActor(
        {
          actorName = '',
          actorId = '',
          actorProfile = {},
          era = null,
          spiceLevel = 'full',
          continueFromIndex = null,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const effectiveEra = era || ctx.meta?.era || 'ancient';

        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanName = scrubLuanhongLeak(String(actorName || actorId || '').trim(), vis);
        const actorKey = String(actorId || cleanName || '').trim();
        if (!cleanName || (!vis.visible && /乱红|luanhong/i.test(`${actorName} ${actorId}`))) {
          return errResp(requestId, 'ACTOR_SEALED', '当前人物暂不可细察');
        }

        const existingHistory = await store.listActorDossiers({ cardId, chatKey, branchKey, actorKey });
        const baseline =
          continueFromIndex !== null &&
          continueFromIndex !== undefined &&
          Number.isInteger(continueFromIndex) &&
          existingHistory[continueFromIndex]
            ? existingHistory[continueFromIndex]
            : null;

        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-4) : [];
        const recentExcerpt = scrubLuanhongLeak(
          rawMsgs
            .map((m) =>
              String(m?.mes || '')
                .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
                .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
                .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, ' ')
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim(),
            )
            .filter(Boolean)
            .join('\n')
            .slice(-900),
          vis,
        );

        // 1) 从当前角色卡自带世界书抽取与该人物相关的档案与背景（自动跳过变量/规则条目并经乱红防剧透过滤）
        let worldbookExcerpt = '';
        try {
          const stCtx = getSTContext();
          const charObj = Array.isArray(stCtx?.characters) && stCtx.characterId != null
            ? stCtx.characters[stCtx.characterId]
            : null;
          const book = charObj?.data?.character_book || charObj?.character_book;
          const entries = Array.isArray(book?.entries)
            ? book.entries
            : book?.entries && typeof book.entries === 'object'
              ? Object.values(book.entries)
              : [];
          const nameTokens = [cleanName];
          if (cleanName.length >= 3) nameTokens.push(cleanName.slice(-2));
          const scored = [];
          for (const ent of entries) {
            if (!ent || ent.enabled === false) continue;
            const title = String(ent.comment || ent.name || '').trim();
            const rawBody = String(ent.content || '').trim();
            if (!rawBody) continue;
            if (/^\[InitVar\]|\[mvu_update\]|变量列表|变量更新规则|变量输出格式/i.test(title)) continue;
            if (/<UpdateVariable>|<JSONPatch>|registerMvuSchema/i.test(rawBody)) continue;
            const keys = Array.isArray(ent.keys) ? ent.keys : Array.isArray(ent.key) ? ent.key : [];
            const titleHit = nameTokens.some((t) => title.includes(t));
            const keyHit = keys.some((k) => nameTokens.some((t) => String(k || '').includes(t)));
            const bodyHit = rawBody.includes(cleanName);
            if (!titleHit && !keyHit && !bodyHit) continue;
            const cleanedBody = scrubLuanhongLeak(
              rawBody
                .replace(/<%[\s\S]*?%>/g, ' ')
                .replace(/<!--[\s\S]*?-->/g, ' ')
                .replace(/\s+/g, ' ')
                .trim(),
              vis,
            );
            if (!cleanedBody) continue;
            const score = (titleHit ? 4 : 0) + (keyHit ? 2 : 0) + (bodyHit ? 1 : 0);
            scored.push({ score, title, text: cleanedBody.slice(0, 420) });
          }
          scored.sort((a, b) => b.score - a.score);
          worldbookExcerpt = scored
            .slice(0, 3)
            .map((s) => (s.title ? `[${s.title}] ${s.text}` : s.text))
            .join('\n')
            .slice(0, 1100);
        } catch {
          worldbookExcerpt = '';
        }

        // 2) 汇总本局记忆：会话记忆 + 结构化记忆表 v2 + 太史令起居注/卷宗 + 约定锦囊 + 暗室私访记录（严格隔离当前聊与分支）
        const [memory, vaultRaw, chronicles, commitments, privateTurns] = await Promise.all([
          sessionMemory.collect(ctx),
          store.getMemoryVault({ cardId, chatKey, branchKey }).catch(() => null),
          store.listChronicles({ cardId, chatKey, branchAnchor: branchKey, includeVoided: false }).catch(() => []),
          store.listCommitments({ cardId, chatKey, branchKey }).catch(() => []),
          store.listPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey }).catch(() => []),
        ]);
        if (!scopeGuard.isCurrent(getSessionContext()) || (memory.same && !memory.same())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，请重新打开细察。');
        }

        const related = memory.items.filter((x) => x.fact.includes(cleanName)).slice(0, 6);
        const memoryLines = [];
        const vaultActorCtx = buildActorVaultContext(vaultRaw, cleanName, {
          cardId,
          maxChars: 380,
          campusStage: ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
          liveMessages: Array.isArray(ctx.messages) ? ctx.messages : null,
        });
        if (vaultActorCtx) {
          memoryLines.push(`· [结构化记忆] ${vaultActorCtx}`);
        }
        for (const item of related.filter((x) => !x.localOnly)) {
          memoryLines.push(`· [本局经历] ${item.fact}`);
        }
        const matchedChronicles = (Array.isArray(chronicles) ? chronicles : [])
          .filter((ch) => {
            const hay = `${ch.title || ''} ${ch.summary || ''} ${ch.body || ''} ${(ch.actors || []).join(' ')} ${(ch.tags || []).join(' ')}`;
            return hay.includes(cleanName);
          })
          .slice(-6);
        for (const ch of matchedChronicles) {
          const text = scrubLuanhongLeak(String(ch.summary || ch.body || ch.title || '').replace(/\s+/g, ' ').trim(), vis);
          if (text) memoryLines.push(`· [太史令记忆] ${text.slice(0, 160)}`);
        }
        const matchedCommitments = (Array.isArray(commitments) ? commitments : [])
          .filter((cm) => `${cm.actorName || ''} ${cm.title || ''} ${cm.summary || ''}`.includes(cleanName))
          .slice(-4);
        for (const cm of matchedCommitments) {
          const text = scrubLuanhongLeak(String(cm.summary || cm.title || '').trim(), vis);
          if (text) memoryLines.push(`· [约定/${cm.status || '进行中'}] ${text.slice(0, 120)}`);
        }
        const recentPrivate = (Array.isArray(privateTurns) ? privateTurns : []).slice(-3);
        for (const pt of recentPrivate) {
          const u = scrubLuanhongLeak(String(pt.userText || '').trim().slice(0, 60), vis);
          const a = scrubLuanhongLeak(String(pt.replyText || '').trim().slice(0, 120), vis);
          if (u || a) memoryLines.push(`· [暗室私访] ${u ? `问：${u} ` : ''}${a ? `答：${a}` : ''}`);
        }
        const memoryExcerpt = memoryLines.join('\n').slice(0, 1000);

        const prompt = buildDossierPrompt({
          actorName: cleanName,
          actorProfile,
          era: effectiveEra,
          spiceLevel,
          continueBaseline: baseline?.source === 'local' ? null : baseline,
          worldbookExcerpt,
          memoryExcerpt,
          recentExcerpt,
        });

        const settings = await store.getSettings();
        if (!scopeGuard.isCurrent(getSessionContext()) || (memory.same && !memory.same())) {
          return errResp(requestId, 'CHAT_CHANGED', '本局已变化，请重新打开细察。');
        }
        const scribeCfg = settings.scribeAssistants;
        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: baseline ? `接续细察 · ${cleanName}` : `细察密档 · ${cleanName}`,
          phase: 'requesting',
          chatKey,
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });

        const appliedDossier = applyFeaturePromptPreset(
          'dossier',
          { system: prompt.system, user: prompt.user },
          settings.promptBudgetCenter,
        );
        const dossierMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'dossier');
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'dossier',
            'chiefEditor',
            [
              { role: 'system', content: appliedDossier.system },
              { role: 'user', content: appliedDossier.user },
            ],
            scribeCfg,
            { timeoutMs: 28000, maxTokens: dossierMaxTokens, temperature: 0.7, signal: abortCtrl?.signal || null },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'diaryClerk',
              [
                { role: 'system', content: appliedDossier.system },
                { role: 'user', content: appliedDossier.user },
              ],
              scribeCfg,
              { timeoutMs: 28000, maxTokens: dossierMaxTokens, temperature: 0.7, signal: abortCtrl?.signal || null },
            );
          }
        } finally {
          act.end();
        }

        if (subRes?.reason === 'ABORTED') {
          return errResp(requestId, 'ABORTED', '已终止本次细察');
        }

        // 防切聊写串：生成完毕复核会话归属与纪元
        const liveAfter = getSessionContext();
        if (!scopeGuard.isCurrent(liveAfter) || (memory.same && !memory.same())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期细察结果');
        }

        let finalContent = '';
        let source = 'local';
        let mode = baseline ? 'continue' : 'full';
        let modelId = '';

        if (subRes?.ok && subRes.text) {
          const scrubbed = scrubLuanhongLeak(subRes.text, vis);
          if (baseline && baseline.source !== 'local') {
            const diff = extractDossierDiff(scrubbed);
            finalContent = diff
              ? mergeDossierDiff(baseline.content, diff.diff, diff.neu)
              : scrubbed;
          } else {
            finalContent = scrubbed;
          }
          if (/【(?:综合品级|品级)】[^\n]*冰肌暗涌/.test(finalContent)) {
            const title = [cleanName,actorProfile.identity,actorProfile.emotion || actorProfile.relationLabel]
              .filter(Boolean).join(' · ').replace(/[【】<>\n]/g,' ').slice(0,48);
            finalContent = finalContent.replace(/【(?:综合品级|品级)】[^\n]*/g, ()=>'【综合品级】'+title);
          }
          source = 'sub_model';
          modelId = subRes.modelId || '';
        } else {
          // 逐次按当前人物资料重建，旧卷不动，副手旧文不冒充本轮新发现。
          finalContent = buildLocalRichDossier({actorName:cleanName,actorProfile,related,era:effectiveEra,spiceLevel});
        }

        const timeLabel =
          [ctx.statData?.scene?.日期, ctx.statData?.scene?.时段].filter(Boolean).join(' · ') ||
          ctx.placeName ||
          new Date().toLocaleString('zh-CN');

        const entry = {
          id: `dos_${Date.now()}`,
          actorName: cleanName,
          era: effectiveEra,
          spiceLevel,
          mode,
          source,
          modelId,
          timestamp: timeLabel,
          localFacts: source === 'local',
          content: scrubLuanhongLeak(finalContent, vis),
        };

        const history = await store.appendActorDossier({
          cardId,
          chatKey,
          branchKey,
          actorKey,
          entry,
        });

        return okResp(requestId, { entry, history });
      },

      async listPrivateVisits({ actorId = '', actorName = '', partnerId = '', partnerName = '', theaterId = '', era = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const baseActorKey = String(actorId || actorName || '').trim();
        if (!baseActorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const partnerKey = String(partnerId || partnerName || '').trim();
        const effectiveEra = era || ctx.meta?.era || 'ancient';
        const sessionKey = buildPrivateVisitSessionKey({ actorKey: baseActorKey, partnerKey, theaterId, era: effectiveEra });
        const turns = await store.listPrivateVisitTurns({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey: sessionKey,
        });
        return okResp(requestId, { actorKey: sessionKey, turns: readPrivateVisitHistory(turns, actorName, partnerName) });
      },

      async clearPrivateVisit({ actorId = '', actorName = '', partnerId = '', partnerName = '', theaterId = '', era = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const baseActorKey = String(actorId || actorName || '').trim();
        if (!baseActorKey) return errResp(requestId, 'MISSING_ACTOR', '缺少人物标识');
        const partnerKey = String(partnerId || partnerName || '').trim();
        const effectiveEra = era || ctx.meta?.era || 'ancient';
        const sessionKey = buildPrivateVisitSessionKey({ actorKey: baseActorKey, partnerKey, theaterId, era: effectiveEra });
        await store.clearPrivateVisitTurns({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          actorKey: sessionKey,
        });
        return okResp(requestId, { cleared: true, actorKey: sessionKey, turns: [] });
      },

      /**
       * 「🕯 暗室小剧场」多轮独立互动（支持按剧目独立存场次 + 双人对手戏，游离主线、绝不改 MVU 存档）
       */
      async privateVisit(
        {
          actorName = '',
          actorId = '',
          actorProfile = {},
          partnerName = '',
          partnerId = '',
          partnerProfile = {},
          era = null,
          spiceLevel = 'intimate',
          theaterId = '',
          customScene = '',
          userLine = '',
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const effectiveEra = era || ctx.meta?.era || 'ancient';

        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanName = scrubLuanhongLeak(String(actorName || actorId || '').trim(), vis);
        const baseActorKey = String(actorId || cleanName || '').trim();
        if (!cleanName || (!vis.visible && /乱红|luanhong/i.test(`${actorName} ${actorId}`))) {
          return errResp(requestId, 'ACTOR_SEALED', '当前人物暂不可私访');
        }
        const rawPartnerName = String(partnerName || partnerId || '').trim();
        if (rawPartnerName && !vis.visible && /乱红|luanhong/i.test(`${partnerName} ${partnerId}`)) {
          return errResp(requestId, 'ACTOR_SEALED', '当前搭档人物暂不可私访');
        }
        const cleanPartnerName = rawPartnerName ? scrubLuanhongLeak(rawPartnerName, vis) : '';
        const partnerKey = cleanPartnerName && cleanPartnerName !== cleanName ? String(partnerId || cleanPartnerName).trim() : '';
        const isDuo = Boolean(partnerKey);
        const sessionKey = buildPrivateVisitSessionKey({ actorKey: baseActorKey, partnerKey, theaterId, era: effectiveEra });

        const prevTurns = readPrivateVisitHistory(
          await store.listPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey: sessionKey }),
          cleanName,
          isDuo ? cleanPartnerName : '',
        );
        const cleanUserLine = scrubLuanhongLeak(String(userLine || '').trim(), vis);
        const cleanCustomScene = scrubLuanhongLeak(String(customScene || '').trim().slice(0, 160), vis);
        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-2) : [];
        const recentExcerpt = scrubLuanhongLeak(
          rawMsgs
            .map((m) => String(m?.mes || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .join('\n')
            .slice(-460),
          vis,
        );

        const extractActorContext = async (targetName, maxWb, maxMem) => {
          let wb = '';
          let mem = '';
          try {
            const stCtx = getSTContext();
            const charObj = Array.isArray(stCtx?.characters) && stCtx.characterId != null
              ? stCtx.characters[stCtx.characterId]
              : null;
            const book = charObj?.data?.character_book || charObj?.character_book;
            const entries = Array.isArray(book?.entries)
              ? book.entries
              : book?.entries && typeof book.entries === 'object'
                ? Object.values(book.entries)
                : [];
            const hit = entries.find((ent) => {
              if (!ent || ent.enabled === false) return false;
              const title = String(ent.comment || ent.name || '');
              if (/^\[InitVar\]|\[mvu_update\]|变量/i.test(title)) return false;
              return title.includes(targetName);
            });
            if (hit?.content) {
              wb = scrubLuanhongLeak(
                String(hit.content).replace(/<%[\s\S]*?%>/g, ' ').replace(/\s+/g, ' ').trim(),
                vis,
              ).slice(0, maxWb);
            }
          } catch {
            wb = '';
          }
          try {
            const [vaultRaw, chronicles] = await Promise.all([
              store.getMemoryVault({ cardId, chatKey, branchKey }).catch(() => null),
              store.listChronicles({ cardId, chatKey, branchAnchor: branchKey, includeVoided: false }),
            ]);
            const vaultCtx = buildActorVaultContext(vaultRaw, targetName, {
              cardId,
              maxChars: Math.floor(maxMem * 0.65),
              campusStage: ctx.campusStage ?? 0,
              luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
              liveMessages: Array.isArray(ctx.messages) ? ctx.messages : null,
            });
            const chronCtx = (Array.isArray(chronicles) ? chronicles : [])
              .filter((ch) => `${ch.title || ''} ${ch.truthText || ch.summary || ''} ${(ch.anchors || ch.actors || []).join(' ')}`.includes(targetName))
              .slice(-3)
              .map((ch) => scrubLuanhongLeak(String(ch.truthText || ch.summary || ch.title || '').replace(/\s+/g, ' ').trim(), vis))
              .filter(Boolean)
              .join('\n');
            mem = [vaultCtx, chronCtx].filter(Boolean).join('\n').slice(0, maxMem);
          } catch {
            mem = '';
          }
          return { wb, mem };
        };

        const primaryCtx = await extractActorContext(cleanName, isDuo ? 300 : 420, isDuo ? 240 : 360);
        const partnerCtx = isDuo ? await extractActorContext(cleanPartnerName, 300, 240) : { wb: '', mem: '' };

        const prompt = buildPrivateVisitPrompt({
          actorName: cleanName,
          actorProfile,
          partnerName: isDuo ? cleanPartnerName : '',
          partnerProfile: isDuo ? partnerProfile : {},
          era: effectiveEra,
          spiceLevel,
          theaterId,
          customScene: cleanCustomScene,
          worldbookExcerpt: primaryCtx.wb,
          partnerWorldbookExcerpt: partnerCtx.wb,
          memoryExcerpt: primaryCtx.mem,
          partnerMemoryExcerpt: partnerCtx.mem,
          historyTurns: prevTurns,
          userLine: cleanUserLine,
          recentExcerpt,
        });

        const settings = await store.getSettings();
        const scribeCfg = settings.scribeAssistants;
        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: isDuo ? `双人小剧场 · ${cleanName}×${cleanPartnerName}` : `小剧场 · ${cleanName}`,
          phase: 'requesting',
          chatKey,
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });

        const visitRegenKey = requestId || `pv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const appliedVisit = applyFeaturePromptPreset(
          'privateVisit',
          { system: prompt.system, user: prompt.user },
          settings.promptBudgetCenter,
        );
        const tokenBudget = resolveFeatureMaxTokens(
          settings.promptBudgetCenter,
          isDuo ? 'privateVisitDuo' : 'privateVisit',
        );
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'privateVisit',
            'diaryClerk',
            [
              { role: 'system', content: appliedVisit.system },
              { role: 'user', content: appliedVisit.user },
            ],
            scribeCfg,
            { timeoutMs: 18000, maxTokens: tokenBudget, temperature: 0.78, signal: abortCtrl?.signal || null, regenerateKey: visitRegenKey, priority: 'manual' },
          );
          if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
            subRes = await scribeAssistants.runCompletion(
              'chiefEditor',
              [
                { role: 'system', content: appliedVisit.system },
                { role: 'user', content: appliedVisit.user },
              ],
              scribeCfg,
              { timeoutMs: 18000, maxTokens: tokenBudget, temperature: 0.78, signal: abortCtrl?.signal || null, regenerateKey: visitRegenKey, priority: 'manual' },
            );
          }
        } finally {
          act.end();
        }

        if (subRes?.reason === 'ABORTED') {
          return errResp(requestId, 'ABORTED', '已终止本次私访');
        }

        const liveAfter = getSessionContext();
        if (!scopeGuard.isCurrent(liveAfter)) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期私访回应');
        }

        let replyTurns = [];
        let source = 'local';
        if (subRes?.ok && subRes.text) {
          const parsed = parsePrivateVisitTurns(scrubLuanhongLeak(subRes.text, vis), cleanName, isDuo ? cleanPartnerName : '');
          replyTurns = filterPrivateVisitReply(parsed, cleanUserLine, prevTurns);
          if (!replyTurns.some((t) => t.kind === 'speech' || t.kind === 'whisper')) {
            return errResp(requestId, 'INVALID_VISIT_REPLY', '这次回应不完整或重复，未记入私访。可以再试一次。');
          }
          source = 'sub_model';
        }
        if (replyTurns.length === 0) {
          replyTurns = buildLocalPrivateVisitTurns({
            actorName: cleanName,
            partnerName: isDuo ? cleanPartnerName : '',
            era: effectiveEra,
            spiceLevel,
            userLine: cleanUserLine,
            roundIndex: Math.floor(prevTurns.length / 3),
          });
        }

        const batch = [
          ...(cleanUserLine ? [{ kind: 'user', speaker: '你', text: cleanUserLine }] : []),
          ...replyTurns.map((t) => ({ ...t, text: scrubLuanhongLeak(t.text, vis) })),
        ];
        const allTurns = await store.appendPrivateVisitTurns({
          cardId,
          chatKey,
          branchKey,
          actorKey: sessionKey,
          turns: batch,
        });

        return okResp(requestId, {
          source,
          mainlineIsolated: true,
          sessionKey,
          turns: readPrivateVisitHistory(allTurns, cleanName, isDuo ? cleanPartnerName : ''),
        });
      },
    },

    tingfeng: {
      async listen(session) {
        const ctx = session || getSessionContext();
        const found = await sessionMemory.collect(session);
        const seen = new Set(tingfengEngine.listEchoes(buildLiveTingfengSession()).map(e => e.eventId));
        const item = found.items.find(x => !seen.has(x.eventId));
        if (!item || !found.same()) {
          if (found.same()) {
            const canonEcho = await api.tingfeng.generateEraCanonEcho({
              cardId: ctx?.cardId,
              chatKey: ctx?.chatKey,
              branchKey: ctx?.branchKey,
              campusStage: ctx?.campusStage,
              luanhongUnlocked: ctx?.luanhongUnlocked,
            });
            if (canonEcho?.ok && !canonEcho.data?.skipped) return canonEcho;
          }
          return { ok:true, data:{skipped:true,
            reason:item || !found.items.length ? 'NO_PUBLIC_EVENT_EVIDENCE' : 'EVENT_ALREADY_GENERATED', status:found.status} };
        }
        const srcRef = buildMessageSourceRef(ctx?.messages, item.floor);
        return api.tingfeng.generateStreetGossip({
          floorIndex:item.floor, swipeId:item.swipe,
          sourceContentHash: srcRef?.contentHash || null,
          sourceMessageId: srcRef?.messageId || null,
          eventId:item.eventId, scope:'public',
          publicFacts:item.prior && !item.prior.localOnly ? [item.fact,item.prior.fact] : [item.fact],
          evidence:item, isCurrent:found.same, userInitiated:true,
        });
      },
      modes: TINGFENG_MODES,
      resolveCarrier(cardId = null, era = null) {
        const ctx = getSessionContext();
        return resolveGossipCarrier(cardId || ctx.cardId, era || ctx.meta?.era || null);
      },
      getConfig({ requestId = null } = {}) {
        return okResp(requestId, tingfengEngine.getConfig());
      },
      configure(patch = {}, { requestId = null } = {}) {
        return okResp(requestId, tingfengEngine.configure(patch));
      },
      buildCorpusPack(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        return okResp(
          requestId,
          buildStreetGossipCorpusPack({
            cardId: params.cardId ?? ctx.cardId ?? null,
            era: params.era ?? ctx.meta?.era ?? null,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
            ...params,
          }),
        );
      },
      async generateStreetGossip(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const autoRef =
          params.sourceContentHash === undefined &&
          Array.isArray(ctx.messages) &&
          Number.isInteger(Number(params.floorIndex))
            ? buildMessageSourceRef(ctx.messages, Number(params.floorIndex))
            : null;
        const res = await tingfengEngine.generateStreetGossip({
          cardId: params.cardId ?? ctx.cardId ?? null,
          era: params.era ?? ctx.meta?.era ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          sourceContentHash: params.sourceContentHash ?? autoRef?.contentHash ?? null,
          sourceMessageId: params.sourceMessageId ?? autoRef?.messageId ?? null,
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
      buildAfterPartingCorpusPack(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        return okResp(
          requestId,
          buildAfterPartingCorpusPack({
            cardId: params.cardId ?? ctx.cardId ?? null,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
            ...params,
          }),
        );
      },
      async generateAfterParting(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await tingfengEngine.generateAfterParting({
          cardId: params.cardId ?? ctx.cardId ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
      async generateCircleReaction(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await tingfengEngine.generateCircleReaction({
          cardId: params.cardId ?? ctx.cardId ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
      async generateYearsLaterEcho(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await tingfengEngine.generateYearsLaterEcho({
          cardId: params.cardId ?? ctx.cardId ?? null,
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          chatKey: resolveScopedChatKey(params.chatKey, ctx) || 'default',
        });
        return okResp(requestId, res);
      },
      async generateEraCanonEcho(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId ?? ctx.cardId ?? 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const allowCrossEraHistory = params.allowCrossEraHistory ?? Boolean(effective.allowCrossEraHistory);
        let canon = params.canon || null;
        if (!canon && params.canonKey && store.getEraCanonByKey) {
          canon = await store.getEraCanonByKey(params.canonKey);
        }
        if (!canon && store.getWorldbookBinding) {
          const wb = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
          if (wb?.canonKey && store.getEraCanonByKey) {
            canon = await store.getEraCanonByKey(wb.canonKey);
          }
        }
        if (!canon && store.listEraCanons) {
          const cardEra = getCardMeta(cid)?.era || (cid === 'jinhe.wasteland.torch' ? 'wasteland' : 'modern');
          const all = await store.listEraCanons();
          canon = all.find((c) => c.locked && c.targetEra === cardEra) || all[0] || null;
        }
        const res = await tingfengEngine.generateEraCanonEcho({
          cardId: cid,
          era: params.era ?? getCardMeta(cid)?.era ?? ctx.meta?.era ?? null,
          chatKey: ckey,
          branchKey: bkey,
          floorIndex: params.floorIndex ?? ctx.floorIndex ?? 0,
          swipeId: params.swipeId ?? ctx.swipeId ?? 0,
          canon,
          hookIndex: params.hookIndex ?? null,
          allowCrossEraHistory,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          localForbiddenTerms: params.localForbiddenTerms || [],
        });
        return okResp(requestId, res);
      },
      listEchoes(liveSession = null, { requestId = null } = {}) {
        return okResp(requestId, tingfengEngine.listEchoes(buildLiveTingfengSession(liveSession)));
      },
    },

    journal: {
      async ready() {
        await journalHydratePromise;
        return okResp(null, { hydrated: true });
      },
      capture(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const mergedActors = Array.isArray(params.actorNames)
          ? params.actorNames
          : params.actorName
            ? [params.actorName]
            : [];
        const res = journalEngine.captureMoment({
          cardId: params.cardId ?? ctx.cardId ?? 'generic',
          chatKey: params.chatKey ?? ctx.chatKey ?? 'default',
          branchKey: params.branchKey ?? ctx.branchKey ?? DEFAULT_BRANCH_KEY,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: params.luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          ...params,
          actorNames: mergedActors,
        });
        if (!res.ok) return errResp(requestId, res.error?.code || 'JOURNAL_ERROR', res.error?.message || '收录失败');
        return okResp(requestId, res.entry);
      },
      addMoment(params = {}, opts = {}) {
        return this.capture(params, opts);
      },
      attachMedia(entryId, mediaUrl, { requestId = null } = {}) {
        const res = journalEngine.attachMedia(entryId, mediaUrl);
        if (!res.ok) return errResp(requestId, res.error?.code || 'JOURNAL_MEDIA_ERROR', res.error?.message || '配图失败');
        return okResp(requestId, res.entry);
      },
      remove(entryId, { requestId = null } = {}) {
        return okResp(requestId, journalEngine.removeMoment(entryId));
      },
      list(filter = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const stCtx = getSTContext();
        const isGroup = Boolean(ctx?.isGroup || stCtx?.groupId || ctx?.mode === 'disabled');
        if (isGroup) {
          return okResp(requestId, []);
        }
        const resolvedCardId = filter.cardId === undefined ? ctx.cardId ?? null : filter.cardId;
        const resolvedChatKey = filter.chatKey === undefined ? ctx.chatKey ?? null : filter.chatKey;
        if (!resolvedCardId && !resolvedChatKey) {
          return okResp(requestId, []);
        }
        return okResp(
          requestId,
          journalEngine.listMoments({
            cardId: resolvedCardId,
            chatKey: resolvedChatKey,
            branchKey: filter.branchKey === undefined ? ctx.branchKey ?? DEFAULT_BRANCH_KEY : filter.branchKey,
          }),
        );
      },
    },

    doctor: backupDoctorService.doctor,

    memo: {
      async listCommitments({ requestId = null } = {}) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const rawList = await store.listCommitments({ cardId, chatKey, branchKey });
        if (!Array.isArray(ctx.messages)) {
          return okResp(requestId, { commitments: rawList });
        }
        const liveIndex = buildLiveSourceIndex(ctx.messages);
        const validList = [];
        const staleIds = [];
        for (const item of rawList) {
          if (!item?.sourceContentHash) {
            validList.push(item);
            continue;
          }
          const check = resolveSourceValidity(item, { sourceIndex: liveIndex });
          if (!check.valid) {
            staleIds.push(item.id);
            continue;
          }
          validList.push(
            check.shifted && check.resolvedFloorIndex >= 0
              ? { ...item, sourceFloorIndex: check.resolvedFloorIndex }
              : item,
          );
        }
        for (const id of staleIds) {
          await store.deleteCommitment({ cardId, chatKey, branchKey, id });
        }
        return okResp(requestId, { commitments: validList });
      },

      async addCommitment(
        { actorName = '', text = '', dueDate = '', createdDate = '', floorIndex = null, sourceRef = null } = {},
        { requestId = null } = {},
      ) {
        const cleanText = String(text || '').trim();
        if (!cleanText) return errResp(requestId, 'EMPTY_TEXT', '约定内容不能为空');
        const ctx = getSessionContext();
        const resolvedRef =
          sourceRef && typeof sourceRef === 'object'
            ? sourceRef
            : floorIndex !== null && floorIndex !== undefined && Array.isArray(ctx.messages)
              ? buildMessageSourceRef(ctx.messages, Number(floorIndex))
              : null;
        const item = {
          id: `memo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          actorName: String(actorName || '').trim().slice(0, 24),
          text: cleanText.slice(0, 140),
          dueDate: String(dueDate || '').trim().slice(0, 32),
          createdDate: String(createdDate || '').trim().slice(0, 32),
          ...(resolvedRef
            ? {
                sourceFloorIndex: Number(resolvedRef.floorIndex ?? resolvedRef.sourceFloorIndex) || 0,
                sourceSwipeId: Number(resolvedRef.swipeId ?? resolvedRef.sourceSwipeId) || 0,
                sourceContentHash: resolvedRef.contentHash || resolvedRef.sourceContentHash || null,
                sourceMessageId: resolvedRef.messageId || resolvedRef.sourceMessageId || null,
              }
            : {}),
          done: false,
          createdAt: Date.now(),
        };
        const commitments = await store.addCommitment({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          item,
        });
        return okResp(requestId, { item, commitments });
      },

      async toggleCommitmentDone(id, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const commitments = await store.toggleCommitmentDone({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          id: String(id || ''),
        });
        return okResp(requestId, { commitments });
      },

      async deleteCommitment(id, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const commitments = await store.deleteCommitment({
          cardId: ctx.cardId || 'generic',
          chatKey: ctx.chatKey || 'default',
          branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
          id: String(id || ''),
        });
        return okResp(requestId, { commitments });
      },

      async generateActionIdeas({ selectedStyles = [] } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const era = ctx.meta?.era || 'ancient';
        const scopeGuard = captureChatScope(ctx);
        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const snap = api.wanxiang.buildSnapshot()?.data || {};
        const rawMsgs = Array.isArray(ctx.messages) ? ctx.messages.slice(-2) : [];
        const excerpt = scrubLuanhongLeak(
          rawMsgs.map((m) => String(m?.mes || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').slice(-420),
          vis,
        );

        const prompt = buildActionIdeasPrompt({
          era,
          placeName: snap.meta?.placeName || ctx.placeName || '',
          currentDate: snap.meta?.timeText || '',
          actors: snap.cast || [],
          offStageCast: snap.offStageCast || [],
          placeDirectory: snap.placeDirectory || [],
          selectedStyles,
          recentExcerpt: excerpt,
        });

        const settings = await store.getSettings();
        const scribeCfg = settings.scribeAssistants;
        const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const act = beginAiActivity({
          label: '剧情行动灵感',
          phase: 'requesting',
          chatKey,
          cancelable: Boolean(abortCtrl),
          cancel: abortCtrl ? () => abortCtrl.abort() : null,
        });
        const ideasRegenKey = requestId || `ideas_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const appliedIdeas = applyFeaturePromptPreset(
          'actionIdeas',
          { system: prompt.system, user: prompt.user },
          settings.promptBudgetCenter,
        );
        const ideasMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'actionIdeas');
        let subRes = null;
        try {
          subRes = await runRoutedCompletion(
            'tingfeng',
            'diaryClerk',
            [
              { role: 'system', content: appliedIdeas.system },
              { role: 'user', content: appliedIdeas.user },
            ],
            scribeCfg,
            { timeoutMs: 14000, maxTokens: ideasMaxTokens, temperature: 0.72, signal: abortCtrl?.signal || null, regenerateKey: ideasRegenKey, priority: 'manual' },
          );
        } finally {
          act.end();
        }
        if (subRes?.reason === 'ABORTED') return errResp(requestId, 'ABORTED', '已终止灵感生成');
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'CHAT_CHANGED', '已切换聊天，丢弃过期灵感');
        }

        let ideas = [];
        let source = 'local';
        if (subRes?.ok && subRes.text) {
          ideas = parseActionIdeas(scrubLuanhongLeak(subRes.text, vis));
          if (ideas.length > 0) source = 'sub_model';
        }
        if (ideas.length === 0) {
          ideas = buildLocalActionIdeas({
            era,
            placeName: snap.meta?.placeName || ctx.placeName || '',
            actors: snap.cast || [],
            offStageCast: snap.offStageCast || [],
            placeDirectory: snap.placeDirectory || [],
            selectedStyles,
          });
        }
        return okResp(requestId, { source, ideas });
      },
    },

    modelJobs: {
      statuses: MODEL_JOB_STATUSES,
      async submit(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const scopeGuard = captureChatScope(ctx);
        const sessionScope =
          params.sessionScope ||
          `${ctx.cardId || 'none'}:${ctx.chatKey || 'standalone'}:${ctx.branchKey || DEFAULT_BRANCH_KEY}`;
        const isCurrent = typeof params.isCurrent === 'function' ? params.isCurrent : () => scopeGuard.isCurrent(getSessionContext());
        const res = await jobScheduler.submit({
          ...params,
          sessionScope,
          isCurrent,
        });
        if (!res.ok) {
          return errResp(requestId, res.reason || 'MODEL_JOB_FAILED', res.reason || '模型任务未完成', false, {
            job: res.job || null,
            deduplicated: Boolean(res.deduplicated),
            discarded: Boolean(res.discarded),
            cancelled: Boolean(res.cancelled),
            budget: res.budget || null,
          });
        }
        return okResp(requestId, res);
      },
      cancel(jobId, { requestId = null } = {}) {
        const res = jobScheduler.cancelJob(jobId);
        if (!res.ok) return errResp(requestId, res.reason || 'NOT_FOUND', '未找到指定模型任务');
        return okResp(requestId, res);
      },
      get(jobId, { requestId = null } = {}) {
        return okResp(requestId, jobScheduler.getJob(jobId));
      },
      listLogs({ requestId = null } = {}) {
        return okResp(requestId, jobScheduler.listJobLogs());
      },
      getBudget({ requestId = null } = {}) {
        return okResp(requestId, jobScheduler.getBudgetState());
      },
    },

    aiRouter: {
      async getConfig({ requestId = null } = {}) {
        const settings = await store.getSettings();
        return okResp(requestId, {
          config: normalizeAiRouterConfig(settings.aiRouter),
          features: AI_ROUTER_FEATURES,
        });
      },
      async configure(patch = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizeAiRouterConfig(settings.aiRouter);
        const merged = normalizeAiRouterConfig({
          ...prev,
          ...patch,
          perFeature: { ...prev.perFeature, ...(patch.perFeature || {}) },
          scenePresetIds: { ...prev.scenePresetIds, ...(patch.scenePresetIds || {}) },
          retry: { ...prev.retry, ...(patch.retry || {}) },
        });
        await store.updateSettings((s) => {
          s.aiRouter = merged;
          return s;
        });
        return okResp(requestId, { config: merged });
      },
      async savePreset(preset = {}, { requestId = null } = {}) {
        const name = String(preset?.name || '').trim();
        if (!name) return errResp(requestId, 'EMPTY_NAME', '请填写副模型预设名称');
        const settings = await store.getSettings();
        const prev = normalizeAiRouterConfig(settings.aiRouter);
        const id = String(preset.id || '').trim().replace(/[^a-zA-Z0-9._-]/g, '') || `air_${Date.now().toString(36)}`;
        const nextList = [{ ...preset, id, name }, ...prev.presets.filter((p) => p.id !== id)];
        const merged = normalizeAiRouterConfig({ ...prev, presets: nextList });
        await store.updateSettings((s) => {
          s.aiRouter = merged;
          return s;
        });
        return okResp(requestId, { preset: merged.presets.find((p) => p.id === id), config: merged });
      },
      async deletePreset({ id = '' } = {}, { requestId = null } = {}) {
        const target = String(id || '').trim();
        if (!target) return errResp(requestId, 'EMPTY_ID', '缺少预设 ID');
        const settings = await store.getSettings();
        const prev = normalizeAiRouterConfig(settings.aiRouter);
        const merged = normalizeAiRouterConfig({
          ...prev,
          presets: prev.presets.filter((p) => p.id !== target),
        });
        await store.updateSettings((s) => {
          s.aiRouter = merged;
          return s;
        });
        return okResp(requestId, { deletedId: target, config: merged });
      },
      async resolveRoute({ featureKey = 'dossier', sceneMode = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const mode = sceneMode || settings.mediaHub?.sceneSwitch?.current || 'daily';
        const route = resolveFeatureAiRoute(settings.aiRouter, featureKey, { sceneMode: mode });
        return okResp(requestId, { route, sceneMode: mode });
      },
    },

    promptBudget: {
      async getConfig({ requestId = null } = {}) {
        const settings = await store.getSettings();
        const config = syncDailyBudgetFromSettings(settings);
        return okResp(requestId, {
          config,
          budgetSpecs: BUDGET_FEATURE_SPECS,
          promptSpecs: PROMPT_FEATURE_SPECS,
          defaults: defaultPromptBudgetCenterConfig(),
          schedulerBudget: jobScheduler.getBudgetState(),
        });
      },
      async saveBudgets(patch = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizePromptBudgetCenterConfig(settings.promptBudgetCenter);
        const srcBudgets = patch?.budgets && typeof patch.budgets === 'object' ? patch.budgets : patch;
        const merged = normalizePromptBudgetCenterConfig({
          ...prev,
          budgets: {
            ...prev.budgets,
            ...(srcBudgets || {}),
            memoryInjection: {
              ...prev.budgets.memoryInjection,
              ...(srcBudgets?.memoryInjection || {}),
            },
            featureMaxTokens: {
              ...prev.budgets.featureMaxTokens,
              ...(srcBudgets?.featureMaxTokens || {}),
            },
          },
          updatedAt: Date.now(),
        });
        await store.updateSettings((s) => {
          s.promptBudgetCenter = merged;
          if (merged.budgets.memoryInjection.mode === 'custom') {
            s.scribeAssistants = normalizeScribeConfig({
              ...(s.scribeAssistants || {}),
              memoryBudgetPreset: 'custom',
            });
          } else if (s.scribeAssistants?.memoryBudgetPreset === 'custom') {
            s.scribeAssistants = normalizeScribeConfig({
              ...(s.scribeAssistants || {}),
              memoryBudgetPreset: 'balanced',
            });
          }
          return s;
        });
        if (typeof jobScheduler?.setDailyBudget === 'function') {
          jobScheduler.setDailyBudget(merged.budgets.dailyJobBudget);
        }
        return okResp(requestId, {
          config: merged,
          schedulerBudget: jobScheduler.getBudgetState(),
        });
      },
      async savePromptPreset(preset = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizePromptBudgetCenterConfig(settings.promptBudgetCenter);
        const res = upsertPromptPreset(prev, preset);
        if (!res.ok) return errResp(requestId, res.error, '无法保存提示词预设，请检查所属功能与名称');
        await store.updateSettings((s) => {
          s.promptBudgetCenter = res.config;
          return s;
        });
        return okResp(requestId, { preset: res.preset, config: res.config });
      },
      async deletePromptPreset({ id = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizePromptBudgetCenterConfig(settings.promptBudgetCenter);
        const res = deletePromptPreset(prev, id);
        await store.updateSettings((s) => {
          s.promptBudgetCenter = res.config;
          return s;
        });
        return okResp(requestId, { removed: res.removed, config: res.config });
      },
      async setActivePromptPreset({ featureKey = '', presetId = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizePromptBudgetCenterConfig(settings.promptBudgetCenter);
        const res = setActivePromptPreset(prev, featureKey, presetId);
        if (!res.ok) return errResp(requestId, res.error, '无法切换提示词预设');
        await store.updateSettings((s) => {
          s.promptBudgetCenter = res.config;
          return s;
        });
        return okResp(requestId, { config: res.config });
      },
      async resetDefaults({ scope = 'all' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const prev = normalizePromptBudgetCenterConfig(settings.promptBudgetCenter);
        const fresh = defaultPromptBudgetCenterConfig();
        const next = scope === 'budgets'
          ? { ...prev, budgets: fresh.budgets, updatedAt: Date.now() }
          : scope === 'prompts'
            ? { ...prev, activePresetByFeature: fresh.activePresetByFeature, updatedAt: Date.now() }
            : fresh;
        await store.updateSettings((s) => {
          s.promptBudgetCenter = next;
          if ((scope === 'all' || scope === 'budgets') && s.scribeAssistants?.memoryBudgetPreset === 'custom') {
            s.scribeAssistants = normalizeScribeConfig({
              ...(s.scribeAssistants || {}),
              memoryBudgetPreset: 'balanced',
            });
          }
          return s;
        });
        if (typeof jobScheduler?.setDailyBudget === 'function') {
          jobScheduler.setDailyBudget(next.budgets.dailyJobBudget);
        }
        return okResp(requestId, { config: next, schedulerBudget: jobScheduler.getBudgetState() });
      },
    },

    presetBundle: {
      async exportBundle({ title = '金河宇宙预设分享包', author = '', cardId = null, actorKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        let artistPresets = [];
        let wardrobeOutfits = [];
        try {
          const artRes = await api.characterStudio?.listPromptPresets?.();
          if (artRes?.ok) artistPresets = artRes.data?.custom || artRes.data?.presets?.filter((p) => !p.builtIn) || [];
          const loaded = await api.characterStudio?._loadStore?.(cid);
          const records = loaded?.data?.records || {};
          if (actorKey) {
            const key = normalizeActorKey(actorKey);
            const rec = records[key];
            if (rec) wardrobeOutfits = (rec.outfits || []).map((o) => ({ ...o, actorKey: key }));
          } else {
            for (const [rk, rec] of Object.entries(records)) {
              for (const o of rec?.outfits || []) {
                wardrobeOutfits.push({ ...o, actorKey: rk });
              }
            }
          }
        } catch {
          // 忽略可选人物库读取失败
        }
        const bundle = exportPresetBundle({
          title,
          author,
          scribeAssistants: settings.scribeAssistants,
          aiRouter: settings.aiRouter,
          promptBudgetCenter: settings.promptBudgetCenter,
          mediaConfig: settings.mediaHub,
          artistPresets,
          wardrobeOutfits,
        });
        return okResp(requestId, { bundle, json: JSON.stringify(bundle, null, 2) });
      },
      async importBundle({ json = null, applyChannelTemplates = false, cardId = null, actorKey = '' } = {}, { requestId = null } = {}) {
        const parsed = parsePresetBundle(json);
        if (!parsed.ok) return errResp(requestId, parsed.error, parsed.message);
        const b = parsed.bundle;
        const settings = await store.getSettings();
        const prevScribe = normalizeScribeConfig(settings.scribeAssistants);
        const prevMp = normalizeMemoryPromptsConfig(prevScribe.memoryPrompts);
        const prevRouter = normalizeAiRouterConfig(settings.aiRouter);

        let importedMemoryPrompts = 0;
        const mergedMpPresets = [...prevMp.customPresets];
        for (const p of b.memoryPromptPresets) {
          if (!mergedMpPresets.some((x) => x.id === p.id || x.name === p.name)) {
            mergedMpPresets.push(p);
            importedMemoryPrompts += 1;
          }
        }
        let importedAiRouterPresets = 0;
        const mergedRouterPresets = [...prevRouter.presets];
        for (const p of b.aiRouterPresets) {
          if (!mergedRouterPresets.some((x) => x.id === p.id || x.name === p.name)) {
            mergedRouterPresets.push(p);
            importedAiRouterPresets += 1;
          }
        }
        let importedPromptCenterPresets = 0;
        const prevPbc = normalizePromptBudgetCenterConfig(settings.promptBudgetCenter);
        const mergedPbcPresets = [...prevPbc.promptPresets];
        if (b.promptBudgetCenter && Array.isArray(b.promptBudgetCenter.promptPresets)) {
          for (const p of b.promptBudgetCenter.promptPresets) {
            if (!mergedPbcPresets.some((x) => x.id === p.id || (x.featureKey === p.featureKey && x.name === p.name))) {
              mergedPbcPresets.push(p);
              importedPromptCenterPresets += 1;
            }
          }
        }
        await store.updateSettings((s) => {
          s.scribeAssistants = normalizeScribeConfig({
            ...prevScribe,
            memoryPrompts: { ...prevMp, customPresets: mergedMpPresets },
          });
          s.aiRouter = normalizeAiRouterConfig({
            ...prevRouter,
            presets: mergedRouterPresets,
          });
          if (importedPromptCenterPresets > 0) {
            s.promptBudgetCenter = normalizePromptBudgetCenterConfig({
              ...prevPbc,
              promptPresets: mergedPbcPresets,
            });
          }
          if (applyChannelTemplates && b.mediaChannelTemplates) {
            const prevMedia = normalizeMediaHubConfig(s.mediaHub);
            for (const [cid, tpl] of Object.entries(b.mediaChannelTemplates)) {
              if (prevMedia.channels[cid]) {
                prevMedia.channels[cid] = { ...prevMedia.channels[cid], ...tpl };
              }
            }
            s.mediaHub = normalizeMediaHubConfig(prevMedia);
          }
          return s;
        });
        let importedArtistPresets = 0;
        for (const ap of b.artistPresets || []) {
          const r = await api.characterStudio?.savePromptPreset?.(ap);
          if (r?.ok) importedArtistPresets += 1;
        }
        let importedOutfits = 0;
        if ((b.wardrobeOutfits || []).length > 0) {
          const ctx = getSessionContext();
          const cid = cardId || ctx.cardId || 'global';
          for (const outfit of b.wardrobeOutfits) {
            const targetActor = actorKey || outfit.actorKey || '';
            if (!targetActor) continue;
            const r = await api.characterStudio?.saveOutfit?.({ cardId: cid, actorKey: targetActor, outfit });
            if (r?.ok) importedOutfits += 1;
          }
        }
        return okResp(requestId, {
          title: b.title,
          importedMemoryPrompts,
          importedAiRouterPresets,
          importedArtistPresets,
          importedOutfits,
          appliedChannelTemplates: Boolean(applyChannelTemplates),
        });
      },
    },

    annals: {
      _activeControllers: new Set(),
      onChatChanged() {
        for (const ctrl of Array.from(this._activeControllers)) {
          try { ctrl.abort(); } catch { /* ignore */ }
        }
        this._activeControllers.clear();
        return true;
      },
      async collectSealDraft(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        if (ctx.source === 'group_disabled' || ctx.isGroup) {
          return errResp(requestId, 'GROUP_CHAT_DISABLED', '群聊模式下暂不支持封存史志以防多卡串史');
        }
        const cid = hostMode && ctx.cardId
          ? ctx.cardId
          : (params.cardId || ctx.cardId || 'generic');
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        if (FORBIDDEN_SEAL_CARDS.includes(cid) || (hostMode && FORBIDDEN_SEAL_CARDS.includes(ctx.cardId))) {
          return errResp(requestId, 'FORBIDDEN_SEAL_CARD', '隐私隔离作品禁止将私密关系封存进公开史志');
        }
        if (hostMode && (!ctx.cardId || !ctx.chatKey || ckey !== ctx.chatKey || bkey !== (ctx.branchKey || DEFAULT_BRANCH_KEY))) {
          return errResp(requestId, 'STALE_SESSION', '只能采集当前聊天和当前分支');
        }
        const scopeGuard = captureChatScope(ctx);
        const meta = getCardMeta(cid);
        const era = params.era || meta?.era || 'ancient';
        const vault = params.vault ?? (await store.getMemoryVault({ cardId: cid, chatKey: ckey, branchKey: bkey }));
        // 手账按用户整库存放，来源不明的历史记录不能自动发布到当前存档。
        const journalEntries = params.journalEntries ?? (await store.loadJournalEntries()).filter(j =>
          j?.cardId === cid && j.chatKey === ckey && (j.branchKey || DEFAULT_BRANCH_KEY) === bkey);
        const binding = await store.getBinding(cid, ckey, bkey);
        const stoneRecord = binding?.stoneSha256 ? await store.getStone(binding.stoneSha256) : null;
        const mvuStat = params.mvuStat ?? ctx.mvuStatData ?? ctx.statData ?? null;
        let draft = collectSealCandidates({
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          era,
          universeId: params.universeId || binding?.universeId || `univ_${cid.replace(/[^a-z0-9]/gi, '_')}`,
          timelineId: params.timelineId || binding?.timelineId || 'w.main',
          branchId: bkey,
          protagonistName: params.protagonistName || '',
          spanLabel: params.spanLabel || '',
          vault,
          journalEntries,
          mvuStat,
          stoneRecord,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(params.luanhongUnlocked),
        });
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'STALE_SESSION', '采集期间已切换聊天，已取消本次采集');
        }
        let usedModel = false;
        if (params.useModel) {
          const settings = await store.getSettings();
          const storedPromptCfg = normalizeAnnalsPromptConfig(params.promptConfig || (await store.getAnnalsPromptConfig()));
          const vis = evaluateLuanhongVisibility({
            cardId: cid,
            campusStage: params.campusStage ?? ctx.campusStage ?? 0,
            explicitlyUnlocked: Boolean(params.luanhongUnlocked),
          });
          const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
          const rawSealMsgs = buildSealCompilationPrompt(draft, { luanhongSealed, promptConfig: storedPromptCfg });
          const appliedSeal = !params.promptConfig && !storedPromptCfg.sealSystemPrompt && !storedPromptCfg.sealUserPromptTemplate
            ? applyFeaturePromptPreset(
                'chronicleSeal',
                {
                  system: rawSealMsgs.find((m) => m.role === 'system')?.content || '',
                  user: rawSealMsgs.find((m) => m.role === 'user')?.content || '',
                },
                settings.promptBudgetCenter,
              )
            : null;
          const messages = appliedSeal
            ? [{ role: 'system', content: appliedSeal.system }, { role: 'user', content: appliedSeal.user }]
            : rawSealMsgs;
          const resolvedMaxTokens = params.maxTokens !== undefined
            ? Number(params.maxTokens)
            : (storedPromptCfg.sealMaxTokens > 0
                ? storedPromptCfg.sealMaxTokens
                : resolveFeatureMaxTokens(settings.promptBudgetCenter, 'chronicleSeal'));
          const sealCtrl = typeof AbortController === 'function' ? new AbortController() : null;
          if (sealCtrl) this._activeControllers.add(sealCtrl);
          let subRes = null;
          try {
            subRes = await runRoutedCompletion('chronicleSeal', 'chiefEditor', messages, settings.scribeAssistants, {
              label: '封存此生·史志编纂',
              priority: 'manual',
              maxTokens: Number.isFinite(resolvedMaxTokens) ? resolvedMaxTokens : 0,
              timeoutMs: 120000,
              temperature: 0.35,
              signal: sealCtrl?.signal,
            });
          } finally {
            if (sealCtrl) this._activeControllers.delete(sealCtrl);
          }
          if (!scopeGuard.isCurrent(getSessionContext())) {
            return errResp(requestId, 'STALE_SESSION', '史志编纂期间已切换聊天，已取消结果回写');
          }
          if (subRes?.ok && subRes.text) {
            const parsed = parseAndValidateSealResponse(subRes.text, draft, { luanhongSealed, visibility: vis });
            if (parsed.ok && parsed.seal) {
              draft = parsed.seal;
              usedModel = true;
            }
          }
        }
        if (hostMode) draftScopes.set(draft, scopeGuard);
        return okResp(requestId, { draft, usedModel });
      },

      async commitSeal(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        if (ctx.source === 'group_disabled' || ctx.isGroup) {
          return errResp(requestId, 'GROUP_CHAT_DISABLED', '群聊模式下暂不支持封存史志以防多卡串史');
        }
        const rawDraft = params.draft || params.seal || params;
        const cid = hostMode && ctx.cardId
          ? ctx.cardId
          : (rawDraft?.source?.cardId || params.cardId || ctx.cardId || 'generic');
        if (FORBIDDEN_SEAL_CARDS.includes(cid) || FORBIDDEN_SEAL_CARDS.includes(rawDraft?.source?.cardId) || (hostMode && FORBIDDEN_SEAL_CARDS.includes(ctx.cardId))) {
          return errResp(requestId, 'FORBIDDEN_SEAL_CARD', '《康乃馨俱乐部》严守隐私隔离红线，禁止封存进公开史志');
        }
        if (hostMode && (draftScopes.get(rawDraft)?.isCurrent(ctx) === false ||
            (rawDraft.source?.cardId && rawDraft.source.cardId !== cid) ||
            (rawDraft.branchId && rawDraft.branchId !== (ctx.branchKey || DEFAULT_BRANCH_KEY)))) {
          return errResp(requestId, 'STALE_SESSION', '史志草稿与当前卡或分支不一致，请重新采集');
        }
        const scopeGuard = captureChatScope(ctx);
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const normalized = normalizeChronicleSeal(
          {
            ...rawDraft,
            source: { ...(rawDraft?.source || {}), cardId: cid },
            revision: params.parentSealSha256 ? Math.max(2, Number(rawDraft?.revision || 1) + 1) : (rawDraft?.revision || 1),
            parentSealSha256: params.parentSealSha256 || rawDraft?.parentSealSha256 || null,
            linkedStoneSha256: params.linkedStoneSha256 || rawDraft?.linkedStoneSha256 || null,
          },
          { luanhongSealed, visibility: vis },
        );
        const sealSha256 = await computeSealSha256(normalized);
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'STALE_SESSION', '封存期间已切换聊天，请重新采集');
        }
        const finalSeal = { ...normalized, sealSha256 };
        const saved = await store.saveAnnalsSeal(finalSeal);
        return okResp(requestId, { seal: saved });
      },

      async listSeals(_params = {}, { requestId = null } = {}) {
        const seals = await store.listAnnalsSeals();
        return okResp(requestId, { seals });
      },

      async deleteSeal({ sealId = '' } = {}, { requestId = null } = {}) {
        if (!sealId) return errResp(requestId, 'EMPTY_SEAL_ID', '缺少史志 ID');
        const res = await store.deleteAnnalsSeal(sealId);
        return okResp(requestId, res);
      },

      async listDirections(_params = {}, { requestId = null } = {}) {
        const custom = await store.listCustomAnnalsDirections();
        return okResp(requestId, {
          builtIn: Object.values(DIRECTION_PRESETS),
          custom,
        });
      },

      async saveDirection(params = {}, { requestId = null } = {}) {
        const normalized = normalizeCustomDirection(params.direction || params);
        if (!normalized) return errResp(requestId, 'INVALID_DIRECTION', '方向名称不能为空');
        const saved = await store.saveCustomAnnalsDirection(normalized);
        const custom = await store.listCustomAnnalsDirections();
        return okResp(requestId, { direction: saved, custom });
      },

      async deleteDirection({ id = '' } = {}, { requestId = null } = {}) {
        if (!id) return errResp(requestId, 'EMPTY_DIRECTION_ID', '缺少自定义方向 ID');
        const res = await store.deleteCustomAnnalsDirection(id);
        const custom = await store.listCustomAnnalsDirections();
        return okResp(requestId, { ...res, custom });
      },

      async getPromptConfig(_params = {}, { requestId = null } = {}) {
        const raw = await store.getAnnalsPromptConfig();
        const config = normalizeAnnalsPromptConfig(raw);
        return okResp(requestId, {
          config,
          defaults: {
            evolutionSystemPrompt: getDefaultEraEvolutionSystemPrompt({ luanhongSealed: false }),
            evolutionUserPromptTemplate: DEFAULT_ERA_EVOLUTION_USER_TEMPLATE,
            sealSystemPrompt: getDefaultSealCompilationSystemPrompt({ luanhongSealed: false }),
            sealUserPromptTemplate: DEFAULT_SEAL_COMPILATION_USER_TEMPLATE,
            maxTokenPresets: ANNALS_MAX_TOKEN_PRESETS,
          },
        });
      },

      async savePromptConfig(params = {}, { requestId = null } = {}) {
        const prev = await store.getAnnalsPromptConfig();
        const merged = normalizeAnnalsPromptConfig({ ...(prev || {}), ...(params.config || params) });
        const saved = await store.saveAnnalsPromptConfig(merged);
        return okResp(requestId, { config: saved });
      },

      async resetPromptConfig(_params = {}, { requestId = null } = {}) {
        await store.resetAnnalsPromptConfig();
        const config = normalizeAnnalsPromptConfig(null);
        return okResp(requestId, { config });
      },

      async previewEvolution(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const seal = params.seal || (params.sealId ? await store.getAnnalsSeal(params.sealId) : null);
        if (!seal) return errResp(requestId, 'SEAL_NOT_FOUND', '未找到指定源史志');
        const universeId = params.universeId || seal.universeId || 'univ_default';
        const targetEra = params.targetEra || (seal.source?.era === 'ancient' ? 'modern' : 'wasteland');
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const customDirections = Array.isArray(params.customDirections)
          ? params.customDirections
          : await store.listCustomAnnalsDirections();

        if (!params.forceRecompute) {
          const existingLocked = await store.getEraCanonByUniverseEra(universeId, targetEra);
          if (existingLocked) {
            const { canon: scrubbed } = normalizeEraEvolutionCanon(existingLocked, { luanhongSealed, visibility: vis });
            return okResp(requestId, { canon: scrubbed, reusedLocked: true, warnings: [], source: 'locked_canon' });
          }
        }

        if (params.useModel) {
          const settings = await store.getSettings();
          const storedPromptCfg = normalizeAnnalsPromptConfig(params.promptConfig || (await store.getAnnalsPromptConfig()));
          const rawEvoMsgs = buildEraEvolutionPrompt({
            seal,
            targetEra,
            directionPreset: params.directionPreset || 'auto',
            customDirections,
            authorNote: params.authorNote || '',
            luanhongSealed,
            promptConfig: storedPromptCfg,
          });
          const appliedEvo = !params.promptConfig && !storedPromptCfg.evolutionSystemPrompt && !storedPromptCfg.evolutionUserPromptTemplate
            ? applyFeaturePromptPreset(
                'eraEvolution',
                {
                  system: rawEvoMsgs.find((m) => m.role === 'system')?.content || '',
                  user: rawEvoMsgs.find((m) => m.role === 'user')?.content || '',
                },
                settings.promptBudgetCenter,
              )
            : null;
          const messages = appliedEvo
            ? [{ role: 'system', content: appliedEvo.system }, { role: 'user', content: appliedEvo.user }]
            : rawEvoMsgs;
          const resolvedMaxTokens = params.maxTokens !== undefined
            ? Number(params.maxTokens)
            : (storedPromptCfg.evolutionMaxTokens > 0
                ? storedPromptCfg.evolutionMaxTokens
                : resolveFeatureMaxTokens(settings.promptBudgetCenter, 'eraEvolution'));
          const evoScopeGuard = captureChatScope(ctx);
          const evoCtrl = typeof AbortController === 'function' ? new AbortController() : null;
          if (evoCtrl) this._activeControllers.add(evoCtrl);
          let subRes = null;
          try {
            subRes = await runRoutedCompletion('eraEvolution', 'chiefEditor', messages, settings.scribeAssistants, {
              label: '岁月推演·跨世演化',
              priority: 'manual',
              regenerateKey: params.forceRecompute ? `recompute_${Date.now()}` : undefined,
              maxTokens: Number.isFinite(resolvedMaxTokens) ? resolvedMaxTokens : 0,
              timeoutMs: 120000,
              temperature: 0.4,
              signal: evoCtrl?.signal,
            });
          } finally {
            if (evoCtrl) this._activeControllers.delete(evoCtrl);
          }
          if (!evoScopeGuard.isCurrent(getSessionContext())) {
            return errResp(requestId, 'STALE_SESSION', '岁月推演期间已切换聊天，已取消迟到结果回写');
          }
          if (!subRes?.ok) {
            if (params.autoFallbackOnError) {
              const localRes = buildDeterministicEraCanon({
                seal,
                universeId,
                targetEra,
                directionPreset: params.directionPreset || 'auto',
                customDirections,
                authorNote: params.authorNote || '',
                luanhongSealed,
                visibility: vis,
              });
              return okResp(requestId, {
                canon: localRes.canon,
                warnings: localRes.warnings,
                reusedLocked: false,
                source: 'local_fallback',
                degradedFromModel: subRes?.reason || 'MODEL_UNAVAILABLE',
              });
            }
            return errResp(requestId, subRes?.reason || 'MODEL_EVOLUTION_FAILED', '副模型推演未完成（不自动重发），可改用本地规则立即兜底生成', false, {
              fallbackAvailable: true,
              jobStatus: subRes?.job?.status || (subRes?.reason === 'TIMEOUT' ? 'unknown' : 'failed'),
            });
          }
          const parsed = parseAndValidateCanonResponse(subRes.text, {
            seal,
            universeId,
            targetEra,
            modelLabel: subRes.modelId || subRes.model || 'submodel',
            luanhongSealed,
            visibility: vis,
          });
          if (!parsed.ok) {
            return errResp(requestId, parsed.error || 'INVALID_MODEL_JSON', '副模型返回格式异常，请手动重试或点击本地规则立即兜底生成', false, {
              fallbackAvailable: true,
              rawError: parsed.error,
            });
          }
          return okResp(requestId, {
            canon: parsed.canon,
            warnings: parsed.warnings,
            reusedLocked: false,
            source: 'model',
          });
        }

        const localRes = buildDeterministicEraCanon({
          seal,
          universeId,
          targetEra,
          directionPreset: params.directionPreset || 'auto',
          customDirections,
          authorNote: params.authorNote || '',
          luanhongSealed,
          visibility: vis,
        });
        return okResp(requestId, {
          canon: localRes.canon,
          warnings: localRes.warnings,
          reusedLocked: false,
          source: 'local',
        });
      },

      async commitCanon({ canon = null, lock = true, campusStage = null, luanhongUnlocked = false } = {}, { requestId = null } = {}) {
        if (!canon || typeof canon !== 'object') return errResp(requestId, 'INVALID_CANON', '缺少时代定史对象');
        const ctx = getSessionContext();
        const cid = ctx.cardId || 'generic';
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const { canon: normalized, warnings } = normalizeEraEvolutionCanon(
          { ...canon, locked: Boolean(lock) },
          { luanhongSealed, visibility: vis },
        );
        const saved = await store.saveEraCanon(normalized);
        return okResp(requestId, { canon: saved, warnings });
      },

      async listCanons(_params = {}, { requestId = null } = {}) {
        const canons = await store.listEraCanons();
        return okResp(requestId, { canons });
      },

      async compileWorldbook(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const canon = params.canon || (params.canonKey ? await store.getEraCanonByKey(params.canonKey) : null);
        if (!canon) return errResp(requestId, 'CANON_NOT_FOUND', '未找到指定时代定史');
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const binding = await store.getBinding(cid, ckey, bkey);
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const compiled = compileCanonToWorldbook(canon, {
          frequency: params.frequency || 'natural',
          lengthMode: params.lengthMode || 'unlimited',
          allowCrossEraHistory: params.allowCrossEraHistory ?? effective.allowCrossEraHistory,
          originalWorld: params.originalWorld ?? Boolean(binding?.originalWorld),
          cardId: cid,
          luanhongSealed: cid === 'jinhe.modern.campus' && !vis.canMentionName,
          visibility: vis,
          unlockedSealedIds: params.unlockedSealedIds || [],
        });
        return okResp(requestId, { compiled });
      },

      async bindWorldbook(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const canon = params.canon || (params.canonKey ? await store.getEraCanonByKey(params.canonKey) : null);
        if (!canon) return errResp(requestId, 'CANON_NOT_FOUND', '未找到指定时代定史');
        const settings = await store.getSettings();
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const binding = await store.getBinding(cid, ckey, bkey);
        const prevWbBinding = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const allowCrossEraHistory = params.allowCrossEraHistory ?? effective.allowCrossEraHistory;
        const originalWorld = params.originalWorld ?? Boolean(binding?.originalWorld);
        const frequency = params.frequency || 'natural';
        const previousUnlocks = prevWbBinding?.canonKey === canon.canonKey ? prevWbBinding.unlockedSealedIds : null;
        const unlockedSealedIds = params.unlockedSealedIds ?? previousUnlocks ?? [];
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: params.campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(params.luanhongUnlocked),
        });
        const compiled = compileCanonToWorldbook(canon, {
          frequency,
          lengthMode: params.lengthMode || 'unlimited',
          allowCrossEraHistory,
          originalWorld,
          cardId: cid,
          luanhongSealed: cid === 'jinhe.modern.campus' && !vis.canMentionName,
          visibility: vis,
          unlockedSealedIds,
        });
        const syncRes = await syncWorldbookToHost({
          stContext: params.stContext ?? getSTContext(),
          fetchImpl: params.fetchImpl || null,
          compiledBook: compiled,
          canon,
          frequency,
          mode: params.mode || 'auto',
          lengthMode: params.lengthMode || prevWbBinding?.lengthMode || 'unlimited',
          branchKey: bkey,
          allowCrossEraHistory,
          originalWorld,
          prevBinding: prevWbBinding,
        });
        if (!syncRes.ok) {
          return errResp(requestId, syncRes.code || 'WORLDBOOK_SYNC_FAILED', syncRes.error || '世界书绑定未完成', false, {
            needsChoice: Boolean(syncRes.needsChoice),
            existingName: syncRes.existingName || '',
            options: syncRes.options || [],
          });
        }
        const storedRecord = await store.saveWorldbookBinding({
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          record: {
            ...syncRes.bindingRecord,
            unlockedSealedIds,
          },
        });
        return okResp(requestId, {
          ...syncRes,
          binding: storedRecord,
          compiledMeta: compiled.meta,
        });
      },

      async unbindWorldbook(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const prev = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const unbindRes = await unbindWorldbookFromHost({
          stContext: params.stContext ?? getSTContext(),
          fetchImpl: params.fetchImpl || null,
          bindingRecord: prev,
        });
        if (!unbindRes.ok) {
          return errResp(requestId, unbindRes.code || 'WORLDBOOK_UNBIND_FAILED', unbindRes.error || '卸载世界书失败');
        }
        await store.deleteWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        return okResp(requestId, unbindRes);
      },

      async setFrequency(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const prev = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        if (!prev || !prev.canonKey) {
          return errResp(requestId, 'NO_ACTIVE_WORLDBOOK_BINDING', '当前聊天尚未绑定史志世界书');
        }
        return api.annals.bindWorldbook({
          ...params,
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          canonKey: prev.canonKey,
          mode: prev.mode === 'off' ? 'builtin_b2' : prev.mode,
          frequency: params.frequency || 'natural',
          lengthMode: params.lengthMode ?? prev.lengthMode ?? 'unlimited',
          unlockedSealedIds: params.unlockedSealedIds ?? prev.unlockedSealedIds ?? [],
        }, { requestId });
      },

      async getBindingStatus(params = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = params.cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(params.chatKey, ctx) || 'default';
        const bkey = params.branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const binding = await store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey });
        const slot = inspectChatWorldbookSlot(params.stContext ?? getSTContext());
        return okResp(requestId, { binding, slot });
      },

      async exportWorldbookJson(params = {}, { requestId = null } = {}) {
        const compRes = await api.annals.compileWorldbook(params, { requestId });
        if (!compRes.ok) return compRes;
        const payload = buildWorldbookExportPayload(compRes.data.compiled, {
          filenameBase: params.filenameBase || `金河史志_${compRes.data.compiled.meta?.canonKey || 'export'}`,
        });
        return okResp(requestId, payload);
      },

      async unsealItem({ sealId = '', category = '', itemId = '', unlockNote = '' } = {}, { requestId = null } = {}) {
        if (!sealId || !category || !itemId) {
          return errResp(requestId, 'INVALID_UNSEAL_PARAMS', '缺少史志 ID、分类或条目 ID');
        }
        const seals = await store.listAnnalsSeals();
        const targetSeal = seals.find((s) => s.sealId === sealId);
        if (!targetSeal) return errResp(requestId, 'SEAL_NOT_FOUND', '未找到指定史志卷宗');
        const list = targetSeal.annals?.[category];
        if (!Array.isArray(list)) return errResp(requestId, 'INVALID_CATEGORY', '未找到指定史志分类');
        const idx = list.findIndex((it) => it && it.id === itemId);
        if (idx < 0) return errResp(requestId, 'ITEM_NOT_FOUND', '未找到指定密封条目');
        const prevItem = list[idx];
        if (prevItem.visibility !== 'sealed') {
          return errResp(requestId, 'NOT_SEALED', '该条目未密封或已经启封');
        }
        const cleanNote = String(unlockNote || '').trim() || '玩家考据启封';
        const unsealedAt = new Date().toISOString();
        const nextList = list.map((it, i) => (i === idx ? { ...it, visibility: 'public', unsealedAt, unsealNote: cleanNote } : it));
        const updatedDraft = {
          ...targetSeal,
          revision: Math.max(1, Number(targetSeal.revision || 1)) + 1,
          annals: {
            ...targetSeal.annals,
            [category]: nextList,
          },
        };
        const sealSha256 = await computeSealSha256(updatedDraft);
        const savedSeal = await store.saveAnnalsSeal({ ...updatedDraft, sealSha256 });

        const unlockedCanonKeys = [];
        const allCanons = await store.listEraCanons();
        // 不同卷内允许相同标题和局部 ID。仅修改该卷对应器物，旧版无源 ID 时只认精确 ID。
        const isRelic = category === 'relics' || category === 'slices';
        for (const c of allCanons) {
          if (!isRelic || c.sourceSealId !== sealId) continue;
          const relics = Array.isArray(c.relicEvolutions) ? c.relicEvolutions : [];
          let touched = false;
          const nextRelics = relics.map((r) => {
            if (r?.visibility === 'sealed' && (r.sourceRelicId || r.id) === itemId) {
              touched = true;
              const missing = ['destroyed', 'lost'].includes(r.currentState);
              const discoveryHook = missing ? r.discoveryHook : appendRelicDetail(r.discoveryHook || '', relicDetail(prevItem));
              return { ...r, discoveryHook, visibility: 'public', unsealedAt, unsealNote: cleanNote };
            }
            return r;
          });
          if (touched) {
            await store.saveEraCanon({ ...c, relicEvolutions: nextRelics });
            unlockedCanonKeys.push(c.canonKey);
          }
        }
        let resyncedWorldbook = false;
        if (unlockedCanonKeys.length > 0) {
          const ctxNow = getSessionContext();
          const cidNow = ctxNow.cardId || 'generic';
          const ckeyNow = resolveScopedChatKey(null, ctxNow) || 'default';
          const bkeyNow = ctxNow.branchKey || DEFAULT_BRANCH_KEY;
          const activeBind = await store.getWorldbookBinding({ cardId: cidNow, chatKey: ckeyNow, branchKey: bkeyNow });
          if (activeBind && unlockedCanonKeys.includes(activeBind.canonKey) && activeBind.mode !== 'off') {
            const mergedUnlocked = Array.from(new Set([...(activeBind.unlockedSealedIds || []), itemId]));
            const syncAgain = await api.annals.bindWorldbook({
              cardId: cidNow,
              chatKey: ckeyNow,
              branchKey: bkeyNow,
              canonKey: activeBind.canonKey,
              mode: activeBind.mode,
              frequency: activeBind.frequency || 'natural',
              lengthMode: activeBind.lengthMode || 'unlimited',
              unlockedSealedIds: mergedUnlocked,
            });
            resyncedWorldbook = Boolean(syncAgain?.ok);
          }
        }
        return okResp(requestId, {
          seal: savedSeal,
          unsealedItem: nextList[idx],
          unlockedCanonKeys,
          resyncedWorldbook,
        });
      },

      async generateRootSeekingPrompt({ canonKey = '', targetType = 'auto', targetId = '', cardId = null, chatKey = null, branchKey = null, campusStage = null, luanhongUnlocked = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'generic';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'default';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const settings = await store.getSettings();
        const eff = resolveEffectiveBehavior(settings, { cardId: cid, chatKey: ckey, branchKey: bkey });
        if (eff.memoryMode === 'off' || !eff.allowCrossEraHistory) {
          return errResp(requestId, 'CROSS_ERA_DISABLED', '当前聊天已关闭跨世记忆或处于原味模式，无法发起主动寻根');
        }
        let canon = canonKey ? await store.getEraCanonByKey(canonKey) : null;
        if (!canon) {
          const all = await store.listEraCanons();
          canon = all[0] || null;
        }
        if (!canon) return errResp(requestId, 'CANON_NOT_FOUND', '请先锁盘一份时代定史后再发起主动寻根');

        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(luanhongUnlocked ?? ctx.luanhongUnlocked),
        });
        const safe = (t) => scrubLuanhongLeak(String(t || '').trim(), vis);
        const clanName = safe(canon.familyFate?.clanName || '旧族');
        const era = canon.targetEra || 'modern';

        const descs = Array.isArray(canon.descendants) ? canon.descendants : [];
        const places = Array.isArray(canon.placeEvolutions) ? canon.placeEvolutions : [];
        const relics = Array.isArray(canon.relicEvolutions) ? canon.relicEvolutions : [];
        const folks = Array.isArray(canon.folkloreAndDisputes) ? canon.folkloreAndDisputes : [];

        let pickedType = targetType;
        if (pickedType === 'auto') {
          if (places.length > 0) pickedType = 'place';
          else if (descs.length > 0) pickedType = 'descendant';
          else if (relics.length > 0) pickedType = 'relic';
          else pickedType = 'folklore';
        }

        let title = '';
        let promptText = '';
        let hint = '';

        if (pickedType === 'descendant' && descs.length > 0) {
          const d = (targetId && descs.find((x) => x.id === targetId)) || descs[0];
          const placeStr = Array.isArray(d.encounterPlaces) && d.encounterPlaces[0] ? safe(d.encounterPlaces[0]) : (era === 'wasteland' ? '锈镇集市' : '金河老街');
          title = `寻访后人 · ${safe(d.name)}`;
          hint = `目标：${safe(d.name)}（${safe(d.occupation || '市井后人')}）`;
          promptText = era === 'wasteland'
            ? `（我在${placeStr}一带打听旧城旧族「${clanName}」的下落，听说有个叫${safe(d.name)}的人偶尔会在附近落脚，便顺着旧货摊和拾荒者的口风去碰碰运气。）`
            : `（我特意绕道去了一趟${placeStr}，顺口向附近熟人打听起当年「${clanName}」留下的老街旧事，看看能不能偶遇听说还留在这一带的${safe(d.name)}。）`;
        } else if (pickedType === 'relic' && relics.length > 0) {
          const r = (targetId && relics.find((x) => x.id === targetId)) || relics[0];
          title = `考据旧物 · ${safe(r.name)}`;
          hint = r.visibility === 'sealed' ? safe(r.unlockHint || '尚未启封') : safe(r.discoveryHook || '按旧物线索顺藤摸瓜');
          promptText = era === 'wasteland'
            ? `（我在黑市旧货堆和残骸拾荒摊之间翻找线索，想打听一件与旧时代「${clanName}」有关的残物——「${safe(r.name)}」是否真有人见过。）`
            : `（我走进老城区旧书店与古玩摊，随口向老板打听起「${clanName}」流传下来的那件旧物「${safe(r.name)}」，想看看地方志或老街坊里有没有它的下落。）`;
        } else if (pickedType === 'folklore' && folks.length > 0) {
          const f = (targetId && folks.find((x) => x.id === targetId)) || folks[0];
          title = `查证旧闻 · ${safe(f.title)}`;
          hint = '比对官修旧志与民间传闻';
          promptText = `（我翻出地方志里关于「${clanName}」的零星记载，顺便向身边熟悉老城掌故的人聊起「${safe(f.title)}」这桩旧闻，想听听民间流传的版本究竟和正史差了多少。）`;
        } else {
          const p = (targetId && places.find((x) => x.id === targetId)) || places[0];
          const pName = p ? safe(p.modernName) : (era === 'wasteland' ? '旧城渡口废墟' : '金河老街旧址');
          title = `踏勘旧迹 · ${pName}`;
          hint = p?.description ? safe(p.description) : '实地寻访百年地标变迁';
          promptText = era === 'wasteland'
            ? `（我沿着旧地图的残缺坐标摸到「${pName}」外围，仔细打量风化的砖石与残留招牌，想看看当年「${clanName}」留下的痕迹如今变成了什么模样。）`
            : `（闲来无事，我顺着老城路牌走到了「${pName}」，一边打量周遭早已变样的街景，一边随口向路边小店或老街坊打听这里百年前和「${clanName}」的渊源。）`;
        }

        return okResp(requestId, {
          canonKey: canon.canonKey,
          targetEra: era,
          targetType: pickedType,
          title,
          hint,
          promptText: safe(promptText),
        });
      },

      async getLineageGraph({ universeId = '', cardId = null, campusStage = null, luanhongUnlocked = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'generic';
        const vis = evaluateLuanhongVisibility({
          cardId: cid,
          campusStage: campusStage ?? ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(luanhongUnlocked ?? ctx.luanhongUnlocked),
        });
        const luanhongSealed = cid === 'jinhe.modern.campus' && !vis.canMentionName;
        const [seals, canons] = await Promise.all([
          store.listAnnalsSeals(),
          store.listEraCanons(),
        ]);
        const graph = buildAnnalsLineageGraph({
          seals,
          canons,
          universeId,
          luanhongSealed,
          visibility: vis,
        });
        return okResp(requestId, { graph });
      },
    },

    store,
    assistants: scribeAssistants,
    mediaVault: mediaSecretVault,
  };

  // 保留纯规则测试与离线工具。酒馆入口仅允许当前卡、当前聊天主动协商的玩法。
  if (hostMode) {
    const CARD_ECONOMY_READONLY_METHODS = new Set([
      'format',
      'preview',
      'requestCardSettlement',
      'reconcileCardReceipt',
      'getCardSettlementStatus',
    ]);
    const ASYNC_SANDBOX_METHODS = new Set(['mergeMapOverlay', 'suggestRoute']);
    for (const [feature, service] of Object.entries({
      sandbox: api.sandbox, relationship: api.bonds, economy: api.ledger, pawnshop: api.pawnshop,
    })) {
      for (const [name, fn] of Object.entries(service)) {
        if (service === api.ledger && (name === 'format' || name === 'parseMajorAmount')) continue;
        if (service === api.sandbox && name === 'getSampleRules') {
          service[name] = (presetKey = null, opts = {}) => {
            if (!currentCapabilities().includes('sandbox')) {
              return errResp(opts?.requestId ?? null, 'NOT_ENABLED', '当前卡未启用该玩法');
            }
            return fn(presetKey, opts);
          };
          continue;
        }
        service[name] = (params = {}, opts = {}) => {
          const ctx = getSessionContext();
          const fail = (code, message) => {
            const result = errResp(opts.requestId ?? null, code, message);
            const isSyncSandbox = service === api.sandbox && !ASYNC_SANDBOX_METHODS.has(name);
            return isSyncSandbox ? result : Promise.resolve(result);
          };
          const isCardEconomyFlow = service === api.ledger && CARD_ECONOMY_READONLY_METHODS.has(name);
          if (isCardEconomyFlow) {
            if (!ctx.cardId || !ctx.chatKey || ctx.isGroup || ctx.source === 'group_disabled') {
              return fail('WRONG_SESSION', '仅允许在有效单人会话中执行卡侧经济试算与回执核对');
            }
          } else if (!currentCapabilities().includes(feature)) {
            return fail('NOT_ENABLED', '当前卡未启用该玩法');
          }
          if ((params.cardId && params.cardId !== ctx.cardId) ||
              (params.chatKey && resolveScopedChatKey(params.chatKey, ctx) !== ctx.chatKey) ||
              (params.branchKey && params.branchKey !== ctx.branchKey)) {
            return fail('WRONG_SESSION', '仅允许操作当前会话');
          }
          const scoped = { ...params, cardId: ctx.cardId, chatKey: ctx.chatKey, branchKey: ctx.branchKey };
          if (service === api.sandbox) scoped.era = ctx.meta?.era || null;
          if (service === api.pawnshop) {
            scoped.campusStage = ctx.campusStage ?? 0;
            scoped.luanhongUnlocked = ctx.luanhongUnlocked === true;
          }
          return fn(scoped, opts);
        };
      }
    }

    // 补齐 bubbles 与 chronicle.auto 写口门控，避免未声明卡片直接调用绕过宿主约束
    const wrapMethodGate = (feature, obj, methodName, scopeBranchField = 'branchKey') => {
      const orig = obj[methodName];
      obj[methodName] = (params = {}, opts = {}) => {
        const ctx = getSessionContext();
        if (!currentCapabilities().includes(feature)) {
          return Promise.resolve(errResp(opts.requestId ?? null, 'NOT_ENABLED', '当前卡未启用该玩法'));
        }
        const reqBranch = params[scopeBranchField];
        if (
          (params.cardId && params.cardId !== ctx.cardId) ||
          (params.chatKey && resolveScopedChatKey(params.chatKey, ctx) !== ctx.chatKey) ||
          (reqBranch && reqBranch !== ctx.branchKey)
        ) {
          return Promise.resolve(errResp(opts.requestId ?? null, 'WRONG_SESSION', '仅允许操作当前会话'));
        }
        const scoped = {
          ...params,
          cardId: ctx.cardId,
          chatKey: ctx.chatKey,
          [scopeBranchField]: ctx.branchKey,
        };
        return orig(scoped, opts);
      };
    };
    wrapMethodGate('bubbles', api.bubbles, 'confirmProposal', 'branchKey');
    wrapMethodGate('chronicle.auto', api.chronicle, 'runDiary', 'branchAnchor');
  }
  return api;
}
