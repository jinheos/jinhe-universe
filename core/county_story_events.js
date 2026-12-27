/**
 * 金河宇宙 OS 7.0 · 金河江湖「12 大交叉特殊剧场 + 13姝命定喜好 + 黑市奇物 + 全城舆情回响引擎」
 *
 * 纯逻辑模块（零 DOM、零 eval、零常驻轮询）：
 * 1. 13 位小妹专属座驾/礼物喜好与临检掩护演出档案（送命定礼 +50% 好感/情动暴击 + 换装验收剧场）；
 * 2. 4 件黑市规则奇物（暗门万能卡 / 反追踪干扰器 / 微醺特调香薰 / 灰色过户暗契）；
 * 3. 12 类高张力交叉特殊剧场生成器（雨夜湿身避雨 / 漆黑车厢躲临检 / 移动L3隔窗独处 / 豪车压场截胡 /
 *    暗市U盘把柄赎身or掌控 / 销赃撞破成共犯 / 劫案危机小妹出租屋救场 / 物业砸场护妹 / 命定礼换装验收 /
 *    不夜城急电私汤 / 大转盘三阶加码 / 运势奇遇）；
 * 4. 全城舆情回响池（Echo Feed）：自动将玩家的江湖大事记注入微博/贴吧/小红书/暗市 AI 刷新上下文。
 */

import { computeEffectiveVehicleStats, getWeatherById, gtaHeatStars } from './county_gameplay_engine.js';

export const DARK_MARKET_ARTIFACTS = Object.freeze([
  {
    id: 'art_vip_pass',
    name: '暗门万能熟客卡',
    icon: '🗝️',
    price: 4800,
    minRep: 15,
    kind: 'permanent',
    tag: '无视打烊',
    desc: '皇冠、夜巴黎、龙腾等场所打烊后凭卡直接走后门进 L3 暗房独处，不再吃闭门羹。',
  },
  {
    id: 'art_jammer',
    name: '军工级反追踪信号干扰器',
    icon: '📵',
    price: 6500,
    minRep: 20,
    kind: 'charges',
    charges: 2,
    tag: '2次零风声',
    desc: '启用后接下来 2 次高危行动推进或黑市销赃完全屏蔽追踪，0 风声增长！',
  },
  {
    id: 'art_incense',
    name: '暗市微醺特调香薰礼瓶',
    icon: '🧪',
    price: 3200,
    minRep: 10,
    kind: 'permanent',
    tag: 'L3升温',
    desc: '在包厢或移动 L3 车内独处时点燃，暖香混着微醺气息让对方羞耻防线迅速松动、情动飙升。',
  },
  {
    id: 'art_gray_deed',
    name: '灰色过户暗契',
    icon: '📜',
    price: 9800,
    minRep: 25,
    kind: 'single',
    tag: '盘楼75折',
    desc: '大世界买断下一栋物业可凭暗契走灰道 75 折拿下（代价是该片区风声立刻 +20）。',
  },
]);

export const GIRL_AFFINITY_PROFILES = Object.freeze({
  任小满: {
    prefVehicles: ['ebike_mod', 'ebike_surron', 'ebike_ninebot_e300p', 'moto_cfmoto_250sr', 'moto_kawasaki_ninja400', 'moto_ducati_v4'],
    prefVehicleLabel: '鬼火电摩 / 仿赛机车',
    prefGiftIds: ['sh_energy_kit', 'sh_polaroid', 'sh_milktea_set'],
    prefGiftLabel: '潮玩拍立得 / 补给饮品 / 改装小件',
    patrolExcuse: '任小满推开车门熟门熟路掏出两根细支华子递给带队协警，东北腔一开口唠得对方直乐呵，摆摆手放行',
    leverageSecret: '修理巷黑债单：小满替家里还车贷欠了阿强一笔高息周转款',
    tryOnHint: '任小满把新礼物往怀里一揣，坏笑着挑眉凑近：“老铁你这眼光真行，回桥北屋里我单独试给你看！”',
  },
  林雅琪: {
    prefVehicles: ['ebike_mod', 'moto_cfmoto_250sr', 'car_su7', 'car_bmw_325'],
    prefVehicleLabel: '拉风改装鬼火 / 网红轿跑',
    prefGiftIds: ['sh_silk_box', 'sh_chanel_coat', 'sh_milktea_set'],
    prefGiftLabel: '暗绯蕾丝黑丝 / 小香风外套 / 杨枝甘露',
    patrolExcuse: '林雅琪眼眶一红拉着你的袖子拿川渝话哭腔喊“哥我脚崴了疼惨咯快送我去医院”，交警看姑娘可怜立马挥手放车',
    leverageSecret: '前任豪哥留下的连带高利贷欠条（债主正准备去皇冠台球厅闹事）',
    tryOnHint: '林雅琪捏着暗绯蕾丝礼盒耳根发烫，小声嘀咕：“哥你真坏……那我先锁上二楼包厢门，进里间换好出来给你验收嘛。”',
  },
  许楠: {
    prefVehicles: ['car_passat', 'car_accord', 'car_li_l9', 'car_mini_ev'],
    prefVehicleLabel: '遮风挡雨稳重四轮（雨天接送最心动）',
    prefGiftIds: ['sh_silver_anklet', 'sh_chanel_coat', 'sh_milktea_set'],
    prefGiftLabel: '925银铃脚链 / 小香风外套 / 暖心果茶',
    patrolExcuse: '许楠轻柔按着小腹眉头紧蹙装作突发痛经，语气诚恳软糯地求交警行个方便先去县医院，铁骑立刻礼貌放行',
    leverageSecret: '替妹妹垫付学费在城东私人借贷处签下的急用字据',
    tryOnHint: '许楠红着脸低头摸着那条细闪银铃脚链，轻声道：“屋里暖气足……哥你坐床边，亲自蹲下来帮俺戴上中不中？”',
  },
  邓阿桃: {
    prefVehicles: ['car_mini_ev', 'moto_vespa', 'car_su7', 'car_porsche_718'],
    prefVehicleLabel: '复古踏板 / 萌系电车 / 敞篷跑车',
    prefGiftIds: ['sh_silk_box', 'sh_milktea_set', 'sh_polaroid'],
    prefGiftLabel: '蕾丝丝袜礼盒 / 甜品果茶 / 拍立得',
    patrolExcuse: '邓阿桃抱着奶茶嘟嘴对着交警撒娇说自己是金街奶茶店加班晚归的小姑娘，逗得对方摇摇头摆手放行',
    leverageSecret: '网购分期滞纳被催收盯上的私密通讯录备份',
    tryOnHint: '邓阿桃眼睛亮晶晶地拆开盒子，拉着你手腕晃悠：“嘻嘻哥你好懂我呀，快拉上窗帘，我这就换上灰丝配这条裙子转一圈给你拍！”',
  },
  赵小弦: {
    prefVehicles: ['car_tank300', 'car_audi_a7', 'moto_harley_883', 'car_su7'],
    prefVehicleLabel: '有格调轿跑 / 复古机车 / 越野车',
    prefGiftIds: ['sh_polaroid', 'sh_perfume', 'sh_silk_box'],
    prefGiftLabel: '复古拍立得 / 晚香玉香水 / 蕾丝战袍',
    patrolExcuse: '赵小弦举起相机亮出照相馆工作证，一口京片子淡定胡扯“刚外拍完急着回棚导片”，把巡警唬得一愣一愣直接放行',
    leverageSecret: '恶客偷拍敲诈的未修原片备份 U 盘（正被暗市倒手叫卖）',
    tryOnHint: '赵小弦把玩着拍立得勾唇一笑：“成啊，今儿摄影师给你当一回专属模特——把影棚帘子拉严实，怎么拍你说了算。”',
  },
  周雨柔: {
    prefVehicles: ['car_accord', 'car_passat', 'car_li_l9', 'car_benz_e300'],
    prefVehicleLabel: '宽敞安静舒适轿车',
    prefGiftIds: ['sh_silver_anklet', 'sh_perfume', 'sh_chanel_coat'],
    prefGiftLabel: '纯银脚链 / 晚香玉香水 / 保暖短外套',
    patrolExcuse: '周雨柔温顺递出龙腾工牌，声音轻软说自己刚下晚班有点低血糖头晕，交警嘱咐注意安全后立刻放行',
    leverageSecret: '老家医院急需续费的私人垫资抵押单',
    tryOnHint: '周雨柔指尖轻抚过礼物，眼波微漾：“哥哥待我这么好……今晚单间里没人打扰，我穿给你一个人看，好不好？”',
  },
  陈梦瑶: {
    prefVehicles: ['car_benz_g500', 'car_porsche_911', 'car_ferrari_f8', 'car_bmw_325', 'moto_ducati_v4'],
    prefVehicleLabel: '奔驰大G / 保时捷 / 法拉利 / 顶流豪车',
    prefGiftIds: ['sh_gold_bracelet', 'sh_silk_box', 'sh_perfume'],
    prefGiftLabel: '玫瑰金碎钻手链 / 法式黑丝礼盒 / 轻奢香水',
    patrolExcuse: '陈梦瑶直接摇下车窗拎起半瓶未开的香槟笑盈盈演起微醺大小姐，三言两语把巡警注意力全扯开，顺顺当当过卡',
    leverageSecret: '夜巴黎前经理扣押的一份高额霸王违约保底单',
    tryOnHint: '陈梦瑶戴上手链在灯光下晃了晃，勾着你脖子凑近耳边吐气：“算你识货！今晚夜巴黎别待了，跟我去楼上包厢拆我这份回礼。”',
  },
  唐诗涵: {
    prefVehicles: ['car_bmw_325', 'car_audi_a7', 'car_su7', 'moto_vespa'],
    prefVehicleLabel: '高颜值轿跑 / 时尚电车',
    prefGiftIds: ['sh_chanel_coat', 'sh_perfume', 'sh_silk_box'],
    prefGiftLabel: '小香风短外套 / 滚珠香水 / 穿搭礼盒',
    patrolExcuse: '唐诗涵挽着你胳膊装作小情侣吵架闹别扭，絮絮叨叨讲个不停，交警最怕劝架直接摆手让你们赶紧开走',
    leverageSecret: '服装店进货压款被批发商扣押的担保契据',
    tryOnHint: '唐诗涵把新外套往身上一套转身笑得明媚：“好看吧？别光站在门口夸呀，进来帮我拉一下背后拉链嘛。”',
  },
  苏梓萱: {
    prefVehicles: ['car_accord', 'car_li_l9', 'car_benz_e300'],
    prefVehicleLabel: '静谧氛围感移动套房',
    prefGiftIds: ['sh_perfume', 'sh_silver_anklet', 'sh_milktea_set'],
    prefGiftLabel: '晚香玉滚珠香 / 细闪银脚链 / 深夜暖饮',
    patrolExcuse: '苏梓萱用温柔播音腔耐心跟巡警解释刚下深夜电台急着回家，礼貌得体瞬间化解盘查',
    leverageSecret: '前公会恶意索赔的直播违约律师函副本',
    tryOnHint: '苏梓萱把滚珠香水轻轻点在颈窝，软声邀你凑近：“你闻闻……是不是比刚才更勾人了？今晚留下来听我只为你一个人播吧。”',
  },
  宋思媛: {
    prefVehicles: ['car_benz_e300', 'car_audi_a7', 'car_benz_g500', 'moto_harley_883'],
    prefVehicleLabel: '奔驰立标 / 溜背轿跑 / 美式重机',
    prefGiftIds: ['sh_gold_bracelet', 'sh_perfume', 'sh_silk_box'],
    prefGiftLabel: '碎钻手链 / 晚香玉香水 / 法式暗绯蕾丝',
    patrolExcuse: '宋思媛淡定摇下半扇车窗，报出清吧老板和熟面孔名字，优雅沉稳的气场让执勤人员礼貌敬礼放行',
    leverageSecret: '清吧暗股转让时被对手暗中收集的税务查账底稿',
    tryOnHint: '宋思媛微醺着眼角勾起一抹慵懒笑意：“挺会哄姐姐开心嘛。清吧快打烊了，留下来帮我锁门，顺便验收你的礼物。”',
  },
  韩予棠: {
    prefVehicles: ['car_su7', 'car_civic', 'moto_cfmoto_450sr'],
    prefVehicleLabel: '动感网红车 / 街头炸街轿跑',
    prefGiftIds: ['sh_milktea_set', 'sh_polaroid', 'sh_chanel_coat'],
    prefGiftLabel: '甜品果茶 / 拍立得 / 小香风外套',
    patrolExcuse: '韩予棠一顿连珠炮似的唠嗑把带班交警聊蒙了，临走还顺手安利了金街烤冷面，轻轻松松过关',
    leverageSecret: '帮闺蜜担保刷卡留下的催缴通知',
    tryOnHint: '韩予棠乐得原地蹦了两下，一把挽住你胳膊：“哥你也太大方了！走走走，找个清静地方俺给你摆十个造型随便拍！”',
  },
  沈秀莲: {
    prefVehicles: ['car_passat', 'car_accord', 'car_benz_e300', 'car_li_l9'],
    prefVehicleLabel: '沉稳体面商务轿车',
    prefGiftIds: ['sh_chanel_coat', 'sh_perfume', 'sh_gold_bracelet'],
    prefGiftLabel: '气质短外套 / 晚香玉香 / 玫瑰金手链',
    patrolExcuse: '沈秀莲端庄温和地跟交警说明急着回家照顾老人，成熟稳重的神态让人毫无怀疑直接放行',
    leverageSecret: '旧房过户被人卡着签字的暗中要价条',
    tryOnHint: '沈秀莲轻咬唇角，眼底浮起一抹难得的羞怯与动情：“这么贵重的东西……屋里茶沏好了，进来坐会儿，别急着走。”',
  },
  陆曼: {
    prefVehicles: ['car_benz_e300', 'car_audi_a7', 'car_li_l9'],
    prefVehicleLabel: '典雅质感豪华轿车',
    prefGiftIds: ['sh_silver_anklet', 'sh_perfume', 'sh_gold_bracelet'],
    prefGiftLabel: '细闪银脚链 / 晚香玉滚珠香 / 碎钻手链',
    patrolExcuse: '陆曼气定神闲出示琴行名片与曲谱袋，清冷雅致的气质让盘查草草结束',
    leverageSecret: '琴行租约续签被人暗箱抬价的内部底单',
    tryOnHint: '陆曼轻拨一下琴弦，回眸望向你：“琴行已经拉上帘子了。既然送了这份礼，不如听完这曲，亲手替我戴上？”',
  },
});

export function getGirlAffinityProfile(girlName = '') {
  const clean = String(girlName || '').replace(/^\d+_/, '').trim();
  return GIRL_AFFINITY_PROFILES[clean] || {
    prefVehicles: ['car_bmw_325', 'car_su7', 'car_li_l9'],
    prefVehicleLabel: '遮风挡雨的体面座驾',
    prefGiftIds: ['sh_silk_box', 'sh_perfume', 'sh_milktea_set'],
    prefGiftLabel: '暗绯礼盒 / 香水 / 甜品果茶',
    patrolExcuse: '她灵机一动靠在你肩头演起突发不适，把巡警目光稳稳引开顺利过卡',
    leverageSecret: '一份被人暗中捏在手里的急用私密欠条',
    tryOnHint: '她红着脸接过礼物，小声约你找间清静包厢亲自换给你看。',
  };
}

export function isSignatureGiftForGirl(girlName, itemId) {
  const prof = getGirlAffinityProfile(girlName);
  return Array.isArray(prof.prefGiftIds) && prof.prefGiftIds.includes(String(itemId || ''));
}

export function isPreferredVehicleForGirl(girlName, vehicleId) {
  const prof = getGirlAffinityProfile(girlName);
  return Array.isArray(prof.prefVehicles) && prof.prefVehicles.includes(String(vehicleId || ''));
}

/**
 * 12 大交叉特殊剧场构建器
 * 返回结构：{ id, kind, badge, title, subtitle, sceneText, tone, targetGirlName, choices: [{ id, label, tag, tagTone, hint, effects, echoText, draftPrompt }] }
 */
export function buildSpecialEncounter(triggerType, ctx = {}) {
  const veh = computeEffectiveVehicleStats(ctx.activeVehicle, ctx.activeVehicle?.installedMods || []);
  const weather = getWeatherById(ctx.weather?.id || ctx.weatherId || 'clear_breeze');
  const zone = ctx.zone || { id: 'old', name: '老城区 / 解放路夜市', short: '老城', heat: 28 };
  const placeName = String(ctx.placeName || zone.name || '金河县');
  const girlName = String(ctx.girlName || ctx.activeGirls?.[0]?.name || '林雅琪');
  const girlId = String(ctx.girlId || ctx.activeGirls?.[0]?.id || '');
  const girlProf = getGirlAffinityProfile(girlName);
  const topAlly = (Array.isArray(ctx.activeGirls) ? ctx.activeGirls : [])
    .slice()
    .sort((a, b) => (Number(b.favor) || 0) - (Number(a.favor) || 0))[0] || null;
  const rep = Number(ctx.player?.blackMarketRep) || 0;
  const hasIncense = Boolean(ctx.darkArtifacts?.ownedIds?.includes('art_incense'));
  const vehLabel = veh.meta?.nickname || veh.name;
  const plateLabel = veh.meta?.plate ? `（${veh.meta.plate}）` : '';

  if (triggerType === 'rain_shelter') {
    return {
      id: `enc_rain_${Date.now()}`,
      kind: 'rain_shelter',
      badge: '🌧 暴雨湿身遭遇',
      title: `暴雨砸落 · 与${girlName}困在桥洞铁皮棚`,
      subtitle: `${weather.icon} ${weather.name} × 骑「${vehLabel}」无顶棚出行`,
      sceneText: `雨点突然噼里啪啦砸下来！${girlName}坐在你后座死死抱着你的腰，薄薄的夏衣被雨水浇得半透贴在胸口和细腰上。你猛打把拐进${zone.short}老桥洞下的铁皮棚熄火躲雨——外面雨幕震天，昏暗逼仄的棚子里她冻得发抖，嘴里还倔强嘟囔着方言。`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'coat_warmth',
          label: '🧥 脱下干爽外套紧裹住她，搂进怀里暖身',
          tag: '纯爱温情',
          tagTone: 'rose',
          hint: '好感 +10 · 情动 +6',
          effects: { girlId, girlName, favorDelta: 10, lustDelta: 6 },
          echoText: `暴雨夜有人在${zone.short}桥洞看见一对男女共披一件外套紧依躲雨，画面甜煞路人。`,
          draftPrompt: `（暴雨倾盆，我骑着「${vehLabel}」带${girlName}拐进${zone.short}桥洞铁皮棚躲雨。看她薄衣湿透冻得打颤，我二话不说脱下干爽外套紧紧裹住她，把她整个人拉进怀里摩挲着她的背帮她取暖。）`,
        },
        {
          id: 'wet_kiss',
          label: '💋 借着雷雨声贴近耳畔逗她，顺势按在车座深吻',
          tag: '湿身失守',
          tagTone: 'hot',
          hint: '好感 +5 · 情动 +18 · 羞耻升温',
          effects: { girlId, girlName, favorDelta: 5, lustDelta: 18 },
          echoText: '',
          draftPrompt: `（铁皮棚外暴雨震耳欲聋，车灯熄灭一片昏暗。${girlName}湿透的衣料紧贴着曼妙曲线，我趁她缩在我怀里躲雨时挑起她微凉的下巴，顺着湿漉漉的颈侧吻上去，在雷声掩护下把她稳稳按在车座上。）`,
        },
        {
          id: 'call_hotel',
          label: '🏨 花 ¥380 叫专车直奔暖气江景房洗热水澡',
          tag: '豪爽体面',
          tagTone: 'gold',
          hint: '现金 -¥380 · 好感 +12 · 情动 +10',
          effects: { cashDelta: -380, girlId, girlName, favorDelta: 12, lustDelta: 10 },
          echoText: '',
          draftPrompt: `（看着暴雨一时半会儿停不了，我干脆把「${vehLabel}」锁在桥洞棚下，直接花 ¥380 叫了台专车护着湿透的${girlName}直奔云顶江景暖气房：「先洗个热水澡烘干衣服，今晚别回出租屋了。」）`,
        },
      ],
    };
  }

  if (triggerType === 'patrol_ambush') {
    const canOutrun = veh.speed >= 3.8;
    const stashBonus = veh.hasHiddenStash || veh.hasStealthMod;
    return {
      id: `enc_patrol_${Date.now()}`,
      kind: 'patrol_ambush',
      badge: '🚨 铁骑临检惊魂',
      title: `${zone.short}卡口爆闪警灯 · 漆黑车厢躲临检！`,
      subtitle: `${vehLabel}${plateLabel} · 极速 ${veh.speed} · ${stashBonus ? '已装暗格/伪装加成' : '无伪装硬闯高危'}`,
      sceneText: `前头十字路口突然红蓝警灯爆闪，两名铁骑正打着手电逐车排查！你一把猛打方向拐进暗巷熄火灭灯，副驾/后座的${girlName}吓得差点出声——你迅速把她按低在怀里轻捂住她的唇。手电光柱从车窗外一寸寸缓缓扫过，她的心跳隔着薄衣疯狂撞在你胸口上！`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'stealth_hold',
          label: stashBonus ? '🕶 凭暗格/伪装淡定过卡（稳妥脱身）' : '😬 屏息硬挺等手电扫过去（暗赌一口气）',
          tag: stashBonus ? '改装立功' : '险中求胜',
          tagTone: stashBonus ? 'cyan' : 'warn',
          hint: stashBonus ? '0 罚款 · 情动 +12 · 黑市信誉 +4' : '可能罚 ¥800 · 劫后心跳情动 +14',
          effects: stashBonus
            ? { repDelta: 4, girlId, girlName, favorDelta: 6, lustDelta: 12 }
            : { cashDelta: -800, zoneId: zone.id, zoneHeatDelta: 5, girlId, girlName, favorDelta: 4, lustDelta: 14 },
          echoText: stashBonus ? `昨晚${zone.short}卡口严查改装车，有台伪装得滴水不漏的车从铁骑眼皮底下从容开走。` : '',
          draftPrompt: `（警灯手电从「${vehLabel}」窗外缓缓扫过，我屏住呼吸把发抖的${girlName}稳稳按在怀里捂住嘴。等巡逻车呼啸远去，黑暗中才发觉她整个人都软在我膝头，呼吸滚烫、耳根红透。）`,
        },
        {
          id: 'drift_escape',
          label: canOutrun ? '🔥 油门踩死！钻西河暗巷甩尾跑路（极速达标）' : '⚡ 猛拧油门硬闯暗巷（车速偏低有罚款风险）',
          tag: '硬核飙车',
          tagTone: 'hot',
          hint: canOutrun ? '稳甩铁骑！黑市信誉 +8 · 贴吧封神！' : '现金 -¥1,000 · 风声 +10 · 肾上腺素狂飙',
          effects: canOutrun
            ? { repDelta: 8, zoneId: zone.id, zoneHeatDelta: 8, girlId, girlName, favorDelta: 8, lustDelta: 15 }
            : { cashDelta: -1000, zoneId: zone.id, zoneHeatDelta: 10, girlId, girlName, favorDelta: 3, lustDelta: 10 },
          echoText: canOutrun
            ? `【全城热议】昨晚${zone.short}惊现神秘车神！开着「${vehLabel}」一个甩尾钻进西河暗巷把铁骑彻底甩没影了！`
            : `听说昨晚有人在${zone.short}冲卡被铁骑追着开罚单，闹得满街看热闹。`,
          draftPrompt: `（眼看铁骑要围上来，我一脚油门踩死！「${vehLabel}」引擎嘶吼着一个急甩尾扎进西河暗巷，${girlName}在副驾惊呼着死死抓紧我的大腿，等彻底甩掉警灯停在江边时她满脸潮红直喘气。）`,
        },
        {
          id: 'girl_cover',
          label: `💃 让${girlName}临场按人设打掩护过卡`,
          tag: '过命默契',
          tagTone: 'rose',
          hint: '0 罚款 · 好感 +12 · 结下秘密羁绊',
          effects: { girlId, girlName, favorDelta: 12, lustDelta: 8, zoneId: zone.id, zoneHeatDelta: -5 },
          echoText: '',
          draftPrompt: `（临检卡口前，${girlProf.patrolExcuse}！顺利驶出路口后，我笑着揉了揉${girlName}的头：「刚才那演技绝了，欠你一顿宵夜加一份大礼。」）`,
        },
      ],
    };
  }

  if (triggerType === 'mobile_l3') {
    return {
      id: `enc_mobile_l3_${Date.now()}`,
      kind: 'mobile_l3',
      badge: '💋 移动 L3 · 隔窗禁断独处',
      title: `「${vehLabel}」私密座舱已闭锁 · 一窗之隔便是人间烟火`,
      subtitle: `${placeName} · 私密值 ${veh.privacy} · ${weather.icon} ${weather.name}`,
      sceneText: `你把「${vehLabel}」稳稳停在${placeName}最幽静的树影与江雾深处。全车高隐私黑膜与磁吸遮光帘一拉，外界霓虹与偶尔走过的夜跑身影彻底隔绝在车窗外；车内亮起 64 色星光氛围灯，后排一键放平成宽敞柔软的移动大床。${girlName}坐在你身旁，听着窗外隐约人声，连呼吸都不自觉放轻了……`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'l3_cabin',
          label: '🚗 拉严遮光帘，在后排移动大床上彻夜缠绵（切 L3）',
          tag: '移动L3私密',
          tagTone: 'hot',
          hint: '自动切空间 L3 · 好感 +8 · 情动 +20',
          effects: { spaceLevel: 'L3', girlId, girlName, favorDelta: 8, lustDelta: 20 },
          echoText: '',
          draftPrompt: `（我把「${vehLabel}」停在${placeName}江雾暗处，熄掉大灯、拉严全车隐私黑膜与遮光帘，将后排一键放平并点亮车顶柔和星空灯。一窗之隔就是街景人声，我把脸颊绯红的${girlName}轻轻拉进后排怀里。）`,
        },
        {
          id: 'l3_incense',
          label: hasIncense ? '🧪 点燃【暗市微醺特调香薰】，把隔窗氛围推向极致' : '🎵 打开定制低音音响放慢摇，贴着窗边低语挑逗',
          tag: hasIncense ? '奇物加成' : '背德氛围',
          tagTone: 'rose',
          hint: hasIncense ? '自动切 L3 · 情动 +28 · 好感 +10' : '自动切 L3 · 情动 +16 · 好感 +8',
          effects: { spaceLevel: 'L3', girlId, girlName, favorDelta: hasIncense ? 10 : 8, lustDelta: hasIncense ? 28 : 16 },
          echoText: '',
          draftPrompt: hasIncense
            ? `（我在「${vehLabel}」密闭车厢里点起从暗市淘来的微醺特调香薰，暖甜雾气混着低音慢摇迅速弥漫，窗外偶有路人脚步经过，车内的${girlName}眼神迷离、防线彻底松动地倒进我怀里。）`
            : `（我在「${vehLabel}」车内放起低沉慢摇，车窗外偶有车灯掠过隐私黑膜，我贴在${girlName}耳畔轻笑逗弄，看她在密闭暖香的车厢里渐渐卸下防备。）`,
        },
      ],
    };
  }

  if (triggerType === 'luxury_intercept') {
    return {
      id: `enc_lux_${Date.now()}`,
      kind: 'luxury_intercept',
      badge: '👑 豪车压场截胡',
      title: `${placeName}门口修罗场 · 当众打脸纠缠${girlName}的混混！`,
      subtitle: `${vehLabel}${plateLabel} · 排面 ★${veh.prestige}`,
      sceneText: `你刚开着气场拉满的「${vehLabel}」滑到${placeName}霓虹台阶前，就见两个满嘴酒气的黄毛正死拽着${girlName}手腕逼她去喝下半场，围观路人纷纷侧目却没人敢拦。你轻轰一脚低沉声浪按响喇叭，车门推开那一瞬整条街瞬间安静！`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'hero_pickup',
          label: '🔥 推门下车单手揽过她，在全场注视下带她坐进副驾扬长而去',
          tag: '顶流截胡',
          tagTone: 'gold',
          hint: '好感 +16 · 情动 +12 · 写入小红书/抖音吃瓜传闻！',
          effects: { girlId, girlName, favorDelta: 16, lustDelta: 12 },
          echoText: `【小红书/贴吧刷屏】刚在${placeName}门口亲眼见到神级名场面！一台「${vehLabel}」直接杀到台阶前，帅气大哥一把揽走被黄毛纠缠的${girlName}，全场都看呆了！`,
          draftPrompt: `（我轰着「${vehLabel}」低沉声浪直接停在${placeName}门口台阶前，推门下车冷眼扫开缠着${girlName}的酒气黄毛，单手揽住她纤腰把她护进副驾，在满街惊叹与偷拍镜头中一脚油门扬长而去。）`,
        },
        {
          id: 'tip_bouncer',
          label: '💸 甩出 ¥500 小费让场子安保立刻把混混清出去，包下全场最好卡座',
          tag: '钞能力压场',
          tagTone: 'hot',
          hint: '现金 -¥500 · 好感 +14 · 情动 +10 · 场内免低消',
          effects: { cashDelta: -500, girlId, girlName, favorDelta: 14, lustDelta: 10 },
          echoText: `${placeName}今晚来了位开「${vehLabel}」的大手笔爷，甩手五百小费清退闹事黄毛，全场的姑娘都在打听是谁。`,
          draftPrompt: `（我下车顺手甩给门口安保五百块小费，冷声让他们把骚扰${girlName}的混混请出整条街，转头笑着牵起眼眶发亮的${girlName}：「走，今晚最好的包厢哥全包了。」）`,
        },
      ],
    };
  }

  if (triggerType === 'usb_leverage') {
    return {
      id: `enc_usb_${Date.now()}`,
      kind: 'usb_leverage',
      badge: '💾 暗市致命把柄',
      title: `解密暗市 U 盘：里头竟压着${girlName}的隐秘死穴！`,
      subtitle: `暗市秘档 · ${girlProf.leverageSecret}`,
      sceneText: `你在昏暗台灯下插上刚从黑市截来的加密 U 盘，跳出来的抵押账单与私密文件夹里，赫然写着${girlName}的真名与手印——原来是【${girlProf.leverageSecret}】！这把刀握在你手里，今晚她的命运全凭你一句话。`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'redeem_love',
          label: '❤️ 花 ¥3,000 暗中买断原档并当她面彻底销毁',
          tag: '纯爱深情线',
          tagTone: 'rose',
          hint: '现金 -¥3,000 · 好感 +24 · 情动 +12 · 彻底交心！',
          effects: { cashDelta: -3000, girlId, girlName, favorDelta: 24, lustDelta: 12 },
          echoText: `听说有人在暗市一掷千金买断了一份压了很久的姑娘债单，当场烧了个干净，全黑市都传这哥们够讲究。`,
          draftPrompt: `（我拿着从暗市买断的【${girlProf.leverageSecret}】原件找到${girlName}，当着她错愕泛红的眼眶直接划燃打火机烧成灰烬：「以后没人能拿这破事威胁你了，安心跟着我。」）`,
        },
        {
          id: 'dark_control',
          label: '🖤 握紧 U 盘约她进私密包厢摊牌，试探她的底线与臣服',
          tag: '暗黑掌控线',
          tagTone: 'hot',
          hint: '黑市信誉 +6 · 情动 +22 · 触发暗室博弈剧本',
          effects: { repDelta: 6, spaceLevel: 'L3', girlId, girlName, favorDelta: -2, lustDelta: 22 },
          echoText: '',
          draftPrompt: `（我约${girlName}进了隔音最好的私密包厢，反锁房门后把装有【${girlProf.leverageSecret}】的加密 U 盘轻轻推到她面前，靠在沙发里慢条斯理地笑：「你说，这东西落在别人手里好，还是让我替你‘好好保管’？」）`,
        },
        {
          id: 'revenge_hit',
          label: '⚔️ 顺藤摸瓜找敲诈头目算账，连本带利端了他！',
          tag: '江湖复仇线',
          tagTone: 'gold',
          hint: '体力 -15 · 赢回 ¥4,500 赔款 · 黑市信誉 +10 · 好感 +18',
          effects: { staminaDelta: -15, cashDelta: 4500, repDelta: 10, zoneId: 'south_ind', zoneHeatDelta: 10, girlId, girlName, favorDelta: 18, lustDelta: 10 },
          echoText: `城南专放高息坑姑娘的黑中介昨晚被人踹门掀桌，不仅交出全部欠条还倒赔了四千五医药费，江湖都在打听是哪路狠人出马！`,
          draftPrompt: `（我顺着暗市 U 盘的源头一路杀到城南黑中介老巢，掀翻桌子夺回【${girlProf.leverageSecret}】还顺手收了 ¥4,500 精神赔偿，连夜带着撕碎的欠条去敲响了${girlName}的房门。）`,
        },
      ],
    };
  }

  if (triggerType === 'accomplice_caught') {
    const witness = String(ctx.girlName || '陈梦瑶');
    return {
      id: `enc_acc_${Date.now()}`,
      kind: 'accomplice_caught',
      badge: '🤫 销赃撞破秘密',
      title: `滨河后巷暗门交割 · 迎面撞上出来透气的${witness}！`,
      subtitle: '秘密撞破 · 枕边共犯抉择',
      sceneText: `你刚在滨河冷库后门点清灰哥递来的厚厚一沓现钞，铁门“吱呀”一响——出来透气拿冰块的${witness}刚好把这一幕看了个正着！她捂着嘴愣在昏黄路灯下，四目相对空气瞬间凝固。`,
      targetGirlName: witness,
      targetGirlId: girlId,
      choices: [
        {
          id: 'recruit_spy',
          label: '💵 塞给她 ¥800 封口分红，拉她当你的「暗市枕边眼线」',
          tag: '共犯羁绊',
          tagTone: 'gold',
          hint: '现金 -¥800 · 好感 +14 · 情动 +10 · 黑市信誉 +6',
          effects: { cashDelta: -800, repDelta: 6, girlId, girlName: witness, favorDelta: 14, lustDelta: 10 },
          echoText: `滨河夜场听说有个神秘大佬在里头安插了绝色内线，每次临检前风声都走漏得比谁都快。`,
          draftPrompt: `（见秘密被${witness}撞破，我干脆走过去把 ¥800 现钞塞进她手心，贴在她耳边压低声音笑：「以后滨河哪天查车你提前微信透个信，钱咱们一起赚，秘密咱俩一起守。」）`,
        },
        {
          id: 'wall_silence',
          label: '🔥 一把将她按在后巷暖墙上轻捂红唇：“敢漏嘴，今晚别想回家”',
          tag: '禁忌强张力',
          tagTone: 'hot',
          hint: '好感 +6 · 情动 +20 · 暗巷禁忌贴身戏',
          effects: { girlId, girlName: witness, favorDelta: 6, lustDelta: 20 },
          echoText: '',
          draftPrompt: `（我箭步上前把惊慌失措的${witness}轻轻抵在滨河后巷微凉的砖墙上，指腹摩挲着她的唇瓣低笑：「嘘——看见不该看的，拿什么来封口？今晚跟我走，不许回宿舍了。」）`,
        },
      ],
    };
  }

  if (triggerType === 'heist_crisis_rescue') {
    const heistTitle = String(ctx.heistTitle || '高危暗线行动');
    const allyName = topAlly?.name || girlName;
    const allyId = topAlly?.id || girlId;
    const allyFavor = Number(topAlly?.favor) || 0;
    const canCallAlly = allyFavor >= 20 || Boolean(topAlly);
    return {
      id: `enc_heist_crisis_${Date.now()}`,
      kind: 'heist_crisis_rescue',
      badge: '⚡ 劫案突发围堵',
      title: `「${heistTitle}」撤离遇突击设卡！`,
      subtitle: `${zone.short}风声爆表 · 警笛逼近，生死三秒抉择`,
      sceneText: `刚拿到东西准备撤离，对讲机里线人突然急吼：“快改道！${zone.short}出口临时架起铁马盘查了！”后视镜里闪烁的警灯正越来越近，你握紧方向盘必须立刻破局！`,
      targetGirlName: allyName,
      targetGirlId: allyId,
      choices: [
        {
          id: 'ally_safehouse',
          label: `📞 【高光救场】急电${allyName}：闪进她的出租屋/后间躲警笛！`,
          tag: canCallAlly ? '藏身名场面' : '惊险借宿',
          tagTone: 'rose',
          hint: '0 罚款 · 行动稳过 · 好感 +16 · 情动 +22 · 门外警笛门内升温！',
          effects: { girlId: allyId, girlName: allyName, favorDelta: 16, lustDelta: 22, zoneId: zone.id, zoneHeatDelta: -6 },
          echoText: '',
          draftPrompt: `（撤离遇上突击设卡，我急电${allyName}求救，趁着夜色闪身钻进她桥北出租屋反锁上门！门外警笛呼啸掠过，昏暗屋里她红着眼替满头大汗的我擦拭额头，肾上腺素瞬间化作滚烫失控的拥吻。）`,
        },
        {
          id: 'bribe_escape',
          label: '💸 花 ¥1,500 给暗门带路党借道废厂房脱身',
          tag: '破财消灾',
          tagTone: 'gold',
          hint: '现金 -¥1,500 · 稳妥脱身 · 黑市信誉 +5',
          effects: { cashDelta: -1500, repDelta: 5 },
          echoText: `昨晚${zone.short}卡口白忙活一宿，目标借废厂房暗道神不知鬼不觉溜了。`,
          draftPrompt: `（我立刻给暗门带路党转了 ¥1,500 救急费，按他指的废弃厂房小路熄灯滑行绕开卡点，有惊无险完成撤离。）`,
        },
        {
          id: 'hard_break',
          label: '🔥 猛踩油门硬冲河堤小路甩尾突围！',
          tag: '生死飙车',
          tagTone: 'hot',
          hint: veh.speed >= 3.6 ? '车速过硬稳突围 · 黑市信誉 +10' : '车速吃紧 · 体力 -15 · 风声 +12',
          effects: veh.speed >= 3.6
            ? { repDelta: 10, zoneId: zone.id, zoneHeatDelta: 8 }
            : { staminaDelta: -15, zoneId: zone.id, zoneHeatDelta: 12 },
          echoText: `金河县吧炸锅了：昨晚${zone.short}河堤小路有台车极限漂移甩掉围堵，监控只拍到一道残影！`,
          draftPrompt: `（我把油门踩到底，开着「${vehLabel}」沿着金水河堤黑灯瞎火一路漂移甩尾，硬生生把追兵甩在两条街外！）`,
        },
      ],
    };
  }

  if (triggerType === 'property_turf_defense') {
    const propName = String(ctx.propertyName || placeName || '名下物业');
    const canIntimidate = rep >= 25;
    return {
      id: `enc_turf_${Date.now()}`,
      kind: 'property_turf_defense',
      badge: '⚔️ 地盘遇砸场！',
      title: `城南混混闯进「${propName}」收保护费并调戏看店小妹！`,
      subtitle: `名下物业护妹突发事件 · 当前黑市信誉 ${rep}`,
      sceneText: `手机突然响起急促的语音：替你看守「${propName}」的${girlName}声音带着哭腔——三个城南纹身混混掀翻了一张茶几，嘴里不干不净嚷着要收“平安费”，还伸手去摸她的脸！`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'rep_crush',
          label: canIntimidate ? '🕶 直接亮黑市威望报灰哥名号，震得对方磕头赔钱！' : '🕶 强撑江湖架势谈判（黑市信誉不足 25，需花 ¥1,200 摆平）',
          tag: canIntimidate ? '威望碾压' : '花钱消灾',
          tagTone: canIntimidate ? 'gold' : 'warn',
          hint: canIntimidate ? '反赚赔款 ¥3,000 · 黑市信誉 +8 · 好感 +16' : '现金 -¥1,200 · 好感 +10',
          effects: canIntimidate
            ? { cashDelta: 3000, repDelta: 8, girlId, girlName, favorDelta: 16, lustDelta: 10 }
            : { cashDelta: -1200, girlId, girlName, favorDelta: 10, lustDelta: 4 },
          echoText: canIntimidate
            ? `城南混混踢到铁板！去「${propName}」收保护费反被老板亮出黑市招牌吓破胆，乖乖掏了三千修理费滚蛋！`
            : '',
          draftPrompt: canIntimidate
            ? `（我冷着脸推开「${propName}」大门，直接把灰哥暗市信物往桌上一拍。几个城南混混瞬间脸色惨白连连道歉，乖乖掏出 ¥3,000 赔偿费夹着尾巴滚了出去，${girlName}满眼崇拜地扑进我怀里。）`
            : `（我赶回「${propName}」护住${girlName}，打了个电话花 ¥1,200 请本地中间人出面把闹事混混轰走，安抚住受惊的她。）`,
        },
        {
          id: 'drive_back_fight',
          label: `🔥 亲自飙车杀回「${propName}」掀翻带头混混，事后包厢里让她替你上药`,
          tag: '护妹高燃',
          tagTone: 'hot',
          hint: '体力 -15 · 好感 +20 · 情动 +16 · 霸气护妻名场面！',
          effects: { staminaDelta: -15, zoneId: zone.id, zoneHeatDelta: 8, girlId, girlName, favorDelta: 20, lustDelta: 16 },
          echoText: `听说「${propName}」老板亲自开车杀回店里，一脚踹翻闹事混混霸气护妹，整个街区都在夸这老板真男人！`,
          draftPrompt: `（我一脚油门飙回「${propName}」，推门把伸手骚扰${girlName}的混混一把摁在桌面上轰出店门！打烊后安静的包厢里，${girlName}红着眼眶心疼地抓着我擦破皮的手背轻轻吹气上药，仰起脸主动吻了上来。）`,
        },
      ],
    };
  }

  if (triggerType === 'signature_gift_tryon') {
    const itemName = String(ctx.itemName || '专属礼物');
    return {
      id: `enc_gift_${Date.now()}`,
      kind: 'signature_gift_tryon',
      badge: '🎁 命定礼暴击 · 现场换装验收',
      title: `${girlName}拆开「${itemName}」瞬间脸红心跳！`,
      subtitle: `投其所好 +50% 好感/情动暴击已生效！`,
      sceneText: `${girlProf.tryOnHint}`,
      targetGirlName: girlName,
      targetGirlId: girlId,
      choices: [
        {
          id: 'accept_tryon',
          label: '💋 答应验收！拉上隔间门帘看她换好走出来',
          tag: '换装名场面',
          tagTone: 'hot',
          hint: '情动 +14 · 直接入戏演换装验收',
          effects: { girlId, girlName, favorDelta: 4, lustDelta: 14 },
          echoText: '',
          draftPrompt: `（${girlName}拆开我送的「${itemName}」惊喜得耳根发红，咬着下唇拉着我进里间反锁上门：「哥你先闭眼数三秒……换好出来你帮我看看合不合身嘛。」）`,
        },
        {
          id: 'gentle_hug',
          label: '❤️ 笑着轻刮她鼻尖，约她今晚带礼物一起过夜',
          tag: '甜蜜宠溺',
          tagTone: 'rose',
          hint: '好感 +8 · 情动 +8',
          effects: { girlId, girlName, favorDelta: 8, lustDelta: 8 },
          echoText: '',
          draftPrompt: `（见${girlName}捧着「${itemName}」爱不释手，我笑着揽过她轻刮了下她鼻尖：「喜欢就好，留着今晚只有咱俩的时候再穿给我看。」）`,
        },
      ],
    };
  }

  if (triggerType === 'nightlife_sos') {
    const sosGirl = girlName;
    return {
      id: `enc_nl_sos_${Date.now()}`,
      kind: 'nightlife_sos',
      badge: '🍸 今夜特殊隐秘局',
      title: `${sosGirl}发来深夜求助定位 · 夜巴黎卡座被人灌酒！`,
      subtitle: '限时夜场特殊事件 · 救人还是顺势带去私汤？',
      sceneText: `手机屏幕突然亮起一条带着颤音的微信定位——${sosGirl}在夜巴黎二楼卡座被两个熟客死缠着灌洋酒，趁上洗手间躲在隔间里偷偷给你发消息：“哥你在附近吗……我头好晕，快撑不住了，能不能来接我出去？”`,
      targetGirlName: sosGirl,
      targetGirlId: girlId,
      choices: [
        {
          id: 'rescue_to_villa',
          label: '♨️ 火速赶去把微醺的她抱上车，直奔金水湾私汤独院醒酒！',
          tag: '私汤微醺',
          tagTone: 'hot',
          hint: '现金 -¥680 · 好感 +18 · 情动 +20 · 切 L3 私密',
          effects: { cashDelta: -680, spaceLevel: 'L3', girlId, girlName: sosGirl, favorDelta: 18, lustDelta: 20 },
          echoText: `夜巴黎二楼昨晚有个醉眼朦胧的美女被帅哥公主抱直接带走，坐上「${vehLabel}」直奔金水湾半山私汤！`,
          draftPrompt: `（我立刻开着「${vehLabel}」杀到夜巴黎洗手间外接住满脸酡红的${sosGirl}，顺手替她挡掉纠缠的醉客，直接将绵软靠在我肩头的她带去金水湾半山私汤独院醒酒。）`,
        },
        {
          id: 'rescue_home',
          label: '🏠 稳妥把她接回桥北出租屋，亲手煮醒酒汤守在床边',
          tag: '暖男封神',
          tagTone: 'rose',
          hint: '体力 -10 · 好感 +22 · 情动 +10',
          effects: { staminaDelta: -10, girlId, girlName: sosGirl, favorDelta: 22, lustDelta: 10 },
          echoText: '',
          draftPrompt: `（我立刻赶到夜巴黎护着微醺发软的${sosGirl}离开，把她安安稳稳送回桥北出租屋，打来温水帮她卸妆擦脸，她却在迷糊中攥着我的手腕不肯放我走。）`,
        },
      ],
    };
  }

  return null;
}

export const WHEEL_STAGES = Object.freeze([
  {
    stage: 1,
    title: '第 1 阶 · 微醺试探',
    badge: '轻撩破冰',
    prompts: [
      '真心话：坦白交代，刚才坐下第一眼你偷偷多看了我身上哪个部位？',
      '大冒险：凑近我耳边，用家乡方言说一句平时最不好意思出口的软话。',
      '大冒险：挽着我胳膊喝完这杯交杯酒，不许躲我视线！',
      '真心话：这金河县城里，有没有哪个深夜让你特别想找人抱一抱？',
    ],
  },
  {
    stage: 2,
    title: '第 2 阶 · 大胆升温',
    badge: '心跳失控',
    prompts: [
      '大冒险（加码）：直接坐到我腿上来，自己选再喝一口还是让我亲一下耳垂。',
      '真心话（私密）：坦白说你身上最敏感、一被轻碰就会腿软发抖的地方在哪儿？',
      '大冒险（加码）：解开外套或领口一颗扣子，贴着我胸口听完十秒钟心跳。',
      '大冒险（加码）：闭上眼睛别动，任我轻抚你的颈侧和细腰十五秒不许出声。',
    ],
  },
  {
    stage: 3,
    title: '第 3 阶 · 失守终局',
    badge: '包厢反锁',
    prompts: [
      '🔥 终极赌约：你输啦！现在反锁包厢门，今晚乖乖跟我走，不许回宿舍！',
      '🔥 终极赌约：说一句你最想听我在床边喊你的专属称呼，然后任我抱进怀里。',
      '🔥 终极赌约：今晚由你亲自替我倒完这杯微醺酒，接下来的时间全听我安排。',
    ],
  },
]);
