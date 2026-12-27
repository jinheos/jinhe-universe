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
  global: '默认 80% 为风格各异的全新陌生黄推/同城精神小妹/反差女大/御姐网红（禁止总写固定熟人），仅偶尔夹带 1 条与当前剧情或同城熟人擦边相关的彩蛋；语言极度贴近真实中国互联网网友与深夜社交生态，每条带生动画面描述（imagePrompt，英文或中英混合，便于直接生图）。',
  weibo: '真实中国微博吃瓜热搜 + 深夜黑丝/浴袍/夜场擦边颜值自拍流，带真实地气网名、手机小尾巴、#话题# 与网友神评。',
  tieba: '真实百度贴吧「金河县吧」老哥口吻：夜场实拍打听、红黑榜暗语、情感翻车八卦、IP属地江岚、带等级与楼中楼互怼。',
  xhs: '真实小红书同城纯欲穿搭、黑丝显瘦测评、酒店对镜微醺、豪车探店，带吸睛标题、#标签、姐妹求链接与大哥暗撩评论。',
  twitter: '真实外网 X (Twitter) 中文黄推福利姬与反差小号圈：纹身小妹、女大反差、8D黑丝、战服福利、门槛私信暗语，带真实 @handle 与老哥起哄回复。',
  ins: '真实 Instagram 暗黑极简高端氛围感擦边大片：中英混搭短句、酒店/酒吧/泳池/镜前私房，带英文感 handle 与评论。',
  porn: '真实黑橙成人影院视频标题与老哥热评区：高辣反差、同城偷拍风、战服专场、4K 时长与好评率，评论带老哥求片名/认场景。',
  douyin_live: '真实抖音同城擦边才艺/热舞/聊骚直播间：主播对着镜头撩人口播（点歌/换战服/谢榜一加私聊）与鲜活观众弹幕。',
});
