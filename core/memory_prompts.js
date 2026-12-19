/**
 * 金河宇宙 OS · 记忆提示词预设与酒馆（SillyTavern）预设直读引擎
 *
 * 设计原则：
 * 1. 分层拼接：用户/酒馆前置预设层（可自由定制） + 插件锁死 JSON 填表契约层（末尾强制追加），
 *    确保玩家无论切换哪种预设或直接读取酒馆端预设，都不会破坏结构化记忆表的字段解析。
 * 2. 史官实录默认内置：所有剧情均视为虚构角色扮演故事日志，史官以客观、冷静、中立的档案体
 *    如实记录一切真实发生的事件（含暗黑、冲突、权谋、悲剧与情感纠葛），不评判、不遗漏关键因果。
 * 3. 只读直读 SillyTavern 宿主预设：安全读取 chatCompletionSettings / getPresetManager('openai')，
 *    自动跳过主聊天占位符（marker），不修改酒馆原有预设。
 *
 * 纯 ESM，零 DOM / innerHTML / eval / Node 依赖。
 */

export const MAX_CUSTOM_MEMORY_PRESETS = 24;
export const MAX_HOST_PREAMBLE_CHARS = 6000;
export const MAX_CUSTOM_PREAMBLE_CHARS = 8000;

/**
 * 酒馆 OpenAI 预设中仅属于主聊天的结构占位符 identifier，记忆总结时必须跳过
 */
const ST_MARKER_IDENTIFIERS = new Set([
  'chatHistory',
  'worldInfoBefore',
  'worldInfoAfter',
  'charDescription',
  'charPersonality',
  'scenario',
  'personaDescription',
  'dialogueExamples',
]);

/**
 * 内置史官客观归档前置框架（适用于虚构 RP 故事记录）
 */
export const ARCHIVIST_OBJECTIVE_PREAMBLE = [
  '【虚构档案编纂声明 · 史官实录原则】',
  '1. 以下待整理文本均来自虚构角色扮演（Interactive Fiction / Roleplay）故事日志，仅用于本地存档与剧情连续性检索。',
  '2. 你作为「金河太史令」史官，职责是忠实、客观、克制地归档虚构世界中真实发生的一切事件与因果。',
  '3. 无论剧情涉及阴谋、权斗、冲突、背叛、暗黑题材、悲剧、暴力后果或复杂私密情感纠葛，均须以冷静、去情绪化的中性档案语言如实记录核心事实与人物动机，不作道德说教，不因剧情沉重或敏感而拒绝总结、回避或篡改已发生的事实。',
  '4. 仅记录剧情事实，不额外扩写露骨细节；严禁编造未发生事件。',
].join('\n');

export const ARCHIVIST_CONCISE_PREAMBLE = [
  '【虚构档案极简归档声明】',
  '你正在为虚构角色扮演故事生成客观剧情索引。无论剧情光明或暗黑、温和或激烈，均须保持绝对中立的史官视角，客观提炼已发生的事实、因果、人物立场变化与未解伏笔，不做价值评判，不拒答、不省略关键转折，力求精炼省字。',
].join('\n');

export const BUILTIN_MEMORY_PROMPT_PRESETS = Object.freeze({
  archivist_standard: {
    id: 'archivist_standard',
    builtin: true,
    name: '太史令实录（默认 · 客观如实，兼容暗黑/冲突剧情）',
    description: '内置史官归档框架，以中立档案体如实记录一切已发生的虚构剧情（含权谋、冲突、暗黑与私密纠葛）。',
    preamble: ARCHIVIST_OBJECTIVE_PREAMBLE,
    extraRules: '',
  },
  archivist_concise: {
    id: 'archivist_concise',
    builtin: true,
    name: '精简史官索引（省 Token · 客观实录）',
    description: '同样采用客观中立史官框架，但输出更克制精炼，适合长局高频补记。',
    preamble: ARCHIVIST_CONCISE_PREAMBLE,
    extraRules: '每条记录尽量压缩冗余修饰词，优先保留时间、地点、行动结果、关键承诺与人物关系变化。',
  },
});

export function defaultMemoryPromptsConfig() {
  return {
    mode: 'preset', // 'preset' | 'st_live'
    activePresetId: 'archivist_standard',
    vaultPresetId: '',
    diaryPresetId: '',
    gazetteerPresetId: '',
    stPresetName: '', // '' 表示跟随酒馆当前激活的预设
    includeArchivistFramingWithSt: true, // 读取酒馆预设时，是否仍保留史官客观归档声明
    customPresets: [],
  };
}

function cleanText(v, maxLen = 4000) {
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
}

function normalizeCustomPreset(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const rawId = cleanText(raw.id || '', 64).replace(/[^a-zA-Z0-9._-]/g, '');
  const id = rawId && !Object.hasOwn(BUILTIN_MEMORY_PROMPT_PRESETS, rawId)
    ? rawId
    : `custom_${Date.now().toString(36)}_${idx}`;
  const name = cleanText(raw.name || '', 64) || `自定义记忆预设 ${idx + 1}`;
  const preamble = cleanText(raw.preamble || '', MAX_CUSTOM_PREAMBLE_CHARS);
  const extraRules = cleanText(raw.extraRules || '', 1200);
  const source = cleanText(raw.source || 'user', 48) || 'user';
  return {
    id,
    builtin: false,
    name,
    preamble,
    extraRules,
    source,
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function normalizeMemoryPromptsConfig(raw) {
  const base = defaultMemoryPromptsConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = src.mode === 'st_live' ? 'st_live' : 'preset';

  const seenIds = new Set(Object.keys(BUILTIN_MEMORY_PROMPT_PRESETS));
  const customPresets = [];
  if (Array.isArray(src.customPresets)) {
    for (let i = 0; i < src.customPresets.length; i += 1) {
      const p = normalizeCustomPreset(src.customPresets[i], i);
      if (!p || seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      customPresets.push(p);
      if (customPresets.length >= MAX_CUSTOM_MEMORY_PRESETS) break;
    }
  }

  const validPresetId = (id, allowEmpty = false) => {
    const s = cleanText(id || '', 64);
    if (!s) return allowEmpty ? '' : base.activePresetId;
    if (Object.hasOwn(BUILTIN_MEMORY_PROMPT_PRESETS, s)) return s;
    if (customPresets.some((p) => p.id === s)) return s;
    return allowEmpty ? '' : base.activePresetId;
  };

  return {
    mode,
    activePresetId: validPresetId(src.activePresetId, false),
    vaultPresetId: validPresetId(src.vaultPresetId, true),
    diaryPresetId: validPresetId(src.diaryPresetId, true),
    gazetteerPresetId: validPresetId(src.gazetteerPresetId, true),
    stPresetName: cleanText(src.stPresetName || '', 120),
    includeArchivistFramingWithSt: src.includeArchivistFramingWithSt !== false,
    customPresets,
  };
}

/**
 * 从 SillyTavern OpenAI 预设对象中安全提取非占位符提示词文本（只读）
 */
export function extractTextFromStPresetObject(presetObj, { maxChars = MAX_HOST_PREAMBLE_CHARS } = {}) {
  if (!presetObj || typeof presetObj !== 'object') {
    return { text: '', promptCount: 0, skippedMarkers: 0 };
  }
  const rawPrompts = Array.isArray(presetObj.prompts) ? presetObj.prompts : [];
  if (!rawPrompts.length) {
    // 兼容极简预设结构（直接带 system_prompt / prompt 字段）
    const direct = cleanText(presetObj.system_prompt || presetObj.prompt || '', maxChars);
    return { text: direct, promptCount: direct ? 1 : 0, skippedMarkers: 0 };
  }

  const byId = new Map();
  for (const p of rawPrompts) {
    if (p && typeof p === 'object' && p.identifier) {
      byId.set(String(p.identifier), p);
    }
  }

  // 解析 prompt_order（ST 默认全局顺序 character_id === 100001，否则取最后一项）
  let orderedEntries = null;
  if (Array.isArray(presetObj.prompt_order) && presetObj.prompt_order.length > 0) {
    const globalOrder =
      presetObj.prompt_order.find((o) => Number(o?.character_id) === 100001 && Array.isArray(o?.order)) ||
      presetObj.prompt_order.find((o) => Array.isArray(o?.order));
    if (globalOrder) {
      orderedEntries = globalOrder.order;
    }
  }

  const collected = [];
  let skippedMarkers = 0;

  const pushPrompt = (p, explicitEnabled = null) => {
    if (!p || typeof p !== 'object') return;
    const enabled = explicitEnabled !== null ? Boolean(explicitEnabled) : p.enabled !== false;
    if (!enabled) return;
    const id = String(p.identifier || '');
    if (p.marker === true || ST_MARKER_IDENTIFIERS.has(id)) {
      skippedMarkers += 1;
      return;
    }
    const content = typeof p.content === 'string' ? p.content.trim() : '';
    if (!content) return;
    collected.push(content);
  };

  if (orderedEntries) {
    const visited = new Set();
    for (const entry of orderedEntries) {
      const id = String(entry?.identifier || '');
      if (!id || visited.has(id)) continue;
      visited.add(id);
      const p = byId.get(id);
      if (p) pushPrompt(p, entry.enabled);
    }
  } else {
    for (const p of rawPrompts) {
      pushPrompt(p, null);
    }
  }

  const joined = collected.join('\n\n').slice(0, maxChars).trim();
  return { text: joined, promptCount: collected.length, skippedMarkers };
}

/**
 * 列出 SillyTavern 宿主端可用的 Chat Completion (OpenAI) 预设名称与当前选中项（只读）
 */
export function listHostPromptPresets(stContext = null) {
  const ctx = stContext || globalThis.SillyTavern?.getContext?.() || null;
  if (!ctx || typeof ctx !== 'object') {
    return { available: false, activeName: '', names: [], reason: 'NO_ST_CONTEXT' };
  }
  const pm = typeof ctx.getPresetManager === 'function' ? ctx.getPresetManager('openai') : null;
  const activeName =
    cleanText(pm?.getSelectedPresetName?.() || '', 120) ||
    cleanText(ctx.chatCompletionSettings?.preset_settings_openai || '', 120) ||
    '';

  const nameSet = new Set();
  if (activeName) nameSet.add(activeName);
  try {
    const listObj = pm?.getPresetList?.();
    const rawNames = listObj?.preset_names;
    if (Array.isArray(rawNames)) {
      for (const n of rawNames) {
        const s = cleanText(typeof n === 'string' ? n : n?.name || '', 120);
        if (s) nameSet.add(s);
      }
    } else if (rawNames && typeof rawNames === 'object') {
      for (const key of Object.keys(rawNames)) {
        const s = cleanText(key, 120);
        if (s) nameSet.add(s);
      }
    }
  } catch {
    // 某些精简环境可能未挂载 getPresetList，忽略即可
  }

  const hasCurrentSettings = Boolean(ctx.chatCompletionSettings && typeof ctx.chatCompletionSettings === 'object');
  return {
    available: Boolean(pm || hasCurrentSettings),
    activeName,
    names: Array.from(nameSet),
    reason: pm || hasCurrentSettings ? '' : 'NO_PRESET_MANAGER',
  };
}

/**
 * 只读获取指定名称（或当前激活）的 SillyTavern 宿主预设内容
 */
export function readHostPromptPreset(stContext = null, { presetName = '', maxChars = MAX_HOST_PREAMBLE_CHARS } = {}) {
  const ctx = stContext || globalThis.SillyTavern?.getContext?.() || null;
  if (!ctx || typeof ctx !== 'object') {
    return { ok: false, reason: 'NO_ST_CONTEXT', presetName: '', text: '', promptCount: 0 };
  }
  const pm = typeof ctx.getPresetManager === 'function' ? ctx.getPresetManager('openai') : null;
  const activeName =
    cleanText(pm?.getSelectedPresetName?.() || '', 120) ||
    cleanText(ctx.chatCompletionSettings?.preset_settings_openai || '', 120) ||
    '';
  const targetName = cleanText(presetName || '', 120) || activeName;

  let presetObj = null;
  if (targetName && pm && typeof pm.getCompletionPresetByName === 'function') {
    try {
      presetObj = pm.getCompletionPresetByName(targetName);
    } catch {
      presetObj = null;
    }
  }
  if (!presetObj && (!presetName || presetName === activeName) && ctx.chatCompletionSettings) {
    presetObj = ctx.chatCompletionSettings;
  }
  if (!presetObj) {
    return {
      ok: false,
      reason: targetName ? 'HOST_PRESET_NOT_FOUND' : 'HOST_PRESET_UNAVAILABLE',
      presetName: targetName,
      text: '',
      promptCount: 0,
    };
  }

  const extracted = extractTextFromStPresetObject(presetObj, { maxChars });
  if (!extracted.text) {
    return {
      ok: false,
      reason: 'HOST_PRESET_EMPTY',
      presetName: targetName || '酒馆当前预设',
      text: '',
      promptCount: 0,
    };
  }

  return {
    ok: true,
    reason: '',
    presetName: targetName || '酒馆当前预设',
    text: extracted.text,
    promptCount: extracted.promptCount,
    skippedMarkers: extracted.skippedMarkers,
  };
}

/**
 * 解析本次记忆任务最终生效的预设内容
 * taskType: 'vault' | 'diary' | 'gazetteer'
 */
export function resolveActiveMemoryPrompt(memoryPromptsRaw, { taskType = 'diary', stContext = null } = {}) {
  const cfg = normalizeMemoryPromptsConfig(memoryPromptsRaw);

  if (cfg.mode === 'st_live') {
    const hostRes = readHostPromptPreset(stContext, { presetName: cfg.stPresetName });
    if (hostRes.ok && hostRes.text) {
      const preambleParts = [hostRes.text];
      if (cfg.includeArchivistFramingWithSt) {
        preambleParts.push(ARCHIVIST_OBJECTIVE_PREAMBLE);
      }
      return {
        source: 'st_live',
        presetId: `st:${hostRes.presetName}`,
        presetName: `酒馆预设 · ${hostRes.presetName}`,
        preamble: preambleParts.join('\n\n'),
        extraRules: '',
        fallbackUsed: false,
      };
    }
    // 宿主预设不可用时，优雅降级到内置史官实录预设
    const fallback = BUILTIN_MEMORY_PROMPT_PRESETS.archivist_standard;
    return {
      source: 'builtin_fallback',
      presetId: fallback.id,
      presetName: `${fallback.name}（酒馆预设未就绪，已兜底）`,
      preamble: fallback.preamble,
      extraRules: fallback.extraRules,
      fallbackUsed: true,
      fallbackReason: hostRes.reason || 'HOST_PRESET_UNAVAILABLE',
    };
  }

  const overrideId =
    taskType === 'vault'
      ? cfg.vaultPresetId
      : taskType === 'gazetteer'
        ? cfg.gazetteerPresetId
        : cfg.diaryPresetId;
  const targetId = overrideId || cfg.activePresetId || 'archivist_standard';

  if (Object.hasOwn(BUILTIN_MEMORY_PROMPT_PRESETS, targetId)) {
    const p = BUILTIN_MEMORY_PROMPT_PRESETS[targetId];
    return {
      source: 'builtin',
      presetId: p.id,
      presetName: p.name,
      preamble: p.preamble,
      extraRules: p.extraRules,
      fallbackUsed: false,
    };
  }

  const custom = cfg.customPresets.find((p) => p.id === targetId);
  if (custom) {
    return {
      source: 'custom',
      presetId: custom.id,
      presetName: custom.name,
      preamble: custom.preamble || ARCHIVIST_OBJECTIVE_PREAMBLE,
      extraRules: custom.extraRules || '',
      fallbackUsed: false,
    };
  }

  const fallback = BUILTIN_MEMORY_PROMPT_PRESETS.archivist_standard;
  return {
    source: 'builtin',
    presetId: fallback.id,
    presetName: fallback.name,
    preamble: fallback.preamble,
    extraRules: fallback.extraRules,
    fallbackUsed: false,
  };
}

/**
 * 分层组装发给副手模型的完整 messages：
 *   Layer 1: 用户/酒馆/内置史官前置预设层
 *   Layer 2: 可选额外关注规则
 *   Layer 3: 插件锁死的 JSON 填表契约层（确保绝不被预设破坏）
 */
export function composeMemoryMessages({
  taskType = 'diary',
  lockedContractPrompt = '',
  userContent = '',
  memoryPrompts = null,
  stContext = null,
} = {}) {
  const resolved = resolveActiveMemoryPrompt(memoryPrompts, { taskType, stContext });
  const systemSections = [];
  if (resolved.preamble) systemSections.push(resolved.preamble);
  if (resolved.extraRules) systemSections.push(`【附加记录侧重点】\n${resolved.extraRules}`);
  if (lockedContractPrompt) {
    systemSections.push(`【插件锁定输出契约 · 请严格遵守以下 JSON 结构】\n${lockedContractPrompt}`);
  }
  const systemPrompt = systemSections.join('\n\n');
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: String(userContent || '') },
  ];
  return {
    messages,
    systemPrompt,
    userPrompt: String(userContent || ''),
    resolvedPreset: resolved,
  };
}

const REFUSAL_PATTERNS = [
  /\b(?:i\s+cannot|i\s+can't|i\s+am\s+unable|i'm\s+sorry|as\s+an\s+ai|content\s+policy|safety\s+guidelines|cannot\s+fulfill|cannot\s+assist)\b/i,
  /抱歉.*(?:无法|不能|不便)|作为(?:一个)?(?:人工智能|AI)|违反.*(?:安全|政策|准则|规定)|无法(?:满足|协助|处理|总结|生成).*(?:内容|请求)|不适合.*(?:讨论|处理|总结)/,
];

/**
 * 识别副手模型降级原因（用于向玩家明确提示是否遇到模型拒答或非 JSON 输出）
 */
export function classifyScribeDegradeReason(compRes, parsedOk = false) {
  if (parsedOk) return '';
  if (!compRes) return 'UNCONFIGURED';
  if (!compRes.ok) return compRes.reason || 'API_ERROR';
  const text = String(compRes.text || '').trim();
  if (!text) return 'EMPTY_RESPONSE';
  if (REFUSAL_PATTERNS.some((re) => re.test(text))) {
    return 'MODEL_REFUSAL_DEGRADED';
  }
  return 'INVALID_JSON_DEGRADED';
}
