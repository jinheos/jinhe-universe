/**
 * 金河宇宙 · 诊断医生（Jinhe Doctor）
 *
 * 脱敏检查存储健康、旧卡控制台冲突探测、绑定完整性与一键诊断报告。
 * 红线：绝不在日志或报告中输出 API Key、Token、远程 URL、账号密钥或聊天原文。
 */

import { SUPPORT_REPORT_WHITELIST } from './v3_contracts.js';

export function redactSensitiveText(value, limit = 240) {
  return String(value ?? '')
    .replace(/(?:https?|blob|data):[^\s"'<>]+/gi, '[地址已隐藏]')
    .replace(/\b(?:Bearer\s+[\w.-]+|sk-[\w-]+|AIza[0-9A-Za-z_-]{20,}|pst-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/gi, '[密钥已隐藏]')
    .replace(/(["']?(?:api[_ -]?key|authorization|access[_ -]?token|password|secret|token)["']?\s*[:=]\s*).*/gi, '$1[已隐藏]')
    .slice(0, limit);
}

/**
 * 独立白名单脱敏客服报告构造器（v3.0.1）
 * 严格遵循设计方案 11.5.C：仅允许输出 SUPPORT_REPORT_WHITELIST 白名单字段，
 * 绝对排除聊天正文、剧情片段、人物行动摘要、原始聊天标识与任何 API Key。
 */
export function buildSupportReport({
  hostVersion = 'unknown',
  tavernHelperVersion = 'unknown',
  mvuStatus = 'unknown',
  mvuVersion = 'unknown',
  osVersion = '2.0.1',
  protocolVersion = 1,
  cardId = null,
  cardVersion = 'unknown',
  updateMode = 'unknown',
  abnormalFloorIndex = null,
  floorVarState = 'UNKNOWN',
  errorCategory = 'NONE',
  attemptedActions = [],
} = {}) {
  const cleanStr = (v, fallback = 'unknown', max = 48) => {
    if (v === null || v === undefined || v === '') return fallback;
    return String(v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) || fallback;
  };
  const safeActions = Array.isArray(attemptedActions)
    ? attemptedActions
        .slice(0, 10)
        .map((a) => cleanStr(a, '', 48))
        .filter(Boolean)
    : [];
  const raw = {
    reportVersion: '1',
    generatedAt: new Date().toISOString(),
    hostVersion: cleanStr(hostVersion),
    tavernHelperVersion: cleanStr(tavernHelperVersion),
    mvuStatus: cleanStr(mvuStatus),
    mvuVersion: cleanStr(mvuVersion),
    osVersion: cleanStr(osVersion, '2.0.1'),
    protocolVersion: Number(protocolVersion) || 1,
    cardId: cardId ? cleanStr(cardId, 'none', 64) : 'none',
    cardVersion: cleanStr(cardVersion),
    updateMode: cleanStr(updateMode),
    abnormalFloorIndex:
      typeof abnormalFloorIndex === 'number' && Number.isInteger(abnormalFloorIndex) && abnormalFloorIndex >= 0
        ? abnormalFloorIndex
        : null,
    floorVarState: cleanStr(floorVarState, 'UNKNOWN', 32),
    errorCategory: cleanStr(errorCategory, 'NONE', 48),
    attemptedActions: safeActions,
  };
  const report = {};
  for (const key of SUPPORT_REPORT_WHITELIST) {
    report[key] = raw[key];
  }
  return report;
}

export async function runDiagnostics(options = {}) {
  const mod = await import('./diagnostics.js');
  return mod.runDiagnostics(options);
}
