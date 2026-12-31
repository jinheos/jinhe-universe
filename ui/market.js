import {inputLimits} from '../core/prompt_budget_center.js';
import {appCover,renderScene} from './market_street.js';
import {printArt} from './market_art.js';
import {webPage} from '../core/market_web.js';
import {buildFreeAppDocument,NATIVE_APP_CLONE_PRESETS,synthesizeLocalFreeApp,synthesizeNativeCloneApp} from '../core/market_free_app.js';
import {renderFlow} from './market_flow.js';
import {compileIdea,compileSuite,readDesign} from '../core/market_compiler.js';
import {catalog,modules,grants,themes,allowed,normalize,record,check,uid,NATIVE_GROUPS,OPEN_PERMISSIONS} from '../core/market.js';
import {phoneClock} from '../core/county_phone_rules.js';
import {loadPhoneSocialState,updatePhoneSocialState} from '../core/phone_social_store.js';
import {generatePhoneAppImage} from '../core/phone_image_gen.js';
import {openConfirmSheet} from './phone_sheet.js';
import {generateBatchResidentVoices} from './market_resident_ai.js';

const names={home:'推荐',browse:'分类',studio:'创作',mine:'我的'};
const labels={install:'安装',restore:'恢复',toggle:'切换启用',pin:'桌面固定',clear:'清理记录',update:'更新',uninstall:'卸载',record:'记录变化',rollback:'回退',grant:'更改授权',publish:'发布',withdraw:'下架',share:'共享'};
export function createMarketUI({api,el,toast,navigate,compose}){
  let origin,view,generation=0;
  function reset(){view={tab:'home'};generation++;}
  function back(){
    if(view?.previous){view=view.previous;return true;}
    if(view?.app){
      if(view.life||view.street||view.edit){view={app:view.app};return true;}
      return false;
    }
    if(view?.tab&&view.tab!=='home'){reset();return true;}
    return false;
  }
  function render(model,appId){
    const ph=model.countyPhone, market=ph.market,stamp=model.countyScope.stamp;
    const clock=phoneClock(ph);
    if(origin!==stamp){reset();origin=stamp;}
    const current=appId.startsWith('market:')?market.apps.find(x=>'market:'+x.id===appId):null;
    if(current && view.app!==current.id)view={app:current.id};
    if(!current&&view.app)reset();
    const body=el('div',{className:'jh-phone-body wm'});
    const screen={title:current?.spec.title||'应用商店',body};
    const askConfirm=async (message,{title:sheetTitle='应用商店确认',danger=false}={})=>{
      const ok=await openConfirmSheet(body,{title:sheetTitle,message:String(message||''),confirmText:'确认',cancelText:'取消',danger});
      return Boolean(ok&&live());
    };
    const box=(cls,...kids)=>el('div',{className:cls},kids.flat().filter(Boolean));
    const row=(...kids)=>box('wm-row',...kids),stack=(...kids)=>box('wm-card',...kids);
    const title=text=>el('strong',{text}),small=text=>el('small',{text}),txt=text=>el('div',{text});
    const field=(placeholder,value='',type='text')=>el('input',{type,placeholder,value,maxlength:280});
    const select=(items,value)=>{const e=el('select',{},items.map(([v,t])=>el('option',{value:v,text:t})));if(value!=null)e.value=value;return e;};
    const filter=api.countyControl.getPresetFilter();
    const valid=x=>!filter.hit(JSON.stringify(x));
    const live=()=>body.isConnected && api.phone.countyScope()?.stamp===stamp;
    const error=el('div',{className:'wm-error',role:'status',hidden:true});
    function warn(e){error.hidden=false;error.textContent=e?.message||String(e);error.scrollIntoView({block:'nearest'});}
    const button=(text,fn,cls='')=>el('button',{type:'button',className:cls,text,onClick:async e=>{
      const b=e.currentTarget;
      if(!live()||b.disabled)return;
      b.disabled=true;
      try{await fn();}catch(err){if(live())warn(err);}
      finally{b.disabled=false;}
    }});
    const go=id=>navigate(id,stamp);
    const run=async (op,opts={})=>{
      check(live(),'聊天已切换');
      const res=await api.phone.dispatch({...opts,op,type:'market',stamp,rev:market.rev});
      check(res.ok,res.error?.message||'未能保存');return res.data;
    };
    const main=box('wm-main');
    body.append(error,main);
    function jump(next){view={...next,previous:view};draw();}
    function tab(key){view={tab:key};draw();}
    const nav=()=>box('wm-nav',Object.entries(names).map(([k,t])=>button(t,()=>tab(k),view.tab===k?'active':'')));
    const badge=s=>el('span',{className:'wm-icon',style:'background:'+themes[s.theme],text:s.icon});
    const line=(spec,...actions)=>row(badge(spec),box('wm-grow',title(spec.title),small(spec.summary)),...actions);
    function inspect(spec){jump({tab:'detail',spec});}
    function demo(spec){
      const id=uid();
      jump({tab:'trial',sample:{id,spec,granted:spec.needs,enabled:true},test:{records:{[id]:[]},events:[]}});
    }
    const appRow=s=>{
      const app=market.apps.find(a=>a.spec.title===s.title);
      return line(s,app?button('打开',()=>go('market:'+app.id)):button('查看',()=>inspect(s)));
    };
    async function install(spec,op='install',id){
      const need=spec.needs.map(k=>grants[k]).join('、');
      if(!(await askConfirm(labels[op]+'「'+spec.title+'」？\n允许 '+need+'。\n付款和发送仍需单独确认。',{title:labels[op]+'应用'})))return;
      const result=await run(op,{spec,id,approve:spec.needs});
      if(live()){view={tab:'mine',focus:result.id};await go('os7_store');}
    }
    function detail(s){
      main.append(box('wm-feature',line(s),row(...s.pages.map(p=>small(modules[p][0])))),
        stack(title('所需权限'),...s.needs.map(k=>txt('✓ '+grants[k])),small('仅限当前聊天。试用数据不会写入存档。')));
      const missing=allowed(s,market.features);
      main.append(row(button('试用',()=>demo(s)),button('二创',()=>jump({tab:'studio',draft:s})),
        !missing.length&&button('安装到本局',()=>install(s),'primary')));
      if(missing.length)main.append(small('当前卡缺少 '+missing.map(k=>grants[k]).join('、')));
    }
    function lifePanel(app,report,full=false){
      const who=id=>ph.people.find(p=>p.id===id)?.name;
      const actions=report.feed.filter(e=>who(e.actor)&&(!e.via||who(e.via)));
      const visibleLine=e=>e?.dialogue&&valid(e.dialogue)?e.dialogue:null;
      const pendingAiCount=actions.filter(e=>e.canSpeak&&!visibleLine(e)).length;
      const utterance=e=>{
        const aiLine=visibleLine(e);
        if(aiLine)return box('wm-ai-voice',small('AI 活体对白'),txt('「'+aiLine+'」'));
        return e?.canSpeak&&button('查看 AI '+e.kind,async()=>{
          if(!await askConfirm('将此应用名称、相关公开话题、人物设定和本条事件交给酒馆模型，可能收费。不会支付或接单。',{title:who(e.actor)+' · '+e.kind}))return;
          const r=await api.phone.dispatch({type:'generateVoice',app:app.id,key:e.key,stamp,confirm:true});
          check(r.ok,r.error?.message);if(live())await go(appId);
        });
      };
      const list=box('wm-list');
      const headline=row(
        title('县城动态 · '+actions.length),
        pendingAiCount>0&&button(`AI 活化居民对话(${Math.min(8,pendingAiCount)}条/1次请求)`,async()=>{
          if(!await askConfirm('将最多八条本局公开事件与相关人物设定交给模型，可能计费。'))return;
          const res=await generateBatchResidentVoices({
            live,
            api,
            stamp,
            app,
            events:actions.filter(e=>e.canSpeak),
            people:ph.people,
            valid,
            onToast:toast,
          });
          if(res.ok&&live())await go(appId);
        },'primary'),
      );
      const drawFeed=(kind='')=>{
        const visible=actions.filter(e=>!kind||e.kind===kind);
        const items=visible.slice(0,full?(view.feedLimit||12):4).map(e=>stack(
          row(title(who(e.actor)),small(e.kind+(e.via?' · '+who(e.via):'')+(e.rating?' · '+e.rating+' 星':''))),
          visibleLine(e)?small('事件简报：'+e.text):txt(e.text),utterance(e),small(date(e.at))));
        list.replaceChildren(...items);
        if(!visible.length)list.append(small('人物会在游戏时间推进后选择应用。已结识的居民全天都能参与。'));
        if(full&&items.length<visible.length)list.append(button('更多动态',()=>{view.feedLimit=(view.feedLimit||12)+12;drawFeed(kind);}));
      };
      const filter=select([['','全部活动'],...Array.from(new Set(actions.map(x=>x.kind)),k=>[k,k])]);
      filter.onchange=()=>drawFeed(filter.value);drawFeed();
      const input=field('向县城公开一个话题，最多100字',report.topic?.text||'');input.maxLength=100;
      const submit=async text=>{
        if(!(await askConfirm(text?'只公开这条话题给本局居民？':'结束此话题？',{title:'公开话题'})))return;
        const result=await api.phone.dispatch({type:'market-business',operation:'topic',stamp,id:app.id,text,rev:market.rev});
        check(result.ok,result.error?.message);
        if(live())await go(appId);
      };
      const resolve=async(job,operation)=>{
        if(!(await askConfirm(({accept:'接下这笔咨询？',finish:'标为已处理？',decline:'婉拒这笔咨询？'})[operation]+'只影响本局运营，不支付或代订。',{title:'居民咨询'})))return;
        const result=await api.phone.dispatch({type:'market-business',operation,stamp,id:app.id,job:job.id,rev:market.rev});
        check(result.ok,result.error?.message);
        if(live())await go(appId);
      };
      const jobs=(report.jobs||[]).filter(j=>j.state<2&&who(j.actor));
      const inbox=el('details',{},[el('summary',{text:'居民咨询 · '+jobs.length+' 待处理'})]);
      if(full){
        inbox.append(small('八个游戏小时内处理。接下后等到下一个半小时可完成。已办 '+report.solved+' · 婉拒或超时 '+report.lost+'。只影响运营，不代替预约和支付。'));
        for(const j of jobs)inbox.append(stack(title(who(j.actor)+' · '+modules[j.page][0]),txt(j.text),utterance(actions.find(e=>e.job===j.id)),small(date(j.expires*30)+' 截止'),
          j.state===0?row(button('接下咨询',()=>resolve(j,'accept'),'primary'),button('婉拒',()=>resolve(j,'decline'))):
          button('完成咨询',()=>resolve(j,'finish'),'primary')));
      }
      return box('wm-list',headline,
        full&&report.leads>0&&inbox,
        small('参与 '+report.visits+' 次 · 推荐 '+report.shares+' 次 · 卸载 '+report.churn+' 次 · 咨询 '+report.leads+' 次'),
        report.topic&&stack(title('当前公开话题'),txt(report.topic.text)),
        full&&app.spec.pages.includes('board')&&stack(input,row(button('发起话题',()=>{check(input.value.trim(),'请填写话题');return submit(input.value.trim());},'primary'),
          report.topic&&button('关闭话题',()=>submit(''))),small('个人记录和好友私聊保持私密。话题由你单独发布。')),
        ...report.votes.map(v=>row(txt(v.option),small('居民投票 '+v.count))),
        full?filter:button('查看完整动态',()=>{view={app:app.id,life:true};return go('market:'+app.id);}),list);
    }
    function business(id,app){
      const report=market.companies[id];
      const action=async(operation,prompt)=>{
        if(!(await askConfirm(prompt,{title:'县城经营操作',danger:operation==='withdraw'})))return;
        const result=await api.phone.dispatch({type:'market-business',operation,stamp,id,expected:report?.claimable,rev:market.rev,day:ph.day});
        check(result.ok,result.error?.message);
        if(live()){view={tab:'mine',focus:id};await go('os7_store');}
      };
      if(!report)return button('在县城发布',()=>action('publish',app?.spec.scene?
        '发布后使用角色钱包。公开项目、结算规则及投票选项，发起操作时确认金额。居民可自主参与，下架退还未结订单。':market.features.includes('residents')?
        '在本局发布？县城人物能安装、推荐、发帖和投票。公开功能类型、互动规则、项目及投票选项，个人记录和私聊不会公开。最多同时经营三款。':
        '在本局县城内开始模拟运营？仅开放应用的功能类别，不公开账本、记录或聊天。最多同时经营三款。'));
      if(!app)return button('下架遗留项目 · '+id.slice(-5),()=>action('withdraw','本机找不到应用，确定结束此项目？'));
      const fans=report.fans.map(id=>ph.people.find(p=>p.id===id)?.name).filter(Boolean);
      return stack(title('县城运营 · 第 '+(ph.day-report.day+1)+' 天'),
        small(report.feed?'本局模拟 · 总量含匿名客流':'本局模拟数据 · 仅公开应用类型'),
        txt('安装 '+report.installs+'　活跃 '+report.active+'　留存 '+report.retention+'%'),
        txt('商家 '+report.shops+'　评分 '+report.rating+' / 5'),
        fans.length&&small((report.feed?'已安装 · ':'可能认识的用户 · ')+fans.join('、')),
        report.feed&&lifePanel(app,report),
        report.real?txt('累计成交 ¥'+report.gross+'　我的进货 ¥'+report.cost):txt('今日流水 ¥'+report.gross+'　成本 ¥'+report.cost),
        report.real?small('我的销售和分成减进货 ¥'+report.earned+' · 成交自动入账'):small('次日起每日可领一次，上限 200 元。过日不补领，累计入账 ¥'+report.earned),
        report.real?small('按实际成交结算'):report.claimable>0?button('领取收益 ¥'+report.claimable,()=>action('claim','确认将今日收益 ¥'+report.claimable+' 计入角色卡钱包？'),'primary'):small('今天没有待领收入'),
        button('下架',()=>action('withdraw','终止运营并清空互动进度？未结订单和未用赏金原路退回，已购库存不折现，订阅将终止。')));
    }
    function mine(){
      if(market.savedVoices?.length){
        const history=el('details',{className:'wx-action'},[
          el('summary',{text:'本局已保存的居民对白 · '+market.savedVoices.length}),
          small('这些应用未在本机安装。这里只显示存档里的对白，不会恢复应用权限。'),
        ]);
        for(const item of market.savedVoices){
          if(valid(item))history.append(stack(small(item.name+' · '+item.kind+' · '+date(item.at)),txt(item.text)));
        }
        main.append(history);
      }
      if(market.economy){
        const bank=market.economy;
        const wallet=el('details',{className:'wx-action'},[el('summary',{text:'金河账本 · 可用 ¥'+bank.cash})]);
        const who=id=>id==='me'?'我':id==='hold'?'订单托管':id==='employer'?'用工单位':({'shop:rent':'房东','shop:living':'生活服务','shop:supply':'批发商','shop:delivery':'配送站'})[id]||bank.residents.find(p=>p.id===id)?.name||'本地商家';
        const lines=rows=>rows.slice(0,32).map(x=>row(box('wm-grow',title(x.reason),small('第'+x.day+'天 · '+who(x.from)+' → '+who(x.to))),title((x.from==='me'?'−':x.to==='me'?'+':'')+'¥'+x.amount)));
        wallet.append(stack(title('我的收支'),small('仅显示九号机经济账本，完整余额与角色卡同步。'),...lines(bank.personal)));
        const detail=(label,...nodes)=>el('details',{},[el('summary',{text:label}),...nodes]);
        wallet.append(detail('居民钱包 · '+bank.residents.length,...bank.residents.map(p=>stack(row(title(p.name),title('¥'+p.cash)),
          small('工资 ¥'+p.wage+' / 30天 · 周期第'+p.payday+'天发放'),small('日常 ¥'+p.daily+' / 天 · 月租 ¥'+p.rent),
          small('累计进账 ¥'+p.earned+'　支出 ¥'+p.spent)))));
        wallet.append(detail('县城流水',stack(...lines(bank.history))));
        main.append(wallet);
      }
      main.append(row(title('已安装 · '+market.apps.length),button('导入套件',()=>tab('import'))));
      if(!market.apps.length)main.append(stack(title('还没有应用'),small('去今日选一款，或描述你想要的应用。'),button('浏览应用',()=>tab('browse'))));
      for(const a of market.apps){
        const {id,spec:s}=a;
        const change=async(op,more={})=>{await run(op,{id,...more});if(live()){view.focus=id;await go('os7_store');}};
        const menu=el('details',{open:view.focus===id},[el('summary',{text:'管理 · 第 '+a.version+' 版 · '+(market.records[id]?.length||0)+' 条记录'})]);
        menu.append(row(button(a.pinned?'移出桌面':'固定到桌面',()=>change('pin')),button(a.enabled?'暂停':'恢复运行',()=>change('toggle')),
          button('编辑',()=>jump({tab:'studio',draft:s,id})),button('导出',()=>download([s]))));
        if(a.past.length)menu.append(button('回退上一版',()=>install(a.past.at(-1),'rollback',id)));
        for(const k of s.needs.filter(x=>x!=='local'))menu.append(button((a.granted.includes(k)?'撤销':'授权')+' · '+grants[k],()=>change('grant',{key:k})));
        menu.append(row(button('清数据',async()=>{if(await askConfirm('清除本应用记录？已入账凭证会保留。',{title:'清除数据',danger:true}))await change('clear');},'danger'),
          button('卸载',async()=>{if(await askConfirm('卸载'+s.title+'？应用数据将保留在归档中。',{title:'卸载应用',danger:true}))await change('uninstall');},'danger')));
        if(a.enabled&&market.features.includes('publish')&&(!a.spec.scene||a.granted.includes('economy')))menu.append(business(id,a));
        main.append(stack(line(s,a.enabled&&button('打开',()=>go('market:'+id),'primary')),menu));
      }
      for(const id of Object.keys(market.companies))if(!market.apps.some(a=>a.id===id))main.append(business(id));
      for(const a of market.archived)main.append(stack(line(a.spec),row(button('恢复安装',async()=>{await run('restore',{id:a.id});await go('os7_store');}),
        button('彻底删除',async()=>{if(await askConfirm('永久清除此应用的本局记录？',{title:'彻底删除',danger:true})){await run('purge',{id:a.id});await go('os7_store');}},'danger'))));
      if(market.apps.length)main.append(button('导出本局应用套件',()=>download(market.apps.map(a=>a.spec))));
      main.append(stack(title('最近操作'),...market.audit.slice(0,6).map(e=>small((market.apps.find(x=>x.id===e.id)?.spec.title||'已卸载')+' · '+(labels[e.op]||e.op)))));
    }
    function shop(){
      if(view.tab==='home'){
        main.append(box('wm-hero wx-welcome',box('wx-sketch',printArt('奶茶',0,true)),small('金河 · 本地应用工坊'),el('h2',{text:'做一款自己的应用'}),
          txt('从一句话开始，把灵感装进九号机。'),button('＋ 创造应用',()=>tab('studio'))));
        const picks=catalog.filter(valid).slice(0,8);
        const contextual=catalog.filter(valid).filter(x=>ph.place?.includes('夜市')?x.pages.includes('food'):
          ph.place?.includes('球')?x.pages.includes('pool'):ph.people.some(p=>p.friend)?x.pages.includes('contacts'):x.pages.includes('map'));
        if(contextual.length)main.append(stack(title('附近推荐 · '+(ph.place||'金河县')),appRow(contextual[0])));
        const operators=market.apps.filter(x=>market.companies[x.id]?.feed).sort((a,b)=>market.companies[b.id].active-market.companies[a.id].active);
        if(operators.length)main.append(stack(title('本局应用榜 · 按活跃人数'),
          ...operators.map((a,i)=>line({...a.spec,summary:'第 '+(i+1)+' 名 · 活跃 '+market.companies[a.id].active+' · 评分 '+market.companies[a.id].rating},
            button('看动态',()=>{view={app:a.id,life:true};return go('market:'+a.id);})))));
        main.append(title('金河精选'),...picks.map(appRow),button('全部应用 →',()=>tab('browse')));
      }else if(view.tab==='browse'){
        const search=field('搜索应用、功能或分类');
        const choices=select(['全部',...new Set(catalog.map(x=>x.category))].map(k=>[k,k]));
        const list=box('wm-list');
        const show=()=>list.replaceChildren(...catalog.filter(s=>valid(s)&&(choices.value==='全部'||choices.value===s.category)&&[s.title,s.summary,s.category].join('').includes(search.value.trim())).map(appRow));
        choices.onchange=search.oninput=show;show();main.append(row(search,choices),list);
      }else if(view.tab==='mine')mine();
      else if(view.tab==='studio')studio();
      else if(view.tab==='import')imports();
      else if(view.tab==='detail')detail(view.spec);
    }
    function execute(app,trial){
      const {id,spec:s}=app;
      if(!app.enabled)return main.append(txt('此应用已暂停'),button('返回商城',()=>go('os7_store')));
      body.style.setProperty('--wm-accent',themes[s.theme]);
      const report=!trial&&market.companies[id]?.feed?market.companies[id]:null;
      const page=s.pages.includes(view.page)?view.page:s.pages[0];
      const rows=(trial?view.test.records:market.records)[id].filter(x=>x.page===page);
      const tools=box('wm-list');
      const granted=k=>app.granted.includes(k);
      const add=async(text,value=0,remove=null,cells)=>{
        const payload={id,page,text,value,remove,cells};
        if(trial){record(view.test,app,payload,{now:clock,valid});draw();}
        else{await run('record',payload);await go(appId);}
      };
      const ui={title,small,txt,el,box,row,button,stack,select,field};
      body.classList.add('wx-app');
      const menu=trial?button('结束试用',()=>{back();draw();}):button('管理',()=>{view={tab:'mine',focus:id};return go('os7_store');});
      main.append(appCover(s,s.venue||ph.place,menu,ui,!!view.life||!!view.street?.item||!!view.edit),
        box('wx-tabs',...s.pages.map(k=>button(modules[k][0],()=>{view.page=k;view.life=false;delete view.street;draw();},!view.life&&page===k?'wx-selected':'')),
          report&&button('县城动态',()=>{view.life=true;draw();},view.life?'wx-selected':'')),tools);
      if(trial&&page!=='play')tools.append(small('试用 · 临时数据，禁止真实交易和对外操作'));
      if(view.life&&report)return tools.append(lifePanel(app,report,true));
      if(!trial&&!granted(modules[page][1]))return tools.append(txt('权限已关闭，请在商城的「我的」中重新授权。'));
      const ref={id,version:app.version,rev:market.rev};
      const deny=()=>check(!trial,'试用不会提交此操作');
      const book=async(kind,sku,amount,item)=>{
        if(trial){tools.append(stack(title('模拟确认 · ¥'+amount/100),small('未扣款，不保留预约')));return;}
        const q=await api.phone.previewPayment({kind,sku,amount,item,appRef:ref,stamp});
        check(q.ok,q.error?.message);if(!live())return;
        if(!(await askConfirm(item+'\n支付 ¥'+amount/100+' · 余额 ¥'+q.data.balance+'，确认？',{title:'确认支付'})))return;
        const paid=await api.phone.confirmPayment(q.data.id);
        if(!live())return;
        check(paid.ok,paid.error?.message);
        toast('已付 ¥'+paid.data.amount/100,'info');await go(appId);
      };
      if(page==='play'){
        const send=async(input,tab='精选')=>{
          const result=await api.phone.dispatch({type:'market-business',operation:input?'scene':'publish',stamp,id,rev:market.rev,
            input:input&&{...input,rev:report.scene.rev,session:report.scene.session}});
          check(result.ok,result.error?.message);
          if(live()){view.street={tab};await go(appId);}
        };
        const publish=async()=>{if(await askConfirm('在本局公开互动规则、项目和投票选项？居民可以参与。个人记录、私聊保持私密。使用角色钱包，下架会退回未结订单并终止订阅。',{title:'公开发布互动应用'}))await send(null);};
        tools.append(renderScene({ui,app,view,draw,trial,market,report,check,people:ph.people,action:send,publish}));
        return;
      }
      if(page==='free'){
        const frame=el('iframe',{sandbox:'allow-scripts',referrerpolicy:'no-referrer',title:s.title||'自由应用',
          style:'display:block;width:100%;border:0;border-radius:16px;min-height:460px;height:62vh;background:#0d1320'});
        const savedState=rows[0]?.state??null;
        const activePerms=(trial?s.needs:app.granted)||['local'];
        const statusLine=small((trial?'试用沙箱':'原生自由应用')+' · 已开放 '+activePerms.length+' 项权限');
        tools.append(frame,statusLine);
        const freeGen=generation;
        const channel=new MessageChannel();
        const active=()=>live()&&frame.isConnected&&generation===freeGen;
        const observer=new MutationObserver(()=>{if(!active()){observer.disconnect();channel.port1.close();}});
        if(body.parentElement)observer.observe(body.parentElement,{childList:true,subtree:true});
        const replyRpc=(reqId,ok,data,error)=>{if(active())channel.port1.postMessage({type:'rpcResult',reqId,ok,data,error});};
        const ensurePerm=(perm)=>{if(!activePerms.includes(perm))throw Error('未授予「'+(grants[perm]||perm)+'」权限，请在商城「我的」或工坊中勾选开放');};
        const scopeKey=model?.countyScope?.key||'default';
        channel.port1.onmessage=async e=>{
          if(!active())return;
          const msg=e.data||{};
          if(msg.type==='toast'&&msg.text){toast(String(msg.text).slice(0,120),'info');return;}
          if(msg.type==='sendToStory'&&msg.text){
            if(!activePerms.includes('story')){toast('未授予「填入剧情草稿」权限','error');return;}
            const text=String(msg.text).trim().slice(0,800);
            if(!text||!valid(text))return;
            if(await askConfirm('将自由应用结果填入主剧情草稿？\n'+text,{title:'带入剧情'}))compose(text);
            return;
          }
          if(msg.type==='saveState'){
            if(trial){
              record(view.test,app,{page:'free',id,freeState:msg.value},{now:clock,valid});
              statusLine.textContent='试用状态已暂存（安装后持久化至本局）';
              return;
            }
            const res=await api.phone.dispatch({type:'market',stamp,op:'free-state',id,version:app.version,state:msg.value});
            if(active())statusLine.textContent=res.ok?'自由应用状态已自动保存':'保存失败：'+(res.error?.message||'');
            return;
          }
          if(msg.type==='rpc'&&msg.reqId){
            const {reqId,action,payload={}}=msg;
            try{
              if(action==='aiComplete'){
                ensurePerm('ai');
                const mode76=(await import('../core/phone_ai_hub.js')).loadPhoneAiConfig().routeMode;
                if(['off','st_main'].includes(mode76))throw Error('当前手机设置不允许调用副模型');
                const cfg=(await api.promptBudget?.getConfig?.())?.data?.config;
                const approvedText=String(payload.prompt||'').slice(0,inputLimits(cfg).appPrompt||Infinity);
                if(trial||!active()||!await askConfirm('此应用请求调用模型，可能计费。发送内容如下\n'+approvedText)||!active())throw Error('未授权此次调用');
                const host=await api.shell?.getCardManagerHost?.();
                const r=await host?.completeWithAi?.([{role:'user',content:approvedText}],{temperature:payload.opts?.temperature??0.75,feature:'free_app'});
                if(!r?.ok)throw Error(r?.error||'副模型未配置或请求失败');
                replyRpc(reqId,true,{text:r.text});
              }else if(action==='generateImage'){
                ensurePerm('image');
                if(trial||!await askConfirm('此应用请求生成一张图片，可能计费。\n'+String(payload.prompt||'').slice(0,400))||!active())throw Error('未授权此次生图');
                const r=await generatePhoneAppImage({scopeKey,api,appLabel:s.title,prompt:String(payload.prompt||'').slice(0,400),actorName:payload.opts?.actorName||''});
                if(!r?.ok||!r.imageUrl)throw Error(r?.error||'生图未就绪，请先在九号机设置里配置生图引擎');
                replyRpc(reqId,true,{url:r.imageUrl});
              }else if(action==='getSocialFeed'){
                ensurePerm('social');
                const social=loadPhoneSocialState(scopeKey);
                const pf=String(payload.platform||'all');
                replyRpc(reqId,true,pf==='all'?social:{platform:pf,items:social?.[pf]||[]});
              }else if(action==='publishSocialPost'){
                ensurePerm('social');
                const pf=String(payload.platform||'weibo');
                const post=payload.post||{};
                const item={id:'fa_'+Date.now().toString(36),author:String(post.author||s.title).slice(0,30),body:String(post.body||'').slice(0,600),imageUrl:String(post.imageUrl||'').slice(0,500),likes:Math.floor(10+Math.random()*80),time:ph.time||'刚刚',comments:[]};
                updatePhoneSocialState(scopeKey,st=>{
                  const bucket=Array.isArray(st[pf])?st[pf]:(Array.isArray(st.weibo)?st.weibo:(st.weibo=[]));
                  bucket.unshift(item);
                  return st;
                });
                replyRpc(reqId,true,{published:true,item});
              }else if(action==='getCast'){
                ensurePerm('cast');
                const snap=api.wanxiang?.buildSnapshot?.()?.data||{};
                const cast=(snap.cast||[]).map(c=>({id:c.id||c.name,name:c.name,affinity:c.affinity,status:c.mood||c.status||'',location:c.location||snap.meta?.placeName||'',portrait:c.portraitUrl||c.avatarUrl||''}));
                replyRpc(reqId,true,{cast,place:snap.meta?.placeName||ph.place||''});
              }else if(action==='getMvu'){
                ensurePerm('mvu');
                const snap=api.countyControl?.getMvuSnapshot?.()?.data||{};
                replyRpc(reqId,true,snap);
              }else if(action==='patchMvu'){
                ensurePerm('mvu');
                if(trial)throw Error('试用态不可直接修改正式存档变量，安装后生效');
                if(!(await askConfirm('应用「'+s.title+'」请求修改 MVU 变量：\n'+JSON.stringify(payload.patch||{})+'\n确认执行？',{title:'修改变量确认'})))throw Error('用户已取消修改');
                const r=await api.countyControl?.patchMvuVariables?.(payload.patch||{});
                if(!r?.ok)throw Error(r?.error?.message||'修改变量失败');
                replyRpc(reqId,true,r.data||{ok:true});
              }else if(action==='getFriends'){
                ensurePerm('friends');
                const friends=(ph.people||[]).filter(p=>p.friend&&!p.blocked).map(p=>({id:p.id,name:p.name}));
                const groups=Object.entries(ph.groups||{}).filter(([,g])=>g.active).map(([k,g])=>({id:k,name:g.name,isGroup:true}));
                replyRpc(reqId,true,{friends,groups});
              }else if(action==='sendWechat'){
                ensurePerm('friends');
                if(trial)throw Error('试用态不可发真实微聊');
                const text=String(payload.text||'').trim().slice(0,260);
                if(!text||!valid(text))throw Error('消息内容无效');
                if(!(await askConfirm('应用「'+s.title+'」请求发送微聊消息：\n'+text,{title:'发送微聊确认'})))throw Error('用户已取消发送');
                const r=await api.phone.dispatch({stamp,type:'app-share',ref,threadId:payload.threadId,text});
                if(!r?.ok)throw Error(r?.error?.message||'发送微聊失败');
                replyRpc(reqId,true,{sent:true});
              }else if(action==='openNativeApp'){
                ensurePerm('native_app');
                const target=String(payload.appId||'').trim();
                if(!target)throw Error('缺少目标应用编号');
                await go(target);
                replyRpc(reqId,true,{opened:target});
              }else if(action==='notify'){
                ensurePerm('notify');
                const titleTxt=String(payload.title||s.title).slice(0,30);
                const msgTxt=String(payload.text||'').slice(0,120);
                updatePhoneSocialState(scopeKey,st=>{
                  st.notifications=[{id:'n_'+Date.now().toString(36),app:titleTxt,title:titleTxt,body:msgTxt,time:ph.time||'刚刚',read:false},...(st.notifications||[])].slice(0,40);
                  return st;
                });
                toast(titleTxt+'：'+msgTxt,'info');
                replyRpc(reqId,true,{notified:true});
              }else{
                replyRpc(reqId,false,null,'不支持的接口：'+action);
              }
            }catch(err){
              replyRpc(reqId,false,null,err?.message||String(err));
            }
          }
        };
        frame.onload=()=>{if(active())frame.contentWindow.postMessage({state:savedState},'*',[channel.port2]);};
        frame.srcdoc=buildFreeAppDocument(s,{accent:themes[s.theme],initialState:savedState,grantedPermissions:activePerms,contextMeta:{time:ph.time,place:ph.place||'金河县',day:ph.day||1,trial}});
        return;
      }
      if(page==='web'){
        const frame=el('iframe',{title:'应用网页',referrerpolicy:'no-referrer',style:'width:100%;height:340px;border:0;border-radius:16px'});
        frame.setAttribute('sandbox','');
        frame.srcdoc=webPage(s,(trial?view.test.records:market.records)[id],themes[s.theme]);
        tools.append(frame);
        return;
      }
      if(page==='flow'){
        const write=async changes=>{
          if(trial){record(view.test,app,{page,id,...changes},{now:clock,valid});draw();}
          else{await run('record',{page,id,...changes});await go(appId);}
        };
        renderFlow({tools,all:s.tables,rows,ui:{box,row,stack,title,txt,small,field,button,select,el},
          write,remove:target=>add('',0,target),view,draw,
          send:s.pages.some(p=>['contacts','story'].includes(p))?text=>{
            view.share=text;view.page=s.pages.includes('contacts')?'contacts':'story';draw();
          }:null});
        return;
      }
      if(page==='game'){
        const frame=el('iframe',{sandbox:'allow-scripts',referrerpolicy:'no-referrer',title:'霓虹电驴接金币',
          style:'display:block;width:100%;border:0;border-radius:16px;height:405px;background:#132b33'});
        let best=rows[0]?.value||0;
        const progress=small('积分只保存在游戏里，不兑换现金。');
        tools.append(frame,progress);
        const gameGeneration=generation;
        import('./market_game.js').then(({gameDocument})=>{
          if(!live()||!frame.isConnected||generation!==gameGeneration)return;
          const channel=new MessageChannel();
          const active=()=>live()&&frame.isConnected&&generation===gameGeneration;
          const observer=new MutationObserver(()=>{if(!active()){observer.disconnect();channel.port1.close();}});
          observer.observe(body.parentElement,{childList:true,subtree:true});
          channel.port1.onmessage=async e=>{
            if(!active())return;
            if(e.data?.share){
              if(trial||!granted('story')){progress.textContent='分享需要安装应用并授权「带入剧情」功能页。';return;}
              if(await askConfirm('将最高分填入主剧情草稿？',{title:'分享战绩'}))compose('我在九号机的接金币挑战里拿到了 '+best+' 分。');
              return;
            }
            const value=e.data?.value;
            if(!Number.isSafeInteger(value)||value<=best||value>1000000)return;
            best=value;
            if(trial){progress.textContent='试用最高分 '+best;return;}
            const res=await api.phone.dispatch({type:'market',stamp,op:'highscore',id,version:app.version,value});
            if(active())progress.textContent=res.ok?'本局最高分 '+best+' · 已保存':res.error.message;
          };
          frame.onload=()=>{if(active())frame.contentWindow.postMessage({best},'*',[channel.port2]);};
          frame.srcdoc=gameDocument;
        }).catch(warn);
        return;
      }
      if(page==='exchange'){
        const local=(trial?view.test:market);
        const peers=market.apps.filter(x=>x.id!==id&&x.enabled&&x.spec.pages.includes('exchange')&&x.spec.channel===s.channel);
        const peer=select(peers.map(x=>[x.id,x.spec.title]));
        const entries=local.records[id].filter(x=>x.page!=='exchange');
        const item=select(entries.map(x=>[x.id,x.text+' · '+x.value]));
        tools.append(title('共享频道 · '+(s.channel||'本局')),small('仅共享你选中的记录。共享不会触发付款或自动改动对方库存。'));
        if(peers.length&&entries.length&&!trial)tools.append(stack(item,peer,button('共享给此应用',async()=>{
          if(!(await askConfirm('仅共享选中的这一条记录？',{title:'共享记录'})))return;
          await run('share',{id,rowId:item.value,to:peer.value});await go(appId);
        },'primary')));
        else tools.append(small('请添加一条记录并安装同频道的其他联动应用。'));
        for(const evt of local.events.filter(x=>x.to===id||x.from===id)){
          const outgoing=evt.from===id;
          const target=peers.find(x=>x.id===(outgoing?evt.to:evt.from));
          if(!target)continue;
          tools.append(stack(title((outgoing?'发往 ':'来自 ')+target.spec.title),txt(evt.item.text+' · '+evt.item.value),
            small(date(evt.at)),row(button('打开应用',()=>{view={app:target.id,page:'exchange'};return go('market:'+target.id);}),outgoing&&button('撤回共享',async()=>{
              await run('retract',{id,to:target.id,rowId:evt.item.id});await go(appId);
            }))));
        }
        return;
      }
      if(page==='dashboard'){
        tools.append(box('wm-feature',title(trial?'第1天 19:30':ph.time),txt(trial?'金河夜市':ph.place||'位置待确认')),
          small('今日待办'),...((trial?view.test.records:market.records)[id]).filter(r=>r.page==='calendar'&&!r.done).map(r=>txt(r.text)));
        return;
      }
      if(page==='pool'||page==='food'){
        const pool=page==='pool';
        const items=pool?(trial?[{sku:'test',amount:12000,label:'皇冠球厅 · 20:00'}]:market.slots):
          [['mt_noodle',1800,'烤冷面套餐'],['mt_tea',2400,'杨枝甘露 · 含配送'],['mt_bbq',8800,'夜市烧烤套餐']].map(([sku,amount,label])=>({sku,amount,label}));
        tools.append(title(pool?'皇冠台球厅 · 每场两小时':'解放路夜市 · 送到当前地点'));
        for(const x of items)tools.append(row(box('wm-grow',title(x.label),small('¥'+x.amount/100)),
          x.used?small('已预约'):button(pool?'预约':'下单',()=>book(pool?'pool':'meal',x.sku,x.amount,x.label),'primary')));
        if(!trial){
          if(!items.length)tools.append(small('还没有可确认的游戏时分'));
          tools.append(button('打开钱包查单',()=>go('wallet')));
        }
        return;
      }
      if(page==='map'){
        tools.append(stack(title(s.venue||'金河县'),small('在大世界地图中查找地点'),button('打开地图',()=>{deny();return go('map');},'primary')));return;
      }
      if(page==='contacts'||page==='story'){
        const content=field('写点什么',view.share||('来自「'+s.title+'」的邀请'));
        tools.append(content);
        if(page==='story')tools.append(button('填入主剧情草稿',()=>{deny();check(valid(content.value),'内容不可见');compose(content.value);},'primary'));
        else {
          const people=trial?[['test','体验好友']]:[...ph.people.filter(p=>p.friend&&!p.blocked).map(p=>[p.id,p.name+' · '+p.id.slice(-6)]),
            ...Object.entries(ph.groups||{}).filter(([,g])=>g.active).map(([key,g])=>[key,'群 · '+g.name])];
          if(!people.length)return tools.append(small('还没有可用收件人'),button('去通讯录',()=>go('contacts')));
          const peer=select(people);
          tools.append(peer,button('发送到微聊',async()=>{
            deny();
            if(!(await askConfirm('发给 '+peer.selectedOptions[0].text+'？\n'+content.value,{title:'发送微聊'})))return;
            const res=await api.phone.dispatch({stamp,type:'app-share',ref,threadId:peer.value,text:content.value});
            check(res.ok,res.error?.message);if(live()){content.value='';tools.append(small('已发送'));view.share='';}
          },'primary'));
        }
        return;
      }
      const input=field('添加一条记录');
      const pick=(text)=>{view.share=text;view.page=s.pages.includes('contacts')?'contacts':'story';draw();};
      const output=txt('');
      if(page==='form'){
        const cells=s.fields.map(k=>field(k.replace(/#$/,''),'',k.endsWith('#')?'number':'text'));
        const totals=s.fields.filter(k=>k.endsWith('#')).map(k=>{
          const sum=rows.reduce((n,r)=>n+Math.round(100*Number(r.cells?.find(([name])=>name===k)?.[1]||0)),0);
          return txt(k.slice(0,-1)+'合计 '+sum/100);
        });
        tools.append(box('wm-feature',title('已登记 '+rows.length+' 条'),...totals),
          stack(...cells.map((cell,i)=>box('wm-list',small(cell.placeholder+(s.fields[i].endsWith('#')?' · 数字':'')),cell)),
          button('保存登记',()=>add('',0,null,cells.map(c=>c.value.trim())),'primary')));
      }else if(page==='split'){
        const amount=field('总金额（元）','','number'),count=field('人数',3,'number');
        const solve=()=>{
          const sum=Math.round(Number(amount.value)*100),n=Number(count.value);
          check(Number.isSafeInteger(sum)&&sum>0&&sum<=1e9&&Number.isInteger(n)&&n>=2&&n<=100,'请填写正金额与 2 到 100 人');
          const low=Math.floor(sum/n),more=sum%n;
          return [more?'前 '+more+' 人每人 ¥'+((low+1)/100).toFixed(2):'',(more?'其余 ':'共 ')+(n-more)+' 人每人 ¥'+(low/100).toFixed(2)].filter(Boolean).join('，');
        };
        tools.append(stack(title('AA 分摊试算'),small('只计算分摊，不向好友自动收款'),amount,count,
          button('计算分摊',()=>output.textContent=solve(),'primary'),output,button('保存方案',()=>add(solve()))));
      }else if(page==='wheel'){
        const choices=el('textarea',{placeholder:'每行一个选项',value:(s.options.length?s.options:['奶茶','烧烤','烤冷面']).join('\n')});
        tools.append(stack(choices,button('抽一个',()=>{
          const opts=choices.value.split('\n').map(x=>x.trim()).filter(Boolean);
          check(opts.length,'请填写选项');output.textContent=opts[Math.floor(Math.random()*opts.length)];
        },'primary'),output,button('记下结果',()=>add(output.textContent))));
      }else if(page==='price'){
        const quantity=field('件数',1,'number'),price=field('单价（元）','','number'),off=field('减免（元）',0,'number');
        const sum=()=>{const v=Math.round((Number(quantity.value)*Number(price.value)-Number(off.value))*100);
          check(Number.isInteger(+quantity.value)&&+quantity.value>0&&+off.value>=0&&v>0,'请确认数量和单价');return v;};
        tools.append(stack(input,quantity,price,off,button('试算报价',()=>output.textContent='合计 ¥'+(sum()/100).toFixed(2)),output,
          button('存为报价单',()=>add(input.value,sum()),'primary')));
      }else if(['counter','inventory','ledger'].includes(page)){
        const money=page==='ledger',quantity=field(money?'金额（元）':'数量',1,'number');
        input.placeholder=money?'收支项目':page==='inventory'?'货品名称':'计数项目';
        const change=sign=>{const x=Number(quantity.value);check(x>0,'请填正数');return add(input.value,sign*(money?Math.round(x*100):x));};
        const totals=new Map();
        for(const r of rows)totals.set(r.text,(totals.get(r.text)||0)+r.value);
        const fmt=x=>money?'¥'+(x/100).toFixed(2):String(x);
        tools.append(box('wm-feature',small(money?'账面净额 · 不修改钱包':page==='inventory'?'在库总数':'总计'),
          title(fmt(rows.reduce((n,r)=>n+r.value,0)))),stack(input,quantity,row(button(money?'收入':'增加',()=>change(1),'primary'),
          button(money?'支出':'减少',()=>change(-1)))),...Array.from(totals,([key,v])=>row(box('wm-grow',title(key)),title(fmt(v)))));
      }else if(page==='poll'){
        if(report?.votes.length)tools.append(stack(title('居民投票 · 每人一票'),...report.votes.map(v=>row(txt(v.option),title(v.count+' 票')))));
        const choices=[...new Set([...s.options,...rows.map(r=>r.text)])];
        tools.append(stack(title('本机投票统计'),input,button('新增一票',()=>add(input.value,1))));
        for(const option of choices)tools.append(row(box('wm-grow',title(option)),button('投一票 · '+rows.filter(r=>r.text===option).length,()=>add(option,1))));
      }else if(page==='board'){
        if(report)tools.append(lifePanel(app,report));
        const post=el('textarea',{placeholder:'写下本局动态…',maxlength:280});
        tools.append(stack(post,button('发布到本应用',()=>add(post.value),'primary'),small('动态仅保存在本局。可选择转发给好友。')));
      }else if(page==='habits'){
        tools.append(stack(title('第 '+ph.day+' 天'),input,button('完成打卡',()=>add(input.value),'primary')));
      }else if(page==='calendar'){
        const wait=field('多少分钟后',30,'number');
        tools.append(stack(title('游戏时间 · '+ph.time),input,wait,button('添加提醒',()=>add(input.value,clock+Number(wait.value)),'primary')));
      }else tools.append(row(input,button('添加',()=>add(input.value),'primary')));
      const limit=view.limit||16;
      for(const r of rows.slice(0,limit)){
        const info=['price','ledger'].includes(page)?'¥'+(r.value/100).toFixed(2):['counter','inventory'].includes(page)?String(r.value):'';
        tools.append(stack(row(box('wm-grow',txt(r.text)),title(info)),row(small(page==='calendar'?date(r.value):date(r.at)),
          (s.pages.includes('contacts')||s.pages.includes('story'))&&button('转发',()=>pick([s.title,r.text,info].join(' · '))),
          button('移除',async()=>{if(await askConfirm('移除本条记录？',{title:'移除记录',danger:true}))await add('',0,r.id);}))));
      }
      if(rows.length>limit)tools.append(button('更早的记录',()=>{view.limit=limit+16;draw();}));
    }
    function date(n){return n==null?'时间待确认':'第'+(Math.floor(n/1440)+1)+'天 '+String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
    function download(specs){
      const blob=new Blob([JSON.stringify({format:'jinhe-wanxiang-1',apps:specs},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob);
      const link=el('a',{href:url,download:'万象应用_'+specs.length+'.jhapp.json'});link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
    }
    function bundle(specs,legacy,results){
      check(specs.every(valid),'应用包包含已隐藏人物');
      const approve=[...new Set(specs.flatMap(x=>x.needs))];
      results.replaceChildren(title('待安装 · '+specs.length+' 款'),
        small(legacy?'已识别原套件。使用内置适配版，旧网页脚本不执行。':'只包含应用配置，不带走其他聊天的记录。'),
        ...specs.map(s=>stack(line(s),small(s.needs.map(k=>grants[k]).join('、')),button('单独试用',()=>demo(s)))),
        row(button('导出套件',()=>download(specs)),button('全部安装',async()=>{
          if(!(await askConfirm('安装 '+specs.length+' 款应用，按各自清单授权？\n'+approve.map(k=>grants[k]).join('、'),{title:'批量安装应用'})))return;
          await run('bundle',{specs,approve});if(live()){view={tab:'mine'};await go('os7_store');}
        },'primary')));
    }
    function imports(){
      const file=el('input',{type:'file',accept:'.json,application/json'});
      const results=box('wm-list');
      file.onchange=async()=>{
        try{
          const f=file.files?.[0];
          check(f&&f.size<=2000000,'选择小于 2 MB 的应用包');
          const {unpack}=await import('../core/market_packages.js');
          const {specs,legacy}=await unpack(await f.text(),market.apps.map(a=>a.spec.title));
          if(!live()||!results.isConnected)return;
          bundle(specs,legacy,results);
        }catch(e){results.replaceChildren();warn(e);}
      };
      main.append(title('导入应用与套件'),small('支持万象配置和随项目提供的五款九号机应用。重名自动加序号。'),file,results);
    }
    function studio(){
      check(market.features.includes('studio'),'未启用工坊');
      const draft=view.draft;
      const studioMode=view.studioMode||(draft&&!draft.pages.includes('free')?'standard':'free');
      const idea=el('textarea',{placeholder:draft?'继续一句话魔改，例如增加排行榜、改赛博配色、加抽卡保底':'无限制输入任何想法！例如：赛博塔罗占卜 / 2048小游戏 / 修仙渡劫模拟器 / 暗巷私密任务盘 / 涂鸦画板 / 任意脑洞 App',maxlength:1200,value:view.idea||''});
      const progress=small(studioMode==='free'
        ?'无限制自由创造已开启：不受题材与类型限制，AI 或本地均可直接生成完整可玩交互 App（沙箱运行、自动存档、联动剧情）。'
        :'标准模块模式：组合九号机原生功能页、公式工作台或居民可参与的互动商街。');
      const key='jinhe.workbench:'+model.countyScope.key;
      const apply=d=>{
        check(valid(d),'方案包含本局隐藏人物');
        if(view.draft)view.undo=view.draft;
        view.draft=normalize(d);view.idea='';draw();
      };
      const renderLocal=()=>{
        check(draft||!idea.value.trim().includes('\n'),'多款应用请用「生成联动套件」，单款请写在一行。');
        apply(compileIdea(idea.value,view.draft,{forceFree:studioMode==='free'}));
      };
      const modeSel=select([['free','无限制自由创造（任意类 App）'],['standard','标准模块 / 居民互动商街']],studioMode);
      modeSel.onchange=()=>{view.studioMode=modeSel.value;draw();};
      const provider=select([['main','酒馆主模型'],['assistant','插件副手']],view.provider||'main');
      provider.onchange=()=>view.provider=provider.value;
      const ai=async()=>{
        check(idea.value.trim(),'先填入应用想法');
        if(!(await askConfirm('使用'+provider.selectedOptions[0].text+'以「'+modeSel.selectedOptions[0].text+'」设计应用？',{title:'AI 设计应用'})))return;
        const guard=generation;
        const task=new AbortController();
        const stop=button('停止本次制作',()=>{task.abort();progress.textContent='已停止接收方案，可继续编辑';stop.remove();});
        progress.after(stop);progress.textContent=studioMode==='free'?'正在全栈生成独立可玩 App 代码，请稍候…':'正在设计页面，等待模型返回…';
        const res=await api.appStore.design({provider:provider.value,mode:studioMode,idea:idea.value,base:view.draft,stamp,signal:task.signal});
        if(!live()||guard!==generation||task.signal.aborted)return;
        stop.remove();
        if(!res.ok){progress.textContent='原稿已保留';throw Error(res.error.message);}
        apply(res.data);
      };
      main.append(title(draft?'继续打磨 · '+draft.title:'无限制应用工坊 · 想做什么做什么'),idea,
        row(modeSel,provider),row(button(draft?'本地修改':'本地秒造',renderLocal,'primary'),button('AI 自由设计',ai,'primary'),button('给我灵感',()=>{
          const ideas=['「赛博塔罗占卜」深夜情感与运势三牌占卜，带翻牌动画和带入剧情','「霓虹霓虹连击」街机霓虹点击反应小游戏，30秒连击计分','「金河修仙渡劫器」摸鱼修仙境界突破与奇遇数值模拟器','「午夜涂鸦画板」支持换色粗细调节和自动保存的手绘涂鸦板','「私密约会任务盲盒」随机抽取双人互动挑战与完成打卡'];
          idea.value=ideas[Math.floor(Math.random()*ideas.length)];idea.dispatchEvent(new Event('input'));idea.focus();
        })),progress,small('自由应用 + '+Object.values(modules).map(([v])=>v).join(' · ')));
      idea.oninput=()=>{view.idea=idea.value;delete view.bundle;};
      if(!draft){
        main.append(stack(title('一键生成随身机原生 App（全权限可魔改，装完直上原生桌面分组）'),
          small('支持克隆/魔改随身机原生体验：直连 AI 图文、实时生图、读写全手机社交流、人物好感与立绘、MVU 变量控制台与顶栏推送！'),
          row(...NATIVE_APP_CLONE_PRESETS.map(p=>button(p.icon+' '+p.title,()=>{view.studioMode='free';apply(synthesizeNativeCloneApp(p.id));},p.id==='native_social_hub'?'primary':'')))));
        main.append(stack(title('任意类脑洞一键秒试（零消耗体验）'),
          row(
            button('赛博塔罗占卜',()=>{idea.value='「赛博塔罗占卜」深夜塔罗三牌占卜';view.studioMode='free';renderLocal();},'primary'),
            button('街机点击游戏',()=>{idea.value='「霓虹手速挑战」街机点击反应小游戏';view.studioMode='free';renderLocal();}),
            button('修仙模拟器',()=>{idea.value='「摸鱼修仙渡劫」数值养成模拟器';view.studioMode='free';renderLocal();}),
            button('自由涂鸦画板',()=>{idea.value='「随手涂鸦画板」彩色手绘涂鸦板';view.studioMode='free';renderLocal();}),
          )));
        const results=box('wm-list');
        const makeSuite=()=>{
          results.replaceChildren();
          const specs=compileSuite(idea.value,'本局-'+uid().slice(-8));
          bundle(specs,false,results);view.bundle=specs;
        };
        if(view.bundle)bundle(view.bundle,false,results);
        main.append(stack(title('多款应用一起做'),small('每行一款，最多 8 款。自动创建共用频道，记录由你逐条选择共享。'),
          row(button('填入示例',()=>{
            idea.value='「车队报名」登记表，栏目：昵称、人数#、费用#\n「路线商量」社区、投票和地图\n「活动经费」收支和分摊';
            view.idea=idea.value;delete view.bundle;results.replaceChildren();idea.focus();
          }),button('生成联动套件',makeSuite)),results));
        idea.addEventListener('input',()=>results.replaceChildren());
        main.append(button('从最近剧情找应用',async()=>{
          const result=await api.phone.dispatch({type:'market-ideas',stamp});
          if(!live())return;
          check(result.ok,result.error?.message);
          if(!result.data.length)progress.textContent='最近剧情里没有明确提到应用名。可以自己描述想法。';
          for(const text of result.data)main.append(button(text,()=>{idea.value='制作「'+text+'」应用';idea.dispatchEvent(new Event('input'));idea.focus();}));
        }));
        const saved=localStorage.getItem(key);
        if(saved&&valid(saved))main.append(button('继续上次草稿',()=>apply(readDesign(saved))));
        const templates=select(catalog.map((x,i)=>[String(i),x.title]).filter(valid));
        main.append(box('wx-prompt',box('wx-miniart',printArt('奶茶',0,true)),box('wm-grow',title('让居民一起用'),small('选一个开头，再用自己的话改。'),
          button('试做摄影社',()=>{idea.value='「追光社」互动空间，紫色，社区；布局：海报；操作：社团、建社、召集、加入；接力：发起方:确认、参与者:到场、发起方:合影；项目：天台夜拍=0×6/人像|风景，河边约拍=0×5/日落|夜景';renderLocal();},'primary'),
          button('试做茶饮店',()=>{idea.value='「春日茶局」奶茶店，商街开店、投票、社区；选项：少糖、原味';renderLocal();},'primary'))));
        main.append(stack(title('做一个带公式的工作台'),button('填入维修流程',()=>{
          idea.value='「晴川工坊」工作台；表头：工单、件数:数量、单价:金额；公式：应收=件数*单价；步骤：待修、维修中、交付；预警：应收>100';
          idea.dispatchEvent(new Event('input'));idea.focus();
        }),small('多表关联、多个公式和条件预警可用 AI 设计，生成后先试用。')));
        main.append(stack(title('从现成应用改起'),templates,button('使用模板',()=>apply(catalog[+templates.value]))));
        return;
      }
      const name=field('应用名称',draft.title),icon=field('图标',draft.icon),summary=field('简介',draft.summary);
      const palette=select(Object.keys(themes).map((k,i)=>[k,['湖绿','墨蓝','暖橘','莓果','海蓝','夜紫'][i]]),draft.theme);
      const opts=field('选项，用逗号隔开',draft.options.join('，'));
      const html=el('textarea',{value:draft.html||'',rows:6,maxlength:3600,placeholder:'网页正文'});
      const freeHtml=el('textarea',{value:draft.freeApp?.html||'',rows:5,placeholder:'自由应用 HTML'});
      const freeCss=el('textarea',{value:draft.freeApp?.css||'',rows:4,placeholder:'自由应用 CSS'});
      const freeJs=el('textarea',{value:draft.freeApp?.js||'',rows:6,placeholder:'自由应用 JS（可用 window.JinheApp.saveState/onState/sendToStory/toast）'});
      const columns=field('栏目名用逗号隔开',draft.fields.join('，'));
      const venue=field('绑定地点（可选）',draft.venue),channel=field('共享频道（可选）',draft.channel);
      const nativeGroupSel=select(Object.entries(NATIVE_GROUPS),draft.nativeGroup||'mine');
      const currentPerms=new Set([...(draft.needs||['local']),...(draft.permissions||[])]);
      const read=()=>normalize({...draft,html:html.value||undefined,
        freeApp:draft.pages.includes('free')?{html:freeHtml.value,css:freeCss.value,js:freeJs.value}:undefined,
        permissions:[...currentPerms],nativeGroup:nativeGroupSel.value,
        fields:draft.pages.includes('form')?columns.value.split(/[,，、]/).map(v=>v.trim()):undefined,title:name.value,icon:icon.value,summary:summary.value,theme:palette.value,
        options:opts.value.split(/[,，、]/),venue:venue.value,channel:channel.value});
      const permBox=box('wm-row');
      for(const [pk,plabel] of Object.entries(grants)){
        if(pk==='local')continue;
        const on=currentPerms.has(pk);
        const missingCap=!allowed({needs:[pk]},market.features).length;
        if(!missingCap)continue;
        permBox.append(button((on?'✓ ':'＋ ')+plabel,()=>{
          const next=new Set(currentPerms);
          if(next.has(pk))next.delete(pk);else next.add(pk);
          apply({...read(),permissions:[...next]});
        },on?'primary':''));
      }
      const permPanel=stack(
        row(title('全权限自由开放（点击开关）'),button('一键全开权限',()=>{
          const avail=Object.keys(grants).filter(k=>!allowed({needs:[k]},market.features).length);
          apply({...read(),permissions:avail});
        },'primary')),
        small('自由勾选本应用可用的随身机高级能力（AI 生成 / 生图 / 全手机社交流 / 人物立绘 / MVU 变量 / 微聊 / 通知 / 原生桌面挂载）。'),
        permBox,
        row(small('随身机原生桌面挂载分组：'),nativeGroupSel)
      );
      nativeGroupSel.onchange=()=>apply(read());
      const pagebox=row();
      for(const [k,[label]] of Object.entries(modules)){
        const index=draft.pages.indexOf(k);
        const pages=index>=0?draft.pages.filter(p=>p!==k):[...draft.pages,k];
        pagebox.append(button((index>=0?(index+1)+' · ':'＋')+label,()=>{const before=read();apply({...before,
          scene:before.scene||(pages.includes('play')?compileIdea('互动空间').scene:undefined),
          freeApp:before.freeApp||(pages.includes('free')?synthesizeLocalFreeApp(before.title,before.title):undefined),
          pages,summary:'',fields:before.fields.length?before.fields:undefined});},index>=0?'primary':''));
      }
      const advanced=el('details',{},[el('summary',{text:'编辑应用配置 · JSON'})]);
      const src=el('textarea',{value:JSON.stringify(draft,null,2),rows:10,maxlength:120000});
      advanced.append(src,button('校验并应用',()=>apply(readDesign(src.value))));
      const save=()=>{const spec=read();check(valid(spec),'不可保存隐藏人物');localStorage.setItem(key,JSON.stringify(spec));progress.textContent='本局草稿已保存';};
      const freeEditor=draft.pages.includes('free')?el('details',{},[
        el('summary',{text:'自由应用源码微调（HTML / CSS / JS）'}),
        small('可直接手改，或直接在最上方输入一句话点「AI 自由设计」让模型自动改版。'),
        freeHtml,freeCss,freeJs
      ]):null;
      main.append(stack(line(draft),row(name,icon),summary,palette,title('实际功能 · '+draft.pages.map(p=>modules[p][0]).join('、')),small('点击增减，按选择顺序排列；包含「自由应用」即不受品类和交互限制。'),pagebox,
        permPanel,
        freeEditor,
        draft.scene&&stack(title('居民也能参与 · '+draft.scene.layout),small(draft.scene.mode+' · 平台 '+draft.scene.fee+'% · 每件配送 ¥'+draft.scene.delivery),txt([draft.scene.open,draft.scene.post,draft.scene.join,...draft.scene.steps.map(([who,verb])=>who+' '+verb),'评价'].join(' → ')),
          row(...['橱窗','海报','清单'].map(layout=>button(layout,()=>apply({...read(),scene:{...draft.scene,layout}}),draft.scene.layout===layout?'primary':''))),
          box('wx-shelf',...draft.scene.entries.map(([n,p,q],i)=>box('wx-draft',printArt(n,i),title(n),small((p?'¥'+p:'免费')+' · 余 '+q)))),
          small('用本地修改可以写「接力：发起方:审核、参与者:签到」或「项目：夜跑=0×8/东门|西门」。结算可选商品、二手、服务、预约、悬赏、拼单、订阅。例「结算：商品；抽成：5；配送费：3」。')),
        draft.pages.includes('web')&&stack(title('网页正文'),html,small('支持 h1、p、details 等无属性排版标签。可用 {{记录数}}、{{预警数}}、{{净额}}、{{票数}}、{{库存}}。')),
        ...(draft.tables||[]).map(t=>stack(title(t.name),txt(t.cols.join(' · ')),
          ...(t.calc||[]).map(([k,op,...args])=>small(k+' = '+op+'（'+args.join('、')+'）')),
          t.steps?.length&&small(t.steps.join(' → ')),t.alert&&small(t.alert.join(' ')))),
        draft.pages.includes('form')&&stack(small('栏目名用逗号隔开，数字栏目末尾加 # 就能合计。最多 8 栏。'),columns),
        draft.pages.some(p=>['poll','wheel'].includes(p))&&opts,venue,draft.pages.includes('exchange')&&channel,
        small('将申请 '+draft.needs.map(k=>grants[k]).join('、')),advanced,
        row(button('试用',()=>{view.draft=read();demo(view.draft);}),button('存草稿',save),
          view.undo&&button('撤回修改',()=>apply(view.undo)),button('导出',()=>download([read()]))),
        view.id&&button('另存为新应用',()=>install(read())),
        button(view.id?'确认更新':'安装到本局',()=>install(read(),view.id?'update':'install',view.id),'primary')));
      for(const input of [name,icon,summary,palette,opts,venue,channel,columns,html,freeHtml,freeCss,freeJs])input.addEventListener('input',()=>{
        try{if(name.value.trim())view.draft=read();}catch{/* Validate the finished value on apply. */}
      });
    }
    function draw(){
      generation++;
      error.hidden=true;
      main.replaceChildren();
      body.querySelector('.wm-nav')?.remove();
      if(current)execute(current,false);
      else if(view.tab==='trial')execute(view.sample,true);
      else {shop();body.append(nav());}
      if(!current&&view.tab!=='trial')body.classList.remove('wx-app');
      body.scrollTop=0;
    }
    draw();return screen;
  }
  return {render,reset,back};
}
