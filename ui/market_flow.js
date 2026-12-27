import {tableInfo,calculate,stat,summaries} from '../core/market_flow.js';

export function renderFlow({tools,all,rows,ui,write,remove,jump,view,draw,send}){
  const {box,row,stack,title,txt,small,field,button,select,el}=ui;
  const t=all.find(t=>t.name===view.table)||all[0];
  const sheets=all.slice(0,all.indexOf(t));
  const {cols,steps,numbers,calc}=tableInfo(t,sheets);
  const list=rows.filter(r=>r.table===t.name);
  const edit=list.find(r=>r.id===view.edit);
  tools.append(row(...all.map(x=>button(x.name,()=>{view.table=x.name;delete view.edit;delete view.analysis;draw();},x===t?'primary':''))));
  const input=cols.map(({kind,list:choices,key},i)=>{
    const val=edit?.values[i];
    let c;
    if(kind==='关联'){
      const data=rows.filter(r=>r.table===choices[0]);
      c=select(data.length?data.map(r=>[r.id,r.label+' · '+r.id.slice(-4)]):[['','请先填写「'+choices[0]+'」表']],val);
    }else if(kind==='下拉')c=select(choices.map(v=>[v,v]),val);
    else if(kind==='开关')c=select([['0','关'],['1','开']],val);
    else if(kind==='备注')c=el('textarea',{placeholder:key,value:val||'',maxlength:240});
    else {
      c=field(key,val??'',({文字:'text',日期:'date',时刻:'time',月份:'month',周次:'week',颜色:'color'})[kind]||'number');
      if(c.type==='number')c.step='any';
    }
    c.setAttribute('aria-label',key);return c;
  });
  const values=()=>input.map(n=>n.value.trim());
  const outcome=box('wm-list');
  const preview=()=>{
    try{
      const r=calculate(t,all,rows,values());
      outcome.replaceChildren(...calc.map(([k])=>row(title(k),txt(String(r.data[k])))),...(r.alert?[box('danger',txt(r.alert))]:[]));
    }catch(e){outcome.replaceChildren(small(e.message));}
  };
  input.forEach(c=>c.oninput=preview);
  if(edit)preview();
  const save=async()=>{
    const data={table:t.name,target:edit?.id,values:values()};
    calculate(t,all,rows,data.values);delete view.edit;await write(data);
  };
  const kpi=(label,value)=>box('wx-kpi',small(label),title(String(value)));
  const fieldName=numbers.at(-1);
  const open=list.filter(r=>!steps.length||r.step<steps.length-1).length;
  const composer=el('details',{className:'wx-action'},[el('summary',{text:edit?'修改记录':'＋ 新建'+t.name})]);
  composer.open=!!edit;
  composer.append(stack(row(title(edit?'修改记录':t.name),small(list.length+' 条记录')),
    ...input.map((c,i)=>box('wm-list',small(cols[i].key+' · '+cols[i].kind),c)),outcome,
    row(button(edit?'保存修改':'保存记录',save,'primary'),edit&&button('取消编辑',()=>{delete view.edit;draw();}))));
  const search=field('搜索记录'),step=select([['','所有状态'],...steps.map((k,i)=>[String(i),k])]);
  const metric=select(numbers.map(k=>[k,k]),numbers.at(-1));
  const op=select(Object.keys(summaries).map(k=>[k,k]));
  const group=select([['','不分组'],...cols.map(({key})=>[key,key]),...calc.map(([key])=>[key,key])],t.group);
  const mode=select(['名单','办理看板','柱形图','占比条','折线图','明细表','预警清单','排名','时间轴','指标卡'].map(k=>[k,k]));
  const selectors={search,step,metric,op,group,mode};
  for(const [k,n] of Object.entries(selectors)){
    if(view.analysis?.[k]!=null)n.value=view.analysis[k];
    n.setAttribute('aria-label',({search:'搜索',step:'状态',metric:'统计列',op:'算法',group:'分组',mode:'视图'})[k]);
  }
  const results=box('wm-list');
  let limit=18;
  const refresh=()=>{
    view.analysis=Object.fromEntries(Object.entries(selectors).map(([k,n])=>[k,n.value]));
    const kind=mode.value,key=metric.value;
    let data=list.filter(r=>r.text.includes(search.value.trim())&&(!step.value||+step.value===r.step)&&(kind!=='预警清单'||r.alert));
    const score=rs=>key?stat(rs,key,op.value):rs.length;
    const metricLabel=key?key+' · '+op.value:'记录数';
    const actions=r=>row(steps.length>0&&title(steps[r.step]),r.step>0&&button('回到上一步',()=>write({target:r.id,table:t.name,move:-1})),
      steps[r.step+1]&&button('转到'+steps[r.step+1],()=>write({target:r.id,table:t.name,move:1}),'primary'),
      button('修改',()=>{view.edit=r.id;draw();}),send&&button('转发',()=>send(r.text)),button('移除',()=>confirm('移除这条记录？')&&remove(r.id)));
    const card=r=>box('wm-card wx-ticket',
      row(box('wm-grow',title(r.label)),fieldName&&title(fieldName+' '+r.data[fieldName])),
      small(r.text),r.alert&&box('danger',txt(r.alert)),actions(r));
    results.replaceChildren(box('wm-feature',small(metricLabel+' · 共 '+data.length+' 条'),title(String(score(data)))));
    if(!data.length){
      results.replaceChildren(box('wx-empty',title(list.length?'这里暂时没有记录':'还没有'+t.name+'记录'),
        small(list.length?'试试其他进度。':'点上方新建，第一笔记录会出现在这里。')));
      return;
    }
    if(kind==='办理看板'){
      for(const [i,k] of (steps.length?steps:['未分阶段']).entries()){
        const group=data.filter(x=>x.step===i);
        results.append(title(k+' · '+group.length),...group.slice(0,limit).map(card));
      }
    }else if(['柱形图','占比条','折线图','指标卡'].includes(kind)){
      const groups=new Map();
      for(const r of data){
        const g=group.value?String(r.data[group.value]):r.label;
        if(!groups.has(g))groups.set(g,[]);
        groups.get(g).push(r);
      }
      const bins=[...groups].map(([label,items])=>[label,score(items)]);
      const total=bins.reduce((n,[,x])=>n+Math.abs(x),0)||1;
      const max=Math.max(1,...bins.map(([,x])=>Math.abs(x)));
      if(kind==='折线图'){
        const canvas=el('canvas',{});canvas.width=540;canvas.height=200;canvas.style.width='100%';
        const c=canvas.getContext('2d');
        c.strokeStyle='#437f78';c.lineWidth=3;c.fillStyle=c.strokeStyle;c.beginPath();
        const points=bins.slice(0,limit).map(([,v],i)=>[8+i*524/Math.max(1,Math.min(bins.length,limit)-1),100-v/max*90]);
        points.forEach(([x,y])=>c.lineTo(x,y));c.stroke();points.forEach(([x,y])=>c.fillRect(x-4,y-4,8,8));
        results.append(canvas);
      }
      for(const [label,value] of bins.slice(0,limit)){
        if(kind==='指标卡'){results.append(box('wm-feature',small(label),title(String(value))));continue;}
        const bar=el('progress',{});bar.max=kind==='占比条'?total:max;bar.value=Math.abs(value);bar.style.width='100%';
        results.append(stack(row(txt(label),title(String(value)),kind==='占比条'&&small('绝对占比 '+(100*Math.abs(value)/total).toFixed(1)+'%')),kind!=='折线图'&&bar));
      }
    }else if(kind==='明细表'){
      const wrap=box('wm-grid');wrap.style.overflowX='auto';
      const table=el('table',{}),keys=Object.keys(data[0].data);
      const line=(tag,xs)=>el('tr',{},xs.map(x=>el(tag,{text:String(x)})));
      table.append(line('th',keys),...data.slice(0,limit).map(r=>line('td',keys.map(k=>r.data[k]))));wrap.append(table);results.append(wrap);
    }else {
      if(kind==='排名')data.sort((a,b)=>b.data[key]-a.data[key]);
      for(const [i,r] of data.slice(0,limit).entries()){
        if(kind==='排名')results.append(title('第 '+(i+1)+' 名 · '+(r.data[key]??r.label)));
        if(kind==='时间轴')results.append(small('第 '+(Math.floor(r.at/1440)+1)+' 天 · '+Math.floor(r.at%1440/60)+' 时'));
        results.append(card(r));
      }
    }
    if(data.length>limit)results.append(button('查看更多',()=>{limit+=18;refresh();}));
  };
  for(const n of Object.values(selectors))n.oninput=refresh;
  const more=el('details',{className:'wx-more'},[el('summary',{text:'切换视图与统计'})]);
  more.open=!!view.stats;
  more.ontoggle=()=>{if(more.isConnected)view.stats=more.open;};
  more.append(stack(search,row(mode,steps.length&&step),numbers.length&&row(metric,op),group));
  const counters=box('wx-counts',kpi('全部',list.length),kpi('待处理',open),kpi('预警',list.filter(x=>x.alert).length));
  const lanes=box('wx-lanes');
  steps.forEach((label,i)=>{
    const n=list.filter(r=>r.step===i).length;
    const b=button(label+' '+n,()=>{step.value=step.value===String(i)?'':String(i);refresh();
      [...lanes.children].forEach((x,j)=>x.classList.toggle('wx-selected',step.value===String(j)));},step.value===String(i)?'wx-selected':'');
    lanes.append(b);
  });
  tools.append(counters,composer,lanes,more,results);
  refresh();
}
