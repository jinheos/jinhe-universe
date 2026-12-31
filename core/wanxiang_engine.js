import {scanFields,domains,fieldSummary,extractFloorSnapshot} from './universal_var_bridge.js';
/**
 * 金河宇宙 OS · 「万相」声明式动态状态栏引擎（v3.0.1 Phase 2）
 *
 * 严格对齐第 11.4 节「70% 通用底座 + 30% 单卡插槽」：
 * - 标准化 7 组数据契约：meta / sections / metrics / cast / deltas / slots / theme
 * - 栏目 (sections) 与指标 (metrics) 彻底分离，支持 6 / 9 / 12 项自由定义与条件渐进解锁
 * - 字段路径映射：无需改动旧卡变量名，纯声明式 JSON 配置即可接入第四张及任意新卡
 * - 人物志保留稳定 actorId（严禁按姓名去重），9 类可选档案块有数据才展示
 * - 全程接入 luanhong_gate.js，大学 0 阶段绝不泄漏乱红真名
 */

import {
  CAST_PROFILE_BLOCKS,
  FLOOR_VAR_STATES,
  resolveEraArtifact,
} from './v3_contracts.js';
import { inspectLatestFloorStat, isPhysicallyPresentActor, sniffSessionStateFromChat } from './interceptor.js';
import { diagnoseFloorVariableState, diffStatObjects } from './mvu_guard.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const ERA_SHELL_DEFAULTS = Object.freeze({
  ancient: {
    shellId: 'ledger',
    eraLabel: '古代宗族',
    deltaTitle: '家书 · 本旬纪事',
    updateMicrocopy: '本旬入账',
    emptyDeltaText: '这一页暂未添新事。',
  },
  modern: {
    shellId: 'phone',
    eraLabel: '现代金河',
    deltaTitle: '本轮动态',
    updateMicrocopy: '刚刚同步',
    emptyDeltaText: '暂无新通知，一切如常。',
  },
  carnation: {
    shellId: 'phone',
    eraLabel: '名利暗线',
    deltaTitle: '名帖 · 近况',
    updateMicrocopy: '名帖已刷新',
    emptyDeltaText: '局势暂稳，未起波澜。',
  },
  wasteland: {
    shellId: 'terminal',
    eraLabel: '废土余烬',
    deltaTitle: '营地简报',
    updateMicrocopy: '读数已刷新',
    emptyDeltaText: '暂未收到新的营地消息。',
  },
  default: {
    shellId: 'paper',
    eraLabel: '金河宇宙',
    deltaTitle: '本轮纪要',
    updateMicrocopy: '状态已更新',
    emptyDeltaText: '本轮暂无新消息。',
  },
});

/**
 * 内置标杆卡声明式配置（示范 6 栏 / 9 栏 / 12 栏自由差异化；
 * 任何第 4 张或新卡均可通过传入 cardConfig 纯 JSON 覆盖，无需修改插件源码）
 */
export const BUILTIN_CARD_PRESETS = Object.freeze({
  'jinhe.modern.county': {
    cardId: 'jinhe.modern.county',
    era: 'modern',
    shellId: 'phone',
    sections: [
      { id: 'overview', label: '此刻动态', icon: '讯', order: 1 },
      { id: 'girls', label: '县城熟人', icon: '友', order: 2 },
      { id: 'wallet', label: '兜里票子', icon: '钱', order: 3 },
      { id: 'map', label: '街头去处', icon: '街', order: 4 },
      { id: 'moments', label: '吃瓜圈子', icon: '瓜', order: 5 },
      { id: 'legacy', label: '旧物与痕', icon: '印', order: 6 },
    ],
    metrics: [
      { id: 'cash', label: '手头现金', path: ['主角.现金', '资产.现金', 'player.cash'], kind: 'counter', priority: 'pin' },
      { id: 'time', label: '当前时段', path: ['时间', 'scene.time', 'scene.time_slot', '世界.时间'], kind: 'badge', priority: 'pin' },
      { id: 'place', label: '所在地点', path: ['地点', 'scene.placeName', 'scene.location_name', '世界.地点'], kind: 'badge', priority: 'pin' },
      { id: 'stamina', label: '精力体力', path: ['主角.体力', '主角.精力', 'player.stamina'], kind: 'meter', max: 100, priority: 'pin' },
      { id: 'vibe', label: '现场氛围', path: ['scene.vibe_note', '世界.氛围'], kind: 'badge', priority: 'normal' },
      { id: 'rep', label: '县城风评', path: ['主角.名声', '声望'], kind: 'meter', max: 100, priority: 'normal' },
    ],
    slots: [
      { id: 'phone_chat', label: '九号随身机', icon: '机', action: 'card:open_phone' },
    ],
  },
  'jinhe.ancient.family': {
    cardId: 'jinhe.ancient.family',
    era: 'ancient',
    shellId: 'ledger',
    sections: [
      { id: 'estate', label: '府邸', icon: '邸', order: 1 },
      { id: 'genealogy', label: '宗谱', icon: '谱', order: 2 },
      { id: 'court', label: '门庭', icon: '庭', order: 3 },
      { id: 'world', label: '天下', icon: '天', order: 4, visibleWhen: { path: '家族.门第等级', op: '>=', value: 1 } },
      { id: 'marriage', label: '姻亲', icon: '聘', order: 5, visibleWhen: { path: '家族.门第等级', op: '>=', value: 2 } },
      { id: 'ancestral', label: '祖法', icon: '法', order: 6, visibleWhen: { path: '家族.门第等级', op: '>=', value: 2 } },
      { id: 'blessing', label: '气运请灵', icon: '灵', order: 7, visibleWhen: { path: '家族.门第等级', op: '>=', value: 3 } },
      { id: 'chronicle', label: '春秋留碑', icon: '碑', order: 8 },
    ],
    metrics: [
      { id: 'rank', label: '门第', path: ['家族.门第名称', '结算面板.当前门第名称', '家族.门第等级'], kind: 'badge', priority: 'pin' },
      { id: 'wealth', label: '家底', path: ['家族.家底阶品', '结算面板.当前家底阶品', '账房.公账现银文'], kind: 'badge', priority: 'pin' },
      { id: 'fortune', label: '气运', path: ['家族.气运'], kind: 'counter', priority: 'normal' },
      { id: 'personal_cash', label: '盘缠', path: ['家乘联动.始祖.个人盘缠'], kind: 'counter', priority: 'normal' },
      { id: 'public_cash', label: '公账', path: ['家乘联动.银账.公账','家族.银两'], kind: 'counter', priority: 'pin' },
      { id: 'estate_scale', label: '祖宅', path: ['家乘联动.大府.地块.length', '府邸与营造.宅院气象阶位'], kind: 'counter', priority: 'pin' },
      { id: 'incense', label: '香火', path: ['家族.香火', '家族.声望维度.清誉'], kind: 'counter', priority: 'normal' },
    ],
    slots: [
      { id: 'jiacheng_law', label: '五阶祖法与刻碑', icon: '法', action: 'card:open_chronicle' },
    ],
  },
  'jinhe.wasteland.torch': {
    cardId: 'jinhe.wasteland.torch',
    era: 'wasteland',
    shellId: 'terminal',
    sections: [
      { id: 'hud', label: '终端总览', icon: '仪', order: 1 },
      { id: 'crew', label: '同行幸存者', icon: '队', order: 2 },
      { id: 'supplies', label: '口粮与水', icon: '粮', order: 3 },
      { id: 'fuel', label: '燃料电力', icon: '电', order: 4 },
      { id: 'order', label: '聚落秩序', icon: '序', order: 5 },
      { id: 'morale', label: '营地士气', icon: '志', order: 6 },
      { id: 'rad', label: '辐射警报', icon: '警', order: 7 },
      { id: 'radio', label: '地下电台', icon: '波', order: 8 },
      { id: 'trade', label: '旧游商市', icon: '商', order: 9 },
      { id: 'blueprint', label: '工程蓝图', icon: '图', order: 10 },
      { id: 'expedition', label: '废墟勘探', icon: '探', order: 11 },
      { id: 'archive', label: '余烬石碑', icon: '碑', order: 12 },
    ],
    metrics: [
      { id: 'order', label: '秩序浓度', path: ['结算面板.当前秩序浓度', '聚落.秩序', '秩序'], kind: 'meter', max: 100, priority: 'pin' },
      { id: 'rad', label: '天象与辐射', path: ['世界.天象与辐射', '环境.辐射', '辐射'], kind: 'badge', priority: 'pin' },
      { id: 'pop', label: '实控人口', path: ['结算面板.实控总人口', '聚落.人口', '人口'], kind: 'counter', priority: 'pin' },
      { id: 'place', label: '当前地点', path: ['世界.地点', '世界.当前地点', '地点'], kind: 'badge', priority: 'normal' },
    ],
    slots: [
      { id: 'radio_937', label: '93.7 地下电台', icon: '波', action: 'card:open_radio' },
    ],
  },
  'jinhe.modern.campus': {
    cardId: 'jinhe.modern.campus',
    era: 'modern',
    shellId: 'phone',
    sections: [
      { id: 'campus', label: '校园此刻', icon: '校', order: 1 },
      { id: 'friends', label: '同窗人物', icon: '友', order: 2 },
      { id: 'schedule', label: '课表日程', icon: '课', order: 3 },
      { id: 'wall', label: '表白墙', icon: '墙', order: 4 },
      { id: 'club', label: '社团活动', icon: '社', order: 5 },
      { id: 'memory', label: '旧日留痕', icon: '痕', order: 6 },
    ],
    metrics: [
      { id: 'day', label: '学期日程', path: ['世界.日期', '世界.时间', '世界.时段', '时间', '校园.日期', 'scene.time'], kind: 'badge', priority: 'pin' },
      { id: 'place', label: '校园位置', path: ['世界.当前地点', '环境.当前位置', '地点', 'scene.placeName'], kind: 'badge', priority: 'pin' },
      { id: 'cash', label: '持有金钱', path: ['主角.持有金钱', '主角.金钱', 'cash'], kind: 'counter', priority: 'pin' },
      { id: 'weather', label: '天气', path: ['世界.天气', '环境.天气'], kind: 'badge', priority: 'normal' },
    ],
    slots: [],
  },
  'jinhe.modern.carnation': {
    cardId: 'jinhe.modern.carnation',
    era: 'carnation',
    shellId: 'phone',
    sections: [
      { id: 'scene', label: '名帖此刻', icon: '帖', order: 1 },
      { id: 'cast', label: '在场人物', icon: '人', order: 2 },
      { id: 'clue', label: '局势线索', icon: '线', order: 3 },
      { id: 'notes', label: '私人手记', icon: '记', order: 4 },
    ],
    metrics: [
      { id: 'place', label: '所在场所', path: ['地点', 'scene.location_name', 'scene.placeName'], kind: 'badge', priority: 'pin' },
      { id: 'time', label: '时刻', path: ['时间', 'scene.time_slot', 'scene.time'], kind: 'badge', priority: 'pin' },
      { id: 'cash', label: '手头资金', path: ['player.cash', '资产.现金'], kind: 'counter', priority: 'pin' },
      { id: 'rep', label: '会所声望', path: ['club.reputation', '声望'], kind: 'meter', max: 100, priority: 'normal' },
    ],
    placeDirectory: [
      // ── 庄园全景总览点位 ──
      { id: 'club_front_plaza', name: '庄园前庭·迎宾喷泉广场', desc: '圆形石砖大道与大型喷泉迎宾广场，黑车车队抵离与正门门楼入口。', frequentActors: ['周思雨', '沈韵'] },
      { id: 'club_hall', name: '主楼·一层迎宾大厅', desc: '百米级深灰大理石挑高大中庭，中央发光红康乃馨水景装置、双侧旋转楼梯与左右壁炉沙龙。', frequentActors: ['周思雨', '沈韵', '林岚'] },
      { id: 'club_baihua', name: '主楼·二层百花廊', desc: '圆形中庭天井与周雨彤值守圆厅，两翼二十余间发光磨砂玻璃屏风花台，西连廊通选美专馆。', frequentActors: ['周雨彤', '沈曼', '林雅琪', '邓阿桃'] },
      { id: 'club_jinfen', name: '主楼·三层金粉厅', desc: '暗红地毯大回廊与鎏金服务中枢，木本名花 VIP 套房群与背侧单向观察暗廊，东连廊通百合楼。', frequentActors: ['钱惠', '赵婉清', '赵美琳', '陆曼'] },
      { id: 'club_zhizhen', name: '主楼·四层至臻殿', desc: '生物识别专梯直达；中央帝国贵妃阁与黑曜石汤池，四周展开至臻五芳五大专属宫殿。', frequentActors: ['苏晚凝', '陈若水', '顾倾城', '林清欢', '叶霜华'] },
      { id: 'club_baihe_lounge', name: '东侧百合楼·花瓣温泉泻湖', desc: '东翼粉紫社交酒廊与旋转舞台，直通多层跌水发光花瓣露天温泉泻湖群。', frequentActors: ['沈幼薇', '林岚', '顾倾城'] },
      { id: 'club_baihe_garden', name: '东侧百合楼·套房与空中花园', desc: '东翼两排法式花卉私享套房与三层露天玫瑰空中花园茶亭，三楼拱廊连回主楼。', frequentActors: ['林清欢', '苏晚凝', '赵美琳'] },
      { id: 'club_pageant_wing', name: '西侧特区·选美专馆', desc: '水晶宫级选美剧院展厅、后台化妆 SPA 区、迎宾酒廊与二层四大主题密室及安保指挥中心。', frequentActors: ['汉娜', '费利西亚', '罗莎琳德', '维罗妮卡', '凯瑟琳'] },
      { id: 'club_mixed_vip', name: '西翼特区·混合VIP悬崖酒廊', desc: '独立悬崖现代侧翼；双层环形吧台、A/B 卡座、雪茄牌桌包厢与三座无边泳池露台死角。', frequentActors: ['汉娜', '索菲亚', '维多利亚', '陆曼'] },
      { id: 'club_office_backyard', name: '南侧后院·管理体检区与停机坪', desc: '围墙合围的行政车队、停机坪、沈韵/赵婉清总部办公区与林姐体检形体学院。', frequentActors: ['沈韵', '赵婉清', '林淑华'] },
      { id: 'club_dungeon', name: '地下一层·红蕊调教室入口', desc: '后院安全暗梯直降地下重型双开隔音钢门，通往暗红穹顶主区与暗金金库。', frequentActors: ['林淑华', '沈韵'] },
      // ── 各层/各楼内部细化房间目录 ──
      { id: 'club_1f_atrium', name: '中央康乃馨花艺水景中庭', desc: '八角水池中央矗立巨型发光红康乃馨雕塑，鎏金列柱环绕。', frequentActors: ['周思雨', '沈韵'] },
      { id: 'club_1f_stairs', name: '双侧旋转楼梯与黄铜电梯厅', desc: '马蹄形双侧旋转大理石楼梯与整排黄铜贵宾电梯。', frequentActors: ['周思雨'] },
      { id: 'club_1f_west_salon', name: '西翼壁炉贵宾沙龙与室内花庭', desc: '多组壁炉丝绒沙龙与室内喷泉花园中庭。', frequentActors: ['林岚'] },
      { id: 'club_1f_east_rotunda', name: '东翼圆形香槟酒廊与宴会厅', desc: '圆形香槟吧台与多间高规格私人宴会厅。', frequentActors: ['沈韵', '林岚'] },
      { id: 'club_2f_center', name: '百花廊中庭值守圆厅', desc: '俯瞰一层中庭的圆形值守大厅，周雨彤日常坐镇调度。', frequentActors: ['周雨彤'] },
      { id: 'club_2f_west_booths', name: '西段磨砂屏风花台雅座', desc: '十余间发光磨砂玻璃花卉屏风半隔断花台，配室内喷泉。', frequentActors: ['沈曼', '林雅琪'] },
      { id: 'club_2f_east_booths', name: '东段磨砂屏风花台与香槟吧', desc: '东段雅座群与独立香槟吧台，常有见习与老客对坐。', frequentActors: ['邓阿桃', '周雨彤'] },
      { id: 'club_3f_rotunda', name: '金粉厅中央鎏金服务圆厅', desc: '钱惠与赵婉清打理的三层核心中枢，掌控八大名花套房排期。', frequentActors: ['钱惠', '赵婉清'] },
      { id: 'club_3f_suites_west', name: '暗香·梅与浮光·桂 VIP 套房', desc: '西翼木本名花总统级包厢群，配红木茶席与丝绸卧榻。', frequentActors: ['赵美琳', '钱惠'] },
      { id: 'club_3f_suites_east', name: '春睡·海棠与夜合·木槿 VIP 套房', desc: '东翼木本名花豪华套房群，带私密露台与独立卫浴。', frequentActors: ['陆曼', '赵婉清'] },
      { id: 'club_3f_secret_corridor', name: '背侧单向透视隐秘观察暗廊', desc: '藏于紫檀衣柜暗门后的整条单向透视暗廊，仅高层可入。', frequentActors: ['沈韵', '赵婉清'] },
      { id: 'club_4f_guifei', name: '中央贵妃阁·圆床与黑曜石汤池', desc: '四层中枢帝国贵妃阁，柚木帷幔大圆床与列柱环绕热气黑曜石汤池。', frequentActors: ['沈韵', '苏晚凝'] },
      { id: 'club_4f_tea', name: '苏晚凝·水景禅意茶院', desc: '自带小桥流水锦鲤池与中式亭台的整座禅意茶院。', frequentActors: ['苏晚凝'] },
      { id: 'club_4f_music', name: '陈若水·古典钢琴与古筝演奏厅', desc: '私人音乐厅级古典演奏空间，常置三角钢琴与古筝。', frequentActors: ['陈若水'] },
      { id: 'club_4f_dance', name: '顾倾城·镜面鱼骨拼花舞殿', desc: '宽阔挑高鱼骨拼花地板舞殿，四周镜墙与舞台级灯光。', frequentActors: ['顾倾城'] },
      { id: 'club_4f_flower', name: '林清欢·十字水晶穹顶植物花房', desc: '十字形玻璃穹顶空中植物园，兰花玫瑰环绕喷泉。', frequentActors: ['林清欢'] },
      { id: 'club_4f_study', name: '叶霜华·红木藏书阁与壁炉书房', desc: '多层红木藏书墙、壁炉与静谧阅览区。', frequentActors: ['叶霜华'] },
      { id: 'club_baihe_stage', name: '百合楼一层·粉紫酒廊与旋转舞台', desc: '粉紫霓虹社交酒廊与圆形华丽旋转舞台。', frequentActors: ['沈幼薇', '顾倾城'] },
      { id: 'club_baihe_pool', name: '花瓣露天温泉泻湖群', desc: '层层跌水的发光蓝绿色花瓣露天温泉池与池畔凉亭。', frequentActors: ['林岚', '沈幼薇'] },
      { id: 'club_baihe_rooftop', name: '三层露天玫瑰空中花园茶亭', desc: '繁花攀援的屋顶空中花园与发光玻璃茶亭。', frequentActors: ['林清欢', '苏晚凝', '赵美琳'] },
      { id: 'club_pageant_runway', name: '一层·T型舞台剧院展厅', desc: '剧院式大理石 T 型秀场与环绕丝绒 VIP 观众包厢。', frequentActors: ['费利西亚', '罗莎琳德', '维罗妮卡', '凯瑟琳'] },
      { id: 'club_pageant_bar', name: '一层·圆形迎宾特区吧台', desc: '汉娜坐镇的西翼特区圆形鸡尾酒迎宾大厅。', frequentActors: ['汉娜'] },
      { id: 'club_pageant_red', name: '二层主题密室·红室', desc: '炽烈猩红丝绒与水晶吊灯的封闭主题密室。', frequentActors: ['费利西亚'] },
      { id: 'club_pageant_purple', name: '二层主题密室·紫室', desc: '紫晶帷幔与暗紫柔光的主题密室。', frequentActors: ['罗莎琳德'] },
      { id: 'club_pageant_ivory', name: '二层主题密室·象牙室', desc: '纯白大理石与真丝帷幔的象牙主题密室。', frequentActors: ['维罗妮卡'] },
      { id: 'club_pageant_velvet', name: '二层主题密室·天鹅绒室', desc: '祖母绿天鹅绒与鎏金雕花的主题密室。', frequentActors: ['凯瑟琳'] },
      { id: 'club_vip_bar', name: '中央双层弧形鸡尾酒吧台', desc: '混合 VIP 酒廊核心双层发光吧台，360° 视野掌控全场。', frequentActors: ['汉娜', '索菲亚'] },
      { id: 'club_vip_cigar', name: '暗影雪茄包厢与牌桌厅', desc: '深色木饰面私密雪茄沙龙、威士忌品鉴室与牌桌包厢。', frequentActors: ['陆曼', '维多利亚'] },
      { id: 'club_vip_terrace', name: '悬崖无边泳池与帷幔露台死角', desc: '临崖三座无边泳池、篝火卡座与半遮挡帷幔露台。', frequentActors: ['索菲亚', '维多利亚'] },
      { id: 'club_backyard_offices', name: '地上·沈韵与赵婉清行政办公区', desc: '红木总部办公室、大型财务档案厅与员工阶梯会议室。', frequentActors: ['沈韵', '赵婉清'] },
      { id: 'club_backyard_training', name: '地上·林姐体检与形体培训学院', desc: '现代入职健康体检区与整面落地镜形体仪态训练大厅。', frequentActors: ['林淑华', '沈曼'] },
      { id: 'club_b1_arena', name: '地下一层·红蕊暗红穹顶主区', desc: '重型双开防爆隔音门后的环形暗红穹顶主区。', frequentActors: ['林淑华', '沈韵'] },
      { id: 'club_b1_vault', name: '地下一层·暗金重型金库与隔间', desc: '暗金器械展示长廊尽头的重型金库与私密隔间。', frequentActors: ['林淑华'] },
    ],
    actorPlaces: {
      沈韵: ['南侧后院·管理体检区与停机坪', '地上·沈韵与赵婉清行政办公区', '中央康乃馨花艺水景中庭', '中央贵妃阁·圆床与黑曜石汤池', '地下一层·红蕊暗红穹顶主区'],
      赵婉清: ['南侧后院·管理体检区与停机坪', '地上·沈韵与赵婉清行政办公区', '金粉厅中央鎏金服务圆厅', '背侧单向透视隐秘观察暗廊'],
      林淑华: ['南侧后院·管理体检区与停机坪', '地上·林姐体检与形体培训学院', '地下一层·红蕊暗红穹顶主区', '地下一层·红蕊调教室入口'],
      周雨彤: ['主楼·二层百花廊', '百花廊中庭值守圆厅', '东段磨砂屏风花台与香槟吧'],
      周思雨: ['主楼·一层迎宾大厅', '中央康乃馨花艺水景中庭', '庄园前庭·迎宾喷泉广场'],
      钱惠: ['主楼·三层金粉厅', '金粉厅中央鎏金服务圆厅', '暗香·梅与浮光·桂 VIP 套房'],
      苏晚凝: ['主楼·四层至臻殿', '苏晚凝·水景禅意茶院', '三层露天玫瑰空中花园茶亭'],
      陈若水: ['主楼·四层至臻殿', '陈若水·古典钢琴与古筝演奏厅'],
      顾倾城: ['主楼·四层至臻殿', '顾倾城·镜面鱼骨拼花舞殿', '百合楼一层·粉紫酒廊与旋转舞台'],
      林清欢: ['主楼·四层至臻殿', '林清欢·十字水晶穹顶植物花房', '三层露天玫瑰空中花园茶亭'],
      叶霜华: ['主楼·四层至臻殿', '叶霜华·红木藏书阁与壁炉书房'],
      沈曼: ['主楼·二层百花廊', '西段磨砂屏风花台雅座', '地上·林姐体检与形体培训学院'],
      林雅琪: ['主楼·二层百花廊', '西段磨砂屏风花台雅座'],
      邓阿桃: ['主楼·二层百花廊', '东段磨砂屏风花台与香槟吧'],
      林岚: ['东侧百合楼·花瓣温泉泻湖', '花瓣露天温泉泻湖群', '西翼壁炉贵宾沙龙与室内花庭'],
      赵美琳: ['主楼·三层金粉厅', '暗香·梅与浮光·桂 VIP 套房', '三层露天玫瑰空中花园茶亭'],
      陆曼: ['主楼·三层金粉厅', '春睡·海棠与夜合·木槿 VIP 套房', '暗影雪茄包厢与牌桌厅'],
      沈幼薇: ['东侧百合楼·花瓣温泉泻湖', '百合楼一层·粉紫酒廊与旋转舞台', '花瓣露天温泉泻湖群'],
      汉娜: ['西侧特区·选美专馆', '一层·圆形迎宾特区吧台', '中央双层弧形鸡尾酒吧台'],
      费利西亚: ['西侧特区·选美专馆', '二层主题密室·红室', '一层·T型舞台剧院展厅'],
      罗莎琳德: ['西侧特区·选美专馆', '二层主题密室·紫室', '一层·T型舞台剧院展厅'],
      维罗妮卡: ['西侧特区·选美专馆', '二层主题密室·象牙室', '一层·T型舞台剧院展厅'],
      凯瑟琳: ['西侧特区·选美专馆', '二层主题密室·天鹅绒室', '一层·T型舞台剧院展厅'],
      索菲亚: ['西翼特区·混合VIP悬崖酒廊', '中央双层弧形鸡尾酒吧台', '悬崖无边泳池与帷幔露台死角'],
      维多利亚: ['西翼特区·混合VIP悬崖酒廊', '暗影雪茄包厢与牌桌厅', '悬崖无边泳池与帷幔露台死角'],
    },
    localMaps: [
      {
        id: 'jinhe_carnation_overview',
        title: '康乃馨 · 庄园全景',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/4hf9b1kd.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_overview.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/4hf9b1kd.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_overview.webp',
        defaultOpen: true,
        spots: [
          { placeId: 'club_front_plaza', name: '庄园前庭·迎宾喷泉广场', zone: '主楼核心区', x: 47, y: 63 },
          { placeId: 'club_hall', name: '主楼·一层迎宾大厅', zone: '主楼核心区', x: 51, y: 51 },
          { placeId: 'club_baihua', name: '主楼·二层百花廊', zone: '主楼核心区', x: 43, y: 45 },
          { placeId: 'club_jinfen', name: '主楼·三层金粉厅', zone: '主楼核心区', x: 59, y: 46 },
          { placeId: 'club_zhizhen', name: '主楼·四层至臻殿', zone: '主楼核心区', x: 52, y: 39 },
          { placeId: 'club_baihe_lounge', name: '东侧百合楼·花瓣温泉泻湖', zone: '东翼百合楼', x: 84, y: 69 },
          { placeId: 'club_baihe_garden', name: '东侧百合楼·套房与空中花园', zone: '东翼百合楼', x: 84, y: 50 },
          { placeId: 'club_pageant_wing', name: '西侧特区·选美专馆', zone: '西翼特区', x: 21, y: 38 },
          { placeId: 'club_mixed_vip', name: '西翼特区·混合VIP悬崖酒廊', zone: '西翼特区', x: 11, y: 53 },
          { placeId: 'club_office_backyard', name: '南侧后院·管理体检区与停机坪', zone: '后院与地宫', x: 54, y: 79 },
          { placeId: 'club_dungeon', name: '地下一层·红蕊调教室入口', zone: '后院与地宫', x: 27, y: 71 },
        ],
      },
      {
        id: 'jinhe_carnation_1f',
        title: '主楼1F · 迎宾大厅',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/uehd4t4f.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_1f.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/uehd4t4f.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_1f.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_1f_atrium', name: '中央康乃馨花艺水景中庭', zone: '主楼核心区', x: 50, y: 51 },
          { placeId: 'club_1f_stairs', name: '双侧旋转楼梯与黄铜电梯厅', zone: '主楼核心区', x: 55, y: 28 },
          { placeId: 'club_1f_west_salon', name: '西翼壁炉贵宾沙龙与室内花庭', zone: '主楼核心区', x: 24, y: 46 },
          { placeId: 'club_1f_east_rotunda', name: '东翼圆形香槟酒廊与宴会厅', zone: '主楼核心区', x: 83, y: 34 },
          { placeId: 'club_front_plaza', name: '庄园前庭·迎宾喷泉广场', zone: '主楼核心区', x: 36, y: 80 },
        ],
      },
      {
        id: 'jinhe_carnation_2f',
        title: '主楼2F · 百花廊',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/9y9ld7i6.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_2f.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/9y9ld7i6.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_2f.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_2f_center', name: '百花廊中庭值守圆厅', zone: '主楼核心区', x: 49, y: 46 },
          { placeId: 'club_2f_west_booths', name: '西段磨砂屏风花台雅座', zone: '主楼核心区', x: 31, y: 33 },
          { placeId: 'club_2f_east_booths', name: '东段磨砂屏风花台与香槟吧', zone: '主楼核心区', x: 72, y: 63 },
          { placeId: 'club_pageant_wing', name: '西侧封闭玻璃连廊（通选美专馆）', zone: '西翼特区', x: 9, y: 17 },
        ],
      },
      {
        id: 'jinhe_carnation_3f',
        title: '主楼3F · 金粉厅',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/h5qi9e7t.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_3f.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/h5qi9e7t.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_3f.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_3f_rotunda', name: '金粉厅中央鎏金服务圆厅', zone: '主楼核心区', x: 49, y: 47 },
          { placeId: 'club_3f_suites_west', name: '暗香·梅与浮光·桂 VIP 套房', zone: '主楼核心区', x: 24, y: 61 },
          { placeId: 'club_3f_suites_east', name: '春睡·海棠与夜合·木槿 VIP 套房', zone: '主楼核心区', x: 68, y: 74 },
          { placeId: 'club_3f_secret_corridor', name: '背侧单向透视隐秘观察暗廊', zone: '后院与地宫', x: 56, y: 26 },
          { placeId: 'club_baihe_garden', name: '东侧封闭拱廊（通百合楼）', zone: '东翼百合楼', x: 92, y: 74 },
        ],
      },
      {
        id: 'jinhe_carnation_4f',
        title: '主楼4F · 至臻殿',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/3tv2ookr.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_4f.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/3tv2ookr.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_4f.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_4f_guifei', name: '中央贵妃阁·圆床与黑曜石汤池', zone: '主楼核心区', x: 54, y: 47 },
          { placeId: 'club_4f_tea', name: '苏晚凝·水景禅意茶院', zone: '主楼核心区', x: 23, y: 31 },
          { placeId: 'club_4f_music', name: '陈若水·古典钢琴与古筝演奏厅', zone: '主楼核心区', x: 49, y: 15 },
          { placeId: 'club_4f_dance', name: '顾倾城·镜面鱼骨拼花舞殿', zone: '主楼核心区', x: 79, y: 33 },
          { placeId: 'club_4f_flower', name: '林清欢·十字水晶穹顶植物花房', zone: '主楼核心区', x: 78, y: 72 },
          { placeId: 'club_4f_study', name: '叶霜华·红木藏书阁与壁炉书房', zone: '主楼核心区', x: 23, y: 70 },
          { placeId: 'club_zhizhen', name: '四层生物识别专梯圆厅', zone: '主楼核心区', x: 50, y: 78 },
        ],
      },
      {
        id: 'jinhe_carnation_baihe',
        title: '东翼 · 百合楼',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/6v8kcsvq.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_baihe.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/6v8kcsvq.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_baihe.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_baihe_stage', name: '百合楼一层·粉紫酒廊与旋转舞台', zone: '东翼百合楼', x: 55, y: 31 },
          { placeId: 'club_baihe_pool', name: '花瓣露天温泉泻湖群', zone: '东翼百合楼', x: 48, y: 69 },
          { placeId: 'club_baihe_suites_w', name: '百合楼西翼·花卉私享套房', zone: '东翼百合楼', x: 19, y: 46 },
          { placeId: 'club_baihe_suites_e', name: '百合楼东翼·花卉私享套房', zone: '东翼百合楼', x: 84, y: 62 },
          { placeId: 'club_baihe_rooftop', name: '三层露天玫瑰空中花园茶亭', zone: '东翼百合楼', x: 85, y: 24 },
          { placeId: 'club_jinfen', name: '三楼连廊（接主楼金粉厅）', zone: '东翼百合楼', x: 10, y: 19 },
        ],
      },
      {
        id: 'jinhe_carnation_pageant',
        title: '西翼 · 选美专馆',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/7t2bnrlx.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_pageant.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/7t2bnrlx.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_pageant.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_pageant_runway', name: '一层·T型舞台剧院展厅', zone: '西翼特区', x: 35, y: 52 },
          { placeId: 'club_pageant_bar', name: '一层·圆形迎宾特区吧台', zone: '西翼特区', x: 56, y: 72 },
          { placeId: 'club_pageant_backstage', name: '一层·后台化妆更衣与SPA区', zone: '西翼特区', x: 28, y: 24 },
          { placeId: 'club_pageant_red', name: '二层主题密室·红室', zone: '西翼特区', x: 64, y: 15 },
          { placeId: 'club_pageant_purple', name: '二层主题密室·紫室', zone: '西翼特区', x: 76, y: 15 },
          { placeId: 'club_pageant_ivory', name: '二层主题密室·象牙室', zone: '西翼特区', x: 85, y: 24 },
          { placeId: 'club_pageant_velvet', name: '二层主题密室·天鹅绒室', zone: '西翼特区', x: 88, y: 36 },
          { placeId: 'club_pageant_security', name: '二层·多屏安保监控指挥室', zone: '西翼特区', x: 68, y: 28 },
        ],
      },
      {
        id: 'jinhe_carnation_mixed_vip',
        title: '西翼 · 混合VIP酒廊',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/64azchq8.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_mixed_vip.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/64azchq8.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_mixed_vip.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_vip_bar', name: '中央双层弧形鸡尾酒吧台', zone: '西翼特区', x: 49, y: 47 },
          { placeId: 'club_vip_booths', name: 'A/B区环绕软包卡座', zone: '西翼特区', x: 38, y: 35 },
          { placeId: 'club_vip_cigar', name: '暗影雪茄包厢与牌桌厅', zone: '西翼特区', x: 81, y: 50 },
          { placeId: 'club_vip_terrace', name: '悬崖无边泳池与帷幔露台死角', zone: '西翼特区', x: 24, y: 73 },
          { placeId: 'club_vip_corridor', name: '后侧双门隐蔽暗道与监控室', zone: '西翼特区', x: 41, y: 17 },
        ],
      },
      {
        id: 'jinhe_carnation_backyard',
        title: '后院管理 & B1红蕊室',
        parentLayer: 'county',
        parentNodeId: 'jinshui_resort',
        aspectRatio: '16/9',
        imageUrl: 'https://pomf2.lain.la/f/cbiwmydy.webp',
        localFallbackUrl: 'assets/maps/jinhe_carnation_backyard.webp',
        nightImageUrl: 'https://pomf2.lain.la/f/cbiwmydy.webp',
        localNightFallbackUrl: 'assets/maps/jinhe_carnation_backyard.webp',
        defaultOpen: false,
        spots: [
          { placeId: 'club_backyard_offices', name: '地上·沈韵与赵婉清行政办公区', zone: '后院与地宫', x: 34, y: 36 },
          { placeId: 'club_backyard_training', name: '地上·林姐体检与形体培训学院', zone: '后院与地宫', x: 78, y: 44 },
          { placeId: 'club_backyard_helipad', name: '地上·行政车队与停机坪', zone: '后院与地宫', x: 55, y: 11 },
          { placeId: 'club_b1_arena', name: '地下一层·红蕊暗红穹顶主区', zone: '后院与地宫', x: 42, y: 70 },
          { placeId: 'club_b1_gallery', name: '地下一层·暗金器械展示长廊', zone: '后院与地宫', x: 62, y: 69 },
          { placeId: 'club_b1_vault', name: '地下一层·暗金重型金库与隔间', zone: '后院与地宫', x: 80, y: 72 },
        ],
      },
    ],
    slots: [],
  },
});

export function getCardPreset(cardId) {
  return BUILTIN_CARD_PRESETS[String(cardId || '').trim()] || null;
}

/**
 * 安全按路径读取嵌套变量（支持单路径或候选路径数组，严禁原型链逃逸）
 */
export function resolvePathValue(obj, pathSpec) {
  if (!obj || typeof obj !== 'object') return undefined;
  const candidates = Array.isArray(pathSpec) ? pathSpec : [pathSpec];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const parts = raw.trim().split('.');
    let cur = obj;
    let found = true;
    for (const key of parts) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        found = false;
        break;
      }
      if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, key)) {
        cur = cur[key];
      } else {
        found = false;
        break;
      }
    }
    if (found && cur !== undefined) return cur;
  }
  return undefined;
}

/**
 * 声明式可见条件求值（用于栏目渐进解锁与指标显隐）
 */
export function evaluateVisibleWhen(rule, statData) {
  if (!rule) return true;
  if (typeof rule === 'boolean') return rule;
  if (typeof rule !== 'object') return true;
  if (Array.isArray(rule.all)) return rule.all.every((r) => evaluateVisibleWhen(r, statData));
  if (Array.isArray(rule.any)) return rule.any.some((r) => evaluateVisibleWhen(r, statData));

  const val = resolvePathValue(statData, rule.path);
  const op = rule.op || 'truthy';
  if (op === 'exists') return val !== undefined && val !== null;
  if (op === 'truthy') return Boolean(val);
  if (op === 'falsy') return !val;
  if (op === '==') return val === rule.value || String(val) === String(rule.value);
  if (op === '!=') return val !== rule.value && String(val) !== String(rule.value);

  const numVal = Number(val);
  const numTarget = Number(rule.value);
  if (!Number.isFinite(numVal) || !Number.isFinite(numTarget)) return false;
  if (op === '>=') return numVal >= numTarget;
  if (op === '<=') return numVal <= numTarget;
  if (op === '>') return numVal > numTarget;
  if (op === '<') return numVal < numTarget;
  return false;
}

function formatReadableValue(val, scrub) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return scrub(val);
  }
  if (Array.isArray(val)) {
    return val.map((item) => formatReadableValue(item, scrub)).filter(Boolean).join('、');
  }
  if (typeof val === 'object') {
    const labelKeys = ['关系定位', '关系阶段', '亲密阶段', '阶段', '定位', 'label', 'stage', 'status', '状态'];
    const picked = [];
    for (const k of labelKeys) {
      if (val[k] !== undefined && val[k] !== null && String(val[k]).trim() !== '') {
        picked.push(scrub(val[k]));
      }
    }
    if (picked.length > 0) return [...new Set(picked)].slice(0, 2).join(' · ');
    const pairs = Object.entries(val)
      .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object' && String(v).trim() !== '')
      .slice(0, 4)
      .map(([k, v]) => `${scrub(k)} ${scrub(v)}`);
    return pairs.join(' · ');
  }
  return '';
}

function extractEmotionHint(src, situationText) {
  const direct = src['情绪'] || src['当前情绪'] || src['心情'] || src.emotion || src.mood || '';
  if (direct && typeof direct === 'string') return direct.trim().slice(0, 12);
  const text = String(situationText || '');
  if (!text) return '';
  const rules = [
    ['冷静审视', /冷静|审视|试探|打量|盘算/],
    ['欣喜愉悦', /欣喜|开心|高兴|愉悦|含笑|雀跃/],
    ['心动羞怯', /心动|脸红|羞|悸动|柔情|情动/],
    ['警惕防备', /警惕|防备|戒备|怀疑|冷眼/],
    ['忧虑不安', /忧虑|担心|不安|焦急|发愁|忐忑/],
    ['愠怒冷峻', /生气|愠怒|愤怒|恼火|冷淡|不满/],
    ['委屈黯然', /委屈|伤心|难过|落寞|黯然/],
    ['安心信赖', /安心|信任|依赖|卸下防备|推心置腹/],
  ];
  for (const [label, re] of rules) {
    if (re.test(text)) return label;
  }
  return text.slice(0, 6);
}

function pickDeclaredActorField(src, actorFields, key) {
  const paths = actorFields?.fields?.[key];
  if (!paths || !Array.isArray(paths) || paths.length === 0) return undefined;
  for (const p of paths) {
    const val = resolvePathValue(src, p);
    if (val !== undefined && val !== null && (typeof val !== 'string' || val.trim() !== '')) {
      return val;
    }
  }
  return undefined;
}

function extractActorMeters(src, actorFields = null) {
  const meters = [];
  const seen = new Set();
  const pushMeter = (label, rawVal, max = 100) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || seen.has(label)) return;
    seen.add(label);
    meters.push({ label, value: num, max });
  };

  if (Array.isArray(actorFields?.meters)) {
    for (const m of actorFields.meters) {
      if (meters.length >= 5) break;
      if (!m || !m.label || !m.path) continue;
      const val = resolvePathValue(src, m.path);
      if (val !== undefined && val !== null) {
        pushMeter(m.label, val, m.max || 100);
      }
    }
  }

  if (src['关系'] && typeof src['关系'] === 'object' && !Array.isArray(src['关系'])) {
    const order = ['信任', '爱意', '好感度', '好感', '敬重', '安心', '亲密度', '张力', '委屈'];
    for (const k of order) {
      if (src['关系'][k] !== undefined) pushMeter(k, src['关系'][k], 100);
    }
    for (const [k, v] of Object.entries(src['关系'])) {
      if (meters.length >= 5) break;
      if (typeof v === 'number') pushMeter(k, v, 100);
    }
  }
  const topOrder = [
    ['好感', src['好感度'] ?? src['好感'] ?? src.affinity],
    ['信任', src['信任'] ?? src.trust],
    ['爱意', src['爱意']],
    ['敬重', src['敬重']],
    ['张力', src['张力'] ?? src.tension],
  ];
  for (const [label, val] of topOrder) {
    if (val !== undefined) pushMeter(label, val, 100);
  }
  if (src.meiki && typeof src.meiki === 'object' && Number(src.meiki.dev_degree) > 0) {
    pushMeter('开发', src.meiki.dev_degree, 100);
  }
  if (src.body_status && typeof src.body_status === 'object' && Number(src.body_status.arousal) > 0) {
    pushMeter('情动', src.body_status.arousal, 100);
  }
  if (src.womb && typeof src.womb === 'object' && Number(src.womb.fill_rate) > 0) {
    pushMeter('宫腔', src.womb.fill_rate, 100);
  }
  return meters.slice(0, 5);
}

function extractOutfitLayers(src, scrub, actorFields = null) {
  const outfitObj =
    src['穿着'] && typeof src['穿着'] === 'object' && !Array.isArray(src['穿着'])
      ? src['穿着']
      : src['衣着'] && typeof src['衣着'] === 'object' && !Array.isArray(src['衣着'])
        ? src['衣着']
        : null;
  const layers = [];
  const seenLabels = new Set();
  const pushLayer = (label, rawVal) => {
    if (seenLabels.has(label) || rawVal === undefined || rawVal === null) return;
    const text = formatReadableValue(rawVal, scrub);
    if (text && text !== '无') {
      seenLabels.add(label);
      layers.push({ label, value: text });
    }
  };
  if (actorFields?.fields) {
    pushLayer('外衣', pickDeclaredActorField(src, actorFields, 'outerWear'));
    pushLayer('内衣', pickDeclaredActorField(src, actorFields, 'innerWear'));
    pushLayer('仪态', pickDeclaredActorField(src, actorFields, 'outfitState'));
  }
  const keys = [
    ['发饰', ['发饰', '头饰', '发型']],
    ['外衣', ['外衣', '外套', '外衫', '上衣']],
    ['中衣', ['中衣', '内搭', '里衣']],
    ['内衣', ['内衣', '贴身衣物', '亵衣', '肚兜']],
    ['下装', ['下装', '裙裳', '裤装']],
    ['袜履', ['袜履', '鞋袜', '袜', '鞋', '足饰']],
    ['佩饰', ['配饰', '饰品', '佩饰', '手饰']],
  ];
  for (const [label, candidates] of keys) {
    if (seenLabels.has(label)) continue;
    for (const k of candidates) {
      const v = src[k] ?? outfitObj?.[k];
      if (v !== undefined && v !== null && String(v).trim() && String(v).trim() !== '无') {
        pushLayer(label, v);
        break;
      }
    }
  }
  if (!seenLabels.has('外衣') && src.outfit && typeof src.outfit === 'object' && src.outfit.outer_wear) {
    pushLayer('外衣', src.outfit.outer_wear);
  }
  if (!seenLabels.has('内衣') && src.outfit && typeof src.outfit === 'object' && src.outfit.inner_secret) {
    pushLayer('内衣', src.outfit.inner_secret);
  }
  if (!seenLabels.has('仪态') && src.outfit && typeof src.outfit === 'object' && src.outfit.strip_stage) {
    pushLayer('仪态', src.outfit.strip_stage);
  }
  if (!seenLabels.has('仪态') && outfitObj && outfitObj['状态'] && String(outfitObj['状态']).trim() && String(outfitObj['状态']).trim() !== '无') {
    pushLayer('仪态', outfitObj['状态']);
  }
  return layers;
}

function summarizeOutfitText(src, outfitLayers, scrub, actorFields = null) {
  const declaredOutfit = pickDeclaredActorField(src, actorFields, 'outfit');
  if (typeof declaredOutfit === 'string' && declaredOutfit.trim()) return scrub(declaredOutfit);
  const rawOutfit = src['当前穿着'] || src['穿着'] || src['衣着'] || src['穿搭'] || src['外观'] || src.outfit || src.appearance || '';
  if (typeof rawOutfit === 'string' && rawOutfit.trim()) return scrub(rawOutfit);
  if (outfitLayers.length > 0) {
    return outfitLayers.map((l) => `${l.label}：${l.value}`).join('；');
  }
  return rawOutfit ? formatReadableValue(rawOutfit, scrub) : '';
}

function buildRichActorProfile(rawObj, actor, luanhongVis, actorFields = null) {
  const src = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const scrub = (t) => scrubLuanhongLeak(String(t ?? ''), luanhongVis);

  const identity = pickDeclaredActorField(src, actorFields, 'identity') || src['身份'] || src.identity || src.role || actor.role || '';
  const gender = pickDeclaredActorField(src, actorFields, 'gender') || src['性别'] || src.gender || '';
  const age = pickDeclaredActorField(src, actorFields, 'age') ?? src['年龄'] ?? src.age ?? null;
  const outfitLayers = extractOutfitLayers(src, scrub, actorFields);
  const outfit = summarizeOutfitText(src, outfitLayers, scrub, actorFields);
  const declaredInnerWear = pickDeclaredActorField(src, actorFields, 'innerWear');
  const innerWear =
    (declaredInnerWear !== undefined ? formatReadableValue(declaredInnerWear, scrub) : '') ||
    outfitLayers.find((l) => l.label === '内衣')?.value ||
    '';
  const currentStatus = pickDeclaredActorField(src, actorFields, 'currentStatus') || src['心情与处境'] || src['当前状态'] || src['当前动态'] || src['处境'] || src['行动'] || src.body_status?.current_react || src.activity || src.status || '';
  const meikiObj = src.meiki && typeof src.meiki === 'object' ? src.meiki : null;
  const wombObj = src.womb && typeof src.womb === 'object' ? src.womb : null;
  const bodyStatusObj = src.body_status && typeof src.body_status === 'object' ? src.body_status : null;
  const bodyProfileObj = src.body_profile && typeof src.body_profile === 'object' && !Array.isArray(src.body_profile) ? src.body_profile : null;
  const dailyLifeObj = src.daily_life && typeof src.daily_life === 'object' && !Array.isArray(src.daily_life) ? src.daily_life : null;
  const normalizeTagList = (raw) => {
    if (Array.isArray(raw)) return raw.map((x) => scrub(String(x || '').trim())).filter(Boolean).slice(0, 12);
    if (typeof raw === 'string' && raw.trim()) {
      return raw.split(/[\/、,，;；]+/).map((x) => scrub(x.trim())).filter(Boolean).slice(0, 12);
    }
    return [];
  };
  const physiology = (meikiObj || wombObj || bodyStatusObj)
    ? {
        devDegree: Number(meikiObj?.dev_degree ?? 0) || 0,
        devStage: String(
          meikiObj?.dev_stage ||
            ((Number(meikiObj?.dev_degree ?? 0) >= 70)
              ? '专属性器期'
              : Number(meikiObj?.dev_degree ?? 0) >= 30
                ? '熟稔期'
                : '生涩期'),
        ),
        meikiName: meikiObj?.name ? scrub(String(meikiObj.name)) : '',
        meikiGrade: meikiObj?.grade ? scrub(String(meikiObj.grade)) : '',
        tightness: meikiObj?.tightness !== undefined && meikiObj?.tightness !== null ? Number(meikiObj.tightness) : null,
        suction: meikiObj?.suction !== undefined && meikiObj?.suction !== null ? Number(meikiObj.suction) : null,
        outerShape: meikiObj?.outer_shape ? scrub(String(meikiObj.outer_shape)) : '',
        innerTexture: meikiObj?.inner_texture ? scrub(String(meikiObj.inner_texture)) : '',
        climaxReflex: meikiObj?.climax_reflex ? scrub(String(meikiObj.climax_reflex)) : '',
        cervixTrait: meikiObj?.cervix_trait ? scrub(String(meikiObj.cervix_trait)) : '',
        perkTags: normalizeTagList(meikiObj?.perk_tags),
        wetness: Number(meikiObj?.wetness ?? 0) || 0,
        orgasmCount: Number(meikiObj?.orgasm_count ?? 0) || 0,
        creampieCount: Number(meikiObj?.creampie_count ?? 0) || 0,
        todayOrgasmCount: Number(meikiObj?.today_orgasm_count ?? 0) || 0,
        todayCreampieCount: Number(meikiObj?.today_creampie_count ?? 0) || 0,
        arousal: Number(bodyStatusObj?.arousal ?? 0) || 0,
        shame: Number(bodyStatusObj?.shame ?? 0) || 0,
        posture: bodyStatusObj?.posture ? scrub(String(bodyStatusObj.posture)) : '',
        sensitivityTags: normalizeTagList(bodyStatusObj?.sensitivity_tags),
        fetishXp: bodyStatusObj?.fetish_xp ? formatReadableValue(bodyStatusObj.fetish_xp, scrub) : '',
        semenVolume: Number(wombObj?.semen_volume ?? 0) || 0,
        fillRate: Number(wombObj?.fill_rate ?? 0) || 0,
        wombTemp: wombObj?.womb_temp !== undefined && wombObj?.womb_temp !== null ? scrub(String(wombObj.womb_temp)) : '',
        pregnancyState: wombObj?.pregnancy_state ? scrub(String(wombObj.pregnancy_state)) : '',
        cycleStage: String(wombObj?.cycle_stage || ''),
        conceptionChance: wombObj?.conception_chance ?? null,
        wombReact: wombObj?.womb_react ? scrub(String(wombObj.womb_react)) : '',
      }
    : null;
  const dialectLabel = src.dialect_label ? scrub(String(src.dialect_label)) : (src.hometown ? scrub(String(src.hometown)) : '');
  const dialectOverride = src.dialect_override ? scrub(String(src.dialect_override)) : '';
  const styleName = src.outfit?.style_name ? scrub(String(src.outfit.style_name)) : '';
  const archetype = src.archetype ? scrub(String(src.archetype)) : '';
  const personalityContrast = src.personality_contrast ? formatReadableValue(src.personality_contrast, scrub) : '';
  const interactionStyle = src.interaction_style ? formatReadableValue(src.interaction_style, scrub) : '';
  const bodyTags = normalizeTagList(src.body_tags);
  const bodyProfile = bodyProfileObj
    ? {
        figureSummary: bodyProfileObj.figure_summary ? scrub(String(bodyProfileObj.figure_summary)) : '',
        figure: bodyProfileObj.figure ? formatReadableValue(bodyProfileObj.figure, scrub) : '',
        tattooPiercing: bodyProfileObj.tattoo_piercing ? scrub(String(bodyProfileObj.tattoo_piercing)) : '',
        sexExp: bodyProfileObj.sex_exp ? scrub(String(bodyProfileObj.sex_exp)) : '',
        fertilityState: bodyProfileObj.fertility_state ? scrub(String(bodyProfileObj.fertility_state)) : '',
      }
    : null;
  const dailyLife = dailyLifeObj
    ? {
        work: dailyLifeObj.work ? scrub(String(dailyLifeObj.work)) : '',
        income: dailyLifeObj.income !== undefined && dailyLifeObj.income !== null ? scrub(String(dailyLifeObj.income)) : '',
        routine: dailyLifeObj.routine ? scrub(String(dailyLifeObj.routine)) : '',
        availability: dailyLifeObj.availability ? scrub(String(dailyLifeObj.availability)) : '',
      }
    : null;
  const physParts = [];
  if (physiology) {
    if (physiology.devDegree > 0) physParts.push(`${physiology.devStage}(${physiology.devDegree})`);
    if (physiology.semenVolume > 0) physParts.push(`宫腔留存 ${physiology.semenVolume}ml(${physiology.fillRate}%)`);
    if (physiology.cycleStage) {
      physParts.push(
        physiology.conceptionChance !== null && physiology.conceptionChance !== undefined
          ? `${physiology.cycleStage}·受孕${physiology.conceptionChance}%`
          : physiology.cycleStage,
      );
    }
    if (physiology.wombReact && physiology.semenVolume > 0) physParts.push(physiology.wombReact);
  }
  const bodyState = pickDeclaredActorField(src, actorFields, 'bodyState') || src['体况'] || src['身体状态'] || src['生理状态'] || src['神态'] || src['姿态'] || src['气息'] || src.bodyState || src.physical || physParts.join(' · ') || '';
  const innerThought = pickDeclaredActorField(src, actorFields, 'innerThought') || src['心声'] || src['内心想法'] || src['内心独白'] || src['暗想'] || src['想法'] || src.inner_voice || src.innerThought || src.thought || '';
  const intention = pickDeclaredActorField(src, actorFields, 'intention') || src['下一步打算'] || src['打算'] || src['意图'] || src['近期目标'] || src['暗中打算'] || src.intention || src.goal || '';
  const privateAsset = pickDeclaredActorField(src, actorFields, 'privateAsset') || src['私产简述'] || src['随身物'] || src['持有物'] || src.privateAsset || '';
  const location = pickDeclaredActorField(src, actorFields, 'location') || src['所在地'] || src['位置'] || src.location || '';
  const rawFrequent = pickDeclaredActorField(src, actorFields, 'frequentPlaces') || src['常出没'] || src['常出没地点'] || src['活动地点'] || src.frequentPlaces || [];
  let frequentPlaces = [];
  if (Array.isArray(rawFrequent)) {
    frequentPlaces = rawFrequent.map((item) => scrub(String(item || '').trim())).filter(Boolean).slice(0, 8);
  } else if (typeof rawFrequent === 'string' && rawFrequent.trim()) {
    frequentPlaces = rawFrequent
      .split(/[\/、,，;；]+/)
      .map((item) => scrub(item.trim()))
      .filter(Boolean)
      .slice(0, 8);
  }
  const declaredAvatar = pickDeclaredActorField(src, actorFields, 'avatarUrl');
  const actorNameForPortrait = String(actor?.name || src['姓名'] || src.name || '').trim();
  const mappedPortrait =
    actorNameForPortrait && actorFields?.portraitMap && typeof actorFields.portraitMap === 'object'
      ? actorFields.portraitMap[actorNameForPortrait] || ''
      : '';
  const rawAvatar = declaredAvatar || src.avatar || src['立绘'] || src['头像'] || mappedPortrait || '';
  const avatarUrl = typeof rawAvatar === 'string' ? rawAvatar.trim() : '';
  const emotion = extractEmotionHint(src, currentStatus);

  let relationLabel = '';
  let intimacyStage = '';
  const declaredRel = pickDeclaredActorField(src, actorFields, 'relationLabel');
  const declaredStage = pickDeclaredActorField(src, actorFields, 'intimacyStage');
  if (declaredRel !== undefined) relationLabel = formatReadableValue(declaredRel, scrub);
  if (declaredStage !== undefined) intimacyStage = formatReadableValue(declaredStage, scrub);
  if (!relationLabel || !intimacyStage) {
    if (src['关系'] && typeof src['关系'] === 'object' && !Array.isArray(src['关系'])) {
      if (!relationLabel) relationLabel = scrub(src['关系']['关系定位'] || src['关系']['关系阶段'] || src['关系']['定位'] || '');
      if (!intimacyStage) intimacyStage = scrub(src['关系']['亲密阶段'] || src['关系']['阶段'] || '');
    } else if (!relationLabel && (src['关系'] || src.relationship)) {
      relationLabel = formatReadableValue(src['关系'] || src.relationship, scrub);
    }
  }

  return {
    identity: identity ? formatReadableValue(identity, scrub) : '',
    gender: gender ? scrub(gender) : '',
    age: age !== null && age !== undefined && String(age).trim() !== '' ? String(age) : '',
    emotion: emotion ? scrub(emotion) : '',
    relationLabel,
    intimacyStage,
    innerThought: innerThought ? formatReadableValue(innerThought, scrub) : '',
    currentStatus: currentStatus ? formatReadableValue(currentStatus, scrub) : '',
    bodyState: bodyState ? formatReadableValue(bodyState, scrub) : '',
    intention: intention ? formatReadableValue(intention, scrub) : '',
    outfit: outfit ? scrub(outfit) : '',
    innerWear: innerWear ? scrub(innerWear) : '',
    outfitLayers,
    privateAsset: privateAsset ? formatReadableValue(privateAsset, scrub) : '',
    location: location ? formatReadableValue(location, scrub) : '',
    frequentPlaces,
    avatarUrl: avatarUrl && /^(?:https?:\/\/|\/(?!\/)|assets\/|blob:|data:image\/(?:png|jpe?g|webp|gif|avif);base64,)/i.test(avatarUrl) ? avatarUrl : '',
    meters: extractActorMeters(src, actorFields),
    physiology,
    dialectLabel,
    dialectOverride,
    styleName,
    archetype,
    personalityContrast,
    interactionStyle,
    bodyTags,
    bodyProfile,
    dailyLife,
  };
}

function buildActorProfileBlocks(rawObj, actor, luanhongVis, actorFields = null) {
  const blocks = {};
  const src = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const scrub = (t) => scrubLuanhongLeak(String(t ?? ''), luanhongVis);

  const identity = pickDeclaredActorField(src, actorFields, 'identity') || src['身份'] || src.identity || src.role || actor.role || '';
  if (identity) blocks.identity = formatReadableValue(identity, scrub);

  const appearance = summarizeOutfitText(src, extractOutfitLayers(src, scrub, actorFields), scrub, actorFields);
  if (appearance) blocks.appearance = appearance;

  const relParts = [];
  if (src['关系'] || src.relationship) {
    const formattedRel = formatReadableValue(src['关系'] || src.relationship, scrub);
    if (formattedRel) relParts.push(formattedRel);
  }
  if (src['好感度'] !== undefined) relParts.push(`好感 ${src['好感度']}`);
  else if (src.affinity !== undefined) relParts.push(`好感 ${src.affinity}`);
  if (relParts.length > 0) blocks.relationship = relParts.join(' · ');

  const activity = src['心情与处境'] || src['当前动态'] || src['当前状态'] || src['行动'] || src.activity || '';
  if (activity) blocks.activity = scrub(activity);

  if (Array.isArray(src['共同经历'] || src.sharedEvents)) {
    const arr = (src['共同经历'] || src.sharedEvents).filter(Boolean).slice(-3).map(scrub);
    if (arr.length > 0) blocks.sharedEvents = arr;
  }

  if (Array.isArray(src['人物记忆'] || src.memories)) {
    const arr = (src['人物记忆'] || src.memories).filter(Boolean).slice(-3).map(scrub);
    if (arr.length > 0) blocks.memories = arr;
  }

  if (src['社会关系'] || src.socialGraph) {
    blocks.socialGraph = scrub(
      typeof (src['社会关系'] || src.socialGraph) === 'string'
        ? src['社会关系'] || src.socialGraph
        : JSON.stringify(src['社会关系'] || src.socialGraph),
    );
  }

  if (src['收藏'] || src.collection) {
    blocks.collection = scrub(
      typeof (src['收藏'] || src.collection) === 'string'
        ? src['收藏'] || src.collection
        : JSON.stringify(src['收藏'] || src.collection),
    );
  }

  if (src['专属属性'] && typeof src['专属属性'] === 'object') {
    const pairs = Object.entries(src['专属属性'])
      .slice(0, 6)
      .map(([k, v]) => `${scrub(k)}: ${scrub(v)}`);
    if (pairs.length > 0) blocks.customAttrs = pairs;
  }

  // 严格保证只输出 9 类白名单内且非空的档案块
  const filtered = {};
  for (const key of CAST_PROFILE_BLOCKS) {
    if (blocks[key] !== undefined && blocks[key] !== '') {
      filtered[key] = blocks[key];
    }
  }
  return filtered;
}

// 只读取公开字段，绝不从原始差异、人物档案和私密备注中摘取文本。
function visibleRecord(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  if (r.hidden || r.isHidden || r.private || r.isPrivate || r.secret || r.locked ||
      r.隐藏 || r.未解锁 || r.保密 || r.私密 || r.visible === false || r.可见 === false ||
      r.unlocked === false || r.已解锁 === false || r.public === false || r.revealed === false) return false;
  return [r.visibility, r.可见性, r.scope, r.privacy]
    .every(s => s == null || ['public','visible','公开','可见'].includes(s));
}

function noticeField(stat, paths) {
  for (const path of paths) {
    let value = stat;
    for (const key of path.split('.')) {
      if (!visibleRecord(value) || !Object.hasOwn(value, key)) { value = undefined; break; }
      value = value[key];
    }
    if (value != null) return value;
  }
}

const clockText = /^(?:(?:周|星期)[一二三四五六日天] ?)?(?:(?:[01]?\d|2[0-3])[:：][0-5]\d|凌晨|清晨|早晨|上午|正午|午后|下午|傍晚|夜晚|深夜|[子丑寅卯辰巳午未申酉戌亥]时)$/;
const seasons = '立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒'.split(' ');
const isPresent = (p, cardId = null) => isPhysicallyPresentActor(p, { cardId });

function buildRoundNotices(before, now, cardId, cast, story) {
  if (!visibleRecord(before) || !visibleRecord(now)) return [];
  const notices = [];
  const add = (label, text) => notices.push({label, text});
  const changed = (...paths) => {
    const value = noticeField(now, paths);
    return value !== noticeField(before, paths) ? value : undefined;
  };
  const opening = changed('scene.setup_pending') === false && before.scene?.setup_pending === true;
  const profile = changed('player.return_profile');
  const newProfile = visibleRecord(profile) && !before.player?.return_profile && Object.keys(profile).length > 0;
  if (opening || newProfile) add('启程', newProfile ? '你的身份档案已建立。' : '开局设定已完成。');

  const date = changed('scene.date','scene.日期','世界.日期','校园.日期','日期');
  const time = changed('scene.time_slot','scene.time','scene.时段','世界.时间','时间','家族.节气','节气');
  const when = [];
  if (typeof date === 'string') {
    const match = /^(\d{4})[-年](0?[1-9]|1[0-2])[-月](0?[1-9]|[12]\d|3[01])日?$/.exec(date);
    if (match) when.push(match[1]+'年'+Number(match[2])+'月'+Number(match[3])+'日');
  }
  if (typeof time === 'string' && (clockText.test(time) || seasons.includes(time))) when.push(time);
  if (when.length) add('时光', '已是 '+when.join('，')+'。');

  const place = changed('scene.location_name','scene.placeName','地点','世界.地点','当前地点');
  if (typeof place === 'string' && /^[\p{Script=Han}0-9·]{2,24}$/u.test(place) &&
      !/乱红|隐藏|未知|秘密|未解锁|保密|私密|机密|幕后/.test(place)) add('行踪', '你来到了'+place+'。');

  // 必须同时在当前画屏、在场名单和已经写出的正文中出现，不能从人物编号猜姓名。
  const prose = typeof story === 'string' ? story.replace(/<(think|thinking|details|private|JH|UpdateVariable|JSONPatch|script|summary)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'')
    .replace(/<[^>]*>|\x60{3}[\s\S]*?(?:\x60{3}|$)/g,'') : '';
  const arrivals = new Set();
  const pool = (cardId === 'jinhe.modern.county' || cardId === 'jinhe.modern.carnation') ? 'active_girls' : '角色';
  for (const actor of cast) {
    const key = actor.sourceKey;
    const person = now[pool]?.[key];
    if (!visibleRecord(now[pool]) || !visibleRecord(person) || !isPresent(person, cardId) || isPresent(before[pool]?.[key], cardId)) continue;
    const name = person.name || person.姓名;
    if (typeof name === 'string' && name === actor.name && /^[\p{Script=Han}·]{2,10}$/u.test(name) &&
        !/乱红|隐藏|未知|未解锁|匿名|真名/.test(name) && prose.includes(name)) arrivals.add(name);
  }
  if (arrivals.size) add('相遇', [...arrivals].slice(0,3).join('、')+(arrivals.size>3?'等人':'')+'出现在你眼前。');

  // 仅用内置卡的公开数值，跳过任意自定义路径、标签和复合值。
  for (const m of getCardPreset(cardId)?.metrics || []) {
    if (!['cash','public_cash','rep','wealth','rank','fortune','incense','order','fuel','rad','pop','energy'].includes(m.id)) continue;
    const path = m.path.find(p => noticeField(now,[p]) != null);
    if (!path) continue;
    const a = noticeField(before,[path]), b = noticeField(now,[path]);
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a === b || !Number.isSafeInteger(b-a)) continue;
    const label = ({'账房.余粮石':'余粮','家族.声望维度.清誉':'清誉','账房.公账现银文':'公账现银'})[path] || m.label;
    const unit = m.id === 'cash' ? '元' : path === '账房.公账现银文' ? '文' : path === '家族.银两' ? '两' : '';
    add(label, (b>a?'增加了':'减少了')+Math.abs(b-a)+unit+'，现为'+b+unit+'。');
  }
  return notices;
}

function extractCommitments(statData, luanhongVis) {
  const raw =
    resolvePathValue(statData, ['约定', '承诺', 'commitments', '任务.约定', 'scene.commitments']) || [];
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(Boolean)
    .slice(0, 6)
    .map((item, idx) => {
      if (typeof item === 'string') {
        return { id: `cmt_${idx}`, text: scrubLuanhongLeak(item, luanhongVis), status: 'open' };
      }
      return {
        id: String(item.id || `cmt_${idx}`),
        text: scrubLuanhongLeak(String(item.text || item.title || item['内容'] || ''), luanhongVis),
        due: item.due || item['期限'] || '',
        status: item.status || item['状态'] || 'open',
      };
    })
    .filter((c) => c.text);
}

/**
 * 构建完整 7 组契约的「此刻」万相状态栏快照（纯本地 0 Token）
 */
function normalizePlaceDirectoryList(declaredDirectory = [], activeStat = {}, luanhongVis) {
  const scrub = (t) => scrubLuanhongLeak(String(t ?? ''), luanhongVis);
  const byName = new Map();
  const list = [];
  const pushEntry = (raw) => {
    if (!raw || typeof raw !== 'object') return;
    const name = scrub(String(raw.name || '').trim());
    if (!name || byName.has(name)) return;
    const entry = {
      id: String(raw.id || `place_${list.length + 1}`).trim(),
      name,
      zone: scrub(String(raw.zone || '其他区域').trim()) || '其他区域',
      desc: scrub(String(raw.desc || '').trim()),
      atlasNodeId: String(raw.atlasNodeId || '').trim(),
      frequentActors: Array.isArray(raw.frequentActors)
        ? raw.frequentActors
            .map((a) => String(a || '').trim())
            .filter((a) => a && (luanhongVis.visible || !/乱红|luanhong/i.test(a)))
            .map((a) => scrub(a))
        : [],
    };
    byName.set(name, entry);
    list.push(entry);
  };

  for (const item of Array.isArray(declaredDirectory) ? declaredDirectory : []) {
    pushEntry(item);
  }

  const lookup = activeStat?.['人物地点速查'];
  if (lookup && typeof lookup === 'object' && !Array.isArray(lookup)) {
    const facilities = lookup['校园设施'] || lookup['设施分区'];
    if (facilities && typeof facilities === 'object' && !Array.isArray(facilities)) {
      for (const [zone, names] of Object.entries(facilities)) {
        if (!Array.isArray(names)) continue;
        for (const pName of names) {
          pushEntry({ name: pName, zone });
        }
      }
    }
    const freqMap = lookup['常出没速查'];
    if (freqMap && typeof freqMap === 'object' && !Array.isArray(freqMap)) {
      for (const [actorName, rawPlaces] of Object.entries(freqMap)) {
        if (!actorName || (!luanhongVis.visible && /乱红|luanhong/i.test(actorName))) continue;
        const places = Array.isArray(rawPlaces)
          ? rawPlaces.map((x) => String(x || '').trim()).filter(Boolean)
          : String(rawPlaces || '').split(/[\/、,，;；]+/).map((x) => x.trim()).filter(Boolean);
        for (const pName of places) {
          const cleanName = scrub(pName);
          if (!byName.has(cleanName)) pushEntry({ name: cleanName, zone: '相关地点' });
          const target = byName.get(cleanName);
          if (target && !target.frequentActors.includes(actorName)) {
            target.frequentActors.push(scrub(actorName));
          }
        }
      }
    }
  }
  return list;
}

function resolveActorFrequentPlacesMap(declaredActorPlaces = {}, activeStat = {}, luanhongVis) {
  const scrub = (t) => scrubLuanhongLeak(String(t ?? ''), luanhongVis);
  const out = {};
  const setPlaces = (name, places) => {
    const cleanActor = String(name || '').trim();
    if (!cleanActor || (!luanhongVis.visible && /乱红|luanhong/i.test(cleanActor))) return;
    const arr = Array.isArray(places)
      ? places.map((p) => scrub(String(p || '').trim())).filter(Boolean)
      : String(places || '').split(/[\/、,，;；]+/).map((p) => scrub(p.trim())).filter(Boolean);
    if (arr.length > 0 && !out[cleanActor]) out[cleanActor] = arr.slice(0, 8);
  };
  const archive = activeStat?.['角色档案'];
  if (archive && typeof archive === 'object' && !Array.isArray(archive)) {
    for (const [k, v] of Object.entries(archive)) {
      if (v && typeof v === 'object' && (v['常出没'] || v['常出没地点'])) {
        setPlaces(v['姓名'] || k, v['常出没'] || v['常出没地点']);
      }
    }
  }
  const freqMap = activeStat?.['人物地点速查']?.['常出没速查'];
  if (freqMap && typeof freqMap === 'object' && !Array.isArray(freqMap)) {
    for (const [k, v] of Object.entries(freqMap)) setPlaces(k, v);
  }
  if (declaredActorPlaces && typeof declaredActorPlaces === 'object' && !Array.isArray(declaredActorPlaces)) {
    for (const [k, v] of Object.entries(declaredActorPlaces)) setPlaces(k, v);
  }
  return out;
}

export function buildWanxiangSnapshot({
  universalOptions = null,
  cardId = null,
  cardConfig = null,
  messages = [],
  statData = null,
  prevStatData = null,
  floorIndex = null,
  campusStage = 0,
  luanhongUnlocked = false,
  stoneHits = [],
  placeDirectory: declaredPlaceDirectory = [],
  actorPlaces: declaredActorPlaces = {},
  localMaps: declaredLocalMaps = [],
  actorFields: declaredActorFields = null,
} = {}) {
  const preset = cardConfig || getCardPreset(cardId) || {
    cardId: cardId || 'generic',
    era: 'default',
    shellId: 'paper',
    sections: [
      { id: 'now', label: '此刻总览', icon: '刻', order: 1 },
      { id: 'cast', label: '在场人物', icon: '人', order: 2 },
      { id: 'deltas', label: '本轮纪要', icon: '记', order: 3 },
    ],
    metrics: [
      { id: 'place', label: '当前地点', path: ['地点', 'scene.placeName', 'scene.location_name'], kind: 'badge', priority: 'pin' },
      { id: 'time', label: '当前时间', path: ['时间', 'scene.time', 'scene.time_slot'], kind: 'badge', priority: 'pin' },
    ],
    slots: [],
  };

  const era = preset.era || 'default';
  const eraTheme = ERA_SHELL_DEFAULTS[era] || ERA_SHELL_DEFAULTS.default;
  const artifact = resolveEraArtifact(cardId || preset.cardId, era);

  const floorInfo = Array.isArray(messages) && messages.length > 0 ? inspectLatestFloorStat(messages) : null;
  const sniff = Array.isArray(messages) && messages.length > 0 ? sniffSessionStateFromChat(cardId, messages) : null;
  const diag = Array.isArray(messages) && messages.length > 0
    ? diagnoseFloorVariableState({ cardId, messages })
    : { state: statData ? FLOOR_VAR_STATES.UPDATED : FLOOR_VAR_STATES.NO_CHANGE };

  const activeStat = statData || floorInfo?.effectiveStat || {};
  const floorSnap = !cardConfig && !getCardPreset(cardId)
    ? extractFloorSnapshot({ messages, fallbackStat: statData || floorInfo?.latestStat || {} })
    : null;
  const common = floorSnap ? scanFields(floorSnap.data, { ...universalOptions, textFacts: floorSnap.textFacts }).selected : null;
  if (common && universalOptions?.enabled) {
    for (const id of Object.keys(common)) {
      if (!universalOptions.enabled.includes(id === 'actors' ? 'actors' : 'reading')) delete common[id];
    }
  }
  const commonValue=id=>common?.[id]?.[0]?.value ?? '';
  const previousStat = prevStatData || floorInfo?.previousStat || null;
  const effectiveStage = Math.max(Number(campusStage) || 0, Number(sniff?.campusStage) || 0);
  const effectiveUnlocked = Boolean(luanhongUnlocked || sniff?.luanhongUnlocked);

  const luanhongVis = evaluateLuanhongVisibility({
    cardId: cardId || preset.cardId,
    campusStage: effectiveStage,
    explicitlyUnlocked: effectiveUnlocked,
  });

  // 1. meta
  const datePart = String(
    resolvePathValue(activeStat, ['scene.日期', '时间', 'scene.time', 'scene.time_slot', '世界.时间', '节气', '家族.节气']) || '',
  ).trim();
  const periodPart = String(resolvePathValue(activeStat, ['scene.时段', '世界.时段']) || '').trim();
  const weatherPart = String(resolvePathValue(activeStat, ['scene.天气', '世界.天气', '环境.天气']) || '').trim();
  const timeText = common ? fieldSummary(common).timeText : [datePart, periodPart, weatherPart].filter(Boolean).join(' · ');
  const placeName = String(
    sniff?.placeName ||
      resolvePathValue(activeStat, ['世界.当前地点', '环境.当前位置', '地点', 'scene.placeName', 'scene.location_name', '世界.地点', '当前地点']) ||
      '',
  ).trim();
  const placeId = String(
    sniff?.placeId || resolvePathValue(activeStat, ['scene.placeId', 'scene.location_id', 'placeId']) || '',
  ).trim();

  const vibeNote = String(resolvePathValue(activeStat, ['scene.vibe_note', '世界.氛围']) || '').trim();
  const staminaRaw = resolvePathValue(activeStat, ['player.stamina', '主角.体力', '主角.精力']);
  const staminaVal = staminaRaw !== undefined && staminaRaw !== null && Number.isFinite(Number(staminaRaw)) ? Number(staminaRaw) : null;
  const dayRaw = resolvePathValue(activeStat, ['scene.day', '世界.天数']);
  const dayVal = dayRaw !== undefined && dayRaw !== null && Number.isFinite(Number(dayRaw)) ? Number(dayRaw) : null;

  const meta = {
    cardId: cardId || preset.cardId || 'generic',
    era,
    eraLabel: eraTheme.eraLabel,
    timeText: scrubLuanhongLeak(timeText, luanhongVis),
    placeId: placeId || null,
    placeName: scrubLuanhongLeak(common ? String(commonValue('place')) : placeName, luanhongVis),
    vibeNote: vibeNote ? scrubLuanhongLeak(vibeNote, luanhongVis) : '',
    stamina: staminaVal,
    day: dayVal,
    floorIndex: floorIndex ?? floorInfo?.latestFloorIndex ?? Math.max(0, (messages?.length || 1) - 1),
    floorVarState: diag.state,
    updateMicrocopy: preset.microcopy?.updated || eraTheme.updateMicrocopy,
    stoneHitCount: Array.isArray(stoneHits) ? stoneHits.length : 0,
  };

  // 2. sections[]（自由 6 / 9 / 12 项 + 条件解锁）
  const sections = (preset.sections || [])
    .filter((s) => s && s.id && evaluateVisibleWhen(s.visibleWhen, activeStat))
    .map((s, idx) => ({
      id: String(s.id),
      label: String(s.label || s.id),
      icon: s.icon ? String(s.icon) : '·',
      order: Number.isFinite(Number(s.order)) ? Number(s.order) : idx + 1,
      badge: s.badge ? String(s.badge) : null,
    }))
    .sort((a, b) => a.order - b.order);

  // 3. metrics[]（字段路径映射 + pin/normal/detail 优先级）
  const PIN_U8_DOMAINS = ['money', 'relations', 'stats', 'equipment', 'quests'];
  const NORM_U8_DOMAINS = ['place', 'time', 'date', 'period', 'weather', 'season', 'week', 'day'];
  const toU8Metric = (id, r, i, prio) => {
    const rawStr = typeof r.value === 'number' ? String(r.value) : scrubLuanhongLeak(String(r.value), luanhongVis);
    const frac = typeof r.value === 'string' ? rawStr.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/) : null;
    if (frac) {
      return {
        id: i ? `${id}_${i}` : id,
        label: r.label || domains[id] || id,
        value: Number(frac[1]),
        displayValue: rawStr,
        kind: 'meter',
        path: r.path.join('.'),
        max: Number(frac[2]),
        priority: prio,
      };
    }
    const valText = typeof r.value === 'number' ? (r.unit ? `${r.value} ${r.unit}` : r.value) : rawStr;
    return {
      id: i ? `${id}_${i}` : id,
      label: ['money', 'stats', 'relations', 'equipment', 'quests'].includes(id) ? (r.label || domains[id]) : domains[id],
      value: valText,
      kind: typeof r.value === 'number' ? 'counter' : 'badge',
      path: r.path.join('.'),
      max: null,
      priority: prio,
    };
  };
  const metrics = common
    ? [
        ...PIN_U8_DOMAINS.flatMap((id) => (common[id] || []).slice(0, 2).map((r, i) => toU8Metric(id, r, i, 'pin'))),
        ...NORM_U8_DOMAINS.flatMap((id) => (common[id] || []).slice(0, 1).map((r, i) => toU8Metric(id, r, i, 'normal'))),
      ]
    : (preset.metrics || [])
    .filter((m) => m && m.id && evaluateVisibleWhen(m.visibleWhen, activeStat))
    .map((m) => {
      const val = resolvePathValue(activeStat, m.path);
      return {
        id: String(m.id),
        label: String(m.label || m.id),
        path: Array.isArray(m.path) ? m.path[0] : String(m.path || ''),
        kind: m.kind || 'badge',
        value: val === undefined || val === null ? null : typeof val === 'number' ? val : scrubLuanhongLeak(String(val), luanhongVis),
        max: m.max !== undefined ? Number(m.max) : null,
        priority: m.priority || 'normal',
      };
    });

  const effectiveActorFields =
    declaredActorFields && typeof declaredActorFields === 'object'
      ? declaredActorFields
      : preset.actorFields && typeof preset.actorFields === 'object'
        ? preset.actorFields
        : null;
  const effectivePlaceDirectory = Array.isArray(declaredPlaceDirectory) && declaredPlaceDirectory.length > 0
    ? declaredPlaceDirectory
    : (Array.isArray(preset.placeDirectory) ? preset.placeDirectory : []);
  const effectiveLocalMaps = Array.isArray(declaredLocalMaps) && declaredLocalMaps.length > 0
    ? declaredLocalMaps
    : (Array.isArray(preset.localMaps) ? preset.localMaps : []);
  const effectiveActorPlaces = declaredActorPlaces && typeof declaredActorPlaces === 'object' && Object.keys(declaredActorPlaces).length > 0
    ? declaredActorPlaces
    : (preset.actorPlaces && typeof preset.actorPlaces === 'object' ? preset.actorPlaces : {});
  const placeDirectory = normalizePlaceDirectoryList(effectivePlaceDirectory, activeStat, luanhongVis);
  const localMaps = effectiveLocalMaps
    .filter((m) => m && typeof m === 'object' && m.id && m.title)
    .map((m) => ({
      ...m,
      title: scrubLuanhongLeak(String(m.title), luanhongVis),
      spots: (Array.isArray(m.spots) ? m.spots : [])
        .filter((sp) => sp && sp.name && (luanhongVis.visible || !/乱红|luanhong/i.test(String(sp.name))))
        .map((sp) => ({
          ...sp,
          name: scrubLuanhongLeak(String(sp.name), luanhongVis),
          zone: scrubLuanhongLeak(String(sp.zone || '其他区域'), luanhongVis),
          desc: scrubLuanhongLeak(String(sp.desc || ''), luanhongVis),
        })),
    }));
  const actorPlacesMap = resolveActorFrequentPlacesMap(effectiveActorPlaces, activeStat, luanhongVis);
  const archiveMap = activeStat?.['角色档案'] && typeof activeStat['角色档案'] === 'object' && !Array.isArray(activeStat['角色档案'])
    ? activeStat['角色档案']
    : {};
  const liveHintsMap = activeStat?.['人物地点速查']?.['此刻去向'] && typeof activeStat['人物地点速查']['此刻去向'] === 'object'
    ? activeStat['人物地点速查']['此刻去向']
    : {};

  // 4. cast[]（稳定 actorId，严禁按姓名去重，大学 0 阶段严防乱红泄漏）
  const rawActors = Array.isArray(sniff?.presentActors) ? sniff.presentActors : [];
  const roleMap = activeStat?.['角色'] && typeof activeStat['角色'] === 'object' ? activeStat['角色'] : {};
  const declaredPoolObj = effectiveActorFields?.poolPath
    ? resolvePathValue(activeStat, effectiveActorFields.poolPath)
    : null;
  const declaredPool = visibleRecord(declaredPoolObj) ? declaredPoolObj : null;
  const cast = [];
  const seenActorIds = new Set();

  for (const a of rawActors) {
    if (!a || !a.actorId) continue;
    if (seenActorIds.has(a.actorId)) continue;
    let rawObj = roleMap[a.sourceKey] || roleMap[a.name] || null;
    if (declaredPool && declaredPool[a.sourceKey]) {
      const person = declaredPool[a.sourceKey];
      if (!visibleRecord(person) || !isPhysicallyPresentActor(person, { cardId })) continue;
      const pName = String(pickDeclaredActorField(person, effectiveActorFields, 'name') || person['姓名'] || person.name || '').trim();
      if (!pName || pName.includes('_')) continue;
      const freqList = actorPlacesMap[pName] || [];
      const liveLoc = pickDeclaredActorField(person, effectiveActorFields, 'location') || person['位置'] || person.location || placeName || freqList[0] || '';
      rawObj = {
        ...person,
        ...(liveLoc ? { 位置: liveLoc } : {}),
        ...(freqList.length > 0 && !person['常出没'] ? { 常出没: freqList } : {}),
      };
    } else if (cardId === 'jinhe.modern.county' || cardId === 'jinhe.modern.carnation') {
      // 现代县城与康乃馨人物的在场标记和可见性都在 active_girls，不能只检查通用角色表。
      const person = activeStat.active_girls?.[a.sourceKey];
      if (!visibleRecord(activeStat.active_girls) || !visibleRecord(person) ||
          !isPhysicallyPresentActor(person, { cardId }) ||
          typeof person.name !== 'string' || !person.name.trim() || person.name.includes('_')) continue;
      if (cardId === 'jinhe.modern.carnation') {
        const freqList = actorPlacesMap[person.name] || [];
        const liveLoc = person['位置'] || person.location || placeName || person.club_profile?.assigned_floor || freqList[0] || '';
        rawObj = {
          ...person,
          ...(liveLoc ? { 位置: liveLoc } : {}),
          ...(freqList.length > 0 && !person['常出没'] ? { 常出没: freqList } : {}),
        };
      } else {
        rawObj = person;
      }
    } else if (cardId === 'jinhe.modern.campus' && !rawObj) {
      const focusHit = Array.isArray(activeStat['在场焦点状态'])
        ? activeStat['在场焦点状态'].find((it) => it && typeof it === 'object' && String(it['角色'] || it['姓名'] || it.name || '').trim() === a.name)
        : null;
      const archObj = archiveMap[a.name] && typeof archiveMap[a.name] === 'object' ? archiveMap[a.name] : {};
      const affVal = activeStat['好感度']?.[a.name];
      const rivalObj = activeStat['男配']?.[a.name];
      const freqList = Array.isArray(archObj['常出没']) && archObj['常出没'].length > 0
        ? archObj['常出没']
        : (actorPlacesMap[a.name] || []);
      const curState = focusHit?.['动作神态'] || focusHit?.['状态'] || focusHit?.['当前状态'] || archObj['状态'];
      const curOutfit = focusHit?.['当前着装'] || focusHit?.['衣着'] || archObj['衣着'];
      const curThought = focusHit?.['内心独白'] || focusHit?.['心声'] || archObj['内心独白'];
      rawObj = {
        姓名: a.name,
        位置: placeName || archObj['位置'] || freqList[0] || '',
        ...(freqList.length > 0 ? { 常出没: freqList } : {}),
        ...(affVal !== undefined ? { 好感度: affVal } : {}),
        ...(curState ? { 当前状态: curState } : {}),
        ...(curOutfit ? { 衣着: curOutfit } : {}),
        ...(curThought ? { 内心独白: curThought } : {}),
        ...(rivalObj && typeof rivalObj === 'object' ? { 阶段: rivalObj['阶段'], 阵营: rivalObj['阵营'] } : {}),
      };
    } else if (rawObj) {
      if (!visibleRecord(rawObj)) continue;
      if (!isPhysicallyPresentActor(rawObj, { cardId })) continue;
      if (!rawObj['常出没'] && !rawObj['常出没地点'] && actorPlacesMap[a.name]) {
        rawObj = { ...rawObj, 常出没: actorPlacesMap[a.name] };
      }
    }
    const isLuanhong = /乱红|luanhong/i.test(String(a.actorId)) || /乱红/.test(String(a.name || ''));
    if (isLuanhong && !luanhongVis.visible) continue;
    seenActorIds.add(a.actorId);
    cast.push({
      actorId: String(a.actorId),
      sourceKey: String(a.sourceKey || a.name || a.actorId),
      name: isLuanhong && !luanhongVis.canMentionName ? luanhongVis.displayAlias || '旧人' : scrubLuanhongLeak(String(a.name || a.actorId), luanhongVis),
      present: true,
      blocks: buildActorProfileBlocks(rawObj, a, luanhongVis, effectiveActorFields),
      profile: buildRichActorProfile(rawObj, a, luanhongVis, effectiveActorFields),
    });
  }

  // 若单卡声明了 poolPath 且 sniff 未嗅探到全部在场人物，则从声明池兜底补齐在场角色
  if (declaredPool) {
    for (const [k, person] of Object.entries(declaredPool)) {
      if (!visibleRecord(person) || !isPhysicallyPresentActor(person, { cardId })) continue;
      const pName = String(pickDeclaredActorField(person, effectiveActorFields, 'name') || person['姓名'] || person.name || '').trim();
      if (!pName || pName.includes('_')) continue;
      const stableId = String(person.actorId || person.id || `${cardId || 'jinhe'}::${k}`).trim();
      if (seenActorIds.has(stableId) || cast.some((c) => c.sourceKey === k || c.name === pName)) continue;
      const isLuanhong = /乱红|luanhong/i.test(k) || /乱红/.test(pName);
      if (isLuanhong && !luanhongVis.visible) continue;
      seenActorIds.add(stableId);
      const freqList = actorPlacesMap[pName] || [];
      const liveLoc = pickDeclaredActorField(person, effectiveActorFields, 'location') || person['位置'] || person.location || placeName || freqList[0] || '';
      const enriched = {
        ...person,
        ...(liveLoc ? { 位置: liveLoc } : {}),
        ...(freqList.length > 0 && !person['常出没'] ? { 常出没: freqList } : {}),
      };
      const actorStub = { actorId: stableId, sourceKey: k, name: pName };
      cast.push({
        actorId: stableId,
        sourceKey: String(k),
        name: isLuanhong && !luanhongVis.canMentionName ? luanhongVis.displayAlias || '旧人' : scrubLuanhongLeak(pName, luanhongVis),
        present: true,
        blocks: buildActorProfileBlocks(enriched, actorStub, luanhongVis, effectiveActorFields),
        profile: buildRichActorProfile(enriched, actorStub, luanhongVis, effectiveActorFields),
      });
    }
  }

  // 补充 cardConfig.people 中声明的静态/映射人物（同样按 actorId 唯一，不按姓名去重）
  for (const p of preset.people || []) {
    if (!visibleRecord(p) || !p.actorId || seenActorIds.has(p.actorId) || !evaluateVisibleWhen(p.visibleWhen, activeStat)) continue;
    const isLuanhong = /乱红|luanhong/i.test(String(p.actorId)) || /乱红/.test(String(p.name || ''));
    if (isLuanhong && !luanhongVis.visible) continue;
    seenActorIds.add(p.actorId);
    const rawObj = p.path ? resolvePathValue(activeStat, p.path) : roleMap[p.sourceKey || p.name];
    if (rawObj && typeof rawObj === 'object' && !visibleRecord(rawObj)) continue;
    cast.push({
      actorId: String(p.actorId),
      sourceKey: String(p.sourceKey || p.name || p.actorId),
      name: isLuanhong && !luanhongVis.canMentionName ? luanhongVis.displayAlias || '旧人' : scrubLuanhongLeak(String(p.name || p.actorId), luanhongVis),
      present: Boolean(rawObj ? isPhysicallyPresentActor(rawObj, { cardId }) : p.present),
      blocks: buildActorProfileBlocks(rawObj, p, luanhongVis, effectiveActorFields),
      profile: buildRichActorProfile(rawObj, p, luanhongVis, effectiveActorFields),
    });
  }

  // 通用第三方卡若在 MVU 或状态块里核实了在场角色且 cast 尚空，则同步补入在场 cast，避免顶栏与万相人物志脱节
  if (common?.actors?.[0]?.entries?.length && cast.length === 0) {
    for (const entry of common.actors[0].entries.slice(0, 12)) {
      const nm = String(entry?.name || '').trim();
      if (!nm) continue;
      const stableId = `u8::${entry.key || nm}`;
      if (seenActorIds.has(stableId)) continue;
      seenActorIds.add(stableId);
      const stub = { actorId: stableId, sourceKey: nm, name: nm };
      cast.push({
        actorId: stableId,
        sourceKey: nm,
        name: scrubLuanhongLeak(nm, luanhongVis),
        present: true,
        blocks: buildActorProfileBlocks({ 姓名: nm, 位置: String(commonValue('place') || '') }, stub, luanhongVis, effectiveActorFields),
        profile: buildRichActorProfile({ 姓名: nm, 位置: String(commonValue('place') || '') }, stub, luanhongVis, effectiveActorFields),
      });
    }
  }

  // 离场角色池（供「◉ 镜头之外」展示，按稳定 actorId 去重，严禁按姓名吞并同名不同 ID，且严格服从乱红 0 阶段零剧透）
  const offStageCast = [];
  const seenOffStageIds = new Set();
  const pushOffStage = (k, rawObj, { requireCleanName = false } = {}) => {
    if (!visibleRecord(rawObj)) return;
    const nm = String(rawObj['姓名'] || rawObj.name || '').trim();
    if (requireCleanName && (!nm || nm.includes('_'))) return;
    const displayName = nm || String(k || '').trim();
    if (!displayName) return;
    const stableId = String(rawObj.actorId || rawObj.id || `${cardId || 'jinhe'}::${k}`).trim();
    if (seenActorIds.has(stableId) || seenOffStageIds.has(stableId)) return;
    const isLuanhong = /乱红|luanhong/i.test(k) || /乱红/.test(displayName);
    if (isLuanhong && !luanhongVis.visible) return;
    seenOffStageIds.add(stableId);
    const actorStub = { actorId: stableId, sourceKey: k, name: displayName };
    offStageCast.push({
      actorId: actorStub.actorId,
      sourceKey: String(k),
      name: isLuanhong && !luanhongVis.canMentionName ? luanhongVis.displayAlias || '旧人' : scrubLuanhongLeak(displayName, luanhongVis),
      present: false,
      profile: buildRichActorProfile(rawObj, actorStub, luanhongVis, effectiveActorFields),
    });
  };
  for (const [k, rawObj] of Object.entries(roleMap)) {
    pushOffStage(k, rawObj);
    if (offStageCast.length >= 6) break;
  }
  if ((cardId === 'jinhe.modern.county' || cardId === 'jinhe.modern.carnation') && visibleRecord(activeStat.active_girls) && offStageCast.length < 6) {
    for (const [k, rawObj] of Object.entries(activeStat.active_girls)) {
      pushOffStage(k, rawObj, { requireCleanName: true });
      if (offStageCast.length >= 6) break;
    }
  }
  if (cardId === 'jinhe.modern.campus' && offStageCast.length < 24) {
    const appeared = activeStat['已出场角色'] && typeof activeStat['已出场角色'] === 'object' ? activeStat['已出场角色'] : {};
    const affMap = activeStat['好感度'] && typeof activeStat['好感度'] === 'object' ? activeStat['好感度'] : {};
    const rivalMap = activeStat['男配'] && typeof activeStat['男配'] === 'object' ? activeStat['男配'] : {};
    const candidateNames = new Set([
      ...Object.keys(appeared),
      ...Object.keys(archiveMap),
      ...Object.keys(actorPlacesMap),
    ]);
    const sortedNames = Array.from(candidateNames).sort((a, b) => {
      const appDiff = (appeared[b] === true ? 1 : 0) - (appeared[a] === true ? 1 : 0);
      if (appDiff !== 0) return appDiff;
      const affA = Number.isFinite(Number(affMap[a])) ? Number(affMap[a]) : -999;
      const affB = Number.isFinite(Number(affMap[b])) ? Number(affMap[b]) : -999;
      return affB - affA;
    });
    for (const name of sortedNames) {
      const isApp = appeared[name] === true;
      const archObj = archiveMap[name] && typeof archiveMap[name] === 'object' ? archiveMap[name] : null;
      const freqList = Array.isArray(archObj?.['常出没']) && archObj['常出没'].length > 0
        ? archObj['常出没']
        : (actorPlacesMap[name] || []);
      if (!isApp && !archObj && freqList.length === 0) continue;
      const rawHint = typeof liveHintsMap[name] === 'string' ? liveHintsMap[name].replace(/^此刻在场（|）$/g, '').trim() : '';
      const archLoc = archObj?.['位置'] && archObj['位置'] !== '金河校园' && archObj['位置'] !== '金河大学' ? archObj['位置'] : '';
      const resolvedLoc = archLoc || rawHint || freqList[0] || '';
      const rivalObj = rivalMap[name];
      const synth = {
        姓名: name,
        ...(affMap[name] !== undefined ? { 好感度: affMap[name] } : {}),
        ...(resolvedLoc ? { 位置: resolvedLoc } : {}),
        ...(freqList.length > 0 ? { 常出没: freqList } : {}),
        ...(archObj?.['状态'] ? { 当前状态: archObj['状态'] } : {}),
        ...(archObj?.['衣着'] ? { 衣着: archObj['衣着'] } : {}),
        ...(rivalObj && typeof rivalObj === 'object' ? { 阶段: rivalObj['阶段'], 阵营: rivalObj['阵营'] } : {}),
      };
      pushOffStage(name, synth);
      if (offStageCast.length >= 24) break;
    }
  }
  // 通用声明式幕外花名册读取（支持任意声明了 actorFields.rosterPath / poolPath 的卡片，零硬编码卡名）
  const declaredOffStageCap = Number(effectiveActorFields?.maxOffStage) || 24;
  if ((effectiveActorFields?.rosterPath || effectiveActorFields?.poolPath) && offStageCast.length < declaredOffStageCap) {
    const trackedNames = new Set([
      ...cast.map((c) => c.name),
      ...offStageCast.map((c) => c.name),
    ]);
    const snapKey = effectiveActorFields.rosterSnapshotKey || 'snapshot';
    const rawRosterObj = effectiveActorFields.rosterPath ? resolvePathValue(activeStat, effectiveActorFields.rosterPath) : null;
    const rosterMap = visibleRecord(rawRosterObj) ? rawRosterObj : {};
    const byName = new Map();
    const ingestPool = (mapObj, unwrapSnapshot = false) => {
      for (const [k, rawEntry] of Object.entries(mapObj || {})) {
        if (!visibleRecord(rawEntry)) continue;
        const innerSnap = unwrapSnapshot && snapKey && visibleRecord(rawEntry[snapKey]) ? rawEntry[snapKey] : null;
        const merged = innerSnap ? { ...rawEntry, ...innerSnap } : rawEntry;
        const nm = String(pickDeclaredActorField(merged, effectiveActorFields, 'name') || merged['姓名'] || merged.name || '').trim();
        if (!nm || nm.includes('_') || byName.has(nm)) continue;
        byName.set(nm, { key: k, obj: merged });
      }
    };
    if (declaredPool) ingestPool(declaredPool, false);
    ingestPool(rosterMap, true);
    const candidateNames = new Set([
      ...byName.keys(),
      ...Object.keys(actorPlacesMap),
    ]);
    for (const name of candidateNames) {
      if (trackedNames.has(name)) continue;
      const entry = byName.get(name);
      const rec = entry?.obj || null;
      const freqList = actorPlacesMap[name] || [];
      const rawHint = typeof liveHintsMap[name] === 'string' ? liveHintsMap[name].replace(/^此刻在场（|）$/g, '').trim() : '';
      const declaredLoc = rec ? pickDeclaredActorField(rec, effectiveActorFields, 'location') : '';
      const resolvedLoc = String(declaredLoc || rec?.['位置'] || rec?.location || rawHint || freqList[0] || '').trim();
      if (!resolvedLoc && freqList.length === 0 && !rec) continue;
      const synth = {
        ...(rec && typeof rec === 'object' ? rec : {}),
        姓名: name,
        ...(resolvedLoc ? { 位置: resolvedLoc } : {}),
        ...(freqList.length > 0 ? { 常出没: freqList } : {}),
      };
      pushOffStage(entry?.key || name, synth);
      trackedNames.add(name);
      if (offStageCast.length >= declaredOffStageCap) break;
    }
  }
  if (cardId === 'jinhe.modern.carnation' && offStageCast.length < 24) {
    const trackedNames = new Set([
      ...cast.map((c) => c.name),
      ...offStageCast.map((c) => c.name),
    ]);
    const rosterMap = activeStat?.collection?.roster && typeof activeStat.collection.roster === 'object' ? activeStat.collection.roster : {};
    const activeGirlsMap = visibleRecord(activeStat.active_girls) ? activeStat.active_girls : {};
    const girlByName = new Map();
    for (const [k, g] of Object.entries(activeGirlsMap)) {
      if (visibleRecord(g) && typeof g.name === 'string' && g.name.trim() && !g.name.includes('_')) {
        girlByName.set(g.name.trim(), { key: k, obj: g });
      }
    }
    for (const [k, r] of Object.entries(rosterMap)) {
      if (visibleRecord(r) && typeof r.name === 'string' && r.name.trim() && !r.name.includes('_') && !girlByName.has(r.name.trim())) {
        girlByName.set(r.name.trim(), { key: k, obj: r });
      }
    }
    const candidateNames = new Set([
      ...girlByName.keys(),
      ...Object.keys(actorPlacesMap),
    ]);
    for (const name of candidateNames) {
      if (trackedNames.has(name)) continue;
      const entry = girlByName.get(name);
      const rec = entry?.obj || null;
      const freqList = actorPlacesMap[name] || [];
      const rawHint = typeof liveHintsMap[name] === 'string' ? liveHintsMap[name].replace(/^此刻在场（|）$/g, '').trim() : '';
      const assignedFloor = String(rec?.club_profile?.assigned_floor || rec?.assigned_floor || '').trim();
      const resolvedLoc = String(rec?.['位置'] || rec?.location || rawHint || assignedFloor || freqList[0] || '').trim();
      if (!resolvedLoc && freqList.length === 0) continue;
      const synth = {
        ...(rec && typeof rec === 'object' ? rec : {}),
        姓名: name,
        ...(resolvedLoc ? { 位置: resolvedLoc } : {}),
        ...(freqList.length > 0 ? { 常出没: freqList } : {}),
      };
      pushOffStage(entry?.key || name, synth);
      trackedNames.add(name);
      if (offStageCast.length >= 24) break;
    }
  }

  // 5. deltas[]（纯本地 0 Token 前后楼变量对比 + 可选约定提醒）
  const rawDiffs = previousStat ? diffStatObjects(previousStat, activeStat) : [];
  const deltas = rawDiffs
    .filter((d) => !(!luanhongVis.visible && /乱红|luanhong/i.test(d.path)))
    .slice(0, 12)
    .map((d) => ({
      path: scrubLuanhongLeak(String(d.path || ''), luanhongVis),
      kind: d.kind,
      before: d.before === undefined ? null : scrubLuanhongLeak(typeof d.before === 'object' ? JSON.stringify(d.before) : String(d.before), luanhongVis),
      after: d.after === undefined ? null : scrubLuanhongLeak(typeof d.after === 'object' ? JSON.stringify(d.after) : String(d.after), luanhongVis),
    }));

  const commitments = extractCommitments(activeStat, luanhongVis);
  const current = messages?.[floorInfo?.effectiveFloorIndex];
  const notices = !statData && floorInfo?.isFallbackToPreviousFloor ? [] :
    buildRoundNotices(previousStat, activeStat, cardId, cast, current?.is_user ? '' : current?.mes);

  // 6. slots[]（单卡专属插槽，纯声明式描述符）
  const slots = (preset.slots || [])
    .filter((s) => s && s.id && evaluateVisibleWhen(s.visibleWhen, activeStat))
    .map((s) => ({
      id: String(s.id),
      label: String(s.label || s.id),
      icon: s.icon ? String(s.icon) : '◆',
      action: String(s.action || ''),
      badge: s.badge ? String(s.badge) : null,
    }));

  // 7. theme
  const theme = {
    shellId: preset.shellId || eraTheme.shellId,
    era,
    artifact,
    deltaTitle: eraTheme.deltaTitle,
    updateMicrocopy: preset.microcopy?.updated || eraTheme.updateMicrocopy,
    emptyDeltaText: eraTheme.emptyDeltaText,
  };

  const actors = [...cast, ...offStageCast];

  return {
    meta,
    sections,
    metrics,
    pinnedMetrics: metrics.filter((m) => m.priority === 'pin' &&
      (m.id !== 'stamina' || m.value != null)).slice(0, metrics.some(m => m.id === 'stamina') ? 4 : 3),
    cast,
    offStageCast,
    actors,
    placeDirectory,
    localMaps,
    deltas,
    notices,
    commitments,
    slots,
    theme,
  };
}
