/**
 * 金河宇宙 OS 8.0 · 第三方角色卡「高清原创手绘大地图 × 世界书地标引擎」（纯 DOM + SVG，零 innerHTML，零 eval）
 *
 * 架构升级：
 * 1. 内置 8 套原创精绘无文字 16:9 艺术手绘大地图 WebP（assets/universal_maps/*.webp，本地加载）；
 * 2. 深度读取当前角色卡世界书与设定（character_book / scenario / description），自动提取干净地名、地貌语义、方位与连通关系，
 *    优先按手绘地貌示意落点，方位冲突或拥挤时退回局部排布；
 * 3. 原生高清 <img> + 锐利 SVG 路径连线 + 发光玻璃铭牌图钉，16:9 完整自适应，支持滚轮缩放、拖拽平移与一键复位；
 * 4. 玩家全自主共创：可随时切换 8 套手绘底图、点击「＋ 点图生成地点」在地图任意位置落点建城、点击地标查看世界书简介并「前往此处」，
 *    并支持「AI 现画本卡专属地图」（按世界书地名自动组装提示词，复用插件已配的 /sd、ComfyUI、NAI 或 OpenAI 生图通道）。
 */

import { buildUniversalPhoneContext } from './phone_universal_apps.js';
import { visibleCardEntry } from '../core/universal_var_bridge.js';
import { getChatScopeEpoch } from '../core/chat_scope.js';
import { fillActiveComposer } from './composer_bridge.js';
import { resolvePluginAssetUrl } from '../core/v3_contracts.js';

export const UNIVERSAL_MAP_STYLES = Object.freeze([
  { id: 'auto', label: '自动按题材选图' },
  { id: 'neutral', label: '山川行旅图' },
  { id: 'modern', label: '都市河岸手绘图' },
  { id: 'xianxia', label: '仙途山海手绘图' },
  { id: 'ancient', label: '古风青绿舆图' },
  { id: 'wuxia', label: '江湖山河古卷' },
  { id: 'fantasy', label: '西幻羊皮世界图' },
  { id: 'scifi', label: '星际深空星图' },
  { id: 'waste', label: '末世废土荒原图' },
]);

export const UNIVERSAL_PROCEDURAL_MAP_STYLES = Object.freeze([
  { id: 'proc:modern_light', label: '本地制图 · 现代电子图(浅色)' },
  { id: 'proc:modern_dark', label: '本地制图 · 现代导航图(暗夜)' },
  { id: 'proc:ancient_scroll', label: '本地制图 · 青绿山河舆图' },
  { id: 'proc:fantasy_chart', label: '本地制图 · 羊皮纸浮雕海图' },
  { id: 'proc:scifi_tactical', label: '本地制图 · 战术等高线图' },
]);

const LIGHT_PROCEDURAL_MODES = new Set(['proc:modern_light', 'proc:ancient_scroll', 'proc:fantasy_chart']);

export function resolveProceduralFallbackMode(genre = 'neutral') {
  if (genre === 'modern') return 'proc:modern_light';
  if (genre === 'ancient' || genre === 'wuxia' || genre === 'xianxia') return 'proc:ancient_scroll';
  if (genre === 'fantasy' || genre === 'neutral') return 'proc:fantasy_chart';
  if (genre === 'scifi' || genre === 'waste') return 'proc:scifi_tactical';
  return 'proc:modern_light';
}

const MAP_ASSET_FILES = Object.freeze({
  modern: '../assets/universal_maps/modern.webp',
  xianxia: '../assets/universal_maps/xianxia.webp',
  ancient: '../assets/universal_maps/ancient.webp',
  wuxia: '../assets/universal_maps/wuxia.webp',
  fantasy: '../assets/universal_maps/fantasy.webp',
  scifi: '../assets/universal_maps/scifi.webp',
  waste: '../assets/universal_maps/waste.webp',
  neutral: '../assets/universal_maps/neutral.webp',
});

// 每套手绘大地图对应的真实画面地貌锚点（确保世界书城池落城池、港口落海湾、山峰落雪山、宗门落仙峰）
const STYLE_ANCHORS = Object.freeze({
  neutral: {
    town: [{ x: 0.22, y: 0.44 }, { x: 0.75, y: 0.40 }, { x: 0.43, y: 0.65 }],
    home: [{ x: 0.24, y: 0.31 }, { x: 0.76, y: 0.55 }, { x: 0.85, y: 0.69 }],
    shop: [{ x: 0.68, y: 0.59 }, { x: 0.46, y: 0.39 }, { x: 0.79, y: 0.41 }],
    sect: [{ x: 0.86, y: 0.27 }, { x: 0.25, y: 0.30 }, { x: 0.63, y: 0.84 }],
    mountain: [{ x: 0.28, y: 0.10 }, { x: 0.57, y: 0.17 }, { x: 0.80, y: 0.11 }],
    forest: [{ x: 0.16, y: 0.73 }, { x: 0.45, y: 0.79 }, { x: 0.92, y: 0.48 }],
    water: [{ x: 0.64, y: 0.51 }, { x: 0.35, y: 0.35 }, { x: 0.72, y: 0.80 }],
  },
  wuxia: {
    town: [{ x: 0.59, y: 0.42 }, { x: 0.37, y: 0.69 }, { x: 0.86, y: 0.79 }],
    home: [{ x: 0.22, y: 0.87 }, { x: 0.66, y: 0.70 }, { x: 0.90, y: 0.61 }],
    shop: [{ x: 0.81, y: 0.81 }, { x: 0.37, y: 0.70 }, { x: 0.58, y: 0.43 }],
    sect: [{ x: 0.51, y: 0.14 }, { x: 0.27, y: 0.26 }, { x: 0.65, y: 0.37 }],
    mountain: [{ x: 0.44, y: 0.25 }, { x: 0.14, y: 0.21 }, { x: 0.81, y: 0.16 }],
    forest: [{ x: 0.14, y: 0.65 }, { x: 0.33, y: 0.59 }, { x: 0.47, y: 0.65 }],
    water: [{ x: 0.52, y: 0.79 }, { x: 0.66, y: 0.84 }, { x: 0.72, y: 0.55 }],
  },
  waste: {
    town: [{ x: 0.51, y: 0.49 }, { x: 0.40, y: 0.39 }, { x: 0.62, y: 0.47 }],
    home: [{ x: 0.42, y: 0.64 }, { x: 0.58, y: 0.60 }, { x: 0.47, y: 0.36 }],
    shop: [{ x: 0.54, y: 0.42 }, { x: 0.44, y: 0.57 }, { x: 0.63, y: 0.54 }],
    sect: [{ x: 0.84, y: 0.17 }, { x: 0.91, y: 0.51 }, { x: 0.74, y: 0.52 }],
    mountain: [{ x: 0.15, y: 0.20 }, { x: 0.29, y: 0.12 }, { x: 0.68, y: 0.14 }],
    forest: [{ x: 0.44, y: 0.44 }, { x: 0.39, y: 0.59 }, { x: 0.54, y: 0.62 }],
    water: [{ x: 0.47, y: 0.52 }, { x: 0.50, y: 0.56 }, { x: 0.44, y: 0.50 }],
  },
  scifi: {
    town: [{ x: 0.50, y: 0.49 }, { x: 0.25, y: 0.27 }, { x: 0.85, y: 0.68 }],
    home: [{ x: 0.38, y: 0.32 }, { x: 0.56, y: 0.68 }, { x: 0.73, y: 0.41 }],
    shop: [{ x: 0.61, y: 0.34 }, { x: 0.31, y: 0.69 }, { x: 0.21, y: 0.43 }],
    sect: [{ x: 0.76, y: 0.16 }, { x: 0.14, y: 0.84 }, { x: 0.52, y: 0.83 }],
    mountain: [{ x: 0.25, y: 0.54 }, { x: 0.45, y: 0.31 }, { x: 0.69, y: 0.77 }],
    forest: [{ x: 0.64, y: 0.63 }, { x: 0.47, y: 0.57 }, { x: 0.24, y: 0.80 }],
    water: [{ x: 0.14, y: 0.50 }, { x: 0.63, y: 0.21 }, { x: 0.90, y: 0.50 }],
  },
  modern: {
    sect: [{ x: 0.16, y: 0.42 }, { x: 0.14, y: 0.14 }, { x: 0.25, y: 0.36 }],
    town: [{ x: 0.61, y: 0.44 }, { x: 0.78, y: 0.56 }, { x: 0.58, y: 0.28 }],
    shop: [{ x: 0.76, y: 0.62 }, { x: 0.64, y: 0.48 }, { x: 0.85, y: 0.68 }],
    home: [{ x: 0.32, y: 0.24 }, { x: 0.15, y: 0.76 }, { x: 0.84, y: 0.36 }],
    forest: [{ x: 0.46, y: 0.65 }, { x: 0.28, y: 0.16 }, { x: 0.90, y: 0.22 }],
    water: [{ x: 0.72, y: 0.86 }, { x: 0.22, y: 0.84 }, { x: 0.46, y: 0.36 }],
    mountain: [{ x: 0.15, y: 0.12 }, { x: 0.86, y: 0.14 }, { x: 0.34, y: 0.12 }],
  },
  xianxia: {
    sect: [{ x: 0.65, y: 0.30 }, { x: 0.52, y: 0.21 }, { x: 0.34, y: 0.36 }, { x: 0.67, y: 0.52 }],
    mountain: [{ x: 0.33, y: 0.22 }, { x: 0.59, y: 0.14 }, { x: 0.78, y: 0.22 }, { x: 0.18, y: 0.42 }],
    town: [{ x: 0.29, y: 0.55 }, { x: 0.89, y: 0.76 }, { x: 0.55, y: 0.42 }],
    home: [{ x: 0.42, y: 0.52 }, { x: 0.76, y: 0.68 }, { x: 0.12, y: 0.64 }],
    shop: [{ x: 0.34, y: 0.64 }, { x: 0.62, y: 0.64 }, { x: 0.82, y: 0.62 }],
    forest: [{ x: 0.21, y: 0.76 }, { x: 0.52, y: 0.74 }, { x: 0.48, y: 0.60 }],
    water: [{ x: 0.36, y: 0.84 }, { x: 0.12, y: 0.28 }, { x: 0.90, y: 0.44 }],
  },
  ancient: {
    town: [{ x: 0.50, y: 0.47 }, { x: 0.24, y: 0.54 }, { x: 0.33, y: 0.78 }],
    home: [{ x: 0.46, y: 0.44 }, { x: 0.56, y: 0.52 }, { x: 0.28, y: 0.74 }],
    shop: [{ x: 0.36, y: 0.74 }, { x: 0.42, y: 0.56 }, { x: 0.72, y: 0.66 }],
    sect: [{ x: 0.60, y: 0.24 }, { x: 0.15, y: 0.24 }, { x: 0.08, y: 0.74 }],
    mountain: [{ x: 0.58, y: 0.15 }, { x: 0.24, y: 0.18 }, { x: 0.82, y: 0.26 }],
    forest: [{ x: 0.18, y: 0.84 }, { x: 0.48, y: 0.84 }, { x: 0.74, y: 0.36 }],
    water: [{ x: 0.86, y: 0.68 }, { x: 0.75, y: 0.80 }, { x: 0.84, y: 0.42 }],
  },
  fantasy: {
    town: [{ x: 0.53, y: 0.48 }, { x: 0.21, y: 0.54 }, { x: 0.66, y: 0.74 }, { x: 0.81, y: 0.46 }],
    sect: [{ x: 0.53, y: 0.43 }, { x: 0.36, y: 0.58 }, { x: 0.28, y: 0.34 }],
    mountain: [{ x: 0.38, y: 0.16 }, { x: 0.61, y: 0.20 }, { x: 0.73, y: 0.28 }, { x: 0.25, y: 0.24 }],
    forest: [{ x: 0.24, y: 0.66 }, { x: 0.48, y: 0.66 }, { x: 0.72, y: 0.58 }],
    shop: [{ x: 0.62, y: 0.72 }, { x: 0.24, y: 0.56 }, { x: 0.56, y: 0.54 }],
    home: [{ x: 0.46, y: 0.42 }, { x: 0.34, y: 0.74 }, { x: 0.78, y: 0.48 }],
    water: [{ x: 0.68, y: 0.82 }, { x: 0.16, y: 0.58 }, { x: 0.84, y: 0.52 }, { x: 0.32, y: 0.22 }],
  },
});

const PIN_KINDS = Object.freeze([
  { id: 'town', label: '城镇/街区', color: '#38bdf8' },
  { id: 'home', label: '居所/据点', color: '#f59e0b' },
  { id: 'shop', label: '商铺/酒楼', color: '#22c55e' },
  { id: 'sect', label: '宗门/学院', color: '#a855f7' },
  { id: 'wild', label: '秘境/险地', color: '#f43f5e' },
  { id: 'water', label: '水域/港口', color: '#06b6d4' },
]);

const STYLE_ACCENT = Object.freeze({
  modern: '#38bdf8',
  xianxia: '#5eead4',
  ancient: '#e2b86b',
  wuxia: '#eab308',
  fantasy: '#c084fc',
  scifi: '#38e8ff',
  waste: '#f59e0b',
  neutral: '#8ee2c8',
});

const PLACE_SUFFIX_RE = /(?:王都|圣城|皇城|京城|古城|新城|县城|学园|学院|大学|学校|宿舍|教学楼|天台|活动室|社团|公会|总部|基地|站点|避难所|地下城|酒馆|咖啡厅|茶楼|夜市|商场|医院|车站|机场|港口|码头|神社|神殿|宗门|仙宗|书院|山庄|镖局|客栈|旅馆|森林|密林|雪原|沙漠|荒原|峡谷|海湾|群岛|仙岛|城|镇|村|府|宫|阁|楼|殿|山|峰|岭|谷|林|岛|港|湖|海|河|街|路|巷|院|区|市|馆|堂|寺|观|宗|派|洞|堡|塔|桥|广场|公园|营地)$/;
const PLACE_NOISE_RE = /^(?:世界观|世界设定|背景设定|防盗|版权|说明|指南|协议|目录|总览|简介|角色|人物|系统|状态栏|规则|提示词|正文|开场|选项|知识盲区|核心|原则|日常|整个|所有|任意|平时|考进|一年前|两年前|三年前|周末回|回到|毕业于|绫小路)/;
const PLACE_SENTENCE_RE = /(?:的|了|着|过|是|在|由|从|到|把|被|向|对|让|帮|给|将|就|像|有|无|不|没|很|最|和|与|及|一[个次朵座条年]|以前|这片|那片|看这|生成|进入|探索|前往|来到|离开|位于|建立|巡视|事务|盲区|荒芜|以宗|依山|四大|任意|平时|整个|她|他|我|你|它)/;

function resolveMapAssetUrl(styleId) {
  const rel = MAP_ASSET_FILES[styleId] || MAP_ASSET_FILES.neutral;
  return resolvePluginAssetUrl(rel);
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked' || k === 'selected') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

export function hashSeed(str) {
  let h = 2166136261;
  const s = String(str || 'jinhe');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inferPlaceBiome(name, text = '') {
  const s = `${name} ${text}`;
  if (/(?:海|港|岛|码头|湖|江|河|湾|渡口)/.test(s)) return { biome: 'water', kind: 'water' };
  if (/(?:山|峰|岭|峡谷|悬崖|雪原|洞|秘境|地下城|荒原|废墟|冰风)/.test(s)) return { biome: 'mountain', kind: 'wild' };
  if (/(?:林|森|公园|竹|花园|灵谷)/.test(s)) return { biome: 'forest', kind: 'wild' };
  if (/(?:宗|派|学院|学园|大学|学校|书院|公会|神殿|神社|寺|观|塔|堂|宫)/.test(s)) return { biome: 'sect', kind: 'sect' };
  if (/(?:酒楼|酒馆|旅馆|茶楼|商铺|商场|夜市|咖啡|市场|集市|坊|客栈)/.test(s)) return { biome: 'shop', kind: 'shop' };
  if (/(?:府|宅|家|居|宿舍|卧室|洞府|营地|避难所|基地)/.test(s)) return { biome: 'home', kind: 'home' };
  return { biome: 'town', kind: 'town' };
}

function inferDirectionBias(name, text = '') {
  const s = `${name} ${String(text || '').slice(0, 120)}`;
  let bx = 0;
  let by = 0;
  let centered = false;
  if (/(?:正中|中央|城心|城中心|中心区|核心区|王都|主城)/.test(s)) centered = true;
  if (/(?:极东|东海|城东|东郊|东区|东方|东侧|东边|东面)/.test(s)) bx += 0.26;
  if (/(?:极西|西域|城西|西郊|西区|西方|西侧|西边|西面)/.test(s)) bx -= 0.26;
  if (/(?:极北|北境|城北|北郊|北区|北方|北侧|北边|北面|山顶)/.test(s)) by -= 0.24;
  if (/(?:极南|南疆|城南|南郊|南区|南方|南侧|南边|南面|出海口)/.test(s)) by += 0.24;
  return { bx, by, centered };
}

export function computeDeterministicPinPos(name, seedStr, occupied = [], dirBias = null, styleId = '', biome = '') {
  const rng = mulberry32(hashSeed(`${seedStr}::${name}`));
  let x = null;
  let y = null;

  // 优先匹配当前手绘大地图上真正对应的地貌锚点（如城郭落城郭、港口落港口、山峰落山峰）
  const anchors = STYLE_ANCHORS[styleId]?.[biome];
  if (Array.isArray(anchors) && anchors.length > 0 && !(dirBias && (dirBias.bx || dirBias.by))) {
    const startIdx = hashSeed(`${seedStr}::${name}`) % anchors.length;
    for (let k = 0; k < anchors.length; k += 1) {
      const cand = anchors[(startIdx + k) % anchors.length];
      const tooClose = occupied.some((o) => Math.hypot(o.x - cand.x, o.y - cand.y) < 0.11);
      if (!tooClose) {
        x = cand.x;
        y = cand.y;
        break;
      }
    }
  }

  if (x === null || y === null) {
    x = dirBias?.centered ? 0.5 + (rng() - 0.5) * 0.14 : 0.14 + rng() * 0.72;
    y = dirBias?.centered ? 0.5 + (rng() - 0.5) * 0.14 : 0.18 + rng() * 0.66;
    if (dirBias && !dirBias.centered) {
      if (dirBias.bx !== 0) x = Math.min(0.86, Math.max(0.14, 0.5 + dirBias.bx + (rng() - 0.5) * 0.18));
      if (dirBias.by !== 0) y = Math.min(0.82, Math.max(0.16, 0.5 + dirBias.by + (rng() - 0.5) * 0.16));
    }
  }

  for (let step = 0; step < 22; step += 1) {
    let pushed = false;
    for (const o of occupied) {
      const dx = x - o.x;
      const dy = y - o.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.125) {
        const ang = dist > 0.001 ? Math.atan2(dy, dx) : rng() * Math.PI * 2;
        x = Math.min(0.88, Math.max(0.12, x + Math.cos(ang) * 0.075));
        y = Math.min(0.84, Math.max(0.15, y + Math.sin(ang) * 0.075));
        pushed = true;
      }
    }
    if (!pushed) break;
  }
  return { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
}

export function extractWorldbookMapSpec(cardData) {
  const places = [];
  const byName = new Map();
  const pushPlace = (rawName, content = '', source = 'worldbook') => {
    const clean = String(rawName || '')
      .trim()
      .replace(/^[【\[（(《]+|[】\]）)》]+$/g, '')
      .replace(/^(?:地点|场所|区域|势力|地图)\s*[:：\-—]\s*/, '')
      .trim();
    if (clean.length < 2 || clean.length > 8) return;
    if (PLACE_NOISE_RE.test(clean) || PLACE_SENTENCE_RE.test(clean) || /[，。！？；：,.!?;:/\\]/.test(clean)) return;
    if (!PLACE_SUFFIX_RE.test(clean)) return;
    if (byName.has(clean)) {
      const ex = byName.get(clean);
      if (!ex.note && content) ex.note = String(content).replace(/\s+/g, ' ').trim().slice(0, 76);
      return;
    }
    const { biome, kind } = inferPlaceBiome(clean, content);
    const dir = inferDirectionBias(clean, content);
    const note = String(content || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[#*`>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 76);
    const item = { name: clean, biome, kind, dir, note, rawText: String(content || '').slice(0, 800), source };
    byName.set(clean, item);
    places.push(item);
  };

  const entries = Array.isArray(cardData?.character_book?.entries) ? cardData.character_book.entries : [];
  for (const ent of entries.slice(0, 90)) {
    if (!visibleCardEntry(ent)) continue;
    const content = String(ent.content || '');
    pushPlace(ent.comment || ent.name, content, 'worldbook');
    const keys = Array.isArray(ent.keys) ? ent.keys : (Array.isArray(ent.key) ? ent.key : []);
    for (const k of keys.slice(0, 5)) pushPlace(k, content, 'worldbook');
    const inlineRe = /(?:^|\n)\s*(?:[-*•·]|\d+[.、])?\s*(?:地点|位置|区域|地标)?[:：]?\s*([一-龥A-Za-z0-9]{2,8}(?:城|镇|村|府|宫|阁|楼|殿|山|峰|谷|林|岛|港|湖|海|街|路|院|学园|学院|公会|基地|站|区|馆|堂|宗|洞|堡|塔|广场|公园|营地|酒馆|旅馆|茶楼|神社|神殿))/g;
    let m;
    while ((m = inlineRe.exec(content)) !== null && places.length < 16) {
      pushPlace(m[1], content.slice(Math.max(0, m.index - 20), m.index + 120), 'worldbook');
    }
    if (places.length >= 16) break;
  }

  if (places.length < 6) {
    const extraTxt = `${String(cardData?.scenario || '')}\n${String(cardData?.description || '')}`.slice(0, 3000);
    const re2 = /([一-龥]{2,6}(?:王都|圣城|城|镇|村|府|宫|阁|殿|山|峰|谷|林|岛|港|学园|学院|公会|基地|避难所|宗|派|酒馆|旅馆|广场|神殿|神社))/g;
    let m2;
    while ((m2 = re2.exec(extraTxt)) !== null && places.length < 12) {
      pushPlace(m2[1], extraTxt.slice(Math.max(0, m2.index - 20), m2.index + 100), 'card_lore');
    }
  }

  const edges = [];
  const edgeSeen = new Set();
  for (const a of places) {
    for (const b of places) {
      if (a.name === b.name) continue;
      if (a.rawText && a.rawText.includes(b.name)) {
        const key = [a.name, b.name].sort().join('::');
        if (!edgeSeen.has(key)) {
          edgeSeen.add(key);
          edges.push([a.name, b.name]);
        }
      }
    }
  }

  return { places, edges };
}

export function extractWorldbookCandidatePlaces(cardData) {
  return extractWorldbookMapSpec(cardData).places.map((p) => p.name);
}

function buildAiMapPrompt({ cardName, genre, pins }) {
  const genreHints = {
    neutral: 'woodcut travel atlas, turquoise river, pine groves, small settlements and indigo ridges, no specific era',
    modern: 'hand-painted Japanese anime/Ghibli slight-isometric bird-eye city map, river bridges, campus, shopping streets, sunset lighting',
    xianxia: 'traditional Chinese blue-green mineral painting (qinglv shanshui) xianxia world map, floating celestial peaks, clouds, Taoist sect pavilions, waterfalls',
    ancient: 'Song-dynasty gongbi blue-green ink and warm antique silk scroll ancient regional map, walled capital city, water towns, rivers, mountains',
    wuxia: 'cinematic Chinese ink-wash antique scroll wuxia world map, misty mountain peaks, courier roads, rivers, ancient passes and taverns',
    fantasy: 'luxury hand-painted vintage parchment high-fantasy RPG world map, sculpted coastlines, snow mountains, castle, forests, compass rose',
    scifi: 'cinematic interstellar galactic sector star chart, luminous deep-space nebulae, ringed planets, hyperspace lanes, orbital stations',
    waste: 'painterly post-apocalyptic wasteland top-down tactical region map, canyons, ruined highways, fortified oasis settlement',
  };
  const base = genreHints[genre] || genreHints.neutral;
  const landHints = pins
    .slice(0, 6)
    .map((p) => (p.biome === 'water' ? 'coastal bay harbor' : p.biome === 'mountain' ? 'high mountain peaks' : p.biome === 'sect' ? 'grand temple academy' : p.biome === 'forest' ? 'lush forest' : 'walled town district'))
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join(', ');
  return `16:9 widescreen luxury RPG illustrated world map for "${cardName}", ${base}${landHints ? `, featuring ${landHints}` : ''}. Strictly NO text, NO letters, NO Chinese characters, NO labels, NO numbers, NO UI frames, NO watermark.`;
}

/**
 * 渲染第三方卡高清原创手绘大地图（带 SVG 路线 + 矢量发光图钉 + 点图生成地点 + AI 现画专属图）
 */
export function renderUniversalMapView(container, { api, getSession, toast = () => {}, onAfterTravel } = {}) {
  const sess = typeof getSession === 'function' ? getSession() : {};
  const uctx = buildUniversalPhoneContext({ session: sess });
  if (!uctx.enabled.includes('places')) return;
  const { local, saveChat, fields } = uctx;

  const mapState = (local.mapState && typeof local.mapState === 'object')
    ? local.mapState
    : (local.mapState = { style: 'auto', aiMapUrl: '', pins: [] });
  if (!Array.isArray(mapState.pins)) mapState.pins = [];

  let placeMode = false;
  let pendingPoint = null;
  let selectedPinId = '';
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let movedDist = 0;
  let aiBusy = false;
  let styleVersion = 0;

  const currentPlace = String(fields.selected.place?.[0]?.value || '').trim();
  const wbSpec = extractWorldbookMapSpec(uctx.cardData);

  const getEffectiveStyle = () => {
    const s = mapState.style || 'auto';
    if (s !== 'auto' && Object.hasOwn(MAP_ASSET_FILES, s)) return s;
    return Object.hasOwn(MAP_ASSET_FILES, uctx.genre) ? uctx.genre : 'neutral';
  };

  const buildAllPins = () => {
    const styleId = getEffectiveStyle();
    const seedStr = `${uctx.cardName}::${styleId}`;
    const pins = [];
    const seenName = new Set();
    const occupied = [];

    for (const p of mapState.pins) {
      if (!p || !p.name) continue;
      seenName.add(p.name);
      occupied.push({ x: p.x, y: p.y });
      const { biome } = inferPlaceBiome(p.name, p.note || '');
      pins.push({ ...p, biome, isCurrent: Boolean(currentPlace && p.name === currentPlace), source: 'user' });
    }

    const storyNames = [
      ...(currentPlace ? [currentPlace] : []),
      ...(Array.isArray(local.places) ? local.places : []),
    ];
    for (const nm of storyNames) {
      const s = String(nm || '').trim();
      if (!s || seenName.has(s)) continue;
      seenName.add(s);
      const wbMatch = wbSpec.places.find((w) => w.name === s);
      const { biome, kind } = wbMatch || inferPlaceBiome(s, '');
      const dir = wbMatch?.dir || inferDirectionBias(s, '');
      const pos = computeDeterministicPinPos(s, seedStr, occupied, dir, styleId, biome);
      occupied.push(pos);
      pins.push({
        id: `auto_${hashSeed(s)}`,
        name: s,
        x: pos.x,
        y: pos.y,
        biome,
        kind,
        note: wbMatch?.note || (s === currentPlace ? '当前剧情所在位置' : '本档已探索足迹'),
        isCurrent: s === currentPlace,
        source: 'story',
      });
    }

    const maxPins = typeof window !== 'undefined' && window.innerWidth <= 520 ? 8 : 12;
    // 优先合并已应用的 AI/作者适配规则精选地标（prefs.aiPlaces）
    if (Array.isArray(uctx.prefs?.aiPlaces) && uctx.prefs.aiPlaces.length > 0) {
      for (const ap of uctx.prefs.aiPlaces) {
        const nm = String(ap?.name || '').trim();
        if (!nm || seenName.has(nm) || pins.length >= maxPins) continue;
        seenName.add(nm);
        const { biome, kind } = inferPlaceBiome(nm, ap.desc || '');
        const validKind = PIN_KINDS.some((k) => k.id === ap.kind) ? ap.kind : kind;
        const pos = computeDeterministicPinPos(nm, seedStr, occupied, inferDirectionBias(nm, ap.desc || ''), styleId, biome);
        occupied.push(pos);
        pins.push({
          id: `ai_${hashSeed(nm).toString(36)}`,
          name: nm,
          kind: validKind,
          biome,
          x: pos.x,
          y: pos.y,
          note: String(ap.desc || '').slice(0, 80),
          source: 'ai_rule',
          isCurrent: Boolean(currentPlace && (currentPlace.includes(nm) || nm.includes(currentPlace))),
        });
      }
    }

  for (const wp of wbSpec.places) {
      if (seenName.has(wp.name) || pins.length >= maxPins) continue;
      seenName.add(wp.name);
      const pos = computeDeterministicPinPos(wp.name, seedStr, occupied, wp.dir, styleId, wp.biome);
      occupied.push(pos);
      pins.push({
        id: `wb_${hashSeed(wp.name)}`,
        name: wp.name,
        x: pos.x,
        y: pos.y,
        biome: wp.biome,
        kind: wp.kind,
        note: wp.note || '从当前角色卡世界书自动提取',
        isCurrent: false,
        source: 'worldbook',
      });
    }
    return pins;
  };

  const root = el('section', { className: 'jh-u8-map-shell', style: 'display:flex;flex-direction:column;gap:10px;' });
  const statsBar = el('div', { className: 'jh-muted', style: 'font-size:11px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;' });

  // 16:9 完整自适应手绘地图视口（原生高清 <img> + 矢量 SVG 路线 + 锐利 DOM 图钉）
  const viewport = el('div', {
    className: 'jh-u8-map-viewport',
    style: 'position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:14px;border:1px solid rgba(255,255,255,0.18);background:#0b1220;cursor:grab;touch-action:none;user-select:none;',
  });
  const stageLayer = el('div', {
    className: 'jh-u8-map-stage',
    style: 'position:absolute;inset:0;transform-origin:center center;will-change:transform;',
  });
  const bgImg = el('img', {
    className: 'jh-u8-map-img',
    alt: '原创手绘大地图',
    draggable: 'false',
    style: 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;',
  });
  const procCanvas = el('canvas', {
    className: 'jh-u8-map-canvas',
    width: '1344',
    height: '756',
    hidden: true,
    style: 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;pointer-events:none;',
  });
  let r2FallbackProcMode = '';
  let lastProcCacheKey = '';
  let procRenderSeq = 0;

  const isProceduralActive = () =>
    Boolean(!mapState.aiMapUrl && (String(mapState.style || '').startsWith('proc:') || r2FallbackProcMode));
  const getActiveProcMode = () =>
    String(mapState.style || '').startsWith('proc:') ? mapState.style : r2FallbackProcMode;

  const renderProceduralBackdrop = (procMode, pins) => {
    const pinSig = pins.map((p) => `${p.name}:${Math.round(p.x * 100)},${Math.round(p.y * 100)}`).join('|');
    const cacheKey = `${procMode}::${uctx.cardName}::${pinSig}`;
    bgImg.hidden = true;
    bgImg.style.display = 'none';
    procCanvas.hidden = false;
    procCanvas.style.display = 'block';
    if (cacheKey === lastProcCacheKey) return;
    const seq = ++procRenderSeq;
    void import('../core/universal_procedural_map.js')
      .then((mod) => {
        if (seq !== procRenderSeq || !procCanvas.isConnected) return;
        const r = mod.renderProceduralMapToCanvas(procCanvas, {
          mode: procMode,
          seedStr: uctx.cardName || 'jinhe',
          places: pins,
          width: 1344,
          height: 756,
        });
        if (r?.ok) lastProcCacheKey = cacheKey;
      })
      .catch(() => {});
  };

  bgImg.addEventListener('error', () => {
    if (isProceduralActive()) return;
    const builtIn = resolveMapAssetUrl(getEffectiveStyle());
    const fallback = resolveMapAssetUrl('neutral');
    const failed = bgImg.getAttribute('src');
    if (failed === fallback || failed === builtIn && builtIn === fallback) {
      r2FallbackProcMode = resolveProceduralFallbackMode(uctx.genre);
      renderMapOverlay();
      toast('图床暂不可达，已自动切换本地 0 耗制图兜底', 'info');
      return;
    }
    bgImg.setAttribute('src', failed === builtIn ? fallback : builtIn);
    toast('原图无法加载，已改用内置底图', 'warning');
  });
  bgImg.addEventListener('load', () => {
    if (isProceduralActive()) return;
    bgImg.hidden = false;
    bgImg.style.display = 'block';
    procCanvas.hidden = true;
    procCanvas.style.display = 'none';
  });
  const pathSvg = svgEl('svg', {
    viewBox: '0 0 1000 562.5',
    preserveAspectRatio: 'none',
    style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;',
  });
  const pinsLayer = el('div', {
    className: 'jh-u8-map-pins',
    style: 'position:absolute;inset:0;pointer-events:none;',
  });
  stageLayer.append(bgImg, procCanvas, pathSvg, pinsLayer);
  viewport.appendChild(stageLayer);

  const detailBox = el('div', { className: 'jh-card', style: 'padding:10px 12px;display:flex;flex-direction:column;gap:6px;' });
  const creatorBox = el('div', { className: 'jh-card', hidden: true, style: 'padding:10px 12px;display:flex;flex-direction:column;gap:8px;' });

  const applyTransform = () => {
    stageLayer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  };

  const renderMapOverlay = () => {
    const styleId = getEffectiveStyle();
    const useProc = isProceduralActive();
    const procMode = useProc ? getActiveProcMode() : '';
    const isLightProc = useProc && LIGHT_PROCEDURAL_MODES.has(procMode);
    const accent = isLightProc ? '#334155' : STYLE_ACCENT[styleId] || '#8ee2c8';
    const pins = buildAllPins();

    if (useProc) {
      renderProceduralBackdrop(procMode, pins);
    } else {
      procCanvas.hidden = true;
      procCanvas.style.display = 'none';
      const bgSrc = mapState.aiMapUrl || resolveMapAssetUrl(styleId);
      if (bgImg.getAttribute('src') !== bgSrc) bgImg.setAttribute('src', bgSrc);
      bgImg.hidden = false;
      bgImg.style.display = 'block';
    }

    const wbCnt = pins.filter((p) => p.source === 'worldbook').length;
    const aiCnt = pins.filter((p) => p.source === 'ai_rule').length;
    const usrCnt = pins.filter((p) => p.source === 'user').length;
    const procLabel = UNIVERSAL_PROCEDURAL_MAP_STYLES.find((s) => s.id === procMode)?.label || '本地实时制图';
    const bgTag = mapState.aiMapUrl
      ? 'AI 现画本卡专属底图'
      : useProc
        ? (r2FallbackProcMode ? `${procLabel}（图床自动兜底）` : `${procLabel}（0耗离线）`)
        : `内置原创手绘底图（${UNIVERSAL_MAP_STYLES.find((s) => s.id === styleId)?.label || styleId}）`;
    const statParts = [bgTag];
    if (aiCnt > 0) statParts.push(`适配地标 ${aiCnt} 处`);
    if (wbCnt > 0 || aiCnt === 0) statParts.push(`世界书地点 ${wbCnt} 处`);
    statParts.push(`玩家自建 ${usrCnt} 处`, `总地标 ${pins.length} 处`);
    statsBar.textContent = statParts.join(' · ');

    // 1. 矢量 SVG 路线（优先用世界书相互提及的连通边，否则用最近邻连接主干道）
    pathSvg.textContent = '';
    const pinMap = new Map(pins.map((p) => [p.name, p]));
    const drawCurve = (a, b, dashed) => {
      const ax = a.x * 1000;
      const ay = a.y * 562.5;
      const bx = b.x * 1000;
      const by = b.y * 562.5;
      const mx = (ax + bx) / 2 + (by - ay) * 0.1;
      const my = (ay + by) / 2 - (bx - ax) * 0.1;
      pathSvg.appendChild(
        svgEl('path', {
          d: `M ${ax} ${ay} Q ${mx} ${my} ${bx} ${by}`,
          fill: 'none',
          stroke: accent,
          'stroke-opacity': dashed ? '0.68' : '0.86',
          'stroke-width': dashed ? '2.4' : '3.2',
          'stroke-dasharray': dashed ? '8 6' : '',
          'stroke-linecap': 'round',
        }),
      );
    };
    let roadCnt = 0;
    for (const [na, nb] of wbSpec.edges) {
      const a = pinMap.get(na);
      const b = pinMap.get(nb);
      if (a && b) {
        drawCurve(a, b, false);
        roadCnt += 1;
      }
    }
    if (roadCnt === 0 && pins.length >= 2) {
      const conn = [pins[0]];
      const rem = pins.slice(1);
      while (rem.length > 0) {
        let bi = 0;
        let bf = conn[0];
        let bd = Infinity;
        for (let i = 0; i < rem.length; i += 1) {
          for (const c of conn) {
            const d = Math.hypot(rem[i].x - c.x, rem[i].y - c.y);
            if (d < bd) { bd = d; bi = i; bf = c; }
          }
        }
        const nxt = rem.splice(bi, 1)[0];
        drawCurve(bf, nxt, true);
        conn.push(nxt);
      }
    }

    // 2. 锐利 DOM 发光图钉 + 自适应浅/深底图高对比地标牌
    pinsLayer.textContent = '';
    for (const p of pins) {
      const kindObj = PIN_KINDS.find((k) => k.id === p.kind) || PIN_KINDS[0];
      const isSel = p.id === selectedPinId;
      const dotColor = p.isCurrent ? (isLightProc ? '#ef4444' : '#facc15') : kindObj.color;
      const pillStyle = isLightProc
        ? `padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;color:${p.isCurrent ? '#7c2d12' : '#0f172a'};background:${p.isCurrent ? '#fef08a' : 'rgba(255,255,255,0.92)'};border:1.5px solid ${p.isCurrent ? '#ea580c' : isSel ? '#0284c7' : 'rgba(15,23,42,0.28)'};box-shadow:0 2px 8px rgba(15,23,42,0.22);backdrop-filter:blur(4px);`
        : `padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;color:${p.isCurrent ? '#fef08a' : '#f8fafc'};background:rgba(10,14,24,0.82);border:1px solid ${p.isCurrent ? '#facc15' : isSel ? accent : 'rgba(255,255,255,0.28)'};box-shadow:0 3px 10px rgba(0,0,0,0.48);backdrop-filter:blur(4px);`;
      const pinBtn = el(
        'button',
        {
          type: 'button',
          className: `jh-u8-map-pin${p.isCurrent ? ' is-current' : ''}${isSel ? ' is-selected' : ''}`,
          dataset: { pinId: p.id },
          style: `position:absolute;left:${p.x * 100}%;top:${p.y * 100}%;transform:translate(-50%,-50%);pointer-events:auto;background:none;border:0;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;z-index:${p.isCurrent || isSel ? 5 : 2};`,
          onClick: (ev) => {
            ev.stopPropagation();
            if (placeMode) return;
            selectedPinId = p.id;
            renderMapOverlay();
            renderDetail();
          },
        },
        [
          el('span', { text: p.name, style: pillStyle }),
          el('span', {
            style: `width:${p.isCurrent || isSel ? 15 : 12}px;height:${p.isCurrent || isSel ? 15 : 12}px;border-radius:999px;background:${dotColor};border:2px solid ${isLightProc ? '#ffffff' : '#090d16'};box-shadow:0 0 0 ${p.isCurrent || isSel ? '4px' : '2px'} ${p.isCurrent ? 'rgba(250,204,21,0.38)' : 'rgba(15,23,42,0.22)'},0 2px 6px rgba(0,0,0,0.45);`,
          }),
        ],
      );
      pinsLayer.appendChild(pinBtn);
    }

    if (pendingPoint) {
      pinsLayer.appendChild(
        el('div', {
          style: `position:absolute;left:${pendingPoint.x * 100}%;top:${pendingPoint.y * 100}%;transform:translate(-50%,-50%);width:18px;height:18px;border-radius:999px;border:2px solid #fb7185;background:rgba(251,113,133,0.28);box-shadow:0 0 12px #fb7185;pointer-events:none;z-index:6;`,
        }),
      );
    }

    applyTransform();
  };

  const renderDetail = () => {
    detailBox.textContent = '';
    const pins = buildAllPins();
    const active = pins.find((p) => p.id === selectedPinId) || pins.find((p) => p.isCurrent) || pins[0] || null;
    if (!active) {
      detailBox.appendChild(
        el('div', {
          className: 'jh-muted',
          text: '当前世界书未检测到明确地名。开启上方「＋ 点图生成地点」，直接在手绘地图任意位置点击即可创建属于本卡的专属地标。',
        }),
      );
      return;
    }
    selectedPinId = active.id;
    const srcText = active.source === 'user'
      ? '玩家自建地标'
      : active.source === 'ai_rule'
        ? '适配规则精选地标'
        : active.source === 'worldbook'
          ? '世界书自动识别'
          : '剧情自动定位';
    const parts = [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;' }, [
        el('strong', { text: `${active.name}${active.isCurrent ? '（当前所在）' : ''}` }),
        el('span', { className: 'jh-badge', text: srcText }),
      ]),
    ];
    if (active.note) parts.push(el('div', { className: 'jh-muted', text: active.note, style: 'font-size:12px;' }));
    parts.push(
      el('div', { className: 'jh-row-actions', style: 'display:flex;flex-wrap:wrap;gap:6px;' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: `前往「${active.name}」`,
          onClick: async () => {
            if (!await uctx.check()) return;
            fillActiveComposer(`（我动身前往「${active.name}」，看看那里的最新动静。）`, {
              append: false,
              focus: true,
              onToast: toast,
              toastMsg: `已将前往「${active.name}」填入输入框`,
            });
            if (!Array.isArray(local.places)) local.places = [];
            if (!local.places.includes(active.name)) {
              local.places.push(active.name);
              if (!await saveChat(local)) return;
            }
            if (typeof onAfterTravel === 'function') onAfterTravel(active);
          },
        }),
        active.source !== 'user'
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '固定为本档地标',
              onClick: async () => {
                mapState.pins.push({
                  id: `u_${Date.now()}`,
                  name: active.name,
                  x: active.x,
                  y: active.y,
                  kind: active.kind || 'town',
                  note: active.note || '',
                });
                if (!await saveChat(local)) return;
                renderMapOverlay();
                renderDetail();
                toast(`已将「${active.name}」固定到本档大地图`, 'info');
              },
            })
          : el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '删除自建点',
              onClick: async () => {
                mapState.pins = mapState.pins.filter((p) => p.id !== active.id);
                selectedPinId = '';
                if (!await saveChat(local)) return;
                renderMapOverlay();
                renderDetail();
              },
            }),
      ]),
    );
    detailBox.append(...parts);
  };

  const openCreator = (pt) => {
    pendingPoint = pt;
    creatorBox.hidden = false;
    creatorBox.textContent = '';
    const nameInp = el('input', {
      type: 'text',
      className: 'jh-phone-input',
      placeholder: '输入地点名称（例如：清风茶楼 / 灵药峰 / 钟楼秘境）',
    });
    const kindSel = el(
      'select',
      { className: 'jh-phone-input' },
      PIN_KINDS.map((k) => el('option', { value: k.id, text: k.label })),
    );
    const noteInp = el('input', {
      type: 'text',
      className: 'jh-phone-input',
      placeholder: '一句话地点备注（可选）',
    });
    creatorBox.append(
      el('div', { className: 'jh-card-title', text: `在地图 (${Math.round(pt.x * 100)}%, ${Math.round(pt.y * 100)}%) 处生成新地点`, style: 'margin:0;font-size:13px;' }),
      nameInp,
      kindSel,
      noteInp,
      el('div', { className: 'jh-row-actions', style: 'display:flex;gap:6px;' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '确认生成地点',
          onClick: async () => {
            const nm = nameInp.value.trim();
            if (!nm) {
              toast('请先填写地点名称', 'warning');
              return;
            }
            const newPin = {
              id: `u_${Date.now()}`,
              name: nm.slice(0, 20),
              x: pt.x,
              y: pt.y,
              kind: kindSel.value || 'town',
              note: noteInp.value.trim().slice(0, 80),
            };
            mapState.pins.push(newPin);
            if (!Array.isArray(local.places)) local.places = [];
            if (!local.places.includes(newPin.name)) local.places.push(newPin.name);
            selectedPinId = newPin.id;
            pendingPoint = null;
            placeMode = false;
            placeBtn.classList.remove('jh-btn-primary');
            placeBtn.textContent = '＋ 点图生成地点';
            creatorBox.hidden = true;
            if (!await saveChat(local)) return;
            renderMapOverlay();
            renderDetail();
            toast(`已在大地图上生成「${newPin.name}」`, 'info');
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '取消',
          onClick: () => {
            pendingPoint = null;
            creatorBox.hidden = true;
            renderMapOverlay();
          },
        }),
      ]),
    );
    renderMapOverlay();
    nameInp.focus();
  };

  const eventToNorm = (e) => {
    const rect = stageLayer.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: Math.min(0.95, Math.max(0.05, Math.round(x * 1000) / 1000)),
      y: Math.min(0.92, Math.max(0.08, Math.round(y * 1000) / 1000)),
    };
  };

  viewport.addEventListener('pointerdown', (e) => {
    if (e.target?.closest?.('.jh-u8-map-pin')) return;
    dragging = true;
    movedDist = 0;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    viewport.style.cursor = placeMode ? 'crosshair' : 'grabbing';
    viewport.setPointerCapture?.(e.pointerId);
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!dragging || placeMode) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    movedDist += Math.hypot(dx, dy);
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    const maxPanX = Math.max(80, (viewport.clientWidth * (zoom - 1)) / 2 + 80);
    const maxPanY = Math.max(60, (viewport.clientHeight * (zoom - 1)) / 2 + 60);
    panX = Math.max(-maxPanX, Math.min(maxPanX, panX + dx));
    panY = Math.max(-maxPanY, Math.min(maxPanY, panY + dy));
    applyTransform();
  });
  viewport.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    viewport.style.cursor = placeMode ? 'crosshair' : 'grab';
    if (movedDist > 8) return;
    if (placeMode) openCreator(eventToNorm(e));
  });
  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    zoom = Math.max(1, Math.min(2.6, Math.round(zoom * factor * 100) / 100));
    if (zoom === 1) { panX = 0; panY = 0; }
    applyTransform();
  }, { passive: false });

  const styleSel = el(
    'select',
    {
      className: 'jh-phone-input',
      style: 'width:auto;min-width:130px;padding:4px 8px;font-size:12px;',
      onChange: async () => {
        styleVersion++;
        r2FallbackProcMode = '';
        mapState.style = styleSel.value || 'auto';
        mapState.aiMapUrl = '';
        if (!await saveChat(local)) return;
        renderMapOverlay();
      },
    },
    [
      el(
        'optgroup',
        { label: '图床原创手绘底图 (R2 · 断网自动兜底)' },
        UNIVERSAL_MAP_STYLES.map((s) => el('option', { value: s.id, text: s.label, selected: (mapState.style || 'auto') === s.id })),
      ),
      el(
        'optgroup',
        { label: '本地 0 耗实时制图 (离线可用)' },
        UNIVERSAL_PROCEDURAL_MAP_STYLES.map((s) => el('option', { value: s.id, text: s.label, selected: (mapState.style || 'auto') === s.id })),
      ),
    ],
  );

  const placeBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '＋ 点图生成地点',
    onClick: () => {
      placeMode = !placeMode;
      placeBtn.classList.toggle('jh-btn-primary', placeMode);
      placeBtn.textContent = placeMode ? '点击地图放点中…' : '＋ 点图生成地点';
      viewport.style.cursor = placeMode ? 'crosshair' : 'grab';
      if (!placeMode) {
        pendingPoint = null;
        creatorBox.hidden = true;
        renderMapOverlay();
      }
    },
  });

  const aiDrawBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: 'AI 现画本卡地图',
    title: '根据当前卡世界书地点自动编写提示词，调用已配置的酒馆 /sd、ComfyUI、NAI 或 OpenAI 生图后端生成专属大地图',
    onClick: async () => {
      if (aiBusy) return;
      if (typeof api?.media?.generateImage !== 'function') {
        toast('未检测到生图接口，已为你提供 8 套原创高清手绘底图可直接切换', 'info');
        return;
      }
      aiBusy = true;
      aiDrawBtn.disabled = true;
      aiDrawBtn.textContent = '正在 AI 绘图中…';
      try {
        if (!await uctx.check()) return;
        const epoch = getChatScopeEpoch();
        const version = styleVersion;
        const prompt = buildAiMapPrompt({ cardName: uctx.cardName, genre: getEffectiveStyle(), pins: buildAllPins() });
        const res = await api.media.generateImage({ task: 'scene', prompt, width: 1280, height: 720 });
        if (epoch !== getChatScopeEpoch() || version !== styleVersion || !container.isConnected) return;
        const current = buildUniversalPhoneContext({ session: getSession?.() || sess });
        if (current.local.revision !== local.revision) {
          toast('本档已更新，已保留当前地图。请重新打开后再试', 'info');
          return;
        }
        const imgUrl = res?.ok ? (res.data?.url || res.data?.dataUrl || res.data?.imageUrl || '') : '';
        if (imgUrl) {
          mapState.aiMapUrl = imgUrl;
          if (!await saveChat(local)) return;
          renderMapOverlay();
          toast('已按本卡世界书地点生成专属大地图', 'info');
        } else {
          toast(res?.error?.message || '当前未配置生图后端（可在「向导」中一键配置 /sd、ComfyUI 或 NAI），现继续使用内置高清手绘底图', 'warning');
        }
      } catch (err) {
        toast(`生图未完成：${err?.message || '请检查生图后端配置'}`, 'warning');
      } finally {
        aiBusy = false;
        aiDrawBtn.disabled = false;
        aiDrawBtn.textContent = 'AI 现画本卡地图';
      }
    },
  });

  const toolbar = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;' }, [
    styleSel,
    placeBtn,
    aiDrawBtn,
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: '＋',
      title: '放大',
      onClick: () => { zoom = Math.min(2.6, Math.round(zoom * 1.2 * 100) / 100); applyTransform(); },
    }),
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: '－',
      title: '缩小',
      onClick: () => { zoom = Math.max(1, Math.round(zoom * 0.84 * 100) / 100); if (zoom === 1) { panX = 0; panY = 0; } applyTransform(); },
    }),
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: '复位',
      onClick: () => { zoom = 1; panX = 0; panY = 0; applyTransform(); },
    }),
  ]);

  root.append(toolbar, statsBar, viewport, creatorBox, detailBox);
  container.appendChild(root);

  renderMapOverlay();
  renderDetail();
}
