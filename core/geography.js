// 两个查看器共享的地名、分层与跳转规则。无宿主依赖，离线版由同步脚本内嵌。
export function periodOf(a, v) {
  return a.geography.periods.find(p => p.key === v);
}
export function mapEditions(a) {
  return [['auto','随世界卷'], ['2','古代 · 金河县'], ...a.geography.periods.map(p => [p.key,p.label]), ['1','现代 · 江岚省'], ['0','废土 · 2169']];
}
export function editionKey(volume, choice) {
  return choice === 'auto' ? volume : /^\d+$/.test(choice) ? Number(choice) : choice;
}
export function mapStory(a, v) {
  return periodOf(a,v)?.story || a.worldNames?.[v]?.[4] || '';
}
export function modernMap(a, v) {
  return a.geography.modern.includes(v);
}

export function mapLayers(a, v) {
  if (periodOf(a,v)) return ['overview',...periodOf(a,v).layers];
  const layers = ['overview', 'planet', 'world'];
  if (v === 0) return [...layers, 'surface', 'underground'];
  if (modernMap(a, v)) layers.push('region', 'prefecture', 'territory');
  return [...layers, 'county'];
}

export function nodesForMap(a, layer, v) {
  if (!mapLayers(a, v).includes(layer)) return [];
  if (layer === 'world' && (modernMap(a,v) || periodOf(a,v) || [2,5,6,8].includes(v))) {
    return a.geography.macro.map(({id,x,y,lx,ly,lon,lat}) => ({id,x,y,lx,ly,lon,lat,name:mapName(a,layer,{id},v)}));
  }
  if (layer === 'world' && v!==0) return a.world.map(n=>{
    const {x,y,lx,ly,lon,lat}=a.geography.macro.find(t=>t.id===n.id);
    return {id:n.id,x,y,lx,ly,lon,lat,name:mapName(a,layer,n,v)};
  });
  if (layer !== 'county') return a[layer] || [];
  if (modernMap(a, v)) return a.places;
  return a.places.filter(n => a.placeNames[n.id]?.[v]);
}

export function mapName(a, layer, n, v) {
  if (layer === 'overview') {
    if (modernMap(a,v)) return n.name;
    if (periodOf(a,v)) return n[v] || n.land;
    return [0,7,9,11].includes(v) ? n.land : n.ancient;
  }
  if (layer === 'world' && (modernMap(a,v) || periodOf(a,v))) {
    const region = a.geography.macro.find(p => p.id === n.id);
    return modernMap(a,v) ? region.name : region[v] || '';
  }
  if (layer === 'world' && !a.geography.anchors[n.id]) return a.geography.macro.find(p => p.id === n.id)?.ancient || '';
  if (layer === 'world' || (layer === 'planet' && n.id === 'jinhe')) {
    const id = layer === 'planet' ? 'rusttown' : n.id;
    return a.geography.anchors[id].periodNames[v] || a.geography.anchors[id].names[v];
  }
  if (layer === 'county' && !modernMap(a, v)) return a.placeNames[n.id]?.[v] || '';
  return n.name;
}

export function mapKeywords(a, layer, n, v, label, zone) {
  if (layer === 'overview') return [label,n.land,...(modernMap(a,v) ? [...n.aliases,...(a.geography.searchOnly[n.id] || [])] : [])];
  if (layer === 'world') {
    const anchor = a.geography.anchors[n.id];
    const region = a.geography.macro.find(p => p.id === n.id);
    return [label, anchor?.land, ...(modernMap(a,v) ? [...region.aliases, ...(a.geography.searchOnly[n.id] || [])] : [])];
  }
  if (layer === 'county' && !modernMap(a,v)) return [label, zone];
  return [label, zone, n.id, n.region, n.cargo, ...(n.aliases || [])];
}

export function mapInfo(a, layer, n, v) {
  if (layer === 'overview') {
    const where = n.id==='globe_ru' ? '欧亚大陆北部' : n.id==='globe_home' ? '华夏腹地' : n.dest !== '-' ? '东亚及近海' : n.land;
    return [where + ' · 地域示意', modernMap(a,v) ? n.about : n.id === 'globe_home' ? mapStory(a,v) : '此处标注的是本卷的地域称呼，海岸与国界经过合并。', modernMap(a,v) && n.aliases.length ? (n.id === 'globe_home' ? '本地称呼　' : '相关地名　') + n.aliases.join(' / ') : ''];
  }
  if (layer === 'world') {
    const p = a.geography.anchors[n.id];
    const region = a.geography.macro.find(p => p.id === n.id);
    if (modernMap(a,v)) return [region.city + ' · 地域合并示意',region.about];
    const period = periodOf(a,v);
    if (period) return [period.label, n.id === 'rusttown' ? '金河拟设　'+period.story : '按时代习惯标记地域，边界为架空示意。', '史实参照　'+period.context];
    if (!p) return ['历史地域 · 拟称', '本卷的山川与行路方位，疆界随故事而定。'];
    if (v === 0) return ['执火者 · 2169', n.id === 'rusttown' ? a.worldNames[v][4] : '旧地图上的方位由锈镇向外计算。'];
    return [p.land + ' · ' + a.worldNames[v][1], n.id === 'rusttown' ? a.worldNames[v][4] : '切换世界卷可对照同一地理位置。'];
  }
  if (layer === 'county') {
    const z = a.areaNames[n.zone]?.[v] || a.zones[n.zone];
    const loc = a.territory.find(t => t.zone === n.zone);
    if (periodOf(a,v)) return [z + ' · ' + periodOf(a,v).from + ' 年拟设',a.historicalNotes[v]?.[n.id] || mapStory(a,v)];
    if (!modernMap(a,v)) return [z + ' · 平行设定', mapStory(a,v)];
    return loc ? [loc.name + ' · ' + z, loc.about] : [z, n.about || ''];
  }
  return [n.kind, n.about, n.travel || (periodOf(a,v) ? '史实参照　'+periodOf(a,v).context : '')];
}

export function mapLinks(a, layer, n, v) {
  const modern = modernMap(a,v);
  const home = v === 3 ? 'university_town_gate' : v === 2 || v === 8 ? 'xihe_dyke' : 'night_market';
  if (layer === 'overview') {
    const dest=nodesForMap(a,'world',v).find(p=>p.id===n.dest);
    return [...(dest ? [['world',dest.id,v===0?'看废土势力图':'查看东亚']] : []),['planet','jinhe','查看远洋航线']];
  }
  if (layer === 'planet' && n.id === 'jinhe') return [['world','rusttown',v===0?'看废土势力图':'查看东亚']];
  if (layer === 'world' && n.id === 'rusttown') {
    if (periodOf(a,v)) return [['period','rep_jx','进江岚交通图'],['county','high_speed_rail','到金河火车站']];
    if (v === 0) return [['surface','town_hall','进锈镇地表']];
    return [...(modern ? [['region','cz','进江岚省']] : []), ['county',home,modern ? '直达街巷' : '查看本卷地点']];
  }
  if (layer === 'period' && n.id === 'rep_jx') return [['county','high_speed_rail','进金河县']];
  if (layer === 'region' && ['cz','jx'].includes(n.id)) return [['prefecture','jh','进澄州市域']];
  if (layer === 'region' && n.id === 'ha') return [['planet','tide','去潮生港']];
  if (layer === 'prefecture' && n.id === 'jh') return [['territory','jh_old','进金河市域']];
  if (layer === 'territory') return n.parent ? [['territory',n.parent,'返回所属镇']] : [['county',n.target,'看' + a.zones[n.zone],n.zone]];
  if (layer === 'county' && modern) return [['territory','jh_' + n.zone,'查看所属片区']];
  return [];
}

// 用同一组坐标生成省域、地市与县域的线路，两端分别绘制。
export function mapLines(a, layer) {
  const chart = a.cartography[layer];
  const coords = new Map(a[layer].map(n => [n.id, [n.x, n.y]]));
  const path = names => 'M' + names.split(' ').map(id => coords.get(id).join(' ')).join('L');
  return [
    ...chart.water.flatMap((d,i) => [[d,'#578e90',i ? 4 : 9],[d,'#9ac8bf',i ? 3 : 7]]),
    ...chart.road.flatMap(line => [[path(line),'#fff6d9',3.6],[path(line),'#b17c4c',1.35]]),
    ...chart.rail.flatMap(line => [[path(line),'#faf0d4',5],[path(line),'#425e59',3],[path(line),'#f9edcd',1.2,'5 3']]),
  ];
}

// 以 640 × 320 为本地示意图坐标，使用固定种子的等高线，缩放时不会漂移。
export function drawTerrain(a, layer, v, draw, opts = {}) {
  if (earthView(layer,v)) return drawEarth(a,layer,v,draw,opts);
  const modern = modernMap(a,v), ruin = v === 0, city = layer === 'county';
  const bg = modern ? '#f6f3df' : ruin ? '#263f42' : '#e7d6b3';
  const sea = modern ? '#97cdd4' : ruin ? '#152d37' : '#93afa2';
  const ink = ruin ? '#e0c596' : modern ? '#39685e' : '#79563d';
  let seed = 482;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const path = (d,stroke,width,dash='',fill='none',opacity=1) => draw('path',{d,stroke,'stroke-width':width,fill,opacity,'stroke-linejoin':'round','stroke-linecap':'round','stroke-dasharray':dash});
  const box = (x,y,width,height,fill,opacity=1) => draw('rect',{x,y,width,height,fill,opacity});
  const title = (x,y,text,size=8,color=ink) => draw('text',{x,y,text,fill:color,'font-size':size,'letter-spacing':1,'text-anchor':'middle','font-family':'KaiTi,serif','paint-order':'stroke',stroke:bg,'stroke-width':1.6});
  const water = (d,width) => {path(d,'#518990',width+1);path(d,sea,width);path(d,'#fff',.6,'','none',.5)};
  const way = (d,w=3) => {path(d,ruin?'#86775b':'#cfbb93',w+1);path(d,ruin?'#d7c9a8':'#fffef0',w)};
  function hills(cx,cy,rx,ry) {
    const shift = rnd()*6;
    for(let i=9;i>0;i--){
      let d='';
      for(let j=0;j<64;j++){
        const t=j*Math.PI/32, r=(i/8)*(.9+.09*Math.sin(t*5+shift)+.07*Math.cos(t*8)+.07*Math.sin(t*13+shift)+rnd()*.04);
        d+=(j?'L':'M')+(cx+rx*r*Math.cos(t)).toFixed(1)+' '+(cy+ry*r*Math.sin(t)-rx*r*.14*Math.cos(t)).toFixed(1);
      }
      path(d+'Z',ruin?'#d1b284':'#508369',.4,'',ruin?'#936342':modern?'#6fae80':'#7c9265',.16);
    }
    if(!modern) for(let j=0;j<10;j++){
      const x=cx+(rnd()-.5)*rx,y=cy+(rnd()-.5)*ry;
      path('M'+x+' '+y+'l5 -8 6 8 -5 -3Z',ink,.5,'',ink,.5);
    }
  }
  box(0,0,640,320,bg);
  const chart = a.cartography[layer];
  if (layer==='world') {
    const coast='M481 -4 Q493 28 522 33L548 25L582 62L555 93L528 96L548 116L569 123L563 161L541 168L532 130L506 108L493 127L481 118L496 147L470 167L506 207L481 213L499 237L479 251L469 289L416 299L395 287L382 306L325 312L308 330H660V-4Z';
    path(coast,'#bed9cc',12,'',sea);path(coast,'#f5f3dc',3,'',sea);path(coast,'#608f8f',.7,'',sea);
    for(const d of ['M624 155l-3 24 -11 -4 -4 -10Z','M609 180l9 9 -7 24 -20 13 -6 14 -8 -7 16 -22 11 -4Z','M582 244l-8 12 -6 -8 6 -7Z','M590 236l9 -8 -2 9Z','M501 270l7 6 -5 17 -5 -5Z'])path(d,'#65938e',1,'',bg);
    for(let i=0;i<60;i++)box(525+rnd()*115,192+rnd()*125,2+rnd()*9,.65,'#fff',.35);
    for(const pt of [[66,12,115,42],[68,126,87,34],[39,239,100,58],[162,192,65,27],[217,252,52,22],[318,238,65,21],[455,51,68,30],[401,117,44,20],[230,23,52,24]]) hills(...pt);
    for(const d of ['M126 0Q156 69 111 101L113 181Q150 219 101 276','M240 0L247 72L203 130L220 198L183 248L191 325','M367 0Q305 81 378 137L360 204L408 276L395 287','M8 152L216 132Q298 149 363 126L481 118','M77 222L172 224L195 231L298 203L399 174L489 189','M119 275L194 264L281 250L371 253L470 230'])path(d,ink,.62,'2 3','none',.46);
    water('M40 136Q96 145 143 102T195 74C202 113 270 105 272 133S303 155 315 175C347 200 380 162 405 181S464 178 491 206',4);
    water('M56 228Q146 164 193 207T250 210Q282 192 316 218T380 218Q425 189 484 222',2.3);
    water('M272 302Q337 243 375 308',2);
    if (ruin) {
      draw('circle',{cx:145,cy:252,r:47,fill:'#b25539',opacity:.45});
      title(254,251,'灰环南沿');
    }
    path('M195 74L315 175L410 215L458 118',ink,1.15,'4 3');
    title(396,169,'金 水 河',8);title(548,276,'东 部 海 域',9,'#346a80');
  } else if (chart) {
    if(layer==='region'||layer==='period'){
      path('M540 -4Q604 46 563 96T569 221Q526 252 520 330H660V-5Z','#668e83',1,'',sea);
      path('M585 209l19 3 -6 14 -8 -4Z M567 263l13 8 -3 5 -10 -4Z','#739873',.8,'','#c4d9ad');
    }
    for(const pt of chart.hills)hills(...pt);
    for(const d of ['M170 -5Q202 50 156 130T148 335','M376 -4L352 95L397 155L345 238L381 330','M19 218L175 184Q295 252 417 211L550 183'])path(d,ink,.65,'3 3','none',.45);
    for(const p of a[layer]) {
      for(let i=0;i<42;i++){
        const dx=(rnd()-.5)*54,dy=(rnd()-.5)*32;
        box(p.x+dx,p.y+dy,rnd()*8+2,rnd()*5+1,modern?'#d9b879':'#956d47',.25);
      }
    }
    for(const args of mapLines(a,layer))path(...args);
    if(layer==='territory')path('M536 -5L511 161L487 324','#415f61',2,'4 2');
    if(layer==='region'||layer==='period')draw('ellipse',{cx:192,cy:252,rx:19,ry:10,fill:sea});
    if(layer==='prefecture')draw('ellipse',{cx:470,cy:148,rx:24,ry:13,fill:sea});
    for(const [text,x,y] of chart.labels)title(x,y,text);
  } else if (city) {
    hills(64,21,91,28);hills(293,326,112,36);hills(582,298,48,29);
    if(modern) {
      for(let i=0;i<21;i++)for(let j=0;j<14;j++){
        if((i<4&&j<6)||(i>16&&j>11)||rnd()<.14)continue;
        const x=i*31,y=j*24;
        box(x,y,28,21,rnd()<.09?'#b9d6a1':'#e2dbc6',.81);
        box(x+3,y+3,22,5,'#b6aa93',.24);box(x+3,y+11,11,7,'#fff',.52);
      }
    } else if (!ruin) {
      // 古代金河县城郭、坊市肌理与城郊田亩（大雍舆图风格，绝不含现代路网/铁路）
      // 城郊水田与南岗桃林
      for(let i=0;i<18;i++)for(let j=0;j<10;j++){
        const x=16+i*34,y=18+j*29;
        if((x>95&&x<530&&y>128&&y<248)||rnd()<.48)continue;
        box(x,y,22,12,y>245?'#cfa3a8':'#a9b985',y>245?.22:.24);
      }
      // 内城青砖城垣（南岸主城：西起长明街，东至县衙东街）
      path('M98 136H532V238H98Z','#6d5039',2.2,'','rgba(214,193,154,0.28)');
      path('M102 140H528V234H102Z','#8f6c4b',.8,'4 3','none',.72);
      // 四座城门小方台
      for(const [gx,gy] of [[98,176],[532,176],[296,136],[296,238]]){
        box(gx-5,gy-5,10,10,'#79563d',.75);
        box(gx-3,gy-3,6,6,'#f1e2c2',.9);
      }
      // 城内与桥北坊市院落肌理
      for(let i=0;i<14;i++)for(let j=0;j<4;j++){
        if(rnd()<.22)continue;
        const x=112+i*29,y=146+j*21;
        box(x,y,23,15,'#cbb58d',.42);
        box(x+3,y+3,17,4,'#8f6e4e',.24);
      }
      for(let i=0;i<5;i++)for(let j=0;j<2;j++){
        const x=96+i*28,y=54+j*22;
        box(x,y,22,15,'#cbb58d',.34);
      }
    }
    water('M262 -10Q275 45 295 115',7);water('M-25 141Q76 132 173 115T294 120Q404 105 525 125L666 131',13);
    path('M261 119q22 -7 56 -1q-23 8 -56 1Z','#8cad7c',.4,'','#9cb982');
    way('M30 154L130 165L285 169L409 147L600 166',4);
    way('M139 59L146 151L143 223L39 234');
    way('M119 82L292 71L468 76L585 106');
    way('M30 187L190 202L373 202L625 230');
    if(modern){
      for(const x of [220,325,419,544])way('M'+x+' 38l6 82 -4 103 -9 56',3);
      for(const x of [145,226,331,425,550]){path('M'+x+' 103v34','#9d9b86',6);path('M'+x+' 103v34','#fffdf0',4)}
      title(116,105,'解放桥');title(171,158,'解放路');title(411,65,'北岸文教区');title(347,239,'南 园');
    } else if (!ruin) {
      // 古代城内南北坊巷与古石桥/渡桥
      for(const x of [232,356,466])way('M'+x+' 52l4 76 -3 108',2.4);
      for(const x of [146,296,466]){path('M'+x+' 105v32','#79563d',5.4);path('M'+x+' 105v32','#efe1be',3.2)}
      title(44,126,'西河渡',7.5);
      title(152,66,'桥北里',7.5);
      title(170,158,'长明坊',7.5);
      title(292,158,'金行街',7.5);
      title(414,56,'金河书院',7.5);
      title(546,112,'县衙东街',7.5);
      title(426,184,'金水河埠',7.5);
      title(338,256,'城南百工',7.5);
      title(414,296,'南岗乡',7.5);
    }
    if(modern||periodOf(a,v))path('M635 -5L602 146L610 320','#645c54',2,'4 2');
    title(355,118,'金 水 河',8,'#26628a');
  } else {
    const below = layer==='underground';
    hills(201,37,139,37);hills(554,294,115,44);
    water('M355 0C405 72 445 118 415 172C395 222 425 276 472 320',below?9:25);
    if(!below) {
      for(let i=0;i<180;i++)box(110+rnd()*267,85+rnd()*178,3+rnd()*17,4+rnd()*10,'#b3996b',.42);
      path('M95 78L302 49L387 107L383 267L318 296L132 244Z','#e69a63',2,'6 3');
      way('M320 320V175L515 170M320 175L225 245L145 205M320 175L430 102L530 66');
      path('M78 0V320','#dc9868',2,'4 4');
    } else for(const p of a.underground) {
      draw('circle',{cx:p.x,cy:p.y,r:20,stroke:'#b9ccc2',fill:'#13272c','stroke-dasharray':'3 3'});
    }
  }
  for(let i=0;i<640;i+=40)path('M'+i+' 0v320M0 '+i+'h640',ink,.36,'','none',.16);
  path('M24 17L18 40L24 36L30 40Z',ink,1,'',bg);path('M24 17V36L30 40Z',ink,.6,'',ink);
  title(24,13,'北',8);
}

// Natural Earth 1:50m 物理地理。世界图使用罗宾逊投影，东亚图使用等距经纬网。
// x/y 是点位，lx/ly 仅避让文字。旧港口的航时与地球距离无换算关系。
export function earthView(layer, v) {
  return ['overview','planet'].includes(layer) || (layer === 'world' && v !== 0);
}

export function drawEarth(a,layer,v,draw,opts={}) {
  const local=layer==='world', ocean=layer==='planet', width=local?640:1200, height=local?320:660;
  const geo=local?a.earth.asia:a.earth.planet;
  const antique=!modernMap(a,v)&&v!==0;
  const blue=antique?'#476969':'#173c51', land=antique?'#efd5a7':'#e6dfba', ink=antique?'#966441':'#4c765e';
  const path=(d,stroke,w,fill='none',opacity=1,dash='')=>draw('path',{d,fill,stroke,opacity,'stroke-width':w,'stroke-linejoin':'round','stroke-linecap':'round','fill-rule':'evenodd','stroke-dasharray':dash});
  const label=(x,y,text,size,color,spacing=2)=>draw('text',{x,y,text,fill:color,'font-size':size,'text-anchor':'middle','font-weight':500,'letter-spacing':spacing,'font-family':'KaiTi,serif'});
  draw('rect',{width,height,fill:blue});
  for(let j=0;j<18;j++)draw('ellipse',{cx:width/2,cy:height/2,rx:width*(.55-.015*j),ry:height*(.53-.015*j),fill:'#379599',opacity:.026});
  for(const [w,alpha] of [[17,.10],[9,.16],[4,.4]])path(geo.land,'#95d9ce',w,'none',alpha);
  path(geo.land,'#fbf9d6',.7,land);
  path(geo.land,ink,.5,'none',.83);
  path(geo.lakes,'#44838b',.35,'#579ca2');
  path(geo.rivers,'#43899b',local ? .85:.6,'none',.82);
  path(geo.grid,'#cae8d9',local ? .4:.65,'none',.32,'3 3');
  if (!local) {
    path('M11 330H1189','#f5d9a0',.75,'none',.45,'7 6');
    label(126,324,'赤道',11,'#ecdcb3');
    for(const [x,y,n] of [[148,355,'太平洋'],[535,336,'大西洋'],[856,400,'天竺洋'],[650,44,'北冰洋']]) label(x,y,n,19,'#b2d9d7',5);
    for(const [x,y,n] of [[320,206,'北美洲'],[410,427,'南美洲'],[660,306,'非洲'],[742,155,'亚洲'],[644,162,'欧洲'],[1020,399,'大洋洲'],[604,605,'南极洲']])label(x,y,n,15,'#6b8467',3);
    label(72,54,'180° W',11,'#add1cd');label(1128,54,'180° E',11,'#add1cd');
    label(601,651,'自然地理　/　NATURAL EARTH',11,'#9dc6c2');
  } else {
    for(const [x,y,n] of [[514,197,'太平洋'],[385,294,'南海'],[443,213,'东海']])label(x,y,n,10,'#b2d9d7');
    label(43,22,'东 亚',12,ink);
  }
  if (!ocean && opts.drawNodes !== false) {
    for (const p of nodesForMap(a,layer,v)) {
      path('M'+p.x+' '+p.y+'L'+p.lx+' '+p.ly,'#fff9dd',local?1.5:2,'none',.72);
      path('M'+p.x+' '+p.y+'L'+p.lx+' '+p.ly,'#354f4f',local ? .6:1);
      draw('circle',{cx:p.x,cy:p.y,r:local?2.6:4,fill:p.id==='globe_home'||p.id==='rusttown'?'#c74c24':'#214f53',stroke:'#fffbe1','stroke-width':1.4});
    }
  }
}
