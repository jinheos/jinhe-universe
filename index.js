import {createAppRegistry,OS82_SHARE_PROMPT_KEY,resolveOs82SharedPrompt} from './core/control_registry.js';
import { readUniversalState, activeFeatures, fieldOptions } from './core/chat_scope.js';
import { scopedCountyFilter, filterCountyPrompt, VISIBILITY_NOTE } from './core/county_visibility.js';
/**
 * 金河宇宙 OS · 万世留痕（SillyTavern 1.19.1 官方前端扩展入口）
 *
 * 挂载路径：public/scripts/extensions/third-party/jinhe-universe/index.js
 * 兼容：SillyTavern 1.19.1（零服务端依赖，支持 generate_interceptor 同步拦截与 chatMetadata 指针跟随）
 */

import { detectCardId } from './core/registry.js';
import { phoneEvidence, recognize as recognizeUniversalCard } from './core/universal_var_bridge.js';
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
import { ensureStyleSheet, ensureStyleSheets } from './core/style_loader.js';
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
import { captureChatScope,bumpChatScopeEpoch,getChatScopeEpoch,bindInstance,accountSpace,newInstallId } from './core/chat_scope.js';
import { extractAutoStreetGossipCandidate } from './core/tingfeng_engine.js';
import { buildMessageSourceRef, createDeferredTaskGuard } from './core/source_validity.js';
import { normalizeScribeConfig } from './core/scribe_assistants.js';
import { stripControlBlocksForSummary } from './core/chronicle.js';
import { stripStoryImageMarkers } from './core/story_images.js';

const PROMPT_KEY = 'jinhe_universe_lore';
const OS84_PHONE_SYNC_PROMPT_KEY = 'jinhe_os84_phone_sync';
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
  immersiveStage: async () => {
    const styleReady = ensureStyleSheet('immersive').catch(() => null);
    ensureStyleSheets(['phone', 'drawer_domains', 'overlays']).catch(() => {});
    const [mod] = await Promise.all([import('./ui/immersive_stage.js'), styleReady]);
    return mod;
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

const phoneCache=new WeakMap();
function hasOriginalPhone(card){
  if(!card)return false;
  if(!phoneCache.has(card))phoneCache.set(card,/uniphone/i.test(JSON.stringify(card.data?.extensions||{})));
  return phoneCache.get(card);
}
let universalGenerating=false;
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
  const instance = bindInstance(ctx,charObj);
  const match = detectCardId(charObj);
  const declaration = charObj?.data?.extensions?.jinhe;
  const legacyCampus = match.cardId==='jinhe.modern.campus' && match.source==='heuristic' &&
    hasOriginalPhone(charObj);
  const recognized = legacyCampus || match.source==='declared' && declaration?.universe==='jinhe' &&
    declaration?.era===match.meta?.era && Array.isArray(declaration?.capabilities);
  const detected = recognized ? match : {cardId:null,meta:null,source:'generic'};
  const chatId = typeof ctx.getCurrentChatId === 'function' ? ctx.getCurrentChatId() : ctx.chatId;
  const rawChatId = chatId ? String(chatId) : null;

  // 结合 ST 1.19.1 chatMetadata.integrity 与 jinhe_universe_chat_uid 建立真正分支隔离键（兼顾旧单聊与 v1.4 父子谱系）
  const identity = resolveSessionBranchIdentity(ctx.chatMetadata, {
    rawChatId,
    cardId: detected.cardId,
    defaultBranchKey: DEFAULT_BRANCH_KEY,
    unpersistedUids: unpersistedChatUids,
  });

  if (instance && identity.chatKey && !detected.cardId) {
    identity.chatKey = JSON.stringify([instance.instanceId,rawChatId]);
  }
  if (instance && detected.cardId && identity.chatKey && ctx.chatMetadata) {
    const owner=ctx.chatMetadata.jh8Owner;
    if (owner !== instance.instanceId) {
      if (owner) {
        identity.chatKey = 'jhchat_' + newInstallId();
        ctx.chatMetadata[CHAT_UID_METADATA_KEY]=identity.chatKey;
        identity.chatUidDirty=true;
        if (identity.lineage) identity.lineage.rootChatUid=identity.chatKey;
      }
      ctx.chatMetadata.jh8Owner=instance.instanceId;
      identity.metadataDirty=true;
    }
  }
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

  const universalRecCache = globalThis.__jh8RecCache || (globalThis.__jh8RecCache = new WeakMap());
  let universalRec = null;
  if (!detected.cardId && charObj) {
    universalRec = universalRecCache.get(charObj);
    if (!universalRec) {
      universalRec = recognizeUniversalCard(charObj.data || charObj);
      universalRecCache.set(charObj, universalRec);
    }
    const state = readUniversalState({ ...instance, rawChatId, branchKey: identity.branchKey }, ctx.chatMetadata?.integrity);
    const { prefs } = state;
    const device = phoneEvidence(charObj.avatar, universalRec.native, prefs.deviceChoice);
    const native = device.native;
    const enabled = activeFeatures(state, native);
    const pickedGenre = prefs.genre && prefs.genre !== 'auto' ? prefs.genre : prefs.pack?.appearance?.genre;
    universalRec = { ...universalRec, device, native, enabled, options: { ...fieldOptions(prefs), enabled },
      effectiveGenre: prefs.enabled === false ? '' : pickedGenre || universalRec.genre || 'neutral' };
  }

  return {
    cardId: detected.cardId,
    ...instance,
    avatar: String(charObj?.avatar || '').trim(),
    universalFeatures: universalRec?.enabled,
    universalOptions: universalRec?.options,
    receiptProvider: !detected.cardId && charObj?.data?.extensions?.jinheAdapter?.receiptVersion===1,
    universalGenre: universalRec?.effectiveGenre || '',
    nativePhoneDetected: Boolean(universalRec?.native),
    deviceEvidence: universalRec?.device,
    generating:universalGenerating,
    answerKey:JSON.stringify([chatMessages.length,chatMessages.at(-1)?.send_date,chatMessages.at(-1)?.swipe_id,
      !detected.cardId ? buildMessageSourceRef(chatMessages,chatMessages.length-1)?.contentHash : '']),
    cardOrigin:recognized?'jinhe_official':charObj?.data?.extensions?.jinheAdapter?.protocolVersion===1?'third_party_declared':'third_party_generic',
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
      ctx.setExtensionPrompt(OS82_SHARE_PROMPT_KEY, '', 1, 2);
      ctx.setExtensionPrompt(OS84_PHONE_SYNC_PROMPT_KEY, '', 1, 2);
    }
  } catch {
    // 静默兜底
  }
}

function buildOs84PhoneSyncPromptText(local) {
  if (!local || local.phoneSyncMode !== 'story_sync') return '';
  const cleanLine = (s, max = 90) => String(s || '')
    .replace(/<(?:private|think|thinking|thought|UpdateVariable|details|script|style)[^>]*>[\s\S]*?<\/(?:private|think|thinking|thought|UpdateVariable|details|script|style)>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
  const chatPieces = [];
  const threads = local.threads && typeof local.threads === 'object' ? Object.entries(local.threads) : [];
  for (const [rawKey, th] of threads) {
    const lines = Array.isArray(th?.lines) ? th.lines : [];
    if (!lines.length) continue;
    let peerName = rawKey;
    try { peerName = JSON.parse(rawKey)?.name || rawKey; } catch {}
    peerName = cleanLine(peerName, 20) || '联系人';
    const recent = lines.filter((l) => l && l.kind !== 'retracted' && String(l.text || l.location || '').trim()).slice(-4);
    for (const ln of recent) {
      const txt = cleanLine(ln.text || ln.location || ln.note || '', 72);
      if (!txt) continue;
      const ts = Number(ln.at || 0);
      chatPieces.push({ ts, text: `${ln.mine ? `我对${peerName}发消息` : `${peerName}在手机里回复`}：「${txt}」` });
    }
  }
  chatPieces.sort((a, b) => a.ts - b.ts);
  const recentChats = chatPieces.slice(-5).map((x) => x.text);

  const peekPieces = [];
  const peeks = local.peekDevices && typeof local.peekDevices === 'object' ? Object.values(local.peekDevices) : [];
  for (const pk of peeks.sort((a, b) => Number(b?.lastPeekAt || 0) - Number(a?.lastPeekAt || 0)).slice(0, 1)) {
    if (!pk?.actorName) continue;
    const hints = [];
    if (pk.remarkForUser) hints.push(`对方把你备注为「${cleanLine(pk.remarkForUser, 18)}」`);
    const topSearch = Array.isArray(pk.searches) ? pk.searches[0]?.query : '';
    if (topSearch) hints.push(`最近搜过「${cleanLine(topSearch, 28)}」`);
    const topMemo = Array.isArray(pk.memos) ? (pk.memos[0]?.crossedText || pk.memos[0]?.finalText || '') : '';
    if (topMemo) hints.push(`备忘录写着「${cleanLine(topMemo, 36)}」`);
    if (hints.length) {
      peekPieces.push(`玩家私下翻看过${cleanLine(pk.actorName, 20)}的手机（对方本人不知情，除非玩家主动提起）：${hints.join('；')}。`);
    }
  }

  if (!recentChats.length && !peekPieces.length) return '';
  const blocks = ['[随身手机近期同步（玩家主动开启剧情同步）]'];
  if (recentChats.length) blocks.push(`近期手机私聊：${recentChats.join('；')}`);
  if (peekPieces.length) blocks.push(...peekPieces);
  return blocks.join('\n').slice(0, 620);
}

function syncOs84PhonePrompt(ctx, sess) {
  try {
    if (!ctx || typeof ctx.setExtensionPrompt !== 'function') return '';
    if (!sess || sess.cardId || Boolean(ctx.groupId)) {
      ctx.setExtensionPrompt(OS84_PHONE_SYNC_PROMPT_KEY, '', 1, 2);
      return '';
    }
    const { local } = readUniversalState(sess, ctx.chatMetadata?.integrity || '', globalThis.localStorage);
    const text = buildOs84PhoneSyncPromptText(local);
    ctx.setExtensionPrompt(OS84_PHONE_SYNC_PROMPT_KEY, text, 1, 2);
    return text;
  } catch {
    return '';
  }
}

function syncOs82SharedPrompt(ctx, sess, liveChat = null) {
  try {
    if (!ctx || typeof ctx.setExtensionPrompt !== 'function') return '';
    const text = resolveOs82SharedPrompt({
      sess,
      integrity: ctx.chatMetadata?.integrity || '',
      chat: Array.isArray(liveChat) ? liveChat : (Array.isArray(ctx.chat) ? ctx.chat : []),
    });
    ctx.setExtensionPrompt(OS82_SHARE_PROMPT_KEY, text, 1, 2);
    return text;
  } catch {
    return '';
  }
}

function showToast(message, kind = 'info') {
  try {
    if (globalThis.toastr) {
      if (kind === 'error' && typeof globalThis.toastr.error === 'function') {
        globalThis.toastr.error(message, '金河宇宙');
        return;
      }
      if (kind === 'warning' && typeof globalThis.toastr.warning === 'function') {
        globalThis.toastr.warning(message, '金河宇宙');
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
  const userSpace = accountSpace(initCtx) || ('isolated-' + Date.now());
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
  let registered=null;
  const session = () => resolveCurrentSession(getSTContext());
  const openTools = async ({mount, initial, onExit}={}) => {
    const epoch=getChatScopeEpoch();
    try {
      const m=await import('./ui/universal.js');
      if (epoch===getChatScopeEpoch() && (!mount||mount.isConnected)) m.openTools({mount,initial,onExit,host:getSTContext,session,api,suggested:registered?.epoch===epoch?registered.data:null});
    } catch(e) { showToast(e.message,'warning'); }
  };
  let pendingOrder=null;
  const appRegistry=createAppRegistry(()=>{
    const c=session();
    return c.instanceId&&c.rawChatId&&c.branchKey&&c.userSpace?JSON.stringify([c.instanceId,c.rawChatId,c.branchKey,c.userSpace,getChatScopeEpoch()]):'';
  },route=>api.extensions.v1.openControl(route),owner=>Array.from(document.scripts).some(tag=>{
    if(!tag.src)return false;
    const u=new URL(tag.src);
    return u.origin===location.origin&&u.pathname.startsWith('/scripts/extensions/third-party/'+owner+'/');
  }));
  api.extensions={v1:Object.freeze({
    apps:Object.freeze({version:appRegistry.version,register:appRegistry.register,list:appRegistry.list,open:appRegistry.open}),
    features:()=>['reading','actors','portrait','notes','device','places','home','apps'],
    open:openTools,
    openControl:async(route)=>{
      const guard=captureChatScope(session());
      const m=await import('./ui/control_center.js');
      if(guard.isCurrent(session()))m.openControl({session,host:getSTContext,api,route});
    },
    // A trusted live card can offer an operation. Never accept code from an adapter pack.
    offer(order, handler) {
      const ctx=session();
      if (!ctx.instanceId || !ctx.rawChatId || ctx.cardId || !ctx.universalFeatures?.includes('apps') ||
          !ctx.receiptProvider || typeof handler!=='function' ||
          !order || typeof order.id!=='string' || !/^[a-zA-Z0-9_.-]{1,80}$/.test(order.id) ||
          !Number.isSafeInteger(order.minor) || order.minor<=0 ||
          ![order.title,order.payee,order.unit].every(v=>typeof v==='string'&&v.trim()&&v.length<=60))return false;
      const {id,minor,title,payee,unit}=order;
      const scope=JSON.stringify([ctx.userSpace,ctx.instanceId,ctx.rawChatId,ctx.branchKey,ctx.answerKey,getChatScopeEpoch()]);
      pendingOrder={scope,quote:Object.freeze({id,minor,title,payee,unit}),handler};
      return true;
    },
    currentOffer(){
      const c=session();
      if(!pendingOrder || pendingOrder.scope!==JSON.stringify([c.userSpace,c.instanceId,c.rawChatId,c.branchKey,c.answerKey,getChatScopeEpoch()]) ||
         c.cardId || !c.universalFeatures?.includes('apps') || !c.receiptProvider)return null;
      return pendingOrder.quote;
    },
    async resolveOffer(quote, action, click) {
      if (!(click instanceof MouseEvent) || !click.isTrusted || click.type!=='click' || !quote || quote!==api.extensions.v1.currentOffer() ||
          !['submit','lookup'].includes(action) || pendingOrder.busy) return null;
      const issued=pendingOrder;
      issued.busy=true;
      let timer;
      try {
        const result=await Promise.race([
          issued.handler({action,quote,requestId:quote.id}),
          new Promise(resolve=>{timer=setTimeout(()=>resolve(null),15000);}),
        ]);
        if (api.extensions.v1.currentOffer()!==quote || result?.requestId!==quote.id ||
            result.minor!==quote.minor || result.unit!==quote.unit || result.payee!==quote.payee ||
            !['paid','rejected'].includes(result.status))return null;
        return {id:quote.id,status:result.status};
      } finally { clearTimeout(timer);issued.busy=false; }
    },
    async register(text){
      const epoch=getChatScopeEpoch(),ctx=session();
      if(!ctx.instanceId||!ctx.rawChatId||typeof text!=='string')return null;
      const {validateAdapter}=await import('./core/universal_pack.js');
      const data=validateAdapter(text);
      if(epoch!==getChatScopeEpoch()||ctx.instanceId!==session().instanceId)return null;
      const key=JSON.stringify(data);
      if(registered?.epoch===epoch && registered.data===key)return registered.id;
      const id=newInstallId();
      registered={epoch,data:key,id};
      return id;
    },
    unregister(id){
      if(registered?.epoch!==getChatScopeEpoch()||registered.id!==id)return false;
      registered=null;return true;
    },
  })};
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
        nowSess.instanceId === sess.instanceId &&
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
      if (!sess.chatKey) {
        clearExtensionPrompt(liveCtx);
        return;
      }
      if (!sess.cardId) {
        if (liveCtx && typeof liveCtx.setExtensionPrompt === 'function') {
          liveCtx.setExtensionPrompt(PROMPT_KEY, '', 1, 2);
        }
        syncOs82SharedPrompt(liveCtx, sess, Array.isArray(chat) ? chat : null);
        syncOs84PhonePrompt(liveCtx, sess);
        return;
      }
      syncOs82SharedPrompt(liveCtx, sess, Array.isArray(chat) ? chat : null);
      syncOs84PhonePrompt(liveCtx, sess);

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

  let wandQuickMenuEl = null;
  let wandOutsideCleanup = null;

  function closeWandQuickMenu() {
    if (wandOutsideCleanup) {
      wandOutsideCleanup();
      wandOutsideCleanup = null;
    }
    if (wandQuickMenuEl) {
      wandQuickMenuEl.remove();
      wandQuickMenuEl = null;
    }
  }

  function syncWidgetMenuLabel() {
    const toggleLabel = document.getElementById('jinhe-os-toggle-ball-label');
    if (toggleLabel && sideWidget?.isHidden) {
      toggleLabel.textContent = sideWidget.isHidden() ? '显示金河悬浮球' : '隐藏金河悬浮球';
    }
  }

  function openWandQuickMenu(anchorEl) {
    if (typeof document === 'undefined' || !document.body) return;
    if (wandQuickMenuEl) {
      closeWandQuickMenu();
      return;
    }

    const panel = document.createElement('div');
    panel.id = 'jinhe-os-wand-menu';
    panel.className = 'jh-wand-menu';
    panel.setAttribute('role', 'menu');
    panel.setAttribute('aria-label', '金河宇宙快捷菜单');

    const head = document.createElement('div');
    head.className = 'jh-wand-menu-head';
    const title = document.createElement('strong');
    title.textContent = '金河宇宙 OS 8.2';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'jh-wand-menu-close';
    closeBtn.setAttribute('aria-label', '关闭菜单');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeWandQuickMenu();
    });
    head.append(title, closeBtn);
    panel.appendChild(head);

    const actions = [
      {
        id: 'jinhe-os-open-phone-item',
        icon: 'fa-solid fa-mobile-screen-button',
        label: '打开随身手机',
        hint: '微信 · 微博 · 小红书 · 星探 · 时尚衣橱',
        onClick: () => api?.openUniversalApp?.('home'),
      },
      {
        id: 'jinhe-os-quick-setup-item',
        icon: 'fa-solid fa-wand-magic-sparkles',
        label: '小白一键设置 / 繁简',
        hint: '开关功能 · 繁简体切换 · 一步直达',
        onClick: () => api?.openBeginnerSetup?.(),
      },
      {
        id: 'jinhe-os-immersive-lobby-item',
        icon: 'fa-solid fa-gamepad',
        label: '进入沉浸大厅 / 人物志',
        hint: '沉浸阅读舞台 · 人物立绘与状态栏',
        onClick: () => immersiveShell?.enterImmersive?.('lobby'),
      },
      {
        id:'jh-ai-limits',icon:'fa-solid fa-sliders',label:'AI 输入与输出',hint:'星探 · 聊天 · 各功能字数与 token',
        onClick:async()=> (await import('./ui/generation_settings.js')).openGenerationSettings(api),
      },
      {
        id: 'jh82-menu',icon:'fa-solid fa-compass',label:'自由改数值 / 存档撤销',hint:'改体力金钱 · 玩法安装 · 12 次撤销',
        onClick:async()=>{const g=captureChatScope(session());const m=await import('./ui/control_center.js');
          if(g.isCurrent(session()))m.openControl({host:getSTContext,session,api});},
      },
      {
        id: 'jinhe-os-toggle-ball-item',
        icon: 'fa-solid fa-eye',
        labelId: 'jinhe-os-toggle-ball-label',
        label: sideWidget?.isHidden?.() ? '显示金河悬浮球' : '隐藏金河悬浮球',
        hint: '显隐侧边浮球',
        onClick: () => {
          if (!sideWidget?.toggleHidden) return;
          const nowHidden = sideWidget.toggleHidden();
          if (nowHidden) companionPanel?.close?.();
          syncWidgetMenuLabel();
        },
      },
      {
        id: 'jh8-menu',
        icon: 'fa-solid fa-sliders',
        label: '高级：本卡适配与副本',
        hint: '老手适配工坊 · 增强副本',
        onClick: () => openTools(),
      },
      {
        id: 'jinhe-os-hub-drawer-item',
        icon: 'fa-solid fa-scroll',
        label: '高级：金河总抽屉',
        hint: '世界舆图 · 收藏馆 · 生图工坊',
        onClick: () => drawer?.open('overview'),
      },
    ];

    for (const act of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = act.id;
      btn.className = 'jh-wand-menu-item';
      btn.setAttribute('role', 'menuitem');

      const ic = document.createElement('i');
      ic.className = act.icon;
      ic.setAttribute('aria-hidden', 'true');

      const txtWrap = document.createElement('span');
      txtWrap.className = 'jh-wand-menu-text';
      const lbl = document.createElement('span');
      lbl.className = 'jh-wand-menu-label';
      if (act.labelId) lbl.id = act.labelId;
      lbl.textContent = act.label;
      const hint = document.createElement('small');
      hint.className = 'jh-wand-menu-hint';
      hint.textContent = act.hint;
      txtWrap.append(lbl, hint);

      btn.append(ic, txtWrap);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeWandQuickMenu();
        act.onClick();
      });
      panel.appendChild(btn);
    }

    document.body.appendChild(panel);
    wandQuickMenuEl = panel;

    // 紧贴点击位置且严格限制在视口内（兼容桌面端与窄屏手机）
    try {
      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 720;
      const rect = anchorEl?.getBoundingClientRect?.();
      const pw = Math.min(252, vw - 20);
      panel.style.width = `${pw}px`;
      const ph = panel.offsetHeight || 280;
      let left = rect ? rect.left : Math.round((vw - pw) / 2);
      let top = rect ? rect.top - ph - 8 : Math.round((vh - ph) / 2);
      if (top < 12) top = rect ? Math.min(vh - ph - 12, rect.bottom + 8) : 12;
      left = Math.max(10, Math.min(vw - pw - 10, left));
      top = Math.max(10, Math.min(vh - ph - 10, top));
      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(top)}px`;
    } catch {}

    const onOutside = (ev) => {
      if (!wandQuickMenuEl) return;
      if (wandQuickMenuEl.contains(ev.target)) return;
      if (anchorEl && anchorEl.contains(ev.target)) return;
      closeWandQuickMenu();
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') closeWandQuickMenu();
    };
    setTimeout(() => {
      document.addEventListener('pointerdown', onOutside, true);
      document.addEventListener('keydown', onKey, true);
    }, 0);
    wandOutsideCleanup = () => {
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }

  function mountExtensionsMenuButton() {
    if (typeof document === 'undefined') return false;
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return false;

    // 清理旧版占位的 4 个独立魔棒条目，只保留 1 个干净总入口
    for (const legacyId of ['jh8-menu', 'jinhe-os-toggle-ball-item', 'jinhe-os-immersive-lobby-item', 'jinhe-os-quick-setup-item']) {
      const stale = menu.querySelector(`#${legacyId}`);
      if (stale) stale.remove();
    }

    if (document.getElementById(MENU_ITEM_ID)) {
      syncWidgetMenuLabel();
      return true;
    }

    const item = document.createElement('div');
    item.id = MENU_ITEM_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;

    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-scroll';
    const label = document.createElement('span');
    label.textContent = '金河宇宙 OS';

    item.appendChild(icon);
    item.appendChild(label);
    const trigger = (e) => {
      e?.stopPropagation?.();
      const rect = item.getBoundingClientRect?.();
      const extMenu = document.getElementById('extensionsMenu');
      if (extMenu) extMenu.style.display = 'none';
      openWandQuickMenu({ getBoundingClientRect: () => rect });
    };
    item.addEventListener('click', trigger);
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        trigger(e);
      }
    });
    menu.appendChild(item);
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
    const deviceEvents=['tw-uniphone:ready','tw-uniphone:mounted','tw-uniphone:unmounted','tw-uniphone-card:mounted','tw-uniphone-card:unmounted'];
    const deviceChanged=()=>globalThis.dispatchEvent(new CustomEvent('jinhe:universal-prefs-changed'));
    for(const name of deviceEvents)globalThis.addEventListener?.(name,deviceChanged);
    globalThis.addEventListener?.('pagehide',()=>{for(const name of deviceEvents)globalThis.removeEventListener?.(name,deviceChanged);},{once:true});
    registerHostEvent(ev.CHAT_CHANGED, () => {
      appRegistry.reset();
      pendingOrder=null;
      universalGenerating=false;
      document.getElementById('jh8-panel')?.close();
      immersiveShell?.onSessionChanged?.();
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'CHAT_CHANGED', session: resolveCurrentSession(getSTContext()) });
      closeImageLightbox();
      closeDossierModal();
      closePrivateVisitModal();
      closeRelationGraphModal();
      closeTianjigeModal();
      companionPanel?.sessionChanged?.();
      cancelAllAiActivities();
      registered=null;
      api.clearCardRegistration();
      void import('./core/phone_worldbook_context.js').then(m=>m.clearPhoneBookCache());
      api.annals?.onChatChanged?.();
      api.countyControl?.syncScenePortraitPrompt?.({ enabled: false });
      api.countyControl?.syncDialectPrompt?.();
      resetAndSync();
      drawer?.sessionChanged()?.catch(() => {});
      immersiveShell?.onSessionChanged?.();
      setTimeout(() => api?.maybeOpenQuickSetup?.(), 550);
    });
    registerHostEvent(ev.MESSAGE_DELETED, () => {
      document.getElementById('jh8-panel')?.close();
      bumpChatScopeEpoch();
      const deleted=resolveCurrentSession(getSTContext());
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_DELETED', session: deleted });
      if(deleted.cardId==='jinhe.modern.county' && deleted.declaration?.os7?.floorRecoveryVersion===1){
        const guard=captureChatScope(deleted);
        void import('./ui/mvu_guard.js').then(({countyMissingInput})=>{
          const live=resolveCurrentSession(getSTContext());
          if(!guard.isCurrent(live))return;
          const gap=countyMissingInput(live.messages);
          if(gap)showToast('第 '+(gap.floor+1)+' 楼缺少对应玩家输入，已暂停重新结算。可在「诊断医生」查看恢复预览。','warning');
        }).catch(()=>{});
      }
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
      document.getElementById('jh8-panel')?.close();
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_SWIPED', session: resolveCurrentSession(getSTContext()) });
      cancelAllAiActivities();
      resetAndSync(true);
      immersiveShell?.onMessageUpdated?.();
      scheduleMvuUiSync(650);
    });
    registerHostEvent(ev.MESSAGE_EDITED, () => {
      document.getElementById('jh8-panel')?.close();
      bumpChatScopeEpoch();
      api.os7Runtime?.onHostSessionEvent?.({ eventType: 'MESSAGE_EDITED', session: resolveCurrentSession(getSTContext()) });
      cancelAllAiActivities();
      resetAndSync(true);
      immersiveShell?.onMessageUpdated?.();
      scheduleMvuUiSync(650);
    });
    registerHostEvent(ev.GENERATION_STARTED, (type, _opts, dryRun) => {
      if (dryRun === true || type === 'quiet' || type === 'impersonate') return;
      universalGenerating=true;
      immersiveShell?.setGenerating?.(true);
    });
    registerHostEvent(ev.GENERATION_ENDED, () => {
      universalGenerating=false;
      immersiveShell?.setGenerating?.(false);
      immersiveShell?.onMessageUpdated?.();
    });
    registerHostEvent(ev.GENERATION_STOPPED, () => {
      universalGenerating=false;
      immersiveShell?.setGenerating?.(false);
    });
    registerHostEvent(ev.MESSAGE_RECEIVED, () => {
      universalGenerating=false;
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
      openPhone: (appId, opts) => immersiveHandle.callLazy('openPhone', appId, opts),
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
      if(!session()?.cardId)return force?openTools():undefined;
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
      if(!session()?.cardId)return;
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
    const openBeginnerSetupEntry = async () => {
      try {
        const g = captureChatScope(session());
        const mod = await import('./ui/beginner_setup.js');
        if (g.isCurrent(session())) return mod.openBeginnerSetup({ host: getSTContext, session, api });
      } catch {
        return openTools();
      }
      return null;
    };
    const openUniversalAppEntry = async (appId = 'home') => {
      try {
        await ensureStyleSheets(['phone']);
        if (immersiveShell?.openPhone) {
          immersiveShell.openPhone(appId, { force: true });
          return true;
        }
      } catch {}
      return openTools();
    };
    api.openDrawer = openDrawerEntry;
    api.openCompanion = openCompanionEntry;
    api.enterImmersive = enterImmersiveEntry;
    api.exitImmersive = exitImmersiveEntry;
    api.openBeginnerSetup = openBeginnerSetupEntry;
    api.openUniversalApp = openUniversalAppEntry;
    api.setZhScriptMode = async (mode, scope) => {
      const mod = await import('./core/zh_convert.js');
      return mod.setZhScriptMode(mode, scope);
    };
    api.openExpertQuickSetup = () => openQuickSetupEntry({ force: true });
    api.openQuickSetupWizard = openQuickSetupEntry;
    try {
      const savedZh = typeof localStorage !== 'undefined' ? localStorage.getItem('jinhe_zh_script_mode_v1') : 'off';
      if (savedZh === 's2t' || savedZh === 't2s') {
        import('./core/zh_convert.js').then((mod) => mod.syncZhDomObserver()).catch(() => {});
      }
    } catch {}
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

