import {assortment} from './market_goods.js';
import {normalize,modules,catalog,short,check,themes} from './market.js';
import {kinds,math,predicates,starter} from './market_flow.js';
import {synthesizeLocalFreeApp} from './market_free_app.js';
const vocabulary=[
  ['free',/自由应用|任意应用|自定义网页|互动应用|模拟器|塔罗|占卜|算命|抽卡|十连|盲盒|扭蛋|木鱼|贪吃蛇|2048|扫雷|画板|涂鸦|修仙|渡劫|炒股|股市|调教|暗网|养成|RPG|像素|计算器|节拍器|街机|反应|点击|挑战|闯关|解谜|消除|音游|节奏/i],
  ['play',/互动空间|组局|项目[：:]|接力[：:]|操作[：:]|布局[：:]|商城|商街|开店|上架|商铺|商家|店铺|商店|购物|卖货|网店|交易平台|咖啡店|茶铺|奶茶店|小卖部|花店|面包店|商品[：:]/],
  ['web',/网页|主页|海报/],['flow',/工作台|工作流|流程|看板|表格|公式|预警|工单|自动计算|订单管理|多表|售后/],
  ['form',/栏目[：:]|字段[：:]|报名|登记|表单|调查|名册|问卷/],['pool',/约球|订台|球桌|台球|球厅/],['food',/夜宵|餐饮|拼单|点单|外卖|宵夜|奶茶/],
  ['game',/小游戏|接金币|电驴游戏/],['inventory',/仓库|库存|店铺|进销存|进货|摆摊/],
  ['board',/论坛|社区|聊天墙|八卦|树洞|动态|消息墙|帖子|广场|招募|招聘|二手|转让|交友|信息流/],
  ['ledger',/账|财务|利润|支出|人情|收支|工资/],['calendar',/约会|预约|排班|日程|日历|提醒|定时|约拍/],
  ['contacts',/转发|群聊|好友|微聊|微信|邀请|约球|邀约|搭子|组队|结伴/],['split',/AA|分摊|拼单|平摊/i],
  ['map',/地图|附近|路线|导航|地点|租房|探店/],['notes',/笔记|清单|备忘|计划|日记|记录|待办/],
  ['wheel',/抽签|随机|转盘|抽奖/],['poll',/投票|选举|表决/],['dashboard',/仪表|概览|时间|看板|今日/],
  ['counter',/计数|客流|计次/],['habits',/习惯|签到|打卡|自律/],['story',/剧情|主线|正文/],
  ['price',/报价|定价|折扣|优惠|买卖|二手|店铺/],['exchange',/联动|共享|套件/]
];
export function compileIdea(idea,base=null,{forceFree=false}={}){
  const raw=short(idea,1200);
  check(raw,'请先描述想做的应用');
  const example=forceFree?null:catalog.find(s=>raw.includes(s.title));
  const pages=new Set(base?.pages||example?.pages||[]);
  const fields=raw.match(/(?:栏目|字段)[：:]([^。；\n]+)/)?.[1].split(/[，,、|]/).map(x=>x.trim());
  const matchable=raw.replace(/(?:栏目|字段|选项|选手|候选|项目|商品|操作|接力|布局|结算|抽成|配送费)[：:][^。；\n]+/g,'');
  if(!forceFree&&!base&&/项目[：:]|商品[：:]|结算[：:]/.test(raw))pages.add('play');
  if(fields)pages.add('form');
  let matched=false;
  if(forceFree){
    pages.add('free');
    pages.add('story');
    matched=true;
  }else{
    for(const part of matchable.split(/[，,。；\n]/)){
      for(const [id,match] of vocabulary)if(match.test(part)||part.includes(modules[id][0])){
        matched=true;
        if(/删掉|取消|移除|去掉|不要/.test(part))pages.delete(id);else pages.add(id);
      }
    }
  }
  if(!pages.size){
    check(!base,'请至少保留一个功能页');
    // 无限制兜底：新建任意脑洞未命中旧词典时自动启用自由应用引擎，绝不拒生成！
    pages.add('free');
    pages.add('story');
    matched=true;
  }
  if(pages.has('play')&&!base){
    if(!/独立日程|提醒|日历|排班|预约时间/.test(matchable)&&/结算[：:]预约/.test(raw))pages.delete('calendar');
    if(!/外卖|拼单|点单|夜宵/.test(matchable))pages.delete('food');
    const rest=[...pages];pages.clear();pages.add('play');rest.forEach(id=>pages.add(id));
  }
  check(pages.size<=20,'单个应用最多 20 页。可以分行描述，生成多款联动应用。');
  const parts=key=>raw.match(new RegExp('(?:'+key+')[：:]([^。；\\n]+)'))?.[1]?.trim();
  const listing=parts('商品|项目');
  const entries=listing?.split(/[，,、]/).map(item=>{
    const m=item.trim().match(/^(.+?)\s*(?:¥|￥|=| )\s*(\d+)元?(?:[x×*](\d+))?(?:\/(.+))?$/);
    check(m,'项目格式为 名称=元价×容量/选项甲|选项乙，多个项目用逗号分开');
    return [m[1].trim(),Number(m[2]),Number(m[3]||10),m[4]?.split('|')||['标准']];
  });
  const shop=/商品[：:]/.test(raw)||/商街|开店|商品[：:]|奶茶店|商铺|网店|店铺|购物|商城|上架|商家|商店|卖货|交易平台|咖啡店|茶铺|小卖部|花店|面包店/.test(matchable);
  const basis=base?.scene||(shop?
    {layout:'橱窗',noun:'店铺',open:'开店',post:'上架',join:'下单',steps:[['发起方','接单'],['发起方','履约'],['参与者','确认收货']],entries:assortment(raw)}:
    {layout:'海报',noun:'小组',open:'建组',post:'发起',join:'报名',steps:[['发起方','确认名额'],['参与者','签到']],entries:[['周末见面',0,8,['上午','下午']],['夜间交流',0,6,['线上','线下']]]});
  const mode=parts('结算')||base?.scene?.mode||(['二手','订阅','悬赏','拼单','预约'].find(x=>matchable.includes(x)))||(shop?'商品':'服务');
  const fee=parts('抽成'),delivery=parts('配送费');
  const actions=parts('操作')?.split(/[，,、]/);
  check(!actions||actions.length===4,'操作请给出空间名称、创建、发布、参与四个词');
  const path=parts('接力')?.split(/[，,、→]/).map(x=>x.trim().split(/[:：]/));
  const scene={...basis,mode,fee:fee?Number(fee.replace('%','')):basis.fee,delivery:delivery?Number(delivery):basis.delivery,layout:parts('布局')||basis.layout,steps:path||basis.steps,entries:entries||basis.entries};
  if(actions)[scene.noun,scene.open,scene.post,scene.join]=actions;
  const first=example||catalog.find(s=>s.pages[0]===[...pages][0]);
  const explicit=raw.match(/[「《“"]([^」》”"\n]{1,20})[」》”"]/u)?.[1]||raw.match(/(?:名字叫|叫做|改名为?|取名为?|名为)([^ ，,。\n]{1,18})/)?.[1];
  const title=explicit||base?.title||example?.title||raw.replace(/^(?:请|帮我|给我|我要|我想要|设计|做|生成|创建|一款|一个|可以|能|的)+/,'').split(/[，,。\n]/)[0].replace(/(?:的)?(?:app|应用|软件)$/i,'').slice(0,12)||'我的新应用';
  const theme=[['蓝','blue'],['绿','lake'],['粉','berry'],['橙','sun'],['紫','night'],['黑','ink']].find(([k])=>raw.includes(k+'色'))?.[1];
  const options=raw.match(/(?:选项|选手|候选)[：:]([^。\n]+)/)?.[1].split(/[，,、|]/);
  check(!base||matched||parts('结算')||fee||delivery||listing||path||actions||parts("布局")||fields||explicit||theme||options,'未识别到可修改的内容，原方案已保留。');
  const tables=structuredClone(base?.tables||example?.tables||[starter]);
  if(pages.has('flow')){
    const sheet=tables[0];
    const parts=key=>raw.match(new RegExp(key+'[：:]([^。；\\n]+)'))?.[1].split(/[，,、| ]+/);
    const defs=parts('表头'),steps=parts('步骤');
    if(defs){sheet.cols=defs;sheet.calc=[];delete sheet.group;delete sheet.alert;}
    if(steps)sheet.steps=steps;
    const fx=raw.match(/公式[：:]([^=＝，,；。]+)[=＝]([^+*/×÷，,；。-]+)([+*/×÷-])([^，,；。]+)/);
    if(fx){
      const ref=x=>/^\d+(\.\d+)?$/.test(x.trim())?Number(x):x.trim();
      sheet.calc=[[fx[1].trim(),({'+':'加','-':'减','*':'乘','×':'乘','/':'除','÷':'除'})[fx[3]],ref(fx[2]),ref(fx[4])]];
    }
    const alarm=raw.match(/预警[：:]([^<>，,；。]+)([<>])(\d+)/);
    if(alarm)sheet.alert=[alarm[1].trim(),alarm[2]==='>'?'大于':'小于',+alarm[3],'请核查'+alarm[1].trim()];
  }
  const freeApp=pages.has('free')?(base?.freeApp&&!forceFree?base.freeApp:synthesizeLocalFreeApp(raw,title)):undefined;
  return normalize({title,tables,scene,html:base?.html,freeApp,pages:[...pages],fields:fields||base?.fields?.length&&base.fields||undefined,summary:pages.has('free')?short(raw,90):'',
    theme:theme||base?.theme||first?.theme||'berry',icon:base?.icon||first?.icon||'✦',options:options||base?.options||example?.options,
    channel:base?.channel,venue:base?.venue});
}
export function compileSuite(text,channel){
  const lines=String(text).split(/\n/).map(l=>l.trim()).filter(Boolean);
  check(lines.length>=2&&lines.length<=8,'请每行描述一款应用，共 2 至 8 款');
  const specs=lines.map((line,i)=>{
    try{
      const spec=compileIdea(line);
      return normalize({...spec,summary:'',pages:[...new Set([...spec.pages,'exchange'])],channel});
    }catch(e){throw Error('第 '+(i+1)+' 行 · '+e.message);}
  });
  check(new Set(specs.map(s=>s.title)).size===lines.length,'同一套件里请用不同的应用名');
  return specs;
}
export const schemaInfo=Object.entries(modules).map(([code,[label]])=>code+'='+label).join('、');
export function readDesign(raw){
  const rawStr=String(raw||'').trim();
  const fenced=rawStr.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let code=(fenced?fenced[1]:rawStr).trim();
  if(!code.startsWith('{')){
    const s=code.indexOf('{'),e=code.lastIndexOf('}');
    if(s>=0&&e>s)code=code.slice(s,e+1);
  }
  check(code.length<=120000,'配置太长，请精简代码体积');
  let data;
  try{data=JSON.parse(code);}catch{throw Error('无法解析应用配置，请检查括号和引号');}
  check(data && Object.keys(data).every(k=>['title','summary','theme','pages','options','category','icon','channel','venue','needs','engine','fields','tables','html','scene','freeApp','permissions','nativeGroup'].includes(k)),'包含不支持的字段');
  if(data.freeApp&&(!Array.isArray(data.pages)||!data.pages.includes('free'))){
    data.pages=['free',...(Array.isArray(data.pages)?data.pages:[])];
  }
  if(Array.isArray(data.tables))for(const t of data.tables){
    if(Array.isArray(t?.steps)&&t.steps.length&&Array.isArray(t.cols)&&!t.group?.includes?.('状态')){
      t.cols=t.cols.filter(v=>v!=='状态:下拉:'+t.steps.join('|'));
    }
  }
  return normalize(data);
}
export function freeAppPrompt(idea,base){
  return [
    {
      role:'system',
      content:
        '你是九号随身机「无限制自由应用全栈设计师」。不受任何题材、品类、风格或模板限制：无论用户想做任何类型的手机应用——小游戏（2048/贪吃蛇/扫雷/弹幕/抽卡十连/转盘/电子木鱼/音游/消除）、模拟器（修仙渡劫/模拟炒股/恋爱攻略/数值养成/调教清单/宠物/打工/RPG战斗）、社交/暗网/论坛/私密影院/约拍/二手市场、工具（涂鸦画板/计算器/塔罗占卜/节拍器/密码本/倒计时/音乐合成/小说阅读器），或是任意奇思妙想，你都直接设计出完整可运行、高颜值、真交互的独立应用。'+
        '严格只输出一个纯 JSON 对象（不要任何解释前缀或后缀），结构：{"title":"应用名(<=18字)","icon":"单个字符或符号","category":"任意分类(<=14字)","summary":"一句话亮点","theme":"lake|ink|sun|berry|blue|night","nativeGroup":"mine|social|overseas|underworld|system","permissions":["local","world","story","ai","image","social","cast","mvu","friends","map","notify","native_app"],"pages":["free","story"],"freeApp":{"html":"完整主体HTML","css":"完整CSS样式","js":"完整可运行JS逻辑"}}。'+
        '核心开发规范：1) 页面适配 360px 竖屏手机宽度，采用精致暗玻璃现代移动端 UI（默认已有 CSS 变量 --accent/--bg/--card/--line/--ink/--muted）；2) 全部交互逻辑必须完整可玩，严禁占位符；3) 可按需声明 permissions 并使用全权限异步 SDK window.JinheApp：saveState(obj) / onState(fn) / getContext() / getGrantedPermissions() / sendToStory(text) / toast(msg) / await aiComplete(prompt) / await generateImage(prompt) / await getSocialFeed(platform) / await publishSocialPost(platform,{author,body,imageUrl}) / await getCast() / await getMvu() / await patchMvu(patch) / await getFriends() / await sendWechat(threadId,text) / await openNativeApp(appId) / await notify(title,text)；4) 设置 nativeGroup 可直接将生成的应用挂载为随身机原生桌面分组 App（social=社交生活, overseas=外网暗面, underworld=金河江湖, system=工具系统, mine=我安装的应用）；5) 若需要配合九号机原生功能页，可在 pages 中一并加入 '+schemaInfo+'；6) 纯原生 HTML5/CSS3/SVG/Canvas/ES6 即可运行；7) 若提供了 base，在保留原有优点基础上按用户新要求精准迭代修改。'
    },
    {role:'user',content:JSON.stringify({idea:short(idea,1200),base:base?normalize(base):null})}
  ];
}
export function appPrompt(idea,base,{mode='standard'}={}){
  if(mode==='free')return freeAppPrompt(idea,base);
  return [{role:'system',content:'你是九号机应用设计师。只输出一个纯 JSON 对象，使用 title、summary、icon、theme、pages、options、venue、fields、freeApp。当需求适合任意自定义交互界面、游戏、模拟器、占卜、画板或非标准工具时，直接设 pages 包含 "free" 并给出完整可运行的 freeApp:{html,css,js}（可用 window.JinheApp.saveState/onState/sendToStory/toast）。form 可指定 fields 数组，1 到 20 个不重名的栏目，数字栏目名末尾加 #。pages 必须为英文小写字符串数组，1 到 20 项，不重复，禁止数字和中文名。不要把步骤同时设为状态栏目。合法字符串与功能对应如下。'+schemaInfo+'。theme 枚举 '+Object.keys(themes).join('、')+'。options 是投票、抽签选项的字符串数组。只有 pool 可订皇冠球厅、food 可结算现有夜宵。只要用户希望NPC自主参与、多人接力、招募、借还、交易、竞赛或组局，首个页面必须是play，同时给顶层scene，按主题原创项目、选择、操作动词和步骤。scene示例 {"layout":"海报","noun":"社团","open":"建社","post":"召集","join":"加入","steps":[["发起方","确认"],["参与者","到场"],["发起方","合影"]],"entries":[["天台夜拍",0,6,["人像","风景"]],["河边约拍",0,5,["日落","夜景"]]]}。layout为橱窗、海报或清单。noun是空间名，open、post、join是创建空间、发布项目、参与项目的短动词，各限8字。steps为参与之后的1至6个动作，每个为[发起方或参与者,动作名]，最后自动开放参与者评价。entries为1至12个项目，每个为[唯一名称,价格为0至999整数元（免费填0）,容量1至99整数,1至6个短选项的数组]，例如["花束",16,5,["红","白"]]。商店用橱窗，开店、上架、下单、接单、履约、确认收货。只声明结算规则，角色卡执行钱包记账。scene.mode必填，限商品、二手、服务、预约、悬赏、拼单、订阅。免费选服务。商品和二手上架需按原价55%进货，二手不可补充。预约先付30%订金且最后一步必须由参与者确认尾款。悬赏由发布方预存。拼单是2至8人的整单价，必须能平分。订阅每30游戏日一期。scene.fee为0至15的整数百分比，默认0。scene.delivery是每件0至20元整数配送费，仅商品、二手可用，不得超过标价一半。不能生成扣款指令。不要为互动另外做登记表。网页页面web用html字段，限无属性的h1、h2、p、mark、details、summary、ul、li、strong标签，可用{{记录数}}、{{预警数}}、{{库存}}、{{票数}}、{{净额}}显示动态数据。需要自定义数据计算时才用flow工作台。顶层tables为1至5张工作表的数组。示例 '+JSON.stringify([{...starter,group:'项目',alert:['总额','大于',100,'核对总价']},{name:'交付',cols:['订单号:关联:订单','时间:时刻','方式:下拉:自提|配送'],steps:['待交付','已送达']}])+'。name表名，cols必填1到10项“名称:类型”，名称不能带标点，类型限 '+kinds.join('、')+'，关联只能引用已定义的表。calc每行[结果名,运算,已定义数字栏名或数值,可选第二参数]。二元运算 '+Object.keys(math).filter(k=>math[k].length===2).join('、')+'，一元运算 '+Object.keys(math).filter(k=>math[k].length===1).join('、')+'。不要输出表达式字符串。steps为最多8步状态，group为分组栏，alert为[数字栏,比较,数值,提示]，比较限 '+Object.keys(predicates).join('、')+'。不要增加无关栏目。只输出对象。完整结构示例 {"title":"示范","pages":["flow","board","poll","calendar"],"options":["甲","乙"],"tables":[{"name":"示范表","cols":["事项","金额:金额"]}]}。按需选择英文功能名。'},
    {role:'user',content:JSON.stringify({idea:short(idea,1200),base:base?normalize(base):null})}];
}
