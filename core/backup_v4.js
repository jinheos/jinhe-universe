/**
 * 金河宇宙 OS v4.0 · 完整插件备份与空库恢复引擎（设计 G · R2.3）
 *
 * 容器格式：format: 'jinhe-plugin-backup', backupVersion: 1（严格独立于旧版 archiveVersion: 3）
 * 流程：列出包含范围 → 生成清单 → 导出 → 只读校验与空库试恢复 → 暂存导入 → 核验 → 切换 → 失败自动回退
 *
 * 安全红线：
 * - 递归剥离一切 apiKey / token / secret / password / authorization / bearer / cookie / privateKey 字段；
 * - 拒绝越界键名、原型污染路径、高版本、缺表、损坏媒体或散列不匹配；
 * - 任何恢复中断、空间不足或标签页阻塞均完整回退至恢复前快照，源库保持可读且绝不误报完成；
 * - 找不到对应宿主聊天的绑定保持 pending_rebind 状态，绝不强行改绑原聊天。
 */

import { decodeStoneV1, sha256Hex, toCanonicalJson, utf8ToBytes } from './protocol_v1.js';
import { IDB_NAME, IDB_VERSION, STORE_NAMES } from './store.js';

export const BACKUP_FORMAT = 'jinhe-plugin-backup';
export const BACKUP_VERSION = 1;

const SECRET_KEY_RE =
  /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|passwd|authorization|bearer|private[_-]?key|session[_-]?cookie|vault[_-]?key)/i;
const UNSAFE_KEY_RE = /(?:^__proto__$|^constructor$|^prototype$|\.\.\/|\.\.\\|[\x00-\x1f])/;

function deepClone(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

function stripSecretsDeep(value, stats = { stripped: 0 }, depth = 0) {
  if (depth > 16 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripSecretsDeep(item, stats, depth + 1));
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (UNSAFE_KEY_RE.test(k)) continue;
    if (SECRET_KEY_RE.test(k)) {
      stats.stripped += 1;
      continue;
    }
    out[k] = stripSecretsDeep(v, stats, depth + 1);
  }
  return out;
}

const PREFIXED_SETTINGS_RE = /^(dossier|visit|memvault|illust|memo|journal|annals|eracanon|wbbind)::([^:]+)::/;

function belongsToUserSpace(table, key, value, userSpace) {
  const us = String(userSpace || 'default');
  if (typeof key === 'string') {
    if (key === us) return true;
    if (key.startsWith(`${us}::`)) return true;
    if (table === 'settings') {
      const m = PREFIXED_SETTINGS_RE.exec(key);
      if (m) return m[2] === us;
    }
  }
  if (value && typeof value === 'object') {
    if (value.userSpace === us) return true;
    if (value.scope && value.scope.userSpace === us) return true;
  }
  return false;
}

function stripEmbeddedMediaDeep(value, depth = 0) {
  if (depth > 12 || value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => stripEmbeddedMediaDeep(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === 'portraitGallery' || k === 'backupOriginals') {
      out[k] = [];
      continue;
    }
    if (typeof v === 'string' && /^data:image\//i.test(v)) continue;
    out[k] = stripEmbeddedMediaDeep(v, depth + 1);
  }
  return out;
}

function isPrivateChronicle(value) {
  if (!value || typeof value !== 'object') return false;
  return (
    value.visibility === 'private' ||
    value.scope === 'private' ||
    value.isPrivate === true ||
    value.privacy === 'private'
  );
}

function extractRequiredCards(tablesObj) {
  const cards = new Set();
  for (const tableName of ['bindings', 'ledgers', 'bonds', 'chronicles', 'events']) {
    const rows = Array.isArray(tablesObj[tableName]) ? tablesObj[tableName] : [];
    for (const row of rows) {
      const v = row?.value;
      const cid = v?.cardId || v?.scope?.cardId || null;
      if (typeof cid === 'string' && cid.trim() && cid !== 'generic') {
        cards.add(cid.trim());
      }
    }
  }
  return Array.from(cards).sort();
}

function bytesFromBase64(b64) {
  const clean = String(b64 || '').trim();
  if (!clean) return new Uint8Array(0);
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const bin = globalThis.atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function base64FromBytes(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(arr).toString('base64');
  }
  let s = '';
  for (let i = 0; i < arr.length; i += 1) s += String.fromCharCode(arr[i]);
  return globalThis.btoa(s);
}

export function describeFullBackupScope({ includeMedia = true, includePrivate = true } = {}) {
  const isPartial = !includeMedia || !includePrivate;
  return {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    isPartial,
    includedTables: [...STORE_NAMES],
    includeMedia: Boolean(includeMedia),
    includePrivate: Boolean(includePrivate),
    excluded: [
      'secrets',
      'apiKeys',
      'hostChatHistory',
      'otherExtensions',
      'reconstructableCache',
    ],
    summary: isPartial
      ? '新版部分插件备份（已排除媒体或私密卷宗；绝不含 API 密钥、其他扩展与酒馆原始聊天）。'
      : '新版完整插件备份（包含全部 13 张插件数据表与已选媒体原件；绝不含 API 密钥、其他扩展与酒馆原始聊天）。',
  };
}

async function readTableEntries(store, table) {
  if (typeof store.driver.getAllEntries === 'function') {
    return store.driver.getAllEntries(table);
  }
  const all = await store.driver.getAll(table);
  return all.map((v, i) => ({ key: v?._pk || v?.id || `${store.userSpace}::row_${i}`, value: v }));
}

async function captureStoreSnapshot(store) {
  const snap = {};
  for (const table of STORE_NAMES) {
    const entries = await readTableEntries(store, table);
    snap[table] = entries
      .filter((e) => belongsToUserSpace(table, e.key, e.value, store.userSpace))
      .sort((a, b) => String(a.key).localeCompare(String(b.key)));
  }
  return snap;
}

async function applySnapshotToStore(store, snapshot, { clearExisting = true } = {}) {
  if (clearExisting) {
    for (const table of STORE_NAMES) {
      const existing = await readTableEntries(store, table);
      for (const row of existing) {
        if (belongsToUserSpace(table, row.key, row.value, store.userSpace)) {
          await store.driver.delete(table, row.key);
        }
      }
    }
  }
  for (const table of STORE_NAMES) {
    const rows = Array.isArray(snapshot[table]) ? snapshot[table] : [];
    for (const row of rows) {
      await store.driver.put(table, row.key, deepClone(row.value));
    }
  }
}

/**
 * 导出新版完整插件备份（jinhe-plugin-backup, backupVersion: 1）
 */
export async function exportFullBackup(
  store,
  { includeMedia = true, includePrivate = true, mediaAssets = [], maxBytes = 50 * 1024 * 1024 } = {},
) {
  if (!store || !store.driver) {
    return { ok: false, error: { code: 'INVALID_STORE', message: '缺少有效存储实例' } };
  }
  const originalsKey = store.userSpace + '::backupOriginals';
  const originals = includeMedia ? (await store.driver.get('settings',originalsKey))?.assets || [] : [];
  const collected = new Map(originals.map(a=>[a.id,a]));
  for (const item of includeMedia ? (await store.getSettings()).portraitGallery || [] : []) {
    const embedded = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i.exec(item.imageUrl || '');
    if (embedded && item.id) collected.set(item.id,{id:item.id,name:item.subjectName,mimeType:embedded[1],bytesBase64:embedded[2]});
  }
  for (const asset of mediaAssets || []) if (asset?.id) collected.set(asset.id, asset);
  mediaAssets = Array.from(collected.values());
  const secretStats = { stripped: 0 };
  const tables = {};
  const tableStats = {};

  for (const table of STORE_NAMES) {
    const rawEntries = await readTableEntries(store, table);
    if (table === 'ledgers' && rawEntries.some(r=>r.value?.userSpace === store.userSpace && r.value?.r7Owner)) {
      return {ok:false,error:{code:'REMOTE_LEDGER',message:'存在服务端账本或待确认的迁移，请先回迁再完整备份。'}};
    }
    const filtered = rawEntries
      .filter(row=> table !== 'settings' || row.key !== originalsKey)
      .filter((row) => belongsToUserSpace(table, row.key, row.value, store.userSpace))
      .filter((row) => {
        if (!includePrivate) {
          if (table === 'chronicles' && isPrivateChronicle(row.value)) return false;
          if (table === 'settings' && /^(visit|dossier)::/i.test(String(row.key))) return false;
        }
        if (!includeMedia && table === 'settings' && /^illust::/i.test(String(row.key))) {
          return false;
        }
        return true;
      })
      .map((row) => {
        let cleanVal = stripSecretsDeep(row.value, secretStats);
        if (!includeMedia && table === 'settings') {
          cleanVal = stripEmbeddedMediaDeep(cleanVal);
        }
        return { key: String(row.key), value: cleanVal };
      })
      .sort((a, b) => a.key.localeCompare(b.key));

    tables[table] = filtered;
    const canonical = toCanonicalJson(filtered);
    const hash = await sha256Hex(utf8ToBytes(canonical));
    tableStats[table] = { count: filtered.length, sha256: hash };
  }

  const media = {};
  const mediaShaList = [];
  let mediaTotalBytes = 0;

  if (includeMedia && Array.isArray(mediaAssets)) {
    for (const asset of mediaAssets) {
      if (!asset || !asset.id) continue;
      const id = String(asset.id).trim();
      if (!id || UNSAFE_KEY_RE.test(id)) continue;
      const bytes =
        asset.bytes instanceof Uint8Array
          ? asset.bytes
          : typeof asset.bytesBase64 === 'string'
            ? bytesFromBase64(asset.bytesBase64)
            : utf8ToBytes(String(asset.content || ''));
      const digest = await sha256Hex(bytes);
      media[id] = {
        id,
        name: String(asset.name || id).slice(0, 80),
        mimeType: String(asset.mimeType || 'application/octet-stream').slice(0, 64),
        sizeBytes: bytes.length,
        sha256: digest,
        bytesBase64: base64FromBytes(bytes),
      };
      mediaShaList.push({ id, sha256: digest });
      mediaTotalBytes += bytes.length;
    }
  }

  const tablesSha256 = await sha256Hex(utf8ToBytes(toCanonicalJson(tables)));
  const mediaSha256 = await sha256Hex(utf8ToBytes(toCanonicalJson(media)));
  const isPartial = !includeMedia || !includePrivate;

  const manifest = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    userSpace: store.userSpace,
    dbName: IDB_NAME,
    dbVersion: IDB_VERSION,
    consistencyVersion: Date.now(),
    isPartial,
    includeMedia: Boolean(includeMedia),
    includePrivate: Boolean(includePrivate),
    includedTables: [...STORE_NAMES],
    tableStats,
    mediaStats: {
      count: Object.keys(media).length,
      totalBytes: mediaTotalBytes,
      sha256List: mediaShaList.sort((a, b) => a.id.localeCompare(b.id)),
    },
    excluded: [
      'secrets',
      'apiKeys',
      'hostChatHistory',
      'otherExtensions',
      'reconstructableCache',
      ...(!includePrivate ? ['privateChronicles', 'privateVisits', 'privateDossiers'] : []),
      ...(!includeMedia ? ['media', 'portraitGallery', 'floorIllustrations'] : []),
    ],
    strippedSecretsCount: secretStats.stripped,
    requiredCards: extractRequiredCards(tables),
  };

  const bundle = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    manifest,
    tables,
    media,
    checksums: {
      tablesSha256,
      mediaSha256,
      packageSha256: '',
    },
  };

  manifest.totalBytes = utf8ToBytes(JSON.stringify(bundle)).length;
  const packageSha256 = await sha256Hex(
    utf8ToBytes(toCanonicalJson({ manifest, tablesSha256, mediaSha256 })),
  );
  bundle.checksums.packageSha256 = packageSha256;
  const finalBytes = utf8ToBytes(JSON.stringify(bundle)).length;
  if (Number.isFinite(maxBytes) && maxBytes > 0 && finalBytes > maxBytes) {
    return {
      ok: false,
      error: {
        code: 'BACKUP_TOO_LARGE',
        message: `备份体积超限（${finalBytes} 字节，上限 ${maxBytes} 字节），请取消勾选媒体原件或清理大图后再导出`,
        totalBytes: finalBytes,
        maxBytes,
      },
    };
  }

  return { ok: true, data: bundle };
}

/**
 * 只读检查与恢复预览（绝不写入目标库）
 */
export async function inspectFullBackup(
  bundle,
  { knownChatKeys = null, maxBytes = 50 * 1024 * 1024, maxRecords = 200000 } = {},
) {
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    return { ok: false, error: { code: 'INVALID_BACKUP', message: '备份包格式无效，必须为对象' } };
  }
  if (bundle.format !== BACKUP_FORMAT) {
    return { ok: false, error: { code: 'INVALID_BACKUP_FORMAT', message: `不支持的备份容器格式：${bundle.format}` } };
  }
  const ver = Number(bundle.backupVersion);
  if (!Number.isInteger(ver) || ver !== BACKUP_VERSION) {
    return {
      ok: false,
      error: {
        code: 'UNSUPPORTED_BACKUP_VERSION',
        message: `不支持的备份版本：${bundle.backupVersion}（当前仅支持 v${BACKUP_VERSION}）`,
      },
    };
  }
  const rawSize = utf8ToBytes(JSON.stringify(bundle)).length;
  if (rawSize > maxBytes) {
    return { ok: false, error: { code: 'BACKUP_TOO_LARGE', message: `备份体积超限（${rawSize} 字节）` } };
  }
  if (!bundle.manifest || !bundle.tables || typeof bundle.tables !== 'object' || !bundle.checksums) {
    return { ok: false, error: { code: 'INCOMPLETE_BACKUP', message: '备份包缺少 manifest、tables 或 checksums' } };
  }

  // 1. 校验每张必需表存在、键安全、数量与表级散列一致
  let totalRecords = 0;
  const tableCounts = {};
  const invalidStones = [];
  const pendingRebindChats = [];
  const knownChatSet = Array.isArray(knownChatKeys) ? new Set(knownChatKeys.map(String)) : null;

  for (const table of STORE_NAMES) {
    if (!Object.prototype.hasOwnProperty.call(bundle.tables, table) || !Array.isArray(bundle.tables[table])) {
      return { ok: false, error: { code: 'MISSING_TABLE', message: `备份包缺少数据表：${table}` } };
    }
    const rows = bundle.tables[table];
    totalRecords += rows.length;
    if (totalRecords > maxRecords) {
      return { ok: false, error: { code: 'TOO_MANY_RECORDS', message: '备份记录数超过安全上限' } };
    }
    for (const row of rows) {
      if (!row || typeof row.key !== 'string' || UNSAFE_KEY_RE.test(row.key)) {
        return { ok: false, error: { code: 'UNSAFE_KEY', message: `检测到非法或越界键名（表 ${table}）` } };
      }
      if (table === 'stones' && row.value?.code) {
        const decoded = await decodeStoneV1(row.value.code);
        if (!decoded.ok) {
          invalidStones.push({ key: row.key, code: decoded.error?.code || 'INVALID_STONE' });
        } else {
          if (row.value.sha256 && row.value.sha256 !== decoded.data.sha256) {
            invalidStones.push({ key: row.key, code: 'STONE_HASH_MISMATCH' });
          } else if (row.value.stone && toCanonicalJson(row.value.stone) !== toCanonicalJson(decoded.data.stone)) {
            invalidStones.push({ key: row.key, code: 'STONE_PAYLOAD_MISMATCH' });
          }
        }
      }
      if (table === 'bindings' && knownChatSet && row.value?.chatKey) {
        if (!knownChatSet.has(String(row.value.chatKey))) {
          pendingRebindChats.push({
            cardId: row.value.cardId || null,
            chatKey: row.value.chatKey,
            branchKey: row.value.branchKey || 'b.main',
          });
        }
      }
    }

    const expectedStat = bundle.manifest.tableStats?.[table];
    if (!expectedStat || expectedStat.count !== rows.length) {
      return {
        ok: false,
        error: { code: 'TABLE_COUNT_MISMATCH', message: `表 ${table} 条目数与清单不一致` },
      };
    }
    const actualHash = await sha256Hex(utf8ToBytes(toCanonicalJson(rows)));
    if (actualHash !== expectedStat.sha256) {
      return {
        ok: false,
        error: { code: 'TABLE_CHECKSUM_MISMATCH', message: `表 ${table} 内容散列校验失败（可能已损坏）` },
      };
    }
    tableCounts[table] = rows.length;
  }

  if (invalidStones.length > 0) {
    return {
      ok: false,
      error: { code: 'CORRUPTED_STONE', message: `发现 ${invalidStones.length} 枚损坏或非法石碑` },
    };
  }

  // 2. 校验媒体原件散列与键名安全
  const mediaObj = bundle.media && typeof bundle.media === 'object' ? bundle.media : {};
  const mediaVerified = [];
  for (const [id, asset] of Object.entries(mediaObj)) {
    if (UNSAFE_KEY_RE.test(id) || !asset || typeof asset !== 'object') {
      return { ok: false, error: { code: 'UNSAFE_MEDIA_KEY', message: `非法媒体键名：${id}` } };
    }
    let bytes;
    try {
      bytes = bytesFromBase64(asset.bytesBase64 || '');
    } catch {
      return {
        ok: false,
        error: {
          code: 'MEDIA_CHECKSUM_MISMATCH',
          message: `媒体文件 ${id} Base64 编码损坏`,
        },
      };
    }
    const actualSha = await sha256Hex(bytes);
    if (!asset.sha256 || actualSha !== asset.sha256) {
      return {
        ok: false,
        error: {
          code: 'MEDIA_CHECKSUM_MISMATCH',
          message: `媒体文件 ${id} 散列校验失败（文件已损坏）`,
        },
      };
    }
    mediaVerified.push({ id, sha256: actualSha, sizeBytes: bytes.length });
  }

  // 3. 校验整包表散列、媒体散列与整包清单散列
  const actualTablesSha = await sha256Hex(utf8ToBytes(toCanonicalJson(bundle.tables)));
  if (actualTablesSha !== bundle.checksums.tablesSha256) {
    return { ok: false, error: { code: 'TABLES_DIGEST_MISMATCH', message: '全表汇总散列校验失败' } };
  }
  const actualMediaSha = await sha256Hex(utf8ToBytes(toCanonicalJson(mediaObj)));
  if (actualMediaSha !== bundle.checksums.mediaSha256) {
    return { ok: false, error: { code: 'MEDIA_DIGEST_MISMATCH', message: '媒体汇总散列校验失败' } };
  }
  if (typeof bundle.checksums.packageSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(bundle.checksums.packageSha256)) {
    return { ok: false, error: { code: 'PACKAGE_DIGEST_MISSING', message: '整包清单散列缺失或格式无效，已拒绝导入' } };
  }
  const actualPkgSha = await sha256Hex(
    utf8ToBytes(
      toCanonicalJson({
        manifest: bundle.manifest,
        tablesSha256: actualTablesSha,
        mediaSha256: actualMediaSha,
      }),
    ),
  );
  if (actualPkgSha !== bundle.checksums.packageSha256.toLowerCase()) {
    // 兼容旧版导出先算 packageSha256 后回填 totalBytes 的备份包
    const legacyManifest = { ...bundle.manifest, totalBytes: 0 };
    const legacyPkgSha = await sha256Hex(
      utf8ToBytes(
        toCanonicalJson({
          manifest: legacyManifest,
          tablesSha256: actualTablesSha,
          mediaSha256: actualMediaSha,
        }),
      ),
    );
    if (legacyPkgSha !== bundle.checksums.packageSha256.toLowerCase()) {
      return { ok: false, error: { code: 'PACKAGE_DIGEST_MISMATCH', message: '整包清单散列校验失败（文件可能已被篡改）' } };
    }
  }

  return {
    ok: true,
    data: {
      format: BACKUP_FORMAT,
      backupVersion: ver,
      isPartial: Boolean(bundle.manifest.isPartial),
      sourceUserSpace: bundle.manifest.userSpace,
      tableCounts,
      totalRecords,
      mediaCount: mediaVerified.length,
      mediaVerified,
      pendingRebindChats,
      requiredCards: bundle.manifest.requiredCards || [],
      estimatedBytes: rawSize,
    },
  };
}

function rewriteKeyForUserSpace(key, fromUserSpace, toUserSpace) {
  const src = String(fromUserSpace || 'default');
  const dst = String(toUserSpace || 'default');
  if (src === dst) return key;
  if (key === src) return dst;
  if (key.startsWith(`${src}::`)) return `${dst}::${key.slice(src.length + 2)}`;
  const m = PREFIXED_SETTINGS_RE.exec(key);
  if (m && m[2] === src) {
    return `${m[1]}::${dst}::${key.slice(m[0].length)}`;
  }
  return key;
}

function rewriteValueForUserSpace(value, fromUserSpace, toUserSpace) {
  const cloned = deepClone(value);
  const src = String(fromUserSpace || 'default');
  const dst = String(toUserSpace || 'default');
  if (!cloned || typeof cloned !== 'object' || src === dst) return cloned;
  if (cloned.userSpace === src) cloned.userSpace = dst;
  if (cloned.scope && cloned.scope.userSpace === src) cloned.scope.userSpace = dst;
  return cloned;
}

/**
 * 在目标库执行受控暂存恢复：
 * - 先只读校验；
 * - 记录恢复前快照；
 * - 遇到空间不足、标签页阻塞或中途中断时自动回退至恢复前快照，源库保持完好可读；
 * - 找不到对应聊天的绑定保持 pending_rebind，绝不强行覆写原聊天。
 */
export async function restoreFullBackup(
  store,
  bundle,
  {
    knownChatKeys = null,
    simulateQuotaError = false,
    simulateBlocked = false,
    simulateInterruptAtTable = null,
  } = {},
) {
  if (!store || !store.driver) {
    return { ok: false, error: { code: 'INVALID_STORE', message: '缺少目标存储实例' } };
  }
  if (simulateBlocked) {
    return {
      ok: false,
      error: {
        code: 'STORAGE_BLOCKED',
        message: '检测到另一标签页正在占用数据库，请关闭其他标签页后再恢复（源库未修改）。',
      },
    };
  }

  const inspected = await inspectFullBackup(bundle, { knownChatKeys });
  if (!inspected.ok) return inspected;

  const preRestoreSnapshot = await captureStoreSnapshot(store);
  if (preRestoreSnapshot.ledgers?.some(r=>r.value?.r7Owner) || bundle.tables.ledgers.some(r=>r.value?.r7Owner)) {
    return {ok:false,error:{code:'REMOTE_LEDGER',message:'请先处理远程账本，禁止覆盖迁移中的数据。'}};
  }
  const srcUserSpace = bundle.manifest.userSpace || 'default';
  const dstUserSpace = store.userSpace || 'default';
  const knownChatSet = Array.isArray(knownChatKeys) ? new Set(knownChatKeys.map(String)) : null;

  // 构建暂存区数据（剥离秘密 + 规范化用户空间 + 标记待绑定聊天）
  const staged = {};
  const secretStats = { stripped: 0 };
  let pendingRebindCount = 0;

  for (const table of STORE_NAMES) {
    const rows = bundle.tables[table] || [];
    staged[table] = rows.map((row) => {
      const nextKey = rewriteKeyForUserSpace(row.key, srcUserSpace, dstUserSpace);
      const cleanVal = stripSecretsDeep(
        rewriteValueForUserSpace(row.value, srcUserSpace, dstUserSpace),
        secretStats,
      );
      if (table === 'bindings' && knownChatSet && cleanVal?.chatKey && !knownChatSet.has(String(cleanVal.chatKey))) {
        cleanVal.rebindStatus = 'pending_rebind';
        pendingRebindCount += 1;
      }
      return { key: nextKey, value: cleanVal };
    });
  }

  try {
    for (const [table, rows] of Object.entries(staged)) {
      if (rows.some((r) => !belongsToUserSpace(table, r.key, r.value, dstUserSpace) || (r.value?.userSpace && r.value.userSpace !== dstUserSpace))) {
        return { ok: false, error: { code: 'SCOPE_MISMATCH', message: '备份含其他用户的记录，未写入' } };
      }
    }
    // 清空当前用户空间旧数据并按表写入暂存数据
    for (const table of STORE_NAMES) {
      const existing = await readTableEntries(store, table);
      for (const row of existing) {
        if (belongsToUserSpace(table, row.key, row.value, dstUserSpace)) {
          await store.driver.delete(table, row.key);
        }
      }
    }

    for (const table of STORE_NAMES) {
      if (simulateInterruptAtTable && simulateInterruptAtTable === table) {
        const err = new Error('MIGRATION_INTERRUPTED');
        err.code = 'MIGRATION_INTERRUPTED';
        throw err;
      }
      if (simulateQuotaError) {
        const err = new Error('STORAGE_QUOTA_EXCEEDED');
        err.code = 'STORAGE_QUOTA_EXCEEDED';
        throw err;
      }
      for (const row of staged[table]) {
        await store.driver.put(table, row.key, deepClone(row.value));
      }
    }

    // 写入后逐表核对条数
    const verifiedCounts = {};
    for (const table of STORE_NAMES) {
      const after = (await readTableEntries(store, table)).filter((r) =>
        belongsToUserSpace(table, r.key, r.value, dstUserSpace),
      );
      if (after.length !== staged[table].length) {
        const err = new Error('POST_RESTORE_COUNT_MISMATCH');
        err.code = 'POST_RESTORE_COUNT_MISMATCH';
        throw err;
      }
      verifiedCounts[table] = after.length;
    }
    const restored = [];
    if (inspected.data.mediaCount) {
      const key = dstUserSpace + '::backupOriginals';
      const assets = Object.values(bundle.media).map((a) => ({
        id: String(a.id || ''),
        name: String(a.name || a.id || '').slice(0, 80),
        mimeType: String(a.mimeType || a.mime || 'application/octet-stream').slice(0, 64),
        sizeBytes: Number(a.sizeBytes || 0),
        sha256: String(a.sha256 || ''),
        bytesBase64: String(a.bytesBase64 || ''),
      }));
      await store.driver.put('settings', key, { userSpace: dstUserSpace, assets });
      const readback = await store.driver.get('settings', key);
      for (const asset of readback?.assets || []) {
        const bytes = bytesFromBase64(asset.bytesBase64);
        const sha256 = await sha256Hex(bytes);
        if (sha256 !== bundle.media[asset.id]?.sha256) throw new Error('MEDIA_VERIFY_FAILED');
        restored.push({ id: asset.id, sha256, sizeBytes: bytes.length });
      }
      if (restored.length !== inspected.data.mediaCount) throw new Error('MEDIA_RESTORE_INCOMPLETE');
    }

    return {
      ok: true,
      data: {
        format: BACKUP_FORMAT,
        backupVersion: BACKUP_VERSION,
        isFullRestore: !bundle.manifest.isPartial,
        tableCounts: verifiedCounts,
        mediaRestored: restored,
        pendingRebindCount,
        strippedSecretsCount: secretStats.stripped,
        rollbackAvailable: true,
        async rollback() {
          await applySnapshotToStore(store, preRestoreSnapshot, { clearExisting: true });
          return { ok: true };
        },
      },
    };
  } catch (err) {
    // 任何中途失败均立即回退到恢复前快照，保证源库完整可读
    let rolledBack = false;
    try {
      await applySnapshotToStore(store, preRestoreSnapshot, { clearExisting: true });
      rolledBack = true;
    } catch {
      rolledBack = false;
    }
    const isQuota = err?.name === 'QuotaExceededError' || err?.code === 22 || err?.code === 'STORAGE_QUOTA_EXCEEDED';
    const code = isQuota ? 'STORAGE_QUOTA_EXCEEDED' : typeof err?.code === 'string' && err.code ? err.code : 'RESTORE_FAILED';
    return {
      ok: false,
      error: {
        code,
        message: rolledBack
          ? `恢复未完成（${code}），已自动回退至恢复前快照，源库数据完整可读。`
          : `恢复未完成（${code}），且自动回滚时存储空间不足，请释放浏览器存储后重新导入备份。`,
        rolledBack,
      },
    };
  }
}
