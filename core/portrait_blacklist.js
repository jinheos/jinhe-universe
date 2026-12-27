/**
 * 金河宇宙 OS 7.0 · 立绘废图黑名单与 R2 清理清单导出器（纯 ESM，零 DOM）
 *
 * 作用：
 * 1. 玩家在正文嵌卡、右侧 Galgame 竖版立绘、或 15 姝全场景图鉴中点击「标废图」，
 *    立即持久化拉黑该图片（按解码后的相对路径 + 完整 URL 双维度标准化匹配，避免 URL 编码差异漏拦截）；
 * 2. media_pack_loader / scene_portrait_matcher / county_portrait_pool 统一读取本模块，
 *    一处拉黑，全站（正文、侧边、图鉴、人物志换造型）立即永久跳过；
 * 3. 支持随时撤销恢复误标图片，并一键复制或下载标准 JSON 废图清单，方便批量清理 Cloudflare R2 与 manifest.json。
 */

export const PORTRAIT_BLACKLIST_STORAGE_KEY = 'jinhe_portrait_blacklist_v1';
export const PORTRAIT_BLACKLIST_EVENT = 'jinhe:portrait-blacklist-changed';

const memStore = new Map();

function safeDecode(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/**
 * 统一抽取可跨 URL / 相对路径比对的规范化键：
 * 例：
 * - "https://pub-...r2.dev/nightmarket/v2_classified/01_%E6%9E%97..." -> "v2_classified/01_林..."
 * - "v2_classified/01_林.../xxx.webp" -> "v2_classified/01_林.../xxx.webp"
 * - 其它外链 -> 解码去 query 后的完整 URL
 */
export function normalizePortraitKey(itemOrUrl) {
  if (!itemOrUrl) return '';
  if (typeof itemOrUrl === 'object') {
    const f = normalizePortraitKey(itemOrUrl.file || '');
    if (f) return f;
    return normalizePortraitKey(itemOrUrl.url || itemOrUrl.key || '');
  }
  const clean = safeDecode(String(itemOrUrl)).replace(/\\/g, '/').split(/[?#]/)[0].trim();
  if (!clean) return '';
  const nmMarker = '/nightmarket/';
  const idx = clean.indexOf(nmMarker);
  if (idx !== -1) {
    return clean.slice(idx + nmMarker.length).replace(/^\/+/, '');
  }
  return clean.replace(/^\/+/, '');
}

function readRawList() {
  try {
    const raw = globalThis.localStorage?.getItem?.(PORTRAIT_BLACKLIST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  const fallback = memStore.get(PORTRAIT_BLACKLIST_STORAGE_KEY);
  return Array.isArray(fallback) ? fallback : [];
}

function writeRawList(list) {
  const safe = Array.isArray(list) ? list : [];
  memStore.set(PORTRAIT_BLACKLIST_STORAGE_KEY, safe);
  try {
    globalThis.localStorage?.setItem?.(PORTRAIT_BLACKLIST_STORAGE_KEY, JSON.stringify(safe));
  } catch {}
  try {
    if (typeof globalThis.window?.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
      globalThis.window.dispatchEvent(new globalThis.CustomEvent(PORTRAIT_BLACKLIST_EVENT, {
        detail: { count: safe.length },
      }));
    }
  } catch {}
  return safe;
}

function getBlockedKeySet() {
  const list = readRawList();
  const set = new Set();
  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    if (row.key) set.add(row.key);
    const nf = normalizePortraitKey(row.file);
    if (nf) set.add(nf);
    const nu = normalizePortraitKey(row.url);
    if (nu) set.add(nu);
  }
  return set;
}

export function isPortraitBlocked(itemOrUrl) {
  if (!itemOrUrl) return false;
  const set = getBlockedKeySet();
  if (set.size === 0) return false;
  if (typeof itemOrUrl === 'object') {
    const k1 = normalizePortraitKey(itemOrUrl.file);
    if (k1 && set.has(k1)) return true;
    const k2 = normalizePortraitKey(itemOrUrl.url);
    if (k2 && set.has(k2)) return true;
    return false;
  }
  const k = normalizePortraitKey(itemOrUrl);
  return Boolean(k && set.has(k));
}

export function filterBlockedPortraits(items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const set = getBlockedKeySet();
  if (set.size === 0) return items;
  return items.filter((it) => {
    if (!it) return false;
    const k1 = normalizePortraitKey(it.file);
    if (k1 && set.has(k1)) return false;
    const k2 = normalizePortraitKey(it.url);
    if (k2 && set.has(k2)) return false;
    return true;
  });
}

export function blockPortrait({
  url = '',
  file = '',
  id = '',
  character = '',
  title = '',
  tier = '',
  reason = '畸形/废图',
} = {}) {
  const key = normalizePortraitKey(file || url);
  if (!key) return { added: false, count: readRawList().length, entry: null };

  const list = readRawList().slice();
  const existingIdx = list.findIndex((row) =>
    row?.key === key || normalizePortraitKey(row?.file) === key || normalizePortraitKey(row?.url) === key,
  );
  const entry = {
    key,
    file: file ? normalizePortraitKey(file) : (key.startsWith('http') ? '' : key),
    url: String(url || '').trim(),
    id: String(id || '').trim(),
    character: String(character || '').replace(/^\d+_/, '').trim(),
    title: String(title || '').trim(),
    tier: String(tier || '').trim(),
    reason: String(reason || '畸形/废图').trim(),
    markedAt: new Date().toISOString(),
  };

  let added = false;
  if (existingIdx >= 0) {
    list[existingIdx] = { ...list[existingIdx], ...entry };
  } else {
    list.unshift(entry);
    added = true;
  }
  writeRawList(list);
  return { added, count: list.length, entry };
}

export function unblockPortrait(itemOrUrl) {
  const targetKey = normalizePortraitKey(itemOrUrl);
  if (!targetKey) return { removed: false, count: readRawList().length };
  const list = readRawList();
  const next = list.filter((row) =>
    row?.key !== targetKey
    && normalizePortraitKey(row?.file) !== targetKey
    && normalizePortraitKey(row?.url) !== targetKey,
  );
  const removed = next.length !== list.length;
  if (removed) writeRawList(next);
  return { removed, count: next.length };
}

export function clearPortraitBlacklist() {
  writeRawList([]);
  return { count: 0 };
}

export function listBlockedPortraits() {
  return readRawList().slice();
}

export function getBlockedPortraitCount() {
  return readRawList().length;
}

export function exportBlockedPortraitsPayload() {
  const items = listBlockedPortraits();
  const files = [...new Set(items.map((x) => x.file || x.key).filter((x) => x && !x.startsWith('http')))];
  return {
    schema: 'jinhe-portrait-blacklist-v1',
    exportedAt: new Date().toISOString(),
    bucket: 'jinhe',
    prefix: 'nightmarket',
    count: items.length,
    files,
    items,
  };
}
