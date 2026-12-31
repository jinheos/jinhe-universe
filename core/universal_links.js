import {computeMessageContentHash} from './source_validity.js';
import {parseFloorCommunicationUnified} from './phone_pipeline.js';
import {visibleFloorText} from './universal_var_bridge.js';
import {stripReasoningTags} from './scribe_assistants.js';

// Rebuild from the active answers. No second inbox persisted, no inferred conversations.
const parsed=new WeakMap();
export function isHiddenOrInvalidMessage(m){
 if(!m||m.is_system||m.is_streaming||m.extra?.is_streaming)return true;
 return [m,m.extra].some(v=>v&&(v.hidden||v.private||v.is_private||v.is_hidden||v.isHidden||v.isPrivate||v.visible===false||v.deleted||v.is_deleted||v.invalid||v.superseded||v.pending||v.unconfirmed));
}
export function visibleExcerpt(m){
 if(isHiddenOrInvalidMessage(m))return '';
 return visibleFloorText(stripReasoningTags(String(m.mes||'')))
  .replace(/<(details|iframe|status|status_bar|statusbar|StatusBlock|SceneInfo|状态栏)(?=\s|>|\/)[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'')
  .replace(/<[^>]*>/g,'')
  .trim();
}
export function sanitizePublicPlotText(raw, maxChars=340){
 return visibleFloorText(stripReasoningTags(String(raw||'')))
  .replace(/<(details|iframe|status|status_bar|statusbar|StatusBlock|SceneInfo|状态栏|blockquote|quote|微信群|群聊|summary)(?=\s|>|\/)[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ')
  .replace(/(```|~~~)[\s\S]*?(?:\1|$)/g,' ')
  .replace(/【收到(?:私信|微信|短信)[^】\r\n]*】[^\r\n]*/g,' ')
  .replace(/\[场景立绘:[^\]]*\]/g,' ')
  .replace(/<[^>]*>/g,' ')
  .replace(/\s+/g,' ')
  .trim()
  .slice(0,maxChars);
}
export function extractPublicPlotSnippet(messages=[], {generating=false, maxChars=340}={}){
 if(generating||!Array.isArray(messages)||messages.length===0)return '';
 // Strictly inspect only the latest non-system floor; never backfill older floors when latest is hidden/private/empty.
 const last=[...messages].reverse().find(m=>m&&!m.is_system);
 if(!last||isHiddenOrInvalidMessage(last))return '';
 return sanitizePublicPlotText(last.mes,maxChars);
}
export function storyInbox(messages, limit=100, hidden=[], generating=false) {
  const rows=[];
  for (let i=Math.max(0,messages.length-limit);i<messages.length;i++) {
    const m=messages[i];
    if (!m || (generating && i===messages.length-1) || m.is_streaming || m.extra?.is_streaming || m.is_user || m.is_system || m.hidden || m.private || m.is_hidden || m.extra?.is_hidden || m.extra?.private || [m,m.extra].some(v=>v&&(v.isPrivate||v.is_private||v.isHidden||v.hidden||v.visible===false))) continue;
    // Optional card-provided direct events are bound to one answer, never inferred friends.
    const events=Array.isArray(m.extra?.jinheInboxV1)?m.extra.jinheInboxV1.slice(0,32):[];
    const stamp=[i,m.send_date,m.swipe_id,m.mes];
    if(events.length)stamp.push(JSON.stringify(events));
    const cache=parsed.get(m);
    if(cache && cache.stamp.length===stamp.length && stamp.every((v,j)=>v===cache.stamp[j])){rows.push(...cache.rows);continue;}
    const first=rows.length;
    const clean=visibleFloorText(stripReasoningTags(String(m.mes||'')))
      .replace(/(```|~~~)[\s\S]*?(?:\1|$)/g,'')
      .replace(/<!--[\s\S]*?(?:-->|$)/g,'')
      .replace(/<(blockquote|quote|private|hidden|script|style|微信群|群聊|details|summary|UpdateVariable|think)(?=\s|>)[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'')
      .replace(/^\s*>.*$/gm,'');
    const found=new Set();
    const add=(sender,text,tag)=>{
      sender=sender.trim();text=text.trim();
      if (!sender || !text || /[<>【】]|^(?:我|玩家|用户|你|user|群聊|引用|转发|系统)$/i.test(sender) || /^(?:转发|引用|假如|如果)[：:]/.test(text)) return;
      const key=JSON.stringify([sender,text]);
      if(found.has(key))return;
      found.add(key);
      const id=JSON.stringify([m.send_date,i,m.swipe_id||0,found.size,computeMessageContentHash(key)]);
      rows.push({id,sender,text:text.slice(0,320),tag,floor:i+1,answer:m.swipe_id||0});
    };
    for(const event of events){
      if(event?.to!=='user'||event.kind!=='direct'||event.swipeId!==(m.swipe_id||0)||event.hidden||event.private||
        typeof event.sender!=='string'||event.sender.length>30||typeof event.text!=='string'||event.text.length>1200)continue;
      add(event.sender,event.text,'原卡来信');
    }
    for (const hit of clean.matchAll(/^【收到(?:私信|微信|短信)\s*[·|｜]\s*([^】\r\n]{1,30})】([^<>\r\n]+)$/gm))add(hit[1],hit[2],'私信');
    for (const hit of clean.matchAll(/^[ \t]*<(微信私聊|微信|短信|私信|飞鸽|电报)>([^<>]+)<\/\1>[ \t]*$/gm)) {
      if (/群名|群聊|频道|转发自|聊天示例|引用自/.test(hit[2]))continue;
      const block=parseFloorCommunicationUnified(hit[0],{floorId:i+1});
      const peers=block.chatMessages.filter(r=>!r.isSelf && r.kind==='direct' && r.sender!==r.tag);
      if(new Set(peers.map(r=>r.sender)).size!==1)continue;
      for(const row of peers) add(row.sender,row.text,row.tag);
    }
    parsed.set(m,{stamp,rows:rows.slice(first)});
  }
  const ignored=new Set(hidden);
  return rows.filter(row=>!ignored.has(row.id));
}

export function savedExcerpt(m,floor,text){
  return {text,floor,answer:m.swipe_id||0,source:m.send_date,original:signature(m.mes)};
}
function signature(text){
  let h=0;
  for(const c of String(text||''))h=(Math.imul(h,31)+c.codePointAt(0))|0;
  return h;
}
export function sourceCurrent(note, messages){
  const m=messages[note.floor-1];
  return !!visibleExcerpt(m) && m.send_date===note.source &&
    (m.swipe_id||0)===(note.answer||0) && (note.original==null?visibleExcerpt(m).includes(note.text):signature(m.mes)===note.original);
}
