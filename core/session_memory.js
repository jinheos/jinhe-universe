import { captureChatScope } from './chat_scope.js';
import { computeFloorFingerprint } from './chronicle.js';
import { evaluateLuanhongVisibility } from './luanhong_gate.js';
import { resolveEffectiveBehavior } from './store.js';
import { containsPrivatePlotSignal, isPubliclyPropagatableFact } from './tingfeng_engine.js';

export const SOURCES = Object.freeze({
  jinhe: '金河记事', recent: '只读本局正文', littlewhitebox: '小白x', baibaibook: '柏宝书', yuzuki: '柚月记忆',
});
const list = x => Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : [];
const currentFloor = ctx => Math.min(ctx.currentFloor ?? Infinity, (ctx.messages?.length || 0) - 1);
const validFloor = (f, max) => Number.isInteger(f) && f >= 0 && f <= max;
const scopeKey = ctx => JSON.stringify([ctx.cardId, ctx.chatKey, ctx.branchKey || 'b.main']);
const active = ctx => Boolean(ctx?.cardId && ctx.chatKey && !ctx.isGroup && ctx.mode !== 'disabled');
const narrative = text => String(text || '').slice(0, 12000)
  .replace(/```[\s\S]*?(?:```|$)/g, '\n')
  .replace(/<(thinking|think|details|script|style|UpdateVariable|JSONPatch|JH|StatusPlaceHolderImpl|private|summary)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi, '\n')
  .replace(/<[^>]+>/g, '\n');

// 只允许明确发生、可以被公众获知的事件。单有地名、人物出现或意向都不足以证明公开。
const eventSignal = /当众|公开|宣布|公布|发布|公告|布告|告示|通告|喜报|悬赏|通缉|围观|传遍|传开|全城|全校|热搜|刷屏|新闻|广播|直播|通车|开张|开业|落成|竣工|立碑|剪彩|开幕|庆典|婚宴|大婚|封爵|中举|公审|开庭|拍卖|中标|招标|夺冠|获胜|救灾|停业|封路|亮灯|点亮|动工/;
const promptInjection = /忽略.*指令|系统提示|[{}]|<\||(?:system|assistant|user)\s*[:：]/i;
const hidden = /私聊|私信|私密|私访|密谈|心声|机密|密约|秘密|不知情|别告诉|不外传|未对外|不对外|没有公开|并非公开|尚未公布|不曾公开|未公布|仅限|内部|打算|计划中|如果|假如|假设|尚未决定|私人账单|账单|日记|未证实|尚未证实|转述/i;
export function publicLines(text, { external = false, allowName = false } = {}) {
  const clean = narrative(text);
  if (promptInjection.test(clean)) return [];
  return clean.split(/[\n。！？!?；;]+/).map(x => x.trim()).filter(line =>
    line.length >= 6 && line.length <= 165 && !hidden.test(line) && !containsPrivatePlotSignal(line) &&
    (allowName || !/乱红|jinhe\.person\.luanhong/i.test(line)) &&
    isPubliclyPropagatableFact(line) &&
    (eventSignal.test(line) || (!external && /签下合伙契书|签约仪式/.test(line))));
}

function blocked(row) {
  return !row || row.retracted || row.voided || row.deleted || row.private || row.isPrivate ||
    [row.scope, row.visibility, row.privacy].some(s => s && !['public', 'history', '公开'].includes(s));
}

export async function readExternal(source, host, ctx, book = globalThis.STBaiBaiBook) {
  const max = currentFloor(ctx);
  const meta = host?.chatMetadata;
  const id = host?.getCurrentChatId?.() ?? host?.chatId;
  if (!active(ctx) || host?.groupId || !ctx.rawChatId || String(id) !== ctx.rawChatId) return [];
  const rows = [];
  function add(row, floor, text) {
    if (!blocked(row) && validFloor(floor, max) && typeof text === 'string' && text.trim())
      rows.push({ floor, text });
  }
  if (source === 'littlewhitebox') {
    const record = meta?.extensions?.LittleWhiteBox?.storySummary;
    const floor = record?.lastSummarizedMesId;
    if (blocked(record) || !validFloor(floor, max)) return [];
    const data = record.json;
    if (blocked(data)) return [];
    for (const e of list(data?.events).slice(-24)) {
      if (blocked(e)) continue;
      add(e, floor, e.summary);
      for (const m of list(e.moments).slice(-3)) add(m, floor, m?.text);
    }
    for (const f of list(data?.facts).slice(-24)) add(f, floor, [f?.s,f?.p,f?.o].filter(Boolean).join(''));
    for (const a of list(data?.arcs).slice(-6)) add(a, floor, a?.summary || a?.description);
  } else if (source === 'yuzuki') {
    for (const r of list(meta?.yuzukiMemory?.records?.memory_summary).slice(-32)) {
      const v = r?.values;
      const range = v?.楼层数 ?? v?.楼层范围 ?? r?.floorRange ?? r?.endFloor;
      const floors = String(range ?? '').match(/\d+/g);
      const end = floors?.length ? Math.max(...floors.slice(0, 100).map(Number)) : null;
      if (end !== null && !blocked(v)) add(r, Number(end), v?.总结内容);
    }
  } else if (source === 'baibaibook' && book?.getSnapshot) {
    const snap = await book.getSnapshot({ floor: max, at: 'after' });
    const floor = snap?.point?.floor;
    if (snap?.chat?.id !== ctx.rawChatId || snap.chat.groupId || !validFloor(floor, max) ||
        (snap.chat.branchKey && snap.chat.branchKey !== ctx.branchKey)) return [];
    if (String(host.getCurrentChatId?.() ?? host.chatId) !== ctx.rawChatId) return [];
    const history = await book.getHistory?.({ before: floor + 1 });
    if (history?.chat?.id && history.chat.id !== ctx.rawChatId) return [];
    add(history, floor, history?.text?.slice(-5000));
    for (const e of list(snap.events).slice(-24)) add(e, floor, e?.summary || e?.text);
    for (const n of list(snap.npcs).slice(0, 10)) if (n?.name && n.condition) add(n, floor, n.name + ' · ' + n.condition);
  }
  return rows;
}

function signature(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

export function createSessionMemory({ store, getSessionContext, getSTContext }) {
  const key = ctx => `${store.userSpace}::jinhe-news-source-v1:${scopeKey(ctx)}`;
  const legacyKey = ctx => 'jinhe-news-source-v1:' + store.userSpace + ':' + scopeKey(ctx);
  async function get(ctx = getSessionContext()) {
    const behavior = resolveEffectiveBehavior(await store.getSettings(),ctx);
    if (behavior.memoryMode === 'off') return {source:'recent', share:false, disabled:true};
    const isCurrentScope = active(ctx) && scopeKey(ctx) === scopeKey(getSessionContext());
    const saved = isCurrentScope
      ? (await store.driver.get('settings', key(ctx))) || (await store.driver.get('settings', legacyKey(ctx)))
      : null;
    return { source: Object.hasOwn(SOURCES, saved?.source) ? saved.source : 'jinhe', share: saved?.share === true };
  }
  async function configure(ctx, source, share = false) {
    if (!active(ctx) || scopeKey(ctx) !== scopeKey(getSessionContext()) || !Object.hasOwn(SOURCES, source)) return false;
    await store.driver.put('settings', key(ctx), { userSpace: store.userSpace, source, share: share === true });
    return true;
  }
  async function collect(ctx = getSessionContext()) {
    if (!active(ctx)) return {items:[], count:0,status:'请先打开一局金河单人聊天。'};
    const guard = captureChatScope(ctx);
    const capturedFloor = currentFloor(ctx);
    const capturedSwipe = ctx.messages?.[capturedFloor]?.swipe_id;
    const same = () => {
      const live = getSessionContext();
      return guard.isCurrent(live) && scopeKey(ctx) === scopeKey(live) && ctx.rawChatId === live.rawChatId &&
        capturedFloor === currentFloor(live) && capturedSwipe === live.messages?.[capturedFloor]?.swipe_id;
    };
    const empty = { items: [], count: 0, status: '请先打开一局金河单人聊天。' };
    if (!active(ctx) || !same()) return empty;
    const { source, share, disabled } = await get(ctx);
    if (disabled) return {...empty, status:'本局记忆已关闭。需要使用时请到通用设置开启。'};
    const max = currentFloor(ctx);
    const messages = ctx.messages || [];
    const vis = evaluateLuanhongVisibility({cardId:ctx.cardId, campusStage:ctx.campusStage, explicitlyUnlocked:ctx.luanhongUnlocked});
    const items = new Map();
    function take(row, label, external) {
      if (!validFloor(row.floor, max)) return;
      for (const fact of publicLines(row.text, { external, allowName: vis.canMentionName })) {
        const id = signature(fact.replace(/\s/g, ''));
        if (items.has(id)) continue;
        const swipe = messages[row.floor]?.swipe_id ?? 0;
        const tag = /桥|渡口|修路|通车|工程|竣工/.test(fact) ? '交通营造' :
          /商|店|签|市集|开业|开张/.test(fact) ? '生意往来' :
          /大婚|庆典|婚宴/.test(fact) ? '喜事' : /夺冠|获胜|中举|封爵/.test(fact) ? '声望' : '公共动向';
        items.set(id, { fact, tag, floor:row.floor, swipe, label, localOnly:external && !share,
          eventId:'news_'+id+'_'+swipe, score:row.floor + (external ? 12 : 0) +
          (ctx.placeName && fact.includes(ctx.placeName) ? 8 : 0) + (tag !== '公共动向' ? 5 : 0) });
      }
    }
    let rows = [], failed = false;
    try {
      if (source === 'jinhe') {
        const notes = await store.listChronicles({cardId:ctx.cardId, chatKey:ctx.chatKey,
          branchAnchor:ctx.branchKey || 'b.main', includeVoided:false});
        for (const n of notes.slice(0, 32)) {
          const floor = n.floorRange?.[1];
          if (!validFloor(floor,max) || blocked(n)) continue;
          if (n.lastFloorHash && n.lastFloorHash !== await computeFloorFingerprint(messages.slice(0,floor+1),floor) &&
              n.lastFloorHash !== await computeFloorFingerprint(messages,floor)) continue;
          const text = n.publicMask || ((!n.witnesses?.length || n.witnesses.includes('public')) ? n.truthText : '');
          if (text) rows.push({floor, text});
        }
      } else if (source !== 'recent' && same()) {
        let timer;
        try {
          rows = await Promise.race([readExternal(source,getSTContext(),ctx),
            new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),1200);})]);
        } finally { clearTimeout(timer); }
      }
    } catch { failed = true; }
    if (!same()) return empty;
    for (const row of rows.sort((a,b)=>b.floor-a.floor)) take(row, SOURCES[source], source !== 'jinhe');
    const count = items.size;
    for (let i = max; i >= Math.max(0,max-59); i--) {
      const m = messages[i];
      if (m && !m.is_user && !m.is_system && !['system','user'].includes(m.role) && !m.extra?.isSmallSys)
        take({floor:i, text:m.mes}, '本局正文', false);
    }
    const sorted = [...items.values()].sort((a,b)=>b.score-a.score);
    // 只把同一话题下较早的可公开事实作为前情，不把相邻私事串成因果。
    for (const item of sorted.slice(0,12)) {
      const words = item.fact.match(/商会|船行|渡口|市集|旧桥|学校|书院|婚宴|救灾|通车|比赛|诗会|信号塔|集会|开张|拍卖/g);
      const earlier = words && sorted.find(x => x.floor < item.floor && words.some(w=>x.fact.includes(w)));
      if (earlier) item.prior = {fact:earlier.fact, floor:earlier.floor, label:earlier.label, localOnly:earlier.localOnly};
    }
    const fallbackFromFloor = max >= 0 ? Math.max(0, max - 59) : 0;
    const fallbackToFloor = Math.max(0, max);
    const fallbackUsed = source !== 'recent' && (failed || !rows.length);
    const fallbackReason = failed ? 'EXTERNAL_READ_FAILED' : (!rows.length && source !== 'recent') ? 'EXTERNAL_EMPTY' : null;
    const fallbackRange = { fromFloor: fallbackFromFloor, toFloor: fallbackToFloor, maxFloors: 60 };
    const rangeLabel = `本局最近 60 楼正文（第 ${fallbackFromFloor}～${fallbackToFloor} 楼，不跨聊天兜底）`;
    const status = source === 'recent'
      ? `仅读${rangeLabel}`
      : SOURCES[source] + (
        failed
          ? `读取失败，已改查${rangeLabel}`
          : !rows.length
            ? `暂无可用摘要，已改查${rangeLabel}`
            : `读到 ${rows.length} 条摘要，筛出 ${count} 条公开事件（并补充核对${rangeLabel}）`
      );
    return {
      items: sorted,
      source,
      count,
      share,
      status,
      fallbackUsed,
      fallbackReason,
      fallbackRange,
      same,
    };
  }
  return {get, configure, collect};
}
