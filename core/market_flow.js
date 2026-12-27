// Typed local data engine. No source strings, dynamic calls, network or wallet access.
const guard=(b,msg)=>{if(!b)throw Error(msg);};
const name=x=>typeof x==='string'&&/^[\p{L}\p{N}_· -]{1,18}$/u.test(x)&&x.trim()===x&&!['__proto__','constructor','prototype'].includes(x);
const clean=(o,allowed)=>guard(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.split(' ').includes(k)),'工作台配置含未知字段');
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const ratio=(a,b)=>{guard(b!==0,'除数不能为零');return a/b;};
const mean=a=>a.reduce((sum,v)=>sum+v,0)/a.length;
const variance=a=>mean(a.map(x=>(x-mean(a))**2));
const quant=(a,p)=>{const b=[...a].sort((x,y)=>x-y),i=(b.length-1)*p;return b[Math.floor(i)]+(b[Math.ceil(i)]-b[Math.floor(i)])*(i%1);};
export const math={
 加:(a,b)=>a+b,减:(a,b)=>a-b,乘:(a,b)=>a*b,除:ratio,较大:Math.max.bind(Math),较小:Math.min.bind(Math),
 占比:(a,b)=>ratio(a,b)*100,增幅:(a,b)=>ratio(a-b,Math.abs(b))*100,折后:(a,b)=>a*(100-b)/100,
 加价:(a,b)=>a*(100+b)/100,余数:(a,b)=>a%b,整箱:(a,b)=>Math.floor(ratio(a,b)),所需批次:(a,b)=>Math.ceil(ratio(a,b)),
 距离:(a,b)=>Math.hypot(a,b),幂:(a,b)=>a**b,差额:(a,b)=>Math.abs(a-b),均值:(a,b)=>(a+b)/2,
 平方:a=>a*a,开方:Math.sqrt,绝对值:Math.abs,向上取整:Math.ceil,向下取整:Math.floor,取整:Math.round,
 取反:a=>-a,保留正数:a=>Math.max(0,a),倒数:a=>ratio(1,a),立方:a=>a**3,取小数:a=>a-Math.trunc(a),
 对数:Math.log10,正弦:a=>Math.sin(a*Math.PI/180),余弦:a=>Math.cos(a*Math.PI/180)
};
export const summaries={
 合计:a=>a.reduce((n,v)=>n+v,0),平均:mean,最大:a=>Math.max(...a),最小:a=>Math.min(...a),中位数:a=>quant(a,.5),
 条数:a=>a.length,去重数:a=>new Set(a).size,首值:a=>a.at(-1),末值:a=>a[0],净变动:a=>a[0]-a.at(-1),
 极差:a=>Math.max(...a)-Math.min(...a),正数和:a=>a.filter(v=>v>0).reduce((n,v)=>n+v,0),
 负数和:a=>a.filter(v=>v<0).reduce((n,v)=>n+v,0),标准差:a=>Math.sqrt(variance(a)),方差:variance,
 下四分位:a=>quant(a,.25),上四分位:a=>quant(a,.75),达正比例:a=>100*a.filter(v=>v>0).length/a.length
};
export const predicates={
 大于:(a,b)=>a>b,小于:(a,b)=>a<b,等于:(a,b)=>a===b,不等于:(a,b)=>a!==b,至少:(a,b)=>a>=b,至多:(a,b)=>a<=b,
 整除:(a,b)=>b!==0&&a%b===0,偏差超限:(a,b)=>Math.abs(a)>b,超过整数:(a,b)=>Math.floor(a)>b,尾数等于:(a,b)=>Math.abs(a)%10===b
};
export const kinds=['文字','备注','整数','数值','金额','数量','评分','比例','开关','下拉','日期','时刻','月份','周次','颜色','关联'];
export const numeric=k=>kinds.slice(2,9).includes(k);
export const starter={name:'订单',cols:['项目','份数:数量','单价:金额'],calc:[['总额','乘','份数','单价']],steps:['待办','进行中','已完成']};
const finite=x=>Number.isFinite(x)&&Math.abs(x)<=1e10;
const good=(x,map)=>typeof x==='string'&&Object.hasOwn(map,x);
export function tableInfo(t,previous=[]){
  clean(t,'name cols calc steps group alert');
  guard(name(t.name)&&!previous.some(x=>x.name===t.name),'表名无效或重复');
  guard(Array.isArray(t.cols)&&t.cols.length>0&&t.cols.length<=10,'每表 1 至 10 栏');
  const keys=new Set(),numbers=new Set();
  const cols=t.cols.map(raw=>{
    guard(typeof raw==='string'&&raw.length<140,'栏目过长');
    const [key,kind='文字',param,...more]=raw.split(/[:：]/);
    guard(name(key)&&!keys.has(key)&&kinds.includes(kind)&&!more.length,'请检查栏目名与类型 '+key);
    keys.add(key);if(numeric(kind))numbers.add(key);
    const list=param?.split('|')||[];
    if(kind==='关联')guard(previous.some(x=>x.name===param),'关联应指向前面的表');
    else if(kind==='下拉')guard(list.length>=2&&list.length<=12&&list.every(name),'下拉用竖线隔开 2 到 12 项');
    else guard(param===undefined,'此栏目不接受参数');
    return {key,kind,list};
  });
  const {calc=[],steps=[],alert,group}=t;
  guard(Array.isArray(calc)&&calc.length<=8,'每表最多 8 个公式');
  for(const c of calc){
    guard(Array.isArray(c)&&name(c[0])&&!keys.has(c[0])&&good(c[1],math)&&c.length===math[c[1]].length+2&&
      c.slice(2).every(k=>numbers.has(k)||finite(k)),'公式需要正确的运算、数字栏或常数');
    numbers.add(c[0]);keys.add(c[0]);
  }
  guard(Array.isArray(steps)&&steps.length<=8&&steps.every(name)&&new Set(steps).size===steps.length,'流程状态请用不重复的名称');
  guard(!group||keys.has(group),'找不到分组栏目');
  const alarms=alert==null?[]:Array.isArray(alert?.[0])?alert:[alert];
  guard(alarms.length<=5,'每表最多五条预警');
  for(const a of alarms)guard(Array.isArray(a)&&a.length===4&&numbers.has(a[0])&&good(a[1],predicates)&&finite(a[2])&&typeof a[3]==='string'&&a[3].length<=40,'预警需要数字栏、比较方式、阈值和提示语');
  return {cols,numbers:[...numbers],steps,calc,alarms};
}
export function tablesOf(list=[starter]){
  guard(Array.isArray(list)&&list.length>=1&&list.length<=5,'工作台需要 1 至 5 张表');
  list.forEach((t,i)=>tableInfo(t,list.slice(0,i)));
  guard(JSON.stringify(list).length<=7200,'工作台配置超过 7200 字');
  return structuredClone(list);
}
function convert(kind,x){
  guard(typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=(kind==='备注'?240:64),'各栏必填，备注最多 240 字，其余 64 字');
  if(numeric(kind)){
    const n=Number(x);
    guard(/^-?\d{1,8}(\.\d{1,2})?$/.test(x),'数字最多八位整数和两位小数');
    if(['整数','数量','评分','开关'].includes(kind))guard(Number.isInteger(n),'请填整数');
    if(kind==='数量'||kind==='金额')guard(n>=0,'请填非负数');
    if(kind==='评分')guard(n>=1&&n<=5,'评分为 1 至 5');
    if(kind==='比例')guard(n>=0&&n<=100,'比例为 0 至 100');
    if(kind==='开关')guard(n===1||n===0,'开关值错误');
    return n;
  }
  const format={日期:/^\d{4}-\d\d-\d\d$/,时刻:/^([01]\d|2[0-3]):[0-5]\d$/,月份:/^\d{4}-(0[1-9]|1[0-2])$/,周次:/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/,颜色:/^#[0-9a-f]{6}$/i};
  if(format[kind])guard(format[kind].test(x),'请检查'+kind);
  if(kind==='日期')guard(Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x),'日期无效');
  return x;
}
export function calculate(t,all,rows,values){
  const {cols,calc,alarms}=tableInfo(t,all.slice(0,all.indexOf(t)));
  guard(Array.isArray(values)&&values.length===cols.length,'栏目已变，请刷新');
  const v=Object.create(null),links=[];
  cols.forEach(({key,kind,list},i)=>{
    const x=convert(kind,values[i]);
    if(kind==='下拉')guard(list.includes(x),'无效选项');
    if(kind==='关联'){
      const source=rows.find(r=>r.page==='flow'&&r.table===list[0]&&r.id===x);
      guard(source,'请先在关联表添加记录');
      links.push(source.id);v[key]=source.label;
    }else v[key]=x;
  });
  for(const [key,op,...args] of calc){
    const n=math[op](...args.map(x=>typeof x==='number'?x:v[x]));
    guard(finite(n),'公式结果无效或过大');v[key]=round(n);
  }
  const text=Object.entries(v).map(([k,x])=>k+' '+x).join(' · ');
  const alert=alarms.filter(([k,op,n])=>predicates[op](v[k],n)).map(a=>a[3]).join(' · ');
  return {table:t.name,values:values.slice(),data:{...v},label:String(v[cols[0].key]).slice(0,48),text,alert,links,step:0};
}
export function flowWrite(rows,app,a,ctx,uid){
  const all=app.spec.tables,t=all.find(f=>f.name===a.table);
  guard(t,'工作表不存在');
  const r=rows.find(x=>x.page==='flow'&&x.table===a.table&&x.id===a.target&&ctx.valid(x));
  if(a.target){
    guard(r,'记录不存在');
    if(a.move){
      guard([1,-1].includes(a.move)&&t.steps?.[r.step+a.move],'不能越过流程');
      r.step+=a.move;return;
    }
    guard(!rows.some(x=>x.links?.includes(r.id)),'其他表正引用该记录');
  }
  const data=calculate(t,all,rows.filter(ctx.valid),a.values);
  guard(ctx.valid(data),'内容不可见');
  if(r)Object.assign(r,data,{step:r.step});
  else{
    guard(rows.length<1000,'请先整理旧记录');
    rows.unshift({...data,id:uid(),page:'flow',value:0,at:ctx.now});
  }
}
export function stat(rows,key,op){
  const a=rows.map(r=>r.data[key]).filter(finite);
  return a.length&&good(op,summaries)?round(summaries[op](a)):0;
}
