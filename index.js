import { scopedCountyFilter, filterCountyPrompt, VISIBILITY_NOTE } from './core/county_visibility.js';
/**
 * 金河宇宙 OS · 万世留痕（SillyTavern 1.19.1 官方前端扩展入口）
 *
 * 挂载路径：public/scripts/extensions/third-party/jinhe-universe/index.js
 * 兼容：SillyTavern 1.19.1（零服务端依赖，支持 generate_interceptor 同步拦截与 chatMetadata 指针跟随）
 */

import { detectCardId } from './core/registry.js';
import { DEFAULT_BRANCH_KEY, JinheStore } from './core/store.js';
import {
  applySoftFoldAndMetaStrip,
  buildChatMetadataPointer,
  CHAT_METADATA_KEY,
  CHAT_UID_METADATA_KEY,
  resolveSessionBranchIdentity,
  sniffSessionStateFromChat,
} from './core/interceptor.js';
import { createJinheUniverseAPI } from './adapters/bridge.js';
import { createWorldLauncher } from './core/launcher.js';
import { createLazyModuleLoader } from './core/module_loader.js';
import { ensureStyleSheets } from './core/style_loader.js';
import {
  closeOverlayIfMounted,
  createLazyUiHandle,
  getSTContext,
  probeHostCapabilities,
} from './adapters/host_adapter.js';
import { createSideArtifactWidget } from './ui/shell_widget.js';
import { createMobileBackGuard } from './ui/back_guard.js';
import { installGlobalEscStack } from './ui/modal_a11y.js';
import { cancelAllAiActivities, setAiActivityChatKeyReader } from './core/ai_activity.js';
import { bumpChatScopeEpoch,getChatScopeEpoch } from './core/chat_scope.js';
import { extractAutoStreetGossipCandidate } from './core/tingfeng_engine.js';
import { buildMessageSourceRef, createDeferredTaskGuard } from './core/source_validity.js';
import { normalizeScribeConfig } from './core/scribe_assistants.js';
import { stripControlBlocksForSummary } from './core/chronicle.js';
import { stripStoryImageMarkers } from './core/story_images.js';

const PROMPT_KEY = 'jinhe_universe_lore';
const MENU_ITEM_ID = 'jinhe-universe-os-menu-btn';
let cachedLuanhongUnlocked = false;
const unpersistedChatUids = new Set();

const uiModuleLoader = createLazyModuleLoader({
  drawer: () => {
    ensureStyleSheets(['drawer_domains', 'annals', 'overlays', 'phone']).catch(() => {});
    return import('./ui/drawer.js');
  },
  bubbleMount: () => import('./ui/bubble_mount.js'),
  companionPanel: () => {
    ensureStyleSheets(['drawer_domains', 'overlays', 'phone']).catch(() => {});
    return import('./ui/companion_panel.js');
  },
  immersiveStage: () => {
    ensureStyleSheets(['immersive', 'phone', 'drawer_domains', 'overlays']).catch(() => {});
    return import('./ui/immersive_stage.js');
  },
  achievementToast: () => import('./ui/achievement_toast.js'),
  floorIllust: () => {
    ensureStyleSheets(['overlays']).catch(() => {});
    return import('./ui/floor_illust_button.js');
  },
  imageLightbox: () => {
    ensureStyleSheets(['overlays']).catch(() => {});
    return import('./ui/image_lightbox.js');
  },
  privateVisitModal: () => {
    ensureStyleSheets(['overlays']).catch(() => {});
    return import('./ui/private_visit_modal.js');
  },
  relationGraphModal: () => {
    ensureStyleSheets(['overlays']).catch(() => {});
    return import('./ui/relation_graph_modal.js');
  },
  dossierModal: () => {
    ensureStyleSheets(['overlays']).catch(() => {});
    return import('./ui/dossier_modal.js');
  },
  tianjigeModal: () => {
    ensureStyleSheets(['tianjige']).catch(() => {});
    return import('./ui/tianjige_modal.js');
  },
});

function closeImageLightbox() {
  closeOverlayIfMounted({ overlayId: 'jinhe-lightbox-overlay', loader: uiModuleLoader, key: 'imageLightbox', closeFnName: 'closeImageLightbox' });
}
function closeDossierModal() {
  closeOverlayIfMounted({ overlayId: 'jinhe-dossier-overlay', loader: uiModuleLoader, key: 'dossierModal', closeFnName: 'closeDossierModal' });
}
function closePrivateVisitModal() {
  closeOverlayIfMounted({ overlayId: 'jinhe-visit-overlay', loader: uiModuleLoader, key: 'privateVisitModal', closeFnName: 'closePrivateVisitModal' });
}
function closeRelationGraphModal() {
  closeOverlayIfMounted({ overlayId: 'jinhe-graph-overlay', loader: uiModuleLoader, key: 'relationGraphModal', closeFnName: 'closeRelationGraphModal' });
}
function closeTianjigeModal() {
  closeOverlayIfMounted({ overlayId: 'jinhe-tianjige-overlay', loader: uiModuleLoader, key: 'tianjigeModal', closeFnName: 'closeTianjigeModal' });
}

function resolveCurrentSession(ctx, overrideMessages = null) {
  if (!ctx) {
    return {
      cardId: null,
      meta: null,
      source: 'standalone',
      chatKey: 'standalone',
      rawChatId: null,
      chatUidDirty: false,
      metadataDirty: false,
      branchKey: DEFAULT_BRANCH_KEY,
      lineage: null,
      isForkedBranch: false,
      currentFloor: 0,
      messages: [],
      recentText: '',
      placeId: '',
      placeName: '',
      presentActorIds: [],
      campusStage: 0,
      campusStageLabel: '',
      tianyiLockReleased: false,
      ancientMemoryUnlocked: false,
      luanhongUnlocked: false,
      hostInfo: { inSillyTavern: false, hasSetExtensionPrompt: false, hasEventSource: false },
    };
  }
  // 群聊首版保持关闭，严防多卡串史
  if (ctx.groupId) {
    return {
      cardId: null,
      meta: null,
      source: 'group_disabled',
      chatKey: null,
      rawChatId: null,
      chatUidDirty: false,
      metadataDirty: false,
      branchKey: DEFAULT_BRANCH_KEY,
      lineage: null,
      isForkedBranch: false,
      currentFloor: 0,
      messages: [],
      recentText: '',
      placeId: '',
      placeName: '',
      presentActorIds: [],
      campusStage: 0,
      campusStageLabel: '',
      tianyiLockReleased: false,
      ancientMemoryUnlocked: false,
      luanhongUnlocked: false,
      hostInfo: {
        inSillyTavern: true,
        hasSetExtensionPrompt: typeof ctx.setExtensionPrompt === 'function',
        hasEventSource: Boolean(ctx.eventSource),
      },
    };
  }

  const charObj = Array.isArray(ctx.characters) ? ctx.characters[ctx.characterId] : null;
  const detected = detectCardId(charObj);
  const chatId = typeof ctx.getCurrentChatId === 'function' ? ctx.getCurrentChatId() : ctx.chatId;
  const rawChatId = chatId ? String(chatId) : null;

  // 结合 ST 1.19.1 chatMetadata.integrity 与 jinhe_universe_chat_uid 建立真正分支隔离键（兼顾旧单聊与 v1.4 父子谱系）
  const identity = resolveSessionBranchIdentity(ctx.chatMetadata, {
    rawChatId,
    cardId: detected.cardId,
    defaultBranchKey: DEFAULT_BRANCH_KEY,
    unpersistedUids: unpersistedChatUids,
  });

  const chatMessages = Array.isArray(overrideMessages)
    ? overrideMessages
    : Array.isArray(ctx.chat)
      ? ctx.chat
      : [];
  const actionMessage = chatMessages.at(-1)?.is_user ? chatMessages.at(-1) : chatMessages.at(-2);
  const playerAction = actionMessage?.is_user && !actionMessage.is_system
    ? stripControlBlocksForSummary(actionMessage.mes || '') : '';
  const recentText = chatMessages
    .slice(-5)
    .map((m) => stripControlBlocksForSummary(m?.mes || ''))
    .filter(Boolean)
    .join(' ');
  const filter = scopedCountyFilter({ ...identity, cardId: detected.cardId }, ctx.chatMetadata);
  const sniffed = filter.view(sniffSessionStateFromChat(detected.cardId, chatMessages));
  // 大学篇阶段 0 绝对封印，不受全局态覆盖；阶段 >= 1 严格按大学规则判定真名权限；其他卡由本机全局解封态或单卡信号决定
  const luanhongUnlocked =
    detected.cardId === 'jinhe.modern.campus'
      ? sniffed.campusStage > 0 && Boolean(sniffed.luanhongUnlocked)
      : Boolean(cachedLuanhongUnlocked || sniffed.luanhongUnlocked);

  return {
    cardId: detected.cardId,
    cardName: String(charObj?.name || charObj?.data?.name || '').trim(),
    meta: detected.meta,
    source: detected.source,
    declaration: detected.source === 'declared' ? charObj.data.extensions.jinhe : null,
    chatKey: identity.chatKey,
    rawChatId,
    chatUidDirty: identity.chatUidDirty,
    metadataDirty: identity.metadataDirty,
    branchKey: identity.branchKey,
    lineage: identity.lineage,
    isForkedBranch: identity.isForkedBranch,
    currentFloor: Math.max(0, chatMessages.length - 1),
    messages: chatMessages,
    recentText: filter.mask(recentText),
    playerAction: filter.mask(playerAction),
    placeId: sniffed.placeId,
    placeName: sniffed.placeName,
    presentActorIds: sniffed.presentActorIds,
    presentActorNames: (sniffed.presentActors || []).map((a) => a.name).filter(Boolean),
    mvuStatData: sniffed.statData || null,
    campusStage: sniffed.campusStage,
    campusStageLabel: sniffed.campusStageLabel || '',
    tianyiLockReleased: Boolean(sniffed.tianyiLockReleased),
    ancientMemoryUnlocked: Boolean(sniffed.ancientMemoryUnlocked),
    luanhongUnlocked,
    hostInfo: {
      inSillyTavern: true,
      hasSetExtensionPrompt: typeof ctx.setExtensionPrompt === 'function',
      hasEventSource: Boolean(ctx.eventSource),
    },
  };
}

function clearExtensionPrompt(ctx) {
  try {
    if (ctx && typeof ctx.setExtensionPrompt === 'function') {
      ctx.setExtensionPrompt(PROMPT_KEY, '', 1, 2);
    }
  } catch {
    // 静默兜底
  }
}

function showToast(message, kind = 'info') {
  try {
    if (globalThis.toastr) {
      if (kind === 'error' && typeof globalThis.toastr.error === 'function') {
        globalThis.toastr.error(message, '金河宇宙');
        return;
      }
      if (typeof globalThis.toastr.info === 'function') {
        globalThis.toastr.info(message, '金河宇宙');
        return;
      }
    }
  } catch {
    // ignore
  }
  console.info(`[JinheUniverse:${kind}] ${message}`);
}

let booted = false;

async function bootstrap() {
  if (booted) return;
  booted = true;

  const initCtx = getSTContext();
  const userSpace = initCtx?.user?.handle || 'default';
  const store = new JinheStore({ userSpace });

  const worldLauncher = createWorldLauncher({
    getSTContext,
    onAfterNavigate: async () => {
      // 导航切换后由酒馆 CHAT_CHANGED 主导同步；此处确保抽屉胶囊与状态及时刷新
      setTimeout(() => {
        syncPromptForCurrentChat().catch(() => {});
      }, 120);
    },
  });

  const api = createJinheUniverseAPI({
    store,
    launcher: worldLauncher,
    getSTContext,
    hostMode: true,
    onCapabilitiesChanged: () => {
      promptSyncSeq++;
      api.clearLastTelemetry();
      clearExtensionPrompt(getSTContext());
      drawer?.sessionChanged()?.catch(() => {});
      scanBubblesNow();
      syncPromptForCurrentChat().catch(() => {});
    },
    getSessionContext: () => resolveCurrentSession(getSTContext()),
  });

  // 立即注册官方生成拦截器与暴露全局接口（不等待异步 IndexedDB，消除启动竞态）
  let prefsHydratePromise = null;
  let retryTimer = null;

  // 暴露标准全局接口与非独占兼容标记（默认保留原卡控制台/手机/状态栏，绝不自动隐藏或强行接管）
  globalThis.JinheUniverse = api;
  globalThis.__jinheOS = {
    version: api.version,
    protocolVersion: 1,
    preserveOriginalCardUI: true,
    takeoverOriginalUI: false,
    api,
  };

  let drawer = null;
  let bubbleMounter = null;
  let eventsBound = false;
  let diaryJobRunning = false;
  let promptSyncSeq = 0;
  let sideWidget = null;
  let companionPanel = null;
  let immersiveShell = null;
  let achievementToasts = null;
  let floorIllustCtrl = null;
  let mobileBackGuard = null;
  let escGuard = null;
  const boundHostEvents = [];

  setAiActivityChatKeyReader(() => resolveCurrentSession(getSTContext())?.chatKey || '');

  // 启动即恢复持久化声音偏好与乱红解封态，避免刷新页面失效（并行执行不阻塞拦截器/事件注册）
  prefsHydratePromise = api
    .hydrateRuntimePrefs()
    .then((hydratedPrefs) => {
      if (hydratedPrefs?.ok) {
        cachedLuanhongUnlocked = Boolean(hydratedPrefs.data.luanhongUnlocked);
      }
      return hydratedPrefs;
    })
    .catch(() => null);

  // OS 7.0 (U1)：非阻塞启动方案 B IDB v5 受控升版与域存储就绪
  api.os7Runtime?.ensureReady?.().catch(() => null);

  async function persistChatUidIfNeeded(liveCtx, sess) {
    if (
      (!sess?.chatUidDirty && !sess?.metadataDirty) ||
      !sess.chatKey ||
      !liveCtx ||
      typeof liveCtx.saveMetadata !== 'function'
    ) {
      return false;
    }
    try {
      await liveCtx.saveMetadata();
      if (liveCtx.chatMetadata?.[CHAT_UID_METADATA_KEY] === sess.chatKey) {
        unpersistedChatUids.delete(sess.chatKey);
        return true;
      }
    } catch {
      // 保留在 unpersistedChatUids 中，待后续收信/生成/绑定时自动重试落盘
    }
    return false;
  }

  /**
   * ST 1.19.1 chatMetadata 轻量绑定指针双向同步（仅存几十字节，不存碑文正文或密钥）
   */
  async function mirrorBindingToChatMetadata() {
    const liveCtx = getSTContext();
    if (!liveCtx || !liveCtx.chatMetadata || typeof liveCtx.chatMetadata !== 'object') return;
    const epochAtStart = api.getSessionEpoch();
    const sess = resolveCurrentSession(liveCtx);
    if (!sess.cardId || !sess.chatKey) return;
    const binding = await store.getBinding(sess.cardId, sess.chatKey, sess.branchKey);
    if (api.getSessionEpoch() !== epochAtStart) return;
    const curCtx = getSTContext();
    const curSess = resolveCurrentSession(curCtx);
    if (
      !curCtx?.chatMetadata ||
      curSess.cardId !== sess.cardId ||
      curSess.chatKey !== sess.chatKey ||
      curSess.branchKey !== sess.branchKey
    ) {
      return;
    }
    const ptr = buildChatMetadataPointer(binding);
    if (ptr) curCtx.chatMetadata[CHAT_METADATA_KEY] = ptr;
    else delete curCtx.chatMetadata[CHAT_METADATA_KEY];
    if (typeof curCtx.saveMetadata === 'function') {
      try {
        await curCtx.saveMetadata();
        if (curCtx.chatMetadata?.[CHAT_UID_METADATA_KEY] === sess.chatKey) {
          unpersistedChatUids.delete(sess.chatKey);
        }
      } catch {
        // 忽略静默保存失败
      }
    }
  }

  async function restoreBindingFromChatMetadataIfMissing(liveCtx, sess) {
    if (!liveCtx?.chatMetadata || !sess.cardId || !sess.chatKey) return;
    const existing = await store.getBinding(sess.cardId, sess.chatKey, sess.branchKey);
    if (existing) return;
    const ptr = liveCtx.chatMetadata[CHAT_METADATA_KEY];
    if (!ptr || !ptr.v || ptr.cardId !== sess.cardId) return;
    let restored = false;
    if (ptr.originalWorld) {
      const r = await api.bind({
        cardId: sess.cardId,
        chatKey: sess.chatKey,
        branchKey: sess.branchKey,
        originalWorld: true,
        injectEnabled: false,
      });
      restored = Boolean(r?.ok);
    } else if (ptr.stoneSha256) {
      const hasStone = await store.getStone(ptr.stoneSha256);
      if (hasStone) {
        const r = await api.bind({
          cardId: sess.cardId,
          chatKey: sess.chatKey,
          branchKey: sess.branchKey,
          stoneSha256: ptr.stoneSha256,
          injectEnabled: Boolean(ptr.injectEnabled),
          allowCrossAxis: Boolean(ptr.allowCrossAxis),
        });
        restored = Boolean(r?.ok);
      }
    }
    // 分叉子分支继承父绑定副本后，立即将本分支 chatMetadata 指针指向本分支 branchKey，与父聊天彻底解耦
    if (restored && ptr.branchKey !== sess.branchKey) {
      await mirrorBindingToChatMetadata();
    }
  }

  function scanBubblesNow() {
    if (!bubbleMounter) return;
    const sess = resolveCurrentSession(getSTContext());
    bubbleMounter.scanAndMount(sess.messages || []).catch(() => {});
  }

  async function syncPromptForCurrentChat({ liveChat = null } = {}) {
    const mySeq = ++promptSyncSeq;
    const epochAtStart = api.getSessionEpoch();
    const liveCtx = getSTContext();
    const sess = resolveCurrentSession(liveCtx, liveChat);
    const startCardId = sess.cardId;
    const startChatKey = sess.chatKey;
    const startBranchKey = sess.branchKey;

    const isStillCurrent = () => {
      if (mySeq !== promptSyncSeq) return false;
      if (api.getSessionEpoch() !== epochAtStart) return false;
      const nowSess = resolveCurrentSession(getSTContext());
      return (
        nowSess.cardId === startCardId &&
        nowSess.chatKey === startChatKey &&
        nowSess.branchKey === startBranchKey
      );
    };

    if (!startCardId || !startChatKey) {
      clearExtensionPrompt(liveCtx);
      api.clearLastTelemetry();
      if (drawer) await drawer.refreshCapsule();
      return null;
    }

    await persistChatUidIfNeeded(liveCtx, sess);
    await restoreBindingFromChatMetadataIfMissing(liveCtx, sess);
    await api.multiverse
      .touchNode({
        cardId: startCardId,
        chatKey: startChatKey,
        branchKey: startBranchKey,
        rawChatId: sess.rawChatId,
        lineage: sess.lineage,
      })
      .catch(() => {});
    if (!isStillCurrent()) return null;

    // 大学篇推进到允许公开真名的阶段时同步记录本机解封态（仅提升非大学卡只读通道，大学 0 阶段新聊仍严格封印）
    if (startCardId === 'jinhe.modern.campus' && sess.campusStage > 0 && sess.luanhongUnlocked && !cachedLuanhongUnlocked) {
      cachedLuanhongUnlocked = true;
      await api.setLuanhongUnlocked(true).catch(() => {});
    }

    const behaviorRes = await api.behavior.get({
      cardId: startCardId,
      chatKey: startChatKey,
      branchKey: startBranchKey,
    });
    const effectiveBehavior = behaviorRes?.data?.effective;
    if (globalThis.__jinheOS && effectiveBehavior) {
      globalThis.__jinheOS.preserveOriginalCardUI = Boolean(effectiveBehavior.preserveOriginalCardUI);
      globalThis.__jinheOS.takeoverOriginalUI = false;
    }

    const res = await api.context.build({
      cardId: startCardId,
      chatKey: startChatKey,
      branchKey: startBranchKey,
      placeId: sess.placeId,
      placeName: sess.placeName,
      presentActorIds: sess.presentActorIds,
      presentActorNames: sess.presentActorNames,
      statData: sess.mvuStatData,
      campusStage: sess.campusStage,
      luanhongUnlocked: Boolean(sess.luanhongUnlocked),
      currentFloor: sess.currentFloor,
      includeChronicles: Boolean(effectiveBehavior?.autoRecallChronicles),
      recentText: sess.recentText,
      playerAction: sess.playerAction,
    });

    // P0 异步回流防线：await 结束后必须复核会话未切换，过期结果直接丢弃绝不污染新卡
    if (!isStillCurrent() || res?.data?.stale) return null;

    const baseText = res.ok ? res.data.promptText : '';
    const isMuted = effectiveBehavior?.memoryMode === 'off';
    let livingPrompt = '';
    let dlcPrompt = '';
    if (!isMuted) {
      if (api.livingWorld?.isEnabled?.()) {
        try {
          // S1.4：生成准备阶段仅运行只读预览，绝不在确认回合前推进活态世界状态
          const lwPreviewFn = api.livingWorld.previewTurn || api.livingWorld.stepTurn;
          const lwRes = lwPreviewFn({
            cardId: startCardId,
            chatKey: startChatKey,
            branchKey: startBranchKey,
            statData: sess.mvuStatData,
            presentActorNames: sess.presentActorNames,
            recentText: sess.recentText,
            playerAction: sess.playerAction,
            currentFloor: sess.currentFloor,
            campusStage: sess.campusStage,
            luanhongUnlocked: Boolean(sess.luanhongUnlocked),
          });
          if (lwRes?.ok && lwRes.data?.promptText) {
            livingPrompt = lwRes.data.promptText;
          }
        } catch {
          livingPrompt = '';
        }
      }
      try {
        let usedOs7Dlc = false;
        if (api.os7Runtime?.getDlcLifecycleState && api.dlc?.buildSessionPromptSlice) {
          const lcRes = await api.os7Runtime.getDlcLifecycleState();
          if (!isStillCurrent()) return null;
          if (lcRes?.ok && lcRes.data?.lifecycleState) {
            const sliceRes = api.dlc.buildSessionPromptSlice({
              lifecycleState: lcRes.data.lifecycleState,
              cardId: startCardId,
              saveId: startChatKey,
            });
            if (sliceRes?.ok) {
              usedOs7Dlc = true;
              if (sliceRes.data?.promptText) dlcPrompt = sliceRes.data.promptText;
            }
          }
        }
        if (!usedOs7Dlc) {
          const dlcRes = api.dlc?.buildPromptSlice?.({ cardId: startCardId });
          if (dlcRes?.ok && dlcRes.data?.promptText) {
            dlcPrompt = dlcRes.data.promptText;
          }
        }
      } catch {
        dlcPrompt = '';
      }
    }

    let dlcCampaignPrompt = '';
    if (!isMuted && startCardId === 'jinhe.modern.county' && api?.countyControl?.getDlcCampaignPromptSliceAsync) {
      try {
        dlcCampaignPrompt = await api.countyControl.getDlcCampaignPromptSliceAsync({
          branchKey: startBranchKey,
          cardId: startCardId,
          chatKey: startChatKey,
        });
        if (!isStillCurrent()) return null;
      } catch {
        dlcCampaignPrompt = '';
      }
    }

    const filter = api.countyControl.getPresetFilter();
    const text = isMuted ? '' : filter.mask([baseText, livingPrompt, dlcPrompt, dlcCampaignPrompt,
      filter.active ? VISIBILITY_NOTE : '',
    ].filter(Boolean).join('\n\n'));
    const commitCtx = getSTContext();
    if (commitCtx && typeof commitCtx.setExtensionPrompt === 'function') {
      commitCtx.setExtensionPrompt(PROMPT_KEY, text, 1, 2);
    }
    if (drawer) await drawer.refreshCapsule();
    return res.ok ? res.data : null;
  }

  /**
   * ST 1.19.1 官方 generate_interceptor（在真正发出模型请求前被酒馆严格 await）
   * 1. 等待场景雷达 + 太史令检索（1200ms 硬熔断）完成并同步写入 setExtensionPrompt；
   * 2. 在发包副本 chat 上执行非破坏性旧楼软收卷（跳过 L0 与 MVU/状态块/日报锚点）与历史 <JH> 剥离。
   */
  globalThis.jinheUniverseGenerateInterceptor = async function jinheUniverseGenerateInterceptor(
    chat,
    _contextSize,
    _abort,
    type,
  ) {
    if (type === 'quiet') return;
    try {
      if (prefsHydratePromise) await prefsHydratePromise;
      const epochAtStart = api.getSessionEpoch();
      const liveCtx = getSTContext();
      const sess = resolveCurrentSession(liveCtx, Array.isArray(chat) ? chat : null);
      if (!sess.cardId || !sess.chatKey) {
        clearExtensionPrompt(liveCtx);
        return;
      }

      const syncRes = await syncPromptForCurrentChat({ liveChat: Array.isArray(chat) ? chat : null });
      if (api.getSessionEpoch() !== epochAtStart || syncRes === null) return;
      const nowSess = resolveCurrentSession(getSTContext());
      if (
        nowSess.cardId !== sess.cardId ||
        nowSess.chatKey !== sess.chatKey ||
        nowSess.branchKey !== sess.branchKey
      ) {
        return;
      }

      const behaviorRes = await api.behavior.get({
        cardId: sess.cardId,
        chatKey: sess.chatKey,
        branchKey: sess.branchKey,
      });
      const effective = behaviorRes?.data?.effective;
      const fold = Boolean(effective?.autoFold);
      const strip = Boolean(effective?.unifiedBubbles);
      if ((fold || strip) && Array.isArray(chat) && chat.length > 0) {
        const [legacyDiaries, vaultRaw] = fold
          ? await Promise.all([
              store.listChronicles({
                cardId: sess.cardId,
                chatKey: sess.chatKey,
                branchAnchor: sess.branchKey,
                includeVoided: false,
              }),
              store.getMemoryVault({
                cardId: sess.cardId,
                chatKey: sess.chatKey,
                branchKey: sess.branchKey,
              }),
            ])
          : [[], null];
        const diaries = Array.isArray(legacyDiaries) ? [...legacyDiaries] : [];
        const lastSup = Number(vaultRaw?.lastSupplementFloor ?? -1);
        if (fold && lastSup >= 1) {
          diaries.push({ tier: 'diary', floorRange: [1, lastSup], voided: false });
        }
        if (api.getSessionEpoch() !== epochAtStart) return;
        const checkSess = resolveCurrentSession(getSTContext());
        if (
          checkSess.cardId !== sess.cardId ||
          checkSess.chatKey !== sess.chatKey ||
          checkSess.branchKey !== sess.branchKey
        ) {
          return;
        }
        const settings = await store.getSettings();
        const scribeCfg = normalizeScribeConfig(settings.scribeAssistants);
        const foldStats = applySoftFoldAndMetaStrip(chat, {
          diaryEntries: diaries,
          enableSoftFold: fold,
          enableMetaStrip: strip,
          keepTailFloors: scribeCfg.keepTailFloors,
          mvuNarrativeFold: Boolean(scribeCfg.mvuNarrativeFold),
        });
        api.setLastFoldStats?.(foldStats);
      }
      if (Array.isArray(chat) && chat.length > 0) {
        for (let i = 0; i < chat.length; i += 1) {
          const msg = chat[i];
          if (msg && typeof msg.mes === 'string' && /jinhe-story-(?:img|retry)/i.test(msg.mes)) {
            chat[i] = { ...msg, mes: stripStoryImageMarkers(msg.mes) };
          }
        }
      }
    } catch (err) {
      // 严禁插件异常中断 SillyTavern 正常发消息
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[JinheUniverse] generate_interceptor 降级放行:', err?.message || err);
      }
    }
  };

  function syncWidgetMenuLabel() {
    const toggleLabel = document.getElementById('jinhe-os-toggle-ball-label');
    if (toggleLabel && sideWidget?.isHidden) {
      toggleLabel.textContent = sideWidget.isHidden() ? '显示金河悬浮球' : '隐藏金河悬浮球';
    }
  }

  function mountExtensionsMenuButton() {
    if (typeof document === 'undefined') return false;
    if (document.getElementById(MENU_ITEM_ID)) {
      syncWidgetMenuLabel();
      return true;
    }
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return false;

    const item = document.createElement('div');
    item.id = MENU_ITEM_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;

    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-scroll';
    const label = document.createElement('span');
    label.textContent = '金河宇宙 1.0 正式版';

    item.appendChild(icon);
    item.appendChild(label);
    item.addEventListener('click', () => drawer?.open('overview'));
    menu.appendChild(item);

    const toggleItem = document.createElement('div');
    toggleItem.id = 'jinhe-os-toggle-ball-item';
    toggleItem.className = 'list-group-item flex-container flexGap5 interactable';
    toggleItem.tabIndex = 0;
    const tIcon = document.createElement('i');
    tIcon.className = 'fa-solid fa-eye';
    const tLabel = document.createElement('span');
    tLabel.id = 'jinhe-os-toggle-ball-label';
    tLabel.textContent = sideWidget?.isHidden?.() ? '显示金河悬浮球' : '隐藏金河悬浮球';
    toggleItem.appendChild(tIcon);
    toggleItem.appendChild(tLabel);
    toggleItem.addEventListener('click', () => {
      if (!sideWidget?.toggleHidden) return;
      const nowHidden = sideWidget.toggleHidden();
      if (nowHidden) companionPanel?.close?.();
      syncWidgetMenuLabel();
    });
    menu.appendChild(toggleItem);

    const lobbyItem = document.createElement('div');
    lobbyItem.id = 'jinhe-os-immersive-lobby-item';
    lobbyItem.className = 'list-group-item flex-container flexGap5 interactable';
    lobbyItem.tabIndex = 0;
    const lIcon = document.createElement('i');
    lIcon.className = 'fa-solid fa-gamepad';
    const lLabel = document.createElement('span');
    lLabel.textContent = '金河沉浸大厅（OS 6.0）';
    lobbyItem.appendChild(lIcon);
    lobbyItem.appendChild(lLabel);
    lobbyItem.addEventListener('click', () => immersiveShell?.enterImmersive?.('lobby'));
    menu.appendChild(lobbyItem);

    const qsItem = document.createElement('div');
    qsItem.id = 'jinhe-os-quick-setup-item';
    qsItem.className = 'list-group-item flex-container flexGap5 interactable';
    qsItem.tabIndex = 0;
    const qIcon = document.createElement('i');
    qIcon.className = 'fa-solid fa-wand-magic-sparkles';
    const qLabel = document.createElement('span');
    qLabel.textContent = '金河新手快捷设置（一键配好）';
    qsItem.appendChild(qIcon);
    qsItem.appendChild(qLabel);
    qsItem.addEventListener('click', () => api?.openQuickSetupWizard?.({ force: true }));
    menu.appendChild(qsItem);
    return true;
  }

  async function maybeScheduleAsyncDiary() {
    if (diaryJobRunning) return;
    diaryJobRunning = true;
    const epochAtStart = api.getSessionEpoch();
    try {
      const liveCtx = getSTContext();
      const sess = resolveCurrentSession(liveCtx);
      if (!sess.cardId || !sess.chatKey || !Array.isArray(sess.messages)) return;
      const behaviorRes = await api.behavior.get({
        cardId: sess.cardId,
        chatKey: sess.chatKey,
        branchKey: sess.branchKey,
      });
      if (api.getSessionEpoch() !== epochAtStart) return;
      if (!behaviorRes?.data?.effective?.autoSummarize) return;
      const settings = await store.getSettings();
      if (api.getSessionEpoch() !== epochAtStart) return;
      const vaultStep = Math.max(4, Math.min(20, Number(settings.scribeAssistants?.stepSize || 6)));
      const total = sess.messages.length;

      // 读取结构化记忆表 v2 上次补记楼层，每 4~6 楼自动后台补记 MVU 记不到的叙事细节
      const vaultRes = await api.memoryVault.get({
        cardId: sess.cardId,
        chatKey: sess.chatKey,
        branchKey: sess.branchKey,
        liveMessages: sess.messages,
      });
      if (api.getSessionEpoch() !== epochAtStart) return;
      const lastSupFloor = Math.max(0, Number(vaultRes?.data?.vault?.lastSupplementFloor ?? 0));
      if (total - 2 - lastSupFloor < vaultStep) return;

      const beforePersistSess = resolveCurrentSession(getSTContext());
      if (
        beforePersistSess.cardId !== sess.cardId ||
        beforePersistSess.chatKey !== sess.chatKey ||
        beforePersistSess.branchKey !== sess.branchKey
      ) {
        return;
      }
      await persistChatUidIfNeeded(getSTContext(), sess);
      if (api.getSessionEpoch() !== epochAtStart) return;

      const supRes = await api.memoryVault.supplementRecentNow({
        cardId: sess.cardId,
        chatKey: sess.chatKey,
        branchKey: sess.branchKey,
        messages: sess.messages,
        statData: sess.mvuStatData,
        placeName: sess.placeName,
        presentActorNames: sess.presentActorNames,
        stepSize: vaultStep,
        campusStage: sess.campusStage,
        luanhongUnlocked: Boolean(sess.luanhongUnlocked),
      });
      if (api.getSessionEpoch() === epochAtStart && supRes?.ok) {
        const d = supRes.data || {};
        if ((d.addedCount || 0) + (d.updatedCount || 0) > 0) {
          showToast(`记忆表已自动补记（+${d.addedCount || 0} / 更新 ${d.updatedCount || 0} 条，可一键撤销）`);
          drawer?.refreshCapsule?.().catch(() => {});
        }
      }
    } finally {
      diaryJobRunning = false;
    }
  }

  function syncSideCompanion() {
    if (!sideWidget && !companionPanel) return;
    const sess = resolveCurrentSession(getSTContext());
    const hasAlert = Boolean(companionPanel?.checkAlertState?.());
    sideWidget?.update({
      cardId: sess.cardId,
      era: sess.meta?.era || null,
      preferredMode: 'immersive',
      hasAlert,
    });
    companionPanel?.refreshIfOpen();
  }

  async function maybeAutoTingfengAfterReply(guard = null) {
    if (guard && !guard.isCurrent()) return;
    const sess = resolveCurrentSession(getSTContext());
    if (!sess.cardId || sess.source === 'group_disabled' || !Array.isArray(sess.messages) || sess.messages.length === 0) return;
    const behaviorRes = await api.behavior.get({
      cardId: sess.cardId,
      chatKey: sess.chatKey,
      branchKey: sess.branchKey,
    });
    if (behaviorRes?.data?.effective?.memoryMode === 'off') return;
    if (guard && !guard.isCurrent()) return;
    const lastIdx = sess.messages.length - 1;
    const lastMsg = sess.messages[lastIdx];
    if (!lastMsg || lastMsg.role === 'system' || lastMsg.is_user === true) return;
    const sourceRef = buildMessageSourceRef(sess.messages, lastIdx);
    const activeGuard =
      guard ||
      createDeferredTaskGuard({
        getSession: () => resolveCurrentSession(getSTContext()),
        sourceRef,
      });
    const raw = String(lastMsg.mes || '')
      .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
      .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
      .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!raw) return;

    const cfg = api.tingfeng.getConfig()?.data || {};
    if (cfg.afterPartingEnabled && /告别|转身离去|挥手告别|散场|各自回去|目送/.test(raw)) {
      const snap = api.wanxiang.buildSnapshot()?.data;
      const actor = snap?.cast?.[0] || null;
      if (actor && activeGuard.isCurrent()) {
        await api.tingfeng.generateAfterParting({
          floorIndex: lastIdx,
          swipeId: Number(lastMsg.swipe_id ?? 0),
          eventId: `auto_parting_${lastIdx}`,
          actorId: actor.actorId,
          actorName: actor.name,
          actorPresent: true,
          actorUnlocked: true,
          voiceSamples: [actor.blocks?.identity || `${actor.name}神色微敛，轻声叹了口气。`],
          sceneFact: raw.slice(0, 48),
          userInitiated: false,
        });
      }
    }

    const candidate = extractAutoStreetGossipCandidate(lastMsg.mes);
    if (!candidate || !activeGuard.isCurrent()) return;

    await api.tingfeng.generateStreetGossip({
      floorIndex: lastIdx,
      swipeId: Number(lastMsg.swipe_id ?? 0),
      sourceContentHash: sourceRef?.contentHash || null,
      sourceMessageId: sourceRef?.messageId || null,
      eventId: `auto_${candidate.tag}_${lastIdx}`,
      eventTag: candidate.tag,
      scope: 'public',
      placeName: sess.placeName || '',
      publicFacts: [candidate.snippet],
      isCurrent: () => activeGuard.isCurrent(),
      userInitiated: false,
    });
  }

  let knownUnlockedAchIds = null;
  async function maybeNotifyNewAchievements() {
    if (!achievementToasts || typeof api?.scroll?.achievements !== 'function') return;
    try {
      const resp = await api.scroll.achievements();
      const list = resp?.ok ? resp.data?.list || [] : [];
      const unlocked = list.filter((a) => a && a.unlocked);
      if (knownUnlockedAchIds === null) {
        knownUnlockedAchIds = new Set(unlocked.map((a) => a.id));
        return;
      }
      const newlyUnlocked = unlocked.filter((a) => !knownUnlockedAchIds.has(a.id));
      if (newlyUnlocked.length > 0) {
        for (const a of newlyUnlocked) knownUnlockedAchIds.add(a.id);
        achievementToasts.pushUnlocks(newlyUnlocked);
      }
    } catch {
      // ignore non-critical achievement toast errors
    }
  }

  function bindHostEventsIfReady() {
    mountExtensionsMenuButton();
    if (eventsBound) return true;
    const liveCtx = getSTContext();
    if (!liveCtx?.eventSource || !liveCtx?.event_types) return false;
    eventsBound = true;

    const ev = liveCtx.event_types;
    let uiRefreshSeq = 0;
    const resetAndSync = (reconcile=false) => {
      promptSyncSeq += 1;
      uiRefreshSeq += 1;
      api.invalidateSessionEpoch();
      api.clearLastTelemetry();
      clearExtensionPrompt(getSTContext());
      const syncSeq = promptSyncSeq;
      const myUiSeq = uiRefreshSeq;
      const cleanup = reconcile ? api.crossCard.reconcile() : Promise.resolve();
      cleanup.then(() => syncSeq === promptSyncSeq && syncPromptForCurrentChat()).catch(() => {});
      setTimeout(() => {
        if (myUiSeq !== uiRefreshSeq) return;
        scanBubblesNow();
        syncSideCompanion();
        floorIllustCtrl?.refreshAll?.();
        floorIllustCtrl?.syncSavedCards?.();
      }, 60);
    };
    const registerHostEvent = (eventName, handler) => {
      if (!eventName) return;
      liveCtx.eventSource.on(eventName, handler);
      boundHostEvents.push({ source: liveCtx.eventSource, eventName, handler });
    };
    const filterCountyRequest = event => filterCountyPrompt(event, api.countyControl.getPresetFilter());
    registerHostEvent(ev.CHAT_COMPLETION_PROMPT_READY, filterCountyRequest);
    registerHostEvent(ev.GENERATE_AFTER_COMBINE_PROMPTS, filterCountyRequest);
    registerHostEvent(ev.CHAT_CHANGED, () => {
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'CHAT_CHANGED', session: resolveCurrentSession(getSTContext()) });
      closeImageLightbox();
      closeDossierModal();
      closePrivateVisitModal();
      closeRelationGraphModal();
      closeTianjigeModal();
      companionPanel?.sessionChanged?.();
      cancelAllAiActivities();
      api.clearCardRegistration();
      api.annals?.onChatChanged?.();
      api.countyControl?.syncScenePortraitPrompt?.({ enabled: false });
      api.countyControl?.syncDialectPrompt?.();
      resetAndSync();
      drawer?.sessionChanged()?.catch(() => {});
      immersiveShell?.onSessionChanged?.();
      setTimeout(() => api?.maybeOpenQuickSetup?.(), 550);
    });
    registerHostEvent(ev.MESSAGE_DELETED, () => {
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_DELETED', session: resolveCurrentSession(getSTContext()) });
      cancelAllAiActivities();
      resetAndSync(true);
      immersiveShell?.onMessageUpdated?.();
    });
    let mvuRefreshTimer = null;
    const scheduleMvuUiSync = (delayMs = 120) => {
      if (mvuRefreshTimer) clearTimeout(mvuRefreshTimer);
      mvuRefreshTimer = setTimeout(() => {
        mvuRefreshTimer = null;
        syncSideCompanion();
        immersiveShell?.onMessageUpdated?.();
      }, delayMs);
    };
    const mvuEventNames = ['mag_variable_updated', 'mvu_variable_updated', 'VARIABLE_UPDATED'];
    for (const mvuEvName of mvuEventNames) {
      registerHostEvent(mvuEvName, () => scheduleMvuUiSync(120));
      try {
        if (typeof window !== 'undefined' && typeof window.eventOn === 'function') {
          window.eventOn(mvuEvName, () => scheduleMvuUiSync(120));
        }
      } catch {}
    }
    registerHostEvent(ev.MESSAGE_SWIPED, () => {
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_SWIPED', session: resolveCurrentSession(getSTContext()) });
      cancelAllAiActivities();
      resetAndSync(true);
      immersiveShell?.onMessageUpdated?.();
      scheduleMvuUiSync(650);
    });
    registerHostEvent(ev.MESSAGE_EDITED, () => {
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_EDITED', session: resolveCurrentSession(getSTContext()) });
      cancelAllAiActivities();
      resetAndSync(true);
      immersiveShell?.onMessageUpdated?.();
      scheduleMvuUiSync(650);
    });
    registerHostEvent(ev.GENERATION_STARTED, (type, _opts, dryRun) => {
      if (dryRun === true || type === 'quiet' || type === 'impersonate') return;
      immersiveShell?.setGenerating?.(true);
    });
    registerHostEvent(ev.GENERATION_ENDED, () => {
      immersiveShell?.setGenerating?.(false);
      immersiveShell?.onMessageUpdated?.();
    });
    registerHostEvent(ev.GENERATION_STOPPED, () => {
      immersiveShell?.setGenerating?.(false);
    });
    registerHostEvent(ev.MESSAGE_RECEIVED, () => {
      immersiveShell?.setGenerating?.(false);
      const rxSess = resolveCurrentSession(getSTContext());
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_RECEIVED', session: rxSess });
      const phoneScope = api.phone?.countyScope?.();
      if (phoneScope?.stage>=1) {
        const epoch=getChatScopeEpoch(),row=getSTContext().chat.at(-1);
        void import('./core/county_story_sync.js').then(m=>m.afterAnswer(api.phone,phoneScope,row,
          ()=>epoch===getChatScopeEpoch()&&row===getSTContext().chat.at(-1)));
      }
      const rxLastIdx = Array.isArray(rxSess?.messages) ? rxSess.messages.length - 1 : -1;
      const rxSourceRef = rxLastIdx >= 0 ? buildMessageSourceRef(rxSess.messages, rxLastIdx) : null;
      const rxGuard = createDeferredTaskGuard({
        getSession: () => resolveCurrentSession(getSTContext()),
        sourceRef: rxSourceRef,
      });
      setTimeout(() => {
        if (!rxGuard.isCurrent()) return;
        if (api.livingWorld?.isEnabled?.() && typeof api.livingWorld.commitTurn === 'function') {
          try {
            const liveConfirm = resolveCurrentSession(getSTContext());
            const turnKey = rxSourceRef
              ? `f${rxSourceRef.floorIndex}_s${rxSourceRef.swipeId}_${rxSourceRef.contentHash}`
              : null;
            if (liveConfirm?.cardId && liveConfirm?.chatKey) {
              api.livingWorld.commitTurn({
                cardId: liveConfirm.cardId,
                chatKey: liveConfirm.chatKey,
                branchKey: liveConfirm.branchKey,
                turnKey,
                statData: liveConfirm.mvuStatData,
                presentActorNames: liveConfirm.presentActorNames,
                recentText: liveConfirm.recentText,
                playerAction: liveConfirm.playerAction,
                currentFloor: liveConfirm.currentFloor,
                campusStage: liveConfirm.campusStage,
                luanhongUnlocked: Boolean(liveConfirm.luanhongUnlocked),
              });
            }
          } catch {
            // 确认回合提交异常不得阻断主界面刷新
          }
        }
        scanBubblesNow();
        maybeScheduleAsyncDiary().catch(() => {});
        maybeAutoTingfengAfterReply(rxGuard)
          .catch(() => {})
          .finally(() => {
            if (rxGuard.isCurrent()) {
              syncSideCompanion();
              immersiveShell?.onMessageUpdated?.();
            }
          });
        maybeNotifyNewAchievements().catch(() => {});
      }, 80);
      // MVU 异步解析 <UpdateVariable> 通常耗时 300~1500ms，补两档延迟复刷确保人物志与全局状态栏必见新值
      for (const retryMs of [650, 1800]) {
        setTimeout(() => {
          if (!rxGuard.isCurrent()) return;
          syncSideCompanion();
          immersiveShell?.onMessageUpdated?.();
        }, retryMs);
      }
    });
    const syncUserSpaceFromHost = () => {
      const readyHandle = getSTContext()?.user?.handle;
      if (store.userSpace === 'default' && typeof readyHandle === 'string' && readyHandle.trim() && readyHandle.trim() !== 'default') {
        store.userSpace = readyHandle.trim();
        api.hydrateRuntimePrefs().then((hp) => {
          if (hp?.ok) cachedLuanhongUnlocked = Boolean(hp.data.luanhongUnlocked);
        }).catch(() => {});
      }
    };
    registerHostEvent(ev.APP_READY, () => {
      syncUserSpaceFromHost();
      mountExtensionsMenuButton();
      registerJinheSlashCommands();
      api.countyControl?.syncScenePortraitPrompt?.({ enabled: false });
      api.countyControl?.syncDialectPrompt?.();
      syncPromptForCurrentChat().catch(() => {});
      setTimeout(() => {
        scanBubblesNow();
        syncSideCompanion();
      }, 120);
    });

    let slashCommandsRegistered = false;
    function registerJinheSlashCommands() {
      if (slashCommandsRegistered) return;
      const stCtx = getSTContext();
      const parser = stCtx?.SlashCommandParser;
      const SlashCommand = stCtx?.SlashCommand;
      if (!parser || typeof parser.addCommandObject !== 'function' || !SlashCommand || typeof SlashCommand.fromProps !== 'function') {
        return;
      }
      slashCommandsRegistered = true;
      try {
        parser.addCommandObject(
          SlashCommand.fromProps({
            name: 'jinhe-panel',
            helpString: '一键展开或收起右侧「金河宇宙」随身伴侣栏',
            callback: () => {
              companionPanel?.toggle?.();
              return '已切换金河随身伴侣栏状态';
            },
          }),
        );
        parser.addCommandObject(
          SlashCommand.fromProps({
            name: 'jinhe-news',
            helpString: '立即触发一次「世间听风」并在伴侣栏查看本局市井风声',
            callback: async () => {
              const res = await api.tingfeng?.listen?.();
              companionPanel?.open?.('tingfeng');
              return res?.ok ? (res.data?.skipped ? '当前暂无新的公开风声可听' : '已刷新世间听风') : res?.error?.message || '当前会话暂无法听风';
            },
          }),
        );
        parser.addCommandObject(
          SlashCommand.fromProps({
            name: 'jinhe-memo',
            helpString: '快速向本局记忆表追加一条常驻玩家备忘（用法：/jinhe-memo 备忘内容）',
            callback: async (_args, value) => {
              const text = String(value || '').trim();
              if (!text) return '用法：/jinhe-memo 请填写要置顶的备忘内容';
              const sess = resolveCurrentSession(getSTContext());
              if (!sess?.chatKey) return '请先打开一局聊天后再添加备忘';
              const saveRes = await api.memoryVault?.setPlayerMemo?.({
                cardId: sess.cardId,
                chatKey: sess.chatKey,
                branchKey: sess.branchKey,
                appendEntry: text,
              });
              return saveRes?.ok ? `已加入常驻备忘：${text}` : saveRes?.error?.message || '备忘保存失败';
            },
          }),
        );
        parser.addCommandObject(
          SlashCommand.fromProps({
            name: 'jinhe-os',
            helpString: '进入或退出金河宇宙 OS 6.0 沉浸大厅（用法：/jinhe-os 或 /jinhe-os exit）',
            callback: (_args, value) => {
              const arg = String(value || '').trim().toLowerCase();
              if (arg === 'exit' || arg === 'off' || arg === 'companion') {
                immersiveShell?.exitImmersive?.();
                return '已退出沉浸模式并还原原生酒馆';
              }
              if (arg === 'stage') {
                immersiveShell?.enterImmersive?.('stage');
                return '已进入金河沉浸对话舞台';
              }
              immersiveShell?.enterImmersive?.('lobby');
              return '已进入金河宇宙 OS 6.0 游戏大厅';
            },
          }),
        );
      } catch {
        // 宿主斜杠命令 API 差异时静默降级，绝不阻塞插件启动
      }
    }
    const onMvuUpdated = () => {
      syncSideCompanion();
      immersiveShell?.onMessageUpdated?.();
      maybeScheduleAsyncDiary().catch(() => {});
    };
    if (ev.VARIABLE_UPDATE_ENDED) {
      registerHostEvent(ev.VARIABLE_UPDATE_ENDED, onMvuUpdated);
    } else if (typeof globalThis.eventOn === 'function' && globalThis.Mvu?.events?.VARIABLE_UPDATE_ENDED) {
      try {
        globalThis.eventOn(globalThis.Mvu.events.VARIABLE_UPDATE_ENDED, onMvuUpdated);
      } catch {
        // 忽略非酒馆助手环境
      }
    }
    // 若 APP_READY 已在启动前触发，立即补齐用户空间与斜杠命令注册
    syncUserSpaceFromHost();
    registerJinheSlashCommands();
    return true;
  }

  if (typeof document !== 'undefined') {
    const onLazyUiError = (err, key) => {
      showToast(`模块「${key}」加载失败，可重试：${err?.message || '网络或脚本异常'}`, 'error');
    };
    const drawerHandle = createLazyUiHandle({
      loader: uiModuleLoader,
      key: 'drawer',
      factoryName: 'createJinheDrawer',
      createOptions: () => ({
        api,
        getSession: () => resolveCurrentSession(getSTContext()),
        onBindingChanged: async () => {
          await mirrorBindingToChatMetadata();
          await syncPromptForCurrentChat();
          syncSideCompanion();
          immersiveShell?.onMessageUpdated?.();
        },
        onOpenCompanion: (tabId) => companionPanel?.open(tabId || 'now'),
        onEnterImmersive: (view) => immersiveShell?.enterImmersive?.(view || 'lobby'),
        onLayerOpen: () => mobileBackGuard?.pushSentinel?.(),
        onToggleFloorIllust: (next) => floorIllustCtrl?.setEnabled?.(next),
        onToast: showToast,
      }),
      onError: onLazyUiError,
    });
    drawer = {
      open: (tabId) => drawerHandle.callLazy('open', tabId),
      close: () => drawerHandle.callIfLoaded('close'),
      openMediaForActor: (actor) => drawerHandle.callLazy('openMediaForActor', actor),
      openMediaForMoment: (moment) => drawerHandle.callLazy('openMediaForMoment', moment),
      refreshCapsule: () => drawerHandle.callIfLoaded('refreshCapsule') || Promise.resolve(),
      sessionChanged: () => drawerHandle.callIfLoaded('sessionChanged') || Promise.resolve(),
    };

    const bubbleHandle = createLazyUiHandle({
      loader: uiModuleLoader,
      key: 'bubbleMount',
      factoryName: 'createBubbleMounter',
      createOptions: () => ({
        api,
        getSession: () => resolveCurrentSession(getSTContext()),
        onToast: showToast,
      }),
    });
    bubbleMounter = {
      scanAndMount: (messages) => {
        if (bubbleHandle.peek()) return bubbleHandle.callIfLoaded('scanAndMount', messages) || Promise.resolve();
        const list = Array.isArray(messages) ? messages : [];
        const hasMarker = list.some((m) => typeof m?.mes === 'string' && (m.mes.includes('jinhe-card') || m.mes.includes('【金河')));
        if (!hasMarker) return Promise.resolve();
        return bubbleHandle.callLazy('scanAndMount', messages);
      },
    };

    const floorIllustHandle = createLazyUiHandle({
      loader: uiModuleLoader,
      key: 'floorIllust',
      factoryName: 'createFloorIllustController',
      createOptions: () => ({
        api,
        getSession: () => resolveCurrentSession(getSTContext()),
        onToast: showToast,
      }),
    });
    floorIllustCtrl = {
      setEnabled: (next) => (next ? floorIllustHandle.callLazy('setEnabled', true) : floorIllustHandle.callIfLoaded('setEnabled', false)),
      startObserverIfEnabled: () => floorIllustHandle.callIfLoaded('startObserverIfEnabled'),
      stopObserver: () => floorIllustHandle.callIfLoaded('stopObserver'),
      refreshAll: () => floorIllustHandle.callIfLoaded('refreshAll'),
      syncSavedCards: () => floorIllustHandle.callIfLoaded('syncSavedCards'),
    };

    const companionHandle = createLazyUiHandle({
      loader: uiModuleLoader,
      key: 'companionPanel',
      factoryName: 'createCompanionPanel',
      createOptions: () => ({
        api,
        getSession: () => resolveCurrentSession(getSTContext()),
        onOpenHub: (tabId) => drawer?.open(tabId || 'overview'),
        onEnterImmersive: (view) => immersiveShell?.enterImmersive?.(view || 'lobby'),
        onOpenTianjige: (actor) => {
          uiModuleLoader
            .load('tianjigeModal')
            .then((mod) =>
              mod.openTianjigeModal({
                api,
                getSession: () => resolveCurrentSession(getSTContext()),
                actor: actor || null,
                entrySource: 'companion_panel',
                onToast: showToast,
              }),
            )
            .catch(() => {});
        },
        onOpenMediaForActor: (actor) => drawer?.openMediaForActor?.(actor),
        onOpenMediaForMoment: (moment) => drawer?.openMediaForMoment?.(moment),
        onToggleFloorIllust: (next) => floorIllustCtrl?.setEnabled?.(next),
        onHideSideBall: () => sideWidget?.setHidden?.(true),
        onLayerOpen: () => mobileBackGuard?.pushSentinel?.(),
        onToast: showToast,
      }),
      onError: onLazyUiError,
    });
    companionPanel = {
      open: (tabId) => companionHandle.callLazy('open', tabId),
      toggle: () => companionHandle.callLazy('toggle'),
      close: () => companionHandle.callIfLoaded('close'),
      isOpen: () => Boolean(companionHandle.callIfLoaded('isOpen')),
      sessionChanged: () => companionHandle.callIfLoaded('sessionChanged'),
      checkAlertState: () => Boolean(companionHandle.callIfLoaded('checkAlertState')),
      refreshIfOpen: () => companionHandle.callIfLoaded('refreshIfOpen'),
    };

    const immersiveHandle = createLazyUiHandle({
      loader: uiModuleLoader,
      key: 'immersiveStage',
      factoryName: 'createImmersiveShellController',
      createOptions: () => ({
        api,
        getSession: () => resolveCurrentSession(getSTContext()),
        onOpenHub: (tabId) => drawer?.open(tabId || 'overview'),
        onOpenMediaForActor: (actor) => drawer?.openMediaForActor?.(actor),
        onOpenMediaForMoment: (moment) => drawer?.openMediaForMoment?.(moment),
        onToggleFloorIllust: (next) => floorIllustCtrl?.setEnabled?.(next),
        onCloseCompanion: () => companionPanel?.close?.(),
        onLayerOpen: () => mobileBackGuard?.pushSentinel?.(),
        onToast: showToast,
      }),
      onError: onLazyUiError,
    });
    immersiveShell = {
      enterImmersive: (view) => immersiveHandle.callLazy('enterImmersive', view),
      exitImmersive: () => immersiveHandle.callIfLoaded('exitImmersive'),
      onSessionChanged: () => immersiveHandle.callIfLoaded('onSessionChanged'),
      onMessageUpdated: () => immersiveHandle.callIfLoaded('onMessageUpdated'),
      setGenerating: (flag) => immersiveHandle.callIfLoaded('setGenerating', flag),
      destroy: () => immersiveHandle.callIfLoaded('destroy'),
      getBackGuardEntries: () => immersiveHandle.callIfLoaded('getBackGuardEntries') || [],
    };

    const getOverlayCloseStack = () => [
      ...(immersiveShell ? immersiveShell.getBackGuardEntries() : []),
      {
        isOpen: () => Boolean(document.getElementById('jinhe-os-overlay') && !document.getElementById('jinhe-os-overlay').hidden),
        close: () => drawer?.close?.(),
      },
      {
        isOpen: () => Boolean(companionPanel?.isOpen?.()),
        close: () => companionPanel?.close?.(),
      },
      {
        isOpen: () => Boolean(document.getElementById('jinhe-dossier-overlay')),
        close: () => closeDossierModal(),
      },
      {
        isOpen: () => Boolean(document.getElementById('jinhe-graph-overlay')),
        close: () => closeRelationGraphModal(),
      },
      {
        isOpen: () => Boolean(document.getElementById('jinhe-visit-overlay')),
        close: () => closePrivateVisitModal(),
      },
      {
        isOpen: () => Boolean(document.getElementById('jinhe-tianjige-overlay')),
        close: () => closeTianjigeModal(),
      },
      {
        isOpen: () => Boolean(document.getElementById('jinhe-lightbox-overlay')),
        close: () => closeImageLightbox(),
      },
    ];
    mobileBackGuard = createMobileBackGuard({ getCloseStack: getOverlayCloseStack });
    mobileBackGuard.install();
    const onTianjigeOpen = () => mobileBackGuard.pushSentinel();
    document.addEventListener('jinhe:tianjige-open', onTianjigeOpen);
    escGuard = installGlobalEscStack(getOverlayCloseStack);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        api.sound?.suspend?.();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pagehide', () => {
        if (retryTimer) {
          clearInterval(retryTimer);
          retryTimer = null;
        }
        document.removeEventListener('visibilitychange', onVisibilityChange);
        escGuard?.uninstall?.();
        document.removeEventListener('jinhe:tianjige-open', onTianjigeOpen);
        mobileBackGuard?.destroy?.();
        immersiveShell?.destroy?.();
        floorIllustCtrl?.stopObserver?.();
        cancelAllAiActivities();
        api.crossCard?.destroy?.();
        api.sound?.dispose?.();
        while (boundHostEvents.length > 0) {
          const item = boundHostEvents.pop();
          try {
            if (typeof item.source?.removeListener === 'function') {
              item.source.removeListener(item.eventName, item.handler);
            } else if (typeof item.source?.off === 'function') {
              item.source.off(item.eventName, item.handler);
            }
          } catch {
            // ignore
          }
        }
      }, { once: true });
    }

    sideWidget = createSideArtifactWidget({
      onOpen: () => companionPanel?.toggle(),
      onVisibilityChange: (hidden) => {
        syncWidgetMenuLabel();
        if (hidden) {
          showToast('金河悬浮球已隐藏，随时可在输入框左侧「魔法棒扩展菜单」里重新显示', 'info');
        }
      },
    });
    sideWidget.mount(document.body);
    syncWidgetMenuLabel();
    const achievementToastHandle = createLazyUiHandle({
      loader: uiModuleLoader,
      key: 'achievementToast',
      factoryName: 'createAchievementToastStack',
      createOptions: () => ({
        onGotoArchive: () => drawer?.open('stones'),
      }),
    });
    achievementToasts = {
      pushUnlocks: (items) => (Array.isArray(items) && items.length > 0 ? achievementToastHandle.callLazy('pushUnlocks', items) : undefined),
    };
    const openDrawerEntry = (tabId, opts) => {
      if (opts && typeof opts === 'object' && opts.actorId && tabId === 'wanxiang') {
        drawer?.open?.('wanxiang');
        return;
      }
      drawer?.open?.(tabId || 'overview');
    };
    const openCompanionEntry = (tabId) => companionPanel?.open?.(tabId || 'now');
    const openActorEntry = (actorOrId) => {
      const actor = typeof actorOrId === 'string' ? { actorId: actorOrId } : actorOrId;
      if (actor && drawer?.openMediaForActor) {
        drawer.openMediaForActor(actor);
      } else {
        companionPanel?.open?.('now');
      }
    };
    const enterImmersiveEntry = (view = 'lobby') => immersiveShell?.enterImmersive?.(view);
    const exitImmersiveEntry = () => immersiveShell?.exitImmersive?.();
    let quickSetupAutoTriggered = false;
    const openQuickSetupEntry = async ({ force = true } = {}) => {
      try {
        if (!force && typeof localStorage !== 'undefined' && localStorage.getItem('jinhe_os_quick_setup_done_v1') === '1') {
          return null;
        }
        const sess = resolveCurrentSession(getSTContext());
        const scopeKey = `${sess?.cardId || 'jinhe.modern.county'}::${sess?.chatKey || 'default'}::${sess?.branchKey || 'main'}`;
        const mod = await import('./ui/quick_setup_wizard.js');
        return mod.openQuickSetupWizard({
          api,
          scopeKey,
          immersiveShell,
          onApplied: () => {
            syncSideCompanion();
            immersiveShell?.onMessageUpdated?.();
          },
          onToast: showToast,
        });
      } catch {
        return null;
      }
    };
    const maybeOpenQuickSetup = () => {
      if (quickSetupAutoTriggered) return;
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('jinhe_os_quick_setup_done_v1') === '1') return;
      } catch {}
      const sess = resolveCurrentSession(getSTContext());
      const cid = String(sess?.cardId || '');
      // 仅在首次打开真金河角色卡时自动弹出一次，玩其他普通卡绝不打扰
      if (!cid.startsWith('jinhe.')) return;
      quickSetupAutoTriggered = true;
      openQuickSetupEntry({ force: false });
    };
    api.openDrawer = openDrawerEntry;
    api.openCompanion = openCompanionEntry;
    api.enterImmersive = enterImmersiveEntry;
    api.exitImmersive = exitImmersiveEntry;
    api.openQuickSetupWizard = openQuickSetupEntry;
    api.maybeOpenQuickSetup = maybeOpenQuickSetup;
    if (api.wanxiang && typeof api.wanxiang === 'object') {
      api.wanxiang.openActor = openActorEntry;
    }
    if (globalThis.__jinheOS) {
      globalThis.__jinheOS.pushAchievementToasts = (items) => achievementToasts?.pushUnlocks(items);
      globalThis.__jinheOS.openDrawer = openDrawerEntry;
      globalThis.__jinheOS.openCompanion = openCompanionEntry;
      globalThis.__jinheOS.openActor = openActorEntry;
      globalThis.__jinheOS.enterImmersive = enterImmersiveEntry;
      globalThis.__jinheOS.exitImmersive = exitImmersiveEntry;
      globalThis.__jinheOS.openQuickSetupWizard = openQuickSetupEntry;
    }
    syncSideCompanion();
    setTimeout(maybeOpenQuickSetup, 650);
  }

  // 修复 ST 1.19.1 启动竞态：有界重试等待 eventSource 与 #extensionsMenu 同时就绪（最多 40 次 × 250ms）
  const initialEventsOk = bindHostEventsIfReady();
  const initialMenuOk = Boolean(typeof document === 'undefined' || document.getElementById(MENU_ITEM_ID));
  if (!initialEventsOk || !initialMenuOk) {
    let attempts = 0;
    retryTimer = setInterval(() => {
      attempts += 1;
      const okEvents = bindHostEventsIfReady();
      const okMenu = Boolean(typeof document === 'undefined' || document.getElementById(MENU_ITEM_ID));
      if ((okEvents && okMenu) || attempts >= 40) {
        clearInterval(retryTimer);
        retryTimer = null;
        syncPromptForCurrentChat().catch(() => {});
        scanBubblesNow();
      }
    }, 250);
  }

  await prefsHydratePromise;
  await syncPromptForCurrentChat();
  setTimeout(scanBubblesNow, 80);
}

if (typeof document !== 'undefined') {
  if (typeof globalThis.jQuery === 'function') {
    globalThis.jQuery(() => {
      bootstrap().catch(() => {});
    });
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => bootstrap().catch(() => {}));
  } else {
    bootstrap().catch(() => {});
  }
}

