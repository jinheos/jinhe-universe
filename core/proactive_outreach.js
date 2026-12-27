/**
 * 金河宇宙 OS 7.0 · S3.3 角色主动来信合同引擎（纯 ESM，零 DOM 依赖）
 *
 * 衔接：
 * - life_arc_engine（人物自主人生线当轮节点）
 * - acquaintance_graph（严格认知隔离：仅允许引用该人物有合法来源凭证的见闻）
 * - 待办/约定队列（到期或临近约定提醒）
 * - phone_pipeline 按局分桶存储（手机关闭时仍可落库累计未读，绝不强行弹起界面）
 *
 * 红线：
 * 1. 停用主动 / 全局静音 / 隐私模式 → 严格 0 派发、0 副手调用、0 自动注入；
 * 2. 人物离场不可达 / 身份未明 / 乱红 0 阶段未解锁 → 严格拦截，绝不泄漏真名或内部 ID；
 * 3. 无副手时走 0 Token 本地模板兜底；开启副手时仅发送最小脱敏请求包（绝不携带私密日记、他方秘密或全量聊天）。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { advanceLifeArcs } from './life_arc_engine.js';
import { stripReasoningTags } from './scribe_assistants.js';

const UNREACHABLE_STATUSES = new Set(['departed', 'unreachable', 'missing', 'deceased', 'offline_blocked']);

function cleanStr(val, max = 140) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function isLuanhongIdentity(actor) {
  const id = String(actor?.actorId || actor?.id || '').toLowerCase();
  const name = String(actor?.actorName || actor?.name || '');
  return id.includes('luanhong') || name.includes('乱红');
}

/**
 * 读取该人物在熟人关系图中具备合法来源凭证的已知事件（杜绝上帝视角穿帮）
 */
export function getLegitimateActorKnowledge(acquaintanceGraph, actorName, limit = 3) {
  const name = cleanStr(actorName, 32);
  if (!name || !acquaintanceGraph || !acquaintanceGraph.knowledge) return [];
  const bag = acquaintanceGraph.knowledge[name];
  if (!bag || typeof bag !== 'object') return [];
  return Object.values(bag)
    .filter((k) => k && typeof k === 'object' && k.source && k.summary)
    .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0))
    .slice(0, limit);
}

/**
 * 构造发往副手模型的最小脱敏请求包（严格只含角色名、触发类型、脱敏摘要与设备名，绝不夹带私密日记或全量聊天）
 */
export function buildMinimalAssistantRequest({
  actorName,
  triggerKind,
  triggerSummary,
  deviceTitle = '随身机',
  visibility = null,
} = {}) {
  const safeName = scrubLuanhongLeak(cleanStr(actorName, 32), visibility);
  const safeSummary = scrubLuanhongLeak(cleanStr(triggerSummary, 120), visibility);
  return Object.freeze({
    actorName: safeName,
    triggerKind: cleanStr(triggerKind || 'life_arc', 24),
    triggerSummary: safeSummary,
    deviceTitle: cleanStr(deviceTitle, 24),
    maxChars: 120,
  });
}

function buildLocalZeroTokenText({ actorName, triggerKind, triggerSummary, deviceType = 'phone', visibility = null }) {
  const summary = scrubLuanhongLeak(cleanStr(triggerSummary, 100), visibility);
  const name = scrubLuanhongLeak(cleanStr(actorName, 24), visibility);
  if (triggerKind === 'appointment') {
    if (deviceType === 'ledger') return `（尺牍）${name}托人带话：记挂着「${summary}」之约，望按时赴会。`;
    if (deviceType === 'terminal') return `[93.7 FM] ${name}呼叫：别忘了「${summary}」，收到请回。`;
    return `没忘吧，咱们约好的「${summary}」，你忙完记得回我一声。`;
  }
  if (triggerKind === 'acquaintance_news') {
    return `刚听人说起「${summary}」，你那边情况还好吗？`;
  }
  return `跟你说一声，我这边「${summary}」，有空聊聊。`;
}

/**
 * 执行角色主动来信合同：
 * - 汇总到期/临近待办约定、人生线当轮活动节点与熟人圈合法见闻；
 * - 逐条执行权限门禁（停用主动 / 全局静音 / 隐私模式 / 人物离场不可达 / 身份未明 / 乱红 0 阶段）；
 * - 手机关闭时仍可安全写入分桶存储并累计未读（uiWoken 恒为 false）；
 * - 兼容无副手（0 Token 本地）与开启副手（最小请求包 + 超时/失败回退）。
 */
export async function evaluateAndDispatchProactiveMessages({
  scopeKey = 'default',
  cardId = '',
  campusStage = 0,
  luanhongUnlocked = false,
  currentDay = 1,
  currentFloor = 0,
  deviceType = 'phone',
  deviceTitle = '九号随身机',
  // 状态与开关
  phoneOpen = false,
  proactiveEnabled = true,
  globalMute = false,
  privacyMode = false,
  assistantEnabled = false,
  assistantClient = null,
  fallbackToLocalOnError = true,
  // 上游输入
  actors = [],
  lifeArcs = [],
  worldState = {},
  acquaintanceGraph = null,
  todoQueue = [],
  // 持久化与去重
  bucketStore = null,
  dispatchedTriggerIds = null,
  maxPerTurn = 3,
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });

  const sentSet = dispatchedTriggerIds instanceof Set ? dispatchedTriggerIds : new Set();
  const dispatched = [];
  const blocked = [];
  const recordedRequests = [];
  let modelCalls = 0;

  // 1. 全局硬闸：停用主动 / 全局静音 / 隐私模式
  if (!proactiveEnabled) {
    return {
      ok: true,
      dispatched,
      blocked: [{ reason: 'PROACTIVE_DISABLED' }],
      modelCalls: 0,
      recordedRequests,
      uiWoken: false,
      promptInjections: 0,
    };
  }
  if (globalMute) {
    return {
      ok: true,
      dispatched,
      blocked: [{ reason: 'GLOBAL_MUTE' }],
      modelCalls: 0,
      recordedRequests,
      uiWoken: false,
      promptInjections: 0,
    };
  }
  if (privacyMode) {
    return {
      ok: true,
      dispatched,
      blocked: [{ reason: 'PRIVACY_MODE' }],
      modelCalls: 0,
      recordedRequests,
      uiWoken: false,
      promptInjections: 0,
    };
  }

  const actorMap = new Map();
  for (const a of Array.isArray(actors) ? actors : []) {
    if (!a || typeof a !== 'object') continue;
    const key = cleanStr(a.actorName || a.name || '', 32);
    if (key) actorMap.set(key, a);
  }

  // 2. 收集候选触发源（待办约定 > 人生线当轮活跃节点 > 熟人合法见闻）
  const candidates = [];

  for (const todo of Array.isArray(todoQueue) ? todoQueue : []) {
    if (!todo || typeof todo !== 'object' || todo.done || todo.cancelled) continue;
    const dueDay = Number(todo.dueDay ?? currentDay);
    if (dueDay > currentDay) continue;
    const actorName = cleanStr(todo.actorName || todo.withActor || '', 32);
    if (!actorName) continue;
    candidates.push({
      triggerId: String(todo.id || `todo:${actorName}:${dueDay}`),
      actorName,
      triggerKind: 'appointment',
      triggerSummary: cleanStr(todo.title || todo.summary || '既有约定', 100),
      priority: 90,
    });
  }

  if (Array.isArray(lifeArcs) && lifeArcs.length > 0) {
    const advanced = advanceLifeArcs(lifeArcs, { currentDay, worldState });
    for (const arc of advanced.arcs || []) {
      if (arc.status !== 'active' && arc.status !== 'resolved') continue;
      candidates.push({
        triggerId: `arc:${arc.id}:${arc.status}`,
        actorName: arc.actorName,
        triggerKind: 'life_arc',
        triggerSummary: cleanStr(arc.activeSummary || arc.resolvedOutcome || arc.title, 100),
        priority: arc.priority ?? 60,
      });
    }
  }

  for (const [actorName] of actorMap.entries()) {
    const known = getLegitimateActorKnowledge(acquaintanceGraph, actorName, 1);
    for (const k of known) {
      candidates.push({
        triggerId: `know:${actorName}:${k.eventId}`,
        actorName,
        triggerKind: 'acquaintance_news',
        triggerSummary: cleanStr(k.summary, 100),
        knowledgeSource: k.source,
        priority: 40,
      });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);

  // 3. 逐条过人物门禁并派发
  for (const cand of candidates) {
    if (dispatched.length >= maxPerTurn) break;
    if (sentSet.has(cand.triggerId)) continue;

    const actor = actorMap.get(cand.actorName) || { actorName: cand.actorName };

    // 乱红 0 阶段防剧透硬闸
    if (isLuanhongIdentity(actor) && !visibility.canMentionName) {
      blocked.push({ triggerId: cand.triggerId, actorName: '[sealed]', reason: 'LUANHONG_SEALED' });
      continue;
    }

    // 身份未明硬闸
    if (actor.identityKnown === false) {
      blocked.push({ triggerId: cand.triggerId, actorName: '未知身份', reason: 'IDENTITY_UNKNOWN' });
      continue;
    }

    // 人物离场 / 不可达硬闸
    const presence = String(actor.presence || 'away').trim().toLowerCase();
    const isHardDeparted = UNREACHABLE_STATUSES.has(presence) && actor.reachable !== true;
    if (isHardDeparted || actor.reachable === false) {
      blocked.push({ triggerId: cand.triggerId, actorName: cand.actorName, reason: 'ACTOR_UNREACHABLE_OR_DEPARTED' });
      continue;
    }

    let finalText = '';
    let mode = 'local_zero_token';
    let deliveryStatus = 'delivered';
    let failureReason = null;

    if (assistantEnabled && typeof assistantClient === 'function') {
      const minReq = buildMinimalAssistantRequest({
        actorName: cand.actorName,
        triggerKind: cand.triggerKind,
        triggerSummary: cand.triggerSummary,
        deviceTitle,
        visibility,
      });
      recordedRequests.push(minReq);
      modelCalls += 1;
      try {
        const rawResp = await assistantClient(minReq);
        const textOut = typeof rawResp === 'string' ? rawResp : String(rawResp?.text || '');
        const cleanedReply = scrubLuanhongLeak(stripReasoningTags(textOut).trim(), visibility).slice(0, 160);
        if (cleanedReply) {
          finalText = cleanedReply;
          mode = 'assistant';
        } else if (fallbackToLocalOnError) {
          finalText = buildLocalZeroTokenText({
            actorName: cand.actorName,
            triggerKind: cand.triggerKind,
            triggerSummary: cand.triggerSummary,
            deviceType,
            visibility,
          });
          mode = 'local_fallback_empty';
        } else {
          deliveryStatus = 'failed';
          failureReason = 'ASSISTANT_EMPTY_REPLY';
        }
      } catch (err) {
        if (fallbackToLocalOnError) {
          finalText = buildLocalZeroTokenText({
            actorName: cand.actorName,
            triggerKind: cand.triggerKind,
            triggerSummary: cand.triggerSummary,
            deviceType,
            visibility,
          });
          mode = 'local_fallback_error';
          failureReason = err?.message || 'ASSISTANT_ERROR';
        } else {
          deliveryStatus = 'failed';
          failureReason = err?.message || 'ASSISTANT_ERROR';
        }
      }
    } else {
      finalText = buildLocalZeroTokenText({
        actorName: cand.actorName,
        triggerKind: cand.triggerKind,
        triggerSummary: cand.triggerSummary,
        deviceType,
        visibility,
      });
    }

    sentSet.add(cand.triggerId);
    const safeSender = scrubLuanhongLeak(cand.actorName, visibility);
    const record = {
      id: `pro_${currentFloor}_${cand.triggerId}`,
      triggerId: cand.triggerId,
      triggerKind: cand.triggerKind,
      floorId: currentFloor,
      platformId: deviceType === 'ledger' ? 'letter' : deviceType === 'terminal' ? 'radio' : 'wechat',
      kind: 'direct',
      tag: '主动来信',
      threadId: `direct:wechat:${safeSender}`,
      threadTitle: safeSender,
      sender: safeSender,
      isSelf: false,
      text: finalText,
      source: 'proactive',
      mode,
      deliveryStatus,
      failureReason,
      actorPresence: presence,
      isOnScene: presence === 'present',
      storedWhilePhoneClosed: !phoneOpen,
    };

    if (bucketStore && typeof bucketStore.appendInstantMessage === 'function' && record.text) {
      bucketStore.appendInstantMessage(scopeKey, record);
    }

    dispatched.push(record);
  }

  return {
    ok: true,
    dispatched,
    blocked,
    modelCalls,
    recordedRequests,
    // 手机关闭时绝不强行弹起界面，仅后台落库累计未读
    uiWoken: false,
    promptInjections: 0,
  };
}
