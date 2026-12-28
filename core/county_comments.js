import {notify,phoneClock} from './county_phone_rules.js';

export const socialChannels=Object.freeze({app_weibo:'微博',app_xhs:'小红书',app_tieba:'金河县吧',
  app_douyin:'抖音',app_twitter:'X',app_ins:'Instagram',app_porn:'JinheHub'});

export function resolvePublicExchangePlan(s,v,a,valid){
  const at=phoneClock(v),{appId,postId}=a;
  const text=String(a.text||'').trim().slice(0,240);
  if(!Object.hasOwn(socialChannels,appId)||typeof postId!=='string'||!postId||postId.length>150||
     !text||!valid([a.author,text,postId])||at==null)return null;
  const entries=s.exchanges||[];
  const mine=a.author==='我';
  const friends=v.people.filter(p=>p.friend&&!p.blocked&&p.affinity>=0&&valid([p.name,p.id]));
  const matches=friends.filter(p=>p.name===a.author);
  const picks=mine||!v.people.some(p=>p.name===a.author)?
    friends.filter(p=>!s.preferences.pause&&!s.preferences[p.id]&&p.affinity>=25)
      .sort((x,y)=>y.affinity-x.affinity||x.id.localeCompare(y.id)):
    matches.length===1?matches:[];
  if(!picks.length)return null;
  const prev=entries.filter(e=>e.postId===postId&&e.appId===appId&&valid(e)&&friends.some(f=>f.id===e.actor));
  const p=picks[prev.length%picks.length];
  const recent=prev.at(-1);
  if(recent?.text===text&&recent.at===at)return null;
  return {
    actor:p.id,
    name:p.name,affinity:p.affinity,
    platformName:socialChannels[appId],
    postAuthor:a.author||p.name,
    postText:String(a.postText||a.title||'').slice(0,220),
    userComment:text,
    existingComments:prev.slice(-4).flatMap(e=>[{who:'我',text:e.text},{who:e.user,text:e.reply}]),
  };
}

export function publicExchange(s,v,a,valid){
  const at=phoneClock(v),{appId,postId}=a;
  const text=String(a.text||'').trim().slice(0,240);
  if(!Object.hasOwn(socialChannels,appId)||typeof postId!=='string'||!postId||postId.length>150||
     !text||!valid([a.author,text,postId])||at==null)throw Error('该讨论已不可见');
  const entries=s.exchanges||=[];
  const mine=a.author==='我';
  const friends=v.people.filter(p=>p.friend&&!p.blocked&&p.affinity>=0&&valid([p.name,p.id]));
  const matches=friends.filter(p=>p.name===a.author);
  const picks=mine||!v.people.some(p=>p.name===a.author)?
    friends.filter(p=>!s.preferences.pause&&!s.preferences[p.id]&&p.affinity>=25)
      .sort((a,b)=>b.affinity-a.affinity||a.id.localeCompare(b.id)):
    matches.length===1?matches:[];
  if(!picks.length)return null;
  const prev=entries.filter(e=>e.postId===postId&&e.appId===appId&&valid(e)&&friends.some(f=>f.id===e.actor));
  const p=picks[prev.length%picks.length];
  const recent=prev.at(-1);
  if(recent?.text===text&&recent.at===at)return recent;
  const reply=typeof a.customReply==='string'?a.customReply.trim().slice(0,180):'';
  if(!reply||!valid(reply))return null;
  const item={id:'exchange_'+(++s.seq),postId,actor:p.id,author:a.author,appId,channel:socialChannels[appId],
    at,text,reply,user:p.name,isAuthor:p.name===a.author};
  entries.push(item);
  s.exchanges=entries.slice(-96);
  notify(s,{id:item.id,threadId:appId,appId,targetId:postId,actorId:p.id,sender:p.name,
    preview:reply,exchangeId:item.id,at});
  return item;
}

export function visibleExchanges(s,v,valid){
  const allowed=new Set(v.people.filter(p=>p.friend&&!p.blocked).map(p=>p.id));
  return (s.exchanges||[]).filter(e=>allowed.has(e.actor)&&valid(e));
}
