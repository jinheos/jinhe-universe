/**
 * 金河宇宙 OS · 剧情插图段落锚点与解析引擎（story_images.js）
 *
 * 借鉴《金河九号随身机》host_ext/story_images.js：
 * 1. 解析副模型输出的 <JH_image> 块（position 原文摘录 / desc 中文简述 / image###英文提示词###）
 * 2. Dice 系数模糊段落定位：自动跳过 <thinking>/<UpdateVariable>/<JSONPatch>/代码块，
 *    将剧情插图精准锚定到对应正文段落下方，绝不破坏状态栏或变量块
 * 3. 提供 stripStoryImageMarkers，在发往主模型前干净剥离插图标记，零上下文污染
 *
 * 纯 ESM，零 DOM / innerHTML / eval / Node 依赖。
 */

const STORY_TAIL_RE =
  /<\s*(?:initvar|UpdateVariable|JSONPatch|JinheDelta|StatusPlaceHolderImpl)\b|(?:<!--|&lt;!--|《《-)[ \t]*jinhe-floor[:：]|(?:^|\n)[ \t]*```(?:json|jsonpatch)\b|\[\s*\{\s*"op"\s*:/im;

const STORY_MARK_RE =
  /(?:^|\n)[ \t]*(?:!\[jinhe-story-img\|[^\]\r\n]*\]\([^\s)]+\)|\[重试插图\]\(#jinhe-story-retry-[a-z0-9_-]+\))[ \t]*(?=\r?\n|$)/gi;

const HIDDEN_BLOCK_RE =
  /<\s*(?:wave_plan|plan|thought|thinking|reasoning|Memory|think|Analysis|script|style)\b[^>]*>[\s\S]*?(?:<\/\s*(?:wave_plan|plan|thought|thinking|reasoning|Memory|think|Analysis|script|style)\s*>|$)|<!--[\s\S]*?(?:-->|$)|^[ \t]*```[\s\S]*?(?:^[ \t]*```[^\n]*|$)/gim;

export const DEFAULT_STORY_IMAGE_PROMPT =
  '为正文挑选 1~2 个最有画面感的场景。输出 <JH_image> 块，每块包含：position: 正文连续摘录(10~40字)；desc: 中文画面简述；image###英文画图提示词###。不改写正文，不推演未发生剧情。多角色可换行写 Scene Composition 和 Character N Prompt: 标签|centers:C2。';

function cleanStr(v, max = 2000) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function stripStoryImageMarkers(text) {
  return String(text || '').replace(STORY_MARK_RE, '\n');
}

export function parseStoryImageBlocks(raw) {
  const text = cleanStr(raw, 18000);
  if (!text) return [];
  const wrapped = [...text.matchAll(/<JH_image\b[^>]*>([\s\S]*?)(?:<\/JH_image\s*>|(?=<JH_image\b)|$)/gi)];
  const items = wrapped.length ? wrapped.map((m) => m[1]) : [text];
  return items
    .slice(0, 6)
    .map((item) => {
      const xml = (key) => new RegExp('<(?:' + key + ')\\b[^>]*>([\\s\\S]*?)<\\/(?:' + key + ')\\s*>', 'i').exec(item)?.[1];
      const field = (key) => xml(key) || new RegExp('(?:^|[\\n；;])\\s*(?:' + key + ')\\s*[:：]\\s*([^\\n；;<]+)', 'i').exec(item)?.[1];
      const promptMatch = /(?:image|画面)[ \t]*[＃#]{3}([\s\S]*?)[＃#]{3}/i.exec(item)?.[1];
      return {
        position: cleanStr(field('position|位置'), 160),
        desc: cleanStr(field('desc|描述'), 180),
        prompt: cleanStr(promptMatch || xml('image') || field('prompt'), 7500),
      };
    })
    .filter((item) => Boolean(item.prompt));
}

function normalizeForMatch(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function diceSimilarity(left, right) {
  const a = [...left];
  const b = [...right];
  if (a.length < 2 || b.length < 2) return 0;
  const counts = new Map();
  for (let i = 1; i < a.length; i += 1) {
    const pair = a[i - 1] + a[i];
    counts.set(pair, (counts.get(pair) || 0) + 1);
  }
  let shared = 0;
  for (let i = 1; i < b.length; i += 1) {
    const pair = b[i - 1] + b[i];
    const rem = counts.get(pair) || 0;
    if (rem > 0) {
      counts.set(pair, rem - 1);
      shared += 1;
    }
  }
  return (2 * shared) / (a.length + b.length - 2);
}

/**
 * 提取楼层正文中的可见叙事段落（自动跳过 thinking/变量块/代码块）
 */
export function extractNarrativeParagraphs(rawText) {
  const text = String(rawText || '');
  const firstTail = STORY_TAIL_RE.exec(text)?.index ?? text.length;
  const beforeTail = text.slice(0, firstTail);
  const contentOpen = /<\s*content\b[^>]*>/i.exec(beforeTail);
  const head = contentOpen ? contentOpen.index + contentOpen[0].length : 0;
  const contentClose = contentOpen ? /<\/\s*content\s*>/i.exec(beforeTail.slice(head)) : null;
  const end = contentClose ? head + contentClose.index : firstTail;
  if (head >= end) return [];

  const narrative = text.slice(head, end);
  const holes = [...narrative.matchAll(HIDDEN_BLOCK_RE)].map((m) => [head + m.index, head + m.index + m[0].length]);
  const paragraphs = [];
  for (const block of narrative.matchAll(/(?:^|\n[ \t]*\r?\n)([\s\S]*?)(?=\r?\n[ \t]*\r?\n|$)/g)) {
    const content = block[1];
    const start = head + block.index + block[0].length - content.length;
    const finish = start + content.trimEnd().length;
    if (finish <= start || holes.some(([from, to]) => from < finish && to > start)) continue;
    const clean = normalizeForMatch(stripStoryImageMarkers(content).replace(/<[^>]+>/g, ''));
    if (clean) {
      paragraphs.push({ index: paragraphs.length, start, finish, text: content.trim(), clean });
    }
  }
  return paragraphs;
}

/**
 * 在段落数组中找到与 position 原文摘录最匹配的段落索引（支持精确包含与滑动窗口 Dice 模糊匹配）
 * 返回匹配到的段落对象（含 index / finish），无段落时返回 null
 */
export function locateStoryImageParagraph(rawText, position) {
  const paragraphs = extractNarrativeParagraphs(rawText);
  if (!paragraphs.length) return null;
  const anchor = normalizeForMatch(position);
  if (anchor) {
    const exact = paragraphs.find((p) => p.clean.includes(anchor));
    if (exact) return { ...exact, score: 1, matchType: 'exact' };
    const scored = paragraphs
      .map((p) => {
        const chars = [...p.clean];
        let best = diceSimilarity(anchor, p.clean);
        const len = [...anchor].length;
        const step = Math.max(1, Math.floor(len / 4));
        for (let i = 0; i < chars.length; i += step) {
          const score = diceSimilarity(anchor, chars.slice(i, i + len).join(''));
          if (score > best) best = score;
        }
        return { ...p, score: best, matchType: 'fuzzy' };
      })
      .sort((a, b) => b.score - a.score);
    if (scored[0]?.score >= 0.35) return scored[0];
  }
  const last = paragraphs[paragraphs.length - 1];
  return { ...last, score: 0, matchType: 'tail_fallback' };
}

/**
 * 在 DOM 段落元素列表中定位最匹配的段落节点（供 floor_illust_button 精准挂载卡片）
 */
export function findMatchingParagraphElement(paragraphEls, position) {
  const list = Array.from(paragraphEls || []).filter((n) => n && typeof n.textContent === 'string' && n.textContent.trim());
  if (!list.length) return null;
  const anchor = normalizeForMatch(position);
  if (!anchor) return list[list.length - 1];
  const indexed = list.map((el) => ({ el, clean: normalizeForMatch(el.textContent) })).filter((x) => x.clean);
  const exact = indexed.find((x) => x.clean.includes(anchor));
  if (exact) return exact.el;
  let best = null;
  let bestScore = 0;
  for (const item of indexed) {
    const score = diceSimilarity(anchor, item.clean);
    if (score > bestScore) {
      bestScore = score;
      best = item.el;
    }
  }
  return bestScore >= 0.35 ? best : list[list.length - 1];
}
