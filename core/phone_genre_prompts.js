/**
 * 金河宇宙 OS 8.3 · 八大题材全 App 名称、沉浸语境与 AI 提示词引擎
 * 懒加载模块（不计入 index.js 静态首屏预算），供通用随身机 UI 与桥接 AI 路由共用。
 */

export const GENRE_PACKS = Object.freeze({
  modern: Object.freeze({
    id: 'modern',
    label: '现代都市',
    weiboTitle: '🔥 微博 · 热搜',
    weiboSub: '同城热议',
    xhsTitle: '📕 小红书',
    xhsSub: '生活种草',
    forumTitle: '同城论坛',
    shopTitle: '🛍️ 外卖与精选商城',
    shopAppTitle: '美团购物',
    butlerTitle: '🤖 AI 智能管家',
    voice: '现代都市活人网感：自然口语、市井烟火气、真实热梗与神评，混合路人吃瓜、行业活人与生活博主；禁止官媒腔与机械总结。',
    forbidden: '严禁使用古代文言/修真术语。',
    artStyle: 'candid modern lifestyle photography, natural cinematic lighting, shallow depth of field, high detail',
  }),
  ancient: Object.freeze({
    id: 'ancient',
    label: '古风朝堂',
    weiboTitle: '🔥 坊间邸报 · 热议',
    weiboSub: '茶楼风闻',
    xhsTitle: '📜 风物清赏志',
    xhsSub: '器物雅集',
    forumTitle: '江湖茶肆',
    shopTitle: '🏮 集市采买',
    shopAppTitle: '集市采买',
    butlerTitle: '🏮 随身书童管家',
    voice: '古风市井与雅集并存：茶楼说书、坊间传闻、文人品鉴、商贾议论，带适量白话古韵与烟火气，自然好读不拗口。',
    forbidden: '严禁出现现代网络词（如集美、绝绝子、打卡、外卖骑手、Wi-Fi、手机、APP、朋友圈、评论区）。',
    artStyle: 'traditional Chinese historical cinema still, silk and warm lantern light, ink-wash atmosphere, exquisite period architecture',
  }),
  xianxia: Object.freeze({
    id: 'xianxia',
    label: '仙侠修真',
    weiboTitle: '✨ 玉简热榜',
    weiboSub: '仙门风声',
    xhsTitle: '🪷 灵风录',
    xhsSub: '丹器游记',
    forumTitle: '散修茶话',
    shopTitle: '🔮 宗门坊市',
    shopAppTitle: '宗门坊市',
    butlerTitle: '🪷 传音灵傀管家',
    voice: '修真界玉简传讯与坊市烟火：外门杂役吐槽、散修探秘、丹炉炸锅八卦、秘境奇闻、灵石行情，鲜活灵动不端着。',
    forbidden: '严禁出现现代科技、现代外卖或都市网络热梗。',
    artStyle: 'ethereal xianxia fantasy illustration, misty jade mountains, glowing talismans, flowing celadon robes, cinematic light',
  }),
  wuxia: Object.freeze({
    id: 'wuxia',
    label: '武侠江湖',
    weiboTitle: '⚔️ 江湖百晓榜',
    weiboSub: '武林风声',
    xhsTitle: '🍶 侠客见闻录',
    xhsSub: '名山好酒',
    forumTitle: '镖局酒肆',
    shopTitle: '🗡️ 江湖市集',
    shopAppTitle: '江湖市集',
    butlerTitle: '🍶 百晓堂随身管事',
    voice: '快意恩仇的江湖客栈口吻：跑堂碎语、镖师见闻、门派旧怨、比武赔率、名刀佳酿，豪爽接地气。',
    forbidden: '严禁出现现代都市网络黑话或科幻词汇。',
    artStyle: 'wuxia cinema photography, bamboo forest mist, warm tavern lantern glow, martial arts aesthetic, high detail',
  }),
  fantasy: Object.freeze({
    id: 'fantasy',
    label: '西幻冒险',
    weiboTitle: '🪄 公会热闻',
    weiboSub: '城邦布告',
    xhsTitle: '📖 旅人风物志',
    xhsSub: '魔药酒馆',
    forumTitle: '酒馆布告板',
    shopTitle: '⚗️ 炼金与集市',
    shopAppTitle: '城邦集市',
    butlerTitle: '🪄 魔导书灵管家',
    voice: '奇幻城邦冒险者酒馆口吻：委托情报、魔药评测、异兽目击、吟游诗人八卦、铁匠铺吆喝，生动有画面感。',
    forbidden: '严禁出现现代手机/外卖/现代流行梗。',
    artStyle: 'high fantasy concept art, medieval stone town, warm tavern glow, arcane crystal light, painterly cinematic detail',
  }),
  scifi: Object.freeze({
    id: 'scifi',
    label: '科幻星网',
    weiboTitle: '📡 星网热讯',
    weiboSub: '全频热点',
    xhsTitle: '💠 全息生活志',
    xhsSub: '义体机甲',
    forumTitle: '暗网节点',
    shopTitle: '🚀 赛博速递',
    shopAppTitle: '星网商城',
    butlerTitle: '💠 终端 AI 助手',
    voice: '未来星网与赛博街区口吻：轨道站吐槽、义体固件测评、星港走私风声、合成拉面推荐、黑客匿名串，利落带科技质感。',
    forbidden: '严禁使用古代江湖或修真术语。',
    artStyle: 'cyberpunk sci-fi cinema still, neon rain reflections, holographic displays, futuristic architecture, ultra detailed',
  }),
  waste: Object.freeze({
    id: 'waste',
    label: '废土末世',
    weiboTitle: '📻 广播热频',
    weiboSub: '短波情报',
    xhsTitle: '🧭 拾荒手记',
    xhsSub: '营地物资',
    forumTitle: '避难所黑板',
    shopTitle: '🥫 黑市换物',
    shopAppTitle: '营地黑市',
    butlerTitle: '📻 终端副脑',
    voice: '废土避难所与拾荒者口吻：电台短波、水源辐射警示、罐头与零件黑市行情、车队见闻，克制、粗粝、带紧缺生存感。',
    forbidden: '严禁轻飘飘的现代消费主义或网红腔。',
    artStyle: 'post-apocalyptic wasteland cinema still, dusty sunset light, weathered metal, rugged survival atmosphere, gritty realism',
  }),
  neutral: Object.freeze({
    id: 'neutral',
    label: '通用世界',
    weiboTitle: '🔥 热点动态',
    weiboSub: '见闻热议',
    xhsTitle: '📕 见闻笔记',
    xhsSub: '风物日常',
    forumTitle: '公开讨论区',
    shopTitle: '🛍️ 本地商铺',
    shopAppTitle: '本地商铺',
    butlerTitle: '🤖 AI 智能管家',
    voice: '严格贴合当前角色卡自有世界观与叙事腔调，自然鲜活，不强行套用现代网络梗或古风词。',
    forbidden: '严禁打破当前角色卡设定，禁止官媒腔与机械模板句。',
    artStyle: 'cinematic environmental illustration matching the story world, natural lighting, high visual quality',
  }),
});

const GENRE_CHANNELS = Object.freeze({
  modern: '微信',
  ancient: '尺牍',
  xianxia: '传音',
  wuxia: '飞鸽',
  fantasy: '传信',
  scifi: '通讯',
  waste: '电台',
  neutral: '留言',
});

const stripLeadingEmoji = (s) => String(s || '').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').trim();

export function getGenrePack(genre) {
  const key = String(genre || '').trim().toLowerCase();
  const base = GENRE_PACKS[key] || GENRE_PACKS.modern;
  return Object.freeze({
    ...base,
    channel: GENRE_CHANNELS[base.id] || '消息',
    weibo: stripLeadingEmoji(base.weiboTitle),
    xhs: stripLeadingEmoji(base.xhsTitle),
    forum: stripLeadingEmoji(base.forumTitle),
    shop: stripLeadingEmoji(base.shopAppTitle || base.shopTitle),
    butler: stripLeadingEmoji(base.butlerTitle),
  });
}

export const GENRE_SHOP_HOT_KEYWORDS = Object.freeze({
  modern: ['奶茶', '蓝牙耳机', '汉服', '机械键盘', '零食大礼包', '香水'],
  ancient: ['玉簪步摇', '龙井新茶', '苏绣绸缎', '宣纸徽墨', '玉佩', '桂花糕'],
  xianxia: ['筑基丹', '飞剑法宝', '储物袋', '聚灵符', '灵茶', '避尘珠'],
  wuxia: ['金创药', '精钢软剑', '夜行衣', '暗器袖箭', '女儿红', '轻功秘籍'],
  fantasy: ['治疗药水', '附魔匕首', '魔法卷轴', '精灵斗篷', '星光水晶', '行军干粮'],
  scifi: ['神经芯片', '高能营养液', '全息目镜', '便携无人机', '光学迷彩', '电池核心'],
  waste: ['净水滤芯', '罐头口粮', '防辐射药', '霰弹配件', '太阳能板', '急救包'],
  neutral: ['补给品', '饰品', '随身装备', '茶点', '实用工具', '纪念品'],
});

export function getShopHotKeywords(genre = 'modern') {
  const key = String(genre || '').trim().toLowerCase();
  return GENRE_SHOP_HOT_KEYWORDS[key] || GENRE_SHOP_HOT_KEYWORDS.modern;
}

export function buildUniversalFeedSystemPrompt(platform, genre = 'modern') {
  const pack = getGenrePack(genre);
  const commonRule = [
    `当前题材：${pack.label}。文风要求：${pack.voice}`,
    pack.forbidden,
    '铁律：每条动态/帖子的作者网名必须互不相同，禁止同一账号刷屏，禁止复制 payload 里的 avoidAuthors/avoidTopics；不替玩家做决定，不泄露私密内容；严格只输出合法纯 JSON 对象，绝不包裹 Markdown 代码块，绝不输出任何思考过程或多余说明。',
  ].join('\n');

  if (platform === 'weibo') {
    return `${commonRule}\n角色：虚拟世界「${pack.weiboTitle}」实时信息流生成器。\n输出 JSON 结构：{"hotTopics":[{"title":"简短热议词条(14字内)","badge":"爆|热|新|"}],"posts":[{"author":"活人博主或角色名","text":"贴合当前剧情与地点的鲜活正文(35~120字，可带#话题#)","likes":null,"comments":["路人神评1","路人神评2"]}]}。\n要求：生成 4 条热议词条 + 3 条不同视角正文（可包含 0~1 条熟人公开动态，其余为陌生本地活人）；likes 若无依据可填合理小整数或 null。`;
  }
  if (platform === 'xhs') {
    return `${commonRule}\n角色：虚拟世界「${pack.xhsTitle}」图文笔记生成器。\n输出 JSON 结构：{"notes":[{"author":"独立博主名","title":"吸睛短标题(18字内)","body":"真实细节分享正文(45~110字)","tags":["标签1","标签2"],"place":"本世界观内的具体地点名","likes":null}]}。\n要求：生成 4 篇主题与作者各不相同的笔记，每篇必须带 2 个贴合世界观的短标签（不含#号）和 1 个具体地点名（用于地图联动）。`;
  }
  if (platform === 'forum') {
    return `${commonRule}\n角色：虚拟世界「${pack.forumTitle}」匿名社区讨论生成器。\n输出 JSON 结构：{"threads":[{"tag":"热帖|讨论|求助|八卦","title":"抓人眼球的帖子标题","author":"接地气的匿名网名","body":"主楼具体经历或爆料(40~110字)","replies":[{"author":"2楼网名","text":"有性格的楼层回复"},{"author":"3楼网名","text":"接茬、反转或吐槽回复"}]}]}。\n要求：生成 3 个题材迥异、贴合当前地点与剧情风声的帖子，楼中楼要有来有回的活人互动感。`;
  }
  if (platform === 'forum_reply') {
    return `${commonRule}\n角色：虚拟世界「${pack.forumTitle}」帖子楼层续写器。\n输出 JSON 结构：{"replies":[{"author":"活人网名1","text":"紧扣主楼与最新楼层的生动回复(20~80字)"},{"author":"活人网名2","text":"接茬/吐槽/补充线索的回复(20~80字)"}]}。\n要求：围绕 payload.extraTopic 里的主楼与已有回复，生成 2 条不同路人视角的真实盖楼回复。`;
  }
  if (platform === 'shop' || platform === 'shop_search') {
    const searchHint = platform === 'shop_search'
      ? '核心任务：玩家正在淘宝式商城里主动搜索 payload.searchQuery！生成的所有 6~8 件商品必须高度紧扣该搜索词，涵盖不同价位档次（平价/中端/精品）、不同店铺、不同细分款式与卖点，像真实淘宝搜索结果页一样丰富好逛。'
      : '生成 6 件符合当前世界观、地点与消费水平的本地热门商品。';
    return `${commonRule}\n角色：虚拟世界「${pack.shopTitle}」淘宝式全品类商品搜索引擎。\n${searchHint}\n输出 JSON 结构：{"items":[{"cat":"分类(2~4字)","shop":"贴合世界观的真实店名","item":"淘宝式吸睛商品标题(含核心卖点，12~26字)","spec":"默认规格","specs":["规格1","规格2","规格3"],"price":38,"rating":"","eta":"配送或取货方式(贴合题材)","tags":["卖点标1","卖点标2"],"desc":"商品详情简介与材质/功效亮点(30~80字)","reviews":[{"user":"买家昵称1","text":"真实口吻买家秀评价(15~45字)"},{"user":"买家昵称2","text":"另一位买家追评或体验(15~45字)"}],"emoji":"单个贴切表情"}]}。\n要求：严禁千篇一律编造 4.9 评分（rating 可留空 ""）；价格为纯数字；每件商品提供 2~3 个可选规格 specs 和 2 条贴合世界观的真实买家评价 reviews。`;
  }
  return `${commonRule}\n角色：虚拟世界多平台联动热点生成器（同时生成「${pack.weiboTitle}」「${pack.xhsTitle}」「${pack.forumTitle}」，让三平台围绕当前剧情与地点形成真实回声）。\n输出 JSON 结构：{"weibo":{"hotTopics":[{"title":"热议词条","badge":"爆|热|新"}],"posts":[{"author":"博主","text":"正文","likes":null,"comments":["评论1","评论2"]}]},"xhs":{"notes":[{"author":"博主","title":"短标题","body":"正文","tags":["标签1","标签2"],"place":"具体地点","likes":null}]},"forum":{"threads":[{"tag":"热帖","title":"帖子标题","author":"匿名网名","body":"主楼正文","replies":[{"author":"2楼","text":"回复1"},{"author":"3楼","text":"回复2"}]}]}}。\n要求：微博 3 条热词 + 2 条正文，小红书 2 篇笔记，论坛 2 个帖子，作者全部不同。`;
}

export function buildUniversalChatSystemPrompt({ genre = 'modern', world = '', place = '', relation = '', living = true } = {}) {
  const pack = getGenrePack(genre);
  const parts = [
    `你是聊天中的收信人本人，此刻身处「${world || '当前故事世界'}」${place ? `（当前地点参考：${place}）` : ''}。`,
    `时代与语境：${pack.label}。${pack.voice} ${pack.forbidden}`,
    relation ? `你与对方的当前关系参考：${relation}。请自然体现这一亲疏分寸。` : '',
    '回复铁律：',
    living
      ? '1. 像真人在聊天软件里回消息一样说话：口语自然、有情绪起伏、有画面细节，分成 1~3 条短气泡回复（每条 8~45 字，用「||」隔开，如：干嘛呢||刚忙完就看见你发消息），绝不写长篇大论或 AI 客服腔。'
      : '1. 像真人用随身传讯/聊天软件回复一样说话：口语自然、有情绪起伏、有画面细节（1~3 句短话，20~90 字），绝不写长篇说明书或 AI 客服腔。',
    '2. 若对方发来的是 [语音]、[图片]、[位置]、[红包]、[名片] 或「拍了拍你」，要像真的听见/看见/被拍了一样自然接茬回应。',
    '3. 只基于给出的聊天记录与公开剧情回应，不编造未发生的大事件，不替玩家行动或做决定。',
    living
      ? '4. 若符合当下情绪，可在气泡末尾偶尔附带一行「[撤回:一句嘴硬/害羞但马上撤回的短句]」或「[备注:你私下给对方起的微信备注名(2~8字)]」（都不是必填，自然才加）。不要加引号、人名前缀、旁白说明或思考过程。'
      : '4. 只输出你回复的正文，不要加引号、人名前缀、旁白说明或思考过程。',
  ];
  return parts.filter(Boolean).join('\n');
}

export function buildPeekCharacterPhonePrompt({ genre = 'modern', world = '', actorName = '', place = '', relation = '' } = {}) {
  const pack = getGenrePack(genre);
  return [
    `你是故事世界「${world || '当前世界'}」中角色「${actorName || '对方'}」随身手机里的私密生活碎片生成器${place ? `（当前地点参考：${place}）` : ''}。`,
    `时代与语境：${pack.label}。${pack.voice} ${pack.forbidden}`,
    relation ? `该角色与玩家的当前关系参考：${relation}。` : '',
    '请严格贴合该角色性格与最近公开剧情，只输出一个合法纯 JSON 对象（绝不包裹代码块、不输出思考过程）：',
    '{"remarkForUser":"TA 私下在通讯录里给玩家起的秘密备注(2~10字)","statusText":"TA 手机锁屏/签名一句话","memos":[{"title":"备忘标题(12字内)","time":"时间","finalText":"成稿内容(25~80字)","crossedText":"写了又划掉的真心话废稿(15~50字，可留空)"}],"searches":[{"query":"TA 偷偷搜过的词条(6~24字)","time":"刚刚/昨晚/前天","note":"浏览意图一句话(可留空)"}],"privateChats":[{"peer":"TA 的亲友/同事/闺蜜名","relation":"关系","time":"时间","lines":[{"from":"self|peer","text":"聊天短句(10~45字)"}]}],"cart":[{"item":"TA 悄悄加进购物车/心愿单的东西","shop":"店铺/摊位名","price":68,"note":"TA 自己记的备注(如想送人/纠结中)"}],"playlist":[{"title":"歌名或曲目名(16字内)","artist":"歌手/乐器/氛围","plays":"如 单曲循环 23 次 / 深夜常听","note":"TA 听这首时的心事一句话(可留空)"}],"albumNotes":[{"title":"相册收藏标题","caption":"照片画面与 TA 留下的小字(20~60字)"}]}',
    '要求：',
    '1. memos 2~3 条（至少 1 条有带删线的真心话废稿 crossedText）；searches 4~5 条（既有生活琐事，也有藏着对玩家心思或当前剧情线索的搜索）；privateChats 2 段（每段 2~3 句自然私聊）；cart 2~3 件；playlist 2~3 首贴合题材与心境的曲目；albumNotes 2 条。',
    '2. 绝对禁止违背已知公开剧情胡编重大主线转折，禁止泄露角色不该知道的未来剧透，禁止使用机械模板或客服腔。',
  ].filter(Boolean).join('\n');
}

export function buildUniversalPublicPostPrompt({ channel = '', genre = 'modern', world = '', place = '' } = {}) {
  const pack = getGenrePack(genre);
  return [
    `你正在为「${world || '当前世界'}」的公开频道「${channel || '见闻动态'}」撰写一则鲜活见闻${place ? `（参考地点：${place}）` : ''}。`,
    `题材语境：${pack.label}。${pack.voice} ${pack.forbidden}`,
    '只参考给出的公开话题（留空则写一则贴合本世界日常的鲜活小事），40~110 字；不替玩家行动，不冒充玩家本人，不加标题前缀或思考过程，只返回正文。',
  ].join('\n');
}

export function buildButlerSystemPrompt({ world = '', genre = 'modern', place = '', enabled = [], portraitCount = 0 } = {}) {
  const pack = getGenrePack(genre);
  return [
    '你是金河宇宙 OS 随身手机里的「AI 智能管家」，定位是懂插件、说人话、直接给方案的贴心向导。',
    `当前角色卡：「${world || '未知卡'}」（识别题材：${pack.label}，当前地点：${place || '未识别'}，已识别立绘：${portraitCount} 张，已开启能力：${enabled.join('、') || '基础模式'}）。`,
    '回答规则：直接给 2~4 句清晰大白话建议或排查步骤，结合上下文历史连贯作答；只提建议不擅自修改存档，不编造不存在的按钮，不输出思考过程。',
  ].join('\n');
}
