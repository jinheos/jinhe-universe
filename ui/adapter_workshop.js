import {el,button,features} from './universal.js';
import {domains,skins} from '../core/universal_var_bridge.js';
import {validateAdapter,parseBundle,planBundle,prior,fromZip,toZip,sources,operations,views,validatePage,pageRows} from '../core/universal_pack.js';

function chooser(values,selected){
 const s=el('select');
 for(const [v,label] of Object.entries(values))s.add(new Option(label,v));
 s.value=selected;return s;
}
function download(pack,zip){
 const data=zip?toZip(pack):JSON.stringify(pack,null,2);
 const link=el('a');
 link.href=URL.createObjectURL(new Blob([data],{type:zip?'application/zip':'application/json'}));
 link.download=pack.packId+'.jinhe-adapter.'+(zip?'zip':'json');
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
export function mountPages({main,fields,local,prefs,active,save,valid}){
 for(const page of prefs.customPages){
  const rows=pageRows(page,fields.selected,local,active);
  if(!rows)continue;
  const area=el('details','','jh8-section'),search=el('input'),list=el('div','','jh8-'+page.view);
  search.type='search';search.placeholder='搜索'+sources[page.source];search.value=page.filter||'';
  area.append(el('summary',page.title),search,list);
  const draw=()=>{
   list.replaceChildren();
   for(const text of rows.filter(t=>typeof t==='string'&&t.includes(search.value.trim())).slice(0,100)){
    const row=el('article');row.append(el('p',text));
    if(page.action==='note'&&active('notes')&&page.source!=='notes')row.append(button('摘录到手记',async b=>{
     if(!valid())return;
     (local.notes??=[]).unshift({text,at:Date.now()});await save();b.textContent='已摘录';b.onclick=null;
    }));
    if(page.action==='draft')row.append(button('准备文字草稿',async b=>{
     const ta=el('textarea');ta.value=text;
     const preview=el('div');
     b.replaceWith(ta,button('预览带回正文',async()=>{
      const {stageAppendPreview}=await import('./composer_bridge.js');
      if(!valid())return;
      const before=ta.value,job=stageAppendPreview(before);
      preview.replaceChildren(el('p',job.value),el('small','只追加到输入框，发送后可能被剧情引用。'),button('确认追加',async()=>{
       await save('check');
       if(before!==ta.value||!job.apply())throw Error('输入变化，请重新预览');
       preview.replaceChildren(button('撤销追加',async()=>{await save('check');if(job.undo())preview.replaceChildren();else throw Error('保留已修改的正文');}));
      }));
     }),preview);
    }));
    list.append(row);
   }
   if(!list.children.length)list.append(el('small','当前没有符合条件的资料。'));
  };
  search.oninput=draw;draw();main.append(area);
 }
}
export function workshop({main,prefs,valid,show,fields,genre,save,suggestion,api}){
 const back=()=>button('返回工具',show);
 const commit=async p=>{
  if(!valid())return;
  const previous=prior(prefs);
  Object.assign(prefs,{aiPlaces:[],aiContacts:[],customPages:[]},p,{previous});await save('card');show();
 };
 function preview(p,bundle={adapter:p},backTo=home){
  if(!valid())return;
  const {next,counts}=planBundle(prefs,bundle);
  main.replaceChildren(back(),el('h2',p.title+' · 第 '+p.packVersion+' 版'),el('p','只应用于当前卡。不会修改原卡或授予联网、写账权限。'),
   el('p','作者标识 · '+(p.author||p.packId)),el('p','目标提示 · '+(p.target?.definitionId||'手动选择当前卡')),
   el('p','设备外观 · '+skins[p.appearance.genre]),el('p','启用 · '+p.features.map(id=>features[id]).join('、')),
   el('p','关闭 · '+(prefs.features||[]).filter(x=>!p.features.includes(x)).map(id=>features[id]).join('、')),
   el('small','缺少数据时不显示对应字段，原卡已有的设备继续优先。'));
  if(prefs.pack)main.append(el('p','替换 '+prefs.pack.title+' 第 '+prefs.pack.packVersion+' 版。可回退一次。'));
  for(const r of p.bindings)main.append(el('p',domains[r.domain]+' ← '+r.path.join(' › ')));
  for(const row of p.pages||[])main.append(el('p','附加页 · '+row.title));
  main.append(el('p','候选 '+counts.added+' 条，冲突保留已有 '+counts.conflicts+' 条，忽略重复 '+counts.ignored+' 条。替换现有模板，不会添加好友或到访记录。'));
  for(const row of [...(bundle.places||[]),...(bundle.contacts||[])])main.append(el('small',row.name+' · '+(row.role||row.kind||'人物')+'　'));
  for(const row of bundle.pages||[])main.append(el('p',row.title+' · '+sources[row.source]+' · '+views[row.view]+' · '+operations[row.action]+(row.filter?' · '+row.filter:'')));
  if(bundle.pages?.length||bundle.places?.length||bundle.contacts?.length){
   main.append(button('导出合集 JSON',()=>{
    const text=JSON.stringify({format:'jinhe.collection',protocolVersion:1,...bundle});
    parseBundle(text);
    const link=el('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));link.download=p.packId+'.jinhe-collection.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
   }),el('small','以下两个旧版格式只包含基础规则。'));
  }
  main.append(button('仅在这张卡启用',()=>commit(next),'primary'),
   button('导出 JSON',()=>download(p,false)),button('导出 ZIP',()=>download(p,true)),button('返回工坊',backTo));
 }
 function home(){
  const old=prefs.draft||prefs.pack;
  main.replaceChildren(back(),el('h2','适配工坊'),el('p','导入作者提供的文件，或把本卡的显示方式做成适配包。'));
  if(suggestion)main.append(button('查看本卡推荐的适配包',()=>preview(validateAdapter(suggestion))));
  if(prefs.pack)main.append(el('p','已启用 · '+prefs.pack.title),button('停用并移除适配',()=>commit({pack:null,features:['reading','notes'],genre:'auto',choices:{}})));
  if(prefs.previous)main.append(button('回退上一次配置',()=>commit(prefs.previous)));
  const file=el('input');file.type='file';file.accept='.zip,.json';
  const status=el('small','导入前会先预览。');
  file.onchange=async()=>{
   try{
    const f=file.files[0];
    if(!f||f.size>262400)throw Error('请选择 256 KiB 以内的适配包');
    const bundle=/\.zip$/i.test(f.name)?{adapter:fromZip(new Uint8Array(await f.arrayBuffer()))}:parseBundle(await f.text());
    preview(bundle.adapter,bundle);
   }catch(e){status.textContent=e.message;}
  };
  main.append(file,status,el('h3','制作适配包'));
  const title=el('input');title.value=old?.title||'我的手账';title.placeholder='适配包名称';
  const author=el('input');author.placeholder='可选作者别名，勿填个人信息';author.value=old?.author||'';
  const skin=chooser(skins,old?.appearance.genre||genre);
  main.append(title,author,skin,el('small','沿用「选择功能」里勾选的组件。只导出字段路径，请避开带有真实人名的路径。'));
  const bindingRows=[];
  for(const [domain,rows] of Object.entries(fields.selected)){
   for(const item of rows){
    const row=el('label'),check=el('input');check.type='checkbox';
    if(item.label==='日期'&&['时间','当前时间','時間'].includes(item.path.at(-1)))continue;
    const binding={path:item.path,type:item.type,domain,access:'read'};
    check.checked=Boolean(old?.bindings?.some(b=>JSON.stringify(b.path)===item.id));
    row.append(check,el('span',domains[domain]+' · '+item.path.join(' › ')));
    main.append(row);bindingRows.push({binding,check});
   }
  }
  const page=chooser({'':'不增加页面',...domains},old?.pages?.[0]?.domain||'');
  main.append(el('p','可选 · 增加一个资料页'),page);
  const packId=old?.packId||'custom.'+Date.now().toString(36);
  const build=()=>validateAdapter(JSON.stringify({format:'jinhe.adapter',protocolVersion:1,packId,packVersion:(prefs.pack?.packVersion||0)+1,
   title:title.value,author:author.value||undefined,appearance:{genre:skin.value},network:'off',features:prefs.features||[],
   bindings:bindingRows.filter(r=>r.check.checked).map(r=>r.binding),
   pages:page.value?[{title:domains[page.value],domain:page.value}]:[]}));
  const selected={contacts:[],places:[]};
  main.append(el('h3','可选公开模板'),el('small','仅勾选允许分享的公开名称。默认不导出模板，不含私信、笔记、余额和存档。'));
  for(const [key,rows] of [['places',prefs.aiPlaces],['contacts',prefs.aiContacts]]){
   for(const r of rows||[]){
    const line=el('label'),check=el('input');check.type='checkbox';
    line.append(check,el('span',r.name));main.append(line);
    selected[key].push({check,row:key==='places'?{name:r.name,kind:r.kind}:{name:r.name}});
   }
  }
  main.append(el('h3','组合只读应用'),el('small','仅分享页面设计和筛选词。接收方读取自己已开启的本档资料。'));
  const pages=el('div'),editors=[];
  function addPage(data={}){
   if(editors.length>=8)throw Error('最多 8 页');
   const row=el('section','','jh8-section'),label=el('input'),filter=el('input');
   label.placeholder='应用标题';label.value=data.title||'';
   filter.placeholder='默认筛选词，可不填';filter.value=data.filter||'';
   const source=chooser(sources,data.source||'inventory'),view=chooser(views,data.view||'cards'),action=chooser(operations,data.action||'search');
   const get=()=>validatePage({title:label.value,source:source.value,view:view.value,action:action.value,filter:filter.value});
   editors.push(get);
   row.append(label,source,view,action,filter,button('移除此页',()=>{editors.splice(editors.indexOf(get),1);row.remove();}));
   pages.append(row);
  }
  for(const row of prefs.draftPages||prefs.customPages||[])addPage(row);
  const request=el('textarea');request.maxLength=300;request.placeholder='例如，把背包做成能搜索和摘录的书架';
  main.append(pages,button('添加应用页',()=>addPage()),request,el('small','只把上方需求发给酒馆模型。不附带本卡和本档内容。'),
   button('请 AI 设计一页',async()=>{
    if(!request.value.trim())throw Error('先写一句需求，或点添加应用页自己制作');
    await save('check');
    const page=await api.phone.suggestReadPage(request.value);
    await save('check');
    if(!valid()||!pages.isConnected)return;
    if(!page)throw Error('未生成可用页面。检查酒馆连接，或手动添加。');
    addPage(page);
   }));
  const collect=()=>parseBundle(JSON.stringify({format:'jinhe.collection',protocolVersion:1,adapter:build(),pages:editors.map(get=>get()),
   ...Object.fromEntries(Object.entries(selected).map(([key,items])=>[key,items.filter(x=>x.check.checked).map(x=>x.row)]))}));
  main.append(button('保存草稿',async b=>{const pkg=collect();prefs.draft=pkg.adapter;prefs.draftPages=pkg.pages;await save('card');b.textContent='已保存草稿';}),
   button('预览适配包',()=>{
    const pkg=collect(),nodes=[...main.childNodes];
    preview(pkg.adapter,pkg,()=>main.replaceChildren(...nodes));
   },'primary'));
  if(bindingRows.length){
   main.append(button('请 AI 核对字段',()=>{
    const chosen=bindingRows.filter(r=>r.check.checked).map(r=>r.binding);
    if(!chosen.length)throw Error('请先勾选要发给模型的字段');
    const prompt=JSON.stringify(chosen);
    main.append(el('p','仅发送下列字段名和类型。模型只能给出建议。'),el('code',prompt),button('确认发送给模型',async b=>{
     const r=await api.phone.reviewFields(prompt);
     if(valid()&&b.isConnected)b.after(el('p',r?.ok?r.text:'未能生成建议，可以继续手动制作。'));
    }));
   }));
  }
 }
 home();
}
