// The web pane accepts semantic markup, never attributes, scripts or external resources.
export const tags='h1 h2 h3 h4 p b strong i em u s br small mark code pre section article aside header footer hr ul ol li blockquote details summary table th tr td thead tbody div span'.split(' ');
export function markup(raw='<h1>我的主页</h1><p>本局共 {{记录数}} 条记录</p>'){
  if(typeof raw!=='string'||!raw.trim()||raw.length>3600)throw Error('网页正文最多 3600 字');
  const stack=[];
  for(const token of raw.match(/<[^>]*>|[^<>]+|[<>]/g)||[]){
    if(!token.includes('<')&&!token.includes('>'))continue;
    const m=token.match(/^<(\/?)([a-z1-4]+)>$/);
    if(!m||!tags.includes(m[2]))throw Error('仅支持无属性的排版标签，不加载脚本、链接或外部资源');
    const [,end,k]=m;
    if(end){if(stack.pop()!==k)throw Error('网页标签未按顺序闭合');}
    else if(!['hr','br'].includes(k))stack.push(k);
    if(stack.length>16)throw Error('网页嵌套过深');
  }
  if(stack.length)throw Error('网页缺少结束标签');
  return raw;
}
export function webPage(spec,rows,color){
  const values={
    记录数:rows.length,预警数:rows.filter(x=>x.alert).length,
    库存:rows.filter(x=>x.page==='inventory').reduce((n,r)=>n+r.value,0),
    票数:rows.filter(x=>x.page==='poll').length,
    净额:(rows.filter(x=>x.page==='ledger').reduce((n,r)=>n+r.value,0)/100).toFixed(2)
  };
  const body=markup(spec.html).replace(/\{\{([^{}]+)\}\}/g,(_,k)=>Object.hasOwn(values,k)?String(values[k]):'—');
  const accent=/^#[0-9a-f]{6}$/i.test(color)?color:'#18453c';
  return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><style>body{font:15px/1.6 system-ui;margin:0;background:#fff;color:#26373a;overflow-wrap:anywhere}h1,header{padding:20px;background:'+accent+';color:white;margin:0;font-size:22px}h2,h3{color:'+accent+'}section,p,h2,h3,ul,table,details,article{margin:12px}summary{cursor:pointer}pre{white-space:pre-wrap}mark{background:#f6e4a6}td,th,aside,blockquote{padding:10px;background:#edf4ee}table{border-spacing:3px}hr{border:1px solid #eef1ef}</style>'+body;
}
