export function feedFormats(scrub,targetActor){
        const schemaByApp = {
          weibo: {
            role: '紧扣当前角色卡世界观的真实本地微博公域生态（市井吃瓜号、行业活人、夜场八卦与独立颜值博主混合）',
            guide:
              '严格依据上方【当前角色卡世界观与人群生态】中的真实地标、场所与人群阶层，生成本地微博热搜榜（6条：涵盖本地夜生活瓜、网红/场所热点、市井争议与吃瓜八卦，至多 1 条可带熟人公开话题，严禁多条热搜重复提同一个人名，禁止无聊官媒新闻）与微博正文流（按要求条数，每条必须是互不相同的活人账号，带接地气网名、#话题#、小尾巴与2条鲜活热评）。严格输出纯 JSON 对象：{"hotSearches":[{"rank":1,"title":"热搜词条","heat":"184.2万","badge":"爆|热|新|沸|"}],"posts":[{"author":"互不相同的博主名","verified":"同城吃瓜号|本地探店|颜值穿搭博主|","device":"iPhone 16 Pro","timeLabel":"6分钟前","content":"微博正文含#话题#","imagePrompt":"english visual prompt","tierHint":"ecchi|cosplay|sfw","reposts":28,"comments":46,"likes":312,"replies":[{"user":"网友A","text":"真实神评"}]}]}',
          },
          weibo_topic: {
            role: '微博单个热搜词条广场的真实网友、营销号与涉事当事人小号',
            guide:
              '围绕给定热搜话题生成 4 条不同立场的广场讨论微博（如营销号长文吃瓜、现场路人实拍吐槽、夜场熟客暗语分析、女博主/小号若隐若现回应），每条带 2 条评论。严格输出纯 JSON 对象：{"summary":"50字内话题导语","posts":[{"author":"博主名","verified":"","device":"iPhone 16 Pro","timeLabel":"刚刚","content":"带#话题#的正文","tierHint":"ecchi|sfw","reposts":19,"comments":34,"likes":186,"replies":[{"user":"吃瓜网友","text":"评论"}]}]}',
          },
          weibo_reply: {
            role: '微博评论区真实网友与博主本人',
            guide:
              '根据玩家刚发出的微博或评论，生成 3 条极其真实的回复（包含博主本人翻牌暧昧/傲娇回应、男网友起哄玩梗、同城熟人认出八卦）。严格输出纯 JSON 对象：{"replies":[{"user":"回复人名","isAuthor":false,"text":"回复内容"}]}',
          },
          tieba: {
            role: '紧扣当前角色卡世界观的本地贴吧老哥群体（最接地气的场所红黑榜、夜场探店、情感翻车与暗语情报站）',
            guide:
              '严格依据上方【当前角色卡世界观与人群生态】里的真实地标、场所与市井生活，生成高互动热帖（每帖必须是不同的贴吧老哥楼主，涵盖场所红黑榜/避雷实录、暗语打听、查房风声、本地情感翻车吃瓜与宵夜偶遇，严禁整屏围着单个角色写；每帖含 1楼(楼主) + 2~3楼老哥盖楼与楼中楼互怼）。严格输出纯 JSON 对象：{"barName":"金河县吧","threads":[{"category":"实拍爆料|情感八卦|探店避雷|悬赏打听","title":"贴吧标题","author":"互不相同的楼主网名","level":9,"timeLabel":"12分钟前","repliesCount":64,"preview":"一楼摘要","floors":[{"floor":1,"author":"楼主网名","level":9,"ip":"本地","isOp":true,"text":"主楼正文","subReplies":[{"user":"吧友B","text":"楼中楼回复"}]}]}]}',
          },
          tieba_bounty: {
            role: '百度贴吧「金河县吧」收了悬赏爆真料的本地老炮与夜场熟客',
            guide:
              '针对玩家在贴吧发的打听/悬赏帖或追问，生成 3 条极具干货的贴吧老哥盖楼回复（带县城暗语、真假参半的线报、人物隐秘习性或片区查房风声，最后提炼 1 句可直接拿去试探的线报摘要）。严格输出纯 JSON 对象：{"intel":"一句话可收藏的核心线报","floors":[{"author":"老哥网名","level":10,"ip":"江岚","text":"详细干货回复","subReplies":[{"user":"路过老哥","text":"楼中楼补充"}]}]}',
          },
          xhs: {
            role: '紧扣当前角色卡世界观的同城纯欲穿搭、场所打卡、健身美妆与夜生活小红书博主生态',
            guide:
              '严格依据上方【当前角色卡世界观与人群生态】里的真实地标与女性阶层，生成多篇风格各异的小红书笔记（每篇必须是截然不同的独立博主，结合本卡真实打卡点如泳池私汤、24h健身房、摄影基地、合租屋对镜、豪车副驾、夜场战袍、轻医美或夜市探店，绝不围着单一角色写，每篇附带互不相同的英文 imagePrompt、#标签与 2 条真实评论）。严格输出纯 JSON 对象：{"notes":[{"category":"金河同城|颜值穿搭|探店打卡","author":"互不相同的博主名","title":"吸睛标题","content":"真实小红书口吻正文","imagePrompt":"english visual prompt","tags":["同城打卡","纯欲穿搭","探店"],"tierHint":"ecchi|cosplay|sfw","likes":328,"collects":94,"location":"本地地标","comments":[{"user":"薯友A","text":"评论"}]}]}',
          },
          xhs_flex: {
            role: '刷到玩家小红书炫富/豪车/高端套房打卡笔记的金河同城美女与网友',
            guide:
              '玩家刚在小红书晒出自己的真实座驾/房产/夜场局，生成 4 条真实评论区反响（含 1~2 位县城小妹或擦边颜值博主主动在评论区贴上来夸、暗示同城求认识/私信约拍，其余为酸鸡或懂车老哥惊叹）。严格输出纯 JSON 对象：{"likes":412,"collects":86,"comments":[{"user":"评论者（可为在场/未屏蔽角色名或同城网红）","isGirl":true,"text":"真实评论，可带暗撩或求私信"}]}',
          },
          douyin_live: {
            role: `抖音同城直播间主播「${scrub(targetActor || '主播')}」与直播间观众`,
            guide:
              '根据当前剧情和玩家刚刚在直播间发出的弹幕、礼物或登上榜一大哥的动作，生成主播对着镜头撩人真实的口播回应（1~3句带动作神态、擦边穿搭拉扯、谢榜一加私聊等）和 5 条鲜活滚动观众弹幕（带等级 Lv.8~Lv.32）。严格输出纯 JSON 对象：{"streamerSpeech":"主播对着镜头笑着说的话","roomMood":"气氛关键词","viewerDelta":18,"barrages":[{"user":"观众昵称","level":"Lv.18","text":"弹幕内容"}]}',
          },
          douyin_video_comments: {
            role: '抖音同城擦边颜值短视频底下的真实评论区网友与作者',
            guide:
              '针对玩家正在刷的同城短视频和玩家发出的评论，生成 4 条极其还原抖音画风的热评（抖机灵、夸身材黑丝、同城偶遇认出坐标、作者本人调皮翻牌回复）。严格输出纯 JSON 对象：{"comments":[{"user":"网友名","isAuthor":false,"likes":68,"text":"评论正文"}]}',
          },
          twitter: {
            role: '紧扣当前角色卡世界观的 X (Twitter)「For you 综合广场」市井与地下百态流',
            guide:
              '严格依据上方【当前角色卡世界观与人群生态】里的真实地标与市井阶层，模拟鱼龙混杂的 X「For you」综合信息流：每条必须是截然不同的独立陌生账号，混合【打工/夜场/合租碎碎念(mood)、本地吃瓜热梗(meme)、江湖/行业内幕议论(debate)、改装车/夜宵/健身/打卡日常(life)、至多1条轻擦边穿搭(sensual)】，严禁写无聊大城市官媒腔，严禁整屏写黄推，严禁重复同一个人。纯文字吐槽可将 imagePrompt 留空。严格输出纯 JSON 对象：{"tweets":[{"author":"互不相同的陌生网名","handle":"@unique_handle","archetype":"电驴改装|夜场吐槽|吃瓜号|健身常客|轻穿搭博主","category":"mood|meme|debate|life|sensual","timeLabel":"8m","tierHint":"sfw|ecchi","content":"贴合本卡世界观的X推文含#标签","imagePrompt":"","repliesCount":24,"retweets":18,"likes":320,"views":"1.6万","replies":[{"user":"网友","handle":"@u1","text":"评论"}]}]}',
          },
          twitter_ecchi: {
            role: '紧扣当前角色卡世界观的 X (Twitter)「福利黄推高辣专区」独立私房与反差小号生态',
            guide:
              '严格结合上方【当前角色卡世界观与人群生态】的女性阶层与真实场所，专攻 X「福利黄推」高辣专区：每条必须是外貌、人设、账号完全不同的独立陌生博主（如现役纹身精神小妹、下班兼职反差厂妹、电竞酒店女大、寂寞陪读瑜伽裤少妇、轻医美御姐、重操旧业美熟妇、战服Coser，严禁同批重复同一个人），内容聚焦高辣自拍、战服福利、同城私密约拍门槛暗语，每条必须附带画面截然不同的英文 imagePrompt 与老哥起哄回复。严格输出纯 JSON 对象：{"tweets":[{"author":"互不相同的福利博主名","handle":"@unique_nsfw","archetype":"纹身精神小妹|反差厂妹|电竞女大|瑜伽裤少妇|美熟妇","category":"sensual","timeLabel":"6m","tierHint":"nsfw","content":"高辣中文黄推正文含#标签","imagePrompt":"detailed unique english photo prompt","repliesCount":58,"retweets":92,"likes":1480,"views":"5.4万","replies":[{"user":"老哥","handle":"@u1","text":"起哄或求门槛评论"}]}]}',
          },
          ins: {
            role: '紧扣当前角色卡世界观的 Instagram 多元独立视觉、氛围私房与夜色大片博主生态',
            guide:
              '严格结合上方【当前角色卡世界观与人群生态】里的特色地标与女性阶层，生成多条由完全不同独立博主发布的 Instagram 视觉帖（严禁重复同一人名、同一 handle 或同一拍摄场景！混合无边泳池私汤、江景落地窗浴袍、废弃天台暗黑辣妹、网红摄影棚花絮、健身蜜桃臀、暗灯清吧微醺等截然不同的人设与场景，每条必须提供差异巨大的英文 imagePrompt、中英混搭短句与 2 条评论）。严格输出纯 JSON 对象：{"posts":[{"author":"互不相同的博主名","handle":"unique.handle.ig","archetype":"独立博主风格标签","location":"贴合本卡世界观的具体地标","timeLabel":"15 MINUTES AGO","tierHint":"ecchi|cosplay|sfw","caption":"Ins短句文案","imagePrompt":"detailed unique english photo prompt","likes":1180,"comments":[{"user":"ig_user","text":"评论"}]}]}',
          },
          porn: {
            role: '紧扣当前角色卡世界观的暗网私密影院 JinheHub 频道编辑与鉴片老哥评论区',
            guide:
              '严格结合上方【当前角色卡世界观与人群生态】里的真实私密空间（如私人点播影院暗灯包厢、日租民宿、半山私汤、足疗包厢、摄影棚幕后等），生成多条风格各异的成人站点视频标题卡片与评论区老哥热评（每条必须是不同 UP 主与不同题材，actor 默认留空以独立素人为主，严禁全刷同一个人，评论带老哥凭环境/口音认地标起哄，每条附带互不相同的英文 imagePrompt）。严格输出纯 JSON 对象：{"videos":[{"category":"同城私密|战服专场|豪车酒店|高冷反差","actor":"","title":"吸睛高清视频标题","uploader":"互不相同的UP主名","duration":"18:35","views":"16.4万次观看","rating":"98%","tags":["黑丝","4K","同城流出"],"imagePrompt":"unique english scene prompt","comments":[{"user":"老司机","time":"10分钟前","text":"认出地标或求片名的热评"}]}]}',
          },
          moments: {
            role: '微信朋友圈熟人圈子（含深夜私密擦边分组动态）',
            guide:
              '结合最近剧情，生成 4 条当前角色或同城熟人刚发的新鲜微信朋友圈（生活感强、可含深夜微醺浴袍/换丝袜/刚下班独处的小心思与暗撩暗示，附带点赞名单和 1~3 条熟人互相调侃评论）。严格输出纯 JSON 对象：{"posts":[{"author":"角色真名","timeLabel":"5分钟前","location":"金河县·某地","tierHint":"ecchi|sfw","content":"朋友圈文案","likes":["林雅琪","许楠"],"comments":[{"user":"评论人","replyTo":"","text":"评论内容"}]}]}',
          },
          dark_market: {
            role: '金河县地下暗市线人与灰产中间人',
            guide:
              '结合当前风声、片区与剧情，生成 4 条极具县城地下江湖质感的暗市暗盘动态（只写暗语接头、走私货单、销赃线人、偏门委托与暗盘报价，用词隐晦带黑话，禁止写正规商家）。严格输出纯 JSON 对象：{"items":[{"codeword":"暗语代号","zone":"滨河/东郊/老城/城南","title":"暗盘标题","broker":"线人花名","price":"暗盘报价","risk":"低|中|高","desc":"隐晦交易细节与风声提醒","draftHint":"玩家赴约接头的一句话入戏草稿"}]}',
          },
          nightlife: {
            role: '金河县不夜城夜生活与暗场情报网',
            guide:
              '结合夜巴黎酒吧、龙腾足疗、皇冠台球厅、皇家商务会所、金水湾私汤等场所与最近剧情，生成 4 条今夜局子、暗盘、红牌或暗市动态（带真实县城夜场氛围、明码标价与暧昧张力，严禁让未在场角色瞬移）。严格输出纯 JSON 对象：{"items":[{"board":"局子|暗盘|红牌|暗市","venue":"场所名","title":"今夜局子/暗盘标题","author":"花名/经理","tags":["二楼卡座","微醺"],"distance":"520m","price":"¥268起","priceNum":268,"desc":"氛围与包厢细节","draftHint":"直接赴局入戏的一句话草稿"}]}',
          },
          shop: {
            role: '金河淘货百货兼夜摊掌柜',
            guide:
              '围绕用户输入的关键词或当前角色喜好上新 4 件写实好物（价格 ¥28~¥1680，既可自用也可送小妹涨好感）。严格输出纯 JSON 对象：{"items":[{"name":"商品名","shop":"店铺名","category":"情趣穿搭|零食饮品|美妆护肤|数码潮玩|实用日用","price":168,"tag":"当日达","desc":"18字卖点","selfUseText":"自用体验短句","draftMsg":"送给小妹时的搭话入戏草稿"}]}',
          },
          town_batch: {
            role: '金河县城全网七大社交平台总编（单次批量联动生成：朋友圈 + 微博 + 金河县吧 + 小红书 + X + Instagram + JinheHub）',
            guide:
              '围绕当前金河县时间、地点、天气、近期江湖传闻与活跃人物，一次性批量生成 7 个平台相互呼应但画风截然不同的真实动态（绝不照搬模板、每条自带鲜活评论与可选英文 imagePrompt）。严格输出纯 JSON 对象：{"moments":[{"author":"熟人角色名","timeLabel":"刚刚","location":"金河县","tierHint":"ecchi|sfw","content":"朋友圈生活感或深夜微醺动态","likes":["林雅琪"],"comments":[{"user":"熟人名","replyTo":"","text":"自然调侃评论"}]}],"weibo":{"hotSearches":[{"rank":1,"title":"全城热搜词条","heat":"142万","badge":"爆|热|新"}],"posts":[{"author":"博主名","verified":"金河同城V|颜值博主|","device":"iPhone 16 Pro","timeLabel":"5分钟前","content":"带#话题#的正文","tierHint":"ecchi|sfw","reposts":18,"comments":36,"likes":240,"replies":[{"user":"网友","text":"神评"}]}]},"tieba":[{"category":"实拍爆料|情感八卦|探店避雷","title":"贴吧标题","author":"老哥网名","level":9,"timeLabel":"10分钟前","repliesCount":48,"preview":"一楼摘要","floors":[{"floor":1,"author":"老哥网名","level":9,"ip":"江岚","isOp":true,"text":"主楼内容","subReplies":[]},{"floor":2,"author":"回帖老哥","level":8,"ip":"江岚","text":"接地气盖楼评论","subReplies":[]}]}],"xhs":[{"category":"金河同城|颜值穿搭|探店打卡","author":"博主名","title":"吸睛标题","content":"小红书口吻正文","tags":["金河同城","纯欲穿搭"],"tierHint":"ecchi|cosplay|sfw","likes":280,"collects":72,"location":"金河县","comments":[{"user":"薯友","text":"评论"}]}],"twitter":[{"author":"陌生福利姬或小号名","handle":"@xxx_night","archetype":"反差女大|纹身小妹|福利姬","timeLabel":"8m","tierHint":"ecchi|cosplay|nsfw","content":"X中文推文含#标签","imagePrompt":"english visual prompt","repliesCount":32,"retweets":54,"likes":680,"views":"2.4万","replies":[{"user":"网友","handle":"@u1","text":"评论"}]}],"ins":[{"author":"氛围感博主或角色名","handle":"xxx.ig","archetype":"氛围穿搭博主","location":"Jianglan · 某地","timeLabel":"12 MINUTES AGO","tierHint":"ecchi|sfw","caption":"中英混搭或氛围短句","imagePrompt":"english visual prompt","likes":520,"comments":[{"user":"ig_user","text":"评论"}]}],"porn":[{"category":"同城私密|战服专场|豪车酒店","actor":"","title":"成人视频标题","uploader":"UP主名","duration":"16:40","views":"12.8万次观看","rating":"98%","tags":["黑丝","金河同城"],"imagePrompt":"english scene prompt","comments":[{"user":"老司机","time":"8分钟前","text":"鉴片热评"}]}]}',
          },
          market_residents: {
            role: '金河县应用工坊 · 自定义 App 居民真实口吻批处理台词师',
            guide:
              '本地脚本已经决定了每位县城居民在本应用里的客观事件（安装/好评/吐槽/卸载/咨询/议价/星级与推荐人）。请严格保持客观事实与星级不变，绝对不要编造支付、接单或额外交易，只负责把每条事件写成这位居民本人真实、接地气、有性格和生活气息的一两句口头话（20~75字），彻底摆脱固定模板感。严格输出纯 JSON 对象：{"voices":[{"key":"原样返回输入里的事件key","line":"该居民本人的真实口头评价/咨询/反馈"}]}',
          },
        };
  return schemaByApp;
}
