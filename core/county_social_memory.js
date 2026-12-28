import {phoneClock} from './county_phone_rules.js';

// Always derive the window from this answer. Do not persist a second copy of the thread.
export function sharedHistory(s,v,actor,{receipts=[],valid=()=>true,exclude=''}={}){
  const p=v.people.find(x=>x.id===actor&&x.friend&&!x.blocked);
  const now=phoneClock(v);
  if(!p||!valid(p.id)||!valid(p.name)||now==null)return [];
  const result=[];
  function push(id,at,channel,text,kind,by='me'){
    if(at==null||at>now||at<now-7*1440||!text||!valid(text))return;
    result.push({id,at,channel,kind,by,text:String(text).replace(/\s+/g,' ').trim().slice(0,96)});
  }
  for(const m of (s.threads[actor]||[]).slice(-48)){
    if(m.id===exclude||m.recalled||m.attachment||m.photo||m.auto||m.recallOf||
       !['me',actor].includes(m.sender))continue;
    const share=m.text?.match(/^\[转发自([^\]]{1,20})\]\s*(.+)$/s);
    push(m.id,m.at,share?.[1]||m.appTitle||'微信',share?.[2]||m.text,share||m.appTitle?'share':'chat',m.sender);
  }
  for(const post of s.posts.slice(-40)){
    if(post.private||post.until&&post.until<=now||!valid(post.text))continue;
    const mine=post.author==='me'&&post.audience.includes(actor);
    if(!mine&&!(post.author===actor&&post.audience.includes('me')))continue;
    const discussed=post.comments.filter(c=>c.actorId===(mine?actor:'me')&&valid(c.text));
    if(!discussed.length&&!post.likes.includes(mine?actor:'me'))continue;
    push(post.id,post.edited??post.at,'朋友圈',post.text,'moment',post.author);
    for(const c of discussed.slice(-2))if(c.at!=null)push(c.id,c.at,'朋友圈',c.text,'comment',c.actorId);
  }
  for(const r of receipts.slice(-64)){
    if(r.actorId!==actor||!valid(r))continue;
    const what=r.kind==='meal'?['美团','为你下过一笔外卖单']:r.kind==='live'?['抖音','在你的直播间送过礼物']:
      r.status==='accepted'&&['gift','transfer'].includes(r.kind)?['微信','你已领取过款项']:null;
    if(what)push(r.id,phoneClock(r),...what,'receipt');
  }
  for(const e of s.exchanges||[]){
    if(e.actor===actor&&valid(e))push(e.id,e.at,e.channel,e.text,'comment');
  }
  return result.reverse().sort((a,b)=>b.at-a.at).slice(0,12);
}

// Only a confirmed game-clock advance may invite a contact. No timers or network calls.
export function initiative(s,v,context){
  const now=s.clock;
  if(s.preferences.pause||now==null)return;
  const day=Math.floor(now/1440),log=(s.invitations||=[]);
  if(log.some(e=>now-e.at<120)||log.filter(e=>Math.floor(e.at/1440)===day).length>=3)return;
  const options=[];
  for(const p of v.people){
    if(!p.friend||p.blocked||p.affinity<25||s.preferences[p.id]||context.valid&&(!context.valid(p.id)||!context.valid(p.name)))continue;
    if(s.tasks.some(t=>t.actorId===p.id)||log.some(e=>e.actor===p.id&&now-e.at<720))continue;
    const thread=s.threads[p.id]||[],last=thread.at(-1);
    if(last&&(now-last.at<45||last.auto&&last.sender===p.id))continue;
    const history=sharedHistory(s,v,p.id,context);
    const h=history.find(x=>x.at<=now-45&&x.at>now-2880&&
      !log.some(e=>e.actor===p.id&&e.source===x.id)&&
      (x.kind!=='chat'||x.by==='me'&&/一起|有空|周末|约|下次|见面|改天|想去/.test(x.text)));
    if(!h)continue;
    const priority=({share:60,comment:55,receipt:45,moment:40,chat:35})[h.kind];
    const score=priority+Math.min(100,p.affinity)/4+Math.max(0,20-(now-h.at)/60);
    options.push({p,h,score});
  }
  return options.sort((a,b)=>b.score-a.score||b.h.at-a.h.at||a.p.id.localeCompare(b.p.id))[0];
}
