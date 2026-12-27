/**
 * 金河宇宙 OS 6.4 — L3 轻卡生态引擎（纯浏览器 ESM，零 DOM 依赖）
 * - 支持 L3 轻卡声明：新卡只需提供设定、开场白、世界书与轻量 runtimeV4 声明
 * - 大厅、舞台、0 层状态栏、随身设备、舆图、生图、记忆与跨世传承全部由金河宇宙 OS 6.x 插件托管
 * - 旧 5 张 L1/L2 卡继续保持独立可玩，零破坏兼容
 */

export const LIGHT_CARD_SCHEMA_VERSION = '6.4.0';

export const CARD_RUNTIME_TIERS = Object.freeze([
  'L1_full_script',
  'L2_hybrid',
  'L3_light',
]);

export const PLUGIN_HOSTED_CAPABILITIES = Object.freeze([
  'lobby',
  'stage',
  'global_hud',
  'phone',
  'atlas',
  'media',
  'memory',
  'heritage',
]);

export const ERA_DEFAULT_DEVICES = Object.freeze({
  ancient: 'ledger',
  modern: 'phone',
  wasteland: 'terminal',
  xianxia: 'jade_slip',
  maritime: 'logbook',
  occult: 'grimoire',
});

const SAFE_CARD_ID_RE = /^[a-z0-9][a-z0-9._-]{2,80}$/;

/**
 * 校验一张卡片声明是否符合 L3 轻卡规范
 */
export function validateLightCardDeclaration(raw) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, tier: null, errors: ['declaration_not_object'], warnings, normalized: null };
  }

  const cardId = String(raw.cardId || '').trim();
  if (!SAFE_CARD_ID_RE.test(cardId)) errors.push('invalid_card_id');

  const title = String(raw.title || '').trim();
  if (!title) errors.push('missing_title');

  const era = String(raw.era || 'modern').trim().toLowerCase();
  if (!era) errors.push('missing_era');

  const rt = raw.runtimeV4 && typeof raw.runtimeV4 === 'object' ? raw.runtimeV4 : {};
  const tier = CARD_RUNTIME_TIERS.includes(rt.tier) ? rt.tier : 'L3_light';
  const hasCoreContent = Boolean(
    (typeof raw.lore === 'string' && raw.lore.trim()) ||
    (typeof raw.greeting === 'string' && raw.greeting.trim()) ||
    (Array.isArray(raw.worldbook) && raw.worldbook.length > 0)
  );
  if (!hasCoreContent) {
    warnings.push('no_lore_greeting_or_worldbook');
  }

  const customScripts = Array.isArray(raw.embeddedScripts) ? raw.embeddedScripts : [];
  if (tier === 'L3_light' && customScripts.length > 0) {
    warnings.push('l3_light_card_should_not_embed_heavy_scripts');
  }

  const preferredDevice = String(
    rt.preferredDevice || ERA_DEFAULT_DEVICES[era] || 'phone'
  ).trim();

  const normalized = errors.length === 0
    ? {
        cardId,
        title,
        version: String(raw.version || '1.0.0').trim(),
        era,
        tagline: String(raw.tagline || '').trim(),
        hasLore: Boolean(typeof raw.lore === 'string' && raw.lore.trim()),
        hasGreeting: Boolean(typeof raw.greeting === 'string' && raw.greeting.trim()),
        worldbookCount: Array.isArray(raw.worldbook) ? raw.worldbook.length : 0,
        runtimeV4: {
          tier,
          supportsGlobalHud: rt.supportsGlobalHud !== false,
          suppressFloorHudInImmersive: rt.suppressFloorHudInImmersive !== false,
          preferredDevice,
          luanhongStrictGate: rt.luanhongStrictGate === true,
          phone: {
            enabled: rt.phone?.enabled !== false,
            deviceType: String(rt.phone?.deviceType || preferredDevice),
            deviceTitle: String(rt.phone?.deviceTitle || `${title} · 随身终端`),
            customApps: Array.isArray(rt.phone?.customApps) ? rt.phone.customApps : [],
          },
          dlcIds: Array.isArray(rt.dlcIds)
            ? Array.from(new Set(rt.dlcIds.map((x) => String(x).trim()).filter(Boolean)))
            : [],
          hostedByPlugin: Array.isArray(rt.hostedByPlugin) && rt.hostedByPlugin.length > 0
            ? rt.hostedByPlugin.filter((cap) => PLUGIN_HOSTED_CAPABILITIES.includes(cap))
            : [...PLUGIN_HOSTED_CAPABILITIES],
        },
      }
    : null;

  return { ok: errors.length === 0, tier, errors, warnings, normalized };
}

/**
 * 判断卡片是否运行在 L3 轻卡模式（不干扰既有 L1/L2 独立卡）
 */
export function canRunAsLightCard(cardRecord) {
  if (!cardRecord || typeof cardRecord !== 'object') return false;
  if (cardRecord.runtimeV4?.tier === 'L3_light') return true;
  if (cardRecord.protectedUniPhone === true) return false;
  if (cardRecord.preserveFeiyuanKey === true) return false;
  if (cardRecord.runtimeV4?.tier === 'L1_full_script' || cardRecord.runtimeV4?.tier === 'L2_hybrid') {
    return false;
  }
  return Array.isArray(cardRecord.runtimeV4?.hostedByPlugin) &&
    cardRecord.runtimeV4.hostedByPlugin.length >= 4;
}

/**
 * 将 L3 轻卡声明编译为金河宇宙 OS 6.x 运行时托管契约
 */
export function compileLightCardRuntime(raw) {
  const check = validateLightCardDeclaration(raw);
  if (!check.ok) {
    return {
      ok: false,
      errors: check.errors,
      warnings: check.warnings,
      runtimeContract: null,
    };
  }
  const n = check.normalized;
  const hosted = new Set(n.runtimeV4.hostedByPlugin);
  const hostingMatrix = {};
  for (const cap of PLUGIN_HOSTED_CAPABILITIES) {
    hostingMatrix[cap] = hosted.has(cap) ? 'jinhe_os_plugin' : 'card_native';
  }

  return {
    ok: true,
    errors: [],
    warnings: check.warnings,
    runtimeContract: {
      schemaVersion: LIGHT_CARD_SCHEMA_VERSION,
      cardId: n.cardId,
      title: n.title,
      era: n.era,
      tier: n.runtimeV4.tier,
      isLightCard: n.runtimeV4.tier === 'L3_light',
      requiresLegacyScripts: n.runtimeV4.tier !== 'L3_light',
      supportsGlobalHud: n.runtimeV4.supportsGlobalHud,
      suppressFloorHudInImmersive: n.runtimeV4.suppressFloorHudInImmersive,
      luanhongStrictGate: n.runtimeV4.luanhongStrictGate,
      phone: n.runtimeV4.phone,
      dlcIds: n.runtimeV4.dlcIds,
      hostingMatrix,
    },
  };
}

/**
 * 生成新卡作者可直接复制使用的最小 L3 轻卡 runtimeV4 模板
 */
export function buildLightCardStarterTemplate({
  cardId,
  title,
  era = 'modern',
  preferredDevice = null,
  tagline = '',
} = {}) {
  const safeEra = String(era || 'modern').trim().toLowerCase();
  const device = preferredDevice || ERA_DEFAULT_DEVICES[safeEra] || 'phone';
  return {
    cardId: String(cardId || 'jinhe.custom.demo').trim(),
    title: String(title || '金河新篇').trim(),
    version: '0.1.0',
    era: safeEra,
    tagline: String(tagline || '由金河宇宙 OS 6.x 托管 UI 与底座的 L3 轻卡').trim(),
    lore: '在此填写世界观设定摘要。',
    greeting: '在此填写开场白。',
    worldbook: [],
    runtimeV4: {
      tier: 'L3_light',
      supportsGlobalHud: true,
      suppressFloorHudInImmersive: true,
      preferredDevice: device,
      phone: {
        enabled: true,
        deviceType: device,
        deviceTitle: `${String(title || '金河新篇').trim()} · 随身终端`,
        customApps: [],
      },
      dlcIds: [],
      hostedByPlugin: [...PLUGIN_HOSTED_CAPABILITIES],
    },
  };
}
