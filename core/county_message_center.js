import {socialChannels} from './county_comments.js';

// The inbox's latestNotification mirrors an existing county note. Do not add it a second time.
export function messageRows(ph,local,filter){
  const rows=[],seen=new Set();
  for(const n of [...(ph.notes||[])].reverse()){
    if(filter?.hit?.(JSON.stringify(n)))continue;
    const key='journal:'+n.id;
    if(seen.has(key))continue;
    seen.add(key);
    let app=n.appId,group='互动',thread=null,target=n.targetId||n.postId;
    if(!app){
      if(n.threadId==='moments')app='moments';
      else if(n.threadId==='wallet'){group='交易';app=n.sender==='美团'?'app_meituan':'wallet';}
      else if(n.threadId?.startsWith('market:')){
        group='应用';
        app=ph.market?.apps?.some(a=>a.enabled&&'market:'+a.id===n.threadId)?n.threadId:'os7_store';
      }else{
        group='聊天';app='chat';thread=n.threadId;
      }
    }
    const channel=socialChannels[app]||({chat:'微信',moments:'朋友圈',wallet:'零钱',app_meituan:'美团'})[app]||'工坊';
    const when=Number.isFinite(n.at)?'第'+(Math.floor(n.at/1440)+1)+'天 '+[Math.floor(n.at/60)%24,n.at%60].map(x=>String(x).padStart(2,'0')).join(':'):'';
    rows.push({key,id:n.id,source:'journal',group,app,target,thread,channel,when,title:n.sender,
      preview:n.preview,read:!!n.read,muted:!!(ph.preferences[n.threadId]||ph.preferences[n.actorId])});
  }
  for(const n of local||[]){
    const key='app:'+n.id;
    if(seen.has(key)||filter?.hit?.(JSON.stringify(n)))continue;
    seen.add(key);
    const app=n.appId||'home',thread=app==='chat'?n.targetId:null;
    if(thread&&!ph.people?.some(p=>p.id===thread&&p.friend&&!p.blocked)&&!ph.groups?.[thread]?.active)continue;
    rows.push({key,id:n.id,source:'app',app,thread,group:app==='chat'?'聊天':app==='app_meituan'?'交易':socialChannels[app]?'互动':'应用',
      channel:n.tag||socialChannels[app]||'应用',when:n.time?'本机 '+n.time:'',title:n.title,preview:n.preview,
      read:!!n.read,muted:!!ph.preferences[thread]});
  }
  return rows.sort((a,b)=>Number(a.read||a.muted)-Number(b.read||b.muted));
}
