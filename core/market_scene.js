// Shared by the workshop and the card builder. Only data is accepted.
export function sceneOf(raw){
  const need=(v,m='互动方案不完整')=>{if(!v)throw Error(m);};
  const word=(s,n=12)=>typeof s==='string'&&s.length>0&&s.length<=n&&s.trim()===s&&!/[<>\x00-\x1f]/.test(s);
  need(raw&&typeof raw==='object'&&Object.keys(raw).every(k=>['layout','noun','open','post','join','steps','entries','mode','fee','delivery'].includes(k)),'互动方案有未知字段');
  const {layout,noun,open,post,join,steps,entries}=raw;
  need(['橱窗','海报','清单'].includes(layout),'布局选橱窗、海报或清单');
  need([noun,open,post,join].every(x=>word(x,8)),'请给空间和操作取短名字');
  need(Array.isArray(steps)&&steps.length>=1&&steps.length<=6&&steps.every(a=>Array.isArray(a)&&a.length===2&&['发起方','参与者'].includes(a[0])&&word(a[1])),'请指定 1 到 6 个步骤及各步操作者');
  need(Array.isArray(entries)&&entries.length>0&&entries.length<=12,'需提供 1 到 12 个项目');
  const names=new Set();
  const list=entries.map(g=>{
    need(Array.isArray(g)&&g.length>=2&&g.length<=4,'项目请用名称、价格、容量和选项');
    const [name,cost,limit=10,options=['标准']]=g;
    need(word(name,18)&&!names.has(name)&&Number.isInteger(cost)&&cost>=0&&cost<=999&&Number.isInteger(limit)&&limit>=1&&limit<=99&&Array.isArray(options)&&options.length>=1&&options.length<=6&&new Set(options).size===options.length&&options.every(x=>word(x,10)),'项目名须唯一，价格 0–999，容量 1–99，选项 1–6 个');
    names.add(name);return [name,cost,limit,options.slice()];
  });
  const mode=raw.mode??(layout==='橱窗'?'商品':'服务');
  const fee=raw.fee??0,delivery=raw.delivery??0;
  need(['商品','二手','服务','预约','悬赏','拼单','订阅'].includes(mode),'请选择支持的结算方式');
  need(Number.isInteger(fee)&&fee>=0&&fee<=15&&Number.isInteger(delivery)&&delivery>=0&&delivery<=20,'平台费 0–15%，配送 0–20 元');
  need(!delivery||['商品','二手'].includes(mode)&&list.every(([,p])=>p>=delivery*2),'每件配送费最多为标价的一半');
  need(mode!=='拼单'||list.every(([,price,cap])=>cap>=2&&cap<=8&&price>=cap&&price%cap===0),'拼单须 2–8 人，整单金额须能平分');
  need(mode!=='预约'||steps.at(-1)[0]==='参与者','最后一步须由参与者确认并支付尾款');
  need(!['订阅','悬赏','预约','二手','商品'].includes(mode)||list.every(([,price])=>price>=1),'付费项目价格至少为 1 元');
  return {layout,noun,open,post,join,steps:steps.map(a=>a.slice()),entries:list,mode,fee,delivery};
}
