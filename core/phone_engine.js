/**
 * 金河宇宙 OS 6.2 · 通用随身设备 / 九号随身机逻辑引擎（纯 ESM，零 DOM 依赖）
 *
 * 三层解耦架构：
 * - Layer 1（底座）：复用 registry、wanxiang_engine、ledger_engine、memory_vault、
 *   tingfeng_engine、media_hub、luanhong_gate、scribe_assistants；
 * - Layer 2（本引擎 + ui/phone_shell.js）：跨时代通用随身设备交互、消息解析、
 *   双手机互斥判定与 8 大通用域 App 视图模型；
 * - Layer 3（单卡插槽）：通过 runtimeV4.phone.customApps 声明专属玩法。
 *
 * 铁律：
 * 1. 默认 0 额外模型调用；消息解析直接从楼层正文提取标签；
 * 2. 严格遵守 luanhong_gate 防剧透总闸与聊天隔离；
 * 3. 绝不篡改原卡自带脚本（尤其是金河大学 6 个受保护 UniPhone 脚本）。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { formatMinorAmount, getRecentLedgerSummary } from './ledger_engine.js';
import { DEFAULT_PHONE_DOMAINS, resolveCardPhoneContract } from './registry.js';
import { stripReasoningTags } from './scribe_assistants.js';

export const PHONE_DEVICE_PROFILES = Object.freeze({
  ninebot_phone: {
    deviceType: 'ninebot_phone',
    title: '九号随身机',
    subtitle: '金河县 · 4G 烟火频道',
    skin: 'modern',
    carrier: '金河联通 4G',
    appLabels: {
      chat: { title: '微聊', icon: '💬' },
      moments: { title: '金河同城', icon: '🔥' },
      contacts: { title: '通讯录', icon: '👥' },
      wallet: { title: '零钱账本', icon: '💰' },
      album: { title: '相册', icon: '🖼' },
      map: { title: '县城地图', icon: '🗺' },
      memo: { title: '备忘录', icon: '📝' },
      settings: { title: '设备设置', icon: '⚙' },
    },
  },
  uniphone: {
    deviceType: 'uniphone',
    title: '校园智能手机',
    subtitle: '金河大学 · 校园网',
    skin: 'modern',
    carrier: 'JHU-5G',
    appLabels: {
      chat: { title: '校园聊', icon: '💬' },
      moments: { title: '校园动态', icon: '📢' },
      contacts: { title: '同学录', icon: '👥' },
      wallet: { title: '校园卡', icon: '💳' },
      album: { title: '相册', icon: '🖼' },
      map: { title: '校园地图', icon: '🗺' },
      memo: { title: '随手记', icon: '📝' },
      settings: { title: '设备设置', icon: '⚙' },
    },
  },
  phone: {
    deviceType: 'phone',
    title: '私人定制机',
    subtitle: '加密专网 · 静音模式',
    skin: 'flirtatious',
    carrier: 'VIP-5G',
    appLabels: {
      chat: { title: '私信', icon: '💌' },
      moments: { title: '夜色圈', icon: '🥂' },
      contacts: { title: '人脉录', icon: '👥' },
      wallet: { title: '私人账房', icon: '💎' },
      album: { title: '影集', icon: '🖼' },
      map: { title: '都市舆图', icon: '🗺' },
      memo: { title: '密记', icon: '🕯' },
      settings: { title: '设备设置', icon: '⚙' },
    },
  },
  ledger: {
    deviceType: 'ledger',
    title: '族务锦匣',
    subtitle: '金河旧谱 · 飞鸽传书',
    skin: 'ancient',
    carrier: '飞鸽驿站',
    appLabels: {
      chat: { title: '尺牍飞鸽', icon: '🕊' },
      moments: { title: '坊间听风', icon: '🏮' },
      contacts: { title: '宗亲名录', icon: '📜' },
      wallet: { title: '族库银账', icon: '🪙' },
      album: { title: '丹青画匣', icon: '🎨' },
      map: { title: '山河舆图', icon: '🗺' },
      memo: { title: '案头手札', icon: '✒' },
      settings: { title: '锦匣规制', icon: '⚙' },
    },
  },
  terminal: {
    deviceType: 'terminal',
    title: '93.7 FM 废土终端',
    subtitle: '锈镇短波 · 离线缓存',
    skin: 'wasteland',
    carrier: '93.7 FM',
    appLabels: {
      chat: { title: '短波电报', icon: '📡' },
      moments: { title: '广播频道', icon: '📻' },
      contacts: { title: '幸存名录', icon: '🪪' },
      wallet: { title: '秩序配给', icon: '⚡' },
      album: { title: '旧照档案', icon: '🎞' },
      map: { title: '地表雷达', icon: '🧭' },
      memo: { title: '值守日志', icon: '📋' },
      settings: { title: '终端设置', icon: '⚙' },
    },
  },
});

const PHONE_BLOCK_PATTERNS = Object.freeze([
  { kind: 'group', tag: '微信群', re: /<微信群(?:\s+[^>]*)?>([\s\S]*?)<\/微信群>/gi },
  { kind: 'direct', tag: '微信私聊', re: /<微信私聊(?:\s+[^>]*)?>([\s\S]*?)<\/微信私聊>/gi },
  { kind: 'direct', tag: '微信', re: /<微信(?:\s+[^>]*)?>([\s\S]*?)<\/微信>/gi },
  { kind: 'direct', tag: '短信', re: /<短信(?:\s+[^>]*)?>([\s\S]*?)<\/短信>/gi },
  { kind: 'direct', tag: '私信', re: /<私信(?:\s+[^>]*)?>([\s\S]*?)<\/私信>/gi },
  { kind: 'direct', tag: '飞鸽', re: /<飞鸽(?:\s+[^>]*)?>([\s\S]*?)<\/飞鸽>/gi },
  { kind: 'direct', tag: '电报', re: /<电报(?:\s+[^>]*)?>([\s\S]*?)<\/电报>/gi },
]);

export function resolvePhoneDeviceProfile(deviceType = 'phone') {
  const key = String(deviceType || '').trim();
  if (key && Object.hasOwn(PHONE_DEVICE_PROFILES, key)) {
    return PHONE_DEVICE_PROFILES[key];
  }
  return PHONE_DEVICE_PROFILES.phone;
}

/**
 * 双手机互斥策略判定：
 * - card_native：优先调用原卡自带手机（若当前卡有）；
 * - jinhe_os：强制使用金河 OS 通用随身机；
 * - auto：未检测到原卡手机时直接打开金河通用随身机；检测到原卡自带手机时提示用户二选一，杜绝双手机重叠。
 */
export function evaluateDualPhonePolicy({
  phoneMode = 'auto',
  cardNativeDetected = false,
  cardNativeKind = null,
  protectedUniPhone = false,
  contractEnabled = true,
} = {}) {
  if (!contractEnabled) {
    return {
      action: cardNativeDetected ? 'open_card_native' : 'disabled',
      shouldPrompt: false,
      reason: 'PHONE_DISABLED_BY_CONTRACT',
      cardNativeKind: cardNativeKind || null,
    };
  }
  if (phoneMode === 'card_native') {
    if (cardNativeDetected) {
      return {
        action: 'open_card_native',
        shouldPrompt: false,
        reason: 'USER_PREFERS_CARD_NATIVE',
        cardNativeKind: cardNativeKind || null,
      };
    }
    return {
      action: 'open_jinhe_os',
      shouldPrompt: false,
      reason: 'CARD_NATIVE_NOT_FOUND_FALLBACK',
      cardNativeKind: null,
    };
  }
  if (phoneMode === 'jinhe_os') {
    return {
      action: 'open_jinhe_os',
      shouldPrompt: false,
      reason: 'USER_PREFERS_JINHE_OS',
      cardNativeKind: cardNativeDetected ? cardNativeKind : null,
    };
  }
  if (cardNativeDetected) {
    return {
      action: 'prompt_choice',
      shouldPrompt: true,
      reason: protectedUniPhone ? 'PROTECTED_UNIPHONE_DETECTED' : 'CARD_NATIVE_PHONE_DETECTED',
      cardNativeKind: cardNativeKind || 'card_phone',
    };
  }
  return {
    action: 'open_jinhe_os',
    shouldPrompt: false,
    reason: 'AUTO_JINHE_OS_DEFAULT',
    cardNativeKind: null,
  };
}

/**
 * 从单条楼层正文解析随身设备消息（0 额外模型消耗）
 */
export function parsePhoneMessagesFromFloor(rawText, { floorId = 0, visibility = null } = {}) {
  const cleaned = stripReasoningTags(String(rawText || ''));
  if (!cleaned) return [];
  const safeText = visibility ? scrubLuanhongLeak(cleaned, visibility) : cleaned;
  const out = [];

  for (const spec of PHONE_BLOCK_PATTERNS) {
    const re = new RegExp(spec.re.source, spec.re.flags);
    let m;
    while ((m = re.exec(safeText)) !== null) {
      const body = String(m[1] || '').trim();
      if (!body) continue;
      const lines = body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      let threadName = spec.kind === 'group' ? '群聊频道' : '';
      if (spec.kind !== 'group') {
        for (const probe of lines) {
          const directHeader = probe.match(/^(?:私聊|对象|联系人|对话)[:：]\s*(.+)$/);
          if (directHeader) {
            threadName = directHeader[1].trim().slice(0, 28);
            break;
          }
          const probeMsg = probe.match(/^\[?([^\]：:\n]{1,20})\]?\s*[:：]\s*(.+)$/);
          if (probeMsg) {
            const probeSender = probeMsg[1].trim().slice(0, 24);
            if (probeSender && !/^(?:我|你|玩家|自己|user)$/i.test(probeSender)) {
              threadName = probeSender;
              break;
            }
          }
        }
      }
      for (const line of lines) {
        const groupHeader = line.match(/^(?:群名|频道|群聊)[:：]\s*(.+)$/);
        if (groupHeader) {
          threadName = groupHeader[1].trim().slice(0, 28);
          continue;
        }
        const directHeader = spec.kind !== 'group' ? line.match(/^(?:私聊|对象|联系人|对话)[:：]\s*(.+)$/) : null;
        if (directHeader) {
          threadName = directHeader[1].trim().slice(0, 28);
          continue;
        }
        const msgMatch = line.match(/^\[?([^\]：:\n]{1,20})\]?\s*[:：]\s*(.+)$/);
        if (msgMatch) {
          const sender = msgMatch[1].trim().slice(0, 24);
          const text = msgMatch[2].trim().slice(0, 280);
          if (!sender || !text) continue;
          const isSelf = /^(?:我|你|玩家|自己|user)$/i.test(sender);
          if (spec.kind !== 'group' && !isSelf) {
            threadName = sender;
          }
          const resolvedDirectPeer = isSelf ? threadName || '未知联系人' : sender;
          out.push({
            id: `pm_${floorId}_${out.length}`,
            floorId,
            kind: spec.kind,
            tag: spec.tag,
            threadId: spec.kind === 'group' ? `group:${threadName || '群聊频道'}` : `direct:${resolvedDirectPeer}`,
            threadTitle: spec.kind === 'group' ? threadName || '群聊频道' : resolvedDirectPeer,
            sender,
            isSelf,
            text,
          });
        } else if (out.length > 0 && out[out.length - 1].floorId === floorId && out[out.length - 1].tag === spec.tag) {
          out[out.length - 1].text = `${out[out.length - 1].text}\n${line}`.slice(0, 320);
        } else {
          out.push({
            id: `pm_${floorId}_${out.length}`,
            floorId,
            kind: spec.kind,
            tag: spec.tag,
            threadId: spec.kind === 'group' ? `group:${threadName || '群聊频道'}` : `direct:${spec.tag}`,
            threadTitle: threadName || spec.tag,
            sender: threadName || spec.tag,
            isSelf: false,
            text: line.slice(0, 280),
          });
        }
      }
    }
  }
  return out;
}

/**
 * 扫描最近若干楼层，聚合为随身机收件箱会话列表 + 最新通知横幅
 */
export function buildPhoneInbox(
  messages = [],
  { cardId = null, campusStage = 0, luanhongUnlocked = false, maxScanFloors = 40, instantMessages = [] } = {},
) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  const list = Array.isArray(messages) ? messages : [];
  const startIdx = Math.max(0, list.length - Math.max(1, Number(maxScanFloors) || 40));
  const threadMap = new Map();
  let totalMessages = 0;
  let latestNotification = null;

  for (let i = startIdx; i < list.length; i += 1) {
    const msg = list[i];
    if (!msg || typeof msg !== 'object') continue;
    const raw = String(msg.mes ?? msg.text ?? msg.content ?? '');
    if (!raw) continue;
    const parsed = parsePhoneMessagesFromFloor(raw, { floorId: i, visibility });
    for (const item of parsed) {
      totalMessages += 1;
      let thread = threadMap.get(item.threadId);
      if (!thread) {
        thread = {
          threadId: item.threadId,
          title: item.threadTitle,
          kind: item.kind,
          lastFloorId: item.floorId,
          preview: item.text.slice(0, 48),
          unreadCount: 0,
          messages: [],
        };
        threadMap.set(item.threadId, thread);
      }
      thread.messages.push(item);
      thread.lastFloorId = item.floorId;
      thread.preview = item.text.slice(0, 48);
      if (!item.isSelf && item.floorId === list.length - 1) {
        thread.unreadCount += 1;
        latestNotification = {
          threadId: thread.threadId,
          sender: item.sender,
          preview: item.text.slice(0, 60),
          floorId: item.floorId,
          tag: item.tag,
        };
      }
    }
  }

  // 合并本会话的即时副手微聊消息（同样经过乱红 0 阶段防剧透脱敏）
  for (const rawInstant of Array.isArray(instantMessages) ? instantMessages : []) {
    if (!rawInstant || typeof rawInstant !== 'object') continue;
    const cleanText = scrubLuanhongLeak(String(rawInstant.text || '').trim(), visibility);
    if (!cleanText) continue;
    const cleanTitle = scrubLuanhongLeak(String(rawInstant.threadTitle || rawInstant.sender || '联系人').trim(), visibility);
    const cleanSender = scrubLuanhongLeak(String(rawInstant.sender || (rawInstant.isSelf ? '我' : cleanTitle)).trim(), visibility);
    const tid = String(rawInstant.threadId || `direct:${cleanTitle}`).trim();
    const item = {
      id: String(rawInstant.id || `pi_${totalMessages}`),
      floorId: Number.isFinite(Number(rawInstant.floorId)) ? Number(rawInstant.floorId) : Math.max(0, list.length - 1),
      kind: rawInstant.kind === 'group' ? 'group' : 'direct',
      tag: String(rawInstant.tag || '即时微聊'),
      threadId: tid,
      threadTitle: cleanTitle,
      sender: cleanSender,
      isSelf: Boolean(rawInstant.isSelf),
      isInstant: true,
      text: cleanText,
    };
    totalMessages += 1;
    let thread = threadMap.get(tid);
    if (!thread) {
      thread = {
        threadId: tid,
        title: cleanTitle,
        kind: item.kind,
        lastFloorId: item.floorId,
        preview: cleanText.slice(0, 48),
        unreadCount: 0,
        messages: [],
      };
      threadMap.set(tid, thread);
    }
    thread.messages.push(item);
    thread.lastFloorId = Math.max(thread.lastFloorId, item.floorId);
    thread.preview = cleanText.slice(0, 48);
  }

  const threads = Array.from(threadMap.values()).sort((a, b) => b.lastFloorId - a.lastFloorId);
  const unreadTotal = threads.reduce((sum, t) => sum + t.unreadCount, 0);

  return {
    threads,
    totalMessages,
    unreadTotal,
    latestNotification,
  };
}

/**
 * 构建手机桌面图标列表（内置通用域 App + 单卡声明的 customApps 插槽）
 */
export function buildPhoneDesktopApps(phoneContract, { unreadTotal = 0, momentsCount = 0 } = {}) {
  const contract = phoneContract || resolveCardPhoneContract(null, null);
  const profile = resolvePhoneDeviceProfile(contract.deviceType);
  const domains = Array.isArray(contract.domains) && contract.domains.length > 0
    ? contract.domains
    : DEFAULT_PHONE_DOMAINS;

  const apps = [];
  for (const dom of domains) {
    const meta = profile.appLabels[dom];
    if (!meta) continue;
    apps.push({
      id: dom,
      domain: dom,
      title: meta.title,
      icon: meta.icon,
      builtIn: true,
      badge: dom === 'chat' ? unreadTotal : dom === 'moments' ? momentsCount : 0,
    });
  }
  for (const custom of contract.customApps || []) {
    apps.push({
      id: `custom:${custom.id}`,
      customId: custom.id,
      domain: custom.domain || 'custom',
      title: custom.title,
      icon: custom.icon || '✦',
      description: custom.description || '',
      promptTemplate: custom.promptTemplate || '',
      builtIn: false,
      badge: 0,
    });
  }
  return apps;
}

/**
 * 构造手机内发消息草稿（0 额外模型消耗：直接生成可填入主剧情输入框的自然叙事文本，并附防重扣提示）
 */
export function buildPhoneReplyDraft({
  recipient = '',
  content = '',
  deviceType = 'phone',
  ledger = null,
} = {}) {
  const cleanRecipient = String(recipient || '').trim().slice(0, 32);
  const cleanContent = String(content || '').trim().slice(0, 300);
  if (!cleanContent) return { ok: false, draftText: '', ledgerNote: '' };

  const profile = resolvePhoneDeviceProfile(deviceType);
  const actionVerb =
    deviceType === 'ledger'
      ? '提笔写下尺牍交由飞鸽传给'
      : deviceType === 'terminal'
        ? '在 93.7 FM 废土终端发送短波电报给'
        : `在${profile.title}上给`;
  const suffix =
    deviceType === 'ledger' || deviceType === 'terminal'
      ? `：「${cleanContent}」`
      : `发了条消息：「${cleanContent}」`;
  const target = cleanRecipient || '对方';
  const draftText = `（我打开${profile.title}，${actionVerb}${target}${suffix}）`;
  const ledgerSummary = ledger ? getRecentLedgerSummary(ledger, { limit: 4 }) : { promptBlock: '' };

  return {
    ok: true,
    draftText,
    ledgerNote: ledgerSummary.promptBlock || '',
  };
}

const MVU_ASSET_KEY_RE = /(?:现金|余额|银两|存款|资金|零钱|私房钱|族库|公中|钱包|信用点|物资|资产|筹码|金豆|生活费|cash|money|balance|silver|gold|credits|wallet)/i;

function extractMvuWalletAccounts(wanxiangSnapshot, statData, scrub) {
  const seen = new Set();
  const out = [];
  const pushItem = (label, rawVal) => {
    const cleanLabel = scrub(String(label || '').trim()).slice(0, 24);
    if (!cleanLabel || seen.has(cleanLabel)) return;
    if (rawVal === null || rawVal === undefined || rawVal === '') return;
    const valStr = typeof rawVal === 'number'
      ? Number.isFinite(rawVal) ? String(rawVal) : ''
      : typeof rawVal === 'string'
        ? rawVal.trim().slice(0, 32)
        : '';
    if (!valStr) return;
    seen.add(cleanLabel);
    out.push({
      id: `mvu_${out.length}`,
      label: cleanLabel,
      scope: 'card_mvu',
      source: 'card_mvu',
      balanceMinor: null,
      balanceText: scrub(valStr),
    });
  };

  if (Array.isArray(wanxiangSnapshot?.metrics)) {
    for (const m of wanxiangSnapshot.metrics) {
      if (!m || typeof m !== 'object') continue;
      const lbl = String(m.label || m.name || m.key || '');
      if (MVU_ASSET_KEY_RE.test(lbl)) {
        const display = m.display ?? m.valueText ?? m.value;
        pushItem(lbl, display);
      }
    }
  }

  const scanObj = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 2 || out.length >= 6) return;
    for (const [k, v] of Object.entries(obj)) {
      if (out.length >= 6) break;
      if (k.startsWith('$') || k.startsWith('_')) continue;
      if (MVU_ASSET_KEY_RE.test(k) && (typeof v === 'number' || typeof v === 'string')) {
        pushItem(k, v);
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (MVU_ASSET_KEY_RE.test(k) && (typeof v.value === 'number' || typeof v.value === 'string')) {
          pushItem(k, v.value);
        } else if (/(?:主角|玩家|经济|财务|资产|账户|族库|物资|状态|player|protagonist|economy|finance)/i.test(k)) {
          scanObj(v, depth + 1);
        }
      }
    }
  };
  if (statData && typeof statData === 'object') {
    scanObj(statData, 0);
  }
  return out.slice(0, 6);
}

/**
 * 汇总随身机完整只读视图模型（供 ui/phone_shell.js 纯 DOM 渲染）
 */
export function buildPhoneStateModel({
  cardId = null,
  parsedDeclaration = null,
  messages = [],
  instantMessages = [],
  queuedMessages = [],
  wanxiangSnapshot = null,
  statData = null,
  ledger = null,
  tingfengItems = [],
  vault = null,
  galleryItems = [],
  campusStage = 0,
  luanhongUnlocked = false,
  phoneMode = 'auto',
} = {}) {
  const contract = resolveCardPhoneContract(cardId, parsedDeclaration);
  const profile = resolvePhoneDeviceProfile(contract.deviceType);
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  const scrub = (text) => scrubLuanhongLeak(String(text || ''), visibility);

  const inbox = buildPhoneInbox(messages, { cardId, campusStage, luanhongUnlocked, instantMessages });

  const actors = Array.isArray(wanxiangSnapshot?.actors)
    ? wanxiangSnapshot.actors.map((a) => ({
        name: scrub(a.name || ''),
        identity: scrub(a.identity || a.role || ''),
        relation: scrub(a.relation || ''),
        mood: scrub(a.mood || ''),
        location: scrub(a.location || ''),
        present: Boolean(a.present),
        favor: a.favor ?? null,
      }))
    : [];

  const moments = (Array.isArray(tingfengItems) ? tingfengItems : []).slice(0, 20).map((it, idx) => {
    const content = scrub(it.content || it.text || it.summary || '');
    return {
      id: String(it.id || `m_${idx}`),
      author: scrub(it.author || it.speaker || it.source || '街坊传闻'),
      title: scrub(it.title || ''),
      content,
      text: content,
      timeLabel: scrub(it.timeLabel || it.timeText || it.date || ''),
    };
  });

  const ledgerAccounts = ledger?.accounts && typeof ledger.accounts === 'object'
    ? Object.values(ledger.accounts).map((acc) => ({
        id: acc.id,
        label: acc.label || acc.id,
        scope: acc.scope || 'public',
        source: 'plugin_ledger',
        balanceMinor: Number(acc.balanceMinor) || 0,
        balanceText: formatMinorAmount(acc.balanceMinor || 0, ledger.currencyId || 'modern_fen'),
      }))
    : [];
  const mvuAccounts = ledgerAccounts.length === 0 ? extractMvuWalletAccounts(wanxiangSnapshot, statData, scrub) : [];
  const accounts = ledgerAccounts.length > 0 ? ledgerAccounts : mvuAccounts;
  const walletSource = ledgerAccounts.length > 0 ? 'plugin_ledger' : mvuAccounts.length > 0 ? 'card_mvu' : 'none';
  const ledgerSummary = ledger ? getRecentLedgerSummary(ledger, { limit: 8 }) : { items: [], promptBlock: '', count: 0 };

  const memoNotes = [];
  if (vault?.playerMemo) {
    memoNotes.push({ id: 'player_memo', kind: '置顶备忘', title: '玩家置顶铁律', detail: scrub(vault.playerMemo) });
  }
  if (Array.isArray(vault?.threads)) {
    for (const th of vault.threads.filter((x) => x && x.status !== 'resolved').slice(0, 10)) {
      memoNotes.push({
        id: th.id || `th_${memoNotes.length}`,
        kind: '未了约定',
        title: scrub(th.title || '约定'),
        detail: scrub(th.detail || ''),
      });
    }
  }

  const album = (Array.isArray(galleryItems) ? galleryItems : []).slice(0, 24).map((g, idx) => ({
    id: String(g.id || `img_${idx}`),
    title: scrub(g.subjectName || g.title || g.actorName || g.label || '立绘/剧照'),
    url: String(g.imageUrl || g.url || g.thumbUrl || g.dataUrl || ''),
    kind: String(g.kind || 'portrait'),
  })).filter((g) => g.url);

  const meta = wanxiangSnapshot?.meta || {};
  const timeText = String(meta.timeText || meta.dateText || '此刻').trim();
  const placeName = scrub(meta.placeName || '');

  const apps = buildPhoneDesktopApps(contract, {
    unreadTotal: inbox.unreadTotal,
    momentsCount: moments.length,
  });

  return {
    cardId,
    contract,
    profile,
    phoneMode,
    statusBar: {
      carrier: profile.carrier,
      timeText,
      placeName,
      batteryText: contract.deviceType === 'ledger' ? '印鉴完好' : contract.deviceType === 'terminal' ? 'PWR 86%' : '88%',
    },
    apps,
    inbox,
    queuedMessages: Array.isArray(queuedMessages) ? queuedMessages.slice(-12) : [],
    contacts: actors,
    moments,
    wallet: {
      source: walletSource,
      currencyId: ledger?.currencyId || 'modern_fen',
      accounts,
      recentTransactions: ledgerSummary.items,
      antiDupPromptBlock: ledgerSummary.promptBlock,
    },
    memo: memoNotes,
    album,
  };
}
