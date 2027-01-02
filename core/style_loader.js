/**
 * 金河宇宙 OS 7.0 · 按域样式表按需加载器（S1.2）
 *
 * 职责：
 * 1. 首屏仅由 manifest.json 加载精简后的 style.css（基础令牌、伴侣栏与核心保护规则）
 * 2. 高体积功能域样式（大中枢业务域、浮窗、史志、沉浸大厅/舞台/灵动岛/全局状态栏、通用随身机）
 *    在首次打开对应界面时按需注入 <link rel="stylesheet">
 * 3. 同域并发加载自动合并、加载失败移除损坏节点以便重试、支持退出时按域卸载清理
 */

export const STYLE_DOMAINS = Object.freeze({
  drawer_domains: '../styles/drawer_domains.css',
  overlays: '../styles/overlays.css',
  annals: '../styles/annals.css',
  immersive: '../styles/immersive.css',
  lobby_manager: '../styles/lobby_manager.css',
  phone: '../styles/phone.css',
  social_cards: '../styles/social_cards.css',
  tianjige: '../styles/tianjige.css',
  quick_setup: '../styles/quick_setup.css',
  control_apps: '../styles/control_apps.css',
});

export function createStyleLoader(domainMap = STYLE_DOMAINS, { baseUrl = import.meta.url, doc = null, loadTimeoutMs = 8000 } = {}) {
  const domains = { ...domainMap };
  const loaded = new Set();
  const pending = new Map();
  const elements = new Map();
  const failures = new Map();

  function getDocument() {
    if (doc) return doc;
    return typeof document !== 'undefined' ? document : null;
  }

  function resolveHref(key) {
    const rel = domains[key];
    if (!rel) return null;
    try {
      const url = new URL(rel, baseUrl);
      if ((key === 'immersive' || key === 'phone') && rel === STYLE_DOMAINS[key]) url.searchParams.set('v', '8.5.0');
      return url.href;
    } catch {
      return rel;
    }
  }

  function ensureStyleSheet(key) {
    const k = String(key || '').trim();
    if (!domains[k]) {
      return Promise.reject(new Error(`Unknown style domain: ${k}`));
    }
    if (loaded.has(k)) {
      return Promise.resolve({ key: k, status: 'cached' });
    }
    if (pending.has(k)) {
      return pending.get(k);
    }

    const d = getDocument();
    if (!d || !d.head || typeof d.createElement !== 'function') {
      // 无 DOM 环境（如离线 Node 单元测试）安全降级，不报错
      loaded.add(k);
      return Promise.resolve({ key: k, status: 'headless' });
    }

    const selector = `link[data-jh-style-domain="${k}"]`;
    const existing = typeof d.querySelector === 'function' ? d.querySelector(selector) : null;
    if (existing) {
      elements.set(k, existing);
      loaded.add(k);
      return Promise.resolve({ key: k, status: 'reused' });
    }

    const href = resolveHref(k);
    const link = d.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    if (typeof link.setAttribute === 'function') {
      link.setAttribute('data-jh-style-domain', k);
    }

    const promise = new Promise((resolve, reject) => {
      let settled = false;
      let timeoutId = null;
      const cleanup = () => {
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        if (typeof link.removeEventListener === 'function') {
          link.removeEventListener('load', onLoad);
          link.removeEventListener('error', onError);
        }
      };
      const onLoad = () => {
        if (settled) return;
        settled = true;
        cleanup();
        pending.delete(k);
        loaded.add(k);
        elements.set(k, link);
        resolve({ key: k, status: 'loaded', href });
      };
      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        pending.delete(k);
        loaded.delete(k);
        elements.delete(k);
        failures.set(k, (failures.get(k) || 0) + 1);
        try {
          if (typeof link.remove === 'function') link.remove();
          else if (link.parentNode) link.parentNode.removeChild(link);
        } catch {
          // ignore DOM removal error
        }
        reject(new Error(`Failed to load stylesheet domain: ${k}`));
      };

      if (typeof link.addEventListener === 'function') {
        link.addEventListener('load', onLoad);
        link.addEventListener('error', onError);
      } else {
        link.onload = onLoad;
        link.onerror = onError;
      }

      if (loadTimeoutMs > 0 && typeof setTimeout === 'function') {
        timeoutId = setTimeout(() => {
          if (settled) return;
          if (link.sheet) onLoad();
          else onError();
        }, loadTimeoutMs);
      }

      d.head.appendChild(link);
    });

    pending.set(k, promise);
    return promise;
  }

  function ensureStyleSheets(keys = []) {
    const unique = [...new Set((Array.isArray(keys) ? keys : [keys]).filter(Boolean))];
    return Promise.all(unique.map((k) => ensureStyleSheet(k)));
  }

  function isStyleLoaded(key) {
    return loaded.has(String(key || '').trim());
  }

  function unloadStyleSheet(key) {
    const k = String(key || '').trim();
    const el = elements.get(k);
    if (el) {
      try {
        if (typeof el.remove === 'function') el.remove();
        else if (el.parentNode) el.parentNode.removeChild(el);
      } catch {
        // ignore
      }
      elements.delete(k);
    }
    loaded.delete(k);
    pending.delete(k);
  }

  function unloadAllStyleSheets() {
    for (const k of [...elements.keys(), ...loaded.keys()]) {
      unloadStyleSheet(k);
    }
  }

  function getStyleLoaderStats() {
    const failureCounts = {};
    for (const [k, v] of failures.entries()) failureCounts[k] = v;
    return {
      registered: Object.keys(domains),
      loaded: [...loaded.keys()],
      pending: [...pending.keys()],
      failures: failureCounts,
    };
  }

  return {
    ensureStyleSheet,
    ensureStyleSheets,
    isStyleLoaded,
    unloadStyleSheet,
    unloadAllStyleSheets,
    getStyleLoaderStats,
  };
}

const defaultStyleLoader = createStyleLoader(STYLE_DOMAINS);

export const ensureStyleSheet = (key) => defaultStyleLoader.ensureStyleSheet(key);
export const ensureStyleSheets = (keys) => defaultStyleLoader.ensureStyleSheets(keys);
export const isStyleLoaded = (key) => defaultStyleLoader.isStyleLoaded(key);
export const unloadStyleSheet = (key) => defaultStyleLoader.unloadStyleSheet(key);
export const unloadAllStyleSheets = () => defaultStyleLoader.unloadAllStyleSheets();
export const getStyleLoaderStats = () => defaultStyleLoader.getStyleLoaderStats();
