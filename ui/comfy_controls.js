import { comfyBase, inspectWorkflow, probeComfy, readChatuComfy, readTavernComfy, WORKFLOW_LIMIT } from '../core/comfy_workflow.js';

export function createComfyControls({el,ch,baseIn,modelIn,modelList,keyIn}) {
  const ctx = () => globalThis.SillyTavern?.getContext?.();
  const stProxyChk = el('input',{type:'checkbox',checked:ch.useStProxy || (!ch.base && !ch.comfyWorkflow)});
  const wfArea = el('textarea',{className:'jh-textarea',rows:5,value:ch.comfyWorkflow||'',
    'aria-label':'ComfyUI API 工作流',placeholder:'在 ComfyUI 选择「文件 → 导出（API）」后导入 JSON。支持 %prompt% 和 %negative_prompt%。'});
  const status = el('div',{className:'jh-muted',role:'status',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}});
  const file = el('input',{type:'file',accept:'.json,application/json',style:{display:'none'}});
  baseIn.placeholder = '留空沿用酒馆地址或 http://127.0.0.1:8188';
  modelIn.placeholder = '仅工作流含模型占位符时需要';
  const show = text => { status.textContent = text; };
  const button = (text,fn) => el('button',{type:'button',className:'jh-btn jh-btn-xs',text,onClick:async e=>{
    const b=e.currentTarget;
    b.disabled=true;
    try { await fn(); } catch(err) { show(err.message || '读取失败，请检查设置。'); }
    finally { b.disabled=false; }
  }});
  function summarize(info) {
    return [
      '已解析 '+info.count+' 个节点。'+(info.inferred.length ? '已识别'+info.inferred.join('、')+'，生成时替换原文字。' : '已找到正向提示词。'),
      info.negative ? '' : '未识别负向节点。需要时请手动标记 %negative_prompt%。',
      info.output ? '' : '未识别常规图片输出，请确认工作流能保存图片。',
      info.models.length ? '固定模型为 '+info.models.join('、')+'。修改模型栏不会覆盖固定模型。' : '',
    ].filter(Boolean).join('\n');
  }
  function apply(source,desc) {
    const info=inspectWorkflow(source.workflow);
    if (wfArea.value.trim() && wfArea.value.trim() !== source.workflow.trim() &&
        !globalThis.confirm('要替换当前编辑框中的工作流吗？保存后才会更新金河配置。')) return;
    if (source.base) baseIn.value=source.base;
    if (source.model!==undefined) modelIn.value=info.modelSlot ? source.model : '';
    wfArea.value=JSON.stringify(info.graph);
    stProxyChk.checked=true;
    updateProxy();
    show(desc+'，尚未保存。\n'+summarize(info));
  }
  function updateProxy() {
    keyIn.disabled=stProxyChk.checked;
    keyIn.placeholder=stProxyChk.checked?'酒馆代理不使用此 Key':'直连服务的可选 Key';
  }
  stProxyChk.addEventListener('change',updateProxy);
  updateProxy();
  file.addEventListener('change',async()=>{
    const selected=file.files?.[0];
    if (!selected) return;
    try {
      if(selected.size>WORKFLOW_LIMIT*4) throw Error('工作流文件过大，请导出 API 格式。');
      apply({workflow:await selected.text()},'已导入工作流');
    } catch(err) {show(err.message);}
    finally {file.value='';}
  });
  async function test() {
    const url = comfyBase(baseIn.value,ctx());
    const raw=wfArea.value;
    show('正在从酒馆检查 '+url+'，不会生成图片…');
    let info,models;
    const lines=[];
    try {info=inspectWorkflow(raw);lines.push(summarize(info));} catch(err){lines.push('工作流 · '+err.message);}
    try {
      models=await probeComfy(ctx(),url);
      modelList.replaceChildren(...models.map(value=>el('option',{value})));
      lines.unshift('酒馆已连通，发现 '+models.length+' 个模型。');
      if(!stProxyChk.checked) lines.push('直连时浏览器还需要跨域权限，本次只验证了酒馆到服务的连接。');
      const names = info?.modelSlot ? [...info.models,modelIn.value.trim()||ctx()?.extensionSettings?.sd?.model] : info?.models;
      if(!models.length) lines.push('未列出可选模型。请在 ComfyUI 确认模型文件及加载节点。');
      if(names?.length) {
        const missing=names.filter(n=>!n||!models.includes(n));
        lines.push(missing.length?'模型列表中未找到 '+missing.map(n=>n||'未选择的模型').join('、'):'工作流中的模型已匹配。');
      }
    } catch(err) {lines.unshift(err.message);}
    show(lines.join('\n'));
  }
  const block=el('div',{className:'jh-nai-block'},[
    el('div',{className:'jh-muted',text:'只想沿用酒馆生图，可在上方选「酒馆自带 /sd」。下方可读取现有 ComfyUI 设置，也可手动填写服务地址和工作流。'}),
    el('div',{className:'jh-row-actions'},[
      button('读取酒馆配置',async()=>{show('读取中…');apply(await readTavernComfy(ctx()),'已读取酒馆的 ComfyUI 设置');}),
      button('读取智绘姬配置',()=>apply(readChatuComfy(ctx()),'已读取智绘姬的 ComfyUI 设置')),
      button('导入工作流',()=>file.click()),file,
      button('检查连接和工作流',test),
    ]),
    el('label',{className:'jh-check-inline'},[stProxyChk,el('span',{text:'通过酒馆代理生成（推荐，手机和局域网可用）'})]),
    el('label',{className:'jh-param-field'},[el('span',{text:'ComfyUI 工作流 JSON · 原生文生图必填'}),wfArea]),
    status,
    el('div',{className:'jh-muted',text:'读取后请保存五渠道设置，再选择 ComfyUI。普通 API 文件和带 prompt 外层的文件都可以。'}),
  ]);
  return {block,stProxyChk,wfArea,validate(){
    const raw=wfArea.value.trim();
    if (raw===ch.comfyWorkflow && baseIn.value.trim()===ch.base && stProxyChk.checked===ch.useStProxy) return;
    if (raw || stProxyChk.checked && baseIn.value.trim()) {
      comfyBase(baseIn.value,ctx());
      inspectWorkflow(raw);
    }
  }};
}
