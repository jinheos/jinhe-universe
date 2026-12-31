export const OS82_SHARE_PROMPT_KEY='jinhe_os82_shared_events';

function isLiveFloorRef(ref,chat){
 if(!ref||!ref.floor)return true;
 if(!Array.isArray(chat))return false;
 const msg=chat[ref.floor-1];
 if(!msg||msg.is_system)return false;
 if(ref.sendDate!==undefined&&msg.send_date!==ref.sendDate)return false;
 if(ref.swipeId!==undefined&&msg.swipe_id!==ref.swipeId)return false;
 if(ref.snippet&&!String(msg.mes||'').includes(ref.snippet))return false;
 return true;
}

export function resolveOs82SharedPrompt({sess,integrity='',chat=[],storage=globalThis.localStorage}={}){
 const identity=[sess?.userSpace,sess?.instanceId,sess?.rawChatId,sess?.branchKey];
 if(!sess||sess.isGroup||sess.blocked||!sess.answerKey||!sess.avatar||identity.some(x=>typeof x!=='string'||!x.trim()))return '';
 const key='jh82.control.'+JSON.stringify([...identity,sess.cardId||'',integrity||'']);
 let local=null;
 try{
  const raw=storage?.getItem?.(key);
  if(!raw)return '';
  local=JSON.parse(raw);
 }catch{return '';}
 const bridge=local?.shareBridge;
 if(!bridge||bridge.enabled!==true)return '';
 const allow=new Set(Array.isArray(bridge.allowedIds)?bridge.allowedIds:[]);
 if(!allow.size)return '';
 const cap=[750,1400,2400].includes(Number(bridge.budget))?Number(bridge.budget):750;
 const audience=String(bridge.audience||'').trim();
 const lines=[];
 let used=0;
 for(const r of Array.isArray(local.events)?local.events:[]){
  if(!r||!r.id||!allow.has(r.id))continue;
  if(r.kind==='已撤销'||r.kind==='计划')continue;
  if(!isLiveFloorRef(r.ref,chat))continue;
  if(audience&&r.who&&!String(r.who).includes(audience))continue;
  const prefix=[r.time,r.place,r.who].filter(Boolean).join(' · ');
  const line=(prefix?`[${prefix}] `:'')+String(r.text||'').replace(/[<>{}]/g,'').trim();
  if(!line||used+line.length+1>cap)continue;
  lines.push(line);
  used+=line.length+1;
 }
 return lines.length?'[金河本档已授权手记摘要 · 仅本存档]\n'+lines.join('\n'):'';
}

export function createAppRegistry(scope,open,installed){
 const entries=new Map();
 const current=id=>{
   const item=entries.get(id);
   if(!item||!item.key||item.key!==scope()||!installed(item.owner))throw Error('此入口未在本卡注册');
   return item;
 };
 return Object.freeze({
  version:1,
  register(owner,def){
   const key=scope();
   if(!key||typeof owner!=='string'||!/^[a-z][a-z0-9_-]{1,49}$/i.test(owner)||!installed(owner)||
    !def||Object.keys(def).some(k=>!['id','name','route'].includes(k))||typeof def.id!=='string'||!def.id.startsWith(owner+'.')||
    !/^[a-z0-9_-]+\.[a-z0-9_-]{1,40}$/i.test(def.id)||typeof def.name!=='string'||!def.name.trim()||def.name.length>32||
    !['edit','people','events','studio','play','catalog'].includes(def.route)||entries.has(def.id))throw Error('扩展入口未授权、重复或格式不支持');
   const {id,name,route}=def;
   const item={owner,key,id,name,route};entries.set(id,item);
   return Object.freeze({unregister:()=>entries.get(id)===item&&entries.delete(id)});
  },
  list:()=>Array.from(entries.values()).filter(x=>x.key===scope()&&installed(x.owner)).map(({name,id})=>({name,id})),
  open:id=>open(current(id).route),
  reset:()=>entries.clear()
 });
}
