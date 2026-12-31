import {normalizeDirectedRelation} from './bond_network.js';

export const PERSON_ROLES=Object.freeze(['认识的人','联系人','好友','同伴']);
export const MANAGED_PEOPLE_BOOK_PREFIX='本档人物档案_';
export const LEGACY_MANAGED_PEOPLE_BOOK_PREFIX='金河本档人物_';

export function isManagedPeopleBookName(name){
 const s=String(name||'').trim();
 return Boolean(s)&&(s.startsWith(MANAGED_PEOPLE_BOOK_PREFIX)||s.startsWith(LEGACY_MANAGED_PEOPLE_BOOK_PREFIX));
}

export const DOSSIER_FIELDS=Object.freeze([
 // 一、基调与基础身份（全角色卡通用）
 {key:'nickname',label:'昵称/平台ID/熟人称呼',group:'基础身份',placeholder:'如：绰号、网名、熟人对 TA 的称呼'},
 {key:'tone',label:'人物基调',group:'基础身份',placeholder:'1~2 句定住这个人的气质、处境与核心反差'},
 {key:'gender',label:'性别',group:'基础身份',placeholder:'如：女 / 男 / 其他'},
 {key:'age',label:'年龄/年龄段',group:'基础身份',placeholder:'如：21岁 / 二十出头'},
 {key:'identity',label:'职业/身份/所属势力',group:'基础身份',placeholder:'当前活计、身份或所属组织'},
 // 二、背景与生活细节
 {key:'residence',label:'居住环境与随身私物',group:'背景与生活',placeholder:'住处位置、居住条件、房间陈设与随身物件'},
 {key:'lifestyle',label:'生活与开销/日常社交',group:'背景与生活',placeholder:'日常花销、作息、社交圈与生活习惯'},
 {key:'currentStatus',label:'现况与当下急事',group:'背景与生活',placeholder:'眼下正面对的难处、要办的事或最近动向'},
 {key:'anecdotes',label:'轶事与角色痕迹',group:'背景与生活',placeholder:'过往小事、留下的习惯、伤痕或个人印记'},
 // 三、外貌与穿搭
 {key:'appearance',label:'外貌、发型与身材细节',group:'外貌与穿搭',placeholder:'身高体型、五官发型、饰品、声音与标志性特征'},
 {key:'outfit',label:'常穿穿搭与配饰',group:'外貌与穿搭',placeholder:'常穿服饰、当前衣着与随身物品'},
 // 四、角色核心与言行
 {key:'coreTraits',label:'角色核心与性格反差',group:'角色核心',placeholder:'外在表现、内在反差、护短/示弱条件与情绪节奏'},
 {key:'speechStyle',label:'语言风格与分寸',group:'角色核心',placeholder:'语气、口癖、自称、对主角称呼、对外人 vs 熟人差异'},
 {key:'sceneReactions',label:'特定情境典型反应',group:'角色核心',placeholder:'面对试探、误会、被夸或得到明确答复时的典型反应'},
 // 五、关系、底线与写作基准
 {key:'relationshipNotes',label:'关系与推进',group:'关系与约束',placeholder:'与主角及其他人物的关系、态度与推进节奏'},
 {key:'bottomLines',label:'底线与原则',group:'关系与约束',placeholder:'最讨厌的事、绝不妥协的底线'},
 {key:'writingBaseline',label:'写作基准',group:'关系与约束',placeholder:'给 AI 的人物演绎边界、分寸与情绪节奏约束'},
]);

export const SCENE_ADDON_FIELDS=Object.freeze([
 {key:'traits',label:'场景特质与心理反差',placeholder:'特定深度/私密场景下的行为特质、心理反差与事后反应'},
 {key:'history',label:'相关经历',placeholder:'情感与相关过往经历'},
 {key:'bodyDetails',label:'体貌细节与敏感反应',placeholder:'身段细节、标志性印记与敏感反应'},
 {key:'bottomLines',label:'场景底线',placeholder:'特定场景下绝不接受的界线'},
 {key:'baseline',label:'场景写作基准',placeholder:'特定场景下的节奏、氛围与分寸基准'},
]);

const DOSSIER_FIELD_MAP=new Map(DOSSIER_FIELDS.map(f=>[f.key,f]));

function shortHash(text){
 let h=2166136261>>>0;
 const s=String(text||'');
 for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
 return h.toString(16).padStart(8,'0');
}

export function sanitizePlainText(raw,max=300){
 return String(raw??'')
  .replace(/\r\n/g,'\n')
  .replace(/\{\{|\}\}|<%|%>|<\/?(?:script|iframe|style|UpdateVariable|JSONPatch|initvar)\b[^>]*>/gi,' ')
  .replace(/[<>]/g,'')
  .trim()
  .slice(0,max);
}

function normalizeStringList(raw,maxItems=12,maxLen=100){
 const arr=Array.isArray(raw)
  ?raw
  :(typeof raw==='string'?raw.split(/[,，、;；\n]+/):[]);
 const out=[];
 const seen=new Set();
 for(const item of arr){
  const clean=sanitizePlainText(item,maxLen);
  if(!clean||seen.has(clean))continue;
  seen.add(clean);
  out.push(clean);
  if(out.length>=maxItems)break;
 }
 return out;
}

function normalizeQuoteList(raw,maxItems=Infinity,maxLen=Infinity){
 const arr=Array.isArray(raw)
  ?raw
  :(typeof raw==='string'?raw.split(/\n+/).map(s=>s.replace(/^[-•\d.\s]+/,'').trim()).filter(Boolean):[]);
 const out=[];
 const seen=new Set();
 for(const item of arr){
  const clean=sanitizePlainText(item,maxLen);
  if(!clean||seen.has(clean))continue;
  seen.add(clean);
  out.push(clean);
  if(out.length>=maxItems)break;
 }
 return out;
}

function normalizeKeyEvents(raw,maxItems=Infinity){
 const arr=Array.isArray(raw)
  ?raw
  :(typeof raw==='string'?raw.split(/\n+/).map(s=>s.replace(/^[-•\d.\s]+/,'').trim()).filter(Boolean):[]);
 const out=[];
 const seen=new Set();
 for(const item of arr){
  let title='',text='',floor=null;
  if(item&&typeof item==='object'){
   title=sanitizePlainText(item.title||'',Infinity);
   text=sanitizePlainText(item.summary||item.text||item.event||'',Infinity);
   const fl=Number(item.floor);
   if(Number.isFinite(fl)&&fl>=0)floor=Math.floor(fl);
  }else{
   text=sanitizePlainText(item,Infinity);
  }
  const key=title?`${title}:${text}`:text;
  if(!text||seen.has(key))continue;
  seen.add(key);
  const row={summary:text};
  if(title)row.title=title;
  if(floor!==null)row.floor=floor;
  out.push(row);
  if(out.length>=maxItems)break;
 }
 return out;
}

export function normalizeSceneAddon(raw={}){
 const src=raw&&typeof raw==='object'?raw:{};
 const out={};
 for(const f of SCENE_ADDON_FIELDS){
  const v=sanitizePlainText(src[f.key]??'',Infinity);
  if(v)out[f.key]=v;
 }
 const quotes=normalizeQuoteList(src.quotes);
 if(quotes.length)out.quotes=quotes;
 return out;
}

export function normalizePersonDossier(raw={}){
 const src=raw&&typeof raw==='object'?raw:{};
 const out={};
 for(const f of DOSSIER_FIELDS){
  const v=sanitizePlainText(src[f.key]??'',Infinity);
  if(v)out[f.key]=v;
 }
 const tags=normalizeStringList(src.tags,Infinity,36);
 if(tags.length)out.tags=tags;
 const dialogueExamples=normalizeQuoteList(src.dialogueExamples);
 if(dialogueExamples.length)out.dialogueExamples=dialogueExamples;
 const keyEvents=normalizeKeyEvents(src.keyEvents);
 if(keyEvents.length)out.keyEvents=keyEvents;
 const keywords=normalizeStringList(src.keywords,Infinity,40);
 if(keywords.length)out.keywords=keywords;
 const addon=normalizeSceneAddon(src.sceneAddon||{});
 if(Object.keys(addon).length)out.sceneAddon=addon;
 const firstFl=Number(src.firstSeenFloor);
 if(Number.isFinite(firstFl)&&firstFl>=0)out.firstSeenFloor=Math.floor(firstFl);
 const lastFl=Number(src.lastSeenFloor);
 if(Number.isFinite(lastFl)&&lastFl>=0)out.lastSeenFloor=Math.floor(lastFl);
 return out;
}

export function mergePersonDossier(existing={},incoming={},{overwrite=false}={}){
 const base=normalizePersonDossier(existing);
 const inc=normalizePersonDossier(incoming);
 const next={...base};
 for(const f of DOSSIER_FIELDS){
  const v=inc[f.key];
  if(!v)continue;
  if(overwrite||!next[f.key])next[f.key]=v;
 }
 if(inc.tags?.length){
  next.tags=normalizeStringList([...(base.tags||[]),...inc.tags],Infinity,36);
 }
 if(inc.dialogueExamples?.length){
  next.dialogueExamples=normalizeQuoteList([...(base.dialogueExamples||[]),...inc.dialogueExamples]);
 }
 if(inc.keyEvents?.length){
  next.keyEvents=normalizeKeyEvents([...(base.keyEvents||[]),...inc.keyEvents]);
 }
 if(inc.keywords?.length){
  next.keywords=normalizeStringList([...(base.keywords||[]),...inc.keywords],Infinity,40);
 }
 if(inc.sceneAddon&&Object.keys(inc.sceneAddon).length){
  const bAdd=base.sceneAddon||{};
  const mergedAdd={...bAdd};
  for(const f of SCENE_ADDON_FIELDS){
   if(inc.sceneAddon[f.key]&&(overwrite||!mergedAdd[f.key]))mergedAdd[f.key]=inc.sceneAddon[f.key];
  }
  if(inc.sceneAddon.quotes?.length){
   mergedAdd.quotes=normalizeQuoteList([...(bAdd.quotes||[]),...inc.sceneAddon.quotes]);
  }
  if(Object.keys(mergedAdd).length)next.sceneAddon=mergedAdd;
 }
 if(Number.isFinite(inc.firstSeenFloor)){
  next.firstSeenFloor=Number.isFinite(base.firstSeenFloor)
   ?Math.min(base.firstSeenFloor,inc.firstSeenFloor)
   :inc.firstSeenFloor;
 }
 if(Number.isFinite(inc.lastSeenFloor)){
  next.lastSeenFloor=Number.isFinite(base.lastSeenFloor)
   ?Math.max(base.lastSeenFloor,inc.lastSeenFloor)
   :inc.lastSeenFloor;
 }
 return next;
}

export function buildBranchPeopleBookName(scope={}){
 const slug=String(scope.cardName||scope.avatar||'card')
  .replace(/\.png$/i,'')
  .replace(/[\\/:*?"<>|\s]+/g,'_')
  .replace(/^_+|_+$/g,'')
  .slice(0,12)||'card';
 const sig=shortHash([scope.userSpace||'',scope.instanceId||'',scope.rawChatId||'',scope.branchKey||'b.main'].join('|'));
 return `${MANAGED_PEOPLE_BOOK_PREFIX}${slug}_${sig}`;
}

export function mergePeopleEntriesIntoWorldbook(existingBookData,newEntries=[],preserveIds=new Set()){
 const rawEntries=existingBookData?.entries;
 const list=Array.isArray(rawEntries)
  ?rawEntries.filter(Boolean)
  :(rawEntries&&typeof rawEntries==='object'?Object.values(rawEntries).filter(Boolean):[]);
 const kept=list.filter(e=>(e?.owner!=='jinhe-os82'&&e?.extensions?.jinheOwner!=='jinhe-os82')||
  preserveIds.has(e?.extensions?.personId||e?.personId));
 const combined=[];
 let uid=0;
 for(const item of kept){
  combined.push({...structuredClone(item),uid});
  uid++;
 }
 for(const entry of newEntries||[]){
  combined.push({
   uid,
   key:Array.isArray(entry.key)?entry.key:[],
   keysecondary:[],
   comment:String(entry.comment||''),
   content:String(entry.content||''),
   constant:false,
   selective:true,
   order:entry.tier==='scene_addon'?105:100,
   position:0,
   disable:false,
   owner:'jinhe-os82',
   personId:entry.personId,
   extensions:{jinheOwner:'jinhe-os82',personId:entry.personId,tier:entry.tier||'main',source:'jinhe-local-person'},
  });
  uid++;
 }
 const entries={};
 for(const row of combined)entries[String(row.uid)]=row;
 return {entries};
}

export async function syncPeopleToBranchWorldbook({ctx,s,selectedIds,people,edges,fetchImpl,includeSceneAddon=true,isCurrent=()=>true}={}){
 const stale=()=>({ok:false,code:'STALE',error:'会话已切换，已停止同步'});
 if(!isCurrent())return stale();
 const existingBook=String(ctx?.chatMetadata?.world_info||'').trim();
 if(existingBook&&!isManagedPeopleBookName(existingBook)){
  return {
   ok:false,
   code:'EXTERNAL_BOOK_PROTECTED',
   error:`当前聊天已绑定外部世界书「${existingBook}」，为保护原书不直接改绑或覆盖。请使用下方纯文本 JSON 导出或另建增强副本。`,
  };
 }
 const pack=buildPersonWorldbookExport(selectedIds,people,edges,{existingChatBook:existingBook,includeSceneAddon});
 const fn=fetchImpl||(typeof globalThis.fetch==='function'?globalThis.fetch.bind(globalThis):null);
 if(!fn||!ctx?.chatMetadata)return {ok:false,code:'NO_HOST_API',error:'当前环境不支持酒馆世界书写入接口，请使用 JSON 导出。'};
 const headers={
  'Content-Type':'application/json',
  ...(typeof ctx.getRequestHeaders==='function'?(ctx.getRequestHeaders()||{}):{}),
 };
 const scopedName=buildBranchPeopleBookName(s||{});
 if(existingBook && s?.rawChatId && existingBook!==scopedName)
  return {ok:false,code:'OTHER_BRANCH',error:'已绑定的档案书与当前存档或分支不匹配，已保留原书。可以先仅入库或导出。'};
 const bookName=existingBook||scopedName;
 let existingData={entries:{}};
 try{
  const readResp=await fn('/api/worldinfo/get',{method:'POST',headers,body:JSON.stringify({name:bookName})});
  if(readResp?.ok){
   const data=await readResp.json().catch(()=>null);
   if(!data || typeof data!=='object' || !data.entries)throw Error('未能读取已有条目');
   existingData=data;
  }else if(existingBook || readResp?.status!==404)throw Error('读取失败');
 }catch{return {ok:false,code:'READ_FAILED',error:'未能核实原书，已停止写入'};}
 if(!isCurrent()||String(ctx.chatMetadata.world_info||'').trim()!==existingBook)return stale();
 const updatedIds=new Set(pack.entries.map(e=>e.personId));
 const preserveIds=new Set((people||[]).filter(p=>p?.id&&!p.state&&!p.hidden&&!p.blocked&&!updatedIds.has(p.id)).map(p=>p.id));
 const merged=mergePeopleEntriesIntoWorldbook(existingData,pack.entries,preserveIds);
 const prevBook=ctx.chatMetadata.world_info;
 try{
  const writeResp=await fn('/api/worldinfo/edit',{method:'POST',headers,body:JSON.stringify({name:bookName,data:merged})});
  if(!writeResp?.ok)return {ok:false,code:'EDIT_FAILED',error:`写入分支世界书失败（HTTP ${writeResp?.status||'ERR'}）`};
  if(!isCurrent())return stale();
  const verifyResp=await fn('/api/worldinfo/get',{method:'POST',headers,body:JSON.stringify({name:bookName})});
  if(!verifyResp?.ok){
   return {ok:false,code:'READBACK_FAILED',error:'写入后回读世界书失败，已恢复原聊天绑定'};
  }
  const verifiedData=await verifyResp.json().catch(()=>null);
  const savedEntries=verifiedData?.entries?Object.values(verifiedData.entries):[];
  if(!isCurrent()||ctx.chatMetadata.world_info!==prevBook)return stale();
  const allPresent=pack.entries.every(e=>savedEntries.some(item=>
   (item?.extensions?.personId||item?.personId)===e.personId && item.content===e.content));
  if(!allPresent){
   return {ok:false,code:'READBACK_MISMATCH',error:'世界书回读核对缺少目标人物条目，已恢复原聊天绑定'};
  }
  ctx.chatMetadata.world_info=bookName;
  if(typeof ctx.saveMetadata==='function')await ctx.saveMetadata();
  return {ok:true,bookName,count:pack.entries.length,verified:true};
 }catch(err){
  if(isCurrent()&&ctx.chatMetadata.world_info===bookName)ctx.chatMetadata.world_info=prevBook;
  return {ok:false,code:'SYNC_ERROR',error:err?.message||'分支世界书同步异常，已恢复原绑定'};
 }
}

export function activePeople(people){
 const names=new Map([['self','我']]);
 for(const p of people)if(!p.state)names.set(p.id,p.name+' · '+p.id.slice(-5));
 return names;
}

export function relate(people,edges,fromId,toId,label,value,extra={}){
 const names=activePeople(people);
 if(!names.has(fromId)||!names.has(toId)||fromId===toId)throw Error('请选择两个不同的可见人物');
 if(!label.trim()||!Number.isFinite(value)||value<0||value>100)throw Error('请填写关系和 0 至 100 的信任值');
 const dimensions={trust:value};
 if(extra&&Number.isFinite(extra.intimacy)&&extra.intimacy>=0&&extra.intimacy<=100){
  dimensions.intimacy=extra.intimacy;
 }
 const {relation:after}=normalizeDirectedRelation({
  fromId,toId,label,dimensions,
  source:typeof extra?.source==='string'&&extra.source.trim()?extra.source.trim().slice(0,40):'玩家设置',
 });
 const before=edges.find(x=>x.id===after.id);
 return {before,after,next:[...edges.filter(x=>x.id!==after.id),after]};
}

export function relateBoth(people,edges,aId,bId,ab,ba){
 const first=relate(people,edges,aId,bId,ab.label,ab.trust,{intimacy:ab.intimacy});
 const second=relate(people,first.next,bId,aId,ba.label,ba.trust,{intimacy:ba.intimacy});
 return {first,second,next:second.next};
}

export function updatePersonProfile(people,id,patch,{unlockBase=false}={}){
 const target=people.find(x=>x.id===id);
 if(!target)throw Error('未找到该人物');
 const name=sanitizePlainText(patch.name??target.name,40);
 if(!name)throw Error('名字不能为空');
 const role=PERSON_ROLES.includes(patch.role)?patch.role:(PERSON_ROLES.includes(target.role)?target.role:'认识的人');
 const note=sanitizePlainText(patch.note??target.note,Infinity);
 const originNext=patch.origin!==undefined?sanitizePlainText(patch.origin,Infinity):(target.origin||'');
 const pastNext=patch.past!==undefined?sanitizePlainText(patch.past,Infinity):(target.past||'');
 const baseLocked=target.baseLocked!==false;
 const baseChanged=originNext!==(target.origin||'')||pastNext!==(target.past||'');
 if(baseLocked&&baseChanged&&!unlockBase)throw Error('基础出身与既往经历已锁定，请先解锁再修改');
 const incomingAliases=patch.aliases!==undefined?normalizeStringList(patch.aliases,Infinity,40):(target.aliases||[]);
 const aliases=[...new Set([...incomingAliases,...(target.name&&target.name!==name?[target.name]:[])])];
 const blocked=patch.blocked!==undefined?Boolean(patch.blocked):Boolean(target.blocked);
 const dossier=patch.dossier!==undefined
  ?normalizePersonDossier(patch.dossier)
  :(target.dossier?normalizePersonDossier(target.dossier):undefined);
 const after={
  ...target,
  name,
  role,
  note,
  origin:originNext,
  past:pastNext,
  baseLocked:patch.baseLocked!==undefined?Boolean(patch.baseLocked):baseLocked,
  blocked,
  aliases,
  ...(dossier&&Object.keys(dossier).length?{dossier}:{}),
 };
 return {before:target,after,next:people.map(x=>x.id===id?after:x)};
}

function indentBlock(text,spaces=4){
 const pad=' '.repeat(spaces);
 return String(text||'').split('\n').map(l=>pad+l).join('\n');
}

export function buildPersonWorldbookEntry(person,edges,people,{owner='jinhe-os82'}={}){
 if(!person||!person.id||person.state)throw Error('仅支持导出当前可见人物');
 const names=activePeople(people);
 const rels=(edges||[])
  .filter(e=>e.fromId===person.id&&names.has(e.toId))
  .map(e=>{
   const dim=e.dimensions||{};
   const parts=[`信任 ${dim.trust??'未知'}`];
   if(Number.isFinite(dim.intimacy))parts.push(`亲密 ${dim.intimacy}`);
   return `对 ${sanitizePlainText(names.get(e.toId),40)}：${sanitizePlainText(e.label,30)}（${parts.join('，')}）`;
  });
 const d=normalizePersonDossier(person.dossier||{});
 const cleanName=sanitizePlainText(person.name,40);
 const cleanAliases=(person.aliases||[]).map(x=>sanitizePlainText(x,40)).filter(Boolean);
 const keys=[cleanName,...cleanAliases,...(d.keywords||[])].filter(Boolean);
 const nicknameStr=d.nickname||(cleanAliases.length?cleanAliases.join('、'):'');

 const lines=[
  '使用说明: 本文件为角色内化参考，供AI理解角色使用。所有设定条目应转化为角色的行为、语言、思维方式与情绪节奏，不得在正文叙述或对话中直接点出、复述或暗示设定本身。设定是理解的底层，不是写作的输出。',
  '',
  `character: ${cleanName}`,
  nicknameStr?`nickname: ${nicknameStr}`:'',
  (d.tone||person.note)?`基调: ${d.tone||sanitizePlainText(person.note,Infinity)}`:'',
 ];

 // 核心身份
 const coreIdLines=[
  d.gender?`  性别: ${d.gender}`:'',
  d.age?`  年龄: ${d.age}`:'',
  d.identity?`  职业: ${d.identity}`:'',
  `  关系分组: ${PERSON_ROLES.includes(person.role)?person.role:'认识的人'}`,
  d.tags?.length?`  标签: [${d.tags.join(', ')}]`:'',
 ].filter(Boolean);
 if(coreIdLines.length){
  lines.push('核心身份:');
  lines.push(...coreIdLines);
 }

 // 背景（出身 / 居住 / 生活与开销 / 现况 / 关键经历 / 轶事）
 const bgLines=[];
 if(person.origin)bgLines.push('  出身: |\n'+indentBlock(sanitizePlainText(person.origin,Infinity),4));
 if(d.residence)bgLines.push('  居住: |\n'+indentBlock(d.residence,4));
 if(d.lifestyle)bgLines.push('  生活与开销: |\n'+indentBlock(d.lifestyle,4));
 if(d.currentStatus)bgLines.push('  现况: |\n'+indentBlock(d.currentStatus,4));
 if(person.past)bgLines.push('  既往经历: |\n'+indentBlock(sanitizePlainText(person.past,Infinity),4));
 if(d.keyEvents?.length){
  bgLines.push('  关键经历:');
  for(const ev of d.keyEvents){
   const head=ev.title?ev.title:(ev.floor!==undefined?`楼层#${ev.floor}`:'剧情节点');
   bgLines.push(`    - ${head}: ${ev.summary}`);
  }
 }
 if(d.anecdotes)bgLines.push('  角色痕迹与轶事: |\n'+indentBlock(d.anecdotes,4));
 if(bgLines.length){
  lines.push('背景:');
  lines.push(...bgLines);
 }

 // 外貌与穿搭
 const appearParts=[d.appearance,d.outfit?`穿搭：${d.outfit}`:''].filter(Boolean);
 if(appearParts.length){
  lines.push('外貌: |\n'+indentBlock(appearParts.join('\n'),2));
 }

 // 角色核心（性格 / 语言与分寸 / 特定情境反应）
 const coreLines=[
  d.coreTraits?`  核心特质与反差: ${d.coreTraits}`:'',
  d.speechStyle?`  语言与分寸: ${d.speechStyle}`:'',
  d.sceneReactions?`  特定情境反应: ${d.sceneReactions}`:'',
 ].filter(Boolean);
 if(coreLines.length){
  lines.push('角色核心:');
  lines.push(...coreLines);
 }

 // 对话示例
 if(d.dialogueExamples?.length){
  lines.push('对话示例:');
  for(const q of d.dialogueExamples)lines.push(`  - "${q}"`);
 }

 // 关系与推进
 const relLines=[
  person.note&&d.tone?`  人物印象: ${sanitizePlainText(person.note,Infinity)}`:'',
  d.relationshipNotes?`  关系脉络: ${d.relationshipNotes}`:'',
  rels.length?`  已知单向关系: ${rels.join('；')}`:'',
 ].filter(Boolean);
 if(relLines.length){
  lines.push('关系与推进:');
  lines.push(...relLines);
 }

 // 底线与写作基准
 if(d.bottomLines){
  lines.push('底线:');
  for(const item of d.bottomLines.split(/[；;\n]+/).map(s=>s.trim()).filter(Boolean)){
   lines.push(`  - ${item}`);
  }
 }
 if(d.writingBaseline){
  lines.push('写作基准: |\n'+indentBlock(d.writingBaseline,2));
 }

 return {
  uid:`jinhe-person-${person.id}`,
  owner,
  personId:person.id,
  tier:'main',
  source:'jinhe-local-person',
  comment:`[人物档案·主档] ${cleanName}`,
  key:[...new Set(keys)],
  selective:true,
  constant:false,
  disable:false,
  content:lines.filter(x=>x!==undefined&&x!=='').join('\n'),
 };
}

export function buildPersonSceneAddonEntry(person,{owner='jinhe-os82'}={}){
 if(!person||!person.id||person.state)return null;
 const d=normalizePersonDossier(person.dossier||{});
 const add=d.sceneAddon||{};
 if(!Object.keys(add).length)return null;
 const cleanName=sanitizePlainText(person.name,40);
 const cleanAliases=(person.aliases||[]).map(x=>sanitizePlainText(x,40)).filter(Boolean);
 const keys=[cleanName,...cleanAliases,...(d.keywords||[])].filter(Boolean);
 const lines=[
  `character: ${cleanName}`,
  'scene_addon_profile:',
  add.traits?`  特质: ${add.traits}`:'',
  add.history?`  经历: ${add.history}`:'',
  add.bodyDetails?`  体貌: ${add.bodyDetails}`:'',
 ];
 if(add.quotes?.length){
  lines.push('  语料:');
  for(const q of add.quotes)lines.push(`    - "${q}"`);
 }
 if(add.bottomLines){
  lines.push('  底线:');
  for(const item of add.bottomLines.split(/[；;\n]+/).map(s=>s.trim()).filter(Boolean)){
   lines.push(`    - ${item}`);
  }
 }
 if(add.baseline){
  lines.push(`  基准: ${add.baseline}`);
 }
 return {
  uid:`jinhe-person-${person.id}-addon`,
  owner,
  personId:person.id,
  tier:'scene_addon',
  source:'jinhe-local-person',
  comment:`[人物档案·附加档] ${cleanName}`,
  key:[...new Set(keys)],
  selective:true,
  constant:false,
  disable:false,
  content:lines.filter(Boolean).join('\n'),
 };
}

export function buildPersonWorldbookExport(selectedIds,people,edges,{existingChatBook='',includeSceneAddon=true}={}){
 const ids=new Set(selectedIds||[]);
 const picked=(people||[]).filter(p=>ids.has(p.id)&&!p.state);
 if(!picked.length)throw Error('请先勾选至少一位可见人物');
 const existing=String(existingChatBook||'').trim();
 const isExternal=Boolean(existing)&&!isManagedPeopleBookName(existing);
 const entries=[];
 for(const p of picked){
  entries.push(buildPersonWorldbookEntry(p,edges,people));
  if(includeSceneAddon){
   const addonEntry=buildPersonSceneAddonEntry(p);
   if(addonEntry)entries.push(addonEntry);
  }
 }
 return {
  format:'jinhe.worldbook.people',
  version:2,
  existingChatBook:existing,
  externalBookBlocked:isExternal,
  notice:isExternal
   ?`当前聊天已绑定外部世界书「${existing}」，为保护原书不直接改写，请仅导出 JSON 供手动审阅或用于增强副本。`
   :'包含本次勾选可见人物的完整档案条目（主档 + 独立场景附加档），适用所有角色卡，已转义宏与脚本标签，不改动共享原书。',
  entries,
 };
}

export function parseAiPersonDraft(raw){
 const cleaned=String(raw??'').trim().replace(/^`{3}(?:json)?\s*|`{3}$/gi,'');
 const parsed=JSON.parse(cleaned);
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('人物草案格式无效');
 const allowed=['name','role','note','origin','past'];
 if(Object.keys(parsed).some(k=>!allowed.includes(k)))throw Error('人物草案包含未允许字段');
 const name=sanitizePlainText(parsed.name,40);
 if(!name)throw Error('草案缺少人物名');
 return {
  name,
  role:PERSON_ROLES.includes(parsed.role)?parsed.role:'认识的人',
  note:sanitizePlainText(parsed.note,Infinity)||'未知',
  origin:sanitizePlainText(parsed.origin,Infinity)||'未知',
  past:sanitizePlainText(parsed.past,Infinity)||'未知',
  aiSuggested:true,
 };
}

export function hasDossierContent(person){
 const d=normalizePersonDossier(person?.dossier||{});
 return Object.keys(d).length>0;
}

export function getDossierFieldMeta(key){
 return DOSSIER_FIELD_MAP.get(key)||null;
}
