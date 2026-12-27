import {sceneOf} from './market_scene.js';
import {markup} from './market_web.js';
import {normalizeFreeApp,FREE_STATE_MAX_BYTES} from './market_free_app.js';
// Generated applications contain data only or sandboxed freeApp packages.
import {createAppStoreRuntime} from './app_store_and_tools.js';
import {tablesOf,flowWrite} from './market_flow.js';
import {directions} from './market_catalog.js';
export const modules={
  free:['自由应用','local'],
  play:['发现','economy'],
  web:['网页','local'], flow:['工作台','local'],
  form:['登记表','local'], notes:['清单','local'], calendar:['日程','world'], ledger:['收支','local'], split:['分摊','local'],
  poll:['投票','local'], inventory:['库存','local'], counter:['计数','local'], board:['社区','local'],
  dashboard:['今日','world'], map:['地点','map'], contacts:['邀约','friends'], food:['点单','food'],
  pool:['订台','pool'], game:['接金币','local'], story:['带入剧情','story'], wheel:['抽签','local'],
  habits:['打卡','world'], price:['报价单','local'], exchange:['联动','local']
};
export const grants={
  economy:'角色钱包交易',local:'本应用记录',world:'游戏时间与地点',map:'打开大世界地图',
  friends:'好友通讯录与微聊转发',food:'餐饮报价与确认',pool:'球桌预约与确认',story:'填入剧情草稿',publish:'本局公开运营',
  ai:'调用 AI 生成图文与对话',image:'调用生图引擎画配图/立绘',social:'读写随身机全平台社交流',
  cast:'读取在场人物档案与立绘',mvu:'读取/修改 MVU 角色与主角变量',notify:'推送九号机顶栏通知',
  native_app:'注册为随身机原生桌面 App 并跳转原生应用'
};
export const OPEN_PERMISSIONS=Object.freeze(['local','world','story','friends','map','ai','image','social','cast','mvu','notify','native_app']);
export const NATIVE_GROUPS=Object.freeze({mine:'我安装的应用',social:'常用社交与生活',overseas:'外网与深夜暗面',underworld:'金河江湖',system:'工具与系统'});
export const themes={lake:'#126452',ink:'#303968',sun:'#a74624',berry:'#923c64',blue:'#1a5799',night:'#41385e'};
export const uid=()=> 'wa_'+crypto.randomUUID().replaceAll('-','').slice(0,20);
export const check=(v,m)=>{if(!v)throw Error(m);};
export const short=(x,n=48)=>typeof x==='string'?x.trim().slice(0,n):'';
export const cleanTitle=x=>short(x,20).replace(/[<>\r\n]/g,'');
export function normalize(raw){
  check(raw && typeof raw==='object' && !Array.isArray(raw),'需要应用配置');
  const title=cleanTitle(raw.title);
  check(title,'请填写应用名称');
  check(Array.isArray(raw.pages)&&raw.pages.length&&raw.pages.length<=20,'请选 1 至 20 个功能页');
  const pages=[...new Set(raw.pages)];
  for(const id of pages) check(typeof id==='string'&&Object.hasOwn(modules,id),'不支持的组件 '+short(id));
  const extraPerms=(Array.isArray(raw.permissions)?raw.permissions:[]).filter(k=>typeof k==='string'&&Object.hasOwn(grants,k));
  const needs=[...new Set(['local',...pages.map(id=>modules[id][1]),...extraPerms])];
  const nativeGroup=Object.hasOwn(NATIVE_GROUPS,raw.nativeGroup)?raw.nativeGroup:'mine';
  const options=(Array.isArray(raw.options)?raw.options:[]).slice(0,32).map(x=>short(x,40)).filter(Boolean);
  const fields=pages.includes('form')?(raw.fields??['姓名','事项','数量#']):[];
  check(Array.isArray(fields)&&fields.length<=20&&(!pages.includes('form')||fields.length>0),'登记表需要 1 至 20 栏');
  const names=fields.map(f=>short(f,18).replace(/#$/,''));
  check(names.every((v,i)=>v&&v.length<=16&&!/[#\r\n]/.test(v)&&[v,v+'#'].includes(fields[i]))&&new Set(names).size===fields.length,'栏目名请用不重复的 1 至 16 个字，数字栏在末尾加 #');
  const engine=pages.includes('free')||pages.includes('game')||pages.includes('web')?(pages.length>1?'mixed':'web'):'native';
  const tables=pages.includes('flow')?tablesOf(raw.tables):undefined;
  const freeApp=pages.includes('free')?normalizeFreeApp(raw.freeApp):undefined;
  return {...(pages.includes('play')?{scene:sceneOf(raw.scene)}:{}),...(pages.includes('web')?{html:markup(raw.html)}:{}),...(freeApp?{freeApp}:{}),...(tables?{tables}:{}),...(extraPerms.length?{permissions:extraPerms}:{}),...(nativeGroup!=='mine'?{nativeGroup}:{}),title,icon:short(raw.icon,8)||'✦',summary:short(raw.summary,160)||pages.map(x=>modules[x][0]).join(' · '),
    fields:fields.slice(),theme:Object.hasOwn(themes,raw.theme)?raw.theme:'lake',pages,options,engine,needs,
    category:short(raw.category,16)||'我的创作',channel:short(raw.channel,20),venue:short(raw.venue,24)};
}
const specs=[
 ['西河便民日历','📅','实用','calendar notes','记下约定，按游戏时间提醒'],
 ['皇冠约球','🎱','本地','pool contacts split map calendar story','选场次、邀球友、算人均'],
 ['夜市宵夜点单','🥢','本地','food contacts split story','夜市熟食与果茶，按原卡结算'],
 ['金河匿名八卦墙','📣','社交','board contacts story','写匿名投稿，选人转发'],
 ['霓虹电驴接金币','🛵','游戏','game story','触控躲闪挑战 · 本局最高分'],
 ['金河今日仪表盘','🌇','实用','dashboard calendar map','游戏时刻、地点和待办'],
 ['金河同城','📍','社交','board map contacts poll','本局同城活动板与投票'],
 ['九号车友圈','🏁','社交','board poll contacts calendar map','约骑、路线与活动记录'],
 ['金河零工','🧰','本地','board calendar ledger map','兼职招募、排班和收入记录'],
 ['人情往来','🧧','生活','ledger notes contacts','礼金、请客与回礼提醒'],
 ['我的店铺','🏪','经营','inventory price ledger exchange','进销存、报价和经营收支'],
 ['金河租房','🔑','生活','board map ledger notes','房源笔记与租金记录'],
 ['金河探店','📷','生活','board map poll contacts','记录探店感想，邀请朋友'],
 ['夜宵拼单','🍜','本地','food split poll contacts','选口味、点餐和分摊'],
 ['约拍手册','📸','生活','calendar map price contacts','约拍日程与报价记录'],
 ['夜市摊主','🏮','经营','inventory ledger counter exchange','盘点货物，记录客流'],
 ['今天吃什么','🎲','游戏','wheel food','用转盘挑一份夜宵','烤冷面,奶茶,烧烤'],
 ['自律小站','🌱','实用','habits notes','按游戏日记录习惯'],
 ['球友会','🏆','社交','poll contacts calendar board','统计人选，发布约球消息'],
 ['线索推理板','🔍','实用','notes board story','整理线索，挑选公开线索带回主线'],
 ['报价助手','🧾','经营','price split ledger','制作报价，按人数分摊'],
 ['真心话抽签','🎴','游戏','wheel counter','轮流抽一个话题','最近一次心动,最想去哪里,童年趣事,第一次见面的印象'],
 ['店铺订单簿','📦','经营','exchange notes ledger','接收同套件共享的经营记录'],
 ['报名接龙','🗒️','社交','form contacts calendar','统计报名人数与集合时间'],
 ['金河小报','🗞️','本地','board story map','整理本地消息和足迹']
];
export const catalog=specs.map(([title,icon,category,pages,summary,options],i)=>normalize({
  title,icon,category,pages:pages.split(' '),summary,options:options?.split(','),theme:Object.keys(themes)[i%6]})).concat(directions.map((s,i)=>normalize({...s,theme:Object.keys(themes)[i%6]})));
export const permissionSet=features=>{
  const list=Array.isArray(features)?features:[];
  const open=list.includes('studio')||list.includes('library')?OPEN_PERMISSIONS:['local'];
  return new Set(['local',...open,...list]);
};
export function allowed(spec,features){
  const caps=permissionSet(features);
  return spec.needs.filter(k=>!caps.has(k));
}
function validateInstall(app,apps){
  const runtime=createAppStoreRuntime();
  for(const other of [...apps,app]){
    const res=runtime.installApp({appId:other.id,displayName:other.spec.title,version:String(other.version),
      permissions:['ui:declarative_card','storage:app_scoped'],kind:other.spec.engine==='web'?'isolated_webapp':'declarative_component'});
    check(res.ok,res.message||'应用编号或名字重复');
  }
}
export function blankMarket(){return {rev:0,apps:[],records:{},audit:[],events:[]};}
export function setApp(m,a,ctx){
  const {features,valid,now}=ctx;
  if(a.op==='highscore'){
    const game=m.apps.find(x=>x.id===a.id&&x.version===a.version);
    check(game?.enabled&&valid(game.spec),'游戏已停止');
    record(m,game,{page:'game',text:'最高分',value:a.value},ctx);
    return game.id;
  }
  if(a.op==='free-state'){
    const free=m.apps.find(x=>x.id===a.id&&x.version===a.version);
    check(free?.enabled&&valid(free.spec),'自由应用已停止');
    record(m,free,{page:'free',freeState:a.state},ctx);
    return free.id;
  }
  check(a.rev===m.rev,'另一页面已更新，重新打开商城再试');
  const app=m.apps.find(x=>x.id===a.id);
  let id=a.id;
  if(a.op==='bundle'){
    check(Array.isArray(a.specs)&&a.specs.length>0&&a.specs.length<=100,'无效套件');
    const draft=structuredClone(m);
    const ids=a.specs.map(spec=>setApp(draft,{spec,op:'install',rev:draft.rev,approve:a.approve},ctx));
    Object.assign(m,draft);
    return ids[0];
  }
  if(a.op==='restore'||a.op==='purge'){
    const archived=m.archived?.find(x=>x.id===a.id);
    check(archived&&valid(archived.spec),'归档不可用');
    if(a.op==='purge')delete m.records[id];
    else {
      check(m.apps.length<500,'请先整理应用库');
      const next={...archived,version:1,granted:['local'],past:[],pinned:true,enabled:false};
      validateInstall(next,m.apps);m.apps.push(next);
    }
    m.archived=m.archived.filter(x=>x!==archived);
  }else if(['install','update','rollback'].includes(a.op)){
    check(a.op==='install'||app,'未安装');
    const spec=normalize(a.op==='rollback'?app.past.at(-1):a.spec);
    check(valid(spec),'内容包含已隐藏人物');
    const missing=allowed(spec,features);
    check(!missing.length,'本卡缺少 '+missing.join('、'));
    check(spec.needs.every(k=>a.approve?.includes(k)),'请确认应用权限');
    if(a.op==='install'){
      check(m.apps.length<500,'请先整理应用库');
      const next={id:uid(),spec,version:1,granted:spec.needs.slice(),past:[],pinned:true,enabled:true};
      validateInstall(next,m.apps);
      id=next.id;m.apps.push(next);m.records[id]=[];
    }else{
      validateInstall({...app,spec},m.apps.filter(x=>x!==app));
      const saved=m.records[id].filter(r=>r.page==='flow');
      if(saved.length)check(JSON.stringify(app.spec.tables)===JSON.stringify(spec.tables),'工作台已有记录。请另存为新应用，避免旧记录与新公式混用。');
      if(a.op==='rollback')app.past.pop();
      else app.past=[...app.past,app.spec].slice(-8);
      Object.assign(app,{spec,version:app.version+1,granted:spec.needs.slice(),enabled:true});
      delete app.release;
    }
  }else{
    check(app,'该应用已卸载');
    if(a.op==='share'){
      const receiver=m.apps.find(x=>x.id===a.to);
      const row=m.records[id].find(r=>r.id===a.rowId);
      const linked=x=>x?.enabled&&x.spec.pages.includes('exchange')&&x.granted.includes('local')&&valid(x.spec);
      check(linked(app)&&linked(receiver)&&app!==receiver&&valid(row)&&row&&
        app.spec.channel===receiver.spec.channel,'共享对象或频道发生变化');
      check(!m.events.some(e=>e.to===receiver.id&&e.item.id===row.id),'对方已经收到这条记录');
      m.events=[{from:id,to:receiver.id,item:{...row},at:now},...m.events].slice(0,200);
    }else if(a.op==='retract'){
      m.events=m.events.filter(e=>!(e.from===id&&e.item.id===a.rowId&&e.to===a.to));
    }else if(a.op==='pin')app.pinned=!app.pinned;
    else if(a.op==='toggle')app.enabled=!app.enabled;
    else if(a.op==='grant'){
      check(a.key!=='local'&&app.spec.needs.includes(a.key),'权限不存在');
      app.granted=app.granted.includes(a.key)?app.granted.filter(x=>x!==a.key):[...app.granted,a.key];
    }else if(a.op==='clear') {
      m.records[id]=[];m.events=m.events.filter(x=>x.from!==id&&x.to!==id);
    }else if(a.op==='uninstall'){
      m.apps=m.apps.filter(x=>x!==app);
      m.events=m.events.filter(x=>x.from!==id&&x.to!==id);
      if(a.erase)delete m.records[id];
      else (m.archived||=[]).push({id,spec:app.spec});
    }else if(a.op==='record'){
      check(app.enabled&&valid(app.spec),'应用已暂停或不可用');
      record(m,app,a,ctx);
    }else throw Error('不支持的商城操作');
  }
  m.rev++;
  m.audit=[{op:a.op,id,at:now},...m.audit].slice(0,60);
  return id;
}
export function record(m,app,a,{now,valid}){
  const {page}=a;
  check(app.spec.pages.includes(page)&&app.granted.includes(modules[page][1]),'该功能未获授权');
  const rows=m.records[app.id];
  if(a.remove){
    const i=rows.findIndex(r=>r.id===a.remove&&r.page===page&&valid(r));
    check(i>=0,'记录不存在');
    check(!rows.some(r=>r.links?.includes(a.remove)),'记录被其他表引用');
    if(page==='inventory'){
      const balance=rows.filter(r=>r.page===page&&r.text===rows[i].text&&r!==rows[i]).reduce((v,r)=>v+r.value,0);
      check(balance>=0,'该笔入库已被使用');
    }
    m.events=m.events.filter(e=>e.item.id!==a.remove);
    rows.splice(i,1);
    return;
  }
  if(page==='flow')return flowWrite(rows,app,a,{now,valid},uid);
  if(page==='free'){
    const serialized=JSON.stringify(a.freeState ?? null);
    check(serialized && serialized.length<=FREE_STATE_MAX_BYTES && valid(serialized),'自由应用存档过大或不可见');
    const old=rows.findIndex(r=>r.page==='free');
    if(old>=0)rows.splice(old,1);
    rows.unshift({id:uid(),page:'free',text:'应用状态',value:0,state:JSON.parse(serialized),at:now});
    return;
  }
  let values;
  if(page==='form'){
    const names=app.spec.fields;
    check(Array.isArray(a.cells)&&a.cells.length===names.length,'登记表栏目不匹配');
    values=a.cells.map((x,i)=>{
      const t=short(x,48);
      check(t&&x===t&&valid(t),'请填写每栏，单栏最多 48 字');
      if(names[i].endsWith('#'))check(/^-?\d{1,7}(\.\d{1,2})?$/.test(t),'数字栏最多七位整数和两位小数');
      return [names[i],t];
    });
  }
  const text=values?values.map(([k,v])=>k.replace(/#$/,'')+' '+v).join(' · '):short(a.text,280);
  check(text&&valid(text),'请填写本局可见内容');
  const value=Number(a.value||0);
  check(Number.isSafeInteger(value)&&Math.abs(value)<=100000000,'请输入有效整数');
  if(page==='game'){
    check(value>0&&value<=1000000,'无效积分');
    if(rows.some(r=>r.page===page&&r.value>=value))return;
    const old=rows.findIndex(r=>r.page===page);
    if(old>=0)rows.splice(old,1);
  }
  if(page==='calendar')check(now!=null&&value>now,'请设置未来的游戏时间');
  if(page==='habits')check(now!=null&&!rows.some(r=>r.page===page&&r.text===text&&Math.floor(r.at/1440)===Math.floor(now/1440)),'今天已经打卡或游戏时间待确认');
  if(page==='inventory')check(rows.filter(r=>r.page===page&&r.text===text).reduce((v,r)=>v+r.value,value)>=0,'库存不足');
  check(rows.length<5000,'本应用记录已满，请先整理');
  const row={id:uid(),page,text,value,at:now};
  if(values)row.cells=values;
  rows.unshift(row);
}

export function marketSnapshot(m,ctx){
  const {features,valid}=ctx;
  const apps=m.apps.filter(a=>valid(a.spec)).map(a=>({...a,past:a.past.filter(valid)}));
  const records=Object.fromEntries(apps.map(a=>[a.id,m.records[a.id].filter(valid)]));
  const channel=id=>apps.find(a=>a.id===id)?.spec.channel;
  return {apps,records,features,rev:m.rev,events:m.events.filter(e=>valid(e)&&channel(e.from)===channel(e.to)&&[e.from,e.to].every(id=>apps.some(a=>a.id===id&&a.enabled&&a.spec.pages.includes('exchange')))),audit:m.audit,
    archived:(m.archived||[]).filter(a=>valid(a.spec))};
}

export function advanceMarket(state,{now,valid,companies},notify,receipts){
  const m=state.market;
  for(const a of m.apps) {
    if(!a.enabled||!valid(a.spec))continue;
    const report=companies?.[a.id];
    if(report?.claimable)notify(state,{id:'biz_'+a.id+'_'+Math.floor(now/1440),threadId:'market:'+a.id,sender:a.spec.title,preview:'今日经营收益可领取，请在商城查看'});
    if(a.granted.includes('world')&&a.spec.pages.includes('calendar'))for(const r of m.records[a.id]){
      if(r.page!=='calendar'||r.value>now||r.done)continue;
      r.done=true;
      if(valid(r)&&now-r.value<1440)notify(state,{id:r.id,threadId:'market:'+a.id,sender:a.spec.title,preview:r.text});
    }
  }
  for(const r of receipts.filter(r=>r.kind==='pool')){
    const [,day,hour]=r.sku.split('_'),at=(Number(day)-1)*1440+Number(hour)*60;
    if(at>=now&&at-now<=30)notify(state,{id:r.id,threadId:'wallet',sender:'皇冠球厅',preview:'已预约的球桌将在 '+hour+':00 开台'});
  }
}
