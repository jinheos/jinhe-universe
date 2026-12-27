/**
 * 金河宇宙 OS 7.0 · S4.5 九号机退役差异审计与门禁模块（纯浏览器 ESM，懒加载）
 *
 * 职责：
 * 1. 按《04_九号机源码核对索引.md》的 428 个按钮候选，逐项映射到继承表编号（P01~M05）、
 *    OS 7.0 新入口与迁移状态（绝不静默丢弃任何候选）。
 * 2. 登记并校验 03_phone_host.js 之外的外部调用者（运行时硬依赖 vs 构建脚本 vs 文案/测试）。
 * 3. 提供退役签收硬门禁（evaluateLegacyRetirementGate）：
 *    只要仍有未归属候选、未迁移有效入口、未解耦外部调用者、原件指纹偏差或隔离宿主未验项，
 *    严禁签成全量退役。
 */

export const RETIREMENT_SIGNOFF_STATUS = Object.freeze({
  BLOCKED: 'BLOCKED_RETAIN_LEGACY_PHONE',
  APPROVED: 'APPROVED_FULL_RETIREMENT',
});

export const CANDIDATE_STATUS = Object.freeze({
  PLUGIN_CORE_MIGRATED: 'plugin_core_migrated',
  COUNTY_PACK_PENDING: 'county_pack_pending',
  HISTORICAL_OVERRIDE: 'historical_override',
  PENDING_HOST_VERIFICATION: 'pending_host_verification',
  UNCLASSIFIED: 'unclassified',
});

/**
 * 已知经 jinhe_fusion_p2.js 覆盖或早期基础页遗留的历史候选（保留证据，不复活重复写入）
 */
const HISTORICAL_OVERRIDE_ACTIONS = new Set([
  'os-live',
  'os-lock-camera',
  'os-camera-preset',
  'sample-photo',
  'pulse-stop',
  'jf2-life-count',
  'jf2-life-refresh',
  'jf2-life-tab',
  'jh-look-group',
  'jh-round',
  'jh-angle',
  'jh-day',
  'jh-level',
  'jh-time',
  'ref-tab',
  'design-export',
  'design-undo',
  'choose-cover-album',
  'choose-cover-source',
  'reset-live-cover',
  'upload-live-cover',
  'use-cover-photo',
  'scene-dialog',
  'venuePanel',
]);

/**
 * 强依赖隔离酒馆宿主或外部真实端点（离线单测无法替代，必须标记待宿主实测）
 */
const HOST_VERIFICATION_PREFIXES = [
  'test-',
  'models',
  'workflow-comfy',
  'forward-',
  'novel-model',
  'tts-',
  'os-voice-',
  'os-speak-',
  'send-draft-to-tavern',
  'open-original-image',
  'jh3-story-',
  'jh3-scene-',
  'jh3-route-',
];

/**
 * 按前缀/精确名映射到继承表编号、OS 7.0 新入口与迁移状态
 * 规则按顺序匹配，首条命中即返回。
 */
const ACTION_RULES = [
  // H02 车库（县城专属内容包，28 款车行车型待 S6.2 县城包落地）
  {
    match: (a) => a.startsWith('jf2-garage-') || a === 'jf2-drive-draft',
    code: 'H02',
    domain: 'county_pack_garage',
    targetEntry: 'county_pack:garage (S6.2) + core/wallet_settlement.js',
    status: CANDIDATE_STATUS.COUNTY_PACK_PENDING,
    note: '车库 28 款车行与改装规则属县城专属包；结算底座已由 S4.2 wallet_settlement 承接，UI 与车型包待 S6.2 接入。',
  },
  // H03 不夜城与暗市私历（县城专属包）
  {
    match: (a) => a.startsWith('jf2-night-'),
    code: 'H03',
    domain: 'county_pack_nightlife',
    targetEntry: 'county_pack:nightlife (S6.2) + core/phone_media_suite.js(private_visit)',
    status: CANDIDATE_STATUS.COUNTY_PACK_PENDING,
    note: '不夜城场地、分级展示与私历属县城专属包；私密隔离闸门已在 S4.3 落地，县城玩法界面待 S6.2。',
  },
  // H04 金河浏览器（阅读页禁脚本）
  {
    match: (a) => a.startsWith('jf2-br-'),
    code: 'H04',
    domain: 'county_pack_browser',
    targetEntry: 'county_pack:browser (S6.2) + core/phone_media_suite.js(global_search)',
    status: CANDIDATE_STATUS.COUNTY_PACK_PENDING,
    note: '离线检索底座已在 S4.3 就绪，静态无脚本浏览器阅读器视图待 S6.2 县城接入。',
  },
  // H05 谁是卧底小游戏
  {
    match: (a) => a.startsWith('jf2-game-'),
    code: 'H05',
    domain: 'county_pack_minigame',
    targetEntry: 'county_pack:undercover_game (S6.2)',
    status: CANDIDATE_STATUS.COUNTY_PACK_PENDING,
    note: '四人局谁是卧底属县城休闲模块，尚未迁入通用插件独立界面。',
  },
  // H01 金河淘货与穿搭试穿
  {
    match: (a) => a.startsWith('jf2-shop-') || a === 'jh-shop-recipient' || a === 'add-custom-look' || a === 'generate-custom-look',
    code: 'H01',
    domain: 'shopping_and_wardrobe',
    targetEntry: 'core/wallet_settlement.js + core/phone_media_suite.js(wardrobe) + county_pack:shop (S6.2)',
    status: CANDIDATE_STATUS.COUNTY_PACK_PENDING,
    note: '购物扣款/凭证与衣柜能力已在 S4.2/S4.3 就绪，县城商品目录与试穿交互待 S6.2 装配。',
  },
  // M01-M05 应用商城
  {
    match: (a) => a.startsWith('market-') || a === 'jf2-market-ext' || a.startsWith('jf2-ext-'),
    code: 'M01-M05',
    domain: 'app_store',
    targetEntry: 'core/app_store_and_tools.js (createAppStoreRuntime)',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '15 类权限闸门、沙盒隔离、同名校验、五套件隔离试装与回退已在 S4.4 完成离线验证。',
  },
  // S05 诊断医生与 Agent 停止
  {
    match: (a) => a.startsWith('jinhe-doctor-') || a === 'jinhe-agent-stop',
    code: 'S05',
    domain: 'diagnostics',
    targetEntry: 'core/doctor.js + core/app_store_and_tools.js (buildOs7RedactedDiagnosticSnapshot)',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '脱敏诊断与只读检查已在 S4.4 对接，停止控制由任务运行器承接。',
  },
  // S01 主题与外观
  {
    match: (a) => a.startsWith('theme-') || a === 'wallpaper' || a === 'settings-tab',
    code: 'S01',
    domain: 'themes_settings',
    targetEntry: 'core/shell_engine.js + styles/phone.css',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '六主题、独立阅读偏好与壁纸配置已在 S2.4/S3.2 承接。',
  },
  // S02/S04 模型路由、语音 TTS、测试连接
  {
    match: (a) =>
      a.startsWith('tts-') ||
      a.startsWith('os-voice-') ||
      a.startsWith('os-speak-') ||
      a.startsWith('test-') ||
      a.startsWith('forward-') ||
      a.startsWith('models') ||
      a === 'workflow-comfy' ||
      a === 'novel-model' ||
      a === 'phone-prompt-reset' ||
      a === 'jh3-scene-models' ||
      a === 'jh3-scene-remove' ||
      a === 'jh3-route-remove',
    code: 'S02/S04/I04',
    domain: 'routing_and_tts',
    targetEntry: 'core/ai_router.js + core/sound_fx.js + core/phone_media_suite.js(voice)',
    status: CANDIDATE_STATUS.PENDING_HOST_VERIFICATION,
    note: '模型路由与异常降级已离线覆盖，真实外部 ComfyUI/NAI/TTS 端点需在隔离宿主实测。',
  },
  // I01-I03 相册、生图、立绘、剧情插图
  {
    match: (a) =>
      a.startsWith('album-') ||
      a.startsWith('image-') ||
      a.startsWith('photo-') ||
      a.startsWith('jh3-album-') ||
      a.startsWith('jh3-portrait-') ||
      a.startsWith('jh3-story-') ||
      a.startsWith('jh3-image-') ||
      a === 'jh3-tags-derive' ||
      a === 'jf2-image-open' ||
      a === 'jf2-img2-gen' ||
      a === 'jf2-article-photo' ||
      a === 'view-photo' ||
      a === 'translate-image' ||
      a === 'open-original-image',
    code: 'I01-I03',
    domain: 'media_portraits_story_images',
    targetEntry: 'core/media_hub.js + core/story_images.js + core/phone_media_suite.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '立绘/相册/可见缩略图池/剧情插图与 6 项异常边界已在 S4.3 完成离线验证。',
  },
  // G01-G03 玩法指导、大调查/大采访档案
  {
    match: (a) => a.startsWith('jh3-play-') || a.startsWith('jh3-dossier-') || a === 'jh3-go-dossier' || a === 'jh3-guidance-undo',
    code: 'G01-G03',
    domain: 'director_and_dossier',
    targetEntry: 'core/director_mixer.js + core/dossier_engine.js + core/phone_media_suite.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '指导撤销、档案解锁与私密隔离已在 S4.3 完成插件级验证。',
  },
  // V01-V02 万世留痕中枢与石碑
  {
    match: (a) => a.startsWith('jh3-os-'),
    code: 'V01-V02',
    domain: 'annals_and_stones',
    targetEntry: 'core/chronicle.js + core/phone_media_suite.js(stones)',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '万世留痕中枢、石碑导出与公开字段过滤已在插件原生内核中承接。',
  },
  // J01-J03 记忆本、编年史、全机搜索
  {
    match: (a) =>
      a.startsWith('mem-') ||
      a.startsWith('jh-memory-') ||
      a.startsWith('jf2-mem-') ||
      a.startsWith('jf2-pe-') ||
      a === 'jf2-pin-mem' ||
      a === 'jf2-chr-filter' ||
      a.startsWith('jf-search-') ||
      a === 'jf2-search-jump' ||
      a.startsWith('jh-calendar-') ||
      a === 'jh-today-clues',
    code: 'J01-J03',
    domain: 'memory_and_search',
    targetEntry: 'core/memory_vault.js + core/phone_media_suite.js(memory,global_search) + core/living_world_facts.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '记忆同步、全机离线搜索与单事实手账投影已在 S4.1/S4.3 完成离线验证。',
  },
  // L01-L03 地图、地点、出行、物业点位
  {
    match: (a) =>
      a.startsWith('gta-') ||
      a.startsWith('map-') ||
      a.startsWith('place-') ||
      a === 'destination' ||
      a === 'route-draft' ||
      a === 'os-location' ||
      a === 'os-location-dialog' ||
      a === 'os-radar-person' ||
      a === 'invite',
    code: 'L01-L03',
    domain: 'map_and_itinerary',
    targetEntry: 'core/atlas_engine.js + core/map_projection.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '非破坏单卡地图投影、母图保护、历史地名版本与出行联动已在 S4.2 完成离线验证。',
  },
  // W01-W04 钱包、支付、物业、委托
  {
    match: (a) =>
      a.startsWith('wallet-') ||
      a.includes('payment') ||
      a.includes('property') ||
      a === 'cash-shortcut' ||
      a === 'gift-amount' ||
      a === 'gift-dialog' ||
      a === 'os-group-gift' ||
      a === 'os-group-gift-amount' ||
      a === 'social-gift-cancel' ||
      a === 'edit-receipt' ||
      a === 'life-job' ||
      a === 'life-complete' ||
      a === 'life-complete-ask',
    code: 'W01-W04',
    domain: 'wallet_settlement',
    targetEntry: 'core/ledger_engine.js + core/wallet_settlement.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '五步结算、并发防重扣、凭证核验与委托/买断副作用已在 S4.2 完成离线验证。',
  },
  // D01-D03 朋友圈、贴吧、微博、小红薯、同城
  {
    match: (a) =>
      a.startsWith('life-') ||
      a.startsWith('jf2-tb-') ||
      a.startsWith('jf2-wb-') ||
      a.startsWith('jf2-xhs-') ||
      a.startsWith('jf2-social-') ||
      a.startsWith('wx-mo-') ||
      a === 'moment-count-pick' ||
      a === 'refresh-moments' ||
      a === 'like' ||
      a === 'comment',
    code: 'D01-D03',
    domain: 'social_feeds',
    targetEntry: 'core/living_world_facts.js + core/social_card_parser.js + core/phone_media_suite.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '单事实五面投影、声望传播分级与 30 平台社交卡片双端消费已在 S2.5/S4.1/S4.3 完成离线验证。',
  },
  // C01-C10 绿泡泡私聊、群聊、通话、窥私、贴纸表情、主动来信
  {
    match: (a) =>
      a.startsWith('social-') ||
      a.startsWith('os-chat') ||
      a.startsWith('os-group-') ||
      a.startsWith('os-emoji') ||
      a.startsWith('os-sticker-') ||
      a.startsWith('os-proactive') ||
      a.startsWith('wx-') ||
      a.startsWith('jf-dial-') ||
      a.startsWith('jf-call-') ||
      a.startsWith('jf-spy-') ||
      a === 'jf-group-atmo' ||
      a.startsWith('jf2-stk-') ||
      a === 'jh-chat-topic' ||
      a === 'chat-draft' ||
      a === 'copy-draft' ||
      a === 'jf2-draft' ||
      a === 'send-draft-to-tavern' ||
      a === 'toggle-phone-context' ||
      a === 'phone-summary' ||
      a === 'os-summary',
    code: 'C01-C10',
    domain: 'communications_and_proactive',
    targetEntry: 'core/phone_pipeline.js + core/proactive_outreach.js + core/social_identity.js + ui/phone_shell.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '持久消息游标、单解析双消费、主动来信合同与人脉网名身份已在 S3.1~S3.4 完成离线验证。',
  },
  // P01-P04 桌面壳体、锁屏、全局时间、通讯录人物档案与收藏库
  {
    match: (a) =>
      a.startsWith('archive-') ||
      a.startsWith('person-') ||
      a.startsWith('profile-') ||
      a.startsWith('os-lock') ||
      a === 'os-unlock' ||
      a === 'os-app' ||
      a === 'hub-app' ||
      a === 'contact' ||
      a === 'profile' ||
      a === 'open' ||
      a === 'close' ||
      a === 'global-time-open' ||
      a === 'preset-restore',
    code: 'P01-P04',
    domain: 'shell_contacts_clock',
    targetEntry: 'ui/phone_shell.js + core/unified_clock.js + core/social_identity.js',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '双布局桌面壳体、锁屏、统一时钟与稳定人物档案已在 S1.5/S3.2 完成离线验证。',
  },
  // E01-E02 金手指与原始变量维护
  {
    match: (a) =>
      a.startsWith('edit-') ||
      a.startsWith('raw-') ||
      a.startsWith('restore-') ||
      a === 'quick-edit' ||
      a === 'add' ||
      a === 'add-item' ||
      a === 'remove-item',
    code: 'E01-E02',
    domain: 'cheat_console_editor',
    targetEntry: 'core/app_store_and_tools.js (createCheatConsole)',
    status: CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED,
    note: '显式开启、审计日志、凭证防篡改与回退撤销已在 S4.4 完成离线验证。',
  },
];

/**
 * 对单个动作候选进行归属分类
 * @param {string} actionName
 * @param {string} [sourceFile]
 */
export function classifyLegacyActionCandidate(actionName, sourceFile = '') {
  const name = String(actionName || '').trim();
  if (!name) {
    return {
      action: name,
      sourceFile,
      code: 'UNKNOWN',
      domain: 'unknown',
      targetEntry: '',
      status: CANDIDATE_STATUS.UNCLASSIFIED,
      note: '空候选名',
    };
  }
  if (HISTORICAL_OVERRIDE_ACTIONS.has(name)) {
    return {
      action: name,
      sourceFile,
      code: 'H06/LEGACY',
      domain: 'historical_override',
      targetEntry: 'deprecated_in_v55_fusion_p2',
      status: CANDIDATE_STATUS.HISTORICAL_OVERRIDE,
      note: '旧基础页历史入口或已被 jinhe_fusion_p2 覆盖，保留覆盖证据，不在 7.0 复活重复写入。',
    };
  }
  for (const rule of ACTION_RULES) {
    if (rule.match(name)) {
      const needsHost = HOST_VERIFICATION_PREFIXES.some((p) => name.startsWith(p));
      return {
        action: name,
        sourceFile,
        code: rule.code,
        domain: rule.domain,
        targetEntry: rule.targetEntry,
        status:
          needsHost && rule.status === CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED
            ? CANDIDATE_STATUS.PENDING_HOST_VERIFICATION
            : rule.status,
        note: rule.note,
      };
    }
  }
  return {
    action: name,
    sourceFile,
    code: 'UNMAPPED',
    domain: 'unmapped',
    targetEntry: '',
    status: CANDIDATE_STATUS.UNCLASSIFIED,
    note: '尚未归属到继承表编号，阻断退役签收。',
  };
}

/**
 * 已知的 03_phone_host.js 外部调用者结构定义（用于与实扫结果核对）
 */
export const KNOWN_EXTERNAL_CALLER_CATEGORIES = Object.freeze([
  'runtime_hard_dependency',
  'build_and_manifest',
  'card_meta_and_worldbook',
  'legacy_test_harness',
]);

/**
 * 构建 S4.5 旧机退役差异汇总报告
 * @param {{
 *   candidates: Array<string | { action: string, sourceFile?: string }>,
 *   shaChecks?: Array<{ file: string, matched: boolean }>,
 *   externalCallers?: Array<{ file: string, category: string, resolvedInV7?: boolean, detail?: string }>,
 *   unverifiedHostChecks?: string[],
 *   authorSignoff?: boolean
 * }} input
 */
export function buildLegacyRetirementDiff(input = {}) {
  const rawCandidates = Array.isArray(input.candidates) ? input.candidates : [];
  const seen = new Set();
  const classified = [];
  for (const item of rawCandidates) {
    const action = typeof item === 'string' ? item : item?.action;
    const sourceFile = typeof item === 'string' ? '' : item?.sourceFile || '';
    if (!action || seen.has(action)) continue;
    seen.add(action);
    classified.push(classifyLegacyActionCandidate(action, sourceFile));
  }

  const countsByStatus = {
    [CANDIDATE_STATUS.PLUGIN_CORE_MIGRATED]: 0,
    [CANDIDATE_STATUS.COUNTY_PACK_PENDING]: 0,
    [CANDIDATE_STATUS.HISTORICAL_OVERRIDE]: 0,
    [CANDIDATE_STATUS.PENDING_HOST_VERIFICATION]: 0,
    [CANDIDATE_STATUS.UNCLASSIFIED]: 0,
  };
  const countsByCode = {};

  for (const row of classified) {
    countsByStatus[row.status] = (countsByStatus[row.status] || 0) + 1;
    countsByCode[row.code] = (countsByCode[row.code] || 0) + 1;
  }

  const shaChecks = Array.isArray(input.shaChecks) ? input.shaChecks : [];
  const shaMismatch = shaChecks.filter((c) => !c.matched);

  const externalCallers = Array.isArray(input.externalCallers) ? input.externalCallers : [];
  const unresolvedRuntimeCallers = externalCallers.filter(
    (c) => c.category === 'runtime_hard_dependency' && !c.resolvedInV7
  );

  const unverifiedHostChecks = Array.isArray(input.unverifiedHostChecks)
    ? input.unverifiedHostChecks.filter(Boolean)
    : [];

  const summary = {
    totalUniqueCandidates: classified.length,
    countsByStatus,
    countsByCode,
    shaTotal: shaChecks.length,
    shaMatched: shaChecks.length - shaMismatch.length,
    shaMismatchCount: shaMismatch.length,
    externalCallerCount: externalCallers.length,
    unresolvedRuntimeCallerCount: unresolvedRuntimeCallers.length,
    unverifiedHostCheckCount: unverifiedHostChecks.length,
    authorSignoff: Boolean(input.authorSignoff),
  };

  const gate = evaluateLegacyRetirementGate({
    summary,
    classified,
    shaMismatch,
    unresolvedRuntimeCallers,
    unverifiedHostChecks,
  });

  return {
    version: 'os7-s4.5-retirement-diff-v1',
    summary,
    gate,
    classified,
    externalCallers,
    unverifiedHostChecks,
  };
}

/**
 * 退役签收硬门禁：
 * 仍有有效入口未迁移、存在未归属候选、03 外运行时硬依赖未解耦、指纹偏差或宿主实测未完成时，
 * 严禁签成全量退役。
 */
export function evaluateLegacyRetirementGate(report) {
  const s = report?.summary || {};
  const counts = s.countsByStatus || {};
  const blockers = [];

  if ((counts[CANDIDATE_STATUS.UNCLASSIFIED] || 0) > 0) {
    blockers.push(`UNCLASSIFIED_CANDIDATES:${counts[CANDIDATE_STATUS.UNCLASSIFIED]}`);
  }
  if ((counts[CANDIDATE_STATUS.COUNTY_PACK_PENDING] || 0) > 0) {
    blockers.push(`ACTIVE_COUNTY_PACK_PENDING:${counts[CANDIDATE_STATUS.COUNTY_PACK_PENDING]}`);
  }
  if ((counts[CANDIDATE_STATUS.PENDING_HOST_VERIFICATION] || 0) > 0) {
    blockers.push(`PENDING_HOST_VERIFICATION_ACTIONS:${counts[CANDIDATE_STATUS.PENDING_HOST_VERIFICATION]}`);
  }
  if ((s.unresolvedRuntimeCallerCount || 0) > 0) {
    blockers.push(`UNRESOLVED_03_EXTERNAL_CALLERS:${s.unresolvedRuntimeCallerCount}`);
  }
  if ((s.shaMismatchCount || 0) > 0) {
    blockers.push(`BASELINE_SHA256_MISMATCH:${s.shaMismatchCount}`);
  }
  if ((s.unverifiedHostCheckCount || 0) > 0) {
    blockers.push(`UNVERIFIED_ISOLATED_HOST_SUITES:${s.unverifiedHostCheckCount}`);
  }
  if (!s.authorSignoff) {
    blockers.push('AUTHOR_SIGNOFF_REQUIRED');
  }

  const canRetireLegacyPhone = blockers.length === 0;
  return {
    canRetireLegacyPhone,
    signoffStatus: canRetireLegacyPhone
      ? RETIREMENT_SIGNOFF_STATUS.APPROVED
      : RETIREMENT_SIGNOFF_STATUS.BLOCKED,
    blockers,
  };
}
