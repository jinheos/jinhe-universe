import {inputLimits,resolveFeatureMaxTokens,responseOptions} from '../../core/prompt_budget_center.js';
// 仅在玩家点击「刷全城风声」时按需懒加载。1 次请求生成大雍金河县四渠道联动风闻，严格脱敏且绝不伪造假台词。
const CHANNEL_LABELS = Object.freeze([
  { id: 'gazette', title: '官府邸报' },
  { id: 'teahouse', title: '西河茶楼' },
  { id: 'guild', title: '行会市声' },
  { id: 'alley', title: '坊间耳目' },
]);

function parseChannels(rawText) {
  const clean = String(rawText || '').trim();
  if (!clean) return [];
  const jsonMatch = clean.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      const items = Array.isArray(parsed.channels) ? parsed.channels : Array.isArray(parsed.items) ? parsed.items : null;
      if (items && items.length) {
        return items
          .slice(0, 4)
          .map((item, idx) => ({
            id: String(item?.id || CHANNEL_LABELS[idx]?.id || `ch_${idx}`),
            title: String(item?.title || CHANNEL_LABELS[idx]?.title || '金河风声').slice(0, 16),
            headline: String(item?.headline || item?.title || '').slice(0, 40),
            body: String(item?.body || item?.text || ''),
          }))
          .filter(x => x.body);
      }
    } catch {
      // 回退按行分段解析
    }
  }
  const lines = clean.split(/\r?\n+/).map(s => s.trim()).filter(Boolean).slice(0, 4);
  return lines.map((line, idx) => ({
    id: CHANNEL_LABELS[idx]?.id || `ch_${idx}`,
    title: CHANNEL_LABELS[idx]?.title || '金河风声',
    headline: CHANNEL_LABELS[idx]?.title || '金河风声',
    body: line.replace(/^[\d.\-、*【\]]+\s*/, ''),
  }));
}

export function getAncientProseStyle() {
  try { return localStorage.getItem('jinhe_anc_s') === 'semi_classical' ? 'semi_classical' : 'vernacular'; }
  catch { return 'vernacular'; }
}

export function applyAncientProseStyle(mode, { enabled = true, st = null } = {}) {
  const next = mode === 'semi_classical' ? 'semi_classical' : 'vernacular';
  try { localStorage.setItem('jinhe_anc_s', next); } catch {}
  try {
    const host = st || (typeof window !== 'undefined' ? window.SillyTavern?.getContext?.() : null);
    host?.setExtensionPrompt?.(
      'jinhe_ancient_style',
      enabled ? (next === 'semi_classical' ? '【古代文风】典雅半文言。' : '【古代文风】顺口古风白话。') : '',
      host.extension_prompt_types?.IN_CHAT ?? 1,
      0,
      false,
    );
  } catch {}
  return next;
}

export async function generateAncientTownNews(
  context = {},
  { api, guard, getSessionContext, host, okResp, errResp },
) {
  if (!guard.isCurrent(getSessionContext())) return errResp(null, 'STALE', '存档已切换，请重新打开锦匣');
  if (!api.family.enabled()) return errResp(null, 'NOT_READY', '当前非古代家乘会话');
  if (typeof host?.generateRaw !== 'function') {
    return errResp(null, 'NO_MODEL', '未检测到可用酒馆模型连接；已保留卡端公开邸报，不填充预设水词。');
  }
  const filter = api.countyControl.getPresetFilter();
  const safeCtx = {
    date: String(context.date || '').slice(0, 28),
    placeName: String(context.placeName || '金河县').slice(0, 24),
    clan: String(context.clan || '未定').slice(0, 12),
    rankName: String(context.rankName || '寒户').slice(0, 16),
    houses: Array.isArray(context.houses) ? context.houses.slice(0, 8) : [],
    worldTrends: context.worldTrends && typeof context.worldTrends === 'object' ? context.worldTrends : {},
    recentGazette: Array.isArray(context.recentGazette) ? context.recentGazette.slice(-4) : [],
    publicEvents: Array.isArray(context.publicEvents) ? context.publicEvents.slice(-4) : [],
  };
  const cfg = (await api.promptBudget?.getConfig?.())?.data?.config;
  if (!guard.isCurrent(getSessionContext())) return errResp(null,'STALE','会话已切换');
  const prompt = filter.mask(JSON.stringify(safeCtx)).slice(0, inputLimits(cfg).news||Infinity);
  const systemPrompt = [
    '你是大雍永和年间金河县的市井采风记录者。',
    '根据给定的公开时局、八家动向与公开大事，一次性输出 JSON 对象：{"channels":[{"id":"gazette","title":"官府邸报","headline":"...","body":"..."},{"id":"teahouse","title":"西河茶楼","headline":"...","body":"..."},{"id":"guild","title":"行会市声","headline":"...","body":"..."},{"id":"alley","title":"坊间耳目","headline":"...","body":"..."}]}。',
    '严禁泄露任何私信、私产、内宅隐私或玩家化名；不凭空捏造已完成交易或改写账目；每条 body 控制在 40～90 字。',
  ].join('');
  try {
    const raw = await host.generateRaw({
      systemPrompt,
      prompt,
      ...responseOptions(resolveFeatureMaxTokens(cfg,'news')),
      quietToLoud: false,
      trimNames: false,
    });
    if (!guard.isCurrent(getSessionContext()) || !api.family.enabled()) {
      return errResp(null, 'STALE', '会话已变化，风声已丢弃');
    }
    const channels = parseChannels(raw).map(ch => ({
      ...ch,
      headline: filter.mask(ch.headline),
      body: filter.mask(ch.body),
    }));
    if (!channels.length) return errResp(null, 'EMPTY', '模型未返回有效风声，请稍后重试');
    return okResp(null, { channels, generatedAt: Date.now() });
  } catch {
    return errResp(null, 'MODEL', '全城风声请求失败，请检查酒馆模型连接');
  }
}
