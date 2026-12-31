import {inputLimits} from './prompt_budget_center.js';
/**
 * 金河宇宙 OS 7.5 · AI 卡片工厂内核（纯 ESM，零 DOM）
 *
 * 职责：
 * 1. 直连金河副模型路由（无需玩家重复填 API Key），支持并发限流与失败回退；
 * 2. 单卡 & 批量 AI 生成种草简介与自动匹配/推荐标签；
 * 3. 英文卡分字段中文化翻译（返回原译双栏对比结构，用户勾选采纳）；
 * 4. 单字段 AI 精修 / AI 续写新备用开场白；
 * 5. AI 自然语言找卡（仅传精简本地索引，极省 Token）。
 */

function extractJsonBlock(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function buildCompactCardExcerpt(card, lim) {
  const f = card?.fields || {};
  return [
    `卡名：${card?.name || ''}`,
    card?.creator ? `作者：${card.creator}` : '',
    f.description ? `设定：${String(f.description).slice(0, lim.cardDesc||Infinity)}` : '',
    f.personality ? `性格：${String(f.personality).slice(0, lim.cardTrait||Infinity)}` : '',
    f.scenario ? `场景：${String(f.scenario).slice(0, lim.cardScene||Infinity)}` : '',
    f.first_mes ? `开场白节选：${String(f.first_mes).slice(0, lim.cardFirst||Infinity)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 单卡 AI 简介 + 自动打标
 */
export async function runAiOverviewAndTagging({ card, existingTagNames = [], completeFn, lim = inputLimits() } = {}) {
  if (!card || typeof completeFn !== 'function') {
    return { ok: false, error: 'MISSING_ARGS' };
  }
  const tagPool = (Array.isArray(existingTagNames) ? existingTagNames : []).slice(0, 40).join('、') || '现代都市、古风权谋、多开场白、深夜互动、数值养成';
  const messages = [
    {
      role: 'system',
      content:
        '你是专业角色卡整理顾问。只输出严格 JSON：{"overview":"60~110字中文种草简介，说清题材、核心人物与玩法亮点，禁用套话","tags":["标签1","标签2","标签3"]}。优先从已有标签库挑选，最多 4 个短标签。',
    },
    {
      role: 'user',
      content: `已有标签库：${tagPool}\n\n请整理这张角色卡：\n${buildCompactCardExcerpt(card, lim)}`,
    },
  ];

  const resp = await completeFn(messages, { maxTokens: 360, temperature: 0.45, feature: 'card_overview' });
  if (!resp?.ok || !resp.text) {
    return { ok: false, error: resp?.error || resp?.reason || 'AI_CALL_FAILED' };
  }
  const parsed = extractJsonBlock(resp.text);
  const overview = String(parsed?.overview || resp.text).trim().slice(0, lim.overview||Infinity);
  const tags = Array.isArray(parsed?.tags)
    ? parsed.tags.map((t) => String(t || '').trim().slice(0, 24)).filter(Boolean).slice(0, 4)
    : [];
  return { ok: true, overview, tags };
}

/**
 * 批量 AI 简介 + 自动打标（并发限流队列）
 */
export async function runBatchAiOverview({
  cards = [],
  existingTagNames = [],
  completeFn,
  lim = inputLimits(),
  concurrency = 2,
  onProgress = null,
} = {}) {
  const list = Array.isArray(cards) ? cards : [];
  const results = [];
  let cursor = 0;
  let completed = 0;
  const limit = Math.max(1, Math.min(4, Number(concurrency) || 2));

  async function worker() {
    while (cursor < list.length) {
      const idx = cursor++;
      const card = list[idx];
      let res;
      try {
        res = await runAiOverviewAndTagging({ card, existingTagNames, completeFn, lim });
      } catch (err) {
        res = { ok: false, error: err?.message || 'WORKER_ERROR' };
      }
      results[idx] = { key: card.key, name: card.name, ...res };
      completed += 1;
      if (typeof onProgress === 'function') {
        onProgress({ completed, total: list.length, latest: results[idx] });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, Math.max(1, list.length)) }, () => worker()));
  return {
    ok: true,
    total: list.length,
    succeeded: results.filter((r) => r?.ok).length,
    failed: results.filter((r) => !r?.ok).length,
    results,
  };
}

/**
 * 英文卡分字段中文化翻译（返回原/译双栏对象，由用户勾选采纳）
 */
export async function runAiTranslateCard({
  card,
  fieldsToTranslate = ['description', 'personality', 'scenario', 'first_mes'],
  completeFn,
  lim = inputLimits(),
  onFieldDone = null,
} = {}) {
  if (!card || typeof completeFn !== 'function') {
    return { ok: false, error: 'MISSING_ARGS' };
  }
  const f = card.fields || {};
  const translations = {};
  let successCount = 0;

  for (const key of fieldsToTranslate) {
    const src = String(f[key] || '').trim();
    if (!src) continue;
    const messages = [
      {
        role: 'system',
        content:
          '你是资深角色卡文学译者。将以下英文角色卡字段精准翻译为自然流畅的简体中文，完整保留 {{user}}、{{char}}、宏语法、Markdown 与格式标记，不添加任何解释或前后缀，只输出译文正文。',
      },
      { role: 'user', content: src.slice(0, lim.translate||Infinity) },
    ];
    const resp = await completeFn(messages, { maxTokens: 2048, temperature: 0.35, feature: 'card_translate' });
    if (resp?.ok && resp.text) {
      translations[key] = { original: src, translated: String(resp.text).trim() };
      successCount += 1;
      if (typeof onFieldDone === 'function') onFieldDone({ fieldKey: key, ok: true });
    } else {
      if (typeof onFieldDone === 'function') onFieldDone({ fieldKey: key, ok: false, error: resp?.error });
    }
  }

  return {
    ok: successCount > 0,
    translations,
    successCount,
    error: successCount === 0 ? '未能完成任何字段翻译，请检查副模型连接' : null,
  };
}

/**
 * 单字段 AI 精修 / 扩写 / 改写
 */
export async function runAiPolishField({ card, fieldKey, fieldValue, instruction = '', completeFn, lim = inputLimits() } = {}) {
  if (!completeFn || !fieldKey) return { ok: false, error: 'MISSING_ARGS' };
  const original = String(fieldValue ?? card?.fields?.[fieldKey] ?? '');
  const promptInstr = String(instruction || '润色文风，保留全部人设细节、宏变量与剧情逻辑，使表达更有画面感与代入感').trim();
  const messages = [
    {
      role: 'system',
      content: '你是专业角色卡编辑。按用户要求改写指定字段，保留 {{user}} / {{char}} 等占位符与原意设定，直接输出改写后的完整文本，不要输出多余解释。',
    },
    {
      role: 'user',
      content: `角色卡：${card?.name || ''}\n字段：${fieldKey}\n修改要求：${promptInstr}\n\n原文：\n${original.slice(0, lim.polish||Infinity)}`,
    },
  ];
  const resp = await completeFn(messages, { maxTokens: 1800, temperature: 0.65, feature: 'card_polish' });
  if (!resp?.ok || !resp.text) return { ok: false, error: resp?.error || 'AI_CALL_FAILED' };
  return { ok: true, original, polished: String(resp.text).trim() };
}

/**
 * AI 续写一条全新的备用开场白
 */
export async function runAiGenerateGreeting({ card, instruction = '', completeFn, lim = inputLimits() } = {}) {
  if (!card || typeof completeFn !== 'function') return { ok: false, error: 'MISSING_ARGS' };
  const theme = String(instruction || '写一段充满张力、画面感强的深夜偶遇新开场白，300~550字，留出自然互动入口').trim();
  const messages = [
    {
      role: 'system',
      content: '你是顶级交互小说作者。严格贴合给定角色卡的世界观、性格与说话口吻，直接输出一条全新的开场白正文（使用 {{user}} 指代玩家），不要写标题或解说。',
    },
    {
      role: 'user',
      content: `新开场要求：${theme}\n\n角色卡参考：\n${buildCompactCardExcerpt(card, lim)}`,
    },
  ];
  const resp = await completeFn(messages, { maxTokens: 1200, temperature: 0.8, feature: 'card_greeting' });
  if (!resp?.ok || !resp.text) return { ok: false, error: resp?.error || 'AI_CALL_FAILED' };
  return { ok: true, greeting: String(resp.text).trim() };
}

/**
 * AI 自然语言找卡（仅传精简索引，返回 TOP 3 推荐及理由）
 */
export async function runAiFindCards({ prompt, cards = [], tagsList = [], completeFn } = {}) {
  const q = String(prompt || '').trim();
  if (!q || typeof completeFn !== 'function') return { ok: false, error: 'MISSING_ARGS' };
  const vis = (Array.isArray(cards) ? cards : []).filter((c) => c && !c.hidden);
  if (vis.length === 0) return { ok: true, recommendations: [] };

  const tagMap = new Map((Array.isArray(tagsList) ? tagsList : []).map((t) => [t.id, t.name]));
  const catalog = vis.slice(0, 80).map((c) => ({
    key: c.key,
    name: c.name,
    tok: c.tokens?.total || 0,
    greetings: c.greetings?.length || 1,
    tags: (c.tags || []).map((id) => tagMap.get(id)).filter(Boolean).slice(0, 5),
    summary: (c.aiOverview || c.note || c.fields?.description || '').slice(0, 120),
  }));

  const messages = [
    {
      role: 'system',
      content:
        '你是角色卡智能挑卡助手。根据用户想玩的口味，从给定目录中选出最契合的 1~3 张卡，严格输出 JSON：{"recommendations":[{"key":"原样key","reason":"30~60字中文推荐理由"}]}。只允许选择目录里真实存在的 key。',
    },
    {
      role: 'user',
      content: `用户需求：${q}\n\n角色卡目录：\n${JSON.stringify(catalog)}`,
    },
  ];

  const resp = await completeFn(messages, { maxTokens: 520, temperature: 0.4, feature: 'card_find' });
  if (!resp?.ok || !resp.text) return { ok: false, error: resp?.error || 'AI_CALL_FAILED' };
  const parsed = extractJsonBlock(resp.text);
  const validKeys = new Set(vis.map((c) => c.key));
  const recs = Array.isArray(parsed?.recommendations)
    ? parsed.recommendations
        .filter((r) => r && validKeys.has(r.key))
        .slice(0, 3)
        .map((r) => ({ key: r.key, reason: String(r.reason || '贴合你的口味需求').slice(0, 160) }))
    : [];
  return { ok: true, recommendations: recs };
}
