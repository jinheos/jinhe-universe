import { sha256Hex, utf8ToBytes } from '../../core/protocol_v1.js';
import { captureChatScope } from '../../core/chat_scope.js';

// Store only opaque ids and billing state. Never cache generated text, endpoints, secret keys or image bytes.
const fallback = new WeakMap();

function toOpaqueRecord(job) {
  return {
    jobId: job.jobId,
    status: job.status,
    createdAt: job.createdAt,
    endedAt: job.endedAt || null,
    estimatedCost: job.estimatedCost,
    requestFingerprint: job.requestFingerprint,
  };
}

const STALE_RUNNING_MS = 10 * 60 * 1000; // 10 分钟租约：标签页崩溃/断电后防止 running 永久死锁
const UNKNOWN_RETAIN_MS = 24 * 60 * 60 * 1000; // 24 小时保留：防刷新重复付费，但不永久堆积
const MAX_RETAINED_JOBS = 500;

function retainRelevant(list, now) {
  if (!Array.isArray(list)) return [];
  const cutoff = now - 86400000;
  const runningCutoff = now - STALE_RUNNING_MS;
  const unknownCutoff = now - UNKNOWN_RETAIN_MS;
  const filtered = list.filter((r) => {
    if (!r || typeof r !== 'object' || !r.jobId || !r.requestFingerprint) return false;
    const createdAt = Number(r.createdAt) || 0;
    const endedAt = Number(r.endedAt || createdAt) || 0;
    if (r.status === 'running') return createdAt > runningCutoff;
    if (r.status === 'unknown') return endedAt > unknownCutoff;
    if (r.status === 'succeeded') return createdAt > cutoff;
    return false;
  });
  return filtered.length > MAX_RETAINED_JOBS ? filtered.slice(-MAX_RETAINED_JOBS) : filtered;
}

function findBlockingRecord(list, fp, excludeJobId) {
  return (
    list.find(
      (r) =>
        r.requestFingerprint === fp &&
        r.jobId !== excludeJobId &&
        (r.status === 'running' || r.status === 'succeeded' || r.status === 'unknown'),
    ) || null
  );
}

export function jobHistory(store, { storage = null, nowFn = () => Date.now() } = {}) {
  const getKey = () => 'jinhe.jobs.v1.' + (store?.userSpace || 'default');
  const getBackingStorage = () => storage || (typeof window !== 'undefined' ? window.localStorage : null);

  function readSync() {
    const ls = getBackingStorage();
    if (!ls) return fallback.get(store) || [];
    try {
      const raw = ls.getItem(getKey());
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data;
    } catch {
      return fallback.get(store) || [];
    }
  }

  function writeSync(list) {
    if (store && typeof store === 'object') fallback.set(store, list);
    const ls = getBackingStorage();
    if (!ls) return;
    try {
      ls.setItem(getKey(), JSON.stringify(list));
    } catch {
      // 隐私模式或配额满时已同步保留在内存 fallback，不阻断调度
    }
  }

  return {
    loadJobs() {
      try {
        return retainRelevant(readSync(), nowFn());
      } catch {
        return [];
      }
    },

    /**
     * 跨实例/双标签页原子占位：仅允许首个实例抢占同一 requestFingerprint，
     * 防止两个已提前打开的标签页并发向供应商发两次付费请求。
     */
    async claimJob(job) {
      const now = nowFn();
      const record = toOpaqueRecord({ ...job, status: 'running' });
      const ls = getBackingStorage();

      // 1) 同源 localStorage 同步抢占检查（兼容双标签/独立 store 共享 localStorage 场景）
      if (ls) {
        const current = retainRelevant(readSync(), now);
        const conflict = findBlockingRecord(current, record.requestFingerprint, record.jobId);
        if (conflict) return { claimed: false, existing: conflict };
      }

      // 2) 底层存储单事务原子 compareAndPut 占位（兼容真实浏览器跨标签 IndexedDB 及共享驱动并发）
      if (typeof store?.driver?.compareAndPut === 'function') {
        const decision = await store.driver.compareAndPut('settings', getKey(), (existingList) => {
          const retained = retainRelevant(existingList, now);
          const conflict = findBlockingRecord(retained, record.requestFingerprint, record.jobId);
          if (conflict) return { allow: false, existing: conflict };
          const next = retained.filter((r) => r.jobId !== record.jobId);
          next.push(record);
          return { allow: true, value: next };
        });
        if (!decision?.allow) {
          return { claimed: false, existing: decision?.existing || null };
        }
        writeSync(decision.value);
        return { claimed: true };
      }

      // 3) 纯 storage / 内存兜底
      const current = retainRelevant(readSync(), now);
      const conflict = findBlockingRecord(current, record.requestFingerprint, record.jobId);
      if (conflict) return { claimed: false, existing: conflict };
      const next = current.filter((r) => r.jobId !== record.jobId);
      next.push(record);
      writeSync(next);
      return { claimed: true };
    },

    saveJob(job) {
      const now = nowFn();
      const record = toOpaqueRecord(job);
      const applyUpdate = (list) => {
        const retained = retainRelevant(list, now).filter((r) => r.jobId !== record.jobId);
        if (['succeeded', 'unknown', 'running'].includes(record.status)) {
          retained.push(record);
        }
        return retained;
      };

      const updated = applyUpdate(readSync());
      writeSync(updated);

      if (typeof store?.driver?.compareAndPut === 'function') {
        // 同步/异步回写底层存储，确保跨标签页即时可见最新状态（失败或取消自动释放占位）
        Promise.resolve(
          store.driver.compareAndPut('settings', getKey(), (existingList) => ({
            allow: true,
            value: applyUpdate(existingList),
          })),
        ).catch(() => {});
      }
    },
  };
}

export function scheduledModels(raw, image, scheduler, context) {
  async function submit(taskType, channelKey, content, executor, { priority = 'background' } = {}) {
    const ctx = context() || {};
    const guard = captureChatScope(ctx);
    const sessionScope = JSON.stringify([ctx.cardId, ctx.chatKey, ctx.branchKey || 'b.main']);
    const requestFingerprint = await sha256Hex(utf8ToBytes(JSON.stringify([sessionScope, taskType, channelKey, content])));
    const res = await scheduler.submit({
      taskType,
      channelKey,
      sessionScope,
      requestFingerprint,
      priority,
      executor,
      isCurrent: () => guard.isCurrent(context()),
    });
    if (res.data) return res.data;
    const reason = res.reason || res.job?.reason || 'MODEL_JOB_FAILED';
    return {
      ok: false,
      degraded: true,
      deduplicated: Boolean(res.deduplicated),
      reason,
      code: reason,
      message: res.deduplicated ? '相同任务已有记录或正在执行，未重复发送，请核对上次结果。' : reason,
    };
  }

  const assistants = Object.create(raw);
  for (const [name, count, slot] of [
    ['runCompletion', 2, ''],
    ['embedTexts', 1, 'inkSearch'],
    ['rerankCandidates', 2, 'reranker'],
  ]) {
    if (typeof raw[name] !== 'function') continue;
    assistants[name] = (...args) => {
      const config = args[count];
      const options = args[count + 1] || {};
      const channel = slot || args[0];
      const regenToken = options.regenerateKey || options.requestId || null;
      return submit(
        name,
        channel,
        [...args.slice(0, count), config?.slots?.[channel]?.model, options.maxTokens, options.topN, regenToken],
        ({ signal }) => {
          if (options.signal?.aborted) return { ok: false, reason: 'ABORTED' };
          let combined = signal;
          let cleanupSignalBridge = null;
          if (options.signal) {
            if (typeof globalThis.AbortSignal?.any === 'function') {
              combined = globalThis.AbortSignal.any([signal, options.signal]);
            } else if (typeof AbortController === 'function') {
              const bridgeCtrl = new AbortController();
              const onAbort = () => { try { bridgeCtrl.abort(); } catch {} };
              signal?.addEventListener?.('abort', onAbort, { once: true });
              options.signal?.addEventListener?.('abort', onAbort, { once: true });
              combined = bridgeCtrl.signal;
              cleanupSignalBridge = () => {
                signal?.removeEventListener?.('abort', onAbort);
                options.signal?.removeEventListener?.('abort', onAbort);
              };
            } else {
              combined = options.signal;
            }
          }
          return Promise.resolve(raw[name](...args.slice(0, count + 1), { ...options, signal: combined })).finally(() => {
            cleanupSignalBridge?.();
          });
        },
        { priority: options.priority || 'background' },
      );
    };
  }

  return {
    assistants,
    generate(options = {}) {
      const {
        track,
        channel,
        prompt,
        negativePrompt,
        width,
        height,
        steps,
        scale,
        seed = null,
        regenerateKey = null,
        requestId = null,
        priority = 'manual',
      } = options;
      return submit(
        'image',
        channel || 'image',
        [track, prompt, negativePrompt, width, height, steps, scale, seed, regenerateKey || requestId || null],
        async ({ signal }) => {
          const result = await image({ ...options, signal });
          return result.ok
            ? result
            : {
                ...result,
                reason: /TIMEOUT|NETWORK|ABORT/i.test(result.reason || result.code || '')
                  ? 'NETWORK_ERROR'
                  : result.reason || result.code || 'IMAGE_GEN_FAILED',
              };
        },
        { priority },
      );
    },
  };
}
