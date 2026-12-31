import {getChatScopeEpoch} from '../core/chat_scope.js';
import {phoneEvidence} from '../core/universal_var_bridge.js';
import {spec,buildShareBundle,previewShareImport,applyShareImport} from '../core/control_studio.js';

const owned=new WeakMap();

export function page({el,line,field,btn,api,main,s,prefs,local,update,valid,go,say}){
 const registry=api.extensions.v1.apps;
 main.append(el('h3','本机组件 · '+api.version),el('small','只连接当前卡已挂载的原机。未连接时手记仍可使用。'));
 const ext=globalThis.__twUniPhoneExt;
 const verified=()=>valid()&&phoneEvidence(s.avatar,false,null,ext).mounted&&globalThis.__twUniPhoneExt===ext;
 if(!verified()||typeof ext?.registerExternalApp!=='function'){
  main.append(el('p','未检测到可连接的原机。'),btn('打开金河手记',()=>go('events')));
 }else{
  const release=owned.get(ext);
  main.append(btn(release?'移除原机手记入口':'把手记放到原机',()=>{
    if(!verified())throw Error('请先打开本卡原机');
    if(release){release();go('connect','已移除');return;}
    const id='jinhe_notes';
    if(ext.listExternalApps?.().some(x=>x.id===id))throw Error('已有同名入口，未覆盖');
    const avatar=s.avatar,epoch=getChatScopeEpoch();
    const available=()=>getChatScopeEpoch()===epoch&&phoneEvidence(avatar,false,null,ext).mounted&&globalThis.__twUniPhoneExt===ext&&
      globalThis.SillyTavern?.getContext?.()?.characters?.[globalThis.SillyTavern.getContext().characterId]?.avatar===avatar;
    const res=ext.registerExternalApp({id,name:'金河手记',pluginId:'jinhe-universe',icon:'book',shouldShow:available,
      view:ctx=>{
       const item=document.createElement('button');
       item.className='ph-btn';item.dataset.phAct=ctx.act('open');item.textContent='打开金河手记';
       return item.outerHTML;
      },
      actions:{open:()=>{if(available())api.extensions.v1.openControl('events');}}});
    if(!res?.ok)throw Error('原机未接受入口');
    const off=()=>{ext.unregisterExternalApp(id);owned.delete(ext);clearInterval(timer);};
    const timer=setInterval(()=>{if(!available())off();},800);
    owned.set(ext,off);go('connect',res.mounted?'已挂载':'已注册，待原机挂载');
  }));
 }
 for(const app of registry.list())main.append(btn(app.name,()=>registry.open(app.id)));

 main.append(el('h3','分享本卡应用设计'),el('small','按白名单重新组包：只含定义，不带库存、私聊、助手记录、快照或密钥。请检查自己填写的标题和清单。'));
 if(!prefs.studio?.length)main.append(btn('去制作应用',()=>go('studio')));
 else{
  const bName=field('分享包名称','我的公开应用包'),author=field('作者别名','匿名作者');
  main.append(line(bName,author,btn('导出白名单分享包',()=>{
   const {json}=buildShareBundle(prefs.studio,{bundleName:bName.value,authorAlias:author.value});
   const link=el('a');link.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
   link.download='jinhe-share-bundle.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
   say('已通过隐私扫描并导出分享包');
  })));
 }
 for(const app of prefs.studio||[]){
   const box=el('details'),text=JSON.stringify(spec(JSON.stringify(app)),null,2);
   box.append(el('summary',app.title+' · v'+app.version),el('pre',text),btn('保存公开设计',()=>{
     if(/@|[a-z]:[\\/]|sk-[a-z0-9_-]{10}|api.?key|密码|密钥/i.test(text))throw Error('可能有私人信息，请先检查');
     const link=el('a');link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
     link.download=app.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);say('已请求浏览器保存');
   }));main.append(box);
 }

 // 白名单公开分享包导入预检（冲突不覆盖、新增默认停用、支持回退）
 const importPanel=el('details');
 const importInput=el('textarea');
 importInput.rows=5;importInput.setAttribute('aria-label','粘贴公开分享包 JSON');
 importInput.placeholder='粘贴 jinhe.share.bundle v1 JSON 进行安全预检与冲突对比';
 const importPreview=el('div');
 importPanel.append(
  el('summary','导入公开分享包（先预览变动与冲突，新增默认停用）'),
  importInput,
  btn('预检分享包',()=>{
   const prev=previewShareImport(importInput.value,prefs.studio||[]);
   importPreview.replaceChildren(
    el('h3',prev.bundleName+' · 作者 '+prev.authorAlias),
    ...prev.items.map(x=>el('p',x.app.title+' v'+x.app.version+' · '+x.note)),
    line(
     btn('确认导入非冲突项',async()=>{
      const res=applyShareImport(prefs.studio||[],local.pausedApps||[],prev);
      if(!res.applied)throw Error('没有可导入的新增或升级项');
      await update({pausedApps:res.pausedApps},'已锁定新导入应用为默认停用','chat');
      await update({studio:res.studio,priorStudio:res.priorStudio},'已导入 '+res.applied+' 项（新增默认停用，可在应用工坊回退）','card');
     },'active'),
     btn('取消',()=>importPreview.replaceChildren()),
    ),
   );
  }),
  importPreview,
 );
 main.append(importPanel);
}
