/**
 * 金河宇宙 OS · 「约定锦囊 × 行动灵感 × 只读岁时历」核心引擎
 *
 * 设计红线：
 * - 严格只读各卡自带时间变量，绝不接管各卡时间推进逻辑；
 * - 约定与手账仅存金河自有 IndexedDB，绝不篡改原卡 MVU 或世界书；
 * - 行动灵感支持副手实时推演与本地 0 耗兜底，且仅填入输入框绝不自动发送。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const IDEA_STYLE_TAGS = Object.freeze([
  { id: 'romance', label: '情感升温', hint: '拉近距离、打破客套、创造独处心动瞬间' },
  { id: 'sensual', label: '香艳契机', hint: '灯下贴近、衣容反差、微醺拉扯与试探底线' },
  { id: 'career', label: '权谋经营', hint: '商路筹谋、家族布局、势力博弈与立威' },
  { id: 'secret', label: '秘闻暗查', hint: '追查旧案、打探隐情、揭开暗线伏笔' },
  { id: 'travel', label: '游历奇遇', hint: '探访新地标、市井偶遇与风物见闻' },
]);

/**
 * 从最近 AI 回复中自动嗅探潜在的约定/承诺句，供玩家 1 秒记下
 */
export function extractCommitmentCandidates(messages = [], { cardId = null, campusStage = 0, luanhongUnlocked = false } = {}) {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const out = [];
  const seen = new Set();
  const cueRe = /(答应|约定|明日|明天|三日后|五日后|今晚|明晚|下周|周末|不见不散|等你|再来|交货|赴约|拜访|送你|陪你)/;

  for (let i = messages.length - 1; i >= Math.max(0, messages.length - 4); i -= 1) {
    const m = messages[i];
    if (!m || m.role === 'system' || m.is_user === true) continue;
    const raw = String(m.mes || '')
      .replace(/<(?:thinking|think|private|details|script|style|UpdateVariable|JSONPatch)\b[^>]*>[\s\S]*?<\/(?:thinking|think|private|details|script|style|UpdateVariable|JSONPatch)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .trim();
    const parts = raw.split(/[。！？!?\n]+/).map((s) => s.trim());
    for (const s of parts) {
      if (s.length < 8 || s.length > 72) continue;
      if (!cueRe.test(s)) continue;
      const safe = scrubLuanhongLeak(s, vis);
      if (!safe || seen.has(safe)) continue;
      seen.add(safe);
      out.push({ text: safe, floorIndex: i });
      if (out.length >= 3) return out;
    }
  }
  return out;
}

/**
 * 轻量检测是否有约定已接近/命中当前卡内日期
 */
export function detectDueCommitments(commitments = [], currentDateText = '') {
  const dateStr = String(currentDateText || '').trim();
  if (!dateStr) return [];
  return (Array.isArray(commitments) ? commitments : []).filter((c) => {
    if (!c || c.done || !c.dueDate) return false;
    const due = String(c.dueDate).trim();
    return due && (dateStr.includes(due) || due.includes(dateStr));
  });
}

export function buildActionIdeasPrompt({
  era = 'ancient',
  placeName = '',
  currentDate = '',
  actors = [],
  offStageCast = [],
  placeDirectory = [],
  selectedStyles = [],
  recentExcerpt = '',
} = {}) {
  const styleObjs = IDEA_STYLE_TAGS.filter((t) => selectedStyles.includes(t.id));
  const styleText = styleObjs.length
    ? styleObjs.map((s) => `${s.label}（${s.hint}）`).join('；')
    : '自由结合情感拉扯、时代生活与剧情推进';

  const system = [
    `你是金河宇宙的「剧情灵感策士」。当玩家卡剧情或想找点有趣/撩人的事做时，给出 3 条具体、有画面感、可直接演下去的行动建议。`,
    `偏好方向：${styleText}。`,
    `要求：禁止空泛口号（不要写“去提升好感”），每条必须给出可直接发给 AI 的第一人称开场动作或话术（30~65字）。`,
    `只输出纯 JSON，不要代码块：{"ideas":[{"kind":"情感升温","title":"短标题（6~12字）","prompt":"可直接填入输入框的行动/话术（30~65字）","actor":"关联人物名（可空）"}]}`,
  ].join('\n');

  const actorList = (Array.isArray(actors) ? actors : [])
    .slice(0, 5)
    .map((a) => `${a.name}${a.profile?.relationLabel ? `（${a.profile.relationLabel}）` : ''}`)
    .join('、');

  const spotHints = (Array.isArray(placeDirectory) ? placeDirectory : [])
    .filter((p) => p?.name)
    .slice(0, 6)
    .map((p) => `${p.name}${Array.isArray(p.frequentActors) && p.frequentActors.length ? `（常出没：${p.frequentActors.slice(0, 3).join('、')}）` : ''}`)
    .join('；');
  const offStageHint = (Array.isArray(offStageCast) ? offStageCast : [])
    .filter((a) => a?.name && (a.profile?.location || a.profile?.frequentPlaces?.length))
    .slice(0, 4)
    .map((a) => `${a.name}→${a.profile?.location || a.profile?.frequentPlaces?.[0]}`)
    .join('，');
  const user = [
    `时代：${era} | 当前时间：${currentDate || '当下'} | 地点：${placeName || '金河'}`,
    actorList ? `身旁/已知人物：${actorList}` : '',
    offStageHint ? `别处可寻人物：${offStageHint}` : '',
    spotHints ? `可前往设施：${spotHints}` : '',
    recentExcerpt ? `最近剧情：\n${recentExcerpt}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { system, user };
}

export function parseActionIdeas(rawText) {
  const str = String(rawText || '').trim();
  const match = str.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed?.ideas) && parsed.ideas.length > 0) {
        return parsed.ideas
          .map((it) => ({
            kind: String(it?.kind || '剧情灵感').slice(0, 12),
            title: String(it?.title || '下一步动作').slice(0, 24),
            prompt: String(it?.prompt || '').trim().slice(0, 140),
            actor: String(it?.actor || '').trim().slice(0, 20),
          }))
          .filter((it) => it.prompt);
      }
    } catch {
      // fall through
    }
  }
  return [];
}

function extractRecentStoryCues(recentText = '') {
  const clean = String(recentText || '')
    .replace(/<(?:thinking|think|private|details|script|style|UpdateVariable|JSONPatch)\b[^>]*>[\s\S]*?<\/(?:thinking|think|private|details|script|style|UpdateVariable|JSONPatch)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const quotes = [];
  const qRe = /[“「"]([^”」"]{4,36})[”」"]/g;
  let m;
  while ((m = qRe.exec(clean)) !== null) {
    const q = m[1].trim();
    if (q) quotes.push(q);
  }
  const lastQuote = quotes[quotes.length - 1] || '';
  return {
    clean,
    lastQuote,
    hasDrink: /酒|微醺|酒吧|骰子|干杯|喝|啤|KTV|卡座/i.test(clean),
    hasRain: /雨|伞|淋湿|屋檐|霓虹|夜风/i.test(clean),
    hasFood: /烧烤|夜市|烤串|吃|宵夜|面|火锅|摊/i.test(clean),
    hasMoney: /钱|账|买单|请客|红包|转账|赢|输|押注/i.test(clean),
    hasPhone: /手机|微信|消息|电话|拍|朋友圈|群里/i.test(clean),
    hasCar: /车|钥匙|电瓶|摩托|兜风|送你/i.test(clean),
  };
}

export function buildLocalActionIdeas({
  era = 'ancient',
  placeName = '',
  actors = [],
  offStageCast = [],
  placeDirectory = [],
  selectedStyles = [],
  recentText = '',
  seedOffset = 0,
  floorIndex = 0,
} = {}) {
  const actorNames = (Array.isArray(actors) ? actors : []).map((a) => String(a?.name || '').trim()).filter(Boolean);
  const mainActor = actorNames[0] || '她';
  const secondActor = actorNames[1] || '';
  const thirdActor = actorNames[2] || '';
  const loc = placeName || (era === 'wasteland' ? '哨站' : era === 'modern' ? '金河街头' : '雅间');
  const cues = extractRecentStoryCues(recentText);
  const targetOffActor = (Array.isArray(offStageCast) ? offStageCast : []).find(
    (a) => a?.name && (a.profile?.location || a.profile?.frequentPlaces?.length),
  );
  const targetSpot = (Array.isArray(placeDirectory) ? placeDirectory : []).find(
    (p) => p?.name && (!placeName || !placeName.includes(p.name.slice(0, 3))),
  ) || (Array.isArray(placeDirectory) ? placeDirectory[0] : null);

  const rotatePick = (pool) => {
    const valid = pool.filter((item) => item && item.prompt);
    if (valid.length <= 3) return valid;
    const shift = Math.abs(Math.trunc(Number(seedOffset) || 0) + Math.trunc(Number(floorIndex) || 0)) % valid.length;
    const picked = [];
    for (let i = 0; i < 3; i += 1) {
      picked.push(valid[(shift + i) % valid.length]);
    }
    return picked;
  };

  if (era === 'wasteland') {
    const pool = [
      cues.lastQuote
        ? {
            kind: '顺势接话',
            title: `顺着${mainActor}的话往下追问`,
            actor: mainActor,
            prompt: `我盯着${mainActor}的眼睛，接过她刚那句“${cues.lastQuote.slice(0, 18)}”，压低声音反问她是不是还有半句没敢明说。`,
          }
        : null,
      {
        kind: '香艳契机',
        title: '借检修灯火压近距离',
        actor: mainActor,
        prompt: `我顺手关掉外间主灯只留一道昏红应急灯，趁着递工具的空档自然握住${mainActor}微凉的手腕，低声问她今夜值班冷不冷。`,
      },
      {
        kind: '权谋经营',
        title: '盘点紧俏物资立规矩',
        actor: mainActor,
        prompt: `我把最新清点出的燃料与净水账单摊在铁桌上，向${mainActor}提出一套新的物资配给方案，顺便试探附近势力的真实动向。`,
      },
      {
        kind: '秘闻暗查',
        title: '截听 93.7 频段暗语',
        actor: '',
        prompt: `我拧亮电台旋钮调到杂音最重的旧频段，记下刚才飘过的半句陌生呼号，准备查清${loc}外围到底藏着什么人。`,
      },
    ];
    return rotatePick(pool);
  }

  if (era === 'modern' || era === 'carnation') {
    const pool = [];
    if (cues.lastQuote) {
      pool.push({
        kind: '接住话题',
        title: `笑回${mainActor}刚那句话`,
        actor: mainActor,
        prompt: `我偏头看着${mainActor}笑了一声，顺着她刚那句“${cues.lastQuote.slice(0, 18)}”往下逗她：“行啊，那今晚全听你的，输了可不许耍赖。”`,
      });
    }
    if (cues.hasDrink) {
      pool.push({
        kind: '酒桌起哄',
        title: `摇骰子跟${mainActor}赌一局`,
        actor: mainActor,
        prompt: `我拎起桌上的骰盅晃了两下，眼神落在${mainActor}身上挑眉笑道：“光干坐着没意思，咱俩先开一局，谁输谁老实回答一个真心话。”`,
      });
    }
    if (cues.hasRain) {
      pool.push({
        kind: '雨夜拉近',
        title: `趁雨势大替${mainActor}挡风`,
        actor: mainActor,
        prompt: `外头雨丝越刮越斜，我往${mainActor}身边挪了半寸挡住吹进来的冷风，顺手把外套搭到她肩上：“别逞强，淋感冒明天谁陪我逛夜市。”`,
      });
    }
    if (cues.hasFood) {
      pool.push({
        kind: '夜市烟火',
        title: `加点几串烤串招呼大伙`,
        actor: mainActor,
        prompt: `我冲摊主扬声加了一把掌中宝和两瓶冰啤，转头把刚烤好最嫩的那串先递到${mainActor}手里：“趁热吃，今晚这顿算我的。”`,
      });
    }
    if (cues.hasMoney) {
      pool.push({
        kind: '江湖体面',
        title: `爽快买单顺势立人情`,
        actor: mainActor,
        prompt: `我直接把账单按在手底下摆了摆手：“在${loc}哪有让女生掏钱的理，今晚我请，回头记得给我留个面子就行。”`,
      });
    }
    if (cues.hasCar) {
      pool.push({
        kind: '夜色兜风',
        title: `晃车钥匙约${mainActor}去兜风`,
        actor: mainActor,
        prompt: `我指尖转着车钥匙朝${mainActor}扬了扬下巴：“这儿太吵了，待会儿散场坐我车去金水桥吹会儿风，顺路送你回去。”`,
      });
    }
    if (secondActor) {
      pool.push({
        kind: '修罗场试探',
        title: `故意照顾${secondActor}看${mainActor}反应`,
        actor: secondActor,
        prompt: `我先顺手帮${secondActor}添满杯子低声聊了两句，余光却不动声色地瞥向一旁的${mainActor}，看她眉梢是不是微微翘了起来。`,
      });
    }
    if (thirdActor) {
      pool.push({
        kind: '拉拢气氛',
        title: `把${thirdActor}也拉进这轮局里`,
        actor: thirdActor,
        prompt: `我冲旁边安静看戏的${thirdActor}扬了扬下巴：“别光坐着笑呀，${loc}难得凑这么齐，你也来出个主意。”`,
      });
    }
    pool.push({
      kind: '微醺试探',
      title: `俯身凑近${mainActor}说句悄悄话`,
      actor: mainActor,
      prompt: `趁着四周喧闹没人注意，我稍稍偏身凑到${mainActor}耳边压低声音：“刚才一直看你忍着笑，老实交代，心里打什么主意呢？”`,
    });
    if (pool.length < 2) {
      pool.push({
        kind: '情感升温',
        title: `约${mainActor}出去透口气`,
        actor: mainActor,
        prompt: `我朝${mainActor}偏了偏头笑道：“里头有点闷，跟我出去吹会儿风吧，顺便单独聊两句。”`,
      });
    }
    if (targetOffActor) {
      const spot = targetOffActor.profile?.location || targetOffActor.profile?.frequentPlaces?.[0] || '老街';
      pool.push({
        kind: '转场偶遇',
        title: `顺路去「${spot}」找${targetOffActor.name}`,
        actor: targetOffActor.name,
        prompt: `我起身理了理衣领，打算先离开${loc}，顺路拐去「${spot}」转一圈，看看能不能正好碰上${targetOffActor.name}。`,
      });
    } else if (targetSpot) {
      pool.push({
        kind: '换个场子',
        title: `提议转场去「${targetSpot.name}」`,
        actor: mainActor,
        prompt: `我看了眼时间，朝${mainActor}偏头提议：“${loc}坐得差不多了，要不要换个地儿，去「${targetSpot.name}」接着玩？”`,
      });
    }
    if (pool.length < 3) {
      pool.push({
        kind: '秘闻暗查',
        title: `顺藤摸瓜打听${loc}近况`,
        actor: '',
        prompt: `我留了个心眼，不动声色地向旁人打听起刚才话里一闪而过的那个名字，看看${loc}背后还藏着什么隐情。`,
      });
    }
    return rotatePick(pool);
  }

  // ancient 古风
  const wantSensual = selectedStyles.includes('sensual') || selectedStyles.length === 0;
  const wantCareer = selectedStyles.includes('career') || selectedStyles.length === 0;
  const pool = [
    cues.lastQuote
      ? {
          kind: '顺势接话',
          title: `借${mainActor}之言反问深意`,
          actor: mainActor,
          prompt: `我指尖轻叩案沿，顺着${mainActor}方才那句“${cues.lastQuote.slice(0, 18)}”含笑反问，静待她如何接招。`,
        }
      : null,
    wantSensual
      ? {
          kind: '香艳契机',
          title: '俯身续茶暗试心防',
          actor: mainActor,
          prompt: `我起身绕过案几亲自替${mainActor}续上一盏热茶，借着递盏之势让指节轻轻擦过她温润手背，压低声音笑问：“姑娘这般端着，手心怎么反倒这么烫？”`,
        }
      : {
          kind: '情感升温',
          title: '赠一物定下私下之约',
          actor: mainActor,
          prompt: `我从袖中取出一枚随身物件推到${mainActor}手边，温声约定三日后傍晚在西河渡口再见，只谈私事、不谈买卖。`,
        },
    wantCareer
      ? {
          kind: '权谋经营',
          title: '抛出筹码反客为主',
          actor: mainActor,
          prompt: `我不紧不慢地合上文书，直视${mainActor}的双眼，提出一条既护住她私产权属、又能撬动金河漕运的新契约，试探她的真正气魄。`,
        }
      : {
          kind: '游历奇遇',
          title: '微服步入西河茶楼听风',
          actor: '',
          prompt: `我暂别${loc}，缓步踱到桥头茶楼拣了个靠窗雅座，要了一壶清茶，静听往来船客与掌柜闲谈城中八家近来的暗流。`,
        },
    {
      kind: '秘闻暗查',
      title: '追问九号船旧年隐情',
      actor: mainActor,
      prompt: `我目光落在案上那枚旧船契的边角印记上，不动声色地向${mainActor}探问当年那桩鲜为人知的旧事，留意她眉眼间的细微变化。`,
    },
  ];
  return rotatePick(pool);
}

/**
 * 轻量只读「岁时历」聚合器：把当前日期 + 约定 + 手账 + 绘卷按时间线收拢展示
 */
export function buildReadOnlyCalendarTimeline({
  currentDate = '',
  timeSlot = '',
  weather = '',
  commitments = [],
  moments = [],
  illustrations = [],
} = {}) {
  const groups = new Map();
  const addEntry = (dateKey, entry) => {
    const key = String(dateKey || currentDate || '未记时日').trim() || '未记时日';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  };

  for (const c of Array.isArray(commitments) ? commitments : []) {
    addEntry(c.dueDate || c.createdDate || currentDate, {
      kind: 'commitment',
      badge: c.done ? '已履约' : '约定',
      title: c.actorName ? `${c.actorName} · ${c.text}` : c.text,
      done: Boolean(c.done),
    });
  }

  for (const m of Array.isArray(moments) ? moments : []) {
    addEntry(m.dateText || m.timeText || currentDate, {
      kind: 'moment',
      badge: '手账',
      title: m.title || m.quote?.slice(0, 28) || '珍藏瞬间',
      quote: m.quote || '',
    });
  }

  for (const ill of Array.isArray(illustrations) ? illustrations : []) {
    addEntry(currentDate || '绘卷留痕', {
      kind: 'illust',
      badge: '绘卷',
      title: `第 ${ill.floorId} 楼绘卷`,
      quote: ill.caption || '',
    });
  }

  return {
    header: {
      date: currentDate || '当前时日',
      timeSlot: timeSlot || '',
      weather: weather || '',
    },
    days: Array.from(groups.entries()).map(([date, entries]) => ({ date, entries })),
  };
}

/**
 * v4.0 R2.2 统一事件消费器：从已核实事件中提取明确约定候选
 * 红线：无明确约定/见面时间依据时返回 null，绝不凭表白等纯情绪事件强行造提醒。
 */
const EVENT_COMMITMENT_CUE_RE =
  /(约定|约好|说好|答应|明日|明天|第二天|明晚|后天|三日后|五日后|今晚|下周|周末|不见不散|等你|赴约|见面|碰面|交货|拜访)/;
const EVENT_DUE_TIME_RE =
  /(第二天[早中晚夜]?|明[天日][早中晚夜]?|明晚|后天[早中晚夜]?|今晚|三日后|五日后|下周[一二三四五六日天]?|周末)/;

export function extractEventCommitmentCandidate(event = null) {
  if (!event || typeof event !== 'object' || event.status !== 'confirmed') return null;
  const evidence = Array.isArray(event.evidence) ? event.evidence : [];
  const explicitClause = evidence.find((e) => e && e.type === 'commitment_clause');
  const candidateText = String(explicitClause?.excerpt || event.rawText || event.summary || '').trim();
  if (!candidateText) return null;

  if (!explicitClause && !EVENT_COMMITMENT_CUE_RE.test(candidateText)) {
    return null;
  }

  const dueMatch = candidateText.match(EVENT_DUE_TIME_RE);
  const actorName = Array.isArray(event.actors)
    ? String(event.actors.find((a) => a && a !== 'player') || event.actors[0] || '').trim()
    : '';
  return {
    actorName: actorName.slice(0, 24),
    text: candidateText.slice(0, 140),
    dueDate: dueMatch ? dueMatch[1] : '',
    sourceEventId: event.eventId,
    sourceEventRevision: Number(event.revision) || 1,
    sourceFloorIndex: Number(event.source?.floorIndex) || 0,
    sourceSwipeId: Number(event.source?.swipeId) || 0,
    sourceContentHash: event.source?.contentHash || null,
    sourceMessageId: event.source?.messageKey || null,
  };
}

/**
 * R3.4 约定与失效事件联动：清理已作废/替代事件关联的约定提醒，防止过期提醒继续触发
 */
export function pruneInvalidCommitments(commitments = [], { voidedEventIds = [] } = {}) {
  const voidSet = new Set((Array.isArray(voidedEventIds) ? voidedEventIds : []).map(String));
  const active = [];
  const removed = [];
  for (const c of Array.isArray(commitments) ? commitments : []) {
    if (!c || typeof c !== 'object') continue;
    if (c.sourceEventId && voidSet.has(String(c.sourceEventId))) {
      removed.push({ ...c, invalidatedReason: 'SOURCE_EVENT_VOIDED' });
      continue;
    }
    active.push(c);
  }
  return { active, removed };
}
