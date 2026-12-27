/**
 * 金河宇宙 OS 7.0 · 官方全量 53 处可买断物业名录 & 14 类 90° 正俯视写实底图映射（纯 ESM，0 Token）
 *
 * 100% 对齐《金河县的精神小妹们 v6.0》Zod `assetTypes` 官方挂牌物业、买断价与月租区间，
 * 并确保全部 53 处可购置建筑 + 玩家自建建筑均可盘下/买断、解锁三层室内改造工坊，且每一处均配有 2K 90° 正俯视写实底图。
 */

const INTERIORS_CDN_KEY = 'jinhe_interiors_r2_base_v1';
let memoryInteriorsCdnBase = '';

export function getInteriorsCdnBaseUrl() {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = String(localStorage.getItem(INTERIORS_CDN_KEY) || '').trim();
      if (v) return v.replace(/\/+$/, '');
    }
  } catch {}
  return memoryInteriorsCdnBase;
}

export function setInteriorsCdnBaseUrl(url = '') {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  memoryInteriorsCdnBase = clean;
  try {
    if (typeof localStorage !== 'undefined') {
      if (clean) localStorage.setItem(INTERIORS_CDN_KEY, clean);
      else localStorage.removeItem(INTERIORS_CDN_KEY);
    }
  } catch {}
  return clean;
}

function relInteriorImg(fileName) {
  const cdnBase = getInteriorsCdnBaseUrl();
  if (cdnBase && /^https?:\/\//i.test(cdnBase)) {
    return `${cdnBase}/${encodeURIComponent(fileName)}`;
  }
  try {
    return new URL(`../assets/interiors/${fileName}`, import.meta.url).href;
  } catch {
    return `assets/interiors/${fileName}`;
  }
}

export const INTERIOR_ARCHETYPE_META = Object.freeze({
  billiard: { label: '台球厅 VIP 游艺会所', file: 'billiard_2f_topdown.webp', themeId: 'neon_crimson' },
  yunding: { label: '270° 江景高奢大平层', file: 'yunding_topdown.webp', themeId: 'river_wood' },
  villa: { label: '独栋泳池豪宅别墅', file: 'villa_topdown.webp', themeId: 'hotspring_stone' },
  nightclub: { label: '霓虹夜店与娱乐城', file: 'nightclub_topdown.webp', themeId: 'neon_crimson' },
  spa: { label: '暖光足疗与丝足水疗会馆', file: 'spa_topdown.webp', themeId: 'jazz_velvet' },
  ktv: { label: '炫彩 KTV 豪华包厢会所', file: 'ktv_topdown.webp', themeId: 'neon_crimson' },
  hotspring_bath: { label: '洗浴汗蒸与半山私汤温泉', file: 'hotspring_bath_topdown.webp', themeId: 'hotspring_stone' },
  jazz_cigar: { label: '爵士清吧与黑金雪茄会所', file: 'jazz_cigar_topdown.webp', themeId: 'jazz_velvet' },
  esports_arcade: { label: '电竞网咖与街机电玩城', file: 'esports_arcade_topdown.webp', themeId: 'midnight_obsidian' },
  apartment_inn: { label: '县城公寓与临江旅舍', file: 'apartment_inn_topdown.webp', themeId: 'river_wood' },
  studio_beauty: { label: '摄影直播美妆与普拉提馆', file: 'studio_beauty_topdown.webp', themeId: 'jazz_velvet' },
  cafe_shop: { label: '奶茶花店便利店与商铺', file: 'cafe_shop_topdown.webp', themeId: 'river_wood' },
  market_repair: { label: '夜市早市档口与汽修铺', file: 'market_repair_topdown.webp', themeId: 'neon_crimson' },
  estate_factory: { label: '大型园区厂房与游艇庄园', file: 'estate_factory_topdown.webp', themeId: 'midnight_obsidian' },
});

export const UNIQUE_BUILDING_FLOORPLAN_FILES = Object.freeze({
  billiard_hall: 'billiard_2f_topdown.webp',
  yunding_mansions: 'yunding_topdown.webp',
  emerald_villas: 'villa_topdown.webp',
  paris_bar: 'nightclub_topdown.webp',
  longteng_spa: 'spa_topdown.webp',
  golden_years: 'ktv_topdown.webp',
  jinshui_resort: 'hotspring_bath_topdown.webp',
  jazz_bar: 'jazz_cigar_topdown.webp',
  net_cafe: 'esports_arcade_topdown.webp',
  bridge_north: 'apartment_inn_topdown.webp',
  photo_studio: 'studio_beauty_topdown.webp',
  mixue_gate: 'cafe_shop_topdown.webp',
  repair_alley: 'market_repair_topdown.webp',
  gold_yacht_club: 'estate_factory_topdown.webp',
  shanghai_club: 'shanghai_club_topdown.webp',
  royal_club: 'royal_club_topdown.webp',
  black_gold_lounge: 'black_gold_lounge_topdown.webp',
  silk_club: 'silk_club_topdown.webp',
  tian_bath: 'tian_bath_topdown.webp',
  river_inn: 'river_inn_topdown.webp',
  joy_ktv: 'joy_ktv_topdown.webp',
  moulin_rouge: 'moulin_rouge_topdown.webp',
  east_club: 'east_club_topdown.webp',
  arcade: 'arcade_topdown.webp',
  feiyu_cafe: 'feiyu_cafe_topdown.webp',
  star_net: 'star_net_topdown.webp',
  jinzu_spa: 'jinzu_spa_topdown.webp',
  kangle_spa: 'kangle_spa_topdown.webp',
  yuzhi_spa: 'yuzhi_spa_topdown.webp',
  starlight_stream: 'starlight_stream_topdown.webp',
  fashion_hair: 'fashion_hair_topdown.webp',
  fingertip_nails: 'fingertip_nails_topdown.webp',
  fashion_clothes: 'fashion_clothes_topdown.webp',
  lulu_pilates: 'lulu_pilates_topdown.webp',
  flower_shop: 'flower_shop_topdown.webp',
  jinjie_square: 'jinjie_square_topdown.webp',
  west_convenience: 'west_convenience_topdown.webp',
  hospital_street: 'hospital_street_topdown.webp',
  west_apartment: 'west_apartment_topdown.webp',
  old_cotton_mill: 'old_cotton_mill_topdown.webp',
  workers_dorm: 'workers_dorm_topdown.webp',
  night_market: 'night_market_topdown.webp',
  old_wet_market: 'old_wet_market_topdown.webp',
  industrial_food: 'industrial_food_topdown.webp',
  north_market: 'north_market_topdown.webp',
  wholesale_market: 'wholesale_market_topdown.webp',
  xihe_fair: 'xihe_fair_topdown.webp',
  xihe_repair: 'xihe_repair_topdown.webp',
  east_parcels: 'east_parcels_topdown.webp',
  truck_yard: 'truck_yard_topdown.webp',
  hongda_factory: 'hongda_factory_topdown.webp',
  nangang_orchard: 'nangang_orchard_topdown.webp',
  textile_shop: 'textile_shop_topdown.webp',
});

export const BUILDING_FLOOR_COUNTS = Object.freeze({
  // 1层真实单层格局（14栋）
  bridge_north: 1,
  west_apartment: 1,
  old_cotton_mill: 1,
  workers_dorm: 1,
  yunding_mansions: 1,
  night_market: 1,
  old_wet_market: 1,
  north_market: 1,
  wholesale_market: 1,
  xihe_fair: 1,
  west_convenience: 1,
  hospital_street: 1,
  industrial_food: 1,
  east_parcels: 1,
  // 2层真实格局（19栋：1F营业/工坊 + 2F阁楼/雅间/私密套房）
  mixue_gate: 2,
  flower_shop: 2,
  jinjie_square: 2,
  photo_studio: 2,
  starlight_stream: 2,
  fashion_hair: 2,
  fingertip_nails: 2,
  fashion_clothes: 2,
  lulu_pilates: 2,
  arcade: 2,
  net_cafe: 2,
  feiyu_cafe: 2,
  star_net: 2,
  repair_alley: 2,
  xihe_repair: 2,
  hongda_factory: 2,
  textile_shop: 2,
  truck_yard: 2,
  nangang_orchard: 2,
  // 3层真实多层大场（20栋：1F大厅 + 2F VIP包厢 + 3F 老板私密暗室/顶层套房）
  billiard_hall: 3,
  emerald_villas: 3,
  golden_years: 3,
  joy_ktv: 3,
  moulin_rouge: 3,
  shanghai_club: 3,
  paris_bar: 3,
  royal_club: 3,
  east_club: 3,
  jazz_bar: 3,
  black_gold_lounge: 3,
  river_inn: 3,
  longteng_spa: 3,
  jinzu_spa: 3,
  kangle_spa: 3,
  yuzhi_spa: 3,
  silk_club: 3,
  tian_bath: 3,
  jinshui_resort: 3,
  gold_yacht_club: 3,
});

export function getBuildingFloorCount(buildingId) {
  const k = String(buildingId || '').trim();
  return BUILDING_FLOOR_COUNTS[k] || 3;
}

/**
 * 分楼层独立 2K 90° 俯视图全量映射（53 栋建筑 × 全部 112 层已 100% 独立成图，零重复复用！）
 */
export const UNIQUE_FLOOR_PLAN_FILES = Object.freeze({
  'billiard_hall::1F': 'billiard_hall_1f_topdown.webp',
  'billiard_hall::2F': 'billiard_2f_topdown.webp',
  'billiard_hall::3F': 'billiard_hall_3f_topdown.webp',
  'emerald_villas::1F': 'villa_topdown.webp',
  'emerald_villas::2F': 'emerald_villas_2f_topdown.webp',
  'emerald_villas::3F': 'emerald_villas_3f_topdown.webp',
  'paris_bar::1F': 'nightclub_topdown.webp',
  'paris_bar::2F': 'paris_bar_2f_topdown.webp',
  'paris_bar::3F': 'paris_bar_3f_topdown.webp',
  'longteng_spa::1F': 'spa_topdown.webp',
  'longteng_spa::2F': 'longteng_spa_2f_topdown.webp',
  'longteng_spa::3F': 'longteng_spa_3f_topdown.webp',
  'golden_years::1F': 'ktv_topdown.webp',
  'golden_years::2F': 'golden_years_2f_topdown.webp',
  'golden_years::3F': 'golden_years_3f_topdown.webp',
  'joy_ktv::1F': 'joy_ktv_topdown.webp',
  'joy_ktv::2F': 'joy_ktv_2f_topdown.webp',
  'joy_ktv::3F': 'joy_ktv_3f_topdown.webp',
  'moulin_rouge::1F': 'moulin_rouge_topdown.webp',
  'moulin_rouge::2F': 'moulin_rouge_2f_topdown.webp',
  'moulin_rouge::3F': 'moulin_rouge_3f_topdown.webp',
  'shanghai_club::1F': 'shanghai_club_topdown.webp',
  'shanghai_club::2F': 'shanghai_club_2f_topdown.webp',
  'shanghai_club::3F': 'shanghai_club_3f_topdown.webp',
  'royal_club::1F': 'royal_club_topdown.webp',
  'royal_club::2F': 'royal_club_2f_topdown.webp',
  'royal_club::3F': 'royal_club_3f_topdown.webp',
  'east_club::1F': 'east_club_topdown.webp',
  'east_club::2F': 'east_club_2f_topdown.webp',
  'east_club::3F': 'east_club_3f_topdown.webp',
  'jazz_bar::1F': 'jazz_cigar_topdown.webp',
  'jazz_bar::2F': 'jazz_bar_2f_topdown.webp',
  'jazz_bar::3F': 'jazz_bar_3f_topdown.webp',
  'black_gold_lounge::1F': 'black_gold_lounge_topdown.webp',
  'black_gold_lounge::2F': 'black_gold_lounge_2f_topdown.webp',
  'black_gold_lounge::3F': 'black_gold_lounge_3f_topdown.webp',
  'river_inn::1F': 'river_inn_topdown.webp',
  'river_inn::2F': 'river_inn_2f_topdown.webp',
  'river_inn::3F': 'river_inn_3f_topdown.webp',
  'jinzu_spa::1F': 'jinzu_spa_topdown.webp',
  'jinzu_spa::2F': 'jinzu_spa_2f_topdown.webp',
  'jinzu_spa::3F': 'jinzu_spa_3f_topdown.webp',
  'kangle_spa::1F': 'kangle_spa_topdown.webp',
  'kangle_spa::2F': 'kangle_spa_2f_topdown.webp',
  'kangle_spa::3F': 'kangle_spa_3f_topdown.webp',
  'yuzhi_spa::1F': 'yuzhi_spa_topdown.webp',
  'yuzhi_spa::2F': 'yuzhi_spa_2f_topdown.webp',
  'yuzhi_spa::3F': 'yuzhi_spa_3f_topdown.webp',
  'silk_club::1F': 'silk_club_topdown.webp',
  'silk_club::2F': 'silk_club_2f_topdown.webp',
  'silk_club::3F': 'silk_club_3f_topdown.webp',
  'tian_bath::1F': 'tian_bath_topdown.webp',
  'tian_bath::2F': 'tian_bath_2f_topdown.webp',
  'tian_bath::3F': 'tian_bath_3f_topdown.webp',
  'jinshui_resort::1F': 'hotspring_bath_topdown.webp',
  'jinshui_resort::2F': 'jinshui_resort_2f_topdown.webp',
  'jinshui_resort::3F': 'jinshui_resort_3f_topdown.webp',
  'gold_yacht_club::1F': 'estate_factory_topdown.webp',
  'gold_yacht_club::2F': 'gold_yacht_club_2f_topdown.webp',
  'gold_yacht_club::3F': 'gold_yacht_club_3f_topdown.webp',
  'net_cafe::1F': 'esports_arcade_topdown.webp',
  'net_cafe::2F': 'net_cafe_2f_topdown.webp',
  'feiyu_cafe::1F': 'feiyu_cafe_topdown.webp',
  'feiyu_cafe::2F': 'feiyu_cafe_2f_topdown.webp',
  'star_net::1F': 'star_net_topdown.webp',
  'star_net::2F': 'star_net_2f_topdown.webp',
  'arcade::1F': 'arcade_topdown.webp',
  'arcade::2F': 'arcade_2f_topdown.webp',
  'photo_studio::1F': 'studio_beauty_topdown.webp',
  'photo_studio::2F': 'photo_studio_2f_topdown.webp',
  'starlight_stream::1F': 'starlight_stream_topdown.webp',
  'starlight_stream::2F': 'starlight_stream_2f_topdown.webp',
  'fashion_hair::1F': 'fashion_hair_topdown.webp',
  'fashion_hair::2F': 'fashion_hair_2f_topdown.webp',
  'fingertip_nails::1F': 'fingertip_nails_topdown.webp',
  'fingertip_nails::2F': 'fingertip_nails_2f_topdown.webp',
  'fashion_clothes::1F': 'fashion_clothes_topdown.webp',
  'fashion_clothes::2F': 'fashion_clothes_2f_topdown.webp',
  'lulu_pilates::1F': 'lulu_pilates_topdown.webp',
  'lulu_pilates::2F': 'lulu_pilates_2f_topdown.webp',
  'mixue_gate::1F': 'cafe_shop_topdown.webp',
  'mixue_gate::2F': 'mixue_gate_2f_topdown.webp',
  'flower_shop::1F': 'flower_shop_topdown.webp',
  'flower_shop::2F': 'flower_shop_2f_topdown.webp',
  'jinjie_square::1F': 'jinjie_square_topdown.webp',
  'jinjie_square::2F': 'jinjie_square_2f_topdown.webp',
  'repair_alley::1F': 'market_repair_topdown.webp',
  'repair_alley::2F': 'repair_alley_2f_topdown.webp',
  'xihe_repair::1F': 'xihe_repair_topdown.webp',
  'xihe_repair::2F': 'xihe_repair_2f_topdown.webp',
  'hongda_factory::1F': 'hongda_factory_topdown.webp',
  'hongda_factory::2F': 'hongda_factory_2f_topdown.webp',
  'textile_shop::1F': 'textile_shop_topdown.webp',
  'textile_shop::2F': 'textile_shop_2f_topdown.webp',
  'truck_yard::1F': 'truck_yard_topdown.webp',
  'truck_yard::2F': 'truck_yard_2f_topdown.webp',
  'nangang_orchard::1F': 'nangang_orchard_topdown.webp',
  'nangang_orchard::2F': 'nangang_orchard_2f_topdown.webp',
});

export function resolveBuildingFloorTopdownUrl(buildingId, floorId = '1F', customPreset = '') {
  const bid = String(buildingId || '').trim();
  const fid = String(floorId || '1F').trim();
  const exact = UNIQUE_FLOOR_PLAN_FILES[`${bid}::${fid}`];
  if (exact) return relInteriorImg(exact);
  return resolveBuildingTopdownFloorplan(bid, customPreset).url;
}

export function resolveArchetypeTopdownUrl(archetype = 'billiard') {
  const meta = INTERIOR_ARCHETYPE_META[archetype] || INTERIOR_ARCHETYPE_META.billiard;
  return relInteriorImg(meta.file);
}

export function formatYuanPrice(amount) {
  const n = Number(amount) || 0;
  if (n <= 0) return '面议';
  if (n >= 10000) {
    const wan = n / 10000;
    return `¥${Number.isInteger(wan) ? wan : wan.toFixed(1)}万`;
  }
  return `¥${n.toLocaleString('en-US')}`;
}

/**
 * 全部 53 处官方可买断物业完整索引（严格对应 v6.0 Zod assetTypes）
 * locationId 与地图建筑 ID 一一对应
 */
export const OFFICIAL_PURCHASABLE_PROPERTIES = Object.freeze([
  // === 住宅类（6处） ===
  { assetKey: 'room', id: 'bridge_north', propertyName: '桥北单间', locationName: '桥北老小区', price: 188000, rentMin: 480, rentMax: 760, business: false, archetype: 'apartment_inn', zone: 'north', icon: '🏘️', x: 38, y: 35, hoursMode: '24h' },
  { assetKey: 'west_apartment', id: 'west_apartment', propertyName: '锦西公寓住宅', locationName: '锦西公寓', price: 638000, business: false, archetype: 'apartment_inn', zone: 'outer', icon: '🏢', x: 16, y: 78, hoursMode: '24h', tagline: '城西新区网红电梯单身公寓，私密刷卡进出' },
  { assetKey: 'old_cotton_mill', id: 'old_cotton_mill', propertyName: '老棉纺厂家属区住宅', locationName: '老棉纺厂家属区', price: 338000, business: false, archetype: 'apartment_inn', zone: 'old', icon: '🧱', x: 24, y: 63, hoursMode: '24h', tagline: '老城红砖家属院与怀旧茶馆，静谧幽深' },
  { assetKey: 'workers_dorm', id: 'workers_dorm', propertyName: '南园员工宿舍居住单元', locationName: '南园员工宿舍', price: 128000, business: false, archetype: 'apartment_inn', zone: 'outer', icon: '🛌', x: 43, y: 84, hoursMode: '24h', tagline: '紧挨电子厂与制衣车间的厂妹群居宿舍单元' },
  { assetKey: 'flat', id: 'yunding_mansions', propertyName: '云顶江景壹号大平层', locationName: '云顶江景壹号', price: 5800000, rentMin: 2800, rentMax: 5000, business: false, archetype: 'yunding', zone: 'resort_bay', icon: '🏙️', x: 11, y: 56, hoursMode: '24h' },
  { assetKey: 'villa', id: 'emerald_villas', propertyName: '翡翠湾独栋豪宅别墅', locationName: '翡翠湾独栋别墅群', price: 9800000, rentMin: 8000, rentMax: 20000, business: false, archetype: 'villa', zone: 'resort_bay', icon: '🏰', x: 24, y: 20, hoursMode: '24h', tagline: '金水湾临湖独栋泳池豪宅，全县顶流身份象征' },

  // === 夜场娱乐 / KTV / 台球 / 酒吧 / 会所（11处） ===
  { assetKey: 'booth', id: 'billiard_hall', propertyName: '皇冠台球厅小间', locationName: '皇冠台球厅', price: 298000, rentMin: 700, rentMax: 980, business: true, archetype: 'billiard', zone: 'old', icon: '🎱', x: 36, y: 58, hoursMode: 'night' },
  { assetKey: 'golden_years', id: 'golden_years', propertyName: '金色年华KTV', locationName: '金色年华KTV', price: 3680000, business: true, archetype: 'ktv', zone: 'old', icon: '🎤', x: 22, y: 57, hoursMode: 'night' },
  { assetKey: 'joy_ktv', id: 'joy_ktv', propertyName: '欢乐迪量贩KTV', locationName: '欢乐迪量贩KTV', price: 2680000, business: true, archetype: 'ktv', zone: 'old', icon: '🎶', x: 18, y: 60, hoursMode: 'night', tagline: '老城年轻人聚会量贩KTV，平价包房通宵嗨唱' },
  { assetKey: 'moulin_rouge', id: 'moulin_rouge', propertyName: '红磨坊KTV', locationName: '红磨坊KTV', price: 4380000, business: true, archetype: 'ktv', zone: 'old', icon: '💃', x: 14, y: 67, hoursMode: 'night', tagline: '老城暗红招牌老牌商务KTV，霓虹迷离酒水畅销' },
  { assetKey: 'shanghai_club', id: 'shanghai_club', propertyName: '夜上海娱乐城', locationName: '夜上海娱乐城', price: 7800000, business: true, archetype: 'nightclub', zone: 'river', icon: '🌃', x: 54, y: 49, hoursMode: 'night', tagline: '滨河地标级大型霓虹娱乐城，卡座与演艺大厅彻夜不眠' },
  { assetKey: 'paris_bar', id: 'paris_bar', propertyName: '夜巴黎酒吧', locationName: '夜巴黎酒吧', price: 2980000, business: true, archetype: 'nightclub', zone: 'river', icon: '🥂', x: 51, y: 53, hoursMode: 'night' },
  { assetKey: 'royal_club', id: 'royal_club', propertyName: '皇家商务会所', locationName: '皇家商务会所', price: 11800000, business: true, archetype: 'nightclub', zone: 'river', icon: '👑', x: 66, y: 48, hoursMode: 'night', tagline: '滨河最顶格商务会所，包厢隔音严密、非熟客不进' },
  { assetKey: 'east_club', id: 'east_club', propertyName: '东方休闲会所', locationName: '东方休闲会所', price: 4680000, business: true, archetype: 'nightclub', zone: 'river', icon: '🏮', x: 72, y: 49, hoursMode: 'night', tagline: '滨河东段大型休闲会所，棋牌酒水与私密包间齐全' },
  { assetKey: 'jazz_bar', id: 'jazz_bar', propertyName: '夜色爵士清吧', locationName: '夜色爵士清吧', price: 2180000, business: true, archetype: 'jazz_cigar', zone: 'river', icon: '🎷', x: 44, y: 53, hoursMode: 'night' },
  { assetKey: 'black_gold_lounge', id: 'black_gold_lounge', propertyName: '黑金私享雪茄会所', locationName: '黑金私享雪茄会所', price: 10800000, business: true, archetype: 'jazz_cigar', zone: 'resort_bay', icon: '🥃', x: 19, y: 38, hoursMode: 'night' },
  { assetKey: 'river_inn', id: 'river_inn', propertyName: '临江旅舍', locationName: '临江旅舍', price: 3280000, business: true, archetype: 'apartment_inn', zone: 'river', icon: '🏨', x: 55, y: 57, hoursMode: '24h' },

  // === 足疗 / 丝足 / 洗浴 / 温泉（7处） ===
  { assetKey: 'longteng_spa', id: 'longteng_spa', propertyName: '龙腾足疗', locationName: '龙腾足疗', price: 1680000, business: true, archetype: 'spa', zone: 'river', icon: '🛋️', x: 58, y: 53, hoursMode: 'spa' },
  { assetKey: 'jinzu_spa', id: 'jinzu_spa', propertyName: '金足阁养生馆', locationName: '金足阁养生馆', price: 1380000, business: true, archetype: 'spa', zone: 'river', icon: '🪷', x: 64, y: 51, hoursMode: 'spa', tagline: '滨河新中式暖光养生足道，单间影院配精油推拿' },
  { assetKey: 'kangle_spa', id: 'kangle_spa', propertyName: '康乐足道', locationName: '康乐足道', price: 980000, business: true, archetype: 'spa', zone: 'river', icon: '🦶', x: 69, y: 51, hoursMode: 'spa', tagline: '性价比极高的老牌滨河足道馆，晚班熟客络绎不绝' },
  { assetKey: 'yuzhi_spa', id: 'yuzhi_spa', propertyName: '御指轩按摩店', locationName: '御指轩按摩店', price: 680000, business: true, archetype: 'spa', zone: 'river', icon: '🕯️', x: 60, y: 59, hoursMode: 'spa', tagline: '粉灯巷口幽静手法按摩小店，单人隔间私密安静' },
  { assetKey: 'silk_club', id: 'silk_club', propertyName: '丝足会馆', locationName: '丝足会馆', price: 1980000, business: true, archetype: 'spa', zone: 'river', icon: '👠', x: 62, y: 56, hoursMode: 'spa' },
  { assetKey: 'tian_bath', id: 'tian_bath', propertyName: '天上人间洗浴中心', locationName: '天上人间洗浴中心', price: 6380000, business: true, archetype: 'hotspring_bath', zone: 'river', icon: '♨️', x: 65, y: 53, hoursMode: '24h' },
  { assetKey: 'jinshui_resort', id: 'jinshui_resort', propertyName: '金水湾半山温泉度假村', locationName: '金水湾半山温泉度假村', price: 36800000, business: true, archetype: 'hotspring_bath', zone: 'resort_bay', icon: '🌴', x: 15, y: 29, hoursMode: 'spa' },

  // === 网咖 / 电玩城（4处） ===
  { assetKey: 'net_cafe', id: 'net_cafe', propertyName: '零点网咖', locationName: '零点电竞网咖', price: 1480000, business: true, archetype: 'esports_arcade', zone: 'old', icon: '🖥️', x: 32, y: 65, hoursMode: '24h' },
  { assetKey: 'feiyu_cafe', id: 'feiyu_cafe', propertyName: '飞宇网咖', locationName: '飞宇网咖', price: 1080000, business: true, archetype: 'esports_arcade', zone: 'gold', icon: '🖱️', x: 49, y: 54, hoursMode: '24h', tagline: '金街通宵开黑据点，双人情侣卡座与电竞包间抢手' },
  { assetKey: 'star_net', id: 'star_net', propertyName: '星际网络会所', locationName: '星际网络会所', price: 1980000, business: true, archetype: 'esports_arcade', zone: 'gold', icon: '👾', x: 53, y: 55, hoursMode: '24h', tagline: '高配4090旗舰电竞会所，带水吧与独立私密开黑套间' },
  { assetKey: 'arcade', id: 'arcade', propertyName: '大玩家电玩城', locationName: '大玩家电玩城', price: 1580000, business: true, archetype: 'esports_arcade', zone: 'gold', icon: '🕹️', x: 52, y: 58, hoursMode: 'day' },

  // === 摄影 / 直播 / 美妆美发穿搭 / 普拉提（6处） ===
  { assetKey: 'photo_studio', id: 'photo_studio', propertyName: '青禾照相馆', locationName: '青禾照相馆', price: 738000, business: true, archetype: 'studio_beauty', zone: 'gold', icon: '📸', x: 45, y: 66, hoursMode: 'day' },
  { assetKey: 'starlight_stream', id: 'starlight_stream', propertyName: '星光直播工作室', locationName: '星光直播工作室', price: 780000, business: true, archetype: 'studio_beauty', zone: 'old', icon: '📱', x: 21, y: 69, hoursMode: 'night', tagline: '老城网红直播孵化间，环形灯阵与多主题换装间一应俱全' },
  { assetKey: 'fashion_hair', id: 'fashion_hair', propertyName: '时尚造型美发店', locationName: '时尚造型与雅韵琴行', price: 568000, business: true, archetype: 'studio_beauty', zone: 'gold', icon: '🎻', x: 56, y: 65, hoursMode: 'day' },
  { assetKey: 'fingertip_nails', id: 'fingertip_nails', propertyName: '指尖艺术美甲店', locationName: '指尖艺术美甲店', price: 338000, business: true, archetype: 'studio_beauty', zone: 'gold', icon: '💅', x: 43, y: 63, hoursMode: 'day', tagline: '金街粉嫩氛围美甲美睫店，精神小妹做穿戴甲必打卡' },
  { assetKey: 'fashion_clothes', id: 'fashion_clothes', propertyName: '潮流前线服装店', locationName: '潮流前线服装店', price: 598000, business: true, archetype: 'studio_beauty', zone: 'gold', icon: '👗', x: 48, y: 65, hoursMode: 'day', tagline: '辣妹热裤、JK短裙与超薄黑丝爆款潮流买手店，带大试衣镜间' },
  { assetKey: 'lulu_pilates', id: 'lulu_pilates', propertyName: '云端空中普拉提会馆', locationName: '云端空中普拉提会馆', price: 2680000, business: true, archetype: 'studio_beauty', zone: 'resort_bay', icon: '🧘', x: 29, y: 27, hoursMode: 'day', tagline: '金水湾落地窗空中瑜伽与普拉提私教会馆，辣妈名媛聚集地' },

  // === 奶茶 / 花店 / 便利店 / 餐饮商铺（6处） ===
  { assetKey: 'mixue_gate', id: 'mixue_gate', propertyName: '金街奶茶店', locationName: '金街奶茶店', price: 498000, business: true, archetype: 'cafe_shop', zone: 'gold', icon: '🧋', x: 47, y: 62, hoursMode: 'day' },
  { assetKey: 'flower_shop', id: 'flower_shop', propertyName: '沿街栀子花店', locationName: '沿街栀子花店', price: 368000, business: true, archetype: 'cafe_shop', zone: 'gold', icon: '💐', x: 52, y: 68, hoursMode: 'day', tagline: '金街转角香氛花艺铺，买花约会与二楼花房小憩绝佳' },
  { assetKey: 'jinjie_square', id: 'jinjie_square', propertyName: '金街商贸广场铺面', locationName: '金街商贸广场', price: 1680000, business: true, archetype: 'cafe_shop', zone: 'gold', icon: '🛍️', x: 37, y: 59, hoursMode: 'day', tagline: '金街核心临街双层旺铺，人流量全县数一数二' },
  { assetKey: 'west_convenience', id: 'west_convenience', propertyName: '西环24小时便利店', locationName: '西环24小时便利店', price: 618000, business: true, archetype: 'cafe_shop', zone: 'outer', icon: '🏪', x: 18, y: 86, hoursMode: '24h', tagline: '城西新区不打烊暖光便利店，深夜关东煮与补给站' },
  { assetKey: 'hospital_street', id: 'hospital_street', propertyName: '医院后街便民铺', locationName: '医院后街便民巷', price: 528000, business: true, archetype: 'cafe_shop', zone: 'outer', icon: '💊', x: 91, y: 31, hoursMode: '24h', tagline: '人民医院后街24小时便民旺铺，水果汤粥与日用品稳定现金流' },
  { assetKey: 'industrial_food', id: 'industrial_food', propertyName: '南园工人饭街餐铺', locationName: '南园工人饭街', price: 468000, business: true, archetype: 'cafe_shop', zone: 'outer', icon: '🍜', x: 59, y: 82, hoursMode: 'day', tagline: '城南园区换班铁板炒粉与夜宵餐铺，两班倒客源不断' },

  // === 夜市 / 早市 / 集市 / 修理铺（7处） ===
  { assetKey: 'stall', id: 'night_market', propertyName: '解放路夜市摊位', locationName: '解放路鬼火夜市', price: 108000, rentMin: 450, rentMax: 680, business: true, archetype: 'market_repair', zone: 'old', icon: '🍢', x: 28, y: 60, hoursMode: 'night' },
  { assetKey: 'old_wet_market', id: 'old_wet_market', propertyName: '解放路早市固定摊位', locationName: '解放路早市', price: 88000, business: true, archetype: 'market_repair', zone: 'old', icon: '🥟', x: 25, y: 55, hoursMode: 'morning', tagline: '清晨烟火最旺的老城早市摊位，胡辣汤煎饼稳定进项' },
  { assetKey: 'repair_alley', id: 'repair_alley', propertyName: '同兴修车巷铺面', locationName: '同兴修车巷', price: 388000, business: true, archetype: 'market_repair', zone: 'old', icon: '🔧', x: 20, y: 66, hoursMode: 'day' },
  { assetKey: 'north_market', id: 'north_market', propertyName: '桥北农贸市场铺面', locationName: '桥北农贸市场', price: 328000, business: true, archetype: 'market_repair', zone: 'north', icon: '🥬', x: 27, y: 31, hoursMode: 'morning', tagline: '桥北居民区核心菜场固定铺面，人妻少妇买菜必经之地' },
  { assetKey: 'wholesale_market', id: 'wholesale_market', propertyName: '东郊蔬果批发市场档口', locationName: '东郊蔬果批发市场', price: 780000, business: true, archetype: 'market_repair', zone: 'outer', icon: '🚚', x: 93, y: 64, hoursMode: 'morning', tagline: '城东大型蔬果批发集散档口，走量大回款快' },
  { assetKey: 'xihe_fair', id: 'xihe_fair', propertyName: '西河老集固定摊位', locationName: '西河老集', price: 68000, business: true, archetype: 'market_repair', zone: 'outer', icon: '🎪', x: 6, y: 40, hoursMode: 'morning', tagline: '西河古镇逢集必挤的起手最低门槛实惠摊位' },
  { assetKey: 'xihe_repair', id: 'xihe_repair', propertyName: '西河综合修理铺', locationName: '西河综合修理铺', price: 288000, business: true, archetype: 'market_repair', zone: 'outer', icon: '🔩', x: 9, y: 45, hoursMode: 'day', tagline: '西河镇口电驴农机综合修理铺，二楼带清爽住人小阁楼' },

  // === 大型产业厂房 / 物流基地 / 游艇会所 / 果园（6处） ===
  { assetKey: 'hongda_factory', id: 'hongda_factory', propertyName: '宏达电子厂厂房', locationName: '宏达电子厂', price: 18800000, business: true, archetype: 'estate_factory', zone: 'outer', icon: '🏭', x: 50, y: 80, hoursMode: '24h', tagline: '城南产业园龙头电子厂，千人流水线与老板顶层总控套间' },
  { assetKey: 'textile_shop', id: 'textile_shop', propertyName: '兴南制衣车间', locationName: '兴南制衣车间', price: 3280000, business: true, archetype: 'estate_factory', zone: 'outer', icon: '🧵', x: 44, y: 78, hoursMode: 'day', tagline: '城南女工最多的时尚女装制衣车间，打样室与休息间齐全' },
  { assetKey: 'east_parcels', id: 'east_parcels', propertyName: '东郊快递集包场', locationName: '东郊快递集包场', price: 4280000, business: true, archetype: 'estate_factory', zone: 'outer', icon: '📦', x: 91, y: 71, hoursMode: '24h', tagline: '全县电商件分拨中心，日吞吐数万单的现金奶牛' },
  { assetKey: 'truck_yard', id: 'truck_yard', propertyName: '东郊货运停车场经营区', locationName: '东郊货运停车场', price: 5280000, business: true, archetype: 'estate_factory', zone: 'outer', icon: '🚛', x: 87, y: 75, hoursMode: '24h', tagline: '城东高速口大型重卡物流泊位与司机综合服务楼' },
  { assetKey: 'gold_yacht_club', id: 'gold_yacht_club', propertyName: '金水湾游艇与马术俱乐部', locationName: '金水湾游艇与马术俱乐部', price: 46800000, business: true, archetype: 'estate_factory', zone: 'resort_bay', icon: '⛵', x: 9, y: 31, hoursMode: 'day', tagline: '金河县最顶奢水上码头游艇会与私人马术庄园' },
  { assetKey: 'nangang_orchard', id: 'nangang_orchard', propertyName: '岭脚果园经营场地', locationName: '岭脚果园', price: 1180000, business: true, archetype: 'estate_factory', zone: 'outer', icon: '🍑', x: 69, y: 90, hoursMode: 'day', tagline: '南岗青山脚下蜜桃生态庄园与木屋民宿，清幽避世' },
]);

const PURCHASABLE_BY_LOCATION = new Map(OFFICIAL_PURCHASABLE_PROPERTIES.map((p) => [p.id, p]));
const PURCHASABLE_BY_ASSET_KEY = new Map(OFFICIAL_PURCHASABLE_PROPERTIES.map((p) => [p.assetKey, p]));

export function getPurchasablePropertyByLocation(locationId) {
  return PURCHASABLE_BY_LOCATION.get(String(locationId || '').trim()) || null;
}

export function getPurchasablePropertyByAssetKey(assetKey) {
  return PURCHASABLE_BY_ASSET_KEY.get(String(assetKey || '').trim()) || null;
}

export function resolveBuildingTopdownFloorplan(buildingId, customPreset = '') {
  const uniqueFile = UNIQUE_BUILDING_FLOORPLAN_FILES[String(buildingId || '').trim()];
  const prop = getPurchasablePropertyByLocation(buildingId);
  if (prop) {
    return {
      archetype: prop.archetype,
      themeId: INTERIOR_ARCHETYPE_META[prop.archetype]?.themeId || 'neon_crimson',
      url: uniqueFile ? relInteriorImg(uniqueFile) : resolveArchetypeTopdownUrl(prop.archetype),
      label: prop.propertyName || INTERIOR_ARCHETYPE_META[prop.archetype]?.label || '写实室内平面图',
      isUnique: Boolean(uniqueFile),
    };
  }
  const presetMap = {
    nightclub: 'nightclub',
    apartment: 'yunding',
    spa: 'spa',
    shop: 'cafe_shop',
    studio: 'studio_beauty',
  };
  const arch = presetMap[customPreset] || 'billiard';
  return {
    archetype: arch,
    themeId: INTERIOR_ARCHETYPE_META[arch]?.themeId || 'neon_crimson',
    url: uniqueFile ? relInteriorImg(uniqueFile) : resolveArchetypeTopdownUrl(arch),
    label: INTERIOR_ARCHETYPE_META[arch]?.label || '写实室内平面图',
    isUnique: Boolean(uniqueFile),
  };
}
