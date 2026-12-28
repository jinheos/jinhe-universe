// Rebuild local responses from this chat's journal when a social app opens.
export function repliesFor(model,appId,id){
  return (model.countyPhone?.exchanges||[]).filter(r=>r.appId===appId&&r.postId===String(id))
    .map(r=>({user:r.user,text:r.reply,isAuthor:r.isAuthor,likes:0,handle:'同城'}));
}
export async function exchange(api,model,appId,id,author,text,alive,onToast,postText=''){
  if(!model?.countyPhone?.social||!alive())return;
  const stamp=model.countyScope?.stamp;
  const result=await api.phone.dispatch({type:'publicComment',stamp,appId,postId:String(id),author,text,postText:String(postText||'').slice(0,220)});
  if(!alive()||api.phone.countyScope()?.stamp!==stamp)return;
  if(!result.ok){onToast(result.error.message,'warning');return;}
  if(result.notice)onToast(result.notice,'warning');
  if(result.data){
    const list=model.countyPhone.exchanges||=[];
    if(!list.some(r=>r.id===result.data.id))list.push(result.data);
    model.countyPhone.exchanges=list.slice(-96);
  }
}
