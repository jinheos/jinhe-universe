import {BUDGET_FEATURE_SPECS, INPUT_SPECS, inputLimits, resolveFeatureMaxTokens, responseOptions} from '../core/prompt_budget_center.js';

export async function loadConfig(api) {
  if (!api?.promptBudget?.getConfig) return {};
  const res = await api.promptBudget.getConfig();
  if (!res?.data?.config) throw Error('无法读取 AI 设置，请重新打开');
  return res.data.config;
}

export async function outputFor(api, key) {
  return responseOptions(resolveFeatureMaxTokens(await loadConfig(api), key));
}

function node(tag, text, css) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (css) n.style.cssText = css;
  return n;
}
function action(label, fn) {
  const b = node('button', label, 'cursor:pointer;min-height:34px;border-radius:9px;padding:6px 10px;color:inherit;background:rgba(125,150,185,.19);border:1px solid #899ab650');
  b.type = 'button';
  b.onclick = fn;
  return b;
}
const grid = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(135px,100%),1fr));gap:9px;min-width:0';
function number(parent, label, initial) {
  const row = node('label',label,'display:grid;gap:4px;font-size:13px;min-width:0;align-content:end');
  const inp = node('input','','width:100%;min-width:0;box-sizing:border-box;min-height:36px;font-size:16px;color:inherit;background:rgba(125,150,185,.1);border:1px solid #899ab670;border-radius:8px;padding:6px');
  Object.assign(inp,{type:'number', min:'0', step:'1', value:String(initial), inputMode:'numeric', required:true});
  inp.setAttribute('aria-label',label);
  row.append(inp);
  parent.append(row);
  return inp;
}
function readNumber(inp) {
  const n = inp.valueAsNumber;
  if (!Number.isSafeInteger(n) || n < 0) throw Error(inp.getAttribute('aria-label') + '请填 0 或正整数');
  return n;
}
function strip(...items) {
  const row = node('div','','display:flex;flex-wrap:wrap;gap:6px;align-items:center');
  row.append(...items);
  return row;
}

export async function openGenerationSettings(api) {
  const dialog = node('dialog','','width:min(620px,94vw);height:min(780px,90dvh);padding:16px;box-sizing:border-box;border-radius:18px;border:1px solid #778aa855;background:#19202e;color:#eef3ff;overflow:hidden;color-scheme:dark');
  dialog.setAttribute('aria-label','AI 输入与输出');
  const wrap = node('div','','display:flex;flex-direction:column;height:100%;gap:12px;line-height:1.4;text-align:left');
  const body = node('div','','overflow:auto;min-height:0;flex:1;overscroll-behavior:contain');
  const status = node('output','正在读取设置…','font-size:13px;color:#bbd9ff');
  wrap.append(strip(node('strong','AI 输入与输出','flex:1'),action('关闭',()=>dialog.close())),
    node('small','当前账号通用。输入填 0 就不截取该项，输出填 0 跟随酒馆或接口。模型仍有上下文限制，长文本可能增加费用。'),body,status);
  dialog.append(wrap);
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  try {
    const config = await loadConfig(api);
    const rows = [];
    const search = node('input','','width:100%;font-size:16px;color:inherit;border:1px solid #8496ad;background:#121928;border-radius:9px;padding:8px;box-sizing:border-box');
    search.type='search';
    search.placeholder='搜索功能，例如 星探、私聊、密档';
    search.setAttribute('aria-label','搜索 AI 设置');
    wrap.insertBefore(search,body);
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      for (const row of rows) row.inp.parentElement.style.display=row.inp.getAttribute('aria-label').toLowerCase().includes(q)?'grid':'none';
      body.scrollTop=0;
    };
    body.addEventListener('input',()=>{status.textContent='尚未保存';});
    function group(title,specs,values,bucket) {
      const list = node('div','',grid);
      body.append(node('h3',title,'font-size:16px;margin:12px 0'),list);
      for (const [key,label,def] of specs) {
        const initial = values[key] ?? def;
        const inp = number(list,label,initial);
        rows.push({key,def,inp,initial,bucket});
      }
    }
    group('读取范围与条数',INPUT_SPECS,inputLimits(config),'inputLimits');
    group('每次最多输出多少 token',BUDGET_FEATURE_SPECS.map(x=>[x.key,x.label,x.defaultMaxTokens]),config.budgets?.featureMaxTokens || {},'featureMaxTokens');
    status.textContent = '修改后点保存。星探也可以单独调整本次提取。';
    const preset = fn => {
      for (const row of rows) if (row.inp.parentElement.style.display !== 'none') row.inp.value=fn(row);
      status.textContent = '已修改当前筛选结果，点保存后生效';
    };
    const save = action('保存设置',async()=>{
      save.disabled = true;
      try {
        const patch = {inputLimits:{},featureMaxTokens:{}};
        for (const row of rows) {
          const n = readNumber(row.inp);
          if (row.initial !== n) patch[row.bucket][row.key] = n;
        }
        body.inert=true;
        const result = await api.promptBudget.saveBudgets(patch);
        if (!result?.ok) throw Error('保存失败，请重试');
        for (const row of rows) row.initial = readNumber(row.inp);
        status.textContent = '已保存。重新打开已展开的提取面板即可使用新默认值。';
      } catch(e) { status.textContent = e.message; }
      finally { save.disabled = false; body.inert=false; }
    });
    save.style.background = '#295ac1';
    wrap.append(strip(save,action('输出跟随模型',()=>preset(r=>r.bucket==='featureMaxTokens'?0:r.inp.value)),action('列表填 0',()=>preset(()=>0)),action('列表恢复推荐',()=>preset(r=>r.def))));
  } catch(e) { status.textContent = e.message; }
}

export function createExtractionControls(api,messages,{single=false}={}) {
  const root = node('div','','display:grid;gap:9px;min-width:0;width:100%;padding:8px 0');
  const fields = node('div','',grid);
  const info = node('small','正在读取设置…','line-height:1.55;white-space:normal');
  const inputs = {};
  const last = Math.max(0,messages.length-1);
  const range = node('select','','width:100%;min-width:0');
  range.setAttribute('aria-label','扫描正文范围');
  if (!single) {
    for (const [v,label] of [['recent','自定最近楼数'],['custom','指定起止楼层'],['all','全部公开楼层'],['recent5','近 5 楼'],['recent15','近 15 楼'],['recent30','近 30 楼']]) range.add(new Option(label,v));
    root.append(range);
    for (const [k,label,val] of [['recent','最近楼数',15],['from','从楼层 #',0],['to','到楼层 #',last],['perFloor','每楼最多字数',1800],['maxChars','正文总字数',14000],['maxPeople','每批最多人数',24]]) inputs[k]=number(fields,label,val);
  } else inputs.single = number(fields,'选段最多字数',600);
  inputs.tokens=number(fields,'最多输出 token',resolveFeatureMaxTokens({},single?'single':'scout'));
  let collect, ready=false, timer;
  function read() {
    if (!ready) throw Error(info.textContent);
    const opts = {range:range.value};
    for (const [k,inp] of Object.entries(inputs)) if (!inp.disabled) opts[k]=readNumber(inp);
    return opts;
  }
  function refresh() {
    if (!ready) return;
    if (!single) for (const key of ['from','to','recent']) {
      const inp = inputs[key];
      inp.disabled = range.value !== (key==='recent'?'recent':'custom');
      inp.parentElement.style.display = inp.disabled ? 'none' : 'grid';
    }
    try {
      const o = read();
      const out = o.tokens ? o.tokens+' token' + (o.tokens < 4096 ? '，长档案可能写不完' : '') : '跟随酒馆或模型';
      if (single) { info.textContent='不选文字时使用本楼正文。输出上限 '+out; return; }
      const w = collect(messages,o);
      info.textContent = (w.floorCount ? '实际读取 #'+w.firstFloor+' 至 #'+w.lastFloor+'，共 '+w.floorCount+' 楼，含楼号 '+w.corpus.length+' 字。' : '没有可读取的正文，请检查范围及总字数。') +
        (w.shortened ? w.shortened+' 楼只取开头。' : '') + (w.exhausted?'已触及总量，优先最近楼层。':'') + '输出上限 '+out;
    } catch(e) { info.textContent=e.message; }
  }
  function fill(obj,tokens) {
    receipt.textContent='';
    if (!single) range.value='recent';
    for (const [k,inp] of Object.entries(inputs)) inp.value=String(k==='tokens'?tokens:(obj[k]??(k==='to'?last:0)));
    refresh();
  }
  const receipt=node('small');
  const remember=action('存为默认',async()=>{
    remember.disabled=true;
    try {
      const opts=read();
      const key=single?'single':'scout';
      const values=single?{single:opts.single}:{perFloor:opts.perFloor,maxChars:opts.maxChars,maxPeople:opts.maxPeople};
      if (!single && opts.range!=='custom') {
        values.recent=opts.range==='recent'?opts.recent:opts.range==='all'?0:Number(opts.range.slice(6));
      }
      const res=await api.promptBudget.saveBudgets({inputLimits:values,featureMaxTokens:{[key]:opts.tokens}});
      if(!res?.ok)throw Error('保存失败，请重试');
      receipt.textContent='已保存为当前账号的默认值。指定楼号、正文和扩展方向不会保存。';
    }catch(e){receipt.textContent=e.message;}
    finally{remember.disabled=false;}
  });
  root.append(fields,info,node('small',single?'选段填 0 读取完整选段，输出填 0 跟随酒馆。':'字数、最近楼数和人数填 0 不截短。输出填 0 跟随酒馆。楼号从 0 开始。正文不含指令和人物名单，长输入可能超出容量或增加费用。'),
    strip(action(single?'完整选段 · 跟随模型':'全部公开 · 不截短',()=>{fill({},0);range.value='all';refresh();}),
      action('恢复推荐',()=>fill(inputLimits(),resolveFeatureMaxTokens({},single?'single':'scout'))),remember,action('全局默认值',()=>openGenerationSettings(api))),receipt);
  root.addEventListener('input',()=>{receipt.textContent='';clearTimeout(timer);timer=setTimeout(refresh,180);});
  range.onchange=refresh;
  root.addEventListener('change',()=>{clearTimeout(timer);refresh();});
  root.inert=true;
  Promise.all([loadConfig(api),import('../core/person_extractor.js')]).then(([cfg,mod])=>{
    collect=mod.collectPublicChatWindow;
    ready=true;
    root.inert=false;
    fill(inputLimits(cfg),resolveFeatureMaxTokens(cfg,single?'single':'scout'));
  }).catch(e=>{info.textContent=e.message;});
  return {root,read};
}
