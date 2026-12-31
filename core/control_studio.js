import {calculate} from './control_play.js';

const base={format:'jinhe.app',protocolVersion:2,version:1};

export const ALLOWED_SLOTS=Object.freeze({
 channel:{target:'u8_feed',slot:'forum_channel'},
 album_widget:{target:'u8_portrait',slot:'album_widget'},
});

export const examples=[
 {...base,id:'herbs',title:'炼丹助手',type:'recipe',output:'回春丹',parts:[{id:'草药',n:3},{id:'清泉',n:1}]},
 {...base,id:'local',title:'同城求助',type:'channel',target:'u8_feed',slot:'forum_channel'},
 {...base,id:'plans',title:'待办组件',type:'widget'},
 {...base,id:'guide',title:'旅行清单',type:'content',items:['地图','路引','干粮']},
 {...base,id:'date-album',title:'约会相册组件',type:'album_widget',target:'u8_portrait',slot:'album_widget',items:['青竹桥合影','茶楼初遇']},
];

const check=(v)=>{if(!v)throw Error('请检查格式、版本、应用编号和组件内容。只支持离线数据。');};
const text=v=>typeof v==='string'&&!!v.trim()&&v.length<=40&&!/[<>{}:\x00-\x1f]/.test(v);
function only(o,keys){check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k)));}

export function spec(raw){
 check(typeof raw==='string'&&raw.length<=16000);
 const o=JSON.parse(raw);
 const model=examples.find(x=>x.type===o?.type);
 check(model);
 const allowedKeys=Object.keys(model);
 only(o,allowedKeys);
 check(o.format===base.format&&o.protocolVersion===2&&Number.isSafeInteger(o.version)&&o.version>0&&text(o.title)&&
  typeof o.id==='string'&&/^[a-z][a-z0-9-]{1,39}$/.test(o.id)&&!['constructor','prototype'].includes(o.id));
 if(o.type==='recipe'){
  check(text(o.output)&&Array.isArray(o.parts)&&o.parts.length<=32);
  for(const p of o.parts){only(p,['id','n']);check(text(p.id));}
  calculate([],o,1);
 }
 if(o.type==='content'||o.type==='album_widget'){
  check(Array.isArray(o.items)&&o.items.length&&o.items.length<=120&&o.items.every(text));
 }
 if(Object.hasOwn(ALLOWED_SLOTS,o.type)){
  const rule=ALLOWED_SLOTS[o.type];
  if(o.target!==undefined||o.slot!==undefined){
   check(o.target===rule.target&&o.slot===rule.slot);
  }
 }
 return o;
}

export function listSlotReferences(apps,photoTitle){
 const kw=String(photoTitle||'').trim();
 if(!kw)return [];
 return (apps||[]).filter(a=>a?.type==='album_widget'&&Array.isArray(a.items)&&a.items.includes(kw)).map(a=>a.title);
}

const PRIVACY_RE=/@|[a-z]:[\\/]|\/(?:Users|home)\/|sk-[a-z0-9_-]{10}|api[_-]?key|bearer\s|密码|密钥/i;

export function buildShareBundle(apps,{bundleName='我的公开应用包',authorAlias='匿名作者'}={}){
 const name=String(bundleName||'').replace(/[<>{}]/g,'').trim().slice(0,40)||'我的公开应用包';
 const author=String(authorAlias||'').replace(/[<>{}]/g,'').trim().slice(0,30)||'匿名作者';
 const list=Array.isArray(apps)?apps:[];
 if(!list.length)throw Error('当前没有可分享的公开应用设计');
 const cleanApps=list.slice(0,30).map(a=>spec(JSON.stringify(a)));
 const bundle={format:'jinhe.share.bundle',version:1,bundleName:name,authorAlias:author,apps:cleanApps};
 const json=JSON.stringify(bundle,null,2);
 if(PRIVACY_RE.test(json))throw Error('分享包疑似包含邮箱、本机路径或密钥，已拦截导出');
 return {bundle,json};
}

export function previewShareImport(rawJson,existingApps=[]){
 if(typeof rawJson!=='string'||rawJson.length>120000)throw Error('分享包体积超限或格式无效');
 const parsed=JSON.parse(rawJson);
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('分享包不是合法对象');
 const allowedTop=['format','version','bundleName','authorAlias','apps'];
 if(Object.keys(parsed).some(k=>!allowedTop.includes(k)))throw Error('分享包包含未允许字段');
 if(parsed.format!=='jinhe.share.bundle'||parsed.version!==1||!Array.isArray(parsed.apps)||!parsed.apps.length){
  throw Error('仅支持 jinhe.share.bundle v1 公开设计包');
 }
 if(PRIVACY_RE.test(rawJson))throw Error('导入内容包含敏感信息或本机路径，已拒绝');
 const existing=Array.isArray(existingApps)?existingApps:[];
 const items=[];
 for(const rawApp of parsed.apps.slice(0,30)){
  const app=spec(JSON.stringify(rawApp));
  const old=existing.find(x=>x.id===app.id);
  let status='new';
  let note='新增（导入后默认本档停用，核对后手动启用）';
  if(old){
   if(old.type===app.type&&app.version>old.version){
    status='upgrade';
    note=`升级 v${old.version} → v${app.version}（保留本档数据）`;
   }else{
    status='conflict';
    note=`冲突跳过（已有 ${old.title} v${old.version}，不覆盖玩家自改版）`;
   }
  }
  items.push({app,old:old||null,status,note});
 }
 return {
  bundleName:String(parsed.bundleName||'公开应用包').slice(0,40),
  authorAlias:String(parsed.authorAlias||'匿名作者').slice(0,30),
  items,
 };
}

export function applyShareImport(existingApps=[],existingPaused=[],preview){
 const existing=Array.isArray(existingApps)?existingApps:[];
 const paused=new Set(Array.isArray(existingPaused)?existingPaused:[]);
 let next=[...existing];
 let applied=0;
 for(const item of preview?.items||[]){
  if(item.status==='conflict')continue;
  if(item.status==='upgrade'){
   next=next.map(x=>x.id===item.app.id?item.app:x);
   applied++;
  }else if(item.status==='new'){
   if(next.length>=30)break;
   next.push(item.app);
   paused.add(item.app.id);
   applied++;
  }
 }
 return {studio:next,priorStudio:existing,pausedApps:[...paused],applied};
}
