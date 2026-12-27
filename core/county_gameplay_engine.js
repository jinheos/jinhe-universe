/**
 * 金河宇宙 OS 7.0 · 金河县「江湖玩法联动引擎」（载具 × 改装 × 天气 × 13片区风声 × 地下黑市 × 高危行动 × 夜场淘货）
 *
 * 设计原则（绝不孤立，全链路闭环联动）：
 * 1. 100% 对齐《金河县 · 宇宙内核》的 28 款基础载具、14 款两轮/四轮改装件、8 种车漆、6 种天气、13 片区默认风声；
 * 2. 改装件真实影响座驾速度、排面、私密（>=4 解锁「移动L3车内独处」）、暗格货舱（解锁黑市走私容错与载货上限）及查车风险；
 * 3. 实时计算「交警临检概率 %」「雨天淋雨判定」「黑市浮动行情」「高危行动四阶段成功率检定」；
 * 4. 纯逻辑零 DOM，既可桥接卡内实时 __jinheUniverseEngine，也可离线独立运行与自动化回归测试。
 */

export const COUNTY_WEATHERS = Object.freeze([
  { id: 'clear_breeze', name: '微风晴夜', icon: '🌙', isRain: false, indoorBias: 0, vibe: '晚风带着河水凉意，街头霓虹倒影清晰，适合兜风压马路' },
  { id: 'humid_heat', name: '闷热夏夜', icon: '🌡️', isRain: false, indoorBias: 0.2, vibe: '柏油路留着白天的余温，夜市冰饮摊与空调包厢生意爆满' },
  { id: 'drizzle', name: '细雨微潮', icon: '🌧️', isRain: true, indoorBias: 0.7, vibe: '雨丝斜打雨棚，骑两轮会湿身贴背，有顶棚的汽车接人极加分' },
  { id: 'thunder_rain', name: '骤雨倾盆', icon: '⛈️', isRain: true, indoorBias: 0.9, vibe: '雷声闷响、街面行人稀少，交警临检减少但两轮极易淋透，适合暗市出货或进包厢避雨' },
  { id: 'river_mist', name: '金水薄雾', icon: '🌫️', isRain: false, indoorBias: 0.3, vibe: '滨河一带起了一层湿润白雾，路灯晕开光圈，天然掩护潜行与私会' },
  { id: 'cool_clear', name: '爽朗晴空', icon: '☀️', isRain: false, indoorBias: 0, vibe: '光线透亮、店铺敞开，车流人声热闹，白日巡街查车视角最清楚' },
]);

export const COUNTY_ZONE_DEFAULTS = Object.freeze({
  old: { id: 'old', name: '老城区 / 解放路夜市', short: '老城', heat: 28, prosperity: 55, nightlife: 74, alert: '夜市口常有铁骑巡查改装鬼火' },
  gold: { id: 'gold', name: '金街商圈', short: '金街', heat: 18, prosperity: 70, nightlife: 58, alert: '步行街外围摄像头密集' },
  river: { id: 'river', name: '滨河夜场带', short: '滨河', heat: 34, prosperity: 65, nightlife: 86, alert: '深夜酒驾临检与暗市线人交织' },
  north: { id: 'north', name: '桥北生活区', short: '桥北', heat: 12, prosperity: 46, nightlife: 30, alert: '老小区岔路多，适合停放落脚避风头' },
  education: { id: 'education', name: '北岸文教区', short: '文教', heat: 10, prosperity: 50, nightlife: 34, alert: '风声平稳，夜间安静' },
  civic: { id: 'civic', name: '城东公共服务区', short: '城东政务', heat: 16, prosperity: 54, nightlife: 28, alert: '紧邻交警大队与扣车场，违禁车慎入' },
  transit: { id: 'transit', name: '城东交通片区', short: '城东交通', heat: 24, prosperity: 52, nightlife: 50, alert: '客运站与高速口设卡抽查频繁' },
  south_ind: { id: 'south_ind', name: '城南产业园', short: '城南厂区', heat: 20, prosperity: 58, nightlife: 46, alert: '废旧厂房与车库暗道众多' },
  west_new: { id: 'west_new', name: '城西新区', short: '城西新区', heat: 14, prosperity: 68, nightlife: 54, alert: '新楼盘商圈整洁，车位宽敞' },
  east_logistics: { id: 'east_logistics', name: '东郊物流区', short: '东郊物流', heat: 22, prosperity: 56, nightlife: 32, alert: '夜间货车进出频繁，是黑市装卸重地' },
  west_town: { id: 'west_town', name: '西河镇', short: '西河镇', heat: 8, prosperity: 38, nightlife: 22, alert: '古镇水乡风声极松，极佳藏身地' },
  south_town: { id: 'south_town', name: '南岗镇村', short: '南岗镇', heat: 8, prosperity: 36, nightlife: 20, alert: '山路幽静，几乎无巡逻' },
  resort_bay: { id: 'resort_bay', name: '金水湾半山度假区', short: '金水湾', heat: 10, prosperity: 80, nightlife: 62, alert: '高端私密会所带，凭车牌与熟人放行' },
});

export const VEHICLE_COLORS = Object.freeze([
  '原厂色', '黑武士哑光', '珍珠白', '液态金属银', '魅影紫', '赛道红', '川崎绿', '樱花粉',
]);

export const BASE_VEHICLES = Object.freeze([
  // 步行
  { id: 'walk', brand: '双腿', name: '徒步出行', category: 'walk', type: 'walk', price: 0, defaultOwned: true, speed: 1.0, seats: 1, rainCover: false, checkRisk: 0, prestige: 0, privacy: 0, cargo: 0, note: '不被查车，钻小巷最灵活，但跨片区耗时长' },
  // 电驴 / 鬼火
  { id: 'ebike_stock', brand: '雅迪', name: '雅迪 · 冠能买菜电驴', category: 'ebike', type: 'two_wheel', price: 2200, defaultOwned: true, speed: 1.8, seats: 2, rainCover: false, checkRisk: 0, prestige: 1, privacy: 1, cargo: 1, note: '平价省心合规牌照，交警查车基本不拦' },
  { id: 'ebike_mod', brand: '九号', name: '九号 · MzMIX 改装鬼火', category: 'ebike', type: 'two_wheel', price: 6800, defaultOwned: true, speed: 2.6, seats: 2, rainCover: false, checkRisk: 3, prestige: 2, privacy: 1, cargo: 1, note: '县城精神小妹最认的标配座驾，提速拉风但高风声片区易被查改装' },
  { id: 'ebike_niu_sqi', brand: '小牛', name: '小牛 · SQi 跨骑电摩', category: 'ebike', type: 'two_wheel', price: 8999, speed: 2.7, seats: 2, rainCover: false, checkRisk: 2, prestige: 2, privacy: 1, cargo: 0, note: '科幻机甲风跨骑电摩，金街夜市停路边很出片' },
  { id: 'ebike_surron', brand: '虬龙', name: '虬龙 · 轻蜂越野电摩', category: 'ebike', type: 'two_wheel', price: 21800, speed: 3.1, seats: 2, rainCover: false, checkRisk: 3, prestige: 3, privacy: 1, cargo: 1, note: '轻量化林道越野电摩，无声提速猛，钻暗巷甩临检一绝' },
  { id: 'ebike_ninebot_e300p', brand: '九号', name: '九号 · E300P 旗舰电摩', category: 'ebike', type: 'two_wheel', price: 24999, speed: 3.4, seats: 2, rainCover: false, checkRisk: 3, prestige: 3, privacy: 1, cargo: 1, note: '三电满配县城电驴天花板，0-50仅2.5秒，后座小妹只能死死抱紧你腰' },
  // 摩托 / 机车
  { id: 'moto_cfmoto_250sr', brand: '春风', name: '春风 · 250SR 赛道版', category: 'moto', type: 'two_wheel', price: 19980, speed: 3.3, seats: 2, rainCover: false, checkRisk: 2, prestige: 3, privacy: 1, cargo: 0, note: '县城仿赛入门神车，颜值高，夜市门口约兜风成功率极高' },
  { id: 'moto_cfmoto_450sr', brand: '春风', name: '春风 · 450SR-S 单摇臂', category: 'moto', type: 'two_wheel', price: 32580, speed: 3.8, seats: 2, rainCover: false, checkRisk: 2, prestige: 4, privacy: 1, cargo: 0, note: '双缸绵密声浪配单摇臂，环南快线夜跑极拉风' },
  { id: 'moto_vespa', brand: '韦士柏', name: '韦士柏 · Sprint 150 复古踏板', category: 'moto', type: 'two_wheel', price: 34000, speed: 2.9, seats: 2, rainCover: false, checkRisk: 1, prestige: 3, privacy: 1, cargo: 1, note: '意式复古金属车身，金街奶茶店和河畔散步最受甜妹欢迎' },
  { id: 'moto_kawasaki_ninja400', brand: '川崎', name: '川崎 · Ninja 400 绿魔', category: 'moto', type: 'two_wheel', price: 49800, speed: 4.0, seats: 2, rainCover: false, checkRisk: 2, prestige: 4, privacy: 1, cargo: 0, note: '川崎绿经典进口仿赛，县城机车圈硬通货' },
  { id: 'moto_harley_883', brand: '哈雷', name: '哈雷 · Sportster 硬汉883', category: 'moto', type: 'two_wheel', price: 118000, speed: 3.7, seats: 2, rainCover: false, checkRisk: 2, prestige: 4, privacy: 1, cargo: 1, note: '美式重机低沉马蹄音，熟女和御姐最吃这套痞帅气场' },
  { id: 'moto_ducati_v4', brand: '杜卡迪', name: '杜卡迪 · Panigale V4', category: 'moto', type: 'two_wheel', price: 248000, speed: 4.8, seats: 2, rainCover: false, checkRisk: 3, prestige: 5, privacy: 1, cargo: 0, note: '意式红魔公升级超跑，停在夜巴黎门口直接成为全场焦点' },
  // 实用 / 街车 / 越野
  { id: 'used_car', brand: '五菱', name: '五菱 · 宏光 S 经典神车', category: 'economy', type: 'car', price: 26000, speed: 2.9, seats: 7, rainCover: true, checkRisk: 1, prestige: 1, privacy: 2, cargo: 3, note: '遮风挡雨7座大空间，拉货带姐妹团两不误，后排放倒能当临时小床' },
  { id: 'car_mini_ev', brand: '五菱', name: '五菱 · 宏光 MINIEV 马卡龙', category: 'economy', type: 'car', price: 32800, speed: 2.6, seats: 4, rainCover: true, checkRisk: 0, prestige: 2, privacy: 2, cargo: 1, note: '小巧呆萌巷子随便停，下雨天接小妹下班贴心又省事' },
  { id: 'car_fit', brand: '本田', name: '本田 · 飞度 GK5 平民超跑', category: 'economy', type: 'car', price: 58000, speed: 3.3, seats: 5, rainCover: true, checkRisk: 1, prestige: 2, privacy: 2, cargo: 2, note: '轻快灵活改装底子极好，县城玩车老哥最爱折腾的街车' },
  { id: 'car_civic', brand: '本田', name: '本田 · 思域 燃动版', category: 'economy', type: 'car', price: 118000, speed: 3.7, seats: 5, rainCover: true, checkRisk: 2, prestige: 3, privacy: 2, cargo: 2, note: '鬼火少年毕业座驾，改个排气低趴全县都认得' },
  { id: 'car_tank300', brand: '坦克', name: '坦克 · 300 越野版', category: 'economy', type: 'car', price: 199800, speed: 3.5, seats: 5, rainCover: true, checkRisk: 1, prestige: 4, privacy: 3, cargo: 3, note: '硬派方盒子越野，进西河古镇、竹溪露营或河滩夜泊稳如老狗' },
  // 商务 / 中级 / 新能源
  { id: 'car_passat', brand: '大众', name: '大众 · 帕萨特 380TSI 黑武士', category: 'sedan', type: 'car', price: 168000, speed: 3.8, seats: 5, rainCover: true, checkRisk: 0, prestige: 3, privacy: 3, cargo: 2, note: '县城体制与商务体面标配，低调有派头，交警基本不拦' },
  { id: 'car_accord', brand: '本田', name: '本田 · 雅阁 幻夜尊贵版', category: 'sedan', type: 'car', price: 175000, speed: 3.8, seats: 5, rainCover: true, checkRisk: 0, prestige: 3, privacy: 3, cargo: 2, note: '宽敞顺滑不张扬，接送姐姐和人妻最有安全感' },
  { id: 'car_bmw_325', brand: '宝马', name: '宝马 · 325Li 曜夜版', category: 'sedan', type: 'car', price: 288000, speed: 4.1, seats: 5, rainCover: true, checkRisk: 1, prestige: 4, privacy: 3, cargo: 2, note: '蓝天白云标配曜夜外观，夜巴黎与金街约会的绝对硬通货' },
  { id: 'car_su7', brand: '小米', name: '小米 · SU7 Max 霞光紫', category: 'sedan', type: 'car', price: 299900, speed: 4.6, seats: 5, rainCover: true, checkRisk: 1, prestige: 4, privacy: 3, cargo: 2, note: '零百2.78秒网红神车，无框车门+大屏K歌，带小妹兜风自带顶流话题' },
  { id: 'car_li_l9', brand: '理想', name: '理想 · L9 Max 移动套房', category: 'sedan', type: 'car', price: 409800, speed: 4.0, seats: 6, rainCover: true, checkRisk: 0, prestige: 4, privacy: 4, cargo: 3, note: '冰箱彩电大沙发+二排零重力与电动遮阳帘，堪称金河县最强移动套房' },
  { id: 'car_benz_e300', brand: '奔驰', name: '奔驰 · E300L 豪华立标', category: 'sedan', type: 'car', price: 468000, speed: 4.1, seats: 5, rainCover: true, checkRisk: 0, prestige: 5, privacy: 3, cargo: 2, note: '三叉星立标配64色氛围灯，县城商务与排面双重天花板' },
  // 性能 / 豪车 / 超跑
  { id: 'car_audi_a7', brand: '奥迪', name: '奥迪 · A7 Sportback 无框轿跑', category: 'luxury', type: 'car', price: 568000, speed: 4.4, seats: 4, rainCover: true, checkRisk: 1, prestige: 5, privacy: 3, cargo: 2, note: '最美大溜背配无框车门，晚风里拉风又不显暴发户' },
  { id: 'car_porsche_718', brand: '保时捷', name: '保时捷 · 718 Boxster 敞篷', category: 'luxury', type: 'car', price: 628000, speed: 4.7, seats: 2, rainCover: true, checkRisk: 1, prestige: 5, privacy: 2, cargo: 1, note: '中置后驱软顶敞篷，金水河畔吹风约会杀伤力满格' },
  { id: 'car_porsche_911', brand: '保时捷', name: '保时捷 · 911 Carrera S（精品二手）', category: 'luxury', type: 'car', price: 798000, speed: 5.0, seats: 2, rainCover: true, checkRisk: 2, prestige: 5, privacy: 2, cargo: 1, note: '经典蛙眼跑车，盘山公路飙车与顶流排面兼得' },
  { id: 'car_benz_g500', brand: '奔驰', name: '奔驰 · G500 大G（准新二手）', category: 'luxury', type: 'car', price: 888000, speed: 4.3, seats: 5, rainCover: true, checkRisk: 1, prestige: 5, privacy: 4, cargo: 3, note: '经典方盒子配V8低吼，停在金河县任何角落都是绝对焦点' },
  { id: 'car_ferrari_f8', brand: '法拉利', name: '法拉利 · 488/F8 典藏超跑', category: 'luxury', type: 'car', price: 968000, speed: 5.4, seats: 2, rainCover: true, checkRisk: 2, prestige: 5, privacy: 2, cargo: 0, note: '跃马超跑，全金河县独一份的传说级座驾，所到之处全街回头' },
]);

export const VEHICLE_MODS = Object.freeze([
  // 两轮专属改装件
  { id: 'mod_ecu_2w', name: '暴力控制器 + 满血锂电', target: 'two_wheel', slot: '动力', price: 1200, tag: '极速电控', effects: { speed: 0.6, checkRisk: 1 }, desc: '解除限速暴力拉极速，但容易引起交警注意' },
  { id: 'mod_neon_2w', name: '紫光底盘灯带 + 蓝牙低音炮', target: 'two_wheel', slot: '外观', price: 680, tag: '鬼火紫光', effects: { prestige: 1, checkRisk: 1 }, desc: '夜市炸街必备，小妹一眼就能认出你的车' },
  { id: 'mod_seat_2w', name: '加厚防滑双人阶梯坐垫', target: 'two_wheel', slot: '座舱', price: 420, tag: '贴身双座', effects: { privacy: 1 }, desc: '刹车顺势贴背，后座小妹坐着更稳更贴身' },
  { id: 'mod_exhaust_2w', name: '炸街天蝎尾段 / 声浪模拟', target: 'two_wheel', slot: '声浪', price: 1580, tag: '炸街声浪', effects: { speed: 0.3, prestige: 1, checkRisk: 2 }, desc: '一拧油门整条解放路听得见，风声紧时需小心' },
  { id: 'mod_stash_2w', name: '脚踏板液压隐藏暗格', target: 'two_wheel', slot: '暗格', price: 1800, tag: '隐藏暗格', effects: { cargo: 2 }, desc: '夹层暗格藏违禁品或秘密礼物，临检极难发现' },
  { id: 'mod_stealth_2w', name: '原厂买菜壳伪装套件', target: 'two_wheel', slot: '伪装', price: 960, tag: '低调伪装', effects: { checkRisk: -2 }, desc: '外观扮猪吃老虎，大幅降低高风声片区被拦概率' },
  // 四轮汽车专属改装件
  { id: 'mod_tint_4w', name: '全车高隐私黑膜 + 磁吸遮光帘', target: 'car', slot: '私密', price: 1600, tag: '隐私黑膜', effects: { privacy: 1 }, desc: '车外完全看不清车内，停车独处彻底防偷窥' },
  { id: 'mod_bed_4w', name: '后排一键放平充气大床垫', target: 'car', slot: '座舱', price: 880, tag: '后排大床', effects: { privacy: 1 }, desc: '河畔露营或深夜独处秒变移动大床房' },
  { id: 'mod_ambient_4w', name: '64色星空顶 + 车载调香氛围组', target: 'car', slot: '氛围', price: 2600, tag: '星空氛围', effects: { prestige: 1 }, desc: '夜晚点亮车顶星光与淡香，约会好感氛围拉满' },
  { id: 'mod_audio_4w', name: '柏林/哈曼级定制低音音响', target: 'car', slot: '音响', price: 4800, tag: '殿堂音响', effects: { prestige: 1 }, desc: '河畔兜风放慢摇或情歌，沉浸感直接拉满' },
  { id: 'mod_stage_4w', name: 'ECU 一阶特调 + 阀门排气', target: 'car', slot: '动力', price: 6800, tag: '特调排气', effects: { speed: 0.7, prestige: 1, checkRisk: 1 }, desc: '推背感暴涨，声浪随心情一键切换' },
  { id: 'mod_wrap_4w', name: '液态金属 / 黑武士改色膜', target: 'car', slot: '外观', price: 3800, tag: '改色贴膜', effects: { prestige: 1 }, desc: '整车气场脱胎换骨，停哪儿都抢眼' },
  { id: 'mod_stash_4w', name: '后备箱双层暗格 + 信号屏蔽盒', target: 'car', slot: '暗格', price: 3500, tag: '双层暗格', effects: { cargo: 2 }, desc: '黑市运货、藏匿高危物件与避查神器' },
  { id: 'mod_stealth_4w', name: '电子静音阀门 + 合规外观还原', target: 'car', slot: '伪装', price: 2200, tag: '静音避检', effects: { checkRisk: -2 }, desc: '进风声高片区一键静音低调过卡口' },
]);

export const CONTRABAND_CATALOG = Object.freeze([
  { id: 'cb_ecu_kit', name: '解限暴力电控总成', baseBuy: 1600, baseSell: 2650, risk: 2, hotZone: 'old', desc: '老城修理巷黄毛抢着要的解限黑盒，利润稳、风声低' },
  { id: 'cb_vape_pods', name: '无标走私果味烟弹（整箱）', baseBuy: 2400, baseSell: 3900, risk: 2, hotZone: 'gold', desc: '金街与夜市台球厅极好脱手，气味重需封箱' },
  { id: 'cb_liquor_case', name: '水货无税洋酒（轩尼诗/黑桃A）', baseBuy: 5800, baseSell: 9400, risk: 3, hotZone: 'river', desc: '滨河夜巴黎与会所后台高价收，查到直接扣车' },
  { id: 'cb_replica_lux', name: '高仿顶配潮奢包袋', baseBuy: 4200, baseSell: 6900, risk: 2, hotZone: 'west_new', desc: '城西网红圈与会所小姐姐暗中疯抢，识货的给高价' },
  { id: 'cb_usb_dossier', name: '匿名查档加密 U 盘', baseBuy: 8500, baseSell: 14800, risk: 4, hotZone: 'civic', desc: '装着县城某大佬私账线索，卖给对的人暴利但极招风声' },
  { id: 'cb_secret_box', name: '定制情趣暗盒（限量外贸尾单）', baseBuy: 3200, baseSell: 5400, risk: 1, hotZone: 'resort_bay', desc: '金水湾私汤与夜场红牌最爱，亦可自留送人' },
]);

export const HEIST_BLUEPRINTS = Object.freeze([
  {
    id: 'heist_logistics_crate',
    kind: '暗箱截货',
    title: '东郊物流 · 午夜无主水货箱',
    zoneId: 'east_logistics',
    minRep: 0,
    rewardCash: 18000,
    rewardRep: 12,
    heatGain: 14,
    staminaCost: 18,
    summary: '东郊快递集包场凌晨三点有一批无单号洋酒滞留，趁交班空档用带暗格的车拖走转手。',
    stages: {
      scout: '去东郊物流外围蹲点，摸清保安换班间隙与监控死角',
      prepare: '准备无牌遮挡/隐藏暗格，联系滨河接赃线人定好暗语',
      hit: '凌晨切入三号卸货台，十分钟内搬空水货箱装车撤离',
      escape: '绕开城东高速口临检卡点，经西河便道进暗库交货销赃',
    },
  },
  {
    id: 'heist_river_liquor',
    kind: '夜场走私',
    title: '滨河水岸 · 游艇码头暗渡洋酒',
    zoneId: 'river',
    minRep: 15,
    rewardCash: 36000,
    rewardRep: 18,
    heatGain: 20,
    staminaCost: 22,
    summary: '金水河雾夜画舫码头暗靠一批高档洋酒，护送穿过滨河夜场带交进夜巴黎后门冷库。',
    stages: {
      scout: '借夜游画舫之名沿滨河步道探明交警夜查点位',
      prepare: '换乘低调四轮或加装静音伪装，备好伪造酒水送货单',
      hit: '趁河雾最浓时码头接货装入双层暗格，稳速驶离水岸',
      escape: '用暗语敲开滨河后巷铁门点货收款，抹去行车轨迹',
    },
  },
  {
    id: 'heist_netbar_drive',
    kind: '黑客调包',
    title: '城南机房 · 私密账本硬盘调包',
    zoneId: 'south_ind',
    minRep: 30,
    rewardCash: 62000,
    rewardRep: 24,
    heatGain: 24,
    staminaCost: 26,
    summary: '城南产业园废弃车库二楼藏着高利贷团伙的备份账盘，潜入复制后原样放回，线人出重金悬赏。',
    stages: {
      scout: '混进城南工人饭街打听值夜混混的换班与打牌规律',
      prepare: '在暗市备好信号屏蔽盒与高速镜像读卡器，规划电驴/快车逃生巷道',
      hit: '断掉走廊感应灯潜入机房，完成三分钟无痕镜像复制',
      escape: '穿过南岗小道甩开追车，在金水湾暗点加密交割拿钱',
    },
  },
  {
    id: 'heist_garage_flip',
    kind: '豪车过桥',
    title: '金水湾半山 · 抵押豪车暗夜转仓',
    zoneId: 'resort_bay',
    minRep: 45,
    rewardCash: 118000,
    rewardRep: 30,
    heatGain: 28,
    staminaCost: 30,
    summary: '一位欠赌债老板的抵押超跑停在半山车库，车行老板出高价雇你连夜开去西河秘密仓库过户转仓。',
    stages: {
      scout: '踩点金水湾半山道闸与保安放行口令，确认车位与GPS信号',
      prepare: '带好信号屏蔽器与临时临牌，选定最隐蔽的下山路线',
      hit: '凭备用钥匙无声启动出库，避开主路测速与夜间卡口',
      escape: '将车稳稳送入西河古镇后山暗库，清点厚厚一沓现金尾款',
    },
  },
]);

export const NIGHTLIFE_SEEDS = Object.freeze([
  { id: 'nl_1', board: '局子', venue: '夜巴黎酒吧', title: '二楼卡座拼酒摇骰局 · 缺位帅哥免低消', author: '陈梦瑶 · 场内气氛组', tags: ['二楼卡座', '起泡酒', '微醺'], distance: '420m', price: '¥188起', priceNum: 188, desc: '刚开了两支黑桃A，卡座灯光暗、骰盅响，懂事的大哥直接坐主位。', draftHint: '我直接驱车赶到夜巴黎酒吧二楼卡座赴局，顺手让酒保多加一盘果盘和冰镇起泡酒。' },
  { id: 'nl_2', board: '暗盘', venue: '龙腾足疗养生馆', title: '顶楼私密影院暖灯单间 · 熟客加钟暗语', author: '前台阿芬', tags: ['暖灯单间', '精油推背', '熟客通道'], distance: '680m', price: '¥398起', priceNum: 398, desc: '报“金水老客”直接领去最里间隔音影院房，空调足、热毛巾备齐，可点熟面孔陪聊。', draftHint: '我溜进龙腾足疗报了熟客暗语，直接进了最里头那间隔音暖灯影院房歇脚。' },
  { id: 'nl_3', board: '红牌', venue: '皇冠台球厅', title: '晚班二楼磨砂包厢 · 助教贴身教架杆', author: '皇冠经理', tags: ['磨砂包厢', '晚班红牌', '清静'], distance: '190m', price: '¥160/时', priceNum: 160, desc: '二楼靠窗包厢刚退台，冷气凉爽，林雅琪和许楠今晚都在场，熟客包厢免台费押金。', draftHint: '我推开皇冠台球厅二楼磨砂包厢的门，点了包厢钟把常驻的助教小妹叫进来陪打两杆。' },
  { id: 'nl_4', board: '暗市', venue: '滨河后巷暗点', title: '【暗语：老船长收旧表】高价收无标洋酒/电控', author: '灰哥线人', tags: ['高价收赃', '现金交割', '风声紧'], distance: '950m', price: '暗盘现结', priceNum: 0, desc: '今夜滨河雾大好出货，带暗格的车直接停后巷铁门外闪两下双闪，现金清点不留账。', draftHint: '我按暗市暗号把车停在滨河后巷铁门外闪了两下双闪，摇下车窗跟灰哥的线人对上暗语。' },
  { id: 'nl_5', board: '局子', venue: '金水湾半山温泉', title: '私汤独院今夜尾房特惠 · 绝密零打扰', author: '云顶管家', tags: ['私汤独院', 'L3私密', '江景'], distance: '3.2km', price: '¥680/晚', priceNum: 680, desc: '带独立恒温汤池和观江露台，刷车牌直接进地库直梯，适合带心仪的人过夜。', draftHint: '我直接定下金水湾半山一间带私汤露台的独院套房，准备今晚带她过去彻夜泡汤独处。' },
]);

export const SHOP_CATALOG = Object.freeze([
  { id: 'sh_silk_box', name: '法式暗绯蕾丝黑丝礼盒', shop: '金街蜜语内衣馆', category: '情趣穿搭', price: 168, favorBoost: 6, lustBoost: 12, tag: '极易撩动', desc: '超薄透肤配暗红吊带袜带，包装体面，送给熟稔小妹直接拉满氛围。', selfUseText: '把暗绯蕾丝礼盒收进车内暗格，留着下次进私密包厢时亲手递给她换上。', draftMsg: '（我从金河淘货买了盒精致的法式暗绯蕾丝黑丝礼盒，笑着塞进她手里：「刚逛金街觉得这颜色特别衬你，今晚换给我看呗？」）' },
  { id: 'sh_milktea_set', name: '双倍芒杨枝甘露 + 提拉米苏双人份', shop: '金街现捣鲜果茶', category: '零食饮品', price: 58, favorBoost: 4, lustBoost: 2, tag: '百搭不踩雷', desc: '冰凉丝滑解腻，去台球厅或夜市找小妹顺手拎两杯最讨喜。', selfUseText: '趁冰块没化先猛吸两口杨枝甘露，解渴又提神。', draftMsg: '（我提着刚送到的双倍芒杨枝甘露和甜品递到她手边：「少冰七分糖，刚看你忙活半天了，快趁凉喝口歇歇。」）' },
  { id: 'sh_perfume', name: '微醺晚香玉便携滚珠香水', shop: '城西轻奢集合店', category: '美妆护肤', price: 298, favorBoost: 8, lustBoost: 6, tag: '高好感礼物', desc: '暖甜木质晚香玉尾调，涂在耳后和锁骨间，靠得越近越勾人。', selfUseText: '收进随身包里，约会前递给她补香，气氛立刻暧昧升温。', draftMsg: '（我掏出那支晚香玉滚珠香水，顺手帮她轻轻点在耳后与锁骨：「这味儿配你今晚的衣服绝了，靠过来让我再闻闻。」）' },
  { id: 'sh_chanel_coat', name: '小香风修身毛呢短外套', shop: '潮流前线旗舰店', category: '情趣穿搭', price: 560, favorBoost: 12, lustBoost: 5, tag: '显贵体面', desc: '金河女孩最爱的显白显腰短外套，冷风夜披在她肩头杀伤力拉满。', selfUseText: '折好放进副驾，夜里起风随时披在姑娘肩上。', draftMsg: '（我抖开刚买的小香风修身短外套轻轻披在她肩头：「夜里江风凉，这件我看版型贼显你身材，穿身上试试？」）' },
  { id: 'sh_silver_anklet', name: '925纯银细闪铃铛脚链', shop: '金街银饰手工坊', category: '美妆护肤', price: 320, favorBoost: 9, lustBoost: 10, tag: '私密撩人', desc: '纤细银链挂一枚极小的静音微响银铃，走路和缠绵时隐约轻响。', selfUseText: '放进绒布盒里收好，找个安静包厢单膝蹲下亲手替她戴上。', draftMsg: '（我打开绒布小盒取出那条细闪银脚链，笑着弯腰轻握住她的脚踝：「别动，哥亲自给你戴上，以后走哪儿都听得见你。」）' },
  { id: 'sh_energy_kit', name: '东鹏特饮整箱 + 参片精力补给包', shop: '西环24小时便利店', category: '实用日用', price: 88, favorBoost: 1, lustBoost: 0, staminaBoost: 30, tag: '自用回满精力', desc: '熬夜跑黑市或通宵约会必备硬核补给，当场喝一罐回 30 点体力！', selfUseText: '拧开冰镇功能饮料一口灌下，瞬间神清气爽，体力回满不少！', draftMsg: '（我顺手递给她一瓶冰饮和补给零食，自己也灌了一大口提神。）' },
  { id: 'sh_polaroid', name: '复古富士拍立得 + 20张暗夜相纸', shop: '青禾照相馆合作柜', category: '数码潮玩', price: 640, favorBoost: 11, lustBoost: 8, tag: '私房留影', desc: '拍完即出相片不上传云端，最适合包厢或私汤里拍几张只有俩人看的私房留念。', selfUseText: '装好暗夜相纸收进背包，今晚遇到好画面随时咔嚓一张。', draftMsg: '（我拎出刚买的复古拍立得晃了晃：「不走网不存云，就咱俩私房留念——来，靠我怀里看镜头笑一个！」）' },
  { id: 'sh_gold_bracelet', name: '轻奢碎钻玫瑰金细手链', shop: '万象广场珠宝柜', category: '美妆护肤', price: 1680, favorBoost: 18, lustBoost: 8, tag: '重磅攻略', desc: '灯光下碎钻细闪夺目，直接把县城小妹的虚荣心和心防一举击穿。', selfUseText: '放进烫金礼盒随身带着，关键表白或哄人的绝杀利器。', draftMsg: '（我把烫金礼盒推到她面前打开，亲手将玫瑰金碎钻手链扣在她细白的腕间：「跟了我，以后金街好看的都给你挑最好的。」）' },
]);

export const LOCAL_JOBS = Object.freeze([
  { id: 'job_night_driver', title: '滨河夜场深夜代驾', zoneId: 'river', pay: 320, staminaCost: 14, heatGain: 0, vehicleBonus: 'two_wheel', desc: '夜巴黎与会所散场代驾单单溢价，骑折叠电驴接单翻倍效率！', prompt: '我接了一单滨河夜场散场的深夜代驾，顺路探听了不少今晚包厢里的八卦，稳稳把客人送回小区赚进 ¥320。' },
  { id: 'job_billiard_shift', title: '皇冠球厅高峰期顶班盯场', zoneId: 'old', pay: 260, staminaCost: 12, heatGain: 0, vehicleBonus: '', desc: '帮前台收台费、镇住喝醉耍横的黄毛，还能和在班小妹混个脸熟。', prompt: '我去皇冠台球厅替晚班盯了三个小时场子，顺手替在班小妹挡了几个油腻醉客，下班稳拿 ¥260 现结。' },
  { id: 'job_station_pickup', title: '金河东站商务接机/专车接送', zoneId: 'transit', pay: 580, staminaCost: 16, heatGain: 0, vehicleBonus: 'car', desc: '有四轮轿车即可接高价专车单，豪车排面高还能多拿小费！', prompt: '我开着爱车去金河东站接了趟商务专车单，一路聊得投机，客人痛快结了 ¥580 车费外加好评。' },
  { id: 'job_photo_assist', title: '青禾照相馆夜拍灯光助手', zoneId: 'gold', pay: 380, staminaCost: 15, heatGain: 0, vehicleBonus: '', desc: '帮赵小弦举反光板打光修片，近水楼台顺便学两手撩人话术。', prompt: '我去金街青禾照相馆给夜拍客片打了一晚灯光，不仅挣了 ¥380，还趁收工空隙跟姑娘越聊越熟。' },
  { id: 'job_gray_express', title: '【偏门】城南至滨河午夜加急闪送', zoneId: 'south_ind', pay: 1180, staminaCost: 20, heatGain: 8, vehicleBonus: 'stash', desc: '不问箱子里装啥，30 分钟内避开主路卡口送到滨河后门，风声小幅上升但报酬极香！', prompt: '我接了单不问来路的午夜加急闪送，借着车上的隐藏暗格绕开主路巡警，准点把牛皮纸箱交到滨河后巷，当场点清 ¥1,180 现钞。' },
]);

export const TRUTH_DARE_POOL = Object.freeze({
  flirty: [
    '真心话：坦白说，刚才进屋第一眼，你偷偷多看了我身上哪个部位？',
    '大冒险：凑近我耳边用家乡方言说一句平时最不好意思说出口的软话。',
    '真心话：你衣柜里藏着最火辣的一套私密穿搭是什么样的？',
    '大冒险：接下来十分钟里，不许松开挽着我胳膊的手，还得喂我喝一口酒。',
    '真心话：这金河县城里，有没有哪个深夜让你特别想找人抱一抱？',
    '大冒险：靠在我肩头让我用手机自拍一张贴脸合照，不许躲镜头！',
  ],
  bold: [
    '大冒险（深夜版）：直接坐到我腿上来，自己选下一轮喝交杯酒还是让我亲一下耳垂。',
    '真心话（私密版）：坦白交代你最敏感、一被碰到就会腿软发抖的地方在哪里？',
    '大冒险（深夜版）：解开外套或领口一颗扣子，贴着我胸口听完十秒钟心跳。',
    '真心话（私密版）：如果今晚咱们锁上包厢门不回去了，你最想让我怎么欺负你？',
    '大冒险（深夜版）：闭上眼睛别动，任我轻抚你的腰线和颈侧十五秒不许发出声。',
    '真心话（私密版）：说一句你最想听我在床边喊你的专属称呼。',
  ],
});

export const FORTUNE_POOL = Object.freeze([
  { grade: '上上签 · 桃花冲天', luck: '今晚在解放路与滨河一带极易偶遇心动旧识，约兜风成功率暴涨！', tip: '宜：送小礼物、开跑车/电摩兜风｜忌：宅家发呆' },
  { grade: '上吉签 · 财源暗涌', luck: '东郊与滨河黑市差价拉开，倒腾一趟暗货或接单专车稳赚盆满钵满。', tip: '宜：倒卖暗货、盘下旺铺｜忌：盲目冲高风声卡口' },
  { grade: '中吉签 · 细雨暖怀', luck: '微凉晚风最容易拉近距离，一杯热奶茶或一件外套就能让姑娘卸下心防。', tip: '宜：陪聊微醺、包厢局子｜忌：大声张扬炸街' },
  { grade: '中平签 · 潜龙避锋', luck: '城东与老城风声略有抬头，低调换台合规车或去桥北/西河小坐最稳当。', tip: '宜：装伪装套件、避风头｜忌：无暗格带高危货过卡口' },
  { grade: '奇遇签 · 暗香自来', luck: '今夜会有意想不到的私信或偶遇敲门，留足精力与现金随时接招！', tip: '宜：刷微聊朋友圈、去不夜城探局｜忌：精力见底' },
]);

export function gtaHeatStars(heat = 0) {
  const h = Math.max(0, Math.min(100, Number(heat) || 0));
  if (h >= 80) return 5;
  if (h >= 60) return 4;
  if (h >= 40) return 3;
  if (h >= 22) return 2;
  if (h >= 8) return 1;
  return 0;
}

export function renderStarString(stars = 0, max = 5) {
  const s = Math.max(0, Math.min(max, Math.round(Number(stars) || 0)));
  return '★'.repeat(s) + '☆'.repeat(max - s);
}

export function getWeatherById(id) {
  return COUNTY_WEATHERS.find((w) => w.id === id) || COUNTY_WEATHERS[0];
}

export function computeEffectiveVehicleStats(vehicle, installedModIds = []) {
  const base = vehicle || BASE_VEHICLES[0];
  const modSet = new Set(Array.isArray(installedModIds) ? installedModIds : []);
  let speed = Number(base.speed) || 1;
  let checkRisk = Number(base.checkRisk) || 0;
  let prestige = Number(base.prestige) || 0;
  let privacy = Number(base.privacy) || 0;
  let cargo = Number(base.cargo) || 0;
  const appliedMods = [];

  for (const mod of VEHICLE_MODS) {
    if (!modSet.has(mod.id)) continue;
    if (base.type !== mod.target) continue;
    appliedMods.push(mod);
    if (mod.effects?.speed) speed += Number(mod.effects.speed);
    if (mod.effects?.checkRisk) checkRisk += Number(mod.effects.checkRisk);
    if (mod.effects?.prestige) prestige += Number(mod.effects.prestige);
    if (mod.effects?.privacy) privacy += Number(mod.effects.privacy);
    if (mod.effects?.cargo) cargo += Number(mod.effects.cargo);
  }

  speed = Math.round(Math.max(0.8, Math.min(8, speed)) * 10) / 10;
  checkRisk = Math.max(0, Math.min(6, Math.round(checkRisk)));
  prestige = Math.max(0, Math.min(7, Math.round(prestige)));
  privacy = Math.max(0, Math.min(6, Math.round(privacy)));
  cargo = Math.max(0, Math.min(8, Math.round(cargo)));

  const hasHiddenStash = modSet.has('mod_stash_2w') || modSet.has('mod_stash_4w');
  const hasStealthMod = modSet.has('mod_stealth_2w') || modSet.has('mod_stealth_4w');
  const mobileL3Unlocked = base.type === 'car' && privacy >= 4;

  return {
    ...base,
    speed,
    checkRisk,
    prestige,
    privacy,
    cargo,
    appliedMods,
    hasHiddenStash,
    hasStealthMod,
    mobileL3Unlocked,
  };
}

export function computePatrolCheckRisk({
  vehicle = null,
  installedModIds = [],
  zoneHeat = 20,
  wantedLevel = 0,
  contrabandCount = 0,
  weatherId = 'clear_breeze',
} = {}) {
  const stats = computeEffectiveVehicleStats(vehicle, installedModIds);
  const weather = getWeatherById(weatherId);
  if (stats.type === 'walk') {
    const walkPct = Math.max(1, Math.min(55, Math.round(zoneHeat * 0.12 + wantedLevel * 8 + contrabandCount * 3)));
    return {
      percent: walkPct,
      level: walkPct >= 35 ? 'high' : walkPct >= 18 ? 'warn' : 'safe',
      label: walkPct >= 35 ? '高危易被盘查' : walkPct >= 18 ? '偶有巡警抽查' : '徒步钻巷极安全',
      tips: ['徒步不怕查车，但遇高通缉星级仍需避开警车'],
    };
  }

  let pct = 4;
  pct += stats.checkRisk * 9; // 0..54
  pct += Math.round(Math.max(0, Math.min(100, Number(zoneHeat) || 0)) * 0.35); // 0..35
  pct += Math.max(0, Math.min(5, Number(wantedLevel) || 0)) * 10; // 0..50
  if (contrabandCount > 0) {
    pct += stats.hasHiddenStash ? Math.min(8, contrabandCount * 2) : Math.min(28, contrabandCount * 7);
  }
  if (weather.id === 'thunder_rain' || weather.id === 'river_mist') {
    pct -= 8; // 暴雨与大雾天然掩护
  }
  if (stats.hasStealthMod) {
    pct -= 10;
  }
  pct = Math.max(2, Math.min(95, Math.round(pct)));

  const tips = [];
  if (stats.hasHiddenStash && contrabandCount > 0) tips.push('隐藏暗格生效：违禁品暴露风险大幅降低');
  if (stats.hasStealthMod) tips.push('低调伪装生效：过卡口临检概率 -10%');
  if (weather.isRain && !stats.rainCover) tips.push(`当前${weather.name}，两轮无顶棚会淋雨`);
  if (stats.mobileL3Unlocked) tips.push('移动L3私密座舱已解锁：随时可停车车内独处');
  if (pct >= 55) tips.push('高危警戒：建议先去避风头、打点疏通或换合规车/装伪装件');

  return {
    percent: pct,
    level: pct >= 55 ? 'high' : pct >= 28 ? 'warn' : 'safe',
    label: pct >= 55 ? '高危易被拦停' : pct >= 28 ? '注意临检卡口' : '风声平稳好通行',
    tips,
  };
}

export function evaluateTravelBrief({
  vehicle = null,
  installedModIds = [],
  zone = null,
  weatherId = 'clear_breeze',
  wantedLevel = 0,
  contrabandCount = 0,
} = {}) {
  const stats = computeEffectiveVehicleStats(vehicle, installedModIds);
  const weather = getWeatherById(weatherId);
  const z = zone || COUNTY_ZONE_DEFAULTS.old;
  const check = computePatrolCheckRisk({
    vehicle: stats,
    installedModIds,
    zoneHeat: z.heat,
    wantedLevel,
    contrabandCount,
    weatherId,
  });
  const baseMins = Math.max(4, Math.round(28 / Math.max(1, stats.speed)));
  const rainPenalty = weather.isRain && !stats.rainCover ? 6 : 0;
  const etaMins = baseMins + rainPenalty;
  const rainExposed = Boolean(weather.isRain && !stats.rainCover);

  return {
    stats,
    weather,
    zone: z,
    zoneStars: gtaHeatStars(z.heat),
    etaMins,
    rainExposed,
    check,
  };
}

export function rollContrabandMarketPrices(seed = 1, zones = COUNTY_ZONE_DEFAULTS) {
  const s = Math.abs(Math.floor(Number(seed) || 1));
  return CONTRABAND_CATALOG.map((item, idx) => {
    const wave = Math.sin((s + 1) * 1.7 + idx * 2.3);
    const zoneHeat = Number(zones?.[item.hotZone]?.heat ?? 20);
    // 风声越紧，黑市收购价反而微涨（高风险高溢价）
    const heatPremium = 1 + (zoneHeat >= 45 ? 0.18 : zoneHeat >= 28 ? 0.08 : 0);
    const buyPrice = Math.max(300, Math.round((item.baseBuy * (1 + wave * 0.14)) / 50) * 50);
    const sellPrice = Math.max(buyPrice + 200, Math.round((item.baseSell * heatPremium * (1 - wave * 0.12)) / 50) * 50);
    const pctDiff = Math.round(((sellPrice - item.baseSell) / item.baseSell) * 100);
    const trendTag = pctDiff >= 12 ? `🔥 急收 +${pctDiff}%` : pctDiff <= -8 ? `📉 压价 ${pctDiff}%` : '⚖️ 行情平稳';
    return {
      ...item,
      buyPrice,
      sellPrice,
      pctDiff,
      trendTag,
      hotZoneName: zones?.[item.hotZone]?.short || item.hotZone,
    };
  });
}
