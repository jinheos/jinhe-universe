import {readPath} from './universal_var_bridge.js';
const protectedKey=/^(?:id|uid|uuid|key|owner|name|姓名|编号|身份|密钥|key$|authorization|cookie|邮箱|email|version|revision)|流水|账本|锁定|解锁|派生|收据|交易|权限|内部|脚本|计算|记录|日志|ledger|receipt|unlock|computed|version|^_|^[$]/i;
const simple=v=>typeof v==='boolean'||(Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER)||
  (typeof v==='string'&&v.length<=256&&!/[<>{}\x00-\x1f]|javascript:|data:/i.test(v));
export function controlKeys(s,integrity){
 const identity=[s?.userSpace,s?.instanceId,s?.rawChatId,s?.branchKey];
 if(s?.isGroup||s?.blocked||!s?.answerKey||!s?.avatar||identity.some(x=>typeof x!=='string'||!x.trim()))return null;
 const prefix='jh82.control.';
 return {card:prefix+JSON.stringify(identity.slice(0,2)),chat:prefix+JSON.stringify([...identity,s.cardId||'',integrity||''])};
}
export function variables(data){
 const rows=[];let budget=4000;
 function walk(obj,path){
  if(!obj||typeof obj!=='object'||path.length>=6)return;
  for(const k of Object.keys(obj)){
   if(--budget<0)return;
   if(!k||k.length>100||/[<>{}\x00-\x1f]/.test(k))continue;
   const p=[...path,k],v=readPath(data,p);
   if(typeof v==='string'&&/sk-[a-z\d_-]{10}|bearer\s|api[_-]?key/i.test(v))continue;
   if(simple(v))rows.push({path:p,value:v,locked:p.some(x=>protectedKey.test(x)||/^\d+$/.test(x))});
   else if(v&&typeof v==='object')walk(v,p);
  }
 }
 walk(data,[]);return rows;
}
export function validateChange(before,after){
 if(!simple(before)||!simple(after)||typeof after!==typeof before)throw Error('请保持原值类型，检查长度和数字范围');
 if(before===after)throw Error('数值没有变化');
 if(typeof before==='string'&&/^\d{4}-\d\d-\d\d$/.test(before)){
  if(!/^\d{4}-\d\d-\d\d$/.test(after)||!Number.isFinite(Date.parse(after))||new Date(after).toISOString().slice(0,10)!==after)throw Error('日期无效');
 }
}
export function applyChanges(data,changes){
 if(!Array.isArray(changes)||!changes.length||changes.length>40)throw Error('一次请选择 1 到 40 项');
 const allowed=new Map(variables(data).filter(r=>!r.locked).map(r=>[JSON.stringify(r.path),r.value]));
 const next=structuredClone(data);
 for(const {path,before,after} of changes){
  const key=JSON.stringify(path);
  if(!allowed.has(key)||allowed.get(key)!==before)throw Error('字段已变动、重复或受保护，请重新选择');
  allowed.delete(key);validateChange(before,after);
  let target=next;
  for(const k of path.slice(0,-1))target=target[k];
  target[path.at(-1)]=after;
 }
 return next;
}
export const reverse=changes=>changes.map(({path,before,after})=>({path,before:after,after:before}));
