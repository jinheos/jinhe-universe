// ComfyUI API 工作流。只读取节点数据，不运行导入内容。
export const WORKFLOW_LIMIT = 200000;
const record = x => x && typeof x === 'object' && !Array.isArray(x);
const bad = (message, code = 'BAD_COMFY_WORKFLOW') => { throw Object.assign(new Error(message), {code}); };

export function comfyBase(address, ctx) {
  const input = String(address || ctx?.extensionSettings?.sd?.comfy_url || 'http://127.0.0.1:8188').trim();
  let u;
  try { u = new URL(input); } catch {}
  if (!u || !['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) {
    bad('ComfyUI 地址应为 http(s) 服务地址，不能带密码、查询参数或网页片段。', 'BAD_COMFY_URL');
  }
  return u.href.replace(/\/+$/, '').replace(/\/(?:prompt|system_stats|object_info|api\/sd\/comfy\/generate)$/i, '');
}

function parseWorkflow(raw) {
  if (!raw?.trim()) bad('请导入 ComfyUI 的 API 格式工作流，或点击「读取酒馆配置」。', 'MISSING_COMFY_WORKFLOW');
  if (raw.length > WORKFLOW_LIMIT) bad('工作流超过 20 万字符，请导出精简的 API 格式，不要嵌入图片。');
  let value;
  try {
    value = JSON.parse(raw.trim());
    if (typeof value === 'string') value = JSON.parse(value);
  } catch { bad('工作流 JSON 解析失败，请检查引号、逗号或重新导出 API 格式。'); }
  if (record(value?.prompt) && !value.prompt.class_type) value = value.prompt;
  if (Array.isArray(value?.nodes) || Array.isArray(value?.links)) bad('这是画布文件。请回到 ComfyUI，选择「文件 → 导出（API）」再导入。');
  if (!record(value) || !Object.keys(value).length || Object.values(value).some(n => !record(n?.inputs) || !n.class_type || typeof n.class_type !== 'string')) {
    bad('找不到有效节点。请使用包含 class_type 和 inputs 的 ComfyUI API 工作流。');
  }
  const stack = [[value,0]];
  while (stack.length) {
    const [item,depth] = stack.pop();
    if (depth > 64) bad('工作流嵌套过深，请检查导出文件。');
    for (const [key,v] of Object.entries(item)) {
      if (['__proto__','constructor','prototype'].includes(key)) bad('工作流包含不支持的字段。');
      if (v && /^(?:api[_-]?key|authorization|access[_-]?token|password|secret[_-]?key)$/i.test(key)) bad('工作流中有密钥字段。请先移除，不要将密钥保存到工作流。');
      if (typeof v === 'object' && v) stack.push([v,depth+1]);
    }
  }
  return value;
}

// 只沿实际采样条件追溯；有多个候选时要求指定标记，不猜节点编号。
export function inspectWorkflow(raw) {
  const graph = parseWorkflow(raw);
  const nodes = Object.values(graph);
  const marked = re => nodes.some(n => re.test(JSON.stringify(n.inputs)));
  const candidates = {positive:new Set(),negative:new Set()};
  for (const polarity of Object.keys(candidates)) {
    const visit = [];
    for (const n of nodes) {
      const link = n.inputs[polarity];
      if (Array.isArray(link)) visit.push(link[0]);
    }
    const seen = new Set();
    while (visit.length) {
      const id = String(visit.pop());
      if (seen.has(id) || !Object.hasOwn(graph,id)) continue;
      seen.add(id);
      const n = graph[id];
      if (/CLIPTextEncode|TextEncode/i.test(n.class_type) && typeof n.inputs.text === 'string') {
        candidates[polarity].add(id);
        continue;
      }
      if (/Sampler|Guider|ControlNetApplyAdvanced/i.test(n.class_type)) continue;
      for (const [k,v] of Object.entries(n.inputs)) {
        if (Array.isArray(v) && /^(?:conditioning(?:_\d+)?|positive|negative|cond|text)$/.test(k) && k !== (polarity === 'positive' ? 'negative' : 'positive')) visit.push(v[0]);
      }
    }
  }
  const inferred = [];
  const pos = [...candidates.positive], neg = [...candidates.negative];
  if (!marked(/%prompt%/i)) {
    if (pos.length !== 1 || neg.includes(pos[0]) || /%negative_prompt%/i.test(graph[pos[0]].inputs.text)) {
      bad('未能唯一识别正向提示词。请在正向编码节点把 text 设为 "%prompt%"。', 'COMFY_PROMPT_MISSING');
    }
    graph[pos[0]].inputs.text = '%prompt%';
    inferred.push('正向节点 '+pos[0]);
  }
  if (!marked(/%negative_prompt%/i) && neg.length === 1 && !pos.includes(neg[0]) && !/%prompt%/i.test(graph[neg[0]].inputs.text)) {
    graph[neg[0]].inputs.text = '%negative_prompt%';
    inferred.push('负向节点 '+neg[0]);
  }
  const models = [...new Set(nodes.flatMap(n => [n.inputs.ckpt_name,n.inputs.unet_name]).filter(x => typeof x === 'string' && x && !x.includes('%')))];
  return { graph, inferred, models, count:nodes.length, negative:marked(/%negative_prompt%/i),
    modelSlot:marked(/%(?:model|model_name)%/i), output:nodes.some(n=>/SaveImage|PreviewImage|ImageSave/i.test(n.class_type)) };
}

export function fillComfyGraph(info, slots) {
  function slot(name) {
    const value = Object.hasOwn(slots,name.toLowerCase()) ? slots[name.toLowerCase()] : undefined;
    if (value == null || value === '') {
      if (name.toLowerCase()==='negative_prompt') return '';
      bad('工作流需要 %'+name+'%，请在工作流中填入对应值或补全酒馆生图设置。');
    }
    return value;
  }
  function fill(v) {
    if (Array.isArray(v)) return v.map(fill);
    if (record(v)) return Object.fromEntries(Object.entries(v).map(([k,val])=>[k,fill(val)]));
    if (typeof v !== 'string') return v;
    const exact = /^%([a-z_0-9]+)%$/i.exec(v);
    if (exact) return slot(exact[1]);
    return v.replace(/%([a-z_0-9]+)%/gi,(all,key)=>String(slot(key)));
  }
  if (info.modelSlot && !slots.model_name) bad('工作流使用模型占位符，请填写或从列表选择模型文件名。','COMFY_MODEL_MISSING');
  return Object.fromEntries(Object.entries(info.graph).map(([id,n])=>[id,{...n,inputs:fill(n.inputs)}]));
}

export function readChatuComfy(ctx) {
  const cfg = ctx?.extensionSettings?.['st-chatu8'];
  if (!cfg) bad('没有检测到智绘姬配置。请确认已启用智绘姬并保存设置，或导入 API 工作流。','CHATU_NOT_FOUND');
  if (!cfg.comfyuiUrl) bad('智绘姬未配置 ComfyUI 服务地址，请先在智绘姬中设置。');
  const current = cfg.worker || cfg.workers?.[cfg.workerid];
  if (!current) bad('智绘姬未提供当前文生图工作流，请导入 ComfyUI API 工作流。');
  const model = cfg.MODEL_NAME && cfg.MODEL_NAME !== '连接后选择' ? String(cfg.MODEL_NAME) : '';
  return { base:comfyBase(cfg.comfyuiUrl), model, workflow:typeof current === 'string' ? current : JSON.stringify(current) };
}

async function request(ctx, name, body, fetchImpl) {
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),12000);
  try {
    const r = await fetchImpl('/api/sd/comfy/'+name,{
      method:'POST', headers:{...ctx?.getRequestHeaders?.(),'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:controller.signal
    });
    if (!r.ok) throw Error('HTTP '+r.status);
    return name==='ping' ? true : await r.json();
  } catch {
    const why = {
      ping:'酒馆连不上 ComfyUI。请确认它已启动，并从运行酒馆的电脑检查地址和端口。',
      models:'服务已连通，但读取模型失败。请检查 ComfyUI 的 /object_info 或自定义加载器。',
      workflow:'酒馆工作流读取失败，请先在酒馆「图片生成」选择并保存 ComfyUI 工作流。'
    };
    bad(why[name],'COMFY_'+name.toUpperCase()+'_FAILED');
  } finally {clearTimeout(timeout);}
}

export async function readTavernComfy(ctx, fetchImpl=globalThis.fetch) {
  const sd = ctx?.extensionSettings?.sd;
  if (!sd?.comfy_workflow || !sd.comfy_url) bad('请先在酒馆「图片生成」里选择 ComfyUI，填写地址并选好工作流。');
  const base = comfyBase(sd.comfy_url);
  const data = await request(ctx,'workflow',{file_name:sd.comfy_workflow},fetchImpl);
  return {base,model:sd.model || '',workflow:typeof data==='string'?data:JSON.stringify(data)};
}

export async function probeComfy(ctx, address, fetchImpl=globalThis.fetch) {
  const url = comfyBase(address,ctx);
  await request(ctx,'ping',{url},fetchImpl);
  const rows = await request(ctx,'models',{url},fetchImpl);
  if (!Array.isArray(rows)) bad('服务已连接，未收到可用的模型列表。');
  return rows.map(row=>typeof row==='string'?row:row?.value).filter(v=>typeof v==='string' && v);
}

// 浏览器直连只跟踪本任务的 prompt_id；不发 /interrupt，避免中断他人的任务。
export async function directComfy({url,graph,headers,fetchImpl,signal,progress}) {
  const options = {headers,signal,redirect:'error'};
  const res = await fetchImpl(url+'/prompt',{...options,method:'POST',body:JSON.stringify({prompt:graph})});
  if (!res.ok) bad('ComfyUI 未接受工作流，请核对模型名、节点和输出。HTTP '+res.status,'COMFY_REJECTED');
  const id = (await res.json())?.prompt_id;
  if (!id || typeof id!=='string') bad('ComfyUI 没有返回任务编号，请核实服务地址。','COMFY_NO_ID');
  progress?.('已进入 ComfyUI 队列，等待出图');
  for (;;) {
    const r = await fetchImpl(url+'/history/'+encodeURIComponent(id),options);
    if (!r.ok) bad('无法查询 ComfyUI 任务状态。HTTP '+r.status,'COMFY_HISTORY');
    const job = (await r.json())?.[id];
    if (job) {
      if (job.status?.status_str==='error') bad('ComfyUI 执行失败，请查看对应任务的节点报错。','COMFY_EXECUTION');
      const file = Object.values(job.outputs || {}).flatMap(o=>o.images || []).find(f=>f?.filename);
      if (!file) bad('没有找到图片，请添加并连接 SaveImage 或 PreviewImage 输出节点。','COMFY_NO_IMAGE');
      const query = new URLSearchParams({filename:file.filename,subfolder:file.subfolder||'',type:file.type||'output'});
      progress?.('正在读取图片');
      return fetchImpl(url+'/view?'+query,options);
    }
    await new Promise((resolve,reject)=>{
      if (signal?.aborted) return reject(Error('已停止等待'));
      const abort=()=>{clearTimeout(timer);reject(Error('已停止等待'));};
      const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},1000);
      signal?.addEventListener('abort',abort,{once:true});
    });
  }
}

export function prepareComfy({base,chCfg,stContext,headers,finalPrompt,finalNeg,effWidth,effHeight,effSteps,effScale,effSeed}) {
  const url = comfyBase(base, stContext);
  const info = inspectWorkflow(chCfg.comfyWorkflow);
  const sd = stContext?.extensionSettings?.sd || {};
  const model = chCfg.model || (info.modelSlot ? sd.model : '') || '';
  const graph = fillComfyGraph(info, {
    prompt:finalPrompt,negative_prompt:finalNeg,width:effWidth,height:effHeight,steps:effSteps,
    cfg:effScale,scale:effScale,cfg_scale:effScale,seed:effSeed,model,model_name:model,
    sampler:sd.sampler,sampler_name:sd.sampler,scheduler:sd.scheduler,vae:sd.vae,
    denoise:sd.denoising_strength,clip_skip:sd.clip_skip,
  });
  const effModel = info.models[0] || model;
  if (chCfg.useStProxy !== false) {
    delete headers.Authorization;
    Object.assign(headers,stContext?.getRequestHeaders?.() || {});
    // 酒馆服务端原样转发 body.prompt，必须是含 prompt 的完整请求字符串。
    return {endpoint:'/api/sd/comfy/generate',effModel,bodyPayload:{url,prompt:JSON.stringify({prompt:graph})}};
  }
  return {endpoint:url,effModel,directJob:opts => directComfy({url,graph,...opts})};
}

export function decodeComfy(json,encodeBinaryImage,maxSize) {
  const format = String(json.format || '').toLowerCase().replace(/^image\//, '').replace(/^jpg$/, 'jpeg');
  if (!/^(png|jpeg|webp|gif)$/.test(format)) return {ok:false,code:'COMFY_FORMAT',message:'请让工作流输出 PNG、JPEG 或 WebP 图片。'};
  if (json.data.length > maxSize) return {ok:false,code:'FILE_TOO_LARGE',message:'图片超过 10 MiB，请降低分辨率。'};
  try {
    const bytes = Uint8Array.from(atob(json.data),c=>c.charCodeAt(0));
    return encodeBinaryImage(bytes,'image/'+format);
  } catch {
    return {ok:false,code:'COMFY_DATA',message:'酒馆返回的图片编码无效，请检查输出节点。'};
  }
}
