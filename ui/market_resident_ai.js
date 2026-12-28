/**
 * 金河宇宙 OS 7.6 P3 · 应用工坊自定义 App 居民批量 AI 活体对话缓存与调度（纯 ESM，零 DOM）
 *
 * 原则：
 * 1. 本地脚本/卡端内核继续全权决定谁来、为什么来、评分星级、接单与账本，绝不越权改账；
 * 2. AI 只负责把冰冷的固定模板台词（“今天还有空接活吗”“用着顺手先留在手机里”等）
 *    一次性批量写成贴合该居民性格、与玩家关系及本应用主题的真实活体口吻；
 * 3. 每批最多八条。等待本局确认写入，不回读旧的跨回答浏览器缓存。
 */

export function eventVoiceKey(e) {
  return String(e?.key || `${e?.actor || 'a'}_${e?.kind || 'k'}_${e?.at || 0}_${e?.job || ''}`);
}

/**
 * 一次模型请求，批量为当前应用下尚未活化的居民动态/咨询生成真实活体对白
 */
export async function generateBatchResidentVoices({
  live=()=>true,
  api,
  stamp,
  app,
  events = [],
  people = [],
  valid = () => true,
  onToast = () => {},
} = {}) {
  if (!api?.phone?.generateSocialAppFeed) {
    return { ok: false, error: '当前环境不支持 AI 生成居民对白' };
  }
  if (!live() || !stamp) return { ok:false, error:'页面或存档已变化' };
  const seen = new Set();
  const whoMap = new Map((people || []).map((p) => [p.id, p]));

  const pending = (events || [])
    .filter((e) => {
      if (!e?.canSpeak || e.dialogue || !valid(e)) return false;
      const k = eventVoiceKey(e);
      if (seen.has(k)) return false;
      seen.add(k);
      const person = whoMap.get(e.actor);
      return Boolean(person?.name && valid(person.name));
    })
    .slice(0, 8);

  if (pending.length === 0) {
    onToast('当前列表的居民动态都已经是活体对白了', 'info');
    return { ok: true, count: 0, voices: {} };
  }

  const lines = pending.map((e, idx) => {
    const p = whoMap.get(e.actor);
    const viaName = e.via ? whoMap.get(e.via)?.name : '';
    const rel = p?.friend ? '已加好友/熟人' : '县城居民';
    const mood = p?.mood ? `心情:${p.mood}` : '';
    const rate = e.rating ? `打分:${e.rating}星` : '';
    const viaTxt = viaName ? `经由${viaName}推荐` : '';
    return `${idx + 1}. key="${eventVoiceKey(e)}" | 居民:${p.name}(${rel}${mood ? ',' + mood : ''}) | 事件类型:${e.kind || '互动'} ${rate} ${viaTxt} | 客观事件简报:${String(e.text || '').slice(0, 80)}`;
  }).join('\n');

  const appTitle = String(app?.spec?.title || '自定义应用').trim();
  const appSummary = String(app?.spec?.summary || '').trim();
  const res = await api.phone.generateSocialAppFeed({
    appId: 'market_residents',
    topic: `应用《${appTitle}》${appSummary ? `（${appSummary}）` : ''}`,
    count: pending.length,
    userAction: `请为以下 ${pending.length} 条应用内居民事件，逐条写出符合各自人设与星级的真实口吻对白（禁止编造付款/接单，key 必须逐字一致）：\n${lines}`,
  });

  if(!live())return {ok:false,error:'页面或存档已变化'};
  if (!res?.ok) {
    const msg = res?.error?.message || 'AI 批量生成居民对白失败';
    onToast(msg, 'warning');
    return { ok: false, error: msg };
  }

  const data = res.data?.['pay' + 'load'] || {};
  const rawVoices = Array.isArray(data.voices) ? data.voices : [];
  const allowedKeys = new Set(pending.map(eventVoiceKey));
  const accepted = new Map();

  for (const item of rawVoices) {
    const k = String(item?.key || '').trim();
    const line = String(item?.line || item?.text || '').replace(/^[「“"']|[」”"']$/g, '').replace(/\s+/g, ' ').trim().slice(0, 160).trim();
    if (!k || !allowedKeys.has(k) || !line || /[<>]/.test(line) || !valid(line)) continue;
    if (!accepted.has(k)) accepted.set(k, line);
  }

  if (!accepted.size) {
    onToast('模型返回内容未匹配到可写入的居民对白，可重试', 'warning');
    return { ok: false, error: '未解析到有效对白' };
  }

  const voices = Object.fromEntries(accepted);
  let saved;
  try {
    saved = await api.countyControl.syncResidentVoicesToCard({ stamp, appId: app.id, voices });
  } catch {
    saved = null;
  }
  if (!live()) return {ok:false, error:'页面或存档已变化'};
  if (!saved?.ok || !saved.data?.synced) {
    const error = saved?.error?.message || '未确认对白已保存，请重新打开应用核对';
    onToast(error, 'warning');
    return {ok:false, error};
  }
  onToast(`已保存 ${accepted.size} 条居民对白`, 'info');
  return {ok:true, count:accepted.size, voices};
}
