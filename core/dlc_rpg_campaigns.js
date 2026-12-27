/**
 * 金河宇宙 OS 7.0 · 旗舰资料片 1《暗涌金河 · 欲海假面》
 * 涌现式动态世界导演引擎（Emergent Adult RPG Director）
 *
 * 设计核心（彻底抛弃死板的“抉择A/抉择B”）：
 * 1. 无固定选项、无穷变化：玩家在对话中的任意自由手段（威逼、利诱、演戏、借刀杀人、挑拨离间、公开反差、极致 NTL 等）皆为合法分支。
 * 2. 活体世界时钟（Faction Clocks）：兴隆网（九爷）、盛华资本、全城流言/风声随回合自主运转与出招，持续制造新危机与新截胡机会。
 * 3. 涌现式剧情组合器（Procedural Drama & Contrast Synthesizer）：
 *    由 [势力动态动作] × [13姝秘密/把柄/堕落阶] × [高反差场景] × [在场第三方/伴侣/闺蜜干扰] × [成人反差母题]
 *    实时涌现出成千上万种不重样的悬疑暗战、修罗场撞破与高辣狠操态势。
 * 4. 活体因果账本（Living Ledger）：随时记录玩家任意自定义因果/秘密/把柄，作为后续回合的伏笔与引爆点。
 * 5. 绝对铁律：未启用本 DLC 时严格 0 字符、0 Token 注入；启用后尊重 13 姝写实过去史，但入局后绝对零 NTR、全城只有 user 可狠狠占有、零反噬。
 */

export const DLC1_CAMPAIGN_ID = 'dark_jinhe_veil';

export const CORRUPTION_STAGES = Object.freeze([
  { stage: 0, min: 0, max: 19, label: '抗拒羞愤', hint: '嘴硬腿抖、边骂边湿，死守体面外壳' },
  { stage: 1, min: 20, max: 39, label: '身体背叛', hint: '理智还在周旋，身体一碰就软、下面主动夹紧' },
  { stage: 2, min: 40, max: 59, label: '秘密共犯', hint: '主动找借口单独赴约，默许高危地点私密调教' },
  { stage: 3, min: 60, max: 79, label: '公开反差', hint: '体面表壳下藏遥控道具，人前暗递淫荡暗号' },
  { stage: 4, min: 80, max: 100, label: '彻底雌堕', hint: '主动献祭体面，求 user 狠狠羞辱并拉熟人共侍' },
]);

// 活体势力：随回合自主推进，制造源源不断的新局势（绝不染指任何角色，仅作现实施压背景）
export const FACTION_MOVES = Object.freeze([
  { id: 'debt_squeeze', faction: '兴隆网(九爷)', move: '加息催收并派混混在街口堵门施压，逼迫签下连带新约' },
  { id: 'photo_blackmail', faction: '兴隆网(九爷)', move: '拿旧裸贷/私房未修原片发匿名预告，威胁今晚发给熟人圈' },
  { id: 'capital_buyout', faction: '盛华资本', move: '低价强行收购金街/滨河铺面与琴行，拿饭碗和违约金施压' },
  { id: 'stream_poach', faction: '盛华资本', move: '开出霸王直播合约与高额违约陷阱，试图套牢头部流量小妹' },
  { id: 'rumor_storm', faction: '全城暗流', move: '贴吧/同城群冒出打码八卦暗指某店有猫腻，熟人圈开始议论' },
  { id: 'patrol_sweep', faction: '片区风声', move: '滨河与老城突击检查风声骤紧，包厢隔音差、街口警灯闪烁' },
  { id: 'family_pressure', faction: '熟人/家庭', move: '家里催钱、伴侣/初恋突然查岗或亲友临时登门拜访' },
  { id: 'mole_attempt', faction: '双势力合流', move: '暗中威逼心虚者打探 user 动向（尚未得手，反成 user 识破驯服的契机）' },
]);

// 12 种成人反差母题（与势力/场景/干扰自由排列组合，形成无穷变化）
export const ADULT_CONTRAST_MOTIFS = Object.freeze([
  { id: 'call_while_fucked', name: '免提查岗挨操', desc: '伴侣/初恋/亲友来电，必须正常回话同时承受 user 狠顶' },
  { id: 'curtain_whisper', name: '一帘/一墙之隔', desc: '外头就是熟客、闺蜜或对手，捂嘴翻白眼不敢出声' },
  { id: 'oneway_glass', name: '单向玻璃压窗', desc: '按在单向玻璃上直面外侧喧哗人群后入，极度羞耻' },
  { id: 'stream_under_desk', name: '镜头上半身甜笑', desc: '直播/视频上半身端庄甜笑，桌下裙底被狠操潮喷' },
  { id: 'old_mark_override', name: '旧痕覆盖征服', desc: '在旧纹身/旧刺青旁留下 user 专属印记，彻底碾碎前任阴影' },
  { id: 'remote_public', name: '公开遥控失控', desc: '白衣/工装/旗袍下藏遥控跳蛋，人前双腿发软夹不住水' },
  { id: 'caught_and_join', name: '撞破拉入共犯', desc: '闺蜜/室友/亲人意外撞破侍奉现场，顺势被一起拿捏拉下水' },
  { id: 'mother_shield', name: '长辈替承背德', desc: '端着长辈/大姐架子替妹妹或女儿求情，自己先挺臀承受' },
  { id: 'fake_savior_dark', name: '台前救世暗室享用', desc: '外人眼里你是大善人，关上门她主动跪地献祭尊严求狠干' },
  { id: 'fitting_quickie', name: '试衣间/暗房突袭', desc: '借试穿工装、修图或对账之名反锁窄室，短平快操到失神' },
  { id: 'car_street_edge', name: '豪车贴膜街边震', desc: '改装豪车停在熟人常去的夜市/校门口，窗外人来人往车内狂震' },
  { id: 'spy_taming', name: '反间密室彻底干服', desc: '识破对手威逼她传话后，在密室用最狠的肉体惩罚驯成专属双面眼线' },
  { id: 'rival_boss_trio', name: '死对头双大佬密室双飞', desc: '白天明争暗斗的女总裁与死对头女操盘手，夜里被 user 按在同一张软榻上互相见证雌堕' },
]);

export const DLC1_HIGH_CONTRAST_VENUES = Object.freeze([
  { id: 'billiard_vip', name: '皇冠台球厅二楼VIP包厢', tag: '门外球声不断' },
  { id: 'longteng_room', name: '龙腾足疗二楼暗灯包间', tag: '隔壁技师走动' },
  { id: 'piano_backroom', name: '雅韵琴行古筝练琴房', tag: '门口玻璃半透' },
  { id: 'photo_darkroom', name: '青禾照相馆红灯暗房', tag: '门外顾客取片' },
  { id: 'hair_afterhours', name: '时尚造型美发店卷帘门后', tag: '路灯透缝行人经过' },
  { id: 'clothes_fitting', name: '金街潮牌店试衣间', tag: '一帘之隔熟客挑衣' },
  { id: 'stream_desk', name: '星光直播间桌下死角', tag: '线上数千观众盯着' },
  { id: 'jazz_oneway', name: '夜色爵士清吧单向玻璃房', tag: '玻璃外酒客喧哗' },
  { id: 'shared_apt', name: '桥北合租两居室薄墙卧室', tag: '室友/亲友一墙之隔' },
  { id: 'private_hotspring', name: '金水湾云顶私汤密室', tag: '水汽缭绕专属秘宴' },
  { id: 'mod_car_backseat', name: '改装豪车贴膜后座', tag: '夜市路口车水马龙' },
]);

export const DLC1_GIRL_PROFILES = Object.freeze([
  { id: 'lin_yaqi', name: '林雅琪', group: 'conquer', venue: 'billiard_vip', maskLabel: '皇冠台球厅护短助教/山寨洛丽塔', secret: '大腿外侧烫烂的「永远爱你豪哥」旧纹身与连带旧债', ntlTarget: null, initial: { mask: 62, corrupt: 18, leverage: -15, tabooRisk: 20 } },
  { id: 'zhou_yurou', name: '周雨柔', group: 'conquer', venue: 'longteng_room', maskLabel: '龙腾足疗9号柔弱技师', secret: '举身份证指着锁骨「小骚货」刺青的裸贷原片正被兴隆网威胁', ntlTarget: null, initial: { mask: 70, corrupt: 22, leverage: -25, tabooRisk: 25 } },
  { id: 'song_siyuan', name: '宋思媛', group: 'conquer', venue: 'jazz_oneway', maskLabel: '夜色爵士清吧清冷驻唱妖姬', secret: '父逝欠债强撑高冷，正遭盛华资本拿合同威逼', ntlTarget: null, initial: { mask: 90, corrupt: 15, leverage: -10, tabooRisk: 20 } },
  { id: 'zhao_xiaoxian', name: '赵小弦', group: 'conquer', venue: 'photo_darkroom', maskLabel: '青禾照相馆京腔嘴贫私房模特', secret: '锁骨红玫瑰与真空私房未修原片被暗网盯上', ntlTarget: null, initial: { mask: 72, corrupt: 24, leverage: -10, tabooRisk: 25 } },
  { id: 'shen_xiulian', name: '沈秀莲', group: 'ntl_taboo', venue: 'shared_apt', maskLabel: '帮厨美妇/韩予棠严厉亲妈(E杯)', secret: '守寡十几年久旷熟透(名器·鸣潮)，端长辈架子却渴望被彻底攻破', ntlTarget: '严母假面与母女伦理', initial: { mask: 88, corrupt: 16, leverage: 10, tabooRisk: 45 } },
  { id: 'lu_man', name: '陆曼', group: 'ntl_taboo', venue: 'piano_backroom', maskLabel: '雅韵琴行金丝眼镜古筝才女', secret: '有北美异地男友却重度性瘾，琴行遭资本并购施压', ntlTarget: '北美异地男友', initial: { mask: 92, corrupt: 32, leverage: 5, tabooRisk: 55 } },
  { id: 'han_yutang', name: '韩予棠', group: 'ntl_taboo', venue: 'shared_apt', maskLabel: '赖在金河的河南小妹/沈秀莲亲女', secret: '一给爆金币秒切软糯普通话跨坐夹腰，瞒着亲妈依赖 user', ntlTarget: '当着亲妈装乖的母女背德', initial: { mask: 65, corrupt: 20, leverage: 20, tabooRisk: 35 } },
  { id: 'su_zixuan', name: '苏梓萱', group: 'pure_fall', venue: 'hair_afterhours', maskLabel: '时尚造型洗头学徒/绝对真处女', secret: '赌徒爹欠兴隆网高利贷逼休学，大专有纯情初恋男友林浩', ntlTarget: '大专纯情初恋男友林浩', initial: { mask: 96, corrupt: 4, leverage: -20, tabooRisk: 40 } },
  { id: 'deng_atao', name: '邓阿桃', group: 'pure_fall', venue: 'shared_apt', maskLabel: '金街奶茶店川渝甜辣妹/银色舌钉', secret: '嘴上开车装老手实则纯正处女，与许楠桥北合租', ntlTarget: null, initial: { mask: 68, corrupt: 12, leverage: 5, tabooRisk: 30 } },
  { id: 'ren_xiaoman', name: '任小满', group: 'pure_fall', venue: 'mod_car_backseat', maskLabel: '东北机车辣妹/粉灯九号电驴', secret: '街头最横实则半生手，进包厢秒软带哭腔', ntlTarget: null, initial: { mask: 74, corrupt: 14, leverage: 10, tabooRisk: 30 } },
  { id: 'tang_shihan', name: '唐诗涵', group: 'hub_shura', venue: 'stream_desk', maskLabel: '奶茶店/快手三万粉粉发大C甜妹', secret: '极致大叔控求颜射，正被盛华资本星光直播霸王条款盯上', ntlTarget: null, initial: { mask: 76, corrupt: 26, leverage: 15, tabooRisk: 40 } },
  { id: 'xu_nan', name: '许楠', group: 'hub_shura', venue: 'billiard_vip', maskLabel: '皇冠台球厅晚班D杯黑丝御姐', secret: '空窗半年易热易孕期，合租邓阿桃、搭班林雅琪', ntlTarget: null, initial: { mask: 82, corrupt: 18, leverage: 10, tabooRisk: 30 } },
  { id: 'chen_mengyao', name: '陈梦瑶', group: 'hub_shura', venue: 'clothes_fitting', maskLabel: '金街潮牌店英气傲娇御姐/对门街坊', secret: '下床骂老登上床长腿紧盘，与陆曼、赵小弦同在金街照面', ntlTarget: null, initial: { mask: 80, corrupt: 16, leverage: 12, tabooRisk: 35 } },
  // 阵营 5（DLC 1 专属新增）：省城女总裁 × 死对头女操盘手
  { id: 'qin_ruowei', name: '秦若微', group: 'dlc_boss', venue: 'private_hotspring', maskLabel: '盛华资本省城女总裁/金水湾云顶大姐大(ParmyAU)', secret: '高定套裙下藏水钻透视黑纱与吊带黑丝，被 user 反杀后沦为极品肉弹母狗', ntlTarget: '省城豪门联姻未婚夫', initial: { mask: 98, corrupt: 15, leverage: -5, tabooRisk: 40 } },
  { id: 'gu_qinglan', name: '顾清岚', group: 'dlc_boss', venue: 'jazz_oneway', maskLabel: '兴隆暗网冷艳女操盘手/秦若微死对头(rongxiiin)', secret: '与秦若微明争暗斗互抓把柄，落入 user 掌心后被迫与死对头同榻共侍', ntlTarget: null, initial: { mask: 95, corrupt: 18, leverage: -12, tabooRisk: 38 } },
]);

export const DLC_CAMPAIGNS = Object.freeze({
  [DLC1_CAMPAIGN_ID]: {
    id: DLC1_CAMPAIGN_ID,
    title: '暗涌金河 · 欲海假面',
    subtitle: '涌现式大型成人反差 RPG 资料片（无穷变化 · 零死选项）',
    rules: {
      zeroNtr: true,
      allowNtl: true,
      userExclusive: true,
      noBackfireEnding: true,
      strictZeroInjectionWhenInactive: true,
    },
  },
});

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, Math.round(Number(val) || 0)));
}

export function getCorruptionStage(corrupt) {
  const c = clamp(corrupt, 0, 100);
  return CORRUPTION_STAGES.find((s) => c >= s.min && c <= s.max) || CORRUPTION_STAGES[0];
}

export function createDefaultGirlStates() {
  const map = {};
  for (const g of DLC1_GIRL_PROFILES) {
    map[g.id] = {
      id: g.id,
      name: g.name,
      mask: g.initial.mask,
      corrupt: g.initial.corrupt,
      leverage: g.initial.leverage,
      tabooRisk: g.initial.tabooRisk,
      lastVenueId: g.venue,
      customTags: [], // 玩家自由玩法动态打上的任意标签/把柄/关系
      knownBy: [],    // 哪些其他角色撞破了她与 user 的关系（动态修罗场图谱）
    };
  }
  return map;
}

export function createDefaultDlcCampaignState() {
  return {
    version: 2,
    activeCampaignId: null, // 严格默认关闭：未启用时 0 字符、0 Token 注入
    campaigns: {
      [DLC1_CAMPAIGN_ID]: {
        turn: 0,
        seed: 1,
        factions: {
          xinglong: { name: '兴隆网(九爷)', alert: 20, integrity: 100 },
          shenghua: { name: '盛华资本', alert: 15, integrity: 100 },
          rumorHeat: 10,
        },
        focusGirlId: 'zhou_yurou',
        coStarGirlId: null, // 任意第二位在场/撞破角色，支持 13×12 任意组合修罗场
        currentDrama: null, // 当前涌现出的复杂动态局势
        worldLedger: [],    // 活体因果账本：记录玩家任意自由操作产生的新伏笔/事实
        girls: createDefaultGirlStates(),
      },
    },
  };
}

/**
 * 涌现式复杂剧情推进器：
 * 不存在固定 A/B 选项，每次调用结合当前势力时钟、活体因果账本与 13 姝状态，
 * 动态涌现出新的多方悬疑局势 + 成人反差母题组合。
 */
export function rollEmergentDrama(campState, options = {}) {
  const seed = (campState.seed || 1) + (campState.turn || 0) * 7 + (options.salt || 0);
  const pick = (arr, offset = 0) => arr[Math.abs(seed + offset) % arr.length];

  const candidates = DLC1_GIRL_PROFILES.filter(p => !options.excludedIds?.includes(p.id));
  if (!candidates.length) return null;
  const primaryProfile = candidates.find((g) => g.id === (options.girlId || campState.focusGirlId))
    || pick(candidates, 1);
  const others = candidates.filter((g) => g.id !== primaryProfile.id);
  const coStarProfile = options.coStarGirlId
    ? candidates.find((g) => g.id === options.coStarGirlId)
    : pick(others, 3);

  const factionMove = options.factionMoveId
    ? FACTION_MOVES.find((f) => f.id === options.factionMoveId) || pick(FACTION_MOVES, 2)
    : pick(FACTION_MOVES, 2);

  const motif = options.motifId
    ? ADULT_CONTRAST_MOTIFS.find((m) => m.id === options.motifId) || pick(ADULT_CONTRAST_MOTIFS, 5)
    : pick(ADULT_CONTRAST_MOTIFS, 5);

  const venue = options.venueId
    ? DLC1_HIGH_CONTRAST_VENUES.find((v) => v.id === options.venueId) || pick(DLC1_HIGH_CONTRAST_VENUES, 4)
    : DLC1_HIGH_CONTRAST_VENUES.find((v) => v.id === primaryProfile.venue) || pick(DLC1_HIGH_CONTRAST_VENUES, 4);

  campState.turn = (campState.turn || 0) + 1;
  campState.seed = seed + 13;
  campState.focusGirlId = primaryProfile.id;
  campState.coStarGirlId = coStarProfile ? coStarProfile.id : null;

  // 势力时钟自主演化
  campState.factions.xinglong.alert = clamp(campState.factions.xinglong.alert + 6, 0, 100);
  campState.factions.shenghua.alert = clamp(campState.factions.shenghua.alert + 5, 0, 100);
  campState.factions.rumorHeat = clamp(campState.factions.rumorHeat + 4, 0, 100);

  const drama = {
    turn: campState.turn,
    primaryGirlId: primaryProfile.id,
    primaryGirlName: primaryProfile.name,
    coStarGirlId: coStarProfile ? coStarProfile.id : null,
    coStarGirlName: coStarProfile ? coStarProfile.name : null,
    faction: factionMove.faction,
    factionMove: factionMove.move,
    venueName: venue.name,
    venueTag: venue.tag,
    motifName: motif.name,
    motifDesc: motif.desc,
  };

  campState.currentDrama = drama;
  return drama;
}

/**
 * 自由因果写入器：把玩家在对话中的任意即兴手段/新秘密/新把柄/新修罗场撞破写进活体账本，
 * 不限制选项，直接影响后续所有回合的涌现剧情与导演切片。
 */
export function recordFreeformOutcome(campState, {
  girlId,
  coStarGirlId = null,
  note = '',
  dCorrupt = 0,
  dLeverage = 0,
  dRisk = 0,
  dXinglongIntegrity = 0,
  dShenghuaIntegrity = 0,
  addTag = '',
  markWitnessed = false,
} = {}) {
  const targetId = girlId || campState.focusGirlId;
  const girl = campState.girls?.[targetId];
  if (!girl) return { ok: false, error: `未知角色: ${targetId}` };

  girl.corrupt = clamp(girl.corrupt + dCorrupt, 0, 100);
  girl.leverage = clamp(girl.leverage + dLeverage, -100, 100);
  girl.tabooRisk = clamp(girl.tabooRisk + dRisk, 0, 100);
  if (addTag && !girl.customTags.includes(addTag)) {
    girl.customTags = [...girl.customTags.slice(-5), addTag];
  }
  if (markWitnessed && coStarGirlId && coStarGirlId !== targetId && !girl.knownBy.includes(coStarGirlId)) {
    girl.knownBy.push(coStarGirlId);
  }

  campState.factions.xinglong.integrity = clamp(campState.factions.xinglong.integrity + dXinglongIntegrity, 0, 100);
  campState.factions.shenghua.integrity = clamp(campState.factions.shenghua.integrity + dShenghuaIntegrity, 0, 100);

  if (note) {
    campState.worldLedger = [...(campState.worldLedger || []).slice(-14), {
      turn: campState.turn,
      girlId: targetId,
      coStarGirlId,
      note: String(note).slice(0, 80),
    }];
  }

  return {
    ok: true,
    girl: { ...girl, stage: getCorruptionStage(girl.corrupt) },
    factions: { ...campState.factions },
    ledgerCount: campState.worldLedger.length,
  };
}

/**
 * 涌现式导演切片生成器
 * 核心隔离门禁：未启用本 DLC 时严格返回 ""（0 字符、0 Token）。
 */
export function composeAdultDirectorSlice(rootState, context = {}) {
  if (!rootState || rootState.activeCampaignId !== DLC1_CAMPAIGN_ID) {
    return '';
  }

  const camp = rootState.campaigns?.[DLC1_CAMPAIGN_ID];
  if (!camp) return '';

  const drama = camp.currentDrama || rollEmergentDrama(camp, context);
  if (!drama) return '';
  const girlId = context.girlId || drama.primaryGirlId || camp.focusGirlId;
  const girl = camp.girls?.[girlId];
  const profile = DLC1_GIRL_PROFILES.find((g) => g.id === girlId);
  if (!girl || !profile) return '';

  const stage = getCorruptionStage(girl.corrupt);
  const lastLedger = camp.worldLedger?.length ? camp.worldLedger[camp.worldLedger.length - 1].note : '';
  const coClause = drama.coStarGirlName ? `|关联撞破/交集:${drama.coStarGirlName}` : '';
  const ledgerClause = lastLedger ? `|前情因果:${lastLedger}` : '';
  const ntlClause = profile.ntlTarget ? `|NTL:${profile.ntlTarget}` : '';

  const slice = [
    `[DLC·欲海假面|自由涌现RPG|零NTR·仅user占有·无反噬]`,
    `局势:${drama.faction}${drama.factionMove}。`,
    `焦点:${girl.name}(${profile.maskLabel})表壳${girl.mask}/淫堕${girl.corrupt}(${stage.label})${ntlClause}${coClause}。`,
    `现场:${drama.venueName}(${drama.venueTag})|反差母题:${drama.motifName}(${drama.motifDesc})${ledgerClause}。`,
    `导演:不设死选项，顺应user任意自由手段演化复杂暗战、修罗场与狠操反差。`,
  ].join('');

  return slice.slice(0, 260);
}
