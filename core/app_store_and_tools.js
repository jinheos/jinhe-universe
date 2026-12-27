/**
 * 金河宇宙 OS 7.0 S4.4 · 金手指、设置、诊断、应用商城与 /扩展/modern_social_media 扩展包引擎
 * （纯浏览器 ESM，零 DOM，按需懒加载）
 *
 * 职责：
 * 1. 将《现代媒介与身份锚定》13 条世界书封装为标准可选扩展包 /扩展/modern_social_media：
 *    - 关闭或全局静音严格 0 Token；
 *    - 保留动态网名表读取（兼容 OS 7.0 social_identity 与只读旧变量 ms_net_ids）；
 *    - 全链路接入 luanhong_gate 大学 0 阶段防剧透；
 * 2. 应用商城与沙箱权限治理：
 *    - 声明式组件 + 模拟钱包 + 独立网页应用沙箱隔离策略；
 *    - 未声明权限绝不可借商城调用；
 *    - 同名/同 ID 应用冲突拦截、升级新增权限强制复审、停止与版本回退；
 *    - 五款原套件按内容清单试装到隔离环境；
 * 3. 金手指（默认关闭 + 审计日志 + 撤销）与脱敏设置/诊断集成。
 */

import { estimateTextTokens } from './dlc_engine.js';
import { buildSupportReport, redactSensitiveText } from './doctor.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const MODERN_SOCIAL_MEDIA_DLC_ROUTE = '/扩展/modern_social_media';

export const MODERN_SOCIAL_MEDIA_DLC_MANIFEST = Object.freeze({
  dlcId: 'modern_social_media',
  route: MODERN_SOCIAL_MEDIA_DLC_ROUTE,
  title: '现代媒介与身份锚定（30 平台世界书）',
  scope: 'cross_card',
  version: '3.1.2-os7',
  defaultEnabled: false,
  entryCount: 13,
  attribution: Object.freeze({
    author: 'changkaishe-hue',
    repo: 'https://github.com/changkaishe-hue/sillytavern-social-renderer',
    note: '授权复用于金河宇宙 OS 7.0，保留原作者署名',
  }),
});

export const ALLOWED_STORE_PERMISSIONS = Object.freeze([
  'ui:declarative_card',
  'wallet:read',
  'wallet:reserve',
  'map:read_projection',
  'social:read_feed',
  'memory:read_public',
  'storage:app_scoped',
  'audio:play_fx',
]);

export const ORIGINAL_FIVE_SUITES_MANIFEST = Object.freeze([
  Object.freeze({
    appId: 'suite_wallet_sim',
    displayName: '随身钱包与账本',
    version: '1.0.0',
    kind: 'declarative_component',
    permissions: Object.freeze(['ui:declarative_card', 'wallet:read', 'wallet:reserve', 'storage:app_scoped']),
    summary: '声明式钱包卡片与卡端结算预约/凭证查看',
  }),
  Object.freeze({
    appId: 'suite_social_square',
    displayName: '同城动态广场',
    version: '1.0.0',
    kind: 'declarative_component',
    permissions: Object.freeze(['ui:declarative_card', 'social:read_feed', 'storage:app_scoped']),
    summary: '复用 S2.5 纯 DOM 社交卡片展示朋友圈、贴吧与小红书动态',
  }),
  Object.freeze({
    appId: 'suite_county_map',
    displayName: '县城舆图投影',
    version: '1.0.0',
    kind: 'declarative_component',
    permissions: Object.freeze(['ui:declarative_card', 'map:read_projection']),
    summary: '只读母图叠加单卡投影与旧贴历史地名查看',
  }),
  Object.freeze({
    appId: 'suite_memory_journal',
    displayName: '随身手账与检索',
    version: '1.0.0',
    kind: 'declarative_component',
    permissions: Object.freeze(['ui:declarative_card', 'memory:read_public']),
    summary: '断网可用公开记忆检索与手账视图',
  }),
  Object.freeze({
    appId: 'suite_radio_webapp',
    displayName: '西河电台独立页',
    version: '1.0.0',
    kind: 'isolated_webapp',
    sandboxPolicy: Object.freeze({
      iframeSandbox: 'allow-scripts',
      allowSameOrigin: false,
      allowHostDomAccess: false,
      allowedBridgeMethods: Object.freeze(['audio:play_fx', 'storage:app_scoped']),
    }),
    permissions: Object.freeze(['audio:play_fx', 'storage:app_scoped']),
    summary: '独立沙箱网页应用（禁同源与禁直读宿主 DOM）',
  }),
]);

function cleanStr(val, max = 120) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * 构建 /扩展/modern_social_media 13 条世界书提示词切片：
 * - 关闭（enabled !== true）或全局静音（globalMuted === true）→ 严格 0 Token；
 * - 动态注入网名表（优先 OS 7.0 socialIdentities，只读兼容 legacyNetIds）；
 * - 仅常驻条目（0/9）+ 命中关键词的平台细则条目进入上下文；
 * - 严格经 luanhong_gate 大学 0 阶段防剧透清洗。
 */
export function buildModernSocialMediaDlcPrompt({
  dlcPackage = null,
  enabled = false,
  globalMuted = false,
  era = 'modern',
  explicitEnableOnNonModern = false,
  recentText = '',
  socialIdentities = [],
  legacyNetIds = null,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  // 铁律 1：关闭或全局静音严格 0 Token
  if (!enabled || globalMuted) {
    return {
      active: false,
      reason: globalMuted ? 'GLOBAL_MUTED' : 'DLC_DISABLED',
      route: MODERN_SOCIAL_MEDIA_DLC_ROUTE,
      estimatedTokens: 0,
      matchedEntries: [],
      promptText: '',
    };
  }

  // 铁律 2：非现代时代未显式允许时默认 0 Token
  if (era && era !== 'modern' && !explicitEnableOnNonModern) {
    return {
      active: false,
      reason: 'NON_MODERN_ERA_DEFAULT_OFF',
      route: MODERN_SOCIAL_MEDIA_DLC_ROUTE,
      estimatedTokens: 0,
      matchedEntries: [],
      promptText: '',
    };
  }

  const entries = Array.isArray(dlcPackage?.entries) ? dlcPackage.entries : [];
  if (entries.length === 0) {
    return {
      active: false,
      reason: 'EMPTY_PACKAGE',
      route: MODERN_SOCIAL_MEDIA_DLC_ROUTE,
      estimatedTokens: 0,
      matchedEntries: [],
      promptText: '',
    };
  }

  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  const scrub = (s) => scrubLuanhongLeak(String(s || ''), visibility);

  // 动态构建网名对照表（保留网名表动态读取，只读不改写 legacyNetIds）
  const netNameLines = [];
  for (const ident of Array.isArray(socialIdentities) ? socialIdentities : []) {
    if (!ident || !ident.realName) continue;
    const handles = ident.handles && typeof ident.handles === 'object' ? Object.entries(ident.handles) : [];
    if (handles.length === 0) continue;
    const real = scrub(cleanStr(ident.realName, 32));
    const pairs = handles.map(([plat, h]) => `${cleanStr(plat, 16)}:${scrub(cleanStr(h, 32))}`).join(' / ');
    netNameLines.push(`- ${real}：${pairs}`);
  }
  if (legacyNetIds && typeof legacyNetIds === 'object') {
    for (const [k, v] of Object.entries(legacyNetIds)) {
      if (!k || !v) continue;
      const line = `- ${scrub(cleanStr(k, 32))}：${scrub(cleanStr(typeof v === 'string' ? v : JSON.stringify(v), 80))}`;
      if (!netNameLines.includes(line)) netNameLines.push(line);
    }
  }
  const dynamicNetTable = netNameLines.length > 0 ? netNameLines.join('\n') : '（当前尚无已登记网名）';

  const textLower = String(recentText || '').toLowerCase();
  const matched = [];
  const chunks = [];

  for (const entry of entries) {
    const isConst = Boolean(entry.constant);
    const keys = Array.isArray(entry.keys) ? entry.keys : [];
    const hitKey = !isConst && keys.some((k) => k && textLower.includes(String(k).toLowerCase()));
    if (!isConst && !hitKey) continue;

    let content = String(entry.content || '');
    // 条目 9：动态替换网名表占位变量
    if (Number(entry.uid) === 9 || content.includes('ms_net_ids')) {
      content = content.replace(/\{\{getvar::ms_net_ids\}\}/g, dynamicNetTable);
      if (!content.includes(dynamicNetTable)) {
        content = `${content}\n【当前网名表】\n${dynamicNetTable}`;
      }
    }
    const cleanContent = scrub(content);
    matched.push({ uid: Number(entry.uid), comment: cleanStr(entry.comment, 64), constant: isConst });
    chunks.push(cleanContent);
  }

  const promptText = chunks.join('\n\n').trim();
  return {
    active: true,
    reason: 'OK',
    route: MODERN_SOCIAL_MEDIA_DLC_ROUTE,
    entryCountTotal: entries.length,
    matchedEntries: matched,
    dynamicNetTable,
    estimatedTokens: estimateTextTokens(promptText),
    promptText,
  };
}

/**
 * 应用商城与沙箱权限治理运行时
 * - 未声明权限严禁借商城调用；
 * - 独立网页应用强制沙箱隔离（禁 allow-same-origin、禁宿主 DOM）；
 * - 同名/同 ID 应用拦截；
 * - 升级新增权限须显式复审；
 * - 停止与版本回退。
 */
export function createAppStoreRuntime() {
  const installed = new Map(); // appId -> record
  const nameToId = new Map(); // displayName -> appId
  const pendingUpgrades = new Map(); // appId -> upgradeProposal

  function validateManifest(manifest) {
    if (!manifest || typeof manifest !== 'object') {
      return { ok: false, code: 'INVALID_MANIFEST', message: '应用清单必须为对象' };
    }
    const appId = cleanStr(manifest.appId, 48);
    const displayName = cleanStr(manifest.displayName, 48);
    const version = cleanStr(manifest.version, 24);
    if (!appId || !displayName || !version) {
      return { ok: false, code: 'INCOMPLETE_MANIFEST', message: '缺少 appId / displayName / version' };
    }
    const perms = Array.from(new Set((Array.isArray(manifest.permissions) ? manifest.permissions : []).map((p) => cleanStr(p, 48))));
    for (const p of perms) {
      if (!ALLOWED_STORE_PERMISSIONS.includes(p)) {
        return { ok: false, code: 'UNKNOWN_PERMISSION', message: `包含未认可的权限声明：${p}` };
      }
    }
    const kind = manifest.kind === 'isolated_webapp' ? 'isolated_webapp' : 'declarative_component';
    if (kind === 'isolated_webapp') {
      const sb = manifest.sandboxPolicy || {};
      if (sb.allowSameOrigin === true || sb.allowHostDomAccess === true || String(sb.iframeSandbox || '').includes('allow-same-origin')) {
        return {
          ok: false,
          code: 'UNSAFE_WEBAPP_SANDBOX',
          message: '独立网页应用禁止申请 allow-same-origin 或宿主 DOM 直读权限',
        };
      }
    }
    return { ok: true, normalized: { ...manifest, appId, displayName, version, kind, permissions: perms } };
  }

  function installApp(manifest) {
    const check = validateManifest(manifest);
    if (!check.ok) return check;
    const m = check.normalized;

    if (installed.has(m.appId)) {
      return { ok: false, code: 'DUPLICATE_APP_ID', message: `应用 ID「${m.appId}」已存在，请走升级流程` };
    }
    if (nameToId.has(m.displayName)) {
      return {
        ok: false,
        code: 'DUPLICATE_APP_NAME',
        message: `已存在同名应用「${m.displayName}」（${nameToId.get(m.displayName)}），拒绝冲突安装`,
      };
    }

    const record = {
      appId: m.appId,
      displayName: m.displayName,
      version: m.version,
      kind: m.kind,
      permissions: [...m.permissions],
      sandboxPolicy: m.kind === 'isolated_webapp' ? { ...(m.sandboxPolicy || {}), allowSameOrigin: false, allowHostDomAccess: false } : null,
      status: 'running',
      history: [],
      installedAt: Date.now(),
    };
    installed.set(m.appId, record);
    nameToId.set(m.displayName, m.appId);
    return { ok: true, app: { ...record } };
  }

  function upgradeApp(manifest, { approveNewPermissions = false } = {}) {
    const check = validateManifest(manifest);
    if (!check.ok) return check;
    const m = check.normalized;
    const cur = installed.get(m.appId);
    if (!cur) {
      return { ok: false, code: 'APP_NOT_INSTALLED', message: `未安装应用：${m.appId}` };
    }

    // 检查是否与其他应用撞名
    const existingNameOwner = nameToId.get(m.displayName);
    if (existingNameOwner && existingNameOwner !== m.appId) {
      return { ok: false, code: 'DUPLICATE_APP_NAME', message: `升级名称「${m.displayName}」与其他应用冲突` };
    }

    const curPermSet = new Set(cur.permissions);
    const addedPermissions = m.permissions.filter((p) => !curPermSet.has(p));

    if (addedPermissions.length > 0 && !approveNewPermissions) {
      pendingUpgrades.set(m.appId, { manifest: m, addedPermissions });
      return {
        ok: false,
        code: 'UPGRADE_REQUIRES_PERMISSION_APPROVAL',
        status: 'pending_permission_approval',
        appId: m.appId,
        addedPermissions,
        message: `升级版本 ${m.version} 新增了权限 [${addedPermissions.join(', ')}]，须经用户显式同意后方可生效`,
      };
    }

    // 保存旧版本快照用于回退
    cur.history.push({
      version: cur.version,
      displayName: cur.displayName,
      permissions: [...cur.permissions],
      sandboxPolicy: cur.sandboxPolicy ? { ...cur.sandboxPolicy } : null,
    });

    if (cur.displayName !== m.displayName) {
      nameToId.delete(cur.displayName);
      nameToId.set(m.displayName, m.appId);
    }
    cur.displayName = m.displayName;
    cur.version = m.version;
    cur.permissions = [...m.permissions];
    cur.sandboxPolicy = m.kind === 'isolated_webapp' ? { ...(m.sandboxPolicy || {}), allowSameOrigin: false, allowHostDomAccess: false } : null;
    pendingUpgrades.delete(m.appId);

    return { ok: true, app: { ...cur }, addedPermissions };
  }

  function stopApp(appId, reason = 'USER_STOPPED') {
    const cur = installed.get(cleanStr(appId, 48));
    if (!cur) return { ok: false, code: 'APP_NOT_INSTALLED' };
    cur.status = 'stopped';
    cur.stopReason = cleanStr(reason, 64);
    return { ok: true, app: { ...cur } };
  }

  function rollbackApp(appId) {
    const cur = installed.get(cleanStr(appId, 48));
    if (!cur) return { ok: false, code: 'APP_NOT_INSTALLED' };
    if (!cur.history || cur.history.length === 0) {
      return { ok: false, code: 'NO_PREVIOUS_VERSION', message: '没有可回退的历史版本' };
    }
    const prev = cur.history.pop();
    if (cur.displayName !== prev.displayName) {
      nameToId.delete(cur.displayName);
      nameToId.set(prev.displayName, cur.appId);
    }
    cur.displayName = prev.displayName;
    cur.version = prev.version;
    cur.permissions = [...prev.permissions];
    cur.sandboxPolicy = prev.sandboxPolicy ? { ...prev.sandboxPolicy } : null;
    cur.status = 'running';
    return { ok: true, app: { ...cur } };
  }

  /**
   * 商城能力调用鉴权网关：未声明权限或已停止应用一律拒绝
   */
  function invokeCapability(appId, permission, handler = null) {
    const cur = installed.get(cleanStr(appId, 48));
    if (!cur) return { ok: false, code: 'APP_NOT_INSTALLED' };
    if (cur.status !== 'running') {
      return { ok: false, code: 'APP_STOPPED', message: `应用 ${cur.appId} 已停止运行` };
    }
    if (!cur.permissions.includes(permission)) {
      return {
        ok: false,
        code: 'PERMISSION_NOT_DECLARED',
        message: `应用 ${cur.appId} 未声明权限「${permission}」，严禁借商城越权调用`,
      };
    }
    const result = typeof handler === 'function' ? handler({ app: { ...cur }, permission }) : { invoked: true };
    return { ok: true, result };
  }

  function listApps() {
    return Array.from(installed.values()).map((a) => ({
      ...a,
      permissions: [...a.permissions],
      historyDepth: a.history.length,
    }));
  }

  return {
    installApp,
    upgradeApp,
    stopApp,
    rollbackApp,
    invokeCapability,
    listApps,
    getPendingUpgrade: (appId) => pendingUpgrades.get(cleanStr(appId, 48)) || null,
  };
}

/**
 * 将五款原套件按内容清单试装到隔离商城环境
 */
export function trialInstallOriginalFiveSuites(storeRuntime = null) {
  const rt = storeRuntime || createAppStoreRuntime();
  const results = [];
  for (const manifest of ORIGINAL_FIVE_SUITES_MANIFEST) {
    const res = rt.installApp(manifest);
    results.push({ appId: manifest.appId, ok: res.ok, code: res.code || 'OK' });
  }
  return {
    ok: results.every((r) => r.ok),
    installedCount: results.filter((r) => r.ok).length,
    results,
    runtime: rt,
  };
}

/**
 * 金手指控制台（默认关闭、操作留审计日志、支持撤销回退）
 */
export function createCheatConsole({ enabled = false, initialState = {} } = {}) {
  let active = Boolean(enabled);
  let state = JSON.parse(JSON.stringify(initialState || {}));
  const auditLog = [];
  const undoStack = [];

  function setEnabled(flag) {
    active = Boolean(flag);
    auditLog.push({ action: 'toggle', enabled: active, ts: Date.now() });
    return { enabled: active };
  }

  function applyCheat({ key, value, reason = 'manual_cheat' } = {}) {
    if (!active) {
      return { ok: false, code: 'CHEAT_DISABLED', message: '金手指默认关闭，请先显式开启' };
    }
    const cleanKey = cleanStr(key, 64);
    if (!cleanKey) return { ok: false, code: 'INVALID_KEY' };
    // 铁律：严禁借金手指直接篡改已确认账本凭证历史
    if (cleanKey.startsWith('ledger.vouchers') || cleanKey.startsWith('ledger.appliedActionIds')) {
      return { ok: false, code: 'IMMUTABLE_LEDGER_PROTECTED', message: '已确认账本凭证受保护，不可直接篡改' };
    }
    undoStack.push(JSON.parse(JSON.stringify(state)));
    const before = state[cleanKey];
    state[cleanKey] = value;
    auditLog.push({ action: 'apply', key: cleanKey, before, after: value, reason: cleanStr(reason, 64), ts: Date.now() });
    return { ok: true, key: cleanKey, before, after: value };
  }

  function undoLast() {
    if (undoStack.length === 0) return { ok: false, code: 'NOTHING_TO_UNDO' };
    state = undoStack.pop();
    auditLog.push({ action: 'undo', ts: Date.now() });
    return { ok: true, state: JSON.parse(JSON.stringify(state)) };
  }

  return {
    isEnabled: () => active,
    setEnabled,
    applyCheat,
    undoLast,
    getState: () => JSON.parse(JSON.stringify(state)),
    getAuditLog: () => auditLog.map((x) => ({ ...x })),
  };
}

/**
 * OS 7.0 脱敏诊断快照（复用 doctor.js，严禁输出 API Key / Token / URL）
 */
export function buildOs7RedactedDiagnosticSnapshot({
  hostVersion = 'SillyTavern',
  osVersion = '7.5.0',
  cardId = null,
  rawNote = '',
  storeRuntime = null,
} = {}) {
  const support = buildSupportReport({
    hostVersion,
    osVersion,
    cardId,
    errorCategory: 'NONE',
  });
  return {
    support,
    redactedNote: redactSensitiveText(rawNote || ''),
    installedAppsCount: storeRuntime ? storeRuntime.listApps().length : 0,
    dlcRoute: MODERN_SOCIAL_MEDIA_DLC_ROUTE,
  };
}
