/**
 * 金河宇宙 OS · 副模型统一预设池与分功能路由（aiRouter）
 *
 * 借鉴《金河九号随身机》feature_tools.js：
 * - 统一管理多个 OpenAI 兼容副模型预设（不含明文 Key，密钥仍存独立本地密钥仓）
 * - 支持按功能（细察密档 / 暗室私访 / 世间听风 / 剧情插图提词 / 外貌提炼 / 起居注 / 县志归并）分别指定模型预设
 * - 支持统一失败重试策略（0~2 次）与日常/瑟瑟场景档位绑定
 *
 * 纯 ESM，零 DOM / innerHTML / eval / Node 依赖。
 */

export const AI_ROUTER_FEATURES = Object.freeze([
  { key: 'dossier', label: '细察密档（人物调查）' },
  { key: 'privateVisit', label: '暗室私访（闭门互动）' },
  { key: 'tingfeng', label: '世间听风（市井回响）' },
  { key: 'storyImage', label: '剧情插图提词' },
  { key: 'portraitDiff', label: '外貌穿搭提炼' },
  { key: 'diaryClerk', label: '起居注 / 5+1 自动补记' },
  { key: 'chiefEditor', label: '县志归并（大总结）' },
  { key: 'chronicleSeal', label: '封存此生（史志编纂）' },
  { key: 'eraEvolution', label: '岁月推演（跨世演化与世界书）' },
]);

export const MAX_AI_ROUTER_PRESETS = 20;

function cleanStr(v, max = 300) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function clampNum(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function defaultAiRouterConfig() {
  return {
    enabled: false,
    defaultPresetId: '',
    presets: [],
    perFeature: {
      dossier: '',
      privateVisit: '',
      tingfeng: '',
      storyImage: '',
      portraitDiff: '',
      diaryClerk: '',
      chiefEditor: '',
      chronicleSeal: '',
      eraEvolution: '',
    },
    scenePresetIds: {
      daily: '',
      nsfw: '',
    },
    retry: {
      maxRetries: 1,
      backoffMs: 1000,
    },
  };
}

export function normalizeAiRouterPreset(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const rawId = cleanStr(raw.id || '', 64).replace(/[^a-zA-Z0-9._-]/g, '');
  const id = rawId || `air_${Date.now().toString(36)}_${idx}`;
  const name = cleanStr(raw.name || '', 64) || `副模型预设 ${idx + 1}`;
  const baseUrl = cleanStr(raw.baseUrl || '', 300);
  const model = cleanStr(raw.model || '', 120);
  // 严格剥离任何可能误传入的密钥字段
  return {
    id,
    name,
    baseUrl,
    model,
    temperature: clampNum(raw.temperature, 0.35, 0, 2),
    maxTokens: (raw.maxTokens === undefined || raw.maxTokens === null || raw.maxTokens === '' || !Number.isFinite(Number(raw.maxTokens)))
      ? 900
      : (Number(raw.maxTokens) <= 0 ? 0 : Math.max(1, Math.round(Number(raw.maxTokens)))),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function normalizeAiRouterConfig(raw) {
  const base = defaultAiRouterConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const presets = [];
  if (Array.isArray(src.presets)) {
    for (let i = 0; i < src.presets.length; i += 1) {
      const p = normalizeAiRouterPreset(src.presets[i], i);
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      presets.push(p);
      if (presets.length >= MAX_AI_ROUTER_PRESETS) break;
    }
  }
  const validId = (id) => {
    const s = cleanStr(id || '', 64);
    return s && presets.some((p) => p.id === s) ? s : '';
  };

  const perFeature = {};
  for (const f of AI_ROUTER_FEATURES) {
    perFeature[f.key] = validId(src.perFeature?.[f.key]);
  }

  return {
    enabled: Boolean(src.enabled),
    defaultPresetId: validId(src.defaultPresetId),
    presets,
    perFeature,
    scenePresetIds: {
      daily: validId(src.scenePresetIds?.daily),
      nsfw: validId(src.scenePresetIds?.nsfw),
    },
    retry: {
      maxRetries: Math.round(clampNum(src.retry?.maxRetries, base.retry.maxRetries, 0, 2)),
      backoffMs: Math.round(clampNum(src.retry?.backoffMs, base.retry.backoffMs, 300, 5000)),
    },
  };
}

/**
 * 解析某个功能最终应使用的副模型路由配置：
 * 优先级：分功能指定预设 > 当前场景档位预设（daily/nsfw） > 路由默认预设 > null（回退文房副手四槽）
 */
export function resolveFeatureAiRoute(routerCfgRaw, featureKey, { sceneMode = 'daily' } = {}) {
  const cfg = normalizeAiRouterConfig(routerCfgRaw);
  if (!cfg.enabled || !cfg.presets.length) return null;
  const featureId = cfg.perFeature?.[featureKey] || '';
  const sceneId = sceneMode === 'nsfw' ? cfg.scenePresetIds.nsfw : cfg.scenePresetIds.daily;
  const targetId = featureId || sceneId || cfg.defaultPresetId || '';
  if (!targetId) return null;
  const preset = cfg.presets.find((p) => p.id === targetId);
  if (!preset || !preset.baseUrl || !preset.model) return null;
  return {
    preset,
    source: featureId ? 'per_feature' : sceneId ? `scene_${sceneMode}` : 'default',
    retry: cfg.retry,
  };
}

/**
 * 将解析出的 aiRouter 预设转换为临时 scribeAssistants 配置切片，供 runCompletion 复用同一安全通道与协议校验
 */
export function buildScribeConfigWithRoute(baseScribeCfg, route, fallbackSlot = 'diaryClerk') {
  if (!route?.preset) return { scribeCfg: baseScribeCfg, slot: fallbackSlot };
  const targetSlot = fallbackSlot === 'chiefEditor' ? 'chiefEditor' : 'diaryClerk';
  const baseSlots = baseScribeCfg?.slots || {};
  return {
    slot: targetSlot,
    scribeCfg: {
      ...(baseScribeCfg || {}),
      slots: {
        ...baseSlots,
        [targetSlot]: {
          ...(baseSlots[targetSlot] || {}),
          enabled: true,
          baseUrl: route.preset.baseUrl,
          model: route.preset.model,
        },
      },
    },
  };
}
