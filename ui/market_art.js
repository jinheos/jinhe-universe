import {kindOf} from '../core/market_goods.js';
// Small vector prints. Every shape is local. Text supplied by the model never enters SVG.
export function printArt(name,index=0,cover=false){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 180 150');svg.setAttribute('aria-hidden','true');
  const ink='#262e39',cream='#fff6df',red='#ee6144',dark='#af352f',gold='#f8bd47',mint='#6fc1a2',green='#166254',pink='#fb9eb0';
  const kind=kindOf(name);
  const fruit=/柠|桂花|向日葵|黄油|布丁/.test(name)?gold:/抹茶|青|绿/.test(name)?mint:/玫瑰|草莓|桃|粉/.test(name)?pink:/咖啡|拿铁/.test(name)?'#c1875b':[red,mint,gold,pink,'#87bced','#b8a0ee'][index%6];
  let g=svg;
  function add(tag,attrs,fill,w=2.4,s=ink){
    const n=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries({...attrs,stroke:w?s:'none','stroke-width':w,'stroke-linejoin':'round','stroke-linecap':'round',fill:fill||'none'}))n.setAttribute(k,String(v));
    g.append(n);return n;
  }
  const path=(d,...a)=>add('path',{d},...a), circle=(cx,cy,r,...a)=>add('circle',{cx,cy,r},...a);
  const rect=(x,y,width,height,rx,...a)=>add('rect',{x,y,width,height,rx},...a);
  const oval=(cx,cy,rx,ry,...a)=>add('ellipse',{cx,cy,rx,ry},...a);
  const line=d=>path(d,null,2);
  const star=(x,y,z)=>path('M'+x+' '+(y-z)+'q0 '+z+' '+z+' '+z+'q-'+z+' 0 -'+z+' '+z+'q0 -'+z+' -'+z+' -'+z+'q'+z+' 0 '+z+' -'+z,gold,1.6);
  if(!cover){
    circle(90,77,60,'#fff',0).setAttribute('opacity','.47');
    oval(94,129,55,7,ink,0).setAttribute('opacity','.13');
  }
  star(32,44,9);star(149,95,7);star(141,26,5);
  const group=add('g',{transform:'rotate('+[-7,6,-4,4][index%4]+' 90 80)'},null,0);g=group;
  if(kind==='drink'){
    rect(98,7,10,72,3,red).setAttribute('transform','rotate(13 103 44)');
    path('M54 44L64 123Q88 132 116 123L126 44Z',cream);
    path('M59 64Q72 58 87 65T121 62L114 121Q86 128 66 120Z',fruit,0);
    path('M52 44Q57 24 79 29Q98 14 111 31Q126 30 128 45Z',cream);
    rect(48,41,84,11,5,cream);
    for(let i=0;i<8;i++)circle(71+(i%5)*9,116-Math.floor(i/5)*8+(i%2),3.7,ink,0);
    line('M66 59l3 26M74 31l-6 4');
    circle(91,81,18,cream,2);circle(85,79,2.3,ink,0);circle(97,79,2.3,ink,0);line('M85 86q6 6 12 0');
    if(/柠|桃/.test(name)){circle(129,58,19,'#fffad1');circle(129,58,15,fruit,0);path('M114 58h30M129 43v30M118 47l22 22M118 69l22-22',null,2,cream);}
  }else if(kind==='flower'){
    path('M92 125Q53 70 46 32Q82 47 92 95Q100 37 138 27Q135 63 92 125Z',green);
    for(const [x,y,z] of [[86,33,14],[120,51,13],[60,55,15],[91,64,17]]){
      for(let j=0;j<6;j++)circle(x+z*.79*Math.cos(j*1.047),y+z*.79*Math.sin(j*1.047),z*.66,j%2?fruit:j%3?cream:red,1.7);
      circle(x,y,z*.54,gold,1.7);
    }
    path('M42 64L81 130H101L137 63L94 83Z',cream);path('M42 64L105 104L97 132H79Z',mint);
    path('M89 101Q57 79 65 108Q71 118 89 101Q116 81 112 108Q99 119 89 101',red);circle(89,101,5,red);
  }else if(kind==='photo'){
    path('M39 68Q10 20 77 32T149 82',null,5);
    rect(51,32,21,12,3,red);path('M76 48l8-17h33l8 17',cream);
    rect(30,43,120,79,14,cream);rect(31,62,118,46,4,fruit);
    circle(95,82,34,ink);circle(95,82,26,'#5e8495');circle(95,82,19,ink);circle(87,73,9,cream,0);circle(103,91,4,mint,0);
    rect(128,49,14,8,2,gold);circle(47,79,6,cream);
  }else if(kind==='tool'){
    circle(90,91,42,ink);circle(90,91,27,cream);circle(90,91,17,fruit);
    for(let i=0;i<8;i++)circle(90+34*Math.cos(i*.785),91+34*Math.sin(i*.785),3,cream,0);
    path('M62 93L103 50Q95 21 125 19L113 35L124 46L141 29Q149 57 119 65L74 112Q57 125 51 111Q48 100 62 93Z','#bad5db');
    circle(63,105,5,cream);line('M81 87l24-25');
  }else if(kind==='meal'){
    path('M40 78Q43 44 88 46T140 77Z',cream);
    path('M101 65L140 14L145 17L108 70M115 70L156 26L160 31L122 76',gold);
    circle(73,61,20,cream);circle(75,61,11,gold,0);circle(110,65,10,mint);
    path('M30 72H150Q145 111 107 122H72Q36 108 30 72Z',red);
    rect(28,68,124,11,5,cream);rect(66,119,46,9,3,cream);path('M47 91Q93 113 135 90',null,5,cream);
    line('M57 42q-9-7 0-18M85 37q-8-9 0-20');
  }else if(kind==='bread'){
    path('M35 116Q17 75 55 54Q88 14 129 52Q160 76 145 118Q139 126 119 102Q88 77 57 104Q43 122 35 116Z',gold);
    path('M47 99Q25 54 65 44L80 87Z','#ea8939');path('M101 87L116 40Q151 47 132 102Z','#ea8939');
    path('M62 48Q60 26 91 28Q127 27 119 50L103 90H76Z',gold);
    path('M76 45Q82 39 99 41M48 68l7-8M124 58l5 7',null,5,cream);
  }else if(kind==='cake'){
    path('M39 66L112 37L145 66V114L38 121Z',cream);
    path('M39 83L145 78V91L39 99Z',fruit);
    path('M39 66L103 32Q136 35 145 66Q133 89 121 66Q109 96 98 70L39 79Z',pink);
    path('M80 37Q88 14 106 32Q109 53 92 59Q76 50 80 37Z',red);path('M80 27L91 31L100 21L99 33L89 38Z',green);
  }else if(kind==='shirt'){
    path('M72 27L43 37L23 67L48 83L59 66L55 127H125L121 66L132 83L158 67L137 37L108 27Q91 44 72 27Z',fruit);
    path('M72 27Q90 64 108 27M59 119H122M37 51L57 66M122 66L145 49',null,2);
    star(90,80,18);
  }else if(kind==='bag'){
    path('M68 62V39Q68 6 90 13Q112 11 112 39V62',null,10);path('M68 62V39Q68 6 90 13Q112 11 112 39V62',null,5,cream);
    path('M48 51H132L142 124Q91 135 38 124Z',fruit);rect(62,69,56,42,8,cream);star(90,90,14);
  }else if(kind==='ball'){
    circle(90,79,54,ink);circle(91,76,32,cream);circle(91,66,10,cream,7);circle(91,86,11,cream,7);
    path('M47 61Q51 42 75 35',null,6,cream);circle(130,32,16,gold);
  }else if(kind==='book'){
    path('M34 39L112 18L146 108L59 134Z',cream);path('M35 32L111 12L144 100L59 126Z',fruit);line('M45 29l24 94');
    path('M59 49L111 35L121 62L68 76Z',cream);line('M73 57l31-9M76 63l25-7');star(101,91,12);
  }else if(kind==='chat'){
    path('M117 55Q164 59 144 98L146 120L126 111Q80 124 73 91Z',gold);
    path('M43 83Q0 24 80 19Q148 21 120 77Q107 95 73 93L43 110Z',mint);
    for(const x of [56,79,102])circle(x,54,5,ink,0);
  }else if(kind==='orbit'){
    circle(90,74,59,'#242446',2,cream);
    for(const [x,y,r] of [[57,45,4],[108,33,5],[126,108,4],[67,113,3],[139,66,4]])star(x,y,r);
    if(/月/.test(name)){
      circle(90,74,32,cream);
      for(const [x,y,r] of [[76,66,7],[104,76,9],[87,92,4],[86,52,3]])circle(x,y,r,'#d9caca',1.5,'#bba4ac');
    }else if(index%3===1){
      for(let j=0;j<60;j++){
        const a=j*2.4,r=3+j*.76;
        circle(90+r*Math.sin(a+r/18),74+r*Math.cos(a+r/18)*.56,2+(j%3),[cream,gold,'#9995ff'][j%3],0);
      }
      star(90,74,12);
    }else{
      circle(90,74,32,'#a699ff');
      path('M61 63Q76 77 116 55M60 84Q92 96 120 79',null,4,'#dcd8ff');
      path('M59 76Q18 112 94 87Q160 65 119 62Q162 58 136 80Q84 115 41 103Q27 91 59 76Z',gold,1.7);
      star(114,49,10);
    }
  }else{
    // Unknown subjects get an original geometric print derived from their name.
    const seed=Array.from(name).reduce((n,c)=>(n*31+c.codePointAt(0))>>>0,0);
    const colors=[mint,red,gold,pink,'#84a7fa','#b4a1ff'];
    rect(41,20,98,110,13,ink);rect(36,15,98,110,13,cream);
    for(let i=0;i<4;i++){
      const x=46+i%2*40,y=24+Math.floor(i/2)*40,c=colors[(seed+i*5)%colors.length];
      switch((seed>>>(i*4))%4){
        case 0:circle(x+19,y+19,18,c);circle(x+19,y+19,7,cream);break;
        case 1:rect(x+1,y+1,36,36,12,c);star(x+19,y+19,12);break;
        case 2:path('M'+x+' '+(y+37)+'l19 -36 19 36Z',c);break;
        default:path('M'+x+' '+y+'q37 0 37 37q-37 0 -37 -37Z',c);
      }
    }
    line('M48 113h42M107 113h12');
  }
  return svg;
}
