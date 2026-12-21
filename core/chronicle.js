/**
 * 《金河太史令》（chronicle）· 三级修史长记忆引擎
 *
 * 严格对齐设计稿 1.1 第 10.4 节：
 * - 三级修史：一级「起居注」(diary) → 二级「县志卷宗」(gazetteer) → 三级「万世石碑」(JH1 v1 草稿)
 * - 三项专属机制：
 *   1. 墨痕浓淡（inkWeight 自然衰减 + 朱印定墨 locked/stoneStamped/重器加固不衰减）
 *   2. 耳目司（多 NPC 知情边界：witnesses 内递送 truthText，外人在场降级 publicMask 或封口）
 *   3. 牵丝引（基于 anchors 的 0ms 本地 1 跳实体关联）
 * - 四条防翻车护栏：
 *   1. 总纂官纠偏权（改字 / 标伪 voided / 朱印加锁 locked，修改后失效旧向量缓存）
 *   2. 卡内状态锚点豁免（软收卷强制跳过含 MVU/JSONPatch/状态块的楼层）
 *   3. 删楼与切分支防幽灵写库（chatKey + branchAnchor + lastFloorHash + sessionEpoch 四重核对）
 *   4. 零硬编码姓氏（所有正文、示例与起草逻辑严格动态化）
 */

import { sanitizeLoreText, sha256Hex, utf8ToBytes } from './protocol_v1.js';
import { ANCHOR_CLASSES } from './registry.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { classifyScribeDegradeReason, composeMemoryMessages } from './memory_prompts.js';
import { resolveFeatureMaxTokens } from './prompt_budget_center.js';
import { cosineSimilarity, normalizeScribeConfig } from './scribe_assistants.js';
import { buildMessageSourceRef, resolveSourceValidity } from './source_validity.js';

// 卡内状态块/变量更新及独立公报锚点特征（软收卷必须豁免）
const STATE_ANCHOR_PATTERNS = [
  /<JSONPatch\b/i,
  /<UpdateVariable\b/i,
  /<StatusPlaceHolderImpl\b/i,
  /\[mvu_update\]/i,
  /<JH>[\s\S]*?<\/JH>/i,
  /<JinheDecree\b/i,
  /<JinhePress\b/i,
  /<JinheEdict\b/i,
  /<JinheProposal\b/i,
  /<JinheEnvelope\b/i,
  /<JinheLetter\b/i,
];

const CJK_STOP_BIGRAMS = new Set([
  '我们', '你们', '他们', '她们', '自己', '这个', '那个', '什么', '没有', '已经',
  '就是', '还是', '可以', '因为', '所以', '但是', '如果', '时候', '知道', '觉得',
  '一下', '一点', '然后', '现在', '刚才', '这里', '那里', '这样', '那样', '只是',
  '不是', '不能', '不会', '不要', '不过', '虽然', '而且', '或者', '一边', '看着',
  '说道', '问道', '笑着', '轻轻', '微微', '缓缓', '慢慢', '似乎', '仿佛', '突然',
]);

const LOCAL_SUMMARY_KEY_RE =
  /答应|约定|秘密|交给|发现|决定|借|买|卖|受伤|冲突|告白|离开|重逢|交易|线索|银|钱|信|玉|剑|契|印|官|案|誓|诺|婚|仇|救|杀|逃|藏|偷|查|送/;

export function extractQueryBigrams(text, maxTokens = 28) {
  const clean = stripControlBlocksForSummary(text);
  if (!clean) return [];
  const out = [];
  const seen = new Set();
  const cjkRuns = clean.match(/[\u4e00-\u9fff]{2,}/g) || [];
  for (const run of cjkRuns) {
    for (let i = 0; i < run.length - 1; i += 1) {
      const bg = run.slice(i, i + 2);
      if (CJK_STOP_BIGRAMS.has(bg) || seen.has(bg)) continue;
      seen.add(bg);
      out.push(bg);
      if (out.length >= maxTokens) return out;
    }
  }
  return out;
}

export function stripControlBlocksForSummary(rawText) {
  return String(rawText || '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<JH>[\s\S]*?<\/JH>/gi, ' ')
    .replace(/<Jinhe(?:Proposal|Envelope|Letter|Edict|Decree|Press)\b[^>]*>[\s\S]*?<\/Jinhe(?:Proposal|Envelope|Letter|Edict|Decree|Press)>/gi, ' ')
    .replace(/<(?:JSONPatch|UpdateVariable|type)\b[^>]*>[\s\S]*?<\/(?:JSONPatch|UpdateVariable|type)>/gi, ' ')
    .replace(/<StatusPlaceHolderImpl\b[^>]*\/?>/gi, ' ')
    .replace(/<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s+[^>]*)?\/?>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanId(v, max = 48) {
  return String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, max);
}

function cleanList(arr, maxItems = 12, maxLen = 48) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    const item = String(raw || '').trim().slice(0, maxLen);
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * 护栏 2：判定某一楼层是否包含卡片变量/状态块锚点（软收卷必须跳过）
 */
export function hasCardStateAnchor(message, floorIndex = -1) {
  if (!message || typeof message !== 'object') return true;
  // 第 0 楼（开场白/初始变量载体）永久豁免
  if (floorIndex === 0) return true;
  if (message.extra?.isSmallSys === true || message.role === 'system') return true;
  const activeSwipe = message.swipe_id ?? 0;
  const swipeVars = message.variables?.[activeSwipe];
  if (swipeVars && typeof swipeVars === 'object' && Object.keys(swipeVars).length > 0) {
    return true;
  }
  const text = String(message.mes || '');
  for (const re of STATE_ANCHOR_PATTERNS) {
    if (re.test(text)) return true;
  }
  return false;
}

/**
 * 护栏 2：计算可安全软收卷的旧楼索引（绝不修改界面原文，强制跳过状态锚点楼层）
 */
export function planSoftFold(messages, [startFloor, endFloor] = [0, -1]) {
  if (!Array.isArray(messages) || endFloor < startFloor) {
    return { foldableFloors: [], exemptFloors: [] };
  }
  const foldableFloors = [];
  const exemptFloors = [];
  const hi = Math.min(messages.length - 1, endFloor);
  for (let i = Math.max(0, startFloor); i <= hi; i += 1) {
    if (hasCardStateAnchor(messages[i], i)) {
      exemptFloors.push(i);
    } else {
      foldableFloors.push(i);
    }
  }
  return { foldableFloors, exemptFloors };
}

/**
 * 护栏 3：计算楼层区间的确定性指纹，用于异步后台落库前校验是否被删楼/改楼/切 swipe
 */
export async function computeFloorFingerprint(messages, endFloor = null) {
  if (!Array.isArray(messages) || messages.length === 0) return 'empty';
  const hi = endFloor === null ? messages.length - 1 : Math.min(messages.length - 1, endFloor);
  if (hi < 0) return 'empty';
  const slice = messages.slice(Math.max(0, hi - 3), hi + 1).map((m, idx) => ({
    idx: Math.max(0, hi - 3) + idx,
    isUser: Boolean(m?.is_user),
    swipe: m?.swipe_id ?? 0,
    mes: String(m?.mes || '').slice(0, 240),
  }));
  const hash = await sha256Hex(utf8ToBytes(JSON.stringify({ hi, slice })));
  return hash.slice(0, 24);
}

/**
 * 机制 1：墨痕浓淡（inkWeight 自然衰减与朱印定墨）
 */
export function computeEffectiveInkWeight(entry, currentFloor = 0) {
  const base = Number.isFinite(Number(entry.inkWeight)) ? Number(entry.inkWeight) : 60;
  const hasRelicOrHookAnchor = (entry.anchors || []).some(
    (a) => a.startsWith('relic.') || a.startsWith('hook.') || a.startsWith('law.'),
  );
  // 朱印定墨：手动加锁、已刻入石碑、或带重器/把柄锚点 → 不衰减且加固
  if (entry.locked || entry.stoneStamped || hasRelicOrHookAnchor) {
    return Math.min(100, Math.max(base, 85));
  }
  const endFloor = Array.isArray(entry.floorRange) ? Number(entry.floorRange[1] || 0) : 0;
  const ageFloors = Math.max(0, Number(currentFloor || 0) - endFloor);
  const decay = Math.floor(ageFloors / 10) * 5;
  const recallBoost = Math.min(20, Number(entry.recallCount || 0) * 4);
  return Math.max(10, Math.min(100, base - decay + recallBoost));
}

/**
 * 机制 2：耳目司（多 NPC 知情边界）
 * 在场角色全在 witnesses 中 → 递送 truthText；有外人在场 → 自动降级为 publicMask 或直接封口
 */
export function applyEarmusiFilter(entry, presentActorIds = []) {
  const witnesses = new Set((entry.witnesses || []).map((w) => String(w).trim()).filter(Boolean));
  const present = (presentActorIds || []).map((p) => String(p).trim()).filter(Boolean);

  // 未指定 witnesses 时视作公开已知
  if (witnesses.size === 0) {
    return { allowed: true, mode: 'truth', text: entry.truthText };
  }

  // 所有在场非玩家人物均在知情名单内 → 可见真相
  const outsiders = present.filter((actor) => actor !== 'player' && !witnesses.has(actor));
  if (outsiders.length === 0) {
    return { allowed: true, mode: 'truth', text: entry.truthText };
  }

  // 有外人在场：优先降级为 publicMask，无掩体则封口
  const mask = String(entry.publicMask || '').trim();
  if (mask) {
    return { allowed: true, mode: 'public_mask', text: mask, blockedFor: outsiders };
  }
  return { allowed: false, mode: 'sealed_by_earmusi', text: '', blockedFor: outsiders };
}

/**
 * L0 纯本地关键词与关键句抽取（零配置兜底，0 Token）
 * 优先剔除思考/状态标签，再按事件/约定/对话/锚点打分挑选关键句，避免盲截前 42 字
 */
export function extractLocalDiaryDraft(messages, [startFloor, endFloor], { placeId = '', presentActorIds = [] } = {}) {
  const anchors = new Set();
  if (placeId) anchors.add(placeId);
  const actorTokens = [];
  for (const a of presentActorIds || []) {
    if (a && a !== 'player') {
      anchors.add(a);
      actorTokens.push(String(a));
    }
  }
  const scoredSentences = [];
  const hi = Math.min(messages.length - 1, endFloor);
  for (let i = Math.max(0, startFloor); i <= hi; i += 1) {
    const raw = stripControlBlocksForSummary(messages[i]?.mes || '');
    if (!raw) continue;
    for (const [cls, info] of Object.entries(ANCHOR_CLASSES)) {
      if (info.keywords.some((kw) => raw.includes(kw))) {
        anchors.add(`anchor.${cls}`);
      }
    }
    const parts = raw
      .split(/[。！？!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6);
    const list = parts.length ? parts : [raw];
    for (let pIdx = 0; pIdx < list.length; pIdx += 1) {
      const sent = list[pIdx].slice(0, 68);
      let sScore = 1;
      if (LOCAL_SUMMARY_KEY_RE.test(sent)) sScore += 5;
      if (/[「」“”"]/.test(sent)) sScore += 3;
      if (actorTokens.some((tok) => sent.includes(tok))) sScore += 3;
      for (const info of Object.values(ANCHOR_CLASSES)) {
        if (info.keywords.some((kw) => sent.includes(kw))) {
          sScore += 3;
          break;
        }
      }
      if (pIdx === 0) sScore += 1;
      scoredSentences.push({ floor: i, order: pIdx, score: sScore, text: sent });
    }
  }

  scoredSentences.sort((a, b) => b.score - a.score || a.floor - b.floor || a.order - b.order);
  const picked = [];
  const usedFloors = new Set();
  for (const item of scoredSentences) {
    if (picked.length >= 3) break;
    if (usedFloors.has(item.floor) && scoredSentences.length > 3) continue;
    picked.push(item);
    usedFloors.add(item.floor);
  }
  picked.sort((a, b) => a.floor - b.floor || a.order - b.order);
  const snippets = picked.map((p) => p.text);

  const truthText = sanitizeLoreText(
    snippets.length ? `第${startFloor}至${hi}楼纪事：${snippets.join('；')}` : `第${startFloor}至${hi}楼常规往来。`,
    200,
  );
  return {
    anchors: Array.from(anchors).slice(0, 10),
    witnesses: ['player', ...(presentActorIds || []).filter((x) => x && x !== 'player')],
    truthText,
    publicMask: '',
    inkWeight: 65,
  };
}

function parseAssistantJsonDraft(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const obj = JSON.parse(match[0]);
    if (!obj || typeof obj !== 'object' || typeof obj.truthText !== 'string' || !obj.truthText.trim()) {
      return null;
    }
    return {
      anchors: cleanList(obj.anchors, 12, 48),
      witnesses: cleanList(obj.witnesses, 12, 48),
      truthText: sanitizeLoreText(obj.truthText, 240),
      publicMask: typeof obj.publicMask === 'string' ? sanitizeLoreText(obj.publicMask, 180) : '',
      inkWeight: Number.isFinite(Number(obj.inkWeight)) ? Math.min(100, Math.max(20, Math.round(Number(obj.inkWeight)))) : 75,
    };
  } catch {
    return null;
  }
}

export function createChronicleEngine({ store, assistants, getSTContext = () => globalThis.SillyTavern?.getContext?.() || null }) {
  async function getOrComputeVector(text, scribeConfig) {
    const cfg = normalizeScribeConfig(scribeConfig);
    if (!cfg.slots.inkSearch.enabled || !cfg.slots.inkSearch.model || !cfg.slots.inkSearch.baseUrl) {
      return { ok: false, degraded: true, reason: 'UNCONFIGURED', vector: null };
    }
    const textHash = await sha256Hex(utf8ToBytes(String(text || '').normalize('NFC')));
    const modelId = cfg.slots.inkSearch.model;
    const cached = await store.findVectorByHashAndModel(textHash, modelId);
    if (cached && Array.isArray(cached.vector)) {
      return { ok: true, cached: true, vector: cached.vector, dims: cached.dims, modelId };
    }
    const emb = await assistants.embedTexts([text], cfg);
    if (!emb.ok) return { ...emb, vector: null };
    await store.putVector({
      textHash,
      modelId: emb.modelId,
      dims: emb.dims,
      vector: emb.vectors[0],
    });
    return { ok: true, cached: false, vector: emb.vectors[0], dims: emb.dims, modelId: emb.modelId };
  }

  return {
    hasCardStateAnchor,
    planSoftFold,
    computeFloorFingerprint,
    computeEffectiveInkWeight,
    applyEarmusiFilter,

    /**
     * 写入起居注或县志卷宗（同时承接 Jinhe.history.append 外部小应用已落账大事）
     */
    async appendEntry({
      tier = 'gazetteer',
      cardId,
      chatKey,
      branchAnchor = 'b.main',
      floorRange = [0, 0],
      lastFloorHash = '',
      anchors = [],
      witnesses = ['player'],
      truthText = '',
      publicMask = '',
      inkWeight = 75,
      locked = false,
      stoneStamped = false,
      source = 'local',
      sourceRef = null,
      mergedInto = null,
    }) {
      const safeTruth = sanitizeLoreText(truthText, 260);
      if (!chatKey || !safeTruth) {
        return { ok: false, error: { code: 'BAD_CODE', message: '卷宗缺少 chatKey 或有效事实正文' } };
      }
      const normRef = sourceRef && typeof sourceRef === 'object' ? {
        sourceFloorIndex: Number.isFinite(Number(sourceRef.floorIndex ?? sourceRef.sourceFloorIndex))
          ? Number(sourceRef.floorIndex ?? sourceRef.sourceFloorIndex)
          : null,
        sourceSwipeId: Number.isFinite(Number(sourceRef.swipeId ?? sourceRef.sourceSwipeId))
          ? Number(sourceRef.swipeId ?? sourceRef.sourceSwipeId)
          : null,
        sourceContentHash: sourceRef.contentHash || sourceRef.sourceContentHash || null,
        sourceMessageId: sourceRef.messageId || sourceRef.sourceMessageId || null,
      } : {};
      const entry = {
        id: `chr.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 6)}`,
        tier: tier === 'diary' ? 'diary' : 'gazetteer',
        cardId: String(cardId || ''),
        chatKey: String(chatKey),
        branchAnchor: String(branchAnchor || 'b.main'),
        floorRange: Array.isArray(floorRange) && floorRange.length === 2 ? [Number(floorRange[0]) || 0, Number(floorRange[1]) || 0] : [0, 0],
        lastFloorHash: String(lastFloorHash || ''),
        ...normRef,
        anchors: cleanList(anchors, 12, 48),
        inkWeight: Math.min(100, Math.max(10, Math.round(Number(inkWeight) || 75))),
        locked: Boolean(locked),
        voided: false,
        mergedInto: mergedInto ? String(mergedInto) : null,
        stoneStamped: Boolean(stoneStamped),
        witnesses: cleanList(witnesses, 12, 48),
        truthText: safeTruth,
        publicMask: sanitizeLoreText(publicMask, 180),
        recallCount: 0,
        source,
        textHash: await sha256Hex(utf8ToBytes(safeTruth)),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await store.putChronicle(entry);
      return { ok: true, data: entry };
    },

    /**
     * 护栏 1：总纂官纠偏权（改字 / 朱印加锁 / 标伪作废），改字后自动刷新文本指纹使旧向量失效
     */
    async editEntry(id, patch = {}) {
      const existing = await store.getChronicle(id);
      if (!existing) {
        return { ok: false, error: { code: 'BAD_CODE', message: `未找到卷宗 ${id}` } };
      }
      const next = { ...existing, updatedAt: Date.now() };
      let textChanged = false;
      if (typeof patch.truthText === 'string' && patch.truthText.trim()) {
        const safe = sanitizeLoreText(patch.truthText, 260);
        if (safe !== existing.truthText) {
          next.truthText = safe;
          next.textHash = await sha256Hex(utf8ToBytes(safe));
          textChanged = true;
        }
      }
      if (typeof patch.publicMask === 'string') {
        next.publicMask = sanitizeLoreText(patch.publicMask, 180);
      }
      if (patch.mergedInto === null || typeof patch.mergedInto === 'string') {
        next.mergedInto = patch.mergedInto || null;
      }
      if (Array.isArray(patch.anchors)) next.anchors = cleanList(patch.anchors, 12, 48);
      if (Array.isArray(patch.witnesses)) next.witnesses = cleanList(patch.witnesses, 12, 48);
      if (typeof patch.locked === 'boolean') next.locked = patch.locked;
      if (typeof patch.voided === 'boolean') next.voided = patch.voided;
      if (typeof patch.stoneStamped === 'boolean') next.stoneStamped = patch.stoneStamped;
      if (Number.isFinite(Number(patch.inkWeight))) {
        next.inkWeight = Math.min(100, Math.max(10, Math.round(Number(patch.inkWeight))));
      }

      await store.putChronicle(next);

      // 若文字被总纂官修正且已开启墨意检索，立即按新指纹重算向量（容错不阻断保存）
      let reembedded = false;
      if (textChanged) {
        const settings = await store.getSettings();
        const embRes = await getOrComputeVector(next.truthText, settings.scribeAssistants);
        reembedded = embRes.ok;
      }
      return { ok: true, data: next, textChanged, reembedded };
    },

    /**
     * 一级修史：后台异步「起居注」（抄书小吏），内置护栏 2（状态锚点豁免）与护栏 3（删楼防幽灵写库）
     */
    async runAsyncDiaryJob({
      cardId,
      chatKey,
      branchAnchor = 'b.main',
      messages = [],
      floorRange = [0, 0],
      placeId = '',
      presentActorIds = [],
      sessionEpoch = 1,
      verifySession = null,
    }) {
      const startFloor = Math.max(0, Number(floorRange[0]) || 0);
      const endFloor = Math.min(messages.length - 1, Number(floorRange[1]) || 0);
      if (!chatKey || endFloor < startFloor) {
        return { ok: false, discarded: false, reason: 'INVALID_RANGE' };
      }

      const lastFloorHash = await computeFloorFingerprint(messages, endFloor);
      const sourceRef = buildMessageSourceRef(messages, endFloor);
      const foldPlan = planSoftFold(messages, [startFloor, endFloor]);
      const settings = await store.getSettings();
      const scribeCfg = normalizeScribeConfig(settings.scribeAssistants);

      // 优先尝试「抄书小吏」云端压缩，未配置或超时则静默降级 L0 本地抽取
      let draft = null;
      let usedAssistant = false;
      let degradeReason = '';
      let promptPreset = null;
      if (scribeCfg.slots.diaryClerk.enabled) {
        const excerpt = messages
          .slice(startFloor, endFloor + 1)
          .map((m, idx) => {
            const roleTag = m?.is_user ? '玩家' : m?.name || '角色';
            const cleanedMes = stripControlBlocksForSummary(m?.mes || '').slice(0, 600);
            return `[L${startFloor + idx} ${roleTag}] ${cleanedMes}`;
          })
          .join('\n')
          .slice(0, 6500);
        const composed = composeMemoryMessages({
          taskType: 'diary',
          lockedContractPrompt:
            '你是金河太史令的抄书小吏。请把以下对话压缩为严格 JSON：{"anchors":["地点或人物或重器ID"],"witnesses":["player","在场角色"],"truthText":"<=200字实录，写清时间地点、谁对谁做了什么、达成的约定/秘密与未解悬念","publicMask":"<=120字外人可见掩饰版本或空串","inkWeight":75}。仅输出 JSON，严禁编造未发生交易或虚构姓氏。',
          userContent: excerpt,
          memoryPrompts: scribeCfg.memoryPrompts,
          stContext: getSTContext?.() || null,
        });
        promptPreset = composed.resolvedPreset;
        const diaryMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'diaryClerk');
        const comp = await assistants.runCompletion('diaryClerk', composed.messages, scribeCfg, { maxTokens: diaryMaxTokens });
        if (comp.ok) {
          draft = parseAssistantJsonDraft(comp.text);
          if (draft) usedAssistant = true;
        }
        degradeReason = classifyScribeDegradeReason(comp, Boolean(draft));
      }

      if (!draft) {
        draft = extractLocalDiaryDraft(messages, [startFloor, endFloor], { placeId, presentActorIds });
      }

      // 护栏 3：写库前强制复核 cardId + chatKey + branchAnchor + lastFloorHash + sessionEpoch + 群聊/禁用态
      if (typeof verifySession === 'function') {
        const live = await verifySession();
        const liveHash = live.lastFloorHash ?? (await computeFloorFingerprint(live.messages || [], endFloor));
        const mismatch =
          live.isGroup === true ||
          live.blocked === true ||
          live.mode === 'disabled' ||
          (live.cardId && cardId && live.cardId !== cardId) ||
          live.chatKey !== chatKey ||
          (live.branchAnchor || 'b.main') !== branchAnchor ||
          live.sessionEpoch !== sessionEpoch ||
          liveHash !== lastFloorHash;
        if (mismatch) {
          return {
            ok: false,
            discarded: true,
            reason: 'STALE_FLOOR_OR_BRANCH',
          };
        }
      }

      const saved = await this.appendEntry({
        tier: 'diary',
        cardId,
        chatKey,
        branchAnchor,
        floorRange: [startFloor, endFloor],
        lastFloorHash,
        sourceRef,
        anchors: draft.anchors,
        witnesses: draft.witnesses,
        truthText: draft.truthText,
        publicMask: draft.publicMask,
        inkWeight: draft.inkWeight,
        source: usedAssistant ? 'diaryClerk' : 'local_l0',
      });
      if (!saved.ok) return saved;

      // 若开启墨意检索，后台缓存向量（失败不阻断）
      if (scribeCfg.slots.inkSearch.enabled) {
        await getOrComputeVector(saved.data.truthText, scribeCfg);
      }

      return {
        ok: true,
        discarded: false,
        usedAssistant,
        degradeReason,
        promptPreset,
        data: saved.data,
        softFold: foldPlan,
      };
    },

    /**
     * 二级修史：手动触发「总纂大笔」将多条起居注归并为县志卷宗（绝不后台偷跑）
     */
    async mergeToGazetteer({ cardId, chatKey, branchAnchor = 'b.main', manualConfirmed = false } = {}) {
      if (!manualConfirmed) {
        return {
          ok: false,
          error: { code: 'CONFIRM_REQUIRED', message: '总纂大笔归并须由玩家手动确认触发，禁止后台自动运行' },
        };
      }
      const list = await store.listChronicles({
        cardId: cardId || null,
        chatKey,
        branchAnchor,
        includeVoided: false,
      });
      const diaries = list.filter((e) => e.tier === 'diary' && !e.mergedInto);
      if (diaries.length === 0) {
        return { ok: false, error: { code: 'EMPTY', message: '当前尚无待归并的新起居注' } };
      }

      const anchors = Array.from(new Set(diaries.flatMap((d) => d.anchors || []))).slice(0, 12);
      const witnesses = Array.from(new Set(diaries.flatMap((d) => d.witnesses || []))).slice(0, 12);
      const minF = Math.min(...diaries.map((d) => d.floorRange?.[0] ?? 0));
      const maxF = Math.max(...diaries.map((d) => d.floorRange?.[1] ?? 0));

      const settings = await store.getSettings();
      const scribeCfg = normalizeScribeConfig(settings.scribeAssistants);

      let truthText = sanitizeLoreText(
        diaries
          .slice(0, 4)
          .map((d) => d.truthText)
          .join('；'),
        220,
      );
      let publicMask = sanitizeLoreText(
        diaries
          .map((d) => d.publicMask)
          .filter(Boolean)
          .slice(0, 2)
          .join('；'),
        160,
      );
      let usedAssistant = false;
      let degradeReason = '';
      let promptPreset = null;

      if (scribeCfg.slots.chiefEditor.enabled) {
        const composed = composeMemoryMessages({
          taskType: 'gazetteer',
          lockedContractPrompt:
            '你是金河太史令的总纂大笔。请将以下起居注归并为一篇县志卷宗，仅输出 JSON：{"truthText":"<=220字总括实录，保留关键人物、约定、因果与未解伏笔","publicMask":"<=120字市井公开口径或空串","inkWeight":85}。',
          userContent: diaries.map((d) => `- ${d.truthText}`).join('\n'),
          memoryPrompts: scribeCfg.memoryPrompts,
          stContext: getSTContext?.() || null,
        });
        promptPreset = composed.resolvedPreset;
        const chiefMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'chiefEditor');
        const comp = await assistants.runCompletion('chiefEditor', composed.messages, scribeCfg, { maxTokens: chiefMaxTokens });
        let parsed = null;
        if (comp.ok) {
          parsed = parseAssistantJsonDraft(comp.text);
          if (parsed) {
            truthText = parsed.truthText;
            publicMask = parsed.publicMask;
            usedAssistant = true;
          }
        }
        degradeReason = classifyScribeDegradeReason(comp, Boolean(parsed));
      }

      const saved = await this.appendEntry({
        tier: 'gazetteer',
        cardId,
        chatKey,
        branchAnchor,
        floorRange: [minF, maxF],
        anchors,
        witnesses,
        truthText,
        publicMask,
        inkWeight: 85,
        source: usedAssistant ? 'chiefEditor' : 'local_merge',
      });
      if (!saved.ok) return saved;

      // 标记已归并的起居注，避免重复归并和大小总结互抢召回名额（不物理删除，可溯源/撤销）
      const mergedIds = [];
      for (const d of diaries) {
        await store.putChronicle({ ...d, mergedInto: saved.data.id, updatedAt: Date.now() });
        mergedIds.push(d.id);
      }

      if (scribeCfg.slots.inkSearch.enabled) {
        await getOrComputeVector(saved.data.truthText, scribeCfg);
      }

      return { ok: true, usedAssistant, degradeReason, promptPreset, mergedCount: diaries.length, mergedIds, data: saved.data };
    },

    /**
     * 撤销一次县志归并：恢复被归并的起居注参与召回，并将该县志标伪作废
     */
    async unmergeGazetteer(gazetteerId) {
      const target = await store.getChronicle(gazetteerId);
      if (!target || target.tier !== 'gazetteer') {
        return { ok: false, error: { code: 'BAD_CODE', message: '未找到可撤销的县志卷宗' } };
      }
      const list = await store.listChronicles({
        cardId: target.cardId || null,
        chatKey: target.chatKey,
        branchAnchor: target.branchAnchor,
        includeVoided: true,
      });
      let restoredCount = 0;
      for (const e of list) {
        if (e.tier === 'diary' && e.mergedInto === gazetteerId) {
          await store.putChronicle({ ...e, mergedInto: null, updatedAt: Date.now() });
          restoredCount += 1;
        }
      }
      await store.putChronicle({ ...target, voided: true, updatedAt: Date.now() });
      return { ok: true, restoredCount, gazetteerId };
    },

    /**
     * 核心召回管线：L0 锚点 + 牵丝引本地 1 跳 + 墨痕浓淡 + 耳目司过滤 + 可选 1200ms 墨意检索/精选批阅
     */
    async recall({
      cardId,
      chatKey,
      branchAnchor = 'b.main',
      placeId = '',
      placeName = '',
      presentActorIds = [],
      recentText = '',
      currentFloor = 0,
      campusStage = 0,
      luanhongUnlocked = false,
      mutedIds = [],
      topK = 4,
      recordRecall = true,
      liveMessages = null,
    } = {}) {
      if (!chatKey) {
        return { items: [], degraded: false, reason: 'NO_CHAT', usedEmbedding: false, usedReranker: false };
      }
      // 严格按 cardId + chatKey + branchAnchor 隔离，杜绝同名聊天跨卡串读私密卷宗
      const rawAll = await store.listChronicles({
        cardId: cardId || null,
        chatKey,
        branchAnchor,
        includeVoided: false,
      });
      // 已归并进县志的旧起居注退出常规召回，避免与大总结互抢名额
      const activeEntries = rawAll.filter((entry) => !(entry.tier === 'diary' && entry.mergedInto));
      const all = Array.isArray(liveMessages)
        ? activeEntries.filter((entry) => {
            if (!entry.sourceContentHash) return true;
            return resolveSourceValidity(entry, liveMessages).valid;
          })
        : activeEntries;
      if (!all.length) {
        return { items: [], degraded: false, reason: 'EMPTY', usedEmbedding: false, usedReranker: false };
      }

      const mutedSet = new Set(mutedIds || []);
      const visibility = evaluateLuanhongVisibility({
        cardId,
        campusStage,
        explicitlyUnlocked: luanhongUnlocked,
      });

      const queryPool = `${placeId} ${placeName} ${recentText}`.toLowerCase();
      // 第一遍使用只读初始种子锚点（彻底消除记录遍历顺序对 1 跳判定的影响）
      const initialSeedAnchors = new Set();
      if (placeId) initialSeedAnchors.add(placeId.toLowerCase());
      for (const a of presentActorIds || []) {
        if (a && a !== 'player') initialSeedAnchors.add(String(a).toLowerCase());
      }
      const hopSeedAnchors = new Set(initialSeedAnchors);

      // 第一步：0 跳直接命中 + 独立收集牵丝引 1 跳扩散锚点
      const queryBigrams = extractQueryBigrams(recentText, 32);
      const directScoreMap = new Map();
      for (const entry of all) {
        if (mutedSet.has(entry.id)) continue;
        let score = 0;
        const entryAnchors = (entry.anchors || []).map((a) => a.toLowerCase());
        for (const a of entryAnchors) {
          if (initialSeedAnchors.has(a) || (a.length >= 2 && queryPool.includes(a))) {
            score += 40;
          }
        }
        // 中文 2-gram 滑动窗口匹配（去除高频虚词，避免固定 4 字切段漏命中）
        let bigramHits = 0;
        for (const bg of queryBigrams) {
          if (entry.truthText.includes(bg) || (entry.publicMask && entry.publicMask.includes(bg))) {
            bigramHits += 1;
          }
        }
        if (bigramHits > 0) {
          score += Math.min(48, bigramHits * 10);
        }
        if (score > 0) {
          directScoreMap.set(entry.id, score);
          // 凡直接命中的卷宗，其携带的 anchors 加入独立的 1 跳牵丝引扩散集合
          for (const a of entryAnchors) hopSeedAnchors.add(a);
        }
      }

      // 第二步：可选「墨意检索」（1200ms 硬熔断，超时/429 自动降级 L0）
      const settings = await store.getSettings();
      const scribeCfg = normalizeScribeConfig(settings.scribeAssistants);
      let queryVector = null;
      let usedEmbedding = false;
      let degraded = false;
      let degradeReason = null;

      if (scribeCfg.slots.inkSearch.enabled && recentText.trim()) {
        const qRes = await getOrComputeVector(recentText.slice(0, 300), scribeCfg);
        if (qRes.ok && qRes.vector) {
          queryVector = qRes.vector;
          usedEmbedding = true;
        } else {
          degraded = true;
          degradeReason = qRes.reason || 'EMBED_DEGRADED';
        }
      }

      // 第三步：融合评分（0 跳 + 牵丝引 1 跳 + 墨痕浓淡 + 向量语义 + 耳目司过滤）
      const scored = [];
      for (const entry of all) {
        if (mutedSet.has(entry.id)) continue;

        const earmusi = applyEarmusiFilter(entry, presentActorIds);
        if (!earmusi.allowed) continue;

        const directScore = directScoreMap.get(entry.id) || 0;
        let hopScore = 0;
        if (directScore === 0) {
          for (const a of entry.anchors || []) {
            if (hopSeedAnchors.has(a.toLowerCase())) {
              hopScore += 22; // 牵丝引本地 1 跳命中
            }
          }
        }

        let vecScore = 0;
        if (queryVector) {
          const cachedVec = await store.findVectorByHashAndModel(entry.textHash, scribeCfg.slots.inkSearch.model);
          if (cachedVec && Array.isArray(cachedVec.vector)) {
            const sim = cosineSimilarity(queryVector, cachedVec.vector);
            if (sim > 0.25) vecScore = Math.round(sim * 60);
          }
        }

        if (directScore === 0 && hopScore === 0 && vecScore === 0) continue;

        const effInk = computeEffectiveInkWeight(entry, currentFloor);
        const inkBonus = Math.round(effInk * 0.25);
        const tierBonus = entry.tier === 'gazetteer' ? 8 : 0;
        const fadedTag = effInk < 30 ? '残缺野史' : earmusi.mode === 'public_mask' ? '市井口径' : entry.tier === 'gazetteer' ? '县志卷宗' : '起居注';

        scored.push({
          entry,
          hopLinked: directScore === 0 && hopScore > 0,
          earmusiMode: earmusi.mode,
          effectiveInk: effInk,
          sourceLabel: `${fadedTag}${entry.locked ? '·朱印' : ''}`,
          text: scrubLuanhongLeak(earmusi.text, visibility),
          score: directScore + hopScore + vecScore + inkBonus + tierBonus,
        });
      }

      scored.sort((a, b) => b.score - a.score);

      // 第四步：可选「精选批阅」（卷宗破百且开启时 Top 10 → Top K，受 1200ms 熔断保护）
      let usedReranker = false;
      let finalList = scored.slice(0, topK);
      if (
        scribeCfg.slots.reranker.enabled &&
        all.length >= scribeCfg.slots.reranker.minEntries &&
        scored.length > topK
      ) {
        const pool = scored.slice(0, 10);
        const rr = await assistants.rerankCandidates(
          recentText || placeName,
          pool.map((p) => p.text),
          scribeCfg,
          { topN: topK },
        );
        if (rr.ok && Array.isArray(rr.results) && rr.results.length > 0) {
          const picked = rr.results
            .map((r) => pool[r.index])
            .filter(Boolean)
            .slice(0, topK);
          if (picked.length > 0) {
            finalList = picked;
            usedReranker = true;
          }
        } else {
          degraded = true;
          degradeReason = rr.reason || 'RERANK_DEGRADED';
        }
      }

      // 墨痕浓淡闭环：再次被召回命中时累加 recallCount 加固墨痕（不改写文本）
      if (recordRecall && finalList.length > 0) {
        for (const hit of finalList) {
          const updated = {
            ...hit.entry,
            recallCount: (Number(hit.entry.recallCount) || 0) + 1,
            lastRecalledAt: Date.now(),
          };
          await store.putChronicle(updated);
          hit.entry = updated;
        }
      }

      return {
        items: finalList.map((x) => ({
          id: x.entry.id,
          entityId: x.entry.id,
          ruleId: x.hopLinked ? 'chronicle.qiansiyin.1hop' : 'chronicle.direct',
          sourceLabel: x.sourceLabel,
          text: x.text,
          score: x.score,
          effectiveInk: x.effectiveInk,
          earmusiMode: x.earmusiMode,
          hopLinked: x.hopLinked,
        })),
        degraded,
        degradeReason,
        usedEmbedding,
        usedReranker,
        reason: finalList.length > 0 ? 'MATCHED' : 'NO_HIT',
      };
    },

    /**
     * 三级修史：从本局县志卷宗一键起草合规 JH1 v1 万世石碑草稿（严禁写死固定姓氏）
     */
    async draftStoneFromChronicles({
      chatKey,
      branchAnchor = 'b.main',
      cardId = 'jinhe.ancient.family',
      era = 'ancient',
      timelineId,
      branchId = 'b.main',
      revision = 1,
      parent = null,
      clan,
      peakRank,
      eventId = 'ev.chronicle.001',
    }) {
      const safeClan = sanitizeLoreText(clan, 12);
      const safeRank = sanitizeLoreText(peakRank, 20);
      if (!safeClan || !safeRank) {
        return { ok: false, error: { code: 'BAD_CODE', message: '起草石碑须由玩家明确提供当前族姓与最高门第' } };
      }
      const list = await store.listChronicles({
        cardId: cardId || null,
        chatKey,
        branchAnchor,
        includeVoided: false,
      });
      const sites = [];
      const seenSite = new Set();
      let law = null;
      let relic = null;

      for (const e of list) {
        for (const a of e.anchors || []) {
          const aid = cleanId(a, 48);
          if (!aid || seenSite.has(aid)) continue;
          if ((aid.includes('bridge') || aid.includes('school') || aid.includes('hall') || aid.includes('wharf')) && sites.length < 5) {
            seenSite.add(aid);
            const kind = aid.includes('bridge')
              ? 'bridge'
              : aid.includes('school')
                ? 'school'
                : aid.includes('hall')
                  ? 'hall'
                  : 'wharf';
            sites.push({
              id: aid,
              kind,
              name: sanitizeLoreText(e.truthText.slice(0, 14), 28) || aid,
              state: 'built',
            });
          } else if (aid.startsWith('law.') && !law) {
            law = { id: aid, text: sanitizeLoreText(e.truthText, 80) };
          } else if (aid.startsWith('relic.') && !relic) {
            relic = {
              id: aid,
              name: sanitizeLoreText(e.truthText.slice(0, 12), 28) || '旧物',
              owner: safeClan,
              state: 'kept',
              trail: [sanitizeLoreText(e.truthText, 48)],
            };
          }
        }
      }

      return {
        ok: true,
        data: {
          v: 1,
          timelineId: cleanId(timelineId || `w.${Date.now().toString(36)}`, 48),
          branchId: cleanId(branchId, 48) || 'b.main',
          revision: Math.max(1, Number(revision) || 1),
          parent: parent || null,
          source: {
            cardId: cleanId(cardId, 48) || 'jinhe.ancient.family',
            era: ['ancient', 'modern', 'wasteland'].includes(era) ? era : 'ancient',
            eventId: cleanId(eventId, 48) || 'ev.chronicle.001',
          },
          clan: safeClan,
          peakRank: safeRank,
          sites,
          law,
          relic,
        },
      };
    },
  };
}

/**
 * R3.4 记忆注入去重：合并多来源回忆片段时按规范化内容去重，确保同一事实不重复注入
 */
export function dedupeMemoryInjections(items = []) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(items) ? items : []) {
    const raw = typeof item === 'string' ? item : String(item?.text || item?.fact || '');
    const norm = raw.replace(/[\s，。！？、；：""''（）()【】\[\]]+/g, '').trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(item);
  }
  return out;
}
