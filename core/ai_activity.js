/**
 * 金河宇宙 OS · 零轮询后台 AI 任务活动注册表（纯内存、事件驱动）
 *
 * 设计目标：
 * - 空闲时零定时器、零轮询、零 DOM 写入；
 * - 任何副手请求（问心、闺房私记、密档细察、副手听风、生图）开始时登记一条，结束立即清除；
 * - 支持真实 AbortController 终止（cancel），且按当前 chatKey 过滤，切聊绝不串台。
 */

const MAX_ACTIVITIES = 24;
const entries = new Map();
const listeners = new Set();
let seq = 0;
let chatKeyReader = null;

export const AI_PHASE_TEXT = Object.freeze({
  preparing: '准备语料',
  requesting: '推演中',
  retrying: '重试中',
  parsing: '整理卷宗',
  writing: '归档中',
  terminating: '正在终止',
});

export function setAiActivityChatKeyReader(reader) {
  chatKeyReader = typeof reader === 'function' ? reader : null;
}

export function readAiActivityChatKey() {
  if (!chatKeyReader) return '';
  try {
    return String(chatKeyReader() || '');
  } catch {
    return '';
  }
}

function snapshot() {
  return Array.from(entries.values()).map((e) => ({ ...e }));
}

function emit() {
  if (listeners.size === 0) return;
  const list = snapshot();
  for (const fn of listeners) {
    try {
      fn(list);
    } catch {
      // 单个订阅异常不阻断其余订阅者
    }
  }
}

function evictOldest() {
  let oldest = null;
  for (const item of entries.values()) {
    if (!oldest || item.startedAt < oldest.startedAt) oldest = item;
  }
  if (oldest) entries.delete(oldest.id);
}

export function beginAiActivity({
  label = '文房副手',
  phase = 'requesting',
  chatKey = '',
  cancelable = true,
  cancel = null,
} = {}) {
  if (entries.size >= MAX_ACTIVITIES) evictOldest();
  const id = `jh-ai-${Date.now()}-${++seq}`;
  const entry = {
    id,
    label: String(label || '文房副手'),
    phase: String(phase || 'requesting'),
    chatKey: String(chatKey || readAiActivityChatKey() || ''),
    cancelable: Boolean(cancelable && typeof cancel === 'function'),
    cancel: typeof cancel === 'function' ? cancel : null,
    startedAt: Date.now(),
  };
  entries.set(id, entry);
  emit();

  let ended = false;
  return {
    id,
    update(patch = {}) {
      if (ended) return;
      const cur = entries.get(id);
      if (!cur) return;
      if (patch.label !== undefined) cur.label = String(patch.label);
      if (patch.phase !== undefined) cur.phase = String(patch.phase);
      emit();
    },
    end() {
      if (ended) return;
      ended = true;
      if (entries.delete(id)) emit();
    },
  };
}

export function listAiActivities() {
  return snapshot();
}

export function listCurrentChatAiActivities() {
  const curKey = readAiActivityChatKey();
  return snapshot().filter((e) => !curKey || !e.chatKey || e.chatKey === curKey);
}

export function subscribeAiActivities(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function cancelAiActivity(id) {
  const cur = entries.get(id);
  if (!cur) return false;
  if (cur.phase === 'terminating') return true;
  cur.phase = 'terminating';
  emit();
  try {
    cur.cancel?.();
  } catch {
    // 等待 finally 自动 end()
  }
  return true;
}

export function cancelAllAiActivities(filter = null) {
  let count = 0;
  for (const [id, item] of entries.entries()) {
    if (typeof filter === 'function' && !filter({ ...item })) continue;
    if (cancelAiActivity(id)) count += 1;
  }
  return count;
}

export function formatAiPhaseText(phase) {
  return AI_PHASE_TEXT[phase] || '处理中';
}

export function resetAiActivitiesForTest() {
  entries.clear();
  listeners.clear();
}
