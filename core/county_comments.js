import {notify,phoneClock} from './county_phone_rules.js';

export const socialChannels=Object.freeze({app_weibo:'微博',app_xhs:'小红书',app_tieba:'金河县吧',
  app_douyin:'抖音',app_twitter:'X',app_ins:'Instagram'});

// Public text depends only on the discussion and a public character interest.
// Never use private messages or payment history to compose a public reply.
export function localComment(text,p,index=0){
  const ball=['球桌','开台'].includes(p.topic);
  const choices=/几点|什么时候|哪天|周末/.test(text)?
    ['你想约哪天？我先看看时间。','下午还是晚上？定好了喊我。']:
    /多少钱|价格|贵不贵|预算/.test(text)?['得看你选哪种，先问清楚总价吧。','你预算多少？我也想比较一下。']:
    /在哪|地址|怎么走|位置/.test(text)?['你从哪边过来？我给你说路线。','要不私聊说位置？别在这儿留地址啦。']:
    /吃|喝|奶茶|夜宵|探店/.test(text)?['好吃的话记得告诉我店名呀。','下次探店带我一个，我来挑喝的。']:
    /谢谢|好看|喜欢|不错|真棒|好美/.test(text)?['谢谢呀，下回再拍点别的。','真的嘛？那我就放心发了。']:
    /球|一起|约|有空/.test(text)?[ball?'来打两局？你定时间。':'算我一个，定好时间喊我。','你还约了谁呀？']:
    /[?？]/.test(text)?['你具体想问哪一段？','这个我也在琢磨，你怎么看？']:
    [ball?'改天来球厅，咱们边打边聊。':'刚刷到这条，后来怎么样了？','这事听着有意思，接着说呀。'];
  return choices[index%choices.length];
}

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
  const earlier=prev.filter(e=>e.actor===p.id&&valid(e));
  const prior=earlier.at(-1);
  // A follow-up may refer to this public thread, never to a private chat.
  const custom=typeof a.customReply==='string'?a.customReply.trim().slice(0,180):'';
  const reply=(custom&&valid(custom))?custom:
    (prior&&/那就|行啊|好的|可以啊|还记得|上次|刚才/.test(text)?
    '你刚才说的「'+prior.text.slice(0,18)+'」，咱就接着这个聊吧。':
    localComment(text,p,earlier.length));
  if(!valid(reply))return null;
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
