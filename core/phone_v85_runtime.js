/**
 * 金河宇宙 OS 8.5 · 九号机重生版核心运行时（懒加载，零静态首屏开销）
 *
 * 覆盖 P1（作用域守卫、统一动作权限、返回栈、页面级旧视图回退开关、共用纯 DOM 聊天组件）
 * 与 P2（九号机「生活」桌面数据装配与 5.5 11 项主入口映射）。
 * 严禁使用 innerHTML / outerHTML / insertAdjacentHTML / eval。
 */

export const OS85_LEGACY_SWITCH_PREFIX = 'jinhe_os85_legacy_view_v1:';

/**
 * 严格解析手机持久化作用域键：
 * - 通用机必须具备 userSpace / instanceId / chatKey / branchKey 且不得带 cardId；
 * - 县城机优先使用 countyScope.key，否则必须具备完整的四段标识；
 * - 任何缺失返回空串 ''（仅允许临时浏览，严禁写入共享桶）。
 */
export function resolveStrictPhoneScopeKey(model = {}) {
  const s = model?.session || {};
  const isUniversal = Boolean(model?.universalMode || (!s.cardId && model?.deviceProfile?.kind === 'universal'));
  if (isUniversal) {
    if (s.cardId || !s.userSpace || !s.instanceId || !s.chatKey || !s.branchKey) return '';
    return JSON.stringify(['u8', String(s.userSpace), String(s.instanceId), String(s.chatKey), String(s.branchKey)]);
  }
  const countyKey = String(model?.countyScope?.key || '').trim();
  if (countyKey && countyKey !== 'default_scope' && !/^jinhe\.modern\.county::default::main$/.test(countyKey)) {
    return countyKey;
  }
  if (!s.userSpace || !s.instanceId || !s.chatKey || !s.branchKey) return '';
  return `${s.userSpace}::${s.instanceId}::${s.cardId || 'county'}::${s.chatKey}::${s.branchKey}`;
}

/**
 * 异步代次守卫：防止 A → B → A 快速切换时第一次 A 的迟到结果污染当前视图或存储。
 */
export function createAsyncEpochGuard(getScopeFn) {
  let epoch = 0;
  let lastScope = '';
  const readScope = () => String(typeof getScopeFn === 'function' ? (getScopeFn() || '') : '');

  return {
    bump(reason = '') {
      epoch += 1;
      lastScope = readScope();
      return { epoch, scope: lastScope, reason };
    },
    capture() {
      const currentScope = readScope();
      if (currentScope !== lastScope) {
        epoch += 1;
        lastScope = currentScope;
      }
      const token = epoch;
      return {
        epoch: token,
        scope: currentScope,
        isAlive() {
          return token === epoch && currentScope !== '' && readScope() === currentScope;
        },
      };
    },
    getEpoch() {
      return epoch;
    },
  };
}

/**
 * 8.5 六步动作权限解析器（内存中流转，不引入新持久化结构）：
 * mode: 'hidden' | 'readonly' | 'draft' | 'execute'
 */
export function resolvePhoneActionCapability({
  device = 'universal',
  app = 'chat',
  action = 'view',
  actor = null,
  target = null,
  visibility = null,
  declarations = null,
  handlerReady = false,
  fresh = true,
  scope = '',
  returnTo = 'home',
  sourceRef = null,
} = {}) {
  const base = {
    app: String(app || 'chat'),
    action: String(action || 'view'),
    mode: 'hidden',
    targetRef: target?.id || target?.name || '',
    sourceRef: sourceRef || null,
    scope: String(scope || ''),
    returnTo: String(returnTo || 'home'),
    allowedFields: [],
    reason: '',
  };

  // 1. 隐私/隐藏/拉黑硬门禁：不允许则连标题与数量都不显示
  if (visibility?.hidden || visibility?.revoked || target?.hidden) {
    return { ...base, mode: 'hidden', reason: '目标已隐藏或已撤权' };
  }
  if (target?.blocked && action !== 'viewHistory' && action !== 'unblock') {
    return { ...base, mode: 'readonly', reason: '对方已被拉黑，仅可查看既有记录' };
  }

  // 2. 设备边界门禁：通用机禁止误入县城专属结算/变量写回
  const countyOnlyActions = new Set(['countyPay', 'countySettle', 'countyTravelCommit', 'countyVarWrite', 'countyPeopleRemove']);
  if (device !== 'county' && countyOnlyActions.has(action)) {
    return { ...base, mode: 'hidden', reason: '当前设备未声明专属处理器' };
  }

  // 3. 缺稳定作用域：仅允许临时只读浏览
  if (!base.scope && action !== 'view' && action !== 'browse') {
    return { ...base, mode: 'readonly', reason: '缺少稳定存档作用域，仅可只读浏览' };
  }

  // 4. 按具体动作分流
  if (action === 'sharePlace') {
    if (device === 'county' && declarations?.countyPhone?.social && handlerReady && fresh) {
      return {
        ...base,
        mode: 'execute',
        allowedFields: ['placeId', 'placeName', 'summary', 'coord'],
        reason: '可发送已确认位置卡',
      };
    }
    return {
      ...base,
      mode: 'draft',
      allowedFields: ['placeName', 'summary'],
      reason: '地点仅可发送描述',
    };
  }

  if (action === 'countyPay' || action === 'countySettle') {
    const canPay = Boolean(declarations?.countyPhone?.pay && declarations?.economyVersion >= 2 && handlerReady && fresh);
    if (!canPay) {
      return {
        ...base,
        mode: 'draft',
        allowedFields: ['itemName', 'priceText', 'note'],
        reason: '无结算能力，仅可发送提案（零扣款）',
      };
    }
    return {
      ...base,
      mode: 'execute',
      allowedFields: ['quoteId', 'amountFen', 'buyerId', 'sellerId'],
      reason: '由卡端结算并核对原收据',
    };
  }

  if (action === 'countyTravelCommit' || action === 'goThere') {
    const canTravel = Boolean(device === 'county' && declarations?.travel && handlerReady && fresh);
    if (!canTravel) {
      return {
        ...base,
        mode: 'draft',
        allowedFields: ['placeName', 'mode', 'etaText'],
        reason: '无真实出行接口，仅准备可编辑出发草稿',
      };
    }
    return {
      ...base,
      mode: 'execute',
      allowedFields: ['placeId', 'placeName', 'vehicleId', 'costFen'],
      reason: '经原卡确认后记录出行依据',
    };
  }

  if (action === 'sendMessage' || action === 'sendOnly') {
    if (action === 'sendOnly') {
      return { ...base, mode: 'execute', allowedFields: ['text', 'quoteId', 'attachments'], reason: '只发送（零模型调用）' };
    }
    if (!fresh) {
      return { ...base, mode: 'draft', allowedFields: ['text'], reason: '当前状态未同步，暂留草稿' };
    }
    return { ...base, mode: 'execute', allowedFields: ['text', 'quoteId', 'attachments'], reason: '允许发送' };
  }

  if (action === 'peekPhone') {
    if (!visibility?.allowPeek) {
      return { ...base, mode: 'readonly', allowedFields: ['sharedHistory'], reason: '未获私密读取许可，仅展示共同记录' };
    }
    return { ...base, mode: 'readonly', allowedFields: ['sharedHistory', 'memos', 'searches', 'chats', 'cart', 'music', 'album'], reason: '允许只读翻看获准资料' };
  }

  return { ...base, mode: 'readonly', allowedFields: ['summary'], reason: '默认只读' };
}

/**
 * 统一视图状态与返回栈：
 * 返回顺序严格遵循：输入法/弹层 → 详情 → 列表 → 来源应用 → 桌面。
 */
export function createPhoneViewNavigator() {
  const stack = [];
  let activeOverlay = null;

  return {
    push(entry = {}) {
      const item = {
        app: String(entry.app || 'home'),
        layer: ['detail', 'list', 'sourceApp', 'desktop'].includes(entry.layer) ? entry.layer : 'detail',
        targetId: String(entry.targetId || ''),
        sourceApp: String(entry.sourceApp || 'home'),
        firstVisibleIndex: Math.max(0, Number(entry.firstVisibleIndex) || 0),
        scrollTop: Math.max(0, Number(entry.scrollTop) || 0),
        draftRef: entry.draftRef ? { ...entry.draftRef } : null,
        cursorPos: Math.max(0, Number(entry.cursorPos) || 0),
      };
      stack.push(item);
      return item;
    },
    setOverlay(overlayName) {
      activeOverlay = overlayName ? String(overlayName) : null;
    },
    getOverlay() {
      return activeOverlay;
    },
    current() {
      return stack.length ? stack[stack.length - 1] : null;
    },
    updateCurrent(patch = {}) {
      if (!stack.length) return null;
      const cur = stack[stack.length - 1];
      Object.assign(cur, patch);
      return cur;
    },
    back() {
      if (activeOverlay) {
        const closed = activeOverlay;
        activeOverlay = null;
        return { action: 'close_overlay', closed, current: this.current() };
      }
      if (stack.length > 1) {
        const popped = stack.pop();
        return { action: 'pop_view', popped, current: stack[stack.length - 1] };
      }
      if (stack.length === 1) {
        const popped = stack.pop();
        return { action: 'return_desktop', popped, current: null };
      }
      return { action: 'close_phone', current: null };
    },
    clear() {
      activeOverlay = null;
      stack.length = 0;
    },
    depth() {
      return stack.length + (activeOverlay ? 1 : 0);
    },
  };
}

/**
 * 页面级旧视图开发回退开关：按页独立切换，回退时保留原消息、草稿与账本可读。
 */
export function createPhoneLegacyViewSwitch(scopeKey = '', storage = globalThis.localStorage) {
  const mem = new Map();
  const key = scopeKey ? `${OS85_LEGACY_SWITCH_PREFIX}${scopeKey}` : '';

  const readAll = () => {
    if (!key) return Object.fromEntries(mem.entries());
    try {
      const raw = storage?.getItem?.(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return Object.fromEntries(mem.entries());
  };

  const writeAll = (mapObj) => {
    mem.clear();
    for (const [k, v] of Object.entries(mapObj)) mem.set(k, Boolean(v));
    if (!key) return;
    try {
      storage?.setItem?.(key, JSON.stringify(mapObj));
    } catch {}
  };

  return {
    isLegacy(pageId) {
      const all = readAll();
      return Boolean(all[String(pageId || '')]);
    },
    setLegacy(pageId, useLegacy) {
      const id = String(pageId || '').trim();
      if (!id) return false;
      const all = readAll();
      all[id] = Boolean(useLegacy);
      writeAll(all);
      return all[id];
    },
    list() {
      return readAll();
    },
  };
}

/**
 * 双机共用纯 DOM 会话行与消息气泡渲染器（零 innerHTML，纯视图不含写回逻辑）。
 */
export function renderSharedMessageRow(doc, item = {}, { onSelect, onAvatarClick } = {}) {
  const row = doc.createElement('div');
  row.className = 'jh-v85-thread-row';
  row.dataset.threadId = String(item.threadId || item.id || '');
  if (item.pinned) row.dataset.pinned = '1';
  if (item.muted) row.dataset.muted = '1';

  const avatarBtn = doc.createElement('button');
  avatarBtn.type = 'button';
  avatarBtn.className = 'jh-v85-thread-avatar';
  avatarBtn.textContent = String(item.avatarText || (item.name || '?').slice(0, 1));
  if (typeof onAvatarClick === 'function') {
    avatarBtn.addEventListener('click', (ev) => {
      ev?.stopPropagation?.();
      onAvatarClick(item);
    });
  }

  const main = doc.createElement('div');
  main.className = 'jh-v85-thread-main';
  const top = doc.createElement('div');
  top.className = 'jh-v85-thread-top';
  const title = doc.createElement('span');
  title.className = 'jh-v85-thread-name';
  title.textContent = String(item.name || '未命名会话');
  const time = doc.createElement('span');
  time.className = 'jh-v85-thread-time';
  time.textContent = String(item.timeText || '');
  top.appendChild(title);
  top.appendChild(time);

  const preview = doc.createElement('div');
  preview.className = 'jh-v85-thread-preview';
  preview.textContent = String(item.lastText || '');

  main.appendChild(top);
  main.appendChild(preview);
  row.appendChild(avatarBtn);
  row.appendChild(main);

  if (Number(item.unread) > 0 && !item.muted) {
    const badge = doc.createElement('span');
    badge.className = 'jh-v85-thread-badge';
    badge.textContent = String(item.unread > 99 ? '99+' : item.unread);
    row.appendChild(badge);
  }

  if (typeof onSelect === 'function') {
    row.addEventListener('click', () => onSelect(item));
  }
  return row;
}

export function renderSharedBubble(doc, msg = {}, { onAction } = {}) {
  const wrap = doc.createElement('div');
  wrap.className = `jh-v85-bubble-row${msg.mine ? ' is-mine' : ' is-peer'}`;
  wrap.dataset.msgId = String(msg.id || '');
  wrap.dataset.msgKind = String(msg.kind || 'text');

  const bubble = doc.createElement('div');
  bubble.className = 'jh-v85-bubble';
  if (msg.kind === 'location') {
    const title = doc.createElement('div');
    title.className = 'jh-v85-loc-title';
    title.textContent = `📍 ${String(msg.placeName || '位置')}`;
    const desc = doc.createElement('div');
    desc.className = 'jh-v85-loc-desc';
    desc.textContent = String(msg.summary || (msg.confirmedCard ? '已确认位置卡' : '地点描述（未移动位置）'));
    bubble.appendChild(title);
    bubble.appendChild(desc);
  } else if (msg.kind === 'retracted') {
    bubble.className = 'jh-v85-bubble is-retracted';
    bubble.textContent = msg.mine ? '你撤回了一条消息' : `${String(msg.sender || '对方')}撤回了一条消息`;
  } else {
    bubble.textContent = String(msg.text || '');
  }

  if (typeof onAction === 'function') {
    bubble.addEventListener('contextmenu', (ev) => {
      ev?.preventDefault?.();
      onAction('menu', msg);
    });
  }
  wrap.appendChild(bubble);
  return wrap;
}

// ==================== P2：九号机「生活」桌面与 5.5 11 项主入口映射 ====================

export const LEGACY_55_MAIN_ENTRY_MAP = Object.freeze([
  { legacyId: 'wechat', label: '微信', route: 'chat', slot: 'dock' },
  { legacyId: 'moments', label: '朋友圈', route: 'moments', slot: 'page1' },
  { legacyId: 'wallet', label: '钱包', route: 'wallet', slot: 'page1' },
  { legacyId: 'map', label: '地图', route: 'map', slot: 'page1' },
  { legacyId: 'contacts', label: '电话', route: 'phone_dialer', slot: 'dock' },
  { legacyId: 'camera', label: '相机', route: 'app_camera', slot: 'dock' },
  { legacyId: 'album', label: '相册', route: 'album', slot: 'dock' },
  { legacyId: 'meituan', label: '美团', route: 'app_meituan', slot: 'page1' },
  { legacyId: 'jianghu', label: '金河江湖', route: 'app_jianghu', slot: 'page2' },
  { legacyId: 'store', label: '应用商店', route: 'app_store', slot: 'page1' },
  { legacyId: 'settings', label: '设置', route: 'settings', slot: 'page1' },
]);

/** 三界面产品定位：各司其职、共享底座、互不抢功能 */
export const THREE_SURFACES_SPEC = Object.freeze({
  hub: Object.freeze({ id: 'hub', name: '大中枢', role: '游戏管理者', mission: '管理世界、人物、记忆、设置、扩展' }),
  stage: Object.freeze({ id: 'stage', name: '沉浸舞台', role: '故事主角', mission: '阅读剧情、进行行动、观察当前场景' }),
  phone: Object.freeze({ id: 'phone', name: '随身机', role: '世界中的普通人', mission: '聊天、社交、消费、娱乐、生活' }),
});

/** 随身机新增功能五问准入原则 */
export const PHONE_FEATURE_ADMISSION_CHECKLIST = Object.freeze([
  '现实中的人会在手机上做这件事情吗？',
  '这个功能是否已经由大中枢提供？',
  '能否直接复用已有服务和数据？',
  '这个功能会不会让玩家获得不合理的上帝视角？',
  '普通玩家打开后，不看说明书能不能知道怎么用？',
]);

/** 三层信息视角模型：禁止手机成为上帝视角 */
export const INFO_TIER_MODEL = Object.freeze({
  known_by_player: Object.freeze({ surface: 'phone', description: '玩家已经知道的信息，手机正常展示' }),
  discoverable_by_play: Object.freeze({ surface: 'phone_gameplay', description: '需通过搜索、聊天、打听、调查、共同经历获取' }),
  hub_admin_only: Object.freeze({ surface: 'hub', description: '游戏管理信息（真实好感、秘密档案、完整关系网等），大中枢主动查看或修改' }),
});

/** 人物志与微信通讯录硬边界：防止玩家把社交操作误当成世界人物删改 */
export const CONTACT_VS_ACTOR_BOUNDARY = Object.freeze({
  deleteWechatFriendDeletesWorldActor: false,
  deleteChatHistoryDeletesActorMemory: false,
  blockFriendRemovesWorldActor: false,
  worldActorRemovalOnlyInHub: true,
});

/** 手机设置精简分级：仅保留 12 项手机端设置，模型/生图/变量/世界书等全归大中枢 */
export const PHONE_SETTINGS_SECTIONS = Object.freeze([
  { id: 'account_identity', label: '我的账号与身份' },
  { id: 'notifications_sound', label: '通知与声音' },
  { id: 'privacy_security', label: '隐私与安全' },
  { id: 'display_brightness', label: '显示与亮度' },
  { id: 'wallpaper_theme', label: '壁纸与主题' },
  { id: 'desktop_icons', label: '桌面与图标' },
  { id: 'chat_settings', label: '聊天设置' },
  { id: 'call_settings', label: '通话设置' },
  { id: 'app_management', label: '应用管理' },
  { id: 'storage_space', label: '存储空间' },
  { id: 'feature_connection_status', label: '功能连接状态' },
  { id: 'about_device', label: '关于本机' },
]);

/** 动态检测手机各项功能连接状态（绝不写死假绿灯；未配置项提供直达大中枢设置并返回原应用的跳转信息） */
export function buildFeatureConnectionStatus(env = {}) {
  const items = [
    {
      id: 'wechat_chat',
      label: '微信聊天',
      status: env.stConnected ? 'ready' : 'unconfigured',
      statusText: env.stConnected ? '已连接酒馆' : '未连接酒馆',
      hubTarget: 'hub_ai_models',
      returnTo: 'chat',
    },
    {
      id: 'moments',
      label: '朋友圈',
      status: env.socialReady !== false ? 'ready' : 'limited',
      statusText: env.socialReady !== false ? '可用' : '仅离线浏览',
      hubTarget: 'hub_worldbook_adapt',
      returnTo: 'moments',
    },
    {
      id: 'tts_voice',
      label: '语音朗读',
      status: env.ttsReady ? 'ready' : 'unconfigured',
      statusText: env.ttsReady ? '可用' : '未配置',
      hubTarget: 'hub_voice_service',
      returnTo: 'settings',
    },
    {
      id: 'camera_image_gen',
      label: '拍照生图',
      status: env.imageGenReady ? 'ready' : 'unconfigured',
      statusText: env.imageGenReady ? '已连接生图服务' : '未配置',
      hubTarget: 'hub_image_service',
      returnTo: 'app_camera',
    },
    {
      id: 'video_call',
      label: '视频通话',
      status: env.videoCallLive ? 'ready' : 'simulated',
      statusText: env.videoCallLive ? '已连接' : '立绘模拟',
      hubTarget: 'hub_voice_service',
      returnTo: 'phone_dialer',
    },
    {
      id: 'wallet_trade',
      label: '钱包交易',
      status: env.cardEconomyConnected ? 'ready' : 'proposal_only',
      statusText: env.cardEconomyConnected ? '已接入角色卡' : '仅剧情提案',
      hubTarget: 'hub_var_mapping',
      returnTo: 'wallet',
    },
  ];
  return items;
}

/** P1 管理功能统一跳转器：从随身机设置/提示跳往大中枢对应设置页，完成后带回原应用 */
export function createHubShortcutRouter() {
  let pendingReturn = null;
  return {
    jumpToHub({ hubTarget = 'hub_home', returnTo = 'home', reason = '' } = {}) {
      pendingReturn = {
        hubTarget: String(hubTarget || 'hub_home'),
        returnTo: String(returnTo || 'home'),
        reason: String(reason || ''),
      };
      return { ok: true, ...pendingReturn };
    },
    completeAndReturn() {
      const prev = pendingReturn;
      pendingReturn = null;
      return prev ? { ok: true, returnedTo: prev.returnTo, fromHubTarget: prev.hubTarget } : { ok: false, returnedTo: 'home' };
    },
    getPending() {
      return pendingReturn ? { ...pendingReturn } : null;
    },
  };
}

/** 九号机全新三屏桌面：第一屏日常生活（12格）、第二屏社交与娱乐（12格）、第三屏我的应用（动态），底栏 4 格 */
export const COUNTY_LIFE_DESKTOP_SPEC = Object.freeze({
  dock: Object.freeze(['chat', 'phone_dialer', 'app_camera', 'album']),
  page1: Object.freeze([
    'moments', 'map', 'wallet', 'app_calendar',
    'county_local', 'app_meituan', 'app_taohuo', 'app_store',
    'app_tieba', 'app_douyin', 'app_xhs', 'settings',
  ]),
  page2: Object.freeze([
    'app_weibo', 'app_instagram', 'app_x', 'app_video',
    'app_music', 'app_games', 'app_jianghu', 'county_browser',
    'app_notes', 'app_sms', 'app_mail', 'app_entertainment',
  ]),
  page3Default: Object.freeze([]),
});

export const HUB_VS_PHONE_BOUNDARY = Object.freeze({
  hubOwned: Object.freeze([
    'taishiling_memory',      // 金河太史令（剧情/人物/世界/伏笔/归档/AI 总结与召回）
    'actor_relation_admin',   // 人物志与完整关系/秘密/新建删除恢复
    'global_economy_admin',   // 全局经济管理/NPC经济/账本审计/数据修复
    'world_map_admin',        // 万世舆图/地点编辑/势力/物业建筑管理
    'portrait_studio_admin',  // 人物立绘库/图床维护/废图清单导出/生图渠道配置
    'world_event_admin',      // 世界事件管理
    'var_console_cheat',      // 变量修改与金手指（手机默认不展示，允许玩家主动固定快捷方式）
    'ai_model_config',        // AI 模型、生图、语音、世界书与提示词配置
    'tianjige_stele_system',  // 天机阁、万世留痕、万世列传、世界启动器、诊断医生、备份恢复
  ]),
  phoneOwned: Object.freeze([
    'app_notes',              // 私人备忘录（默认完全私密，不自动互通太史令）
    'app_calendar',           // 生活日历（约会/生日/预约/活动提醒）
    'album',                  // 手机相册（拍过什么/收到什么/保存的剧情图）
    'app_camera',             // 手机相机（自动读场景调用生图服务，未配则引导去设置或选相册）
    'chat',                   // 微信（聊天/收藏/共同经历/好友管理）
    'wallet',                 // 手机钱包（我的余额/支付记录/收付款凭证/正常消费）
    'map',                    // 手机导航地图（留在手机壳内，共用大地图底座）
    'app_store',              // 应用商店（推荐/分类/创作/我的）
    'unified_search',         // 全机系统搜索（仅本档有权访问的手机内容）
  ]),
});

/**
 * 构建九号机「生活」桌面模型（P2）：
 * - 三屏结构：第一屏日常生活（12格）、第二屏社交与娱乐（12格）、第三屏我的应用（已安装/AI应用/文件夹/用户主动固定的快捷方式）；
 * - 默认绝不把记忆本、变量控制台、天机阁、查TA手机放在前两屏；
 * - 顶部：时间、当前地点、确有来源的天气（无来源留空不编造）；
 * - 生活小组件：余额可遮挡（无余额不显示假数字）、今日实际收支、最近约定；
 * - 今日线索：最多露出 1 件可继续的事，待确认原单 / 临近约定 / 真实未读分开，锁屏隐藏敏感文本；
 * - 支持一键回退经典布局且不清空已安装应用库。
 */
export function buildCountyLifeDesktopModel({
  gameTime = '',
  placeName = '',
  weather = '',
  balanceYuan = null,
  balanceMasked = false,
  todayIncome = null,
  todayExpense = null,
  nextAppointment = null,
  pendingReceipts = [],
  upcomingReminders = [],
  unreadThreads = [],
  locked = false,
  hiddenActorIds = [],
  installedApps = [],
  pinnedHubShortcuts = [],
  layout = 'life',
} = {}) {
  const hiddenSet = new Set((Array.isArray(hiddenActorIds) ? hiddenActorIds : []).map(String));
  const safeAppointments = nextAppointment && !hiddenSet.has(String(nextAppointment.actorId || ''))
    ? nextAppointment
    : null;
  const safeUnread = (Array.isArray(unreadThreads) ? unreadThreads : [])
    .filter((t) => t && !t.muted && !hiddenSet.has(String(t.actorId || '')) && Number(t.unread) > 0);
  const safePending = (Array.isArray(pendingReceipts) ? pendingReceipts : []).filter(Boolean);
  const safeUpcoming = (Array.isArray(upcomingReminders) ? upcomingReminders : [])
    .filter((r) => r && !hiddenSet.has(String(r.actorId || '')));

  // 今日线索：最多露出一件，优先级：待确认原单 > 临近约定 > 真实未读
  let todayLead = null;
  if (safePending.length > 0) {
    const p = safePending[0];
    todayLead = {
      kind: 'pending_receipt',
      id: String(p.id || ''),
      title: locked ? '有一条待核对事项' : `待确认原单：${String(p.title || '交易')}`,
      route: 'wallet',
      sensitive: true,
    };
  } else if (safeUpcoming.length > 0) {
    const u = safeUpcoming[0];
    todayLead = {
      kind: 'upcoming_appointment',
      id: String(u.id || ''),
      title: locked ? '有一条临近约定' : `离约定还有半小时：${String(u.placeName || u.title || '')}`,
      route: 'map',
      sensitive: true,
    };
  } else if (safeUnread.length > 0) {
    const m = safeUnread[0];
    todayLead = {
      kind: 'unread_message',
      id: String(m.threadId || m.id || ''),
      title: locked ? `${safeUnread.length} 条新消息` : `${String(m.name || '联系人')} 发来消息`,
      route: 'chat',
      sensitive: true,
    };
  }

  const hasBalance = typeof balanceYuan === 'number' && Number.isFinite(balanceYuan);
  const dockSet = new Set(COUNTY_LIFE_DESKTOP_SPEC.dock);
  const page1 = COUNTY_LIFE_DESKTOP_SPEC.page1.filter((id) => !dockSet.has(id));
  const page2 = COUNTY_LIFE_DESKTOP_SPEC.page2.filter((id) => !dockSet.has(id) && !page1.includes(id));
  const occupied = new Set([...dockSet, ...page1, ...page2]);
  const extraInstalled = (Array.isArray(installedApps) ? installedApps : [])
    .map((a) => String(a?.id || a || '').trim())
    .filter((id) => id && !occupied.has(id));
  const userPinnedShortcuts = (Array.isArray(pinnedHubShortcuts) ? pinnedHubShortcuts : [])
    .map((s) => String(s?.id || s || '').trim())
    .filter((id) => id && !occupied.has(id) && !extraInstalled.includes(id));
  const page3 = [...extraInstalled, ...userPinnedShortcuts];

  return {
    layout: layout === 'classic' ? 'classic' : 'life',
    header: {
      gameTime: String(gameTime || ''),
      placeName: String(placeName || ''),
      weather: String(weather || ''), // 无来源保持空串，不造假天气
    },
    lifeWidget: {
      hasBalance,
      balanceDisplay: !hasBalance ? '' : (balanceMasked ? '¥****' : `¥${balanceYuan.toFixed(2)}`),
      todayIncome: typeof todayIncome === 'number' && Number.isFinite(todayIncome) ? todayIncome : null,
      todayExpense: typeof todayExpense === 'number' && Number.isFinite(todayExpense) ? todayExpense : null,
      nextAppointment: safeAppointments ? {
        id: String(safeAppointments.id || ''),
        title: locked ? '日程提醒' : String(safeAppointments.title || ''),
        placeName: locked ? '' : String(safeAppointments.placeName || ''),
        timeText: String(safeAppointments.timeText || ''),
      } : null,
    },
    todayLead,
    dock: [...COUNTY_LIFE_DESKTOP_SPEC.dock],
    page1,
    page2,
    page3,
    installedCount: extraInstalled.length,
    pinnedHubCount: userPinnedShortcuts.length,
    legacyEntryMap: LEGACY_55_MAIN_ENTRY_MAP,
  };
}
