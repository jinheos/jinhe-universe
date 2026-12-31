export const modules={bag:['背包',[]],craft:['配方合成',['bag']],travel:['载具与居所',[]],shop:['购物清单',[]],todo:['分步任务',[]],draw:['抽取',[]]};
export function plan(active,id,on,defs=modules){
 if(!Object.hasOwn(defs,id))throw Error('玩法不存在');
 const next=new Set(active),path=new Set();
 function visit(k){
   if(!Object.hasOwn(defs,k)||path.has(k))throw Error('缺失或循环依赖');
   path.add(k);for(const dep of defs[k][1])visit(dep);
   path.delete(k);next.add(k);
 }
 if(on)visit(id);
 else{
  if(active.some(x=>defs[x][1].includes(id)))throw Error('先停用依赖它的玩法');
  next.delete(id);
 }
 return [...next];
}
export function calculate(stock,{output,parts},count){
 const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=1e8;
 const names=new Set([output]);let max=Infinity;const shortage=[];
 if(!output||output.length>40||!parts.length||parts.length>32||!valid(count))throw Error('请填写成品、材料和正整数份数');
 for(const {id,n} of parts){
   if(!id||id.length>40||names.has(id)||!valid(n)||!Number.isSafeInteger(n*count))throw Error('材料名不能重复，数量必须为正整数');
   names.add(id);
   const row=stock.find(x=>x.id===id);
   if(!row){shortage.push(id+' 数量未知');max=null;continue;}
   if(max!==null)max=Math.min(max,Math.floor(row.n/n));
   if(row.n<n*count)shortage.push(id+' 缺 '+(n*count-row.n));
 }
 if((stock.find(x=>x.id===output)?.n||0)+count>1e8)throw Error('成品超出库存上限');
 return {ok:!shortage.length,max,text:shortage.join('，')};
}
export function craft(stock,spec,count){
 const r=calculate(stock,spec,count);
 if(!r.ok)throw Error(r.text);
 const out=stock.map(({id,n})=>({id,n:n-(spec.parts.find(x=>x.id===id)?.n||0)*count}));
 const item=out.find(x=>x.id===spec.output);
 if(item)item.n+=count;else out.push({id:spec.output,n:count});
 return out;
}
