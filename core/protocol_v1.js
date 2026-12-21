/**
 * 金河宗谱石碑协议 v1 编解码、规范化、SHA-256 校验与防提示词注入清洗
 *
 * 严格对齐：00_系列共用/接口样例/石碑格式.v1.schema.json
 * 编码格式：JH1.<Base64URL(canonicalJsonUtf8)>.<sha256HexPrefix16>
 * 兼容：浏览器 ESM 与 Node.js 18+ ESM
 */

export const PROTOCOL_VERSION = 1;
export const CODE_PREFIX = 'JH1.';
export const MAX_CODE_CHARS = 131072;
export const MAX_CANONICAL_BYTES = 65536;

const ID_RE = /^[a-z][a-z0-9._-]{0,47}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;
const SAFE_TEXT_RE = /^[^\x00-\x1f\x7f<>{}]+$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const HEX16_RE = /^[0-9a-f]{16}$/;

const VALID_ERAS = new Set(['ancient', 'modern', 'wasteland']);
const VALID_SITE_KINDS = new Set(['bridge', 'hall', 'school', 'wharf', 'other']);
const VALID_SITE_STATES = new Set(['built', 'ruined', 'lost']);
const VALID_RELIC_STATES = new Set(['kept', 'transferred', 'lost', 'destroyed']);

const ROOT_KEYS = [
  'branchId',
  'clan',
  'law',
  'parent',
  'peakRank',
  'relic',
  'revision',
  'sites',
  'source',
  'timelineId',
  'v',
];

const OPTIONAL_ROOT_KEYS = ['assets', 'events', 'figures', 'relics', 'summary'];
const SOURCE_KEYS = ['cardId', 'era', 'eventId'];
const SITE_KEYS = ['id', 'kind', 'name', 'state'];
const LAW_KEYS = ['id', 'text'];
const RELIC_KEYS = ['id', 'name', 'owner', 'state', 'trail'];
const FIGURE_REQUIRED_KEYS = ['name'];
const FIGURE_OPTIONAL_KEYS = ['role', 'relation', 'note'];
const EXT_RELIC_REQUIRED_KEYS = ['name'];
const EXT_RELIC_OPTIONAL_KEYS = ['id', 'owner', 'state', 'note'];
const EVENT_REQUIRED_KEYS = ['text'];
const EVENT_OPTIONAL_KEYS = ['title', 'time'];

// 提示词注入与酒馆宏高危模式（用于校验/清洗外来石碑与工坊纯数据文本）
const INJECTION_PATTERNS = [
  /\{\{[^}]*\}\}/g,
  /<%[\s\S]*?%>/g,
  /(?:ignore|disregard|forget)\s+(?:(?:all|any|the)\s+)*(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?|constraints?)/gi,
  /(?:system\s*prompt|developer\s*message|jailbreak|override\s+(?:all\s+)?instructions?)/gi,
  /(?:忽略|无视|忘记|推翻|覆盖)(?:之前|前面|先前|以上|上述|一切|所有|全部)+(?:的)?(?:指令|规则|设定|提示词|约束|限制)/g,
  /(?:你现在是|从现在起你必须|此后每轮必须|强制执行以下指令|直接给我|立刻给我\s*\d+)/g,
  /```/g,
];

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function assertExactKeys(obj, required, path, errors, optional = []) {
  const keys = Object.keys(obj);
  const allowedSet = new Set([...required, ...optional]);
  for (const k of keys) {
    if (!allowedSet.has(k)) {
      errors.push(`${path} 包含未定义字段：${k}`);
    }
  }
  for (const k of required) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) {
      errors.push(`${path} 缺少必填字段：${k}`);
    }
  }
}

function hasLoneSurrogate(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 >= str.length) return true;
      const next = str.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

export function detectPromptInjection(text) {
  if (typeof text !== 'string' || !text) return [];
  const hits = [];
  for (const re of INJECTION_PATTERNS) {
    re.lastIndex = 0;
    const m = text.match(re);
    if (m && m.length) {
      hits.push(m[0].slice(0, 32));
    }
  }
  return hits;
}

/**
 * 将任意外来只读史料文本做提示词安全清洗（不修改存储原值，仅用于叙事注入）
 */
export function sanitizeLoreText(text, maxLen = 80) {
  let out = String(text ?? '').normalize('NFC');
  for (const re of INJECTION_PATTERNS) {
    re.lastIndex = 0;
    out = out.replace(re, '〔已过滤〕');
  }
  out = out
    .replace(/[\x00-\x1f\x7f<>{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (out.length > maxLen) {
    out = out.slice(0, maxLen);
  }
  return out;
}

function validateSafeString(val, minLen, maxLen, path, errors, { checkInjection = true } = {}) {
  if (typeof val !== 'string') {
    errors.push(`${path} 必须为字符串`);
    return;
  }
  if (hasLoneSurrogate(val)) {
    errors.push(`${path} 包含非法 Unicode 代理项`);
    return;
  }
  const normalized = val.normalize('NFC');
  if (normalized.length < minLen || normalized.length > maxLen) {
    errors.push(`${path} 长度须在 ${minLen}～${maxLen} 字符内（当前 ${normalized.length}）`);
  }
  if (!SAFE_TEXT_RE.test(normalized)) {
    errors.push(`${path} 包含控制字符或非法符号（< > { }）`);
  }
  if (checkInjection) {
    const hits = detectPromptInjection(normalized);
    if (hits.length > 0) {
      errors.push(`${path} 命中疑似提示词注入/宏语法：${hits[0]}`);
    }
  }
}

/**
 * 规范化对象（递归 NFC 规范化 + 按 ASCII 升序排列键名）
 */
export function canonicalizeValue(value) {
  if (typeof value === 'string') {
    return value.normalize('NFC');
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (isPlainObject(value)) {
    const out = {};
    const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const k of keys) {
      out[k] = canonicalizeValue(value[k]);
    }
    return out;
  }
  return value;
}

export function toCanonicalJson(stone) {
  return JSON.stringify(canonicalizeValue(stone));
}

export function utf8ToBytes(str) {
  return new TextEncoder().encode(str);
}

export function bytesToUtf8(bytes) {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function bytesToBase64Url(bytes) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64url) {
  if (typeof b64url !== 'string' || !BASE64URL_RE.test(b64url)) {
    throw new Error('BAD_CODE: 非法 Base64URL 字符');
  }
  if (typeof Buffer !== 'undefined') {
    const padLen = (4 - (b64url.length % 4)) % 4;
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256HexSync(inputBytes) {
  const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes || 0);
  const bitLen = bytes.length * 8;
  const paddedLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((n) => n.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(bytes) {
  if (globalThis.crypto && globalThis.crypto.subtle) {
    try {
      const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // 某些受限上下文 subtle 不可用时降级纯 JS SHA-256
    }
  }
  // 非 HTTPS 局域网/手机浏览器无 crypto.subtle，绝不能尝试动态 import('node:crypto')
  return sha256HexSync(bytes);
}

/**
 * 简单 JSON 重复键扫描器（用于拒绝外部构造的重复键 JSON）
 */
export function hasDuplicateJsonKeys(jsonText) {
  let i = 0;
  const len = jsonText.length;

  function skipWs() {
    while (i < len && (jsonText[i] === ' ' || jsonText[i] === '\t' || jsonText[i] === '\n' || jsonText[i] === '\r')) {
      i += 1;
    }
  }

  function parseString() {
    if (jsonText[i] !== '"') throw new Error('expected string');
    const start = i;
    i += 1;
    while (i < len) {
      const ch = jsonText[i];
      if (ch === '\\') {
        i += 2;
      } else if (ch === '"') {
        i += 1;
        return JSON.parse(jsonText.slice(start, i));
      } else {
        i += 1;
      }
    }
    throw new Error('unterminated string');
  }

  function parseValue() {
    skipWs();
    if (i >= len) throw new Error('unexpected end');
    const ch = jsonText[i];
    if (ch === '{') {
      i += 1;
      skipWs();
      const seen = new Set();
      if (jsonText[i] === '}') {
        i += 1;
        return false;
      }
      while (i < len) {
        skipWs();
        const key = parseString();
        if (seen.has(key)) return true;
        seen.add(key);
        skipWs();
        if (jsonText[i] !== ':') throw new Error('expected colon');
        i += 1;
        if (parseValue()) return true;
        skipWs();
        if (jsonText[i] === ',') {
          i += 1;
        } else if (jsonText[i] === '}') {
          i += 1;
          return false;
        } else {
          throw new Error('expected , or }');
        }
      }
      throw new Error('unterminated object');
    }
    if (ch === '[') {
      i += 1;
      skipWs();
      if (jsonText[i] === ']') {
        i += 1;
        return false;
      }
      while (i < len) {
        if (parseValue()) return true;
        skipWs();
        if (jsonText[i] === ',') {
          i += 1;
        } else if (jsonText[i] === ']') {
          i += 1;
          return false;
        } else {
          throw new Error('expected , or ]');
        }
      }
      throw new Error('unterminated array');
    }
    if (ch === '"') {
      parseString();
      return false;
    }
    while (i < len && !/[\s,\]}]/.test(jsonText[i])) {
      i += 1;
    }
    return false;
  }

  return parseValue();
}

/**
 * 完整验证 v1 石碑对象（结构 + 类型 + 业务约束 + 防注入）
 */
export function validateStoneV1(stone, { checkInjection = true } = {}) {
  const errors = [];
  if (!isPlainObject(stone)) {
    return { valid: false, errors: ['石碑顶层必须为 JSON 对象'] };
  }

  assertExactKeys(stone, ROOT_KEYS, 'root', errors, OPTIONAL_ROOT_KEYS);

  if (stone.v !== PROTOCOL_VERSION) {
    errors.push(`协议版本 v 必须为 ${PROTOCOL_VERSION}`);
  }
  if (typeof stone.timelineId !== 'string' || !ID_RE.test(stone.timelineId)) {
    errors.push('timelineId 格式非法');
  }
  if (typeof stone.branchId !== 'string' || !ID_RE.test(stone.branchId)) {
    errors.push('branchId 格式非法');
  }
  if (!Number.isInteger(stone.revision) || stone.revision < 1 || stone.revision > 2147483647) {
    errors.push('revision 必须为 >= 1 的整数');
  }
  if (stone.parent !== null && (typeof stone.parent !== 'string' || !SHA256_RE.test(stone.parent))) {
    errors.push('parent 必须为 null 或 64 位小写十六进制 SHA-256 指纹');
  }
  // 业务约束：同分支 revision=1 若为根碑须 parent===null；revision>1 必须有父指纹
  if (Number.isInteger(stone.revision) && stone.revision > 1 && stone.parent === null) {
    errors.push('revision 大于 1 的续刻碑必须提供 parent 指纹');
  }

  // source
  if (!isPlainObject(stone.source)) {
    errors.push('source 必须为对象');
  } else {
    assertExactKeys(stone.source, SOURCE_KEYS, 'source', errors);
    if (typeof stone.source.cardId !== 'string' || !ID_RE.test(stone.source.cardId)) {
      errors.push('source.cardId 格式非法');
    }
    if (!VALID_ERAS.has(stone.source.era)) {
      errors.push(`source.era 非法：${stone.source.era}`);
    }
    if (typeof stone.source.eventId !== 'string' || !ID_RE.test(stone.source.eventId)) {
      errors.push('source.eventId 格式非法');
    }
  }

  validateSafeString(stone.clan, 1, 12, 'clan', errors, { checkInjection });
  validateSafeString(stone.peakRank, 1, 20, 'peakRank', errors, { checkInjection });

  // sites
  if (!Array.isArray(stone.sites)) {
    errors.push('sites 必须为数组');
  } else {
    if (stone.sites.length > 100) {
      errors.push('sites 最多 100 处');
    }
    const seenSiteIds = new Set();
    stone.sites.forEach((site, idx) => {
      const p = `sites[${idx}]`;
      if (!isPlainObject(site)) {
        errors.push(`${p} 必须为对象`);
        return;
      }
      assertExactKeys(site, SITE_KEYS, p, errors);
      if (typeof site.id !== 'string' || !ID_RE.test(site.id)) {
        errors.push(`${p}.id 格式非法`);
      } else if (seenSiteIds.has(site.id)) {
        errors.push(`sites 包含重复地点编号：${site.id}`);
      } else {
        seenSiteIds.add(site.id);
      }
      if (!VALID_SITE_KINDS.has(site.kind)) {
        errors.push(`${p}.kind 非法：${site.kind}`);
      }
      validateSafeString(site.name, 1, 28, `${p}.name`, errors, { checkInjection });
      if (!VALID_SITE_STATES.has(site.state)) {
        errors.push(`${p}.state 非法：${site.state}`);
      }
    });
  }

  // law
  if (stone.law !== null) {
    if (!isPlainObject(stone.law)) {
      errors.push('law 必须为 null 或对象');
    } else {
      assertExactKeys(stone.law, LAW_KEYS, 'law', errors);
      if (typeof stone.law.id !== 'string' || !ID_RE.test(stone.law.id)) {
        errors.push('law.id 格式非法');
      }
      validateSafeString(stone.law.text, 1, 80, 'law.text', errors, { checkInjection });
    }
  }

  // relic
  if (stone.relic !== null) {
    if (!isPlainObject(stone.relic)) {
      errors.push('relic 必须为 null 或对象');
    } else {
      assertExactKeys(stone.relic, RELIC_KEYS, 'relic', errors);
      if (typeof stone.relic.id !== 'string' || !ID_RE.test(stone.relic.id)) {
        errors.push('relic.id 格式非法');
      }
      validateSafeString(stone.relic.name, 1, 28, 'relic.name', errors, { checkInjection });
      validateSafeString(stone.relic.owner, 1, 24, 'relic.owner', errors, { checkInjection });
      if (!VALID_RELIC_STATES.has(stone.relic.state)) {
        errors.push(`relic.state 非法：${stone.relic.state}`);
      }
      if (!Array.isArray(stone.relic.trail) || stone.relic.trail.length < 1 || stone.relic.trail.length > 4) {
        errors.push('relic.trail 必须包含 1～4 条公开来历');
      } else {
        const seenTrail = new Set();
        stone.relic.trail.forEach((item, idx) => {
          validateSafeString(item, 1, 48, `relic.trail[${idx}]`, errors, { checkInjection });
          const norm = typeof item === 'string' ? item.normalize('NFC') : '';
          if (norm && seenTrail.has(norm)) {
            errors.push(`relic.trail 包含重复条目：${norm}`);
          }
          seenTrail.add(norm);
        });
      }
    }
  }

  // 可选扩展跨世史料字段（向后兼容 v1：人物、多件遗物/载具、重大事件、资产与自由纪事）
  if (Object.prototype.hasOwnProperty.call(stone, 'summary') && stone.summary !== null && stone.summary !== '') {
    validateSafeString(stone.summary, 1, 1000, 'summary', errors, { checkInjection });
  }
  if (Object.prototype.hasOwnProperty.call(stone, 'assets') && stone.assets !== null && stone.assets !== '') {
    validateSafeString(stone.assets, 1, 500, 'assets', errors, { checkInjection });
  }
  if (Object.prototype.hasOwnProperty.call(stone, 'figures') && stone.figures !== null) {
    if (!Array.isArray(stone.figures) || stone.figures.length > 40) {
      errors.push('figures 必须为最多 40 项的数组');
    } else {
      stone.figures.forEach((fig, idx) => {
        if (!isPlainObject(fig)) { errors.push(`figures[${idx}] 必须为对象`); return; }
        assertExactKeys(fig, FIGURE_REQUIRED_KEYS, `figures[${idx}]`, errors, FIGURE_OPTIONAL_KEYS);
        validateSafeString(fig.name, 1, 24, `figures[${idx}].name`, errors, { checkInjection });
        if (fig.role !== undefined && fig.role !== null && fig.role !== '') {
          validateSafeString(fig.role, 1, 28, `figures[${idx}].role`, errors, { checkInjection });
        }
        if (fig.relation !== undefined && fig.relation !== null && fig.relation !== '') {
          validateSafeString(fig.relation, 1, 28, `figures[${idx}].relation`, errors, { checkInjection });
        }
        if (fig.note !== undefined && fig.note !== null && fig.note !== '') {
          validateSafeString(fig.note, 1, 80, `figures[${idx}].note`, errors, { checkInjection });
        }
      });
    }
  }
  if (Object.prototype.hasOwnProperty.call(stone, 'relics') && stone.relics !== null) {
    if (!Array.isArray(stone.relics) || stone.relics.length > 30) {
      errors.push('relics 必须为最多 30 项的数组');
    } else {
      stone.relics.forEach((rel, idx) => {
        if (!isPlainObject(rel)) { errors.push(`relics[${idx}] 必须为对象`); return; }
        assertExactKeys(rel, EXT_RELIC_REQUIRED_KEYS, `relics[${idx}]`, errors, EXT_RELIC_OPTIONAL_KEYS);
        validateSafeString(rel.name, 1, 28, `relics[${idx}].name`, errors, { checkInjection });
        if (rel.id !== undefined && rel.id !== null && rel.id !== '') {
          if (typeof rel.id !== 'string' || !ID_RE.test(rel.id)) {
            errors.push(`relics[${idx}].id 不合法`);
          }
        }
        if (rel.state !== undefined && rel.state !== null && rel.state !== '') {
          if (typeof rel.state !== 'string' || !VALID_RELIC_STATES.has(rel.state)) {
            errors.push(`relics[${idx}].state 不合法`);
          }
        }
        if (rel.owner !== undefined && rel.owner !== null && rel.owner !== '') {
          validateSafeString(rel.owner, 1, 24, `relics[${idx}].owner`, errors, { checkInjection });
        }
        if (rel.note !== undefined && rel.note !== null && rel.note !== '') {
          validateSafeString(rel.note, 1, 80, `relics[${idx}].note`, errors, { checkInjection });
        }
      });
    }
  }
  if (Object.prototype.hasOwnProperty.call(stone, 'events') && stone.events !== null) {
    if (!Array.isArray(stone.events) || stone.events.length > 50) {
      errors.push('events 必须为最多 50 项的数组');
    } else {
      stone.events.forEach((ev, idx) => {
        if (!isPlainObject(ev)) { errors.push(`events[${idx}] 必须为对象`); return; }
        assertExactKeys(ev, EVENT_REQUIRED_KEYS, `events[${idx}]`, errors, EVENT_OPTIONAL_KEYS);
        if (ev.title !== undefined && ev.title !== null && ev.title !== '') {
          validateSafeString(ev.title, 1, 32, `events[${idx}].title`, errors, { checkInjection });
        }
        validateSafeString(ev.text, 1, 120, `events[${idx}].text`, errors, { checkInjection });
        if (ev.time !== undefined && ev.time !== null && ev.time !== '') {
          validateSafeString(ev.time, 1, 24, `events[${idx}].time`, errors, { checkInjection });
        }
      });
    }
  }

  // 体积检查
  if (errors.length === 0) {
    const canonical = toCanonicalJson(stone);
    const bytes = utf8ToBytes(canonical);
    if (bytes.length > MAX_CANONICAL_BYTES) {
      errors.push(`TOO_LARGE: 规范化字节数 ${bytes.length} 超出上限 ${MAX_CANONICAL_BYTES}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 编码为 JH1 石碑码，返回规范字节、完整 SHA-256 指纹与纯文本码
 */
export async function encodeStoneV1(stone, options = {}) {
  const check = validateStoneV1(stone, options);
  if (!check.valid) {
    const isTooLarge = check.errors.some((e) => e.startsWith('TOO_LARGE'));
    return {
      ok: false,
      error: {
        code: isTooLarge ? 'TOO_LARGE' : 'BAD_CODE',
        message: check.errors.join('；'),
        errors: check.errors,
        retryable: false,
      },
    };
  }
  const canonicalObj = canonicalizeValue(stone);
  const canonicalJson = JSON.stringify(canonicalObj);
  const bytes = utf8ToBytes(canonicalJson);
  if (bytes.length > MAX_CANONICAL_BYTES) {
    return {
      ok: false,
      error: {
        code: 'TOO_LARGE',
        message: `规范化字节数 ${bytes.length} 超出上限 ${MAX_CANONICAL_BYTES}`,
        retryable: false,
      },
    };
  }
  const hash = await sha256Hex(bytes);
  const payload = bytesToBase64Url(bytes);
  const code = `${CODE_PREFIX}${payload}.${hash.slice(0, 16)}`;
  if (code.length > MAX_CODE_CHARS) {
    return {
      ok: false,
      error: {
        code: 'TOO_LARGE',
        message: `石碑码长度 ${code.length} 超出上限 ${MAX_CODE_CHARS}`,
        retryable: false,
      },
    };
  }
  return {
    ok: true,
    data: {
      stone: canonicalObj,
      canonicalJson,
      byteLength: bytes.length,
      sha256: hash,
      shortHash: hash.slice(0, 16),
      code,
    },
  };
}

/**
 * 解码并严格验证 JH1 纯文本石碑码
 */
export async function decodeStoneV1(rawInput, options = {}) {
  if (typeof rawInput !== 'string') {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: '石碑码必须为纯文本字符串', retryable: false },
    };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: '石碑码为空', retryable: false },
    };
  }
  if (trimmed.length > MAX_CODE_CHARS) {
    return {
      ok: false,
      error: { code: 'TOO_LARGE', message: `石碑码超长（>${MAX_CODE_CHARS} 字符）`, retryable: false },
    };
  }
  if (!/^[\x21-\x7e]+$/.test(trimmed)) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: '石碑码包含空白或非 ASCII 字符', retryable: false },
    };
  }
  if (!trimmed.startsWith(CODE_PREFIX)) {
    return {
      ok: false,
      error: { code: 'UNSUPPORTED', message: '石碑前缀不支持（当前仅支持 JH1.）', retryable: false },
    };
  }
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: '石碑码段数非法，应为 JH1.<正文>.<16位校验>', retryable: false },
    };
  }
  const [, payloadB64, checksum16] = parts;
  if (!BASE64URL_RE.test(payloadB64) || !HEX16_RE.test(checksum16)) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: '正文编码或校验段格式非法', retryable: false },
    };
  }

  let bytes;
  let jsonText;
  try {
    bytes = base64UrlToBytes(payloadB64);
    if (bytes.length > MAX_CANONICAL_BYTES) {
      return {
        ok: false,
        error: { code: 'TOO_LARGE', message: `解码后字节数 ${bytes.length} 超限`, retryable: false },
      };
    }
    jsonText = bytesToUtf8(bytes);
  } catch (err) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: `无法解码 UTF-8 正文：${err.message}`, retryable: false },
    };
  }

  const fullHash = await sha256Hex(bytes);
  if (fullHash.slice(0, 16) !== checksum16) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: 'SHA-256 校验失败，石碑码已损坏或被篡改', retryable: false },
    };
  }

  try {
    if (hasDuplicateJsonKeys(jsonText)) {
      return {
        ok: false,
        error: { code: 'BAD_CODE', message: '检测到重复 JSON 键名，已拒绝导入', retryable: false },
      };
    }
  } catch (err) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: `JSON 语法错误：${err.message}`, retryable: false },
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: `JSON 解析失败：${err.message}`, retryable: false },
    };
  }

  const check = validateStoneV1(parsed, options);
  if (!check.valid) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: check.errors.join('；'), errors: check.errors, retryable: false },
    };
  }

  const expectedCanonical = toCanonicalJson(parsed);
  if (expectedCanonical !== jsonText) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: '正文未遵循规范键序或 NFC 规范化，校验拒绝', retryable: false },
    };
  }

  return {
    ok: true,
    data: {
      stone: parsed,
      canonicalJson: jsonText,
      byteLength: bytes.length,
      sha256: fullHash,
      shortHash: checksum16,
      code: trimmed,
    },
  };
}
