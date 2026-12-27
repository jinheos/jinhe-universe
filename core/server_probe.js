/**
 * 金河宇宙 OS · 前端同源后端轻量探测器（设计 H1 / R4.1 T33）
 *
 * 铁律：
 * 1. 纯浏览器 JS，绝不导入任何 Node 模块；
 * 2. 仅在玩家主动启用探测或手动复查时发一次同源轻量 GET /health，默认超时 2000ms；
 * 3. 不阻塞主界面、不后台轮询、不自动复制密钥或迁移；
 * 4. 准确区分未安装(404)、需重新登录/无权限(401/403)、不可达/超时、版本不匹配、部分能力可用。
 */

export const EXPECTED_SERVER_API_VERSION = 1;
export const DEFAULT_SERVER_HEALTH_PATH = '/api/plugins/jinhe-universe/health';
export const DEFAULT_PROBE_TIMEOUT_MS = 2000;

export const SERVER_PROBE_STATES = Object.freeze({
  DISABLED: 'disabled',
  NOT_INSTALLED: 'not_installed',
  UNAUTHORIZED: 'unauthorized',
  TIMEOUT: 'timeout',
  UNREACHABLE: 'unreachable',
  VERSION_MISMATCH: 'version_mismatch',
  READY: 'ready',
  PARTIAL: 'partial',
});

/**
 * 向同源选装后端发一次轻量健康探测
 * @param {object} [options]
 */
export async function probeOptionalServer({
  enabled = false,
  endpoint = DEFAULT_SERVER_HEALTH_PATH,
  timeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  expectedApiVersion = EXPECTED_SERVER_API_VERSION,
} = {}) {
  if (!enabled) {
    return {
      status: SERVER_PROBE_STATES.DISABLED,
      available: false,
      message: '未启用选装后端探测，当前以纯前端本地模式运行。',
      features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
      serverVersion: null,
      apiVersion: null,
    };
  }

  // 严禁探测跨域地址（必须是同源相对路径 /api/...）
  if (typeof endpoint !== 'string' || !/^\/api\//.test(endpoint) || endpoint.includes('\\')) {
    return {
      status: SERVER_PROBE_STATES.UNREACHABLE,
      available: false,
      message: '仅允许同源相对路径探测（以 / 开头），已拒绝跨域地址。',
      features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
      serverVersion: null,
      apiVersion: null,
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      status: SERVER_PROBE_STATES.UNREACHABLE,
      available: false,
      message: '当前运行环境不支持 fetch，保持纯前端本地模式。',
      features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
      serverVersion: null,
      apiVersion: null,
    };
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { controller?.abort(); } catch { /* ignore */ }
      const err = new Error('PROBE_TIMEOUT');
      err.name = 'AbortError';
      reject(err);
    }, Math.max(50, Number(timeoutMs) || DEFAULT_PROBE_TIMEOUT_MS));
  });

  try {
    const resp = await Promise.race([
      fetchImpl(endpoint, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      }),
      timeoutPromise,
    ]);

    if (resp.status === 404) {
      return {
        status: SERVER_PROBE_STATES.NOT_INSTALLED,
        available: false,
        httpStatus: 404,
        message: '未检测到选装后端插件（404），可继续使用全部纯前端功能。',
        features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
        serverVersion: null,
        apiVersion: null,
      };
    }

    if (resp.status === 401 || resp.status === 403) {
      return {
        status: SERVER_PROBE_STATES.UNAUTHORIZED,
        available: false,
        httpStatus: resp.status,
        message: '后端要求有效登录身份或权限（401/403），请先重新登录酒馆后再复查。',
        features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
        serverVersion: null,
        apiVersion: null,
      };
    }

    if (!resp.ok) {
      return {
        status: SERVER_PROBE_STATES.UNREACHABLE,
        available: false,
        httpStatus: resp.status,
        message: `选装后端响应异常（HTTP ${resp.status}），已退回纯前端模式。`,
        features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
        serverVersion: null,
        apiVersion: null,
      };
    }

    let json = null;
    try {
      json = await resp.json();
    } catch {
      return {
        status: SERVER_PROBE_STATES.UNREACHABLE,
        available: false,
        httpStatus: resp.status,
        message: '选装后端返回了非 JSON 内容，已禁用该通道。',
        features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
        serverVersion: null,
        apiVersion: null,
      };
    }

    const data = json?.ok ? json.data : null;
    if (!data || typeof data !== 'object') {
      return {
        status: SERVER_PROBE_STATES.UNREACHABLE,
        available: false,
        httpStatus: resp.status,
        message: json?.error?.message || '选装后端健康检查格式无效，已禁用该通道。',
        features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
        serverVersion: null,
        apiVersion: null,
      };
    }

    if (Number(data.apiVersion) !== Number(expectedApiVersion)) {
      return {
        status: SERVER_PROBE_STATES.VERSION_MISMATCH,
        available: false,
        httpStatus: resp.status,
        apiVersion: data.apiVersion ?? null,
        serverVersion: data.serverVersion ?? null,
        message: `选装后端协议版本不匹配（期望 v${expectedApiVersion}，实际 v${data.apiVersion}），已禁用该通道。`,
        features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
      };
    }

    const rawFeatures = data.features || {};
    const features = {
      storage: Boolean(rawFeatures.storage),
      ledgerSync: Boolean(rawFeatures.ledgerSync),
      fts5: Boolean(rawFeatures.fts5),
      media: Boolean(rawFeatures.media),
      jobs: Boolean(rawFeatures.jobs),
      backup: Boolean(rawFeatures.backup),
    };

    const enabledList = Object.entries(features).filter(([, v]) => v).map(([k]) => k);
    const allEnabled = features.storage && features.fts5 && features.media && features.jobs && features.backup;
    const status = allEnabled ? SERVER_PROBE_STATES.READY : SERVER_PROBE_STATES.PARTIAL;
    const notes = [];
    if (!features.fts5 && features.storage) notes.push('全文检索(FTS5)未启用，将使用普通查询');
    if (!features.media) notes.push('媒体托管未启用');
    if (!features.jobs) notes.push('服务端任务代发未启用');
    if (!features.backup) notes.push('服务端备份未启用');

    return {
      status,
      available: enabledList.length > 0,
      httpStatus: resp.status,
      apiVersion: data.apiVersion,
      serverVersion: data.serverVersion || null,
      features,
      enabledFeatures: enabledList,
      message:
        status === SERVER_PROBE_STATES.READY
          ? `选装后端已就绪（v${data.serverVersion || '1.0.0'}），全部能力可用。`
          : `选装后端部分能力可用（${enabledList.join(', ') || '无'}）${notes.length ? `；${notes.join('，')}` : ''}。`,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError' || err?.message === 'PROBE_TIMEOUT';
    return {
      status: isTimeout ? SERVER_PROBE_STATES.TIMEOUT : SERVER_PROBE_STATES.UNREACHABLE,
      available: false,
      message: isTimeout
        ? `选装后端探测超时（>${timeoutMs}ms），未阻塞主界面，保持纯前端本地模式。`
        : `选装后端不可达（${err?.message || '网络异常'}），保持纯前端本地模式。`,
      features: { storage: false, fts5: false, media: false, jobs: false, backup: false },
      serverVersion: null,
      apiVersion: null,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
