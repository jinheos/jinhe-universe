import {computeMessageContentHash} from './source_validity.js';

export function phoneClock(view) {
  const match=String(view.time).match(/(?:^|\D)([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/);
  return match && Number.isInteger(view.day) && view.day>=1 ?
    (view.day-1)*1440 + Number(match[1])*60 + Number(match[2]) : null;
}
export function sources(chat) {
  let prefix='';
  return chat.map((row,i)=>prefix=computeMessageContentHash(JSON.stringify([prefix,i,row.swipe_id??0,row.mes])));
}
export function blankPhone() {
  return {seq:0,clock:null,preferences:{private:true,commentModel:true},threads:{},notes:[],aliases:{},drafts:{},posts:[],tasks:[]};
}
export function notify(state,event) {
  if (state.notes.some(n=>n.id===event.id)) return;
  state.notes.push({...event,seq:++state.seq,at:state.clock});
}
export function tick(state,view) {
  const time=phoneClock(view);
  if (time==null || (state.clock!=null && time<=state.clock)) return false;
  state.clock=time;
  return true;
}
const deliveryMinutes=Object.freeze({mt_noodle:22,mt_tea:18,mt_bbq:32,mt_crayfish:35,mt_coffee:20,mt_adult_silk:19,mt_adult_kit:16,mt_flower:25});
export function mealProgress(r,now){
  const duration=deliveryMinutes[r.sku],start=phoneClock(r);
  if(!Number.isFinite(duration))return 'voucher';
  if(start==null||now==null||now<=start)return 'placed';
  return now-start>=duration?'delivered':'shipping';
}
export function visiblePhone(state,view,filter,receipts,pending) {
  const valid=row=>!filter.hit(JSON.stringify(row));
  const {preferences}=state;
  const notes=state.notes.filter(valid);
  const unread=notes.filter(n=>!n.read&&!preferences[n.threadId]&&!preferences[n.actorId]);
  const chatUnread=unread.filter(n=>/^(girl|group)_/.test(n.threadId)).length;
  const last=!preferences.dnd && unread.at(-1);
  const list=receipts.filter(valid).reverse();
  const orders=list.filter(r=>r.kind==='meal').map(r=>({
    id:r.id,sku:r.sku,progress:mealProgress(r,phoneClock(view)),item:r.item||r.sku,price:r.amount/100,shop:r.label,
    recipient:view.people.find(p=>p.id===r.actorId)?.name||'自己用'
  }));
  return {...view,preferences,notes:[...notes.filter(n=>!n.read),...notes.filter(n=>n.read).slice(-60)].sort((a,b)=>a.seq-b.seq),unread:unread.length,chatUnread,orders,receipts:list,pending,
    latest:last?{...last,preview:preferences.private?'有一条新提醒':last.preview}:null};
}
export function priceOf(sku) {
  const table={mt_noodle:18,mt_tea:24,mt_bbq:88,mt_billiard:120,mt_spa:268,mt_bar:580,mt_hotel:398,mt_crayfish:138,mt_coffee:56,mt_adult_silk:98,mt_adult_kit:128,mt_flower:168,mt_ktv:248,mt_silk_club:388,
    heart:1,rose:9,milktea:28,firework:88,car:188,rocket:520};
  return Object.hasOwn(table,sku)?table[sku]*100:null;
}
export function basicAction(state,a) {
  if (a.type==='read') {
    for (const n of state.notes) if (a.noteId?n.id===a.noteId:!a.threadId||n.threadId===a.threadId) n.read=true;
  } else if (a.type==='preferences') {
    if (!['dnd','private','pause','silent','commentModel'].includes(a.key) && !/^(girl|group)_[a-z0-9_]+$/.test(a.key)) throw Error('未知设置');
    state.preferences[a.key]=!!a.value;
  } else return false;
  return true;
}
