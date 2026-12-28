/**
 * 金河宇宙 OS 7.6 · 九号随身机统一 AI 调度与路由中枢（借鉴 yuzuki-phone api-manager 架构，纯 ESM）
 *
 * 职责：
 * 1. 统一管理九号机全 App（微信/朋友圈/微博/贴吧/小红书/抖音/X/Ins/JinheHub/金河江湖/应用工坊）的 AI 调用总闸与双轨路由；
 * 2. 支持 4 档清晰透明的模型路由：
 *    - auto（推荐）：已配独立副模型优先走副模型，否则自动走酒馆主模型；
 *    - st_main：固定走酒馆主模型（最强人设与文笔）；
 *    - assistant_only：仅走独立副模型 API（绝不占酒馆主模型额度）；
 *    - off：全局省钱静音总闸（所有手机 AI 一律拦截，0 偷跑）。
 * 3. 提供全城公开事件上下文组装器（严守隐私隔离，绝不混入私聊/账单/已屏蔽角色）。
 */

const PHONE_AI_CONFIG_KEY = 'jinhe-phone-ai-hub-config-v1';

export const PHONE_AI_ROUTE_MODES = Object.freeze([
  { id: 'auto', label: '自动（没配副 API 就直接用酒馆主模型，推荐）', short: '自动(主/副)' },
  { id: 'st_main', label: '固定只用酒馆主模型（文笔与人设最强）', short: '主模型' },
  { id: 'assistant_only', label: '仅独立副 API（没配直接拦，绝不扣主模型）', short: '仅副API' },
  { id: 'off', label: '全局关闭手机 AI（绝对 0 消耗）', short: '已关AI' },
]);

export function getDefaultPhoneAiConfig() {
  return {
    routeMode: 'auto',
    showSourceToast: true,
    lastBatchAt: 0,
  };
}

export function normalizePhoneAiConfig(raw = {}) {
  const def = getDefaultPhoneAiConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const validRoutes = new Set(PHONE_AI_ROUTE_MODES.map((m) => m.id));
  return {
    routeMode: validRoutes.has(src.routeMode) ? src.routeMode : def.routeMode,
    showSourceToast: src.showSourceToast !== false,
    lastBatchAt: Number.isFinite(Number(src.lastBatchAt)) ? Number(src.lastBatchAt) : 0,
  };
}

export function loadPhoneAiConfig() {
  try {
    if (typeof localStorage === 'undefined') return getDefaultPhoneAiConfig();
    const raw = localStorage.getItem(PHONE_AI_CONFIG_KEY);
    if (!raw) return getDefaultPhoneAiConfig();
    return normalizePhoneAiConfig(JSON.parse(raw));
  } catch {
    return getDefaultPhoneAiConfig();
  }
}

export function savePhoneAiConfig(next = {}) {
  const merged = normalizePhoneAiConfig({ ...loadPhoneAiConfig(), ...(next || {}) });
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_AI_CONFIG_KEY, JSON.stringify(merged));
    }
  } catch {}
  return merged;
}

export function describeAiRouteSource(sourceId = '') {
  if (sourceId === 'assistant') return '独立副模型';
  if (sourceId === 'st_main_raw' || sourceId === 'st_main_quiet' || sourceId === 'st_main') return '酒馆主模型';
  return 'AI 模型';
}

/**
 * 组装全城公开动态上下文（仅限公开地点、时段、可见人物与全城公开传闻，严格剥离私聊与账单）
 */
export function buildPublicTownBrief({
  timeText = '今晚',
  placeName = '金河县',
  actors = [],
  echoRumors = [],
  dialogueLanguage = 'bilingual',
  visibilityFilter = null,
} = {}) {
  const safeActors = (Array.isArray(actors) ? actors : [])
    .filter((a) => a?.name && !visibilityFilter?.hit?.(a.name))
    .slice(0, 10)
    .map((a) => `${a.name}${a.present ? '(当前在场)' : ''}${a.identity ? `·${a.identity}` : ''}`);
  const safeRumors = (Array.isArray(echoRumors) ? echoRumors : [])
    .map((r) => String(r?.text || r || '').trim())
    .filter((t) => t && !visibilityFilter?.hit?.(t))
    .slice(0, 4);
  const langRule =
    dialogueLanguage === 'mandarin'
      ? '【语言铁律】玩家已开启「全员说普通话」，所有人物发言与动态文案一律使用自然标准普通话，不要夹杂地方方言土话或括号意译。'
      : dialogueLanguage === 'dialect'
        ? '【语言铁律】玩家已开启「纯方言原声」，本地角色发言带地道本地方言韵味，不附带括号意译。'
        : '【语言铁律】本地角色可适度带自然方言味，保持清晰易懂。';

  return {
    timeText: String(timeText || '今晚'),
    placeName: String(placeName || '金河县'),
    castLine: safeActors.join('、'),
    rumorsLine: safeRumors.map((r, i) => `${i + 1}. ${r}`).join('\n'),
    langRule,
  };
}
