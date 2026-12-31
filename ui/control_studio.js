import {inputLimits} from '../core/prompt_budget_center.js';
import {loadConfig,outputFor} from './generation_settings.js';
import {safeQuestion} from '../core/assistant_actions.js';
import {spec,examples,listSlotReferences} from '../core/control_studio.js';
import {calculate,craft} from '../core/control_play.js';

export function page({api,main,el,line,field,btn,go,prefs,local,update,say,valid,ctx}){
 const apps=prefs.studio||[],input=el('textarea'),preview=el('article');
 input.rows=7;input.setAttribute('aria-label','应用设计');
 const typeIcons={recipe:'⚗️',channel:'💬',widget:'✅',content:'📋',album_widget:'🖼️'};
 const banner=el('div','','jh82-app-banner');
 const bm=el('div','','jh82-app-banner-meta');
 bm.append(el('strong','万象工坊 · 离线小应用商店与创作台'),el('small','挑样例点开就能试用，安装后只作用于当前角色卡，库存与草稿严格按档隔离。'));
 banner.append(el('span','🧩','jh82-app-ico'),bm);
 const more=el('details');more.append(el('summary','编辑设计或粘贴应用 JSON'),input,btn('预览设计',()=>show(spec(input.value))));
 main.append(banner,el('h3','挑一个样例，先试再安装'));
 const exChips=el('div','','jh82-chip-row');
 for(const row of examples)exChips.append(btn(row.title,()=>show(row)));
 main.append(exChips);
 const idea=field('想做什么应用？'),promptBox=el('div');
 main.append(line(idea,btn('预览 AI 设计请求',async()=>{
  const lim=inputLimits(await loadConfig(api));
  if(!valid())return;
  const prompt=safeQuestion(idea.value,lim.assistantText);
  const systemPrompt='按用户想法生成一个离线应用，只返回一个 JSON 对象。下列结构严格任选一种，替换示例内容，id 只用小写英文字母和短横线。禁止附加键、函数、网址或 Markdown。'+JSON.stringify(examples);
  promptBox.replaceChildren(el('p','酒馆模型 · '+(prompt.length+systemPrompt.length)+' 字'),el('small',systemPrompt),el('p',prompt),
   btn('确认生成设计',async()=>{
    if(typeof ctx.generateRaw!=='function')throw Error('请连接酒馆模型，或选用上方离线样例');
    let app;
    try{
     const opts=await outputFor(api,'studio');
     if(!valid())return;
     const raw=await ctx.generateRaw({systemPrompt,prompt,...opts,quietToLoud:false,trimNames:false});
     if(!valid())return;
     app=spec(String(raw).trim().replace(/^`{3}(?:json)?\s*|`{3}$/gi,''));
    }catch{throw Error('未取得符合格式的设计，已保留想法和现有应用。');}
    promptBox.replaceChildren();show(app);say('AI 设计 · 仅预览，还未安装');
   }),btn('取消',()=>promptBox.replaceChildren()));
 })),promptBox,more,preview);
 function show(row){
   input.value=JSON.stringify(row,null,2);
   const old=apps.find(x=>x.id===row.id);
   preview.replaceChildren(el('h3',row.title+' · 试用'),el('small','使用示例数据，不会扣库存。'));
   if(row.target&&row.slot)preview.append(el('small','具名插槽：目标 '+row.target+' / 插槽 '+row.slot+'（原应用停用时自动挂起，卸载即复原）'));
   render(row,preview,true);
   if(old)preview.append(el('p',old.title+' v'+old.version+' → '+row.title+' v'+row.version));
   preview.append(btn(old?'确认更新':'仅本卡安装',()=>{
    const app=spec(JSON.stringify(row));
    if(old&&(app.version<=old.version||old.type!==app.type))throw Error('更新需要相同类型和更高版本');
    if(!old&&apps.length>=30)throw Error('已装 30 个应用，请先移除一个');
    return update({studio:[...apps.filter(x=>x!==old),app],priorStudio:apps},'已安装 · 本卡','card');
   },'active'));
 }
 function render(app,box,demo){
   if(app.type==='recipe'){
    const stock=demo?[{id:'草药',n:7},{id:'清泉',n:2}]:local.stock||[];
    box.append(el('p',app.parts.map(p=>p.id+' × '+p.n).join(' ＋ ')+' → '+app.output));
    if(!demo&&!local.modules?.includes('craft')){box.append(btn('先启用配方合成',()=>go('play')));return;}
    const qty=field('份数',2),result=el('p');qty.type='number';qty.min=1;
    const refresh=()=>{
     try{
      const count=qty.valueAsNumber,r=calculate(stock,app,count);
      result.replaceChildren(el('span','最多可制 '+(r.max??'未知')+' 份　'+r.text));
      if(r.ok&&!demo)result.append(btn('预览制作',()=>{
        result.replaceChildren(el('p','本档消耗 '+app.parts.map(p=>p.id+' × '+p.n*count).join('、')),
          btn('确认制作 '+count+' 份',()=>update({stock:craft(stock,app,count)},'已制作 · 本档库存已更新')));
      }));
     }catch(e){result.textContent=e.message;}
    };
    qty.oninput=refresh;box.append(line(qty,result));refresh();
   }else if(app.type==='channel'){
    const key=app.id,post=field('频道草稿',demo?'求借一本书':local.channels?.[key]||'');
    box.append(el('small','论坛扩展插槽（'+(app.slot||'forum_channel')+'）· 本档草稿不公开发布，停用后不向外部提供上下文'),post);
    if(!demo)box.append(btn('存草稿',()=>update({channels:{...local.channels,[key]:post.value.slice(0,500)}})));
   }else if(app.type==='widget'){
    const count=demo?3:(local.events||[]).filter(x=>x.kind==='计划').length;
    box.append(el('p','还有 '+count+' 项计划'),btn('查看手记',()=>demo?say('试用不访问真实手记'):go('events')));
   }else if(app.type==='album_widget'){
    const key=app.id;
    const photos=demo?app.items:(local.albums?.[key]??app.items);
    box.append(el('small','相册专题插槽（'+(app.slot||'album_widget')+'）· 移除条目仅解绑本专题，不删原图库资源'));
    if(!demo){
     const newPhoto=field('新增照片标题');
     box.append(line(newPhoto,btn('加入专题',()=>{
      const t=newPhoto.value.trim().slice(0,40);
      if(!t||/[<>{}]/.test(t))throw Error('请输入纯文字照片名');
      return update({albums:{...local.albums,[key]:[...new Set([...photos,t])].slice(0,60)}},'已加入相册专题');
     })));
    }
    for(const item of photos){
     const row=line(el('span',item));
     if(!demo){
      row.append(btn('移出专题',()=>{
       const refs=listSlotReferences(apps,item);
       const warn=refs.length?'（以下组件仍引用此条目：'+refs.join('、')+'；仅从本专题移出）':'';
       const confirmBox=el('div');
       confirmBox.append(el('small','确认移出「'+item+'」？'+warn),btn('确认移出',()=>update({albums:{...local.albums,[key]:photos.filter(x=>x!==item)}},'已从本专题移出')),btn('取消',()=>confirmBox.remove()));
       box.append(confirmBox);
      }));
     }
     box.append(row);
    }
   }else{
    const q=field('筛选内容'),list=el('div');
    q.oninput=()=>list.replaceChildren(...app.items.filter(x=>x.includes(q.value)).map(x=>el('p',x)));
    q.oninput();box.append(q,list);
   }
 }
 if(prefs.priorStudio)main.append(btn('撤回上次安装或移除',()=>update({studio:prefs.priorStudio,priorStudio:null},'已回退应用定义','card')));
 for(const app of apps){
   const box=el('article');box.append(el('h3',app.title+' · v'+app.version));
   const paused=local.pausedApps||[];
   if(!paused.includes(app.id))render(app,box,false);
   else box.append(el('small','已在本档停用（插槽已挂起，本档数据与草稿已保留）'));
   box.append(line(btn('编辑设计',()=>{show(app);more.open=true;input.focus();}),
    btn(paused.includes(app.id)?'恢复使用':'本档停用',()=>update({pausedApps:paused.includes(app.id)?paused.filter(x=>x!==app.id):[...paused,app.id]})),
    btn('本卡移除',()=>update({studio:apps.filter(x=>x!==app),priorStudio:apps},'已移除，保留本档数据','card'))));
   main.append(box);
 }
}
