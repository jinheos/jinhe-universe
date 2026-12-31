/**
 * 金河宇宙 OS 7.0 · 金河县真实航拍可交互建筑引擎（纯 ESM，零 DOM，0 Token 本地实时计算）
 *
 * 数据严格源自《金河县的精神小妹们》官方世界书（L1/L2/L3 三级空间、真实营业时间段、
 * 13 姝时段出没表与场地专属消费/打工交互），直接驱动真实 2K 日夜航拍县城地图。
 */

import { resolveCountyBuiltinPortrait } from './county_portrait_pool.js';
import { COUNTY_V55_LOCATION_SCENES, resolveCountySceneBackdrop } from './county_scene_pool.js';
import {
  OFFICIAL_PURCHASABLE_PROPERTIES,
  formatYuanPrice,
  getPurchasablePropertyByLocation,
} from './county_purchasable_properties.js';

import { resolvePluginAssetUrl } from './v3_contracts.js';

function relMapAsset(p) {
  return resolvePluginAssetUrl(p);
}

export function getCountyAerialMapUrls() {
  return {
    night: relMapAsset('../assets/maps/jinhe_county_night.webp'),
    day: relMapAsset('../assets/maps/jinhe_county_day.webp'),
  };
}

export const COUNTY_BUILDING_ZONES = Object.freeze([
  { id: 'all', label: '全县地标' },
  { id: 'old', label: '老城夜市' },
  { id: 'gold', label: '金街商圈' },
  { id: 'river', label: '滨河不夜带' },
  { id: 'north', label: '桥北文教' },
  { id: 'resort_bay', label: '金水湾高端' },
  { id: 'outer', label: '城东城南' },
]);

/**
 * 核心 24 处真实航拍坐标建筑（精准贴合 2K 航拍图地形）
 * hours: 支持跨午夜时间（如 close: 26 代表次日 02:00），或 windows 数组支持多时段营业
 */
export const COUNTY_INTERACTIVE_BUILDINGS = Object.freeze([
  {
    id: 'night_market',
    name: '解放路鬼火夜市',
    zone: 'old',
    icon: '🍢',
    x: 28,
    y: 60,
    priceTier: '¥',
    tagline: '铁板烤冷面与紫光改装电驴，老城最滚烫的烟火起点',
    hours: { open: 17.5, close: 26, peakStart: 20, peakEnd: 24.5, label: '17:30–次日02:00' },
    girls: [
      { name: '唐诗涵', start: 18, end: 25, role: '夜市逛摊/兼职搭手' },
      { name: '任小满', start: 20, end: 26, role: '骑粉九号电驴兜风' },
      { name: '韩予棠', start: 19, end: 24, role: '炫烤冷面/买果茶' },
      { name: '林雅琪', start: 22, end: 26, role: '下晚班拼宵夜' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 摊位灯火大街',
        desc: '人挨人擦肩，油烟混着果茶甜香，穿热裤鲨鱼裤的小妹三五成群炫小吃。',
        actionLabel: '逛夜市摊搭讪请吃烤冷面',
        prompt: '我走进灯火通明的「解放路鬼火夜市」（L1公共街区），顺手买两份加肠铁板烤冷面，在停满改装电驴的摊位间寻熟人搭讪。',
      },
      L2: {
        title: 'L2 · 摊后背光暗巷 / 电驴后座',
        desc: '钻进摊位后堆满空箱的背光暗巷，或跨上她的改装电驴后座贴背兜风。',
        actionLabel: '拉进背光暗巷 / 坐电驴兜风',
        prompt: '我顺势把她拉进「解放路夜市」摊位后方的背光暗巷（L2半私密区），趁着人声嘈杂贴近她耳畔低声调笑。',
      },
      L3: {
        title: 'L3 · 附近出租屋 / 拐角旅馆',
        desc: '宵夜吃热乎、酒意上来后，顺势带回夜市背后那条巷子的落脚私密房间。',
        actionLabel: '带去夜市后巷私密落脚',
        prompt: '夜色渐深，我牵起微醺的她离开喧闹的「解放路夜市」，直接带去后巷安静的反锁房间（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '🍢 买烤冷面请人吃（¥18）', prompt: '我在解放路夜市老马摊买了两份加肠烤冷面（¥18），趁热递给身旁的小妹。' },
      { label: '🍺 炭烤摊拼桌摇骰子（¥88）', prompt: '我在解放路夜市炭烤摊点了个双人烧烤拼盘配冰啤（¥88），招呼熟人坐下摇骰子。' },
      { label: '🛵 看改装电驴搭话', prompt: '我站在几辆亮着紫光灯带的九号改装电驴旁点根烟，顺口夸起车主的改件来搭话。' },
    ],
  },
  {
    id: 'billiard_hall',
    name: '皇冠台球厅',
    zone: 'old',
    icon: '🎱',
    x: 36,
    y: 58,
    priceTier: '¥¥',
    tagline: '老城核心夜场据点，晚班助教手把手教架杆',
    hours: { open: 14, close: 26, peakStart: 19, peakEnd: 25, label: '14:00–次日02:00（晚班16:00起）' },
    girls: [
      { name: '林雅琪', start: 16, end: 26, role: '晚班助教（常在二楼小包房）' },
      { name: '许楠', start: 18, end: 26, role: '二楼看晚班/温柔教架杆' },
      { name: '邓阿桃', start: 21, end: 25, role: '下班上来找许楠玩' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 散客大厅球桌',
        desc: '电子烟果味混着冷气，助教俯身架杆时低胸领口大开、包臀裙与黑丝曲线绷紧。',
        actionLabel: '开散客台点助教陪打（¥38/h）',
        prompt: '我推开「皇冠台球厅」的门（L1大厅），开了一张球台（¥38/小时），笑着让在场的助教小妹过来陪我打两杆。',
      },
      L2: {
        title: 'L2 · 二楼靠窗磨砂包厢',
        desc: '磨砂玻璃门半掩，冷气足又清静，最适合手把手贴身从身后抱腰教球、桌下蹭腿。',
        actionLabel: '开二楼磨砂包厢独处（¥120）',
        prompt: '我直接在前台开了「皇冠台球厅」二楼靠窗的磨砂玻璃包厢（L2半封闭空间，¥120），邀她进包房一对一教我架杆。',
      },
      L3: {
        title: 'L3 · 反锁楼上店主休息室',
        desc: '挂上免打扰反锁房门，呢绒球桌与深色皮沙发随时化作无人打扰的亲密空间。',
        actionLabel: '反锁楼上休息室缠绵',
        prompt: '确认走廊没人后，我顺手把「皇冠台球厅」楼上休息室的门反锁（L3完全私密区），将她拉进怀里按在皮沙发上。',
      },
    },
    interactions: [
      { label: '🎱 开台打球（¥38/h）', prompt: '我在皇冠台球厅开台打黑八，顺手给身边的助教点了杯冰饮。' },
      { label: '💼 顶班登记两小时（赚¥200）', prompt: '我找皇冠台球厅前台接了临时顶班两小时的活（赚¥200），顺便帮小妹核对计时单。' },
      { label: '💸 帮结跑单台费解围', prompt: '我见皇冠台球厅包房有人扯皮台费，直接走过去扫码把账结了替助教小妹解围。' },
    ],
  },
  {
    id: 'golden_years',
    name: '金色年华KTV',
    zone: 'old',
    icon: '🎤',
    x: 22,
    y: 57,
    priceTier: '¥¥',
    tagline: '老城炫彩包房，点歌摇骰子微醺最容易升温',
    hours: { open: 18, close: 27, peakStart: 20.5, peakEnd: 26, label: '18:00–次日03:00' },
    girls: [
      { name: '陈梦瑶', start: 20, end: 26, role: '闺蜜攒局摇骰子' },
      { name: '唐诗涵', start: 21, end: 26, role: '兼职气氛/唱歌' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 霓虹大堂与点歌走廊',
        desc: '震耳低音炮隔着包房门传出来，走廊里常撞见补妆换鞋的小妹。',
        actionLabel: '进大堂看场子选包厢',
        prompt: '我走进「金色年华KTV」霓虹闪烁的大堂（L1公共区），扫了一眼走廊里进出的熟面孔。',
      },
      L2: {
        title: 'L2 · 昏暗小包房角落沙发',
        desc: '屏幕蓝紫光晃动，摇骰子输了罚喝、顺势搂腰贴耳合唱。',
        actionLabel: '开私密小包房喝酒对唱',
        prompt: '我在「金色年华KTV」开了间小包房（L2半私密区），点上冰啤果盘，趁着昏暗灯光拉她坐到自己身侧摇骰子。',
      },
      L3: {
        title: 'L3 · 顶门反锁VIP套间',
        desc: '带独立卫浴的VIP大包反锁之后，音乐声盖住一切动静。',
        actionLabel: '反锁VIP包间彻底失控',
        prompt: '音乐震耳，我起身反锁了「金色年华KTV」VIP包间的门（L3完全私密区），将微醺的她抱上真皮长沙发。',
      },
    },
    interactions: [
      { label: '🍻 开小包房配冰啤果盘（¥168）', prompt: '我在金色年华KTV开了间昏暗小包房配冰啤果盘（¥168），叫熟人过来一起玩骰子。' },
      { label: '🎵 点情歌贴耳合唱', prompt: '我在点歌台切了首暧昧老情歌，把麦递给身旁的小妹凑近她耳边轻声合唱。' },
    ],
  },
  {
    id: 'net_cafe',
    name: '零点电竞网咖',
    zone: 'old',
    icon: '🖥️',
    x: 32,
    y: 65,
    priceTier: '¥',
    tagline: '24小时通宵据点，夜班穿卫衣黑丝的网管小妹',
    hours: { is24h: true, peakStart: 22, peakEnd: 28, label: '24小时营业（夜班22:00–08:00）' },
    girls: [
      { name: '韩予棠', start: 21, end: 27, role: '通宵开黑/借充电' },
      { name: '任小满', start: 23, end: 29, role: '深夜打游戏/吃泡面' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 前台与散客电竞大厅',
        desc: '键盘声此起彼伏，宽大卫衣下露着黑丝或白皙长腿的夜班网管在巡台。',
        actionLabel: '去前台充网费顺便搭话',
        prompt: '我推门走进「零点电竞网咖」（L1前台大厅），往柜台充了张通宵卡，顺手给值夜班的小妹带了杯热饮。',
      },
      L2: {
        title: 'L2 · 磨砂推拉门情侣沙发包间',
        desc: '拉上磨砂门、盖上毛毯，看电影开黑时黑丝美腿悄悄搭过来磨蹭。',
        actionLabel: '开双人情侣沙发包间（¥45）',
        prompt: '我在「零点电竞网咖」开了间带磨砂推拉门的双人情侣沙发包间（L2半封闭区），拉上门帘盖上毯子挨着她坐下。',
      },
      L3: {
        title: 'L3 · 反锁包夜独立暗房',
        desc: '关掉顶灯反锁房门，只剩显示器蓝光与主机风扇声掩护。',
        actionLabel: '反锁包夜暗房电竞椅缠绵',
        prompt: '确认外面没人后，我把「零点电竞网咖」独立包夜房反锁并关掉顶灯（L3完全私密区），把她抱坐到宽大的电竞椅上。',
      },
    },
    interactions: [
      { label: '🎮 开情侣包间通宵（¥45）', prompt: '我在零点电竞网咖开了个双人情侣沙发包间（¥45），拉上磨砂门邀她一起看剧开黑。' },
      { label: '🍜 给夜班小妹点泡面加肠', prompt: '我在零点网咖前台顺手买了两份热泡面加火腿肠卤蛋，陪熬夜的她一起垫肚子。' },
    ],
  },
  {
    id: 'repair_alley',
    name: '同兴修车巷',
    zone: 'old',
    icon: '🔧',
    x: 20,
    y: 66,
    priceTier: '¥',
    tagline: '改装九号小牛电驴圣地，机车辣妹常驻地',
    hours: { open: 9, close: 22.5, peakStart: 16, peakEnd: 21.5, label: '09:00–22:30' },
    girls: [
      { name: '任小满', start: 14, end: 22, role: '改九号紫光灯与刹车' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 巷口改装铺门口',
        desc: '满地扳手与LED灯带，短发机车小妹跨在车座上拧螺丝、气场飒爽。',
        actionLabel: '去巷口看改装电驴搭讪',
        prompt: '我溜达进「同兴修车巷」（L1巷口铺面），看着铺子前那辆亮眼的改装粉九号电驴走上前搭话。',
      },
      L2: {
        title: 'L2 · 修车铺后院充电棚',
        desc: '半掩的卷帘门后只有充电指示灯微亮，擦机油时指尖相碰格外暧昧。',
        actionLabel: '去后院充电棚帮忙擦手',
        prompt: '我递了张湿巾拉她进「同兴修车巷」后院安静的充电棚（L2半私密区），低头帮她擦掉手背上的机油印。',
      },
      L3: {
        title: 'L3 · 二楼阁楼杂物休息间',
        desc: '老板收工下楼后，二楼反锁的旧沙发阁楼满是野性反差张力。',
        actionLabel: '上二楼休息阁楼反锁',
        prompt: '等巷口静下来后，我牵着满身桀骜劲儿的她走上二楼反锁的休息阁楼（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '⚡ 帮她改紫光灯带买单（¥120）', prompt: '我直接替她把改装九号电驴灯带和刹车的工费结了（¥120），看她嘴硬又偷笑的反应。' },
    ],
  },
  {
    id: 'mixue_gate',
    name: '金街奶茶店',
    zone: 'gold',
    icon: '🧋',
    x: 47,
    y: 62,
    priceTier: '¥',
    tagline: '川渝甜妹晚班据点，门口永远停着等下班的电驴',
    hours: { open: 10, close: 22.5, peakStart: 15, peakEnd: 22, label: '10:00–22:30（晚班13:30起）' },
    girls: [
      { name: '邓阿桃', start: 13.5, end: 22.5, role: '晚班店员（穿紫卫衣百褶裙）' },
      { name: '唐诗涵', start: 14, end: 20, role: '兼职摇奶茶/串门聊天' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 临街点单吧台',
        desc: '隔着柜台能看她弯腰舀料时露出的细腰与笑起来闪亮的银色小舌钉。',
        actionLabel: '点杯杨枝甘露隔柜台撩她（¥12）',
        prompt: '我走到「金街奶茶店」点单吧台前（L1公共区），点了两杯半糖杨枝甘露，其中一杯推回去笑着说请她喝。',
      },
      L2: {
        title: 'L2 · 打烊后门台阶与原料隔间',
        desc: '刷完料桶拉下半截卷帘门，在幽暗后门台阶或原料隔间把刚脱围裙的她按在墙角。',
        actionLabel: '等打烊溜进后门原料隔间',
        prompt: '快打烊时我绕到「金街奶茶店」幽暗的后门原料隔间（L2半私密区），趁她刚解下围裙伸手把她圈在怀里。',
      },
      L3: {
        title: 'L3 · 打烊落锁店后内室',
        desc: '彻底拉下卷帘门落锁，满屋芒果甜香里只剩彼此呼吸声。',
        actionLabel: '落锁后留在店后休息间',
        prompt: '卷帘门彻底拉下反锁后（L3完全私密区），空气里还飘着杨枝甘露的甜香，我把她抱上了操作台边。',
      },
    },
    interactions: [
      { label: '🧋 买双倍芒杨枝甘露（¥12）', prompt: '我在金街奶茶店点了两杯双倍芒杨枝甘露（¥12），顺便问店员小妹今晚几点下班。' },
      { label: '🛵 门口等她下班接走', prompt: '我靠在金街奶茶店门口的路灯下刷手机，专门等她脱下围裙下班一起去吃宵夜。' },
    ],
  },
  {
    id: 'arcade',
    name: '大玩家电玩城',
    zone: 'gold',
    icon: '🕹️',
    x: 52,
    y: 58,
    priceTier: '¥',
    tagline: '娃娃机与跳舞机霓虹晃眼，大头贴帘后最好贴贴',
    hours: { open: 10, close: 23.5, peakStart: 17, peakEnd: 23, label: '10:00–23:30' },
    girls: [
      { name: '韩予棠', start: 15, end: 22, role: '抓娃娃/玩跳舞机' },
      { name: '邓阿桃', start: 18, end: 23, role: '下班逛电玩城' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 街机与娃娃机大厅',
        desc: '音乐震耳、灯光炫彩，露脐短裙小妹在跳舞机前扭腰或在娃娃机旁跺脚。',
        actionLabel: '换币帮她抓大玩偶（¥30）',
        prompt: '我在「大玩家电玩城」（L1大厅）换了一小筐游戏币（¥30），走到娃娃机旁笑着帮盯了半天的小妹抓玩偶。',
      },
      L2: {
        title: 'L2 · 大头贴布帘机舱 / 换奖台暗角',
        desc: '拉上大头贴机厚厚的遮光黑帘，狭小双人凳上紧贴着搂腰拍照。',
        actionLabel: '钻进大头贴布帘机舱贴贴',
        prompt: '我拉着她钻进「大玩家电玩城」角落里拉着黑布帘的大头贴机舱（L2半封闭空间），趁倒计时贴近她脸颊亲下去。',
      },
      L3: {
        title: 'L3 · 打烊反锁值班内室',
        desc: '商场清场后反锁的值班休息间，隔绝了外头的电音喧嚣。',
        actionLabel: '进打烊后的值班内室',
        prompt: '趁着电玩城打烊清场，我跟着她进了反锁的值班内室（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '🧸 换币抓娃娃刷好感（¥30）', prompt: '我换了30块钱游戏币，站在娃娃机前专心帮身旁的妹子夹她看中的毛绒玩偶。' },
    ],
  },
  {
    id: 'photo_studio',
    name: '青禾照相馆',
    zone: 'gold',
    icon: '📸',
    x: 45,
    y: 66,
    priceTier: '¥¥',
    tagline: '京腔私房模特小妖精坐镇，拉上幕布补光灯下升温',
    hours: { open: 10, close: 22, peakStart: 15, peakEnd: 21.5, label: '10:00–22:00（晚间可约私房）' },
    girls: [
      { name: '赵小弦', start: 11, end: 22, role: '修图师兼私房模特' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 临街修图前台',
        desc: '展示墙挂满氛围写真，黑直发、水钻脐环的京腔妹子正歪头敲键盘修图。',
        actionLabel: '进店看样片找赵小弦聊天',
        prompt: '我推开「青禾照相馆」的玻璃门（L1前台），看着电脑屏上的写真样片，笑着跟里头修图的小妹搭话。',
      },
      L2: {
        title: 'L2 · 拉帘影棚补光幕布区',
        desc: '拉严遮光帘、打亮暖色补光灯，借口帮她调整拍摄姿势极易顺势上手。',
        actionLabel: '进拉帘影棚约拍私房写真（¥280）',
        prompt: '我预约了一组晚间私房氛围拍摄（¥280），跟着她拉严「青禾照相馆」影棚遮光帘（L2半私密区），在补光灯下帮她调整衣领与姿势。',
      },
      L3: {
        title: 'L3 · 影棚里间更衣换装暗室',
        desc: '挂满丝袜、制服与轻纱道具服的独立换衣间，门一反锁满室春光。',
        actionLabel: '进更衣换装间帮她换道具服',
        prompt: '我提着挑好的黑丝道具服跟进「青禾照相馆」里间更衣室并反锁房门（L3完全私密区），笑着说帮她系后背系带。',
      },
    },
    interactions: [
      { label: '📸 约拍氛围写真（¥280）', prompt: '我在青禾照相馆付了280块约拍晚间主题写真，让赵小弦亲自挑一套最撩人的衣服来拍。' },
    ],
  },
  {
    id: 'fashion_hair',
    name: '时尚造型与雅韵琴行',
    zone: 'gold',
    icon: '🎻',
    x: 56,
    y: 65,
    priceTier: '¥¥',
    tagline: '金街轻熟古筝老师与洗头美发辣妹并邻而居',
    hours: { open: 10, close: 21.5, peakStart: 14, peakEnd: 21, label: '10:00–21:30' },
    girls: [
      { name: '陆曼', start: 10, end: 21, role: '雅韵琴行古筝老师（金丝眼镜）' },
      { name: '苏梓萱', start: 11, end: 21.5, role: '时尚造型洗头/美发小妹' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 临街琴房与美发大厅',
        desc: '琴行里古筝余音袅袅，隔壁美发店洗头小妹穿着低胸T恤热裤笑盈盈迎客。',
        actionLabel: '洗头按摩 / 旁听古筝课',
        prompt: '我走进金街「时尚造型与雅韵琴行」一带（L1公共大厅），顺便预约个洗头按摩或推门旁听琴声。',
      },
      L2: {
        title: 'L2 · 半暗洗头隔间 / 一对一练琴室',
        desc: '半暗洗头间指腹轻揉额角时胸口若即若离；拉上百叶窗的练琴室里握着她的手按弦。',
        actionLabel: '进一对一练琴室 / 半暗洗头间',
        prompt: '拉上百叶窗后，我在安静的一对一琴室/半暗洗头隔间（L2半封闭区）借着靠近指导的机会轻碰她手背与腰侧。',
      },
      L3: {
        title: 'L3 · 闭店反锁琴行阁楼',
        desc: '晚上九点半挂上休息牌反锁店门，端庄金丝眼镜下的极品反差彻底释放。',
        actionLabel: '等闭店反锁琴行阁楼独处',
        prompt: '九点半挂上打烊牌反锁店门后（L3完全私密区），整间琴行只剩暖黄落地灯与古筝木香，我摘下她的金丝眼镜吻了上去。',
      },
    },
    interactions: [
      { label: '💆 点洗头按摩服务（¥48）', prompt: '我在时尚造型美发店点了套48块的洗头头疗，点名让小苏帮我按一按。' },
      { label: '🎶 报一对一古筝体验课（¥160）', prompt: '我在雅韵琴行报了一节陆曼老师的一对一古筝体验课（¥160），借学指法拉近距离。' },
    ],
  },
  {
    id: 'jazz_bar',
    name: '夜色爵士清吧',
    zone: 'river',
    icon: '🎷',
    x: 44,
    y: 53,
    priceTier: '¥¥',
    tagline: '冷艳驻唱调酒师坐镇，微醺低吟最撩人心弦',
    hours: { open: 19, close: 26.5, peakStart: 21, peakEnd: 25.5, label: '19:00–次日02:30' },
    girls: [
      { name: '宋思媛', start: 19.5, end: 26, role: '调酒师兼驻唱（墨绿开叉长裙）' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 暖光吧台与驻唱小舞台',
        desc: '爵士萨克斯舒缓流淌，宋思媛修长指尖轻摇雪克杯，眼神冷艳又藏钩子。',
        actionLabel: '坐吧台点特调听宋思媛驻唱（¥98）',
        prompt: '我推开「夜色爵士清吧」厚重木门（L1吧台区），挑了正对调酒师的位置坐下，点一杯招牌微醺特调（¥98）听她轻唱。',
      },
      L2: {
        title: 'L2 · 垂帘临江双人卡座',
        desc: '薄纱帘隔出半私密江景卡座，等她唱完一曲端着两杯酒坐到你身边靠肩轻聊。',
        actionLabel: '邀她到垂帘江景卡座喝一杯',
        prompt: '等她下台歇场时，我邀她坐进「夜色爵士清吧」最里侧垂着纱帘的临江卡座（L2半封闭区），碰杯间指尖划过她微凉的手腕。',
      },
      L3: {
        title: 'L3 · 清吧二楼歌手休息套间',
        desc: '打烊清场后二楼反锁的休息套间，透过小窗能听见金水河的水声。',
        actionLabel: '随她上二楼歌手休息套间',
        prompt: '打烊熄灯后，我跟着微醺的她走上「夜色爵士清吧」二楼反锁的歌手休息间（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '🍸 点微醺特调给驻唱点歌（¥98）', prompt: '我在夜色爵士清吧吧台点了两杯特调（¥98），推给宋思媛一杯顺便点一首慵懒慢歌。' },
    ],
  },
  {
    id: 'paris_bar',
    name: '夜巴黎酒吧',
    zone: 'river',
    icon: '🥂',
    x: 51,
    y: 53,
    priceTier: '¥¥¥',
    tagline: '全县最上头的蹦迪摇骰子圣地，暗紫霓虹拉满',
    hours: { open: 20, close: 28, peakStart: 22, peakEnd: 27, label: '20:00–次日04:00' },
    girls: [
      { name: '陈梦瑶', start: 20.5, end: 27, role: '卡座摇骰子/夜场女王' },
      { name: '唐诗涵', start: 22, end: 27, role: '舞池蹦迪拼酒' },
      { name: '林雅琪', start: 23, end: 27, role: '偶有下班来玩' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 霓虹舞池与中心散台',
        desc: '电音震得胸口发麻，吊带超短裙小妹晃着酒杯在镭射光里贴身热舞。',
        actionLabel: '挤进舞池散台拼酒蹦迪',
        prompt: '我踏进「夜巴黎酒吧」震耳电音与暗紫霓虹里（L1舞池散台），端着冰酒贴近正在摇骰子的辣妹搭讪。',
      },
      L2: {
        title: 'L2 · 靠墙深影卡座与侧廊',
        desc: '骰盅轻敲、酒劲上涌，穿黑丝高跟的小妹贴耳喊哥哥，拉进幽暗侧廊就能吻得难舍难分。',
        actionLabel: '开靠墙卡座点香槟套（¥580）',
        prompt: '我在「夜巴黎酒吧」开了张靠墙深影卡座（L2半私密区，¥580香槟套），邀她坐进内侧摇骰子、趁着低音炮贴耳低语。',
      },
      L3: {
        title: 'L3 · 二楼隔音VIP暗包 / 拐角临江房',
        desc: '彻底隔绝楼下轰鸣，微醺潮红的身子软进怀里再无旁人。',
        actionLabel: '带微醺的她上二楼隔音暗包',
        prompt: '见她脸颊微醺发烫，我揽住她的细腰离开喧闹舞池，直接带进「夜巴黎」二楼反锁的隔音暗包（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '🍾 开卡座香槟套（¥580）', prompt: '我挥手在夜巴黎开了个靠墙卡座香槟套餐（¥580），全场霓虹打过来，直接给身旁小妹撑足面子。' },
      { label: '💼 吧台临时帮工（赚¥300）', prompt: '我找夜巴黎值班经理接了晚班吧台临时帮工（赚¥300），一边收杯备酒一边观察全场卡座动静。' },
    ],
  },
  {
    id: 'longteng_spa',
    name: '龙腾足疗',
    zone: 'river',
    icon: '🛋️',
    x: 58,
    y: 53,
    priceTier: '¥¥',
    tagline: '滨河暖光柔帘单间，9号温柔技师手法绝佳',
    hours: { open: 13, close: 27, peakStart: 20, peakEnd: 26, label: '13:00–次日03:00' },
    girls: [
      { name: '周雨柔', start: 14, end: 26, role: '9号温柔技师（酒红工装）' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 暖黄接待大厅与茶水间',
        desc: '淡淡艾草精油香，迎宾轻声问候，墙上挂着技师排班牌。',
        actionLabel: '进大厅点9号技师上钟',
        prompt: '我走进「龙腾足疗」暖黄灯光的大厅（L1前台），直接点名要9号技师周雨柔开间安静单人房。',
      },
      L2: {
        title: 'L2 · 垂帘影院单人暖光包间',
        desc: '深色厚帘一拉、暖光昏暗，她低着头跪坐脚边按腿时领口微敞、声音软得让人心疼。',
        actionLabel: '进暖光包间精油加钟（¥268）',
        prompt: '在「龙腾足疗」拉上厚帘的暖光影院包间里（L2半私密区，¥268精油加钟），趁她俯身涂抹精油时我轻握住她温热的手腕。',
      },
      L3: {
        title: 'L3 · 反锁贵宾过夜套房',
        desc: '连点两钟转过夜贵宾房反锁房门，彻底褪下酒红工装的温柔毫无保留。',
        actionLabel: '转贵宾过夜房反锁独处',
        prompt: '我直接替她买断今晚剩余钟数，反锁了「龙腾足疗」深处的贵宾休息房门（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '🛋 点精油足疗加钟（¥268）', prompt: '我在龙腾足疗点了套268元的暖光单间精油加钟，顺手多塞了张小费让技师放松聊天。' },
    ],
  },
  {
    id: 'silk_club',
    name: '御指轩与丝足会馆',
    zone: 'river',
    icon: '👠',
    x: 62,
    y: 56,
    priceTier: '¥¥¥',
    tagline: '滨河粉灯支路，黑丝白丝渔网袜高跟足尖撩拨',
    hours: { open: 15, close: 27, peakStart: 21, peakEnd: 26, label: '15:00–次日03:00' },
    girls: [
      { name: '苏梓萱', start: 21, end: 26, role: '偶有夜班私约兼职' },
      { name: '陈梦瑶', start: 22, end: 26, role: '熟客引荐场子' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 粉灯暗门接待玄关',
        desc: '临江支路粉灯微闪，轻敲玻璃门由丝袜高跟接待领入。',
        actionLabel: '探访滨河粉灯丝足会馆',
        prompt: '我沿着滨河支路走进亮着暧昧粉灯的「御指轩与丝足会馆」（L1玄关），让接待安排今晚状态最好的姑娘。',
      },
      L2: {
        title: 'L2 · 柔光纱幔丝足包厢',
        desc: '紧身针织与黑丝高跟在柔光里若隐若现，丝滑脚背顺着小腿一路试探。',
        actionLabel: '点特色黑丝足尖项目（¥368）',
        prompt: '在「丝足会馆」柔光纱幔包厢里（L2半私密区，¥368），我靠在软榻上看着她换上黑丝高跟缓缓靠近。',
      },
      L3: {
        title: 'L3 · 里间全封闭私享暗室',
        desc: '反锁双层隔音门，只剩香薰蜡烛与丝袜摩擦的细微声响。',
        actionLabel: '进里间私享暗室加钟',
        prompt: '加钟升级进里间反锁的双层隔音私享室后（L3完全私密区），昏黄烛光把房间烘得滚烫。',
      },
    },
    interactions: [
      { label: '👠 点黑丝/白丝主题项目（¥368）', prompt: '我选了丝足会馆的368元主题项目，特意挑了最显腿型的超薄黑丝高跟搭配。' },
    ],
  },
  {
    id: 'tian_bath',
    name: '天上人间洗浴中心',
    zone: 'river',
    icon: '♨️',
    x: 65,
    y: 53,
    priceTier: '¥¥',
    tagline: '24小时不夜洗浴，浴袍长腿过夜大厅与楼上单间',
    hours: { is24h: true, peakStart: 21, peakEnd: 27, label: '24小时营业' },
    girls: [
      { name: '沈秀莲', start: 15, end: 21, role: '偶来汗蒸放松' },
      { name: '唐诗涵', start: 23, end: 29, role: '散场过夜大厅敷面膜' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 汗蒸休闲过夜大厅',
        desc: '裹着宽松浴袍露着白晃晃长腿敷面膜刷手机的小妹随处可见，水果饮料无限续。',
        actionLabel: '买门票进大厅泡澡汗蒸（¥89）',
        prompt: '我在「天上人间洗浴中心」刷了张89元门票（L1过夜大厅），换上宽松浴袍端着水果在休闲区偶遇熟人。',
      },
      L2: {
        title: 'L2 · 半遮光窑洞格子间',
        desc: '暖烘烘的汗蒸格子间拉上半截帘子，刚洗完澡香喷喷的身子紧挨在一起看片。',
        actionLabel: '钻进双人汗蒸格子间歇脚',
        prompt: '我拉着刚洗完澡还带着沐浴露清香的她钻进「天上人间」角落里的半遮光双人格子间（L2半私密区）。',
      },
      L3: {
        title: 'L3 · 三楼反锁洗浴大床单间',
        desc: '开一间楼上带浴缸的独立客房，彻夜缠绵不用赶回出租屋。',
        actionLabel: '开三楼独立过夜单间（¥228）',
        prompt: '我直接在「天上人间」前台加开了三楼的独立大床过夜单间（L3完全私密区，¥228），牵着穿浴袍的她刷卡进房反锁。',
      },
    },
    interactions: [
      { label: '♨️ 洗浴过夜门票（¥89）', prompt: '我在天上人间买了两张89元洗浴汗蒸票，约她洗去一身夜风疲惫。' },
    ],
  },
  {
    id: 'river_inn',
    name: '临江旅舍',
    zone: 'river',
    icon: '🏨',
    x: 55,
    y: 57,
    priceTier: '¥',
    tagline: '夜场散场终点站，80元临江大床房氛围拉满',
    hours: { is24h: true, peakStart: 22, peakEnd: 28, label: '24小时办理入住' },
    girls: [],
    spaces: {
      L1: {
        title: 'L1 · 霓虹招牌窄前台',
        desc: '老式灯箱亮着“钟点/过夜”，老板娘见惯了微醺牵手来的男女，眼神心照不宣。',
        actionLabel: '去前台开临江大床房（¥80）',
        prompt: '我牵着微醺的她走进滨河边亮着粉蓝灯箱的「临江旅舍」（L1前台），掏出身份证开了间靠江的大床房（¥80）。',
      },
      L2: {
        title: 'L2 · 幽暗走廊与江景阳台',
        desc: '还没刷开房门，人已经靠在声控灯灭掉的狭窄走廊墙边吻作一团。',
        actionLabel: '在声控灯灭掉的走廊贴墙亲热',
        prompt: '上到三楼声控灯刚灭，我在「临江旅舍」幽暗走廊里（L2半私密区）把她抵在房门边急切吻了上去。',
      },
      L3: {
        title: 'L3 · 反锁江景大床房',
        desc: '八十块一晚的小房间虽朴素却紧临江风，门一反锁、窗帘一拉就是水到渠成的终点。',
        actionLabel: '刷卡进房反锁彻夜温存',
        prompt: '门卡滴一声打开房门又迅速反锁（L3完全私密区），我顺手拉上「临江旅舍」的厚窗帘，把她抱上临江大床。',
      },
    },
    interactions: [
      { label: '🔑 开大床房过夜（¥80）', prompt: '我在临江旅舍付了80块房费拿了三楼房卡，带身边微醺的她直接上楼。' },
    ],
  },
  {
    id: 'bridge_north',
    name: '桥北老小区',
    zone: 'north',
    icon: '🏘️',
    x: 38,
    y: 35,
    priceTier: '¥',
    tagline: '450–750元廉价合租步梯房，大半县城小妹住在这儿',
    hours: { is24h: true, peakStart: 13, peakEnd: 17, label: '全天住宅区（午后&深夜常偶遇）' },
    girls: [
      { name: '林雅琪', start: 10, end: 15.5, role: '六楼合租屋午休/下楼拿外卖' },
      { name: '陈梦瑶', start: 11, end: 19, role: '对门合租屋睡懒觉' },
      { name: '沈秀莲', start: 8, end: 22, role: '老小区居家做饭买菜' },
      { name: '韩予棠', start: 9, end: 17, role: '家里/楼下溜达' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 老旧院坝与快递外卖架',
        desc: '下午常能撞见穿真空大T恤或吊带睡裙、趿拉着拖鞋下楼拿外卖的合租小妹。',
        actionLabel: '来桥北院坝逛逛碰熟人',
        prompt: '我骑车过主桥拐进「桥北老小区」（L1院坝外卖架旁），看看下午有没有穿睡衣下楼拿外卖的熟面孔。',
      },
      L2: {
        title: 'L2 · 昏暗步梯楼道拐角',
        desc: '老楼没有电梯，声控灯时亮时灭，送她上楼时在昏暗拐角牵手贴壁心跳加速。',
        actionLabel: '送她上楼在昏暗步梯拐角停留',
        prompt: '我陪她拎着夜宵爬上「桥北老小区」昏暗的步梯（L2半私密楼道），声控灯熄灭那刻顺势拉住她手腕抵在墙边。',
      },
      L3: {
        title: 'L3 · 反锁出租屋小卧室',
        desc: '室友还没下班，六楼小小合租单间里暖黄台灯亮着，洗完澡换上丝袜只等你敲门。',
        actionLabel: '进她反锁的合租小卧室',
        prompt: '轻手轻脚进了她「桥北老小区」的单人卧室并反锁门栓（L3完全私密区），屋里暖黄小台灯正亮着。',
      },
    },
    interactions: [
      { label: '🛵 深夜送她回桥北楼下', prompt: '我骑车跨过解放桥把下晚班的她一路送到桥北老小区单元门口，看她依依不舍回头看我。' },
      { label: '📦 帮忙提重物/修跳闸', prompt: '听说她桥北出租屋里跳闸漏水，我拎着工具顺路登门帮她解决。' },
    ],
  },
  {
    id: 'county_school',
    name: '北岸文教与接送街',
    zone: 'north',
    icon: '🏫',
    x: 60,
    y: 36,
    priceTier: '¥',
    tagline: '放学林荫接送街，穿紧身瑜伽裤的寂寞辣妈家长扎堆',
    hours: { windows: [[7, 9], [15.5, 19]], peakStart: 16, peakEnd: 18, label: '07:00–09:00 / 15:30–19:00（放学高峰）' },
    girls: [
      { name: '沈秀莲', start: 16, end: 18.5, role: '北岸顺路买菜散步' },
      { name: '陆曼', start: 16, end: 18, role: '附近接学生/买书' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 校门外林荫接送街',
        desc: '下午四点半停满小电驴，早年风靡县城如今嫁人生子的辣妈穿蜜桃瑜伽裤靠树荫等放学。',
        actionLabel: '放学点去林荫街偶遇搭话',
        prompt: '下午放学点，我漫步到「北岸文教林荫接送街」（L1公共街口），在树荫下笑着跟熟人家长搭起话来。',
      },
      L2: {
        title: 'L2 · 街角茶饮二楼靠窗卡座',
        desc: '等晚托班的空档上二楼喝杯果茶，隔着半高绿植低声诉说独守空房的寂寞。',
        actionLabel: '邀去街角茶饮二楼聊心事',
        prompt: '趁离接娃还有一阵，我邀她去街角清净茶饮店二楼半遮挡卡座（L2半私密区）边喝果茶边试探她隐秘的心思。',
      },
      L3: {
        title: 'L3 · 附近日租公寓钟点房',
        desc: '送完晚托班抽空偷欢的两小时，背着家长群的禁忌感让她格外动情。',
        actionLabel: '去附近隐蔽公寓偷空独处',
        prompt: '确认街口没人认识，我们一前一后进了文教区旁隐蔽的日租小公寓反锁房门（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '☕ 街口请喝冰拿铁聊两句', prompt: '我顺手买了两杯冰拿铁递过去，借着避阴的由头在树荫下跟她热络地聊了起来。' },
    ],
  },
  {
    id: 'jinshui_resort',
    name: '金水湾半山温泉度假村',
    zone: 'resort_bay',
    icon: '🌴',
    x: 15,
    y: 29,
    priceTier: '¥¥¥',
    tagline: '露天无边际江景泡池与半山竹林私汤，富人度假头牌',
    hours: { open: 12, close: 26, peakStart: 18, peakEnd: 24, label: '12:00–次日02:00' },
    girls: [
      { name: '宋思媛', start: 14, end: 18.5, role: '午后香槟吧歇脚/泡温泉' },
      { name: '许楠', start: 14, end: 17.5, role: '休息日想来看江景温泉' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 露天无边际江景泡池',
        desc: '水雾缭绕对着整条金水河，香槟吧灯光微醺，比基尼与浴袍在雾气里若隐若现。',
        actionLabel: '进露天无边际泡池小酌（¥198）',
        prompt: '我带着她来到「金水湾半山温泉度假村」露天无边际泡池（L1公共雾气池，¥198），端着香槟靠在池边眺望金水河。',
      },
      L2: {
        title: 'L2 · 半山竹林一池一院私汤',
        desc: '顺着竹林石阶拐进独立小院，温热泉水漫过锁骨，水下动作岸上根本看不见。',
        actionLabel: '订半山竹林私汤小院（¥480）',
        prompt: '我预订了「金水湾」半山竹林深处一池一院的私汤温泉（L2半私密区，¥480），滑进温热泉水里从背后将穿泳衣的她搂入怀中。',
      },
      L3: {
        title: 'L3 · 总统温泉别墅落地窗主卧',
        desc: '独栋别墅反锁之后，270°落地窗正对整条夜景金水河，屋内私池水汽氤氲。',
        actionLabel: '入住总统温泉别墅过夜（¥1280）',
        prompt: '我刷卡入住「金水湾」半山总统温泉别墅并反锁庭院大门（L3完全私密区，¥1280），抱着刚披上浴袍的她走向江景大床。',
      },
    },
    interactions: [
      { label: '🥂 点池畔香槟双人套（¥480）', prompt: '我在金水湾半山温泉订了竹林私汤配冰镇香槟（¥480），专程带她逃离县城喧嚣彻底放松。' },
    ],
  },
  {
    id: 'yunding_mansions',
    name: '云顶江景壹号',
    zone: 'resort_bay',
    icon: '🏙️',
    x: 11,
    y: 56,
    priceTier: '¥¥¥',
    tagline: '全县最贵精装江景大平层，270°俯瞰全县霓虹',
    hours: { is24h: true, peakStart: 20, peakEnd: 26, label: '全天刷卡入户（夜景最绝）' },
    girls: [
      { name: '宋思媛', start: 23, end: 27, role: '收工后向往的江景高楼' },
      { name: '赵小弦', start: 19, end: 24, role: '拍高端江景夜景大片' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 挑高入户大堂与恒温泳池',
        desc: '大理石大堂体面光鲜，带县城小妹走过这里瞬间让她们眼中泛起仰慕亮光。',
        actionLabel: '带她参观云顶江景大堂与泳池',
        prompt: '我刷卡带着她穿过「云顶江景壹号」挑高两层的豪华大堂（L1公共区），直接刷专属梯卡上楼。',
      },
      L2: {
        title: 'L2 · 地下豪车库 / 专属入户电梯',
        desc: '地下车库后排与直达户内的专属镜面电梯里，密闭空间的失重感最考验胆子。',
        actionLabel: '在专属入户电梯里趁机贴吻',
        prompt: '专属入户电梯门一合上（L2半私密密闭空间），借着镜面微光我顺手把她按在电梯扶手上低头深吻。',
      },
      L3: {
        title: 'L3 · 270°落地窗江景主卧大床',
        desc: '整座金河县的霓虹在脚下亮着，窗帘半开、落地窗前便是另一个世界。',
        actionLabel: '入驻270°江景私密套房（¥398）',
        prompt: '推开「云顶江景壹号」顶层套房反锁入户门（L3完全私密区，¥398），脚下是整座金河县城的璀璨灯火，我牵着她走向270°落地窗前。',
      },
    },
    interactions: [
      { label: '🌃 开云顶江景套房过夜（¥398）', prompt: '我直接定好云顶江景壹号的高层落地窗套房（¥398），发定位邀她今晚过来看全县夜景。' },
    ],
  },
  {
    id: 'black_gold_lounge',
    name: '黑金私享雪茄会所',
    zone: 'resort_bay',
    icon: '🥃',
    x: 19,
    y: 38,
    priceTier: '¥¥¥',
    tagline: '金水湾深处无招牌会所，江湖话事人与暗门牌局',
    hours: { open: 19, close: 28, peakStart: 21, peakEnd: 27, label: '19:00–次日04:00（熟客制）' },
    girls: [
      { name: '宋思媛', start: 22, end: 26, role: '偶来见熟客谈事' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 门面爵士威士忌吧台',
        desc: '没有招牌只凭熟客领路，吧台里能探到全县最隐秘的资金与风声。',
        actionLabel: '进吧台点单一麦芽探听风声',
        prompt: '我推开「黑金私享雪茄会所」厚重的无牌黑门（L1吧台），点了一杯威士忌不动声色打听金水湾近期的地下风声。',
      },
      L2: {
        title: 'L2 · 隔音暗门牌局与雪茄包房',
        desc: '穿过暗门坐进真皮雪茄房，推筹码之间都是县城真正拍板的人物。',
        actionLabel: '进隔音暗门雪茄包房谈局',
        prompt: '跟着领班穿过隔音暗门走进「黑金会所」雪茄包房（L2半私密圈层区），点支雪茄落座探底。',
      },
      L3: {
        title: 'L3 · 顶层老板娘专属暗室',
        desc: '只有极少数人进得去的顶层暗室，门一锁，谁的地盘谁说了算。',
        actionLabel: '踏入顶层专属暗室密谈',
        prompt: '领班退下并反锁了「黑金会所」顶层暗室的厚重门扉（L3完全私密区），昏暗壁灯下空气陡然绷紧。',
      },
    },
    interactions: [
      { label: '🥃 点威士忌套听江湖内幕（¥380）', prompt: '我在黑金雪茄会所开了瓶单一麦芽威士忌（¥380），借着酒局向场内熟人打听县城暗流。' },
    ],
  },
  {
    id: 'county_hospital',
    name: '金河县人民医院与后街',
    zone: 'outer',
    icon: '🏥',
    x: 70,
    y: 58,
    priceTier: '¥',
    tagline: '24小时急诊与后街便民药房，深夜脆弱时刻最易托付',
    hours: { is24h: true, peakStart: 8, peakEnd: 18, label: '24小时急诊（后街药房通宵）' },
    girls: [
      { name: '周雨柔', start: 10, end: 13, role: '帮家里抓药配药' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 门诊楼与后街24小时药房',
        desc: '深夜常能撞见刚下夜班来买药或看急诊的疲惫小妹，递杯热水就足以破防。',
        actionLabel: '逛后街24小时药房/探病',
        prompt: '我来到「金河县人民医院后街」（L1公共区），在亮着绿灯的24小时药房外买点常备药顺便转转。',
      },
      L2: {
        title: 'L2 · 输液室角落暖光隔帘',
        desc: '拉上输液床边的淡蓝隔帘，替她暖着冰凉的手背陪她轻声说话。',
        actionLabel: '拉上输液隔帘贴身照料',
        prompt: '我拉上医院夜间输液室角落的隔帘（L2半私密区），坐在床边替虚弱的她捂暖冰凉的手指。',
      },
      L3: {
        title: 'L3 · 后街静谧单间陪护旅社',
        desc: '看完急诊不想折腾回远路，就在后街静谧单间帮她盖好被子寸步不离。',
        actionLabel: '带去后街单间细心照看',
        prompt: '取完药后我扶着她走进后街安静的单人客房关门落锁（L3完全私密区），细心替她倒热水擦汗。',
      },
    },
    interactions: [
      { label: '💊 买应急药品与暖贴（¥45）', prompt: '我在医院后街24小时药房顺手买了应急药品、红糖姜茶和暖贴（¥45），准备带给需要照料的她。' },
    ],
  },
  {
    id: 'bus_station',
    name: '县汽车客运站',
    zone: 'outer',
    icon: '🚌',
    x: 80,
    y: 61,
    priceTier: '¥',
    tagline: '城乡班车枢纽，末班车停运后雨棚下等接的小妹',
    hours: { open: 6, close: 22, peakStart: 17, peakEnd: 21.5, label: '06:00–22:00（21:30末班停运）' },
    girls: [
      { name: '韩予棠', start: 17, end: 21.5, role: '站外雨棚等熟人来接' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 候车广场与站外雨棚',
        desc: '末班车一过，拉着行李箱或穿薄衣在便利店门口瑟瑟发抖的姑娘最盼有人来接。',
        actionLabel: '去站外雨棚接刚回县城的熟人',
        prompt: '我骑车赶到「县汽车客运站」站外雨棚（L1广场），一眼看见站在便利店暖光下张望的身影。',
      },
      L2: {
        title: 'L2 · 站旁夜间便利店二楼休息角',
        desc: '端两杯热关东煮躲进角落躲雨，她把冰凉的指尖塞进你外套口袋。',
        actionLabel: '带进便利店暖角喝热汤避雨',
        prompt: '我拉她躲进客运站旁24小时便利店角落（L2半私密区），买了两碗热关东煮递过去替她暖手。',
      },
      L3: {
        title: 'L3 · 顺路接回住处落锁安顿',
        desc: '错过回镇末班车的夜晚，把她稳稳接回自己住处便是一整晚的依赖。',
        actionLabel: '接回自己住处避风过夜',
        prompt: '末班车早已停运，我直接拎起她的箱子带她回到私密住处反锁房门（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '🚕 专车接人显诚意', prompt: '我在客运站外撑着伞等她出站，一把接过她沉甸甸的行李箱护着她上车。' },
    ],
  },
  {
    id: 'industrial_park',
    name: '城南产业园（宏达电子厂）',
    zone: 'outer',
    icon: '🏭',
    x: 45,
    y: 76,
    priceTier: '¥',
    tagline: '换班快餐街烟火冲天，脱下防尘服就换辣妹装的厂妹',
    hours: { is24h: true, peakStart: 18, peakEnd: 21, label: '两班倒全天（18:00–20:30换班最旺）' },
    girls: [
      { name: '周雨柔', start: 18, end: 20, role: '偶来园区宿舍看老乡姐妹' },
    ],
    spaces: {
      L1: {
        title: 'L1 · 厂门快餐街与换班路口',
        desc: '晚班集合与白班下工交错，年轻厂妹脱下防尘服里头就是紧身吊带与超短裤。',
        actionLabel: '换班点去快餐街请吃炒粉',
        prompt: '换班铃响，我站在「城南宏达电子厂」门外热闹的快餐街（L1公共区），笑着拦住刚脱下工服的熟人请吃夜宵。',
      },
      L2: {
        title: 'L2 · 员工宿舍楼下暗荫车棚',
        desc: '宿舍查寝前最后二十分钟，在停满电驴的暗荫车棚里急切相拥偷吻。',
        actionLabel: '去宿舍楼下暗荫车棚送别',
        prompt: '快到厂区查寝点，我把她送进宿舍楼下灯光昏暗的电驴车棚（L2半私密区），靠着立柱低头吻别。',
      },
      L3: {
        title: 'L3 · 园外日租单间逃离流水线',
        desc: '帮她请假逃离闷热流水线一晚，在安静软床里彻底释放压抑许久的野性。',
        actionLabel: '带她逃离园区进软床私密房',
        prompt: '我干脆带她逃离喧闹的城南工业路，在园外安静的单间反锁房门（L3完全私密区）。',
      },
    },
    interactions: [
      { label: '💼 园区送样衣到医院（赚¥150）', prompt: '我顺路在城南园区门房接了趟送样衣到县医院的跑腿活（赚¥150）。' },
    ],
  },
]);

const NON_PURCHASABLE_PUBLIC_IDS = new Set(['county_school', 'county_hospital', 'bus_station', 'industrial_park']);

function buildHoursByMode(mode = 'day') {
  if (mode === '24h') return { is24h: true, peakStart: 20, peakEnd: 26, label: '24小时营业/刷卡入户' };
  if (mode === 'night') return { open: 18.5, close: 27, peakStart: 21, peakEnd: 26, label: '18:30–次日03:00' };
  if (mode === 'spa') return { open: 13, close: 27, peakStart: 20, peakEnd: 26, label: '13:00–次日03:00' };
  if (mode === 'morning') return { open: 6, close: 13.5, peakStart: 7, peakEnd: 11, label: '06:00–13:30（早市旺时）' };
  return { open: 9.5, close: 22.5, peakStart: 15, peakEnd: 21.5, label: '09:30–22:30' };
}

function enrichCoreBuilding(raw) {
  const prop = getPurchasablePropertyByLocation(raw.id);
  const purchasable = Boolean(prop) && !NON_PURCHASABLE_PUBLIC_IDS.has(raw.id);
  return Object.freeze({
    ...raw,
    isCoreLandmark: true,
    purchasable,
    assetKey: prop?.assetKey || '',
    propertyName: prop?.propertyName || raw.name,
    buyPrice: prop?.price || 0,
    buyPriceLabel: prop ? formatYuanPrice(prop.price) : '',
    rentMin: prop?.rentMin || 0,
    rentMax: prop?.rentMax || 0,
    business: Boolean(prop?.business),
    archetype: prop?.archetype || 'billiard',
  });
}

function buildExtraPurchasableBuilding(prop) {
  const name = prop.locationName || prop.propertyName;
  const priceTier = prop.price >= 5000000 ? '¥¥¥' : prop.price >= 1000000 ? '¥¥' : '¥';
  const buyPriceLabel = formatYuanPrice(prop.price);
  const bizTag = prop.business ? '经营旺铺' : '私密住宅';
  return Object.freeze({
    id: prop.id,
    name,
    zone: prop.zone || 'old',
    icon: prop.icon || '🏢',
    x: prop.x,
    y: prop.y,
    priceTier,
    tagline: prop.tagline || `金河县官方挂牌${bizTag}「${prop.propertyName}」（买断价 ${buyPriceLabel}），盘下即可进入 90° 三层室内装修改造`,
    hours: buildHoursByMode(prop.hoursMode),
    girls: [],
    isCoreLandmark: false,
    purchasable: true,
    assetKey: prop.assetKey,
    propertyName: prop.propertyName,
    buyPrice: prop.price,
    buyPriceLabel,
    rentMin: prop.rentMin || 0,
    rentMax: prop.rentMax || 0,
    business: Boolean(prop.business),
    archetype: prop.archetype || 'billiard',
    spaces: {
      L1: {
        title: prop.business ? 'L1 · 营业门面与接待大厅' : 'L1 · 入户玄关与起居客厅',
        desc: `「${name}」的开放门面空间，往来客流与街坊动静尽收眼底，随时可踩点估值或谈盘下。`,
        actionLabel: `走进「${name}」打探实况`,
        prompt: `我来到金河县「${name}」（L1门面接待区），顺便观察客流与格局，盘算着把「${prop.propertyName}」拿下来的门道。`,
      },
      L2: {
        title: prop.business ? 'L2 · 半封闭雅间 / VIP 卡座' : 'L2 · 采光阳台与半私密休闲厅',
        desc: `拉上柔帘隔出只属于两人的私语角落，盘下改造后还能随心摆放 29 件写实家具。`,
        actionLabel: `进「${name}」半封闭隔间独处`,
        prompt: `我拉着她走进「${name}」深处半遮挡的安静隔间（L2半私密区），低声笑着聊起这栋楼以后的打算。`,
      },
      L3: {
        title: prop.business ? 'L3 · 反锁老板私密套间' : 'L3 · 反锁全景主卧暗室',
        desc: `只认房主的顶层私密房间，反锁房门后与外界彻底隔绝，买下即解锁三层装修改造。`,
        actionLabel: `进「${name}」顶层私密套间反锁`,
        prompt: `确认无人打扰后，我带着她步入「${name}」顶层私密套间并顺手反锁房门（L3完全私密区）。`,
      },
    },
    interactions: [
      { label: `🔑 询价/买断 ${prop.propertyName}（${buyPriceLabel}）`, prompt: `确认买断 ${prop.propertyName}` },
      { label: `📍 约熟人来「${name}」看场子`, prompt: `我发定位邀她来「${name}」碰头，顺便带她看看这处准备拿下的地盘。` },
    ],
  });
}

const ENRICHED_CORE_BUILDINGS = COUNTY_INTERACTIVE_BUILDINGS.map(enrichCoreBuilding);
const CORE_ID_SET = new Set(ENRICHED_CORE_BUILDINGS.map((b) => b.id));
export const EXTRA_PURCHASABLE_BUILDINGS = Object.freeze(
  OFFICIAL_PURCHASABLE_PROPERTIES.filter((p) => !CORE_ID_SET.has(p.id)).map(buildExtraPurchasableBuilding),
);
export const ALL_OFFICIAL_COUNTY_BUILDINGS = Object.freeze([
  ...ENRICHED_CORE_BUILDINGS,
  ...EXTRA_PURCHASABLE_BUILDINGS,
]);

const BUILDING_BY_ID = new Map(ALL_OFFICIAL_COUNTY_BUILDINGS.map((b) => [b.id, b]));
const CUSTOM_BUILDINGS_KEY = 'jinhe_county_custom_buildings_v1';
const MEMORY_CUSTOM_BUILDINGS = new Map();

export const CUSTOM_BUILDING_PRESETS = Object.freeze({
  nightclub: {
    label: '夜场 / 酒吧 / 台球会所',
    icon: '🥂',
    priceTier: '¥¥¥',
    hours: { open: 19, close: 27, peakStart: 21, peakEnd: 26, label: '19:00–次日03:00' },
    fallbackPlaceId: 'paris_bar',
  },
  apartment: {
    label: '私密公寓 / 江景落脚点',
    icon: '🏠',
    priceTier: '¥¥',
    hours: { is24h: true, peakStart: 20, peakEnd: 26, label: '24小时刷卡进出' },
    fallbackPlaceId: 'yunding_mansions',
  },
  spa: {
    label: '足疗 / 按摩 / 温泉私汤',
    icon: '🛋️',
    priceTier: '¥¥',
    hours: { open: 13, close: 27, peakStart: 20, peakEnd: 26, label: '13:00–次日03:00' },
    fallbackPlaceId: 'longteng_spa',
  },
  shop: {
    label: '铺面 / 夜市摊 / 奶茶店',
    icon: '🏮',
    priceTier: '¥',
    hours: { open: 10, close: 23, peakStart: 17, peakEnd: 22.5, label: '10:00–23:00' },
    fallbackPlaceId: 'night_market',
  },
  studio: {
    label: '摄影 / 直播 / 琴行工作室',
    icon: '📸',
    priceTier: '¥¥',
    hours: { open: 11, close: 24, peakStart: 18, peakEnd: 23.5, label: '11:00–24:00' },
    fallbackPlaceId: 'photo_studio',
  },
});

export function inferCountyZoneByCoords(x, y) {
  if (y < 43) {
    if (x < 25) return 'resort_bay';
    return 'north';
  }
  if (y > 70) return 'outer';
  if (x < 18) return 'resort_bay';
  if (x < 40) return 'old';
  if (x < 57 && y >= 57) return 'gold';
  if (x < 68) return 'river';
  return 'outer';
}

export function listCustomCountyBuildings(scopeKey = 'default') {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${CUSTOM_BUILDINGS_KEY}:${scopeKey}`);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    }
  } catch {}
  return Array.isArray(MEMORY_CUSTOM_BUILDINGS.get(scopeKey))
    ? [...MEMORY_CUSTOM_BUILDINGS.get(scopeKey)]
    : [];
}

export function saveCustomCountyBuilding(scopeKey = 'default', draft = {}) {
  const name = String(draft.name || '').trim().slice(0, 24);
  if (!name) return null;
  const presetKey = CUSTOM_BUILDING_PRESETS[draft.preset] ? draft.preset : 'apartment';
  const preset = CUSTOM_BUILDING_PRESETS[presetKey];
  const x = Math.max(4, Math.min(96, Math.round(Number(draft.x) || 50)));
  const y = Math.max(8, Math.min(94, Math.round(Number(draft.y) || 55)));
  const id = String(draft.id || `custom_${Date.now()}`);
  const assignedGirls = Array.isArray(draft.girls)
    ? draft.girls.map((g) => (typeof g === 'string'
        ? { name: g, start: 0, end: 24, role: '玩家指派常驻/看店' }
        : g))
    : [];

  const hoursMode = String(draft.hoursMode || 'preset');
  const hours = hoursMode === '24h'
    ? { is24h: true, peakStart: 20, peakEnd: 26, label: '24小时全天营业' }
    : hoursMode === 'night'
      ? { open: 18, close: 26, peakStart: 20, peakEnd: 25, label: '18:00–次日02:00' }
      : hoursMode === 'day'
        ? { open: 9, close: 22, peakStart: 14, peakEnd: 21, label: '09:00–22:00' }
        : preset.hours;

  const building = {
    id,
    name,
    isCustom: true,
    ownedByPlayer: Boolean(draft.ownedByPlayer),
    preset: presetKey,
    zone: draft.zone || inferCountyZoneByCoords(x, y),
    icon: String(draft.icon || preset.icon || '⭐').slice(0, 4),
    x,
    y,
    priceTier: String(draft.priceTier || preset.priceTier || '¥¥'),
    tagline: String(draft.tagline || `玩家自建于金河县的专属地标「${name}」`).slice(0, 100),
    customImageUrl: String(draft.customImageUrl || '').trim(),
    fallbackPlaceId: preset.fallbackPlaceId,
    hours,
    girls: assignedGirls,
    spaces: {
      L1: {
        title: 'L1 · 门面接待区',
        desc: String(draft.l1Desc || `「${name}」的开放门面区域，迎客寒暄、打听县城风声。`).slice(0, 140),
        actionLabel: `走进「${name}」门面巡视`,
        prompt: `我来到自己常去的「${name}」（L1门面接待区），四下打量眼下的客流与熟人。`,
      },
      L2: {
        title: 'L2 · 半封闭雅间 / 卡座',
        desc: String(draft.l2Desc || `「${name}」里拉帘半遮的安静角落，最适合贴耳谈心与升温试探。`).slice(0, 140),
        actionLabel: `进「${name}」半封闭雅间独处`,
        prompt: `我拉着她走进「${name}」深处拉上软帘的半封闭雅间（L2半私密区），低声凑近她耳边试探。`,
      },
      L3: {
        title: 'L3 · 反锁私密主卧 / 暗室',
        desc: String(draft.l3Desc || `「${name}」最深处只认主人的反锁私密房间，完全隔绝外界喧嚣。`).slice(0, 140),
        actionLabel: `反锁「${name}」私密里间缠绵`,
        prompt: `我带她进了「${name}」最深处的私密套间并顺手反锁房门（L3完全私密区）。`,
      },
    },
    interactions: [
      ...(draft.ownedByPlayer
        ? [{ label: '💼 巡店查账/慰劳看店小妹', prompt: `我作为老板回「${name}」巡了一圈店，顺手给看店的小妹发了红包慰劳。` }]
        : []),
      { label: `📍 邀熟人来「${name}」碰头`, prompt: `我发了「${name}」的定位给熟人，约她今晚直接过来找我。` },
    ],
  };

  const list = listCustomCountyBuildings(scopeKey).filter((item) => item.id !== id);
  const next = [building, ...list].slice(0, 30);
  MEMORY_CUSTOM_BUILDINGS.set(scopeKey, next);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${CUSTOM_BUILDINGS_KEY}:${scopeKey}`, JSON.stringify(next));
    }
  } catch {}
  return building;
}

export function deleteCustomCountyBuilding(scopeKey = 'default', buildingId) {
  const next = listCustomCountyBuildings(scopeKey).filter((item) => item.id !== buildingId);
  MEMORY_CUSTOM_BUILDINGS.set(scopeKey, next);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${CUSTOM_BUILDINGS_KEY}:${scopeKey}`, JSON.stringify(next));
    }
  } catch {}
  return next;
}

export function listAllCountyInteractiveBuildings(scopeKey = 'default') {
  return [...listCustomCountyBuildings(scopeKey), ...ALL_OFFICIAL_COUNTY_BUILDINGS];
}

export function getCountyBuildingById(id, scopeKey = 'default') {
  const key = String(id || '').trim();
  if (!key) return null;
  const customHit = listCustomCountyBuildings(scopeKey).find((b) => b.id === key);
  if (customHit) return customHit;
  return BUILDING_BY_ID.get(key) || null;
}

/**
 * 本地 0 Token 解析游戏时间字符串（如 "周五 16:30"、"凌晨 01:20"、"夜晚"）→ 浮点小时 0..24
 */
export function parseGameClockHour(timeText) {
  const s = String(timeText || '').trim();
  if (!s) return 21.5; // 默认金河夜场黄金时刻
  const hm = s.match(/(?:^|[^\d])(\d{1,2})\s*[:：]\s*(\d{2})/);
  if (hm) {
    let hr = Number(hm[1]);
    const min = Number(hm[2]);
    if (Number.isFinite(hr) && Number.isFinite(min)) {
      if (/(?:下午|傍晚|晚上|夜里|深夜)/.test(s) && hr >= 1 && hr <= 11) hr += 12;
      if (/(?:凌晨|半夜)/.test(s) && hr === 12) hr = 0;
      return ((hr % 24) + 24) % 24 + Math.min(59, Math.max(0, min)) / 60;
    }
  }
  if (/凌晨|半夜|午夜|子时|丑时/.test(s)) return 1.0;
  if (/深夜|亥时/.test(s)) return 23.0;
  if (/晚上|夜晚|夜里|入夜|戌时/.test(s)) return 21.0;
  if (/傍晚|黄昏|酉时/.test(s)) return 18.0;
  if (/下午|申时|未时/.test(s)) return 15.5;
  if (/中午|正午|午时/.test(s)) return 12.5;
  if (/上午|巳时|辰时/.test(s)) return 10.0;
  if (/清晨|早上|卯时/.test(s)) return 7.5;
  return 21.5;
}

function isHourInSpan(hour, start, end) {
  if (start === undefined || end === undefined) return false;
  if (end <= 24) return hour >= start && hour < end;
  // 跨午夜（例如 16..26 代表 16:00–次日 02:00）
  return hour >= start || hour < (end - 24);
}

/**
 * 本地确定性计算任意建筑在当前游戏时钟下的实时营业状态（0 Token）
 */
export function evaluateBuildingOpenState(building, timeText = '') {
  const hour = parseGameClockHour(timeText);
  const isNight = hour >= 18.5 || hour < 6;
  const hrs = building?.hours || { is24h: true, label: '全天开放' };

  let open = false;
  let peak = false;
  let closingSoon = false;

  if (hrs.is24h) {
    open = true;
    peak = hrs.peakStart !== undefined ? isHourInSpan(hour, hrs.peakStart, hrs.peakEnd) : false;
  } else if (Array.isArray(hrs.windows)) {
    for (const [st, ed] of hrs.windows) {
      if (isHourInSpan(hour, st, ed)) {
        open = true;
        if (ed - hour <= 0.75 && ed - hour > 0) closingSoon = true;
      }
    }
    peak = hrs.peakStart !== undefined ? isHourInSpan(hour, hrs.peakStart, hrs.peakEnd) : open;
  } else {
    open = isHourInSpan(hour, hrs.open, hrs.close);
    if (open) {
      const normalizedHour = hrs.close > 24 && hour < (hrs.close - 24) ? hour + 24 : hour;
      if (hrs.close - normalizedHour <= 1 && hrs.close - normalizedHour > 0) {
        closingSoon = true;
      }
      peak = hrs.peakStart !== undefined ? isHourInSpan(hour, hrs.peakStart, hrs.peakEnd) : false;
    }
  }

  let statusCode = 'closed';
  let statusBadge = '⚫ 已打烊';
  if (hrs.is24h && peak) {
    statusCode = 'peak';
    statusBadge = '🔥 24h·黄金时段';
  } else if (hrs.is24h) {
    statusCode = 'always';
    statusBadge = '🟢 24h营业中';
  } else if (closingSoon) {
    statusCode = 'closing_soon';
    statusBadge = '🟠 即将打烊';
  } else if (peak) {
    statusCode = 'peak';
    statusBadge = '🔥 黄金夜场';
  } else if (open) {
    statusCode = 'open';
    statusBadge = '🟢 营业中';
  }

  return {
    hour,
    isNight,
    open,
    peak,
    closingSoon,
    statusCode,
    statusBadge,
    hoursLabel: hrs.label || '全天开放',
  };
}

/**
 * 结合真实存档角色位置 + 世界书时段作息，算出当前时刻在这个建筑里会出现的小妹名单
 */
export function resolveBuildingPresentGirls(building, { timeText = '', liveActors = [], currentPlaceName = '' } = {}) {
  if (!building) return [];
  const hour = parseGameClockHour(timeText);
  const result = [];
  const seen = new Set();

  // 1. 优先把存档里实打实在场的/MVU定位在此的角色置顶标绿
  for (const a of Array.isArray(liveActors) ? liveActors : []) {
    const nm = String(a?.name || '').trim();
    if (!nm || seen.has(nm)) continue;
    const loc = String(a?.profile?.location || (a?.present ? currentPlaceName : '') || '').trim();
    const hit =
      loc &&
      (loc === building.name ||
        loc.includes(building.name) ||
        building.name.includes(loc) ||
        (building.id === 'night_market' && /夜市|解放路/.test(loc)) ||
        (building.id === 'billiard_hall' && /台球|皇冠/.test(loc)) ||
        (building.id === 'paris_bar' && /夜巴黎/.test(loc)) ||
        (building.id === 'longteng_spa' && /龙腾/.test(loc)));
    if (hit) {
      seen.add(nm);
      result.push({
        name: nm,
        confirmed: true,
        role: a.present ? '● 此刻就在现场' : `● 存档定位：${loc}`,
        favor: Number(a?.profile?.favor ?? a?.favor ?? 0) || 0,
        avatar: resolveCountyBuiltinPortrait(nm),
      });
    }
  }

  // 2. 再按世界书真实班表/时段推演此刻会在此建筑出现的小妹
  for (const g of Array.isArray(building.girls) ? building.girls : []) {
    if (seen.has(g.name)) continue;
    const onShift = isHourInSpan(hour, g.start, g.end);
    seen.add(g.name);
    result.push({
      name: g.name,
      confirmed: false,
      onShift,
      role: onShift ? `✨ 此刻常在 · ${g.role}` : `🕒 ${g.start}:00后 · ${g.role}`,
      favor: null,
      avatar: resolveCountyBuiltinPortrait(g.name),
    });
  }

  return result;
}

/**
 * 汇总某个县城建筑的完整实景视图卡数据（含实景图、营业状态、L1/L2/L3 空间与人物）
 */
export function buildCountyBuildingCard(buildingId, { scopeKey = 'default', timeText = '', liveActors = [], currentPlaceName = '', sceneSeed = 0 } = {}) {
  const b = getCountyBuildingById(buildingId, scopeKey) || COUNTY_INTERACTIVE_BUILDINGS[0];
  const openState = evaluateBuildingOpenState(b, timeText);
  const girls = resolveBuildingPresentGirls(b, { timeText, liveActors, currentPlaceName });
  const sceneUrl = b.customImageUrl
    ? b.customImageUrl
    : resolveCountySceneBackdrop({ placeId: b.fallbackPlaceId || b.id, placeName: b.name, sceneSeed });
  return {
    building: b,
    openState,
    girls,
    sceneUrl,
  };
}

export function listAllCounty74Scenes() {
  return Object.entries(COUNTY_V55_LOCATION_SCENES).map(([id, info]) => ({
    id,
    name: info.name,
    url: info.url,
    building: getCountyBuildingById(id),
  }));
}
