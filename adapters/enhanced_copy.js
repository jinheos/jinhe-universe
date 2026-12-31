import {createLobbyCardHost} from './lobby_card_host.js';
import {sha256Hex,utf8ToBytes} from '../core/protocol_v1.js';

const hash=obj=>sha256Hex(utf8ToBytes(JSON.stringify(obj)));
import {describeModules, moduleRecords} from '../core/copy_modules.js';
function check(ok,message){if(!ok)throw Error(message);}
export const taskRecords = messages => moduleRecords(messages, 'quests');
const activeScopes=new Set();

export function createInstaller({host,valid,store=localStorage,scope,fetchImpl=globalThis.fetch,locks=globalThis.navigator?.locks}){
 const adapter=createLobbyCardHost({getSTContext:host,fetchImpl});
 const ctx=host(),src=ctx.characters[ctx.characterId]?.avatar;
 const key='jh8.copy.'+JSON.stringify(scope);
 const lockKey='jh8.copy.lock.'+JSON.stringify(scope);
 const assertLive=()=>check(valid()&&host().characters[host().characterId]?.avatar===src,'会话已变化，已停止');
 const status=()=>JSON.parse(store.getItem(key)||'null');
 const persist=job=>store.setItem(key,JSON.stringify(job));
 async function post(route,data){
  assertLive();
  const resp=await fetchImpl('/api/'+route,{method:'POST',headers:{...host().getRequestHeaders(),'Content-Type':'application/json'},body:JSON.stringify(data)});
  check(resp.ok,'酒馆未能完成操作，请重新核对');return resp.json();
 }
 async function read(avatar){
  const r=await post('characters/get',{avatar_url:avatar});
  check(r.avatar===avatar&&r.data,'未能定位指定卡片');return r.data;
 }
 const external=async name=>{
  const r=await adapter.loadWorldbook({bookName:name});
  check(r.ok&&r.source==='standalone','原世界书不可用，停止复制');
  return r.rawData;
 };
 const tryExternal=async name=>{
  const r=await adapter.loadWorldbook({bookName:name});
  return r.ok&&r.source==='standalone'?r.rawData:null;
 };
 async function plan(ids = status()?.modules){
  const data=await read(src),world=data.extensions?.world;
  check(!data.extensions?.jh8Copy,'请从原件管理已有副本');
  const book=world?await external(world):data.character_book;
  check(!world||Object.keys(book.entries||{}).length>0,'无法区分空世界书与失效绑定，请先检查');
  const embedded=!!book&&!world;
  check(!embedded||Array.isArray(book.entries),'暂不支持这种内嵌世界书');
  const fingerprint=await hash([data,book]);
  return {fingerprint,book,embedded,world:world||'',title:data.name,entries:Object.keys(book?.entries||{}).length,
   scripts:data.extensions?.tavern_helper?.scripts?.length||0,regex:data.extensions?.regex_scripts?.length||0,
   ...describeModules(ids)};
 }
 async function patch(job,fields){
  assertLive();
  const rows=host().characters, idx=rows.findIndex(c=>c.avatar===job.avatar);
  check(idx>=0 && rows.filter(c=>c.avatar===job.avatar).length===1&&job.avatar!==src,'副本不存在或身份不明确');
  const r=await adapter.updateCharacterFields({characterIndex:String(idx),avatar:job.avatar,patch:fields});
  check(r.ok,r.error);
 }
 const run=async (expected,action,ids)=>{
  assertLive();
  const prior=status();
  const p=await plan(action==='remove'?prior?.modules:ids);
  const {content,modules,titleText}=p;
  check(p.fingerprint===expected,'原件已更新，请重新预览');
  let job=status();
  if(!job){
   check(action==='install','找不到本机安装记录');
   const id=crypto.randomUUID();
   job={id,src,fingerprint:expected,name:'金河任务簿-'+id,step:'复制待核对',version:1};
   persist(job);
   const res=await adapter.duplicateCharacterWithPatch({characterIndex:String(ctx.characterId),avatar:src});
   check(res.ok,res.error);
   job.avatar=res.newAvatar;job.step='副本已复制';persist(job);
  }
  check(job.avatar&&job.avatar!==src&&job.src===src,'复制结果不确定，请先核对副本，避免重复创建');
  check(job.fingerprint===expected,'原件已改动，保留副本待核对');
  const before=await read(job.avatar);
  const marker=before.extensions?.jh8Copy;
  check(!marker||marker.id===job.id,'副本标识已变更');
  if(job.step==='完成'||job.step==='已卸载')check(marker?.id===job.id,'安装标记丢失');
  check(!marker||p.embedded||before.extensions.world===job.name,'世界书绑定已改变');
  if(!marker){
   const sourceData=await read(src);
   check((await hash(before))===(await hash(sourceData)),'副本与原卡已有差异，暂停改写');
  }
  const enabled=action!=='remove';
  const data=p.embedded?before.character_book:await tryExternal(job.name);
  const records=Object.values(data?.entries||{});
  const idOf=r=>r?.extensions?.jh8Install;
  const managed=records.filter(r=>idOf(r)===job.id);
  check(managed.length<=1,'发现重复安装条目');
  if(!p.embedded){
   check(!host().characters.some(c=>c.avatar!==job.avatar&&c.data?.extensions?.world===job.name),'另有卡片绑定此书，不改动');
   check(!records.length||managed.length,'世界书归属不明');
  }
  if(managed.length){
   const row=managed[0];
   const digest=await hash(row);
   const previous=describeModules(job.modules);
   const known=job.entryHash ? digest===job.entryHash : row.content===previous.content && row.extensions.jh8Module===previous.modules[0];
   check((row.uid??row.id)===job.uid && (known || digest===job.pendingHash),'检测到手工修改，暂停覆盖');
  }else check(!marker,'托管条目缺失，保留当前版本');
  const rows=structuredClone((p.embedded||managed.length)?records:Object.values(p.book?.entries||{}));
  const uid=job.uid??(1+Math.max(-1,...rows.map(r=>Number(r.uid??r.id)||0)));
  job.uid=uid;
  const row=rows.find(r=>idOf(r)===job.id)||{
   id:uid,uid,key:[],keys:[],keysecondary:[],secondary_keys:[],constant:true,position:p.embedded?'before_char':0,
   order:101,insertion_order:101,depth:4,comment:'金河 · 任务簿',content,extensions:{jh8Install:job.id,jh8Module:'quests'}
  };
  row.comment='金河 · '+titleText;
  row.content=content;
  row.extensions.jh8Module=modules[0];
  row.extensions.jh8Modules=modules;
  row.disable=!enabled;row.enabled=enabled;
  if(!managed.length)rows.push(row);
  job.pendingHash=await hash(row);
  job.step='等待写入';persist(job);
  const ext={...(before.extensions&&typeof before.extensions==='object'?before.extensions:{}),jh8Copy:{id:job.id,version:1,active:enabled,modules}};
  const fields={extensions:ext};
  if(!marker)fields.name=p.title+' · 增强副本';
  if(p.embedded)fields.character_book={...before.character_book,entries:rows};
  else{
   const saved=await adapter.saveWorldbook({bookName:job.name,rawData:managed.length?data:(p.book||{entries:{}}),entries:rows});
   check(saved.ok,saved.error);
   ext.world=job.name;
  }
  await patch(job,fields);
  const after=await read(job.avatar);
  check(after.extensions?.jh8Copy?.id===job.id&&after.extensions.jh8Copy.active===enabled&&JSON.stringify(after.extensions.jh8Copy.modules)===JSON.stringify(modules),'未能验证副本标记');
  check(p.embedded||after.extensions?.world===job.name,'副本没有绑定独立世界书');
  const verified=p.embedded?after.character_book:await external(job.name);
  const found=Object.values(verified.entries).find(r=>idOf(r)===job.id);
  check(found?.content===content&&found.disable===!enabled && (found.uid??found.id)===uid,'未能验证记录簿条目');
  check((await plan()).fingerprint===expected,'原件已变化，请核对');
  job.modules=modules;job.entryHash=await hash(found);job.step=enabled?'完成':'已卸载';persist(job);
  return job;
 };
 return {plan,status,apply:async(expected,action='install',ids)=>{
  if(locks?.request){
   return locks.request(key,{ifAvailable:true},lock=>{check(lock,'另一页正在操作');return run(expected,action,ids);});
  }
  // 非安全上下文（如局域网 HTTP 手机访问酒馆）降级为同源租约锁 + 本页互斥
  check(!activeScopes.has(lockKey),'另一页正在操作');
  const now=Date.now();
  const prev=JSON.parse(store.getItem(lockKey)||'null');
  check(!prev||now-Number(prev.ts||0)>30000,'另一页正在操作');
  const token=crypto.randomUUID();
  activeScopes.add(lockKey);
  store.setItem(lockKey,JSON.stringify({token,ts:now}));
  try{
   const cur=JSON.parse(store.getItem(lockKey)||'null');
   check(cur?.token===token,'另一页正在操作');
   return await run(expected,action,ids);
  }finally{
   activeScopes.delete(lockKey);
   const cur=JSON.parse(store.getItem(lockKey)||'null');
   if(cur?.token===token)store.removeItem(lockKey);
  }
 }};
}
