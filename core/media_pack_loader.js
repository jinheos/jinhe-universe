/**
 * 金河宇宙 OS · 通用外部静态图包索引加载与检索器（Media Pack Loader v1）
 *
 * 设计边界：
 * 1. 纯浏览器零 Node 依赖，不写死任何具体角色卡名称；
 * 2. 只存轻量 JSON 索引与相对路径，绝不把大图塞进角色卡或 IndexedDB；
 * 3. 默认开放全部条目（allowNsfw = true），调用方传 allowNsfw: false 或 kind: 'sfw' 时可按需过滤；
 * 4. 找不到匹配图包或条目时返回空数组 / null，由单卡优雅降级回默认立绘。
 */

function cleanStr(v, max = 200) {
  return String(v ?? '').trim().slice(0, max);
}

const MAX_MEDIA_PACK_ITEMS = 5000;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i;

function isSafePackBaseUrl(raw) {
  const s = cleanStr(raw, 500).replace(/\\/g, '/');
  if (!s) return true;
  if (s.startsWith('//') || /(?:^|\/)\.\.(?:\/|$)/.test(s)) return false;
  return /^(?:https?:\/\/|\/(?!\/))/i.test(s);
}

function joinBaseUrl(baseUrl, relFile) {
  const raw = cleanStr(relFile, 500).replace(/\\/g, '/');
  if (!raw) return '';
  if (raw.startsWith('//') || /^(?:javascript|vbscript|file):/i.test(raw)) return '';
  if (/^data:/i.test(raw)) {
    return SAFE_DATA_IMAGE_RE.test(raw) ? raw : '';
  }
  if (/^https?:\/\//i.test(raw)) {
    if (/\.svg(?:[?#]|$)/i.test(raw)) return '';
    return raw;
  }
  if (/(?:^|\/)\.\.(?:\/|$)/.test(raw) || /\.svg(?:[?#]|$)/i.test(raw)) return '';
  const file = raw.replace(/^\/+/, '');
  if (!file) return '';
  if (!isSafePackBaseUrl(baseUrl)) return '';
  const base = cleanStr(baseUrl, 500).replace(/\\/g, '/').replace(/\/+$/, '');
  if (!base) return '/' + file;
  return `${base}/${file}`;
}

export function normalizeMediaPackItem(raw, baseUrl = '') {
  if (!raw || typeof raw !== 'object') return null;
  const file = cleanStr(raw.file || raw.path || raw.url, 500);
  if (!file) return null;
  const url = joinBaseUrl(baseUrl, file);
  if (!url) return null;
  const kindRaw = cleanStr(raw.kind || 'sfw', 20).toLowerCase();
  const kind = kindRaw === 'nsfw' ? 'nsfw' : 'sfw';
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.map((t) => cleanStr(t, 40)).filter(Boolean))]
    : [];
  const character = cleanStr(raw.character || raw.actor || raw.name, 80);
  const slot = cleanStr(raw.slot || '', 60);
  const title = cleanStr(raw.title || slot || file.split('/').pop(), 120);
  const id = cleanStr(raw.id || `${character}:${slot}:${file}`, 160);
  return {
    id,
    character,
    slot,
    title,
    kind,
    tags,
    file,
    url,
  };
}

export function normalizeMediaPackManifest(raw, { baseUrl = '' } = {}) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('INVALID_MEDIA_PACK_MANIFEST');
  }
  const packId = cleanStr(raw.packId || raw.id, 80);
  if (!packId) {
    throw new Error('MEDIA_PACK_ID_REQUIRED');
  }
  const candidateBase = cleanStr(baseUrl || raw.baseUrl || '', 500);
  const effectiveBase = isSafePackBaseUrl(candidateBase) ? candidateBase : '';
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, MAX_MEDIA_PACK_ITEMS) : [];
  const items = [];
  let sfwCount = 0;
  let nsfwCount = 0;
  const characters = new Set();

  for (const entry of rawItems) {
    const norm = normalizeMediaPackItem(entry, effectiveBase);
    if (!norm) continue;
    items.push(norm);
    if (norm.kind === 'nsfw') nsfwCount += 1;
    else sfwCount += 1;
    if (norm.character) characters.add(norm.character);
  }

  return {
    schema: cleanStr(raw.schema || 'jinhe-media-pack-v1', 40),
    packId,
    cardId: cleanStr(raw.cardId || '', 80),
    title: cleanStr(raw.title || packId, 120),
    baseUrl: effectiveBase,
    updatedAt: cleanStr(raw.updatedAt || new Date().toISOString(), 40),
    counts: {
      total: items.length,
      sfw: sfwCount,
      nsfw: nsfwCount,
      characters: characters.size,
    },
    items,
  };
}

function matchCharacter(itemChar, queryChar) {
  if (!queryChar) return true;
  const a = cleanStr(itemChar, 80).toLowerCase();
  const b = cleanStr(queryChar, 80).toLowerCase();
  if (!a) return false;
  return a === b || a.includes(b) || b.includes(a);
}

export function queryMediaPack(
  pack,
  {
    character = '',
    kind = '',
    slot = '',
    tags = [],
    allowNsfw = true,
    limit = 50,
  } = {}
) {
  if (!pack || !Array.isArray(pack.items)) return [];
  const wantKind = cleanStr(kind, 20).toLowerCase();
  const wantSlot = cleanStr(slot, 60).toLowerCase();
  const wantTags = Array.isArray(tags)
    ? tags.map((t) => cleanStr(t, 40).toLowerCase()).filter(Boolean)
    : cleanStr(tags, 200)
        .split(/[,，\s]+/)
        .map((t) => t.toLowerCase())
        .filter(Boolean);

  const scored = [];
  for (const item of pack.items) {
    if (item.kind === 'nsfw' && !allowNsfw) continue;
    if (wantKind && item.kind !== wantKind) continue;
    if (!matchCharacter(item.character, character)) continue;
    if (wantSlot && !item.slot.toLowerCase().includes(wantSlot)) continue;

    let score = 1;
    if (wantTags.length > 0) {
      const hay = `${item.title} ${item.slot} ${item.tags.join(' ')}`.toLowerCase();
      let hits = 0;
      for (const t of wantTags) {
        if (hay.includes(t)) hits += 1;
      }
      if (hits === 0) continue;
      score += hits * 10;
    }
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  const cap = Math.max(1, Math.min(Number(limit) || 50, 500));
  return scored.slice(0, cap).map((x) => x.item);
}

export function pickMediaPackItem(pack, query = {}, rng = Math.random) {
  const list = queryMediaPack(pack, { ...query, limit: 200 });
  if (!list.length) return null;
  if (query.slot) return list[0];
  const idx = Math.floor(rng() * list.length);
  return list[Math.min(idx, list.length - 1)];
}

export function createMediaPackRegistry() {
  const packs = new Map();

  return {
    register(manifest, opts = {}) {
      const normalized = normalizeMediaPackManifest(manifest, opts);
      packs.set(normalized.packId, normalized);
      return normalized;
    },
    unregister(packId) {
      return packs.delete(cleanStr(packId, 80));
    },
    get(packId) {
      return packs.get(cleanStr(packId, 80)) || null;
    },
    list({ cardId = '' } = {}) {
      const cid = cleanStr(cardId, 80).toLowerCase();
      const out = [];
      for (const p of packs.values()) {
        if (cid && p.cardId.toLowerCase() !== cid) continue;
        out.push({
          packId: p.packId,
          cardId: p.cardId,
          title: p.title,
          baseUrl: p.baseUrl,
          updatedAt: p.updatedAt,
          counts: p.counts,
        });
      }
      return out;
    },
    query({ packId = '', cardId = '', ...filters } = {}) {
      const targetPacks = [];
      if (packId) {
        const p = packs.get(cleanStr(packId, 80));
        if (p) targetPacks.push(p);
      } else {
        const cid = cleanStr(cardId, 80).toLowerCase();
        for (const p of packs.values()) {
          if (!cid || p.cardId.toLowerCase() === cid) targetPacks.push(p);
        }
      }
      const merged = [];
      for (const p of targetPacks) {
        merged.push(...queryMediaPack(p, filters));
      }
      const cap = Math.max(1, Math.min(Number(filters.limit) || 50, 500));
      return merged.slice(0, cap);
    },
    pick({ packId = '', cardId = '', ...filters } = {}, rng = Math.random) {
      const candidates = this.query({ packId, cardId, ...filters, limit: 200 });
      if (!candidates.length) return null;
      if (filters.slot) return candidates[0];
      const idx = Math.floor(rng() * candidates.length);
      return candidates[Math.min(idx, candidates.length - 1)];
    },
  };
}
