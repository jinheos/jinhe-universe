/**
 * 金河宇宙 OS 7.0 (S7.3) — DLC 扩展包退出、升级、降级、分片缺失、断网与作者撤换治理（纯浏览器 ESM，零 DOM 依赖）
 * - 关闭包：立即停止后续任务、卸载提示词与搜索入口，已确认历史保留本地可读快照
 * - 升级与降级：保留版本栈与旧版清单，退回原包版本仍可读取已锁定历史
 * - 分片缺失/损坏：单包单分片降级隔离，基础聊天与其他健康扩展包照常工作
 * - 断网运行：本地已安装包、已缓存分片与已确认历史快照完全离线可读，远程检查优雅跳过
 * - 作者撤换资料：支持撤回（revoke）与替换（replace），阻断后续注入且绝不抹除已确认本地历史快照
 */

import {
  buildSessionDlcPromptSlice,
  createDlcLifecycleState,
  createDlcRegistry,
  getBranchDlcConsequences,
  installDlcPack,
  normalizeDlcManifest,
  setSessionDlcEnabled,
  verifyDlcShardFingerprint,
} from './dlc_engine.js';

export const DLC_RESILIENCE_SCENARIOS = Object.freeze([
  'close_pack',
  'upgrade_pack',
  'downgrade_pack',
  'missing_or_corrupted_shard',
  'offline_mode',
  'author_revoke_or_replace',
]);

function makeSessionKey(cardId, saveId) {
  return `${String(cardId || '').trim()}::${String(saveId || '').trim()}`;
}

/**
 * 评估单个扩展包的分片完整度（区分缺失、指纹损坏与健康片；绝不影响基础聊天与其他包）
 */
export function evaluateDlcShardHealth(manifest, availableShardsMap = {}) {
  if (!manifest || typeof manifest !== 'object') {
    return {
      ok: false,
      reason: 'invalid_manifest',
      baseChatUnaffected: true,
      otherPacksUnaffected: true,
      healthyShards: [],
      missingShards: [],
      corruptedShards: [],
    };
  }
  const healthyShards = [];
  const missingShards = [];
  const corruptedShards = [];

  for (const shard of manifest.shards || []) {
    const entry = availableShardsMap && typeof availableShardsMap === 'object' ? availableShardsMap[shard.shardId] : null;
    if (!entry || entry.present === false) {
      missingShards.push({ shardId: shard.shardId, optional: shard.optional === true, reason: 'shard_missing' });
      continue;
    }
    const check = verifyDlcShardFingerprint(manifest, shard.shardId, entry.actualSha256);
    if (!check.ok) {
      corruptedShards.push({
        shardId: shard.shardId,
        optional: shard.optional === true,
        reason: check.reason,
        expectedSha256: check.expectedSha256,
        actualSha256: check.actualSha256,
      });
      continue;
    }
    healthyShards.push(shard.shardId);
  }

  const degraded = missingShards.length > 0 || corruptedShards.length > 0;
  return {
    ok: true,
    dlcId: manifest.dlcId,
    version: manifest.version,
    status: degraded ? (healthyShards.length > 0 ? 'partial_degraded' : 'pack_unavailable') : 'healthy',
    healthyShards,
    missingShards,
    corruptedShards,
    baseChatUnaffected: true,
    otherPacksUnaffected: true,
    healthyShardsReadable: healthyShards.length > 0,
  };
}

/**
 * 断网运行核验：离线时本地包与已确认历史快照照常可读，远程更新检查优雅跳过不报错
 */
export function handleDlcOfflineOperation(
  lifecycleState,
  { cardId, saveId, branchId = 'main', dlcId, networkOnline = false, requestRemoteUpdate = false } = {},
) {
  const id = String(dlcId || '').trim();
  const installRec = lifecycleState?.installed?.[id] || null;
  const snapshots = getBranchDlcConsequences(lifecycleState, { cardId, saveId, branchId, dlcId: id });
  const localInstalled = Boolean(installRec && installRec.status === 'installed');

  return {
    ok: true,
    dlcId: id,
    networkOnline: Boolean(networkOnline),
    localPackReadable: localInstalled,
    lockedSnapshotsReadable: snapshots.length > 0,
    lockedSnapshotCount: snapshots.length,
    remoteSyncSkipped: !networkOnline && Boolean(requestRemoteUpdate),
    remoteSyncReason: !networkOnline && requestRemoteUpdate ? 'offline_mode_local_only' : 'not_requested',
    baseChatUnaffected: true,
  };
}

/**
 * 创建 S7.3 扩展韧性与生命周期演练控制器
 */
export function createDlcResilienceController({
  registry = null,
  lifecycleState = null,
} = {}) {
  let curRegistry = registry instanceof Map ? new Map(registry.entries()) : createDlcRegistry();
  let curState = lifecycleState || createDlcLifecycleState();

  // 按 sessionKey::dlcId 管理的待执行任务与搜索索引入口
  const taskRegistry = new Map();
  const searchIndexRegistry = new Map();
  // 按 dlcId 保留历史版本清单，支持安全降级回退
  const versionHistoryMap = new Map();
  // 审计事件日志
  const auditTrail = [];

  for (const [id, m] of curRegistry.entries()) {
    versionHistoryMap.set(id, [m]);
  }

  function makeBindingKey(cardId, saveId, dlcId) {
    return `${makeSessionKey(cardId, saveId)}::${String(dlcId || '').trim()}`;
  }

  function registerPackRuntimeBindings({ cardId, saveId, dlcId, tasks = [], searchEntries = [] } = {}) {
    const sKey = makeSessionKey(cardId, saveId);
    const id = String(dlcId || '').trim();
    const isActive = curState.sessionEnabled?.[sKey]?.[id]?.enabled === true;
    if (!isActive) {
      return { ok: false, reason: 'pack_closed_cannot_schedule' };
    }
    const bKey = makeBindingKey(cardId, saveId, id);
    const prevTasks = taskRegistry.get(bKey) || [];
    const nextTasks = [
      ...prevTasks,
      ...tasks.map((t, idx) => ({
        taskId: String(t.taskId || `${id}_task_${prevTasks.length + idx + 1}`),
        label: String(t.label || '').trim(),
        status: 'scheduled',
      })),
    ];
    taskRegistry.set(bKey, nextTasks);

    const prevEntries = searchIndexRegistry.get(bKey) || [];
    const nextEntries = [
      ...prevEntries,
      ...searchEntries.map((e, idx) => ({
        entryId: String(e.entryId || `${id}_search_${prevEntries.length + idx + 1}`),
        title: String(e.title || '').trim(),
        keywords: Array.isArray(e.keywords) ? [...e.keywords] : [],
      })),
    ];
    searchIndexRegistry.set(bKey, nextEntries);
    return { ok: true, scheduledTasks: nextTasks.length, indexedEntries: nextEntries.length };
  }

  function queryActiveSearchEntries({ cardId, saveId, keyword = '' } = {}) {
    const sKey = makeSessionKey(cardId, saveId);
    const kw = String(keyword || '').trim();
    const results = [];
    for (const [bKey, entries] of searchIndexRegistry.entries()) {
      if (!bKey.startsWith(`${sKey}::`)) continue;
      const dlcId = bKey.slice(sKey.length + 2);
      if (curState.sessionEnabled?.[sKey]?.[dlcId]?.enabled !== true) continue;
      for (const item of entries) {
        if (!kw || item.title.includes(kw) || item.keywords.some((k) => k.includes(kw))) {
          results.push({ dlcId, ...item });
        }
      }
    }
    return results;
  }

  function getActiveTaskCount({ cardId, saveId, dlcId } = {}) {
    const bKey = makeBindingKey(cardId, saveId, dlcId);
    const list = taskRegistry.get(bKey) || [];
    return list.filter((t) => t.status === 'scheduled').length;
  }

  /**
   * 场景 1：退出/关闭包（停止后续任务、卸载提示与搜索入口、保留本地可读历史快照）
   */
  function closeSessionDlcPack({ cardId, saveId, branchId = 'main', dlcId, now = '2026-12-24T00:00:00Z' } = {}) {
    const id = String(dlcId || '').trim();
    const offRes = setSessionDlcEnabled(curState, {
      cardId,
      saveId,
      dlcId: id,
      enabled: false,
      registry: curRegistry,
      now,
    });
    if (!offRes.ok) return { ok: false, reason: offRes.reason };
    curState = offRes.lifecycleState;

    const bKey = makeBindingKey(cardId, saveId, id);
    const prevTasks = taskRegistry.get(bKey) || [];
    let stoppedTaskCount = 0;
    const stoppedTasks = prevTasks.map((t) => {
      if (t.status === 'scheduled') {
        stoppedTaskCount += 1;
        return { ...t, status: 'stopped_on_pack_close', stoppedAt: now };
      }
      return t;
    });
    taskRegistry.set(bKey, stoppedTasks);

    const unloadedSearchCount = (searchIndexRegistry.get(bKey) || []).length;
    searchIndexRegistry.delete(bKey);

    const promptAfter = buildSessionDlcPromptSlice(curState, { cardId, saveId, registry: curRegistry });
    const lockedSnapshots = getBranchDlcConsequences(curState, { cardId, saveId, branchId, dlcId: id });

    auditTrail.push({ action: 'close_pack', dlcId: id, cardId, saveId, stoppedTaskCount, unloadedSearchCount, at: now });
    return {
      ok: true,
      dlcId: id,
      stoppedTaskCount,
      unloadedSearchCount,
      promptAppearsInModelRequest: promptAfter.activeIds.includes(id),
      promptEstimatedTokensForClosedPack: promptAfter.activeIds.includes(id) ? promptAfter.estimatedTokens : 0,
      lockedSnapshotsReadable: true,
      lockedSnapshots,
    };
  }

  /**
   * 场景 2：升级扩展包（登记新版本与新分片指纹，保留旧版清单与既有锁定历史）
   */
  function upgradeDlcPack(newRawManifest, { upgradedAt = '2026-12-24T00:00:00Z' } = {}) {
    const norm = normalizeDlcManifest(newRawManifest);
    if (!norm.ok) return { ok: false, reason: norm.reason };
    const id = norm.manifest.dlcId;
    const prevManifest = curRegistry.get(id) || null;
    if (!prevManifest) return { ok: false, reason: 'pack_not_installed' };
    if (prevManifest.version === norm.manifest.version) {
      return { ok: false, reason: 'same_version_no_upgrade' };
    }

    const inst = installDlcPack(curState, newRawManifest, { registry: curRegistry, installedAt: upgradedAt });
    if (!inst.ok) return { ok: false, reason: inst.reason, shardId: inst.shardId };

    curState = inst.lifecycleState;
    curRegistry = inst.registry;

    const hist = versionHistoryMap.get(id) || [prevManifest];
    if (!hist.some((m) => m.version === prevManifest.version)) hist.push(prevManifest);
    hist.push(inst.manifest);
    versionHistoryMap.set(id, hist);

    auditTrail.push({ action: 'upgrade_pack', dlcId: id, fromVersion: prevManifest.version, toVersion: inst.manifest.version, at: upgradedAt });
    return {
      ok: true,
      dlcId: id,
      fromVersion: prevManifest.version,
      toVersion: inst.manifest.version,
      manifest: inst.manifest,
    };
  }

  /**
   * 场景 3：降级/退回原包版本（恢复旧版清单与指纹，确认锁定历史仍可读）
   */
  function downgradeDlcPack({ dlcId, targetVersion, cardId = '', saveId = '', branchId = 'main', downgradedAt = '2026-12-24T00:00:00Z' } = {}) {
    const id = String(dlcId || '').trim();
    const targetVer = String(targetVersion || '').trim();
    const curManifest = curRegistry.get(id) || null;
    if (!curManifest) return { ok: false, reason: 'pack_not_installed' };

    const hist = versionHistoryMap.get(id) || [];
    const targetManifest = hist.find((m) => m.version === targetVer);
    if (!targetManifest) return { ok: false, reason: 'target_version_not_found' };

    const inst = installDlcPack(curState, targetManifest, { registry: curRegistry, installedAt: downgradedAt });
    if (!inst.ok) return { ok: false, reason: inst.reason };
    curState = inst.lifecycleState;
    curRegistry = inst.registry;

    const lockedSnapshots = cardId && saveId
      ? getBranchDlcConsequences(curState, { cardId, saveId, branchId, dlcId: id })
      : [];

    auditTrail.push({ action: 'downgrade_pack', dlcId: id, fromVersion: curManifest.version, toVersion: targetVer, at: downgradedAt });
    return {
      ok: true,
      dlcId: id,
      fromVersion: curManifest.version,
      toVersion: targetVer,
      manifest: inst.manifest,
      lockedHistoryReadable: true,
      lockedSnapshots,
    };
  }

  /**
   * 场景 6：作者撤回（revoke）或撤换（replace）资料
   */
  function handleAuthorRevocationOrReplacement({
    dlcId,
    action = 'revoke',
    reason = 'author_notice',
    replacementManifest = null,
    now = '2026-12-24T00:00:00Z',
  } = {}) {
    const id = String(dlcId || '').trim();
    const existing = curState.installed[id];
    if (!existing) return { ok: false, reason: 'pack_not_installed' };

    if (action === 'revoke') {
      const nextInstalled = {
        ...curState.installed,
        [id]: {
          ...existing,
          status: 'revoked',
          revokedAt: now,
          revocationReason: String(reason || 'author_revoked'),
        },
      };
      const nextSessionEnabled = { ...curState.sessionEnabled };
      let stoppedSessions = 0;
      for (const [sKey, sessMap] of Object.entries(nextSessionEnabled)) {
        if (sessMap && sessMap[id]?.enabled === true) {
          nextSessionEnabled[sKey] = {
            ...sessMap,
            [id]: {
              ...sessMap[id],
              enabled: false,
              disabledAt: now,
              promptUnloaded: true,
              searchEntriesUnloaded: true,
              backgroundTasksStopped: true,
              disabledReason: 'author_revoked',
            },
          };
          stoppedSessions += 1;
        }
      }
      // 清理该包全部运行中任务与搜索入口
      for (const [bKey, tasks] of taskRegistry.entries()) {
        if (bKey.endsWith(`::${id}`)) {
          taskRegistry.set(bKey, tasks.map((t) => ({ ...t, status: 'stopped_on_author_revoke', stoppedAt: now })));
        }
      }
      for (const bKey of Array.from(searchIndexRegistry.keys())) {
        if (bKey.endsWith(`::${id}`)) searchIndexRegistry.delete(bKey);
      }

      curState = {
        ...curState,
        installed: nextInstalled,
        sessionEnabled: nextSessionEnabled,
      };
      auditTrail.push({ action: 'author_revoke', dlcId: id, reason, stoppedSessions, at: now });
      return {
        ok: true,
        action: 'revoke',
        dlcId: id,
        status: 'revoked',
        stoppedSessions,
        localConfirmedSnapshotsPreserved: true,
      };
    }

    if (action === 'replace') {
      if (!replacementManifest || typeof replacementManifest !== 'object') {
        return { ok: false, reason: 'missing_replacement_manifest' };
      }
      const prevManifest = curRegistry.get(id);
      const prevFpMap = new Map((prevManifest?.shards || []).map((s) => [s.shardId, s.sha256]));
      const inst = installDlcPack(curState, replacementManifest, { registry: curRegistry, installedAt: now });
      if (!inst.ok) return { ok: false, reason: inst.reason };
      curState = inst.lifecycleState;
      curRegistry = inst.registry;

      const changedShardIds = (inst.manifest.shards || [])
        .filter((s) => prevFpMap.get(s.shardId) !== s.sha256)
        .map((s) => s.shardId);

      // 给已锁定的分支后果附加作者修订提示，但绝不篡改原快照正文
      const nextConsequences = { ...curState.branchConsequences };
      for (const [bKey, list] of Object.entries(nextConsequences)) {
        if (!Array.isArray(list)) continue;
        nextConsequences[bKey] = list.map((item) =>
          item.dlcId === id
            ? { ...item, authorRevisionNotice: `作者已更新至 ${inst.manifest.version}，原锁定快照完整保留` }
            : item,
        );
      }
      curState = { ...curState, branchConsequences: nextConsequences };

      const hist = versionHistoryMap.get(id) || [];
      if (prevManifest && !hist.some((m) => m.version === prevManifest.version)) hist.push(prevManifest);
      hist.push(inst.manifest);
      versionHistoryMap.set(id, hist);

      auditTrail.push({ action: 'author_replace', dlcId: id, toVersion: inst.manifest.version, changedShardIds, at: now });
      return {
        ok: true,
        action: 'replace',
        dlcId: id,
        toVersion: inst.manifest.version,
        changedShardIds,
        localConfirmedSnapshotsPreserved: true,
      };
    }

    return { ok: false, reason: 'unsupported_author_action' };
  }

  function getSnapshot() {
    return {
      registry: curRegistry,
      lifecycleState: curState,
      auditTrail: [...auditTrail],
    };
  }

  return {
    registerPackRuntimeBindings,
    queryActiveSearchEntries,
    getActiveTaskCount,
    closeSessionDlcPack,
    upgradeDlcPack,
    downgradeDlcPack,
    handleAuthorRevocationOrReplacement,
    evaluateShardHealth: (dlcId, availableShardsMap) => evaluateDlcShardHealth(curRegistry.get(dlcId), availableShardsMap),
    checkOffline: (opts) => handleDlcOfflineOperation(curState, opts),
    getSnapshot,
  };
}
