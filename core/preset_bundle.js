/**
 * 金河宇宙 OS · 配置与预设一键分享包（jinhe-preset-bundle-v1）
 *
 * 将「记忆提示词预设 + 画师串预设 + 生图渠道参数模板 + 副模型路由预设池 + 角色衣柜套组」
 * 打包为纯 JSON 供玩家群内一键导出/导入分享。
 *
 * 安全红线：
 * 1. 绝不包含任何 API Key / Token / 密钥字段（导出与导入双向硬剥离）；
 * 2. 导入默认采用安全增量合并（不删除玩家已有自定义预设，不覆盖任何本地密钥）。
 *
 * 纯 ESM，零 DOM / innerHTML / eval / Node 依赖。
 */

import { normalizeAiRouterConfig } from './ai_router.js';
import { normalizeMemoryPromptsConfig } from './memory_prompts.js';
import { normalizePromptBudgetCenterConfig } from './prompt_budget_center.js';

export const PRESET_BUNDLE_SCHEMA = 'jinhe-preset-bundle-v1';

const SECRET_KEYS_RE = /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|bearer[_-]?token|id[_-]?token|^token$|secret|password|authorization|cookie|bearer)/i;
const UNSAFE_OBJ_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripSecretsDeep(val) {
  if (Array.isArray(val)) return val.map(stripSecretsDeep);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (UNSAFE_OBJ_KEYS.has(k) || SECRET_KEYS_RE.test(k)) continue;
      out[k] = stripSecretsDeep(v);
    }
    return out;
  }
  return val;
}

function cleanChannelTemplates(channelsRaw) {
  if (!channelsRaw || typeof channelsRaw !== 'object') return {};
  const out = {};
  for (const [cid, ch] of Object.entries(channelsRaw)) {
    if (UNSAFE_OBJ_KEYS.has(cid) || !ch || typeof ch !== 'object') continue;
    out[cid] = stripSecretsDeep({
      base: typeof ch.base === 'string' ? ch.base.trim().slice(0, 300) : '',
      model: typeof ch.model === 'string' ? ch.model.trim().slice(0, 140) : '',
      method: ch.method === 'chat' ? 'chat' : 'image',
      width: Number(ch.width) || 832,
      height: Number(ch.height) || 1216,
      steps: Number(ch.steps) || 28,
      scale: Number(ch.scale) || 5.5,
      sampler: typeof ch.sampler === 'string' ? ch.sampler.slice(0, 64) : '',
      noiseSchedule: typeof ch.noiseSchedule === 'string' ? ch.noiseSchedule.slice(0, 64) : '',
      artistPrompt: typeof ch.artistPrompt === 'string' ? ch.artistPrompt.slice(0, 1500) : '',
      positivePrompt: typeof ch.positivePrompt === 'string' ? ch.positivePrompt.slice(0, 1500) : '',
      negativePrompt: typeof ch.negativePrompt === 'string' ? ch.negativePrompt.slice(0, 1500) : '',
      useStProxy: Boolean(ch.useStProxy),
    });
  }
  return out;
}

/**
 * 导出脱敏配置与预设分享包（严格零密钥）
 */
export function exportPresetBundle({
  title = '金河宇宙预设分享包',
  author = '',
  scribeAssistants = null,
  aiRouter = null,
  promptBudgetCenter = null,
  mediaConfig = null,
  artistPresets = [],
  wardrobeOutfits = [],
} = {}) {
  const mp = normalizeMemoryPromptsConfig(scribeAssistants?.memoryPrompts);
  const router = normalizeAiRouterConfig(aiRouter);
  const pbc = normalizePromptBudgetCenterConfig(promptBudgetCenter);
  const cleanArtists = Array.isArray(artistPresets)
    ? artistPresets
        .filter((p) => p && typeof p === 'object' && !p.builtIn && !p.builtin)
        .slice(0, 40)
        .map((p) => stripSecretsDeep({
          id: String(p.id || '').slice(0, 64),
          name: String(p.name || '').slice(0, 64),
          artistPrompt: String(p.artistPrompt || '').slice(0, 1500),
          positivePrompt: String(p.positivePrompt || '').slice(0, 1500),
          negativePrompt: String(p.negativePrompt || '').slice(0, 1500),
          channel: String(p.channel || '').slice(0, 32),
        }))
    : [];
  const cleanOutfits = Array.isArray(wardrobeOutfits)
    ? wardrobeOutfits
        .filter((o) => o && typeof o === 'object' && !o.builtIn && !o.builtin)
        .slice(0, 40)
        .map((o) => stripSecretsDeep({
          id: String(o.id || '').slice(0, 64),
          actorKey: String(o.actorKey || '').slice(0, 80),
          name: String(o.name || '').slice(0, 48),
          category: String(o.category || '自定义').slice(0, 24),
          tags: String(o.tags || '').slice(0, 600),
          clothing: String(o.clothing || '').slice(0, 400),
          accessories: String(o.accessories || '').slice(0, 400),
          note: String(o.note || '').slice(0, 200),
          favorite: Boolean(o.favorite),
        }))
    : [];

  return {
    schema: PRESET_BUNDLE_SCHEMA,
    exportedAt: new Date().toISOString(),
    title: String(title || '金河宇宙预设分享包').trim().slice(0, 80),
    author: String(author || '').trim().slice(0, 48),
    containsSecrets: false,
    memoryPrompts: {
      mode: mp.mode,
      activePresetId: mp.activePresetId,
      includeArchivistFramingWithSt: mp.includeArchivistFramingWithSt,
      customPresets: stripSecretsDeep(mp.customPresets),
    },
    aiRouter: {
      enabled: router.enabled,
      presets: stripSecretsDeep(router.presets),
      perFeature: stripSecretsDeep(router.perFeature),
      retry: router.retry,
    },
    promptBudgetCenter: {
      budgets: stripSecretsDeep(pbc.budgets),
      promptPresets: stripSecretsDeep(pbc.promptPresets),
      activePresetByFeature: stripSecretsDeep(pbc.activePresetByFeature),
    },
    mediaChannelTemplates: cleanChannelTemplates(mediaConfig?.channels),
    artistPresets: cleanArtists,
    wardrobeOutfits: cleanOutfits,
  };
}

/**
 * 校验并解析导入的预设分享包（支持 JSON 字符串或对象，双向剥离密钥）
 */
export function parsePresetBundle(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      return { ok: false, error: 'INVALID_JSON', message: '预设包不是合法的 JSON 格式' };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'INVALID_BUNDLE', message: '预设包结构无效' };
  }
  if (obj.schema !== PRESET_BUNDLE_SCHEMA) {
    return { ok: false, error: 'UNSUPPORTED_SCHEMA', message: `不支持的预设包格式（需 ${PRESET_BUNDLE_SCHEMA}）` };
  }
  const clean = stripSecretsDeep(obj);
  const mp = normalizeMemoryPromptsConfig(clean.memoryPrompts);
  const router = normalizeAiRouterConfig(clean.aiRouter);
  const pbc = clean.promptBudgetCenter ? normalizePromptBudgetCenterConfig(clean.promptBudgetCenter) : null;
  const cleanImportedArtists = Array.isArray(clean.artistPresets)
    ? clean.artistPresets
        .filter((p) => p && typeof p === 'object' && !Array.isArray(p))
        .slice(0, 40)
        .map((p) => ({
          id: String(p.id || '').slice(0, 64),
          name: String(p.name || '').slice(0, 64),
          artistPrompt: String(p.artistPrompt || '').slice(0, 1500),
          positivePrompt: String(p.positivePrompt || '').slice(0, 1500),
          negativePrompt: String(p.negativePrompt || '').slice(0, 1500),
          channel: String(p.channel || '').slice(0, 32),
          builtIn: false,
        }))
    : [];
  const cleanImportedOutfits = Array.isArray(clean.wardrobeOutfits)
    ? clean.wardrobeOutfits
        .filter((o) => o && typeof o === 'object' && !Array.isArray(o))
        .slice(0, 40)
        .map((o) => ({
          id: String(o.id || '').slice(0, 64),
          actorKey: String(o.actorKey || '').slice(0, 80),
          name: String(o.name || '').slice(0, 48),
          category: String(o.category || '自定义').slice(0, 24),
          tags: String(o.tags || '').slice(0, 600),
          clothing: String(o.clothing || '').slice(0, 400),
          accessories: String(o.accessories || '').slice(0, 400),
          note: String(o.note || '').slice(0, 200),
          favorite: Boolean(o.favorite),
          builtIn: false,
        }))
    : [];
  return {
    ok: true,
    bundle: {
      schema: PRESET_BUNDLE_SCHEMA,
      title: String(clean.title || '导入的预设包').slice(0, 80),
      author: String(clean.author || '').slice(0, 48),
      memoryPromptPresets: mp.customPresets,
      aiRouterPresets: router.presets,
      promptBudgetCenter: pbc,
      mediaChannelTemplates: cleanChannelTemplates(clean.mediaChannelTemplates),
      artistPresets: cleanImportedArtists,
      wardrobeOutfits: cleanImportedOutfits,
    },
  };
}
