// No remote calls. Use a fresh list after each confirmed operation.
export function peopleManager(api,refresh,toast,expanded=false){
  const make=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const root=make('details');
  root.className='jh-people-manager';
  root.open=expanded;
  const heading=make('summary','本档人物管理');
  const body=make('div');
  root.appendChild(heading);root.appendChild(body);
  let loading=false, tab='visible', request=0;
  const button=(label,fn)=>{
    const b=make('button',label);
    b.type='button';b.className='jh-btn jh-btn-xs';b.onclick=fn;
    return b;
  };
  async function load(){
    const current=++request;
    body.textContent='读取本档名单…';
    const res=await api.people.list().catch(()=>null);
    if(request!==current)return;
    if(!res?.ok){body.textContent=res?.error?.message||'名单读取失败，请重新展开';return;}
    const {stamp,people,linked,county}=res.data;
    function draw(){
      const group=make('div'), choices=make('div'), actions=make('div'), note=make('p');
      const picked=new Set();
      const rows=people.filter(x=>x.status===tab);
      group.className=actions.className='jh-roster-actions';
      choices.className='jh-people-choices';
      for(const [key,label] of Object.entries({visible:'出场',hidden:'已隐藏',deleted:'回收站'})){
        const b=button(label+' '+people.filter(x=>x.status===key).length,()=>{tab=key;draw();});
        b.setAttribute('aria-pressed',String(key===tab));group.append(b);
      }
      const help=make('p',county&&linked?'隐藏保留档案。删除会把本局剧情档案移入回收站。手动和识别人物只从本档移除。':'仅管理本档显示，保留原卡和共用立绘。剧情档案删除需启用新版 6.2 夜归版。');
      const search=make('input');search.type='search';search.placeholder='按姓名查找';search.className='jh-input';
      const buttons=rows.map(row=>{
        const b=button(row.name+' · '+row.kind,()=>{
          if(picked.has(row))picked.delete(row);else picked.add(row);
          update();
        });
        b.dataset.personId=row.id;
        choices.append(b);return b;
      });
      if(!rows.length)choices.textContent='这里暂时没有人物';
      search.oninput=()=>buttons.forEach((b,i)=>{b.hidden=!rows[i].name.includes(search.value.trim());});
      const select=button('选中筛选结果',()=>{buttons.forEach((b,i)=>{if(!b.hidden)picked.add(rows[i]);});update();});
      const clear=button('清空',()=>{picked.clear();update();});
      const submit=(action,label)=>button(label,()=>{
        const selected=[...picked];
        const box=make('div');
        const title=make('strong','确认'+label+' '+selected.length+' 人？');
        const names=make('p',selected.map(r=>r.name).join('、'));
        const hint=make('p',action==='delete'?'只影响当前存档。历史正文、账本和共用立绘保留。未结交易会阻止整批删除。':'仅影响当前存档。');
        const cancel=button('取消',()=>body.replaceChildren(group,help,search,choices,actions,note));
        const confirm=button('确认'+label,async()=>{
          if(loading)return;
          loading=true;confirm.disabled=cancel.disabled=true;
          const result=await api.people.change({stamp,action,ids:selected.map(x=>x.id)}).catch(()=>null);
          loading=false;
          if(!root.isConnected)return;
          if(!result?.ok){
            hint.textContent=result?.error?.message||'未能确认保存，请刷新名单';
            confirm.replaceWith(button('刷新名单',load));cancel.disabled=false;return;
          }
          toast?.('已'+label+' '+selected.length+' 人','info');
          await load();
          refresh?.();
        });
        box.append(title,names,hint,cancel,confirm);body.replaceChildren(box);
      });
      const ops=[];
      if(tab==='visible')ops.push(submit('hide','隐藏'));
      if(tab!=='deleted')ops.push(submit('delete','删除'));
      if(tab!=='visible')ops.push(submit('restore','恢复'));
      actions.append(select,clear,...ops);
      function update(){
        buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(picked.has(rows[i]))));
        note.textContent='已选 '+picked.size+' 人';
        for(const b of ops)b.disabled=!picked.size;
      }
      update();body.replaceChildren(group,help,search,choices,actions,note);
    }
    draw();
  }
  root.ontoggle=()=>{if(root.open&&!loading)load();};
  return root;
}
