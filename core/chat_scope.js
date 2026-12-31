/**
 * 金河宇宙 OS · 切聊防串台会话守卫（纯内存，零外部依赖）
 *
 * 纪律：
 * - 任何异步副手/生图/密档/私访请求发起前调用 captureChatScope(ctx)；
 * - 当玩家切换聊天、删楼或切分支时调用 bumpChatScopeEpoch()；
 * - 异步结果写回前调用 scope.isCurrent(liveCtx)，一旦归属变化立即静默作废，绝不把 A 卡内容写进 B 卡！
 */

let scopeEpoch = 1;

export function bumpChatScopeEpoch() {
  scopeEpoch += 1;
  return scopeEpoch;
}

export function getChatScopeEpoch() {
  return scopeEpoch;
}

const RUNTIME_TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function getRuntimeTabId() {
  return RUNTIME_TAB_ID;
}

export function inspectScopeInvalidation(captured, liveCtx = {}) {
  if (!captured || typeof captured !== 'object') {
    return { valid: false, reason: 'MISSING_CAPTURED_SCOPE' };
  }
  if (scopeEpoch !== captured.epoch) {
    return { valid: false, reason: 'EPOCH_CHANGED' };
  }
  if (!liveCtx || typeof liveCtx !== 'object') {
    return { valid: false, reason: 'MISSING_LIVE_CONTEXT' };
  }
  if (liveCtx.isGroup === true || liveCtx.blocked === true || liveCtx.mode === 'disabled') {
    return { valid: false, reason: 'GROUP_OR_BLOCKED' };
  }
  for (const field of ['instanceId','userSpace','rawChatId','answerKey']) {
    if (captured[field] && captured[field] !== String(liveCtx[field] ?? '')) return {valid:false, reason:field + '_MISMATCH'};
  }
  const liveCard = String(liveCtx?.cardId || '');
  const liveChat = String(liveCtx?.chatKey || '');
  const liveBranch = String(liveCtx?.branchKey || '');
  if (captured.cardId && liveCard !== captured.cardId) {
    return { valid: false, reason: 'CARD_MISMATCH' };
  }
  if (captured.chatKey && liveChat !== captured.chatKey) {
    return { valid: false, reason: 'CHAT_MISMATCH' };
  }
  if (captured.branchKey && liveBranch !== captured.branchKey) {
    return { valid: false, reason: 'BRANCH_MISMATCH' };
  }
  return { valid: true, reason: 'OK' };
}

export function captureChatScope(ctx = {}) {
  const captured = {
    epoch: scopeEpoch,
    instanceId: String(ctx?.instanceId ?? ''),
    userSpace: String(ctx?.userSpace ?? ''),
    rawChatId: String(ctx?.rawChatId ?? ''),
    answerKey: String(ctx?.answerKey ?? ''),
    tabId: RUNTIME_TAB_ID,
    cardId: String(ctx?.cardId || ''),
    chatKey: String(ctx?.chatKey || ''),
    branchKey: String(ctx?.branchKey || ''),
  };

  return {
    ...captured,
    inspect(liveCtx = {}) {
      return inspectScopeInvalidation(captured, liveCtx);
    },
    isCurrent(liveCtx = {}) {
      return inspectScopeInvalidation(captured, liveCtx).valid;
    },
  };
}

// 酒馆账户存储用于分配本机标识。缺少可靠归属时不给通用组件分配私有空间。
export function newInstallId(){
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
function installId(storage, key) {
  let value=storage?.getItem(key);
  if (!value) {
    value=newInstallId();
    if (!value) return '';
    storage?.setItem(key,value);
  }
  return storage?.getItem(key)===value ? value : '';
}
export function accountSpace(ctx) {
  if (ctx?.user?.handle) return String(ctx.user.handle);
  try { return installId(ctx?.accountStorage,'jh8.account'); } catch { return ''; }
}
export function bindInstance(ctx, card) {
  const userSpace=accountSpace(ctx);
  if (!userSpace || !card?.avatar || ctx.groupId) return null;
  try {
    const key='jh8.install.'+JSON.stringify([userSpace,card.avatar,card.create_date || '']);
    const instanceId=installId(ctx.accountStorage,key);
    if (instanceId) return {userSpace,instanceId};
  } catch {}
  return null;
}

// 通用卡与当前存档的范围和偏好。
const features = ['reading','actors','portrait','notes','device','places','home','apps'];

export function universalKeys(session, integrity = '') {
  const { userSpace, instanceId, rawChatId, branchKey, isGroup, cardId } = session || {};
  const scope = [userSpace, instanceId, rawChatId, branchKey];
  if (cardId || isGroup || scope.some(x => typeof x !== 'string' || !x.trim())) return null;
  return {
    card: 'jh8.' + JSON.stringify([userSpace, instanceId, 'card']),
    chat: 'jh8.' + JSON.stringify([...scope, String(integrity || ''), 'chat']),
  };
}

export function readUniversalState(session, integrity, storage) {
  const keys = universalKeys(session, integrity);
  if (keys) try {
    const read = key => {
      const data = JSON.parse((storage || globalThis.localStorage).getItem(key) ?? '{}');
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
      return data;
    };
    return { keys, prefs: read(keys.card), local: read(keys.chat) };
  } catch { /* 无法验证归属或设置损坏时不覆盖 */ }
  return { keys: null, prefs: { enabled: false }, local: {} };
}

export function activeFeatures({prefs, local}, native = false) {
  if (prefs.enabled === false) return [];
  const selected = Array.isArray(prefs.features) ? prefs.features : features;
  const paused = Array.isArray(local.paused) ? local.paused : [];
  return features.filter(k => selected.includes(k) && !paused.includes(k) && !(native && k === 'device'));
}

export function fieldOptions(prefs) {
  return { choices: prefs.choices, bindings: prefs.pack?.bindings };
}

// Single table for shortcuts, direct routes and the desktop. A route never grants write access.
const appFeatures = Object.freeze({
  u8_status:'reading',u8_notes:'notes',u8_portrait:'portrait',u8_places:'places',
  u8_home:'home',u8_bag:'apps',u8_copy:'apps',u8_workshop:'apps',
  u8_chat:'device',u8_feed:'device',u8_settings:'device',theme_studio:'device',
  u8_weibo:'device',u8_xhs:'device',u8_forum:'device',u8_shop:'apps',
  u8_scout:'actors',u8_wardrobe:'device',u8_assistant:'device',u8_peek:'device',
});
export function appAllowed(id, enabled, desktop = true) {
  return Array.isArray(enabled) && Object.hasOwn(appFeatures,id) &&
    (!desktop || enabled.includes('device')) && enabled.includes(appFeatures[id]);
}
export function toolStatus(prefs, local, native) {
  const on=activeFeatures({prefs,local},native);
  return Object.fromEntries(features.map(id=>[id,on.includes(id)?'可用':
    prefs.enabled===false?'保持原样':id==='device'&&native?'原卡接管':
    local.paused?.includes(id)?'本档暂停':'未开启']));
}
