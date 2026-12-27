/**
 * 金河太史令 · 可选「文房副手」四槽客户端（OpenAI 兼容协议）
 *
 * 严格对齐：设计稿 1.1 第 10.4.C 节
 * 四槽原创命名：
 *   - inkSearch   : 墨意检索（Embedding，向量按 sha256 + modelId + dims 缓存）
 *   - diaryClerk  : 抄书小吏（起居注 · 小总结，后台异步压缩 8～12 楼）
 *   - chiefEditor : 总纂大笔（县志归并 · 大总结，低频手动触发或满额确认，绝不偷跑）
 *   - reranker    : 精选批阅（可选重排，卷宗破百条后 Top 10 → Top 2）
 *
 * 铁律：
 * 1. 全零配置时自动走 L0 纯本地规则，无需任何 API Key；
 * 2. 生成前检索/重排硬设 1200ms 超时熔断，超时或 429 限流立即静默降级 L0，绝不卡住主对话；
 * 3. API Key 仅存独立本地密钥槽，严禁进入导出备份、石碑码或诊断医生日志。
 */

import { defaultMemoryPromptsConfig, normalizeMemoryPromptsConfig } from './memory_prompts.js';

export const SCRIBE_SLOTS = ['inkSearch', 'diaryClerk', 'chiefEditor', 'reranker'];
export const DEFAULT_RETRIEVAL_TIMEOUT_MS = 2500;
export const RATE_LIMIT_COOLDOWN_MS = 60_000;
export const SECRET_STORAGE_KEY = 'jinhe-os-scribe-secrets-v1';
export const MEMORY_BUDGET_PRESET_IDS = ['compact', 'balanced', 'rich', 'custom'];

export const SCRIBE_PRESETS = {
  siliconflow_free: {
    id: 'siliconflow_free',
    label: '硅基流动（OpenAI 兼容 · 常见免费/低价预设）',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: {
      inkSearch: 'BAAI/bge-m3',
      diaryClerk: 'Qwen/Qwen2.5-7B-Instruct',
      chiefEditor: 'deepseek-ai/DeepSeek-V3',
      reranker: 'BAAI/bge-reranker-v2-m3',
    },
  },
  custom_openai: {
    id: 'custom_openai',
    label: '自定义 OpenAI 兼容接口（中转站 / 本地端点）',
    baseUrl: '',
    models: {
      inkSearch: '',
      diaryClerk: '',
      chiefEditor: '',
      reranker: '',
    },
  },
};

export function defaultScribeConfig() {
  return {
    privacyNoticeAccepted: false,
    stepSize: 10, // 起居注后台异步步长（4～20 楼）
    retrievalTimeoutMs: DEFAULT_RETRIEVAL_TIMEOUT_MS,
    sharePrimaryKey: true,
    memoryBudgetPreset: 'balanced', // compact | balanced | rich
    keepTailFloors: 6, // 软收卷尾部保留楼层（2～16 楼）
    mvuNarrativeFold: true, // MVU/状态栏卡仅折叠旧楼正文叙事，原样保留 variables
    memoryPrompts: defaultMemoryPromptsConfig(),
    slots: {
      inkSearch: { enabled: false, baseUrl: '', model: '', dims: 0 },
      diaryClerk: { enabled: false, baseUrl: '', model: '' },
      chiefEditor: { enabled: false, baseUrl: '', model: '', useHostMainApi: false, autoRun: false },
      reranker: { enabled: false, baseUrl: '', model: '', minEntries: 20 },
    },
  };
}

export function normalizeScribeConfig(raw) {
  const base = defaultScribeConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const srcSlots = src.slots && typeof src.slots === 'object' ? src.slots : {};

  const clampStep = (n) => {
    const num = Number(n);
    if (!Number.isInteger(num)) return base.stepSize;
    return Math.min(20, Math.max(4, num));
  };
  const clampTimeout = (n) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return DEFAULT_RETRIEVAL_TIMEOUT_MS;
    return Math.min(5000, Math.max(200, Math.round(num)));
  };
  const clampKeepTail = (n) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return base.keepTailFloors;
    return Math.min(16, Math.max(2, Math.round(num)));
  };
  const cleanStr = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const preset = MEMORY_BUDGET_PRESET_IDS.includes(src.memoryBudgetPreset)
    ? src.memoryBudgetPreset
    : base.memoryBudgetPreset;

  return {
    privacyNoticeAccepted: Boolean(src.privacyNoticeAccepted),
    stepSize: clampStep(src.stepSize),
    retrievalTimeoutMs: clampTimeout(src.retrievalTimeoutMs),
    sharePrimaryKey: src.sharePrimaryKey !== false,
    memoryBudgetPreset: preset,
    keepTailFloors: clampKeepTail(src.keepTailFloors),
    mvuNarrativeFold: src.mvuNarrativeFold !== false,
    memoryPrompts: normalizeMemoryPromptsConfig(src.memoryPrompts),
    slots: {
      inkSearch: {
        enabled: Boolean(srcSlots.inkSearch?.enabled),
        baseUrl: cleanStr(srcSlots.inkSearch?.baseUrl),
        model: cleanStr(srcSlots.inkSearch?.model, 120),
        dims: Number.isInteger(Number(srcSlots.inkSearch?.dims)) ? Math.max(0, Number(srcSlots.inkSearch.dims)) : 0,
      },
      diaryClerk: {
        enabled: Boolean(srcSlots.diaryClerk?.enabled),
        baseUrl: cleanStr(srcSlots.diaryClerk?.baseUrl),
        model: cleanStr(srcSlots.diaryClerk?.model, 120),
      },
      chiefEditor: {
        enabled: Boolean(srcSlots.chiefEditor?.enabled),
        baseUrl: cleanStr(srcSlots.chiefEditor?.baseUrl),
        model: cleanStr(srcSlots.chiefEditor?.model, 120),
        useHostMainApi: Boolean(srcSlots.chiefEditor?.useHostMainApi),
        // 硬红线：总纂大笔绝不后台偷跑烧余额，强制 false
        autoRun: false,
      },
      reranker: {
        enabled: Boolean(srcSlots.reranker?.enabled),
        baseUrl: cleanStr(srcSlots.reranker?.baseUrl),
        model: cleanStr(srcSlots.reranker?.model, 120),
        minEntries: Math.min(500, Math.max(5, Number(srcSlots.reranker?.minEntries) || 20)),
      },
    },
  };
}

/**
 * 独立密钥仓（与设置/备份/石碑彻底物理隔离）
 */
export class ScribeSecretVault {
  constructor(storageObj = null) {
    this._storage = storageObj || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    this._mem = {};
    this._fallbackMem = false;
  }

  _readAll() {
    if (!this._storage || this._fallbackMem) return { ...this._mem };
    try {
      const raw = this._storage.getItem(SECRET_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return { ...this._mem };
    }
  }

  _writeAll(obj) {
    this._mem = { ...obj };
    if (!this._storage) {
      this._fallbackMem = true;
      return;
    }
    try {
      this._storage.setItem(SECRET_STORAGE_KEY, JSON.stringify(obj));
      this._fallbackMem = false;
    } catch {
      this._fallbackMem = true;
    }
  }

  setKey(slotOrPrimary, apiKey) {
    const keyName = slotOrPrimary === 'primary' || SCRIBE_SLOTS.includes(slotOrPrimary) ? slotOrPrimary : null;
    if (!keyName) return false;
    const all = this._readAll();
    const cleaned = typeof apiKey === 'string' ? apiKey.trim() : '';
    if (!cleaned) delete all[keyName];
    else all[keyName] = cleaned;
    this._writeAll(all);
    return true;
  }

  getKey(slot, sharePrimaryKey = true) {
    const all = this._readAll();
    if (all[slot]) return all[slot];
    if (sharePrimaryKey && all.primary) return all.primary;
    return '';
  }

  getPresenceMap(sharePrimaryKey = true) {
    const all = this._readAll();
    const primary = Boolean(all.primary);
    return {
      primary,
      inkSearch: Boolean(all.inkSearch || (sharePrimaryKey && primary)),
      diaryClerk: Boolean(all.diaryClerk || (sharePrimaryKey && primary)),
      chiefEditor: Boolean(all.chiefEditor || (sharePrimaryKey && primary)),
      reranker: Boolean(all.reranker || (sharePrimaryKey && primary)),
    };
  }

  getOwnPresenceMap() {
    const all = this._readAll();
    return {
      primary: Boolean(all.primary),
      inkSearch: Boolean(all.inkSearch),
      diaryClerk: Boolean(all.diaryClerk),
      chiefEditor: Boolean(all.chiefEditor),
      reranker: Boolean(all.reranker),
    };
  }
}

function normalizeEndpoint(baseUrl, pathSuffix) {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (clean.endsWith(pathSuffix)) return clean;
  return `${clean}${pathSuffix}`;
}

export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = Number(a[i]) || 0;
    const vb = Number(b[i]) || 0;
    dot += va * vb;
    na += va * va;
    nb += vb * vb;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

export function createScribeAssistants({
  vault = new ScribeSecretVault(),
  fetchImpl = null,
  nowFn = () => Date.now(),
} = {}) {
  const cooldownUntil = new Map(); // slot -> timestamp

  function isCoolingDown(slot) {
    const until = cooldownUntil.get(slot) || 0;
    return until > nowFn();
  }

  function tripCooldown(slot, ms = RATE_LIMIT_COOLDOWN_MS) {
    cooldownUntil.set(slot, nowFn() + ms);
  }

  async function timedFetch(slot, url, init, timeoutMs, externalSignal = null) {
    const doFetch = fetchImpl || globalThis.fetch;
    if (typeof doFetch !== 'function') {
      return { ok: false, degraded: true, reason: 'NO_FETCH' };
    }
    const cleanUrl = String(url || '').trim();
    if (!/^(?:https?:\/\/|\/(?!\/))/i.test(cleanUrl)) {
      return { ok: false, degraded: true, reason: 'INVALID_ENDPOINT_PROTOCOL' };
    }
    if (externalSignal?.aborted) {
      return { ok: false, degraded: true, reason: 'ABORTED' };
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let abortedByUser = false;
    const onExternalAbort = () => {
      abortedByUser = true;
      try {
        controller?.abort();
      } catch {
        // ignore
      }
    };
    if (externalSignal && typeof externalSignal.addEventListener === 'function') {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    let timer = null;
    try {
      const fetchPromise = Promise.resolve().then(() =>
        doFetch(url, {
          ...init,
          signal: controller ? controller.signal : undefined,
        }),
      );
      // 防止超时先结算后 fetchPromise 以 AbortError reject 触发 UnhandledPromiseRejection
      fetchPromise.catch(() => {});
      const timeoutPromise = new Promise((resolve) => {
        timer = setTimeout(() => {
          if (controller) {
            try {
              controller.abort();
            } catch {
              // ignore
            }
          }
          resolve({ __timedOut: true });
        }, timeoutMs);
      });
      const resp = await Promise.race([fetchPromise, timeoutPromise]);

      if (abortedByUser) {
        return { ok: false, degraded: true, reason: 'ABORTED' };
      }
      if (resp && resp.__timedOut) {
        return { ok: false, degraded: true, reason: 'TIMEOUT' };
      }
      if (!resp || !resp.ok) {
        const status = resp?.status || 0;
        if (status === 429) {
          tripCooldown(slot);
          return { ok: false, degraded: true, reason: 'RATE_LIMIT', status: 429 };
        }
        return { ok: false, degraded: true, reason: 'HTTP_ERROR', status };
      }
      // resp.json() 同样受超时与外部取消保护，防响应体卡死永久锁死通道槽
      const jsonPromise = Promise.resolve().then(() => resp.json());
      jsonPromise.catch(() => {});
      const json = await Promise.race([jsonPromise, timeoutPromise]);
      if (abortedByUser) {
        return { ok: false, degraded: true, reason: 'ABORTED' };
      }
      if (json && json.__timedOut) {
        return { ok: false, degraded: true, reason: 'TIMEOUT' };
      }
      return { ok: true, degraded: false, data: json };
    } catch (err) {
      if (abortedByUser || externalSignal?.aborted) {
        return { ok: false, degraded: true, reason: 'ABORTED' };
      }
      const isAbort = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('abort');
      return { ok: false, degraded: true, reason: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR' };
    } finally {
      if (timer) clearTimeout(timer);
      if (externalSignal && typeof externalSignal.removeEventListener === 'function') {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  return {
    vault,
    isCoolingDown,
    clearCooldown(slot) {
      if (slot) cooldownUntil.delete(slot);
      else cooldownUntil.clear();
    },

    /**
     * 槽位 1：墨意检索（Embedding），带 1200ms 硬超时熔断
     */
    async embedTexts(texts, rawConfig, { timeoutMs = null } = {}) {
      const cfg = normalizeScribeConfig(rawConfig);
      const slotCfg = cfg.slots.inkSearch;
      if (!slotCfg.enabled || !slotCfg.baseUrl || !slotCfg.model) {
        return { ok: false, degraded: true, reason: 'UNCONFIGURED', vectors: [] };
      }
      if (isCoolingDown('inkSearch')) {
        return { ok: false, degraded: true, reason: 'COOLDOWN', vectors: [] };
      }
      const apiKey = vault.getKey('inkSearch', cfg.sharePrimaryKey);
      const url = normalizeEndpoint(slotCfg.baseUrl, '/embeddings');
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const res = await timedFetch(
        'inkSearch',
        url,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ model: slotCfg.model, input: texts }),
        },
        timeoutMs ?? cfg.retrievalTimeoutMs,
      );
      if (!res.ok) return { ...res, vectors: [] };

      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      const vectors = list
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((item) => (Array.isArray(item.embedding) ? item.embedding : null));
      if (vectors.length !== texts.length || vectors.some((v) => !v || v.length === 0)) {
        return { ok: false, degraded: true, reason: 'BAD_VECTOR_RESPONSE', vectors: [] };
      }
      return {
        ok: true,
        degraded: false,
        modelId: slotCfg.model,
        dims: vectors[0].length,
        vectors,
      };
    },

    /**
     * 槽位 2/3：抄书小吏（起居注）或总纂大笔（县志归并）对话补全
     */
    async runCompletion(slot, messages, rawConfig, { timeoutMs = 15000, maxTokens = 480, temperature = 0.2, signal = null } = {}) {
      if (slot !== 'diaryClerk' && slot !== 'chiefEditor') {
        return { ok: false, degraded: true, reason: 'INVALID_SLOT' };
      }
      const cfg = normalizeScribeConfig(rawConfig);
      const slotCfg = cfg.slots[slot];
      if (!slotCfg.enabled || !slotCfg.baseUrl || !slotCfg.model) {
        return { ok: false, degraded: true, reason: 'UNCONFIGURED' };
      }
      if (isCoolingDown(slot)) {
        return { ok: false, degraded: true, reason: 'COOLDOWN' };
      }
      const apiKey = vault.getKey(slot, cfg.sharePrimaryKey);
      const url = normalizeEndpoint(slotCfg.baseUrl, '/chat/completions');
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const payload = {
        model: slotCfg.model,
        messages,
        temperature,
      };
      if (Number.isFinite(maxTokens) && maxTokens > 0) {
        payload.max_tokens = Math.round(maxTokens);
      }

      const res = await timedFetch(
        slot,
        url,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        },
        timeoutMs,
        signal,
      );
      if (!res.ok) return res;
      const content = res.data?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        return { ok: false, degraded: true, reason: 'EMPTY_RESPONSE' };
      }
      const rawUsage = res.data?.usage && typeof res.data.usage === 'object' ? res.data.usage : null;
      return {
        ok: true,
        degraded: false,
        text: content.trim(),
        modelId: slotCfg.model,
        externalJobId: typeof res.data?.id === 'string' ? res.data.id : null,
        usage: rawUsage ? { ...rawUsage } : 'unknown',
        usageStatus: rawUsage ? 'reported' : 'unknown',
      };
    },

    /**
     * 槽位 4：精选批阅（重排 Top 10 → Top 2），同样受 1200ms 硬超时熔断保护
     */
    async rerankCandidates(query, documents, rawConfig, { topN = 2, timeoutMs = null } = {}) {
      const cfg = normalizeScribeConfig(rawConfig);
      const slotCfg = cfg.slots.reranker;
      if (!slotCfg.enabled || !slotCfg.baseUrl || !slotCfg.model) {
        return { ok: false, degraded: true, reason: 'UNCONFIGURED' };
      }
      if (isCoolingDown('reranker')) {
        return { ok: false, degraded: true, reason: 'COOLDOWN' };
      }
      const apiKey = vault.getKey('reranker', cfg.sharePrimaryKey);
      const url = normalizeEndpoint(slotCfg.baseUrl, '/rerank');
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const res = await timedFetch(
        'reranker',
        url,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: slotCfg.model,
            query,
            documents,
            top_n: topN,
          }),
        },
        timeoutMs ?? cfg.retrievalTimeoutMs,
      );
      if (!res.ok) return res;
      const results = Array.isArray(res.data?.results) ? res.data.results : null;
      if (!results) return { ok: false, degraded: true, reason: 'BAD_RERANK_RESPONSE' };
      return { ok: true, degraded: false, results };
    },

    /**
     * 拉取 OpenAI 兼容端点的可用模型列表（GET /models）
     */
    async fetchModels(baseUrl, apiKey = '', { timeoutMs = 8000 } = {}) {
      const url = normalizeEndpoint(baseUrl, '/models');
      if (!url) return { ok: false, reason: 'MISSING_BASE_URL', models: [] };
      const headers = { Accept: 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const t0 = nowFn();
      const res = await timedFetch('models', url, { method: 'GET', headers }, timeoutMs);
      const latencyMs = Math.max(0, Math.round(nowFn() - t0));
      if (!res.ok) {
        return { ok: false, reason: res.reason || 'HTTP_ERROR', status: res.status || 0, latencyMs, models: [] };
      }
      const list = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.models)
          ? res.data.models
          : [];
      const models = [...new Set(list.map((m) => (typeof m === 'string' ? m : m?.id || m?.name || '')).filter(Boolean))].sort();
      return { ok: true, models, latencyMs };
    },

    /**
     * 轻量连通性测试：验证当前槽位端点、密钥与模型是否可用
     */
    async testSlotConnection(slot, rawConfig, { overrideKey = '', timeoutMs = 8000 } = {}) {
      if (!SCRIBE_SLOTS.includes(slot)) {
        return { ok: false, reason: 'INVALID_SLOT' };
      }
      const cfg = normalizeScribeConfig(rawConfig);
      const slotCfg = cfg.slots[slot];
      if (!slotCfg.baseUrl) return { ok: false, reason: 'MISSING_BASE_URL' };
      if (!slotCfg.model) return { ok: false, reason: 'MISSING_MODEL' };
      const apiKey = (typeof overrideKey === 'string' && overrideKey.trim()) || vault.getKey(slot, cfg.sharePrimaryKey);
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const t0 = nowFn();
      let res;
      if (slot === 'inkSearch') {
        res = await timedFetch(
          slot,
          normalizeEndpoint(slotCfg.baseUrl, '/embeddings'),
          { method: 'POST', headers, body: JSON.stringify({ model: slotCfg.model, input: ['金河连通测试'] }) },
          timeoutMs,
        );
      } else if (slot === 'reranker') {
        res = await timedFetch(
          slot,
          normalizeEndpoint(slotCfg.baseUrl, '/rerank'),
          { method: 'POST', headers, body: JSON.stringify({ model: slotCfg.model, query: '金河', documents: ['金河县连通测试'], top_n: 1 }) },
          timeoutMs,
        );
      } else {
        res = await timedFetch(
          slot,
          normalizeEndpoint(slotCfg.baseUrl, '/chat/completions'),
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: slotCfg.model,
              messages: [{ role: 'user', content: '回复OK' }],
              max_tokens: 8,
              temperature: 0,
            }),
          },
          timeoutMs,
        );
      }
      const latencyMs = Math.max(0, Math.round(nowFn() - t0));
      if (!res.ok) {
        return { ok: false, reason: res.reason || 'HTTP_ERROR', status: res.status || 0, latencyMs };
      }
      return { ok: true, modelId: slotCfg.model, latencyMs };
    },
  };
}

export const MODEL_JOB_STATUSES = Object.freeze([
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled',
  'unknown',
]);

const SECRET_SCRUB_RE = /(sk-[A-Za-z0-9_-]{6,}|AIza[0-9A-Za-z_-]{20,}|pst-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._-]+|api[_-]?key\s*[:=]\s*[^\s,;]+|[?&](?:sig|signature|token|key|api_key|auth)=[^&\s]+)/gi;

export function scrubSecretFromLogText(text) {
  return String(text || '').replace(SECRET_SCRUB_RE, '[REDACTED]');
}

function sanitizeJobLogRecord(job) {
  return {
    jobId: job.jobId,
    taskType: job.taskType,
    channelKey: job.channelKey,
    sessionScope: job.sessionScope,
    sourceVersion: job.sourceVersion,
    profileAlias: scrubSecretFromLogText(job.profileAlias),
    requestFingerprint: job.requestFingerprint,
    externalJobId: job.externalJobId || null,
    priority: job.priority,
    estimatedCost: job.estimatedCost,
    actualUsage: job.actualUsage,
    usageStatus: job.usageStatus,
    possiblyBilled: Boolean(job.possiblyBilled),
    status: job.status,
    reason: scrubSecretFromLogText(job.reason || ''),
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
  };
}

/**
 * v4.0 F2 统一模型任务调度器与预算状态机
 * - 状态机：queued -> running -> succeeded | failed | cancelled | unknown
 * - 幂等防重：同 requestFingerprint 快速双击、刷新或挂起未知态均返回同任务，绝不重复付费
 * - 通道并发限流（默认每通道 1）+ 手动任务优先于后台任务
 * - 预算预占与核销：排队取消立即释放额度；已发出后取消/断网/超时记为 unknown 不盲目重发
 * - 日志严格脱敏：不存正文、原图、密钥、签名链接或请求头；供应商未返回用量明确显示 unknown
 */
export function createModelJobScheduler({
  dailyBudget = 20,
  maxConcurrentPerChannel = 1,
  jobStore = null,
  onActivityStart = null,
  nowFn = () => Date.now(),
} = {}) {
  let activeDailyBudget = Number.isFinite(Number(dailyBudget))
    ? (Number(dailyBudget) <= 0 ? 0 : Math.max(1, Math.round(Number(dailyBudget))))
    : 20;
  const jobsById = new Map();
  const jobIdByFingerprint = new Map();
  const activeCountByChannel = new Map();
  const queueByChannel = new Map();
  const inFlightPromises = new Map();
  const abortControllers = new Map();
  let seq = 0;
  const STALE_RUNNING_MS = 10 * 60 * 1000;
  const UNKNOWN_RETAIN_MS = 24 * 60 * 60 * 1000;
  const SUCCEEDED_RETAIN_MS = 24 * 60 * 60 * 1000;
  function isJobExpired(job, now) {
    if (!job || typeof job !== 'object') return true;
    const createdAt = Number(job.createdAt) || 0;
    const endedAt = Number(job.endedAt || createdAt) || 0;
    if (job.status === 'running') return createdAt <= now - STALE_RUNNING_MS;
    if (job.status === 'unknown') return endedAt <= now - UNKNOWN_RETAIN_MS;
    if (job.status === 'succeeded') return createdAt <= now - SUCCEEDED_RETAIN_MS;
    return true;
  }
  let spentBudget = 0;
  let budgetDay = new Date(nowFn()).toDateString();
  function refreshDay(){
    const today=new Date(nowFn()).toDateString();
    if(today!==budgetDay){spentBudget=0;budgetDay=today;}
  }
  let reservedBudget = 0;

  if (jobStore?.loadJobs) {
    const loaded = jobStore.loadJobs() || [];
    for (const raw of loaded) {
      if (!raw?.jobId || !raw?.requestFingerprint) continue;
      const copy = sanitizeJobLogRecord(raw);
      if(copy.status==='running') {
        copy.status='unknown';
        copy.possiblyBilled=true;
        copy.reason='RESTARTED_DURING_REQUEST';
      }
      if (copy.status==='queued') continue;
      jobsById.set(copy.jobId, copy);
      if (['queued', 'running', 'succeeded', 'unknown'].includes(copy.status)) {
        jobIdByFingerprint.set(copy.requestFingerprint, copy.jobId);
      }
      if ((copy.status === 'succeeded' || copy.status === 'unknown') && new Date(copy.createdAt).toDateString()===new Date(nowFn()).toDateString()) {
        spentBudget += Number(copy.estimatedCost) || 0;
      }
    }
  }

  function persist(job) {
    if (jobStore?.saveJob) {
      try {
        jobStore.saveJob(sanitizeJobLogRecord(job));
      } catch {
        return false;
      }
      return true;
    }
  }

  function getExternalTodaySpent() {
    if (!jobStore?.loadJobs) return 0;
    const today = new Date(nowFn()).toDateString();
    let extra = 0;
    let loaded = [];
    try {
      loaded = jobStore.loadJobs() || [];
    } catch {
      return 0;
    }
    for (const raw of loaded) {
      if (!raw?.jobId || jobsById.has(raw.jobId)) continue;
      if (
        ['succeeded', 'unknown', 'running'].includes(raw.status) &&
        new Date(raw.createdAt).toDateString() === today
      ) {
        extra += Number(raw.estimatedCost) || 0;
      }
    }
    return extra;
  }

  function setDailyBudget(nextLimit) {
    const n = Number(nextLimit);
    if (!Number.isFinite(n)) return activeDailyBudget;
    activeDailyBudget = n <= 0 ? 0 : Math.max(1, Math.round(n));
    return activeDailyBudget;
  }

  function getBudgetState() {
    refreshDay();
    const totalSpent = spentBudget + getExternalTodaySpent();
    const unlimited = activeDailyBudget <= 0;
    return {
      dailyBudget: activeDailyBudget,
      unlimited,
      spentBudget: totalSpent,
      reservedBudget,
      availableBudget: unlimited ? Number.MAX_SAFE_INTEGER : Math.max(0, activeDailyBudget - totalSpent - reservedBudget),
    };
  }

  function settleBudget(job, billed) {
    if (job.budgetSettled) return;
    refreshDay();
    reservedBudget = Math.max(0, reservedBudget - job.estimatedCost);
    if (billed && new Date(job.createdAt).toDateString() === budgetDay) {
      spentBudget += job.estimatedCost;
    }
    job.budgetSettled = true;
  }

  function drainChannel(channelKey) {
    const active = activeCountByChannel.get(channelKey) || 0;
    if (active >= maxConcurrentPerChannel) return;
    const queue = queueByChannel.get(channelKey);
    if (!queue || queue.length === 0) return;

    queue.sort((a, b) => {
      const pa = a.job.priority === 'manual' ? 1 : 0;
      const pb = b.job.priority === 'manual' ? 1 : 0;
      if (pb !== pa) return pb - pa;
      return a.enqueuedSeq - b.enqueuedSeq;
    });

    const nextItem = queue.shift();
    if (!nextItem) return;
    if (nextItem.job.status === 'cancelled') {
      drainChannel(channelKey);
      return;
    }
    executeItem(nextItem);
  }

  async function executeItem(item) {
    const { job, executor, isCurrent, resolve } = item;
    const ch = job.channelKey;
    activeCountByChannel.set(ch, (activeCountByChannel.get(ch) || 0) + 1);

    if (typeof isCurrent === 'function' && !isCurrent()) {
      job.status = 'cancelled';
      job.reason = 'SESSION_CHANGED_BEFORE_DISPATCH';
      job.endedAt = nowFn();
      reservedBudget = Math.max(0, reservedBudget - job.estimatedCost);
      persist(job);
      activeCountByChannel.set(ch, Math.max(0, (activeCountByChannel.get(ch) || 1) - 1));
      inFlightPromises.delete(job.jobId);
      resolve({ ok: false, job: sanitizeJobLogRecord(job), deduplicated: false, discarded: true });
      drainChannel(ch);
      return;
    }

    job.status = 'running';
    job.startedAt = nowFn();
    job.dispatched = true;

    // 跨实例/双标签页原子占位：在真正派发外部请求前确认唯一执行权，绝不双发
    if (typeof jobStore?.claimJob === 'function') {
      let claimRes = null;
      try {
        claimRes = await jobStore.claimJob(sanitizeJobLogRecord(job));
      } catch {
        claimRes = { error: true };
      }
      if (claimRes?.error) {
        job.dispatched = false;
        job.status = 'failed';
        job.reason = 'JOB_HISTORY_UNAVAILABLE';
        settleBudget(job, false);
        activeCountByChannel.set(ch, Math.max(0, (activeCountByChannel.get(ch) || 1) - 1));
        inFlightPromises.delete(job.jobId);
        if (jobIdByFingerprint.get(job.requestFingerprint) === job.jobId) {
          jobIdByFingerprint.delete(job.requestFingerprint);
        }
        resolve({ ok: false, reason: job.reason });
        drainChannel(ch);
        return;
      }
      if (!claimRes?.claimed) {
        const existing = claimRes?.existing ? sanitizeJobLogRecord(claimRes.existing) : null;
        job.dispatched = false;
        job.status = 'cancelled';
        job.reason = existing?.status === 'unknown'
          ? 'EXISTING_UNKNOWN_BILLING_RISK'
          : existing?.status === 'running'
            ? 'CONCURRENT_JOB_IN_PROGRESS'
            : 'DUPLICATE_FINGERPRINT';
        job.endedAt = nowFn();
        settleBudget(job, false);
        activeCountByChannel.set(ch, Math.max(0, (activeCountByChannel.get(ch) || 1) - 1));
        inFlightPromises.delete(job.jobId);
        if (existing) {
          if (!jobsById.has(existing.jobId)) {
            refreshDay();
            const today = new Date(nowFn()).toDateString();
            if (
              ['succeeded', 'unknown', 'running'].includes(existing.status) &&
              new Date(existing.createdAt).toDateString() === today
            ) {
              spentBudget += Number(existing.estimatedCost) || 0;
            }
          }
          jobsById.set(existing.jobId, existing);
          jobIdByFingerprint.set(job.requestFingerprint, existing.jobId);
        } else if (jobIdByFingerprint.get(job.requestFingerprint) === job.jobId) {
          jobIdByFingerprint.delete(job.requestFingerprint);
        }
        resolve({
          ok: existing?.status === 'succeeded',
          job: existing || sanitizeJobLogRecord(job),
          deduplicated: true,
          reason: job.reason,
        });
        drainChannel(ch);
        return;
      }
    } else if (persist(job) === false) {
      job.dispatched = false;
      job.status = 'failed';
      job.reason = 'JOB_HISTORY_UNAVAILABLE';
      settleBudget(job, false);
      activeCountByChannel.set(ch, Math.max(0, (activeCountByChannel.get(ch) || 1) - 1));
      inFlightPromises.delete(job.jobId);
      if (jobIdByFingerprint.get(job.requestFingerprint) === job.jobId) {
        jobIdByFingerprint.delete(job.requestFingerprint);
      }
      resolve({ ok: false, reason: job.reason });
      drainChannel(ch);
      return;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    abortControllers.set(job.jobId, controller);
    const activity = typeof onActivityStart === 'function'
      ? onActivityStart({ label: job.taskType, chatKey: job.sessionScope, cancel: () => cancelJob(job.jobId) })
      : null;

    try {
      const res = await executor({ signal: controller?.signal || null, jobId: job.jobId });
      if (job.status === 'unknown' || job.localAborted || (typeof isCurrent === 'function' && !isCurrent())) {
        job.status = 'unknown';
        job.possiblyBilled = true;
        job.reason = job.localAborted ? 'CANCELLED_AFTER_DISPATCH' : 'LATE_RESPONSE_SESSION_CHANGED';
        job.endedAt = job.endedAt || nowFn();
        settleBudget(job, true);
        persist(job);
        resolve({ ok: false, job: sanitizeJobLogRecord(job), deduplicated: false, discarded: true });
        return;
      }

      if (res && res.ok) {
        job.status = 'succeeded';
        job.externalJobId = res.externalJobId || null;
        if (res.usage && res.usage !== 'unknown' && typeof res.usage === 'object') {
          job.actualUsage = { ...res.usage };
          job.usageStatus = 'reported';
        } else {
          job.actualUsage = 'unknown';
          job.usageStatus = 'unknown';
        }
        job.possiblyBilled = true;
        job.endedAt = nowFn();
        settleBudget(job, true);
        persist(job);
        resolve({ ok: true, job: sanitizeJobLogRecord(job), data: res, deduplicated: false });
      } else {
        const reason = String(res?.reason || res?.code || 'PROVIDER_FAILED');
        const uncertain = ['TIMEOUT', 'NETWORK_ERROR', 'ABORTED'].includes(reason) || /TIMEOUT|NETWORK|ABORT/i.test(reason);
        job.status = uncertain ? 'unknown' : 'failed';
        job.reason = reason;
        job.possiblyBilled = uncertain;
        job.endedAt = nowFn();
        settleBudget(job, uncertain);
        if (!uncertain && jobIdByFingerprint.get(job.requestFingerprint) === job.jobId) {
          jobIdByFingerprint.delete(job.requestFingerprint);
        }
        persist(job);
        resolve({ ok: false, job: sanitizeJobLogRecord(job), data: res || null, deduplicated: false });
      }
    } catch (err) {
      const isNetworkOrAbort = err?.name === 'AbortError' || /network|timeout|abort|fetch/i.test(String(err?.message || ''));
      job.status = isNetworkOrAbort ? 'unknown' : 'failed';
      job.reason = scrubSecretFromLogText(err?.message || 'EXECUTION_ERROR');
      job.possiblyBilled = isNetworkOrAbort;
      job.endedAt = nowFn();
      settleBudget(job, isNetworkOrAbort);
      if (!isNetworkOrAbort && jobIdByFingerprint.get(job.requestFingerprint) === job.jobId) {
        jobIdByFingerprint.delete(job.requestFingerprint);
      }
      persist(job);
      resolve({ ok: false, job: sanitizeJobLogRecord(job), deduplicated: false });
    } finally {
      activity?.end?.();
      abortControllers.delete(job.jobId);
      activeCountByChannel.set(ch, Math.max(0, (activeCountByChannel.get(ch) || 1) - 1));
      inFlightPromises.delete(job.jobId);
      drainChannel(ch);
    }
  }

  function cancelJob(jobId) {
    const job = jobsById.get(jobId);
    if (!job) return { ok: false, reason: 'NOT_FOUND' };
    if (job.status === 'succeeded' || job.status === 'failed' || job.status === 'cancelled') {
      return { ok: true, job: sanitizeJobLogRecord(job) };
    }
    if (job.status === 'queued') {
      job.status = 'cancelled';
      job.reason = 'CANCELLED_WHILE_QUEUED';
      job.endedAt = nowFn();
      if (!job.budgetSettled) {
        reservedBudget = Math.max(0, reservedBudget - job.estimatedCost);
        job.budgetSettled = true;
      }
      jobIdByFingerprint.delete(job.requestFingerprint);
      persist(job);
      const q = queueByChannel.get(job.channelKey) || [];
      const idx = q.findIndex((it) => it.job.jobId === jobId);
      if (idx >= 0) {
        const [removed] = q.splice(idx, 1);
        removed.resolve({ ok: false, job: sanitizeJobLogRecord(job), deduplicated: false, cancelled: true });
      }
      return { ok: true, job: sanitizeJobLogRecord(job), budgetReleased: true };
    }
    job.localAborted = true;
    job.status = 'unknown';
    job.possiblyBilled = true;
    job.reason = 'CANCELLED_AFTER_DISPATCH';
    job.endedAt = nowFn();
    if (!job.budgetSettled) {
      reservedBudget = Math.max(0, reservedBudget - job.estimatedCost);
      spentBudget += job.estimatedCost;
      job.budgetSettled = true;
    }
    persist(job);
    try {
      abortControllers.get(jobId)?.abort();
    } catch {
      // ignore
    }
    return { ok: true, job: sanitizeJobLogRecord(job), budgetReleased: false };
  }

  function submit({
    taskType = 'scribe',
    channelKey = 'default',
    sessionScope = 'standalone',
    sourceVersion = 'v1',
    profileAlias = 'default',
    requestFingerprint = '',
    priority = 'background',
    estimatedCost = 1,
    isCurrent = null,
    executor,
  } = {}) {
    refreshDay();
    const fp = String(requestFingerprint || '').trim();
    if (!fp || typeof executor !== 'function') {
      return Promise.resolve({ ok: false, reason: 'BAD_JOB_PARAMS' });
    }

    const now = nowFn();
    const existingId = jobIdByFingerprint.get(fp);
    if (existingId && jobsById.has(existingId)) {
      const existingJob = jobsById.get(existingId);
      if (inFlightPromises.has(existingId)) {
        return inFlightPromises.get(existingId).then((res) => ({ ...res, deduplicated: true }));
      }
      if (['failed', 'cancelled'].includes(existingJob.status) || isJobExpired(existingJob, now)) {
        jobIdByFingerprint.delete(fp);
        if (isJobExpired(existingJob, now)) jobsById.delete(existingId);
      } else {
        return Promise.resolve({
          ok: existingJob.status === 'succeeded',
          job: sanitizeJobLogRecord(existingJob),
          deduplicated: true,
          reason: existingJob.status === 'unknown' ? 'EXISTING_UNKNOWN_BILLING_RISK' : 'DUPLICATE_FINGERPRINT',
        });
      }
    }

    // 读取外部持久化历史，防止另一提前打开的标签页已完成或正在执行同一指纹
    if (jobStore?.loadJobs) {
      let extList = [];
      try {
        extList = jobStore.loadJobs() || [];
      } catch {
        extList = [];
      }
      const extHit = extList.find(
        (r) => r?.requestFingerprint === fp && ['running', 'succeeded', 'unknown'].includes(r.status) && !isJobExpired(r, now),
      );
      if (extHit) {
        const safeExt = sanitizeJobLogRecord(extHit);
        if (!jobsById.has(safeExt.jobId)) {
          refreshDay();
          const today = new Date(nowFn()).toDateString();
          if (
            ['succeeded', 'unknown', 'running'].includes(safeExt.status) &&
            new Date(safeExt.createdAt).toDateString() === today
          ) {
            spentBudget += Number(safeExt.estimatedCost) || 0;
          }
        }
        jobsById.set(safeExt.jobId, safeExt);
        jobIdByFingerprint.set(fp, safeExt.jobId);
        return Promise.resolve({
          ok: safeExt.status === 'succeeded',
          job: safeExt,
          deduplicated: true,
          reason:
            safeExt.status === 'unknown'
              ? 'EXISTING_UNKNOWN_BILLING_RISK'
              : safeExt.status === 'running'
                ? 'CONCURRENT_JOB_IN_PROGRESS'
                : 'DUPLICATE_FINGERPRINT',
        });
      }
    }

    const cost = Math.max(0, Number(estimatedCost) || 0);
    const budgetNow = getBudgetState();
    if (activeDailyBudget > 0 && budgetNow.spentBudget + budgetNow.reservedBudget + cost > activeDailyBudget) {
      return Promise.resolve({ ok: false, reason: 'BUDGET_EXCEEDED', budget: budgetNow });
    }

    const jobId = `job_${nowFn().toString(36)}_${++seq}_${globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)}`;
    const job = {
      jobId,
      taskType: String(taskType || 'scribe'),
      channelKey: String(channelKey || 'default'),
      sessionScope: String(sessionScope || 'standalone'),
      sourceVersion: String(sourceVersion || 'v1'),
      profileAlias: scrubSecretFromLogText(profileAlias),
      requestFingerprint: fp,
      externalJobId: null,
      priority: priority === 'manual' ? 'manual' : 'background',
      estimatedCost: cost,
      actualUsage: 'unknown',
      usageStatus: 'unknown',
      possiblyBilled: false,
      status: 'queued',
      reason: '',
      dispatched: false,
      localAborted: false,
      budgetSettled: false,
      createdAt: nowFn(),
      startedAt: null,
      endedAt: null,
    };

    reservedBudget += cost;
    jobsById.set(jobId, job);
    jobIdByFingerprint.set(fp, jobId);
    persist(job);

    const promise = new Promise((resolve) => {
      if (!queueByChannel.has(job.channelKey)) queueByChannel.set(job.channelKey, []);
      queueByChannel.get(job.channelKey).push({ job, executor, isCurrent, resolve, enqueuedSeq: seq });
    });
    inFlightPromises.set(jobId, promise);
    drainChannel(job.channelKey);
    return promise;
  }

  return {
    submit,
    cancelJob,
    getJob: (jobId) => (jobsById.has(jobId) ? sanitizeJobLogRecord(jobsById.get(jobId)) : null),
    listJobLogs: () => Array.from(jobsById.values()).map(sanitizeJobLogRecord),
    getBudgetState,
    setDailyBudget,
  };
}

// ── OS 6.2 通用模型推理清洗器（供随身机、太史令、听风等全部插件 AI 通道共用） ──

function tryParseJsonEnvelope(value) {
  if (typeof value !== 'string' || !/^\s*(?:```(?:json)?\s*)?\{/iu.test(value)) return null;
  try {
    return JSON.parse(value.trim().replace(/^```(?:json)?\s*|\s*```$/giu, ''));
  } catch {
    return null;
  }
}

function hasReasoningEnvelopeKey(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      ['think_nya', 'reasoning_content', 'reasoning', 'thinking'].some((key) => Object.hasOwn(value, key)),
  );
}

function startsWithReasoningField(text) {
  return /^\s*(?:```(?:json)?\s*)?\{\s*"(?:think_nya|reasoning_content|reasoning|thinking)"\s*:/iu.test(text);
}

function containsReasoningText(text) {
  return (
    typeof text === 'string' &&
    (startsWithReasoningField(text) ||
      hasReasoningEnvelopeKey(tryParseJsonEnvelope(text)) ||
      /(?:<|&lt;)\/?(?:think(?:_nya)?|thinking|thought|analysis|reasoning)/iu.test(text))
  );
}

function flattenReplyText(value, separator = '') {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((part) => flattenReplyText(part)).filter(Boolean).join(separator);
  if (!value || typeof value !== 'object') return '';
  if (value.thought || (value.type && !['text', 'output_text'].includes(value.type))) return '';
  return flattenReplyText(value.text ?? value.content ?? value.value, separator);
}

function isModelApiEnvelope(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (hasReasoningEnvelopeKey(value) ||
        value.type === 'message' ||
        Array.isArray(value.content) ||
        ['choices', 'candidates', 'output', 'output_text', 'results', 'message', 'stop_reason', 'finish_reason', 'incomplete_details', 'error'].some(
          (key) => Object.hasOwn(value, key),
        ) ||
        (Object.hasOwn(value, 'data') && isModelApiEnvelope(value.data)) ||
        (Object.hasOwn(value, 'response') && (typeof value.response === 'string' || isModelApiEnvelope(value.response)))),
  );
}

/**
 * 清洗模型输出中的推理标签、HTML 注释推理与 JSON 推理信封，返回纯净可见正文。
 */
export function stripReasoningTags(text) {
  if (typeof text !== 'string') return '';
  const envelope = tryParseJsonEnvelope(text);
  if (hasReasoningEnvelopeKey(envelope)) {
    for (const value of [envelope.content, envelope.reply, envelope.final, envelope.text]) {
      const reply = stripReasoningTags(flattenReplyText(value));
      if (reply) return reply;
    }
    return '';
  }
  if (!envelope && startsWithReasoningField(text)) return '';
  const source = text.replace(/(?:<!--|&lt;!--)[\s\S]*?(?:-->|--&gt;|$)/giu, '');
  const tags =
    /(?:<|&lt;)(\/?)(think(?:_nya)?|thinking|thought|analysis|reasoning)(?=\s|\/|>|&gt;)((?:(?!&(?:lt|gt);)[^<>])*?)(?:>|&gt;)/giu;
  const openTags = [];
  const visible = [];
  let cursor = 0;
  for (const match of source.matchAll(tags)) {
    const [, closing, name, ending] = match;
    const tag = name.toLowerCase().replace(/_nya$/, '');
    if (closing) {
      const opened = openTags.lastIndexOf(tag);
      if (opened !== -1) openTags.length = opened;
      else visible.length = 0;
    } else {
      if (!openTags.length) visible.push(source.slice(cursor, match.index));
      if (!ending.trimEnd().endsWith('/')) openTags.push(tag);
    }
    cursor = match.index + match[0].length;
  }
  if (!openTags.length) visible.push(source.slice(cursor));
  const reply = visible
    .join('')
    .replace(/^\s*(?:(?:-->|--&gt;)\s*)+/iu, '')
    .replace(/^[\t ]*(?:-->|--&gt;)[\t ]*(?:\r?\n|$)/gimu, '')
    .trim();
  return reply !== text && (reply.startsWith('{') || reply.startsWith('```')) ? stripReasoningTags(reply) : reply;
}

/**
 * 从多种兼容模型响应体（OpenAI / Gemini / Claude / 纯文本）中提取清洗后的正式回复。
 * 返回 { ok, text, reason, message }，不抛异常，方便调用方降级。
 */
export function extractCleanModelReply(raw, emptyMessage = '模型未返回有效正文') {
  const parsed = typeof raw === 'string' ? tryParseJsonEnvelope(raw) : raw;
  const data = typeof raw === 'string' && !isModelApiEnvelope(parsed) ? null : parsed;
  let reasoning = false;
  let truncated = false;
  let blocked = false;

  if (!data && typeof raw === 'string') {
    const text = stripReasoningTags(raw);
    if (text) return { ok: true, text, reason: 'OK' };
    reasoning = containsReasoningText(raw);
  }

  for (const result of [data, data?.data, data?.response]) {
    if (!result || typeof result !== 'object') continue;
    const choice = result.choices?.[0];
    const message = choice?.message;
    const candidate = result.candidates?.[0];
    const finish = String(
      choice?.finish_reason ||
        candidate?.finishReason ||
        result.stop_reason ||
        result.finish_reason ||
        result.incomplete_details?.reason ||
        '',
    ).toLowerCase();
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const blocks = Array.isArray(result.content) ? result.content : [];
    const output = Array.isArray(result.output) ? result.output : [];
    const candidates = [
      flattenReplyText(message?.content),
      choice?.text,
      result.output_text,
      flattenReplyText(output.filter((part) => part?.type === 'message').flatMap((part) => part.content ?? [])),
      flattenReplyText(parts, '\n'),
      flattenReplyText(result.content, '\n'),
      result.results?.[0]?.text,
      result.text,
      flattenReplyText(result.message?.content),
      typeof result.response === 'string' ? result.response : '',
      ...(hasReasoningEnvelopeKey(result) ? [flattenReplyText(result.reply), flattenReplyText(result.final)] : []),
    ];
    for (const value of candidates) {
      const text = stripReasoningTags(value);
      if (text) return { ok: true, text, reason: 'OK' };
      reasoning ||= containsReasoningText(value);
    }
    reasoning ||=
      hasReasoningEnvelopeKey(result) ||
      hasReasoningEnvelopeKey(message) ||
      [...parts, ...blocks, ...output].some(
        (part) => part?.thought || ['thinking', 'reasoning', 'redacted_thinking'].includes(part?.type),
      );
    truncated ||= ['length', 'max_tokens', 'max_output_tokens'].includes(finish);
    const blockReason = String(result.promptFeedback?.blockReason || '').toLowerCase();
    blocked ||=
      Boolean(blockReason && blockReason !== 'block_reason_unspecified') ||
      ['safety', 'content_filter', 'recitation', 'prohibited_content', 'blocklist', 'spii', 'image_safety'].includes(finish);
  }

  if (blocked) return { ok: false, text: '', reason: 'BLOCKED', message: '模型接口拦截了这次回复，未返回正文。' };
  if (truncated) return { ok: false, text: '', reason: 'TRUNCATED', message: '模型达到输出上限，未返回正式回复。' };
  if (reasoning) return { ok: false, text: '', reason: 'REASONING_ONLY', message: `${emptyMessage}（仅返回了推理过程）` };
  return { ok: false, text: '', reason: 'EMPTY', message: emptyMessage };
}
