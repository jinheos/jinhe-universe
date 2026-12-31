import {page as connectPage} from './control_connect.js';
import {page as assistantPage} from './control_assistant.js';
import {page as studioPage} from './control_studio.js';
import {page as playPage} from './control_play.js';
import {page as catalogPage} from './control_catalog.js';
import {page as eventsPage} from './control_events.js';
import {page as peoplePage} from './control_people.js';
import {el,button} from './universal.js';
import {ensureStyleSheet} from '../core/style_loader.js';
import {captureChatScope} from '../core/chat_scope.js';
import {createScopedWriter} from '../core/universal_store.js';
import {controlKeys,variables,applyChanges,reverse} from '../core/edit_plan.js';
import {target,commit} from '../adapters/edit_target.js';
const routes={connect:connectPage,assistant:assistantPage,studio:studioPage,play:playPage,catalog:catalogPage,events:eventsPage,people:peoplePage,};
const labels={edit:'变量与时间',people:'人物与关系',events:'手记与事件',play:'玩法安装',catalog:'全部应用',assistant:'智能管家',studio:'应用工坊',connect:'互联与分享'};
const line=(...items)=>{const x=el('div','','jh82-row');x.append(...items);return x;};
const field=(label,value='')=>{
 const x=el('input');x.placeholder=label;x.setAttribute('aria-label',label);x.value=value;return x;
};
export function openControl({host,session,api,route='edit'}){
 ensureStyleSheet('control_apps').catch(()=>{});
 document.querySelector('#jh82')?.close();
 const s=session(),ctx=host(),integrity=ctx.chatMetadata?.integrity,keys=controlKeys(s,integrity);
 const d=el('dialog'),nav=el('nav'),main=el('section'),status=el('output'),head=el('header');
 d.id='jh82';d.setAttribute('aria-label','自由掌控');
 const origin=document.activeElement;
 const guard=captureChatScope(s),original=ctx.chat?.at(-1),mes=original?.mes;
 const valid=()=>!!keys&&d.open&&guard.isCurrent(session())&&host()?.chatMetadata?.integrity===integrity&&
   host()?.chat?.at(-1)===original&&original?.mes===mes&&!host()?.groupId;
 d.append(head,nav,status,main);document.body.append(d);d.showModal();
 const close=()=>d.close();
 const vv=globalThis.visualViewport;
 const syncViewport=()=>{
  if(!d.open)return;
  if((globalThis.innerWidth||1280)<=640&&vv){
   d.style.height=Math.max(260,Math.round(vv.height))+'px';
   d.style.top=Math.max(0,Math.round(vv.offsetTop))+'px';
  }else{
   d.style.height='';
   d.style.top='';
  }
 };
 syncViewport();
 vv?.addEventListener?.('resize',syncViewport);
 vv?.addEventListener?.('scroll',syncViewport);
 globalThis.addEventListener?.('resize',syncViewport);
 const onFocusIn=(ev)=>{
  if((globalThis.innerWidth||1280)>640)return;
  const elTarget=ev.target;
  if(elTarget&&elTarget.matches?.('input,textarea,select')){
   setTimeout(()=>{if(d.open&&elTarget.isConnected)elTarget.scrollIntoView?.({block:'nearest',behavior:'smooth'});},180);
  }
 };
 main.addEventListener('focusin',onFocusIn);
 const timer=setInterval(()=>{if(keys&&!valid())close();},500);
 d.onclose=()=>{
  clearInterval(timer);
  vv?.removeEventListener?.('resize',syncViewport);
  vv?.removeEventListener?.('scroll',syncViewport);
  globalThis.removeEventListener?.('resize',syncViewport);
  main.removeEventListener('focusin',onFocusIn);
  d.remove();
  if(origin?.isConnected)origin.focus();
 };
 head.append(el('strong',s.cardName||'金河 OS'),button('返回故事',close));
 const say=text=>{status.textContent=text;};
 if(!keys){say('请先在单人卡里选好开场，确认存档后再打开。');return;}
 let local,prefs;
 try{[local,prefs]=[keys.chat,keys.card].map(k=>JSON.parse(localStorage.getItem(k)||'{}'));}
 catch{say('本机存储暂不可用，请检查浏览器存储权限。');return;}
 const write=createScopedWriter({keys,prefs,local,valid});
 let mode=local.free?'自由编辑':'自然游玩',busy=false;
 const save=async(kind='chat')=>{
   if(!valid())throw Error('已切换存档或回答');
   await write(kind);
 };
 const btn=(name,fn,cls='')=>button(name,async()=>{
   if(busy||!valid())return;
   busy=true;
   try{await fn();}catch(e){say(e.message||'未完成，请重试');}finally{busy=false;}
 },cls);
 const update=async(patch,note='已保存 · 仅本档',kind='chat')=>{
   const obj=kind==='card'?prefs:local;
   const old=structuredClone(obj);
   try{Object.assign(obj,patch);await save(kind);}
   catch(e){for(const k of Object.keys(obj))delete obj[k];Object.assign(obj,old);throw e;}
   go(route,note);
 };
 function go(id,note=''){
  if(!valid())return;
  const autoOpenWardrobe=id==='wardrobe';
  route=autoOpenWardrobe?'catalog':(Object.hasOwn(labels,id)?id:'edit');
  head.replaceChildren(el('strong',s.cardName+' · 本档'),btn(mode==='上帝模式'?'上帝模式 · 退出':mode,async()=>{
    if(mode==='上帝模式'){mode='自然游玩';go(route);return;}
    choose();
  }),btn('小白设置',()=>{close();api?.openBeginnerSetup?.();}),button('返回故事',close));
  nav.replaceChildren(...Object.keys(labels).map(k=>btn(labels[k],()=>go(k),route===k?'active':'')));
  main.replaceChildren();main.scrollTop=0;say(note);
  nav.querySelector('.active')?.scrollIntoView?.({inline:'nearest',block:'nearest'});
  if(route==='edit')editor();
  else routes[route]({labels,el,line,field,btn,main,local,prefs,mode,choose,updateMode,go,update,save,valid,s,ctx,api,say,proposal,close,host,session,autoOpenWardrobe});
 }
 function choose(){
  main.replaceChildren(el('h3','想改到哪一步？'));
  for(const [m,t] of [['自然游玩','只浏览和记录。'],['自由编辑','本档记住选择，每次改值仍需确认。'],['上帝模式','可批量修改。只在本次打开期间有效。']]){
    main.append(line(btn(m,async()=>{local.free=m==='自由编辑';await save();mode=m;go(route);}),el('span',t)));
  }
 }
 async function updateMode(){
   local.free=true;await save();mode='自由编辑';
   head.querySelector('button').textContent=mode;
 }
 function proposal(changes,expected=JSON.stringify(target(ctx.chat)?.data)){
  if(mode==='自然游玩'){
    const box=el('article');
    box.append(el('p','启用本档自由编辑？下一步只预览，确认后才写入。'),
     btn('启用并预览',async()=>{await updateMode();box.remove();proposal(changes,expected);}),
     btn('取消',()=>box.remove()));
    main.prepend(box);main.scrollTop=0;return;
  }
  if(s.cardId)throw Error('专属卡请用原卡操作');
  if(JSON.stringify(target(ctx.chat)?.data)!==expected)throw Error('值有变化，请重新打开');
  applyChanges(target(ctx.chat)?.data,changes);
  const box=el('article');
  box.append(el('h3','写入当前回答 · 重抽后可能改变'),el('p','只调数值，不推进剧情，不产生收据。确认前请检查时间、资产和关联事项。'));
  for(const r of changes)box.append(el('p',r.path.join(' › ')+'　'+r.before+' → '+r.after));
  box.append(line(btn('确认写入',async()=>{
    box.querySelector('button').disabled=true;
    try{await commit({ctx,s:{...s,generating:session().generating},valid,local,save,changes,expected});}
    catch(e){box.querySelector('button')?.remove();throw e;}
    go(route,'已写入当前回答 · 酒馆存档已核对');
  },'active'),btn('取消',()=>box.remove())));
  main.prepend(box);main.scrollTop=0;
 }
 function editor(){
  const data=(!s.cardId&&target(ctx.chat)?.data)||null;
  const expected=JSON.stringify(data),rows=variables(data);
  const q=field('搜人物、字段或路径'),list=el('div'),basket=new Map();
  const pins=prefs.pins||[];
  const batch=btn('预览批量修改',()=>proposal([...basket.values()],expected));
  const render=()=>{
   list.replaceChildren();
   const show=rows.filter(r=>r.path.join(' › ').toLowerCase().includes(q.value.toLowerCase()));
   show.sort((a,b)=>Number(pins.includes(JSON.stringify(b.path)))-Number(pins.includes(JSON.stringify(a.path))));
   for(const {path,value,locked} of show.slice(0,100)){
    const key=JSON.stringify(path),pin=pins.includes(key),title=path.join(' › ');
    const row=el('details'),summary=el('summary',(pin?'★ ':'')+title+'　'+value);
    row.append(summary,btn(pin?'取消固定':'固定到顶部',()=>update({pins:pin?pins.filter(x=>x!==key):[key,...pins]},'已更新本卡固定项','card')));
    if(locked)row.append(el('small','身份、列表或受保护字段只供查看'));
    else {
     const input=field('新值 · '+title,basket.get(key)?.after??value);
     if(typeof value==='boolean'){input.type='checkbox';input.checked=basket.get(key)?.after??value;}
     if(typeof value==='number'){input.type='number';input.step='any';input.inputMode='decimal';}
     const change=()=>({path,before:value,after:typeof value==='boolean'?input.checked:typeof value==='number'?input.valueAsNumber:input.value});
     row.append(line(input,btn('预览修改',()=>proposal([change()],expected))));
     if(mode==='上帝模式')row.append(btn('加入批量修改',()=>{basket.set(key,change());batch.textContent='预览批量修改 · '+basket.size;}));
    }
    list.append(row);
   }
   if(show.length>100)list.append(el('p','只显示前 100 项，请输入更具体的关键词。'));
  };
  if(rows.length){
   const kpiGrid=el('div','','jh82-kpi-grid');
   for(const r of rows.filter(x=>typeof x.value==='number'&&!x.locked).slice(0,4)){
    const card=el('div','','jh82-kpi-card');
    card.append(el('span',r.path.join(' › '),'jh82-kpi-label'),el('span',String(r.value),'jh82-kpi-val'));
    if(r.value>=0&&r.value<=100){
     const meter=el('div','','jh82-meter'),fill=el('div','','jh82-meter-fill');
     fill.style.width=Math.max(4,Math.min(100,Math.round(r.value)))+'%';
     meter.append(fill);card.append(meter);
    }
    kpiGrid.append(card);
   }
   const guide=el('div','','jh82-guide');
   guide.append(
    el('strong','第一次用？直接点下面最常用的 4 件事（其余高阶功能都在上方标签里，不用管也没关系）'),
    (() => {
     const grid=el('div','','jh82-guide-grid');
     const card=(title,desc,fn)=>{
      const b=btn('',fn,'jh82-guide-card');
      b.replaceChildren(el('span',title),el('small',desc));
      return b;
     };
     grid.append(
      card('改数值（就在下面）','点开任意数字即可修改，改错可撤回',()=>q.focus()),
      card('管人物与关系','加人、改单向好感，不破坏原卡',()=>go('people')),
      card('记大事与掷骰子','随手记剧情，不自动发给 AI',()=>go('events')),
      card('不会用问管家','用人话问问题，先本机解答',()=>go('assistant')),
     );
     return grid;
    })(),
   );
   if(kpiGrid.childElementCount)main.append(kpiGrid);
   main.append(guide,el('p','第 '+ctx.chat.length+' 楼 · 当前回答　点开数值可固定或修改。'),q);
   if(mode==='上帝模式')main.append(batch);
   q.oninput=render;render();main.append(list);
  }else{
   const guide=el('div','','jh82-guide');
   guide.append(
    el('strong','这张卡目前没有可直接改的数字，但你可以直接做这 3 件事：'),
    (() => {
     const grid=el('div','','jh82-guide-grid');
     const card=(title,desc,fn)=>{
      const b=btn('',fn,'jh82-guide-card');
      b.replaceChildren(el('span',title),el('small',desc));
      return b;
     };
     grid.append(
      card('记大事与掷骰子','记录重要剧情、随手掷骰子',()=>go('events')),
      card('加个本局小背包','纯文字卡也能开背包和清单',()=>go('play')),
      card('管人物与关系','记录出场人物和关系',()=>go('people')),
     );
     return grid;
    })(),
   );
   main.append(guide,el('p',s.cardId?'人物与账目由原卡管理，可另记本档设定。':'当前回答没有可编辑的变量。可以先记一项本档设定。'));
  }
  const name=field('名称，例如日期'),val=field('数值或文字');
  main.append(el('h3','本档设定 · 原卡看不到'),line(name,val,btn('记一项',()=>{
    if(!name.value.trim()||!val.value.trim())throw Error('请填写名称和值');
    const item={name:name.value.trim().slice(0,60),value:val.value.slice(0,256)};
    return update({custom:[item,...(local.custom||[]).filter(x=>x.name!==item.name)].slice(0,100)});
  })));
  for(const item of local.custom||[])main.append(line(el('span',item.name+' · '+item.value),btn('修改',()=>{name.value=item.name;val.value=item.value;name.focus();}),
   ...(mode==='上帝模式'?[btn('移除',()=>update({custom:local.custom.filter(x=>x!==item)}))]:[])));
  if(local.history?.length)main.append(el('h3','最近 12 次修改'));
  for(const r of local.history||[]){
   const box=el('details');box.append(el('summary',r.status+' · '+new Date(r.at).toLocaleString()));
   for(const x of r.changes)box.append(el('p',x.path.join(' › ')+'　'+x.before+' → '+x.after));
   if(r.answer===s.answerKey)box.append(btn('预览撤销',()=>proposal(reverse(r.changes),expected)));
   main.append(box);
  }
 }
 go(route);
}
