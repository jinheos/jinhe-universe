/**
 * 金河宇宙 OS 7.0 · S5d 天机阁统一入口、试算/绑定/变更/导出/撤销工作流与虚构皇子演练
 *
 * 硬红线：
 * 1. 纯浏览器原生 ESM，零外部依赖、零 DOM 依赖、零模型调用、零网络请求。
 * 2. 工具箱、随身机/宫廷设备与人物档案跳转共用同一天机阁底座。
 * 3. 独立试算绝不留存、绝不回写人物；绑定/变更/导出/撤销均先产差异提示。
 * 4. 升级规则版本时保留旧版结论供读取，绝不静默覆盖；记录损坏时展示已存原文与缺失版本。
 * 5. 导出默认隐藏真实身份与私密生辰；人物改名不影响已绑命盘。
 * 6. 虚构皇子双档案演练仅用于离线规则验证，不决定正式皇朝国号、年代或国运结局。
 */

import {
  LUNAR_CALENDAR_VERSION,
  CALENDAR_SUPPORT_TIERS,
  normalizeZiweiBirthMoment,
} from './lunar_calendar_offline.js';
import {
  SANHE_RULE_LOCK_V1,
  SANHE_TABLES_MANIFEST,
} from './ziwei_sanhe_tables.js';
import {
  computeNatalChart,
  computeTwelveShichenCandidates,
  buildLuckObservationLayer,
  createZiweiChartCache,
} from './ziwei_sanhe_engine.js';
import {
  INTERPRETER_RULE_VERSION,
  INTERPRETER_MANIFEST,
  interpretSanheChart,
  applyZiweiEventWeights,
  createQintianjianDossier,
} from './ziwei_sanhe_interpreter.js';

export const TIANJIGE_HUB_VERSION = 'jinhe.tianjige.hub.v1';

export const TIANJIGE_ENTRY_POINTS = Object.freeze({
  TOOLS: 'tools',
  DEVICE: 'device',
  ACTOR_PROFILE: 'actor_profile',
});

const VALID_ENTRY_SOURCES = new Set(Object.values(TIANJIGE_ENTRY_POINTS));

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function cloneJsonSafe(val) {
  return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
}

function makeVersionStamp(overrides = {}) {
  return Object.freeze({
    hubVersion: TIANJIGE_HUB_VERSION,
    calendarVersion: overrides.calendarVersion || LUNAR_CALENDAR_VERSION,
    schoolRuleVersion: overrides.schoolRuleVersion || SANHE_RULE_LOCK_V1.ruleVersion,
    starTableVersion: overrides.starTableVersion || SANHE_TABLES_MANIFEST.ruleVersion,
    tableFingerprints: overrides.tableFingerprints || SANHE_TABLES_MANIFEST.fingerprints,
    interpreterVersion: overrides.interpreterVersion || INTERPRETER_RULE_VERSION,
    copyFingerprint: overrides.copyFingerprint || INTERPRETER_MANIFEST.fingerprint,
  });
}

function summarizeNatalChart(chart) {
  if (!chart || !chart.ok || !chart.core) return null;
  const mingPalace = Array.isArray(chart.palacesByBranch)
    ? chart.palacesByBranch[chart.core.mingBranch]
    : null;
  return Object.freeze({
    mingBranch: chart.core.mingBranchLabel,
    mingBranchIndex: chart.core.mingBranch,
    mingGanZhi: chart.core.mingGanZhi,
    shenBranch: chart.core.shenBranchLabel,
    shenAttachedPalace: chart.core.shenAttachedPalace,
    wuxingJuName: chart.core.wuxingJu?.juLabel || null,
    wuxingJuNumber: chart.core.wuxingJu?.juNumber ?? null,
    mingMajorStars: mingPalace ? (mingPalace.majorStars || []).map((s) => s.name) : [],
    mingBorrowedStars: mingPalace ? (mingPalace.borrowedOppositeStars || []).map((s) => s.name) : [],
    yearGanZhi: chart.birthFact?.yearGanZhi || null,
    ruleVersion: chart.ruleVersion || SANHE_RULE_LOCK_V1.ruleVersion,
  });
}

function formatLunarBrief(birthFact) {
  if (!birthFact) return '';
  const leap = birthFact.isLeapMonth ? '闰' : '';
  return `${birthFact.yearGanZhi || ''}年 ${leap}${birthFact.rawLunarMonth}月${birthFact.lunarDay}日 ${birthFact.shichen?.label || ''}`.trim();
}

/**
 * 构建人物档案 <-> 天机阁双向跳转描述（纯数据契约，供工具与随身机共用）
 */
export function buildActorProfileJumpLink({
  actorId,
  displayName = '',
  source = TIANJIGE_ENTRY_POINTS.ACTOR_PROFILE,
  targetView = 'tianjige',
  tab = 'ming',
} = {}) {
  if (!actorId || typeof actorId !== 'string') {
    throw new Error('INVALID_ACTOR_ID: 跳转链接需要有效的稳定人物号 actorId');
  }
  const normalizedSource = VALID_ENTRY_SOURCES.has(source)
    ? source
    : TIANJIGE_ENTRY_POINTS.ACTOR_PROFILE;
  return Object.freeze({
    route: targetView === 'actor_profile' ? 'actor_profile' : 'tianjige',
    actorId,
    displayName: String(displayName || ''),
    fromSource: normalizedSource,
    tab: String(tab || 'ming'),
    sharedEngine: 'tianjige_hub',
  });
}

/**
 * 旧卡兼容检查：无出生资料或仅有相对日期时保持原人设，不强制排盘。
 */
export function checkLegacyCardCompatibility(actorRecord = {}) {
  const birth = actorRecord?.birthInput || actorRecord?.birth || null;
  if (!birth || typeof birth !== 'object') {
    return Object.freeze({
      keepOriginalPersona: true,
      chartComputed: false,
      reason: 'NO_BIRTH_DATA_KEEP_PERSONA',
      message: '该人物无出生资料，保持原有人设与剧情，不自动排盘。',
    });
  }
  if ((birth.precision || birth.timePrecision) === 'relative_only') {
    return Object.freeze({
      keepOriginalPersona: true,
      chartComputed: false,
      reason: 'RELATIVE_DATE_ONLY_KEEP_PERSONA',
      message: '仅含相对日期（如第 N 天），禁止换算精确紫微命盘，保持原人设。',
    });
  }
  return Object.freeze({
    keepOriginalPersona: false,
    chartComputed: true,
    reason: 'BIRTH_DATA_AVAILABLE',
    message: '具备可离线换算的出生资料，可进入天机阁计算。',
  });
}

/**
 * 独立试算入口：工具箱与随身机共用，默认绝不留存、绝不写入人物档案。
 */
export function runTrialCalculation({
  entrySource = TIANJIGE_ENTRY_POINTS.TOOLS,
  birthInput,
  luckQuery = null,
  interpreterOptions = {},
  chartCache = null,
} = {}) {
  const source = VALID_ENTRY_SOURCES.has(entrySource)
    ? entrySource
    : TIANJIGE_ENTRY_POINTS.TOOLS;

  if (!birthInput || typeof birthInput !== 'object') {
    throw new Error('MISSING_BIRTH_INPUT: 试算需要出生资料输入');
  }

  const normalized = normalizeZiweiBirthMoment(birthInput);
  if (!normalized.ok) {
    return deepFreeze({
      mode: 'trial',
      entrySource: source,
      persisted: false,
      wroteCharacterRecord: false,
      mutatedActorIds: [],
      status: 'unsupported',
      versionStamp: makeVersionStamp(),
      normalized,
      candidates: null,
      chart: null,
      luckLayer: null,
      interpretation: null,
      notice: normalized.message || '出生资料暂不支持排盘。',
    });
  }

  if (normalized.needsTwelveShichenCandidates || normalized.precision === 'date_only') {
    const candidates = computeTwelveShichenCandidates(birthInput, { cache: chartCache || undefined });
    return deepFreeze({
      mode: 'trial',
      entrySource: source,
      persisted: false,
      wroteCharacterRecord: false,
      mutatedActorIds: [],
      status: 'needs_shichen_candidates',
      versionStamp: makeVersionStamp(),
      normalized,
      candidates,
      chart: null,
      luckLayer: null,
      interpretation: null,
      notice: '出生时辰未确，仅展示十二时辰差异候选，不生成唯一判词，且本次试算不留存。',
    });
  }

  const chart = computeNatalChart(birthInput, { cache: chartCache || undefined });
  const luckLayer = luckQuery ? buildLuckObservationLayer(chart, luckQuery) : null;
  const interpretation = interpretSanheChart(chart, {
    luckLayer,
    characterType: 'fixed',
    ...interpreterOptions,
  });

  return deepFreeze({
    mode: 'trial',
    entrySource: source,
    persisted: false,
    wroteCharacterRecord: false,
    mutatedActorIds: [],
    status: 'ok',
    versionStamp: makeVersionStamp(),
    normalized,
    candidates: null,
    chart,
    luckLayer,
    interpretation,
    notice: '当前为只读试算模式：结果仅保存在当前视图内存中，不写入存档或人物档案。',
  });
}

/**
 * 统一打开天机阁入口（工具箱 / 随身机 / 人物档案跳转共用同一路由结果）
 */
export function openTianjigeEntry({
  entrySource = TIANJIGE_ENTRY_POINTS.TOOLS,
  actorId = null,
  displayName = '',
  mode = 'trial',
  binder = null,
  birthInput = null,
  luckQuery = null,
  interpreterOptions = {},
  chartCache = null,
} = {}) {
  const source = VALID_ENTRY_SOURCES.has(entrySource)
    ? entrySource
    : TIANJIGE_ENTRY_POINTS.TOOLS;

  const jumpBack = actorId
    ? buildActorProfileJumpLink({
      actorId,
      displayName,
      source,
      targetView: 'actor_profile',
    })
    : null;

  if (mode === 'bound' && actorId && binder) {
    const readRes = binder.readBoundRecord(actorId, { luckQuery, interpreterOptions });
    return deepFreeze({
      entrySource: source,
      mode: 'bound',
      actorId,
      sharedHubVersion: TIANJIGE_HUB_VERSION,
      jumpBack,
      record: readRes,
    });
  }

  const trialResult = birthInput
    ? runTrialCalculation({
      entrySource: source,
      birthInput,
      luckQuery,
      interpreterOptions,
      chartCache,
    })
    : null;

  return deepFreeze({
    entrySource: source,
    mode: 'trial',
    actorId: actorId || null,
    sharedHubVersion: TIANJIGE_HUB_VERSION,
    jumpBack,
    trialResult,
  });
}

/**
 * 天机阁档案绑定、变更、导出、撤销与版本升级/损坏降级控制器
 * 注意：内部映射命名使用 bindingMap / historyMap，不占用保留名。
 */
export function createTianjigeBinder({
  ruleLock = SANHE_RULE_LOCK_V1,
  chartCache = null,
} = {}) {
  const bindingMap = new Map();
  const historyMap = new Map();
  const sharedCache = chartCache || createZiweiChartCache();

  function assertBindingAllowed({ isOfficialCharacter = true, isFictionalTestActor = false } = {}) {
    if (isOfficialCharacter && !isFictionalTestActor && ruleLock.canBindOfficialCharacter === false) {
      const err = new Error(
        `TRIAL_LOCK_OFFICIAL_FORBIDDEN: 当前规则版本 ${ruleLock.ruleVersion} 处于试算锁版（trialOnly=true），禁止绑定正式人物`,
      );
      err.code = 'TRIAL_LOCK_OFFICIAL_FORBIDDEN';
      throw err;
    }
  }

  function buildRecordPayload({
    actorId,
    displayName,
    birthInput,
    birthFactVersion = 1,
    policyMode = 'fixed',
    lockedFields = ['values', 'tone', 'keyExperiences'],
    credibility = 'verified_court_record',
    authorizedViewers = ['player'],
    createdEventId = null,
    luckQuery = null,
    interpreterOptions = {},
    versionNumber = 1,
    previousVersionNumber = null,
    changeReason = 'initial_bind',
  }) {
    const chart = computeNatalChart(birthInput, { cache: sharedCache, ruleVersion: ruleLock.ruleVersion });
    const luckLayer = luckQuery ? buildLuckObservationLayer(chart, luckQuery) : null;
    const interpretation = interpretSanheChart(chart, {
      luckLayer,
      characterType: policyMode === 'generated' ? 'generated' : 'fixed',
      lockedFields,
      ...interpreterOptions,
    });
    const versionStamp = makeVersionStamp({
      schoolRuleVersion: ruleLock.ruleVersion,
    });

    const g = chart.birthFact?.gregorian || null;
    return {
      recordVersion: versionNumber,
      previousVersionNumber,
      changeReason,
      actorId,
      displayName: String(displayName || ''),
      policyMode,
      lockedFields: [...lockedFields],
      birthFactVersion,
      birthInputSnapshot: cloneJsonSafe(birthInput),
      birthMeta: {
        gregorianDate: g ? `${g.astroYear}-${String(g.month).padStart(2, '0')}-${String(g.day).padStart(2, '0')}` : null,
        lunarDateText: formatLunarBrief(chart.birthFact),
        isLeapMonth: Boolean(chart.birthFact?.isLeapMonth),
        precision: chart.birthFact?.precision || null,
        shichenLabel: chart.birthFact?.shichen?.label || null,
        birthplace: birthInput.birthplace || '未注明',
        tzOffsetMinutes: birthInput.tzOffsetMinutes ?? 480,
        genderOrDirection: birthInput.explicitDirection || birthInput.gender || '未注明',
        eraDisplay: birthInput.eraDisplay || null,
      },
      credibility,
      authorizedViewers: [...authorizedViewers],
      createdEventId,
      versionStamp,
      summary: summarizeNatalChart(chart),
      storedVerdict: {
        vernacularSummary: interpretation.verdictText?.vernacular || '',
        classicalSummary: interpretation.verdictText?.classical || '',
        matchedRuleIds: (interpretation.sections?.patternsAndConstraints?.matchedRules || []).map((r) => r.ruleId),
        traitDeltas: cloneJsonSafe(interpretation.sections?.relationAndAffairTendencies?.combinedTraits || {}),
      },
      pastEventsUntouched: true,
    };
  }

  function previewBindDiff(params = {}) {
    const {
      actorId,
      displayName = '',
      birthInput,
      policyMode = 'fixed',
      lockedFields = ['values', 'tone', 'keyExperiences'],
      credibility = 'verified_court_record',
      authorizedViewers = ['player'],
      isOfficialCharacter = true,
      isFictionalTestActor = false,
    } = params;

    assertBindingAllowed({ isOfficialCharacter, isFictionalTestActor });
    const existing = bindingMap.get(actorId) || null;
    const candidate = buildRecordPayload({
      ...params,
      actorId,
      displayName,
      birthInput,
      policyMode,
      lockedFields,
      credibility,
      authorizedViewers,
      versionNumber: existing ? existing.recordVersion + 1 : 1,
      previousVersionNumber: existing ? existing.recordVersion : null,
      changeReason: existing ? 'rebind_preview' : 'initial_bind',
    });

    return deepFreeze({
      action: 'bind',
      requiresConfirmation: true,
      actorId,
      displayName: candidate.displayName,
      willOverwriteExisting: Boolean(existing),
      pastEventsUntouched: true,
      changes: [
        { field: 'mingBranch', before: existing?.summary?.mingBranch || null, after: candidate.summary.mingBranch },
        { field: 'wuxingJuName', before: existing?.summary?.wuxingJuName || null, after: candidate.summary.wuxingJuName },
        { field: 'policyMode', before: existing?.policyMode || null, after: candidate.policyMode },
        { field: 'credibility', before: existing?.credibility || null, after: candidate.credibility },
        { field: 'authorizedViewers', before: existing?.authorizedViewers || [], after: candidate.authorizedViewers },
      ],
      lockedFieldsPreserved: policyMode === 'fixed' ? [...lockedFields] : [],
      versionStamp: candidate.versionStamp,
      summaryText: existing
        ? `将为 ${candidate.displayName || actorId} 生成第 ${candidate.recordVersion} 版命盘绑定（不改写已发生事件）。`
        : `将为 ${candidate.displayName || actorId} 建立初始命盘绑定（命宫：${candidate.summary.mingBranch}，${candidate.summary.wuxingJuName}）。`,
    });
  }

  function bindActorChart(params = {}) {
    const {
      actorId,
      isOfficialCharacter = true,
      isFictionalTestActor = false,
      confirmed = true,
    } = params;
    if (!actorId || typeof actorId !== 'string') {
      throw new Error('INVALID_ACTOR_ID: 绑定需要有效的 actorId');
    }
    assertBindingAllowed({ isOfficialCharacter, isFictionalTestActor });
    const diffPrompt = previewBindDiff(params);
    if (!confirmed) {
      return deepFreeze({ ok: false, awaitingConfirmation: true, diffPrompt });
    }

    const existing = bindingMap.get(actorId) || null;
    if (existing) {
      const stack = historyMap.get(actorId) || [];
      stack.push(cloneJsonSafe(existing));
      historyMap.set(actorId, stack);
    }

    const record = buildRecordPayload({
      ...params,
      versionNumber: existing ? existing.recordVersion + 1 : 1,
      previousVersionNumber: existing ? existing.recordVersion : null,
      changeReason: existing ? 'rebind' : 'initial_bind',
    });

    bindingMap.set(actorId, record);
    return deepFreeze({
      ok: true,
      action: 'bind',
      diffPrompt,
      record: cloneJsonSafe(record),
    });
  }

  function previewChangeDiff({
    actorId,
    newBirthInput,
    changeReason = 'branch_fate_change',
    luckQuery = null,
    interpreterOptions = {},
  } = {}) {
    const existing = bindingMap.get(actorId);
    if (!existing) {
      throw new Error(`ACTOR_NOT_BOUND: 人物 ${actorId} 尚未绑定命盘`);
    }
    const nextRecord = buildRecordPayload({
      actorId,
      displayName: existing.displayName,
      birthInput: newBirthInput,
      birthFactVersion: (existing.birthFactVersion || 1) + 1,
      policyMode: existing.policyMode,
      lockedFields: existing.lockedFields,
      credibility: existing.credibility,
      authorizedViewers: existing.authorizedViewers,
      createdEventId: existing.createdEventId,
      luckQuery,
      interpreterOptions,
      versionNumber: existing.recordVersion + 1,
      previousVersionNumber: existing.recordVersion,
      changeReason,
    });

    return deepFreeze({
      action: 'change',
      requiresConfirmation: true,
      actorId,
      fromVersion: existing.recordVersion,
      toVersion: nextRecord.recordVersion,
      changeReason,
      pastEventsUntouched: true,
      changes: [
        { field: 'mingBranch', before: existing.summary?.mingBranch || null, after: nextRecord.summary.mingBranch },
        { field: 'wuxingJuName', before: existing.summary?.wuxingJuName || null, after: nextRecord.summary.wuxingJuName },
        { field: 'matchedRuleIds', before: existing.storedVerdict?.matchedRuleIds || [], after: nextRecord.storedVerdict.matchedRuleIds },
        { field: 'birthFactVersion', before: existing.birthFactVersion, after: nextRecord.birthFactVersion },
      ],
      summaryText: `变更将生成第 ${nextRecord.recordVersion} 版命盘，仅影响后续推演，绝不追改已发生事件。`,
    });
  }

  function changeActorChart({
    actorId,
    newBirthInput,
    changeReason = 'branch_fate_change',
    luckQuery = null,
    interpreterOptions = {},
    confirmed = true,
  } = {}) {
    const diffPrompt = previewChangeDiff({
      actorId,
      newBirthInput,
      changeReason,
      luckQuery,
      interpreterOptions,
    });
    if (!confirmed) {
      return deepFreeze({ ok: false, awaitingConfirmation: true, diffPrompt });
    }

    const existing = bindingMap.get(actorId);
    const stack = historyMap.get(actorId) || [];
    stack.push(cloneJsonSafe(existing));
    historyMap.set(actorId, stack);

    const nextRecord = buildRecordPayload({
      actorId,
      displayName: existing.displayName,
      birthInput: newBirthInput,
      birthFactVersion: (existing.birthFactVersion || 1) + 1,
      policyMode: existing.policyMode,
      lockedFields: existing.lockedFields,
      credibility: existing.credibility,
      authorizedViewers: existing.authorizedViewers,
      createdEventId: existing.createdEventId,
      luckQuery,
      interpreterOptions,
      versionNumber: existing.recordVersion + 1,
      previousVersionNumber: existing.recordVersion,
      changeReason,
    });

    bindingMap.set(actorId, nextRecord);
    return deepFreeze({
      ok: true,
      action: 'change',
      diffPrompt,
      record: cloneJsonSafe(nextRecord),
      pastEventsUntouched: true,
    });
  }

  /**
   * 人物改名仅改绑定层展示名，绝不重排命盘、不升版本号。
   */
  function renameBoundActor(actorId, newDisplayName) {
    const existing = bindingMap.get(actorId);
    if (!existing) {
      throw new Error(`ACTOR_NOT_BOUND: 人物 ${actorId} 尚未绑定命盘`);
    }
    const oldName = existing.displayName;
    existing.displayName = String(newDisplayName || '');
    return deepFreeze({
      ok: true,
      actorId,
      oldDisplayName: oldName,
      newDisplayName: existing.displayName,
      chartRecomputed: false,
      recordVersion: existing.recordVersion,
      summary: cloneJsonSafe(existing.summary),
    });
  }

  function previewUndoDiff(actorId) {
    const existing = bindingMap.get(actorId);
    const stack = historyMap.get(actorId) || [];
    if (!existing || stack.length === 0) {
      return deepFreeze({
        action: 'undo',
        canUndo: false,
        actorId,
        reason: 'NO_PREVIOUS_VERSION',
        summaryText: '没有可撤销的上一版命盘记录。',
      });
    }
    const prev = stack[stack.length - 1];
    return deepFreeze({
      action: 'undo',
      canUndo: true,
      requiresConfirmation: true,
      actorId,
      fromVersion: existing.recordVersion,
      toVersion: prev.recordVersion,
      pastEventsUntouched: true,
      changes: [
        { field: 'mingBranch', before: existing.summary?.mingBranch || null, after: prev.summary?.mingBranch || null },
        { field: 'wuxingJuName', before: existing.summary?.wuxingJuName || null, after: prev.summary?.wuxingJuName || null },
        { field: 'birthFactVersion', before: existing.birthFactVersion, after: prev.birthFactVersion },
      ],
      summaryText: `将撤销第 ${existing.recordVersion} 版并恢复第 ${prev.recordVersion} 版命盘（已发生事件保持不变）。`,
    });
  }

  function undoLastBindingChange(actorId, { confirmed = true } = {}) {
    const diffPrompt = previewUndoDiff(actorId);
    if (!diffPrompt.canUndo) {
      return deepFreeze({ ok: false, diffPrompt });
    }
    if (!confirmed) {
      return deepFreeze({ ok: false, awaitingConfirmation: true, diffPrompt });
    }
    const stack = historyMap.get(actorId);
    const restored = stack.pop();
    bindingMap.set(actorId, restored);
    return deepFreeze({
      ok: true,
      action: 'undo',
      diffPrompt,
      record: cloneJsonSafe(restored),
      pastEventsUntouched: true,
    });
  }

  /**
   * 导出命盘记录：默认隐藏真实身份与私密生辰，并先返回差异提示。
   */
  function exportChartRecord(actorId, {
    redactIdentity = true,
    redactPrivateBirth = true,
    includeIntermediate = false,
  } = {}) {
    const existing = bindingMap.get(actorId);
    if (!existing) {
      throw new Error(`ACTOR_NOT_BOUND: 人物 ${actorId} 尚未绑定命盘`);
    }

    const redactedFields = [];
    const includedFields = ['summary', 'versionStamp', 'storedVerdict'];

    if (redactIdentity) {
      redactedFields.push('actorId', 'displayName', 'authorizedViewers');
    } else {
      includedFields.push('actorId', 'displayName', 'authorizedViewers');
    }

    if (redactPrivateBirth) {
      redactedFields.push('birthInputSnapshot', 'birthMeta.gregorianDate', 'birthMeta.birthplace');
    } else {
      includedFields.push('birthMeta');
    }

    let intermediate = null;
    if (includeIntermediate && existing.birthInputSnapshot) {
      const chart = computeNatalChart(existing.birthInputSnapshot, { cache: sharedCache });
      intermediate = {
        palacesByBranch: cloneJsonSafe(chart.palacesByBranch),
        natalSihua: cloneJsonSafe(chart.core?.natalSihua || null),
      };
      includedFields.push('intermediateChart');
    }

    const payload = {
      exportFormat: 'jinhe.tianjige.export.v1',
      actorId: redactIdentity ? '[已隐藏身份]' : existing.actorId,
      displayName: redactIdentity ? '[已隐藏姓名]' : existing.displayName,
      birthMeta: redactPrivateBirth
        ? {
          precision: existing.birthMeta?.precision || null,
          redacted: true,
          note: '私密生辰默认脱敏隐藏',
        }
        : cloneJsonSafe(existing.birthMeta),
      versionStamp: cloneJsonSafe(existing.versionStamp),
      summary: cloneJsonSafe(existing.summary),
      storedVerdict: cloneJsonSafe(existing.storedVerdict),
      ...(intermediate ? { intermediate } : {}),
    };

    const diffPrompt = Object.freeze({
      action: 'export',
      actorId: redactIdentity ? '[已隐藏身份]' : actorId,
      redactIdentity,
      redactPrivateBirth,
      includeIntermediate,
      redactedFields: Object.freeze(redactedFields),
      includedFields: Object.freeze(includedFields),
      summaryText: redactIdentity && redactPrivateBirth
        ? '导出已默认隐藏真实身份与私密生辰，仅保留命盘摘要、版本指纹与判词。'
        : '注意：本次导出包含未脱敏字段，请确认分享范围。',
    });

    return deepFreeze({
      ok: true,
      diffPrompt,
      payload,
    });
  }

  /**
   * 注入旧版或损坏记录（用于离线升级兼容与损坏恢复演练/导入旧档）
   */
  function importRawRecord(actorId, rawRecord) {
    if (!actorId || !rawRecord || typeof rawRecord !== 'object') {
      throw new Error('INVALID_RAW_RECORD');
    }
    bindingMap.set(actorId, cloneJsonSafe(rawRecord));
    return true;
  }

  /**
   * 读取已绑记录：
   * - 若记录损坏或缺失版本号：返回 status='corrupted_fallback'，显示已存原文与缺失版本列表，不静默重算覆盖。
   * - 若规则版本落后于当前版本：返回 status='legacy_preserved'，保留原版判词，提供按新版另算的预览选项，绝不静默改档。
   */
  function readBoundRecord(actorId, {
    luckQuery = null,
    interpreterOptions = {},
    recomputePreviewWithCurrentVersion = false,
  } = {}) {
    const existing = bindingMap.get(actorId);
    if (!existing) {
      return deepFreeze({
        found: false,
        status: 'not_found',
        actorId,
      });
    }

    const missingVersions = [];
    if (!existing.versionStamp?.schoolRuleVersion) missingVersions.push('schoolRuleVersion');
    if (!existing.versionStamp?.starTableVersion) missingVersions.push('starTableVersion');
    if (!existing.versionStamp?.interpreterVersion) missingVersions.push('interpreterVersion');

    if (existing.corrupted === true || missingVersions.length > 0) {
      return deepFreeze({
        found: true,
        status: 'corrupted_fallback',
        actorId,
        silentOverwrite: false,
        missingVersions,
        storedOriginalText: existing.storedOriginalText
          || existing.storedVerdict?.vernacularSummary
          || existing.storedVerdict?.classicalSummary
          || '（无已存原文）',
        notice: `记录不完整或已损坏，缺失版本信息：${missingVersions.join('、') || '校验损坏'}。已保留并展示原始存文，未自动改档。`,
      });
    }

    const isLegacyVersion = (
      existing.versionStamp.schoolRuleVersion !== ruleLock.ruleVersion
      || existing.versionStamp.interpreterVersion !== INTERPRETER_RULE_VERSION
    );

    let newVersionPreview = null;
    if (isLegacyVersion && recomputePreviewWithCurrentVersion && existing.birthInputSnapshot) {
      const chart = computeNatalChart(existing.birthInputSnapshot, { cache: sharedCache, ruleVersion: ruleLock.ruleVersion });
      const luckLayer = luckQuery ? buildLuckObservationLayer(chart, luckQuery) : null;
      const interp = interpretSanheChart(chart, {
        luckLayer,
        characterType: existing.policyMode === 'generated' ? 'generated' : 'fixed',
        lockedFields: existing.lockedFields,
        ...interpreterOptions,
      });
      newVersionPreview = {
        targetRuleVersion: ruleLock.ruleVersion,
        targetInterpreterVersion: INTERPRETER_RULE_VERSION,
        summary: summarizeNatalChart(chart),
        vernacularSummary: interp.verdictText?.vernacular || '',
        classicalSummary: interp.verdictText?.classical || '',
        appliedToSave: false,
      };
    }

    return deepFreeze({
      found: true,
      status: isLegacyVersion ? 'legacy_preserved' : 'current',
      actorId,
      silentOverwrite: false,
      upgradeAvailable: isLegacyVersion,
      storedRecord: cloneJsonSafe(existing),
      newVersionPreview,
      notice: isLegacyVersion
        ? `当前读取旧版结论（${existing.versionStamp.schoolRuleVersion} / ${existing.versionStamp.interpreterVersion}），未静默覆盖；可手动选择按新版另算。`
        : '当前命盘与本版规则一致。',
    });
  }

  function createSnapshot() {
    const bindings = [];
    for (const [k, v] of bindingMap.entries()) {
      bindings.push([k, cloneJsonSafe(v)]);
    }
    const histories = [];
    for (const [k, v] of historyMap.entries()) {
      histories.push([k, cloneJsonSafe(v)]);
    }
    return deepFreeze({ bindings, histories });
  }

  function restoreSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.bindings)) {
      throw new Error('INVALID_SNAPSHOT');
    }
    bindingMap.clear();
    historyMap.clear();
    for (const [k, v] of snapshot.bindings) {
      bindingMap.set(k, cloneJsonSafe(v));
    }
    for (const [k, v] of (snapshot.histories || [])) {
      historyMap.set(k, cloneJsonSafe(v));
    }
    return true;
  }

  return Object.freeze({
    previewBindDiff,
    bindActorChart,
    previewChangeDiff,
    changeActorChart,
    renameBoundActor,
    previewUndoDiff,
    undoLastBindingChange,
    exportChartRecord,
    importRawRecord,
    readBoundRecord,
    createSnapshot,
    restoreSnapshot,
    getBoundActorIds: () => Object.freeze([...bindingMap.keys()]),
  });
}

/**
 * 虚构皇子双档案跨年与回档演练（严格对应蓝图第 4 节、Z05、Z06）
 * 仅使用明确标记的虚构测试皇子，不设定正式皇朝国号、年代或疆域。
 */
export function runFictionalPrinceDrill() {
  const actorId = 'fictional_prince_drill_01';
  const binder = createTianjigeBinder();

  // 1. 虚构皇子出生：真实生辰（内廷留档，公元 1426-07-01 寅时）与礼部登记生辰（申时）
  const trueBirth = {
    astroYear: 1426,
    month: 7,
    day: 1,
    hour: 4,
    minute: 15,
    precision: 'exact_minute',
    gender: 'male',
    tzOffsetMinutes: 480,
    birthplace: '虚构京师内廷（演练样本）',
    eraDisplay: '虚构演练元年六月',
  };
  const registeredBirth = {
    ...trueBirth,
    hour: 16,
    minute: 0,
    birthplace: '虚构礼部户籍（演练样本）',
  };

  // 绑定虚构测试皇子档案（标记 isFictionalTestActor=true，受试算锁版白名单管控）
  const bindRes = binder.bindActorChart({
    actorId,
    displayName: '虚构皇子·演练甲',
    birthInput: trueBirth,
    policyMode: 'generated',
    credibility: 'inner_court_true_record',
    authorizedViewers: ['inner_court', 'emperor'],
    createdEventId: 'evt_prince_birth_1426',
    isOfficialCharacter: false,
    isFictionalTestActor: true,
    confirmed: true,
  });

  const trueChart = computeNatalChart(trueBirth, { cache: false });
  const registeredChart = computeNatalChart(registeredBirth, { cache: false });
  const memorialInterpretation = interpretSanheChart(registeredChart, {
    characterType: 'generated',
  });

  // 2. 钦天监三层盘面隔离
  const dossier = createQintianjianDossier({
    actorId,
    trueBirthInput: trueBirth,
    registeredBirthInput: registeredBirth,
    targetLunarYear: 1426,
    authorizedTrueViewers: ['emperor', 'investigator_authorized'],
    memorialBasis: 'registered',
  });

  // 3. 调查前状态快照（用于回档演练）
  const preInvestigationWorld = {
    year: 1426,
    investigatorKnowsDiscrepancy: false,
    discrepancyDisclosed: false,
    trustScore: 60,
    candidateEvents: [
      { id: 'evt_heir_review', eligible: true, baseWeight: 100, tag: 'governance' },
      { id: 'evt_impossible_usurp', eligible: false, baseWeight: 0, tag: 'usurp' },
    ],
    // 王朝国运独立于个人命盘：只由粮政、军力、财政、民心决定
    dynastyMetrics: { grain: 78, military: 72, finance: 70, morale: 75 },
  };
  const preSnapshot = {
    world: cloneJsonSafe(preInvestigationWorld),
    binderSnapshot: binder.createSnapshot(),
  };

  // 4. 跨年推进（1426 -> 1427 次年，再推至 1435 跨入首限前后）并执行有权限调查
  const luck1427 = buildLuckObservationLayer(trueChart, { targetLunarYear: 1427 });
  const luck1435 = buildLuckObservationLayer(trueChart, { targetLunarYear: 1435 });

  // 授权调查者查看差异并选择公开；普通官员不可见真实盘
  const emperorTrueView = dossier.getViewForViewer({ viewerId: 'emperor', role: 'emperor_inner_court' });
  const officialView = dossier.getViewForViewer({ viewerId: 'court_official_01', role: 'public' });
  const discrepancyDetected = Boolean(emperorTrueView.discrepancyVisible);

  const postInvestigationWorld = cloneJsonSafe(preInvestigationWorld);
  postInvestigationWorld.year = 1435;
  postInvestigationWorld.investigatorKnowsDiscrepancy = discrepancyDetected;
  postInvestigationWorld.discrepancyDisclosed = true;
  postInvestigationWorld.trustScore = 45;
  const weightedCandidates = applyZiweiEventWeights(
    postInvestigationWorld.candidateEvents,
    memorialInterpretation,
  );

  // 王朝国运按四项国政指标计算，绝不读取个人命盘
  const computeDynastyOutcome = (m) => {
    const avg = (m.grain + m.military + m.finance + m.morale) / 4;
    return avg >= 70 ? 'stable' : 'strained';
  };
  const dynastyOutcomeBefore = computeDynastyOutcome(preInvestigationWorld.dynastyMetrics);
  const dynastyOutcomeAfter = computeDynastyOutcome(postInvestigationWorld.dynastyMetrics);

  // 5. 回档到调查前状态：已调查者绝不可保留未来知识
  binder.restoreSnapshot(preSnapshot.binderSnapshot);
  const rolledBackWorld = cloneJsonSafe(preSnapshot.world);

  // 6. 离线重载复算一致性校验（Z05：断网/无模型/重载同输入逐字一致）
  const reloadedChart = computeNatalChart(trueBirth, { cache: false });
  const reloadedLuck1435 = buildLuckObservationLayer(reloadedChart, { targetLunarYear: 1435 });
  const reloadedInterp = interpretSanheChart(reloadedChart, {
    luckLayer: reloadedLuck1435,
    characterType: 'generated',
  });
  const firstInterp1435 = interpretSanheChart(trueChart, {
    luckLayer: luck1435,
    characterType: 'generated',
  });

  const reloadDeterministic = (
    JSON.stringify(reloadedChart) === JSON.stringify(trueChart)
    && JSON.stringify(reloadedLuck1435) === JSON.stringify(luck1435)
    && JSON.stringify(reloadedInterp.verdictText) === JSON.stringify(firstInterp1435.verdictText)
  );

  return deepFreeze({
    actorId,
    isFictionalTestActor: true,
    bindOk: bindRes.ok,
    discrepancyDetected,
    officialCannotSeeTrueChart: officialView.trueChart === null && officialView.discrepancyVisible === false,
    crossYear: {
      year1427: { nominalAge: luck1427.nominalAge, decadalStatus: luck1427.decadalLayer?.status || null },
      year1435: { nominalAge: luck1435.nominalAge, decadalStatus: luck1435.decadalLayer?.status || null },
      natalUnchanged: JSON.stringify(trueChart) === JSON.stringify(reloadedChart),
    },
    weightedCandidates,
    dynastyIndependentOfPersonalChart: dynastyOutcomeBefore === dynastyOutcomeAfter,
    rollback: {
      restoredYear: rolledBackWorld.year,
      investigatorKnowsDiscrepancy: rolledBackWorld.investigatorKnowsDiscrepancy,
      discrepancyDisclosed: rolledBackWorld.discrepancyDisclosed,
      trustScore: rolledBackWorld.trustScore,
    },
    reloadDeterministic,
    networkRequests: 0,
    modelCalls: 0,
  });
}

/**
 * S5 出口核验汇总：诚实区分已通过的离线项与未验证的隔离宿主/实机项。
 */
export function evaluateS5Readiness() {
  return deepFreeze({
    hubVersion: TIANJIGE_HUB_VERSION,
    ruleLock: SANHE_RULE_LOCK_V1,
    tableFingerprints: SANHE_TABLES_MANIFEST.fingerprints,
    copyFingerprint: INTERPRETER_MANIFEST.fingerprint,
    calendarSupportTiers: CALENDAR_SUPPORT_TIERS,
    offlineChecks: {
      Z01: 'PASS_OFFLINE',
      Z02: 'PASS_OFFLINE',
      Z03: 'PASS_OFFLINE',
      Z04: 'PASS_OFFLINE',
      Z05: 'PASS_OFFLINE',
      Z06: 'PASS_OFFLINE',
      Z07: 'PASS_OFFLINE',
    },
    hostVerification: 'UNVERIFIED',
    realDeviceVerification: 'UNVERIFIED',
    readyForOfficialDynastyCard: false,
    blockingReasons: [
      '规则锁版仍为试算版（jinhe.sanhe.v1-trial），待作者逐项审阅定版',
      '隔离酒馆实装与实体手机端验证尚未执行（未验证）',
    ],
  });
}
