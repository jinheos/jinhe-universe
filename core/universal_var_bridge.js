// 金河宇宙 OS 8.0 · 通用只读变量、状态栏与题材识别引擎（纯 ESM，零 DOM，零脚本执行）
export const domains={year:'年份',month:'月份',monthDay:'日',scene:'场景',identity:'身份',job:'职业',age:'年龄',skills:'技能',yearStage:'阶段',date:'日期',time:'时间',period:'时段',week:'星期',day:'天数',place:'地点',weather:'天气',season:'季节',player:'玩家',money:'财富',stats:'属性',actors:'人物',relations:'关系',inventory:'背包',equipment:'装备',quests:'任务',factions:'势力',home:'居所',memory:'记忆',contacts:'通信'};
export const aliases={
 year:'年 年份 年分 year',month:'月 月份 month',monthDay:'日 dayofmonth',
 scene:'当前场景 场景名称 场景类型 scenename currentscene scenetype',
 yearStage:'剧情阶段 当前事件阶段 当前章节 章节 chapter stage',
 identity:'身份 身份摘要 头衔 称号 identity title role',job:'职业 职务 身份职业 job occupation class',age:'年龄 age',
 skills:'技能 技能列表 技能栏 功法 法术 武学 skills abilities spells',
 date:'日期 当前日期 當前日期 今日日期 年月日 年份日期 date currentdate gamedate',
 time:'时间 時間 当前时间 當前時間 游戏时间 現在時間 具体时间 时刻 当前时刻 time currenttime gametime clock',
 period:'时辰 时段 当前时辰 时间段 当前时间段 当前时段 timeslot period',
 week:'星期 星期几 当前星期 周几 weekday dayofweek',day:'天数 当前天数 第几天 day daycount',
 place:'地点 地點 位置 所在地 当前位置 當前位置 当前地点 當前地點 当前地址 所处地点 所在地点 场所 场景地点 location locationname placename place currentlocation currentplace area',
 weather:'天气 天氣 当前天气 當前天氣 气候 weather currentweather',season:'季节 季節 时节 当前季节 season',
 player:'主角 玩家 本人档案 玩家信息 主角状态 玩家状态 主角信息 主角档案 玩家属性 个人状态 个人信息 {{user}} <user> player user protagonist pc mc hero self',
 money:'余额 账户余额 金钱 持有金钱 现金 手头现金 灵石 银两 钱袋 资金 铜钱 金币 零钱 钱包 信用点 积分 存款 货币 wallet balance cash money credits gold currencyamount',
 stats:'敏捷 当前敏捷 力量 防御 攻击 智力 体质 感知 魅力 最大体力 耐力 魔力 法力 灵力 内力 经验值 生命 生命值 体力 体力值 精力 精力值 理智 san值 心情 情绪 修为 境界 等级 护甲值 护甲 魔力值 生命上限 最大生命值 饱食度 饥饿度 健康值 hp maxhp mp maxmp sp ap ac stamina energy level health sanity mood exp',
 actors:'角色 角色档案 人物 人物列表 角色列表 已出场角色 当前场景人物 在场人物 在场角色 出场角色 技师档案 会员列表 同伴 同行者 npc列表 actors npcs npc characters present',
 relations:'关系 信任 信任度 好感 好感度 好感列表 亲密度 信赖度 羁绊 敌意 嫉妒值 affinity relations trust intimacy favorability relationship',
 inventory:'行囊 物品 物品栏 背包 背包栏 道具栏 持有物品 随身物品 储物袋 物资 inventory items bag',
 equipment:'装备栏 法宝 装备 当前装备 穿戴装备 武器 防具 服装 穿搭 wearing equipment equipped outfit',
 quests:'任务 任务列表 当前任务 委托 委托列表 目标 任务簿 quests tasks missions objectives',
 factions:'宗门 家族 阵营 势力 所属势力 门派 公会 组织 俱乐部 帮派 faction factions guild sect clan',
 home:'住宅 洞府 据点 居所 住所 基地 营地 宿舍 房间 home residence base',
 memory:'约定 承诺 近期事件 已提交大事 重要经历 叙事记忆 纪事 备忘 commitments events memory notes',
 contacts:'联系人 联系人列表 contacts 通讯录 好友',
};
const fold=k=>String(k||'').toLowerCase().replace(/[ _-]/g,'');
const byKey=new Map(Object.entries(aliases).flatMap(([d,s])=>s.split(' ').map(k=>[fold(k),d])));
const skip=/^(?:__proto__|constructor|prototype|\$.*|template|schema|meta|initial|example|模板|范例|历史|旧数据|schema版本|uid计数器)$|私密|隐藏|秘密|隐私|内心|心声|未知|剧透|未解锁|未遇|密码|token|private|secret|password|hidden|apikey|credentials|prompt|debug|api_key|script/i;
const own=(o,k)=>o&&typeof o==='object'?Object.getOwnPropertyDescriptor(o,k)?.value:undefined;
const closed=o=>Boolean(o&&typeof o==='object'&&(['隐藏','未解锁','未遇','私密','hidden','locked','private','secret','isHidden','isPrivate','is_hidden','is_private'].some(k=>!!own(o,k))||['visible','已解锁','已遇见','met','已认识','known','可见'].some(k=>own(o,k)===false)));
const safe=v=>typeof v==='string'&&v.trim()&&v.length<=120&&!/[<>{}]|https?:|www\.|discord\.gg|防盗|盗抄|版权声明|免责声明|作者声明|类脑DC/i.test(v)&&!skip.test(v);
export function readPath(obj,path){
 if(!Array.isArray(path)||!path.length||path.length>6)return;
 let v=obj;
 for(const k of path){if(typeof k!=='string'||skip.test(k)||closed(v))return;v=own(v,k);}
 if(!closed(v))return v;
}
const self=k=>byKey.get(fold(k))==='player';
const publicRoot=/^(世界|系统|场景|世界环境|场景信息|世界状态|世界信息|环境|时间信息|当前状态|系统变量|時間系統|时间系统|全局变量|基本信息|世界設定|状态栏|当前场景|剧情状态|地图|活动|俱乐部|委托列表|任务列表|叙事记忆|sceneinfo|statusblock|status|worldinfo|gamestate|timeinfo|world|worldstate|scene|environment|location|system|statdata|state|全局|游戏状态|時間|时间|日期)$/i;
const personalRoot=/^(状态|当前状态|属性|个人属性|基础属性|角色属性|战斗属性|基本信息|基础信息|个人信息|个人资产|资产|资源|钱包|个人钱包|关系|背包|装备栏|技能栏|属性栏|身体状态|角色状态|stats|profile|wallet|assets|relations|character)$/i;
const forbidden=/宗门|店铺|商店|寄存|公账|公款|公中|支出|家族|仓库|储物戒|国库|目标|目的地|merchant|shop|guild|deposit|bank|vault|target|enemy|boss/i;
const multi=new Set(['stats','relations']);
const sequence=new Set(['actors','contacts','inventory','equipment','quests','memory','skills']);
const cleanActor=r=>{const s=String(r||'').trim();if(!s)return'';const h=s.split(/[|｜/（(]/)[0].trim();return safe(h)?h:safe(s)?s:'';};
function brief(obj){
 const norm=s=>typeof s==='string'?s.replace(/\{\{\s*user\s*\}\}/gi,'我').replace(/\{\{\s*char\s*\}\}/gi,'对方'):s;
 const s0=norm(obj);if(safe(s0))return s0.trim();
 if(!obj||typeof obj!=='object'||closed(obj))return'';
 for(const k of['姓名','名字','name','名称','title','标题','内容','text']){const v=norm(unpack(own(obj,k),'player'));if(safe(v))return v.trim();}
 return'';
}
function groupEntries(v,domain,label,declared=false){
 const out=[];if(!v||typeof v!=='object')return out;
 for(const key of Object.keys(v).slice(0,30)){
  const item=own(v,key);if(skip.test(key)||closed(item))continue;
  // 支持布尔型在场角色表（如 已出场角色: { 庞咏萱: true, 沈辞: false }），仅放行 true 的公开角色
  if(domain==='actors'&&!Array.isArray(v)&&typeof item==='boolean'){
   if(item===true&&safe(key)&&/^(?:已出场角色|当前场景人物|在场人物|在场角色|出场角色|同伴|同行者|present|actors)$/i.test(label||'')){
    const cn=cleanActor(key);if(cn)out.push({key,name:cn});
   }
   continue;
  }
  const named=domain==='inventory'&&Number.isFinite(item)&&!Array.isArray(v)&&safe(key);
  let name=named?key+' × '+item:brief(item);
  if((domain==='actors'||domain==='contacts')&&typeof item==='string')name=cleanActor(item);
  if(!name)continue;
  if(domain==='quests'&&!declared&&!(own(item,'已接取')||own(item,'accepted')||own(item,'public')||own(item,'公开')||/^(?:当前任务|任务|任务列表|委托列表)$/.test(label)))continue;
  if(domain==='actors'||domain==='contacts'){
   const vis=['met','known','已认识','已遇见','在场','present','visible','公开'].some(k=>own(item,k)===true);
   if(!vis&&domain!=='contacts'&&!declared&&!/^(?:已出场角色|当前场景人物|在场人物|在场角色|出场角色|同伴|同行者)$/.test(label))continue;
  }
  const uid=own(item,'id')??own(item,'编号');
  out.push({key:safe(uid)||Number.isSafeInteger(uid)?String(uid):key,name});
 }
 return out;
}
function unpack(raw,domain){
 if(!sequence.has(domain)&&Array.isArray(raw)&&raw.length<=2&&(raw.length===1||typeof own(raw,'1')==='string')&&(typeof own(raw,'0')==='string'||Number.isFinite(own(raw,'0'))))return own(raw,'0');
 return raw;
}
function clockText(v,domain){
 if(!v||typeof v!=='object'||Array.isArray(v))return'';
 const num=k=>{const u=unpack(own(v,k),'date');return/^\d{1,4}$/.test(String(u??''))?Number(u):null;};
 if(domain==='date'&&num('月')>0&&num('日')>0)return(num('年')!==null?num('年')+'年':'')+num('月')+'月'+num('日')+'日';
 if(domain==='time'&&num('时')!==null&&num('分')!==null&&num('时')<24&&num('分')<60)return num('时')+':'+String(num('分')).padStart(2,'0');
 return'';
}
const stripDec=k=>String(k||'').replace(/^[\s\-*•·▪▸►➤│┃║|┌╭╔╒╞╟╠├└╰╚╘─═]+/,'').replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/gu,'').replace(/^\*{1,2}|\*{1,2}$/g,'').replace(/^[【[]|[】\]]$/g,'').trim();
function parseVal(raw){
 const s=String(raw||'').trim();
 if(/^-?\d+(?:\.\d+)?$/.test(s))return Number(s);
 if(/^-?\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(s))return s.replace(/\s+/g,'');
 const m=s.match(/^([+-]?\d+(?:\.\d+)?)\s*(灵石|银两|铜钱|金币|元|信用点|文|两|块|枚|credits?|gold)$/i);
 return m?{num:Number(m[1]),unit:m[2]}:null;
}
export function visibleFloorText(rawText){
 return String(rawText||'').replace(/<!--[\s\S]*?(?:-->|$)/g,'')
   .replace(/<(think|thinking|thought|reasoning|private|hidden|secret|script|style|noscript|template|UpdateVariable|JSONPatch|initvar|analysis|privatememory|内心|私密|隐藏|微信私聊|私聊|私信|短信|账单|收据)(?=\s|>|\/)[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'')
   .replace(/<([a-z][\w-]*)\s[^>]*(?:\shidden\b|^hidden\b|display:\s*none|visibility:\s*hidden)[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'')
   .replace(/<([a-z][\w-]*)\s+hidden\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'');
}
export function extractTextStatusFacts(rawText=''){
 const text=visibleFloorText(rawText).replace(/\r\n?/g,'\n');if(!text.trim())return[];
 const facts=[],seen=new Set(),blocks=[];
 const push=({domain,label,value,sourceTag,unit='',entries=[],score=88})=>{
  if(!Object.hasOwn(domains,domain)||value===''||value==null)return;
  if(typeof value==='string'&&(!safe(value)||value.length>96))return;
  const dk=`${domain}::${label}::${value}`;if(seen.has(dk))return;seen.add(dk);
  const path=[sourceTag,label];
  facts.push({domain,id:JSON.stringify(path),signature:JSON.stringify([path,typeof value,typeof value,unit]),path,label,value,type:typeof value,entries,unit,score,declared:false,sourceKind:'status_block'});
 };
 const tagRe=/<(SceneInfo|StatusBlock|status(?:_bar|bar)?|state|状态栏|details)\b[^>]*>([\s\S]{10,4500}?)<\/\1>/gi;
 for(let m;(m=tagRe.exec(text))!==null;){
  if(/^details$/i.test(m[1])){const sm=m[2].match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);if(sm&&/防盗|盗抄|声明|版权|链接|说明|公告|教程|更新日志|作者/i.test(sm[1]))continue;}
  const inner=m[2].replace(/<summary\b[^>]*>[\s\S]*?<\/summary>/gi,'\n').replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/\s*(?:script|style)>/gi,'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(?:div|p|li|tr|h[1-6])>/gi,'\n').replace(/<t[dh]\b[^>]*>/gi,' | ').replace(/<[^>]+>/g,'');
  blocks.push({sourceTag:'状态块:'+m[1],body:inner,trusted:true});
 }
 if(!blocks.length){const hc=text.match(/^([\s\S]{10,1600}?)<\/(SceneInfo|StatusBlock|status|状态栏)>/i);if(hc)blocks.push({sourceTag:'状态块:'+hc[2],body:hc[1],trusted:true});}
 const fenceRe=/```(ya?ml|json|status)?\s*\n([\s\S]{10,3000}?)\n```/gi;
 for(let m;(m=fenceRe.exec(text))!==null;)if(/(?:时间|日期|地点|位置|好感|金钱|灵石|银两|生命|体力|天气|在场|HP|MP|location|time)/i.test(m[2]))blocks.push({sourceTag:'代码块:'+(m[1]||'status'),body:m[2],trusted:true});
 const boxRe=/(?:【状态栏】|\[状态栏\]|[┌╭╔╒][─═]{3,}[\s\S]{10,2000}?(?:[└╰╚╘][─═]{3,}|$))/g;
 for(let m;(m=boxRe.exec(text))!==null;)blocks.push({sourceTag:'文本状态栏',body:m[0],trusted:true});
 const topLines=text.replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/<[^>]+>/g,'').split('\n').map(l=>l.trim()).filter(Boolean).slice(0,10);
 const topMeta=topLines.filter(l=>/^(?:[-*•]\s*)?(?:\*\*)?(?:时间|日期|地点|位置|当前位置|当前地点|天气|季节|场景类型|在场角色|在场人物|星期)(?:\*\*)?\s*[:：]/.test(l));
 if(topMeta.length)blocks.push({sourceTag:'楼层顶行',body:topMeta.join('\n'),trusted:false});
 for(const blk of blocks){
  const body=blk.body.trim();if(!body)continue;
  if(body.startsWith('{')&&body.endsWith('}')){try{const o=JSON.parse(body);if(o&&typeof o==='object'&&!Array.isArray(o)){for(const[dom,rows]of Object.entries(scanFields(o).selected))for(const r of rows)push({domain:dom,label:r.label,value:r.value,unit:r.unit,entries:r.entries,sourceTag:blk.sourceTag,score:90});continue;}}catch{}}
  let ld='',ll='',externalAccount=false;const buf=[];
  const flush=()=>{if(ld&&buf.length){const entries=buf.slice(0,20).map((nm,i)=>({key:String(i),name:nm}));push({domain:ld,label:ll,value:entries.map(x=>x.name).join('、'),entries,sourceTag:blk.sourceTag});}ld='';ll='';buf.length=0;};
  for(const rawLine of body.split('\n')){
   const line=rawLine.trim();if(!line){flush();continue;}
   if(ld&&/^[-*•·]\s+/.test(line)){const c=cleanActor(line.replace(/^[-*•·]\s+/,''));if(c)buf.push(c);continue;}
   const bm=line.match(/^[『「【]\s*([^』」】]{4,68}?)\s*[』」】]$/);
   if(bm&&!/[。！？!?]|https?:|www\.|discord|链接|防盗|盗抄/i.test(bm[1])&&/[-|｜/·•]/.test(bm[1])){
    for(const part of bm[1].split(/\s*[-|｜/·•]\s*/).map(x=>x.replace(/…+etc\.?/i,'').trim()).filter(Boolean)){
     if(part.length>36||/[。！？!?]/.test(part))continue;
     if(/^(?:周|星期)[一二三四五六日天]/.test(part))push({domain:'week',label:'星期',value:part,sourceTag:blk.sourceTag,score:86});
     else if(/(?:\d{1,2}[:：]\d{2}|[早上午下晚夜凌晨傍晚午夜子丑寅卯辰巳午未申酉戌亥])/.test(part))push({domain:'time',label:'时间',value:part,sourceTag:blk.sourceTag,score:86});
     else if(/(?:晴|雨|雪|阴|多云|雾|雷|微风|风)/.test(part)&&part.length<=12)push({domain:'weather',label:'天气',value:part,sourceTag:blk.sourceTag,score:86});
     else if(part.length>=2&&part.length<=24&&!/^\d+$/.test(part))push({domain:'place',label:'地点',value:part,sourceTag:blk.sourceTag,score:85});
    }
    continue;
   }
   const segs=line.includes('|')||line.includes('｜')?line.split(/[|｜]/).map(s=>s.trim()).filter(Boolean):[line];
   let hit=false;
   for(const seg of segs){
    const heading=stripDec(seg.split(/[:：]/,1)[0]);
    if(/^(?:个人|本人|玩家|主角|自己|我的|player|user)(?:资产|钱包|资料|财产|状态|账户|信息)?$/i.test(heading))externalAccount=false;
    else if(/宗门|公账|库房|公款|公中|家族|店铺|商店|国库|仓库|他人|对方|NPC|guild|vault|merchant/i.test(heading))externalAccount=true;
    const kv=seg.match(/^([^:：]{1,28}?)\s*[:：]\s*(.*)$/);if(!kv)continue;
    const ck=stripDec(kv[1]),cv=String(kv[2]||'').replace(/\*{1,2}/g,'').replace(/[│┃║]+$/g,'').trim();
    if(!ck||skip.test(ck)||forbidden.test(ck))continue;
    const dom=byKey.get(fold(ck));if(!dom)continue;
    hit=true;flush();
    if(!blk.trusted&&!['date','time','period','week','day','place','weather','season','scene','actors'].includes(dom))continue;
    if(!cv&&sequence.has(dom)){ld=dom;ll=ck;continue;}if(!cv)continue;
    if(dom==='money'){if(externalAccount)continue;const pm=parseVal(cv);if(typeof pm==='number'&&pm>=0)push({domain:'money',label:ck,value:pm,unit:/灵石|银两|铜钱|金币|信用点|元/i.test(ck)?ck:'',sourceTag:blk.sourceTag,score:86});else if(pm&&typeof pm==='object'&&pm.num>=0)push({domain:'money',label:ck,value:pm.num,unit:pm.unit,sourceTag:blk.sourceTag,score:86});continue;}
    if(dom==='stats'||dom==='relations'){const pn=parseVal(cv),fv=typeof pn==='number'||typeof pn==='string'?pn:cv.length<=24?cv:'';if(fv!=='')push({domain:dom,label:ck,value:fv,sourceTag:blk.sourceTag,score:86});continue;}
    if(sequence.has(dom)){const items=cv.split(/[、,，/]+/).map(x=>dom==='actors'||dom==='contacts'?cleanActor(x):x.trim()).filter(safe);if(items.length){const entries=items.slice(0,20).map((nm,i)=>({key:String(i),name:nm}));push({domain:dom,label:ck,value:entries.map(x=>x.name).join('、'),entries,sourceTag:blk.sourceTag,score:87});}continue;}
    if(safe(cv)&&(!['time','date','place','weather','period','week'].includes(dom)||(cv.length<=40&&!/[。！？!?]/.test(cv))))push({domain:dom,label:ck,value:cv,sourceTag:blk.sourceTag,score:87});
   }
   if(!hit)flush();
  }
  flush();
 }
 return facts;
}
export function extractFloorSnapshot({messages=[],chatMetadata=null,fallbackStat=null}={}){
 const list=Array.isArray(messages)?messages:[];
 // The currently selected answer owns the snapshot. Never borrow a previous answer.
 const latestMsg=list.findLast(m=>m && !m.is_user && !m.is_system);
 const idx=Number.isInteger(latestMsg?.swipe_id)&&latestMsg.swipe_id>=0?latestMsg.swipe_id:0;
 const variable=Array.isArray(latestMsg?.variables)?latestMsg.variables[idx]:null;
 const value=latestMsg ? (closed(latestMsg)||closed(latestMsg.extra)?{}:variable?.stat_data??variable)
   : (list.length ? {} : fallbackStat??chatMetadata?.variables);
 const latestStat=value&&typeof value==='object'&&!closed(value)?value:{};
 const textFacts=latestMsg&&!closed(latestMsg)&&!closed(latestMsg.extra)?extractTextStatusFacts(latestMsg.mes||''):[];
 return {data:latestStat||{},textFacts,hasStructured:Boolean(latestStat&&Object.keys(latestStat).length),hasTextFacts:textFacts.length>0,floorText:latestMsg&&!closed(latestMsg)&&!closed(latestMsg.extra)?String(latestMsg.mes||''):''};
}
export function scanFields(root,{bindings=[],choices={},textFacts=[]}={}){
 const candidates={},selected={},queue=root&&typeof root==='object'?[[root,[]]]:[],seen=new WeakSet();
 const mapped=new Map(bindings.map(x=>[JSON.stringify(x.path),x]));let count=0,limited=false;
 while(queue.length&&count<3000){
  const[obj,path]=queue.shift();
  if(!obj||typeof obj!=='object'||closed(obj)||seen.has(obj)||path.length>=6)continue;
  seen.add(obj);const keys=Object.keys(obj),lim=Array.isArray(obj)?20:3000;if(keys.length>lim)limited=true;
  for(const k of keys.slice(0,lim)){
   if(++count>3000){limited=true;break;}if(k.length>72||skip.test(k))continue;
   const raw=own(obj,k),p=[...path,k],id=JSON.stringify(p);if(closed(raw))continue;
   const rule=mapped.get(id),auto=byKey.get(fold(k)),domain=rule?.domain||auto;
   const personal=path.some(self),other=path.some(x=>forbidden.test(x)||sequence.has(byKey.get(fold(x))));
   const known=path.every(x=>self(x)||publicRoot.test(fold(x))||(personal&&personalRoot.test(fold(x))));
   if(raw&&typeof raw==='object'&&!other&&!sequence.has(auto)&&!forbidden.test(k)&&!Array.isArray(raw))queue.push([raw,p]);
   if(!Object.hasOwn(domains,domain)||other||(!known&&!rule)||rule?.type&&typeof raw!==rule.type)continue;
   if(!known&&(!path.length||path.some(x=>/NPC|角色|人物|隐|对手|敌|未公开|黑幕|快照|档案|幕后|回忆|记忆|日记|后台|管理|提示词|函数|配置|剧情|说明|设定|journal|history|settings|actor|character/i.test(x))))continue;
   if(!known&&!rule&&!['date','time','place','period','weather','season','day','week','scene'].includes(domain))continue;
   if(rule&&auto&&domain!==auto)continue;
   const val=unpack(raw,domain);
   if(domain==='money'&&((!rule&&(!personal||!known))||!Number.isFinite(val)||val<0))continue;
   if(['identity','job','age','skills'].includes(domain)&&!personal&&!rule)continue;
   if(['year','month','monthDay'].includes(domain)&&path.some(x=>['时间','日期','時間'].includes(x))&&clockText(obj,'date'))continue;
   if(domain==='stats'&&((!personal&&!rule)||!(Number.isFinite(val)||safe(val))))continue;
   if(domain==='relations'&&((!personal&&!rule)||(!rule&&!path.some(x=>byKey.get(fold(x))==='relations'))||!Number.isFinite(val)))continue;
   if(domain==='player'&&typeof val!=='object')continue;
   if(domain==='contacts'&&!rule&&(!known||!auto))continue;
   const list=sequence.has(domain),entries=list?groupEntries(val,domain,k,Boolean(rule)):[],area=domain==='place'&&own(val,'area_name');
   const value=list?entries.map(x=>x.name).join('、'):Number.isFinite(val)?val:safe(area)?area:clockText(val,domain)||brief(val);
   const splitDate=domain==='time'?clockText(val,'date'):'';if(!splitDate&&(value===''||value===undefined))continue;
   const unit=domain==='money'?(/灵石|银两|铜钱|金币|信用点|credits|gold/i.test(k)?k:own(obj,'currency')||own(obj,'货币单位')||''):'';
   const signature=JSON.stringify([p,typeof raw,typeof val,safe(unit)?unit:'']);
   const score=rule?100:personal||path.length===0?95:90;
   if(value!==''&&value!==undefined)(candidates[domain]??=[]).push({id,signature,path:p,label:k,value,type:typeof raw,entries,unit:safe(unit)?unit:'',score,declared:!!rule,sourceKind:'structured'});
   if(splitDate&&!own(val,'日期'))(candidates.date??=[]).push({id,signature,path:p,label:'日期',value:splitDate,type:typeof raw,entries:[],unit:'',score,sourceKind:'structured'});
  }
 }
 if(Array.isArray(textFacts))for(const f of textFacts){if(!f||!Object.hasOwn(domains,f.domain))continue;if((candidates[f.domain]||[]).some(x=>x.sourceKind==='structured'))continue;(candidates[f.domain]??=[]).push(f);}
 for(const[domain,rows]of Object.entries(candidates)){
  rows.sort((a,b)=>b.score-a.score);
  // 同一文本标签重复出现又没有不同路径时，手动选择也不能稳定区分两笔钱。
  const explicit=rows.find(x=>x.signature===choices[domain]);
  if(domain==='money'&&rows[0].sourceKind==='status_block'&&new Set(rows.map(r=>r.signature)).size!==rows.length){
   delete candidates[domain];
   continue;
  }
  if(explicit)selected[domain]=[explicit];
  else if(!choices[domain]&&rows[0].score>=85){
   if(multi.has(domain))selected[domain]=rows.filter(x=>x.score>=85);
   else if(!rows[1]||(rows[0].declared&&!rows[1].declared)||rows[0].score-rows[1].score>=15||(domain!=='money'&&rows[0].sourceKind==='status_block'))selected[domain]=[rows[0]];
  }
 }
 const sources={};
 for(const [domain,rows] of Object.entries(candidates)){
  for(const row of rows) {
   row.owner=row.path.some(self)||domain==='money'&&row.sourceKind==='status_block'?'玩家':
    domain==='money'?'归属待确认':['actors','contacts'].includes(domain)?'人物':'本卡';
   row.access='read';
  }
  if(domain==='money'&&selected.money?.[0]?.owner==='归属待确认'&&!choices.money)delete selected.money;
  const r=selected[domain]?.[0];
  sources[domain]={state:r?'read':'choose',reason:r?'':choices[domain]?'原来源已变化，请重选':'请确认来源',
    path:r?.path,owner:r?.owner,unit:r?.unit||'',access:'read'};
 }
 return {candidates,selected,sources,count,limited:limited||queue.length>0};
}
export const skins={neutral:'私人手账',modern:'手机',ancient:'锦匣',wuxia:'行囊',xianxia:'玉简',fantasy:'冒险手册',scifi:'个人终端',waste:'生存终端'};
const GK={
 xianxia:'修仙 仙侠 修真 洞府 灵石 宗门 金丹 灵根 修士 渡劫 仙子 师尊 元婴 炼气 筑基 化神 飞升 法宝 道友 仙途 灵气 丹药 剑修 合欢宗 长老 秘境 仙界 问道 仙逆 凡人修仙',
 wuxia:'武侠 江湖 山庄 侠客 剑客 武林 镖局 大侠 内功 掌门 门派 轻功 客栈 少侠 女侠 魔教 帮主 盟主 剑法 招式 侠女',
 ancient:'古代 家乘 朝堂 古风 陛下 皇上 丞相 王府 少爷 丫鬟 知府 后宫 侍女 太子 大明 大唐 大宋 太后 妃子 宫廷 府邸 世家 县衙 科举 书院 公公 公主 皇子 将军府 古代篇',
 fantasy:'西幻 魔法 精灵 魔王 魔族 冒险者 骑士团 勇者 法师 异世界 哥布林 魅魔 兽人 地下城 公会 领主 圣骑士 龙族 矮人 魔力 d&d dnd 跑团 骰子 检定 豁免 职业等级 地牢 圣女 教会',
 scifi:'星舰 星际 科幻 太空 赛博 仿生 机甲 空间站 飞船 义体 星系 舰长 殖民 联邦 人工智能 黑客 全息 跃迁 太空站 量子',
 waste:'废土 末日 末世 丧尸 避难所 核战 辐射 感染者 幸存者 变异体 拾荒 庇护所 丧尸潮 末世求生 安全区 晶核',
 modern:'现代 都市 微信 校园 地铁 写字楼 上班 出租车 高考 大学 班主任 互联网 公寓 便利店 高中 同桌 课桌 办公室 智能手机 短视频 社交软件 外卖 宿舍 学姐 学妹 社团 教室 操场 校服 学生会 奶茶店 手机 酒吧 网吧 ktv 合租 租房 公司 总裁 职场',
};
function readTh(ext={}){
 const th=ext?.tavern_helper;
 if(Array.isArray(th))return th.flatMap(it=>Array.isArray(it)&&it[0]==='scripts'&&Array.isArray(it[1])?it[1]:it&&typeof it==='object'?[it]:[]);
 return th&&typeof th==='object'&&Array.isArray(th.scripts)?th.scripts:[];
}
// 自动展示与题材识别都尊重作者的停用、私密与隐藏标记。
export function visibleCardEntry(e){
 return !!e&&typeof e==='object'&&e.enabled!==false&&!e.disable&&!e.disabled&&!closed(e)&&!closed(e.extensions)&&!e.hidden&&!e.private&&!e.extensions?.hidden&&!e.extensions?.private&&!/私密|剧透|未解锁|秘密|隐藏|仅作者|spoiler/i.test(e.comment||e.name||'');
}
export function recognize(card={}){
 const title=String(card.name||'').slice(0,200),tags=Array.isArray(card.tags)?card.tags.join(' '):String(card.tags||'');
 const wbe=card.character_book?.entries,wbl=Array.isArray(wbe)?wbe:wbe&&typeof wbe==='object'?Object.values(wbe):[];
 const wb=wbl.filter(visibleCardEntry).slice(0,12).map(e=>`${e?.comment||''} ${e?.name||''} ${String(e?.content||'').slice(0,400)}`).join(' ');
 const body=[card.description,card.scenario,card.personality,card.first_mes,card.mes_example,...(Array.isArray(card.alternate_greetings)?card.alternate_greetings.slice(0,2):[]),wb].map(v=>String(v||'').slice(0,6000)).join('\n');
 const full=`${title}\n${tags}\n${body}`.toLowerCase(),head=`${title} ${tags}`.toLowerCase(),scores=[];
 for(const[id,ws]of Object.entries(GK)){
  let hits=0,w=0;for(const k of ws.split(' '))if(full.includes(k)){hits++;w+=head.includes(k)?3:1;}
  if(hits>=2)scores.push({id,hits,w:w+(id==='modern'?0:1)});
 }
 scores.sort((a,b)=>b.w-a.w||b.hits-a.hits);
 const genre=scores.length&&(scores.length===1||scores[0].w>scores[1].w)?scores[0].id:'neutral';
 const scripts=readTh(card.extensions).filter(visibleCardEntry).slice(0,50).map(r=>`${r?.name||''} ${String(r?.content||'').slice(0,3000)}`).join(' ');
 const regexes=Array.isArray(card.extensions?.regex_scripts)?card.extensions.regex_scripts.filter(visibleCardEntry).slice(0,40).map(r=>`${r?.scriptName||''} ${String(r?.replaceString||'').slice(0,1200)}`).join(' '):'';
 const markers=`${title} ${tags} ${body} ${scripts} ${Object.keys(card.extensions||{}).join(' ')} ${regexes}`;
 const native = !!(card.extensions?.tw_uniphone_suite?.installed || card.extensions?.sotoba_uniphone?.source==='card' ||
   /UniPhone|yuzuki|__twPhoneConfig/i.test(scripts) || /(?:^|\s)(?:自带|内置)\s*(?:UniPhone|yuzuki)/i.test(body) ||
   /^UniPhone$/i.test(String(card.description||'').trim()));
 return {genre,genreScores:scores.slice(0,3),native,ownUI:/<iframe|<html|<script|状态栏|<style|<StatusBlock|<SceneInfo/i.test(markers)};
}
export function fieldSummary(rows){
 const value=k=>rows[k]?.[0]?.value;
 const date=value('date')||['year','month','monthDay'].map((k,i)=>{const n=value(k);return n==null?'':String(n)+(/^\d+$/.test(String(n))?'年月日'[i]:'');}).join('');
 const timeText=[date,value('week'),value('time'),value('period'),value('weather'),value('season')].filter(x=>x!=null&&x!=='').join(' · ');
 return {timeText,placeName:String(value('place')??'')};
}

// Declarations are hints. Only a mounted device belonging to this instance may take over.
export function phoneEvidence(avatar, hint, preference, ext=globalThis.__twUniPhoneExt) {
 let mounted=false;
 try {
   const st=ext?.getStatus?.();
   mounted=!!avatar && st?.mounted===true && st.hasRoot!==false && st.cardAvatar===avatar;
 } catch { /* optional extension still booting */ }
 return {mounted, hint:!!hint, native:preference==='native'||(mounted&&!['both','jinhe'].includes(preference))};
}
