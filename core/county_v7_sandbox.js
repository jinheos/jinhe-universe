/**
 * 金河宇宙 OS 7.0 · S6.2 县城新版九号机剥离工序、来源追踪与四环境切档沙箱校验
 *
 * 硬红线：
 * 1. 纯浏览器原生 ESM，零外部依赖、零 DOM、零 Node 内置模块。
 * 2. 严禁修改 02_角色卡/02_现代·金河夜市 原卡目录；新版构建目标必须另用独立目录。
 * 3. 未取得单卡改版与打包授权前，本模块仅做插件侧退役工序与隔离沙箱校验，不冒充正式县城新版卡。
 * 4. 严禁启用任何在线桥接（onlineBridgeEnabled 恒为 false）；始终允许找回旧版原卡；新版能力不足必须明示。
 */

export const COUNTY_V7_SANDBOX_VERSION = 'jinhe.county_v7_sandbox.v1';

export const COUNTY_V7_BUILD_SPEC = Object.freeze({
  sandboxVersion: COUNTY_V7_SANDBOX_VERSION,
  originalCardDir: '02_角色卡/02_现代·金河夜市',
  newBuildTargetDir: '02_角色卡/02_现代·金河夜市_OS7试装',
  separateDirectoryEnforced: true,
  isSimulatedSandboxTarget: true,
  officialCardBuildAuthorized: false,
  onlineBridgeAllowed: false,
  legacyCardRetrievable: true,
});

/**
 * S4.5 已识别的 5 处 03_phone_host.js 外部运行时硬依赖（新版构建必须全部解耦）
 */
export const REQUIRED_DECOUPLED_CALLERS = Object.freeze([
  '01_zod.js',
  '02_turn_context.js',
  '04_universe_kernel.js',
  '05_memory_console.js',
  '18_金河县_同楼层状态栏.replace.html',
]);

/**
 * 县城专属内容包清单（H01–H05）：挂载在 OS 7.0 通用随身机与结算/媒介底座上，不依赖旧九号机
 */
export const COUNTY_EXCLUSIVE_PACK_MANIFEST = Object.freeze([
  Object.freeze({
    code: 'H01',
    id: 'county_shop_wardrobe',
    title: '金河淘货与穿搭试穿',
    baseDependency: 'core/wallet_settlement.js + core/phone_media_suite.js',
    usesLegacyNinePhone: false,
    onlineBridge: false,
  }),
  Object.freeze({
    code: 'H02',
    id: 'county_garage_28',
    title: '金河车行 28 款车库与改装',
    baseDependency: 'core/wallet_settlement.js',
    usesLegacyNinePhone: false,
    onlineBridge: false,
  }),
  Object.freeze({
    code: 'H03',
    id: 'county_nightlife_private',
    title: '不夜城与暗市私历',
    baseDependency: 'core/phone_media_suite.js (private_visit)',
    usesLegacyNinePhone: false,
    onlineBridge: false,
  }),
  Object.freeze({
    code: 'H04',
    id: 'county_static_browser',
    title: '金河浏览器（无脚本阅读页）',
    baseDependency: 'core/phone_media_suite.js (global_search)',
    usesLegacyNinePhone: false,
    onlineBridge: false,
    scriptsDisabledInReader: true,
  }),
  Object.freeze({
    code: 'H05',
    id: 'county_undercover_minigame',
    title: '谁是卧底四人局',
    baseDependency: 'core/app_store_and_tools.js (declarative_app)',
    usesLegacyNinePhone: false,
    onlineBridge: false,
  }),
]);

export const COUNTY_ENV_MODES = Object.freeze({
  UNINSTALLED: 'uninstalled',
  LEGACY_PLUGIN: 'legacy_plugin',
  OS7_ACTIVE: 'os7_active',
  OS7_DISABLED_MID_CHAT: 'os7_disabled_mid_chat',
});

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

/**
 * 执行县城新版九号机退役剥离工序与提示/监听来源追踪
 */
export function runCountyNinePhoneRetirementProcedure({
  targetDir = COUNTY_V7_BUILD_SPEC.newBuildTargetDir,
  bundledScripts = [],
  decoupledCallers = [],
  promptSources = [],
  listeners = [],
  mountedCountyPacks = [],
  onlineBridgeEnabled = false,
  hostVerificationPassed = false,
} = {}) {
  const blockers = [];
  const capabilityGaps = [];

  // 1. 严禁覆写原卡目录
  const overwritesOriginalDir = (
    String(targetDir || '').replace(/\\/g, '/').replace(/\/+$/, '') === COUNTY_V7_BUILD_SPEC.originalCardDir
  );
  if (overwritesOriginalDir) {
    blockers.push({
      code: 'OVERWRITES_ORIGINAL_COUNTY_DIR',
      detail: '禁止直接在 02_角色卡/02_现代·金河夜市 原目录执行退役覆盖，必须使用独立新版目录。',
    });
  }

  // 2. 检查旧九号机宿主与历史覆盖脚本是否已彻底剥离
  const legacyScriptsRemaining = bundledScripts.filter((s) => (
    /03_phone_host\.js$/i.test(String(s)) || /jinhe_fusion_p2\.js$/i.test(String(s))
  ));
  if (legacyScriptsRemaining.length > 0) {
    blockers.push({
      code: 'LEGACY_PHONE_SCRIPTS_REMAINING',
      items: legacyScriptsRemaining,
      detail: `新版构建中仍残留旧九号机脚本：${legacyScriptsRemaining.join('、')}`,
    });
  }

  // 3. 检查 5 处外部运行时硬依赖是否全部完成解耦
  const decoupledSet = new Set(decoupledCallers.map(String));
  const undecoupledCallers = REQUIRED_DECOUPLED_CALLERS.filter((c) => !decoupledSet.has(c));
  if (undecoupledCallers.length > 0) {
    blockers.push({
      code: 'EXTERNAL_CALLERS_NOT_DECOUPLED',
      items: undecoupledCallers,
      detail: `以下外部硬依赖尚未完成解耦：${undecoupledCallers.join('、')}`,
    });
  }

  // 4. 严禁启用在线桥接
  if (onlineBridgeEnabled) {
    blockers.push({
      code: 'ONLINE_BRIDGE_FORBIDDEN',
      detail: 'OS 7.0 路线严禁启用旧机在线桥接。',
    });
  }

  // 5. 追踪所有提示注入来源与事件监听来源（防重复注入与孤儿旧机监听）
  const tracedPrompts = promptSources.map((p) => ({
    id: String(p?.id || ''),
    owner: String(p?.owner || ''),
    isLegacyNinePhone: /nine_?phone|03_phone_host|uniphone_bridge/i.test(`${p?.id || ''} ${p?.owner || ''}`),
  }));
  const orphanLegacyPrompts = tracedPrompts.filter((p) => p.isLegacyNinePhone);
  if (orphanLegacyPrompts.length > 0) {
    blockers.push({
      code: 'LEGACY_PROMPT_SOURCE_REMAINING',
      items: orphanLegacyPrompts.map((p) => p.id),
      detail: '检测到未清除的旧九号机提示词注入来源。',
    });
  }

  const promptIdCounts = new Map();
  for (const p of tracedPrompts) {
    promptIdCounts.set(p.id, (promptIdCounts.get(p.id) || 0) + 1);
  }
  const duplicatePromptIds = [...promptIdCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([id]) => id);
  if (duplicatePromptIds.length > 0) {
    blockers.push({
      code: 'DUPLICATE_PROMPT_SOURCE',
      items: duplicatePromptIds,
      detail: `存在重复提示词注入来源：${duplicatePromptIds.join('、')}`,
    });
  }

  const tracedListeners = listeners.map((l) => ({
    event: String(l?.event || ''),
    owner: String(l?.owner || ''),
    isLegacyNinePhone: /nine_?phone|03_phone_host|uniphone_bridge/i.test(`${l?.event || ''} ${l?.owner || ''}`),
  }));
  const orphanLegacyListeners = tracedListeners.filter((l) => l.isLegacyNinePhone);
  if (orphanLegacyListeners.length > 0) {
    blockers.push({
      code: 'LEGACY_LISTENER_REMAINING',
      items: orphanLegacyListeners.map((l) => `${l.owner}:${l.event}`),
      detail: '检测到未清除的旧九号机事件监听器。',
    });
  }

  // 6. 检查县城专属包 H01–H05 覆盖情况；缺失项明确记入能力不足清单
  const mountedSet = new Set(mountedCountyPacks.map(String));
  const missingPacks = COUNTY_EXCLUSIVE_PACK_MANIFEST.filter((p) => !mountedSet.has(p.code) && !mountedSet.has(p.id));
  for (const mp of missingPacks) {
    capabilityGaps.push({
      code: `MISSING_${mp.code}`,
      title: mp.title,
      message: `当前新版构建未装配 ${mp.code}（${mp.title}），该功能暂不可用，可随时找回旧版县城 v5.5 原卡使用。`,
    });
  }

  if (!hostVerificationPassed) {
    capabilityGaps.push({
      code: 'HOST_AND_EXTERNAL_ENDPOINTS_UNVERIFIED',
      title: '隔离酒馆与外部端点实测待完成',
      message: '隔离酒馆 T01–T08、实体手机视口及外部生图/TTS 真实端点尚未实测（未验证）。',
    });
  }

  const offlineStripPassed = blockers.length === 0;
  return deepFreeze({
    ok: offlineStripPassed,
    sandboxVersion: COUNTY_V7_SANDBOX_VERSION,
    targetDir,
    offlineStripPassed,
    onlineBridgeEnabled: false,
    blockers,
    capabilityGaps,
    promptTrace: {
      total: tracedPrompts.length,
      orphanLegacyCount: orphanLegacyPrompts.length,
      duplicatePromptIds,
      sources: tracedPrompts,
    },
    listenerTrace: {
      total: tracedListeners.length,
      orphanLegacyCount: orphanLegacyListeners.length,
      listeners: tracedListeners,
    },
    hostVerification: hostVerificationPassed ? 'VERIFIED' : 'UNVERIFIED',
    officialSingleCardBuildAuthorized: false,
  });
}

/**
 * 评估县城新版在四种插件环境及中途切档下的行为矩阵：
 * uninstalled / legacy_plugin / os7_active / os7_disabled_mid_chat
 */
export function evaluateCountyEnvironmentSwitch({
  envMode = COUNTY_ENV_MODES.OS7_ACTIVE,
  previousEnvMode = null,
  hasActiveChatHistory = true,
  mountedCountyPacks = COUNTY_EXCLUSIVE_PACK_MANIFEST.map((p) => p.code),
} = {}) {
  const mode = Object.values(COUNTY_ENV_MODES).includes(envMode)
    ? envMode
    : COUNTY_ENV_MODES.UNINSTALLED;

  if (mode === COUNTY_ENV_MODES.UNINSTALLED) {
    return deepFreeze({
      envMode: mode,
      previousEnvMode,
      onlineBridgeEnabled: false,
      launchSecondPhone: false,
      canRetrieveOldCard: true,
      mainStoryPlayable: true,
      historyExportable: Boolean(hasActiveChatHistory),
      newDataPreservedSeparately: true,
      autoMigrateCrossVersion: false,
      os7PhoneAvailable: false,
      capabilityNotice: '未安装金河宇宙 OS 7.0 插件：县城新版随身机与专属扩展包不可用，仅保留纯文字主线；绝不启用在线桥接，可随时找回旧版县城 v5.5 原卡。',
    });
  }

  if (mode === COUNTY_ENV_MODES.LEGACY_PLUGIN) {
    return deepFreeze({
      envMode: mode,
      previousEnvMode,
      onlineBridgeEnabled: false,
      launchSecondPhone: false,
      canRetrieveOldCard: true,
      mainStoryPlayable: true,
      historyExportable: Boolean(hasActiveChatHistory),
      newDataPreservedSeparately: true,
      autoMigrateCrossVersion: false,
      os7PhoneAvailable: false,
      capabilityNotice: '检测到旧版插件（非 OS 7.0）：不支持县城新版随身机协议，不自动跨版本搬档、不启用在线桥接；请升级至 OS 7.0 或切回旧版县城 v5.5 原卡。',
    });
  }

  if (mode === COUNTY_ENV_MODES.OS7_DISABLED_MID_CHAT) {
    return deepFreeze({
      envMode: mode,
      previousEnvMode,
      onlineBridgeEnabled: false,
      launchSecondPhone: false,
      canRetrieveOldCard: true,
      mainStoryPlayable: true,
      backgroundTasksStopped: true,
      historyExportable: Boolean(hasActiveChatHistory),
      newDataPreservedSeparately: true,
      autoMigrateCrossVersion: false,
      os7PhoneAvailable: false,
      capabilityNotice: 'OS 7.0 随身机已在对话中途停用：已停止后续后台任务，历史消息仍可本地导出，主线剧情照常继续，且可随时找回旧版原卡。',
    });
  }

  // OS7_ACTIVE
  const missingPacks = COUNTY_EXCLUSIVE_PACK_MANIFEST
    .filter((p) => !mountedCountyPacks.includes(p.code) && !mountedCountyPacks.includes(p.id))
    .map((p) => `${p.code}(${p.title})`);

  return deepFreeze({
    envMode: mode,
    previousEnvMode,
    onlineBridgeEnabled: false,
    launchSecondPhone: false,
    canRetrieveOldCard: true,
    mainStoryPlayable: true,
    backgroundTasksStopped: false,
    historyExportable: Boolean(hasActiveChatHistory),
    newDataPreservedSeparately: true,
    autoMigrateCrossVersion: false,
    os7PhoneAvailable: true,
    missingPacks,
    capabilityNotice: missingPacks.length > 0
      ? `OS 7.0 已启用，但以下县城专属模块尚未装配：${missingPacks.join('、')}。`
      : 'OS 7.0 统一随身机与县城 H01–H05 专属包声明已就绪（隔离酒馆与实机仍标未验证）。',
  });
}
