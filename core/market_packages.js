import {catalog,normalize,check} from './market.js';
import {readDesign} from './market_compiler.js';

// Old web packages are mapped by verified body to bundled implementations.
// No markup, script, capabilities or storage from the supplied file are executed.
const original=new Map([
  ['55d0f6a2ec39e4623800ce54114eca12cac6ce3a43abd5a592b6faba076111a3','霓虹电驴接金币'],
  ['66504a1d8ec80427be659a47f030cba45a16d4a3f1f84a5f61c4d5c2944e54eb','金河今日仪表盘'],
  ['fe8a09e56fc66849b53f5889f7ac2179d283c21664235e6ac3528c323e732721','金河匿名八卦墙'],
  ['95c878ec4865d0958f80586bb15ddbf4053a03655ae9843f9f3431f3d0a61fd2','夜市宵夜点单']
]);
export async function unpack(text,used=[]){
  check(typeof text==='string'&&text.length<=2000000,'文件过大');
  const data=JSON.parse(text);
  const legacy=data?.format==='jinhe-app-suite-v2'||data?.format==='jinhe-phone-app-v3';
  check(legacy||data?.format==='jinhe-wanxiang-1','应用包格式不支持');
  const apps=data.format==='jinhe-phone-app-v3'?[data]:data.apps;
  check(Array.isArray(apps)&&apps.length&&apps.length<=100,'套件需要 1 至 100 款应用');
  const specs=[];
  const names=new Set(used);
  for(const raw of apps){
    let spec;
    if(legacy){
      check(typeof raw?.html==='string'&&globalThis.crypto?.subtle,'原套件校验需要 localhost 或 HTTPS');
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw.html));
      const key=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
      const title=original.get(key);
      check(title,'外部网页未经核对，请在工坊重新制作');
      spec=normalize(catalog.find(x=>x.title===title));
    }else spec=readDesign(JSON.stringify(raw));
    const base=spec.title;
    for(let i=2;names.has(spec.title);i++)spec.title=base.slice(0,14)+' · '+i;
    names.add(spec.title);specs.push(spec);
  }
  return {specs,legacy};
}
