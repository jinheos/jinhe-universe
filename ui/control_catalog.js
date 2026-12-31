import {
 catalog,
 search,
 WARDROBE_SLOTS,
 WARDROBE_GENRE_ALIASES,
 normalizeFolders,
 addFolder,
 toggleFolderApp,
 normalizeWardrobe,
 addWardrobeItem,
 saveOutfit,
 diffOutfits,
} from '../core/control_catalog.js';
import {appAllowed} from '../core/chat_scope.js';

export function page({main,prefs,local,el,line,field,btn,go,close,api,update,s,labels,say,autoOpenWardrobe=false}){
 const q=field('搜功能，例如种田、炼丹、汽车'),list=el('div'),pins=prefs.dock||[];
 const folders=normalizeFolders(prefs.folders);
 let wPanel=null;
 const open=id=>{
   if(id==='wardrobe'){
     if(wPanel){wPanel.open=true;wPanel.scrollIntoView?.({behavior:'smooth',block:'start'});}
     return;
   }
   if(Object.hasOwn(labels,id))return go(id);
   if(!s.cardId&&typeof api?.openUniversalApp==='function'&&(id.startsWith('u8_')||id==='theme_studio')){
     close();
     api.openUniversalApp(id);
     return;
   }
   if(!s.cardId&&appAllowed(id,s.universalFeatures)){
     const tile=[...document.querySelectorAll('.jh-u8-desktop [data-phone-app]')].find(x=>x.dataset.phoneApp===id&&x.getClientRects().length);
     if(tile){close();tile.click();return;}
   }
   close();api.extensions.v1.open();
 };

 // 桌面摘要组件条（纯本地只读跳转，无轮询）
 const planCount=(local.events||[]).filter(x=>x.kind==='计划').length;
 const peopleCount=(local.people||[]).filter(x=>!x.state).length;
 const studioCount=(prefs.studio||[]).length;
 main.append(
  line(
   btn('待办计划 · '+planCount,()=>go('events')),
   btn('本档人物 · '+peopleCount,()=>go('people')),
   btn('我的应用 · '+studioCount,()=>go('studio')),
  ),
 );

 // 桌面文件夹管理（按卡保存布局，恢复排序不清应用数据）
 const folderPanel=el('details');
 const folderName=field('新文件夹名，如 常用种田');
 folderPanel.append(
  el('summary','桌面文件夹与自定义布局（'+folders.length+' 个文件夹）'),
  line(folderName,btn('新建文件夹',()=>update({folders:addFolder(folders,folderName.value)},'已新建本卡文件夹','card'))),
 );
 for(const f of folders){
  const fBox=el('article');
  const addSel=el('select');addSel.setAttribute('aria-label','选择放入文件夹的应用');
  for(const [name] of catalog)addSel.add(new Option(name,name));
  fBox.append(
   line(
    el('strong',f.name+'（'+f.apps.length+'）'),
    addSel,
    btn('放入/移出',()=>update({folders:toggleFolderApp(folders,f.id,addSel.value)},'已更新文件夹内容','card')),
    btn('删除文件夹',()=>update({folders:folders.filter(x=>x.id!==f.id)},'已删除文件夹，应用数据保留','card')),
   ),
  );
  if(f.apps.length){
   const chips=el('div');
   for(const appName of f.apps){
    const hit=catalog.find(x=>x[0]===appName);
    chips.append(btn(appName,()=>hit?open(hit[1]):say?.('该应用需在目录打开')));
   }
   fBox.append(chips);
  }
  folderPanel.append(fBox);
 }
 main.append(folderPanel);

 // 七槽本档衣柜与试穿对比
 const wardrobe=normalizeWardrobe(local.wardrobe);
 const aliasMap=WARDROBE_GENRE_ALIASES[wardrobe.genre]||WARDROBE_GENRE_ALIASES.modern;
 wPanel=el('details');
 if(autoOpenWardrobe)wPanel.open=true;
 const genreSel=el('select');genreSel.setAttribute('aria-label','衣柜题材别名');
 for(const [gid,glabel] of [['modern','现代'],['ancient','古代'],['xianxia','修仙'],['scifi','科幻']]){
  genreSel.add(new Option(glabel,gid));
 }
 genreSel.value=wardrobe.genre;
 const slotSel=el('select');slotSel.setAttribute('aria-label','服饰槽位');
 for(const slot of WARDROBE_SLOTS)slotSel.add(new Option(aliasMap[slot],slot));
 const itemName=field('服饰名称，如 青竹长衫'),itemStyle=field('风格，如 日常'),itemSeason=field('季节，如 春秋'),itemOwner=field('归属人物','我');
 const outfitName=field('搭配方案名，如 出游装');
 const slotInputs={};
 const outfitRow=el('div','','jh82-wardrobe-grid');
 for(const slot of WARDROBE_SLOTS){
  const wrap=el('label','','jh82-slot-field');
  const inp=field(aliasMap[slot],'');
  slotInputs[slot]=inp;
  wrap.append(el('span',aliasMap[slot]),inp);
  outfitRow.append(wrap);
 }
 const filterQ=field('按人物/风格/季节筛服饰');
 const itemList=el('div');
 const renderItems=()=>{
  itemList.replaceChildren();
  const kw=filterQ.value.trim();
  for(const it of wardrobe.items.filter(x=>!kw||[x.name,x.style,x.season,x.owner,aliasMap[x.slot]].join(' ').includes(kw))){
   itemList.append(btn('['+aliasMap[it.slot]+'] '+it.name+' · '+it.owner+'/'+it.style+'/'+it.season,()=>{
    slotInputs[it.slot].value=it.name;
    say?.('已填入试穿槽位：'+aliasMap[it.slot]);
   }));
  }
 };
 filterQ.oninput=renderItems;renderItems();
 wPanel.append(
  el('summary','七槽本档衣柜与试穿对比（'+wardrobe.items.length+' 件服饰 · '+wardrobe.outfits.length+' 套方案）'),
  el('small','仅保存本档搭配与逐槽对比，不自动更改原卡穿戴或立绘。'),
  line(genreSel,btn('切换槽位别名',()=>update({wardrobe:{...wardrobe,genre:genreSel.value}},'已切换衣柜槽位别名'))),
  line(slotSel,itemName),
  line(itemStyle,itemSeason,itemOwner,btn('收入本档衣柜',()=>update({
   wardrobe:addWardrobeItem(wardrobe,{slot:slotSel.value,name:itemName.value,style:itemStyle.value,season:itemSeason.value,owner:itemOwner.value}),
  },'已收入本档衣柜'))),
  filterQ,
  itemList,
  el('small','点击上方服饰填入对应槽位，然后保存本档搭配方案：'),
  outfitRow,
  line(outfitName,btn('保存试穿方案',()=>{
   const slots={};
   for(const sKey of WARDROBE_SLOTS)slots[sKey]=slotInputs[sKey].value;
   return update({wardrobe:saveOutfit(wardrobe,outfitName.value,slots)},'已保存本档搭配方案');
  })),
 );
 if(wardrobe.outfits.length>=2){
  const selA=el('select'),selB=el('select'),diffBox=el('div');
  for(const o of wardrobe.outfits){selA.add(new Option(o.name,o.id));selB.add(new Option(o.name,o.id));}
  selB.selectedIndex=1;
  const runDiff=()=>{
   const oa=wardrobe.outfits.find(x=>x.id===selA.value),ob=wardrobe.outfits.find(x=>x.id===selB.value);
   const diffs=diffOutfits(oa,ob,wardrobe.genre);
   diffBox.replaceChildren(...(diffs.length?diffs.map(d=>el('p',d.label+'：'+d.before+' → '+d.after)):[el('p','两套方案七槽完全相同')]));
  };
  selA.onchange=selB.onchange=runDiff;runDiff();
  wPanel.append(line(selA,el('span','对比'),selB),diffBox);
 }
 main.append(wPanel);

 const catIcons={edit:'⚙️',people:'🔎',events:'📓',play:'🎒',wardrobe:'👗',studio:'🧩',u8_chat:'💬',u8_feed:'🌐',u8_bag:'💰',u8_home:'🏡',u8_portrait:'🖼️',u8_workshop:'🛠️',u8_settings:'🔧',u8_places:'🗺️',u8_copy:'✨',theme_studio:'🎨',u8_notes:'📝',u8_status:'🧭',special:'🔒'};
 const render=()=>{
   list.replaceChildren();
   const rows=search(q.value,pins);
   for(const app of prefs.studio||[])if(app.title.includes(q.value.trim())){
    const box=el('article');
    const hd=el('div','','jh82-cat-head');
    hd.append(el('span','🧩','jh82-cat-ico'),el('strong',app.title));
    box.append(hd,el('small','我的应用 · v'+app.version),btn('查看应用',()=>go('studio'),'active'));
    list.append(box);
   }
   for(const [name,id,terms] of rows){
     const pinned=pins.includes(name),can=Object.hasOwn(labels,id);
     const native=!s.cardId&&appAllowed(id,s.universalFeatures);
     const box=el('article');
     const hd=el('div','','jh82-cat-head');
     hd.append(el('span',catIcons[id]||'📱','jh82-cat-ico'),el('strong',name));
     box.append(line(hd,btn(pinned?'移出常用':'常用',()=>{
       if(!pinned&&pins.length>=4)throw Error('常用位已满，先移出一项');
       return update({dock:pinned?pins.filter(x=>x!==name):[name,...pins]},'已保存本卡常用项','card');
     })));
     box.append(el('small',terms));
     if(id==='wardrobe')box.append(btn('打开七槽衣柜',()=>open('wardrobe'),'active'));
     else if(can)box.append(btn('打开'+labels[id],()=>open(id),'active'));
     else if(!s.cardId&&(id.startsWith('u8_')||id==='theme_studio'))box.append(btn('直接打开',()=>open(id),'active'));
     else if(native){
       const tile=document.querySelector('.jh-u8-desktop [data-phone-app="'+id+'"]');
       if(tile?.getClientRects().length)box.append(btn('打开应用',()=>open(id),'active'));
       else box.append(el('small','在随身机桌面点「全部应用」可直接打开。'),btn('本卡功能',()=>open(id)));
     }else if(s.cardId)box.append(el('small','需当前卡提供对应玩法。'),btn('查看本卡工具',()=>{close();api.openDrawer?.('overview');}));
     else box.append(el('small','需原卡提供规则。可先记作个人计划。'),btn('记作计划',()=>go('events')));
     list.append(box);
   }
   if(!list.childElementCount)list.append(el('p','没找到。试试“人物”“手记”或“背包”。'));
 };
 q.oninput=render;
 main.append(line(q,btn('恢复排序',()=>update({dock:[],folders:[]},'已恢复默认桌面与排序，不清除应用数据','card'))),el('small','常用项排在最前，最多四项。搜索可查看功能需要哪些条件。'),list);
 list.className='jh82-grid';render();
}
