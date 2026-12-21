/**
 * 金河宇宙 OS · 零依赖纯前端 Stored ZIP 打包器（Node + 浏览器通用）
 *
 * 用于人物多形态立绘图库批量导出：
 * - 严格遵循 PKZIP APPNOTE 规范（Store 无压缩方式 0，UTF-8 文件名标志 0x0800，标准 IEEE 802.3 CRC-32）；
 * - 图片本身（PNG/JPEG/WebP）已高度压缩，Stored 模式零 CPU 开销且 100% 兼容 Windows/macOS/7-Zip/Python zipfile；
 * - 单张图片抓取或解码失败时仅记录到 manifest.json，绝不拖垮整包导出。
 */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const utf8Encoder = new TextEncoder();

export function encodeUtf8(text) {
  return utf8Encoder.encode(String(text || ''));
}

export function decodeBase64ToBytes(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    const buf = Buffer.from(clean, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function dosDateTime(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = Math.max(1980, Math.min(2107, d.getFullYear()));
  const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { dosTime, dosDate };
}

/**
 * 将一组 { name: string, data: Uint8Array | string } 打包为标准 Stored ZIP Uint8Array
 */
export function createStoredZip(entries = []) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const { dosTime, dosDate } = dosDateTime(new Date());

  for (const raw of entries) {
    if (!raw || !raw.name) continue;
    const safeEntryPath = String(raw.name)
      .replace(/\\/g, '/')
      .split('/')
      .map((seg) => seg.trim().replace(/:/g, '_'))
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .join('/');
    if (!safeEntryPath) continue;
    const nameBytes = encodeUtf8(safeEntryPath);
    const dataBytes =
      raw.data instanceof Uint8Array
        ? raw.data
        : typeof raw.data === 'string'
          ? encodeUtf8(raw.data)
          : new Uint8Array(0);
    if (dataBytes.length > 0xffffffff || offset + 30 + nameBytes.length + dataBytes.length > 0xffffffff) {
      throw new RangeError('ZIP32_SIZE_OVERFLOW');
    }
    const crc = crc32(dataBytes);
    const size = dataBytes.length >>> 0;

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed 2.0
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // method: 0 (store)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // store
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset >>> 0, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralParts.length, true);
  ev.setUint16(10, centralParts.length, true);
  ev.setUint32(12, centralSize >>> 0, true);
  ev.setUint32(16, offset >>> 0, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

function sanitizeFileSegment(s, fallback = 'item') {
  const clean = String(s || '')
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^[_.\s]+|[_.\s]+$/g, '')
    .slice(0, 48);
  if (!clean || clean === '.' || clean === '..') return fallback;
  return clean;
}

function extFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('svg')) return 'svg';
  return 'png';
}

async function resolveImageBytes(imageUrl, fetchImpl) {
  const url = String(imageUrl || '').trim();
  if (!url) throw new Error('图片地址为空');
  const dataMatch = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i.exec(url);
  if (dataMatch) {
    const bytes = decodeBase64ToBytes(dataMatch[2]);
    if (!bytes.length) throw new Error('Base64 图片内容为空');
    return { bytes, ext: extFromMime(dataMatch[1]) };
  }
  if (!/^(?:https?:\/\/|\/|blob:)/i.test(url)) {
    throw new Error('拒绝非法协议地址');
  }
  const fn = typeof fetchImpl === 'function' ? fetchImpl : typeof globalThis.fetch === 'function' ? globalThis.fetch : null;
  if (!fn) throw new Error('当前环境不支持读取远程图片');
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => { try { controller.abort(); } catch {} }, 15000) : null;
  let resp;
  try {
    resp = await fn(url, controller ? { signal: controller.signal } : undefined);
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!resp || !resp.ok) {
    throw new Error(`图片读取失败（HTTP ${resp?.status || 'ERR'}）`);
  }
  const ct = String(resp.headers?.get?.('content-type') || '').toLowerCase();
  if (ct && !ct.startsWith('image/') && !ct.includes('octet-stream')) {
    throw new Error(`远程地址返回非图片类型（${ct.split(';')[0]}）`);
  }
  const ab = await resp.arrayBuffer();
  const bytes = new Uint8Array(ab);
  if (!bytes.length) throw new Error('远程图片返回空字节');
  const extMatch = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(url);
  const ext = ct.startsWith('image/') ? extFromMime(ct) : extMatch ? extMatch[1].toLowerCase() : 'png';
  return { bytes, ext };
}

/**
 * 批量打包单角色多张立绘（单张失败不拖垮整包，自动生成 manifest.json）
 */
export async function buildCharacterGalleryZip({
  characterName = '角色',
  actorKey = '',
  portraits = [],
  selectedIds = null,
  fetchImpl = null,
} = {}) {
  const idSet = Array.isArray(selectedIds) && selectedIds.length > 0 ? new Set(selectedIds) : null;
  const targets = (Array.isArray(portraits) ? portraits : []).filter((p) => p && (!idSet || idSet.has(p.id)));
  const safeName = sanitizeFileSegment(characterName, 'character');

  const entries = [];
  const exported = [];
  const failed = [];

  for (let i = 0; i < targets.length; i++) {
    const p = targets[i];
    try {
      const { bytes, ext } = await resolveImageBytes(p.imageUrl, fetchImpl);
      const idxStr = String(i + 1).padStart(2, '0');
      const fname = `${safeName}/${idxStr}_${sanitizeFileSegment(p.preset, 'portrait')}_${sanitizeFileSegment(p.theme, 'default')}.${ext}`;
      entries.push({ name: fname, data: bytes });
      exported.push({
        id: p.id,
        file: fname,
        preset: p.preset,
        theme: p.theme,
        emotion: p.emotion,
        aspect: p.aspect,
        includeProtagonist: Boolean(p.includeProtagonist),
        nsfw: Boolean(p.nsfw),
        createdAt: p.createdAt,
        gen: p.gen || {},
      });
    } catch (err) {
      failed.push({
        id: p.id,
        preset: p.preset,
        theme: p.theme,
        reason: err?.message || '读取失败',
      });
    }
  }

  const manifest = {
    schema: 'jinhe-character-gallery-zip-v1',
    characterName,
    actorKey,
    exportedAt: new Date().toISOString(),
    requestedCount: targets.length,
    exportedCount: exported.length,
    failedCount: failed.length,
    exported,
    failed,
  };
  entries.push({
    name: `${safeName}/manifest.json`,
    data: JSON.stringify(manifest, null, 2),
  });

  const zipBytes = createStoredZip(entries);
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return {
    ok: exported.length > 0,
    fileName: `${safeName}_立绘图库_${stamp}.zip`,
    zipBytes,
    exportedCount: exported.length,
    failedCount: failed.length,
    failed,
    manifest,
  };
}
