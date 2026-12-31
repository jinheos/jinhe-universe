/**
 * 金河宇宙 OS 7.0 · 建筑买断与 90° 正俯视多层室内改造引擎（纯 ESM，零 DOM，0 Token）
 *
 * 严格对齐 TavernWeave `tw-25d-map-builder` 专业规范：
 * 1. 90° 正俯视三层统一网格（12×8），跨层严格锁定楼梯口（STAIR_CELLS）与主门洞（DOOR_CELLS）坐标；
 * 2. 分房间独立开关灯（bright / dim / off）+ `windowless: true` 无窗暗室不漏日光；
 * 3. 5 套装修差分主题（换装修不改楼层编号、门洞与楼梯位置）+ 原生兼容 Nano Banana 3 正俯视写实底图槽位；
 * 4. 6 大类共 29 件可交互家具（带防堵门/防堵楼梯通行检查、每日物业收益、氛围加成与专属剧情交互）；
 * 5. 支持买断/租下任意官方或自建建筑、指派驻店/同居小妹到指定楼层坐标，并按存档隔离持久化。
 */

import {
  getBuildingFloorCount,
  resolveBuildingFloorTopdownUrl,
  resolveBuildingTopdownFloorplan,
} from './county_purchasable_properties.js';

import { resolvePluginAssetUrl } from './v3_contracts.js';

function relInteriorAsset(p) {
  return resolvePluginAssetUrl(p);
}

export const INTERIOR_GRID_COLS = 12;
export const INTERIOR_GRID_ROWS = 8;

// 跨 1F / 2F / 3F 严格锁位对齐的楼梯口与公共通道格（严禁摆放家具堵门/堵楼梯）
export const LOCKED_STAIR_CELLS = Object.freeze([
  { x: 0, y: 6, label: '楼梯口' },
  { x: 1, y: 6, label: '楼梯平台' },
  { x: 0, y: 7, label: '楼梯踏步' },
  { x: 1, y: 7, label: '楼梯踏步' },
]);

export const LOCKED_DOOR_CELLS = Object.freeze([
  { x: 2, y: 6, label: '楼梯出入口' },
  { x: 5, y: 7, label: '正门入口' },
  { x: 6, y: 7, label: '正门入口' },
  { x: 7, y: 2, label: '东侧包间门' },
  { x: 7, y: 5, label: '南侧暗室门' },
]);

export const INTERIOR_FLOORS = Object.freeze([
  {
    id: '1F',
    label: '1F · 营业接待大厅',
    spaceLevel: 'L1',
    rooms: [
      { id: 'main_hall', name: '主营业厅', x: 0, y: 0, w: 7, h: 6, windowless: false, defaultLight: 'bright' },
      { id: 'front_bar', name: '临街吧台区', x: 7, y: 0, w: 5, h: 4, windowless: false, defaultLight: 'bright' },
      { id: 'side_lounge', name: '靠窗散座区', x: 7, y: 4, w: 5, h: 4, windowless: false, defaultLight: 'dim' },
      { id: 'entry_stair', name: '门厅与楼梯间', x: 0, y: 6, w: 7, h: 2, windowless: false, defaultLight: 'bright' },
    ],
  },
  {
    id: '2F',
    label: '2F · VIP 半封闭包厢',
    spaceLevel: 'L2',
    rooms: [
      { id: 'vip_hall', name: 'VIP 游艺主厅', x: 0, y: 0, w: 7, h: 6, windowless: false, defaultLight: 'dim' },
      { id: 'frosted_booth', name: '磨砂红丝绒包厢', x: 7, y: 0, w: 5, h: 4, windowless: false, defaultLight: 'dim' },
      { id: 'rest_lounge', name: '老板陪护休息室', x: 7, y: 4, w: 5, h: 4, windowless: true, defaultLight: 'dim' },
      { id: 'stair_hall', name: '二楼楼梯连廊', x: 0, y: 6, w: 7, h: 2, windowless: false, defaultLight: 'dim' },
    ],
  },
  {
    id: '3F',
    label: '3F · 老板私密暗室',
    spaceLevel: 'L3',
    rooms: [
      { id: 'master_suite', name: '全景私密主卧', x: 0, y: 0, w: 7, h: 6, windowless: false, defaultLight: 'dim' },
      { id: 'spa_bath', name: '江景私汤浴房', x: 7, y: 0, w: 5, h: 4, windowless: false, defaultLight: 'dim' },
      { id: 'secret_darkroom', name: '无窗隔音暗室', x: 7, y: 4, w: 5, h: 4, windowless: true, defaultLight: 'dim' },
      { id: 'private_stair', name: '反锁楼梯玄关', x: 0, y: 6, w: 7, h: 2, windowless: true, defaultLight: 'dim' },
    ],
  },
]);

export const RENOVATION_THEMES = Object.freeze([
  {
    id: 'neon_crimson',
    name: '霓虹暗绯夜场',
    icon: '🏮',
    floorBg: '#1c1322',
    gridLine: 'rgba(255, 114, 174, 0.16)',
    wallColor: '#3a1a35',
    accent: '#ff4785',
    desc: '暗绯霓虹灯带配深胡桃木地板，金河县城最上头的微醺氛围',
  },
  {
    id: 'river_wood',
    name: '轻奢江景原木',
    icon: '🪵',
    floorBg: '#231d17',
    gridLine: 'rgba(245, 198, 108, 0.16)',
    wallColor: '#453729',
    accent: '#f5c66c',
    desc: '暖白无主灯配原木拼花地板，云顶大平层般的体面与松弛',
  },
  {
    id: 'jazz_velvet',
    name: '复古红丝绒爵士',
    icon: '🕯️',
    floorBg: '#211216',
    gridLine: 'rgba(248, 113, 113, 0.16)',
    wallColor: '#4a1b24',
    accent: '#e11d48',
    desc: '酒红天鹅绒幕布配黄铜壁灯，低音爵士与酒香缠绕',
  },
  {
    id: 'hotspring_stone',
    name: '半山原石私汤',
    icon: '♨️',
    floorBg: '#141e1d',
    gridLine: 'rgba(52, 211, 153, 0.16)',
    wallColor: '#1f3633',
    accent: '#34d399',
    desc: '青石板地面配竹影暖灯，水汽氤氲的半山度假私密感',
  },
  {
    id: 'midnight_obsidian',
    name: '暗夜丝绒密室',
    icon: '🖤',
    floorBg: '#111118',
    gridLine: 'rgba(167, 139, 250, 0.18)',
    wallColor: '#25213a',
    accent: '#a78bfa',
    desc: '深黑吸音墙配可调紫红氛围光，专为完全私密独处打造',
  },
]);

export const BUILTIN_TOPDOWN_INTERIOR_IMAGES = Object.freeze({
  'billiard_hall::2F': relInteriorAsset('../assets/interiors/billiard_2f_topdown.webp'),
});

export const FURNITURE_CATEGORIES = Object.freeze([
  { id: 'all', label: '全部(29)' },
  { id: 'biz', label: '🎱 娱乐经营' },
  { id: 'lounge', label: '🛋 沙发起居' },
  { id: 'spa', label: '💆 足疗水疗' },
  { id: 'bedroom', label: '🛏 卧室私密' },
  { id: 'beauty', label: '👗 穿搭美妆' },
  { id: 'vibe', label: '💡 氛围餐饮' },
]);

/**
 * 29 件可自由摆放与互动的丰富家具目录（含防堵门尺寸、每日物业收益、氛围分与专属剧情指令）
 */
export const INTERIOR_FURNITURE_CATALOG = Object.freeze([
  // 1. 娱乐经营（6件）
  { id: 'snooker_table', cat: 'biz', name: '黑八斯诺克球桌', icon: '🎱', w: 2, h: 1, price: 680, dailyIncome: 160, vibe: 12, prompt: '我牵着她走到亲手摆在厅中央的黑八球桌旁，俯身从她身后握住她的手教她架杆推球。' },
  { id: 'mahjong_auto', cat: 'biz', name: '静音自动麻将机', icon: '🀄', w: 1, h: 1, price: 420, dailyIncome: 110, vibe: 8, prompt: '我们在自动麻将机旁坐下搓两圈小牌，桌下她的丝袜脚尖悄悄蹭了过来。' },
  { id: 'neon_bar', cat: 'biz', name: '霓虹调酒吧台', icon: '🍸', w: 2, h: 1, price: 880, dailyIncome: 220, vibe: 18, prompt: '我靠在自家改装的霓虹调酒吧台前摇了两杯微醺特调，推给她一杯碰杯低笑。' },
  { id: 'ktv_screen', cat: 'biz', name: '点歌KTV巨幕套装', icon: '🎤', w: 2, h: 1, price: 960, dailyIncome: 240, vibe: 16, prompt: '我打开巨幕点歌台切了首慵懒慢歌，灯光调暗后凑近她耳边合握同一支话筒。' },
  { id: 'claw_arcade', cat: 'biz', name: '娃娃机与街机联台', icon: '🕹️', w: 1, h: 1, price: 360, dailyIncome: 95, vibe: 10, prompt: '我直接把自家娃娃机调成必中模式，笑着看她抱满怀玩偶开心地扑进我怀里。' },
  { id: 'esports_duo', cat: 'biz', name: '双人电竞情侣座', icon: '🖥️', w: 2, h: 1, price: 780, dailyIncome: 180, vibe: 14, prompt: '我拉她坐进宽大的双人电竞情侣座里，顺手把她抱坐到自己腿上一起看屏幕。' },

  // 2. 沙发起居（5件）
  { id: 'velvet_booth', cat: 'lounge', name: '弧形红丝绒卡座', icon: '🛋️', w: 2, h: 1, price: 540, dailyIncome: 90, vibe: 20, prompt: '我揽着她深陷进柔软的弧形红丝绒卡座深处，灯光昏黄间指尖顺着她腰际慢慢游走。' },
  { id: 'leather_chaise', cat: 'lounge', name: '真皮贵妃软榻', icon: '🪑', w: 2, h: 1, price: 480, dailyIncome: 50, vibe: 22, prompt: '我让她斜倚在凉滑的真皮贵妃软榻上歇脚，俯身替她褪下高跟鞋轻轻揉捏纤细脚踝。' },
  { id: 'beanbag_cinema', cat: 'lounge', name: '懒人豆袋投影角', icon: '📽️', w: 1, h: 1, price: 320, dailyIncome: 60, vibe: 16, prompt: '投影仪打在暗墙上，我们窝进软乎乎的懒人豆袋毯子里紧贴着看午夜老电影。' },
  { id: 'marble_table', cat: 'lounge', name: '黑金大理石茶几', icon: '🥂', w: 1, h: 1, price: 260, dailyIncome: 40, vibe: 10, prompt: '黑金茶几上摆着冰镇香槟和骰盅，我笑着跟她定下今晚输一局脱一件的规矩。' },
  { id: 'guzheng_desk', cat: 'lounge', name: '落地书架与古筝案', icon: '🎻', w: 2, h: 1, price: 620, dailyIncome: 80, vibe: 18, prompt: '我站在雅致的古筝琴案后轻轻环住她，听着琴弦余音在她耳垂边低声呢喃。' },

  // 3. 足疗水疗（4件）
  { id: 'foot_spa_chair', cat: 'spa', name: '电动足疗影院椅', icon: '💆', w: 1, h: 1, price: 520, dailyIncome: 150, vibe: 18, prompt: '我按下电动足疗椅放平靠背，暖黄射灯下细细帮她按摩发酸的小腿与柔嫩足底。' },
  { id: 'oil_massage_bed', cat: 'spa', name: '暖光香薰推拿床', icon: '🧴', w: 2, h: 1, price: 660, dailyIncome: 180, vibe: 26, prompt: '温热的玫瑰精油倒在掌心，我俯身在香薰推拿床边沿着她光滑脊背一路缓缓推开。' },
  { id: 'round_jacuzzi', cat: 'spa', name: '270°江景按摩大浴缸', icon: '🛁', w: 2, h: 2, price: 1480, dailyIncome: 220, vibe: 38, prompt: '按摩大浴缸里洒满温热泡泡与水汽，窗外是金河万家灯火，我牵着她一起滑进温水里。' },
  { id: 'stone_hotspring', cat: 'spa', name: '半山原石私汤泡池', icon: '♨️', w: 2, h: 2, price: 1680, dailyIncome: 260, vibe: 40, prompt: '青石私汤池冒着淡淡白雾，温润泉水漫过锁骨，我从背后紧贴着将她拥入怀中。' },

  // 4. 卧室私密（5件）
  { id: 'french_round_bed', cat: 'bedroom', name: '法式丝绒圆形大床', icon: '🛏️', w: 2, h: 2, price: 1280, dailyIncome: 120, vibe: 36, prompt: '我一把将她抱起轻轻放进屋子正中的法式丝绒圆形大床，欺身压下吻住她微张的唇。' },
  { id: 'canopy_bed', cat: 'bedroom', name: '轻纱帷幔实木大床', icon: '🛌', w: 2, h: 2, price: 1120, dailyIncome: 100, vibe: 32, prompt: '我拉下四柱大床垂落的轻纱帷幔，暖黄床头灯透过薄纱把整张床烘得旖旎温热。' },
  { id: 'mirror_wall', cat: 'bedroom', name: '落地三面全身镜墙', icon: '🪞', w: 2, h: 1, price: 580, dailyIncome: 40, vibe: 30, prompt: '我带着她站到落地三面全身镜墙前，从身后揽紧她的细腰让她看着镜中绯红失神的自己。' },
  { id: 'velvet_bench', cat: 'bedroom', name: '丝绒主题情趣软凳', icon: '🎀', w: 1, h: 1, price: 460, dailyIncome: 30, vibe: 34, prompt: '暗绯壁灯下，我牵着微微发颤的她坐到定制的丝绒曲线软凳上，指尖轻轻勾起她的下巴。' },
  { id: 'soundproof_door', cat: 'bedroom', name: '双层隔音暗门锁', icon: '🔒', w: 1, h: 1, price: 380, dailyIncome: 20, vibe: 24, prompt: '咔哒一声反锁了特制双层隔音暗门，外界一切喧嚣彻底隔绝，屋里只剩愈发急促的呼吸声。' },

  // 5. 穿搭美妆（4件）
  { id: 'outfit_wardrobe', cat: 'beauty', name: '全景黑丝JK换装柜', icon: '👗', w: 2, h: 1, price: 760, dailyIncome: 60, vibe: 30, prompt: '我打开亮着灯带的全景换装衣帽柜，挑出一套超薄黑丝配新裙子递给她笑着看她当面换上。' },
  { id: 'vanity_mirror', cat: 'beauty', name: '网红环形补光梳妆台', icon: '💄', w: 1, h: 1, price: 340, dailyIncome: 45, vibe: 15, prompt: '她正坐在环形补光梳妆台前补口红，我从镜子里笑着从背后环住她轻吻她的侧颈。' },
  { id: 'livestream_rig', cat: 'beauty', name: '抖音直播补光灯阵', icon: '📱', w: 1, h: 1, price: 520, dailyIncome: 190, vibe: 20, prompt: '补光灯阵亮起，她对着手机镜头甜甜跟粉丝打招呼，我偏偏蹲在镜头盲区悄悄逗她。' },
  { id: 'photo_backdrop', cat: 'beauty', name: '私房写真幕布柔光箱', icon: '📸', w: 2, h: 1, price: 640, dailyIncome: 170, vibe: 24, prompt: '拉下私房幕布打亮柔光箱，我举着相机一步步引导她摆出越来越大胆撩人的姿势。' },

  // 6. 氛围餐饮（5件）
  { id: 'craft_fridge', cat: 'vibe', name: '冰柜精酿与洋酒展示柜', icon: '🍾', w: 1, h: 1, price: 420, dailyIncome: 120, vibe: 14, prompt: '我从发光洋酒展示柜里挑了瓶微甜起泡酒啵一声起开，笑着说今晚不醉不归。' },
  { id: 'bbq_counter', cat: 'vibe', name: '宵夜铁板与饮品吧', icon: '🍢', w: 2, h: 1, price: 480, dailyIncome: 145, vibe: 12, prompt: '夜深肚饿，我在室内私房宵夜吧亲自热了两杯饮品配烤串端到她手边喂她吃。' },
  { id: 'star_ceiling', cat: 'vibe', name: '智能星空顶与暗绯灯带', icon: '✨', w: 1, h: 1, price: 560, dailyIncome: 60, vibe: 28, prompt: '我按下遥控切到暗绯星空顶模式，满屋细碎星光与柔红光影瞬间把暧昧拉到顶点。' },
  { id: 'vinyl_diffuser', cat: 'vibe', name: '黑胶唱片机与香薰雾', icon: '🎵', w: 1, h: 1, price: 300, dailyIncome: 30, vibe: 20, prompt: '黑胶唱针缓缓落下流淌出慵懒蓝调，屋里弥漫开淡淡白桃乌龙香薰让人卸下心防。' },
  { id: 'cigar_tea_bar', cat: 'vibe', name: '恒温雪茄柜与功夫茶海', icon: '🥃', w: 2, h: 1, price: 740, dailyIncome: 130, vibe: 18, prompt: '我在黑檀功夫茶海与雪茄柜旁悠闲泡茶，听她靠在身侧轻声诉说县城里的隐秘八卦。' },
]);

const FURNITURE_BY_ID = new Map(INTERIOR_FURNITURE_CATALOG.map((f) => [f.id, f]));
const STORAGE_KEY_PREFIX = 'jinhe_county_interiors_v1';
const MEMORY_INTERIOR_STORE = new Map();

export function getFurnitureById(id) {
  return FURNITURE_BY_ID.get(String(id || '').trim()) || null;
}

function readInteriorDb(scopeKey = 'default') {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}:${scopeKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    }
  } catch {}
  return MEMORY_INTERIOR_STORE.get(scopeKey) || {};
}

function writeInteriorDb(scopeKey = 'default', db = {}) {
  MEMORY_INTERIOR_STORE.set(scopeKey, db);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}:${scopeKey}`, JSON.stringify(db));
    }
  } catch {}
  return db;
}

export function getFloorsForBuilding(buildingId) {
  const cnt = getBuildingFloorCount(buildingId);
  if (cnt <= 1) return [INTERIOR_FLOORS[0]];
  if (cnt === 2) return [INTERIOR_FLOORS[0], INTERIOR_FLOORS[1]];
  return [...INTERIOR_FLOORS];
}

function defaultBuildingInterior(buildingId, customPreset = '') {
  const plan = resolveBuildingTopdownFloorplan(buildingId, customPreset);
  const img1F = resolveBuildingFloorTopdownUrl(buildingId, '1F', customPreset);
  const img2F = BUILTIN_TOPDOWN_INTERIOR_IMAGES[`${buildingId}::2F`] || resolveBuildingFloorTopdownUrl(buildingId, '2F', customPreset);
  const img3F = resolveBuildingFloorTopdownUrl(buildingId, '3F', customPreset);
  return {
    buildingId,
    owned: false,
    ownedMode: '', // 'lease' | 'buy'
    ownedAt: 0,
    themeId: plan.themeId || 'neon_crimson',
    residentGirls: [],
    floorImages: {
      ...(img1F ? { '1F': img1F } : {}),
      ...(img2F ? { '2F': img2F } : {}),
      ...(img3F ? { '3F': img3F } : {}),
    },
    roomLights: {}, // e.g. '2F/rest_lounge': 'dim'
    furniture: {
      '1F': [
        { uid: 'init_1f_1', itemId: 'neon_bar', x: 8, y: 1, rotated: false },
        { uid: 'init_1f_2', itemId: 'velvet_booth', x: 8, y: 5, rotated: false },
      ],
      '2F': img2F
        ? [] // 2K 俯视写实底图已画好基础结构，留白给玩家自由添置 29 件写实新家具不重影
        : [
            { uid: 'init_2f_1', itemId: 'snooker_table', x: 2, y: 2, rotated: false },
            { uid: 'init_2f_2', itemId: 'velvet_booth', x: 8, y: 1, rotated: false },
            { uid: 'init_2f_3', itemId: 'mirror_wall', x: 9, y: 5, rotated: false },
          ],
      '3F': [
        { uid: 'init_3f_1', itemId: 'french_round_bed', x: 2, y: 1, rotated: false },
        { uid: 'init_3f_2', itemId: 'round_jacuzzi', x: 8, y: 1, rotated: false },
        { uid: 'init_3f_3', itemId: 'outfit_wardrobe', x: 9, y: 5, rotated: false },
      ],
    },
  };
}

export function getBuildingInteriorState(scopeKey = 'default', buildingId = 'billiard_hall', customPreset = '') {
  const db = readInteriorDb(scopeKey);
  const existing = db[buildingId];
  if (!existing) return defaultBuildingInterior(buildingId, customPreset);
  const base = defaultBuildingInterior(buildingId, customPreset);
  return {
    ...base,
    ...existing,
    floorImages: { ...base.floorImages, ...(existing.floorImages || {}) },
    roomLights: { ...(existing.roomLights || {}) },
    furniture: {
      '1F': Array.isArray(existing.furniture?.['1F']) ? existing.furniture['1F'] : base.furniture['1F'],
      '2F': Array.isArray(existing.furniture?.['2F']) ? existing.furniture['2F'] : base.furniture['2F'],
      '3F': Array.isArray(existing.furniture?.['3F']) ? existing.furniture['3F'] : base.furniture['3F'],
    },
  };
}

export function saveBuildingInteriorState(scopeKey = 'default', buildingId, nextState) {
  const db = { ...readInteriorDb(scopeKey), [buildingId]: nextState };
  writeInteriorDb(scopeKey, db);
  return nextState;
}

export function listOwnedBuildingIds(scopeKey = 'default') {
  const db = readInteriorDb(scopeKey);
  return Object.values(db).filter((r) => r && r.owned).map((r) => r.buildingId);
}

export function setBuildingOwnership(scopeKey = 'default', buildingId, { owned = true, ownedMode = 'lease', initialGirls = [] } = {}) {
  const cur = getBuildingInteriorState(scopeKey, buildingId);
  const next = {
    ...cur,
    owned: Boolean(owned),
    ownedMode: owned ? ownedMode : '',
    ownedAt: owned ? (cur.ownedAt || Date.now()) : 0,
    residentGirls: cur.residentGirls.length > 0 ? cur.residentGirls : [...initialGirls].slice(0, 3),
  };
  return saveBuildingInteriorState(scopeKey, buildingId, next);
}

/**
 * 严格防堵门 / 防堵楼梯 / 防重叠通行校验（支持 0° / 90° 旋转与移位排除自身）
 */
export function validateFurniturePlacement(floorPlaced = [], itemId, gx, gy, { rotated = false, ignoreUid = '' } = {}) {
  const item = getFurnitureById(itemId);
  if (!item) return { ok: false, code: 'UNKNOWN_ITEM', reason: '未找到该家具配置' };
  const w = rotated ? item.h : item.w;
  const h = rotated ? item.w : item.h;
  const x = Math.trunc(Number(gx));
  const y = Math.trunc(Number(gy));
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x + w > INTERIOR_GRID_COLS || y + h > INTERIOR_GRID_ROWS) {
    return { ok: false, code: 'OUT_OF_BOUNDS', reason: '家具超出本层平面边界，请换一格空地或旋转方向' };
  }

  const cells = [];
  for (let dx = 0; dx < w; dx += 1) {
    for (let dy = 0; dy < h; dy += 1) {
      cells.push({ x: x + dx, y: y + dy });
    }
  }

  for (const c of cells) {
    const stairHit = LOCKED_STAIR_CELLS.find((s) => s.x === c.x && s.y === c.y);
    if (stairHit) {
      return { ok: false, code: 'BLOCKED_STAIR', reason: `此处为跨层锁定的「${stairHit.label}」，严禁摆放家具堵住上下楼通道` };
    }
    const doorHit = LOCKED_DOOR_CELLS.find((d) => d.x === c.x && d.y === c.y);
    if (doorHit) {
      return { ok: false, code: 'BLOCKED_DOOR', reason: `此处为「${doorHit.label}」，严禁摆放家具堵门（遵守 2.5D 通行校验）` };
    }
  }

  for (const existing of Array.isArray(floorPlaced) ? floorPlaced : []) {
    if (ignoreUid && existing.uid === ignoreUid) continue;
    const exMeta = getFurnitureById(existing.itemId);
    const ew = existing.rotated ? (exMeta?.h || 1) : (exMeta?.w || 1);
    const eh = existing.rotated ? (exMeta?.w || 1) : (exMeta?.h || 1);
    for (const c of cells) {
      if (c.x >= existing.x && c.x < existing.x + ew && c.y >= existing.y && c.y < existing.y + eh) {
        return { ok: false, code: 'OVERLAP', reason: `该位置已被「${exMeta?.name || existing.itemId}」占用，请先移除或换空位` };
      }
    }
  }

  return { ok: true, item, x, y, w, h, rotated: Boolean(rotated) };
}

export function placeFurnitureOnFloor(scopeKey, buildingId, floorId, itemId, gx, gy, { rotated = false } = {}) {
  const cur = getBuildingInteriorState(scopeKey, buildingId);
  const floorList = Array.isArray(cur.furniture?.[floorId]) ? cur.furniture[floorId] : [];
  const check = validateFurniturePlacement(floorList, itemId, gx, gy, { rotated });
  if (!check.ok) return check;
  const placed = {
    uid: `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    itemId,
    x: check.x,
    y: check.y,
    rotated: Boolean(rotated),
  };
  const next = {
    ...cur,
    furniture: {
      ...cur.furniture,
      [floorId]: [...floorList, placed],
    },
  };
  saveBuildingInteriorState(scopeKey, buildingId, next);
  return { ok: true, placed, state: next };
}

export function moveFurnitureOnFloor(scopeKey, buildingId, floorId, uid, gx, gy, { rotated = null } = {}) {
  const cur = getBuildingInteriorState(scopeKey, buildingId);
  const floorList = Array.isArray(cur.furniture?.[floorId]) ? cur.furniture[floorId] : [];
  const target = floorList.find((f) => f.uid === uid);
  if (!target) return { ok: false, code: 'NOT_FOUND', reason: '未找到目标家具' };
  const nextRot = rotated === null ? Boolean(target.rotated) : Boolean(rotated);
  const check = validateFurniturePlacement(floorList, target.itemId, gx, gy, { rotated: nextRot, ignoreUid: uid });
  if (!check.ok) return check;
  const nextList = floorList.map((f) => (f.uid === uid ? { ...f, x: check.x, y: check.y, rotated: nextRot } : f));
  const next = { ...cur, furniture: { ...cur.furniture, [floorId]: nextList } };
  saveBuildingInteriorState(scopeKey, buildingId, next);
  return { ok: true, state: next };
}

export function clearFloorFurniture(scopeKey, buildingId, floorId) {
  const cur = getBuildingInteriorState(scopeKey, buildingId);
  const next = { ...cur, furniture: { ...cur.furniture, [floorId]: [] } };
  return saveBuildingInteriorState(scopeKey, buildingId, next);
}

export function removeFurnitureFromFloor(scopeKey, buildingId, floorId, uid) {
  const cur = getBuildingInteriorState(scopeKey, buildingId);
  const floorList = Array.isArray(cur.furniture?.[floorId]) ? cur.furniture[floorId] : [];
  const next = {
    ...cur,
    furniture: {
      ...cur.furniture,
      [floorId]: floorList.filter((f) => f.uid !== uid),
    },
  };
  return saveBuildingInteriorState(scopeKey, buildingId, next);
}

export function computeInteriorMetrics(interiorState) {
  let dailyIncome = 0;
  let vibeScore = 0;
  let totalItems = 0;
  for (const fid of ['1F', '2F', '3F']) {
    for (const p of interiorState?.furniture?.[fid] || []) {
      const meta = getFurnitureById(p.itemId);
      if (!meta) continue;
      dailyIncome += meta.dailyIncome || 0;
      vibeScore += meta.vibe || 0;
      totalItems += 1;
    }
  }
  const starLevel = vibeScore >= 260 ? 5 : vibeScore >= 170 ? 4 : vibeScore >= 100 ? 3 : vibeScore >= 50 ? 2 : 1;
  return { dailyIncome, vibeScore, totalItems, starLevel };
}

// 旧装修库的 owned 只是历史缓存。产权、统计和正式改造统一以当前回答的账本为准。
export function confirmedCountyBuildings(buildings, properties = {}) {
  const titles = new Set(Object.values(properties || {}).map(p => p?.property).filter(Boolean));
  return new Set(buildings.filter(b => !b.isCustom && b.assetKey &&
    (properties?.[b.assetKey] || (b.propertyName && titles.has(b.propertyName)))).map(b => b.id));
}
