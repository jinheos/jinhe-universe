import {checkAdapterData,PACK_MAX_BYTES} from './pack_workshop.js';
import {skins,domains} from './universal_var_bridge.js';
import {createStoredZip,crc32} from './zip_pack.js';

export const allowed=['reading','actors','portrait','notes','device','places','home','apps'];
function need(v,msg='不支持的适配包字段'){if(!v)throw Error(msg);}
function keys(v,list){
 need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>list.includes(k)));
}
function safe(v){return typeof v==='string'&&v.trim()&&v.length<=60&&!/[<>\x00-\x1f]|javascript:|https?:|[\\/]|@|__proto__|constructor|prototype|secret|password|token|密钥|隐私|私密|隐藏|未公开/i.test(v);}
export function validateAdapter(text){
 const p=checkAdapterData(text);
 keys(p,['format','protocolVersion','packId','packVersion','title','target','appearance','features','bindings','network','pages','author']);
 need(p.format==='jinhe.adapter'&&p.protocolVersion===1,'版本不兼容，继续使用原卡');
 need(typeof p.packId==='string'&&/^[a-z][a-z0-9_.-]{1,63}$/.test(p.packId)&&!/^jinhe(?:\.|$)/.test(p.packId),'请使用作者独有的包名');
 need(Number.isSafeInteger(p.packVersion)&&p.packVersion>=1&&safe(p.title)&&(!p.author||safe(p.author)));
 need(p.network==='off','适配包不能自行联网');
 if(p.target){keys(p.target,['definitionId']);need(safe(p.target.definitionId));}
 keys(p.appearance,['genre','deviceLabel']);
 need(Object.hasOwn(skins,p.appearance.genre)&&(!p.appearance.deviceLabel||safe(p.appearance.deviceLabel)));
 need(Array.isArray(p.features)&&p.features.length<=allowed.length&&new Set(p.features).size===p.features.length&&p.features.every(x=>allowed.includes(x)));
 need(Array.isArray(p.bindings)&&p.bindings.length<=128);
 const seen=new Set();
 for(const b of p.bindings){
  keys(b,['domain','path','type','access']);
  need(Object.hasOwn(domains,b.domain)&&b.access==='read'&&['number','string','object'].includes(b.type));
  need(Array.isArray(b.path)&&b.path.length>0&&b.path.length<=6&&b.path.every(k=>safe(k)||k==='{{user}}'||k==='<user>'));
  const k=JSON.stringify(b.path);need(!seen.has(k),'同一位置只能绑定一次');seen.add(k);
 }
 if(p.pages!==undefined){
  need(Array.isArray(p.pages)&&p.pages.length<=8);
  for(const page of p.pages){
   keys(page,['title','domain','when','action','image']);
   need(safe(page.title)&&Object.hasOwn(domains,page.domain)&&(!page.when||Object.hasOwn(domains,page.when)));
   need(!page.action||['notes','places','actors'].includes(page.action)&&p.features.includes(page.action));
   need(!page.image||typeof page.image==='string'&&/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(page.image));
  }
 }
 return p;
}
// 仅支持本插件导出的单文件、不压缩的 ZIP。无磁盘解包。
export const toZip=p=>createStoredZip([{name:'adapter.json',data:JSON.stringify(validateAdapter(JSON.stringify(p)))}]);
export function fromZip(bytes){
 need(bytes instanceof Uint8Array&&bytes.length<=PACK_MAX_BYTES+256&&bytes.length>100);
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u=i=>dv.getUint32(i,true),s=i=>dv.getUint16(i,true);
 const end=bytes.length-22,cd=u(end+16);
 need(u(end)===0x06054b50&&s(end+4)===0&&s(end+6)===0&&s(end+8)===1&&s(end+10)===1&&s(end+20)===0);
 need(cd+58===end&&u(end+12)===58&&u(0)===0x04034b50&&u(cd)===0x02014b50&&u(cd+42)===0);
 need(s(26)===12&&s(28)===0&&s(cd+28)===12&&s(cd+30)===0&&s(cd+32)===0);
 need((s(6)&~2048)===0&&s(6)===s(cd+8)&&s(8)===0&&s(cd+10)===0);
 const decoder=new TextDecoder('utf-8',{fatal:true});
 for(const pos of [30,cd+46])need(decoder.decode(bytes.subarray(pos,pos+12))==='adapter.json');
 const data=bytes.subarray(42,cd);
 need(data.length<=PACK_MAX_BYTES&&[18,22,cd+20,cd+24].every(i=>u(i)===data.length)&&u(14)===crc32(data)&&u(14)===u(cd+16));
 return validateAdapter(decoder.decode(data));
}
export function planAdapter(prefs,pack){
 const last=prefs.pack;
 if(last&&last.packId===pack.packId){
  need(last.author===pack.author,'同名包来自不同作者，请先停用旧包');
  need(last.packVersion<=pack.packVersion,'请用回退功能恢复旧版');
 }
 const same=last?.packId===pack.packId;
 return {enabled:true,genre:same&&prefs.genre&&prefs.genre!==last.appearance.genre?prefs.genre:pack.appearance.genre,
  features:same&&prefs.features&&JSON.stringify(prefs.features)!==JSON.stringify(last.features)?[...prefs.features]:pack.features,
  pack,choices:{...prefs.choices}};
}

// v1 stays unchanged. Collections are optional JSON, always validated before preview.
export const views={list:'列表',cards:'卡片',shelf:'书架'};
export const operations={search:'只搜索',note:'摘录到手记',draft:'准备文字草稿'};
export const sources={inventory:'背包',equipment:'装备',quests:'委托',place:'当前地点',skills:'技能',actors:'人物',notes:'本档手记',places:'本档标记'};
export function validatePage(page){
 keys(page,['title','source','view','action','filter']);
 need(safe(page.title)&&Object.hasOwn(sources,page.source)&&Object.hasOwn(views,page.view)&&Object.hasOwn(operations,page.action),'请选择可用的页面、来源和操作');
 need(page.filter===undefined||page.filter===''||safe(page.filter),'请缩短搜索词，移除网址和隐私字段');
 return page;
}
export function parseBundle(text){
 const data=checkAdapterData(text);
 if(data?.format!=='jinhe.collection')return {adapter:validateAdapter(text)};
 keys(data,['format','protocolVersion','adapter','places','contacts','pages']);
 need(data.protocolVersion===1,'暂不支持这个合集版本');
 const adapter=validateAdapter(JSON.stringify(data.adapter));
 const {places=[],contacts=[],pages=[]}=data;
 for(const [rows,isPlace] of [[places,true],[contacts,false]]){
  need(Array.isArray(rows)&&rows.length<=16,'每类模板最多 16 条');
  for(const r of rows){
   keys(r,isPlace?['name','kind']:['name','role']);
   need(safe(r.name)&&r.name.length<=14&&r.name.trim()===r.name);
   if(isPlace)need(['town','home','shop','sect','wild','water'].includes(r.kind));
   else need(r.role===undefined||safe(r.role)&&r.role.length<=24);
  }
 }
 need(Array.isArray(pages)&&pages.length<=8);
 pages.forEach(validatePage);
 return {adapter,places,contacts,pages};
}
export function planBundle(prefs,{adapter,places=[],contacts=[],pages=[]}){
 const counts={added:0,conflicts:0,ignored:0};
 const base=prefs.pack?.packId===adapter.packId?prefs.installBase:null;
 const next={...planAdapter(prefs,adapter),installBase:{}};
 for(const [key,rows] of Object.entries({aiPlaces:places,aiContacts:contacts,customPages:pages})){
  const field=key==='customPages'?'title':'name';
  const out=[...(prefs[key]||[])], seen=new Set();
  const incoming=next.installBase[key]=[];
  for(const row of rows){
   const id=row[field];
   if(seen.has(id)){counts.ignored++;continue;}
   seen.add(id);incoming.push({...row});
   const idx=out.findIndex(x=>x[field]===id);
   const before=base?.[key]?.find(x=>x[field]===id);
   if(idx<0&&!before){out.push(row);counts.added++;continue;}
   if(JSON.stringify(out[idx])===JSON.stringify(row))continue;
   if(idx<0||!before||JSON.stringify(before)!==JSON.stringify(out[idx])){counts.conflicts++;continue;}
   out[idx]=row;counts.added++;
  }
  next[key]=out;
 }
 return {next,counts};
}
export const prior=p=>({enabled:p.enabled,genre:p.genre||'auto',features:p.features||[],choices:p.choices||{},
 installBase:p.installBase||null,pack:p.pack||null,aiPlaces:p.aiPlaces||[],aiContacts:p.aiContacts||[],customPages:p.customPages||[]});
export function pageRows(page,selected,local,active){
 const src=page.source;
 const feature=({notes:'notes',places:'places',place:'places',actors:'actors',skills:'reading'})[src]||'apps';
 if(!active('apps')||!active(feature))return null;
 if(src==='notes')return (local.notes||[]).map(n=>n.text);
 if(src==='places')return local.places||[];
 return (selected[src]||[]).flatMap(r=>r.entries?.length?r.entries.map(x=>x.name):[String(r.value)]);
}
