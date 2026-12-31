/**
 * 金河宇宙 OS 7.0 · S3.1 通用随身机统一解析管线、真实读游标、分桶存储与双模式桌面
 *
 * 职责分离（零 DOM 依赖，纯 ESM）：
 * 1. 一次解析、双端消费：合并 S2.5 30 平台社交卡片解析与旧式 <微信>/<短信>/<飞鸽>/<电报> 标签解析，
 *    同楼层去重不撞车；正文展示型 [红包]/[转账] 严禁触发真扣款；
 * 2. 真实读游标与按局分桶存储：替代“仅看顶楼”的未读估算，跨 40+ 楼与重启不丢未读，
 *    并将即时消息与未发送草稿迁出全局设置，按会话分桶隔离；
 * 3. 暂停、取消、草稿恢复、单条来源与失败状态闭环；
 * 4. 玩家可选双模式手机桌面：
 *    - grouped（分类精简模式）：30 个平台按大类并入主力 App（聊天/动态广场/淘货生活/影音订阅）；
 *    - standalone（独立图标模式）：高频常用平台（微信/QQ/朋友圈/微博/小红书/贴吧/闲鱼/抖音/B站）
 *      独立上桌面，其余 21 个平台收进「更多平台」文件夹。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { stripReasoningTags } from './scribe_assistants.js';
import { parseSocialCardBlocks, SOCIAL_PLATFORMS } from './social_card_parser.js';
import { shouldAutoRenderSocialCards } from './social_card_probe.js';
import { DEFAULT_PHONE_DOMAINS, resolveCardPhoneContract } from './registry.js';
import { resolvePhoneDeviceProfile } from './phone_engine.js';

export const PHONE_DESKTOP_LAYOUTS = Object.freeze({
  GROUPED: 'grouped',
  STANDALONE: 'standalone',
});

export const STANDALONE_FEATURED_PLATFORMS = Object.freeze([
  { id: 'wechat', title: '微信', icon: '💬' },
  { id: 'qq', title: 'QQ', icon: '🐧' },
  { id: 'moments', title: '朋友圈', icon: '🌀' },
  { id: 'weibo', title: '微博', icon: '🔥' },
  { id: 'xhs', title: '小红书', icon: '📕' },
  { id: 'tieba', title: '贴吧', icon: '📌' },
  { id: 'xianyu', title: '闲鱼', icon: '🐟' },
  { id: 'douyin', title: '抖音', icon: '🎵' },
  { id: 'bilibili', title: 'B站', icon: '📺' },
]);

const FEATURED_PLATFORM_ID_SET = new Set(STANDALONE_FEATURED_PLATFORMS.map((p) => p.id));

const IM_PLATFORM_IDS = new Set(['qq', 'wechat', 'line', 'sms', 'email']);

const XML_BLOCK_SPECS = Object.freeze([
  { kind: 'group', tag: '微信群', platformId: 'wechat', re: /<微信群(?:\s+[^>]*)?>([\s\S]*?)<\/微信群>/gi },
  { kind: 'direct', tag: '微信私聊', platformId: 'wechat', re: /<微信私聊(?:\s+[^>]*)?>([\s\S]*?)<\/微信私聊>/gi },
  { kind: 'direct', tag: '微信', platformId: 'wechat', re: /<微信(?:\s+[^>]*)?>([\s\S]*?)<\/微信>/gi },
  { kind: 'direct', tag: '短信', platformId: 'sms', re: /<短信(?:\s+[^>]*)?>([\s\S]*?)<\/短信>/gi },
  { kind: 'direct', tag: '私信', platformId: 'wechat', re: /<私信(?:\s+[^>]*)?>([\s\S]*?)<\/私信>/gi },
  { kind: 'direct', tag: '飞鸽', platformId: 'letter', re: /<飞鸽(?:\s+[^>]*)?>([\s\S]*?)<\/飞鸽>/gi },
  { kind: 'direct', tag: '电报', platformId: 'radio', re: /<电报(?:\s+[^>]*)?>([\s\S]*?)<\/电报>/gi },
]);

export function normalizeDesktopLayout(mode) {
  return String(mode || '').trim().toLowerCase() === PHONE_DESKTOP_LAYOUTS.STANDALONE
    ? PHONE_DESKTOP_LAYOUTS.STANDALONE
    : PHONE_DESKTOP_LAYOUTS.GROUPED;
}

function makeMessageDedupeKey(floorId, platformId, sender, text) {
  return `${floorId}::${platformId}::${String(sender || '').trim()}::${String(text || '').trim().slice(0, 64)}`;
}

/**
 * 一次解析、双端消费：同时解析 S2.5 30 平台社交卡片与旧式 XML 通讯块。
 * - 返回 socialBlocks（供正文 .ms-card 渲染，无需二次解析）
 * - 返回 chatMessages（供手机通讯线程与真实读游标消费）
 * - 返回 feedItems（供手机动态广场 / 独立平台 App 消费）
 * - 严格标记所有装饰性 [红包]/[转账] 为 decorativeOnly: true, ledgerMutationAllowed: false
 */
export function parseFloorCommunicationUnified(
  rawText,
  {
    floorId = 0,
    cardId = '',
    campusStage = 0,
    explicitlyUnlocked = false,
    luanhongVisibility = null,
  } = {},
) {
  const cleaned = stripReasoningTags(String(rawText || ''));
  const visibility = luanhongVisibility
    || evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: Boolean(explicitlyUnlocked),
    });

  if (!cleaned) {
    return {
      floorId,
      socialBlocks: [],
      chatMessages: [],
      feedItems: [],
      decorativePaymentCount: 0,
    };
  }

  // 1. 单次调用 S2.5 解析内核处理全部 30 平台社交卡片
  const socialParsed = parseSocialCardBlocks(cleaned, { luanhongVisibility: visibility });
  const chatMessages = [];
  const feedItems = [];
  const seenKeys = new Set();
  let seq = 0;

  for (const block of socialParsed.blocks || []) {
    if (IM_PLATFORM_IDS.has(block.platformId)) {
      const isGroup = /群/.test(block.title || '') || block.entries.filter((e) => e.type === 'entry' && !e.isSelf && e.sender).map((e) => e.sender).filter((v, i, a) => a.indexOf(v) === i).length > 1;
      const peerEntry = block.entries.find((e) => e.type === 'entry' && !e.isSelf && e.sender);
      const threadTitle = block.title && block.title !== block.platformLabel
        ? block.title
        : (peerEntry?.sender || block.platformLabel);
      const threadId = `${isGroup ? 'group' : 'direct'}:${block.platformId}:${threadTitle}`;

      for (const entry of block.entries || []) {
        if (entry.type !== 'entry') continue;
        const sender = entry.sender || (entry.isSelf ? '我' : threadTitle);
        const tokenText = (entry.tokens || []).map((t) => t.raw).join(' ');
        const combinedText = [entry.text, tokenText].filter(Boolean).join(' ').trim();
        if (!combinedText) continue;

        const key = makeMessageDedupeKey(floorId, block.platformId, sender, combinedText);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        chatMessages.push({
          id: `upm_${floorId}_${seq}`,
          floorId,
          seq,
          platformId: block.platformId,
          kind: isGroup ? 'group' : 'direct',
          tag: block.platformLabel,
          threadId,
          threadTitle,
          sender,
          isSelf: Boolean(entry.isSelf),
          text: combinedText.slice(0, 320),
          tokens: (entry.tokens || []).map((t) => ({
            ...t,
            ledgerMutationAllowed: false,
          })),
          source: 'floor_social_card',
          deliveryStatus: 'delivered',
          failureReason: null,
        });
        seq += 1;
      }
    } else {
      const previewEntry = block.entries.find((e) => e.type === 'entry' && (e.text || (e.tokens && e.tokens.length > 0)));
      feedItems.push({
        id: `ufeed_${floorId}_${block.id}`,
        floorId,
        platformId: block.platformId,
        platformLabel: block.platformLabel,
        category: block.category,
        title: block.title,
        subtitle: block.subtitle,
        preview: previewEntry
          ? `${previewEntry.sender ? `${previewEntry.sender}：` : ''}${previewEntry.text || previewEntry.tokens?.[0]?.raw || ''}`.slice(0, 120)
          : block.title,
        metaStats: block.metaStats || [],
        source: 'floor_social_card',
        block,
      });
    }
  }

  // 2. 兼容解析旧式 XML 通讯标签（<微信>/<微信群>/<短信>/<私信>/<飞鸽>/<电报>），并与上方去重
  const safeText = scrubLuanhongLeak(cleaned, visibility);
  for (const spec of XML_BLOCK_SPECS) {
    const re = new RegExp(spec.re.source, spec.re.flags);
    let m;
    while ((m = re.exec(safeText)) !== null) {
      const body = String(m[1] || '').trim();
      if (!body) continue;
      const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let threadTitle = spec.kind === 'group' ? '群聊频道' : '';

      if (spec.kind !== 'group') {
        for (const probe of lines) {
          const dh = probe.match(/^(?:私聊|对象|联系人|对话)[:：]\s*(.+)$/);
          if (dh) {
            threadTitle = dh[1].trim().slice(0, 28);
            break;
          }
          const pm = probe.match(/^\[?([^\]：:\n]{1,20})\]?\s*[:：]\s*(.+)$/);
          if (pm && !/^(?:我|你|玩家|自己|user)$/i.test(pm[1].trim())) {
            threadTitle = pm[1].trim().slice(0, 24);
            break;
          }
        }
      }

      for (const line of lines) {
        const gh = line.match(/^(?:群名|频道|群聊)[:：]\s*(.+)$/);
        if (gh) {
          threadTitle = gh[1].trim().slice(0, 28);
          continue;
        }
        const dh = spec.kind !== 'group' ? line.match(/^(?:私聊|对象|联系人|对话)[:：]\s*(.+)$/) : null;
        if (dh) {
          threadTitle = dh[1].trim().slice(0, 28);
          continue;
        }
        const mm = line.match(/^\[?([^\]：:\n]{1,20})\]?\s*[:：]\s*(.+)$/);
        const sender = mm ? mm[1].trim().slice(0, 24) : (threadTitle || spec.tag);
        const text = (mm ? mm[2].trim() : line).slice(0, 280);
        if (!text) continue;
        const isSelf = mm ? /^(?:我|你|玩家|自己|user)$/i.test(sender) : false;
        if (spec.kind !== 'group' && !isSelf && mm) {
          threadTitle = sender;
        }
        const resolvedTitle = spec.kind === 'group' ? (threadTitle || '群聊频道') : (isSelf ? (threadTitle || '未知联系人') : sender);
        const key = makeMessageDedupeKey(floorId, spec.platformId, sender, text);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        chatMessages.push({
          id: `upm_${floorId}_${seq}`,
          floorId,
          seq,
          platformId: spec.platformId,
          kind: spec.kind,
          tag: spec.tag,
          threadId: `${spec.kind}:${spec.platformId}:${resolvedTitle}`,
          threadTitle: resolvedTitle,
          sender,
          isSelf,
          text,
          tokens: [],
          source: 'floor_xml',
          deliveryStatus: 'delivered',
          failureReason: null,
        });
        seq += 1;
      }
    }
  }

  return {
    floorId,
    socialBlocks: socialParsed.blocks || [],
    chatMessages,
    feedItems,
    decorativePaymentCount: socialParsed.stats?.decorativePaymentCount || 0,
  };
}

function compareCursor(msgFloorId, msgSeq, cursor) {
  if (!cursor) return 1; // 从未读过 → 未读
  const cf = Number(cursor.lastReadFloorId ?? -1);
  const cs = Number(cursor.lastReadSeq ?? -1);
  if (msgFloorId > cf) return 1;
  if (msgFloorId < cf) return -1;
  return msgSeq > cs ? 1 : -1;
}

/**
 * 基于真实读游标构建随身机收件箱与平台动态索引。
 * - 未读按 (floorId, seq) 与 readCursors[threadId] 严格比较，跨 40+ 楼与重启绝不丢失；
 * - 暂停态（paused）下停止新通知弹窗，但完整保留历史消息与导出可读性；
 * - 首屏与滚动窗口受预算约束（默认首屏 <= 50 条线程、单线程保留最近 <= 120 条消息）。
 */
export function buildUnifiedPhoneInbox(
  messages = [],
  {
    cardId = '',
    campusStage = 0,
    luanhongUnlocked = false,
    readCursors = {},
    instantMessages = [],
    paused = false,
    maxFirstPaintThreads = 50,
    maxWindowMessagesPerThread = 120,
    maxScanFloors = 120,
  } = {},
) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });

  const list = Array.isArray(messages) ? messages : [];
  const threadMap = new Map();
  const feedItems = [];
  const socialBlocksByFloor = new Map();
  let totalMessages = 0;
  let decorativePaymentCount = 0;
  let latestNotification = null;

  const pushChatMessage = (item) => {
    totalMessages += 1;
    let thread = threadMap.get(item.threadId);
    if (!thread) {
      thread = {
        threadId: item.threadId,
        title: item.threadTitle,
        platformId: item.platformId || 'wechat',
        kind: item.kind || 'direct',
        lastFloorId: item.floorId,
        lastSeq: item.seq,
        preview: item.text.slice(0, 48),
        unreadCount: 0,
        messages: [],
      };
      threadMap.set(item.threadId, thread);
    }

    thread.messages.push(item);
    if (thread.messages.length > maxWindowMessagesPerThread) {
      thread.messages.splice(0, thread.messages.length - maxWindowMessagesPerThread);
    }

    if (item.floorId > thread.lastFloorId || (item.floorId === thread.lastFloorId && item.seq >= thread.lastSeq)) {
      thread.lastFloorId = item.floorId;
      thread.lastSeq = item.seq;
      thread.preview = item.text.slice(0, 48);
    }

    const cursor = readCursors?.[item.threadId] || null;
    const isUnread = !item.isSelf && item.deliveryStatus === 'delivered' && compareCursor(item.floorId, item.seq, cursor) > 0;
    if (isUnread) {
      thread.unreadCount += 1;
      if (!paused) {
        if (!latestNotification || item.floorId > latestNotification.floorId || (item.floorId === latestNotification.floorId && item.seq >= latestNotification.seq)) {
          latestNotification = {
            threadId: thread.threadId,
            platformId: item.platformId,
            sender: item.sender,
            preview: item.text.slice(0, 60),
            floorId: item.floorId,
            seq: item.seq,
            tag: item.tag,
            source: item.source,
          };
        }
      }
    }
  };

  const scanStart = Math.max(0, list.length - Math.max(1, Number(maxScanFloors) || 120));
  for (let i = scanStart; i < list.length; i += 1) {
    const msg = list[i];
    if (!msg || typeof msg !== 'object') continue;
    const raw = String(msg.mes ?? msg.text ?? msg.content ?? '');
    if (!raw) continue;
    const parsed = parseFloorCommunicationUnified(raw, {
      floorId: i,
      luanhongVisibility: visibility,
    });
    decorativePaymentCount += parsed.decorativePaymentCount;
    if (parsed.socialBlocks.length > 0) {
      socialBlocksByFloor.set(i, parsed.socialBlocks);
    }
    for (const cm of parsed.chatMessages) pushChatMessage(cm);
    for (const fi of parsed.feedItems) feedItems.push(fi);
  }

  // 合并按局分桶存储的即时消息（带来源与失败状态）
  let instantSeq = 10000;
  for (const rawInst of Array.isArray(instantMessages) ? instantMessages : []) {
    if (!rawInst || typeof rawInst !== 'object') continue;
    const cleanText = scrubLuanhongLeak(String(rawInst.text || '').trim(), visibility);
    if (!cleanText) continue;
    const cleanTitle = scrubLuanhongLeak(String(rawInst.threadTitle || rawInst.sender || '联系人').trim(), visibility);
    const cleanSender = scrubLuanhongLeak(String(rawInst.sender || (rawInst.isSelf ? '我' : cleanTitle)).trim(), visibility);
    const platformId = String(rawInst.platformId || 'wechat').trim();
    const tid = String(rawInst.threadId || `direct:${platformId}:${cleanTitle}`).trim();
    const floorId = Number.isFinite(Number(rawInst.floorId)) ? Number(rawInst.floorId) : Math.max(0, list.length - 1);
    const seq = Number.isFinite(Number(rawInst.seq)) ? Number(rawInst.seq) : instantSeq;
    instantSeq += 1;

    pushChatMessage({
      id: String(rawInst.id || `pi_${seq}`),
      floorId,
      seq,
      platformId,
      kind: rawInst.kind === 'group' ? 'group' : 'direct',
      tag: String(rawInst.tag || '即时微聊'),
      threadId: tid,
      threadTitle: cleanTitle,
      sender: cleanSender,
      isSelf: Boolean(rawInst.isSelf),
      isInstant: true,
      text: cleanText,
      tokens: [],
      source: String(rawInst.source || 'instant_assistant'),
      deliveryStatus: String(rawInst.deliveryStatus || 'delivered'),
      failureReason: rawInst.failureReason || null,
    });
  }

  const allThreads = Array.from(threadMap.values()).sort((a, b) => {
    if (b.lastFloorId !== a.lastFloorId) return b.lastFloorId - a.lastFloorId;
    return b.lastSeq - a.lastSeq;
  });

  const threads = allThreads.slice(0, Math.max(1, Number(maxFirstPaintThreads) || 50));
  const unreadTotal = allThreads.reduce((sum, t) => sum + t.unreadCount, 0);

  // 按平台统计条数（供独立桌面图标与分类文件夹显示角标）
  const platformCounts = {};
  for (const t of allThreads) {
    platformCounts[t.platformId] = (platformCounts[t.platformId] || 0) + t.unreadCount;
  }
  for (const fi of feedItems) {
    platformCounts[fi.platformId] = (platformCounts[fi.platformId] || 0) + 1;
  }

  return {
    threads,
    totalThreadCount: allThreads.length,
    totalMessages,
    unreadTotal,
    latestNotification,
    feedItems: feedItems.slice(-maxFirstPaintThreads).reverse(),
    totalFeedCount: feedItems.length,
    platformCounts,
    decorativePaymentCount,
    socialBlocksByFloor,
    paused: Boolean(paused),
  };
}

/**
 * 按局分桶存储（脱离全局设置）：管理真实读游标、即时消息、草稿恢复、暂停/取消/失败状态与桌面模式偏好。
 */
export function createPhoneSessionBucketStore({ persistence = null } = {}) {
  const buckets = new Map();

  function defaultBucket() {
    return {
      version: 1,
      desktopLayout: PHONE_DESKTOP_LAYOUTS.GROUPED,
      paused: false,
      readCursors: {},
      instantMessages: [],
      drafts: {},
      tasks: {},
    };
  }

  function getBucket(scopeKey) {
    const key = String(scopeKey || 'default').trim();
    if (!buckets.has(key)) {
      let loaded = null;
      if (persistence && typeof persistence.load === 'function') {
        try {
          loaded = persistence.load(key);
        } catch {
          loaded = null;
        }
      }
      const base = defaultBucket();
      if (loaded && typeof loaded === 'object') {
        buckets.set(key, {
          ...base,
          ...loaded,
          desktopLayout: normalizeDesktopLayout(loaded.desktopLayout),
          paused: Boolean(loaded.paused),
          readCursors: { ...(loaded.readCursors || {}) },
          instantMessages: Array.isArray(loaded.instantMessages) ? [...loaded.instantMessages] : [],
          drafts: { ...(loaded.drafts || {}) },
          tasks: { ...(loaded.tasks || {}) },
        });
      } else {
        buckets.set(key, base);
      }
    }
    return buckets.get(key);
  }

  function flush(scopeKey) {
    const key = String(scopeKey || 'default').trim();
    if (persistence && typeof persistence.save === 'function') {
      try {
        persistence.save(key, JSON.parse(JSON.stringify(getBucket(key))));
      } catch {
        // 忽略存储序列化异常
      }
    }
  }

  function markThreadRead(scopeKey, threadId, { lastReadFloorId = 0, lastReadSeq = 0 } = {}) {
    if (!threadId) return null;
    const b = getBucket(scopeKey);
    const prev = b.readCursors[threadId];
    const nextFloor = Number(lastReadFloorId) || 0;
    const nextSeq = Number(lastReadSeq) || 0;
    if (!prev || nextFloor > prev.lastReadFloorId || (nextFloor === prev.lastReadFloorId && nextSeq > prev.lastReadSeq)) {
      b.readCursors[threadId] = {
        lastReadFloorId: nextFloor,
        lastReadSeq: nextSeq,
        updatedAt: Date.now(),
      };
      flush(scopeKey);
    }
    return b.readCursors[threadId];
  }

  function setDesktopLayout(scopeKey, mode) {
    const b = getBucket(scopeKey);
    b.desktopLayout = normalizeDesktopLayout(mode);
    flush(scopeKey);
    return b.desktopLayout;
  }

  function setPaused(scopeKey, paused) {
    const b = getBucket(scopeKey);
    b.paused = Boolean(paused);
    flush(scopeKey);
    return b.paused;
  }

  function saveDraft(scopeKey, threadId, text) {
    if (!threadId) return null;
    const b = getBucket(scopeKey);
    const clean = String(text || '');
    if (!clean.trim()) {
      delete b.drafts[threadId];
    } else {
      b.drafts[threadId] = { text: clean, updatedAt: Date.now() };
    }
    flush(scopeKey);
    return b.drafts[threadId] || null;
  }

  function restoreDraft(scopeKey, threadId) {
    if (!threadId) return '';
    return getBucket(scopeKey).drafts[threadId]?.text || '';
  }

  function clearDraft(scopeKey, threadId) {
    if (!threadId) return;
    const b = getBucket(scopeKey);
    if (Object.hasOwn(b.drafts, threadId)) {
      delete b.drafts[threadId];
      flush(scopeKey);
    }
  }

  function appendInstantMessage(scopeKey, message) {
    if (!message || typeof message !== 'object') return null;
    const b = getBucket(scopeKey);
    const entry = {
      id: String(message.id || `inst_${Date.now()}_${b.instantMessages.length}`),
      floorId: Number.isFinite(Number(message.floorId)) ? Number(message.floorId) : 0,
      seq: Number.isFinite(Number(message.seq)) ? Number(message.seq) : 10000 + b.instantMessages.length,
      platformId: String(message.platformId || 'wechat'),
      kind: message.kind === 'group' ? 'group' : 'direct',
      tag: String(message.tag || '即时微聊'),
      threadId: String(message.threadId || `direct:wechat:${message.sender || '联系人'}`),
      threadTitle: String(message.threadTitle || message.sender || '联系人'),
      sender: String(message.sender || (message.isSelf ? '我' : '联系人')),
      isSelf: Boolean(message.isSelf),
      text: String(message.text || '').trim(),
      source: String(message.source || 'instant_assistant'),
      deliveryStatus: String(message.deliveryStatus || 'delivered'),
      failureReason: message.failureReason || null,
      createdAt: message.createdAt || Date.now(),
    };
    if (!entry.text) return null;
    b.instantMessages.push(entry);
    flush(scopeKey);
    return entry;
  }

  /**
   * 将旧版存在全局设置中的即时消息按局迁入分桶存储（幂等去重）
   */
  function migrateLegacyInstantMessages(scopeKey, legacyMessages = []) {
    const b = getBucket(scopeKey);
    const existingIds = new Set(b.instantMessages.map((m) => m.id));
    let migrated = 0;
    for (const msg of Array.isArray(legacyMessages) ? legacyMessages : []) {
      if (!msg || typeof msg !== 'object') continue;
      const id = String(msg.id || `legacy_${migrated}_${String(msg.text || '').slice(0, 16)}`);
      if (existingIds.has(id)) continue;
      const added = appendInstantMessage(scopeKey, { ...msg, id, source: msg.source || 'legacy_migrated' });
      if (added) {
        existingIds.add(id);
        migrated += 1;
      }
    }
    return { migrated, total: b.instantMessages.length };
  }

  function startTask(scopeKey, { taskId, threadId = '', text = '', source = 'instant_assistant' } = {}) {
    const b = getBucket(scopeKey);
    const id = String(taskId || `ptask_${Date.now()}`);
    if (b.paused) {
      b.tasks[id] = {
        taskId: id,
        threadId,
        text,
        source,
        status: 'paused',
        failureReason: 'PHONE_SESSION_PAUSED',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      flush(scopeKey);
      return b.tasks[id];
    }
    b.tasks[id] = {
      taskId: id,
      threadId,
      text,
      source,
      status: 'pending',
      failureReason: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    flush(scopeKey);
    return b.tasks[id];
  }

  function cancelTask(scopeKey, taskId, reason = 'USER_CANCELLED') {
    const b = getBucket(scopeKey);
    const t = b.tasks[taskId];
    if (!t) return null;
    t.status = 'cancelled';
    t.failureReason = reason;
    t.updatedAt = Date.now();
    flush(scopeKey);
    return t;
  }

  function failTask(scopeKey, taskId, reason = 'DELIVERY_FAILED') {
    const b = getBucket(scopeKey);
    const t = b.tasks[taskId];
    if (!t) return null;
    t.status = 'failed';
    t.failureReason = reason;
    t.updatedAt = Date.now();
    flush(scopeKey);
    return t;
  }

  function completeTask(scopeKey, taskId) {
    const b = getBucket(scopeKey);
    const t = b.tasks[taskId];
    if (!t) return null;
    t.status = 'delivered';
    t.failureReason = null;
    t.updatedAt = Date.now();
    flush(scopeKey);
    return t;
  }

  function exportBucket(scopeKey) {
    return JSON.parse(JSON.stringify(getBucket(scopeKey)));
  }

  return {
    getBucket,
    markThreadRead,
    setDesktopLayout,
    setPaused,
    saveDraft,
    restoreDraft,
    clearDraft,
    appendInstantMessage,
    migrateLegacyInstantMessages,
    startTask,
    cancelTask,
    failTask,
    completeTask,
    exportBucket,
  };
}

/**
 * 构建支持“分类精简模式”与“独立图标模式”双选的随身机桌面 App 列表。
 * 非现代卡默认隐藏 30 个现代平台 App（除非卡片显式声明或玩家手动开启）。
 */
export function buildSocialPhoneDesktopApps({
  phoneContract = null,
  desktopLayout = PHONE_DESKTOP_LAYOUTS.GROUPED,
  era = '',
  cardId = '',
  socialDeclared = null,
  socialUserOverride = null,
  unreadTotal = 0,
  momentsCount = 0,
  platformCounts = {},
} = {}) {
  const contract = phoneContract || resolveCardPhoneContract(null, null);
  const profile = resolvePhoneDeviceProfile(contract.deviceType);
  const domains = Array.isArray(contract.domains) && contract.domains.length > 0
    ? contract.domains
    : DEFAULT_PHONE_DOMAINS;
  const layout = normalizeDesktopLayout(desktopLayout);
  const socialEnabled = shouldAutoRenderSocialCards({
    era,
    cardId,
    declared: socialDeclared,
    userOverride: socialUserOverride,
  });

  const apps = [];

  if (!socialEnabled || layout === PHONE_DESKTOP_LAYOUTS.GROUPED) {
    // 分类精简模式（或非现代卡）：保留主力大类 App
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
        platforms: dom === 'chat'
          ? SOCIAL_PLATFORMS.filter((p) => p.category === 'im').map((p) => p.id)
          : dom === 'moments'
            ? SOCIAL_PLATFORMS.filter((p) => p.category === 'feed' || p.category === 'community').map((p) => p.id)
            : [],
      });
    }

    if (socialEnabled) {
      const lifePlatforms = SOCIAL_PLATFORMS.filter((p) => p.category === 'commerce');
      const mediaPlatforms = SOCIAL_PLATFORMS.filter((p) => p.category === 'media' || p.category === 'creator');
      const lifeBadge = lifePlatforms.reduce((sum, p) => sum + (platformCounts[p.id] || 0), 0);
      const mediaBadge = mediaPlatforms.reduce((sum, p) => sum + (platformCounts[p.id] || 0), 0);

      apps.push({
        id: 'social_life',
        domain: 'social_life',
        title: '淘货生活',
        icon: '🛍',
        builtIn: true,
        badge: lifeBadge,
        platforms: lifePlatforms.map((p) => p.id),
      });
      apps.push({
        id: 'social_media',
        domain: 'social_media',
        title: '影音订阅',
        icon: '🎬',
        builtIn: true,
        badge: mediaBadge,
        platforms: mediaPlatforms.map((p) => p.id),
      });
    }
  } else {
    // 独立图标模式（仅现代卡或手动开启）：高频平台独立上桌面 + 其余 21 平台收进文件夹 + 基础工具 App
    for (const feat of STANDALONE_FEATURED_PLATFORMS) {
      apps.push({
        id: `platform:${feat.id}`,
        domain: IM_PLATFORM_IDS.has(feat.id) ? 'chat' : 'moments',
        platformId: feat.id,
        title: feat.title,
        icon: feat.icon,
        builtIn: true,
        standalonePlatform: true,
        badge: platformCounts[feat.id] || 0,
      });
    }

    const otherPlatforms = SOCIAL_PLATFORMS.filter((p) => !FEATURED_PLATFORM_ID_SET.has(p.id));
    const folderBadge = otherPlatforms.reduce((sum, p) => sum + (platformCounts[p.id] || 0), 0);
    apps.push({
      id: 'folder:more_platforms',
      domain: 'folder',
      title: '更多平台',
      icon: '📂',
      builtIn: true,
      isFolder: true,
      badge: folderBadge,
      childrenPlatforms: otherPlatforms.map((p) => ({
        id: p.id,
        label: p.label,
        category: p.category,
        badge: platformCounts[p.id] || 0,
      })),
    });

    // 基础工具 App（通讯录、钱包、相册、地图、备忘录、设置）始终保留
    for (const dom of domains) {
      if (dom === 'chat' || dom === 'moments') continue;
      const meta = profile.appLabels[dom];
      if (!meta) continue;
      apps.push({
        id: dom,
        domain: dom,
        title: meta.title,
        icon: meta.icon,
        builtIn: true,
        badge: 0,
      });
    }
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

  return {
    layout,
    socialEnabled,
    apps,
  };
}
