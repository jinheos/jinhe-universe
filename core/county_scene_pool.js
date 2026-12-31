/**
 * 金河县 · 全 74 处地点实景图池（融合 Google Flow 2K 真人实拍图 + v5.5 九号机全部 74 处实景图）
 * 支持按 location_id 精确命中、按中文地点名模糊匹配，以及同地点多图随机/顺次抽图。
 */

import { resolvePluginAssetUrl } from './v3_contracts.js';

function relAsset(p) {
  return resolvePluginAssetUrl(p);
}

export const COUNTY_FLOW_LIVE_POOLS = Object.freeze({
  night_market: Object.freeze([
    '../assets/scenes/county_nightmarket.webp',
    '../assets/scenes/county_nightmarket_2.webp',
    '../assets/scenes/county_nightmarket_3.webp',
  ]),
  billiard_hall: Object.freeze([
    '../assets/scenes/county_billiards.webp',
    '../assets/scenes/county_billiards_2.webp',
  ]),
  paris_bar: Object.freeze([
    '../assets/scenes/county_bar_paris.webp',
    '../assets/scenes/county_bar_paris_2.webp',
  ]),
  longteng_spa: Object.freeze([
    '../assets/scenes/county_spa_lounge.webp',
  ]),
  yunding_mansions: Object.freeze([
    '../assets/scenes/visit_river_suite.webp',
  ]),
  jinshui_resort: Object.freeze([
    '../assets/scenes/visit_river_suite.webp',
  ]),
  bridge_north: Object.freeze([
    '../assets/scenes/diary_midnight_bedroom.webp',
  ]),
});

export function getDiaryBackdropUrl() {
  return relAsset('../assets/scenes/diary_midnight_bedroom.webp');
}

export function getPrivateVisitBackdropUrl() {
  return relAsset('../assets/scenes/visit_river_suite.webp');
}

export const COUNTY_V55_LOCATION_SCENES = Object.freeze({
  "night_market": {
    "url": relAsset('../assets/scenes/county_nightmarket.webp'),
    "name": "解放路夜市"
  },
  "billiard_hall": {
    "url": relAsset('../assets/scenes/county_billiards.webp'),
    "name": "皇冠台球厅"
  },
  "arcade": {
    "url": "https://imgdb.io/i/aGU2NJw.png",
    "name": "大玩家电玩城"
  },
  "mixue_gate": {
    "url": "https://imgdb.io/i/bOcwG54.png",
    "name": "金街奶茶店"
  },
  "net_cafe": {
    "url": "https://imgdb.io/i/TelsCD4.png",
    "name": "零点网咖"
  },
  "bridge_north": {
    "url": relAsset('../assets/scenes/diary_midnight_bedroom.webp'),
    "name": "桥北老小区"
  },
  "county_school": {
    "url": "https://imgdb.io/i/xJpGQzU.png",
    "name": "金河实验小学与一中天桥"
  },
  "vocational_school": {
    "url": "https://imgdb.io/i/stsABEM.png",
    "name": "金河县职业技术学校"
  },
  "county_hospital": {
    "url": "https://imgdb.io/i/cZ40Ryo.png",
    "name": "金河县人民医院"
  },
  "bus_station": {
    "url": relAsset('../assets/scenes/county_nightmarket_2.webp'),
    "name": "金河县汽车客运站"
  },
  "industrial_park": {
    "url": "https://imgdb.io/i/lHnEOXM.png",
    "name": "城南园区"
  },
  "golden_years": {
    "url": "https://imgdb.io/i/gP6-Lvc.png",
    "name": "金色年华KTV"
  },
  "joy_ktv": {
    "url": "https://imgdb.io/i/VkDkl50.png",
    "name": "欢乐迪量贩KTV"
  },
  "shanghai_club": {
    "url": "https://imgdb.io/i/yhjCsL4.png",
    "name": "夜上海娱乐城"
  },
  "moulin_rouge": {
    "url": "https://imgdb.io/i/5Paeta0.png",
    "name": "红磨坊KTV"
  },
  "feiyu_cafe": {
    "url": "https://imgdb.io/i/4fW0AvE.png",
    "name": "飞宇网咖"
  },
  "star_net": {
    "url": "https://imgdb.io/i/8_91dvY.png",
    "name": "星际网络会所"
  },
  "longteng_spa": {
    "url": "https://imgdb.io/i/YEKqBFw.png",
    "name": "龙腾足疗"
  },
  "jinzu_spa": {
    "url": "https://imgdb.io/i/ayeXk9g.png",
    "name": "金足阁养生馆"
  },
  "kangle_spa": {
    "url": "https://imgdb.io/i/WL32Nn4.png",
    "name": "康乐足道"
  },
  "royal_club": {
    "url": "https://imgdb.io/i/TMCjXV8.png",
    "name": "皇家商务会所"
  },
  "east_club": {
    "url": "https://imgdb.io/i/tMjyO6g.png",
    "name": "东方休闲会所"
  },
  "paris_bar": {
    "url": "https://imgdb.io/i/ETTx66c.png",
    "name": "夜巴黎酒吧"
  },
  "yuzhi_spa": {
    "url": "https://imgdb.io/i/fL-N2SE.png",
    "name": "御指轩按摩店"
  },
  "silk_club": {
    "url": "https://imgdb.io/i/qzKAXx8.png",
    "name": "丝足会馆"
  },
  "tian_bath": {
    "url": "https://imgdb.io/i/mte5d9Q.png",
    "name": "天上人间洗浴中心"
  },
  "starlight_stream": {
    "url": "https://imgdb.io/i/bf--4xA.png",
    "name": "星光直播工作室"
  },
  "fashion_hair": {
    "url": "https://imgdb.io/i/KTnK97Q.png",
    "name": "时尚造型美发店"
  },
  "fingertip_nails": {
    "url": "https://imgdb.io/i/7oJS4sI.png",
    "name": "指尖艺术美甲店"
  },
  "fashion_clothes": {
    "url": "https://imgdb.io/i/j4tluek.png",
    "name": "潮流前线服装店"
  },
  "hongda_factory": {
    "url": "https://imgdb.io/i/uIktTJs.png",
    "name": "宏达电子厂"
  },
  "old_wet_market": {
    "url": "https://imgdb.io/i/BaOkGNg.png",
    "name": "解放路早市"
  },
  "repair_alley": {
    "url": "https://imgdb.io/i/tDLiIWU.png",
    "name": "同兴修车巷"
  },
  "night_bridge": {
    "url": "https://imgdb.io/i/b4q6so4.png",
    "name": "解放桥南桥头"
  },
  "jinjie_square": {
    "url": "https://imgdb.io/i/yPmLFKY.png",
    "name": "金街商贸广场"
  },
  "photo_studio": {
    "url": "https://imgdb.io/i/XgJSy9E.png",
    "name": "青禾照相馆"
  },
  "flower_shop": {
    "url": "https://imgdb.io/i/SMLrSE4.png",
    "name": "沿街栀子花店"
  },
  "river_walk": {
    "url": "https://imgdb.io/i/kmZaD_Y.png",
    "name": "金水河南岸步道"
  },
  "river_inn": {
    "url": "https://imgdb.io/i/7RNVNww.png",
    "name": "临江旅舍"
  },
  "north_market": {
    "url": "https://imgdb.io/i/kfl6-LA.png",
    "name": "桥北农贸市场"
  },
  "north_service": {
    "url": "https://imgdb.io/i/Z6kUlsM.png",
    "name": "桥北社区服务站"
  },
  "bridge_north_gate": {
    "url": "https://imgdb.io/i/uzGCcis.png",
    "name": "解放桥北桥头"
  },
  "county_library": {
    "url": "https://imgdb.io/i/VPtlozY.png",
    "name": "金河县图书馆"
  },
  "adult_school": {
    "url": "https://imgdb.io/i/yKn-pMc.png",
    "name": "北岸技能夜校"
  },
  "government_hall": {
    "url": "https://imgdb.io/i/mRuUc84.png",
    "name": "金河县政务服务中心"
  },
  "county_gym": {
    "url": "https://imgdb.io/i/G8X6ZGU.png",
    "name": "金河县体育馆"
  },
  "hospital_street": {
    "url": "https://imgdb.io/i/lqYqFtM.png",
    "name": "医院后街便民巷"
  },
  "bus_hub": {
    "url": "https://imgdb.io/i/b8u7fS4.png",
    "name": "东站公交枢纽"
  },
  "ride_pickup": {
    "url": "https://imgdb.io/i/JNWtPJs.png",
    "name": "东站接客广场"
  },
  "county_link_stop": {
    "url": "https://imgdb.io/i/-uyyqAs.png",
    "name": "东城城乡客运泊位"
  },
  "industrial_food": {
    "url": "https://imgdb.io/i/C7NMT78.png",
    "name": "南园工人饭街"
  },
  "textile_shop": {
    "url": "https://imgdb.io/i/5kZWluo.png",
    "name": "兴南制衣车间"
  },
  "workers_dorm": {
    "url": "https://imgdb.io/i/cRdZSug.png",
    "name": "南园员工宿舍"
  },
  "west_square": {
    "url": "https://imgdb.io/i/IpmB26c.png",
    "name": "西环邻里广场"
  },
  "west_apartment": {
    "url": "https://imgdb.io/i/pSVHcnQ.png",
    "name": "锦西公寓"
  },
  "west_sports": {
    "url": "https://imgdb.io/i/G-9wP_Y.png",
    "name": "西城青年球场"
  },
  "west_convenience": {
    "url": "https://imgdb.io/i/ymH1WCo.png",
    "name": "西环24小时便利店"
  },
  "east_parcels": {
    "url": "https://imgdb.io/i/wR_cMqs.png",
    "name": "东郊快递集包场"
  },
  "truck_yard": {
    "url": "https://imgdb.io/i/AuOpoDU.png",
    "name": "东郊货运停车场"
  },
  "wholesale_market": {
    "url": "https://imgdb.io/i/NjcGTAo.png",
    "name": "东郊蔬果批发市场"
  },
  "xihe_fair": {
    "url": "https://imgdb.io/i/PaEytOM.png",
    "name": "西河老集"
  },
  "xihe_dyke": {
    "url": "https://imgdb.io/i/ztMrmaU.png",
    "name": "西河堤渡口"
  },
  "xihe_repair": {
    "url": "https://imgdb.io/i/VJ4spw0.png",
    "name": "西河综合修理铺"
  },
  "nangang_center": {
    "url": "https://imgdb.io/i/-pl0jAA.png",
    "name": "南岗中心村"
  },
  "nangang_orchard": {
    "url": "https://imgdb.io/i/GX4AAMo.png",
    "name": "岭脚果园"
  },
  "nangang_station": {
    "url": "https://imgdb.io/i/nemyagQ.png",
    "name": "南岗镇线终点"
  },
  "old_cotton_mill": {
    "url": "https://imgdb.io/i/lhCvxOA.png",
    "name": "老棉纺厂家属区"
  },
  "jazz_bar": {
    "url": "https://imgdb.io/i/mdFjvv4.png",
    "name": "夜色爵士清吧"
  },
  "jinshui_resort": {
    "url": relAsset('../assets/scenes/visit_river_suite.webp'),
    "name": "金水湾半山温泉度假村"
  },
  "yunding_mansions": {
    "url": relAsset('../assets/scenes/visit_river_suite.webp'),
    "name": "云顶江景壹号"
  },
  "emerald_villas": {
    "url": relAsset('../assets/scenes/visit_river_suite.webp'),
    "name": "翡翠湾独栋别墅群"
  },
  "lulu_pilates": {
    "url": relAsset('../assets/scenes/county_spa_lounge.webp'),
    "name": "云端空中普拉提会馆"
  },
  "gold_yacht_club": {
    "url": relAsset('../assets/scenes/visit_river_suite.webp'),
    "name": "金水湾游艇与马术俱乐部"
  },
  "black_gold_lounge": {
    "url": relAsset('../assets/scenes/county_bar_paris_2.webp'),
    "name": "黑金私享雪茄会所"
  }
});

export function resolveCountyScenePool({ placeId = '', placeName = '' } = {}) {
  const pid = String(placeId || '').trim().toLowerCase();
  const pname = String(placeName || '').trim();
  let matchedId = '';
  if (pid && COUNTY_V55_LOCATION_SCENES[pid]) {
    matchedId = pid;
  } else if (pname) {
    for (const [id, info] of Object.entries(COUNTY_V55_LOCATION_SCENES)) {
      const nm = String(info?.name || '').trim();
      if (!nm) continue;
      if (pname === nm || pname.includes(nm) || nm.includes(pname)) {
        matchedId = id;
        break;
      }
    }
    if (!matchedId) {
      if (/台球|皇冠|球厅|桌球/.test(pname)) matchedId = 'billiard_hall';
      else if (/夜巴黎|酒吧/.test(pname)) matchedId = 'paris_bar';
      else if (/龙腾|足疗/.test(pname)) matchedId = 'longteng_spa';
      else if (/金色年华|KTV|量贩/.test(pname)) matchedId = 'golden_years';
      else if (/网咖|网吧/.test(pname)) matchedId = 'net_cafe';
      else if (/奶茶|蜜雪/.test(pname)) matchedId = 'mixue_gate';
      else if (/夜市|解放路|烧烤|烤肉|烤冷面/.test(pname)) matchedId = 'night_market';
    }
  }
  if (!matchedId) matchedId = 'night_market';

  const pool = [];
  const localList = COUNTY_FLOW_LIVE_POOLS[matchedId];
  if (Array.isArray(localList)) {
    for (const p of localList) pool.push(relAsset(p));
  }
  const v55Url = COUNTY_V55_LOCATION_SCENES[matchedId]?.url;
  if (v55Url) pool.push(v55Url);
  if (pool.length === 0) {
    pool.push(relAsset('../assets/scenes/county_nightmarket.webp'));
  }
  return { locationId: matchedId, pool };
}

export function resolveCountySceneBackdrop({ placeId = '', placeName = '', sceneSeed = 0 } = {}) {
  const { pool } = resolveCountyScenePool({ placeId, placeName });
  const idx = Math.abs(Math.trunc(Number(sceneSeed) || 0)) % pool.length;
  return pool[idx];
}

export function getCountyFallbackBackdropUrl() {
  return relAsset('../assets/scenes/county_nightmarket.webp');
}
