import {createExtractionControls} from './generation_settings.js';
import {responseOptions} from '../core/prompt_budget_center.js';
import {
 PERSON_ROLES,
 DOSSIER_FIELDS,
 SCENE_ADDON_FIELDS,
 relate,
 relateBoth,
 activePeople,
 updatePersonProfile,
 normalizePersonDossier,
 buildPersonWorldbookExport,
 syncPeopleToBranchWorldbook,
 parseAiPersonDraft,
} from '../core/control_people.js';
import {target} from '../adapters/edit_target.js';
import {variables} from '../core/edit_plan.js';
import {visibleExcerpt} from '../core/universal_links.js';
import {newInstallId} from '../core/chat_scope.js';

export function page({api,el,line,field,btn,main,local,update,mode,choose,updateMode,s,ctx,proposal,valid,say}){
 let extracting=false;
 const paragraph=(label,value='')=>{
  const t=el('textarea');t.rows=2;t.placeholder=label;t.setAttribute('aria-label',label);t.value=value||'';return t;
 };
 const people=local.people||[],edges=local.edges||[],ledger=local.growth||[];
 const names=activePeople(people),name=field('人物名'),note=paragraph('简介或选段');
 const rolePick=el('select');
 rolePick.setAttribute('aria-label','人物分组');
 for(const r of PERSON_ROLES)rolePick.add(new Option(r,r));
 const originInput=paragraph('出身背景（可选）'),pastInput=paragraph('既往经历（可选）');
 let pendingAiTag=false;

 function confirm(text,patch,enabled=false){
   if(mode==='自然游玩'&&!enabled){
     const box=el('article');
     box.append(el('p','这次操作需要自由编辑。先切换模式，再确认修改。'),
       btn('启用本档编辑',async()=>{await updateMode();box.remove();confirm(text,patch,true);}),btn('取消',()=>box.remove()));
     main.prepend(box);main.scrollTop=0;return;
   }
   const box=el('article');box.append(el('p',text+' · 只改本档人物库，不发送消息、不改变剧情。'),
    line(btn('确认保存',()=>update(patch)),btn('取消',()=>box.remove())));
   main.querySelector('article')?.remove();main.prepend(box);main.scrollTop=0;
 }
 function record(before,after){
   const item={before,after,floor:ctx.chat.length,answer:s.answerKey,id:newInstallId()};
   return {growth:[item,...ledger].slice(0,200)};
 }
 function add(n,bio,extra={}){
   const person={
    id:newInstallId(),
    name:n.trim().slice(0,40),
    role:PERSON_ROLES.includes(extra.role)?extra.role:'认识的人',
    note:bio,
    origin:(extra.origin||''),
    past:(extra.past||''),
    baseLocked:true,
    blocked:false,
    aiSuggested:Boolean(extra.aiSuggested),
   };
   if(!person.name)throw Error('请输入名字');
   confirm((person.aiSuggested?'新建（含 AI 补充项） ':'新建 ')+person.name,{people:[...people,person]});
 }
 const banner=el('div','','jh82-app-banner');
 const bannerMeta=el('div','','jh82-app-banner-meta');
 bannerMeta.append(el('strong','星探 · 本档人物档案与羁绊（全角色卡通用）'),el('small','支持从正文批量提取完整主档与独立场景附加档、按方向扩展设定，并写入本分支独立世界书。'));
 banner.append(el('span','🔎','jh82-app-ico'),bannerMeta);
 const detailAdd=el('details');
 detailAdd.append(el('summary','选填 · 填写分组、出身与既往经历'),line(rolePick),line(originInput,pastInput));
 main.append(
  banner,
  el('h3','本档人物库'),
  line(name,note,btn('新建人物',()=>add(name.value,note.value,{role:rolePick.value,origin:originInput.value,past:pastInput.value,aiSuggested:pendingAiTag}))),
  detailAdd,
 );

 // ==================== 从正文批量提取完整角色档案（全角色卡通用，含独立场景附加档） ====================
 if(!s.generating&&Array.isArray(ctx.chat)&&ctx.chat.length>0){
  const batchBox=el('details');batchBox.open=true;
  const limits=createExtractionControls(api,ctx.chat);
  const expandChk=el('input');expandChk.type='checkbox';expandChk.checked=true;
  const expandLab=el('label');expandLab.append(expandChk,el('span','允许 AI 结合当前世界观合理补全扩展（不留白，自动补足未展开细节）'));
  const dirChecks=new Map();
  const dirWrap=el('div');
  const dirMeta=[
   ['life_detail','居住环境/开销/生活习惯'],
   ['past_bonds','出身/关键经历/关系网'],
   ['voice_contrast','性格反差/情景反应/对话示例'],
   ['scene_addon','同步生成独立场景附加档案'],
   ['writing_rules','底线与写作基准'],
  ];
  for(const [id,lbl] of dirMeta){
   const cb=el('input');cb.type='checkbox';cb.checked=true;
   dirChecks.set(id,cb);
   const lb=el('label');lb.append(cb,el('span',lbl));
   dirWrap.append(lb);
  }
  const customDirInp=paragraph('自定义扩展方向（选填，如：补充门派渊源、补充经济与私产）');
  const batchResult=el('div');

  const renderBatchDrafts=(drafts,modeLabel)=>{
   batchResult.replaceChildren();
   if(!drafts.length){
    batchResult.append(el('p','当前正文范围内未识别到明确出场人物，可尝试扩大扫描楼层。'));
    return;
   }
   const picked=new Set(drafts.map((_,i)=>i));
   const listBox=el('div');
   drafts.forEach((d,idx)=>{
    const card=el('details');card.open=idx===0;
    const cb=el('input');cb.type='checkbox';cb.checked=true;
    cb.onchange=()=>cb.checked?picked.add(idx):picked.delete(idx);
    const isUpdate=Boolean(d.matchedExistingName)||people.some(p=>!p.state&&(p.name===d.name||(p.aliases||[]).includes(d.name)));
    const hasAddon=Boolean(d.dossier?.sceneAddon&&Object.keys(d.dossier.sceneAddon).length);
    const sum=el('summary');
    sum.append(cb,el('span',` ${d.name}（${isUpdate?'增量补全已有档案':'新人物'}${hasAddon?' · 含独立场景附加档':''}）`));
    card.append(sum);
    const previewLines=[
     d.dossier?.tone?`基调：${d.dossier.tone}`:'',
     d.dossier?.identity?`职业/身份：${d.dossier.identity}`:'',
     d.dossier?.tags?.length?`标签：${d.dossier.tags.join(' / ')}`:'',
     d.origin?`出身：${d.origin}`:'',
     d.dossier?.residence?`居住：${d.dossier.residence}`:'',
     d.dossier?.appearance?`外貌：${d.dossier.appearance}`:'',
     d.dossier?.coreTraits?`角色核心：${d.dossier.coreTraits}`:'',
     d.dossier?.speechStyle?`语言与分寸：${d.dossier.speechStyle}`:'',
     d.dossier?.dialogueExamples?.length?`对话示例：${d.dossier.dialogueExamples.join(' ｜ ')}`:'',
     d.dossier?.bottomLines?`底线：${d.dossier.bottomLines}`:'',
     hasAddon?`[独立场景附加档] 特质：${d.dossier.sceneAddon.traits||''}｜底线：${d.dossier.sceneAddon.bottomLines||''}`:'',
    ].filter(Boolean);
    for(const ln of previewLines)card.append(el('small',ln));
    const full=el('details');full.append(el('summary','查看完整档案'),el('pre',JSON.stringify(d,null,2)));
    card.append(full);
    listBox.append(card);
   });
   const commitDrafts=async(syncBook)=>{
    const chosen=drafts.filter((_,i)=>picked.has(i));
    if(!chosen.length)throw Error('请至少勾选一位人物');
    const mod=await import('../core/person_extractor.js');
    const res=mod.mergeExtractedCharactersIntoRoster(people,chosen,{idFactory:()=>newInstallId()});
    await update({people:res.nextPeople});
    if(syncBook){
     const wbRes=await syncPeopleToBranchWorldbook({
      ctx,s,isCurrent:valid,selectedIds:res.touchedIds,people:res.nextPeople,edges,includeSceneAddon:true,
     });
     if(!wbRes.ok)throw Error(`已保存 ${res.addedCount} 新建/${res.updatedCount} 补全，但写入世界书提示：${wbRes.error}`);
     say?.(`已入库（新建 ${res.addedCount} / 补全 ${res.updatedCount}）并同步双条目分支世界书「${wbRes.bookName}」`);
     batchResult.replaceChildren(el('p',`已完成：新建 ${res.addedCount} 人、补全 ${res.updatedCount} 人，并同步 ${wbRes.count} 条世界书条目（主档 + 独立场景附加档）至「${wbRes.bookName}」。`));
    }else{
     say?.(`已入库：新建 ${res.addedCount} 人、增量补全 ${res.updatedCount} 人`);
     batchResult.replaceChildren(el('p',`已保存到本档人物库（新建 ${res.addedCount} / 补全 ${res.updatedCount}），可随时在下方导出或写入世界书。`));
    }
   };
   batchResult.append(
    el('p',`${modeLabel} · 共提取 ${drafts.length} 位人物（默认全选，核对后入库）：`),
    listBox,
    line(
     btn('保存选中档案并同步分支世界书',()=>commitDrafts(true),'active'),
     btn('仅保存到本档人物库',()=>commitDrafts(false)),
     btn('清空结果',()=>batchResult.replaceChildren()),
    ),
   );
  };

  batchBox.append(
   el('summary','✨ 从正文批量提取完整角色档案（全角色卡通用 · 含主档与独立场景附加档）'),
   limits.root,expandLab,
   dirWrap,
   line(customDirInp),
   line(
    btn('✨ AI 提取完整档案',async()=>{
     if(typeof ctx.generateRaw!=='function')throw Error('请先连接酒馆模型，或先使用右侧「本地快扫」');
     const mod=await import('../core/person_extractor.js');
     if(!valid())return;
     if(extracting)return;
     const opts=limits.read();
     const win=mod.collectPublicChatWindow(ctx.chat||[],opts);
     if(!win.corpus)throw Error('当前范围内没有可分析的公开正文');
     const dirs=[...dirChecks.entries()].filter(([,cb])=>cb.checked).map(([id])=>id);
     const {systemPrompt,prompt}=mod.buildFullDossierExtractionPrompt(win.corpus,people,{
      cardName:s.cardName||ctx.name2||'',
      allowExpand:expandChk.checked,
      expandDirections:dirs,
      customDirection:customDirInp.value,maxPeople:opts.maxPeople,
     });
     batchResult.replaceChildren(el('small',`正在分析 ${win.floorCount} 楼公开正文（约 ${prompt.length+systemPrompt.length} 字）并生成完整双条目角色档案…`));
     extracting=true;
     try{
     const raw=await ctx.generateRaw({systemPrompt,prompt,...responseOptions(opts.tokens),quietToLoud:false,trimNames:false});
     if(!valid())return;
     const drafts=mod.parseAiFullDossierBatch(raw,opts);
     renderBatchDrafts(drafts,expandChk.checked?'AI 提取 + 世界观扩展补全':'AI 严格正文提取');
     say?.(`已提取 ${drafts.length} 位完整角色档案，请审核勾选`);
     }catch(e){if(valid())batchResult.replaceChildren(el('small',e.message||'未取得档案，请重试'));}
     finally{extracting=false;}
    },'active'),
    btn('⚡ 本地快扫（0 消耗）',async()=>{
     const mod=await import('../core/person_extractor.js');
     if(extracting||!valid())return;
     const drafts=mod.extractLocalCandidateDossiers(ctx.chat||[],people,limits.read());
     renderBatchDrafts(drafts,'本地离线初筛');
     say?.(`本地快扫发现 ${drafts.length} 位候选人物`);
    }),
   ),
   batchResult,
  );
  main.append(batchBox);
 }

 if(!s.cardId&&!s.generating&&!ctx.chat.at(-1)?.is_user){
  const single=createExtractionControls(api,ctx.chat,{single:true});
  const excerpt=el('textarea');excerpt.readOnly=true;excerpt.value=visibleExcerpt(ctx.chat.at(-1));
  const aiPreview=el('div');
  const pick=el('details');
  pick.append(
   el('summary','从当前单楼选段快速新建单人（离线摘录或精简草案）'),
   excerpt,single.root,
   line(
    btn('用选中内容作简介',()=>{
     const seg=excerpt.value.slice(excerpt.selectionStart,excerpt.selectionEnd);
     note.value=seg||excerpt.value;
     pendingAiTag=false;
    }),
    btn('预览 AI 提炼人物草案',()=>{
     const opts=single.read();
     const seg=(excerpt.value.slice(excerpt.selectionStart,excerpt.selectionEnd)||excerpt.value).trim().slice(0,opts.single||Infinity);
     if(!seg)throw Error('当前没有可提炼的可见选段');
     const sys='从给定剧情选段提取一位人物的结构化档案，只返回一个 JSON 对象，允许键仅限 name、role（认识的人/联系人/好友/同伴）、note、origin、past。缺失信息一律写"未知"，禁止虚构、脚本或 Markdown。';
     aiPreview.replaceChildren(
      el('p','酒馆模型 · 仅发送选段共 '+(sys.length+seg.length)+' 字，结果填入表单供审核，不会自动保存。'),
      el('small',seg),
      line(
       btn('确认请 AI 提炼',async()=>{
        if(typeof ctx.generateRaw!=='function')throw Error('请先连接酒馆模型，或直接离线填写');
        let draft;
        try{
         const raw=await ctx.generateRaw({systemPrompt:sys,prompt:seg,...responseOptions(opts.tokens),quietToLoud:false,trimNames:false});
         if(!valid())return;
         draft=parseAiPersonDraft(raw);
        }catch{throw Error('未得到符合格式的人物草案，已保留当前输入。');}
        name.value=draft.name;
        rolePick.value=draft.role;
        note.value=draft.note;
        originInput.value=draft.origin;
        pastInput.value=draft.past;
        pendingAiTag=true;
        aiPreview.replaceChildren(el('small','已填入 AI 草案（标注为 AI 补充，核对后点「新建人物」保存）。'));
        say?.('已填入 AI 人物草案 · 请审核后保存');
       }),
       btn('取消',()=>aiPreview.replaceChildren()),
      ),
     );
    }),
   ),
   aiPreview,
  );
  main.append(pick);
 }
 const selected=new Set(),q=field('搜名字或旧称'),roster=el('div');
 function change(ids,state){
  const count=edges.filter(x=>ids.has(x.fromId)||ids.has(x.toId)).length;
  confirm('涉及 '+ids.size+' 人、'+count+' 条关系线。恢复后按原编号重连',{people:people.map(p=>ids.has(p.id)?{...p,state}:p)});
 }
 function render(){
  roster.replaceChildren();selected.clear();
  for(const p of people.filter(x=>[x.name,x.role||'',...(x.aliases||[])].join(' ').includes(q.value))){
   const box=el('details'),check=el('input');
   check.type='checkbox';check.onchange=()=>check.checked?selected.add(p.id):selected.delete(p.id);
   const dNorm=normalizePersonDossier(p.dossier||{});
   const hasAddon=Boolean(dNorm.sceneAddon&&Object.keys(dNorm.sceneAddon).length);
   const badges=[p.role||'认识的人',hasAddon?'含场景附加档':'',p.blocked?'已拉黑':'',p.aiSuggested?'含 AI 草案':'',p.state||''].filter(Boolean).join(' · ');
   const pickLab=el('label');pickLab.append(check,el('span','加入批量/导出选择'));
   const sum=el('summary');
   const ph=el('span','','jh82-person-head');
   ph.append(el('span',(p.name||'?').slice(0,1),'jh82-avatar'),el('span',p.name+' · '+p.id.slice(-5)),el('span',badges,'jh82-badge'+(p.blocked?' is-rose':' is-gold')));
   sum.append(ph);
   box.append(sum,line(pickLab));
   if(p.state)box.append(btn('恢复',()=>change(new Set([p.id]),'')));
   else{
    const n=field('姓名',p.name),bio=paragraph('人物简介',p.note);
    const rSel=el('select');rSel.setAttribute('aria-label','关系身份');
    for(const r of PERSON_ROLES)rSel.add(new Option(r,r));
    rSel.value=PERSON_ROLES.includes(p.role)?p.role:'认识的人';
    const orig=paragraph('出身背景',p.origin||''),past=paragraph('既往经历',p.past||'');
    const unlock=el('input');unlock.type='checkbox';
    const unlockLabel=el('label');unlockLabel.append(unlock,el('span','解锁基础出身与经历'));
    const blk=el('input');blk.type='checkbox';blk.checked=Boolean(p.blocked);
    const blkLabel=el('label');blkLabel.append(blk,el('span','本档拉黑（改名不自动解除）'));

    // 完整角色档案折叠编辑区（主档 + 独立场景附加档）
    const fullBox=el('details');
    fullBox.append(el('summary','完整角色档案与独立场景附加档（展开查看/编辑）'));
    const dossierInputs=new Map();
    for(const f of DOSSIER_FIELDS){
     const inp=paragraph(f.label,dNorm[f.key]||'');
     dossierInputs.set(f.key,inp);
     fullBox.append(line(inp));
    }
    const tagsInp=field('人设标签（逗号分隔）',(dNorm.tags||[]).join('，'));
    const quotesInp=paragraph('对话示例（换行分隔）',(dNorm.dialogueExamples||[]).join('\n'));
    const kwInp=field('世界书额外触发词（逗号分隔）',(dNorm.keywords||[]).join('，'));
    fullBox.append(line(tagsInp),line(quotesInp),line(kwInp));

    const addonBox=el('details');
    addonBox.append(el('summary','按场景分级的独立附加档案（与主档分条写入世界书）'));
    const addonInputs=new Map();
    const curAddon=dNorm.sceneAddon||{};
    for(const af of SCENE_ADDON_FIELDS){
     const inp=paragraph(af.label,curAddon[af.key]||'');
     addonInputs.set(af.key,inp);
     addonBox.append(line(inp));
    }
    const addonQuotesInp=paragraph('场景语料（换行分隔）',(curAddon.quotes||[]).join('\n'));
    addonBox.append(line(addonQuotesInp));
    fullBox.append(addonBox);

    box.append(
     line(n,rSel,bio),
     line(orig,past),
     line(unlockLabel,blkLabel),
     fullBox,
     line(
      btn('保存资料',()=>{
       const nextDossier={...dNorm};
       for(const [k,inp] of dossierInputs.entries())nextDossier[k]=inp.value;
       nextDossier.tags=tagsInp.value;
       nextDossier.dialogueExamples=quotesInp.value;
       nextDossier.keywords=kwInp.value;
       const nextAddon={};
       for(const [k,inp] of addonInputs.entries())if(inp.value.trim())nextAddon[k]=inp.value;
       if(addonQuotesInp.value.trim())nextAddon.quotes=addonQuotesInp.value;
       nextDossier.sceneAddon=nextAddon;
       const {before,after,next}=updatePersonProfile(
        people,p.id,
        {name:n.value,role:rSel.value,note:bio.value,origin:orig.value,past:past.value,blocked:blk.checked,dossier:nextDossier},
        {unlockBase:unlock.checked},
       );
       confirm(before.name+' → '+after.name,{people:next,...record(before,after)});
      }),
      btn('复制人物',()=>add(p.name+' 副本',p.note,{role:p.role,origin:p.origin,past:p.past})),
      btn('隐藏',()=>change(new Set([p.id]),'隐藏')),
      btn('删除',()=>change(new Set([p.id]),'回收站')),
     ),
    );
   }
   roster.append(box);
  }
 }
 q.oninput=render;render();
 const wbPreview=el('div');
 if(people.length){
  main.append(
   q,
   roster,
   line(
    btn('批量删除',()=>{if(selected.size)change(selected,'回收站');}),
    btn('预览导出世界书条目',()=>{
     const ids=selected.size?[...selected]:people.filter(x=>!x.state).map(x=>x.id);
     const existingBook=ctx.chatMetadata?.world_info||'';
     const pack=buildPersonWorldbookExport(ids,people,edges,{existingChatBook:existingBook,includeSceneAddon:true});
     const jsonText=JSON.stringify(pack,null,2);
     wbPreview.replaceChildren(
      el('h3','本档人物世界书预览（'+pack.entries.length+' 条，含主档与独立场景附加档）'),
      el('small',pack.notice),
      el('pre',jsonText),
      line(
       btn('写入本分支独立世界书',async()=>{
        const res=await syncPeopleToBranchWorldbook({ctx,s,isCurrent:valid,selectedIds:ids,people,edges,includeSceneAddon:true});
        if(!res.ok)throw Error(res.error);
        wbPreview.replaceChildren(
         el('p','已写入并回读校验通过：'+res.bookName+'（共 '+res.count+' 条世界书条目，仅当前分支独立使用，不动原卡主书）。'),
         btn('关闭提示',()=>wbPreview.replaceChildren()),
        );
        say?.('分支独立世界书已写入并回读核对');
       },'active'),
       btn('下载纯文本条目 JSON',()=>{
        const a=el('a');
        a.download='jinhe-people-worldbook.json';
        a.href=URL.createObjectURL(new Blob([jsonText],{type:'application/json'}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
        say?.('已导出受管人物世界书条目');
       }),
       btn('关闭预览',()=>wbPreview.replaceChildren()),
      ),
     );
    }),
   ),
   wbPreview,
  );
 }
 if(names.size>1){
  const pick=label=>{const x=el('select');x.setAttribute('aria-label',label);for(const [id,n] of names)x.add(new Option(n,id));return x;};
  const a=pick('谁'),b=pick('对谁'),label=field('关系称呼'),v=field('信任 0 至 100'),intimacy=field('亲密 0 至 100（可选）');
  v.type='number';intimacy.type='number';b.selectedIndex=1;
  const preview=el('p');
  const bondMeter=el('div','','jh82-meter'),bondFill=el('div','','jh82-meter-fill');
  bondMeter.append(bondFill);
  const bondCard=el('div','','jh82-bond-card');
  bondCard.append(preview,bondMeter);
  function direction(){
   const r=edges.find(x=>x.fromId===a.value&&x.toId===b.value);
   const intText=Number.isFinite(r?.dimensions?.intimacy)?' · 亲密 '+r.dimensions.intimacy:'';
   preview.textContent=names.get(a.value)+' 对 '+names.get(b.value)+' · '+(r?r.label+' '+r.dimensions.trust+intText:'未提供');
   bondFill.style.width=(r?Math.max(4,Math.min(100,Math.round(r.dimensions.trust))):0)+'%';
   label.value=r?.label||'';v.value=r?.dimensions.trust??'';intimacy.value=r?.dimensions.intimacy??'';
  }
  a.onchange=b.onchange=direction;direction();
  main.append(
   el('h3','单向关系'),
   line(a,el('span','对'),b,btn('交换方向',()=>{[a.value,b.value]=[b.value,a.value];direction();})),
   bondCard,
   line(label,v,intimacy,btn('预览关系',()=>{
    const extra=intimacy.value===''?{}:{intimacy:intimacy.valueAsNumber};
    const {before,after,next}=relate(people,edges,a.value,b.value,label.value,v.valueAsNumber,extra);
    confirm(preview.textContent+' → '+after.label+' '+after.dimensions.trust,{edges:next,...record(before,after)});
   })),
  );
  const biBox=el('details');
  const revLabel=field('反向称呼'),revTrust=field('反向信任 0 至 100');revTrust.type='number';
  biBox.append(
   el('summary','双向分别编辑（分别核对甲→乙与乙→甲，互不覆盖）'),
   line(revLabel,revTrust,btn('预览双向关系',()=>{
    const ab={label:label.value,trust:v.valueAsNumber,intimacy:intimacy.value===''?undefined:intimacy.valueAsNumber};
    const ba={label:revLabel.value,trust:revTrust.valueAsNumber};
    const {first,second,next}=relateBoth(people,edges,a.value,b.value,ab,ba);
    confirm(
     names.get(a.value)+'→'+names.get(b.value)+'：'+first.after.label+' '+first.after.dimensions.trust+
     '；'+names.get(b.value)+'→'+names.get(a.value)+'：'+second.after.label+' '+second.after.dimensions.trust,
     {edges:next,...record(first.before,first.after)},
    );
   })),
  );
  main.append(biBox);
  for(const e of edges)if(names.has(e.fromId)&&names.has(e.toId)){
   const intPart=Number.isFinite(e.dimensions?.intimacy)?' / 亲密 '+e.dimensions.intimacy:'';
   main.append(btn(names.get(e.fromId)+' → '+names.get(e.toId)+' · '+e.label+' '+e.dimensions.trust+intPart,()=>{a.value=e.fromId;b.value=e.toId;direction();}));
  }
 }
 const data=!s.cardId&&target(ctx.chat)?.data,expected=JSON.stringify(data);
 for(const row of variables(data).filter(x=>!x.locked&&/好感|关系|信任|affinity|trust/i.test(x.path.join('/'))&&typeof x.value==='number')){
   const input=field('改关系值',row.value);input.type='number';
   main.append(line(el('span','原卡 · '+row.path.join(' › ')),input,btn('预览原卡改动',()=>proposal([{path:row.path,before:row.value,after:input.valueAsNumber}],expected))));
 }
 for(const x of ledger){
   const e=x.after,kind=e.fromId?'edges':'people',rows=kind==='edges'?edges:people;
   const text=e.fromId?(names.get(e.fromId)||e.fromId)+'→'+(names.get(e.toId)||e.toId)+' '+e.label+' '+e.dimensions.trust:e.name+' '+(e.state||e.note||'');
   main.append(line(el('span',text),btn('撤销',()=>{
     const next=x.before?rows.map(r=>r.id===e.id?x.before:r):rows.filter(r=>r.id!==e.id);
     confirm('撤销 '+text,{[kind]:next,growth:ledger.filter(r=>r.id!==x.id)});
   })));
 }
}
