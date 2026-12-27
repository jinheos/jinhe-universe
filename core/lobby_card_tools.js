/**
 * 金河宇宙 OS 7.5 · 角色卡中枢工具核（纯 ESM，零 DOM）
 *
 * 职责：
 * 1. 卡内跨字段全局搜索替换器（支持正则/大小写/作用域勾选、命中上下文预览与单步撤销）；
 * 2. 历史存档纯净小说稿导出（自动剥离思维链、HTML 状态栏与 MVU 变量块，输出 Markdown / TXT）；
 * 3. URL 批量导入安全解析与校验。
 */

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildSearchRegex(find, { useRegex = false, caseSensitive = false } = {}) {
  const raw = String(find || '');
  if (!raw) return null;
  const flags = caseSensitive ? 'g' : 'gi';
  try {
    return new RegExp(useRegex ? raw : escapeRegExp(raw), flags);
  } catch {
    return null;
  }
}

/**
 * 预览卡内跨字段搜索替换结果
 */
export function previewCardSearchReplace(
  card,
  {
    find = '',
    replace = '',
    useRegex = false,
    caseSensitive = false,
    scopes = ['description', 'personality', 'scenario', 'first_mes', 'alternate_greetings'],
  } = {},
) {
  const regex = buildSearchRegex(find, { useRegex, caseSensitive });
  if (!regex) {
    return { ok: false, error: find ? '正则表达式语法无效' : '请输入查找关键词', totalHits: 0, hits: [] };
  }

  const hits = [];
  let totalHits = 0;
  const scopeSet = new Set(Array.isArray(scopes) ? scopes : []);
  const fields = card?.fields || {};

  function scanText(scopeKey, label, text) {
    const str = String(text || '');
    if (!str) return;
    regex.lastIndex = 0;
    const matches = Array.from(str.matchAll(regex));
    if (matches.length === 0) return;
    totalHits += matches.length;
    const first = matches[0];
    const start = Math.max(0, (first.index || 0) - 24);
    const end = Math.min(str.length, (first.index || 0) + first[0].length + 40);
    hits.push({
      scopeKey,
      label,
      count: matches.length,
      excerpt: str.slice(start, end),
      replacedExcerpt: str.slice(start, end).replace(regex, String(replace ?? '')),
    });
  }

  if (scopeSet.has('description')) scanText('description', '角色设定 (description)', fields.description);
  if (scopeSet.has('personality')) scanText('personality', '性格设定 (personality)', fields.personality);
  if (scopeSet.has('scenario')) scanText('scenario', '背景场景 (scenario)', fields.scenario);
  if (scopeSet.has('first_mes')) scanText('first_mes', '主开场白 (first_mes)', fields.first_mes);

  if (scopeSet.has('alternate_greetings') && Array.isArray(card?.greetings)) {
    card.greetings.slice(1).forEach((g, idx) => {
      scanText(`alt_${idx}`, `备用开场白 #${idx + 1}`, g?.text || '');
    });
  }

  return { ok: true, totalHits, hits };
}

/**
 * 执行卡内跨字段替换，返回可直接写回酒馆的 patch 与可一键回滚的 undoPatch
 */
export function computeCardSearchReplacePatch(
  card,
  {
    find = '',
    replace = '',
    useRegex = false,
    caseSensitive = false,
    scopes = ['description', 'personality', 'scenario', 'first_mes', 'alternate_greetings'],
  } = {},
) {
  const regex = buildSearchRegex(find, { useRegex, caseSensitive });
  if (!regex) {
    return { ok: false, error: find ? '正则表达式语法无效' : '请输入查找关键词' };
  }

  const scopeSet = new Set(Array.isArray(scopes) ? scopes : []);
  const fields = card?.fields || {};
  const patch = {};
  const undoPatch = {};
  let replacedCount = 0;

  const rep = String(replace ?? '');
  for (const key of ['description', 'personality', 'scenario', 'first_mes']) {
    if (!scopeSet.has(key)) continue;
    const before = String(fields[key] || '');
    regex.lastIndex = 0;
    const matches = before.match(regex);
    if (matches && matches.length > 0) {
      replacedCount += matches.length;
      undoPatch[key] = before;
      patch[key] = before.replace(regex, rep);
    }
  }

  if (scopeSet.has('alternate_greetings') && Array.isArray(card?.greetings) && card.greetings.length > 1) {
    const beforeAlts = card.greetings.slice(1).map((g) => String(g?.text || ''));
    let altChanged = false;
    const nextAlts = beforeAlts.map((txt) => {
      regex.lastIndex = 0;
      const m = txt.match(regex);
      if (m && m.length > 0) {
        replacedCount += m.length;
        altChanged = true;
        return txt.replace(regex, rep);
      }
      return txt;
    });
    if (altChanged) {
      undoPatch.alternate_greetings = beforeAlts;
      patch.alternate_greetings = nextAlts;
    }
  }

  return {
    ok: true,
    replacedCount,
    patch,
    undoPatch,
  };
}

/**
 * 清洗单楼剧情文本（去除思维链、MVU 变量更新块、隐藏注释与内嵌样式/脚本）
 */
export function cleanStoryMessageText(raw) {
  let s = String(raw || '');
  s = s.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
  s = s.replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, '');
  s = s.replace(/<status[\s\S]*?<\/status>/gi, '');
  s = s.replace(/<style[\s\S]*?<\/style>/gi, '');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
  s = s.replace(/```(?:html|json|yaml)\s*[\s\S]*?```/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/p>/gi, '\n\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/**
 * 将历史聊天记录格式化为干净可阅读的小说稿（Markdown 或 TXT）
 */
export function formatChatAsNovel(
  messages = [],
  { cardName = '未命名角色卡', chatId = '存档', format = 'markdown', includeSystem = false } = {},
) {
  const isMd = format !== 'txt';
  const lines = [];
  if (isMd) {
    lines.push(`# ${cardName}`);
    lines.push('');
    lines.push(`> 存档：${chatId} · 导出时间：${new Date().toLocaleString()}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  } else {
    lines.push(`《${cardName}》`);
    lines.push(`存档：${chatId}`);
    lines.push('====================================');
    lines.push('');
  }

  let floorNo = 0;
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || typeof m !== 'object') continue;
    if (!includeSystem && (m.is_system === true || m.role === 'system')) continue;
    const body = cleanStoryMessageText(m.mes || m.content || '');
    if (!body) continue;
    floorNo += 1;
    const speaker = m.name || (m.is_user ? '我' : cardName);
    if (isMd) {
      lines.push(`### 第 ${floorNo} 节 · ${speaker}`);
      lines.push('');
      lines.push(body);
      lines.push('');
    } else {
      lines.push(`【第 ${floorNo} 节 · ${speaker}】`);
      lines.push(body);
      lines.push('');
    }
  }

  return {
    fileName: `${String(cardName || 'story').replace(/[\\/:*?"<>|]/g, '_')}_${String(chatId || 'chat').replace(/[\\/:*?"<>|]/g, '_')}.${isMd ? 'md' : 'txt'}`,
    floorCount: floorNo,
    content: lines.join('\n'),
  };
}

/**
 * 解析并校验批量导入 URL 列表
 */
export function parseImportUrls(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const valid = [];
  const invalid = [];
  const seen = new Set();
  for (const line of lines) {
    if (!/^https?:\/\/[^\s]+$/i.test(line)) {
      invalid.push(line);
      continue;
    }
    if (seen.has(line)) continue;
    seen.add(line);
    valid.push(line);
  }
  return { valid, invalid };
}
