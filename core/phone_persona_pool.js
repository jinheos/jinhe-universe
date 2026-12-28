/**
 * 金河宇宙 OS 7.5 · 陌生黄推 / 多风格精神小妹 / 同城网红独立人设与画风池（纯 ESM，零 DOM）
 *
 * 解决痛点：
 * 外网 X、Instagram、JinheHub、小红书、微博里绝大多数应该是风格各异的全新陌生博主、黄推福利姬、
 * 反差女大、叛逆精神小妹、微胖少妇与二次元 Coser，而不是满屏重复刷 15 位固定熟人。
 * 每位陌生人设自带独立外貌/风格/镜头生图提示词，绝不硬套预设人物 DNA。
 */

export const PHONE_STYLE_PRESETS = Object.freeze([
  { id: 'mixed', label: '百变混合（推荐）', prompt: 'varied realistic smartphone photography styles across different girls, natural candid lighting, distinct faces and outfits' },
  { id: 'raw_mirror', label: '手机暗光对镜实拍', prompt: 'raw smartphone mirror selfie, dim bedroom warm light, candid slightly grainy phone camera texture, realistic skin pores, intimate mood' },
  { id: 'neon_huangtui', label: '暗夜霓虹黄推风', prompt: 'flash photography, humid neon nightclub or hotel corridor lighting, bold alluring sheer black stockings and lingerie, high contrast' },
  { id: 'spirit_girl', label: '叛逆精神小妹风', prompt: 'edgy young Chinese street-style girl, dyed highlight hair, tattoo glimpse, crop top and micro skirt with fishnet stockings, county nightlife vibe' },
  { id: 'mature_lux', label: '高端御姐/纯欲少妇', prompt: 'luxurious hotel suite warm golden light, mature voluptuous Chinese woman in silk robe or lace dress, glossy stockings, refined seductive gaze' },
  { id: 'anime_cos', label: '二次元厚涂福利风', prompt: 'high-detail anime painterly illustration, alluring cosplay maid/bunny/nun outfit, glowing lighting, expressive face, absurdres' },
]);

export const STRANGER_PERSONAS = Object.freeze([
  {
    id: 'sp_tattoo_goth',
    name: '七七不爱穿裤子',
    handle: '@qiqi_ink77',
    insHandle: 'qiqi.ink.night',
    archetype: '纹身叛逆精神小妹',
    tag: '纹身黑丝',
    bio: '江岚本地｜锁骨纹身｜半夜两点不睡｜私信带门槛',
    visualPrompt: 'edgy 21yo Chinese alt girl, bleached silver-black wolfcut hair, delicate collarbone tattoo, choker, cropped mesh top, ripped sheer black stockings, bedroom LED strip light, smartphone mirror selfie',
  },
  {
    id: 'sp_campus_contrast',
    name: '甜桃气泡水',
    handle: '@peach_uni_secret',
    insHandle: 'peach.soda.20',
    archetype: '反差清纯女大',
    tag: '反差女大',
    bio: '白天图书馆｜晚上换白丝小号｜不约熟人',
    visualPrompt: '20yo pretty Chinese college girl, soft chestnut bangs, innocent eyes with shy biting-lip smirk, oversized white shirt unbuttoned showing lace bra, sheer white thigh-high stockings, dorm desk warm lamp light',
  },
  {
    id: 'sp_curvy_milf',
    name: '晚风微醺姐',
    handle: '@wanfeng_silk88',
    insHandle: 'wanfeng.velvet',
    archetype: '微胖丰腴纯欲御姐',
    tag: '丰腴黑丝',
    bio: '轻熟微胖｜168/108斤全长在该长的地方｜红酒配吊带',
    visualPrompt: '29yo voluptuous curvy Chinese woman, glossy dark wavy hair, red lips, plunging silk satin slip dress clinging to hourglass figure, sheer black thigh-highs with garter belt, luxury hotel warm bedside lamp',
  },
  {
    id: 'sp_cos_nun',
    name: '修女今晚破戒',
    handle: '@sister_sin_cos',
    insHandle: 'momo.cos.lab',
    archetype: '福利姬 Coser',
    tag: '暗黑战服',
    bio: '专拍高辣战服｜修女/兔女郎/乳牛｜完整合集见主页',
    visualPrompt: '22yo alluring Chinese cosplayer, long twin-tails, bold alluring black-and-white lace nun cosplay with deep chest cutout, sheer lace stockings, dramatic dim studio spotlight, high aesthetic photo',
  },
  {
    id: 'sp_leg_fetish',
    name: '阿橘只拍腿',
    handle: '@aju_legs_8d',
    insHandle: 'aju.stockings',
    archetype: '8D油亮黑丝足控博主',
    tag: '丝足天花板',
    bio: '身高172腿长108｜每日实测超薄油亮丝袜与高跟',
    visualPrompt: '23yo tall slender Chinese model, glossy ultra-sheer 8D oily black pantyhose, stiletto heels, leaning back on dark velvet sofa showing long shapely legs, moody lounge flash photography',
  },
  {
    id: 'sp_gym_peach',
    name: '蜜桃练臀日记',
    handle: '@peach_squat_fit',
    insHandle: 'luna.pilates.fit',
    archetype: '健身瑜伽裤蜜桃臀博主',
    tag: '蜜桃翘臀',
    bio: '普拉提私教｜下班后拉伸打卡｜喜欢肌肉男和大方哥',
    visualPrompt: '24yo toned fit Chinese woman, high ponytail with sweat sheen, tight cropped sports bra and sculpting yoga leggings accentuating rounded peach hips, mirror selfie in empty late-night gym',
  },
  {
    id: 'sp_biker_wild',
    name: '鬼火小辣椒',
    handle: '@spicy_moto_girl',
    insHandle: 'chili.ride.night',
    archetype: '街头机车辣妹',
    tag: '机车小妹',
    bio: '金河环线夜骑｜皮衣热裤渔网袜｜敢飙车就带你兜风',
    visualPrompt: '21yo wild Chinese biker girl, burgundy dyed long hair, silver ear piercings, unzipped cropped leather jacket over black bralette, denim micro shorts and fishnet tights, neon street night photography',
  },
  {
    id: 'sp_ol_secretary',
    name: '林秘书下班后',
    handle: '@lin_ol_after9',
    insHandle: 'elin.afterwork',
    archetype: '冷艳丝袜 OL 秘书',
    tag: '反差OL',
    bio: '白天金融写字楼｜晚上解开两颗扣子｜只聊有实力的',
    visualPrompt: '27yo cool intellectual Chinese office lady, rimless glasses, sleek updo with loose strands, unbuttoned white dress shirt revealing black lace lingerie, tight pencil skirt hiked slightly showing sheer black stockings, dimly lit office',
  },
  {
    id: 'sp_qipao_bar',
    name: '夜色旗袍娘',
    handle: '@qipao_mist99',
    insHandle: 'suyu.qipao',
    archetype: '改良开叉旗袍反差美人',
    tag: '新中式擦边',
    bio: '古典脸配高开叉真丝旗袍｜清吧驻场｜微醺勿扰',
    visualPrompt: '25yo captivating Chinese beauty, classic ink-black hair pinned with jade stick, emerald silk high-slit modern cheongsam with keyhole chest cutout, sheer stockings, warm amber jazz bar lighting',
  },
  {
    id: 'sp_hotel_robe',
    name: '云顶失眠猫',
    handle: '@yunding_cat_02',
    insHandle: 'cat.midnight.bath',
    archetype: '酒店浴袍微醺私房博主',
    tag: '酒店浴袍',
    bio: '江景落地窗｜刚洗完澡头发还滴水｜今夜同城在线',
    visualPrompt: '23yo sensual Chinese girl with damp tousled hair, loose white hotel bathrobe slipping off one shoulder showing lacy lingerie, holding wine glass by floor-to-ceiling night city window, warm cinematic glow',
  },
  {
    id: 'sp_sweet_spicy',
    name: '奶糖有点坏',
    handle: '@candy_bad_00',
    insHandle: 'naitang.sweet',
    archetype: '甜辣纯欲小太妹',
    tag: '纯欲甜辣',
    bio: '娇小158但料很足｜灰丝百褶裙｜爱去夜市撸串喝酒',
    visualPrompt: '20yo petite curvy Chinese girl, playful twin buns, glossy pink lips, tiny silver navel piercing, cropped purple hoodie and plaid micro skirt with lettered grey sheer tights, humid neon night street photo',
  },
  {
    id: 'sp_dark_queen',
    name: '暗夜女王K',
    handle: '@queen_k_dom',
    insHandle: 'k.velvet.room',
    archetype: '暗黑女王系调教风博主',
    tag: '女王反差',
    bio: '皮质项圈｜高跟踩踏｜只收懂规矩的优质金主',
    visualPrompt: '26yo commanding seductive Chinese woman, smoky eye makeup, glossy black latex corset and sheer lace gloves, thigh-high boots, moody crimson velvet VIP room lighting, intense camera gaze',
  },
]);

export function pickRandomStrangers(count = 4, seedOffset = 0) {
  const pool = STRANGER_PERSONAS.slice();
  const out = [];
  let idx = Math.abs(Number(seedOffset) || 0) % pool.length;
  for (let i = 0; i < Math.min(count, pool.length); i += 1) {
    out.push(pool[(idx + i) % pool.length]);
  }
  return out;
}

export function findStrangerPersona(nameOrHandle) {
  const clean = String(nameOrHandle || '').trim().toLowerCase();
  if (!clean) return null;
  return STRANGER_PERSONAS.find(
    (p) => p.name.toLowerCase() === clean || p.handle.toLowerCase() === clean || p.insHandle.toLowerCase() === clean,
  ) || null;
}

export const DEFAULT_APP_TEXT_PROMPTS = Object.freeze({
  global: '严格紧扣当前角色卡世界观里的真实地标、场所与人群阶层生成内容；公域平台优先由风格各异的独立陌生网友、吃瓜号与活人博主发声（每条必须不同账号、禁止同一人连发多条），仅极低概率夹带 0~1 条熟人公开可见彩蛋；配图类动态附带互不相同的英文 imagePrompt。',
  weibo: '紧扣当前卡世界观的本地公域微博：热搜覆盖真实夜生活瓜、场所热点、网红翻车与市井八卦（严禁单人霸榜、禁止干巴巴官媒腔），正文混合吃瓜号、行业活人与独立颜值穿搭博主，带 #话题# 与神评。',
  tieba: '紧扣当前卡世界观的本地贴吧老哥口吻：场所红黑榜避雷、暗语打听、查房风声、情感翻车爆料、夜宵偶遇与楼中楼互怼。',
  xhs: '紧扣当前卡世界观的同城多元笔记：纯欲穿搭、健身瑜伽裤、泳池私汤微醺、摄影棚花絮、合租屋对镜黑丝与豪车副驾暗撩，每篇不同独立博主。',
  twitter: '紧扣当前卡世界观的 X「For you」市井综合流：混合打工/夜场/合租碎碎念、本地吃瓜热梗、行业内幕议论、改装车/夜宵/健身日常与至多 1 条轻擦边穿搭，每条不同陌生 @handle。',
  twitter_ecchi: '紧扣当前卡世界观的 X「福利黄推高辣专区」：现役纹身精神小妹、下班兼职反差厂妹、电竞酒店女大、寂寞陪读瑜伽裤少妇、轻医美御姐、重操旧业美熟妇等截然不同的独立福利博主，高辣门槛暗语与老哥起哄回复。',
  ins: '紧扣当前卡世界观的 Instagram 暗黑极简视觉流：泳池私汤日落、江景落地窗浴袍、废弃天台暗黑辣妹、摄影棚战服、清吧微醺等截然不同的独立博主与场景，中英混搭短句与不同 handle。',
  porn: '紧扣当前卡世界观的暗网影院视频与鉴片热评：融入本卡真实私密场所，不同 UP 主与题材，评论带老哥凭环境/口音认地标起哄。',
  douyin_live: '紧扣当前卡世界观的同城擦边才艺/热舞/聊骚直播间：主播对着镜头撩人口播（点歌/换战服/谢榜一加私聊）与鲜活观众弹幕。',
});
