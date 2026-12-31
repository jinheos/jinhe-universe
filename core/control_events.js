import {classifyWorldbookEntry,makeEntryKey} from './phone_worldbook_context.js';

export const SUMMARY_BUDGETS=Object.freeze([750,1400,2400]);

export const FLOOR_ENHANCEMENTS=Object.freeze([
 {id:'bubbles',label:'对话气泡（仅渲染可见正文，原卡自带时自动避让）'},
 {id:'actions',label:'行动选项（旧楼折叠，仅追加草稿不自动发送）'},
 {id:'dice',label:'本档试掷（按事件号保存，重绘绝不重掷）'},
 {id:'varDiff',label:'变量变化提示（保留删楼恢复预览）'},
 {id:'events',label:'近期事件一键收藏（与提示词分开控制）'},
]);

export function normalizeFloorToggles(raw){
 const out={};
 for(const item of FLOOR_ENHANCEMENTS){
  out[item.id]=raw&&typeof raw[item.id]==='boolean'?raw[item.id]:true;
 }
 return out;
}

export function foldEvents(rows){
 if(rows.length<=20)return [];
 const recent=[...rows].reverse();
 const keep=new Set();
 const take=(source,n)=>{for(const row of source){if(n<=0)break;if(!keep.has(row.id)){keep.add(row.id);n--;}}};
 take(recent,4);
 take(recent.filter(r=>r.kind==='重要'),2);
 take(recent.filter(r=>r.kind==='关系变化'),2);
 take(recent.filter(r=>r.kind==='计划'),1);
 take(recent.filter(r=>['计划','置顶'].includes(r.kind)),Infinity);
 take(recent,9-keep.size);
 return rows.filter(r=>!keep.has(r.id)).map(r=>r.id);
}

export function buildSharedDigest(events,{enabled=false,allowedIds=[],budget=750,audience='',liveFn=()=>true}={}){
 const cap=SUMMARY_BUDGETS.includes(Number(budget))?Number(budget):750;
 if(!enabled){
  return {enabled:false,text:'',charCount:0,budget:cap,includedIds:[],skipped:[]};
 }
 const allowSet=new Set(allowedIds||[]);
 const whoFilter=String(audience||'').trim();
 const includedIds=[];
 const skipped=[];
 const lines=[];
 let used=0;
 for(const r of events||[]){
  if(!r||!r.id)continue;
  if(!allowSet.has(r.id)){skipped.push({id:r.id,reason:'未勾选授权'});continue;}
  if(r.kind==='已撤销'||r.kind==='计划'){skipped.push({id:r.id,reason:r.kind+'不进入共同经历'});continue;}
  if(!liveFn(r)){skipped.push({id:r.id,reason:'来源楼层已失效'});continue;}
  if(whoFilter&&r.who&&!String(r.who).includes(whoFilter)){skipped.push({id:r.id,reason:'非本场知情人'});continue;}
  const prefix=[r.time,r.place,r.who].filter(Boolean).join(' · ');
  const line=(prefix?`[${prefix}] `:'')+String(r.text||'').trim();
  if(!line)continue;
  if(used+line.length+1>cap){skipped.push({id:r.id,reason:'超出字数预算'});continue;}
  lines.push(line);
  includedIds.push(r.id);
  used+=line.length+1;
 }
 const text=lines.join('\n');
 return {enabled:true,text,charCount:text.length,budget:cap,includedIds,skipped};
}

export function auditWorldbookSources(sources=[],{allowPersona=false,allowGlobal=false,maxChars=1400}={}){
 const cap=Math.max(400,Math.min(4000,Number(maxChars)||1400));
 const seen=new Set();
 const included=[];
 const skipped=[];
 let totalChars=0;
 for(const src of sources||[]){
  if(!src||typeof src!=='object')continue;
  const scope=String(src.scope||'card_main');
  const bookName=String(src.bookName||scope);
  if(scope==='persona'&&!allowPersona){
   skipped.push({bookName,title:bookName,reason:'人设书默认不扩大读取，需手动勾选'});
   continue;
  }
  if(scope==='global'&&!allowGlobal){
   skipped.push({bookName,title:bookName,reason:'全局书默认不扩大读取，需手动勾选'});
   continue;
  }
  for(const rawEntry of src.entries||[]){
   const key=makeEntryKey(bookName,rawEntry?.uid??rawEntry?.id??rawEntry?.comment??'');
   if(seen.has(key)){
    skipped.push({bookName,title:String(rawEntry?.comment||key),reason:'同书同条去重'});
    continue;
   }
   seen.add(key);
   const info=classifyWorldbookEntry(rawEntry,bookName);
   if(!info){skipped.push({bookName,title:key,reason:'空条目'});continue;}
   if(!info.enabled){skipped.push({bookName,title:info.title,reason:'条目已禁用'});continue;}
   if(info.isRuleBlocked){skipped.push({bookName,title:info.title,reason:'已过滤 MVU/脚本/模板规则'});continue;}
   if(info.isPrivateChar){skipped.push({bookName,title:info.title,reason:'已排除私密设定'});continue;}
   const snippet=`[${bookName} · ${info.title}] ${info.content}`;
   if(totalChars+snippet.length>cap){
    skipped.push({bookName,title:info.title,reason:'超出字数上限'});
    continue;
   }
   included.push({bookName,scope,uid:info.uid,title:info.title,chars:snippet.length,snippet});
   totalChars+=snippet.length;
  }
 }
 return {
  included,
  skipped,
  totalChars,
  budget:cap,
  previewText:included.map(x=>x.snippet).join('\n'),
 };
}
