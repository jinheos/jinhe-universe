/**
 * 金河宇宙 OS 7.0 (U1) — 统一运行时持久化与宿主事件协调枢纽（纯浏览器 ESM，零 DOM 依赖）
 *
 * 作用：把 S1–S7 的离散核心引擎真正接进 core/store.js（IDB v5 六张新域表）与 index.js 宿主事件流：
 * 1. 启动时受控执行方案 B 升版（preflight → backup → upgradeToV5），旧 13 表零损；
 * 2. 为统一历法时钟、DLC 四层治理、随身机消息桶、多平台身份、天机阁档案提供按
 *    userSpace::cardId::chatKey::branchKey::recordId 分区的真实持久化读写与重载恢复；
 * 3. 接收 index.js 的 CHAT_CHANGED / MESSAGE_RECEIVED / MESSAGE_EDITED / MESSAGE_SWIPED / MESSAGE_DELETED，
 *    驱动单调会话代际（sessionEpoch），防止切聊或编辑后的陈旧异步写入污染当前档。
 */

import {
  buildPartitionKey,
  runControlledUpgradeToV5,
  V5_PARTITION_TABLES,
} from './storage_v5.js';
import {
  createDlcLifecycleState,
  createDlcRegistry,
  migrateLegacyCardScopeToPreferences,
} from './dlc_engine.js';
import { DEFAULT_BRANCH_KEY, IDB_V5_VERSION } from './store.js';

export const OS7_RUNTIME_DOMAINS = Object.freeze([
  'calendar_clocks',
  'dlc_packages',
  'phone_messages',
  'social_identities',
  'divination_charts',
]);

const DLC_LIFECYCLE_RECORD_ID = 'dlc_lifecycle_v7';

function normalizeScope(input = {}, fallbackCtx = null, defaultUserSpace = 'default') {
  const ctx = fallbackCtx || {};
  return {
    userSpace: String(input.userSpace || defaultUserSpace || 'default').trim() || 'default',
    cardId: String(input.cardId || ctx.cardId || 'generic').trim() || 'generic',
    chatKey: String(input.chatKey || input.saveId || ctx.chatKey || 'standalone').trim() || 'standalone',
    branchKey: String(input.branchKey || input.branchId || ctx.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY,
  };
}

export function createOs7RuntimeHub({
  storeRef,
  getSessionContext = () => null,
  registryProvider = null,
} = {}) {
  let readyPromise = null;
  let v5Ready = false;
  let lastUpgradeSummary = null;
  let lastError = null;
  let sessionEpoch = 0;
  let lastHostEvent = null;

  function resolveUserSpace() {
    return String(storeRef?.userSpace || 'default').trim() || 'default';
  }

  function resolveRegistry() {
    if (typeof registryProvider === 'function') {
      const provided = registryProvider();
      if (provided instanceof Map) return provided;
    }
    return createDlcRegistry();
  }

  /**
   * 受控启动升级到 IDB v5（幂等、并发合并、失败不阻塞基础聊天）
   */
  async function ensureStorageReady() {
    if (!storeRef) {
      return { ok: false, reason: 'missing_storage_ref', v5Ready: false };
    }
    if (v5Ready && storeRef.getSchemaVersion?.() >= IDB_V5_VERSION) {
      return {
        ok: true,
        v5Ready: true,
        schemaVersion: storeRef.getSchemaVersion(),
        alreadyUpgraded: true,
        summary: lastUpgradeSummary,
      };
    }
    if (readyPromise) return readyPromise;

    readyPromise = (async () => {
      try {
        const res = await runControlledUpgradeToV5({ store: storeRef });
        if (res?.ok) {
          v5Ready = true;
          lastError = null;
          lastUpgradeSummary = res.data || null;
          return {
            ok: true,
            v5Ready: true,
            schemaVersion: storeRef.getSchemaVersion(),
            alreadyUpgraded: Boolean(res.data?.alreadyUpgraded),
            summary: lastUpgradeSummary,
          };
        }
        lastError = res?.error || { code: 'UPGRADE_V5_FAILED', message: '受控升版未完成' };
        return { ok: false, v5Ready: false, error: lastError };
      } catch (err) {
        lastError = { code: err?.code || 'UPGRADE_V5_ERROR', message: err?.message || String(err) };
        return { ok: false, v5Ready: false, error: lastError };
      } finally {
        readyPromise = null;
      }
    })();

    return readyPromise;
  }

  function buildKey(scopeInput, recordId) {
    const scope = normalizeScope(scopeInput, getSessionContext(), resolveUserSpace());
    return buildPartitionKey({
      userSpace: scope.userSpace,
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey,
      recordId,
    });
  }

  function buildScopePrefix(scopeInput) {
    const scope = normalizeScope(scopeInput, getSessionContext(), resolveUserSpace());
    return buildPartitionKey({
      userSpace: scope.userSpace,
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey,
      recordId: '',
    });
  }

  // ---- 1. 统一历法时钟持久化 ----
  async function getClockState(scopeInput = {}) {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, 'clock_state');
    const rec = await storeRef.getV5DomainRecord(V5_PARTITION_TABLES.calendarClocks, pk);
    return rec ? rec.clockState || null : null;
  }

  async function saveClockState(clockState, scopeInput = {}) {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, 'clock_state');
    const saved = await storeRef.putV5DomainRecord(V5_PARTITION_TABLES.calendarClocks, pk, {
      domain: 'calendar_clocks',
      clockState,
    });
    return { ok: true, partitionKey: pk, updatedAt: saved.updatedAt };
  }

  // ---- 2. DLC 四层治理状态持久化（自动把旧版 settings.dlcEnabledMap 仅迁移为卡默认偏好） ----
  async function getDlcLifecycleState() {
    await ensureStorageReady();
    const pk = buildPartitionKey({
      userSpace: resolveUserSpace(),
      cardId: '_global',
      chatKey: '_global',
      branchKey: DEFAULT_BRANCH_KEY,
      recordId: DLC_LIFECYCLE_RECORD_ID,
    });
    const existing = await storeRef.getV5DomainRecord(V5_PARTITION_TABLES.dlcPackages, pk);
    if (existing?.lifecycleState) {
      return existing.lifecycleState;
    }

    let fresh = createDlcLifecycleState();
    try {
      const settings = await storeRef.getSettings?.();
      if (settings?.dlcEnabledMap && Object.keys(settings.dlcEnabledMap).length > 0) {
        const migrated = migrateLegacyCardScopeToPreferences(fresh, settings.dlcEnabledMap, {
          registry: resolveRegistry(),
        });
        if (migrated.ok) fresh = migrated.lifecycleState;
      }
    } catch {
      // ignore settings read failures; start with clean built-in county defaults
    }

    await storeRef.putV5DomainRecord(V5_PARTITION_TABLES.dlcPackages, pk, {
      domain: 'dlc_packages',
      lifecycleState: fresh,
    });
    return fresh;
  }

  async function saveDlcLifecycleState(lifecycleState) {
    await ensureStorageReady();
    const pk = buildPartitionKey({
      userSpace: resolveUserSpace(),
      cardId: '_global',
      chatKey: '_global',
      branchKey: DEFAULT_BRANCH_KEY,
      recordId: DLC_LIFECYCLE_RECORD_ID,
    });
    const saved = await storeRef.putV5DomainRecord(V5_PARTITION_TABLES.dlcPackages, pk, {
      domain: 'dlc_packages',
      lifecycleState,
    });
    return { ok: true, partitionKey: pk, updatedAt: saved.updatedAt };
  }

  // ---- 3. 随身机消息桶与钱包/主动来信持久化 ----
  async function getPhoneBucket(scopeInput = {}, bucketId = 'default_bucket') {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, `phone_${bucketId}`);
    const rec = await storeRef.getV5DomainRecord(V5_PARTITION_TABLES.phoneMessages, pk);
    return rec ? rec.bucket || null : null;
  }

  async function savePhoneBucket(bucket, scopeInput = {}, bucketId = 'default_bucket') {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, `phone_${bucketId}`);
    const saved = await storeRef.putV5DomainRecord(V5_PARTITION_TABLES.phoneMessages, pk, {
      domain: 'phone_messages',
      bucketId,
      bucket,
    });
    return { ok: true, partitionKey: pk, updatedAt: saved.updatedAt };
  }

  // ---- 4. 多平台网名与独立头像身份持久化 ----
  async function getSocialIdentities(scopeInput = {}) {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, 'identities_v7');
    const rec = await storeRef.getV5DomainRecord(V5_PARTITION_TABLES.socialIdentities, pk);
    return rec ? rec.identities || null : null;
  }

  async function saveSocialIdentities(identities, scopeInput = {}) {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, 'identities_v7');
    const saved = await storeRef.putV5DomainRecord(V5_PARTITION_TABLES.socialIdentities, pk, {
      domain: 'social_identities',
      identities,
    });
    return { ok: true, partitionKey: pk, updatedAt: saved.updatedAt };
  }

  // ---- 5. 天机阁排盘与钦天监档案持久化 ----
  async function getDivinationDossier(scopeInput = {}, actorId = 'default_actor') {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, `chart_${actorId}`);
    const rec = await storeRef.getV5DomainRecord(V5_PARTITION_TABLES.divinationCharts, pk);
    return rec ? rec.dossier || null : null;
  }

  async function saveDivinationDossier(dossier, scopeInput = {}, actorId = 'default_actor') {
    await ensureStorageReady();
    const pk = buildKey(scopeInput, `chart_${actorId}`);
    const saved = await storeRef.putV5DomainRecord(V5_PARTITION_TABLES.divinationCharts, pk, {
      domain: 'divination_charts',
      actorId,
      dossier,
    });
    return { ok: true, partitionKey: pk, updatedAt: saved.updatedAt };
  }

  async function listDivinationDossiers(scopeInput = {}, { limit = 50, offset = 0 } = {}) {
    await ensureStorageReady();
    const prefix = buildScopePrefix(scopeInput);
    return storeRef.listV5DomainRecords(V5_PARTITION_TABLES.divinationCharts, { prefix, limit, offset });
  }

  // ---- 6. 删档/删分支孤立数据按前缀彻底清理 ----
  async function purgeSessionPartitions(scopeInput = {}) {
    await ensureStorageReady();
    const prefix = buildScopePrefix(scopeInput);
    const tables = [
      V5_PARTITION_TABLES.phoneMessages,
      V5_PARTITION_TABLES.calendarClocks,
      V5_PARTITION_TABLES.socialIdentities,
      V5_PARTITION_TABLES.divinationCharts,
    ];
    const deletedByTable = {};
    let totalDeleted = 0;
    for (const table of tables) {
      const res = await storeRef.deleteV5DomainByPrefix(table, prefix);
      deletedByTable[table] = res.deletedCount;
      totalDeleted += res.deletedCount;
    }
    return { ok: true, prefix, totalDeleted, deletedByTable };
  }

  // ---- 7. 接收 index.js 真实宿主事件，维护会话代际防串味 ----
  function onHostSessionEvent({ eventType = 'UNKNOWN', session = null } = {}) {
    const type = String(eventType || 'UNKNOWN');
    if (
      type === 'CHAT_CHANGED' ||
      type === 'MESSAGE_DELETED' ||
      type === 'MESSAGE_SWIPED' ||
      type === 'MESSAGE_EDITED'
    ) {
      sessionEpoch += 1;
    }
    const ctx = session || getSessionContext() || {};
    lastHostEvent = {
      eventType: type,
      sessionEpoch,
      cardId: ctx.cardId || null,
      chatKey: ctx.chatKey || null,
      branchKey: ctx.branchKey || DEFAULT_BRANCH_KEY,
      currentFloor: Number(ctx.currentFloor || 0),
      at: Date.now(),
    };
    return { ...lastHostEvent };
  }

  function getStatus() {
    return {
      v5Ready: Boolean(v5Ready && storeRef?.getSchemaVersion?.() >= IDB_V5_VERSION),
      schemaVersion: storeRef?.getSchemaVersion?.() || 4,
      sessionEpoch,
      lastHostEvent: lastHostEvent ? { ...lastHostEvent } : null,
      lastError,
      domains: OS7_RUNTIME_DOMAINS,
    };
  }

  return {
    ensureStorageReady,
    getClockState,
    saveClockState,
    getDlcLifecycleState,
    saveDlcLifecycleState,
    getPhoneBucket,
    savePhoneBucket,
    getSocialIdentities,
    saveSocialIdentities,
    getDivinationDossier,
    saveDivinationDossier,
    listDivinationDossiers,
    purgeSessionPartitions,
    onHostSessionEvent,
    getStatus,
  };
}
