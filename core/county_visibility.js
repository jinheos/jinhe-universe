// 只用 6.0 正式预设 ID 保存。姓名用于识别旧存档、联系人和叙事文本。
export const COUNTY_PRESETS = Object.freeze({
  "girl_dongbei_ren_xiaoman": "任小满",
  "girl_zhongyuan_xu_nan": "许楠",
  "girl_sichuan_deng_tao": "邓阿桃",
  "girl_beijing_zhao_xiaoxian": "赵小弦",
  "girl_sichuan_lin_yaqi": "林雅琪",
  "girl_sichuan_zhou_yurou": "周雨柔",
  "girl_sichuan_chen_mengyao": "陈梦瑶",
  "girl_sichuan_tang_shihan": "唐诗涵",
  "girl_sichuan_su_zixuan": "苏梓萱",
  "girl_sichuan_song_siyuan": "宋思媛",
  "girl_zhongyuan_han_yutang": "韩予棠",
  "girl_zhongyuan_shen_xiulian": "沈秀莲",
  "girl_suzhou_lu_man": "陆曼"
});
export const VISIBILITY_KEY = 'jinheCountyVisibilityV1';
export const VISIBILITY_NOTE = '本局仅允许当前可见的人物出场。历史中已隐去的旧识不再登场、传话或参与事件，不补全其姓名或身份。';

export const PEOPLE_KEY='jinhePeopleV1';
export function peopleScope(ctx) {
  return JSON.stringify([ctx.cardId||ctx.cardName,ctx.chatKey,ctx.branchKey||'b.main']);
}
export function countyFilter(ids = [], extra = {}) {
  const hidden = [...new Set([...Object.keys(COUNTY_PRESETS).filter(id => ids.includes(id)),...Object.keys(extra)])];
  const names = [...new Set(hidden.flatMap(id=>[COUNTY_PRESETS[id],extra[id]?.name]).filter(Boolean))];
  const tokens = [...hidden, ...names].sort((a,b)=>b.length-a.length);
  const hit = value => typeof value === 'string' && tokens.some(t => value.includes(t));
  const mask = value => typeof value === 'string' && hit(value)
    ? tokens.reduce((s, t) => s.replaceAll(t, '某位旧识'), value) : value;
  const blocked = row => typeof row === 'string' ? hit(row) :
    ['id','name','actorId','actorKey','actorName','girlId','girlName','personId','personName',
      'author','sender','recipient','targetGirlId','targetGirlName','contactName','displayName','from','to']
      .some(key => hit(row?.[key]));
  // 只投影临时展示或提示词，不把结果当作存档写回。
  function view(value) {
    if (!hidden.length || !value || typeof value !== 'object') return mask(value);
    if (Array.isArray(value)) return value.filter(row => !blocked(row)).map(view);
    return Object.fromEntries(Object.entries(value)
      .filter(([key, item]) => !hit(key) && !(item && !Array.isArray(item) && typeof item === 'object' && blocked(item)))
      .map(([key, item]) => [key, view(item)]));
  }
  return { hidden, names, hit, mask, blocked, view, active: !!hidden.length };
}

export function visibilityScope(ctx) {
  return JSON.stringify([ctx.chatKey, ctx.branchKey || 'b.main']);
}

export function scopedCountyFilter(ctx, metadata, book) {
  if (!ctx?.chatKey || ctx.isGroup) return countyFilter();
  const ids = ctx.cardId==='jinhe.modern.county' && metadata?.[VISIBILITY_KEY]?.[visibilityScope(ctx)];
  const rows=metadata?.[PEOPLE_KEY]?.[peopleScope(ctx)]?.rows||{};
  if(ctx.cardId==='jinhe.ancient.family' && book){
    const names=[...(Array.isArray(book.隐去)?book.隐去:[]),...(Array.isArray(book.回收)?book.回收.map(x=>x?.name):[])];
    return countyFilter([],{...rows,...Object.fromEntries(names.filter(n=>typeof n==='string'&&n).map(n=>['family:'+n,{name:n}]))});
  }
  return countyFilter(Array.isArray(ids) ? ids : [],rows);
}

// 酒馆生成的是独立请求数组，只替换请求内的文本副本，不操作 ctx.chat。
export function filterCountyPrompt(event, filter) {
  if (!filter.active) return;
  if (typeof event?.prompt === 'string') event.prompt = filter.mask(event.prompt);
  if (!Array.isArray(event?.chat)) return;
  for (let i = 0; i < event.chat.length; i++) {
    const row = event.chat[i];
    if (typeof row === 'string') { event.chat[i] = filter.mask(row); continue; }
    if (!row || typeof row !== 'object') continue;
    const content = Array.isArray(row.content)
      ? row.content.map(v => typeof v?.text === 'string' ? { ...v, text: filter.mask(v.text) } : v)
      : filter.mask(row.content);
    event.chat[i] = { ...row, content };
    if (filter.hit(row.name)) delete event.chat[i].name;
  }
}
