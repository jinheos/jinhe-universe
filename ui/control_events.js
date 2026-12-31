import {savedExcerpt,sourceCurrent,visibleExcerpt} from '../core/universal_links.js';
import {newInstallId} from '../core/chat_scope.js';
import {OS82_SHARE_PROMPT_KEY} from '../core/control_registry.js';
import {stageAppendPreview} from './composer_bridge.js';
import {
 SUMMARY_BUDGETS,
 FLOOR_ENHANCEMENTS,
 normalizeFloorToggles,
 foldEvents,
 buildSharedDigest,
 auditWorldbookSources,
} from '../core/control_events.js';

export function page({main,ctx,s,el,field,btn,line,local,update,save,say}){
 const rows=local.events||[],msg=ctx.chat.at(-1);
 const note=field('发生了什么？'),place=field('地点'),time=field('游戏时间'),who=field('参与者');
 const flag=el('select');
 for(const name of ['已发生','计划','重要','关系变化','置顶'])flag.add(new Option(name,name));
 const excerpt=!s.cardId&&!s.generating&&visibleExcerpt(msg);
 let source=null;
 function add(text,kind,ref=null){
  const value=text.trim().slice(0,600);
  if(!value||/[<>{}]/.test(value))throw Error('请写一句纯文字，不要带控制标签');
  if(rows.some(x=>x.text===value&&x.kind===kind&&JSON.stringify(x.ref)===JSON.stringify(ref)))throw Error('已经记录过了');
  const entry={id:newInstallId(),text:value,time:time.value.slice(0,60),place:place.value.slice(0,60),who:who.value.slice(0,80),kind,ref,visibility:'self'};
  return update({events:[...rows,entry]},'已记入本档，不会自动送给模型');
 }
 const banner=el('div','','jh82-app-banner');
 const bm=el('div','','jh82-app-banner-meta');
 bm.append(el('strong','本档时间线手账与试掷'),el('small','记录大事、计划或掷骰子，默认只给你自己看，不会偷偷发给模型。'));
 banner.append(el('span','📓','jh82-app-ico'),bm);
 main.append(banner,el('h3','只给自己看的手记'),line(note,flag),line(time,place,who),line(btn('记下来',()=>add(note.value,flag.value,source),'active'),
  btn('本档试掷 D6',()=>{
    const a=new Uint8Array(1);do{crypto.getRandomValues(a);}while(a[0]>=252);
    return add('D6 · '+(1+a[0]%6),'试掷',{roll:newInstallId()});
  })));
 if(excerpt)main.append(btn('摘录当前回答',()=>{note.value=excerpt.slice(0,600);source=savedExcerpt(msg,ctx.chat.length,note.value);note.focus();}));

 const live=r=>!r.ref?.floor||sourceCurrent(r.ref,ctx.chat);
 const grouped=rows.filter(live),archive=new Set(local.archive||[]),plan=foldEvents(grouped);

 // 持续互通授权与精确发送预览（默认关闭）
 const shareCfg=local.shareBridge||{enabled:false,budget:750,allowedIds:[],audience:''};
 const digest=buildSharedDigest(rows,{
  enabled:Boolean(shareCfg.enabled),
  allowedIds:shareCfg.allowedIds||[],
  budget:shareCfg.budget||750,
  audience:shareCfg.audience||'',
  liveFn:live,
 });
 const syncHostShare=(nextCfg)=>{
  try{
   if(typeof ctx.setExtensionPrompt!=='function')return;
   const d=buildSharedDigest(rows,{
    enabled:Boolean(nextCfg?.enabled),
    allowedIds:nextCfg?.allowedIds||[],
    budget:nextCfg?.budget||750,
    audience:nextCfg?.audience||'',
    liveFn:live,
   });
   ctx.setExtensionPrompt(OS82_SHARE_PROMPT_KEY,d.enabled&&d.text?'[金河本档已授权手记摘要 · 仅本存档]\n'+d.text:'',1,2);
  }catch{}
 };
 const sharePanel=el('details');
 const budgetSel=el('select');budgetSel.setAttribute('aria-label','摘要字数上限');
 for(const b of SUMMARY_BUDGETS)budgetSel.add(new Option(b+' 字档',String(b)));
 budgetSel.value=String(digest.budget);
 const audienceInput=field('按知情人筛选（留空不限）',shareCfg.audience||'');
 sharePanel.append(
  el('summary','持续互通与发送预览（'+(digest.enabled?'已开启 · '+digest.charCount+'/'+digest.budget+' 字':'默认关闭')+'）'),
  el('small','已挂接酒馆主生成拦截器（默认关闭）。仅勾选授权且仍有效的已发生记录可纳入下一轮摘要；撤回会立刻清空宿主待发槽位，但已发给模型的历史无法追溯撤回。'),
  line(
   btn(digest.enabled?'暂停并清空待发摘要':'开启本档持续互通',async()=>{
    const nextCfg={...shareCfg,enabled:!digest.enabled,budget:Number(budgetSel.value),audience:audienceInput.value.trim().slice(0,40)};
    syncHostShare(nextCfg);
    await update({shareBridge:nextCfg},digest.enabled?'已暂停持续互通并清空宿主待发摘要':'已开启本档持续互通（仍需逐条勾选授权）');
   }),
   budgetSel,
   audienceInput,
   btn('更新筛选与预算',async()=>{
    const nextCfg={...shareCfg,budget:Number(budgetSel.value),audience:audienceInput.value.trim().slice(0,40)};
    syncHostShare(nextCfg);
    await update({shareBridge:nextCfg},'已更新摘要预算与知情人筛选');
   }),
  ),
  el('pre',digest.enabled?(digest.text||'当前没有已勾选且有效的条目（0 字）'):'持续互通已关闭，下一轮不会附带本档手记摘要。'),
 );
 main.append(sharePanel);

 // 多世界书来源透明筛查预览
 const wbPanel=el('details');
 const wbCfg=local.wbSources||{allowPersona:false,allowGlobal:false};
 const allowPersona=el('input');allowPersona.type='checkbox';allowPersona.checked=Boolean(wbCfg.allowPersona);
 const allowGlobal=el('input');allowGlobal.type='checkbox';allowGlobal.checked=Boolean(wbCfg.allowGlobal);
 const pLab=el('label');pLab.append(allowPersona,el('span','显式允许人设书'));
 const gLab=el('label');gLab.append(allowGlobal,el('span','显式允许全局书'));
 const cardObj=ctx.characters?.[ctx.characterId];
 const cardEntries=Array.isArray(cardObj?.data?.character_book?.entries)
  ?cardObj.data.character_book.entries
  :Object.values(cardObj?.data?.character_book?.entries||{});
 const sources=[];
 if(cardEntries.length)sources.push({scope:'card_main',bookName:cardObj?.data?.character_book?.name||'当前卡内嵌书',entries:cardEntries});
 if(ctx.chatMetadata?.world_info)sources.push({scope:'chat',bookName:String(ctx.chatMetadata.world_info),entries:[]});
 sources.push({scope:'persona',bookName:'人设附加书',entries:[]});
 sources.push({scope:'global',bookName:'酒馆全局书',entries:[]});
 const audit=auditWorldbookSources(sources,{allowPersona:allowPersona.checked,allowGlobal:allowGlobal.checked,maxChars:digest.budget});
 wbPanel.append(
  el('summary','多世界书来源筛查（已选 '+audit.included.length+' 条 / 跳过 '+audit.skipped.length+' 项 · '+audit.totalChars+' 字）'),
  el('small','自动过滤禁用、私密、MVU 更新规则与脚本标签；人设书和全局书默认不扩大读取。'),
  line(pLab,gLab,btn('保存来源范围',()=>update({wbSources:{allowPersona:allowPersona.checked,allowGlobal:allowGlobal.checked}},'已更新世界书来源授权'))),
  el('pre',audit.included.length?audit.previewText.slice(0,1200):'当前未命中可公开注入的世界书条目（'+audit.skipped.map(x=>x.bookName+'：'+x.reason).slice(0,4).join('；')+'）。'),
 );
 main.append(wbPanel);

 // 五种楼层增强独立开关
 const floorPanel=el('details');
 const toggles=normalizeFloorToggles(local.floorToggles);
 floorPanel.append(el('summary','五种楼层增强开关（停用即恢复原生显示，不改原消息）'));
 for(const item of FLOOR_ENHANCEMENTS){
  const cb=el('input');cb.type='checkbox';cb.checked=Boolean(toggles[item.id]);
  cb.onchange=()=>update({floorToggles:{...toggles,[item.id]:cb.checked}},'已更新楼层增强开关');
  const lab=el('label');lab.append(cb,el('span',item.label));
  floorPanel.append(line(lab));
 }
 main.append(floorPanel);

 if(plan.length)main.append(btn('预览阶段归档',()=>{
   const box=el('article');
   box.append(el('h3','将折叠 '+plan.length+' 条 · 保留 '+(grouped.length-plan.length)+' 条 · 待核对 '+(rows.length-grouped.length)+' 条'));
   for(const r of grouped)box.append(el('p',(plan.includes(r.id)?'归档 · ':'留下 · ')+r.text));
   box.append(line(btn('确认归档',()=>update({archive:plan,previousArchive:[...archive]})),btn('取消',()=>box.remove())));main.prepend(box);main.scrollTop=0;
 }));
 const folded=grouped.filter(x=>archive.has(x.id)&&!['计划','置顶'].includes(x.kind));
 if(folded.length){
   const box=el('details');box.append(el('summary','阶段归档 · '+folded.length+' 条'),el('p',folded.map(x=>x.text.slice(0,50)).join(' · ').slice(0,750)),
   btn('撤销归档',()=>update({archive:local.previousArchive||[],previousArchive:[]})));
   for(const x of folded)box.append(el('p',x.text));main.append(box);
 }
 const allowSet=new Set(shareCfg.allowedIds||[]);
 for(const r of [...rows].reverse()){
  if(folded.includes(r))continue;
  const cls=r.kind==='试掷'?'jh82-timeline-card is-dice':(r.kind==='重要'||r.kind==='置顶'?'jh82-timeline-card is-important':(r.kind==='计划'?'jh82-timeline-card is-plan':'jh82-timeline-card'));
  const box=el('article','',cls),active=live(r);
  const metaText=[active?r.kind:'来源已变 · 仅历史',r.ref?.floor?'第 '+r.ref.floor+' 楼':'',r.time,r.place,r.who].filter(Boolean).join(' · ');
  box.append(el('span',(r.kind==='试掷'?'🎲 ':'')+metaText,'jh82-badge'+(r.kind==='重要'||r.kind==='置顶'?' is-gold':'')),el('p',r.text));
  const change=kind=>update({events:rows.map(x=>x===r?{...x,kind}:x)});
  if(r.kind==='计划')box.append(btn('标为已发生',()=>change('已发生')));
  if(active&&r.kind!=='已撤销'&&r.kind!=='计划'){
   box.append(btn('预览带入正文',()=>{
    const job=stageAppendPreview(r.text),preview=el('div');
    preview.append(el('p',job.value+' · '+job.value.length+' 字，追加到输入框，不自动发送。'),btn('确认追加',async()=>{
      await save('check');if(!live(r)||!job.apply())throw Error('草稿或来源变化，请重新预览');
      preview.replaceChildren(btn('撤销追加',()=>{if(job.undo())preview.remove();else say('输入已改变，保留新内容');}));
    }),btn('取消',()=>preview.remove()));box.append(preview);
   }));
   const shared=allowSet.has(r.id);
   box.append(btn(shared?'移出持续互通':'纳入持续互通',async()=>{
    const nextIds=shared?[...allowSet].filter(id=>id!==r.id):[...allowSet,r.id];
    const nextCfg={...shareCfg,allowedIds:nextIds};
    syncHostShare(nextCfg);
    await update({shareBridge:nextCfg},shared?'已从待发摘要移出并同步清空':'已授权纳入本档持续互通');
   }));
  }
  if(r.kind!=='已撤销')box.append(btn('撤销记录',()=>change('已撤销')));
  main.append(box);
 }
}
