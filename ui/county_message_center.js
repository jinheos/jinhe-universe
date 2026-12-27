export function renderMessageCenter(el,rows,selected,select,open,readAll){
  const unread=rows.filter(n=>!n.read&&!n.muted).length;
  const choices=['全部','未读','聊天','互动','交易','应用'];
  const root=el('div',{className:'jh-phone-body jh-center',dataset:{phoneSurface:'notification_shade'}});
  const list=el('div',{className:'jh-center-list'});
  const find=el('input',{className:'jh-center-search',type:'search',placeholder:'搜索联系人、应用或消息','aria-label':'搜索通知'});
  const tabs=el('div',{className:'jh-center-tabs'});
  function draw(){
    list.textContent='';
    const term=(find.value||'').trim().toLowerCase();
    const shown=rows.filter(n=>(selected==='全部'||(selected==='未读'?!n.read&&!n.muted:n.group===selected))&&
      [n.title,n.preview,n.channel].join(' ').toLowerCase().includes(term));
    for(const n of shown){
      list.appendChild(el('button',{type:'button',className:'jh-center-item'+(n.read?' is-read':''),dataset:{channel:n.channel},
        onClick:()=>open(n)},[
        el('span',{className:'jh-center-icon',text:n.channel.slice(0,1),dataset:{group:n.group}}),
        el('span',{className:'jh-center-content'},[
          el('span',{className:'jh-center-meta',text:n.channel+'  ·  '+(n.when||'本局')+(n.muted?'  ·  免打扰':'')}),
          el('strong',{text:n.title||n.channel}),
          el('span',{className:'jh-center-preview',text:n.preview||'查看详情'}),
        ]),
        el('span',{className:'jh-center-dot',text:n.read||n.muted?'›':'●','aria-label':n.read?'已读':'未读'})
      ]));
    }
    if(!shown.length)list.appendChild(el('div',{className:'jh-phone-empty',text:term?'没有符合条件的消息':selected==='未读'?'没有未读消息':'暂时没有消息'}));
  }
  function drawTabs(){
    tabs.textContent='';
    for(const label of choices)tabs.appendChild(el('button',{type:'button',text:label,
      className:selected===label?'is-active':'',onClick:()=>{selected=label;select(label);drawTabs();draw();}}));
  }
  find.addEventListener('input',draw);
  root.append(el('div',{className:'jh-center-bar'},[
    el('strong',{text:unread?'未读 '+unread:'已读完'}),
    el('button',{type:'button',text:'全部标为已读',onClick:readAll})
  ]),find,tabs,list);
  drawTabs();draw();return root;
}
