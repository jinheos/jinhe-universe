import { visibleCardEntry } from './universal_var_bridge.js';
/**
 * 金河宇宙 OS 8.0 · 第三方角色卡自带立绘自动发现引擎（纯静态解析，零 eval，零远程探测）
 *
 * 按优先级自动提取当前角色卡自带的人像立绘，支持 6 类真实来源：
 * 1. manual    - 玩家在本档手动上传或绑定的立绘（最高优先级）
 * 2. card_map  - 卡内 tavern_helper / regex_scripts 中显式「角色名 ↔ 图片 URL」映射或图鉴 HTML
 * 3. v3_asset  - Character Card V3 `data.assets` 声明的立绘/表情资产
 * 4. worldbook - 角色卡内置世界书（character_book）人物条目中的图片
 * 5. floor_img - 正文/开场白中的 Markdown/HTML 图片及简单 `<tag>xxx</tag>` 正则拼出的图
 * 6. card_cover- SillyTavern 角色卡自带高清封面（/characters/<avatar>，可一键关闭）
 */

const IMG_URL_RE = /https?:\/\/[^\s"'<>()[\]\\`]+\.(?:png|jpe?g|webp|gif|avif)(?:\?[^\s"'<>()[\]\\`]*)?/gi;
const LOCAL_IMG_RE = /(?:\/user\/images\/|\/characters\/)[^\s"'<>()[\]\\`]+\.(?:png|jpe?g|webp|gif|avif)/gi;
const MD_IMG_RE = /!\[([^\]\r\n]{0,60})\]\(\s*(https?:\/\/[^\s)"'<>]+|\/(?:user\/images|characters)\/[^\s)"'<>]+)\s*\)/gi;
const HTML_IMG_RE = /<img\b([^>]{0,600})>/gi;

const NOISE_URL_RE = /(?:example\.com|placeholder|transparenttextures\.com|shields\.io|gravatar\.com|\/(?:xxx|yyy|zzz|test|sample|demo)\.(?:png|jpe?g|webp|gif)|https?:\/\/\.\.\.|favicon|\/emoji\/|\/icons?\/|badge|cursor\.|spinner|loading\.)/i;
const BG_URL_RE = /(?:wallpaper|background|\/bg\/|[_-]bg[_.-]|%E5%A3%81%E7%BA%B8|壁纸|背景图|场景图|banner|header_bg|footer_bg)/i;
const NON_ACTOR_NAME_RE = /^(?:avatar|portrait|image|img|url|src|icon|logo|bg|background|cover|cover_art|thumb|thumbnail|banner|default|null|none|true|false|http|https|width|height|style|class|alt|title|image_\d+|\d+|图\d*|立绘\d*|插画\d*|选角开场|richang\d*|gongzuo\d*|shangxue\d*|huodong\d*|shuiyi\d*|yongyi\d*|yupao\d*|neiyi\d*|chiluo\d*|normal\d*|casual\d*|uniform\d*|daily\d*|nsfw\d*|r18\d*)$/i;

const SOURCE_LABELS = Object.freeze({
  manual: '本档手绑',
  card_map: '卡内图鉴',
  v3_asset: 'V3 资产',
  worldbook: '世界书立绘',
  floor_img: '正文自带图',
  card_script: '卡内立绘',
  card_cover: '卡封面',
});

export function isValidPortraitUrl(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u || u.length > 1000) return false;
  if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,/i.test(u)) return true;
  if (!/^(?:https?:\/\/|\/characters\/|\/user\/images\/)/i.test(u)) return false;
  if (/[${}<>"'`\s]/.test(u)) return false;
  if (NOISE_URL_RE.test(u)) return false;
  return true;
}

export function isLikelyBackgroundUrl(url, hint = '') {
  const s = `${String(url || '')} ${String(hint || '')}`;
  return BG_URL_RE.test(s);
}

const DAILY_VARIANT_RE = /(?:richang|日常|normal|default|shangxue|上学|gongzuo|工作|huodong|活动|casual|uniform|校服|便服|正装|idle|smile|happy|std|stand)/i;
const NSFW_VARIANT_RE = /(?:chiluo|赤裸|全裸|裸体|neiyi|内衣|lingerie|nsfw|r18|nude|naked|sex|qingqu|情趣|erotic|hentai|lewd|ecchi|yongyi|泳衣|yupao|浴袍|shuiyi|睡衣)/i;

function splitActorVariant(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return { actor: '', variant: '' };
  const sepIdx = txt.search(/[|｜]/);
  if (sepIdx > 0) {
    const left = txt.slice(0, sepIdx).trim();
    const right = txt.slice(sepIdx + 1).trim();
    if (left) return { actor: left, variant: right };
  }
  return { actor: txt, variant: '' };
}

function classifyVariantPriority(variant = '', url = '') {
  const probe = `${String(variant || '')} ${String(url || '')}`;
  if (/(?:chiluo|赤裸|全裸|裸体|neiyi|内衣|lingerie|nsfw|r18|nude|naked|sex|qingqu|情趣|erotic)/i.test(probe)) {
    return { delta: -20, isNsfwVariant: true };
  }
  if (/(?:yongyi|泳衣|yupao|浴袍|shuiyi|睡衣)/i.test(probe)) {
    return { delta: -6, isNsfwVariant: false };
  }
  if (DAILY_VARIANT_RE.test(probe)) {
    return { delta: 6, isNsfwVariant: false };
  }
  return { delta: 0, isNsfwVariant: false };
}

function cleanActorName(raw) {
  const { actor } = splitActorVariant(raw);
  const s = String(actor || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/^[\s"'`【\[（(]+|[\s"'`】\]）):：,，;；]+$/g, '')
    .trim();
  if (!s || s.length > 28) return '';
  if (NON_ACTOR_NAME_RE.test(s)) return '';
  if (/^(?:https?:|\/|#|\d+px$)/i.test(s)) return '';
  return s;
}

function labelFromUrl(url, fallbackName = '') {
  try {
    const clean = String(url || '').split('?')[0].split('#')[0];
    const base = decodeURIComponent(clean.slice(clean.lastIndexOf('/') + 1))
      .replace(/\.(?:png|jpe?g|webp|gif|avif)$/i, '')
      .replace(/^(?:profile|avatar|portrait|char|ch|img|cg)[_-]+/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    if (base && base.length >= 2 && base.length <= 28 && !/^[a-z0-9]{5,12}$/i.test(base)) {
      return base;
    }
  } catch {}
  return fallbackName;
}

function extractAttr(tagAttrs, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = String(tagAttrs || '').match(re);
  return m ? String(m[1] || m[2] || m[3] || '').trim() : '';
}

function extractKvMappingsFromText(text, addItem, source, priority) {
  const src = String(text || '');
  if (!src || (!src.includes('http') && !src.includes('/user/images/') && !src.includes('/characters/'))) return;

  // 1) JS/JSON 对象直接映射：'艾玛': 'https://.../Profile_Ema.webp' 或 '叶轻璇|richang': 'https://...'
  const directKvRe = /["']([^"'\\\r\n]{1,36})["']\s*:\s*["'](https?:\/\/[^"'\s<>\\]+\.(?:png|jpe?g|webp|gif|avif)(?:\?[^"'\s<>\\]*)?|\/(?:user\/images|characters)\/[^"'\s<>\\]+\.(?:png|jpe?g|webp|gif|avif))["']/gi;
  let m;
  while ((m = directKvRe.exec(src)) !== null) {
    const rawKey = m[1];
    const url = m[2];
    if (!isValidPortraitUrl(url) || isLikelyBackgroundUrl(url, rawKey)) continue;
    const { variant } = splitActorVariant(rawKey);
    let name = cleanActorName(rawKey);
    // 如果 key 是 avatar/portrait/image/cover_art 等通用字段名，回看同对象附近 220 字找 name/character/speaker/title
    if (!name) {
      const win = src.slice(Math.max(0, m.index - 220), Math.min(src.length, m.index + m[0].length + 140));
      const nm = win.match(/["'](?:name|character|char|speaker|actor|girl|heroine|displayName|title|streamer_name|nick|nickname)["']\s*:\s*["']([^"'\\\r\n]{1,26})["']/i);
      if (nm) name = cleanActorName(nm[1]);
    }
    addItem({ name, variant, url, source, priority });
  }

  // 2) HTML <img src="..." alt="...">，结合 alt/title 或相邻标题标签提取角色名
  let hm;
  HTML_IMG_RE.lastIndex = 0;
  while ((hm = HTML_IMG_RE.exec(src)) !== null) {
    const attrs = hm[1] || '';
    const url = extractAttr(attrs, 'src');
    if (!isValidPortraitUrl(url) || isLikelyBackgroundUrl(url, attrs)) continue;
    let name = cleanActorName(extractAttr(attrs, 'alt') || extractAttr(attrs, 'title') || extractAttr(attrs, 'data-name'));
    if (!name) {
      const after = src.slice(hm.index + hm[0].length, hm.index + hm[0].length + 220);
      const near = after.match(/<(?:h[1-6]|strong|b|span|div)[^>]*class\s*=\s*["'][^"']*(?:name|title|char)[^"']*["'][^>]*>([^<]{1,24})<\//i)
        || after.match(/<(?:h[2-5]|strong|b)[^>]*>([^<]{1,20})<\//i);
      if (near) name = cleanActorName(near[1]);
    }
    addItem({ name, url, source, priority });
  }

  // 3) Markdown ![角色名](url)
  let mm;
  MD_IMG_RE.lastIndex = 0;
  while ((mm = MD_IMG_RE.exec(src)) !== null) {
    const url = mm[2];
    if (!isValidPortraitUrl(url) || isLikelyBackgroundUrl(url, mm[1])) continue;
    const name = cleanActorName(mm[1]);
    addItem({ name, url, source, priority });
  }
}

function extractSimpleRegexImgTemplates(regexScripts) {
  const templates = [];
  if (!Array.isArray(regexScripts)) return templates;
  for (const rx of regexScripts) {
    if (!visibleCardEntry(rx)) continue;
    const findRaw = String(rx.findRegex || '').trim();
    const repl = String(rx.replaceString || '');
    if (!findRaw || !repl || !repl.includes('$1')) continue;
    const imgMatch = repl.match(/src\s*=\s*["'](https?:\/\/[^"'\s<>]*\$1[^"'\s<>]*\.(?:png|jpe?g|webp|gif|avif))["']/i);
    if (!imgMatch) continue;
    try {
      let body = findRaw;
      let flags = 'gi';
      const slash = findRaw.match(/^\/([\s\S]+)\/([gimsuy]*)$/);
      if (slash) {
        body = slash[1];
        flags = slash[2].includes('g') ? slash[2] : `${slash[2]}g`;
      }
      if (body.length > 160) continue;
      const re = new RegExp(body, flags);
      templates.push({ re, urlTemplate: imgMatch[1] });
    } catch {}
  }
  return templates;
}

function collectRawUrlsFromText(text, addItem, source, priority, defaultName = '', preferDefault = false) {
  const src = String(text || '');
  if (!src) return;
  const matches = [
    ...(src.match(IMG_URL_RE) || []),
    ...(src.match(LOCAL_IMG_RE) || []),
  ];
  let count = 0;
  for (const url of matches) {
    if (count >= 40) break;
    if (!isValidPortraitUrl(url) || isLikelyBackgroundUrl(url)) continue;
    const fromFile = cleanActorName(labelFromUrl(url, ''));
    const inferred = (preferDefault && defaultName) ? defaultName : (fromFile || defaultName);
    addItem({ name: inferred, url, source, priority });
    count += 1;
  }
}

/**
 * 综合发现当前第三方角色卡自带的所有立绘候选
 */
export function discoverCardPortraits({
  cardData = null,
  cardName = '',
  avatar = '',
  messages = [],
  manualImages = {},
  hiddenUrls = [],
  knownActors = [],
  allowAutoDiscover = true,
  allowCoverFallback = true,
} = {}) {
  const d = cardData?.data && typeof cardData.data === 'object' ? cardData.data : (cardData || {});
  const ext = d?.extensions && typeof d.extensions === 'object' ? d.extensions : {};
  const mainName = String(cardName || d?.name || '主角').trim() || '主角';
  const hiddenSet = new Set((Array.isArray(hiddenUrls) ? hiddenUrls : []).map((u) => String(u || '').trim()));
  const knownActorNames = (Array.isArray(knownActors) ? knownActors : [])
    .map((a) => cleanActorName(typeof a === 'string' ? a : a?.name))
    .filter(Boolean);

  const byUrl = new Map();
  const addItem = ({ name = '', variant = '', url = '', source = 'card_script', priority = 60, isCover = false, key = '' }) => {
    const cleanUrl = String(url || '').trim();
    if (!isValidPortraitUrl(cleanUrl)) return;
    if (!isCover && source !== 'manual' && hiddenSet.has(cleanUrl)) return;
    if (isCover && hiddenSet.has(cleanUrl)) return;

    const split = splitActorVariant(name);
    let actorName = cleanActorName(split.actor);
    const variantTag = String(variant || split.variant || '').trim().slice(0, 24);
    if (!actorName && knownActorNames.length > 0) {
      const lowerUrl = cleanUrl.toLowerCase();
      const hit = knownActorNames.find((an) => lowerUrl.includes(an.toLowerCase()));
      if (hit) actorName = hit;
    }
    const finalName = actorName || mainName;
    const { delta, isNsfwVariant } = (source === 'manual' || isCover)
      ? { delta: 0, isNsfwVariant: false }
      : classifyVariantPriority(variantTag, cleanUrl);
    const effPriority = priority + delta;
    const existing = byUrl.get(cleanUrl);
    if (existing) {
      if (effPriority > existing.priority) {
        existing.priority = effPriority;
        existing.source = source;
        existing.sourceLabel = SOURCE_LABELS[source] || source;
      }
      if (variantTag && !existing.variant) existing.variant = variantTag;
      if (actorName && (existing.name === mainName || !existing.explicitName)) {
        existing.name = actorName;
        existing.explicitName = true;
      }
      if (actorName && !existing.aliases.includes(actorName)) {
        existing.aliases.push(actorName);
      }
      return;
    }
    byUrl.set(cleanUrl, {
      id: `p8_${byUrl.size + 1}`,
      key: key || (isCover ? 'card' : actorName || 'card'),
      name: finalName,
      variant: variantTag,
      isNsfwVariant,
      explicitName: Boolean(actorName),
      aliases: actorName ? [actorName] : [],
      url: cleanUrl,
      source,
      sourceLabel: variantTag ? `${SOURCE_LABELS[source] || source} · ${variantTag}` : (SOURCE_LABELS[source] || source),
      priority: effPriority,
      isCover: Boolean(isCover),
    });
  };

  // 1. 玩家本档手动绑定（最高优先级）
  if (manualImages && typeof manualImages === 'object') {
    for (const [rawKey, url] of Object.entries(manualImages)) {
      if (!url || typeof url !== 'string') continue;
      let meta = null;
      try {
        meta = JSON.parse(rawKey);
      } catch {}
      const n = meta?.name || '';
      const k = meta?.key || '';
      addItem({ name: n, key: k, url, source: 'manual', priority: 100 });
    }
  }

  if (allowAutoDiscover) {
    // 2. 卡内 tavern_helper 脚本与 regex_scripts 显式人物映射 / 图鉴 HTML
    const helperTxt = ext.tavern_helper ? JSON.stringify(ext.tavern_helper, (_, v) => v && typeof v === 'object' && !visibleCardEntry(v) ? undefined : v) : '';
    if (helperTxt) {
      extractKvMappingsFromText(helperTxt, addItem, 'card_map', 88);
    }
    const regexScripts = Array.isArray(ext.regex_scripts) ? ext.regex_scripts : [];
    for (const rx of regexScripts) {
      if (!visibleCardEntry(rx)) continue;
      const repl = String(rx.replaceString || '');
      if (repl) extractKvMappingsFromText(repl, addItem, 'card_map', 86);
    }

    // 3. Character Card V3 `data.assets`
    const assets = Array.isArray(d?.assets) ? d.assets : [];
    for (const a of assets) {
      if (!visibleCardEntry(a)) continue;
      const uri = String(a.uri || '').trim();
      if (!uri || uri === 'ccdefault:' || !isValidPortraitUrl(uri)) continue;
      if (String(a.type || '').toLowerCase() === 'background' || isLikelyBackgroundUrl(uri, a.name)) continue;
      addItem({ name: a.name || mainName, url: uri, source: 'v3_asset', priority: 84 });
    }

    // 4. 世界书（character_book）条目中的角色图片
    const wbEntries = Array.isArray(d?.character_book?.entries) ? d.character_book.entries : [];
    for (const ent of wbEntries) {
      if (!visibleCardEntry(ent)) continue;
      const ct = String(ent.content || '');
      if (!ct || (!ct.includes('http') && !ct.includes('/user/images/') && !ct.includes('/characters/'))) continue;
      const keys = Array.isArray(ent.keys) ? ent.keys : (Array.isArray(ent.key) ? ent.key : []);
      const entryActor = cleanActorName(keys[0] || ent.comment || ent.name || '');
      extractKvMappingsFromText(ct, addItem, 'worldbook', 82);
      collectRawUrlsFromText(ct, addItem, 'worldbook', 74, entryActor || mainName, Boolean(entryActor));
    }

    // 5. 开场白、正文消息与正则模板还原出的自带图片
    const regexTemplates = extractSimpleRegexImgTemplates(regexScripts);
    const floorSources = [];
    if (typeof d?.first_mes === 'string' && d.first_mes) floorSources.push(d.first_mes);
    if (Array.isArray(d?.alternate_greetings)) {
      for (const g of d.alternate_greetings.slice(0, 4)) {
        if (typeof g === 'string' && g) floorSources.push(g);
      }
    }
    if (Array.isArray(messages)) {
      for (const msg of messages.slice(-12)) {
        if (msg && !msg.is_user && typeof msg.mes === 'string' && msg.mes) floorSources.push(msg.mes);
      }
    }
    for (const txt of floorSources) {
      extractKvMappingsFromText(txt, addItem, 'floor_img', 78);
      for (const tpl of regexTemplates) {
        tpl.re.lastIndex = 0;
        let tm;
        let guard = 0;
        while ((tm = tpl.re.exec(txt)) !== null && guard < 12) {
          guard += 1;
          const arg = String(tm[1] || '').trim();
          if (!arg || arg.length > 80) continue;
          const builtUrl = tpl.urlTemplate.replace(/\$1/g, encodeURI(arg));
          if (!isValidPortraitUrl(builtUrl) || isLikelyBackgroundUrl(builtUrl, arg)) continue;
          addItem({ name: cleanActorName(arg) || mainName, url: builtUrl, source: 'floor_img', priority: 76 });
        }
      }
    }

    // 6. 卡内脚本文本里未归属明确 key 的兜底立绘（最多补充，防止单卡塞 400 张图爆内存）
    if (byUrl.size < 24 && helperTxt) {
      collectRawUrlsFromText(helperTxt, addItem, 'card_script', 64, mainName);
    }
  }

  // 7. 卡封面兜底（/characters/<avatar>）
  let coverItem = null;
  const cleanAvatar = String(avatar || '').trim();
  if (allowCoverFallback && cleanAvatar) {
    const coverUrl = `/characters/${encodeURIComponent(cleanAvatar)}`;
    if (!hiddenSet.has(coverUrl)) {
      addItem({ name: mainName, key: 'card', url: coverUrl, source: 'card_cover', priority: 30, isCover: true });
      coverItem = byUrl.get(coverUrl) || null;
    }
  }

  // 按角色轮转优选每位角色排名第一的日常立绘，避免单一角色 12 套差分挤掉其他角色
  const allSorted = Array.from(byUrl.values()).sort((a, b) => b.priority - a.priority);
  const perActorBest = [];
  const restPool = [];
  const seenPrimary = new Set();
  for (const it of allSorted) {
    if (!it.isCover && it.explicitName && !seenPrimary.has(it.name)) {
      seenPrimary.add(it.name);
      perActorBest.push(it);
    } else {
      restPool.push(it);
    }
  }
  const items = [...perActorBest, ...restPool].slice(0, 240);

  const byName = new Map();
  for (const it of items) {
    const namesToIndex = new Set([it.name, ...(it.aliases || [])].filter(Boolean));
    for (const nm of namesToIndex) {
      if (!byName.has(nm)) byName.set(nm, []);
      byName.get(nm).push(it);
    }
  }
  for (const arr of byName.values()) {
    arr.sort((a, b) => b.priority - a.priority);
  }

  const stats = {
    total: items.length,
    manual: items.filter((i) => i.source === 'manual').length,
    auto: items.filter((i) => i.source !== 'manual' && !i.isCover).length,
    cover: coverItem ? 1 : 0,
  };

  return { items, byName, coverItem, stats };
}
