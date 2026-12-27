import {printArt} from './market_art.js';
import {kindOf} from '../core/market_goods.js';

const palette=['#ffe8bc','#dbefde','#fce0da','#e5e0fb','#d8ecff','#ffebdf'];
export function appCover(spec,place,action,{box,el,small},compact=false){
  const first=spec.scene?.entries[0][0]||spec.title;
  const headline=box('wx-type',small((place||'金河县').split('·').at(-1).slice(0,11)+' / '+(spec.scene?.noun||spec.category)),
    el('h2',{text:spec.title}),small(spec.summary.length>30?spec.summary.slice(0,29)+"…":spec.summary));
  const hero=box('wx-cover'+(compact?' wx-mini':''),headline,box('wx-sketch',printArt(first,0,true)),action);
  hero.dataset.kind=kindOf(first);hero.dataset.style=spec.scene?.layout||'';
  return hero;
}
export function renderScene({ui,app,view,draw,report,trial,market,action,publish,check,people}){
  const {title,small,button,row,box,stack,txt,el}=ui;
  const {spec}=app,d=spec.scene,city=report?.scene,preview=!city;
  const name=id=>id==='me'?'我':people.find(p=>p.id===id)?.name||'本地居民';
  const screen=box('wx-street'),state=view.street||={tab:'精选'};
  const switchTo=(tab,extra={})=>{view.street={tab,...extra};draw();};
  const all=city?city.items:d.entries.map(([name,price,left,choices],i)=>({id:i+1,name,price:d.mode==='拼单'?price/left:price,left,choices,index:i,seller:'example'}));
  const tab=state.tab,mine='我的'+d.noun;
  const shopName=id=>preview?spec.title:name(id)+'的'+d.noun;
  const listing=all.filter(x=>x.active!==false&&(!state.shop||x.seller===state.shop));
  const detail=all.find(x=>x.id===state.item&&x.active!==false);
  const money=n=>el('strong',{className:'wx-money',text:n?'¥'+n:'免费'});
  const art=item=>{
    const tile=box('wx-picture',printArt(item.name,item.index));tile.style.setProperty('--wx-paper',palette[item.index%palette.length]);return tile;
  };
  const path=d.steps.map(([role,verb])=>role+' '+verb).join(' → ');
  const score=o=>o.count?'★ '+(o.stars/o.count).toFixed(1):'暂无评价';
  const op=(label,what,payload={},to=tab,cls='')=>button(label,()=>{
    if(what==='post'||what==='refill'){
      const index=payload.index??all.find(i=>i.id===payload.item)?.index;
      const [name,price,qty]=d.entries[index];
      const cost=(d.mode==='悬赏'?price:['商品','二手'].includes(d.mode)?Math.ceil(price*.55):0)*qty;
      if(cost&&!confirm(name+' × '+qty+'，从角色钱包支付 ¥'+cost+(d.mode==='悬赏'?' 预存赏金，未使用部分下架退回。':' 进货，未售库存下架不折现。')))return;
    }
    if(what==='next'&&d.mode==='预约'&&payload.step===d.steps.length-1){
      const r=runs.find(x=>x.id===payload.run);
      if(!confirm('确认履约，从角色钱包支付尾款 ¥'+(r.total-r.held)+'？'))return;
    }
    if(what==='renew'&&payload.enabled&&!confirm('授权每30个游戏日从角色钱包扣 ¥'+runs.find(x=>x.id===payload.run).total+'，最多续3期。可随时关闭。'))return;
    return action({op:what,...payload},to);
  },cls);
  const runs=city?.runs.filter(r=>[r.guest,r.owner].includes('me'))||[];
  if(city&&!detail){
    screen.append(box('wx-strip',...['精选','口碑榜','进度',mine].map(k=>button(k,()=>switchTo(k),tab===k?'wx-selected':''))),
      row(small('钱包 ¥'+city.cash+' · '+d.mode+' · 平台 '+d.fee+'%'+(d.delivery?' · 配送 ¥'+d.delivery+'/件':'')),runs.some(r=>r.status==='进行中'&&r.next==='me')&&button('有待办',()=>switchTo('进度'))));
  }
  if(detail){
    const item=detail;
    const total=item.price*state.amount;
    screen.append(row(button('‹ 返回',()=>switchTo(tab)),small(shopName(item.seller))),
      box('wx-detail',art(item),box('wx-copy',
        row(box('wm-grow',title(item.name)),money(item.price)),small((d.mode==='拼单'?'每人分摊 · ':d.mode==='悬赏'?'可领取的任务赏金 · ':'')+'剩余 '+item.left+'　·　'+path),
        row(...item.choices.map(c=>button(c,()=>{state.option=c;draw();},state.option===c?'primary':''))),
        row(box('wm-grow',title('数量')),button('−',()=>{state.amount=Math.max(1,state.amount-1);draw();}),title(String(state.amount)),
          button('＋',()=>{state.amount=Math.min(Math.max(1,item.left),['拼单','订阅'].includes(d.mode)?1:9,state.amount+1);draw();})))) );
    const join=async()=>{
      check(item.left>=state.amount,'余量不足');
      if(preview){state.receipt=true;draw();return;}
      const deposit=d.mode==='预约'?Math.ceil(total*.3):total;
      const terms=d.mode==='悬赏'?'完成后领赏 ¥'+(total-Math.floor(total*d.fee/100))+'，无需付款。':'角色钱包支付 ¥'+deposit+'，履约前撤销原路退款。'+(d.mode==='预约'?'确认后另付尾款 ¥'+(total-deposit):d.mode==='拼单'?'拼满再履约。':d.mode==='订阅'?'30 天一期，默认不续费。':'');
      if(!confirm(d.join+'「'+item.name+'」 · '+state.option+' × '+state.amount+'？'+terms))return;
      await action({op:'join',item:item.id,qty:state.amount,variant:state.option,expected:total},'进度');
    };
    if(state.receipt)screen.replaceChildren(box('wx-bill',title('试用成功 · 未扣款'),txt(item.name+' · '+state.option+' × '+state.amount),money(total),txt(path),button('继续逛',()=>switchTo('精选'))));
    else if(item.seller==='me')screen.append(button('管理'+d.noun,()=>switchTo(mine)));
    else screen.append(box('wx-checkout',box('wm-grow',small('合计'),money(total)),button((preview?'模拟':'确认')+d.join,join,'primary')));
    return screen;
  }
  if(tab==='精选'||!city){
    if(!preview&&d.mode==='拼单')screen.append(small('标价为每人分摊额，拼满后开始履约。'));
    if(preview)screen.append(box('wx-invite',row(box('wm-grow',title(trial?'试用 · '+d.join:'互动预览'),small(trial?'体验一次操作，不占名额':market.economy?'发布后使用角色钱包 · '+d.mode+' · 平台 '+d.fee+'%。':'当前卡仅支持预览。')),
      !trial&&market.economy&&button('在县城发布',publish,'primary'))));
    if(state.shop)screen.append(row(title(shopName(state.shop)),button('查看全部',()=>switchTo('精选'))));
    if(city&&!listing.length)screen.append(stack(title('等第一位发起人'),small('游戏时间推进后，已结识的居民全天都能参与。'),button('去'+mine,()=>switchTo(mine),'primary')));
    const filters=['推荐','价格低','最热门','有余量'];
    const order=state.sort||filters[0];
    if(listing.length){
      screen.append(box('wx-filters',...filters.map(x=>button(x,()=>{state.sort=x;draw();},order===x?'wx-selected':''))));
      if(order==='价格低')listing.sort((a,b)=>a.price-b.price);
      else if(order==='最热门')listing.sort((a,b)=>(b.sold||0)-(a.sold||0));
      else if(order==='有余量')listing.splice(0,listing.length,...listing.filter(x=>x.left>0));
      const shelf=box('wx-shelf');shelf.dataset.style=d.layout;
      for(const item of listing){
        const card=button('',()=>{state.item=item.id;state.amount=1;state.option=item.choices[0];draw();},'wx-product');
        card.setAttribute('aria-label','查看 '+item.name+' '+shopName(item.seller));
        const pic=art(item);
        if(item.left===0||item.sold||item===listing[0])pic.append(box('wx-seal',small(!item.left?'已满':item.sold?'完成 '+item.sold:'精选')));
        card.replaceChildren(pic,box('wx-caption',title(item.name),small(preview?item.choices.join(' / '):shopName(item.seller)),row(box('wm-grow',money(item.price)),box('wx-plus',txt('＋')))));
        shelf.append(card);
      }
      screen.append(shelf);
      if(!listing.length)screen.append(small('暂无余量'));
    }
  }else if(tab==='口碑榜'){
    const rank=x=>((x.stars+7)/(x.count+2))*10+Math.log1p(x.done);
    for(const [i,x] of [...city.spaces].sort((a,b)=>rank(b)-rank(a)).entries()){
      screen.append(stack(row(title('#'+(i+1)+'  '+shopName(x.actor)),small(score(x))),row(box('wm-grow',small('完成 '+x.done+' 次 · 收到 ¥'+x.volume)),button('去看看',()=>switchTo('精选',{shop:x.actor})))));
    }
    if(!city.spaces.length)screen.append(small('还没有人入驻'));
  }else if(tab==='进度'){
    if(!runs.length)screen.append(stack(title('还没参与项目'),button('去发现',()=>switchTo('精选'))));
    for(const r of runs.sort((a,b)=>Number(b.status==='进行中')-Number(a.status==='进行中'))){
      const active=r.status==='进行中',step=d.steps[r.step],payload={run:r.id,step:r.step};
      const line=stack(row(box('wm-grow',title(r.name+' · '+r.variant+' × '+r.qty)),money(r.total)),
        small(name(r.owner)+' → '+name(r.guest)+'　'+(active?'等'+name(r.next)+step[1]:r.status+(r.rating?' · ★ '+r.rating:''))),
        box('wx-dots',...d.steps.map(([,label],i)=>box('wx-dot'+(i<r.step?' passed':active&&i===r.step?' now':''),small(label)))));
      if(active)line.append(small('每一步限时 18 个游戏小时，超时撤销。'),
        row(d.mode==='拼单'&&!r.formed?small('等待拼满'):r.next==='me'&&op(step[1],'next',payload,tab,'primary'),button('撤销参与',()=>confirm('撤销后将原路退款并归还名额，确定吗？')&&action({op:'cancel',...payload},tab))));
      if(active)line.append(small('已托管 ¥'+r.held+(r.total>r.held?' · 尾款 ¥'+(r.total-r.held):'')));
      if(r.share)line.append(small('实收 ¥'+r.share.net+' · 配送 ¥'+r.share.shipping+' · 平台 ¥'+r.share.cut));
      if(r.nextDay&&r.guest==='me')line.append(row(small('第'+r.nextDay+'天到期 · 自动续费 '+(r.auto||0)+' 期'),
        (!r.enrolled||r.auto>0)&&op(r.auto?'关闭续费':'开启续费','renew',{run:r.id,enabled:!r.auto})));
      if(r.status==='待评价'&&r.guest==='me')line.append(row(...[1,2,3,4,5].map(stars=>op('★'+stars,'rate',{...payload,stars}))));
      screen.append(line);
    }
  }else{
    const me=city.spaces.find(x=>x.actor==='me');
    if(me)screen.append(box('wx-invite',title('我的经营 · ¥'+(city.mySales+city.fees-city.myCost)),small('销售 ¥'+city.mySales+' + 平台 ¥'+city.fees+' − 进货 ¥'+city.myCost)));
    if(!me)screen.append(stack(title('发起自己的'+d.noun),txt(path),small('发布后，居民会根据价格、口碑和兴趣选择。'),op(d.open,'open',{},mine,'primary')));
    else{
      screen.append(row(title(score(me)),small('已完成 '+me.done+' 次，收到 ¥'+me.volume)));
      d.entries.forEach(([label,base,cap],index)=>{
        const item=all.find(i=>i.index===index&&i.seller==='me');
        const line=stack(row(box('wm-grow',title(label)),money(item?.price??base)));
        if(!item||item.left===0){
          if(['商品','二手'].includes(d.mode))line.append(small('进货 ¥'+Math.ceil(base*.55)+' × '+cap+' · 合计 ¥'+(Math.ceil(base*.55)*cap)));
          if(d.mode==='悬赏')line.append(small('需预存赏金 ¥'+(base*cap)));
        }
        if(!item)line.append(row(small('容量 '+cap),op(d.post,'post',{index},mine,'primary')));
        else{
          const arg={item:item.id};
          line.append(small('剩余 '+item.left+' · 完成 '+item.sold),row(
            op(item.active?'暂停':'恢复','toggle',arg),d.mode!=='二手'&&!item.left&&op('补充','refill',arg),
            !['悬赏','订阅','拼单'].includes(d.mode)&&base>0&&op('降价','adjust',{...arg,delta:-1}),!['悬赏','订阅','拼单'].includes(d.mode)&&base>0&&op('涨价','adjust',{...arg,delta:1})));
        }
        screen.append(line);
      });
    }
  }
  return screen;
}
