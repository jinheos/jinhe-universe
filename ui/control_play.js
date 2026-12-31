import {modules,plan,craft,calculate} from '../core/control_play.js';
export function page({main,el,line,field,btn,local,update,api,close,s}){
 const enabled=local.modules||[],stock=local.stock||[],items=local.records||[];
 const confirm=(text,action)=>{
  const box=el('article');box.append(el('p',text),line(btn('确认操作',action),btn('取消',()=>box.remove())));
  main.prepend(box);main.scrollTop=0;
 };
 const modIcons={bag:'🎒',craft:'⚗️',travel:'🚗',shop:'🛒',todo:'✅',draw:'🎴'};
 const banner=el('div','','jh82-app-banner');
 const bm=el('div','','jh82-app-banner-meta');
 bm.append(el('strong','本档小玩法与 RPG 背包'),el('small','纯文字卡也能一键开背包、配方合成、购物清单与抽取；停用仍保留原库存。'));
 banner.append(el('span','🎒','jh82-app-ico'),bm);
 main.append(banner,el('h3','只在这局玩'));
 const modGrid=el('div','','jh82-mod-grid');
 for(const [id,[title]] of Object.entries(modules)){
   const on=enabled.includes(id);
   const card=el('div','','jh82-mod-card'+(on?' is-on':''));
   card.append(
    line(el('span',(modIcons[id]||'✨')+' '+title),el('span',on?'已开启':'未开启','jh82-badge'+(on?' is-gold':''))),
    btn((on?'停用':'启用')+title,()=>{
     const next=plan(enabled,id,!on);
     const diff=[...new Set([...enabled,...next])].filter(k=>enabled.includes(k)!==next.includes(k)).map(k=>modules[k][0]);
     confirm((on?'停用 ':'启用 ')+diff.join('、')+' · 仅本档，保留已有数据，不会更改原卡背包。',()=>update({modules:next}));
    },on?'':'active'),
   );
   modGrid.append(card);
 }
 main.append(modGrid);
 if(!s.cardId)main.append(btn('查看原卡字段与增强副本',()=>{close();api.extensions.v1.open();}));
 if(enabled.includes('bag')){
   main.append(el('h3','本档背包'));
   const name=field('物品名'),qty=field('数量');qty.type='number';qty.min=0;
   main.append(line(name,qty,btn('设置库存',()=>{
    const id=name.value.trim(),n=qty.valueAsNumber;
    if(!id||id.length>40||!Number.isSafeInteger(n)||n<0||n>1e8)throw Error('请填写物品和 0 到 1 亿之间的整数数量');
    const old=stock.find(x=>x.id===id);
    confirm(id+' · '+(old?.n??'未登记')+' → '+n,()=>update({stock:[...stock.filter(x=>x!==old),{id,n}]}));
   },'active')));
   if(stock.length){
    const bagGrid=el('div','','jh82-bag-grid');
    for(const x of stock){
     const b=btn(x.id+' × '+x.n,()=>{name.value=x.id;qty.value=x.n;name.focus();},'jh82-bag-slot');
     bagGrid.append(b);
    }
    main.append(bagGrid);
   }
 }
 if(enabled.includes('craft')){
   const output=field('成品名'),recipe=el('textarea'),times=field('制作份数',1);times.type='number';recipe.placeholder='每行写材料名和数量，如 草药 3';
   main.append(el('h3','配方试算'),output,recipe,line(times,btn('计算缺口',()=>{
    const spec={output:output.value.trim(),parts:recipe.value.trim().split('\n').map(row=>{const [id,n,...rest]=row.trim().split(/\s+/);return {id,n:rest.length?NaN:Number(n)};})};
    const count=times.valueAsNumber,r=calculate(stock,spec,count);
    if(!r.ok)throw Error(r.text);
    confirm('可制 '+r.max+' 份，本次制作 '+count+' 份 '+spec.output+'。只消耗本档材料。',()=>update({stock:craft(stock,spec,count)}));
   })));
 }
 for(const id of enabled.filter(x=>!['bag','craft'].includes(x))){
  const title=modules[id][0],name=field(title+'内容');
  main.append(el('h3',title),line(name,btn('添加到'+title,()=>{
    const text=name.value.trim().slice(0,100);if(!text)return;
    return update({records:[...items,{id,text,done:false}]});
  })));
  const part=items.filter(x=>x.id===id);
  for(const item of part)main.append(line(el('span',item.text),btn(item.done?'已完成':'标记完成',()=>update({records:items.map(x=>x===item?{...x,done:!x.done}:x)})),btn('移除',()=>confirm('移除 '+item.text,()=>update({records:items.filter(x=>x!==item)})))));
  if(id==='draw'&&part.length)main.append(btn('等概率抽取 · 每项 1/'+part.length,()=>update({draws:[part[Math.floor(Math.random()*part.length)].text,...local.draws||[]].slice(0,50)})),el('p',(local.draws||[]).join(' · ')));
 }
 if(items.length||stock.length)main.append(btn('导出我的本档清单',()=>{
   const a=el('a');a.download='本档清单.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({stock,items})],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 }));
}
