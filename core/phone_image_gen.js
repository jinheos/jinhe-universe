/**
 * 金河宇宙 OS 7.5 · 手机全 App 统一配图生图调度器（纯 ESM，零 DOM）
 *
 * 升级要点：
 * 1. 智能区分「预设人物」与「陌生黄推/多风格精神小妹/新创博主」：
 *    - 命中预设 15 姝时自动拼入其固定 DNA；
 *    - 陌生博主/黄推则优先使用该帖自带的 imagePrompt + 对应陌生人设视觉特征 + 玩家自选风格（绝不强塞预设人物长相！）；
 * 2. 自动拼接玩家在「设置 → AI 提示词编辑工坊」里自定义的正向生图词前缀与负向提示词；
 * 3. 严格尊重 r2_only 关闭生图开关与 6.1 屏蔽角色防漏。
 */

import { resolveCountyPresetDna } from './county_portrait_pool.js';
import { findStrangerPersona, PHONE_STYLE_PRESETS } from './phone_persona_pool.js';
import { loadPhoneSocialState } from './phone_social_store.js';

export const PHONE_IMAGE_GEN_MODES = Object.freeze([
  { id: 'manual_r2', label: '云端图库优先 + 手动一键现画（推荐）', desc: '平时 0 耗展示图库，点帖子上的「现画配图」再按需调用生图渠道' },
  { id: 'auto_ai', label: 'AI 刷帖时自动现画配图', desc: '点击各 App「AI 刷新」时自动为新生成内容调用生图渠道出图（按渠道计费）' },
  { id: 'r2_only', label: '仅用图库（关闭生图）', desc: '严格 0 生图消耗，禁止手机内发起生图请求' },
]);

export const PHONE_IMAGE_GEN_TIERS = Object.freeze([
  { id: 'sfw', label: '日常写实 SFW', promptHint: 'candid lifestyle smartphone photography, natural county-town lighting, stylish everyday outfit' },
  { id: 'ecchi', label: '极致擦边 Ecchi（默认）', promptHint: 'sensual alluring boudoir or nightlife smartphone mirror selfie, sheer black silk stockings, plunging neckline, seductive gaze, humid neon atmosphere' },
  { id: 'cosplay', label: '战服主题 Cosplay', promptHint: 'alluring cosplay outfit portrait, lace maid or bunny or cheongsam or nun attire, dramatic indoor lighting, high aesthetic detail' },
  { id: 'nsfw', label: '私密高辣 NSFW', promptHint: 'explicit intimate private bedroom or VIP suite scene, uncensored sensual pose, flushed skin, cinematic dim lighting, realistic anatomy' },
]);

export function getPhoneImageGenConfig(scopeKey) {
  const st = loadPhoneSocialState(scopeKey);
  return {
    mode: st.prefs?.imageGenMode || 'manual_r2',
    tier: st.prefs?.imageGenTier || (st.prefs?.ecchiFeed === false ? 'sfw' : 'ecchi'),
    tone: st.prefs?.imageGenTone || 'cinema',
    batchCount: Math.max(1, Math.min(10, Number(st.prefs?.batchCount) || 4)),
    stylePreset: st.prefs?.stylePreset || 'mixed',
    customImagePromptPrefix: String(st.prefs?.customImagePromptPrefix || '').trim(),
    customImagePromptNegative: String(st.prefs?.customImagePromptNegative || '').trim(),
    customTextPrompts: st.prefs?.customTextPrompts || {},
  };
}

export function buildPhoneImagePrompt({
  appLabel = '手机动态',
  actorName = '',
  caption = '',
  imagePrompt = '',
  lockedVisualSeed = '',
  placeName = '金河县',
  tier = 'ecchi',
  stylePreset = 'mixed',
  customPrefix = '',
  customNegative = '',
  usePresetDna = 'auto', // 'auto' | true | false
} = {}) {
  const cleanActor = String(actorName || '').replace(/^\d+_/, '').trim();
  const stranger = cleanActor ? findStrangerPersona(cleanActor) : null;
  const dna = !stranger && usePresetDna !== false && cleanActor ? resolveCountyPresetDna(cleanActor) : null;
  const tierObj = PHONE_IMAGE_GEN_TIERS.find((t) => t.id === tier) || PHONE_IMAGE_GEN_TIERS[1];
  const styleObj = PHONE_STYLE_PRESETS.find((s) => s.id === stylePreset) || PHONE_STYLE_PRESETS[0];

  const parts = [
    customPrefix ? `[用户自定义画风] ${customPrefix}` : '',
    `[${appLabel}实拍配图]`,
    imagePrompt ? `核心画面：${String(imagePrompt).slice(0, 260)}` : '',
    stranger ? `独立博主(${stranger.name})固定外貌与风格：${stranger.archetype} - ${stranger.visualPrompt}` : '',
    !stranger && !dna && lockedVisualSeed ? `独立博主(${cleanActor})已锁定固定外貌特征（保持同一张脸与体型一致）：${String(lockedVisualSeed).slice(0, 240)}` : '',
    dna ? `预设人物(${cleanActor})外貌与身材：${dna.appearance}; ${dna.body}` : '',
    !stranger && !dna ? `新创作独立年轻女性博主（全新面孔，勿套用 15 姝或固定模板），视觉基调：${styleObj.prompt}` : `视觉基调：${styleObj.prompt}`,
    `尺度与氛围：${tierObj.promptHint}`,
    placeName ? `场景地点：${placeName}` : '',
    caption ? `配文语境：${String(caption).slice(0, 140)}` : '',
    customNegative ? `[负向排除] ${customNegative}` : '',
  ].filter(Boolean);
  return parts.join(' | ');
}

export async function generatePhoneAppImage({
  api,
  scopeKey,
  appLabel = '社交动态',
  actorName = '',
  caption = '',
  imagePrompt = '',
  placeName = '金河县',
  tierOverride = '',
  usePresetDna = 'auto',
  allowWhenR2Only = false,
} = {}) {
  const cfg = getPhoneImageGenConfig(scopeKey);
  if (cfg.mode === 'r2_only' && !allowWhenR2Only) {
    return { ok: false, error: { code: 'IMAGE_GEN_DISABLED', message: '已在手机「设置」中关闭生图（仅用图库）。' } };
  }
  const cleanActor = String(actorName || '').replace(/^\d+_/, '').trim();
  if (cleanActor && api?.countyControl?.getPresetFilter?.()?.hit?.(cleanActor)) {
    return { ok: false, error: { code: 'HIDDEN_PRESET', message: '该角色已被本局隐藏，无法为其生图。' } };
  }
  if (typeof api?.wanxiang?.generateMomentCg !== 'function') {
    return { ok: false, error: { code: 'GEN_UNAVAILABLE', message: '未检测到立绘生图通道，请先在「立绘工坊」配置生图渠道或开启酒馆 /sd。' } };
  }

  const effectiveTier = tierOverride || cfg.tier || 'ecchi';
  const isStranger = Boolean(findStrangerPersona(cleanActor)) || !resolveCountyPresetDna(cleanActor);
  const stForSeed = loadPhoneSocialState(scopeKey);
  const lockedVisualSeed = isStranger && cleanActor
    ? String(stForSeed?.strangerProfiles?.[cleanActor.toLowerCase()]?.visualSeed || '')
    : '';
  const sceneSummary = buildPhoneImagePrompt({
    appLabel,
    actorName: cleanActor,
    caption,
    imagePrompt,
    lockedVisualSeed,
    placeName: placeName,
    tier: effectiveTier,
    stylePreset: cfg.stylePreset,
    customPrefix: cfg.customImagePromptPrefix,
    customNegative: cfg.customImagePromptNegative,
    usePresetDna: isStranger ? false : usePresetDna,
  });

  try {
    const res = await api.wanxiang.generateMomentCg({
      actorId: isStranger ? '' : cleanActor,
      actorName: cleanActor || '金河同城博主',
      sceneSummary,
      tone: effectiveTier === 'nsfw' || effectiveTier === 'ecchi' ? 'intimate' : cfg.tone,
    });
    if (res?.ok && res.data?.url) {
      return { ok: true, data: { url: res.data.url, tier: effectiveTier, prompt: sceneSummary } };
    }
    return {
      ok: false,
      error: {
        code: res?.error?.code || 'GEN_FAILED',
        message: res?.error?.message || '生图未返回图片，请检查立绘工坊的生图渠道或 /sd 配置。',
      },
    };
  } catch (err) {
    return { ok: false, error: { code: 'GEN_EXCEPTION', message: err?.message || '生图调用异常' } };
  }
}
