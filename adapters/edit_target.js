import {newInstallId} from '../core/chat_scope.js';
import {applyChanges} from '../core/edit_plan.js';
export function target(chat){
 const msg=chat?.at(-1),swipe=msg?.swipe_id??0;
 if(!msg||msg.is_user||msg.is_system||msg.is_streaming||msg.extra?.is_streaming||
    [msg,msg.extra].some(x=>x&&(x.hidden||x.private||x.is_hidden||x.is_private||x.isHidden||x.isPrivate||x.visible===false))||!Number.isSafeInteger(swipe)||swipe<0||
    (msg.swipes?.length&&msg.swipes[swipe]!==msg.mes))return null;
 const row=msg.variables?.[swipe],data=row?.stat_data;
 return data&&typeof data==='object'&&!Array.isArray(data)?{msg,swipe,row,data}:null;
}
// Verify persistence independently. saveChat may resolve without having written anything.
async function saved(ctx,s){
 const res=await fetch('/api/chats/get',{method:'POST',headers:ctx.getRequestHeaders(),
  body:JSON.stringify({avatar_url:s.avatar,ch_name:s.cardName,file_name:s.rawChatId})});
 if(!res.ok)throw Error('酒馆暂时无法核对存档');
 const rows=await res.json();
 if(!Array.isArray(rows))throw Error('存档不可读');
 return rows[0]?.chat_metadata?rows.slice(1):rows;
}
function same(rows,ctx,t,expected){
 const disk=target(rows);
 return rows.length===ctx.chat.length&&disk&&disk.swipe===t.swipe&&disk.msg.mes===t.msg.mes&&
   disk.msg.send_date===t.msg.send_date&&JSON.stringify(disk.data)===expected;
}
export async function commit({ctx,s,valid,local,save,changes,expected,read=saved}){
 const t=target(ctx.chat);
 function check(){
  if(!valid()||s.cardId||!t||ctx.groupId||ctx.isGenerating?.()||s.generating||!ctx.saveChat||
    t.row!==target(ctx.chat)?.row||JSON.stringify(t.row.stat_data)!==expected)throw Error('当前回答变动、正在生成或由角色卡管理，未提交');
 }
 check();
 const next=applyChanges(t.data,changes);
 if(local.history?.[0]?.answer===s.answerKey&&local.history[0].status==='待核对'&&
    JSON.stringify(local.history[0].changes)===JSON.stringify(changes))throw Error('这次修改尚待核对，请先重载存档');
 const disk=await read(ctx,s);
 check();
 if(!same(disk,ctx,t,expected))throw Error('酒馆存档与页面不一致，请先重载核对');
 const receipt={id:newInstallId(),answer:s.answerKey,at:Date.now(),changes,status:'待核对'};
 local.history=[receipt,...(local.history||[])].slice(0,12);
 await save();
 check();
 t.row.stat_data=next;
 try{await ctx.saveChat();}
 catch{
  if(valid()&&t.row.stat_data===next)t.row.stat_data=t.data;
  throw Error('保存失败，重载核对后再操作');
 }
 if(!valid())throw Error('已切换，请回原存档核对');
 const rows=await read(ctx,s);
 if(!valid()||!same(rows,ctx,t,JSON.stringify(next))||JSON.stringify(target(ctx.chat)?.data)!==JSON.stringify(next))
  throw Error('写入结果待核对，请重新载入，勿重复提交');
 receipt.status='已验证';await save();
 return receipt;
}
