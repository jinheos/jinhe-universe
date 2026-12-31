/**
 * 金河宇宙 OS 7.6 · 《祖宗在上》3×3 九宫格无缝生长大府引擎（纯 ESM，零 DOM，0 Token）
 *
 * 核心体验：同一块桥北祖宅宗地，开局仅解锁正中心 1 块老屋，玩家可向四邻不断买地扩建、
 * 原地三阶翻新中心主宅，最终 3×3 无缝拼成 36×24 格巨无霸世家大府，旧家具与入住人物永不丢失。
 */

import { resolvePluginAssetUrl } from './v3_contracts.js';

function relAncientAsset(fileName) {
  return resolvePluginAssetUrl(`interiors/ancient/${fileName}`);
}

export const PLOT_GRID_COLS = 12;
export const PLOT_GRID_ROWS = 8;

export const CORE_STAGES = Object.freeze([
  { level: 1, title: '桥北旧宅 · 三间瓦房', cost: 0, file: 'ancient_core_1.webp', desc: '寒户起家之所，三间旧木屋与菜畦小院。' },
  { level: 2, title: '三进青砖正堂院', cost: 600, file: 'ancient_core_2.webp', desc: '翻修青砖黛瓦正堂与东西厢房，原家具原位保留。' },
  { level: 3, title: '金河五进雕梁主殿', cost: 2400, file: 'ancient_core_3.webp', desc: '紫檀梁柱与汉白玉丹墀主殿，世家望族气派。' },
]);

export const ESTATE_PLOTS = Object.freeze([
  { id: 'nw', gx: 0, gy: 0, name: '竹林私汤静院', cost: 900, file: 'ancient_nw.webp', role: '私汤药圃 · 红颜静修', desc: '翠竹环绕天然私汤池与药圃静室。' },
  { id: 'north', gx: 1, gy: 0, name: '荷塘水榭园林', cost: 800, file: 'ancient_north.webp', role: '后花园 · 雅集赏景', desc: '九曲石桥、翡翠荷塘与六角临水凉亭。' },
  { id: 'ne', gx: 2, gy: 0, name: '演武场与望楼', cost: 850, file: 'ancient_ne.webp', role: '护院练武 · 望楼守夜', desc: '黄土演武坪、护院厢房与角楼望台。' },
  { id: 'west', gx: 0, gy: 1, name: '内宅绣楼别院', cost: 500, file: 'ancient_west.webp', role: '内宅卧房 · 绣楼书斋', desc: '主卧套房、红颜绣楼与私密书房。' },
  { id: 'core', gx: 1, gy: 1, name: '祖宅中心正院', cost: 0, file: 'ancient_core_1.webp', role: '祖宅原点 · 可三阶翻新', desc: '起家原点，支持三阶原地翻新不丢家具。' },
  { id: 'east', gx: 2, gy: 1, name: '家族宗祠碑庭', cost: 600, file: 'ancient_east.webp', role: '供奉祖宗 · 刻立家法', desc: '宗祠大殿、祖宗之法碑亭与古柏礼庭。' },
  { id: 'sw', gx: 0, gy: 2, name: '花厅账房库房', cost: 550, file: 'ancient_sw.webp', role: '宴客花厅 · 账房银库', desc: '宾客花厅、总账房与青石库房粮仓。' },
  { id: 'south', gx: 1, gy: 2, name: '仪门照壁前庭', cost: 400, file: 'ancient_south.webp', role: '大门石狮 · 迎宾前院', desc: '朱漆大门、砖雕影壁、门房与车马棚。' },
  { id: 'se', gx: 2, gy: 2, name: '金河族学书院', cost: 650, file: 'ancient_se.webp', role: '明伦讲堂 · 藏书阁', desc: '族学课室、藏书楼与古槐竹影书院。' },
]);

export const PLOT_BY_ID = Object.freeze(Object.fromEntries(ESTATE_PLOTS.map(p => [p.id, p])));

// 每块地块四边中点通道保护格（保证九宫拼接后院与院之间永不堵路）
export const PLOT_LOCKED_PASSAGES = Object.freeze([
  { x: 5, y: 0 }, { x: 6, y: 0 },
  { x: 5, y: 7 }, { x: 6, y: 7 },
  { x: 0, y: 3 }, { x: 0, y: 4 },
  { x: 11, y: 3 }, { x: 11, y: 4 },
]);

export const ANCIENT_FURNITURE_CATEGORIES = Object.freeze([
  { id: 'hall', label: '正堂礼器' },
  { id: 'bedroom', label: '内宅卧房' },
  { id: 'study', label: '书斋族学' },
  { id: 'garden', label: '园林水榭' },
  { id: 'estate', label: '账房武备' },
  { id: 'light', label: '灯火点缀' },
]);

export const ANCIENT_FURNITURE_CATALOG = Object.freeze([
  { id: 'banquet_table', cat: 'hall', name: '八仙圆宴桌', w: 2, h: 2, desc: '家宴主桌，可围坐饮宴议事' },
  { id: 'taishi_pair', cat: 'hall', name: '紫檀太师椅对', w: 2, h: 1, desc: '正堂主位扶手椅与茶几' },
  { id: 'landscape_screen', cat: 'hall', name: '青绿山水屏风', w: 2, h: 1, desc: '六扇金边折屏，雅致隔断' },
  { id: 'ancestral_altar', cat: 'hall', name: '祖宗牌位供案', w: 2, h: 1, desc: '宗祠主案，供奉始祖与祖训' },
  { id: 'canopy_bed', cat: 'bedroom', name: '雕花拔步床', w: 2, h: 2, desc: '带绯色纱帐的江南红木大床' },
  { id: 'vanity_table', cat: 'bedroom', name: '铜镜梳妆台', w: 2, h: 1, desc: '内宅绣楼脂粉菱花镜台' },
  { id: 'embroider_frame', cat: 'bedroom', name: '苏绣绷架', w: 1, h: 1, desc: '花木绣架与丝线竹篮' },
  { id: 'bath_tub', cat: 'bedroom', name: '柏木熏香浴桶', w: 2, h: 2, desc: '洒满花瓣的温水香木浴桶' },
  { id: 'rosewood_desk', cat: 'study', name: '紫檀大书案', w: 2, h: 1, desc: '笔墨纸砚与朱砂家主印' },
  { id: 'bookshelf_wall', cat: 'study', name: '藏书多宝阁', w: 2, h: 1, desc: '经史子集与青瓷摆件柜' },
  { id: 'guqin_table', cat: 'study', name: '焦尾古琴案', w: 2, h: 1, desc: '琴案焚香，夜间独抚雅曲' },
  { id: 'academy_desks', cat: 'study', name: '族学双人课案', w: 2, h: 1, desc: '子弟习字读书的整齐木案' },
  { id: 'stone_tea_set', cat: 'garden', name: '青石围棋茶桌', w: 2, h: 2, desc: '庭院对弈品茗石桌石凳' },
  { id: 'lotus_vat', cat: 'garden', name: '青花荷花大缸', w: 1, h: 1, desc: '养着红鲤与睡莲的庭院大缸' },
  { id: 'taihu_rock', cat: 'garden', name: '太湖玲珑假山', w: 2, h: 2, desc: '江南名园叠石与青苔苍松' },
  { id: 'bamboo_planter', cat: 'garden', name: '湘妃竹石盆景', w: 1, h: 1, desc: '墙角点缀翠竹清风' },
  { id: 'abacus_counter', cat: 'estate', name: '账房算盘长柜', w: 2, h: 1, desc: '记账算盘与账簿铁锁柜' },
  { id: 'treasure_chest', cat: 'estate', name: '包铜红木银箱', w: 1, h: 1, desc: '盛放现银契纸与传世玉匣' },
  { id: 'weapon_rack', cat: 'estate', name: '十八般兵器架', w: 2, h: 1, desc: '长枪朴刀与护院铁弓架' },
  { id: 'stele_stand', cat: 'estate', name: '青石家法碑座', w: 1, h: 2, desc: '镌刻祖宗之法的青石龟趺碑' },
  { id: 'palace_lantern', cat: 'light', name: '六角鎏金宫灯', w: 1, h: 1, desc: '柔和暖光落地木座宫灯' },
  { id: 'bronze_censer', cat: 'light', name: '三足青铜香炉', w: 1, h: 1, desc: '袅袅檀香，镇宅凝神' },
  { id: 'stone_lantern', cat: 'light', name: '庭院青石灯笼', w: 1, h: 1, desc: '照亮夜归石板路与荷塘' },
  { id: 'wine_jars', cat: 'light', name: '女儿红酒坛阵', w: 1, h: 1, desc: '泥封陈酿与青瓷酒壶' },
]);

export const FURNITURE_BY_ID = Object.freeze(Object.fromEntries(ANCIENT_FURNITURE_CATALOG.map(f => [f.id, f])));

export function resolvePlotImageUrl(plotId, coreStage = 1) {
  if (plotId === 'core') {
    const st = CORE_STAGES.find(s => s.level === Number(coreStage)) || CORE_STAGES[0];
    return relAncientAsset(st.file);
  }
  const plot = PLOT_BY_ID[plotId];
  return plot ? relAncientAsset(plot.file) : relAncientAsset(CORE_STAGES[0].file);
}

export function getAdjacentUnlockablePlotIds(unlockedIds = ['core']) {
  const unlocked = new Set(Array.isArray(unlockedIds) && unlockedIds.length ? unlockedIds : ['core']);
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const candidates = new Set();
  for (const id of unlocked) {
    const p = PLOT_BY_ID[id];
    if (!p) continue;
    for (const [dx, dy] of dirs) {
      const nb = ESTATE_PLOTS.find(x => x.gx === p.gx + dx && x.gy === p.gy + dy);
      if (nb && !unlocked.has(nb.id)) candidates.add(nb.id);
    }
  }
  return [...candidates];
}

export function computeEstateScaleTitle(unlockedCount, coreStage) {
  if (unlockedCount >= 9 && coreStage >= 3) return '九院合璧 · 金河巨府';
  if (unlockedCount >= 7) return '七院连云 · 一方望族大府';
  if (unlockedCount >= 5) return '五院连廊 · 县中名门大宅';
  if (unlockedCount >= 3) return '三院初成 · 殷实宅第';
  if (coreStage >= 2) return '翻新青砖正堂院';
  return '桥北起家旧宅';
}

export function isCellBlockedByPassage(x, y, w = 1, h = 1) {
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      const cx = x + dx, cy = y + dy;
      if (cx < 0 || cy < 0 || cx >= PLOT_GRID_COLS || cy >= PLOT_GRID_ROWS) return true;
      if (PLOT_LOCKED_PASSAGES.some(p => p.x === cx && p.y === cy)) return true;
    }
  }
  return false;
}

export function canPlaceAncientFurniture(estate, { plotId, itemId, x, y, rot = 0 }) {
  const unlocked = estate?.地块 || ['core'];
  if (!unlocked.includes(plotId)) return { ok: false, reason: '该地块尚未买地扩建' };
  const def = FURNITURE_BY_ID[itemId];
  if (!def) return { ok: false, reason: '未知家具款式' };
  const w = rot % 180 === 90 ? def.h : def.w;
  const h = rot % 180 === 90 ? def.w : def.h;
  if (isCellBlockedByPassage(x, y, w, h)) return { ok: false, reason: '此处为院落主通道接口，不可堵路' };
  const existing = (estate?.家具 || []).filter(it => it.plotId === plotId);
  for (const other of existing) {
    const odef = FURNITURE_BY_ID[other.itemId] || { w: 1, h: 1 };
    const ow = (other.rot || 0) % 180 === 90 ? odef.h : odef.w;
    const oh = (other.rot || 0) % 180 === 90 ? odef.w : odef.h;
    const overlap = x < other.x + ow && x + w > other.x && y < other.y + oh && y + h > other.y;
    if (overlap) return { ok: false, reason: `与已有「${odef.name || other.itemId}」重叠` };
  }
  return { ok: true, w, h };
}

export function createDefaultAncientEstate() {
  return {
    地块: ['core'],
    核心阶: 1,
    家具: [],
    入住: [],
    营造史: [],
  };
}
