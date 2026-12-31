/**
 * 金河宇宙 OS 8.0 · 扫描世界书与变量结构 + AI 补齐本卡适配规则引擎（懒加载，纯 ESM，零 DOM，零 eval）
 *
 * 铁律：
 * 1. 只读原卡公开世界书（跳过停用/隐藏/私密/NSFW/思维链条目）与变量路径骨架（只发键名与类型，不发私聊与私密值）；
 * 2. AI 产出的规则必须经过路径存在性反幻觉校验 + `validateAdapter` 严格白名单审核；
 * 3. 规则仅保存在当前卡实例的本地偏好（prefs.pack / prefs.aiPlaces / prefs.aiContacts），绝不修改原卡、世界书或 MVU 数值。
 */

import { domains, skins, visibleCardEntry, recognize } from './universal_var_bridge.js';
import { validateAdapter, allowed as ALLOWED_FEATURES } from './universal_pack.js';
import { discoverCardPortraits } from './universal_portrait_discoverer.js';
import { stripReasoningTags } from './scribe_assistants.js';

const EXCLUDE_WB_TITLE_RE = /(?:nsfw|r18|18\+|性行为|性斗|肉文|色情|情色|思维链|分析约束|行动分析|生理分析|底线约束|防盗|版权|更新日志|使用说明|initvar|变量更新|变量说明|格式要求|输出格式|cot)/i;
const PRIORITY_WB_TITLE_RE = /(?:地点|场所|地图|场景|区域|世界观|背景|势力|宗门|校园|课表|作息|人物速览|角色速览|角色表|人物表|主要人物)/i;
const SKIP_SCHEMA_KEY_RE = /^(?:__proto__|constructor|prototype|\$.*|_|template|schema|meta|initial|example)|私密|隐藏|秘密|隐私|内心|心声|未知|剧透|未解锁|未遇|密码|token|private|secret|password|hidden|apikey|男npc|报复|威胁|敌意|手段/i;
const SAFE_LABEL_RE = /[<>\x00-\x1f]|javascript:|https?:|[\\/]|@|__proto__|constructor|prototype|secret|password|token|密钥|隐私|私密|隐藏|未公开/i;
const ALLOWED_KINDS = new Set(['town', 'home', 'shop', 'sect', 'wild', 'water']);

function sanitizeShort(raw, maxLen = 40) {
  const s = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || SAFE_LABEL_RE.test(s)) return '';
  return s.slice(0, maxLen).trim();
}

function collectSchemaPaths(root, maxPaths = 48) {
  const out = [];
  if (!root || typeof root !== 'object') return out;
  const seen = new WeakSet();
  const queue = [[root, []]];
  while (queue.length && out.length < maxPaths) {
    const [obj, path] = queue.shift();
    if (!obj || typeof obj !== 'object' || seen.has(obj) || path.length >= 4) continue;
    if (['hidden','private','locked','secret','isHidden','isPrivate','隐藏','未解锁','私密'].some(k => Object.getOwnPropertyDescriptor(obj,k)?.value)) continue;
    seen.add(obj);
    const keys = Array.isArray(obj) ? [] : Object.keys(obj);
    for (const k of keys.slice(0, 32)) {
      if (out.length >= maxPaths) break;
      if (!k || k.length > 40 || SKIP_SCHEMA_KEY_RE.test(k) || SAFE_LABEL_RE.test(k)) continue;
      const val = Object.getOwnPropertyDescriptor(obj, k)?.value;
      const p = [...path, k];
      const t = val === null || val === undefined ? 'null' : Array.isArray(val) ? 'object' : typeof val;
      if (t === 'number' || t === 'string') {
        out.push({ path: p, type: t });
      } else if (t === 'object' && val && typeof val === 'object') {
        out.push({ path: p, type: 'object' });
        if (!Array.isArray(val) && p.length < 3) {
          queue.push([val, p]);
        }
      }
    }
  }
  return out;
}

function extractInitvarSchemaPaths(entryList, maxPaths = 48) {
  const out = [];
  const seen = new Set();
  const push = (path, type) => {
    if (!path.length || path.length > 4 || out.length >= maxPaths) return;
    if (path.some((seg) => !seg || seg.length > 40 || SKIP_SCHEMA_KEY_RE.test(seg) || SAFE_LABEL_RE.test(seg))) return;
    const k = JSON.stringify(path);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ path, type });
  };

  const initEntries = (entryList || []).filter((ent) => ent && typeof ent === 'object' && /initvar|initialvariables|初始变量/i.test(String(ent.comment || ent.name || '')));
  const targets = initEntries.length > 0
    ? initEntries
    : (entryList || []).filter((ent) => {
        if (!ent || typeof ent !== 'object') return false;
        const title = String(ent.comment || ent.name || '');
        if (/更新规则|mvu_update|变量更新|变量说明/i.test(title)) return false;
        return /^\s*(?:世界|主角|玩家|状态|stat_data)\s*:/m.test(String(ent.content || '').slice(0, 260));
      });

  for (const ent of targets) {
    const body = String(ent.content || '');
    const trimmed = body.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        for (const item of collectSchemaPaths(parsed, maxPaths)) push(item.path, item.type);
        continue;
      } catch {}
    }
    // 轻量 YAML 缩进骨架扫描（纯只读前 2 层公开键名+值类型推断，避免深层子项挤掉后半段顶层域）
    const stack = [];
    for (const rawLine of trimmed.split(/\r?\n/).slice(0, 600)) {
      if (!rawLine.trim() || /^\s*#/.test(rawLine)) continue;
      const m = rawLine.match(/^(\s*)([^:\r\n#]{1,36}?)\s*:\s*(.*)$/);
      if (!m) continue;
      const indent = m[1].replace(/\t/g, '  ').length;
      const key = m[2].trim().replace(/^["']|["']$/g, '');
      const valStr = m[3].trim();
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const parentPath = stack.map((s) => s.key);
      const curPath = [...parentPath, key];
      if (!valStr || valStr === '{}' || valStr === '[]') {
        if (curPath.length <= 2) push(curPath, 'object');
        stack.push({ indent, key });
      } else if (curPath.length <= 2) {
        if (/^-?\d+(?:\.\d+)?$/.test(valStr)) push(curPath, 'number');
        else if (/^(?:true|false)$/i.test(valStr)) push(curPath, 'boolean');
        else push(curPath, 'string');
      }
    }
  }
  return out;
}

/**
 * 第 1 步（0 耗本地）：扫描当前卡公开世界书、变量路径骨架（含 0 轮 [initvar] 模板）与立绘特征，生成脱敏摘要
 */
function packDigest(source) {
  const payload = structuredClone(source);
  for (const key of ['worldbookSamples', 'portraitCast', 'variableSchema']) {
    while (payload[key].length && JSON.stringify(payload).length > 3600) payload[key].pop();
  }
  return JSON.stringify(payload);
}
export function selectedDigest(digest, skipped = []) {
  const data = JSON.parse(digest.promptPayload);
  for (const key of ['worldbookSamples','portraitCast','variableSchema']) {
    data[key] = data[key].filter((_,i) => !skipped.includes(key + i));
  }
  if (skipped.includes('cardName')) delete data.cardName;
  const schemaPaths = digest.schemaPaths.filter(x => data.variableSchema.includes(x.path.join('.')+' ('+x.type+')'));
  return {...digest, schemaPaths, promptPayload:JSON.stringify(data)};
}

export function scanCardForAdapterDigest({
  cardData = null,
  worldbookEntries = null,
  statData = null,
  cardName = '',
  avatar = '',
  fields = null,
  includeLocalInit = false,
  fallbackPlaces = [],
} = {}) {
  const d = cardData?.data && typeof cardData.data === 'object' ? cardData.data : (cardData || {});
  const name = sanitizeShort(cardName || d.name || '当前角色卡', 32) || '当前角色卡';
  const rec = recognize(d);

  const rawEntries = Array.isArray(worldbookEntries) && worldbookEntries.length
    ? worldbookEntries
    : d?.character_book?.entries;
  const entryList = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries && typeof rawEntries === 'object'
      ? Object.values(rawEntries)
      : [];

  const publicEntries = [];
  for (const ent of entryList) {
    if (!visibleCardEntry(ent)) continue;
    const title = sanitizeShort(ent.comment || ent.name || '', 36);
    const keys = (Array.isArray(ent.keys) ? ent.keys : (Array.isArray(ent.key) ? ent.key : []))
      .map((k) => sanitizeShort(k, 20))
      .filter(Boolean)
      .slice(0, 5);
    const probe = `${title} ${keys.join(' ')}`;
    if (!probe.trim() || EXCLUDE_WB_TITLE_RE.test(probe)) continue;
    const excerpt = String(ent.content || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/[#*`>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    if (!excerpt) continue;
    publicEntries.push({
      title: title || keys[0] || '设定',
      keys,
      excerpt,
      priority: PRIORITY_WB_TITLE_RE.test(probe) ? 2 : 1,
    });
  }
  publicEntries.sort((a, b) => b.priority - a.priority);
  const selectedEntries = publicEntries.slice(0, 14).map(({ title, keys, excerpt }) => ({ title, keys, excerpt }));

  const livePaths = collectSchemaPaths(statData, 48);
  const eligible = entryList.filter(visibleCardEntry);
  const initPaths = extractInitvarSchemaPaths(eligible, 48);
  // Author-disabled initialization templates are opt-in, offline hints only.
  const localHints = includeLocalInit ? extractInitvarSchemaPaths(entryList.filter(e =>
    e && /initvar|initialvariables|初始变量/i.test(e.comment || e.name || '') &&
    (e.disable || e.disabled || e.enabled === false) &&
    visibleCardEntry({...e, disable:false, disabled:false, enabled:true})), 48) : [];
  const mergedPathMap = new Map();
  for (const item of [...livePaths, ...initPaths]) {
    const k = JSON.stringify(item.path);
    if (!mergedPathMap.has(k) && item.type !== 'boolean') mergedPathMap.set(k, item);
  }
  const schemaPaths = Array.from(mergedPathMap.values()).slice(0, 56);
  const schemaPathSet = new Set(schemaPaths.map((x) => JSON.stringify(x.path)));

  const disc = discoverCardPortraits({
    cardData: d,
    cardName: name,
    avatar,
    allowAutoDiscover: true,
    allowCoverFallback: false,
  });
  const portraitActors = Array.from(disc.byName.keys())
    .map((nm) => sanitizeShort(nm, 16))
    .filter((nm) => nm && nm !== name)
    .slice(0, 16);

  const existingBindings = [];
  if (fields?.selected && typeof fields.selected === 'object') {
    for (const [dom, rows] of Object.entries(fields.selected)) {
      if (!Object.hasOwn(domains, dom)) continue;
      for (const r of rows || []) {
        if (r?.sourceKind === 'structured' && Array.isArray(r.path) && r.path.length <= 6) {
          existingBindings.push({ domain: dom, path: r.path, type: r.type });
        }
      }
    }
  }

  const cleanFallbackPlaces = (Array.isArray(fallbackPlaces) ? fallbackPlaces : [])
    .map((p) => (typeof p === 'string' ? { name: sanitizeShort(p, 14), kind: 'town', desc: '' } : {
      name: sanitizeShort(p?.name, 14),
      kind: ALLOWED_KINDS.has(p?.kind) ? p.kind : 'town',
      desc: sanitizeShort(p?.note || p?.desc, 48),
    }))
    .filter((p) => p.name)
    .slice(0, 12);

  const payloadObj = {
    cardName: name,
    detectedGenre: rec.genre,
    availableGenres: Object.keys(skins),
    availableDomains: Object.keys(domains),
    worldbookSamples: selectedEntries,
    variableSchema: schemaPaths.map((x) => `${x.path.join('.')} (${x.type})`),
    portraitCast: portraitActors,
  };

  const originalCount = selectedEntries.length + schemaPaths.length + portraitActors.length;
  const promptPayload = packDigest(payloadObj);
  const sent = JSON.parse(promptPayload);
  const omitted = originalCount - sent.variableSchema.length - sent.worldbookSamples.length - sent.portraitCast.length;

  return {
    cardName: name,
    detectedGenre: rec.genre,
    totalWorldbook: entryList.length,
    scannedWorldbook: selectedEntries.length,
    worldbookEntries: selectedEntries,
    schemaPaths,
    schemaPathSet,
    existingBindings,
    portraitCount: disc.stats.auto,
    portraitActors,
    fallbackPlaces: cleanFallbackPlaces,
    localHints, omitted, promptPayload,
    estimatedTokens: Math.ceil(promptPayload.length / 2),
  };
}

/**
 * 0 耗本地启发式草稿（离线或无模型时也可一键整理本卡规则）
 */
export function buildLocalHeuristicDraft({ digest, existingPack = null, features = null } = {}) {
  const genre = Object.hasOwn(skins, digest?.detectedGenre) ? digest.detectedGenre : 'neutral';
  const featList = Array.isArray(features) && features.length
    ? features.filter((f) => ALLOWED_FEATURES.includes(f))
    : [...ALLOWED_FEATURES];

  const bindings = [];
  const seen = new Set();
  for (const b of digest?.existingBindings || []) {
    if (!Object.hasOwn(domains, b.domain) || !['number', 'string', 'object'].includes(b.type)) continue;
    const k = JSON.stringify(b.path);
    if (seen.has(k)) continue;
    seen.add(k);
    bindings.push({ domain: b.domain, path: b.path, type: b.type, access: 'read' });
  }

  const packId = existingPack?.packId || `local.${Date.now().toString(36)}`;
  const pack = validateAdapter(JSON.stringify({
    format: 'jinhe.adapter',
    protocolVersion: 1,
    packId,
    packVersion: (existingPack?.packVersion || 0) + 1,
    title: sanitizeShort(`${digest?.cardName || '本卡'} · 本地适配`, 40) || '本卡本地适配',
    author: 'local-scan',
    appearance: { genre, deviceLabel: sanitizeShort(skins[genre], 14) || undefined },
    network: 'off',
    features: featList,
    bindings,
    pages: [],
  }));

  const contacts = (digest?.portraitActors || []).map((nm) => ({ name: nm, role: '卡内图鉴人物' }));
  return {
    ok: true,
    source: 'local',
    pack,
    places: digest?.fallbackPlaces || [],
    contacts,
    warnings: [],
  };
}

function extractJsonObject(rawText) {
  const cleaned = stripReasoningTags(String(rawText || ''))
    .replace(/```(?:json)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * 第 2 步：解析并严格校验 AI 返回的本卡适配规则（反幻觉路径核验 + validateAdapter 安全门禁）
 */
export function parseAiAdapterRuleResponse(rawText, { digest, existingPack = null, features = null } = {}) {
  const parsed = extractJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '模型返回内容不是有效 JSON，未应用任何规则' };
  }

  const warnings = [];
  const genre = Object.hasOwn(skins, parsed.genre) ? parsed.genre : (digest?.detectedGenre || 'neutral');
  const deviceLabel = sanitizeShort(parsed.deviceLabel || '', 14);
  const featList = Array.isArray(features) && features.length
    ? features.filter((f) => ALLOWED_FEATURES.includes(f))
    : [...ALLOWED_FEATURES];

  // 严格校验 AI 建议的变量绑定：路径必须真实存在于本卡变量骨架中，杜绝幻觉路径
  const schemaTypeByKey = new Map((digest?.schemaPaths || []).map((x) => [JSON.stringify(x.path), x.type]));
  const bindings = [];
  const seenPath = new Set();

  for (const b of Array.isArray(parsed.bindings) ? parsed.bindings.slice(0, 24) : []) {
    if (!b || typeof b !== 'object') continue;
    const dom = String(b.domain || '').trim();
    const path = Array.isArray(b.path)
      ? b.path.map((seg) => String(seg || '').trim()).filter(Boolean)
      : typeof b.path === 'string'
        ? b.path.split(/[./›>]/).map((s) => s.trim()).filter(Boolean)
        : [];
    if (!Object.hasOwn(domains, dom) || !path.length || path.length > 6) continue;
    if (path.some((seg) => SKIP_SCHEMA_KEY_RE.test(seg) || SAFE_LABEL_RE.test(seg))) {
      warnings.push(`已拦截敏感路径：${path.join(' › ')}`);
      continue;
    }
    const pk = JSON.stringify(path);
    if (seenPath.has(pk)) continue;
    const realType = schemaTypeByKey.get(pk);
    if (!realType) {
      warnings.push(`已忽略不存在的变量路径：${path.join(' › ')}`);
      continue;
    }
    const finalType = realType || (['number', 'string', 'object'].includes(b.type) ? b.type : 'string');
    seenPath.add(pk);
    bindings.push({ domain: dom, path, type: finalType, access: 'read' });
  }

  // 合并原本已自动识别且未冲突的结构化绑定，保证不丢原有读数
  for (const eb of digest?.existingBindings || []) {
    const pk = JSON.stringify(eb.path);
    if (seenPath.has(pk) || !Object.hasOwn(domains, eb.domain) || !['number', 'string', 'object'].includes(eb.type)) continue;
    seenPath.add(pk);
    bindings.push({ domain: eb.domain, path: eb.path, type: eb.type, access: 'read' });
  }

  const places = [];
  const seenPlace = new Set();
  for (const pl of Array.isArray(parsed.places) ? parsed.places.slice(0, 16) : []) {
    const nm = sanitizeShort(typeof pl === 'string' ? pl : pl?.name, 14);
    if (!nm || nm.length < 2 || seenPlace.has(nm)) continue;
    seenPlace.add(nm);
    places.push({
      name: nm,
      kind: ALLOWED_KINDS.has(pl?.kind) ? pl.kind : 'town',
      desc: sanitizeShort(pl?.desc || '', 60),
    });
  }

  const contacts = [];
  const seenContact = new Set();
  for (const c of Array.isArray(parsed.contacts) ? parsed.contacts.slice(0, 16) : []) {
    const nm = sanitizeShort(typeof c === 'string' ? c : c?.name, 14);
    if (!nm || nm.length < 2 || seenContact.has(nm)) continue;
    seenContact.add(nm);
    contacts.push({
      name: nm,
      role: sanitizeShort(c?.role || '世界书人物', 24) || '世界书人物',
    });
  }

  const packId = existingPack?.packId || `ai.${Date.now().toString(36)}`;
  const pack = validateAdapter(JSON.stringify({
    format: 'jinhe.adapter',
    protocolVersion: 1,
    packId,
    packVersion: (existingPack?.packVersion || 0) + 1,
    title: sanitizeShort(`${digest?.cardName || '本卡'} · AI 适配`, 40) || '本卡 AI 适配',
    author: 'ai-adapter',
    appearance: { genre, ...(deviceLabel ? { deviceLabel } : {}) },
    network: 'off',
    features: featList,
    bindings,
    pages: [],
  }));

  return {
    ok: true,
    source: 'ai',
    mode: ['mvu-zod', 'text-status', 'plain'].includes(parsed.mode) ? parsed.mode : (digest?.schemaPaths?.length ? 'mvu-zod' : 'plain'),
    note: sanitizeShort(parsed.note || '', 80),
    pack,
    places,
    contacts,
    warnings,
  };
}
