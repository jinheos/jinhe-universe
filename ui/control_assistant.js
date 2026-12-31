import {inputLimits} from '../core/prompt_budget_center.js';
import {loadConfig,outputFor} from './generation_settings.js';
import {
 diagnose,
 parseReply,
 systemPrompt,
 safeQuestion,
 verifyProposalFreshness,
 normalizeSessions,
 createSession,
 renameSession,
 searchSessions,
 exportRedactedSession,
} from '../core/assistant_actions.js';
import {variables} from '../core/edit_plan.js';
import {target} from '../adapters/edit_target.js';

export function page({api,el,line,field,btn,main,s,ctx,local,go,save,update,proposal,valid,say}){
 const sessions=normalizeSessions(local.assistantSessions,local.assistant||[]);
 const activeId=sessions.some(x=>x.id===local.activeAssistantSession)?local.activeAssistantSession:sessions[0].id;
 const currentSession=sessions.find(x=>x.id===activeId)||sessions[0];
 const history=currentSession.records||[];

 const banner=el('div','','jh82-app-banner');
 const bm=el('div','','jh82-app-banner-meta');
 bm.append(el('strong','金河智能管家 · 排障与操作助手'),el('small','先本机免费解答，只有你点确认发送才会请求酒馆模型。'));
 banner.append(el('span','🤖','jh82-app-ico'),bm);
 main.append(banner,el('h3','想解决什么问题？'));

 // 多会话切换、新建、改名、搜索与脱敏导出
 const sessPanel=el('details');
 const sessPick=el('select');sessPick.setAttribute('aria-label','切换管家会话');
 for(const item of sessions)sessPick.add(new Option(item.title+'（'+item.records.length+' 条）',item.id));
 sessPick.value=activeId;
 sessPick.onchange=()=>update({activeAssistantSession:sessPick.value,assistantSessions:sessions},'已切换管家会话');
 const newTitle=field('新建或重命名会话',currentSession.title);
 const searchQ=field('搜本档管家会话');
 const searchOut=el('div');
 const renderSearch=()=>{
  searchOut.replaceChildren();
  const hits=searchSessions(sessions,searchQ.value);
  for(const hit of hits)searchOut.append(btn(hit.title+'（'+hit.records.length+'）',()=>update({activeAssistantSession:hit.id,assistantSessions:sessions})));
 };
 searchQ.oninput=renderSearch;
 sessPanel.append(
  el('summary','多会话管理（当前：'+currentSession.title+' · 共 '+sessions.length+' 个）'),
  line(sessPick,btn('脱敏导出文本',()=>{
   const text=exportRedactedSession(currentSession);
   const a=el('a');
   a.download='jinhe-assistant-redacted.txt';
   a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
   say?.('已导出脱敏管家记录');
  })),
  line(newTitle,
   btn('新建会话',()=>{
    const res=createSession(sessions,newTitle.value);
    return update({assistantSessions:res.sessions,activeAssistantSession:res.activeId},'已新建管家会话');
   }),
   btn('改名',()=>update({assistantSessions:renameSession(sessions,activeId,newTitle.value)},'已重命名会话')),
  ),
  searchQ,searchOut,
 );
 main.append(sessPanel);

 const question=field('比如手机不见了'),answer=el('div');
 function check(){
  const [text,key]=diagnose(question.value,s,ctx);
  answer.replaceChildren(el('p',text),btn('去处理',()=>go(key)));
 }
 main.append(line(question,btn('本机检查',check,'active')),answer);
 const chips=el('div','','jh82-chip-row');
 for(const x of ['手机不见了','为什么不回复','删楼后变量不动','余额不对','没有出图','修改关系','做个背包'])chips.append(btn(x,()=>{question.value=x;check();}));
 main.append(chips);

 // 上下文抽屉：指定数值（最多 12 项）+ 可选已发生手记事件（最多 5 条）
 const options=el('details'),data=!s.cardId&&target(ctx.chat)?.data,expected=JSON.stringify(data),selected=[];
 options.append(el('summary','可选上下文 · 指定数值（最多 12 项）与手记事件（最多 5 条）'));
 for(const row of variables(data).filter(x=>typeof x.value==='number'&&!x.locked).slice(0,100)){
   const input=el('input');input.type='checkbox';
   const label=el('label');label.append(input,el('span',row.path.join(' › ')+' · '+row.value));
   options.append(line(label));selected.push([row,input]);
 }
 const selectedEvents=[];
 for(const ev of (local.events||[]).filter(x=>x.kind!=='已撤销'&&x.kind!=='计划').slice(-20)){
  const input=el('input');input.type='checkbox';
  const label=el('label');label.append(input,el('span','事件 · '+ev.text.slice(0,40)));
  options.append(line(label));selectedEvents.push([ev,input]);
 }
 const prior=el('input');prior.type='checkbox';
 const box=el('article');
 main.append(options,line(prior,el('span','带上最近三轮管家对话')),btn('预览发送给酒馆',async()=>{
  const lim=inputLimits(await loadConfig(api));
  if(!valid())return;
  const rows=selected.filter(([,x])=>x.checked).map(([row])=>row);
  if(rows.length>12)throw Error('最多选择 12 项数值');
  const pickedEvents=selectedEvents.filter(([,x])=>x.checked).map(([ev])=>ev.text.slice(0,120));
  if(pickedEvents.length>5)throw Error('最多附带 5 条手记事件');
  const payload={
   question:safeQuestion(question.value,lim.assistantText),
   fields:rows.map(x=>({name:x.path.join(' › '),value:x.value})),
   ...(pickedEvents.length?{events:pickedEvents}:{}),
   history:prior.checked?history.slice(-3):[],
  };
  const prompt=JSON.stringify(payload);
  const pre=el('p',systemPrompt+'\n'+prompt);
  box.replaceChildren(el('h3','酒馆当前模型 · '+(systemPrompt.length+prompt.length)+' 字'),pre,
    btn('确认发送给模型',async()=>{
     if(!ctx.generateRaw)throw Error('请先连接酒馆模型');
     let reply;
     try{
      const opts=await outputFor(api,'assistant');
     if(!valid())return;
     const raw=await ctx.generateRaw({prompt,systemPrompt,...opts,quietToLoud:false,trimNames:false});
      if(!valid())return;
      reply=parseReply(raw,rows,lim.assistantReply);
     }catch{throw Error('没有取得有效建议。问题已保留，请核对连接或重试。');}
     const record={question:payload.question,answer:reply.answer};
     const nextRecords=[...history,record].slice(-30);
     local.assistant=nextRecords;
     local.assistantSessions=sessions.map(x=>x.id===activeId?{...x,records:nextRecords}:x);
     local.activeAssistantSession=activeId;
     await save();if(!valid())return;
     box.replaceChildren(el('h3','管家建议'),el('p',reply.answer),btn('继续提问',()=>go('assistant')));
     if(reply.change)box.append(btn('预览建议改动',()=>{
      const fresh=verifyProposalFreshness(reply.change,target(ctx.chat)?.data);
      if(!fresh.fresh)throw Error(fresh.reason);
      proposal([reply.change],expected);
     }));
     if(reply.route)box.append(btn('打开建议页面',()=>go(reply.route)));
    }),btn('取消',()=>box.replaceChildren()));
 }),box);
 if(history.length){
   main.append(btn('清空当前会话记录',()=>{
    const nextSessions=sessions.map(x=>x.id===activeId?{...x,records:[]}:x);
    return update({assistant:[],assistantSessions:nextSessions,activeAssistantSession:activeId},'已清空当前管家会话');
   }));
   const feed=el('div','','jh82-chat-feed');
   for(const r of [...history].reverse()){
    feed.append(el('div','我：'+r.question,'jh82-msg-me'),el('div','🤖 管家：'+r.answer,'jh82-msg-bot'));
   }
   main.append(feed);
 }
}
