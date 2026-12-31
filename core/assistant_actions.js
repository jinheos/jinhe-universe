export const systemPrompt='你是金河操作助手。只解释已知信息，不声称已执行。只返回 JSON 对象，answer 是简短中文建议，route 可选 edit、people、events、play、studio、catalog。仅用户明确要求调整已提供数值时可另给 field（fields 数组下标，从 0 开始）和 value 数字。不要输出其他键、脚本或 Markdown。';

const SENSITIVE_RE=/sk-[a-z\d_-]{10}|bearer\s+[^\s]+|api[_-]?key|password|passwd|[a-z]:\\[^\s]+|\/(?:Users|home)\/[^\s]+|[\w.-]+@[\w.-]+\.[a-z]{2,}/gi;

export function redactText(raw){
 return String(raw??'').replace(SENSITIVE_RE,'[已脱敏]');
}

export function safeQuestion(input,max=500){
 const text=input.trim();
 if(!text||(max>0&&text.length>max)||/sk-[a-z\d_-]{10}|bearer\s|api[_-]?key|password|[<>]|https?:\/\/|[\w.-]+@[\w.-]+/i.test(text))throw Error('请检查问题长度，去掉密钥、地址和标签。');
 return text;
}

export function parseReply(text,rows,max=1000){
 const r=JSON.parse(String(text).trim().replace(/^\x60{3}(?:json)?\s*|\x60{3}$/gi,''));
 if(!r||typeof r.answer!=='string'||!r.answer.trim()||(max>0&&r.answer.length>max)||/[<>{}]/.test(r.answer)||
 Object.keys(r).some(k=>!['answer','route','field','value'].includes(k))||
 (r.route!=null&&!['edit','events','play','studio','people','catalog'].includes(r.route)))throw Error('建议无效');
 const out={answer:r.answer,route:r.route};
 if(r.field!=null||r.value!=null){
   const row=rows[r.field];
   if(!Number.isInteger(r.field)||!row||!Number.isFinite(r.value))throw Error('没有授权该数值');
   out.change={path:row.path,before:row.value,after:r.value};
 }
 return out;
}

export function verifyProposalFreshness(change,currentData){
 if(!change||!Array.isArray(change.path)||!change.path.length)return {fresh:false,reason:'提案缺少目标路径'};
 let cur=currentData;
 for(const seg of change.path){
  if(cur==null||typeof cur!=='object'||!Object.hasOwn(cur,seg)){
   return {fresh:false,reason:'目标字段已不存在，请重新检查'};
  }
  cur=cur[seg];
 }
 if(cur!==change.before){
  return {fresh:false,reason:`当前值已从 ${change.before} 变为 ${cur}，旧提案已失效，请重新预览`};
 }
 return {fresh:true,current:cur};
}

export function normalizeSessions(rawSessions,legacyHistory=[]){
 if(Array.isArray(rawSessions)&&rawSessions.length){
  return rawSessions
   .filter(x=>x&&typeof x.id==='string'&&typeof x.title==='string')
   .slice(0,12)
   .map(x=>({
    id:x.id,
    title:x.title.trim().slice(0,30)||'管家会话',
    records:Array.isArray(x.records)?x.records.slice(-30):[],
   }));
 }
 return [{id:'default',title:'默认会话',records:Array.isArray(legacyHistory)?legacyHistory.slice(-30):[]}];
}

export function createSession(sessions,title){
 const list=normalizeSessions(sessions);
 if(list.length>=12)throw Error('最多保留 12 个本档管家会话');
 const clean=String(title||'').replace(/[<>{}]/g,'').trim().slice(0,30)||('会话 '+(list.length+1));
 const item={id:'as_'+Date.now().toString(36)+'_'+list.length,title:clean,records:[]};
 return {sessions:[...list,item],activeId:item.id};
}

export function renameSession(sessions,id,title){
 const clean=String(title||'').replace(/[<>{}]/g,'').trim().slice(0,30);
 if(!clean)throw Error('会话名不能为空');
 return normalizeSessions(sessions).map(s=>s.id===id?{...s,title:clean}:s);
}

export function searchSessions(sessions,query=''){
 const kw=String(query||'').trim().toLowerCase();
 const list=normalizeSessions(sessions);
 if(!kw)return list;
 return list.filter(s=>s.title.toLowerCase().includes(kw)||s.records.some(r=>(r.question+r.answer).toLowerCase().includes(kw)));
}

export function exportRedactedSession(session){
 const title=redactText(session?.title||'管家会话');
 const lines=[`# 金河智能管家脱敏导出 · ${title}`,''];
 for(const r of session?.records||[]){
  lines.push('问：'+redactText(r.question));
  lines.push('答：'+redactText(r.answer));
  lines.push('');
 }
 return lines.join('\n');
}

export function diagnose(q,s,ctx){
 if(/关系|人物/.test(q))return ['在人物与关系里选择单向关系，原卡字段需单独确认。','people'];
 if(/手机|设备/.test(q))return [s.deviceEvidence?.mounted?'已发现当前卡的原生手机。':s.universalFeatures?.includes('device')?'本卡随身机已开启。':'请在本卡功能检查设备开关。','catalog'];
 if(/回复|模型/.test(q))return [s.generating?'当前仍在生成，请稍候。':ctx.generateRaw?'酒馆有生成接口，连接尚未测试。只记录的消息需要主动请求回复。':'未找到酒馆生成入口。','catalog'];
 if(/图/.test(q))return ['先在生图设置核对服务地址和工作流，未连接时可用本地图库。','catalog'];
 if(/背包|合成/.test(q))return ['先启用本档背包。合成不会改原卡库存。','play'];
 if(/楼|变量/.test(q))return [s.generating?'当前仍在生成。':ctx.chat?.at(-2)?.is_user?'请核对当前回答的变量和来源。':'上一楼没有玩家输入，不会借用其他楼。','edit'];
 return ['个人与家庭资产要分开选，请查看当前回答的原始路径。','edit'];
}
