import {sharedHistory,initiative} from './county_social_memory.js';
import {storyRows,extraStory,mediaRow,storyMoney} from './county_story_sync.js';
import {parsePhoneMessagesFromFloor} from './phone_engine.js';
import {phoneClock,notify} from './county_phone_rules.js';

const need=(yes,why='当前没有权限')=>{if(!yes) throw Error(why);};
const person=(view,id)=>view.people.find(p=>p.id===id&&!p.blocked);
const friend=(view,id)=>person(view,id)?.friend;
const clean=(str,max=500)=>String(str||'').trim().slice(0,max);
const list=(s,id)=>s.threads[id]||=[];
function line(s,id,fields) {
  const row={id:'msg_'+(++s.seq),at:s.clock,...fields};
  list(s,id).push(row);
  return row;
}
export function delay(p) {return p.delay;}
function incoming(s,id,p,text) {
  const row=line(s,id,{sender:p.id,text});
  notify(s,{threadId:id,id:row.id,sender:p.name,actorId:p.id,preview:text});
  return row;
}
function schedule(s,v,id,g,text,sent,now,replyMode){
    const targets=g?g.ids.filter(x=>person(v,x)&&text.includes('@'+person(v,x).name)): [id];
    if (g&&!targets.length && (replyMode||/[?？]|谁|有人/.test(text))) targets.push(...g.ids.filter(x=>person(v,x)).slice(0,1));
    for(const target of targets.slice(0,2)){
      const p=person(v,target);
      if(!p) continue;
      s.tasks=s.tasks.filter(t=>t.threadId!==id||t.actorId!==target);
      s.tasks.push({threadId:id,actorId:target,sent:sent.id,requested:!!replyMode&&replyMode!==true&&replyMode!=='clock',readAt:now+p.delay,due:now+delay(p),expires:now+1440});
    }
}
export function socialAction(s,v,a) {
  const {type,threadId:id}=a;
  const now=phoneClock(v);
  const g=v.groups?.[id];
  const canTalk=g?.active || friend(v,id);
  const text=clean(a.text);
  if (type==='alias') {
    need(friend(v,id));
    s.aliases[id]={name:clean(a.name,16),tag:clean(a.tag,12)};
  } else if (type==='draft') {
    need(canTalk); s.drafts[id]=String(a.text||'').slice(0,500);
  } else if (type==='send') {
    need(canTalk&&now!=null,'需要互加好友或进入群聊，并确认游戏时分');
    need(text || ['location','photo'].includes(a.attachment),'消息不能为空');
    const quoted=a.quote?list(s,id).find(m=>m.id===a.quote&&!m.recalled):null;
    if (a.quote) need(quoted&&!quoted.attachment,'不能转引私密附件或已撤回消息');
    if (a.attachment==='photo') need(/^snap_[a-z0-9_-]{1,48}$/.test(a.photo),'请先在本局拍照');
    const body=a.attachment==='location'?'位置 · '+v.place:a.attachment==='photo'?'[照片]':text;
    const sent=line(s,id,{sender:'me',text:body,at:now,quote:quoted?.id,attachment:a.attachment,
      photo:a.photo,read:false,members:g?.ids.slice()});
    s.drafts[id]='';
    if(!a.attachment&&a.replyMode!=='silent')schedule(s,v,id,g,text,sent,now,a.replyMode);
  } else if (type==='recall') {
    const m=list(s,id).find(m=>m.id===a.id);
    need(canTalk&&m?.sender==='me'&&!m.explicitMoney&&now!=null&&now>=m.at&&now-m.at<=2,'仅能撤回两分钟内自己发出的消息');
    m.recalled=true; m.text='已撤回'; delete m.photo; delete m.attachment;
    s.tasks=s.tasks.filter(t=>t.sent!==m.id);
  } else if (type==='post'||type==='editPost') {
    need(now!=null&&text,'请先填写动态并确认时间');
    const audience=[...new Set(a.audience||[])];
    need(audience.every(x=>friend(v,x)));
    const prior=type==='editPost'?s.posts.find(p=>p.id===a.id&&p.author==='me'):null;
    if(type==='editPost')need(prior,'只能编辑自己的有效动态');
    const fields={text,audience,location:a.location?v.place:null,photo:a.photo||null};
    if(prior){
      prior.versions=[...(prior.versions||[]),{text:prior.text,at:prior.at}];
      Object.assign(prior,fields);
      prior.edited=now;
      prior.likes=prior.likes.filter(x=>x==='me'||audience.includes(x));
      prior.comments=prior.comments.filter(x=>x.actorId==='me'||audience.includes(x.actorId));
      s.notes=s.notes.filter(n=>n.postId!==prior.id||audience.includes(n.actorId));
      return;
    }
    s.posts.push({id:'post_'+(++s.seq),at:now,author:'me',...fields,
      until:a.hours?now+Math.min(168,Math.max(1,Number(a.hours)))*60:null,likes:[],comments:[]});
  } else if (['like','comment','removePost','revoke'].includes(type)) {
    const post=s.posts.find(p=>p.id===a.id);
    need(post&&(!post.until||now<post.until)&&(post.author==='me'||friend(v,post.author)));
    if (type==='like') post.likes=post.likes.includes('me')?post.likes.filter(x=>x!=='me'):[...post.likes,'me'];
    else if (type==='comment') {
      need(text,'评论不能为空');
      const prior=post.comments.filter(c=>c.actorId==='me');
      if(prior.at(-1)?.at===now&&prior.at(-1).text===text)return;
      const mine={id:'c_'+(++s.seq),actorId:'me',at:now,text};
      post.comments.push(mine);
      const actor=post.author==='me'?
        [...post.comments].reverse().find(c=>c.actorId!=='me'&&post.audience.includes(c.actorId))?.actorId:post.author;
      const responder=person(v,actor);
      if(responder?.friend&&responder.affinity>=0&&!post.private){
        const custom=typeof a.customReply==='string'?a.customReply.trim().slice(0,180):'';
        if(!custom)return;
        const reply=custom;
        post.comments.push({id:'c_'+(++s.seq),actorId:actor,text:reply,at:now,replyTo:mine.id});
        notify(s,{id:'reply_'+mine.id,postId:post.id,actorId:actor,sender:responder.name,threadId:'moments',preview:reply});
      }
    }
    else {
      need(post.author==='me');
      if(type==='removePost') s.posts=s.posts.filter(p=>p!==post);
      else {
        post.audience=post.audience.filter(x=>x!==a.actorId);
        post.comments=post.comments.filter(c=>c.actorId!==a.actorId);
        post.likes=post.likes.filter(x=>x!==a.actorId);
      }
      s.notes=s.notes.filter(n=>n.postId!==post.id || (type==='revoke'&&n.actorId!==a.actorId));
    }
  } else throw Error('不支持的操作');
}
// A reply is bound to a single still-pending message and a visible participant.
export function resolveCommentPlan(s,v,a){
  const now=phoneClock(v);
  const post=s.posts.find(p=>p.id===a.id);
  const text=String(a.text||'').trim().slice(0,280);
  if(!post||!text||(post.until&&now>=post.until)||!(post.author==='me'||friend(v,post.author))||post.private)return null;
  const actor=post.author==='me'?
    [...post.comments].reverse().find(c=>c.actorId!=='me'&&post.audience.includes(c.actorId))?.actorId:post.author;
  const responder=person(v,actor);
  const last=post.comments.filter(c=>c.actorId==='me').at(-1);
  if(!responder?.friend||responder.affinity<0||last?.at===now&&last.text===text)return null;
  const authorName=post.author==='me'?'我':(person(v,post.author)?.name||'好友');
  const existingComments=post.comments.filter(c=>c.actorId==='me'||friend(v,c.actorId)&&(c.actorId===post.author||post.audience.includes(c.actorId))).slice(-6).map(c=>({
    who:c.actorId==='me'?'我':(person(v,c.actorId)?.name||'好友'),
    text:c.text,
  }));
  return {actor:responder.id,name:responder.name,affinity:responder.affinity,postAuthor:authorName,postText:post.text||'',userComment:text,existingComments};
}
export function pendingReplies(s,v,id,message){
  const thread=s.threads?.[id]||[],sent=thread.find(x=>x.id===message&&x.sender==='me'&&!x.recalled);
  if(!sent)return [];
  const g=v.groups?.[id];
  const recentMessages=thread.filter(x=>x.id!==message&&!x.recalled&&!x.attachment&&!x.photo&&!x.recallOf&&x.text&&(!g||x.sender==='me'||g.ids.includes(x.sender))).slice(-7).map(x=>({
    sender:x.sender,
    senderName:x.sender==='me'?'玩家':(x.senderName||person(v,x.sender)?.name||'好友'),
    text:x.text,
  }));
  return s.tasks.filter(t=>t.threadId===id&&t.sent===message&&phoneClock(v)<t.expires).flatMap(t=>{
    const p=person(v,t.actorId);
    if(!p||p.affinity<0||!(g?g.active&&g.ids.includes(p.id)&&sent.members?.includes(p.id):p.friend&&id===p.id))return [];
    return [{actor:p.id,name:p.name,affinity:p.affinity,topic:p.topic,text:sent.text,attachment:sent.attachment,group:!!g,groupName:g?.name||'',threadId:id,recentMessages,sent:message,at:sent.at}];
  });
}
export function deliverReply(s,v,id,ref,reply,context={}){
  const current=pendingReplies(s,v,id,ref.sent).find(x=>x.actor===ref.actor&&x.text===ref.text&&x.at===ref.at);
  if(!current||!reply?.trim())return false;
  const p=person(v,current.actor),thread=s.threads[id];
  for(const row of thread)if(row.sender==='me'&&row.at<=ref.at)row.read=true;
  s.tasks=s.tasks.filter(t=>t.threadId!==id||t.actorId!==ref.actor||t.sent!==ref.sent);
  s.clock=phoneClock(v);
  const response=incoming(s,id,p,reply);
  if(ref.memory)response.recallOf=ref.sent;
  s.lastOutgoingDay=Math.floor(s.clock/1440);
  return true;
}
// A decision has no dialogue until the player requests generation.
function planVoice(s,p,kind,extra={}){
  const key='voice_'+(++s.seq);
  s.voices=[...(s.voices||[]),{key,actor:p.id,kind,at:s.clock,...extra}].slice(-16);
}
export function pendingVoices(s,v,valid){
  const now=phoneClock(v);
  if(now==null||s.preferences.pause)return [];
  return (s.voices||[]).flatMap(job=>{
    const p=person(v,job.actor);
    if(!p?.friend||p.affinity<25||s.preferences[p.id]||!valid(job)||!valid(p.name)||
      now<job.at||now-job.at>=1440)return [];
    let subject=p.topic||'日常';
    if(job.kind==='联系'){
      if(s.tasks.some(t=>t.actorId===p.id)||(list(s,p.id).at(-1)?.at??-1)>job.at)return [];
      if(job.source){
        const prior=sharedHistory(s,v,p.id,{valid}).find(x=>x.id===job.source);
        if(!prior)return [];
        subject=prior.channel+'的共同话题：'+(prior.kind==='receipt'?'一次互动':prior.text.slice(0,60));
      }
    }
    if(job.kind==='评论'){
      const post=s.posts.find(x=>x.id===job.post);
      if(!post||post.private||!post.audience.includes(p.id)||!valid(post.text)||
        (post.until&&post.until<=now)||(post.author!=='me'&&!friend(v,post.author)))return [];
      subject=post.text.slice(0,160);
    }
    return [{...job,name:p.name,topic:p.topic,affinity:p.affinity,subject}];
  });
}
export function applyVoice(s,v,job,text){
  const p=person(v,job.actor);
  if(!p||!text||!s.voices?.some(x=>x.key===job.key))return false;
  if(job.kind==='联系'){
    const sent=incoming(s,p.id,p,text);
    sent.auto=true;sent.channel=job.channel;
  }else if(job.kind==='动态'){
    const audience=['me',...v.people.filter(x=>x.id!==p.id&&x.friend&&!x.blocked&&
      (x.topic===p.topic||['球桌','开台'].includes(x.topic)&&['球桌','开台'].includes(p.topic))).map(x=>x.id)];
    s.posts.push({id:'post_'+(++s.seq),author:p.id,at:s.clock,audience,text,likes:[],comments:[]});
  }else{
    const post=s.posts.find(x=>x.id===job.post);
    if(!post)return false;
    post.comments.push({id:'c_'+(++s.seq),actorId:p.id,text,at:s.clock});
    if(post.author==='me')notify(s,{id:'comment_'+post.id,postId:post.id,actorId:p.id,sender:p.name,threadId:'moments',preview:'评论了你的动态'});
  }
  s.voices=s.voices.filter(x=>x.key!==job.key);
  return true;
}
export function advanceSocial(s,v,context={}) {
  const now=s.clock;
  const wait=[];
  const quiet=s.preferences.pause;
  for(const [id,item] of Object.entries(s.planned||{})) {
    const p=person(v,id);
    if(!p?.friend || item.finished || item.when-now>30)continue;
    if(!p.present){
      const late=now>item.when;
      const preview=late?'约定时间已过，可联系对方确认。':'快到约定的时间了。';
      notify(s,{id:'appointment_'+id+'_'+item.when+'_'+late,actorId:id,threadId:id,sender:p.name,preview});
    }
    if(now>=item.when) item.finished=true;
    s.lastOutgoingDay=Math.floor(now/1440);
  }
  const once=(s.greetings||={});
  const day=Math.floor(now/1440);
  for (const t of s.tasks) {
    const g=v.groups?.[t.threadId],p=person(v,t.actorId);
    if(!p || (g?(!g.active||!g.ids.includes(p.id)):!p.friend)) continue;
    const thread=list(s,t.threadId);
    const sent=thread.find(m=>m.id===t.sent&&!m.recalled);
    if(!sent || now>=t.expires) continue;
    if(now>=t.readAt)
      for(const m of thread) if(m.sender==='me'&&m.at<=sent.at) m.read=true;
    if(p.affinity>=0)wait.push(t);
  }
  s.tasks=wait;
  const available=v.people.filter(p=>p.friend&&!p.blocked&&p.affinity>=25);
  const invite=initiative(s,v,context);
  if(invite){
    const {p,h}=invite;
    planVoice(s,p,'联系',{source:h.id,channel:h.channel});
    s.invitations.push({actor:p.id,at:now,source:h.id});
    s.invitations=s.invitations.slice(-24);
    s.lastOutgoingDay=day;
  }else if(!quiet&&s.lastOutgoingDay!==day&&!s.invitations?.some(e=>now-e.at<120)){
    const eligible=available.filter(p=>!s.preferences[p.id]&&!wait.some(t=>t.actorId===p.id)&&
      !s.threads[p.id]?.length&&!once[p.id]&&(!context.valid||context.valid([p.id,p.name,p.post])));
    if(eligible.length){
      const p=eligible[day%eligible.length];
      planVoice(s,p,'联系');
      once[p.id]=true;
      s.invitations.push({actor:p.id,at:now,source:'greeting'});
      s.lastOutgoingDay=day;
    }
  }
  if(!s.preferences.pause && available.length && s.postDay!==day){
    const writers=available.filter(p=>!s.preferences[p.id]);
    const p=writers[day%writers.length];
    if(p){
      planVoice(s,p,'动态');
    s.postDay=day;
    }
  }
  for (const post of s.posts.slice(-12)) {
    if (post.private || post.reacted || now-post.at<15 || now-post.at>=1440 || (post.until&&post.until<=now)) continue;
    const p=available.find(x=>post.audience.includes(x.id)&&x.id!==post.author&&!s.preferences[x.id]&&(!context.valid||context.valid([x.id,x.name,post.text,post.author])));
    if (!p || (post.author!=='me'&&!friend(v,post.author))) continue;
    post.reacted=true;
    post.likes.push(p.id);
    if(!quiet)planVoice(s,p,'评论',{post:post.id});
  }
}
export function socialView(s,v,filter) {
  const valid=r=>!filter.hit(JSON.stringify(r));
  v={...v,people:v.people.filter(p=>!filter.hit(p.id)&&!filter.hit(p.name))};
  const groups={};
  for(const [id,g] of Object.entries(v.groups||{})) {
    groups[id]={...g,ids:g.ids.filter(x=>person(v,x)),name:filter.mask(g.name),notice:filter.mask(g.notice||''),
      owner:filter.hit(g.owner)?'':g.owner};
  }
  const threads={},drafts={},aliases={};
  for (const [id,rows] of Object.entries(s.threads)) {
    if (!groups[id]&&!friend(v,id)) continue;
    threads[id]=rows.filter(m=>!filter.hit(m.sender)&&!filter.hit(m.text)).map(({members,...m})=>m);
  }
  for(const [id,d] of Object.entries(s.drafts)) if((friend(v,id)||groups[id]?.active)&&valid(d)) drafts[id]=d;
  for(const [id,a] of Object.entries(s.aliases)) if(friend(v,id)&&valid(a)) aliases[id]=a;
  const now=phoneClock(v)??s.clock;
  const posts=s.posts.filter(p=>(p.author==='me'||(friend(v,p.author)&&p.audience.includes('me'))) &&
    (!p.until||now<p.until)&&valid(p.text)).map(p=>{
      const can=x=>x==='me'||(friend(v,x)&&(x===p.author||p.audience.includes(x)));
      const {versions,...visible}=p;
      return {...visible,location:filter.mask(p.location),audience:p.audience.filter(can),likes:p.likes.filter(can),
        comments:p.comments.filter(c=>can(c.actorId)&&valid(c))};
    }).reverse();
  const waiting={};
  for(const t of s.tasks){
    if(!threads[t.threadId]?.some(m=>m.id===t.sent&&!m.recalled)||!valid(t)||!person(v,t.actorId)||now>=t.expires)continue;
    waiting[t.threadId]={sent:t.sent,ready:t.requested||now>=t.due};
  }
  return {groups,threads,drafts,aliases,posts,waiting};
}

// Commit only on the confirmed answer, using its branch-specific journal.
export function acceptStory(s,v,raw,source,filter,options={}) {
  if (s.storySource===source) return false;
  s.storySource=source;
  const sync=options.sync;
  const rows=sync?storyRows(raw):parsePhoneMessagesFromFloor(raw,{floorId:0});
  if(sync){
    const user=storyRows(options.user,true);
    const echoed=rows.filter(m=>m.isSelf);
    rows.unshift(...user.filter(m=>!echoed.some(x=>x.kind===m.kind&&x.threadTitle===m.threadTitle&&x.text===m.text)));
    rows.forEach((m,i)=>{m.id='story_'+i;mediaRow(m);});
    extraStory(s,v,raw,source,filter,notify);
  }
  const now=phoneClock(v);
  for (const m of rows) {
    if (filter.hit(JSON.stringify(m))) continue;
    const matches=v.people.filter(p=>p.name===(m.isSelf?m.threadTitle:m.sender)&&!p.blocked);
    const group=m.kind==='group';
    const rooms=Object.entries(v.groups||{}).filter(([,g])=>g.active&&g.name===m.threadTitle);
    if (group && (rooms.length!==1||(!m.isSelf&&(matches.length!==1||!rooms[0][1].ids.includes(matches[0].id))))) continue;
    if (!group&&(matches.length!==1||!matches[0].friend))continue;
    const id=group?rooms[0][0]:matches[0].id;
    const sender=m.isSelf?'me':matches[0].id;
    const thread=list(s,id);
    if(thread.some(x=>x.source===source&&x.origin===m.id)) continue;
    const prior=thread.slice(-6).find(x=>!x.source&&x.text===m.text&&x.sender===sender&&!x.recalled&&
      (x.at===s.clock||(sync&&x.at===options.previousClock)));
    if (prior) {prior.source=source;prior.origin=m.id;continue;}
    const explicitMoney=!!(sync&&!group&&m.explicit&&/^\[(红包|转账)[：:]\s*[1-9]\d{0,4}元\]$/.test(m.text));
    const added=line(s,id,{sender,text:m.text,source,origin:m.id,read:false,explicitMoney,members:group?v.groups[id].ids.slice():undefined});
    if(explicitMoney){
      const terms=storyMoney(id,added);
      const priorBill=options.receipts?.find(r=>r.actorId===id&&r.kind===terms?.kind&&r.amount===terms.amount&&
        (phoneClock(r)===options.previousClock||phoneClock(r)===s.clock)&&r.status!=='returned'&&
        !thread.some(x=>x.receiptId===r.id||storyMoney(id,x)?.id===r.id));
      if(priorBill)added.receiptId=priorBill.id;
    }
    if(sync&&m.isSelf&&!explicitMoney&&now!=null) schedule(s,v,id,group?v.groups[id]:null,m.text,added,now,true);
    if (!m.isSelf) {
      if(sync)for(const x of thread)if(x.sender==='me')x.read=true;
      s.tasks=s.tasks.filter(t=>t.threadId!==id||t.actorId!==sender);
      notify(s,{threadId:id,id:added.id,sender:m.sender,actorId:sender,preview:m.text});
    }
  }
  return true;
}
export function digest(ph,actorIds=[],budget=260) {
  if(!ph?.social||ph.preferences.silent||!Array.isArray(actorIds))return '';
  const out=[];
  for(const id of actorIds.slice(0,4)) {
    const p=ph.people.find(x=>x.id===id&&x.friend&&!x.blocked);
    if(!p||ph.preferences[id]) continue;
    const n=ph.notes.filter(x=>x.actorId===id&&x.threadId===id&&!x.read).at(-1);
    if(n)out.push(p.name+'在微聊发来未读消息。');
    const r=ph.receipts.find(x=>x.actorId===id&&x.status==='accepted');
    if(r)out.push(p.name+'已领取款项，不重复结算。');
  }
  return out.join('').slice(0,Math.max(0,Math.min(Number(budget)||0,360)));
}

// Only exact appointments with a confirmed relative day or a numbered day produce reminders.
export function ingestCardFacts(s,v,data,filter) {
  let changed=false;
  const day=v.day;
  const planned=s.planned||={};
  for(const p of v.people) {
    if (!p.friend||p.blocked) continue;
    const life=data.active_girls?.[p.id]?.daily_life||data.collection?.roster?.[p.id]?.snapshot?.daily_life;
    const text=life?.availability||'';
    const match=text.match(/(?:约定|已约|约好|确认).*?(今天|明天|第(\d+)天).*?([01]?\d|2[0-3])[:：]([0-5]\d)/);
    const previous=planned[p.id];
    if (/取消|作废|未约定/.test(text)) {
      if(previous){delete planned[p.id];changed=true;}
      continue;
    }
    if (!match || filter.hit(text) || previous?.text===text) continue;
    const d=match[2]?Number(match[2]):day+Number(match[1]==='明天');
    planned[p.id]={text,when:(d-1)*1440+Number(match[3])*60+Number(match[4])};
    changed=true;
  }
  for(const row of data.collection?.moments||[]) {
    if (!row.visibility_verified || !row.text || filter.hit(row.text) || !friend(v,row.girl_id))continue;
    const id='card_'+row.girl_id+'_'+row.id;
    if(s.posts.some(p=>p.id===id))continue;
    s.posts.push({id,at:s.clock,author:row.girl_id,text:row.text,audience:['me'],origin:'剧情',
      private:!!row.private_only,likes:[],comments:[],reacted:true});
    changed=true;
  }
  return changed;
}
