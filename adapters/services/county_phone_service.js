import {residentLine} from '../../core/resident_voices.js';
import {storyDigest,storyMoney} from '../../core/county_story_sync.js';
import {publicExchange,resolvePublicExchangePlan,visibleExchanges} from '../../core/county_comments.js';
import {sharedHistory} from '../../core/county_social_memory.js';
import {pendingVoices,applyVoice,pendingReplies,deliverReply,resolveCommentPlan,socialAction,advanceSocial,socialView,acceptStory,digest,ingestCardFacts} from '../../core/county_phone_social.js';
import {openPhoneJournal} from './county_phone_journal.js';
import {saveAndCheck} from './county_write_guard.js';
import {mealProgress,phoneClock as phoneMinute,sources,blankPhone,notify,tick,visiblePhone,priceOf,basicAction} from '../../core/county_phone_rules.js';

const idFor=()=> 'ph_'+crypto.randomUUID().replaceAll('-','').slice(0,22);
const fail=(message,code='PHONE_REJECTED')=>({ok:false,error:{code,message}});
const success=data=>({ok:true,data});
const requireThat=(value,why)=>{if(!value) throw Error(why);};
export function createCountyPhoneService({writes,scope,filter,declaration,replyModel,commentModel=null,journal=openPhoneJournal(),kernel=()=>globalThis.__jinhePhoneKernel142}) {
  const prepare=Symbol('prepare'),deliver=Symbol('deliver'),planComment=Symbol('planComment'),planPublic=Symbol('planPublic'),commitComment=Symbol('commitComment');
  const voiceRead=Symbol('voiceRead'),voiceCommit=Symbol('voiceCommit');
  async function speak(a){
    if(!a.confirm||typeof commentModel!=='function')return fail('请确认使用酒馆模型');
    const plan=await run({type:voiceRead,app:a.app,key:a.key,stamp:a.stamp});
    if(!plan.ok)return plan;
    const {job}=plan.data;
    if(scope()?.stamp!==a.stamp)return fail(stale);
    const task=job.app?'根据应用里已经发生的事件写出本人这条'+job.kind+'。遵守星级和事实，不添加支付、订单或额外动作。':{联系:'主动给好友发一条微信，围绕话题自然开口',动态:'发一条新的朋友圈动态，不要写成回复',评论:'结合这条动态写一条好友评论'}[job.kind];
    try{
      const text=String(await commentModel({...job,platformName:'微信'+job.kind,postText:job.subject,
        userComment:task,writingTask:task,existingComments:[]})||'').trim();
      if(!text||/[<>]/.test(text)||filter().hit(text))throw Error();
      return run({type:voiceCommit,app:a.app,stamp:a.stamp,key:a.key,plan:plan.data,text:text.slice(0,180)});
    }catch{return fail('模型暂未返回可用内容，可重试。');}
  }
  function requestVoice(a){
    const key=JSON.stringify([a.stamp,a.key]);
    if(!inFlight.has(key))inFlight.set(key,speak(a).finally(()=>inFlight.delete(key)));
    return inFlight.get(key);
  }
  const inFlight=new Map();
  function answer(a){
    if(!['model','memory'].includes(a.mode))return Promise.resolve(fail('未选择模型，消息保留在本局'));
    const key=JSON.stringify([a.stamp,a.threadId,a.sent]);
    if(!inFlight.has(key))inFlight.set(key,generateAnswer(a).finally(()=>inFlight.delete(key)));
    return inFlight.get(key);
  }
  async function generateAnswer(a){
    const plan=await run({type:prepare,remember:a.mode==='memory',stamp:a.stamp,threadId:a.threadId,sent:a.sent});
    if(!plan.ok)return plan;
    let count=0;
    if(!plan.data.refs.length)return fail('这条消息已处理、过期或暂时不能回复');
    for(const ref of plan.data.refs){
      if(scope()?.stamp!==a.stamp)return fail(stale);
      let reply='';
      if(['model','memory'].includes(a.mode)&&!ref.attachment){
        try{
          const text=String(await replyModel(ref)||'').trim();
          if(text&&!filter().hit(text)&&!/[<>]/.test(text))reply=text.slice(0,280);
        }catch{}
        if(!reply)return fail('消息已发出，模型未能回复。可对原消息重试。','MODEL_UNAVAILABLE');
      }
      const result=await run({type:deliver,stamp:a.stamp,threadId:a.threadId,ref,reply,expected:plan.data.source});
      if(!result.ok)return result;
      if(result.data)count++;
    }
    return count?success({count}):fail('消息已变化，本次生成已丢弃');
  }
  const discussions=new Map();
  // Serialise a single discussion, leaving payments and other chats free to proceed.
  function submitComment(input){
    const {customReply:ignored,...a}=input;
    const isPost=a.type==='publicComment';
    const key=JSON.stringify([a.stamp,a.appId,isPost?a.postId:a.id]);
    const task=async()=>{
      if(a.localOnly||typeof commentModel!=='function')return run(a);
      const planned=await run({...a,type:isPost?planPublic:planComment});
      if(!planned.ok)return planned;
      if(!planned.data)return run(a);
      if(scope()?.stamp!==a.stamp)return fail(stale);
      let customReply='';
      try{
        const gen=String(await commentModel({...planned.data.plan,isPublicPlatform:isPost})||'').trim();
        if(gen&&!filter().hit(gen)&&!/[<>]/.test(gen))customReply=gen.slice(0,180);
      }catch{}
      const result=await run({...a,[commitComment]:planned.data,customReply});
      if(result.ok&&!customReply)result.notice='你的内容已保留，模型暂未回复。';
      return result;
    };
    const result=(discussions.get(key)||Promise.resolve()).then(task,task).catch(()=>fail('评论未能完成，请检查本局记录'));
    discussions.set(key,result);
    return result.finally(()=>{if(discussions.get(key)===result)discussions.delete(key);});
  }
  const quotes=new Map();
  const stale='聊天、回答或名单已变化，请重新打开';
  let queue=Promise.resolve();
  function run(action) {
    const origin=scope(), core=kernel(), config=declaration();
    if (!origin || !origin.key || !config?.freshStart || config.version!==1 ||
        !config.features?.includes('inbox') || !(origin.stage>=1) || core?.phoneStage!==origin.stage ||
        !core?.projectPhone || !core?.applyPhone) return Promise.resolve(fail('本卡未启用九号机新档功能','UNAVAILABLE'));
    const {key,stamp}=origin;
    const execute=async()=>{
      requireThat(scope()?.stamp===stamp && (!action.stamp || action.stamp===stamp),stale);
      const target=writes.capture();
      const rejected=writes.check(target);
      if (rejected && !(action.type==='visibility' && target.ready)) return rejected;
      const {stCtx,raw,swipeId,floorIndex}=target;
      const chain=sources(stCtx.chat.slice(0,floorIndex+1));
      const source=chain.at(-1);
      const check=()=>requireThat(scope()?.stamp===stamp && writes.isCurrent(target) &&
        sources(stCtx.chat.slice(0,floorIndex+1)).at(-1)===source,stale);
      const stored=await journal.load(key,chain);
      check();
      const state=stored.state||blankPhone();
      const data=JSON.parse(raw), view=core.projectPhone(data);
      const history=data.player.phone_book?.receipts||{};
      const receipts=Object.values(history).filter(r=>chain.includes(r.source));
      const hidden=filter();
      const valid=r=>!hidden.hit(JSON.stringify(r));
      const pending=stored.pending;
      const now=phoneMinute(view);
      const safe=r=> !r.actorId || view.people.some(p=>p.id===r.actorId&&!p.blocked);
      const features=origin.market;
      const storeEnabled=features?.includes('library') && core.marketVersion===1 && origin.stage===2;
      const residents=storeEnabled&&features.includes('residents')&&core.residentVersion===1;
      const economy=residents&&features.includes("economy")&&core.economyVersion===2&&config.features.includes("pay");
      const ctx={features,valid,now,view};
      const eligibleCompanies=()=>Object.entries(data.player.phone_book?.companies||{}).filter(([id,b])=>
        chain.includes(b.source)&&state.market?.apps.some(a=>a.id===id&&a.enabled&&valid(a.spec)&&(!a.spec.scene||economy&&a.granted.includes("economy"))));
      const money=config.features.includes('pay');
      const social=config.features.includes('social')&&origin.stage>=2;
      const save=async()=>{check(); await journal.save(key,source,state); check();};
      const readDisk=()=>saveAndCheck(stCtx,async()=>true,(_,rows)=>{
        const row=rows[floorIndex], stat=row?.variables?.[swipeId]?.stat_data;
        if (!stat || (row.swipe_id??0)!==swipeId || sources(rows.slice(0,floorIndex+1)).at(-1)!==source) return false;
        return JSON.stringify(stat.player?.phone_book)===JSON.stringify(data.player.phone_book) &&
          stat.player?.cash===data.player.cash;
      });
      async function commit(cmd) {
        requireThat(!pending,'上一笔还在核对，请到钱包查单');
        const prepared=core.applyPhone(data,{...cmd,source});
        if(cmd.kind==='residentVoices'){
          const book=prepared.data?.player?.phone_book;
          requireThat(Object.entries(cmd.voices).every(([k,v])=>residentLine(book,cmd.appId,k)===v),
            '角色卡未完整接收对白，请检查卡片版本');
        }
        requireThat(!prepared.receipt || valid(prepared.receipt),'该笔交易包含已隐藏人物');
        if (prepared.repeated) return success(prepared.receipt);
        requireThat((await readDisk())===true,'当前回答还未保存或其他标签已修改，请重开本局核对');
        check();
        await journal.pending(key,{id:cmd.id,source});
        check();
        const failed=await writes.commit(target,prepared.data,{kind:'gameplay'});
        if (failed) {
          if (failed.error?.code!=='SAVE_UNCERTAIN') await journal.pending(key,null);
          return failed;
        }
        check();
        try {await journal.pending(key,null);} catch {return fail('酒馆已保存，本机待核对记录清理失败，请查原单','SAVE_UNCERTAIN');}
        return success(prepared.receipt||{id:cmd.id});
      }
      const historyFor=(actor,exclude)=>sharedHistory(state,view,actor,{valid,receipts,exclude});
      const planFor=(action,isPublic)=>{
        const p=isPublic?resolvePublicExchangePlan(state,view,action,valid):resolveCommentPlan(state,view,action);
        return p&&valid(p)?p:null;
      };
      let voiceReports;
      const townVoice=(id,key)=>{
        if(!residents||![1,2].includes(core.residentVoiceVersion)||!features.includes('publish')||
            !eligibleCompanies().some(([appId])=>appId===id))return;
        const report=(voiceReports??=core.marketView(data).companies)[id];
        const event=report?.feed?.find(e=>e.key===key&&e.voice&&valid(e));
        if(!event||event.dialogue||residentLine(data.player.phone_book,id,key)||!chain.includes(report.source))return;
        const p=view.people.find(x=>x.id===event.actor&&!x.blocked&&valid(x.name));
        const app=state.market.apps.find(x=>x.id===id);
        if(!p||!app||state.preferences[p.id]||state.preferences.pause)return;
        const saved=(state.marketLines||[]).find(x=>x.key===key&&x.app===id&&x.source===report.source);
        if(saved||event.job&&!report.jobs.some(j=>j.id===event.job&&j.state===0)||
          event.topic&&event.topic!==report.topic?.key)return;
        const parent=event.parent&&report.feed.find(e=>e.key===event.parent&&valid(e));
        if(event.parent&&!parent)return;
        const prior=parent&&(state.marketLines||[]).find(x=>x.key===parent.key&&x.app===id&&x.source===report.source&&valid(x));
        const parentLine=parent&&residentLine(data.player.phone_book,id,parent.key);
        const context=event.topic?report.topic.text:(parentLine&&valid(parentLine)?parentLine:prior?.text||parent?.text||'');
        const subject=JSON.stringify({应用:app.spec.title,操作:event.kind,事实:event.text,
          星级:event.rating,公开上下文:String(context).slice(0,150)});
        if(!valid(subject))return;
        return {key,app:id,source:report.source,kind:event.kind,name:p.name,actor:p.id,affinity:p.affinity,subject};
      };
      async function saveVoices(appId,voices){
        const entries=Object.entries(voices||{});
        requireThat(entries.length>0&&entries.length<=8,'本次没有可保存的对白或超过八条');
        const rows=entries.map(([key,text])=>{
          const job=townVoice(appId,key);
          requireThat(job&&typeof text==='string'&&text.trim()&&text.length<=160&&!/[<>]/.test(text)&&valid(text),
            '事件已处理、已隐藏或已过期，请刷新');
          return {key,app:appId,source:job.source,text:text.trim()};
        });
        if(core.residentVoiceVersion>=2){
          return commit({id:idFor(),kind:'residentVoices',appId,voices:Object.fromEntries(rows.map(r=>[r.key,r.text]))});
        }
        state.marketLines=[...rows,...(state.marketLines||[])].slice(0,360);
        await save();
        return success(true);
      }
      if(action.type===voiceRead||action.type===voiceCommit){
        if(action.app){
          const job=townVoice(action.app,action.key);
          requireThat(job,'这条应用互动已处理、暂停或不可见');
          if(action.type===voiceRead)return success({job,source});
          requireThat(action.plan.source===source&&JSON.stringify(job)===JSON.stringify(action.plan.job)&&valid(action.text),stale);
          return saveVoices(job.app,{[job.key]:action.text.slice(0,160)});
        }
        const job=social&&pendingVoices(state,view,valid).find(x=>x.key===action.key);
        requireThat(job,'这条互动已过期或不可见');
        if(action.type===voiceRead)return success({job,source});
        requireThat(action.plan.source===source&&JSON.stringify(job)===JSON.stringify(action.plan.job)&&
          valid(action.text)&&applyVoice(state,view,job,action.text),stale);
        await save();return success(true);
      }
      if(action.type===planComment||action.type===planPublic){
        requireThat(social&&action.stamp===stamp,'社交未开启');
        if(state.preferences.commentModel===false)return success(null);
        const plan=planFor(action,action.type===planPublic);
        return success(plan?{source,plan}:null);
      }
      if(action[commitComment]){
        const expected=action[commitComment];
        const current=planFor(action,action.type==='publicComment');
        requireThat(expected.source===source&&JSON.stringify(current)===JSON.stringify(expected.plan),'讨论或回复人已变化，已丢弃旧回复');
        if(state.preferences.commentModel===false)action.customReply='';
      }
      if(action.type==='publicComment'){
        requireThat(social&&action.stamp===stamp,'社交未开启');
        const item=publicExchange(state,view,action,valid);
        if(item)await save();
        return success(item);
      }
      if(action.type==='sharedHistory'){
        requireThat(social&&valid(action.threadId),'会话不可用');
        return success(historyFor(action.threadId));
      }
      if(action.type===prepare||action.type===deliver){
        requireThat(social&&stamp===action.stamp&&/^(girl|group)_[a-z0-9_]+$/.test(action.threadId),'会话已变更');
        if(action.type===prepare){
          const refs=pendingReplies(state,view,action.threadId,action.sent).map(ref=>({
            ...ref,recentMessages:ref.recentMessages.filter(valid)
          })).filter(valid);
          for(const ref of refs)if(action.remember&&!ref.group&&!ref.attachment)
            ref.memory=historyFor(ref.actor,ref.sent).filter(h=>h.kind!=='receipt').slice(0,4);
          return success({source,refs});
        }
        if(source!==action.expected||!valid(action.ref)||!valid(action.reply))return success(false);
        const ref=action.ref;
        if(ref.memory&&JSON.stringify(ref.memory)!==JSON.stringify(historyFor(ref.actor,ref.sent).filter(h=>h.kind!=='receipt').slice(0,4)))return success(false);
        const added=deliverReply(state,view,action.threadId,ref,action.reply,{receipts,valid});
        if(added)await save();
        return success(added);
      }
      if(action.type==='market-ideas'){
        requireThat(storeEnabled&&features.includes('studio')&&action.stamp===stamp,'未开放工坊');
        const titles=new Set();
        for(const row of stCtx.chat.slice(-6)){
          if(row.is_user||row.is_system||row.is_hidden)continue;
          const prose=String(row.mes||'').replace(/<[^>]+>/g,'').slice(0,5000);
          for(const hit of prose.matchAll(/(?:打开|点进|软件|小程序|应用|叫|名为)[^。！？，]{0,12}?[「“《]([^」”》<>]{2,18})[」”》]/g))
            if(valid(hit[1]))titles.add(hit[1]);
        }
        return success([...titles].slice(-5));
      }
      if(action.type==='market-business'){
        const app=state.market?.apps.find(x=>x.id===action.id);
        requireThat(money&&storeEnabled&&features.includes('publish')&&action.stamp===stamp,'当前卡未开放经营');
        const operation=action.operation;
        if(operation==='scene'||operation==='publish'&&app?.spec.scene){
          requireThat(economy&&features.includes('scenes')&&core.sceneVersion===1&&app?.spec.scene&&app.granted.includes('economy'),'请使用统一经济版角色卡');
          if(operation==='scene')requireThat(eligibleCompanies().some(([id])=>id===action.id),'互动已停用');
        }
        if(['accept','finish','decline'].includes(operation)){
          requireThat(residents&&eligibleCompanies().some(([id])=>id===action.id)&&valid(action.job),'咨询不可见');
        }
        if(operation==='topic'){
          requireThat(residents&&typeof action.text==='string'&&valid(action.text)&&eligibleCompanies().some(([id])=>id===action.id),'当前话题不可见');
        }
        if(operation!=='withdraw'){
          requireThat(app?.enabled&&valid(app.spec)&&action.rev===state.market.rev,'应用已暂停、不可见或版本已变');
          if(operation==='claim') requireThat(chain.includes(data.player?.phone_book?.companies?.[app.id]?.source),'原发布回答失效，请先下架');
        }
        return commit({kind:'business',id:idFor(),appId:action.id,pages:app?.spec.pages,operation,scene:app?.spec.scene,input:action.input,options:app?.spec.options,text:action.text,job:action.job,
          expected:action.expected,day:action.day});
      }
      if(action.type==='market'){
        requireThat(storeEnabled && action.stamp===stamp,'当前卡未开启应用商城');
        const shop=await import('../../core/market.js');
        check();
        const market=state.market ||= shop.blankMarket();
        if(['toggle','update','rollback','uninstall'].includes(action.op)||action.op==='grant'&&action.key==='economy')
          requireThat(!data.player.phone_book?.companies?.[action.id],'请先在经营面板下架，再调整应用');
        const id=shop.setApp(market,action,ctx);
        await save();
        return success({id,rev:market.rev});
      }
      if (action.type==='tray') {
        requireThat(social,'未启用微聊');
        state.tray=(state.tray||[]).filter(x=>!action.remove?.includes(x.id));
        if(action.add){
          const {recipient,content}=action.add;
          const found=view.people.filter(x=>x.friend&&!x.blocked&&(x.name===recipient||x.id===recipient));
          requireThat(found.length===1 && typeof content==='string' && content.trim() && valid(content),'请先确认唯一好友和消息内容');
          state.tray.push({id:idFor(),actorId:found[0].id,recipient:found[0].name,content:content.trim().slice(0,300)});
        }
        const items=state.tray.filter(x=>valid(x)&&view.people.some(p=>p.friend&&p.id===x.actorId));
        if(action.add||action.remove) await save();
        return success({items,count:items.length,item:items.at(-1)});
      }
      if (action.type==='visibility') {
        for(const n of state.notes) if (!valid(n)) n.read=true;
        state.tasks=state.tasks.filter(valid);
        await save();
        return success(true);
      }
      if (action.type==='lookup') {
        const id=action.id;
        if (pending?.id===id) {
          requireThat(pending.source===source && await readDisk()===true,'请重新加载原回答后再查单');
          check();await journal.pending(key,null);
        }
        return success(receipts.find(r=>r.id===id&&valid(r))||null);
      }
      const authorized=(ref,grant)=>{
        if(!ref) return;
        const app=state.market?.apps?.find(x=>x.id===ref.id);
        requireThat(storeEnabled&&app?.enabled&&valid(app.spec)&&app.version===ref.version&&
          state.market.rev===ref.rev&&app.granted.includes(grant)&&features.includes(grant),'应用已变更或权限被撤销');
      };
      if(action.type==='app-share'){
        requireThat(action.ref && action.stamp===stamp && social,'未开启应用分享');
        authorized(action.ref,'friends');
        const text=String(action.text||'').trim().slice(0,260);
        requireThat(text && valid(text),'分享内容不可见');
        const threadId=action.threadId;
        requireThat(view.people.some(p=>p.id===threadId&&p.friend&&!p.blocked)||view.groups?.[threadId]?.active===true,'请先选择好友或群');
        socialAction(state,view,{type:'send',threadId,text});
        state.threads[threadId].at(-1).appTitle=state.market.apps.find(app=>app.id===action.ref.id).spec.title;
        await save();return success(true);
      }
      if (action.type==='preview') {
        requireThat(money,'此卡未开启付款');
        const {kind,sku,actorId='',groupId='',ids=[],amount,item}=action.input;
        const ref=action.input.appRef;
        if(ref||kind==='pool') {
          requireThat(ref && action.input.stamp===stamp && ['meal','pool'].includes(kind),'请从本局商家进入');
          authorized(ref,kind==='pool'?'pool':'food');
        }
        const price=priceOf(sku);
        if (['meal','live'].includes(kind)) requireThat(price && price===amount,'报价已变化');
        else if(kind==='pool')requireThat(storeEnabled&&features.includes('pool'),'未开启球桌预约');
        else requireThat(social&&['transfer','gift','group'].includes(kind),'暂不支持此交易');
        const cmd={kind,sku,actorId,amount,id:idFor(),source,groupId,ids,item:String(item||'').slice(0,40)};
        core.applyPhone(data,cmd);
        if (quotes.size>32) quotes.delete(quotes.keys().next().value);
        quotes.set(cmd.id,{cmd,stamp,ref:ref?{...ref}:null,revision:target.revision});
        return success({id:cmd.id,amount,balance:view.cash});
      }
      if (action.type==='confirm') {
        const q=quotes.get(action.id);
        requireThat(money && q?.stamp===stamp && q.cmd.source===source,stale);
        authorized(q.ref,q.cmd.kind==='pool'?'pool':'food');
        if (history[action.id]) return success(history[action.id]);
        requireThat(q.revision===target.revision,'交易对象或余额已变化，请重新确认');
        return commit(q.cmd);
      }
      const previousClock=state.clock;
      const importAnswer=()=>!target.msg?.is_system&&social&&!target.msg?.is_user&&acceptStory(state,view,target.msg?.mes,source,hidden,{
          sync:core.storySyncVersion===1&&economy,receipts,previousClock,
          user:floorIndex>0&&stCtx.chat[floorIndex-1].is_user&&!stCtx.chat[floorIndex-1].is_system?stCtx.chat[floorIndex-1].mes:''
        });
      const linked=core.storySyncVersion===1&&economy&&social;
      const peer=view.people.find(p=>p.id===action.threadId&&!p.blocked);
      if(action.type==='storyPayment'){
        const row=state.threads[action.threadId]?.find(m=>m.id===action.messageId);
        const terms=storyMoney(action.threadId||'',row);
        requireThat(linked&&peer?.friend&&action.stamp===stamp&&terms&&terms.id===action.id&&
          chain.includes(row.source)&&valid(row)&&!row.declined,'该笔款项已失效');
        if(row.receiptId)return success(history[row.receiptId]);
        if(history[terms.id])return success(history[terms.id]);
        requireThat(now!=null&&now>=row.at&&now-row.at<1440,'款项已过期');
        if(action.decline===true){row.declined=true;await save();return success(true);}
        requireThat(action.confirm===true,'请先确认收付款');
        return commit(terms);
      }
      if(action.type==='storyShare'){
        requireThat(linked&&peer?.friend&&action.stamp===stamp,'请先确认当前好友');
        (state.storyShare||={})[peer.id]=action.value===true;
        await save();return success(true);
      }
      if(action.type==='storyContact'){
        const request=state.requests?.[action.threadId];
        requireThat(linked&&peer?.known&&!peer.friend&&request&&request.id===action.id&&valid(request)&&chain.includes(request.source),'该好友申请已失效');
        if(action.accept===true){
          const r=await commit({id:idFor(),kind:'contact',operation:'approveStory',actorId:peer.id});
          if(!r.ok)return r;
        }
        delete state.requests[peer.id];
        state.notes=state.notes.filter(n=>n.id!==request.id);
        await save();return success(true);
      }
      if(action.type==='underworld'){
        requireThat(core.underworldSyncVersion>=1&&action.stamp===stamp,'当前角色卡未启用江湖单账本同步');
        return commit({id:action.id||idFor(),kind:'underworld',...(action.input||{})});
      }
      if(action.type==='residentVoices'){
        requireThat(action.stamp===stamp,stale);
        return saveVoices(action.appId,action.voices);
      }
      if(action.type==='dlcCast'){
        requireThat(core.dlcCastRegistry>=1&&action.stamp===stamp,'当前角色卡未启用DLC动态人物入卡');
        return commit({id:idFor(),kind:'dlcCast',actors:action.actors});
      }
      if(action.type==='publicBuzz'){
        requireThat(core.publicBuzzVersion>=1&&action.stamp===stamp,'当前角色卡未启用公开热搜回流');
        return commit({id:idFor(),kind:'publicBuzz',items:action.items});
      }
      if (action.type==='snapshot') {
        // A late floor signature or late MVU can invalidate the first notification.
        if(!pending&&core.storySyncVersion===1&&economy&&state.storySource!==source&&
           !target.msg?.is_user&&state.clock!=null&&now===state.clock&&importAnswer()) await save();
        const projection=social?socialView(state,view,hidden):{};
        if(social)projection.voices=pendingVoices(state,view,valid).map(({key,kind,name,subject})=>({key,kind,name,subject}));
        if(social)projection.exchanges=visibleExchanges(state,view,valid);
        const model=visiblePhone({...state,notes:state.notes.filter(n=>safe(n)&&(!n.exchangeId||projection.exchanges?.some(e=>e.id===n.exchangeId))&&
          (!n.postId||projection.posts?.some(p=>p.id===n.postId)))},view,hidden,receipts,pending?.id);
        Object.assign(model,projection);
        if(linked){
          for(const [id,rows] of Object.entries(model.threads)){
            for(const row of rows){
              const terms=storyMoney(id,row);
              if(!terms)continue;
              if(row.receiptId)terms.id=row.receiptId;
              const paid=history[terms.id];
              row.payment={...terms,status:row.receiptId&&!paid?'expired':paid?(paid.status||'received'):row.declined?'declined':
                now==null||now<row.at||now-row.at>=1440?'expired':'offer'};
            }
          }
          model.storyShare=Object.fromEntries(view.people.filter(p=>p.friend&&!p.blocked).map(p=>[p.id,!!state.storyShare?.[p.id]]));
          model.requests=Object.fromEntries(view.people.filter(p=>p.known&&!p.friend&&!p.blocked&&state.requests?.[p.id]&&valid(state.requests[p.id])).map(p=>[p.id,state.requests[p.id]]));
        }
        if(storeEnabled){
          const shop=await import('../../core/market.js');
          check();
          model.market=shop.marketSnapshot(state.market||shop.blankMarket(),ctx);
          const projection=core.marketView(data);
          model.market.slots=projection.slots;
          if(economy)model.market.economy=projection.economy;
          model.market.companies=projection.companies||{};
          if(residents){
            const visible=new Set(eligibleCompanies().map(([id])=>id));
            for(const [id,b] of Object.entries(model.market.companies)){
              if(!visible.has(id)){
                // A new browser has the card save but no installed app or permissions.
                if(chain.includes(b.source)&&!state.market?.apps.some(a=>a.id===id)){
                  for(const event of b.feed||[]){
                    const text=residentLine(data.player.phone_book,id,event.key);
                    const person=view.people.find(p=>p.id===event.actor&&!p.blocked);
                    if(person&&text&&valid(event)&&valid(text)&&valid(person.name)){
                      (model.market.savedVoices??=[]).push({name:person.name,kind:event.kind,text,at:event.at});
                    }
                  }
                }
                delete model.market.companies[id];
              }
              else {
                const lines=new Map((state.marketLines||[]).filter(x=>x.app===id&&x.source===b.source&&valid(x)).map(x=>[x.key,x.text]));
                b.feed=b.feed.filter(valid).map(e=>{
                  const line=residentLine(data.player.phone_book,id,e.key)||e.dialogue||lines.get(e.key);
                  return {...e,dialogue:line&&valid(line)?line:undefined,
                    canSpeak:e.voice&&!line&&!state.preferences.pause&&!state.preferences[e.actor]&&
                      (!e.topic||e.topic===b.topic?.key)&&(!e.job||b.jobs.some(j=>j.id===e.job&&j.state===0))&&
                      (!e.parent||b.feed.some(parent=>parent.key===e.parent&&valid(parent)))};
                });
                if(!economy)delete b.scene;
              }
            }
          }
        }
        if(!social) delete model.groups;
        if (social) model.people=model.people.map(({post,reply,...p})=>p);
        return success({...model,money,social});
      }
      if (['membership','contact','returnGift'].includes(action.type)) {
        requireThat(social,'社交未启用');
        const {actorId,operation,name,groupId,ids,original}=action;
        requireThat(!['accept','approveStory'].includes(operation),'等待对方确认');
        const result=await commit({id:idFor(),actorId,operation,name,groupId,ids,original,
          kind:action.type==='returnGift'?'resolve':action.type,decision:'returned'});
        if(result.ok && ['delete','block','leave','disband'].includes(operation)){
          const thread=groupId||actorId;
          state.tasks=state.tasks.filter(t=>t.actorId!==thread&&t.threadId!==thread);
          state.notes=state.notes.filter(n=>n.actorId!==thread&&n.threadId!==thread);
          delete state.drafts[thread];
          if(state.storyShare)delete state.storyShare[thread];
          if(state.requests)delete state.requests[thread];
          await save();
        }
        return result;
      }
      if (action.type==='tick') {
        if (pending) return success(false);
        const advanced=tick(state,view);
        if(advanced&&storeEnabled&&state.market){
          const shop=await import('../../core/market.js');
          ctx.companies=core.marketView(data).companies;
          shop.advanceMarket(state,ctx,notify,receipts);
        }
        const added=social&&ingestCardFacts(state,view,data,hidden);
        const imported=importAnswer();
        if (!advanced) {
          if(imported||added)await save();
          return success(!!imported);
        }
        if (social) {
          const batch=[];
          for (const person of view.people) {
            if (person.requested==null || person.blocked) continue;
            const elapsed=now-person.requested;
            if(elapsed>=1440 || elapsed>=person.delay) {
              batch.push({kind:'contact',actorId:person.id,operation:elapsed>=1440||person.affinity<0?'cancel':'accept'});
            }
          }
          let remaining=view.cash;
          for (const r of receipts) {
            if (!['gift','transfer'].includes(r.kind)||r.status!=='pending') continue;
            const p=view.people.find(x=>x.id===r.actorId);
            const elapsed=now-phoneMinute(r);
            const expired=elapsed>=1440;
            if (!expired&&(!p||elapsed<p.delay)) continue;
            const accepted=!expired && p?.friend&&!p.blocked&&p.affinity>=0&&remaining>=r.amount/100;
            if(accepted) remaining-=r.amount/100;
            batch.push({kind:'resolve',actorId:r.actorId,original:r.id,decision:accepted?'accepted':'returned'});
          }
          const eligible=residents?eligibleCompanies().map(([id])=>id):[];
          const funds=data.player.phone_book?.economy;
          const due=economy&&(view.day> (funds?.day||0)||view.people.some(p=>!p.blocked&&(p.known||p.friend)&&p.affinity>=0&&!funds?.accounts?.[p.id]))||eligible.some(id=>data.player.phone_book.companies[id].town?.slot<Math.floor(now/30));
          if (batch.length||due) {
            if(!money && batch.some(b=>b.kind==='resolve')) return fail('支付未启用');
            const result=await commit({kind:due?'townTick':'batch',eligible,id:idFor(),batch});
            if (!result.ok) return result;
            for (const b of batch) {
              const p=view.people.find(x=>x.id===b.actorId);
              if(!p) continue;
              notify(state,{id:(b.original||'friend_'+p.id+'_'+now),threadId:p.id,actorId:p.id,sender:p.name,
                preview:b.kind==='resolve'?(b.decision==='accepted'?'已收款':'款项已退回，未扣钱'):(b.operation==='accept'?'已通过好友申请':'申请未通过')});
            }
          }
          if(due){
            const fresh=target.vars.stat_data;
            for(const [id,report] of Object.entries(core.marketView(fresh).companies||{})){
              if(!eligible.includes(id))continue;
              const prior=data.player.phone_book.companies[id].town.slot;
              const recent=report.feed.filter(e=>e.at>prior*30&&valid(e));
              if(!recent.length)continue;
              const app=state.market.apps.find(x=>x.id===id);
              notify(state,{id:'town_'+recent[0].key,threadId:'market:'+id,sender:app.spec.title,
                preview:'县城里有 '+recent.length+' 条应用动态，点开查看'});
            }
          }
          advanceSocial(state,view,{receipts,valid});
        }
        for(const r of receipts) {
          if (r.kind!=='meal'||!valid(r)) continue;
          if (mealProgress(r,state.clock)==='delivered')
            notify(state,{id:r.id,threadId:'wallet',sender:'美团',preview:'外卖已到约定地点'});
        }
      } else if (!basicAction(state,action)) {
        requireThat(social,'社交未开启');
        requireThat(!hidden.hit(JSON.stringify(action)),'内容包含本局不可见人物');
        requireThat(!action.threadId||/^(girl|group)_[a-z0-9_]+$/.test(action.threadId),'会话编号错误');
        if (now!=null && ['send','post'].includes(action.type)) state.clock=state.clock??now;
        socialAction(state,view,action);
        if(action.type==='send'&&action.replyMode){
          const sent=state.threads[action.threadId].at(-1).id;
          await save();return success({sent});
        }
      }
      await save();
      return success(true);
    };
    const task=()=>globalThis.navigator?.locks?.request ? navigator.locks.request('jinhe-phone:'+key,execute) : execute();
    queue=queue.then(task,task).catch(e=>fail(e?.message||'本机存储不可用'));
    return queue;
  }
  return {
    async getTurnDigest(ref,actors,budget) {
      if (!ref || ref.stamp!==scope()?.stamp) return '';
      const cfg=declaration();
      if(!cfg?.features?.includes('social')||kernel()?.phoneStage!==cfg.stage) return '';
      const chat=writes.locate().stCtx?.chat||[];
      const ix=chat.findLastIndex(m=>!m.is_user&&m.variables?.[m.swipe_id??0]?.stat_data);
      if(ix<0)return '';
      const raw=chat[ix].variables[chat[ix].swipe_id??0].stat_data;
      const view=kernel().projectPhone(raw);
      const chain=sources(chat.slice(0,ix+1));
      const {state}=await journal.load(ref.key,chain);
      if(!state||ref.stamp!==scope()?.stamp)return '';
      const receipts=Object.values(raw.player?.phone_book?.receipts||{}).filter(r=>chain.includes(r.source));
      const memory=kernel().storySyncVersion===1?storyDigest(state,view,actors,filter(),phoneMinute(view)):'';
      const base=(memory+digest({...visiblePhone(state,view,filter(),receipts),social:true},actors,budget)).slice(0,Math.max(0,Math.min(Number(budget)||0,360)));
      if(!state.market||state.preferences.silent||!ref.market?.includes('publish')||!kernel().marketView)return base;
      const known=[];
      for(const [id,report] of Object.entries(kernel().marketView(raw).companies||{})){
        const app=state.market.apps.find(a=>a.id===id&&a.enabled&&a.granted.includes('story'));
        if(!app||!chain.includes(report.source)||filter().hit(JSON.stringify(app.spec)))continue;
        if(report.feed){
          for(const actor of actors){
            const p=view.people.find(x=>x.id===actor);
            const recent=report.feed.find(e=>e.actor===actor&&e.at>=phoneMinute(view)-1440);
            if(p&&recent&&!state.preferences[actor]&&!filter().hit(JSON.stringify(recent))){
              known.push(p.name+'在本局公开应用里有过「'+recent.kind+'」动作。仅知这项公开行为，不能推断私聊或账本。');
            }
          }
          continue;
        }
        for(const actor of report.fans){
          const p=view.people.find(x=>x.id===actor);
          if(p&&actors.includes(actor)&&!state.preferences[actor])known.push(p.name+'使用过玩家在县城公开的应用，未获授权的私聊和数据不可见。');
        }
      }
      return (base+known.join('')).slice(0,Math.max(0,Math.min(Number(budget)||0,360)));
    },
    tray:opts=>run({type:'tray',...opts}),
    refreshVisibility:()=>run({type:'visibility'}),
    snapshot:()=>run({type:'snapshot'}),
    dispatch:a=>a?.stamp?(a.type==='generateVoice'?requestVoice(a):a.type==='replyNow'?answer(a):['comment','publicComment'].includes(a.type)?submitComment(a):run(a)):Promise.resolve(fail(stale)),
    previewPayment:input=>run({type:'preview',input}),
    confirmPayment:id=>run({type:'confirm',id}),lookupAction:id=>run({type:'lookup',id}),
    tickConfirmed:()=>run({type:'tick'}),
  };
}
