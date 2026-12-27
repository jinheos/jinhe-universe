/**
 * 金河宇宙 OS 7.5 · 万象商城「无限制自由应用引擎（Free App Sandbox）」
 *
 * 职责：
 * 1. 彻底解除应用品类、题材、界面形态与交互逻辑限制：支持任意 HTML5 + CSS3 + JS 交互式应用
 *    （游戏、模拟器、社交/论坛、占卜/抽卡、画板/工具、养成/RPG、任意脑洞创意）；
 * 2. 所有自由应用运行在严格隔离的 iframe sandbox="allow-scripts"（无 allow-same-origin），
 *    通过 MessageChannel 提供轻量安全的 window.JinheApp SDK（本应用状态持久化、只读游戏时刻地点、带入剧情草稿、气泡提示）；
 * 3. 提供离线万能自由应用本地合成器：即使不消耗模型、输入任何超出旧词典的想法，也能立即生成完整可玩的交互 App。
 */

export const FREE_APP_MAX_BYTES = 96 * 1024;
export const FREE_STATE_MAX_BYTES = 48 * 1024;

function cleanText(v, max = 65536) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

/**
 * 归一化自由应用代码包（支持 { html, css, js } 或单文件 { code }）
 */
export function normalizeFreeApp(raw) {
  if (typeof raw === 'string' && raw.trim()) {
    const code = raw.trim();
    if (code.length > FREE_APP_MAX_BYTES) throw Error('自由应用代码超过 96 KB 上限');
    return { html: code, css: '', js: '', mode: 'code' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      html: '<div class="app-root"><h2>自由应用画布</h2><p>点击「AI 自由设计」或编辑 HTML/CSS/JS 打造任意应用。</p></div>',
      css: '',
      js: '',
      mode: 'parts',
    };
  }
  const code = cleanText(raw.code, FREE_APP_MAX_BYTES).trim();
  const html = cleanText(raw.html, FREE_APP_MAX_BYTES);
  const css = cleanText(raw.css, FREE_APP_MAX_BYTES);
  const js = cleanText(raw.js, FREE_APP_MAX_BYTES);
  const totalLen = code.length + html.length + css.length + js.length;
  if (totalLen === 0) {
    throw Error('自由应用需要提供 html / css / js 或 code 内容');
  }
  if (totalLen > FREE_APP_MAX_BYTES) {
    throw Error('自由应用总代码超过 96 KB 上限');
  }
  if (code) return { html: code, css: '', js: '', mode: 'code' };
  return { html, css, js, mode: 'parts' };
}

function escapeCloseTag(str, tagName) {
  return String(str || '').replace(new RegExp(`</${tagName}`, 'gi'), `<\\/${tagName}`);
}

/**
 * 组装隔离沙箱运行的独立 HTML 文档，并注入 window.JinheApp 双向桥接 SDK
 */
export function buildFreeAppDocument(spec, { accent = '#ff4785', initialState = null, contextMeta = {}, grantedPermissions = [] } = {}) {
  const freeApp = normalizeFreeApp(spec?.freeApp);
  const safeAccent = /^#[0-9a-f]{3,8}$/i.test(String(accent || '').trim()) ? String(accent).trim() : '#ff4785';
  const perms = Array.isArray(grantedPermissions) ? grantedPermissions : [];
  const bootPayload = JSON.stringify({
    title: String(spec?.title || '自由应用'),
    accent: safeAccent,
    state: initialState ?? null,
    permissions: perms,
    context: {
      time: String(contextMeta.time || ''),
      place: String(contextMeta.place || ''),
      day: Number(contextMeta.day || 1),
      trial: Boolean(contextMeta.trial),
    },
  }).replace(/</g, '\\u003c');

  const sdkScript = [
    '(function(){',
    `  var BOOT = ${bootPayload};`,
    '  var port = null;',
    '  var stateData = BOOT.state;',
    '  var listeners = [];',
    '  var rpcSeq = 1;',
    '  var pendingRpc = {};',
    '  function emitState(next){ stateData = next; for(var i=0;i<listeners.length;i++){ try{ listeners[i](stateData); }catch(e){} } }',
    '  function post(msg){ if(port){ try{ port.postMessage(msg); }catch(e){} } }',
    '  function rpc(action, payload){',
    '    return new Promise(function(resolve, reject){',
    '      if(!port){ return reject(new Error("通信通道尚未就绪，请稍候重试")); }',
    '      var id = "rpc_" + (rpcSeq++);',
    '      pendingRpc[id] = { resolve: resolve, reject: reject };',
    '      post({ type: "rpc", reqId: id, action: action, payload: payload || {} });',
    '      setTimeout(function(){ if(pendingRpc[id]){ delete pendingRpc[id]; reject(new Error("请求超时")); } }, 60000);',
    '    });',
    '  }',
    '  window.addEventListener("message", function(ev){',
    '    if(ev.ports && ev.ports[0]){',
    '      port = ev.ports[0];',
    '      port.onmessage = function(pe){',
    '        var d = pe && pe.data;',
    '        if(!d) return;',
    '        if(d.type === "state") emitState(d.value);',
    '        if(d.type === "rpcResult" && d.reqId && pendingRpc[d.reqId]){',
    '          var cb = pendingRpc[d.reqId]; delete pendingRpc[d.reqId];',
    '          if(d.ok) cb.resolve(d.data); else cb.reject(new Error(d.error || "操作被拒绝"));',
    '        }',
    '      };',
    '      if(ev.data && ev.data.state !== undefined) emitState(ev.data.state);',
    '    }',
    '  });',
    '  window.JinheApp = {',
    '    getContext: function(){ return BOOT.context; },',
    '    getGrantedPermissions: function(){ return (BOOT.permissions || []).slice(); },',
    '    hasPermission: function(k){ return (BOOT.permissions || []).indexOf(k) >= 0; },',
    '    getState: function(){ return stateData; },',
    '    saveState: function(next){ stateData = next; post({ type: "saveState", value: next }); return true; },',
    '    onState: function(fn){ if(typeof fn === "function"){ listeners.push(fn); if(stateData !== null && stateData !== undefined) fn(stateData); } },',
    '    sendToStory: function(text){ post({ type: "sendToStory", text: String(text || "").slice(0, 800) }); },',
    '    toast: function(text){ post({ type: "toast", text: String(text || "").slice(0, 120) }); },',
    '    call: rpc,',
    '    aiComplete: function(prompt, opts){ return rpc("aiComplete", { prompt: String(prompt || ""), opts: opts || {} }); },',
    '    generateImage: function(prompt, opts){ return rpc("generateImage", { prompt: String(prompt || ""), opts: opts || {} }); },',
    '    getSocialFeed: function(platform){ return rpc("getSocialFeed", { platform: String(platform || "all") }); },',
    '    publishSocialPost: function(platform, postObj){ return rpc("publishSocialPost", { platform: String(platform || "weibo"), post: postObj || {} }); },',
    '    getCast: function(){ return rpc("getCast", {}); },',
    '    getMvu: function(){ return rpc("getMvu", {}); },',
    '    patchMvu: function(patch){ return rpc("patchMvu", { patch: patch || {} }); },',
    '    getFriends: function(){ return rpc("getFriends", {}); },',
    '    sendWechat: function(threadId, text){ return rpc("sendWechat", { threadId: String(threadId || ""), text: String(text || "") }); },',
    '    openNativeApp: function(appId){ return rpc("openNativeApp", { appId: String(appId || "") }); },',
    '    notify: function(title, text){ return rpc("notify", { title: String(title || BOOT.title), text: String(text || "") }); }',
    '  };',
    '})();',
  ].join('\n');

  const csp =
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob: https: http:; font-src data:; media-src data: blob: https:;";

  const baseCss = [
    ':root{--accent:' + safeAccent + ';--bg:#0d1320;--card:rgba(255,255,255,.06);--line:rgba(255,255,255,.12);--ink:#f4efe8;--muted:#94a3b8;}',
    '*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}',
    'html,body{margin:0;padding:0;min-height:100%;background:var(--bg);color:var(--ink);font:14px/1.55 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;overflow-x:hidden;}',
    'button,input,select,textarea{font:inherit;color:inherit;}',
    'button{cursor:pointer;}',
    '::-webkit-scrollbar{width:5px;height:5px;}',
    '::-webkit-scrollbar-thumb{background:rgba(255,255,255,.22);border-radius:999px;}',
  ].join('');

  if (freeApp.mode === 'code' && /<html[\s>]|<!doctype/i.test(freeApp.html)) {
    const injectHead = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><script>${sdkScript}</script>`;
    if (/<head[^>]*>/i.test(freeApp.html)) {
      return freeApp.html.replace(/<head[^>]*>/i, (m) => m + injectHead);
    }
    return injectHead + freeApp.html;
  }

  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    `<style>${baseCss}\n${escapeCloseTag(freeApp.css, 'style')}</style>`,
    `<script>${sdkScript}</script>`,
    '</head>',
    '<body>',
    freeApp.html,
    freeApp.js ? `<script>\n${escapeCloseTag(freeApp.js, 'script')}\n</script>` : '',
    '</body>',
    '</html>',
  ].join('\n');
}

/**
 * 离线零消耗万能自由应用合成器：
 * 无论用户输入什么天马行空的应用想法，自动匹配最契合的互动沙箱骨架并生成立即可玩的完整 HTML+CSS+JS 应用。
 */
export function synthesizeLocalFreeApp(idea, title = '我的自由应用') {
  const raw = String(idea || '').trim();
  const safeTitle = String(title || '我的自由应用').replace(/[<>&"]/g, '');

  // 1. 抽卡 / 占卜 / 塔罗 / 盲盒 / 扭蛋 / 抽签类
  if (/抽卡|十连|盲盒|扭蛋|塔罗|占卜|算命|运势|签|转盘|命运|刮刮乐|开箱/.test(raw)) {
    const isTarot = /塔罗|占卜|算命|运势|卦/.test(raw);
    const pool = isTarot
      ? [
          ['SSR', '愚者 · 正位', '全新的冒险近在眼前，今天适合主动打破僵局。'],
          ['SSR', '恋人 · 正位', '暧昧升温，一场意料之外的独处正在靠近。'],
          ['SR', '命运之轮 · 正位', '转机已至，顺势而为会有额外收获。'],
          ['SR', '女祭司 · 逆位', '暗藏的心思快藏不住了，多留意对方的眼神。'],
          ['R', '高塔 · 正位', '旧秩序崩塌，反而迎来彻底翻盘的契机。'],
          ['R', '星星 · 正位', '微雨之后见星光，保持耐心必有回响。'],
          ['N', '隐者 · 正位', '深夜独处能理清眼前的迷雾。'],
        ]
      : [
          ['SSR', '星河限定 · 绝版珍藏', '全服 2% 爆率！自带专属光效与隐藏彩蛋。'],
          ['SSR', '午夜霓虹 · 典藏款', '散发微醺夜色气息的稀有掉落。'],
          ['SR', '心动特调 · 进阶版', '精致实用，立刻提升今夜氛围。'],
          ['SR', '暗巷秘宝 · 限量版', '只有老手才懂门道的特别收获。'],
          ['R', '街头潮玩 · 精选', '日常百搭的人气款式。'],
          ['N', '幸运纪念徽章', '积攒欧气，下一发必出金！'],
        ];
    return {
      mode: 'parts',
      html: `<div class="wrap"><header class="hd"><span class="badge">${isTarot ? '命运占卜' : '无限卡池'}</span><h1>${safeTitle}</h1><p class="sub">${raw.slice(0, 60).replace(/[<>&]/g, '')}</p></header><div class="stage" id="stage"><div class="empty">点击下方按钮抽取，结果自动存档并可带入主线剧情</div></div><div class="bar"><button id="b1" class="btn pri">${isTarot ? '单抽一牌' : '单抽一次'}</button><button id="b10" class="btn">${isTarot ? '三牌阵占卜' : '十连抽卡'}</button><button id="send" class="btn ghost">带入剧情</button></div><div class="stat" id="stat"></div><div class="hist" id="hist"></div></div>`,
      css: '.wrap{padding:14px;display:flex;flex-direction:column;gap:12px}.hd{padding:14px;border-radius:16px;background:linear-gradient(135deg,rgba(255,71,133,.24),rgba(139,92,246,.22));border:1px solid rgba(255,255,255,.14)}.badge{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.35);color:#fde68a}h1{margin:6px 0 4px;font-size:19px}.sub{margin:0;font-size:12px;color:var(--muted)}.stage{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px;min-height:110px}.empty{grid-column:1/-1;padding:26px 12px;text-align:center;border:1px dashed var(--line);border-radius:14px;color:var(--muted);font-size:12.5px}.card{padding:10px;border-radius:12px;background:var(--card);border:1px solid var(--line);animation:pop .25s ease}.card.SSR{border-color:#fbbf24;background:linear-gradient(145deg,rgba(251,191,36,.24),rgba(255,71,133,.18))}.card.SR{border-color:#c084fc;background:rgba(168,85,247,.16)}.r{font-size:11px;font-weight:800;letter-spacing:.06em}.t{font-weight:700;margin:4px 0;font-size:13px}.d{font-size:11.5px;color:#cbd5e1}.bar{display:flex;gap:8px;flex-wrap:wrap}.btn{flex:1;min-width:92px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.btn.ghost{background:transparent}.stat{font-size:12px;color:#fde68a}.hist{display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto}.hi{font-size:12px;padding:7px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}@keyframes pop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:scale(1)}}',
      js: `var POOL=${JSON.stringify(pool)};var st={total:0,ssr:0,last:[],log:[]};function pick(){var r=Math.random();var list=r<0.14?POOL.filter(function(x){return x[0]==='SSR';}):r<0.45?POOL.filter(function(x){return x[0]==='SR';}):POOL.filter(function(x){return x[0]!=='SSR';});return list[Math.floor(Math.random()*list.length)]||POOL[0];}function draw(n){var res=[];for(var i=0;i<n;i++){var it=pick();res.push(it);st.total++;if(it[0]==='SSR')st.ssr++;}st.last=res;st.log.unshift({at:new Date().toLocaleTimeString(),items:res.map(function(x){return '['+x[0]+']'+x[1];}).join('、')});st.log=st.log.slice(0,20);window.JinheApp.saveState(st);render();}function render(){var s=document.getElementById('stage');s.textContent='';if(!st.last.length){var e=document.createElement('div');e.className='empty';e.textContent='点击下方按钮开始抽取';s.appendChild(e);}else{st.last.forEach(function(x){var c=document.createElement('div');c.className='card '+x[0];var r=document.createElement('div');r.className='r';r.textContent=x[0];var t=document.createElement('div');t.className='t';t.textContent=x[1];var d=document.createElement('div');d.className='d';d.textContent=x[2];c.append(r,t,d);s.appendChild(c);});}document.getElementById('stat').textContent='累计抽取 '+st.total+' 次 · 稀有 SSR '+st.ssr+' 次';var h=document.getElementById('hist');h.textContent='';st.log.slice(0,8).forEach(function(item){var row=document.createElement('div');row.className='hi';row.textContent=item.at+' · '+item.items;h.appendChild(row);});}document.getElementById('b1').onclick=function(){draw(1);};document.getElementById('b10').onclick=function(){draw(${isTarot ? 3 : 10});};document.getElementById('send').onclick=function(){if(!st.last.length)return window.JinheApp.toast('请先抽一次');window.JinheApp.sendToStory('我在「${safeTitle}」抽到了：'+st.last.map(function(x){return '['+x[0]+']'+x[1]+'（'+x[2]+'）';}).join('；'));};window.JinheApp.onState(function(v){if(v&&typeof v==='object'){st=Object.assign(st,v);render();}});render();`,
    };
  }

  // 2. 小游戏 / 休闲点击 / 木鱼 / 2048 / 贪吃蛇 / 反应挑战类
  if (/游戏|木鱼|贪吃蛇|2048|弹幕|打砖块|扫雷|消消乐|连连看|点击|手速|反应|节奏|挑战|闯关/.test(raw)) {
    return {
      mode: 'parts',
      html: `<div class="wrap"><div class="top"><div><h1>${safeTitle}</h1><div class="sub" id="sub">点击屏幕霓虹目标连击得分，支持触控与鼠标</div></div><div class="scoreBox"><span id="sc">0</span><small>最高 <b id="hi">0</b></small></div></div><canvas id="cv" width="360" height="320"></canvas><div class="bar"><button id="start" class="btn pri">开始 / 重开</button><button id="send" class="btn">战绩带入剧情</button></div></div>`,
      css: '.wrap{padding:12px;display:flex;flex-direction:column;gap:10px}.top{display:flex;justify-content:space-between;align-items:center;gap:8px}h1{margin:0;font-size:18px}.sub{font-size:11.5px;color:var(--muted)}.scoreBox{text-align:right;padding:6px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.scoreBox span{display:block;font-size:20px;font-weight:800;color:#fbbf24}canvas{width:100%;height:300px;border-radius:16px;background:radial-gradient(circle at 50% 30%,#1b2640,#090d16);border:1px solid var(--line);touch-action:none}.bar{display:flex;gap:8px}.btn{flex:1;padding:10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}',
      js: `var cv=document.getElementById('cv'),ctx=cv.getContext('2d'),scEl=document.getElementById('sc'),hiEl=document.getElementById('hi');var st={best:0},score=0,combo=0,timeLeft=30,running=false,balls=[],timer=null;function spawn(){balls.push({x:36+Math.random()*288,y:36+Math.random()*248,r:22+Math.random()*14,vx:(Math.random()-.5)*2.4,vy:(Math.random()-.5)*2.4,gold:Math.random()<0.25,life:120});}function loop(){if(!running)return;ctx.clearRect(0,0,360,320);if(balls.length<5&&Math.random()<0.08)spawn();for(var i=balls.length-1;i>=0;i--){var b=balls[i];b.x+=b.vx;b.y+=b.vy;b.life--;if(b.x<b.r||b.x>360-b.r)b.vx*=-1;if(b.y<b.r||b.y>320-b.r)b.vy*=-1;if(b.life<=0){balls.splice(i,1);continue;}ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,Math.PI*2);ctx.fillStyle=b.gold?'rgba(251,191,36,.88)':'rgba(255,71,133,.82)';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();}ctx.fillStyle='#e2e8f0';ctx.font='bold 13px system-ui';ctx.fillText('剩余 '+timeLeft+'s · 连击 x'+combo,12,22);requestAnimationFrame(loop);}function startGame(){score=0;combo=0;timeLeft=30;balls=[];running=true;scEl.textContent='0';for(var i=0;i<4;i++)spawn();clearInterval(timer);timer=setInterval(function(){timeLeft--;if(timeLeft<=0){running=false;clearInterval(timer);if(score>st.best){st.best=score;hiEl.textContent=String(st.best);window.JinheApp.saveState(st);}window.JinheApp.toast('本局得分 '+score+'！');}},1000);loop();}cv.addEventListener('pointerdown',function(ev){if(!running)return startGame();var rect=cv.getBoundingClientRect();var x=(ev.clientX-rect.left)*(360/rect.width),y=(ev.clientY-rect.top)*(320/rect.height);var hit=false;for(var i=balls.length-1;i>=0;i--){var b=balls[i];if(Math.hypot(x-b.x,y-b.y)<=b.r+6){balls.splice(i,1);combo++;score+=(b.gold?30:10)+combo*2;hit=true;spawn();break;}}if(!hit)combo=0;scEl.textContent=String(score);if(score>st.best){st.best=score;hiEl.textContent=String(st.best);window.JinheApp.saveState(st);}});document.getElementById('start').onclick=startGame;document.getElementById('send').onclick=function(){window.JinheApp.sendToStory('我在「${safeTitle}」挑战拿到了 '+Math.max(score,st.best)+' 分！');};window.JinheApp.onState(function(v){if(v&&v.best){st.best=v.best;hiEl.textContent=String(st.best);}});`,
    };
  }

  // 3. 数值养成 / 模拟器 / 修仙 / 炒股 / 恋爱 / 调教 / RPG 状态面板类
  if (/模拟|养成|修仙|渡劫|炒股|股市|调教|好感|攻略|恋爱|宠物|打工|冒险|RPG|经营|剧本|属性/.test(raw)) {
    return {
      mode: 'parts',
      html: `<div class="wrap"><header class="hd"><h1>${safeTitle}</h1><p class="sub">${raw.slice(0, 70).replace(/[<>&]/g, '')}</p></header><div class="metrics" id="metrics"></div><div class="acts" id="acts"></div><div class="bar"><input id="custom" placeholder="自定义一条行动或事件记录…"/><button id="doCustom" class="btn pri">执行</button><button id="send" class="btn">同步剧情</button></div><div class="log" id="log"></div></div>`,
      css: '.wrap{padding:14px;display:flex;flex-direction:column;gap:12px}.hd{padding:14px;border-radius:16px;background:linear-gradient(135deg,rgba(255,71,133,.22),rgba(245,158,11,.18));border:1px solid var(--line)}h1{margin:0 0 4px;font-size:19px}.sub{margin:0;font-size:12px;color:var(--muted)}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.m{padding:10px;border-radius:12px;background:var(--card);border:1px solid var(--line);text-align:center}.m b{display:block;font-size:18px;color:#fde68a}.m span{font-size:11px;color:var(--muted)}.acts{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.ab{padding:10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.07);text-align:left}.ab b{display:block;font-size:13px}.ab small{font-size:11px;color:var(--muted)}.bar{display:flex;gap:6px}.bar input{flex:1;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(0,0,0,.35)}.btn{padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.log{display:flex;flex-direction:column;gap:6px;max-height:200px;overflow:auto}.li{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);font-size:12px}',
      js: `var ACTIONS=[['推进核心进度','+12 进度 · -8 精力',12,-8,15],['深度探索奇遇','随机暴击收益',18,-12,25],['休整恢复状态','+25 精力 · 稳态',0,25,5],['高风险博弈','成则翻倍败则受挫',24,-18,-10]];var st={day:1,prog:15,energy:100,score:100,log:['初始化「${safeTitle}」完毕，等待你的第一步决策。']};function runAct(label,dp,de,ds){st.day++;var luck=Math.random()<0.25?1.5:1;st.prog=Math.max(0,st.prog+Math.round(dp*luck));st.energy=Math.max(0,Math.min(100,st.energy+de));st.score=Math.max(0,st.score+Math.round(ds*luck));st.log.unshift('第'+st.day+'回合 · '+label+'（进度 '+st.prog+' / 精力 '+st.energy+' / 数值 '+st.score+'）');st.log=st.log.slice(0,30);window.JinheApp.saveState(st);render();}function render(){var m=document.getElementById('metrics');m.textContent='';[['当前回合',st.day],['推进进度',st.prog],['状态/精力',st.energy],['累计数值',st.score],['阶段评级',st.prog>=100?'巅峰':st.prog>=50?'进阶':'起步'],['记录数',st.log.length]].forEach(function(it){var box=document.createElement('div');box.className='m';var b=document.createElement('b');b.textContent=String(it[1]);var sp=document.createElement('span');sp.textContent=it[0];box.append(b,sp);m.appendChild(box);});var lg=document.getElementById('log');lg.textContent='';st.log.forEach(function(line){var d=document.createElement('div');d.className='li';d.textContent=line;lg.appendChild(d);});}var actsEl=document.getElementById('acts');ACTIONS.forEach(function(a){var btn=document.createElement('button');btn.className='ab';var b=document.createElement('b');b.textContent=a[0];var sm=document.createElement('small');sm.textContent=a[1];btn.append(b,sm);btn.onclick=function(){runAct(a[0],a[2],a[3],a[4]);};actsEl.appendChild(btn);});document.getElementById('doCustom').onclick=function(){var inp=document.getElementById('custom');var v=inp.value.trim();if(!v)return;inp.value='';runAct(v,8,-5,10);};document.getElementById('send').onclick=function(){window.JinheApp.sendToStory('「${safeTitle}」最新进展：'+st.log[0]);};window.JinheApp.onState(function(v){if(v&&typeof v==='object'){st=Object.assign(st,v);render();}});render();`,
    };
  }

  // 4. 画板 / 涂鸦 / 手写签字类
  if (/画板|涂鸦|手绘|签名|像素画|绘图/.test(raw)) {
    return {
      mode: 'parts',
      html: `<div class="wrap"><div class="bar"><strong>${safeTitle}</strong><input type="color" id="col" value="#ff4785"/><input type="range" id="sz" min="2" max="20" value="5"/><button id="clr" class="btn">清空</button><button id="send" class="btn pri">记录到剧情</button></div><canvas id="cv" width="360" height="340"></canvas></div>`,
      css: '.wrap{padding:10px;display:flex;flex-direction:column;gap:8px}.bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}canvas{width:100%;height:340px;border-radius:14px;background:#111827;border:1px solid var(--line);touch-action:none}.btn{padding:6px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.1);font-size:12px}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}',
      js: `var cv=document.getElementById('cv'),ctx=cv.getContext('2d'),col=document.getElementById('col'),sz=document.getElementById('sz'),down=false;ctx.lineCap='round';ctx.lineJoin='round';function pt(ev){var r=cv.getBoundingClientRect();return [(ev.clientX-r.left)*(360/r.width),(ev.clientY-r.top)*(340/r.height)];}cv.addEventListener('pointerdown',function(ev){down=true;var p=pt(ev);ctx.beginPath();ctx.moveTo(p[0],p[1]);});cv.addEventListener('pointermove',function(ev){if(!down)return;var p=pt(ev);ctx.strokeStyle=col.value;ctx.lineWidth=Number(sz.value);ctx.lineTo(p[0],p[1]);ctx.stroke();});window.addEventListener('pointerup',function(){if(!down)return;down=false;try{window.JinheApp.saveState({img:cv.toDataURL('image/png')});}catch(e){}});document.getElementById('clr').onclick=function(){ctx.clearRect(0,0,360,340);window.JinheApp.saveState({img:''});};document.getElementById('send').onclick=function(){window.JinheApp.sendToStory('我在「${safeTitle}」里随手画了一张涂鸦并保存了下来。');};window.JinheApp.onState(function(v){if(v&&v.img){var im=new Image();im.onload=function(){ctx.drawImage(im,0,0);};im.src=v.img;}});`,
    };
  }

  // 5. 万能自由创意工作台（任何无法归类的独特脑洞 App 都能直接交互、加卡片、点赞/标记、带入剧情）
  return {
    mode: 'parts',
    html: `<div class="wrap"><header class="hd"><span class="badge">自由创意应用</span><h1>${safeTitle}</h1><p class="sub">${raw.slice(0, 90).replace(/[<>&]/g, '')}</p></header><div class="composer"><input id="t" placeholder="标题 / 主题"/><textarea id="b" rows="2" placeholder="写下任意内容、规则、暗语或条目…"></textarea><div class="bar"><button id="add" class="btn pri">新增一条</button><button id="rnd" class="btn">随机翻一条</button></div></div><div class="list" id="list"></div></div>`,
    css: '.wrap{padding:14px;display:flex;flex-direction:column;gap:12px}.hd{padding:14px;border-radius:16px;background:linear-gradient(135deg,rgba(255,71,133,.22),rgba(56,189,248,.18));border:1px solid var(--line)}.badge{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.38);color:#fde68a}h1{margin:6px 0 4px;font-size:19px}.sub{margin:0;font-size:12px;color:var(--muted)}.composer{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;background:var(--card);border:1px solid var(--line)}input,textarea{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(0,0,0,.35)}.bar{display:flex;gap:8px}.btn{flex:1;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.list{display:flex;flex-direction:column;gap:8px}.item{padding:11px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line);display:flex;flex-direction:column;gap:6px}.itop{display:flex;justify-content:space-between;align-items:center;gap:8px}.iact{display:flex;gap:6px}.sm{padding:4px 9px;border-radius:8px;border:1px solid var(--line);background:rgba(255,255,255,.06);font-size:11.5px}',
    js: `var st={items:[{id:1,title:'初始条目',body:'欢迎使用「${safeTitle}」！可随时点「AI 自由设计」让模型为你重绘专属界面与玩法逻辑。',likes:1,done:false}]};function save(){window.JinheApp.saveState(st);render();}function render(){var box=document.getElementById('list');box.textContent='';st.items.forEach(function(it){var card=document.createElement('div');card.className='item';var top=document.createElement('div');top.className='itop';var strong=document.createElement('strong');strong.textContent=(it.done?'[已完成] ':'')+it.title;var likes=document.createElement('span');likes.textContent='♥ '+it.likes;top.append(strong,likes);var bd=document.createElement('div');bd.textContent=it.body;var act=document.createElement('div');act.className='iact';var b1=document.createElement('button');b1.className='sm';b1.textContent='赞 +1';b1.onclick=function(){it.likes++;save();};var b2=document.createElement('button');b2.className='sm';b2.textContent=it.done?'取消完成':'标完成';b2.onclick=function(){it.done=!it.done;save();};var b3=document.createElement('button');b3.className='sm';b3.textContent='带入剧情';b3.onclick=function(){window.JinheApp.sendToStory('「${safeTitle}」· '+it.title+'：'+it.body);};var b4=document.createElement('button');b4.className='sm';b4.textContent='删除';b4.onclick=function(){st.items=st.items.filter(function(x){return x.id!==it.id;});save();};act.append(b1,b2,b3,b4);card.append(top,bd,act);box.appendChild(card);});}document.getElementById('add').onclick=function(){var t=document.getElementById('t'),b=document.getElementById('b');var tv=t.value.trim(),bv=b.value.trim();if(!tv&&!bv)return;st.items.unshift({id:Date.now(),title:tv||'新条目',body:bv||tv,likes:0,done:false});t.value='';b.value='';save();};document.getElementById('rnd').onclick=function(){if(!st.items.length)return;var pick=st.items[Math.floor(Math.random()*st.items.length)];window.JinheApp.toast('抽中：'+pick.title);};window.JinheApp.onState(function(v){if(v&&Array.isArray(v.items)){st=v;render();}});render();`,
  };
}

/**
 * 随身机原生 App 一键克隆/自定义蓝图库：
 * 玩家可直接把这些原生级应用装进随身机对应桌面分组，并用全套开放权限（AI/生图/社交流/人物/MVU/微聊/通知）深度联动或继续 AI 魔改。
 */
export const NATIVE_APP_CLONE_PRESETS = Object.freeze([
  {
    id: 'native_social_hub',
    title: '自定义同城热帖/黄推',
    icon: '𝕏',
    theme: 'night',
    nativeGroup: 'overseas',
    summary: '直连 AI 批量生成图文 + 实时生图 + 同步全手机社交流 + 转发微聊',
    permissions: ['local', 'world', 'story', 'friends', 'ai', 'image', 'social', 'notify', 'native_app'],
  },
  {
    id: 'native_cast_radar',
    title: '人物好感与立绘雷达',
    icon: '♥',
    theme: 'berry',
    nativeGroup: 'social',
    summary: '直读在场人物档案、好感与立绘，支持 AI 读心与快捷微聊邀约',
    permissions: ['local', 'world', 'story', 'friends', 'cast', 'ai', 'image', 'native_app'],
  },
  {
    id: 'native_mvu_console',
    title: '自定义数值控制面板',
    icon: '⚙',
    theme: 'ink',
    nativeGroup: 'system',
    summary: '实时读取主角现金/精力与人物数值，授权后一键改写 MVU 变量',
    permissions: ['local', 'world', 'mvu', 'cast', 'notify', 'native_app'],
  },
  {
    id: 'native_ai_companion',
    title: '私密 AI 伴侣直聊',
    icon: '💬',
    theme: 'berry',
    nativeGroup: 'social',
    summary: '独立私密对话 + 实时自拍生图 + 推送通知 + 一键同步主剧情',
    permissions: ['local', 'world', 'story', 'friends', 'ai', 'image', 'cast', 'notify', 'native_app'],
  },
  {
    id: 'native_dark_market',
    title: '定制江湖黑市与悬赏',
    icon: '★',
    theme: 'sun',
    nativeGroup: 'underworld',
    summary: 'AI 刷暗货/悬赏单 + 生图鉴宝 + 联动 MVU 资金与主线带入',
    permissions: ['local', 'world', 'story', 'map', 'ai', 'image', 'mvu', 'notify', 'native_app'],
  },
]);

export function synthesizeNativeCloneApp(presetId, customTitle = '') {
  const preset = NATIVE_APP_CLONE_PRESETS.find((p) => p.id === presetId) || NATIVE_APP_CLONE_PRESETS[0];
  const title = (customTitle || preset.title).replace(/[<>&"]/g, '');

  let freeApp;
  if (preset.id === 'native_cast_radar') {
    freeApp = {
      mode: 'parts',
      html: `<div class="wrap"><header class="hd"><h1>${title}</h1><p class="sub">直连随身机人物志：读取在场人物、好感、状态与立绘</p><div class="bar"><button id="refresh" class="btn pri">读取在场人物</button><button id="openMap" class="btn">打开大世界</button></div></header><div id="list" class="list"></div></div>`,
      css: '.wrap{padding:12px;display:flex;flex-direction:column;gap:10px}.hd{padding:12px;border-radius:14px;background:linear-gradient(135deg,rgba(255,71,133,.25),rgba(139,92,246,.2));border:1px solid var(--line)}h1{margin:0 0 4px;font-size:18px}.sub{margin:0 0 8px;font-size:12px;color:var(--muted)}.bar{display:flex;gap:8px}.btn{flex:1;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700;font-size:12px}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.list{display:flex;flex-direction:column;gap:8px}.card{display:flex;gap:10px;padding:10px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.av{width:54px;height:70px;border-radius:10px;object-fit:cover;object-position:top;background:#1e293b;flex-shrink:0}.info{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.acts{display:flex;gap:6px;flex-wrap:wrap}.sm{padding:4px 8px;border-radius:8px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-size:11px}',
      js: `async function load(){var box=document.getElementById('list');box.textContent='正在读取人物志…';try{var data=await window.JinheApp.getCast();var cast=(data&&data.cast)||[];box.textContent='';if(!cast.length){box.textContent='当前尚未检测到在场人物，可推进剧情后再刷新。';return;}cast.forEach(function(p){var c=document.createElement('div');c.className='card';if(p.portrait){var im=document.createElement('img');im.className='av';im.src=p.portrait;c.appendChild(im);}var inf=document.createElement('div');inf.className='info';var t=document.createElement('strong');t.textContent=p.name+(p.affinity!==undefined?' · 好感 '+p.affinity:'');var s=document.createElement('small');s.textContent=p.status||p.location||'在场活跃';var acts=document.createElement('div');acts.className='acts';var b1=document.createElement('button');b1.className='sm';b1.textContent='AI 读心';b1.onclick=async function(){b1.textContent='读心中…';try{var r=await window.JinheApp.aiComplete('用一句不超过45字的中文内心独白，写出「'+p.name+'」此刻对主角的真实想法（口语自然）：');window.JinheApp.toast(r.text||'已读取');s.textContent='心声：'+(r.text||'');}catch(err){window.JinheApp.toast(err.message);}finally{b1.textContent='AI 读心';}};var b2=document.createElement('button');b2.className='sm';b2.textContent='带入互动';b2.onclick=function(){window.JinheApp.sendToStory('我低头看了眼手机，转头走向'+p.name+'，凑近轻声打了个招呼。');};acts.append(b1,b2);inf.append(t,s,acts);c.appendChild(inf);box.appendChild(c);});}catch(err){box.textContent='读取失败：'+err.message;}}document.getElementById('refresh').onclick=load;document.getElementById('openMap').onclick=function(){window.JinheApp.openNativeApp('map').catch(function(e){window.JinheApp.toast(e.message);});};load();`,
    };
  } else if (preset.id === 'native_mvu_console') {
    freeApp = {
      mode: 'parts',
      html: `<div class="wrap"><header class="hd"><h1>${title}</h1><p class="sub">直连 MVU 变量核心：查看实时现金、体力并一键增减</p></header><div id="snap" class="grid"></div><div class="box"><input id="cash" type="number" placeholder="目标现金（元）"/><input id="stamina" type="number" placeholder="目标精力（0-100）"/><div class="bar"><button id="reload" class="btn">刷新读取</button><button id="apply" class="btn pri">写入 MVU 变量</button></div></div></div>`,
      css: '.wrap{padding:12px;display:flex;flex-direction:column;gap:10px}.hd{padding:12px;border-radius:14px;background:rgba(56,189,248,.16);border:1px solid var(--line)}h1{margin:0 0 4px;font-size:18px}.sub{margin:0;font-size:12px;color:var(--muted)}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.cell{padding:10px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.cell b{display:block;font-size:18px;color:#fde68a}.box{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;background:var(--card);border:1px solid var(--line)}input{padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(0,0,0,.35)}.bar{display:flex;gap:8px}.btn{flex:1;padding:9px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}',
      js: `async function load(){var box=document.getElementById('snap');try{var d=await window.JinheApp.getMvu();box.textContent='';[['当前现金',d.cash??'—'],['当前精力',d.stamina??'—'],['当前地点',d.locationName||'—'],['游戏时间',d.time||'—']].forEach(function(it){var c=document.createElement('div');c.className='cell';var b=document.createElement('b');b.textContent=String(it[1]);var sp=document.createElement('small');sp.textContent=it[0];c.append(b,sp);box.appendChild(c);});if(d.cash!==undefined)document.getElementById('cash').value=d.cash;if(d.stamina!==undefined)document.getElementById('stamina').value=d.stamina;}catch(e){box.textContent='读取失败：'+e.message;}}document.getElementById('reload').onclick=load;document.getElementById('apply').onclick=async function(){var patch={};var c=document.getElementById('cash').value,st=document.getElementById('stamina').value;if(c!=='')patch.cash=Number(c);if(st!=='')patch.stamina=Number(st);try{await window.JinheApp.patchMvu(patch);window.JinheApp.toast('MVU 变量已更新');load();}catch(e){window.JinheApp.toast(e.message);}};load();`,
    };
  } else {
    freeApp = {
      mode: 'parts',
      html: `<div class="wrap"><header class="hd"><h1>${title}</h1><p class="sub">${preset.summary}</p><div class="bar"><input id="topic" placeholder="输入题材/关键词，如：深夜雨夜自拍、同城八卦、私密暗货…"/><button id="gen" class="btn pri">AI 刷一条</button></div></header><div id="feed" class="list"></div></div>`,
      css: '.wrap{padding:12px;display:flex;flex-direction:column;gap:10px}.hd{padding:12px;border-radius:14px;background:linear-gradient(135deg,rgba(255,71,133,.24),rgba(56,189,248,.18));border:1px solid var(--line);display:flex;flex-direction:column;gap:8px}h1{margin:0;font-size:18px}.sub{margin:0;font-size:12px;color:var(--muted)}.bar{display:flex;gap:6px}input{flex:1;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(0,0,0,.35)}.btn{padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-weight:700;font-size:12px}.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.list{display:flex;flex-direction:column;gap:10px}.card{padding:12px;border-radius:14px;background:var(--card);border:1px solid var(--line);display:flex;flex-direction:column;gap:8px}.pic{width:100%;max-height:300px;object-fit:cover;border-radius:12px}.acts{display:flex;gap:6px;flex-wrap:wrap}.sm{padding:5px 9px;border-radius:8px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-size:11.5px}',
      js: `var st={posts:[]};function save(){window.JinheApp.saveState(st);render();}function render(){var box=document.getElementById('feed');box.textContent='';if(!st.posts.length){box.textContent='点击上方「AI 刷一条」即可实时生成新动态、配图并同步全手机或带入主线剧情！';return;}st.posts.forEach(function(p){var c=document.createElement('div');c.className='card';var h=document.createElement('strong');h.textContent=p.author+' · '+p.time;var b=document.createElement('div');b.textContent=p.body;c.append(h,b);if(p.img){var im=document.createElement('img');im.className='pic';im.src=p.img;c.appendChild(im);}var acts=document.createElement('div');acts.className='acts';var b1=document.createElement('button');b1.className='sm';b1.textContent='现画配图';b1.onclick=async function(){b1.textContent='生图中…';try{var r=await window.JinheApp.generateImage(p.body.slice(0,120));if(r&&r.url){p.img=r.url;save();}}catch(e){window.JinheApp.toast(e.message);}finally{b1.textContent='现画配图';}};var b2=document.createElement('button');b2.className='sm';b2.textContent='发到微博';b2.onclick=async function(){try{await window.JinheApp.publishSocialPost('weibo',{author:p.author,body:p.body,imageUrl:p.img||''});window.JinheApp.toast('已同步到随身机微博');}catch(e){window.JinheApp.toast(e.message);}};var b3=document.createElement('button');b3.className='sm';b3.textContent='带入剧情';b3.onclick=function(){window.JinheApp.sendToStory('我在「${title}」刷到一条动态：'+p.author+'发帖说「'+p.body+'」');};acts.append(b1,b2,b3);c.appendChild(acts);box.appendChild(c);});}document.getElementById('gen').onclick=async function(){var btn=document.getElementById('gen');var kw=document.getElementById('topic').value.trim()||'同城深夜动态';btn.textContent='生成中…';try{var r=await window.JinheApp.aiComplete('以「${title}」手机应用的口吻，围绕「'+kw+'」写一条真实鲜活、带生活气息的中文帖子（80~140字），直接输出正文：');st.posts.unshift({id:Date.now(),author:'匿名网友'+Math.floor(100+Math.random()*900),time:new Date().toLocaleTimeString(),body:(r&&r.text)||kw,img:''});st.posts=st.posts.slice(0,20);save();window.JinheApp.notify('${title}','收到 1 条新动态').catch(function(){});}catch(e){window.JinheApp.toast(e.message);}finally{btn.textContent='AI 刷一条';}};window.JinheApp.onState(function(v){if(v&&Array.isArray(v.posts)){st=v;render();}});render();`,
    };
  }

  return {
    title,
    icon: preset.icon,
    category: '随身机原生',
    summary: preset.summary,
    theme: preset.theme,
    pages: ['free', 'story'],
    permissions: [...preset.permissions],
    nativeGroup: preset.nativeGroup,
    freeApp,
  };
}

