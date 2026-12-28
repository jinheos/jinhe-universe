// Embedded in the card kernel. Archive only the selected profiles, never a wallet or a whole save.
export function editCountyPeople(raw, action, rows, presetNames, validate) {
  const state = JSON.parse(JSON.stringify(raw));
  const {collection:c,player:p,active_girls:active}=state;
  if(!c?.roster || !p || !active || !['delete','restore'].includes(action)) throw Error('当前回答尚未就绪');
  const removed=new Set(c.removed_presets || []);
  const archive={};
  const homes=[['',p.assets],...Object.entries(p.properties||{})];
  for(const {id,backup} of rows){
    if(!/^girl_[a-z0-9_]+$/.test(id)) throw Error('人物编号无效');
    const dlc=p.phone_book?.dlcActors;
    if(action==='delete'){
      if(!c.roster[id]&&!active[id]&&!presetNames[id]&&!dlc?.[id])throw Error('人物已变化，请刷新');
      if(p.phone_gifts?.some(g=>g.personId===id&&g.status==='pending'))throw Error('请先处理待收款项');
      const places=homes.filter(([,h])=>h?.occupants?.includes(id));
      archive[id]={roster:c.roster[id],active:active[id],locks:c.profile_locks?.[id],
        current:state.active_girl?.id===id?state.active_girl:undefined,
        homes:places.map(([key])=>key),dlc:dlc?.[id]};
      if(c.roster[id])c.total_encountered=Math.max(0,(c.total_encountered||0)-1);
      delete c.roster[id];
      delete active[id];
      if(state.active_girl?.id===id)delete state.active_girl;
      if(c.profile_locks)delete c.profile_locks[id];
      if(dlc)delete dlc[id];
      for(const [,h] of places)h.occupants=h.occupants.filter(x=>x!==id);
      removed.add(id);
    }else{
      if(!backup&&!removed.has(id))throw Error('这位人物没有可恢复的记录');
      removed.delete(id);
      if(!backup)continue;
      if(c.roster[id]||active[id]||dlc?.[id])throw Error('已存在同编号人物，未覆盖，请核对');
      if(backup.roster){
        c.roster[id]=backup.roster;
        c.total_encountered=(c.total_encountered||0)+1;
      }
      if(backup.active)active[id]=backup.active;
      if(backup.current&&!state.active_girl)state.active_girl=backup.current;
      if(backup.locks)(c.profile_locks??={})[id]=backup.locks;
      if(backup.dlc)((p.phone_book??={}).dlcActors??={})[id]=backup.dlc;
      for(const key of backup.homes||[]){
        const h=homes.find(([k])=>k===key)?.[1];
        if(!h||!Array.isArray(h.occupants)||h.occupants.includes(id))continue;
        if(h.occupants.length>=3)throw Error('原住所已满，请先腾出住处再恢复');
        h.occupants.push(id);
      }
    }
  }
  if(removed.size)c.removed_presets=[...removed];else delete c.removed_presets;
  return {data:validate(state),archive};
}
