/**
 * 金河宇宙 OS v4.0 · 备份与诊断桥接服务（R2.4 从 adapters/bridge.js 拆出）
 *
 * 旧入口与新入口对照（100% 保持原公开方法名、同步/异步返回方式、入参、出参与错误码一致）：
 * - api.archive.{describeScope, export, import}       -> createBackupDoctorService(...).archive
 * - api.backup.{describeScope, export, inspect, restore} -> createBackupDoctorService(...).backup
 * - api.doctor.{inspect, buildSupportReport}          -> createBackupDoctorService(...).doctor
 */

import { buildSupportReport, runDiagnostics } from '../../core/doctor.js';
import { STORE_NAMES } from '../../core/store.js';

const BACKUP_FORMAT = 'jinhe-plugin-backup';
const BACKUP_VERSION = 1;
let _backupV4Promise = null;
function loadBackupV4() {
  if (!_backupV4Promise) _backupV4Promise = import('../../core/backup_v4.js');
  return _backupV4Promise;
}

function describeFullBackupScope({ includeMedia = true, includePrivate = true } = {}) {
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

export function createBackupDoctorService({
  store,
  scribeAssistants,
  mediaSecretVault,
  getSessionContext,
  getLastTelemetry,
  getCurrentCapabilities,
  getApiMeta,
  onStoreRestored = null,
  hostMode = false,
  okResp,
  errResp,
}) {
  const archive = {
    describeScope({ requestId = null } = {}) {
      return okResp(requestId, store.getArchiveV3Scope());
    },

    async export({ requestId = null } = {}) {
      const data = await store.exportArchive();
      return okResp(requestId, data);
    },

    async import(payload, options = {}, { requestId = null } = {}) {
      const res = await store.importArchive(payload, options);
      if (!res.ok) return errResp(requestId, res.error?.code || 'IMPORT_FAILED', res.error?.message || '导入失败');
      if (typeof onStoreRestored === 'function') {
        await Promise.resolve(onStoreRestored({ kind: 'archive_v3' })).catch(() => {});
      }
      return okResp(requestId, res.data);
    },
  };

  const backup = {
    describeScope(options = {}, { requestId = null } = {}) {
      return okResp(requestId, describeFullBackupScope(options));
    },

    async export(options = {}, { requestId = null } = {}) {
      const { exportFullBackup } = await loadBackupV4();
      const res = await exportFullBackup(store, options);
      if (!res.ok) return errResp(requestId, res.error?.code || 'BACKUP_EXPORT_FAILED', res.error?.message || '备份导出失败');
      return okResp(requestId, res.data);
    },

    async inspect(bundle, options = {}, { requestId = null } = {}) {
      const { inspectFullBackup } = await loadBackupV4();
      const res = await inspectFullBackup(bundle, options);
      if (!res.ok) return errResp(requestId, res.error?.code || 'BACKUP_INSPECT_FAILED', res.error?.message || '备份校验失败');
      return okResp(requestId, res.data);
    },

    async restore(bundle, options = {}, { requestId = null } = {}) {
      const { restoreFullBackup } = await loadBackupV4();
      const res = await restoreFullBackup(store, bundle, options);
      if (!res.ok) {
        return errResp(requestId, res.error?.code || 'RESTORE_FAILED', res.error?.message || '恢复失败', false, {
          rolledBack: Boolean(res.error?.rolledBack),
        });
      }
      if (typeof onStoreRestored === 'function') {
        await Promise.resolve(onStoreRestored({ kind: 'backup_v4' })).catch(() => {});
      }
      return okResp(requestId, res.data);
    },
  };

  const doctor = {
    async inspect(hostInfo = null, activeCard = null, { runtimeMetrics = null } = {}) {
      const liveSess = getSessionContext();
      return runDiagnostics({
        store,
        assistants: scribeAssistants,
        mediaVault: mediaSecretVault,
        hostInfo: hostInfo && Object.keys(hostInfo).length > 0 ? hostInfo : liveSess?.hostInfo || {},
        activeCard: activeCard || liveSess || null,
        lastTelemetry: typeof getLastTelemetry === 'function' ? getLastTelemetry() : null,
        capabilities: typeof getCurrentCapabilities === 'function' ? getCurrentCapabilities() : null,
        hostMode,
        runtimeMetrics,
      });
    },

    buildSupportReport(params = {}, { requestId = null } = {}) {
      const liveSess = getSessionContext();
      const meta = typeof getApiMeta === 'function' ? getApiMeta() : { version: '4.2.2', protocolVersion: 1 };
      const report = buildSupportReport({
        osVersion: meta.version,
        protocolVersion: meta.protocolVersion,
        cardId: params.cardId ?? liveSess?.cardId ?? null,
        ...params,
      });
      return okResp(requestId, report);
    },
  };

  return { archive, backup, doctor };
}
