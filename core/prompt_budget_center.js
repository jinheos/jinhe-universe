/**
 * 金河宇宙 OS v5.3 · 全插件预算上限自定义与多套提示词预设中枢
 *
 * 设计原则：
 * 1. 全插件预算透明可调：每日副模型调用额度、记忆注入条数/字数预算、以及各 AI 通道的
 *    maxTokens 全部开放玩家自定义，支持填 0 表示「不限制」且不设硬上限（原生适配 DeepSeek 4.1 1M 等长上下文模型）。
 * 2. 全功能提示词多预设管理：覆盖细察密档、人物心声/私记、暗室私访、世间听风、行动灵感、外貌提炼、
 *    封存此生、岁月推演全部 8 大提示词功能，每个功能均可创建/编辑/复制/切换/删除多套自定义预设。
 * 3. 纯浏览器 ESM，零 DOM / 零模板拼接 / 零动态求值 / 零 Node 依赖；绝不包含任何 API 密钥。
 */

export const MAX_PROMPT_PRESETS_TOTAL = 200;

// 只保存数值偏好。范围、正文、人物和提取结果不进全局设置。
export const INPUT_SPECS = [
  ['recent','星探 · 最近楼数',15], ['perFloor','星探 · 每楼字数',1800],
  ['maxChars','星探 · 正文总字数',14000], ['maxPeople','星探 · 每批人数',24],
  ['single','单人草案 · 选段字数',600],
  ['dossierFloors','细察密档 · 近期楼数',4], ['dossierText','细察密档 · 正文字数',900],
  ['dossierBook','细察密档 · 人设字数',1100], ['creativeBook','发散密档 · 人设字数',1600],
  ['dossierMemory','细察密档 · 记忆字数',1000],
  ['chatRows','通用私聊 · 历史条数',8], ['chatLine','通用私聊 · 每条字数',260],
  ['chatText','通用私聊 · 消息字数',1400], ['chatPlot','通用私聊 · 剧情字数',320],
  ['chatBubbles','通用私聊 · 回复气泡数',4], ['topic','公开发帖 · 话题字数',180],
  ['letter','家书 · 材料字数',2600], ['news','风声 · 材料字数',2200],
  ['instant','即时通信 · 消息字数',300], ['instantRows','即时通信 · 历史条数',6],
  ['instantReply','即时通信 · 回复字数',280], ['commentReply','评论 · 回复字数',180],
  ['probeFloors','窥心 · 楼数',2], ['probeText','窥心 · 正文字数',420],
  ['diaryFloors','私记 · 楼数',4], ['diaryText','私记 · 正文字数',900], ['diaryBook','私记 · 人设字数',700],
  ['visitFloors','私访 · 楼数',2], ['visitText','私访 · 正文字数',460], ['visitScene','私访 · 场景字数',160],
  ['assistantText','调卡与设计 · 需求字数',500], ['assistantReply','调卡助手 · 建议字数',1000],
  ['mapFloors','地图探查 · 楼数',6], ['mapText','地图探查 · 每楼字数',260], ['mapSummary','地图探查 · 摘要字数',320],
  ['cardDesc','卡片概览与开场 · 设定字数',1200], ['cardTrait','卡片概览与开场 · 性格字数',400],
  ['cardScene','卡片概览与开场 · 场景字数',400], ['cardFirst','卡片概览与开场 · 开场字数',600],
  ['overview','卡片概览 · 摘要字数',260], ['translate','翻译 · 每字段字数',6000], ['polish','润色 · 原文字数',5000],
  ['appPrompt','应用内 AI · 请求字数',4000],
];
export function inputLimits(center) {
  const limits = center?.budgets?.inputLimits;
  return Object.fromEntries(INPUT_SPECS.map(([key,,def]) => {
    const n = limits?.[key];
    return [key, Number.isSafeInteger(n) && n >= 0 ? n : def];
  }));
}
export function responseOptions(n) {
  return n > 0 ? {responseLength:n} : {};
}

export const BUDGET_FEATURE_SPECS = Object.freeze([
  { key: 'vaultSupplement', label: '5+1 结构化记忆补记', defaultMaxTokens: 900, desc: '后台/手动补记对话细节与伏笔' },
  { key: 'diaryClerk', label: '起居注（小总结）', defaultMaxTokens: 480, desc: '按步长压缩近期楼层起居注' },
  { key: 'chiefEditor', label: '县志归并（大总结）', defaultMaxTokens: 900, desc: '手动归并阶段性县志卷宗' },
  { key: 'dossier', label: '细察密档（人物调查）', defaultMaxTokens: 1600, desc: '全量或接续人物深度密档' },
  { key: 'actorProbe', label: '人物心声 / 私密手记', defaultMaxTokens: 260, desc: '耳畔窥心与深夜私记短篇' },
  { key: 'privateVisit', label: '暗室私访（单人小剧场）', defaultMaxTokens: 480, desc: '单人闭门互动小剧场回复' },
  { key: 'privateVisitDuo', label: '暗室私访（双人小剧场）', defaultMaxTokens: 680, desc: '双人对手戏小剧场回复' },
  { key: 'tingfeng', label: '世间听风 / 人散之后', defaultMaxTokens: 220, desc: '市井风声与离场侧记采风' },
  { key: 'actionIdeas', label: '剧情行动灵感策士', defaultMaxTokens: 420, desc: '3 条可直接演下去的行动建议' },
  { key: 'portraitDiff', label: '外貌穿搭提炼', defaultMaxTokens: 900, desc: '从近期楼层提炼外貌与穿搭变动' },
  { key: 'chronicleSeal', label: '封存此生（史志编纂）', defaultMaxTokens: 0, desc: '岁末封存润色与史志编纂（0=不限）' },
  { key: 'eraEvolution', label: '岁月推演（跨世演化）', defaultMaxTokens: 0, desc: '跨世家族/器物/地标推演（0=不限）' },
  ...[
    ['scout','星探 · 批量人物档案',0], ['single','单楼人物草案',0],
    ['assistant','调卡助手',550], ['studio','离线应用设计',700],
    ['countyChat','九号机 · 私聊',360], ['countyComment','九号机 · 社交回复',240],
    ['instant','即时通信',240], ['comment','评论',240], ['townFeed','县城动态',6144],
    ['readPage','只读应用设计',220], ['review','字段复核',280], ['adapter','自动适配',900],
    ['publicPost','公开发帖',280], ['allSocial','同时刷新多平台',1500],
    ['shop','商城内容',1350], ['feed','单平台内容',1050],
    ['butler','随身管家',420], ['chat','通用私聊',380], ['peek','人物动态窥探',1200],
    ['reminder','约定提醒',160], ['market','应用工坊',16384], ['free_app','应用内 AI',1024],
    ['card_overview','角色卡简介',360], ['card_translate','角色卡翻译',2048],
    ['card_polish','角色卡润色',1800], ['card_greeting','生成开场白',1200],
    ['card_find','选卡推荐',520], ['atlas','地图',600],
    ['letter','家书',500], ['news','风声',650],
  ].map(([key,label,defaultMaxTokens]) => ({key,label,defaultMaxTokens,desc:label})),
]);

export const PROMPT_FEATURE_SPECS = Object.freeze([
  {
    key: 'dossier',
    label: '细察密档（人物调查）',
    defaultHint: '上帝视角机密卷宗，按【字段名】格式输出人物档案（全量或 <DIFF>/<NEW> 接续）',
    defaultSystemSummary: '你是金河宇宙「细察密档」执笔引擎（上帝视角机密卷宗，不推进主线剧情）。严格使用「【字段名】内容」包裹在 <APP> 与 </APP> 之间。',
  },
  {
    key: 'actorProbe',
    label: '人物心声 / 私密手记',
    defaultHint: '窥心引擎或深夜私记，输出纯 JSON：{"thought":"...","vibe":"...","intention":"..."} 或 {"diary":"...","vibe":"..."}',
    defaultSystemSummary: '你是金河宇宙的耳畔窥心/私密手记执笔引擎，结合近期剧情写出角色隐秘心声与微澜，只输出纯 JSON。',
  },
  {
    key: 'privateVisit',
    label: '暗室私访（单/双人小剧场）',
    defaultHint: '独立小剧场互动剧本引擎，输出纯 JSON：{"turns":[{"kind":"action|speech|whisper","speaker":"...","text":"..."}]}',
    defaultSystemSummary: '你是金河宇宙「暗室私访 · 沉浸小剧场」剧本引擎，游离主线之外，以人物口吻演绎对话、动作与心声，只输出纯 JSON。',
  },
  {
    key: 'tingfeng',
    label: '世间听风 / 人散之后',
    defaultHint: '市井风声与人散之后侧记，基于公开事实生成简短沉浸式回响',
    defaultSystemSummary: '你是金河宇宙的世间回响采风笔手。严格只基于给定公开事实写一段沉浸式回响，绝不编造隐私或未发生设定。',
  },
  {
    key: 'actionIdeas',
    label: '剧情行动灵感策士',
    defaultHint: '为卡剧情的玩家生成 3 条可直接演下去的第一人称行动建议，输出纯 JSON',
    defaultSystemSummary: '你是金河宇宙的「剧情灵感策士」。给出 3 条具体、有画面感、可直接发给 AI 的第一人称开场动作或话术，只输出纯 JSON。',
  },
  {
    key: 'portraitDiff',
    label: '外貌穿搭提炼',
    defaultHint: '从近期楼层提炼角色外貌/服装/配饰变化候选',
    defaultSystemSummary: '你是金河宇宙外貌与穿搭变动提炼助手，仅依据给定近期剧情提取可核验的外貌与服装更新候选。',
  },
  {
    key: 'chronicleSeal',
    label: '封存此生（史志编纂）',
    defaultHint: '整理并润色本局八大史志与《浮生录》',
    defaultSystemSummary: '你是金河宇宙「万世史志 · 封存编纂官」，在严守事实底线的前提下，为本局史志补写凝练的摘要与编纂备注。',
  },
  {
    key: 'eraEvolution',
    label: '岁月推演（跨世演化）',
    defaultHint: '结合玩家推演方向限定，生成目标时代的家族流变、器物风化、地标演变与世界书草稿',
    defaultSystemSummary: '你是金河宇宙「万世流芳」跨时代岁月推演引擎，依据前世史志与玩家限定方向，推演百年后的历史流变并输出结构化 JSON。',
  },
]);

const BUDGET_SPEC_MAP = Object.freeze(
  Object.fromEntries(BUDGET_FEATURE_SPECS.map((s) => [s.key, s])),
);
const PROMPT_SPEC_MAP = Object.freeze(
  Object.fromEntries(PROMPT_FEATURE_SPECS.map((s) => [s.key, s])),
);

function cleanStr(v, maxLen = 0) {
  const s = typeof v === 'string' ? v.trim() : '';
  return maxLen > 0 ? s.slice(0, maxLen) : s;
}

/**
 * 归一化非负整数预算：
 * - 0 表示「不限制」
 * - 正整数原样保留（不设硬上限封顶）
 * - 空/非法值回退 fallback
 */
export function normalizeBudgetInt(raw, fallback = 0, { allowZero = true, minPositive = 1 } = {}) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n <= 0) return allowZero ? 0 : Math.max(minPositive, fallback);
  return Math.max(minPositive, Math.round(n));
}

export function defaultPromptBudgetCenterConfig() {
  const featureMaxTokens = {};
  for (const spec of BUDGET_FEATURE_SPECS) {
    featureMaxTokens[spec.key] = spec.defaultMaxTokens;
  }
  const activePresetByFeature = {};
  for (const spec of PROMPT_FEATURE_SPECS) {
    activePresetByFeature[spec.key] = '';
  }
  return {
    version: 1,
    budgets: {
      dailyJobBudget: 20, // 0 = 不限制每日副模型调用次数
      memoryInjection: {
        mode: 'preset', // 'preset' | 'custom'
        stoneMaxItems: 2,
        stoneMaxChars: 240,
        chronicleMaxItems: 4,
        chronicleMaxChars: 650,
        itemMaxChars: 220,
        vaultBudgetChars: 1400,
      },
      featureMaxTokens,
      inputLimits: inputLimits(),
    },
    promptPresets: [],
    activePresetByFeature,
    updatedAt: Date.now(),
  };
}

export function normalizePromptPresetItem(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const featureKey = cleanStr(raw.featureKey || '', 48);
  if (!Object.prototype.hasOwnProperty.call(PROMPT_SPEC_MAP, featureKey)) return null;
  const rawId = cleanStr(raw.id || '', 64).replace(/[^a-zA-Z0-9._-]/g, '');
  const id = rawId || `pp_${featureKey}_${Date.now().toString(36)}_${idx}`;
  const name = cleanStr(raw.name || '', 80) || `${PROMPT_SPEC_MAP[featureKey].label} 预设 ${idx + 1}`;
  return {
    id,
    featureKey,
    name,
    description: cleanStr(raw.description || '', 240),
    systemPrompt: cleanStr(raw.systemPrompt || ''),
    userPromptTemplate: cleanStr(raw.userPromptTemplate || ''),
    extraRules: cleanStr(raw.extraRules || ''),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function normalizePromptBudgetCenterConfig(raw) {
  const base = defaultPromptBudgetCenterConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const srcBudgets = src.budgets && typeof src.budgets === 'object' ? src.budgets : {};
  const srcMem = srcBudgets.memoryInjection && typeof srcBudgets.memoryInjection === 'object'
    ? srcBudgets.memoryInjection
    : {};
  const srcTokens = srcBudgets.featureMaxTokens && typeof srcBudgets.featureMaxTokens === 'object'
    ? srcBudgets.featureMaxTokens
    : {};

  const featureMaxTokens = {};
  for (const spec of BUDGET_FEATURE_SPECS) {
    featureMaxTokens[spec.key] = normalizeBudgetInt(
      srcTokens[spec.key],
      spec.defaultMaxTokens,
      { allowZero: true, minPositive: 1 },
    );
  }

  const seenIds = new Set();
  const promptPresets = [];
  if (Array.isArray(src.promptPresets)) {
    for (let i = 0; i < src.promptPresets.length; i += 1) {
      const item = normalizePromptPresetItem(src.promptPresets[i], i);
      if (!item || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      promptPresets.push(item);
      if (promptPresets.length >= MAX_PROMPT_PRESETS_TOTAL) break;
    }
  }

  const activePresetByFeature = {};
  const srcActive = src.activePresetByFeature && typeof src.activePresetByFeature === 'object'
    ? src.activePresetByFeature
    : {};
  for (const spec of PROMPT_FEATURE_SPECS) {
    const candidate = cleanStr(srcActive[spec.key] || '', 64);
    const exists = candidate && promptPresets.some((p) => p.id === candidate && p.featureKey === spec.key);
    activePresetByFeature[spec.key] = exists ? candidate : '';
  }

  return {
    version: 1,
    budgets: {
      dailyJobBudget: normalizeBudgetInt(srcBudgets.dailyJobBudget, base.budgets.dailyJobBudget, {
        allowZero: true,
        minPositive: 1,
      }),
      memoryInjection: {
        mode: srcMem.mode === 'custom' ? 'custom' : 'preset',
        stoneMaxItems: normalizeBudgetInt(srcMem.stoneMaxItems, base.budgets.memoryInjection.stoneMaxItems),
        stoneMaxChars: normalizeBudgetInt(srcMem.stoneMaxChars, base.budgets.memoryInjection.stoneMaxChars),
        chronicleMaxItems: normalizeBudgetInt(srcMem.chronicleMaxItems, base.budgets.memoryInjection.chronicleMaxItems),
        chronicleMaxChars: normalizeBudgetInt(srcMem.chronicleMaxChars, base.budgets.memoryInjection.chronicleMaxChars),
        itemMaxChars: normalizeBudgetInt(srcMem.itemMaxChars, base.budgets.memoryInjection.itemMaxChars),
        vaultBudgetChars: normalizeBudgetInt(srcMem.vaultBudgetChars, base.budgets.memoryInjection.vaultBudgetChars),
      },
      featureMaxTokens,
      inputLimits: inputLimits(src),
    },
    promptPresets,
    activePresetByFeature,
    updatedAt: Number(src.updatedAt) || Date.now(),
  };
}

/**
 * 解析某功能最终生效的 maxTokens：
 * 1. 显式调用参数 explicitOverride 优先（若合法数字）
 * 2. 否则取预算中心 featureMaxTokens[featureKey]
 * 3. 0 表示不限制（透传给模型时不附带 max_tokens 上限）
 */
export function resolveFeatureMaxTokens(centerConfigRaw, featureKey, explicitOverride = undefined) {
  if (explicitOverride !== undefined && explicitOverride !== null && explicitOverride !== '') {
    const n = Number(explicitOverride);
    if (Number.isFinite(n)) return n <= 0 ? 0 : Math.max(1, Math.round(n));
  }
  const cfg = normalizePromptBudgetCenterConfig(centerConfigRaw);
  if (Object.prototype.hasOwnProperty.call(cfg.budgets.featureMaxTokens, featureKey)) {
    return cfg.budgets.featureMaxTokens[featureKey];
  }
  return BUDGET_SPEC_MAP[featureKey]?.defaultMaxTokens ?? 0;
}

/**
 * 获取某功能当前激活的自定义提示词预设（若为默认则返回 null）
 */
export function getActivePromptPreset(centerConfigRaw, featureKey) {
  const cfg = normalizePromptBudgetCenterConfig(centerConfigRaw);
  const activeId = cfg.activePresetByFeature?.[featureKey] || '';
  if (!activeId) return null;
  return cfg.promptPresets.find((p) => p.id === activeId && p.featureKey === featureKey) || null;
}

/**
 * 列出某功能下全部自定义提示词预设
 */
export function listPromptPresetsForFeature(centerConfigRaw, featureKey) {
  const cfg = normalizePromptBudgetCenterConfig(centerConfigRaw);
  return cfg.promptPresets.filter((p) => p.featureKey === featureKey);
}

/**
 * 将某功能当前激活的自定义提示词预设应用到 { system, user } 消息对上：
 * - 若预设填写了 systemPrompt，则替换原 system
 * - 若预设填写了 extraRules，则追加到 system 末尾（保留契约完整性）
 * - 若预设填写了 userPromptTemplate，则支持 {{user}} / {{context}} 占位符替换
 */
export function applyFeaturePromptPreset(featureKey, { system = '', user = '' } = {}, centerConfigRaw = null) {
  const preset = getActivePromptPreset(centerConfigRaw, featureKey);
  if (!preset) {
    return {
      system: String(system || ''),
      user: String(user || ''),
      presetId: '',
      presetName: '系统默认',
    };
  }
  let nextSystem = preset.systemPrompt ? preset.systemPrompt : String(system || '');
  if (preset.extraRules) {
    nextSystem = `${nextSystem}\n\n【自定义附加规则（${preset.name}）】\n${preset.extraRules}`.trim();
  }
  let nextUser = String(user || '');
  if (preset.userPromptTemplate) {
    if (/\{\{(?:user|context)\}\}/i.test(preset.userPromptTemplate)) {
      nextUser = preset.userPromptTemplate.replace(/\{\{(?:user|context)\}\}/gi, () => nextUser);
    } else {
      nextUser = `${preset.userPromptTemplate}\n\n${nextUser}`.trim();
    }
  }
  return {
    system: nextSystem,
    user: nextUser,
    presetId: preset.id,
    presetName: preset.name,
  };
}

export function upsertPromptPreset(centerConfigRaw, presetRaw) {
  const cfg = normalizePromptBudgetCenterConfig(centerConfigRaw);
  const item = normalizePromptPresetItem(presetRaw, cfg.promptPresets.length);
  if (!item) return { ok: false, error: 'INVALID_PRESET', config: cfg };
  const idx = cfg.promptPresets.findIndex((p) => p.id === item.id);
  const nextList = cfg.promptPresets.slice();
  if (idx >= 0) {
    nextList[idx] = { ...item, updatedAt: Date.now() };
  } else {
    if (nextList.length >= MAX_PROMPT_PRESETS_TOTAL) {
      return { ok: false, error: 'PRESET_LIMIT_REACHED', config: cfg };
    }
    nextList.push({ ...item, updatedAt: Date.now() });
  }
  return {
    ok: true,
    preset: item,
    config: {
      ...cfg,
      promptPresets: nextList,
      updatedAt: Date.now(),
    },
  };
}

export function deletePromptPreset(centerConfigRaw, presetId) {
  const cfg = normalizePromptBudgetCenterConfig(centerConfigRaw);
  const targetId = cleanStr(presetId || '', 64);
  const nextList = cfg.promptPresets.filter((p) => p.id !== targetId);
  const nextActive = { ...cfg.activePresetByFeature };
  for (const key of Object.keys(nextActive)) {
    if (nextActive[key] === targetId) nextActive[key] = '';
  }
  return {
    ok: true,
    removed: nextList.length !== cfg.promptPresets.length,
    config: {
      ...cfg,
      promptPresets: nextList,
      activePresetByFeature: nextActive,
      updatedAt: Date.now(),
    },
  };
}

export function setActivePromptPreset(centerConfigRaw, featureKey, presetId = '') {
  const cfg = normalizePromptBudgetCenterConfig(centerConfigRaw);
  if (!Object.prototype.hasOwnProperty.call(PROMPT_SPEC_MAP, featureKey)) {
    return { ok: false, error: 'UNKNOWN_FEATURE', config: cfg };
  }
  const targetId = cleanStr(presetId || '', 64);
  if (targetId && !cfg.promptPresets.some((p) => p.id === targetId && p.featureKey === featureKey)) {
    return { ok: false, error: 'PRESET_NOT_FOUND', config: cfg };
  }
  return {
    ok: true,
    config: {
      ...cfg,
      activePresetByFeature: {
        ...cfg.activePresetByFeature,
        [featureKey]: targetId,
      },
      updatedAt: Date.now(),
    },
  };
}
