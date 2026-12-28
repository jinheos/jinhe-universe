import {captureChatScope} from '../../core/chat_scope.js';
import {COUNTY_PRESETS,PEOPLE_KEY,VISIBILITY_KEY,peopleScope,visibilityScope,scopedCountyFilter} from '../../core/county_visibility.js';
import {saveAndCheck} from './county_write_guard.js';
import {sources,mealProgress,phoneClock} from '../../core/county_phone_rules.js';
import {storyMoney} from '../../core/county_story_sync.js';
import {openPhoneJournal} from './county_phone_journal.js';

const fail=message=>({ok:false,error:{code:'PEOPLE_CHANGE',message}});
const stale='聊天、回答或名单已变化，请刷新名单';
const journal=openPhoneJournal();

export function checkTransactions(raw,ids,now,local){
  const book=raw.player.phone_book||{};
  if(local?.pending)throw Error('钱包有待核对的交易，请先查单');
  for(const id of ids){
    if(raw.player.phone_gifts?.some(g=>g.personId===id&&g.status==='pending')||
       Object.values(book.receipts||{}).some(r=>r.actorId===id&&(r.status==='pending'||
         r.kind==='meal'&&['placed','shipping'].includes(mealProgress(r,now)))))
      throw Error('所选人物有待收款或配送中的订单，请先处理');
    for(const row of local?.state?.threads?.[id]||[]){
      const terms=storyMoney(id,row);
      if(terms&&!row.declined&&!row.receiptId&&!book.receipts?.[terms.id]&&
          now!=null&&now>=row.at&&now-row.at<1440)throw Error('请先处理微信里的红包或转账');
    }
    for(const b of Object.values(book.companies||{})){
      if(b.town?.jobs?.some(j=>j.actor===id&&j.state===1)||
         b.town?.scene?.runs?.some(r=>(r.owner===id||r.guest===id)&&(r.status==='进行中'||r.auto)))
        throw Error('所选人物有未完成的工坊订单、订阅或委托，请先结清');
    }
  }
}

export async function peopleRequest({api,writes,getSessionContext,getSTContext,sessionEpoch,busy,setBusy,method,options}){
  const ctx=getSessionContext(), st=getSTContext(), meta=st?.chatMetadata;
  if(!meta||!ctx?.chatKey||(!ctx.cardId&&!ctx.cardName)||ctx.isGroup||ctx.blocked||ctx.source==='group_disabled')
    return fail('请打开单人聊天后再管理人物');
  const scope=captureChatScope(ctx), key=peopleScope(ctx), vk=visibilityScope(ctx);
  const county=ctx.cardId==='jinhe.modern.county';
  const target=writes.capture(), raw=target.statData;
  const core=globalThis.__jinhePhoneKernel142;
  const linked=county&&target.ready&&ctx.declaration?.os7?.peopleVersion===1&&core?.peopleVersion===1;
  const prev=meta[PEOPLE_KEY], old=meta[VISIBILITY_KEY];
  const book=prev?.[key]||{}, rows={...book.rows};
  const hidden=new Set(county&&Array.isArray(old?.[vk])?old[vk]:[]);
  const people=new Map();
  const add=(id,name,kind,profile=false)=>{
    if(!id||!name||people.has(id))return;
    people.set(id,{id,name,kind,profile,status:rows[id]?.status||(hidden.has(id)?'hidden':'visible')});
  };
  if(county){
    const roster=raw?.collection?.roster||{}, active=raw?.active_girls||{}, dlc=raw?.player?.phone_book?.dlcActors||{};
    for(const id of new Set([...Object.keys(COUNTY_PRESETS),...Object.keys(roster),...Object.keys(active),...Object.keys(dlc)])){
      if(!/^girl_[a-z0-9_]+$/.test(id))continue;
      const name=COUNTY_PRESETS[id]||active[id]?.name||roster[id]?.snapshot?.name||roster[id]?.name||dlc[id]?.name;
      if(raw?.collection?.removed_presets?.includes(id)&&!rows[id])rows[id]={name,profile:true,status:'deleted',kind:'预设'};
      add(id,name,COUNTY_PRESETS[id]?'预设':dlc[id]?'扩展':'剧情',true);
    }
  }
  for(const [id,r] of Object.entries(rows))add(id,r.name,r.kind,r.profile);
  const studio=await api.characterStudio.list();
  if(!studio?.ok)return fail('未能读取人物名册');
  const names=new Set([...people.values()].map(p=>p.name));
  for(const r of studio.data.characters){
    if(r.role==='protagonist'||!r.name||names.has(r.name))continue;
    add('studio:'+r.actorKey,r.name,r.manual?'手动':'识别');
    names.add(r.name);
  }
  const current=()=>scope.isCurrent(getSessionContext())&&peopleScope(getSessionContext())===key&&
    getSTContext()?.chatMetadata===meta&&meta[PEOPLE_KEY]===prev&&meta[VISIBILITY_KEY]===old&&
    st.chat?.at(-1)===target.msg&&(target.msg?.swipe_id??0)===target.swipeId&&
    (!county||!target.ready||writes.isCurrent(target)&&JSON.stringify(writes.locate().statData)===target.raw);
  if(!current())return fail(stale);
  const list=[...people.values()];
  const stamp=JSON.stringify([key,sessionEpoch,book.rev||0,target.floorIndex,target.swipeId,county?target.revision:0,list]);
  if(method==='list')return {ok:true,data:{people:list,stamp,linked,county}};
  const {action,ids,stamp:expected}=options||{};
  if(expected!==stamp)return fail(stale);
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||!['hide','delete','restore'].includes(action))return fail('请选择人物和操作');
  const selected=ids.map(id=>people.get(id));
  if(selected.some(r=>!r||(action==='restore'?r.status==='visible':r.status==='deleted'||action==='hide'&&r.status==='hidden')))return fail(stale);
  if(busy()||writes.isPending()||typeof st.saveChat!=='function')return fail('当前不能保存，请稍后再试');
  const profiles=selected.filter(r=>r.profile);
  const edit=profiles.filter(r=>action==='delete'||r.status==='deleted');
  if(edit.length&&!linked)return fail('请使用已接入人物管理的 6.2 夜归版，并等待本楼变量就绪');
  try{
    if(profiles.length&&action!=='restore'&&target.ready&&core?.projectPhone&&api.phone.countyScope()?.stage>=2){
      const local=await journal.load(api.phone.countyScope().key,sources(st.chat));
      checkTransactions(raw,profiles.map(r=>r.id),phoneClock(core.projectPhone(raw)),local);
    }
    if(typeof st.getRequestHeaders==='function'){
      const same=await saveAndCheck(st,async()=>true,(metadata,messages)=>{
        const row=messages[target.floorIndex];
        return messages.length===target.floorIndex+1&&row?.mes===target.msg?.mes&&
          (row?.swipe_id??0)===target.swipeId&&
          (!edit.length||JSON.stringify(row?.variables?.[target.swipeId]?.stat_data)===target.raw)&&
          JSON.stringify(metadata[PEOPLE_KEY]?.[key])===JSON.stringify(prev?.[key])&&
          JSON.stringify(metadata[VISIBILITY_KEY]?.[vk])===JSON.stringify(old?.[vk]);
      });
      if(same!==true)return fail('本楼尚未保存或已在别处修改，请重新打开聊天核对');
    }
    if(!current()||busy()||writes.isPending())return fail(stale);
    const result=edit.length?core.managePeople(JSON.parse(target.raw),action,edit.map(r=>({id:r.id,backup:rows[r.id]?.backup}))):null;
    for(const {id,name,kind,profile} of selected){
      if(action==='restore'){delete rows[id];hidden.delete(id);}
      else if(action==='hide'&&profile&&COUNTY_PRESETS[id])hidden.add(id);
      else {
        hidden.delete(id);
        rows[id]={name,kind,profile,status:action==='delete'?'deleted':'hidden',backup:result?.archive?.[id]};
      }
    }
    const next={...prev,[key]:{rev:(book.rev||0)+1,rows}};
    const vis=county?{...old,[vk]:[...hidden]}:old;
    const verifyLocal=m=>JSON.stringify(m?.[PEOPLE_KEY]?.[key])===JSON.stringify(next[key])&&
      (!county||JSON.stringify(m?.[VISIBILITY_KEY]?.[vk])===JSON.stringify(vis[vk]));
    const saveLocal=()=>{
      meta[PEOPLE_KEY]=next;
      if(county)meta[VISIBILITY_KEY]=vis;
      return ()=>{
        if(meta[PEOPLE_KEY]!==next||meta[VISIBILITY_KEY]!==vis)return false;
        if(prev===undefined)delete meta[PEOPLE_KEY];else meta[PEOPLE_KEY]=prev;
        if(county){if(old===undefined)delete meta[VISIBILITY_KEY];else meta[VISIBILITY_KEY]=old;}
        return true;
      };
    };
    if(result){
      const nextCast=scopedCountyFilter(ctx,{[PEOPLE_KEY]:next,[VISIBILITY_KEY]:vis}).hidden.join(',');
      const error=await writes.commit(target,result.data,{kind:'people',saveLocal,verifyLocal,nextCast});
      if(error)return error;
    }else{
      setBusy(true);
      const rollback=saveLocal();
      let timer;
      try{
        const saved=await Promise.race([saveAndCheck(st,st.saveChat,verifyLocal),
          new Promise(resolve=>{timer=setTimeout(()=>resolve('uncertain'),30000);})]);
        if(saved===false)throw Error('保存失败');
        if(saved==='uncertain'||!scope.isCurrent(getSessionContext())||getSTContext()?.chatMetadata!==meta||!verifyLocal(meta))return fail('保存结果待核对，请回原聊天检查');
      }catch(e){rollback();throw e;}finally{clearTimeout(timer);setBusy(false);}
    }
    if(county&&action!=='restore'&&scope.isCurrent(getSessionContext()))await api.countyControl.freshPhone.refreshVisibility();
    return {ok:true,data:{count:selected.length}};
  }catch(e){return fail(e?.message||'无法保存人物变更');}
}

export async function savePresets({api,getSessionContext,getSTContext,getPresetVisibility,writes,errResp,okResp,busy,setBusy},{ stamp, hidden, requestId = null } = {}) {
  const current = getPresetVisibility();
  const ctx = getSessionContext();
  const scope = captureChatScope(ctx);
  const st = getSTContext();
  const metadata = st?.chatMetadata;
  if (!current || current.stamp !== stamp || !scope.isCurrent(ctx))
    return errResp(requestId, 'STALE_TARGET', '当前存档或人物名单已变化，请重新打开人物管理。');
  if (!Array.isArray(hidden) || hidden.some(id => !Object.hasOwn(COUNTY_PRESETS, id)))
    return errResp(requestId, 'INVALID_PRESET', '只能选择当前卡的预设人物。');
  if (!metadata || typeof st.saveChat !== 'function')
    return errResp(requestId, 'NO_SAVE', '请先打开可以保存的单人聊天。');
  if (busy() || writes.isPending())
    return errResp(requestId, 'WRITE_BUSY', '上一项修改还在保存，请稍后重试。');
  const records=metadata[PEOPLE_KEY]?.[peopleScope(ctx)]?.rows||{};
  if(Object.keys(records).some(id=>Object.hasOwn(COUNTY_PRESETS,id)&&!hidden.includes(id)))
    return errResp(requestId,'RECYCLED','请先从本档人物回收站恢复已删除的人物');
  const before = metadata[VISIBILITY_KEY];
  const next = { ...before, [visibilityScope(ctx)]: [...new Set(hidden)] };
  let timer;
  setBusy(true);
  try {
    metadata[VISIBILITY_KEY] = next;
    const timeout = Symbol();
    const result = await Promise.race([saveAndCheck(st, st.saveChat, saved =>
      JSON.stringify(saved[VISIBILITY_KEY]) === JSON.stringify(next)), new Promise(resolve => {
      timer = setTimeout(() => resolve(timeout), 30000);
    })]);
    if (result === false || result?.ok === false) throw Error('save rejected');
    if (result === timeout || result === 'uncertain' || !scope.isCurrent(getSessionContext()) || getSTContext()?.chatMetadata !== metadata ||
        metadata[VISIBILITY_KEY] !== next)
      return errResp(requestId, 'SAVE_UNCERTAIN', '保存期间发生切换或超时，请回原存档核对名单。');
    if (ctx.declaration?.os7?.countyPhone?.stage>=2 && hidden.length)
      await api.countyControl.freshPhone.refreshVisibility();
    return okResp(requestId, getPresetVisibility());
  } catch {
    if (metadata[VISIBILITY_KEY] === next) {
      if (before === undefined) delete metadata[VISIBILITY_KEY];
      else metadata[VISIBILITY_KEY] = before;
    }
    return errResp(requestId, 'SAVE_FAILED', '名单保存失败，请重新打开检查。');
  } finally {
    clearTimeout(timer);
    setBusy(false);
  }
}
