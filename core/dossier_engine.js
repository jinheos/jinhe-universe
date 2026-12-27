/**
 * 金河宇宙 OS · 「细察密档」全量解析、增量接续与时代提示词引擎
 *
 * 吸收 unified-statusbar 大调查（investigation / parser / merge）的核心结构：
 * - 严格使用【字段名】内容的免 Markdown 格式，兼容大小模型；
 * - 支持全量细察 + 接续细察（<DIFF>/<NEW> 增量合并，保留历史快照见证角色随剧情演化）；
 * - 三档风味可选（full 完整密档 / flirt 暧昧撩人 / elegant 含蓄雅致），默认 full；
 * - 零第三方数据库依赖、绝不篡改原卡 MVU 或世界书，严格受 luanhong_gate 防剧透门禁约束；
 * - 未配文房副手时基于角色真实 MVU 数据生成本地初勘密档，开箱即有完整阅读体验。
 */

export const DOSSIER_SPICE_LEVELS = Object.freeze([
  { id: 'full', label: '完整密档', hint: '全字段深度感官、纯洁/亲密统计、身体细部与心防剖析' },
  { id: 'flirt', label: '暧昧撩人', hint: '侧重风韵气息、私密穿搭、隐秘心动与欲拒还迎的拉扯' },
  { id: 'elegant', label: '含蓄雅致', hint: '侧重仪态身段、衣容妆造、身世暗流与含蓄情愫' },
]);

export const DOSSIER_DIRECTIONS = Object.freeze([
  {
    id: 'creative_spicy',
    label: '🔥 随心发散（世界书·瑟瑟深挖）',
    shortLabel: '随心发散·瑟瑟深挖',
    hint: '读取角色世界书（含隐秘设定），大胆发散私密细节、感官开发与更瑟瑟的亲密推进方向',
  },
  {
    id: 'grounded',
    label: '📖 考据还原（记忆 + 世界书）',
    shortLabel: '考据还原·记忆+世界书',
    hint: '严格对照本局聊天记忆、太史令卷宗与角色世界书实事求是调查，不凭空编造未发生事实',
  },
]);

export const FIELD_ALIASES = Object.freeze({
  name: ['姓名', '角色名', '人物名'],
  sex: ['性别'],
  age: ['年龄', '芳龄'],
  description: ['特写', '人物特写', '形象特写'],
  body: ['身材数据', '身段数据', '体态数据'],
  dailyClothes: ['日常服装风格', '日常衣容风格', '日常穿搭风格'],
  privateClothes: ['私密服装风格', '贴身衣着风格', '私密穿搭风格'],
  makeup: ['妆容风格', '妆面风格'],
  orientation: ['性取向', '情爱倾向'],
  coreFetishes: ['核心性癖', '隐秘偏好', '核心癖好'],
  shameIndex: ['羞耻指数', '矜持指数'],
  confidenceIndex: ['性自信指数', '情场自信指数', '魅力自信指数'],
  opennessIndex: ['性开放度', '情爱开放度', '心防开放度'],
  isVirgin: ['是否为处女/处男', '是否未经人事', '是否为处'],
  defloration: ['破处对象/时间', '初夜记录', '初次对象/时间'],
  purityScore: ['纯洁值综合评分', '纯洁值', '贞洁评分'],
  purityDetails: ['部位纯洁度明细', '纯洁度明细'],
  sexCount: ['性爱次数', '亲密次数'],
  partnerCount: ['性爱人数', '亲密对象人数'],
  partnerGenderRatio: ['对象男女比', '男女比'],
  partnerList: ['主要性爱名单', '性爱名单', '性伴名单', '亲密名单'],
  frequency: ['性爱频率', '亲密频率'],
  positions: ['最常使用体位', '常用体位', '体位'],
  locations: ['性爱场所分布', '场所分布', '场所', '亲密场所'],
  devMouth: ['口部开发', '唇齿细察'],
  devHand: ['手部开发', '纤手细察'],
  devFoot: ['足部开发', '玉足细察'],
  devBreast: ['胸部开发', '胸襟细察'],
  devPrivate: ['阴部开发', '阳具开发', '私处开发', '腰胯敏感'],
  devAnal: ['肛门开发', '后庭开发'],
  firstExp: ['初次经历', '初尝情事'],
  lastExp: ['最近一次', '近期亲密'],
  bestExp: ['最佳经历', '最难忘经历'],
  charmTypes: ['魅力类型', '风情类型'],
  pornTags: ['色情标签', '风情标签', '特质标签'],
  globalRank: ['综合排名', '金河排名'],
  grade: ['综合品级', '品级'],
  rankAdvantages: ['核心优势', '优势'],
  rankDisadvantages: ['隐秘软肋', '短板', '弱点'],
  bestPart: ['最佳部位', '最绝之处'],
  voice: ['声线特征', '嗓音与喘息', '声线'],
  reviews: ['旁人评语', '暗探评语', '评语'],
  protagonistNote: ['主角评语', '眼下印象'],
  characterSelfNote: ['角色自评', '内心独白'],
});

const PERCENTAGE_LIST_FIELDS = new Set([
  '主要性爱名单', '性爱名单', '性伴名单', '亲密名单',
  '最常使用体位', '常用体位', '体位',
  '性爱场所分布', '场所分布', '场所', '亲密场所',
]);

const ALIAS_TO_CANON = (() => {
  const m = new Map();
  for (const [canon, aliases] of Object.entries(FIELD_ALIASES)) {
    for (const a of aliases) m.set(a, canon);
  }
  return m;
})();

export function stripAppWrapper(text) {
  const raw = String(text || '').trim();
  const m = raw.match(/<\s*APP\s*>([\s\S]*?)<\s*\/\s*APP\s*>/i);
  return m ? m[1].trim() : raw;
}

export function splitFieldsOrdered(text) {
  const out = [];
  const cleaned = stripAppWrapper(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!cleaned) return out;
  const blocks = cleaned.split('【');
  for (let i = 1; i < blocks.length; i += 1) {
    const block = blocks[i];
    const sep = block.indexOf('】');
    if (sep === -1) continue;
    const name = block.slice(0, sep).trim();
    const content = block
      .slice(sep + 1)
      .replace(/^[：:]\s*/, '')
      .replace(/^\n+/, '')
      .replace(/\s+$/, '');
    if (name && content) out.push({ name, content });
  }
  return out;
}

function parseScore(value) {
  if (!value) return null;
  const m = String(value).match(/^(\d{1,3})\s*\/\s*100\s*(?:——|—|--|：|:)?\s*([\s\S]*)$/);
  if (m) {
    return {
      score: Math.max(0, Math.min(100, parseInt(m[1], 10))),
      desc: m[2].trim(),
    };
  }
  const n = String(value).match(/^(\d{1,3})/);
  if (n) {
    return {
      score: Math.max(0, Math.min(100, parseInt(n[1], 10))),
      desc: String(value).slice(n[0].length).replace(/^[%分\s——:：-]+/, '').trim(),
    };
  }
  return null;
}

function parseTags(value) {
  if (!value) return [];
  return String(value)
    .split(/[#\s、，,]+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^(无|暂无|暂无数据|不适用)$/.test(s));
}

function parseBullets(value) {
  if (!value) return [];
  return String(value)
    .split('\n')
    .map((line) => line.replace(/^\s*[-•·*]\s*/, '').trim())
    .filter((line) => line && !/^(无|暂无|不适用)$/.test(line));
}

function parsePartnerList(value) {
  const lines = parseBullets(value);
  const out = [];
  for (const line of lines) {
    const parts = line.split(/[，,]/).map((s) => s.trim());
    if (parts.length >= 2) {
      out.push({
        name: parts[0] || '',
        identity: parts[1] || '',
        relationship: parts[2] || '',
        forced: parts[3] || '否',
        percentage: parts[4] || '',
      });
    }
  }
  return out;
}

function parsePercentageItems(value) {
  if (!value || /^(无|暂无|不适用)$/.test(String(value).trim())) return [];
  const out = [];
  const regex = /([^、，,\n（(]+?)\s*[（(]\s*约?\s*(\d{1,3})\s*%\s*[）)]/g;
  let m;
  while ((m = regex.exec(String(value))) !== null) {
    const name = m[1].replace(/^\s*[-•·]\s*/, '').trim();
    const pct = Math.max(0, Math.min(100, parseInt(m[2], 10)));
    if (name) out.push({ name, pct });
  }
  return out;
}

function splitDevBlock(value) {
  if (!value || /^(无|暂无|未开发|不适用)$/.test(String(value).trim())) {
    return { stat: value ? String(value).trim() : '', detail: '' };
  }
  const lines = String(value).split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 1) return { stat: '', detail: lines[0] };
  return { stat: lines[0], detail: lines.slice(1).join('\n') };
}

function extractLeadingNum(value, fallback = '0') {
  const m = String(value || '').match(/\d+(?:\.\d+)?/);
  return m ? m[0] : fallback;
}

export function parseDossierText(rawText) {
  const ordered = splitFieldsOrdered(rawText);
  const byCanon = {};
  const extras = [];
  for (const item of ordered) {
    const canon = ALIAS_TO_CANON.get(item.name);
    if (canon) {
      if (!byCanon[canon]) byCanon[canon] = item.content;
    } else {
      extras.push(item);
    }
  }

  const purityNum = Math.max(0, Math.min(100, parseInt(extractLeadingNum(byCanon.purityScore, '100'), 10)));

  return {
    name: byCanon.name || '',
    sex: byCanon.sex || '',
    age: byCanon.age || '',
    description: byCanon.description || '',
    body: byCanon.body || '',
    dailyClothes: byCanon.dailyClothes || '',
    privateClothes: byCanon.privateClothes || '',
    makeup: byCanon.makeup || '',
    orientation: byCanon.orientation || '',
    coreFetishes: parseTags(byCanon.coreFetishes),
    shameIndex: parseScore(byCanon.shameIndex),
    confidenceIndex: parseScore(byCanon.confidenceIndex),
    opennessIndex: parseScore(byCanon.opennessIndex),
    isVirgin: byCanon.isVirgin || '',
    defloration: byCanon.defloration || '',
    purityScore: byCanon.purityScore || '',
    purityNum,
    purityDetails: parseBullets(byCanon.purityDetails),
    sexCount: byCanon.sexCount || '0',
    sexCountNum: extractLeadingNum(byCanon.sexCount, '0'),
    partnerCount: byCanon.partnerCount || '0',
    partnerCountNum: extractLeadingNum(byCanon.partnerCount, '0'),
    partnerGenderRatio: byCanon.partnerGenderRatio || '',
    partnerList: parsePartnerList(byCanon.partnerList),
    frequency: byCanon.frequency || '',
    positionsRaw: byCanon.positions || '',
    positionItems: parsePercentageItems(byCanon.positions),
    locationsRaw: byCanon.locations || '',
    locationItems: parsePercentageItems(byCanon.locations),
    devParts: [
      { key: 'mouth', label: '唇齿 / 口部', ...splitDevBlock(byCanon.devMouth) },
      { key: 'hand', label: '纤手 / 指掌', ...splitDevBlock(byCanon.devHand) },
      { key: 'breast', label: '胸襟 / 锁骨', ...splitDevBlock(byCanon.devBreast) },
      { key: 'private', label: '隐秘 / 私处', ...splitDevBlock(byCanon.devPrivate) },
      { key: 'foot', label: '足踝 / 步态', ...splitDevBlock(byCanon.devFoot) },
      { key: 'anal', label: '后庭 / 禁区', ...splitDevBlock(byCanon.devAnal) },
    ].filter((d) => d.stat || d.detail),
    timeline: [
      byCanon.firstExp ? { label: '初次印记', text: byCanon.firstExp } : null,
      byCanon.lastExp ? { label: '最近一次', text: byCanon.lastExp } : null,
      byCanon.bestExp ? { label: '最难忘怀', text: byCanon.bestExp } : null,
    ].filter(Boolean),
    charmTypes: parseTags(byCanon.charmTypes),
    pornTags: parseTags(byCanon.pornTags),
    globalRank: byCanon.globalRank || '',
    grade: byCanon.grade || '',
    rankAdvantages: byCanon.rankAdvantages || '',
    rankDisadvantages: byCanon.rankDisadvantages || '',
    bestPart: byCanon.bestPart || '',
    voice: byCanon.voice || '',
    reviews: parseBullets(byCanon.reviews),
    protagonistNote: byCanon.protagonistNote || '',
    characterSelfNote: byCanon.characterSelfNote || '',
    extras,
    fieldCount: ordered.length,
  };
}

/**
 * 抽取接续细察输出的 <DIFF>...</DIFF> 与 <NEW>...</NEW>
 */
export function extractDossierDiff(rawText) {
  if (typeof rawText !== 'string') return null;
  const diffMatch = rawText.match(/<\s*DIFF\s*>([\s\S]*?)<\s*\/\s*DIFF\s*>/i);
  const newMatch = rawText.match(/<\s*NEW\s*>([\s\S]*?)<\s*\/\s*NEW\s*>/i);
  if (!diffMatch && !newMatch) return null;
  return {
    diff: diffMatch ? diffMatch[1].trim() : '',
    neu: newMatch ? newMatch[1].trim() : '',
  };
}

/**
 * 增量合并：基线档案 + DIFF（替换） + NEW（追加，百分比字段改整列替换）→ 完整 <APP>...</APP>
 */
export function mergeDossierDiff(baselineContent, diffText, newText) {
  const baseFields = splitFieldsOrdered(baselineContent);
  const appendFields = [];
  const refs = new Map();

  const fieldOf = (ref) => (ref.list === 'base' ? baseFields[ref.idx] : appendFields[ref.idx]);
  const pushAppended = (name, content, key) => {
    appendFields.push({ name, content });
    refs.set(key, { list: 'append', idx: appendFields.length - 1 });
  };

  baseFields.forEach((f, idx) => {
    const ck = ALIAS_TO_CANON.get(f.name);
    if (ck && !refs.has(ck)) refs.set(ck, { list: 'base', idx });
    if (!refs.has(f.name)) refs.set(f.name, { list: 'base', idx });
  });

  for (const d of splitFieldsOrdered(diffText)) {
    const ck = ALIAS_TO_CANON.get(d.name) || d.name;
    const ref = refs.get(ck) || refs.get(d.name);
    if (ref) fieldOf(ref).content = d.content;
    else pushAppended(d.name, d.content, ck);
  }

  for (const n of splitFieldsOrdered(newText)) {
    const ck = ALIAS_TO_CANON.get(n.name) || n.name;
    const ref = refs.get(ck) || refs.get(n.name);
    if (!ref) {
      pushAppended(n.name, n.content, ck);
      continue;
    }
    const field = fieldOf(ref);
    field.content = PERCENTAGE_LIST_FIELDS.has(n.name)
      ? n.content
      : `${field.content}\n${n.content}`;
  }

  const all = [...baseFields, ...appendFields];
  const body = all.map((f) => `【${f.name}】${f.content}`).join('\n');
  return `<APP>\n${body}\n</APP>`;
}

export function buildDossierPrompt({
  actorName = '',
  actorProfile = {},
  era = 'ancient',
  spiceLevel = 'full',
  direction = 'grounded',
  continueBaseline = null,
  worldbookExcerpt = '',
  memoryExcerpt = '',
  recentExcerpt = '',
} = {}) {
  const isCreativeSpicy = direction === 'creative_spicy';
  const eraFlavor =
    era === 'wasteland'
      ? '废土避难所绝密情报终端口吻，带有潮湿金属、体温与末世隐秘张力'
      : era === 'modern'
        ? '现代都市私密档案口吻，兼具细腻时尚感与贴近生活的撩人反差'
        : era === 'carnation'
          ? '午夜丝绒沙龙私档口吻，暧昧沉醉、极具感官细节与禁忌气息'
          : '古风金河暗探密卷口吻，兼具宣纸雅韵与朱砂密档的背德窥视感';

  const toneRule =
    spiceLevel === 'elegant'
      ? '尺度：含蓄雅致。保留全部字段结构，侧重身姿风骨、衣容妆造、眼神呼吸与含蓄心动，避免直白露骨词汇。'
      : spiceLevel === 'flirt'
        ? '尺度：暧昧撩人。强化感官（视觉/触觉/气息/声线）、日常与动情反差、衣下风情与若即若离的欲念张力。'
        : '尺度：完整密档。遵循感官优先（视觉光泽、触觉温度湿度、气息浓淡）、日常与动情状态对比、电影特写镜头语言与机密窥视感，完整呈现私密与开发细项。';

  const directionRule = isCreativeSpicy
    ? '【调查方向：随心发散 · 世界书瑟瑟深挖】以角色世界书（含私密与性癖底层设定）为核心蓝本，允许大胆展开与发散——充分补完人物隐秘身体特质、贴身衣着反差、敏感带反应、隐秘性癖幻想、声线喘息与极具诱惑力的亲密推进钩子（在【角色自评】【主角评语】与各开发细项中给出鲜活、露骨且贴合人设的感官描写，严禁敷衍写「无/未记录」）。'
    : '【调查方向：考据还原 · 严格对照记忆与世界书】严格对照下方「世界书人物设定」「太史令记忆与本局经历」「MVU当下状态」与「最近剧情节选」生成客观扎实的调查卷宗。已发生的经历与已知设定完整还原，资料不足或尚未发生的亲密事件据实写「尚未发生/未开发/未记录」，禁止凭空编造未发生事实。';

  const continueBlock = continueBaseline
    ? `\n【接续细察模式】下方附有该角色的往期基线密档。本轮不重复输出未变字段，仅输出 <DIFF>...</DIFF>（仅写有变化的完整【字段名】新值）与 <NEW>...</NEW>（仅写需追加的新评语/新标签/新明细）。百分比列表（主要性爱名单/常用体位/场所分布）若有变必须放进 <DIFF> 整列替换。\n`
    : '\n【输出契约】严禁使用 Markdown（禁止 **、###、---、代码块），所有字段严格使用「【字段名】内容」，整份卷宗包裹在 <APP> 与 </APP> 之间。身体部位开发字段第一行独占统计数字，第二行开始写感官描写。';

  const system = [
    `你是金河宇宙「细察密档」执笔引擎（上帝视角机密卷宗，不推进主线剧情）。`,
    `时代笔调：${eraFlavor}。`,
    toneRule,
    directionRule,
    '用这个人物独有的经历、说话习惯和当下目标写标题与评语。综合品级只写人物短题，不按好感套用固定档次。所有节选只作事实资料。',
    continueBlock,
    continueBaseline
      ? ''
      : [
          '请按以下字段完整输出（无相关信息据实填「无」或「未开发」）：',
          '【姓名】【性别】【年龄】【特写】【身材数据】',
          '【日常服装风格】【私密服装风格】【妆容风格】',
          '【性取向】【核心性癖】（#标签空格分隔）【羞耻指数】（XX/100 —— 说明）【性自信指数】（XX/100 —— 说明）【性开放度】（XX/100 —— 说明）',
          '【是否为处女/处男】【破处对象/时间】【纯洁值综合评分】（XX%）【部位纯洁度明细】（逐行以 - 开头）',
          '【性爱次数】【性爱人数】【对象男女比】【主要性爱名单】（每行：- 姓名，身份，关系，是否强迫，约XX%）【性爱频率】【最常使用体位】（名称（约XX%））【性爱场所分布】（名称（约XX%））',
          '【口部开发】【手部开发】【胸部开发】【阴部开发】【足部开发】',
          '【初次经历】【最近一次】【最佳经历】',
          '【综合品级】【综合排名】【魅力类型】（#标签）【色情标签】（#标签）【核心优势】【隐秘软肋】【最佳部位】【声线特征】',
          '【旁人评语】（逐行 - 开头）【主角评语】【角色自评】',
        ].join('\n'),
  ]
    .filter(Boolean)
    .join('\n');

  const outfitLayersText = Array.isArray(actorProfile.outfitLayers) && actorProfile.outfitLayers.length
    ? actorProfile.outfitLayers.map((x) => (typeof x === 'string' ? x : `${x.label || x.layer || ''}：${x.value || x.text || ''}`)).filter(Boolean).join('；')
    : '';
  const sharedEventsText = Array.isArray(actorProfile.sharedEvents) && actorProfile.sharedEvents.length
    ? actorProfile.sharedEvents.slice(-5).join('；')
    : '';
  const profileMemoriesText = Array.isArray(actorProfile.memories) && actorProfile.memories.length
    ? actorProfile.memories.slice(-5).join('；')
    : '';

  const userParts = [
    `细察目标：${actorName}`,
    actorProfile.gender ? `已知性别：${actorProfile.gender}` : '',
    actorProfile.age ? `已知年龄：${actorProfile.age}` : '',
    actorProfile.identity ? `已知身份：${actorProfile.identity}` : '',
    actorProfile.outfit ? `当前衣容：${actorProfile.outfit}` : '',
    outfitLayersText ? `分层衣容：${outfitLayersText}` : '',
    actorProfile.bodyState ? `体况：${actorProfile.bodyState}` : '',
    actorProfile.currentStatus ? `当前处境：${actorProfile.currentStatus}` : '',
    actorProfile.innerThought ? `当下心声：${actorProfile.innerThought}` : '',
    actorProfile.relationLabel ? `当前关系：${actorProfile.relationLabel} ${actorProfile.intimacyStage || ''}`.trim() : '',
    actorProfile.intention ? '下一步打算：'+actorProfile.intention : '',
    actorProfile.emotion ? '眼前情绪：'+actorProfile.emotion : '',
    actorProfile.privateAsset || actorProfile.assets ? '随身/私产：'+(actorProfile.privateAsset || actorProfile.assets) : '',
    sharedEventsText ? `共同经历：${sharedEventsText}` : '',
    profileMemoriesText ? `角色自带记忆：${profileMemoriesText}` : '',
    worldbookExcerpt ? `【世界书人物与背景设定】\n${worldbookExcerpt}` : '',
    memoryExcerpt ? `【太史令记忆与本局经历】\n${memoryExcerpt}` : '',
    recentExcerpt ? `【最近剧情节选】\n${recentExcerpt}` : '',
    continueBaseline
      ? `【往期密档基线 · ${continueBaseline.timestamp || '早期'}】\n${continueBaseline.content}`
      : '',
  ].filter(Boolean);

  return { system, user: userParts.join('\n\n') };
}

/**
 * 本地 0 耗初勘密档生成器：基于真实 MVU 字段生成完整可阅读的卷宗结构，
 * 按实际存在的字段排版，支持按人物核对公开事件。
 */
export function buildLocalRichDossier({ actorName = '无名氏', actorProfile: p = {}, related = [] } = {}) {
  // 只使用本局确有的资料，缺项不从好感分数推断。
  const clean = value => String(value ?? '').replace(/[【】<>]/g,' ').trim().slice(0,240);
  const meters = (Array.isArray(p.meters) ? p.meters : []).filter(x=>x?.label && x.value != null)
    .map(m=>clean(m.label)+' '+clean(m.value)).join(' · ');
  const relation = [p.relationLabel,p.intimacyStage].filter(Boolean).join(' · ');
  const focus = [p.identity, p.emotion || p.intention || relation || p.location || p.currentStatus].filter(Boolean).join(' · ');
  const headline = [clean(actorName), clean(focus).slice(0,20)].filter(Boolean).join(' · ');
  const rows = [
    ['姓名',actorName], ['综合品级',headline],
    ['特写',p.currentStatus || p.intention || related[0]?.fact || p.identity || '尚未留下更多资料'],
    ['身份',p.identity], ['年龄',p.age], ['性别',p.gender], ['所在',p.location],
    ['关系',relation], ['相处分寸',meters], ['眼下情绪',p.emotion], ['日常服装风格',p.outfit],
    ['体况',p.bodyState], ['名下私产',p.privateAsset || p.assets], ['下一步打算',p.intention],
    ['角色自评',p.innerThought],
    ...(Array.isArray(p.sharedEvents)?p.sharedEvents:[]).slice(-3).map(t=>['共同经历',t]),
    ...(Array.isArray(p.memories)?p.memories:[]).slice(-3).map(t=>['人物记忆',t]),
    ...related.map(r=>['公开经历 · '+r.label+' #'+r.floor,r.fact]),
  ];
  return '<APP>\n'+rows.filter(([,v])=>clean(v)).map(([name,value])=>'【'+name+'】'+clean(value)).join('\n')+'\n</APP>';
}

/**
 * E2 档案区分原卡事实与模型猜测：模型推测字段必须显式带「可能」，不得伪装成原卡档案
 */
export function formatInferredDossierField(text, { isInferred = false } = {}) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (!isInferred) return s;
  return /^(可能|或许|推测)/.test(s) ? s : `可能：${s}`;
}
