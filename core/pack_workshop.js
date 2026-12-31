/**
 * 金河宇宙 OS · `.jinhe-pack.json` 创意工坊纯数据热插拔引擎
 *
 * 安全底线：
 * 1. 只接受纯数据 JSON（places / events / dialects / styles / presetStones），严禁任何可执行脚本、函数字符串、HTML 标签或提示词注入；
 * 2. 兼容识别《金河夜市 v5.3》`.jinhe-mod.json` 的纯数据片段，不破坏原卡 Mod 仓库；
 * 3. 单包大小硬限 256 KiB，防止恶意膨胀撑爆浏览器存储。
 */

import { detectPromptInjection, sanitizeLoreText } from './protocol_v1.js';

export const PACK_MAX_BYTES = 256 * 1024;
const PACK_ID_RE = /^[a-z][a-z0-9._-]{1,47}$/;
const FORBIDDEN_KEYS = new Set(['script', 'scripts', 'code', 'js', 'html', 'eval', 'onload', 'onerror', '__proto__', 'constructor']);

function scanDangerousFields(obj, path = 'root', errors = [], depth = 0) {
  if (depth > 8) {
    errors.push(`${path} 嵌套过深（>8 层）`);
    return;
  }
  if (typeof obj === 'string') {
    if (/<script\b|javascript:|on\w+\s*=/i.test(obj)) {
      errors.push(`${path} 包含禁止的脚本或 HTML 事件代码`);
    }
    const inj = detectPromptInjection(obj);
    if (inj.length > 0) {
      errors.push(`${path} 命中疑似提示词注入：${inj[0]}`);
    }
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => scanDangerousFields(item, `${path}[${idx}]`, errors, depth + 1));
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (FORBIDDEN_KEYS.has(k.toLowerCase())) {
        errors.push(`${path}.${k} 属于禁止字段（工坊包仅允许纯数据）`);
        continue;
      }
      scanDangerousFields(v, `${path}.${k}`, errors, depth + 1);
    }
  }
}

export function validateJinhePack(rawInput) {
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    if (rawInput.length > PACK_MAX_BYTES) {
      return { ok: false, error: { code: 'TOO_LARGE', message: `扩展包体积超出 ${PACK_MAX_BYTES} 字节上限` } };
    }
    try {
      obj = JSON.parse(rawInput);
    } catch (err) {
      return { ok: false, error: { code: 'BAD_CODE', message: `JSON 解析失败：${err.message}` } };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: { code: 'BAD_CODE', message: '扩展包必须为 JSON 对象' } };
  }
  if (typeof rawInput !== 'string') {
    let serialized = '';
    try {
      serialized = JSON.stringify(obj);
    } catch {
      return { ok: false, error: { code: 'BAD_CODE', message: '扩展包对象无法序列化为 JSON' } };
    }
    if (serialized.length > PACK_MAX_BYTES) {
      return { ok: false, error: { code: 'TOO_LARGE', message: `扩展包体积超出 ${PACK_MAX_BYTES} 字节上限` } };
    }
  }

  const errors = [];
  const packId = String(obj.packId || obj.modId || '').trim();
  if (!PACK_ID_RE.test(packId)) {
    errors.push('packId 格式非法（须为小写字母开头的 2～48 位标识）');
  }
  const title = sanitizeLoreText(obj.title || obj.name || '', 40);
  if (!title) errors.push('缺少扩展包标题 title');

  const formatVersion = Number(obj.packVersion ?? obj.version ?? 1);
  if (!Number.isInteger(formatVersion) || formatVersion < 1) {
    errors.push('packVersion 须为正整数');
  }

  scanDangerousFields(obj, 'pack', errors);

  if (errors.length > 0) {
    return {
      ok: false,
      error: { code: 'BAD_CODE', message: errors.slice(0, 4).join('；'), errors },
    };
  }

  const normalized = {
    packId,
    packVersion: formatVersion,
    title,
    author: sanitizeLoreText(obj.author || '匿名创作者', 24),
    targetCards: Array.isArray(obj.targetCards)
      ? obj.targetCards.filter((c) => typeof c === 'string' && PACK_ID_RE.test(c)).slice(0, 12)
      : ['*'],
    summary: sanitizeLoreText(obj.summary || '', 120),
    places: Array.isArray(obj.places) ? obj.places.slice(0, 50) : [],
    events: Array.isArray(obj.events) ? obj.events.slice(0, 80) : [],
    dialects: Array.isArray(obj.dialects) ? obj.dialects.slice(0, 20) : [],
    styles: Array.isArray(obj.styles) ? obj.styles.slice(0, 12) : [],
    presetStoneCodes: Array.isArray(obj.presetStoneCodes)
      ? obj.presetStoneCodes.filter((c) => typeof c === 'string' && c.startsWith('JH1.')).slice(0, 5)
      : [],
    enabled: obj.enabled !== false,
    installedAt: Date.now(),
  };

  return { ok: true, data: normalized };
}

/**
 * 3 个内置一键可装官方示范包（100% 纯数据，无脚本，均可直接通过 validateJinhePack 校验）
 */
export const OFFICIAL_DEMO_PACKS = [
  {
    packId: 'jinhe.demo.folk_places',
    packVersion: 1,
    title: '金河风物与民俗地标包',
    author: '金河宇宙官修方志局',
    targetCards: ['*'],
    summary: '补充西河老茶馆、长明街旧书摊、金水渡口灯塔 3 处民俗地标与江岚风物方言、夜市节庆短事件。',
    places: [
      {
        id: 'pack_xihe_teahouse',
        name: '西河老茶馆',
        layer: 'county',
        x: 34,
        y: 52,
        zone: 'xihe',
        desc: '临近西河古渡的竹椅老茶馆，常有老船工闲话三世旧事。',
      },
      {
        id: 'pack_changming_bookstall',
        name: '长明街旧书摊',
        layer: 'county',
        x: 58,
        y: 44,
        zone: 'oldtown',
        desc: '夜市拐角的旧书与连环画摊，偶能翻出泛黄的民国县志残页。',
      },
      {
        id: 'pack_jinshui_beacon',
        name: '金水渡口老灯塔',
        layer: 'county',
        x: 76,
        y: 66,
        zone: 'jinshui',
        desc: '雾夜听潮的砖石导航灯塔，见证金水湾百余年行舟起落。',
      },
    ],
    dialects: [
      { term: '赶晚圩', meaning: '傍晚去长明街和西河渡口逛夜市、淘旧货' },
      { term: '吃头茶', meaning: '清晨在西河老茶馆抢先听第一手街巷消息' },
      { term: '落铁印', meaning: '双方击掌为誓、立契不悔的江岚老话' },
    ],
    events: [
      { id: 'ev_folk_lantern', title: '西河放河灯', summary: '中元与秋分夜，街坊于西河桥畔放莲花灯祈平安。' },
      { id: 'ev_folk_bookfair', title: '旧书换茶会', summary: '长明街旧书摊每月十五办旧籍互换，常现家族故纸。' },
    ],
    styles: [],
    presetStoneCodes: [],
    enabled: true,
  },
  {
    packId: 'jinhe.demo.retro_styles',
    packVersion: 1,
    title: '金河画风扩展包 · 民国胶片与水墨',
    author: '金河宇宙画苑',
    targetCards: ['*'],
    summary: '为立绘与场景工坊新增 3 套特色画风：民国旧影胶片、宋画淡彩水墨、细雨霓虹小城。',
    places: [],
    dialects: [],
    events: [],
    styles: [
      {
        id: 'pack_republic_film',
        name: '民国旧影胶片 · 复古暖棕',
        prefix: '1930s Republic of China vintage photography, warm sepia film grain, historic riverside street, nostalgic soft focus',
        negative: 'modern smartphone, neon sign, lowres, watermark',
        width: 832,
        height: 1216,
      },
      {
        id: 'pack_song_ink',
        name: '宋画淡彩水墨 · 留白雅韵',
        prefix: 'Song dynasty Chinese silk painting, delicate mineral pigments, misty hills and tranquil water, fine brush detail',
        negative: '3d render, harsh neon, lowres, watermark',
        width: 1024,
        height: 640,
      },
      {
        id: 'pack_rainy_neon',
        name: '细雨霓虹小城 · 胶片夜景',
        prefix: 'rain-slicked county town night street, warm lantern and neon reflections on wet pavement, 50mm cinematic bokeh',
        negative: 'daylight, cartoon, lowres, watermark',
        width: 832,
        height: 1216,
      },
    ],
    presetStoneCodes: [],
    enabled: true,
  },
  {
    packId: 'jinhe.demo.chen_xihe_stone',
    packVersion: 1,
    title: '陈氏西河桥 · 官修示范石碑包',
    author: '金河宇宙官修史馆',
    targetCards: ['*'],
    summary: '内含 1 枚经 SHA-256 校验的古代官修示范石碑（陈氏西河石桥 + 传世银簪），支持一键导入收藏库体验跨世传承。',
    places: [],
    dialects: [],
    events: [],
    styles: [],
    presetStoneCodes: [
      'JH1.eyJicmFuY2hJZCI6ImIubWFpbiIsImNsYW4iOiLpmYgiLCJsYXciOnsiaWQiOiJsYXcuZmxvb2QiLCJ0ZXh0Ijoi5aSn5rC05LmL5bm077yM5YWI6LWI5Lik5bK477yM5YaN5YiG5oi_5Yip44CCIn0sInBhcmVudCI6bnVsbCwicGVha1JhbmsiOiLpg6HmnJsiLCJyZWxpYyI6eyJpZCI6InBpbi5saXUuMDEiLCJuYW1lIjoi5pen6ZO257CqIiwib3duZXIiOiLmn7PnqZflhL8iLCJzdGF0ZSI6ImtlcHQiLCJ0cmFpbCI6WyLmm77lhbjlvZPmjaLnsq4iLCLlkI7mnaXotY7lm54iXX0sInJldmlzaW9uIjoxLCJzaXRlcyI6W3siaWQiOiJ4aWhlLmJyaWRnZSIsImtpbmQiOiJicmlkZ2UiLCJuYW1lIjoi6KW_5rKz55-z5qGlIiwic3RhdGUiOiJidWlsdCJ9XSwic291cmNlIjp7ImNhcmRJZCI6ImppbmhlLmFuY2llbnQuZmFtaWx5IiwiZXJhIjoiYW5jaWVudCIsImV2ZW50SWQiOiJldi5zdW1tZXIuMDE4In0sInRpbWVsaW5lSWQiOiJ3LmNoZW4wMSIsInYiOjF9.6d08e94597822904',
    ],
    enabled: true,
  },
];

/**
 * 聚合当前所有已启用扩展包的真实生效内容（舆图地标、工坊画风、示范石碑、风物方言与短事件）
 * 严格按 targetCards 过滤，并对方言/事件摘要施加 240 汉字防膨胀上限。
 */
export function aggregateEnabledPacks(packs = [], { cardId = null } = {}) {
  const list = Array.isArray(packs) ? packs : [];
  const active = list.filter((p) => {
    if (!p || p.enabled === false) return false;
    if (!cardId || !Array.isArray(p.targetCards) || !p.targetCards.length) return true;
    return p.targetCards.includes('*') || p.targetCards.includes(cardId);
  });

  const places = [];
  const seenPlace = new Set();
  const styles = [];
  const seenStyle = new Set();
  const presetStoneCodes = [];
  const seenCode = new Set();
  const dialects = [];
  const events = [];

  for (const p of active) {
    const srcTitle = sanitizeLoreText(p.title || p.packId, 32);
    for (const pl of p.places || []) {
      if (!pl || typeof pl !== 'object') continue;
      const id = String(pl.id || '').trim();
      const name = sanitizeLoreText(pl.name || '', 28);
      if (!id || !name || seenPlace.has(id)) continue;
      seenPlace.add(id);
      places.push({
        id,
        name,
        layer: ['county', 'surface', 'underground', 'world', 'planet'].includes(pl.layer) ? pl.layer : 'county',
        x: Number.isFinite(Number(pl.x)) ? Number(pl.x) : 50,
        y: Number.isFinite(Number(pl.y)) ? Number(pl.y) : 50,
        zone: sanitizeLoreText(pl.zone || 'custom', 24),
        desc: sanitizeLoreText(pl.desc || '', 120),
        packId: p.packId,
        packTitle: srcTitle,
      });
    }

    for (const st of p.styles || []) {
      if (!st || typeof st !== 'object') continue;
      const id = String(st.id || '').trim() || `pack_style_${styles.length + 1}`;
      const name = sanitizeLoreText(st.name || '', 48);
      if (!name || seenStyle.has(id)) continue;
      seenStyle.add(id);
      styles.push({
        id,
        name,
        prefix: sanitizeLoreText(st.prefix || '', 500),
        negative: sanitizeLoreText(st.negative || 'lowres, blurry, watermark', 300),
        width: Number.isInteger(Number(st.width)) ? Number(st.width) : 832,
        height: Number.isInteger(Number(st.height)) ? Number(st.height) : 1216,
        packId: p.packId,
        packTitle: srcTitle,
      });
    }

    for (const code of p.presetStoneCodes || []) {
      if (typeof code !== 'string' || !code.startsWith('JH1.') || seenCode.has(code)) continue;
      seenCode.add(code);
      presetStoneCodes.push({
        code,
        packId: p.packId,
        packTitle: srcTitle,
      });
    }

    for (const d of p.dialects || []) {
      if (!d) continue;
      const term = sanitizeLoreText(typeof d === 'string' ? d : d.term || d.name || '', 24);
      const meaning = sanitizeLoreText(typeof d === 'string' ? '' : d.meaning || d.desc || '', 60);
      if (term) dialects.push({ term, meaning, packId: p.packId, packTitle: srcTitle });
    }

    for (const ev of p.events || []) {
      if (!ev) continue;
      const title = sanitizeLoreText(typeof ev === 'string' ? ev : ev.title || ev.name || '', 28);
      const summary = sanitizeLoreText(typeof ev === 'string' ? '' : ev.summary || ev.desc || '', 80);
      if (title) events.push({ id: ev.id || `ev_${events.length}`, title, summary, packId: p.packId, packTitle: srcTitle });
    }
  }

  // 供场景/沙盘按需读取的受控短摘要（严守 240 汉字硬上限）
  const snippetParts = [];
  if (dialects.length) {
    snippetParts.push(`风物方言：${dialects.slice(0, 3).map((d) => (d.meaning ? `${d.term}（${d.meaning}）` : d.term)).join('；')}`);
  }
  if (events.length) {
    snippetParts.push(`民俗事件：${events.slice(0, 2).map((e) => (e.summary ? `${e.title}—${e.summary}` : e.title)).join('；')}`);
  }
  const promptSnippet = sanitizeLoreText(snippetParts.join('｜'), 240);

  return {
    enabledPackCount: active.length,
    places,
    styles,
    presetStoneCodes,
    dialects,
    events,
    promptSnippet,
  };
}

/**
 * 一键打包导出自定义 .jinhe-pack.json（严格经过安全校验，严禁含密钥或脚本）
 */
export function buildCustomPackJson({
  packId = '',
  title = '我的金河风物扩展包',
  author = '金河旅人',
  summary = '由万世留痕创意工坊打包导出的纯数据扩展包',
  places = [],
  styles = [],
  presetStoneCodes = [],
  dialects = [],
  events = [],
} = {}) {
  const cleanId =
    String(packId || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '_') || `jinhe.user.pack_${Date.now().toString(36)}`;
  const safeId = /^[a-z]/.test(cleanId) ? cleanId.slice(0, 48) : `j_${cleanId}`.slice(0, 48);
  const draft = {
    packId: safeId,
    packVersion: 1,
    title: sanitizeLoreText(title || '我的金河风物扩展包', 40),
    author: sanitizeLoreText(author || '金河旅人', 24),
    targetCards: ['*'],
    summary: sanitizeLoreText(summary || '', 120),
    places: Array.isArray(places) ? places.slice(0, 50) : [],
    styles: Array.isArray(styles) ? styles.slice(0, 12) : [],
    presetStoneCodes: Array.isArray(presetStoneCodes)
      ? presetStoneCodes.filter((c) => typeof c === 'string' && c.startsWith('JH1.')).slice(0, 5)
      : [],
    dialects: Array.isArray(dialects) ? dialects.slice(0, 20) : [],
    events: Array.isArray(events) ? events.slice(0, 80) : [],
    enabled: true,
  };
  const check = validateJinhePack(draft);
  if (!check.ok) return check;
  return {
    ok: true,
    data: {
      pack: check.data,
      json: JSON.stringify(draft, null, 2),
      filename: `${safeId}.jinhe-pack.json`,
    },
  };
}

/** OS8 适配包只提供显示建议，不能向卡写入。 */
export function checkAdapterData(text) {
  if(typeof text!=='string'||new TextEncoder().encode(text).length>PACK_MAX_BYTES)throw Error('只接受 256 KiB 以内的 JSON');
  let data;
  try {data=JSON.parse(text);} catch {throw Error('无法读取 JSON，请检查文件');}
  const errors=[];
  scanDangerousFields(data,'root',errors);
  if(errors.length)throw Error('包中含不受支持的脚本、指令或嵌套');
  return data;
}
