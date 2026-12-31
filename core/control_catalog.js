export const catalog=[
 ['自身','edit','状态、金手指、修改变量'],['世界','edit','日期、时间、天气'],['规则变化','edit','本档设定与修改历史'],
 ['角色档案','people','人物、改名、关系'],['星探','people','创建人物、正文选段'],['编队','events','同行计划'],
 ['幽讯','u8_chat','消息、私聊，生成回复需要酒馆模型'],['论坛','u8_feed','公开动态'],['新闻','u8_feed','公开见闻'],
 ['近期事件','events','手记、归档、掷骰'],['任务','events','本地计划，不领取原卡奖励'],
 ['资产','u8_bag','背包、行囊'],['居所','u8_home','住宅与布置'],['载具','play','汽车、车库或坐骑清单'],
 ['锻造','play','配方、炼丹、种田'],['系统商店','special','购买需原卡结算'],['网购','special','商城、在途订单'],
 ['直播','special','需要对应频道'],['衣柜','wardrobe','穿搭、试穿与七槽衣柜'],['相册','u8_portrait','人物图库'],
 ['AI 绘坊','u8_portrait','生成图片需先配置生图连接'],['创意工坊','u8_workshop','适配、导入和分享'],
 ['DIY 工坊','studio','制作应用'],['设置','u8_settings','本卡开关'],['金手指','edit','自由编辑、批量改值'],
 ['电台','special','需要播放器与自己的音源'],['抽卡与召唤','play','本地抽取'],['匿名频道','special','dark net，需要配套频道'],
 ['专属规则','special','ero power 等原卡规则'],['大地图','u8_places','舆图、地点'],['增强副本','u8_copy','独立副本'],
 ['外观主题','theme_studio','桌面与壁纸'],['本档手记','u8_notes','原有摘录与笔记'],['当前态势','u8_status','阅读与原卡来源']
];

export const WARDROBE_SLOTS=Object.freeze(['top','bottom','outer','shoes','head','accessory','other']);

export const WARDROBE_GENRE_ALIASES=Object.freeze({
 modern:{top:'上衣',bottom:'下装',outer:'外套',shoes:'鞋子',head:'头部',accessory:'配饰',other:'其他'},
 ancient:{top:'中衣/襦衫',bottom:'裙裳/袴裤',outer:'大袖/披风',shoes:'绣履/皂靴',head:'发冠/步摇',accessory:'玉佩/香囊',other:'随身物'},
 xianxia:{top:'法衣内衫',bottom:'云裳下摆',outer:'道袍/仙披',shoes:'踏云履',head:'束发玉冠',accessory:'灵佩/法宝',other:'其他'},
 scifi:{top:'内衬战服',bottom:'机能护腿',outer:'外骨骼/风衣',shoes:'磁力靴',head:'战术目镜',accessory:'模块挂件',other:'其他'},
});

export function search(q='',pins=[]){
 const rank=([name])=>pins.includes(name)?pins.indexOf(name):10;
 return catalog.filter(([name,,tags])=>(name+tags).toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>rank(a)-rank(b));
}

function cleanLabel(s,max=24){
 return String(s??'').replace(/[<>{}]/g,'').trim().slice(0,max);
}

export function normalizeFolders(raw){
 if(!Array.isArray(raw))return [];
 const out=[];
 const seen=new Set();
 for(const f of raw.slice(0,12)){
  const name=cleanLabel(f?.name,20);
  if(!name||seen.has(name))continue;
  seen.add(name);
  const apps=Array.isArray(f?.apps)?[...new Set(f.apps.map(x=>cleanLabel(x,30)).filter(Boolean))].slice(0,24):[];
  out.push({id:cleanLabel(f?.id||name,32),name,apps});
 }
 return out;
}

export function addFolder(folders,name){
 const list=normalizeFolders(folders);
 const clean=cleanLabel(name,20);
 if(!clean)throw Error('请输入文件夹名');
 if(list.length>=12)throw Error('最多建 12 个桌面文件夹');
 if(list.some(f=>f.name===clean))throw Error('已有同名文件夹');
 return [...list,{id:'f_'+Date.now().toString(36)+'_'+list.length,name:clean,apps:[]}];
}

export function toggleFolderApp(folders,folderId,appName){
 const list=normalizeFolders(folders);
 const target=list.find(f=>f.id===folderId);
 if(!target)throw Error('未找到文件夹');
 const clean=cleanLabel(appName,30);
 if(!clean)return list;
 const has=target.apps.includes(clean);
 return list.map(f=>f.id!==folderId?f:{...f,apps:has?f.apps.filter(x=>x!==clean):[...f.apps,clean].slice(0,24)});
}

export function normalizeWardrobe(raw){
 const genre=Object.hasOwn(WARDROBE_GENRE_ALIASES,raw?.genre)?raw.genre:'modern';
 const items=Array.isArray(raw?.items)?raw.items.filter(x=>x&&WARDROBE_SLOTS.includes(x.slot)&&cleanLabel(x.name,40)).slice(0,120):[];
 const outfits=Array.isArray(raw?.outfits)?raw.outfits.filter(x=>x&&cleanLabel(x.name,30)&&x.slots&&typeof x.slots==='object').slice(0,30):[];
 return {genre,items,outfits};
}

export function addWardrobeItem(wardrobe,{slot,name,style='',season='',owner='我'}={}){
 const w=normalizeWardrobe(wardrobe);
 if(!WARDROBE_SLOTS.includes(slot))throw Error('无效衣柜槽位');
 const clean=cleanLabel(name,40);
 if(!clean)throw Error('请输入服饰名称');
 const item={
  id:'w_'+Date.now().toString(36)+'_'+w.items.length,
  slot,
  name:clean,
  style:cleanLabel(style,20)||'日常',
  season:cleanLabel(season,16)||'四季',
  owner:cleanLabel(owner,30)||'我',
 };
 return {...w,items:[...w.items,item].slice(0,120)};
}

export function saveOutfit(wardrobe,name,slots={}){
 const w=normalizeWardrobe(wardrobe);
 const clean=cleanLabel(name,30);
 if(!clean)throw Error('请输入穿搭方案名');
 const nextSlots={};
 for(const s of WARDROBE_SLOTS){
  const v=cleanLabel(slots[s]||'',40);
  if(v)nextSlots[s]=v;
 }
 if(!Object.keys(nextSlots).length)throw Error('请至少选择一个槽位的服饰');
 const entry={id:'o_'+Date.now().toString(36)+'_'+w.outfits.length,name:clean,slots:nextSlots};
 return {...w,outfits:[...w.outfits.filter(x=>x.name!==clean),entry].slice(0,30)};
}

export function diffOutfits(outfitA,outfitB,genre='modern'){
 const labels=WARDROBE_GENRE_ALIASES[genre]||WARDROBE_GENRE_ALIASES.modern;
 const a=outfitA?.slots||{},b=outfitB?.slots||{};
 const diffs=[];
 for(const s of WARDROBE_SLOTS){
  const va=a[s]||'（空）',vb=b[s]||'（空）';
  if(va!==vb)diffs.push({slot:s,label:labels[s],before:va,after:vb});
 }
 return diffs;
}
