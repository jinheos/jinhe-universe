/**
 * 金河宇宙 OS 7.0 · 按需动态模块加载器（S1.1）
 *
 * 职责：
 * 1. 同模块并发加载自动合并为同一个 Promise（防重复 import）
 * 2. 加载失败立即清除坏缓存并记录错误计数，支持后续重试
 * 3. 提供 getLoaded(key) 零成本同步窥探，供清理/关闭钩子避免误触发懒加载
 * 4. 纯原生浏览器 ESM，零 Node 依赖，零 DOM/innerHTML 操作
 */

export function createLazyModuleLoader(importers = {}) {
  const registry = new Map();
  const loaded = new Map();
  const pending = new Map();
  const failures = new Map();
  const lastErrors = new Map();

  if (importers && typeof importers === 'object') {
    for (const [key, fn] of Object.entries(importers)) {
      if (typeof fn === 'function') {
        registry.set(String(key), fn);
      }
    }
  }

  function register(key, importer) {
    const k = String(key || '').trim();
    if (!k || typeof importer !== 'function') {
      throw new Error(`Invalid module importer registration for key: ${key}`);
    }
    registry.set(k, importer);
  }

  function load(key, importerOverride = null) {
    const k = String(key || '').trim();
    if (!k) {
      return Promise.reject(new Error('Module key is required'));
    }
    if (loaded.has(k)) {
      return Promise.resolve(loaded.get(k));
    }
    if (pending.has(k)) {
      return pending.get(k);
    }
    const importer = typeof importerOverride === 'function' ? importerOverride : registry.get(k);
    if (typeof importer !== 'function') {
      return Promise.reject(new Error(`No importer registered for module: ${k}`));
    }

    const promise = Promise.resolve()
      .then(() => importer())
      .then((mod) => {
        pending.delete(k);
        loaded.set(k, mod);
        lastErrors.delete(k);
        return mod;
      })
      .catch((err) => {
        pending.delete(k);
        loaded.delete(k);
        failures.set(k, (failures.get(k) || 0) + 1);
        lastErrors.set(k, err instanceof Error ? err.message : String(err || 'Unknown load error'));
        throw err;
      });

    pending.set(k, promise);
    return promise;
  }

  function getLoaded(key) {
    const k = String(key || '').trim();
    return loaded.has(k) ? loaded.get(k) : null;
  }

  function isLoaded(key) {
    return loaded.has(String(key || '').trim());
  }

  function isLoading(key) {
    return pending.has(String(key || '').trim());
  }

  function invalidate(key) {
    const k = String(key || '').trim();
    loaded.delete(k);
    pending.delete(k);
  }

  function getStats() {
    const failureCounts = {};
    for (const [k, v] of failures.entries()) failureCounts[k] = v;
    const errors = {};
    for (const [k, v] of lastErrors.entries()) errors[k] = v;
    return {
      registered: [...registry.keys()],
      loaded: [...loaded.keys()],
      pending: [...pending.keys()],
      failures: failureCounts,
      lastErrors: errors,
    };
  }

  return {
    register,
    load,
    getLoaded,
    isLoaded,
    isLoading,
    invalidate,
    getStats,
  };
}
