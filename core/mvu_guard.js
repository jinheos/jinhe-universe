/**
 * 金河宇宙 OS · v3.0.1 MVU 变量护航器与安全快照回退核（Phase 1）
 *
 * 严格遵循《金河宇宙通用插件_完整设计方案.md》第 11.5 节：
 * 1. 五态楼层变量区分：UPDATED / PENDING_MVU / NO_CHANGE / FALLBACK_PREV / WARN；
 * 2. 五大实机防误报护栏：额外模型异步宽限、连续 Swipe 三重防回流、纯对白零变化不误报、
 *    秒切聊区分内存/落盘、多标签页并发写锁；
 * 3. 快照回退七条存档安全硬护栏：仅恢复授权范围、恢复前差异预览、写入前自动留撤销快照、
 *    五重校验（chatKey + branchKey + floorIndex + swipeId + contentHash）、
 *    检测到并发变动立即取消、无法确认安全退回只读诊断、四张未改造旧卡只读拦截。
 */

import { FLOOR_VAR_STATES, isLegacyReadonlyCard } from './v3_contracts.js';
import { inspectLatestFloorStat } from './interceptor.js';

const UPDATE_TAG_PATTERNS = [
  /<UpdateVariable\b/i,
  /\[mvu_update\]/i,
  /\b_\.(?:set|add|assign|remove)\s*\(/,
  /<jsonpatch\b/i,
];

const LOCK_STORAGE_PREFIX = 'jinhe_mvu_guard_write_lock::';

export function hashContentFingerprint(text = '') {
  const s = String(text || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fp_${(h >>> 0).toString(16).padStart(8, '0')}_${s.length}`;
}

export function hasUpdateTagInMessage(text = '') {
  const s = String(text || '');
  if (!s) return false;
  return UPDATE_TAG_PATTERNS.some((re) => re.test(s));
}

export function hasUnclosedUpdateTag(text = '') {
  const s = String(text || '');
  const openCount = (s.match(/<UpdateVariable\b/gi) || []).length;
  const closeCount = (s.match(/<\/UpdateVariable>/gi) || []).length;
  return openCount > closeCount;
}

const PURCHASE_INTENT_RE = /(?:买下|购入|收购|买断|成交|过户|签下买卖合同|付清尾款)/;
const PURCHASE_AMOUNT_RE = /(?:\d+(?:\.\d+)?\s*(?:万|元|文|两|块|信用点))/;

export function detectUnreconciledPurchaseIntent(text = '', { hasReceipt = false } = {}) {
  if (hasReceipt) return { needsReconcile: false, autoDispatchAllowed: false, reason: 'RECEIPT_CONFIRMED', message: '' };
  const s = String(text || '');
  if (PURCHASE_INTENT_RE.test(s) && PURCHASE_AMOUNT_RE.test(s)) {
    return {
      needsReconcile: true,
      autoDispatchAllowed: false,
      reason: 'PURCHASE_INTENT_NO_RECEIPT',
      message: '正文出现产权/购买变更意图，但尚未收到确认回执；请人工核对，插件绝不自动补发购买。',
    };
  }
  return { needsReconcile: false, autoDispatchAllowed: false, reason: 'NONE', message: '' };
}

/**
 * 轻量字段级差异比对（0 Token，受深度与条目上限保护）
 */
export function diffStatObjects(prevStat, currStat, { maxDiffs = 32, maxDepth = 4 } = {}) {
  const diffs = [];
  const walk = (a, b, prefix, depth) => {
    if (diffs.length >= maxDiffs) return;
    if (a === b) return;
    const isObjA = a && typeof a === 'object' && !Array.isArray(a);
    const isObjB = b && typeof b === 'object' && !Array.isArray(b);
    if (isObjA && isObjB && depth < maxDepth) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of keys) {
        if (k === '$meta') continue;
        walk(a[k], b[k], prefix ? `${prefix}.${k}` : k, depth + 1);
        if (diffs.length >= maxDiffs) break;
      }
      return;
    }
    const strA = a === undefined ? undefined : JSON.stringify(a);
    const strB = b === undefined ? undefined : JSON.stringify(b);
    if (strA === strB) return;
    diffs.push({
      path: prefix || '(root)',
      before: a === undefined ? null : a,
      after: b === undefined ? null : b,
    });
  };
  walk(prevStat || {}, currStat || {}, '', 0);
  return diffs;
}

/**
 * 连续 Swipe 与切聊防旧事件回流核验
 */
export function verifyEventFreshness({
  targetFloor,
  targetSwipeId = 0,
  targetEpoch = 0,
  liveFloor,
  liveSwipeId = 0,
  liveEpoch = 0,
} = {}) {
  if (targetEpoch !== liveEpoch) {
    return { fresh: false, reason: 'SESSION_EPOCH_MISMATCH' };
  }
  if (targetFloor !== liveFloor) {
    return { fresh: false, reason: 'FLOOR_INDEX_MISMATCH' };
  }
  if ((targetSwipeId ?? 0) !== (liveSwipeId ?? 0)) {
    return { fresh: false, reason: 'SWIPE_ID_MISMATCH' };
  }
  return { fresh: true, reason: 'OK' };
}

/**
 * 五态楼层变量诊断（含 5 大实机防误报护栏）
 */
export function diagnoseFloorVariableState({
  cardId = null,
  messages = [],
  mvuRuntime = null,
  isPendingMvu = false,
  pendingSinceMs = 0,
  nowMs = Date.now(),
  graceWindowMs = 20000,
  switchedTooFast = false,
  explicitError = null,
} = {}) {
  const floorInfo = inspectLatestFloorStat(messages);
  const latestText = String(floorInfo.latestMessage?.mes || '');
  const hasUpdateTag = hasUpdateTagInMessage(latestText);
  const unclosedTag = hasUnclosedUpdateTag(latestText);

  const isDuringExtra = Boolean(
    typeof mvuRuntime?.isDuringExtraAnalysis === 'function' && mvuRuntime.isDuringExtraAnalysis(),
  );
  const inGraceWindow = Boolean(
    isPendingMvu && pendingSinceMs > 0 && nowMs - pendingSinceMs < graceWindowMs,
  );

  const base = {
    cardId: cardId || null,
    readonlyCard: isLegacyReadonlyCard(cardId),
    latestFloorIndex: floorInfo.latestFloorIndex,
    latestSwipeId: floorInfo.latestSwipeId,
    effectiveFloorIndex: floorInfo.effectiveFloorIndex,
    latestHasStat: floorInfo.latestHasStat,
    isFallbackToPreviousFloor: floorInfo.isFallbackToPreviousFloor,
    hasUpdateTag,
    unclosedTag,
    isDuringExtraAnalysis: isDuringExtra,
    diffs: [],
    errorCategory: 'NONE',
    summary: '',
  };

  if (floorInfo.latestFloorIndex < 0) {
    return {
      ...base,
      state: FLOOR_VAR_STATES.NO_CHANGE,
      summary: '当前尚无有效对话楼层。',
    };
  }

  // 1. 明确报错（如 Zod 校验拦截 / 脚本异常）或标签未闭合
  if (explicitError) {
    return {
      ...base,
      state: FLOOR_VAR_STATES.WARN,
      errorCategory: String(explicitError.category || 'MVU_RUNTIME_ERROR'),
      summary: String(explicitError.message || '检测到本轮变量更新异常，请查看诊断并考虑安全回退。'),
    };
  }
  if (unclosedTag) {
    return {
      ...base,
      state: FLOOR_VAR_STATES.WARN,
      errorCategory: 'UNCLOSED_UPDATE_TAG',
      summary: '检测到本楼变量更新标签未闭合，变量可能未成功写入。',
    };
  }

  // 2. 护栏 1：额外模型异步更新 / 宽限窗口内绝不抢跑报红
  if (isDuringExtra || inGraceWindow) {
    return {
      ...base,
      state: FLOOR_VAR_STATES.PENDING_MVU,
      errorCategory: 'NONE',
      summary: isDuringExtra
        ? 'MVU 额外模型正在异步结算中，请稍候…'
        : '本轮变量正在结算落盘中，请稍候…',
    };
  }

  // 3. 护栏 4：出字后秒切聊温和提示，不误判为 Zod 损坏
  if (switchedTooFast && !floorInfo.latestHasStat) {
    return {
      ...base,
      state: FLOOR_VAR_STATES.FALLBACK_PREV,
      errorCategory: 'SWITCHED_BEFORE_PERSIST',
      summary: '上次切聊较快，最新楼层可能尚未完整落盘，当前暂沿用上一楼数据展示。',
    };
  }

  // 4. 当前楼层无变量，向前沿用了上一楼数据
  if (!floorInfo.latestHasStat && floorInfo.isFallbackToPreviousFloor) {
    if (hasUpdateTag) {
      return {
        ...base,
        state: FLOOR_VAR_STATES.WARN,
        errorCategory: 'TAG_PRESENT_BUT_NOT_PERSISTED',
        summary: '本楼正文包含变量更新标签，但当前楼层未写入变量（暂沿用上一楼数据）。',
      };
    }
    return {
      ...base,
      state: FLOOR_VAR_STATES.FALLBACK_PREV,
      errorCategory: 'NONE',
      summary: '当前楼层未包含新变量（纯对白或过渡楼层），界面暂时沿用上一楼数据。',
    };
  }

  // 5. 当前楼层有变量：对比与上一有效楼层的变化
  if (floorInfo.latestHasStat) {
    const diffs = floorInfo.previousStat
      ? diffStatObjects(floorInfo.previousStat, floorInfo.latestStat)
      : [];
    if (diffs.length > 0 || floorInfo.previousFloorIndex < 0) {
      return {
        ...base,
        state: FLOOR_VAR_STATES.UPDATED,
        diffs,
        summary:
          diffs.length > 0
            ? `当前楼层变量已落盘，共 ${diffs.length} 处变化。`
            : '初始楼层变量已就绪。',
      };
    }
    // 护栏 3：纯对白楼层零变化默认静默；仅有更新标签却零变化才报 WARN
    if (hasUpdateTag) {
      return {
        ...base,
        state: FLOOR_VAR_STATES.WARN,
        diffs: [],
        errorCategory: 'TAG_PRESENT_ZERO_DIFF',
        summary: '本楼输出了变量更新标签，但落盘后与上一楼无任何变化，可能被校验拦截或指令写法有误。',
      };
    }
    return {
      ...base,
      state: FLOOR_VAR_STATES.NO_CHANGE,
      diffs: [],
      summary: '本轮无变量更新标签，状态保持不变。',
    };
  }

  return {
    ...base,
    state: FLOOR_VAR_STATES.NO_CHANGE,
    summary: '当前会话尚未检测到 MVU 变量数据。',
  };
}

const UNSAFE_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function splitSafePath(pathStr) {
  const parts = String(pathStr || '').split('.').filter(Boolean);
  if (parts.some((p) => UNSAFE_PATH_KEYS.has(p))) return null;
  return parts;
}

function getByPath(obj, pathStr) {
  const parts = splitSafePath(pathStr);
  if (!parts) return undefined;
  let cur = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, p)) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setByPath(obj, pathStr, value) {
  const parts = splitSafePath(pathStr);
  if (!parts || parts.length === 0) return;
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const p = parts[i];
    if (!Object.prototype.hasOwnProperty.call(cur, p) || !cur[p] || typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function deleteByPath(obj, pathStr) {
  const parts = splitSafePath(pathStr);
  if (!parts || parts.length === 0) return;
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const p = parts[i];
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, p)) return;
    cur = cur[p];
  }
  if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, parts[parts.length - 1])) {
    delete cur[parts[parts.length - 1]];
  }
}

function cloneJson(obj) {
  return obj === undefined || obj === null ? obj : JSON.parse(JSON.stringify(obj));
}

/**
 * 快照回退 7 条存档安全硬护栏引擎
 */
export function createSnapshotGuard({ storageObj = null, now = () => Date.now() } = {}) {
  const undoStack = new Map(); // scopeKey -> { snapshot, authorizedPaths, fingerprint, savedAt }

  function scopeKeyOf(chatKey, branchKey) {
    return `${String(chatKey || '')}::${String(branchKey || 'b.main')}`;
  }

  function readMultiTabStamp(chatKey) {
    if (!storageObj || typeof storageObj.getItem !== 'function' || !chatKey) return 0;
    try {
      return Number(storageObj.getItem(`${LOCK_STORAGE_PREFIX}${chatKey}`)) || 0;
    } catch {
      return 0;
    }
  }

  function writeMultiTabStamp(chatKey, ts) {
    if (!storageObj || typeof storageObj.setItem !== 'function' || !chatKey) return;
    try {
      storageObj.setItem(`${LOCK_STORAGE_PREFIX}${chatKey}`, String(ts));
    } catch {
      // 忽略只读存储异常
    }
  }

  /**
   * 护栏 1 & 2：仅针对授权路径生成前后差异预览，绝不写盘（含旧值、新值、来源、影响和可回退范围）
   */
  function previewRollback({ currentStat, targetSnapshotStat, authorizedPaths = [], sourceLabel = '上一次稳定楼层快照' } = {}) {
    if (!currentStat || typeof currentStat !== 'object' || !targetSnapshotStat || typeof targetSnapshotStat !== 'object') {
      return { ok: false, error: { code: 'INVALID_STAT', message: '缺少有效的当前状态或目标快照。' } };
    }
    const paths = Array.isArray(authorizedPaths)
      ? authorizedPaths.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
    if (paths.length === 0) {
      return {
        ok: false,
        error: { code: 'NO_AUTHORIZED_PATHS', message: '未声明允许恢复的数据路径范围，已退回只读诊断。' },
      };
    }

    const plannedChanges = [];
    for (const path of paths) {
      const before = getByPath(currentStat, path);
      const after = getByPath(targetSnapshotStat, path);
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        plannedChanges.push({
          path,
          before: cloneJson(before ?? null),
          after: cloneJson(after ?? null),
        });
      }
    }

    return {
      ok: true,
      data: {
        authorizedPaths: paths,
        rollbackScope: [...paths],
        source: String(sourceLabel || '上一次稳定楼层快照'),
        impactSummary: plannedChanges.length > 0
          ? `将恢复 ${plannedChanges.length} 项授权字段，写入前自动保留撤销快照`
          : '授权范围内字段无差异，无需写入',
        changes: plannedChanges,
        changeCount: plannedChanges.length,
        previewOnly: true,
      },
    };
  }

  /**
   * 护栏 1~7 全量执行：安全回退写入
   */
  function executeSafeRollback({
    cardId,
    expectedTarget, // { chatKey, branchKey, floorIndex, swipeId, contentHash, lastSeenTabStamp }
    liveTarget,     // { chatKey, branchKey, floorIndex, swipeId, contentHash, currentStat }
    targetSnapshotStat,
    authorizedPaths = [],
    applyStat,      // (nextStat) => void
    isPendingMvu = false,
    mvuRuntime = null,
  } = {}) {
    // 护栏 0：MVU 异步额外模型/副解析结算期间严禁抢写
    const duringExtra = Boolean(
      isPendingMvu ||
        (typeof mvuRuntime?.isDuringExtraAnalysis === 'function' && mvuRuntime.isDuringExtraAnalysis()),
    );
    if (duringExtra) {
      return {
        ok: false,
        readonlyFallback: true,
        error: { code: 'PENDING_MVU_WRITE_BLOCKED', message: 'MVU 正在异步解析结算中，禁止抢写覆盖，请等待结算完成。' },
      };
    }

    // 护栏 7：四张未改造现役旧卡严禁越权写回
    if (isLegacyReadonlyCard(cardId)) {
      return {
        ok: false,
        readonlyFallback: true,
        error: { code: 'LEGACY_CARD_READONLY', message: '现役旧卡保持只读共存，插件不越权写回旧卡变量。' },
      };
    }

    // 护栏 6：缺少关键写回函数或校验上下文时，退回只读诊断，绝不硬写
    if (!expectedTarget || !liveTarget || typeof applyStat !== 'function') {
      return {
        ok: false,
        readonlyFallback: true,
        error: { code: 'UNSAFE_WRITE_CONTEXT', message: '写回上下文不完整，已退回只读诊断模式。' },
      };
    }

    // 护栏 4 & 5：五重校验（chatKey + branchKey + floorIndex + swipeId + contentHash）
    const checks = [
      ['chatKey', expectedTarget.chatKey, liveTarget.chatKey],
      ['branchKey', expectedTarget.branchKey, liveTarget.branchKey],
      ['floorIndex', expectedTarget.floorIndex, liveTarget.floorIndex],
      ['swipeId', expectedTarget.swipeId ?? 0, liveTarget.swipeId ?? 0],
      ['contentHash', expectedTarget.contentHash, liveTarget.contentHash],
    ];
    for (const [field, exp, got] of checks) {
      if (exp === undefined || exp === null || exp !== got) {
        return {
          ok: false,
          readonlyFallback: true,
          error: {
            code: 'FIVE_POINT_CHECK_FAILED',
            message: `写回前五重校验未通过（${field} 已变化），已自动取消旧操作以防误覆盖。`,
          },
        };
      }
    }

    // 多标签页并发写锁检测
    const externalStamp = readMultiTabStamp(liveTarget.chatKey);
    if (expectedTarget.lastSeenTabStamp !== undefined && externalStamp > expectedTarget.lastSeenTabStamp) {
      return {
        ok: false,
        readonlyFallback: true,
        error: {
          code: 'MULTI_TAB_CONFLICT',
          message: '检测到其他标签页刚刚修改了本聊天，已中止写回，请刷新页面后再试。',
        },
      };
    }

    // 护栏 1 & 2：仅允许恢复明确授权的路径范围
    const preview = previewRollback({
      currentStat: liveTarget.currentStat,
      targetSnapshotStat,
      authorizedPaths,
    });
    if (!preview.ok) {
      return { ok: false, readonlyFallback: true, error: preview.error };
    }

    // 护栏 3：写入前自动保留撤销快照
    const sk = scopeKeyOf(liveTarget.chatKey, liveTarget.branchKey);
    const undoStat = cloneJson(liveTarget.currentStat);
    const nextStat = cloneJson(liveTarget.currentStat);
    for (const p of preview.data.authorizedPaths) {
      const val = getByPath(targetSnapshotStat, p);
      if (val !== undefined) {
        setByPath(nextStat, p, val);
      } else {
        deleteByPath(nextStat, p);
      }
    }

    applyStat(nextStat);
    const ts = now();
    writeMultiTabStamp(liveTarget.chatKey, ts);
    undoStack.set(sk, {
      snapshot: undoStat,
      authorizedPaths: [...preview.data.authorizedPaths],
      fingerprint: {
        chatKey: liveTarget.chatKey,
        branchKey: liveTarget.branchKey,
        floorIndex: liveTarget.floorIndex,
        swipeId: liveTarget.swipeId ?? 0,
        contentHash: liveTarget.contentHash,
      },
      savedAt: ts,
    });

    return {
      ok: true,
      data: {
        appliedChanges: preview.data.changes,
        changeCount: preview.data.changeCount,
        canUndo: true,
        writtenAt: ts,
      },
    };
  }

  function undoLastRollback({ cardId, liveTarget, applyStat, isPendingMvu = false } = {}) {
    if (isLegacyReadonlyCard(cardId)) {
      return {
        ok: false,
        error: { code: 'LEGACY_CARD_READONLY', message: '现役旧卡保持只读共存，不支持写回撤销。' },
      };
    }
    const sk = scopeKeyOf(liveTarget?.chatKey, liveTarget?.branchKey);
    const record = undoStack.get(sk);
    if (!record) {
      return { ok: false, error: { code: 'NO_UNDO_SNAPSHOT', message: '当前没有可撤销的回退记录。' } };
    }
    const res = executeSafeRollback({
      cardId,
      expectedTarget: { ...record.fingerprint, lastSeenTabStamp: record.savedAt },
      liveTarget,
      targetSnapshotStat: record.snapshot,
      authorizedPaths: record.authorizedPaths,
      applyStat,
      isPendingMvu,
    });
    if (res.ok) undoStack.delete(sk);
    return res;
  }

  return {
    previewRollback,
    executeSafeRollback,
    undoLastRollback,
    hasUndoSnapshot: (chatKey, branchKey) => undoStack.has(scopeKeyOf(chatKey, branchKey)),
  };
}
