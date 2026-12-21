/**
 * 金河宇宙 OS · 「🕯 暗室私访」私密独处互动引擎（零外部表依赖，绝不污染主线）
 *
 * 特点：
 * - 四时代独立独处场景（烛影西厢 / 深夜独处 / 丝绒包厢 / 断电掩体）；
 * - 三档色气尺度（tease 微醺撩拨 / intimate 浓烈缠绵 / surrender 失控沉沦）；
 * - 支持多轮连续追问，对话气泡与感官呼吸旁白交替呈现；
 * - 未配文房副手时提供高质量时代多分支互动兜底，配了副手即结合最新正文真演戏。
 */

export const VISIT_SPICE_LEVELS = Object.freeze([
  { id: 'warm', label: '日常温情', hint: '轻松发糖、拌嘴日常、坦诚交心或脑洞番外的自然互动' },
  { id: 'tease', label: '微醺撩拨', hint: '眼神拉扯、呼吸贴近、口嫌体正直的暧昧试探' },
  { id: 'intimate', label: '浓烈缠绵', hint: '感官细腻、肌肤微烫、衣襟渐松的炽热独处' },
  { id: 'surrender', label: '失控沉沦', hint: '卸下所有体面与防备，纵情沉溺的深夜缠绵' },
]);

const CUSTOM_THEATER_ITEM = Object.freeze({
  id: 'custom',
  tag: '自定',
  title: '自定义小剧场',
  ambient: '按你写下的场景与脑洞即刻开演，游离主线之外、绝不改动正式存档。',
  prompts: [
    '「按刚才定好的局势来——你现在打算怎么接招？」',
    '「这回换个新鲜玩法，别端着平日里的架子了。」',
    '「四下无人，把你藏着的心思说出来听听。」',
  ],
});

const THEATER_CATALOG = Object.freeze({
  ancient: [
    {
      id: 'candle_room',
      tag: '私访',
      title: '烛影西厢 · 屏退左右',
      ambient: '雕花木门轻轻闩上，案上红烛微摇，茶雾与衣袂间的沉香在暖影里悄悄缠绕。',
      prompts: [
        '「左右都已屏退，卸下白日里的体面，说句真心话给我听。」',
        '「方才议事时你袖底指尖一直在抖，究竟是在怕我，还是在想我？」',
        '「夜里风凉，衣襟底下藏着什么心思，不妨凑近些细说。」',
      ],
    },
    {
      id: 'rain_pavilion',
      tag: '雨夜',
      title: '夜雨孤亭 · 共避雷阵',
      ambient: '瓢泼夏雨砸在金河石桥与瓦檐上，两人仓促躲进空亭，炭炉微暖，湿透的衣袖还滴着水。',
      prompts: [
        '「外头雷声这么大，一时半会儿回不去了——过来烤烤火。」',
        '「外衫都湿透贴在身上了，披上我这件，别硬撑着发抖。」',
        '「难得天地间只剩一场大雨和我们俩，趁这会儿，问你句正经的。」',
      ],
    },
    {
      id: 'hot_spring',
      tag: '温泉',
      title: '金水温泉 · 雾漫汤池',
      ambient: '金水湾别庄后院雾气氤氲，温热泉水漫过青石池沿，花瓣随水波轻轻贴近。',
      prompts: [
        '「池子里水汽重，看不真切，你怎么反倒往池边缩？」',
        '「白日里绷了一整天，靠过来，我替你按按肩颈。」',
        '「雾气都熏红你耳根了，是水太烫，还是心虚？」',
      ],
    },
    {
      id: 'tipsy_confess',
      tag: '醉言',
      title: '花前微醺 · 醉吐真言',
      ambient: '海棠树下石桌摆着两盏残酒，夜风拂过，她眼尾泛着薄红，平日里的防备松了大半。',
      prompts: [
        '「你平时最会藏心思，今夜喝了这三杯，总该说句实话了吧？」',
        '「别抢酒壶了——再喝下去，你明天醒来可别赖账。」',
        '「若是当年没在金河遇上我，你本来打算过什么样的日子？」',
      ],
    },
    {
      id: 'study_ledger',
      tag: '对峙',
      title: '深夜书房 · 核账试探',
      ambient: '更鼓敲过二更，书案上摊着密密麻麻的账册与契纸，烛火映着两人隔案相对的眼神。',
      prompts: [
        '「这本账里的暗扣，是你故意留给我查出来的吧？」',
        '「表面上在谈公事，桌底下你裙摆扫了我三回了，想干嘛？」',
        '「把账本合上吧，今晚我们不算银钱，算算人情。」',
      ],
    },
    {
      id: 'boat_night',
      tag: '画舫',
      title: '画舫泊岸 · 独饮听潮',
      ambient: '金水楼外的画舫解缆泊在芦苇荡旁，船窗半掩，隔岸灯火摇曳，桨声水声轻拍船舷。',
      prompts: [
        '「船已经摇离码头了，岸上那些流言蜚语，今夜谁也听不见。」',
        '「站在船头吹风做什么？进来喝口热酒，看岸上的灯火。」',
        '「如果明天一早我们就这么顺流而下不管县里烂摊子，你敢不敢？」',
      ],
    },
    {
      id: 'if_modern',
      tag: '番外',
      title: '番外 · 现代金河重逢 IF 线',
      ambient: '【平行时空番外】雨夜的现代金河街头，霓虹倒映在柏油路上，你在一家暖黄灯光的小咖啡馆里推门遇见了穿着风衣的她。',
      prompts: [
        '「好巧，这把伞借你——怎么总觉得，我们好像很久以前就认识？」',
        '「刚加完班吧？这杯热拿铁算我的，坐下来聊聊？」',
        '「你刚才盯着窗外发呆的样子，像极了书里写的旧时故人。」',
      ],
    },
    {
      id: 'shura_field',
      tag: '修罗场',
      title: '花厅狭路 · 修罗场对峙',
      ambient: '雕花花厅里一桌两盏茶，门刚合上，暗潮便在笑语盈盈间悄然交锋。',
      prompts: [
        '「二位今日怎么这么巧，一前一后都找上门来了？」',
        '「先别急着互相拆台，坐下喝口茶，话慢慢说。」',
        '「你们俩刚才那一眼可藏不住火气——说吧，到底在争什么？」',
      ],
    },
    CUSTOM_THEATER_ITEM,
  ],
  modern: [
    {
      id: 'night_lamp',
      tag: '独处',
      title: '深夜独处 · 熄灯私聊',
      ambient: '顶灯关了，只有床头暖黄小灯勾出她锁骨与发梢的轮廓，安静得能听见心跳。',
      prompts: [
        '「趁现在没人，说一句你白天死活不敢说的话。」',
        '「刚才凑过来那一下，你心跳是不是漏拍了？」',
        '「别躲，抬头看着我——你现在脑子里在想什么？」',
      ],
    },
    {
      id: 'rain_car',
      tag: '车内',
      title: '暴雨夜车 · 副驾避雨',
      ambient: '大雨把挡风玻璃浇得一片模糊，雨刷停了，车厢里放着低缓爵士乐，车窗蒙上一层薄雾。',
      prompts: [
        '「雨太大看不清路，先停路边等会儿——冷不冷？」',
        '「你副驾安全带解得这么快，是打算跟我算账，还是有话想说？」',
        '「车窗都起雾了，手机放一边吧，今晚只看我。」',
      ],
    },
    {
      id: 'late_kitchen',
      tag: '烟火',
      title: '零点厨房 · 夜宵拌嘴',
      ambient: '凌晨十二点半，厨房只开着抽油烟机那盏暖灯，锅里煮着宵夜，热气熏得她鼻尖发红。',
      prompts: [
        '「不是说减肥不吃宵夜吗？怎么闻到香味自己溜进来了？」',
        '「围裙带子松了，站着别动，我替你系上。」',
        '「先尝一口咸淡——别光顾着看我，面都要坨了。」',
      ],
    },
    {
      id: 'rooftop_breeze',
      tag: '天台',
      title: '夏夜天台 · 罐装微醺',
      ambient: '夏夜晚风吹过旧楼天台，远处县城灯火铺开，手边两罐冰镇果酒冒着细密水珠。',
      prompts: [
        '「今天到底受什么委屈了？喝完这罐，全倒给我听。」',
        '「风把头发吹乱了，靠过来点，我挡着风口。」',
        '「如果明天不用上班也不用管任何人，你最想去哪儿？」',
      ],
    },
    {
      id: 'office_overtime',
      tag: '反差',
      title: '空楼加班 · 茶水间偶遇',
      ambient: '整层办公区只剩走廊尽头一盏灯，白日里一丝不苟的她刚踢掉高跟鞋靠在窗边揉脚踝。',
      prompts: [
        '「白天开会那么凶，现在人都走光了，怎么反倒像只累坏的猫？」',
        '「门反锁了，文件明天再看——过来坐五分钟。」',
        '「你刚才偷偷看我手机屏幕，是想查岗还是吃醋了？」',
      ],
    },
    {
      id: 'if_ancient',
      tag: '番外',
      title: '番外 · 大雍金河古风 IF 线',
      ambient: '【平行时空番外】穿回数百年前的永和年间金河县，你在金水楼临河雅间推窗，撞见了身着襦裙、执扇含笑的她。',
      prompts: [
        '「姑娘这把团扇遮得严实，莫非是故人重逢？」',
        '「这桌茶点我请了，只换姑娘讲讲金河城里最新鲜的趣闻。」',
        '「看你眉眼生得眼熟，咱们是不是在哪一世见过？」',
      ],
    },
    CUSTOM_THEATER_ITEM,
  ],
  carnation: [
    {
      id: 'velvet_booth',
      tag: '包厢',
      title: '丝绒包厢 · 闭门独宠',
      ambient: '暗红绒帘严严实实垂落，杯中红酒微微摇晃，空气里浮动着玫瑰与微醺体温。',
      prompts: [
        '「门锁上了，今夜不用端着架子——靠过来点。」',
        '「你今天贴身穿了什么，自己说，还是我亲自看？」',
        '「耳朵红成这样，还在嘴硬说不紧张？」',
      ],
    },
    {
      id: 'backstage_mirror',
      tag: '后台',
      title: '后台化妆镜 · 散场独留',
      ambient: '前台音乐渐歇，化妆镜一圈暖泡映出她卸到一半的妆容与慵懒肩线，门外已归于寂静。',
      prompts: [
        '「散场了还不走，特意留门给我，是想让我帮你解背后的扣子？」',
        '「卸了妆比台上还好看，别躲镜子了，转身看我。」',
        '「刚才台上那一眼，是看全场，还是只看我？」',
      ],
    },
    {
      id: 'midnight_bar',
      tag: '微醺',
      title: '打烊吧台 · 特调真心话',
      ambient: '酒廊挂上打烊牌，吧台只留一盏低垂琥珀灯，冰球在威士忌杯里轻撞出脆响。',
      prompts: [
        '「今晚这杯酒算你请客，条件是回答我三个不能撒谎的问题。」',
        '「高脚凳坐不稳就扶着我肩，别拿酒杯遮脸。」',
        '「外头下起小雨了，今晚打算让我送你回去，还是留下？」',
      ],
    },
    {
      id: 'vip_elevator',
      tag: '电梯',
      title: '深夜电梯 · 短暂停滞',
      ambient: '镜面电梯在半空微微一顿，灯光转为柔和应急暖光，狭小空间里香水与心跳无处可藏。',
      prompts: [
        '「别慌，物业两分钟就来——不过这两分钟，你好像没地方躲了。」',
        '「你刚才下意识抓住我袖口的手，现在怎么不松开？」',
        '「既然困在这儿了，不如把刚才没说完的话补完。」',
      ],
    },
    {
      id: 'morning_after',
      tag: '晨光',
      title: '次日清晨 · 懒床温存',
      ambient: '遮光帘缝隙漏进一道金线，她裹着宽大衬衫缩在被窝里，嗓音还带着刚醒的慵懒哑意。',
      prompts: [
        '「醒了就别装睡了，睫毛一直在抖。」',
        '「早饭想吃什么？还是想再赖十分钟？」',
        '「昨晚嘴硬说绝不认输的人，现在怎么赖在我怀里不肯起？」',
      ],
    },
    CUSTOM_THEATER_ITEM,
  ],
  wasteland: [
    {
      id: 'blackout_bunker',
      tag: '掩体',
      title: '断电掩体 · 贴身取暖',
      ambient: '铁门落锁，应急红灯在潮湿墙面投下昏暗微光，只听见彼此近在咫尺的呼吸声。',
      prompts: [
        '「外面都在巡逻，这会儿只剩我们俩——你手怎么这么烫？」',
        '「脱了这身硬壳外套吧，我想看看你平时藏起来的样子。」',
        '「刚才盯着我看那么久，现在没人打扰，说实话。」',
      ],
    },
    {
      id: 'sandstorm_shelter',
      tag: '沙暴',
      title: '尘暴哨塔 · 守夜分暖',
      ambient: '铁皮窗外黄沙呼啸拍打，哨塔里只剩一盏手摇冷光灯与半壶滚烫的姜茶。',
      prompts: [
        '「沙暴至少还得刮两小时，分你一半毯子，别硬扛。」',
        '「守夜太无聊了，讲讲废土之前你最怀念的一件小事。」',
        '「刚才巡逻回来你护着我挡那一下，肩膀有没有擦伤？让我看看。」',
      ],
    },
    {
      id: 'medbay_bandage',
      tag: '包扎',
      title: '医务暗室 · 酒精与纱布',
      ambient: '消毒水与淡淡铁锈味混在暖灯下，她坐在诊疗床边，咬着牙不肯喊疼。',
      prompts: [
        '「手别乱动，酒精碰上去有点疼，忍着点——或者抓紧我。」',
        '「以后再这么不要命地往前冲，我真要把你锁在营地里了。」',
        '「嘴上说没事，掌心全是冷汗，你骗得了别人骗不了我。」',
      ],
    },
    {
      id: 'radio_midnight',
      tag: '电台',
      title: '旧电台室 · 午夜旧歌',
      ambient: '老式磁带机沙沙响起一段百年前的旧情歌，仪表盘微绿荧光映亮她难得柔和的侧脸。',
      prompts: [
        '「居然还能修好这盘旧磁带——要借着这首歌，跟我跳一支吗？」',
        '「要是哪天辐射散尽、重建完金河，你最想在河边开间什么店？」',
        '「嘘，别说话，就靠一会儿，听完这首歌再回去值班。」',
      ],
    },
    {
      id: 'if_peaceful',
      tag: '番外',
      title: '番外 · 无灾和平金河 IF 线',
      ambient: '【平行时空番外】没有辐射与警报的晴朗傍晚，金河西河夜市灯火通明，她穿着轻便便装正捧着热奶茶朝你笑。',
      prompts: [
        '「慢点走，今天没有巡逻也没有配给，想吃什么随便挑。」',
        '「看你穿便装的样子，差点认不出来了——真好看。」',
        '「如果和平的日子真的长这样，我想每天都跟你逛一遍夜市。」',
      ],
    },
    CUSTOM_THEATER_ITEM,
  ],
});

export function listVisitTheaters(era = 'ancient') {
  const key = THEATER_CATALOG[era] ? era : 'ancient';
  return THEATER_CATALOG[key];
}

export function resolveVisitSetting(era = 'ancient', theaterId = '', customScene = '') {
  const list = listVisitTheaters(era);
  const picked = list.find((t) => t.id === theaterId) || list[0];
  if (picked.id === 'custom') {
    const cleanCustom = String(customScene || '').trim().slice(0, 160);
    return {
      id: 'custom',
      tag: '自定',
      title: cleanCustom ? `自定小剧场 · ${cleanCustom.slice(0, 14)}` : '自定义小剧场',
      ambient: cleanCustom || picked.ambient,
      prompts: picked.prompts,
    };
  }
  return picked;
}

/**
 * 按「人物/双人搭档 + 剧目」生成独立场次存储键：
 * - 单人默认首场（或未传 theaterId）沿用 actorKey，完全兼容历史记录；
 * - 切换其它剧目使用 `${actorKey}::th:${theaterId}` 独立存档；
 * - 双人小剧场使用排序后的 `duo:${a}+${b}::th:${theaterId || defaultId}` 独立存档。
 */
export function buildPrivateVisitSessionKey({ actorKey = '', partnerKey = '', theaterId = '', era = 'ancient' } = {}) {
  const a = String(actorKey || '').trim();
  const b = String(partnerKey || '').trim();
  const list = listVisitTheaters(era);
  const defaultId = list[0]?.id || 'candle_room';
  const th = String(theaterId || '').trim();
  if (b && b !== a) {
    const pair = [a, b].sort().join('+');
    return `duo:${pair}::th:${th || defaultId}`;
  }
  if (!th || th === defaultId) return a;
  return `${a}::th:${th}`;
}

export function buildPrivateVisitPrompt({
  actorName = '',
  actorProfile = {},
  partnerName = '',
  partnerProfile = {},
  era = 'ancient',
  spiceLevel = 'intimate',
  theaterId = '',
  customScene = '',
  worldbookExcerpt = '',
  partnerWorldbookExcerpt = '',
  memoryExcerpt = '',
  partnerMemoryExcerpt = '',
  historyTurns = [],
  userLine = '',
  recentExcerpt = '',
} = {}) {
  const setting = resolveVisitSetting(era, theaterId, customScene);
  const isDuo = Boolean(partnerName && partnerName !== actorName);
  const toneDesc =
    spiceLevel === 'warm'
      ? '氛围：日常温情。零油腻、零强行暧昧，侧重生活烟火、自然拌嘴、细腻心动、真心倾诉或贴合番外脑洞的生动对手戏。'
      : spiceLevel === 'surrender'
        ? '尺度：失控沉沦。极强感官张力与反差沉沦，细腻刻画体温、呼吸、轻颤、衣襟松落、肌肤触感与口嫌体正直彻底瓦解后的痴缠私语。'
        : spiceLevel === 'tease'
          ? '尺度：微醺撩拨。侧重眼神黏连、耳根颈侧发烫、若即若离的贴近试探与嘴硬心软的暧昧拉扯。'
          : '尺度：浓烈缠绵。感官优先（视觉光泽、触觉温度、听觉轻喘、嗅觉暗香），对话占主体，穿插电影特写般的呼吸与身体微澜。';

  const system = [
    `你是金河宇宙「暗室私访 · 沉浸小剧场」剧本引擎。这是一场游离主线之外的独立小剧场互动，绝不推进主线剧情，也不修改任何正式设定。`,
    `当前小剧场：${setting.title}（${setting.ambient}）。`,
    toneDesc,
    `规则：台词与动作必须高度贴合人物性格、口癖与当前关系，以自然生动的口语对白为主体，穿插简短有画面感的动作/神态/环境微澜描写。若是平行时空番外（IF线）或自定义脑洞，需保留人物核心性格灵魂并自然融入新舞台。`,
    isDuo
      ? `本场为【双人对手戏】，同时扮演「${actorName}」与「${partnerName}」。两人不仅回应玩家，更要彼此接话、暗中较劲、吃醋试探或默契配合。严禁替玩家说话、行动或描写玩家内心。`
      : '只扮演当前受访人物。直接回应玩家最后一句，不能照抄玩家的话或重复上一轮台词。不要替玩家说话、行动、决定或描写玩家内心。',
    '动作以人物名字或第三人称为主语。对白用人物自己的口吻，短句也可以。心声只写人物自己的念头，不能当作已说出口的话。',
    isDuo
      ? `只输出一个 JSON 对象，结构标点和字符串边界用英文半角标点，不加代码围栏。每段 speech/whisper 必须写明 speaker（只能是 "${actorName}" 或 "${partnerName}"）。格式为 {"turns":[{"kind":"action","text":"画面动作"},{"kind":"speech","speaker":"${actorName}","text":"对白"},{"kind":"speech","speaker":"${partnerName}","text":"回应/拆台"},{"kind":"whisper","speaker":"${actorName}","text":"心声"}]}`
      : '只输出一个 JSON 对象，结构标点和字符串边界用英文半角标点，不加代码围栏。每段都要有独立的花括号。格式为 {"turns":[{"kind":"action","text":"人物动作"},{"kind":"speech","text":"人物对白"},{"kind":"whisper","text":"人物心声"}]}',
  ].join('\n');

  const roles = { user: '玩家', speech: actorName, action: '动作', scene: '场景', whisper: '人物心声' };
  const prevSummary = (Array.isArray(historyTurns) ? historyTurns.slice(-8) : [])
    .map((t) => `${t.kind === 'speech' && t.speaker ? t.speaker : roles[t.kind] || actorName}：${t.text}`)
    .join('\n');

  const user = [
    `主受访人物：${actorName}${actorProfile.identity ? `（${actorProfile.identity}）` : ''}`,
    actorProfile.outfit ? `${actorName}当前穿着：${actorProfile.outfit}` : '',
    actorProfile.relationLabel ? `${actorName}情感状态：${actorProfile.relationLabel} ${actorProfile.intimacyStage || ''}`.trim() : '',
    actorProfile.innerThought ? `${actorName}当下心声：${actorProfile.innerThought}` : '',
    worldbookExcerpt ? `${actorName}设定参考：\n${worldbookExcerpt}` : '',
    memoryExcerpt ? `${actorName}本局相关记忆：\n${memoryExcerpt}` : '',
    isDuo ? `搭档人物：${partnerName}${partnerProfile.identity ? `（${partnerProfile.identity}）` : ''}` : '',
    isDuo && partnerProfile.outfit ? `${partnerName}当前穿着：${partnerProfile.outfit}` : '',
    isDuo && partnerProfile.relationLabel ? `${partnerName}情感状态：${partnerProfile.relationLabel} ${partnerProfile.intimacyStage || ''}`.trim() : '',
    isDuo && partnerWorldbookExcerpt ? `${partnerName}设定参考：\n${partnerWorldbookExcerpt}` : '',
    isDuo && partnerMemoryExcerpt ? `${partnerName}本局相关记忆：\n${partnerMemoryExcerpt}` : '',
    recentExcerpt ? `最近主线背景：\n${recentExcerpt}` : '',
    prevSummary ? `本场小剧场前文：\n${prevSummary}` : '',
    isDuo
      ? `玩家本轮对${actorName}与${partnerName}说：${userLine || setting.prompts[0]}`
      : `玩家本轮对${actorName}说：${userLine || setting.prompts[0]}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { system, user };
}

const VISIT_KINDS = new Set(['action', 'speech', 'whisper', 'scene']);
function looksStructured(text) {
  return /^(?:[{｛]|[［\[]\s*[{｛"]|```)|(?:^|[\s{｛,，"“”'])(?:turns|kind|text)["“”']?\s*[:：]/i.test(text);
}

// 仅抢救同一段中闭合的 kind / 可选 speaker / text 字符串。不要替换正文的中文引号，也不猜截断的结尾。
function recoverVisitFields(text) {
  const pairs = /["“”]kind["“”]\s*[:：]\s*["“”](action|speech|whisper|scene)["“”]\s*[,，]\s*(?:["“”]speaker["“”]\s*[:：]\s*["“]((?:\\.|[^"\\])*?)["”]\s*[,，]\s*)?["“”]text["“”]\s*[:：]\s*["“]((?:\\.|[^"\\])*?)["”](?=\s*(?:[}｝\]］]|[,，]\s*[{｛"“]|$))/gu;
  const recovered = [];
  for (const [, kind, speakerRaw, body] of text.matchAll(pairs)) {
    let value = body;
    let speaker = speakerRaw || '';
    try {
      value = JSON.parse('"' + body + '"');
    } catch {
      // 例如正文中有未转义的换行，保留完整文字。
    }
    if (speaker) {
      try {
        speaker = JSON.parse('"' + speaker + '"');
      } catch {
        // ignore
      }
    }
    recovered.push(speaker ? { kind, speaker, text: value } : { kind, text: value });
  }
  return recovered;
}

export function parsePrivateVisitTurns(rawText, actorName = '', partnerName = '') {
  const str = String(rawText || '').trim();
  if (!str) return [];
  const json = str.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  let items;
  try {
    const wrapped = json.match(/\{[\s\S]*\}/);
    const data = JSON.parse(json.startsWith('[') || !wrapped ? json : wrapped[0]);
    if (typeof data === 'string') items = [{ kind: 'speech', text: data }];
    else items = Array.isArray(data) ? data : data?.turns ?? [data];
  } catch {
    if (!looksStructured(str) && !/[{}]/.test(str)) {
      return [{ kind: 'speech', speaker: actorName, text: str.slice(0, 260) }];
    }
    items = recoverVisitFields(json);
  }
  if (!Array.isArray(items)) return [];
  const cleanPartner = String(partnerName || '').trim();
  return items.flatMap((t) => {
    const text = typeof t?.text === 'string' ? t.text.trim() : '';
    if (!text || !VISIT_KINDS.has(t.kind) || looksStructured(text)) return [];
    const rawSpk = String(t.speaker || t.role || '').trim();
    if (/^(?:user|player|玩家|你|用户)$/i.test(rawSpk)) return [];
    let resolvedSpeaker = '';
    if (t.kind === 'speech') {
      resolvedSpeaker = cleanPartner && rawSpk && rawSpk.includes(cleanPartner) ? cleanPartner : actorName;
    } else if (t.kind === 'whisper' && cleanPartner && rawSpk) {
      resolvedSpeaker = rawSpk.includes(cleanPartner) ? cleanPartner : rawSpk.includes(actorName) ? actorName : '';
    }
    return [{ kind: t.kind, speaker: resolvedSpeaker, text }];
  });
}

// 旧版把解析失败的整包回复当成了一句台词。只修复读出的副本，玩家原话和底层记录保持原样。
export function readPrivateVisitHistory(turns, actorName, partnerName = '') {
  return turns.filter((t) => typeof t?.text === 'string').flatMap((t) =>
    t.kind === 'speech' && looksStructured(t.text)
      ? parsePrivateVisitTurns(t.text, actorName || t.speaker, partnerName)
      : [t],
  );
}

function lineKey(text) {
  return String(text || '').normalize('NFKC').replace(/[\s\p{P}]/gu, '');
}

export function filterPrivateVisitReply(turns, userLine, history) {
  const last = history.slice().reverse().find((t) => t.kind === 'speech');
  const used = new Set([lineKey(userLine), lineKey(last?.text)]);
  return turns.filter(({ kind, text }) => {
    if (/^[*「“\s]*(?:玩家|用户|你)\s*[:：]/u.test(text)) return false;
    if (kind === 'action' || kind === 'scene') {
      return !/^[*（(\s]*(?:你(?!的)|玩家|用户)/u.test(text);
    }
    const key = lineKey(text);
    if (!key || used.has(key)) return false;
    used.add(key);
    return true;
  });
}

/**
 * 本地高质量多分支感官兜底（0 额外消耗，未配副手也能一轮轮往下撩）
 */
export function buildLocalPrivateVisitTurns({
  actorName = '她',
  partnerName = '',
  era = 'ancient',
  spiceLevel = 'intimate',
  userLine = '',
  roundIndex = 0,
} = {}) {
  const idx = Math.abs(Number(roundIndex) || 0);
  if (spiceLevel === 'warm') {
    const warmPools = [
      [
        { kind: 'action', text: `${actorName}把门轻轻带上，顺手给你推过一杯温热的茶，自己则在桌旁坐下，难得卸下了外头的紧绷。` },
        { kind: 'speech', speaker: actorName, text: `“外头人多眼杂，也就这会儿能安安静静说两句实在话。方才那件事，你心里其实早有盘算了吧？”` },
        { kind: 'whisper', text: `灯火柔和，两人只是安静对坐闲谈，气氛熟稔而松弛。` },
      ],
      [
        { kind: 'action', text: `${actorName}整理好手边物件，抬眼望向你时唇角带着一点真切笑意。` },
        { kind: 'speech', speaker: actorName, text: `“别总一个人扛着。难得歇口气，有什么拿不准的，正好趁现在一起理理清楚。”` },
        { kind: 'whisper', text: `没有多余客套，这份踏实信任本身就让人安心。` },
      ],
    ];
    return warmPools[idx % warmPools.length];
  }
  const isBold = spiceLevel === 'surrender' || /衣|脱|亲|抱|床|吻|腿|胸|热|烫/.test(userLine);

  if (partnerName && partnerName !== actorName) {
    const duoPools = [
      [
        { kind: 'action', text: `${actorName}率先替你斟了半盏热茶，指尖有意无意擦过杯沿；对面的${partnerName}眉梢微挑，慢条斯理地把茶盏往自己那边挪了半寸。` },
        { kind: 'speech', speaker: actorName, text: `“门才刚合上，某人眼神就先黏过来了——今儿明明是我先约的，你怎么倒成了不请自来的稀客？”` },
        { kind: 'speech', speaker: partnerName, text: `“这话说的，金河这么大，我偏巧路过讨口茶喝也不成？倒是你，手都快搭到人家肩上了，也不怕外头听见风声。”` },
        { kind: 'whisper', speaker: actorName, text: `两人眼波隔空交锋，暗地里却都不肯先松开离你最近的那个位置。` },
      ],
      [
        { kind: 'action', text: `灯光轻轻晃了一下。${partnerName}忽然轻笑一声凑近你耳侧，${actorName}立刻不动声色地拉住你另一侧袖口，空气里瞬间浮起一丝带刺的甜意。` },
        { kind: 'speech', speaker: partnerName, text: `“别光听她一个人说呀——刚才你那句话，到底是哄她的，还是连我也一块算进去了？”` },
        { kind: 'speech', speaker: actorName, text: `“哼，少在这儿浑水摸鱼。你现在当着我们俩的面说清楚，今晚到底先听谁的？”` },
        { kind: 'whisper', speaker: partnerName, text: `嘴上互不相让，眼底却都带着藏不住的促狭与期待，全在等你一句话定局。` },
      ],
    ];
    return duoPools[idx % duoPools.length];
  }

  if (era === 'wasteland') {
    const pools = [
      [
        { kind: 'action', text: `${actorName}反手扣死铁门插销，背脊抵在微凉门板上，领口拉链被她烦躁地往下拉了半寸，露出一截滚烫泛红的锁骨。` },
        { kind: 'speech', speaker: actorName, text: `“外头随时可能断电拉警报，你倒还有闲心在这儿招惹我……手拿开点，再往下滑，今晚你可别想走出这间掩体。”` },
        { kind: 'whisper', text: `呼吸早已发沉，握着你手腕的力道表面像在推拒，实则反把你的掌心往自己心口贴得更紧。` },
      ],
      [
        { kind: 'action', text: `昏红应急灯映在她微微湿润的眼尾，${actorName}忽然倾身把你抵进阴影里，温热鼻息直接扫过你喉结。` },
        { kind: 'speech', speaker: actorName, text: `“不是问我藏了什么吗？心跳都快撞破胸口了，你自己按着听清楚——在这座鬼地方，除了你，谁配碰我分毫？”` },
        { kind: 'whisper', text: `指尖微微发颤地勾住你衣领，嘴上带刺，唇瓣却已主动停在离你不到半寸的滚烫距离。` },
      ],
    ];
    return pools[(idx + (isBold ? 1 : 0)) % pools.length];
  }

  if (era === 'modern' || era === 'carnation') {
    const pools = [
      [
        { kind: 'action', text: `暖暗灯光落在${actorName}微颤的睫毛上，她指尖慢条斯理地沿着杯沿滑下，忽然顺势勾住你的领口轻轻一拉，暗香瞬间扑面。` },
        { kind: 'speech', speaker: actorName, text: `“门都锁好了，还装什么正人君子呀？刚才你视线在我领口和腰线上停了足足三秒，真当我感觉不到吗？”` },
        { kind: 'whisper', text: `耳根早已烧得绯红，呼吸又轻又烫，偏偏眼底泛着水光一错不错地锁着你的唇角。` },
      ],
      [
        { kind: 'action', text: `${actorName}轻轻叹出一口滚烫的气息，顺着你的力道半靠进怀里，薄薄衣料下急促的心跳与惊人柔软毫无保留地贴了上来。` },
        { kind: 'speech', speaker: actorName, text: `“别老贴着耳朵说话……痒死了。真那么想看我失控的样子？那你倒是把手放稳了，别自己先乱了阵脚。”` },
        { kind: 'whisper', text: `尾音悄悄染上一丝藏不住的哑意，指尖攥紧你肩头衣料，整个人软得像融在夜色里。` },
      ],
    ];
    return pools[(idx + (isBold ? 1 : 0)) % pools.length];
  }

  // ancient 默认古风西厢烛影
  const pools = [
    [
      { kind: 'action', text: `红烛灯花轻爆了一声。${actorName}垂眸替你续茶，腕间玉镯滑落半寸，袖口微敞间泄出一截瓷白肌肤，耳廓却在烛光下悄悄透出殷红。` },
      { kind: 'speech', speaker: actorName, text: `“门闩都让你落上了，还问我这等混账话……白日里自然要端着体面，可你那双眼睛跟带了钩子似的往我衣襟上瞟，叫我怎么稳得住心神？”` },
      { kind: 'whisper', text: `她口中嗔怪着往后微仰，衣带却偏偏擦过你的指节，呼出的兰息温热微颤，似拒还迎。` },
    ],
    [
      { kind: 'action', text: `${actorName}指尖微微发软地按住你逼近的手背，春衫领口随急促呼吸微微起伏，颈侧那抹藏不住的绯红一路蔓延进真丝肚兜边缘。` },
      { kind: 'speech', speaker: actorName, text: `“胆子倒是越来越大了……灯影底下四下无人，你若真敢再凑近半寸，明早天亮前，我可未必还肯放你走出这间西厢。”` },
      { kind: 'whisper', text: `白玉簪随着轻颤微微一晃，她眼波盈盈如水，嘴上仍不肯服软，人却已先一步靠进你滚烫的怀抱。` },
    ],
  ];
  return pools[(idx + (isBold ? 1 : 0)) % pools.length];
}

/**
 * E2 私访主线隔离核验：逐项对比私访前后主线变量快照，确保暗室私访绝不改写任何主线变量
 */
export function diffMainlineVariables(beforeVars = {}, afterVars = {}) {
  const diffs = [];
  const walk = (a, b, pathKey) => {
    if (Object.is(a, b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of keys) {
        walk(a[k], b[k], pathKey ? `${pathKey}.${k}` : k);
      }
      return;
    }
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
      for (let i = 0; i < a.length; i += 1) {
        walk(a[i], b[i], `${pathKey}[${i}]`);
      }
      return;
    }
    diffs.push({ path: pathKey || '<root>', before: a, after: b });
  };
  walk(beforeVars, afterVars, '');
  return { unchanged: diffs.length === 0, diffs };
}
