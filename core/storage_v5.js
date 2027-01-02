/**
 * 金河宇宙 OS 7.0 · 方案 B 数据库受控升级（IDB v4 → v5）、按域分区与声明准入层（S1.3）
 *
 * 设计原则：
 * 1. 单库受控升版：沿用 jinhe-universe-os-v1，完整保留既有 13 张表、旧石碑 JH1 v1 与旧会话键；
 * 2. 五步安全状态机：只读预检 → 升级前强制完整备份 → 升版建 6 张新域表 → 逐表核验 → 激活 / 故障自动回滚；
 * 3. 新域物理隔离：按 userSpace::cardId::chatKey::branchKey::recordId 分区，支持前缀分页与删档孤立清理；
 * 4. 声明兼容与保守任务注册：100% 兼容旧版声明 v1 / runtimeV4.version === 1；新模块缺字段时绝不注册任务。
 */

import { parseCardDeclaration } from './registry.js';

let _backupV4Promise = null;
function loadBackupV4() {
  if (!_backupV4Promise) _backupV4Promise = import('./backup_v4.js');
  return _backupV4Promise;
}
import {
  ALL_V5_STORES,
  DEFAULT_BRANCH_KEY,
  IDB_NAME,
  IDB_V5_VERSION,
  IDB_VERSION,
  STORE_NAMES,
  V5_EXTRA_STORES,
} from './store.js';

export const V5_PARTITION_TABLES = Object.freeze({
  phoneMessages: 'phone_messages',
  calendarClocks: 'calendar_clocks',
  socialIdentities: 'social_identities',
  divinationCharts: 'divination_charts',
  dlcPackages: 'dlc_packages',
  migrationJournal: 'migration_journal',
});

const UNSAFE_SEG_RE = /(?:^__proto__$|^constructor$|^prototype$|\.\.\/|\.\.\\|[\x00-\x1f])/;

function sanitizeSeg(value, fallback = 'default') {
  const s = String(value ?? '').trim();
  if (!s || UNSAFE_SEG_RE.test(s)) return fallback;
  return s.replaceAll('::', '_').slice(0, 120);
}

export function buildPartitionKey({
  userSpace = 'default',
  cardId = 'generic',
  chatKey = 'default',
  branchKey = DEFAULT_BRANCH_KEY,
  recordId = '',
} = {}) {
  const us = sanitizeSeg(userSpace, 'default');
  const cid = sanitizeSeg(cardId, 'generic');
  const ckey = sanitizeSeg(chatKey, 'default');
  const bkey = sanitizeSeg(branchKey, DEFAULT_BRANCH_KEY);
  const rid = sanitizeSeg(recordId, '');
  if (!rid) return `${us}::${cid}::${ckey}::${bkey}::`;
  return `${us}::${cid}::${ckey}::${bkey}::${rid}`;
}

async function countCoreTables(store) {
  const counts = {};
  for (const table of STORE_NAMES) {
    const entries =
      typeof store.driver.getAllEntries === 'function'
        ? await store.driver.getAllEntries(table)
        : (await store.driver.getAll(table)).map((v, i) => ({ key: String(i), value: v }));
    counts[table] = entries.length;
  }
  return counts;
}

/**
 * 方案 B 只读预检：绝不修改任何数据，检查现有 13 表健康状态、石碑可读性与当前版本
 */
export async function preflightUpgradeToV5(store) {
  if (!store || !store.driver) {
    return { ok: false, error: { code: 'INVALID_STORE', message: '缺少有效存储实例' } };
  }
  const counts = await countCoreTables(store);
  const currentVersion = typeof store.getSchemaVersion === 'function' ? store.getSchemaVersion() : IDB_VERSION;
  const missingV5Tables = V5_EXTRA_STORES.filter((t) => !(typeof store.hasStoreTable === 'function' && store.hasStoreTable(t)));

  // 试跑只读备份体检，提前发现远程账本或损坏石碑
  const { exportFullBackup, inspectFullBackup } = await loadBackupV4();
  const dryBackup = await exportFullBackup(store, { includeMedia: true, includePrivate: true });
  if (!dryBackup.ok) {
    return {
      ok: false,
      error: {
        code: dryBackup.error?.code || 'PREFLIGHT_BACKUP_FAILED',
        message: dryBackup.error?.message || '升级前预检备份失败，已中止升版',
      },
      data: {
        dbName: IDB_NAME,
        currentVersion,
        targetVersion: IDB_V5_VERSION,
        coreTableCounts: counts,
        missingV5Tables,
      },
    };
  }
  const inspect = await inspectFullBackup(dryBackup.data);
  if (!inspect.ok) {
    return {
      ok: false,
      error: {
        code: inspect.error?.code || 'PREFLIGHT_INSPECT_FAILED',
        message: inspect.error?.message || '升级前数据一致性体检未通过，已中止升版',
      },
    };
  }

  return {
    ok: true,
    data: {
      dbName: IDB_NAME,
      currentVersion,
      targetVersion: IDB_V5_VERSION,
      alreadyUpgraded: currentVersion >= IDB_V5_VERSION && missingV5Tables.length === 0,
      coreTablesCount: STORE_NAMES.length,
      extraTablesCount: V5_EXTRA_STORES.length,
      totalTargetTablesCount: ALL_V5_STORES.length,
      coreTableCounts: counts,
      missingV5Tables,
      backupPackageSha256: dryBackup.data.checksums.packageSha256,
      backupTotalBytes: dryBackup.data.manifest.totalBytes,
    },
  };
}

/**
 * 方案 B 受控升版五步状态机：
 * 1. preflight（只读预检）
 * 2. backup（升级前强制生成完整备份快照）
 * 3. upgrade_schema（建 6 张 OS 7.0 新域表，旧 13 表零改动）
 * 4. verify（逐表核对旧 13 表条数与散列零损）
 * 5. activate（写入 migration_journal 激活标记；任意步骤出错自动回滚并保留旧库可读）
 */
export async function runControlledUpgradeToV5({
  store,
  inspectOnly = false,
  injectFailureAt = null,
} = {}) {
  const pre = await preflightUpgradeToV5(store);
  if (!pre.ok) return pre;
  if (inspectOnly) {
    return {
      ok: true,
      data: {
        status: 'PREFLIGHT_OK',
        ...pre.data,
      },
    };
  }

  // Step 2: 升级前强制生成完整备份快照（带 SHA-256 校验和）
  const { exportFullBackup, restoreFullBackup } = await loadBackupV4();
  const backupRes = await exportFullBackup(store, { includeMedia: true, includePrivate: true });
  if (!backupRes.ok) {
    return {
      ok: false,
      error: {
        code: backupRes.error?.code || 'PRE_UPGRADE_BACKUP_FAILED',
        message: backupRes.error?.message || '升级前强制备份失败，未对数据库做任何改动',
      },
    };
  }
  const preBackup = backupRes.data;
  const preCounts = pre.data.coreTableCounts;
  const preSha = preBackup.checksums.tablesSha256;
  const steps = ['preflight', 'backup'];

  const rollbackToPreBackup = async (stage, err) => {
    let rollbackOk = false;
    let rollbackError = null;
    try {
      const restored = await restoreFullBackup(store, preBackup, { mode: 'replace' });
      rollbackOk = Boolean(restored?.ok);
      if (!rollbackOk) rollbackError = restored?.error?.message || 'RESTORE_FAILED';
    } catch (rbErr) {
      rollbackError = rbErr instanceof Error ? rbErr.message : String(rbErr);
    }
    return {
      ok: false,
      error: {
        code: 'UPGRADE_ROLLED_BACK',
        stage,
        message: err instanceof Error ? err.message : String(err || '升版异常，已自动回滚'),
        rollbackOk,
        rollbackError,
      },
      data: {
        status: 'ROLLED_BACK',
        steps,
        backupPackageSha256: preBackup.checksums.packageSha256,
        preBackup,
      },
    };
  };

  // Step 3: 受控建表升版到 v5
  try {
    if (injectFailureAt === 'upgrade_schema') {
      throw new Error('INJECTED_UPGRADE_SCHEMA_FAILURE');
    }
    const up = await store.ensureV5Stores();
    if (!up?.ok) {
      throw new Error(up?.error?.message || 'ENSURE_V5_STORES_FAILED');
    }
    steps.push('upgrade_schema');
  } catch (err) {
    return rollbackToPreBackup('upgrade_schema', err);
  }

  // Step 4: 逐表校验旧 13 表条数与表级散列完全一致，且 6 张新表全部就绪
  try {
    if (injectFailureAt === 'verify') {
      throw new Error('INJECTED_VERIFY_FAILURE');
    }
    const postCounts = await countCoreTables(store);
    for (const table of STORE_NAMES) {
      if (postCounts[table] !== preCounts[table]) {
        throw new Error(`CORE_TABLE_COUNT_MISMATCH:${table}:${preCounts[table]}->${postCounts[table]}`);
      }
    }
    const postCheck = await exportFullBackup(store, { includeMedia: true, includePrivate: true });
    if (!postCheck.ok || postCheck.data.checksums.tablesSha256 !== preSha) {
      throw new Error('CORE_TABLES_SHA256_MISMATCH_AFTER_UPGRADE');
    }
    for (const extra of V5_EXTRA_STORES) {
      if (!store.hasStoreTable(extra)) {
        throw new Error(`MISSING_V5_STORE_AFTER_UPGRADE:${extra}`);
      }
    }
    steps.push('verify');
  } catch (err) {
    return rollbackToPreBackup('verify', err);
  }

  // Step 5: 写入 migration_journal 激活记录
  const activationRecord = {
    schema: 'jinhe.storage_migration.v5',
    dbName: IDB_NAME,
    fromVersion: pre.data.currentVersion,
    activeSchemaVersion: IDB_V5_VERSION,
    upgradedAt: new Date().toISOString(),
    coreTables: [...STORE_NAMES],
    extraTables: [...V5_EXTRA_STORES],
    preBackupPackageSha256: preBackup.checksums.packageSha256,
    preBackupTablesSha256: preSha,
    coreTableCounts: preCounts,
  };
  const journalKey = `${sanitizeSeg(store.userSpace, 'default')}::active_schema`;
  await store.driver.put('migration_journal', journalKey, activationRecord);
  steps.push('activate');

  return {
    ok: true,
    data: {
      status: 'ACTIVATED',
      steps,
      schemaVersion: store.getSchemaVersion(),
      activationRecord,
      preBackup,
    },
  };
}

/**
 * 为已升版到 v5 的库提供按域分区读写与单局孤立数据清理
 */
export function createV5DomainPartitions(store) {
  function resolveTable(domain) {
    if (V5_EXTRA_STORES.includes(domain)) return domain;
    return V5_PARTITION_TABLES[domain] || null;
  }

  function ensureReady(table) {
    if (!table) {
      return { ok: false, error: { code: 'UNKNOWN_PARTITION', message: '未知的新域分区表' } };
    }
    if (!store?.hasStoreTable?.(table)) {
      return { ok: false, error: { code: 'UPGRADE_REQUIRED', message: `数据库尚未升版至 v5（缺少表 ${table}）` } };
    }
    return { ok: true };
  }

  async function put(domain, { cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, recordId, value } = {}) {
    const table = resolveTable(domain);
    const guard = ensureReady(table);
    if (!guard.ok) return guard;
    if (!recordId) {
      return { ok: false, error: { code: 'MISSING_RECORD_ID', message: '缺少记录编号 recordId' } };
    }
    const pk = buildPartitionKey({
      userSpace: store.userSpace,
      cardId,
      chatKey,
      branchKey,
      recordId,
    });
    const payload = {
      ...(value && typeof value === 'object' ? value : { value }),
      _scope: {
        userSpace: store.userSpace,
        cardId: sanitizeSeg(cardId, 'generic'),
        chatKey: sanitizeSeg(chatKey, 'default'),
        branchKey: sanitizeSeg(branchKey, DEFAULT_BRANCH_KEY),
        recordId: sanitizeSeg(recordId, 'rec'),
      },
      updatedAt: Date.now(),
    };
    await store.driver.put(table, pk, payload);
    return { ok: true, data: { key: pk, record: payload } };
  }

  async function get(domain, { cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, recordId } = {}) {
    const table = resolveTable(domain);
    const guard = ensureReady(table);
    if (!guard.ok) return guard;
    const pk = buildPartitionKey({
      userSpace: store.userSpace,
      cardId,
      chatKey,
      branchKey,
      recordId,
    });
    const rec = await store.driver.get(table, pk);
    return { ok: true, data: rec };
  }

  async function list(domain, { cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, offset = 0, limit = 50 } = {}) {
    const table = resolveTable(domain);
    const guard = ensureReady(table);
    if (!guard.ok) return guard;
    const prefix = buildPartitionKey({
      userSpace: store.userSpace,
      cardId,
      chatKey,
      branchKey,
      recordId: '',
    });
    const all = await store.driver.getAllEntries(table);
    const matched = all
      .filter((e) => typeof e.key === 'string' && e.key.startsWith(prefix))
      .sort((a, b) => (Number(a.value?.updatedAt) || 0) - (Number(b.value?.updatedAt) || 0));
    const safeOffset = Math.max(0, Number(offset) || 0);
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const items = matched.slice(safeOffset, safeOffset + safeLimit).map((e) => ({
      key: e.key,
      ...e.value,
    }));
    return {
      ok: true,
      data: {
        total: matched.length,
        offset: safeOffset,
        limit: safeLimit,
        items,
      },
    };
  }

  async function remove(domain, { cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, recordId } = {}) {
    const table = resolveTable(domain);
    const guard = ensureReady(table);
    if (!guard.ok) return guard;
    const pk = buildPartitionKey({
      userSpace: store.userSpace,
      cardId,
      chatKey,
      branchKey,
      recordId,
    });
    await store.driver.delete(table, pk);
    return { ok: true, data: { deletedKey: pk } };
  }

  async function purgeSessionScope({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY } = {}) {
    const prefix = buildPartitionKey({
      userSpace: store.userSpace,
      cardId,
      chatKey,
      branchKey,
      recordId: '',
    });
    const removedByTable = {};
    for (const table of V5_EXTRA_STORES) {
      if (table === 'migration_journal' || !store?.hasStoreTable?.(table)) continue;
      const entries = await store.driver.getAllEntries(table);
      let count = 0;
      for (const e of entries) {
        if (typeof e.key === 'string' && e.key.startsWith(prefix)) {
          await store.driver.delete(table, e.key);
          count += 1;
        }
      }
      removedByTable[table] = count;
    }
    return { ok: true, data: { prefix, removedByTable } };
  }

  return { put, get, list, remove, purgeSessionScope };
}

const OS7_MODULE_REQUIRED_FIELDS = Object.freeze({
  unifiedDevice: ['deviceType'],
  socialRenderer: ['mode'],
  calendar: ['epochRule'],
  divination: ['school'],
  dlc: ['allowedIds'],
});

/**
 * OS 7.0 卡片声明解析：100% 保留旧版 parseCardDeclaration 结果，并解析可选 os7 扩展块
 */
export function parseCardDeclarationV7(config, cardId) {
  const base = parseCardDeclaration(config, cardId);
  const rawOs7 = config?.os7 && typeof config.os7 === 'object' ? config.os7 : null;
  const modules = {};

  if (rawOs7) {
    for (const [modKey, reqFields] of Object.entries(OS7_MODULE_REQUIRED_FIELDS)) {
      const cfg = rawOs7[modKey];
      if (!cfg || typeof cfg !== 'object') {
        modules[modKey] = { declared: false, enabled: false, ready: false, missingFields: reqFields };
        continue;
      }
      const enabled = cfg.enabled === true;
      const missingFields = reqFields.filter((f) => {
        const val = cfg[f];
        if (Array.isArray(val)) return val.length === 0;
        return val === undefined || val === null || String(val).trim() === '';
      });
      modules[modKey] = {
        declared: true,
        enabled,
        ready: enabled && missingFields.length === 0,
        missingFields,
        config: { ...cfg },
      };
    }
  }

  return {
    ...base,
    os7Version: rawOs7 ? Number(rawOs7.version || 1) : null,
    os7Modules: modules,
  };
}

/**
 * S1.3 硬门禁：新模块缺字段或未显式声明启用时，严禁注册任何后台任务
 */
export function canRegisterModuleTask(declV7, moduleKey) {
  const mod = declV7?.os7Modules?.[moduleKey];
  if (!mod || !mod.declared) {
    return { allowed: false, reason: 'MODULE_NOT_DECLARED' };
  }
  if (!mod.enabled) {
    return { allowed: false, reason: 'MODULE_DISABLED' };
  }
  if (!mod.ready || (Array.isArray(mod.missingFields) && mod.missingFields.length > 0)) {
    return {
      allowed: false,
      reason: 'MISSING_REQUIRED_FIELDS',
      missingFields: mod.missingFields || [],
    };
  }
  return { allowed: true, reason: 'OK' };
}
