export function feedFormats(scrub,targetActor){
        const schemaByApp = {
          weibo: {
            role: '中国县城真实微博吃瓜与深夜擦边颜值圈编辑',
            guide:
              '生成贴合当前剧情与金河县城真实夜生活的微博热搜榜（6条，包含城内八卦、夜场猛料、擦边美女热点）与微博正文流（4条，含真实接地气网名、深夜黑丝/浴袍/卡座擦边自拍文案、营销号吃瓜、小尾巴、#话题#、转评赞与2条鲜活热评）。严格输出纯 JSON 对象：{"hotSearches":[{"rank":1,"title":"热搜词条","heat":"184.2万","badge":"爆|热|新|沸|"}],"posts":[{"author":"博主名","verified":"金河同城大V|颜值擦边博主|夜场爆料君|","device":"iPhone 16 Pro","timeLabel":"6分钟前","content":"微博正文含#话题#","tierHint":"ecchi|cosplay|sfw","reposts":28,"comments":46,"likes":312,"replies":[{"user":"网友A","text":"真实神评"}]}]}',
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
            role: '百度贴吧「金河县吧」老哥群体（最接地气的县城探店/八卦/暗语情报站）',
            guide:
              '生成贴合当前剧情的「金河县吧」3个高互动热帖（涵盖实拍爆料、夜场红黑榜/暗语探店、情感吃瓜），每帖含 1楼(楼主) + 2~4楼贴吧老哥盖楼（带贴吧黑话、等级 Lv.6~Lv.12、IP属地江岚、楼中楼互怼与隐晦干货）。严格输出纯 JSON 对象：{"barName":"金河县吧","threads":[{"category":"实拍爆料|情感八卦|探店避雷|悬赏打听","title":"贴吧标题","author":"楼主网名","level":9,"timeLabel":"12分钟前","repliesCount":64,"preview":"一楼摘要","floors":[{"floor":1,"author":"楼主网名","level":9,"ip":"江岚","isOp":true,"text":"主楼正文","subReplies":[{"user":"吧友B","text":"楼中楼回复"}]}]}]}',
          },
          tieba_bounty: {
            role: '百度贴吧「金河县吧」收了悬赏爆真料的本地老炮与夜场熟客',
            guide:
              '针对玩家在贴吧发的打听/悬赏帖或追问，生成 3 条极具干货的贴吧老哥盖楼回复（带县城暗语、真假参半的线报、人物隐秘习性或片区查房风声，最后提炼 1 句可直接拿去试探的线报摘要）。严格输出纯 JSON 对象：{"intel":"一句话可收藏的核心线报","floors":[{"author":"老哥网名","level":10,"ip":"江岚","text":"详细干货回复","subReplies":[{"user":"路过老哥","text":"楼中楼补充"}]}]}',
          },
          xhs: {
            role: '小红书金河同城纯欲擦边穿搭与夜生活种草博主',
            guide:
              '生成贴合当前剧情与县城女主的 4 篇高度真实的小红书双列笔记（纯欲对镜拍、黑丝显瘦测评、酒店浴袍微醺、夜店战袍打卡、暗撩文案，带吸睛标题、#标签、点赞收藏与 2 条评论含求链接/同城搭讪）。严格输出纯 JSON 对象：{"notes":[{"category":"金河同城|颜值穿搭|探店打卡","author":"博主名","title":"吸睛标题","content":"真实小红书口吻正文","tags":["金河同城","纯欲穿搭","黑丝"],"tierHint":"ecchi|cosplay|sfw","likes":328,"collects":94,"location":"金河县","comments":[{"user":"薯友A","text":"评论"}]}]}',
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
            role: 'X (Twitter) 中文福利姬圈与金河同城私密小号生态',
            guide:
              '结合当前剧情与县城角色，生成 4 条高度还原外网 X 中文福利/反差小号的推文（黑丝开档、战服录视频、深夜微醺求接、私信门槛暗语，带真实 @handle、转评赞与 2 条评论）。严格输出纯 JSON 对象：{"tweets":[{"author":"角色或博主名","handle":"@xxx_night","timeLabel":"8m","tierHint":"ecchi|cosplay|nsfw","content":"推文正文含#标签","repliesCount":42,"retweets":76,"likes":980,"views":"3.2万","replies":[{"user":"网友","handle":"@u1","text":"评论"}]}]}',
          },
          ins: {
            role: 'Instagram 氛围感颜值与深夜私房穿搭博主',
            guide:
              '结合当前剧情生成 4 条极具高级氛围感与擦边张力的 Instagram 帖子（中英混搭或高级短句文案、酒店/夜店/私汤定位、#标签与 2 条评论）。严格输出纯 JSON 对象：{"posts":[{"author":"角色或博主名","handle":"xxx.official","location":"Jinhe · 某地","timeLabel":"15 MINUTES AGO","tierHint":"ecchi|cosplay|sfw","caption":"Ins文案","likes":1180,"comments":[{"user":"ig_user","text":"评论"}]}]}',
          },
          porn: {
            role: '暗网私密影院 JinheHub 频道编辑与评论区鉴片老哥',
            guide:
              '结合当前剧情、金河场所（皇冠二楼、夜巴黎、云顶私汤、龙腾暗灯包间等）与角色特征，生成 4 条高度逼真的成人站点视频标题卡片与评论区老哥热评（带清晰时长、好评率、标签和老哥认出金河场景/求片名的评论）。严格输出纯 JSON 对象：{"videos":[{"category":"同城私密|战服专场|豪车酒店|高冷反差","actor":"角色真名或留空","title":"吸睛高清视频标题","uploader":"UP主名","duration":"18:35","views":"16.4万次观看","rating":"98%","tags":["黑丝","4K","金河同城"],"comments":[{"user":"老司机","time":"10分钟前","text":"热评"}]}]}',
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
