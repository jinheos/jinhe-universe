import {scanFields} from './universal_var_bridge.js';
/**
 * 金河宇宙 OS · SillyTavern 1.19.1 生成拦截器与只读状态嗅探核
 *
 * 职责：
 * 1. 只读嗅探最新有效楼层的 variables[swipe_id].stat_data，自动提取 placeId / placeName / presentActorIds / campusStage，
 *    使《金河太史令》耳目司与场景雷达在 L1 零侵入模式下即刻生效，绝不改写任何卡内 stat_data；
 * 2. 在 ST 1.19.1 generate_interceptor 副本中对旧楼执行「软收卷」（严格豁免第 0 楼与含 MVU/状态块锚点楼层）
 *    并剥离历史 <JH> / <JinheProposal> 协议标签，绝不修改酒馆界面原文（浅克隆对象替换）；
 * 3. 提供 ST chatMetadata 轻量绑定指针双向同步工具（仅几十字节，不含碑文正文或密钥）。
 */

import { planSoftFold } from './chronicle.js';
import { stripJinheMetaBlocks } from './bubble_renderer.js';
import { evaluateTurnCommitEligibility, waitForBoundedVariableReady } from './source_validity.js';

export const CHAT_METADATA_KEY = 'jinhe_universe';
export const CHAT_UID_METADATA_KEY = 'jinhe_universe_chat_uid';
export const CHAT_LINEAGE_METADATA_KEY = 'jinhe_universe_lineage';

export const CAMPUS_LUANHONG_STAGES = [
  '彻底隐身',
  '暗香端倪',
  '拆台反扑',
  '吃醋神明',
  '神明沦陷',
];

const CAMPUS_LUANHONG_STAGE_RULES = [
  // 否定与隐身表述必须优先于“现身/察觉”，严防“未现身/未被察觉”误判为高阶段破闸
  [/彻底隐身|隐身|潜伏|未现身|尚未现身|未现|未露面|隐藏|未被察觉|尚未察觉|无察觉/, 0],
  [/神明沦陷|沦陷|臣服|彻底爱上|倾心/, 4],
  [/吃醋神明|吃醋|醋意|争宠/, 3],
  [/拆台反扑|拆台|反扑|现身|对抗|交锋/, 2],
  [/暗香端倪|暗香|端倪|怀疑|察觉|蛛丝马迹/, 1],
];

/**
 * 将 ST 1.19.1 chatMetadata.integrity 规范化为稳定、可读的分支隔离键
 */
export function makeIntegrityBranchKey(integrity) {
  const clean = String(integrity || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!clean) return 'b.main';
  return `b.int_${clean.slice(0, 16)}`;
}

/**
 * 结合 ST 1.19.1 的 chatMetadata.integrity 与 jinhe_universe_chat_uid 解析真正的分支隔离身份。
 * - 全新聊天：分配新 chatUid，记录 lineage（branchKey = defaultBranchKey, originIntegrity = integrity）。
 * - 旧单聊（已有 chatUid 但无 lineage）：保持 defaultBranchKey 兼容历史记录，并补齐 lineage。
 * - ST 分支/检查点（复制了父聊天 chatUid 与 lineage，但 ST 生成了新的 integrity）：
 *   自动派生独立 branchKey = b.int_<integrity>，原地更新子分支 lineage（保留 rootChatUid / parentBranchKey / parentIntegrity 为 v1.4 平行时空留地基），绝不影响父聊天。
 * - 重命名聊天（integrity 不变）：沿用原 chatUid 与 branchKey，绝不误判为分叉。
 */
export function resolveSessionBranchIdentity(
  chatMetadata,
  {
    rawChatId = null,
    cardId = null,
    defaultBranchKey = 'b.main',
    unpersistedUids = null,
    now = () => Date.now(),
    uidFactory = () => `jhchat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  } = {},
) {
  if (!cardId || !rawChatId || !chatMetadata || typeof chatMetadata !== 'object') {
    return {
      chatKey: rawChatId ? String(rawChatId) : null,
      branchKey: defaultBranchKey,
      lineage: null,
      isForkedBranch: false,
      chatUidDirty: false,
      metadataDirty: false,
    };
  }

  const integrity = typeof chatMetadata.integrity === 'string' ? chatMetadata.integrity.trim() : '';
  const existingUid =
    typeof chatMetadata[CHAT_UID_METADATA_KEY] === 'string'
      ? chatMetadata[CHAT_UID_METADATA_KEY].trim()
      : '';
  let chatKey = existingUid;
  let chatUidDirty = false;
  let metadataDirty = false;

  if (!chatKey) {
    chatKey = uidFactory();
    chatMetadata[CHAT_UID_METADATA_KEY] = chatKey;
    if (unpersistedUids && typeof unpersistedUids.add === 'function') {
      unpersistedUids.add(chatKey);
    }
    chatUidDirty = true;
    metadataDirty = true;
  } else if (unpersistedUids && typeof unpersistedUids.has === 'function') {
    chatUidDirty = unpersistedUids.has(chatKey);
  }

  const rawLineage = chatMetadata[CHAT_LINEAGE_METADATA_KEY];
  if (!rawLineage || typeof rawLineage !== 'object') {
    const freshLineage = {
      v: 1,
      rootChatUid: chatKey,
      originIntegrity: integrity || null,
      parentBranchKey: null,
      parentIntegrity: null,
      branchKey: defaultBranchKey,
      forkedAt: null,
    };
    chatMetadata[CHAT_LINEAGE_METADATA_KEY] = freshLineage;
    metadataDirty = true;
    return {
      chatKey,
      branchKey: defaultBranchKey,
      lineage: freshLineage,
      isForkedBranch: false,
      chatUidDirty,
      metadataDirty,
    };
  }

  const recordedIntegrity =
    typeof rawLineage.originIntegrity === 'string' ? rawLineage.originIntegrity.trim() : '';
  const recordedBranchKey =
    typeof rawLineage.branchKey === 'string' && rawLineage.branchKey.trim()
      ? rawLineage.branchKey.trim()
      : defaultBranchKey;

  // 若早期尚未记录 originIntegrity，现在 ST 补上了 integrity，则温和补齐而不误判为分叉
  if (!recordedIntegrity && integrity) {
    rawLineage.originIntegrity = integrity;
    metadataDirty = true;
    return {
      chatKey,
      branchKey: recordedBranchKey,
      lineage: rawLineage,
      isForkedBranch: Boolean(rawLineage.parentBranchKey),
      chatUidDirty,
      metadataDirty,
    };
  }

  // 核心分叉判定：ST 创建分支或检查点时，会复制旧 lineage，但赋予全新的 chatMetadata.integrity
  if (integrity && recordedIntegrity && integrity !== recordedIntegrity) {
    const nextBranchKey = makeIntegrityBranchKey(integrity);
    const forkedLineage = {
      v: 1,
      rootChatUid: String(rawLineage.rootChatUid || chatKey),
      originIntegrity: integrity,
      parentBranchKey: recordedBranchKey,
      parentIntegrity: recordedIntegrity,
      branchKey: nextBranchKey,
      forkedAt: now(),
    };
    chatMetadata[CHAT_LINEAGE_METADATA_KEY] = forkedLineage;
    metadataDirty = true;
    return {
      chatKey,
      branchKey: nextBranchKey,
      lineage: forkedLineage,
      isForkedBranch: true,
      chatUidDirty,
      metadataDirty,
    };
  }

  return {
    chatKey,
    branchKey: recordedBranchKey,
    lineage: rawLineage,
    isForkedBranch: Boolean(rawLineage.parentBranchKey),
    chatUidDirty,
    metadataDirty,
  };
}

/**
 * 严格按《金河大学》原卡 01_1-变量结构.js 解析乱红剧情阶段与真名解封态：
 * - 5 个中文阶段枚举：彻底隐身(0) / 暗香端倪(1) / 拆台反扑(2) / 吃醋神明(3) / 神明沦陷(4)
 * - 严格区分「剧情阶段 (campusStage)」与「是否允许公开乱红真名 (canRevealName)」
 * - 红线：阶段 0（彻底隐身）绝对零剧透，即使存在高好感或其他异常标志也绝不提前解封
 */
export function parseCampusLuanhongState(stat) {
  const lh = stat?.['乱红'] || stat?.['角色']?.['乱红'] || null;
  const rawStage = lh?.['阶段'] ?? stat?.['暗线']?.['乱红阶段'];
  const tianyiLockReleased = lh?.['天意锁解除'] === true;
  const ancientMemoryUnlocked = lh?.['太古记忆解锁'] === true;

  const hasExplicitStage =
    rawStage !== undefined && rawStage !== null && String(rawStage).trim() !== '';

  let campusStage = 0;
  if (typeof rawStage === 'string') {
    const s = rawStage.trim();
    const exactIdx = CAMPUS_LUANHONG_STAGES.indexOf(s);
    if (exactIdx >= 0) {
      campusStage = exactIdx;
    } else if (/^\d+(?:\.\d+)?$/.test(s)) {
      const n = Number(s);
      if (Number.isFinite(n) && n > 0) {
        if (n <= 4) campusStage = Math.trunc(n);
        else campusStage = n >= 240 ? 4 : n >= 180 ? 3 : n >= 120 ? 2 : n >= 60 ? 1 : 0;
      }
    } else if (s) {
      for (const [pattern, idx] of CAMPUS_LUANHONG_STAGE_RULES) {
        if (pattern.test(s)) {
          campusStage = idx;
          break;
        }
      }
    }
  } else if (typeof rawStage === 'number' && Number.isFinite(rawStage) && rawStage > 0) {
    if (rawStage <= 4) campusStage = Math.trunc(rawStage);
    else campusStage = rawStage >= 240 ? 4 : rawStage >= 180 ? 3 : rawStage >= 120 ? 2 : rawStage >= 60 ? 1 : 0;
  }

  // 兼容未写「阶段」字段、仅写「天意锁解除 / 太古记忆解锁」的旧存档结构；
  // 若显式写明阶段为 0（彻底隐身），依然死守 0 阶段绝对零剧透红线。
  if (!hasExplicitStage && (tianyiLockReleased || ancientMemoryUnlocked)) {
    campusStage = 2;
  }

  // 严格区分剧情阶段与公开真名权限：0 阶段绝对零剧透，绝不凭好感度硬解封
  const canRevealName =
    campusStage >= 2 || (campusStage >= 1 && (tianyiLockReleased || ancientMemoryUnlocked));

  return {
    campusStage,
    campusStageLabel: CAMPUS_LUANHONG_STAGES[campusStage] || '彻底隐身',
    tianyiLockReleased,
    ancientMemoryUnlocked,
    canRevealName,
  };
}

/**
 * 严格区分「最新非系统楼层自身变量」与「向前兜底找到的最近有效变量」：
 * - 普通展示可安全使用 effectiveStat；
 * - MVU 变量诊断必须核对 latestHasStat 与 isFallbackToPreviousFloor，绝不把沿用上一楼误判为本楼更新成功。
 */
export function inspectLatestFloorStat(messages = []) {
  const empty = {
    latestFloorIndex: -1,
    latestSwipeId: 0,
    latestMessage: null,
    latestHasStat: false,
    latestStat: null,
    effectiveFloorIndex: -1,
    effectiveSwipeId: 0,
    effectiveStat: null,
    previousFloorIndex: -1,
    previousStat: null,
    isFallbackToPreviousFloor: false,
  };
  if (!Array.isArray(messages) || messages.length === 0) return empty;

  let latestFloorIndex = -1;
  let latestSwipeId = 0;
  let latestMessage = null;
  let latestHasStat = false;
  let latestStat = null;
  let effectiveFloorIndex = -1;
  let effectiveSwipeId = 0;
  let effectiveStat = null;
  let previousFloorIndex = -1;
  let previousStat = null;

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (!m || m.role === 'system' || m.extra?.isSmallSys === true) continue;
    const swipe = m.swipe_id ?? 0;
    const stat = m.variables?.[swipe]?.stat_data;
    const hasValidStat = Boolean(stat && typeof stat === 'object');

    if (latestFloorIndex === -1) {
      latestFloorIndex = i;
      latestSwipeId = swipe;
      latestMessage = m;
      latestHasStat = hasValidStat;
      if (hasValidStat) latestStat = stat;
    }

    if (hasValidStat) {
      if (effectiveFloorIndex === -1) {
        effectiveFloorIndex = i;
        effectiveSwipeId = swipe;
        effectiveStat = stat;
      } else if (previousFloorIndex === -1) {
        previousFloorIndex = i;
        previousStat = stat;
        break;
      }
    }
  }

  return {
    latestFloorIndex,
    latestSwipeId,
    latestMessage,
    latestHasStat,
    latestStat,
    effectiveFloorIndex,
    effectiveSwipeId,
    effectiveStat,
    previousFloorIndex,
    previousStat,
    isFallbackToPreviousFloor:
      latestFloorIndex >= 0 && effectiveFloorIndex >= 0 && effectiveFloorIndex !== latestFloorIndex,
  };
}

function findLatestStatData(messages) {
  return inspectLatestFloorStat(messages).effectiveStat;
}

const REMOTE_CONTACT_MODES = new Set([
  'phone',
  'call',
  'phone_only',
  'phone-only',
  'remote',
  'wechat',
  'message',
  'sms',
  'online',
  'voice',
  'video',
  '电话',
  '仅电话',
  '仅电话联系',
  '通话',
  '通话中',
  '远程',
  '远程联系',
  '微信',
  '私信',
  '线上',
  '线上联系',
]);

const REMOTE_CONTACT_STATUS_RE =
  /(?:仅电话|电话联系|通话中|打着电话|手机联系|远程联系|远程聊天|线上联系|微信联系|微信聊天|未到场|不在场|仅通话|隔空)/;

export function isPhoneOnlyOrRemoteActor(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  if (
    record.phone_only === true ||
    record.phoneOnly === true ||
    record.via_phone === true ||
    record.viaPhone === true ||
    record.remote === true ||
    record.isRemote === true ||
    record['仅电话联系'] === true ||
    record['远程'] === true ||
    record['在场'] === false ||
    record['当前在场'] === false ||
    record.present === false
  ) {
    return true;
  }

  const modeFields = [
    record.contact_mode,
    record.contactMode,
    record.presence_mode,
    record.presenceMode,
    record.presence,
    record.channel,
    record['联系方式'],
    record['在场方式'],
  ];
  for (const rawMode of modeFields) {
    if (typeof rawMode !== 'string') continue;
    const normalized = rawMode.trim().toLowerCase();
    if (!normalized) continue;
    if (REMOTE_CONTACT_MODES.has(normalized) || REMOTE_CONTACT_STATUS_RE.test(rawMode)) {
      return true;
    }
  }

  const textFields = [
    record.status,
    record['状态'],
    record['当前状态'],
    record['当前动态'],
    record.location,
    record['位置'],
    record['所在地'],
  ];
  for (const rawText of textFields) {
    if (typeof rawText === 'string' && REMOTE_CONTACT_STATUS_RE.test(rawText.trim())) {
      return true;
    }
  }
  return false;
}

export function isPhysicallyPresentActor(record, { cardId = null } = {}) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  if (isPhoneOnlyOrRemoteActor(record)) return false;
  if (cardId === 'jinhe.modern.county' || cardId === 'jinhe.modern.carnation') {
    return record.present === true;
  }
  if (cardId === 'jinhe.wasteland.torch') {
    return (
      record['在场'] === true ||
      record['当前在场'] === true ||
      record['状态'] === '在场' ||
      record.present === true
    );
  }
  return (
    record.present === true ||
    record['在场'] === true ||
    record['当前在场'] === true ||
    record['状态'] === '在场'
  );
}

function pushPresentActor(result, { cardId, sourceKey, actorId, name }) {
  const cleanKey = String(sourceKey || '').trim();
  const cleanName = String(name || cleanKey || '').trim();
  if (!cleanName && !cleanKey) return;
  const stableId = String(actorId || '').trim() || `${cardId || 'card'}::${cleanKey || cleanName}`;
  if (!result.presentActors.some((a) => a.actorId === stableId)) {
    result.presentActors.push({
      actorId: stableId,
      name: cleanName || stableId,
      cardId: cardId || null,
      sourceKey: cleanKey || cleanName,
      present: true,
    });
  }
  const compatLabel = cleanName || cleanKey;
  if (compatLabel && !result.presentActorIds.includes(compatLabel)) {
    result.presentActorIds.push(compatLabel);
  }
}

function extractGenericPresentActors(result, cardId, stat) {
  if (!stat || typeof stat !== 'object') return;
  if (stat['角色'] && typeof stat['角色'] === 'object') {
    for (const [key, role] of Object.entries(stat['角色'])) {
      if (isPhysicallyPresentActor(role, { cardId })) {
        pushPresentActor(result, {
          cardId,
          sourceKey: key,
          actorId: role.actorId || role.id || `${cardId || 'jinhe'}::${key}`,
          name: role['姓名'] || role.name || key,
        });
      }
    }
  }
  if (Array.isArray(stat.scene?.['在场人物'])) {
    for (const entry of stat.scene['在场人物']) {
      if (typeof entry === 'string' && entry.trim()) {
        const clean = entry.trim();
        const roleObj = stat['角色']?.[clean];
        if (roleObj && isPhoneOnlyOrRemoteActor(roleObj)) continue;
        pushPresentActor(result, {
          cardId,
          sourceKey: clean,
          actorId: roleObj?.actorId || roleObj?.id || `${cardId || 'jinhe'}::${clean}`,
          name: roleObj?.['姓名'] || roleObj?.name || clean,
        });
      } else if (entry && typeof entry === 'object' && (entry.actorId || entry.id || entry.name)) {
        if (isPhoneOnlyOrRemoteActor(entry)) continue;
        const key = String(entry.actorId || entry.id || entry.name).trim();
        pushPresentActor(result, {
          cardId,
          sourceKey: key,
          actorId: entry.actorId || entry.id || `${cardId || 'jinhe'}::${key}`,
          name: entry.name || key,
        });
      }
    }
  }
}

/**
 * 严格只读嗅探：从当前聊天最新楼层的 stat_data 提取地点、在场人物（含稳定 actorId）与大学乱红阶段
 */
export function sniffSessionStateFromChat(cardId, messages = []) {
  const floorInfo = inspectLatestFloorStat(messages);
  const result = {
    placeId: '',
    placeName: '',
    presentActorIds: [],
    presentActors: [],
    campusStage: 0,
    luanhongUnlocked: false,
    floorVarMeta: {
      latestFloorIndex: floorInfo.latestFloorIndex,
      effectiveFloorIndex: floorInfo.effectiveFloorIndex,
      latestHasStat: floorInfo.latestHasStat,
      isFallbackToPreviousFloor: floorInfo.isFallbackToPreviousFloor,
    },
  };
  const stat = floorInfo.effectiveStat;
  result.statData = stat || null;
  if (!stat) return result;

  if (cardId === 'jinhe.modern.county' || cardId === 'jinhe.modern.carnation') {
    if (stat.scene && typeof stat.scene === 'object') {
      result.placeId = String(stat.scene.location_id || '').trim();
      result.placeName = String(stat.scene.location_name || '').trim();
    }
    if (stat.active_girls && typeof stat.active_girls === 'object') {
      for (const [id, person] of Object.entries(stat.active_girls)) {
        if (isPhysicallyPresentActor(person, { cardId })) {
          pushPresentActor(result, {
            cardId,
            sourceKey: id,
            actorId: person.actorId || person.id || `${cardId}::${id}`,
            name: person.name || id,
          });
        }
      }
    }
    return result;
  }

  if (cardId === 'jinhe.wasteland.torch') {
    if (stat['世界'] && typeof stat['世界'] === 'object') {
      result.placeName = String(stat['世界']['地点'] || '').trim();
    }
    if (stat['角色'] && typeof stat['角色'] === 'object') {
      for (const [key, role] of Object.entries(stat['角色'])) {
        if (isPhysicallyPresentActor(role, { cardId })) {
          pushPresentActor(result, {
            cardId,
            sourceKey: key,
            actorId: role.actorId || role.id || `${cardId}::${key}`,
            name: role['姓名'] || role.name || key,
          });
        }
      }
    }
    return result;
  }

  if (cardId === 'jinhe.modern.campus') {
    // 兼容大学原卡 stat_data['环境']['当前位置']、stat_data['世界']['当前地点' | '地点'] 与通用 scene.placeName
    const envPlace =
      stat['环境'] && typeof stat['环境'] === 'object'
        ? String(stat['环境']['当前位置'] || stat['环境']['当前地点'] || '').trim()
        : '';
    const worldPlace =
      stat['世界'] && typeof stat['世界'] === 'object'
        ? String(stat['世界']['当前地点'] || stat['世界']['地点'] || '').trim()
        : '';
    const scenePlace =
      stat.scene && typeof stat.scene === 'object'
        ? String(stat.scene.placeName || stat.scene.location_name || '').trim()
        : '';
    result.placeName = envPlace || worldPlace || scenePlace;

    const lhState = parseCampusLuanhongState(stat);
    result.campusStage = lhState.campusStage;
    result.campusStageLabel = lhState.campusStageLabel;
    result.tianyiLockReleased = lhState.tianyiLockReleased;
    result.ancientMemoryUnlocked = lhState.ancientMemoryUnlocked;
    result.luanhongUnlocked = lhState.canRevealName;

    // 优先读取《金河大学·浮世绘》真实在场字段 stat['在场焦点状态']（数组元素可为字符串或 { 角色, 状态 }）
    const seenIds = new Set();
    if (Array.isArray(stat['在场焦点状态'])) {
      for (const item of stat['在场焦点状态']) {
        const rawName = typeof item === 'string'
          ? item.trim()
          : item && typeof item === 'object'
            ? String(item['角色'] || item['姓名'] || item.name || '').trim()
            : '';
        if (!rawName) continue;
        if (/乱红|luanhong/i.test(rawName) && !lhState.canRevealName) continue;
        const stableId = `${cardId}::${rawName}`;
        if (seenIds.has(stableId)) continue;
        seenIds.add(stableId);
        result.presentActors.push({
          actorId: stableId,
          sourceKey: rawName,
          name: rawName,
        });
        result.presentActorIds.push(rawName);
      }
    }
    if (result.presentActors.length === 0) {
      extractGenericPresentActors(result, cardId, stat);
      if (!lhState.canRevealName) {
        result.presentActors = result.presentActors.filter(
          (a) => !/乱红|luanhong/i.test(String(a?.actorId || '')) && !/乱红/.test(String(a?.name || '')),
        );
        result.presentActorIds = result.presentActorIds.filter((id) => !/乱红|luanhong/i.test(String(id || '')));
      }
    }
    return result;
  }

  // 通用新卡（如《祖宗在上》及未来卡带）标准字段嗅探
  if (stat.scene && typeof stat.scene === 'object') {
    result.placeId = String(stat.scene.placeId || stat.scene.location_id || '').trim();
    result.placeName = String(stat.scene.placeName || stat.scene.location_name || '').trim();
  }
  if (!cardId || !String(cardId).startsWith('jinhe.')) {
    const place=scanFields(stat).selected.place?.[0];
    result.placeName=String(place?.value??'');
  }
  extractGenericPresentActors(result, cardId, stat);
  if (stat.jinhe && stat.jinhe.luanhongUnlocked === true) {
    result.luanhongUnlocked = true;
  }
  return result;
}

/**
 * 在 ST 1.19.1 generate_interceptor 传入的 chat 数组副本上执行非破坏性省 Token 处理：
 * 1. 对已归入「起居注」且非状态锚点的旧楼（且留出末尾 keepTailFloors 楼）做软收卷；
 * 2. 对非最新一条历史消息剥离 <JH> 与 <JinheProposal> 控制块；
 * 3. 通过新建对象替换 chat[i] = { ...chat[i], mes }，绝不污染酒馆 UI 原始消息对象。
 */
export function applySoftFoldAndMetaStrip(
  chat,
  {
    diaryEntries = [],
    enableSoftFold = true,
    enableMetaStrip = true,
    keepTailFloors = 2,
    mvuNarrativeFold = false,
  } = {},
) {
  if (!Array.isArray(chat) || chat.length === 0) {
    return { foldedCount: 0, mvuFoldedCount: 0, exemptCount: 0, strippedCount: 0, savedChars: 0 };
  }

  const maxFoldableIdx = chat.length - 1 - Math.max(1, keepTailFloors);
  const foldableSet = new Set();
  const mvuFoldableSet = new Set();
  const exemptSet = new Set();

  // MVU 双层保护：找出最新 1 个带变量/状态锚点的楼层并永久豁免，仅对更早旧楼的纯正文做叙事收卷（variables 原样保留）
  let lastStateFloorIdx = -1;
  if (mvuNarrativeFold) {
    for (let i = chat.length - 1; i >= 1; i -= 1) {
      const m = chat[i];
      if (!m || typeof m !== 'object') continue;
      const activeSwipe = m.swipe_id ?? 0;
      const swipeVars = m.variables?.[activeSwipe];
      const hasVars = Boolean(swipeVars && typeof swipeVars === 'object' && Object.keys(swipeVars).length > 0);
      const hasTag = /<(?:JSONPatch|UpdateVariable|StatusPlaceHolderImpl)\b|\[mvu_update\]/i.test(String(m.mes || ''));
      if (hasVars || hasTag) {
        lastStateFloorIdx = i;
        break;
      }
    }
  }

  const isHardExemptSpecialBlock = (msg, idx) => {
    if (!msg || typeof msg !== 'object') return true;
    if (idx === 0) return true;
    if (msg.extra?.isSmallSys === true || msg.role === 'system') return true;
    return /<(?:JinheDecree|JinhePress|JinheEdict|JinheEnvelope|JinheLetter)\b/i.test(String(msg.mes || ''));
  };

  if (enableSoftFold && maxFoldableIdx >= 1) {
    for (const entry of diaryEntries || []) {
      if (!entry || entry.voided || entry.tier !== 'diary' || !Array.isArray(entry.floorRange)) continue;
      const start = Math.max(1, Number(entry.floorRange[0]) || 1);
      const end = Math.min(maxFoldableIdx, Number(entry.floorRange[1]) || 0);
      if (end < start) continue;
      const plan = planSoftFold(chat, [start, end]);
      for (const idx of plan.foldableFloors) foldableSet.add(idx);
      for (const idx of plan.exemptFloors) {
        if (mvuNarrativeFold && idx < lastStateFloorIdx && !isHardExemptSpecialBlock(chat[idx], idx)) {
          mvuFoldableSet.add(idx);
        } else {
          exemptSet.add(idx);
        }
      }
    }
  }

  let foldedCount = 0;
  let mvuFoldedCount = 0;
  let strippedCount = 0;
  let savedChars = 0;

  for (let i = 0; i < chat.length; i += 1) {
    const msg = chat[i];
    if (!msg || typeof msg.mes !== 'string' || !msg.mes) continue;

    if (foldableSet.has(i) || mvuFoldableSet.has(i)) {
      const isMvu = mvuFoldableSet.has(i);
      const replacement = isMvu
        ? '〔此楼叙事已归入本局起居注，MVU 状态变量原样保留〕'
        : '〔此楼叙事已归入本局起居注，原文留于界面〕';
      if (msg.mes.length > replacement.length) {
        savedChars += msg.mes.length - replacement.length;
        // 浅拷贝保留 msg.variables 等所有扩展字段，仅替换发包副本的 mes 正文
        chat[i] = { ...msg, mes: replacement };
        foldedCount += 1;
        if (isMvu) mvuFoldedCount += 1;
      }
      continue;
    }

    // 剥离历史消息中的 <JH> / <JinheProposal> 元标签（保留最后 1 条以防影响当前轮语义）
    if (enableMetaStrip && i < chat.length - 1 && /<(?:JH|JinheProposal)\b/i.test(msg.mes)) {
      const cleaned = stripJinheMetaBlocks(msg.mes);
      if (cleaned !== msg.mes) {
        savedChars += Math.max(0, msg.mes.length - cleaned.length);
        chat[i] = { ...msg, mes: cleaned };
        strippedCount += 1;
      }
    }
  }

  return {
    foldedCount,
    mvuFoldedCount,
    exemptCount: exemptSet.size,
    strippedCount,
    savedChars,
  };
}

/**
 * 构建写入 ST 1.19.1 chatMetadata 的轻量绑定指针（不含碑文正文与密钥）
 */
export function buildChatMetadataPointer(binding) {
  if (!binding) return null;
  return {
    v: 1,
    cardId: binding.cardId,
    branchKey: binding.branchKey,
    originalWorld: Boolean(binding.originalWorld),
    stoneSha256: binding.stoneSha256 || null,
    injectEnabled: Boolean(binding.injectEnabled),
    allowCrossAxis: Boolean(binding.allowCrossAxis),
    updatedAt: Date.now(),
  };
}

/**
 * S1.4：生成准备仅预览、确认回合再提交协调器。
 * - preparePreview：仅运行只读预览，不写入、不推进正式状态；
 * - discardPreview：取消生成、切聊、重抽或删楼时丢弃未确认预览，零副作用；
 * - commitConfirmedTurn：确认回合后校验来源与有界异步变量，超时降级只读，通过后幂等提交一次。
 */
export function createTurnPreviewCommitCoordinator({ previewTurn, commitTurn } = {}) {
  const pendingByScope = new Map();
  const committedTurnKeys = new Set();

  function preparePreview({ scopeKey, epoch = 0, input = {} } = {}) {
    const key = String(scopeKey || 'default');
    const preview = typeof previewTurn === 'function' ? previewTurn(input) : { mode: 'preview', committed: false };
    const record = {
      scopeKey: key,
      epoch: Number(epoch) || 0,
      previewToken: preview?.previewToken || `prev_${Date.now().toString(36)}`,
      input,
      preview,
      createdAt: Date.now(),
    };
    pendingByScope.set(key, record);
    return {
      ok: true,
      mode: 'preview',
      committed: false,
      previewToken: record.previewToken,
      preview,
    };
  }

  function getPendingPreview(scopeKey) {
    return pendingByScope.get(String(scopeKey || 'default')) || null;
  }

  function discardPreview(scopeKey = null) {
    if (!scopeKey) {
      const count = pendingByScope.size;
      pendingByScope.clear();
      return { discarded: count };
    }
    const key = String(scopeKey);
    const existed = pendingByScope.delete(key);
    return { discarded: existed ? 1 : 0 };
  }

  async function commitConfirmedTurn({
    scopeKey,
    turnKey = null,
    sourceRef = null,
    liveSession = null,
    guard = null,
    input = null,
    varWaitOptions = null,
  } = {}) {
    const key = String(scopeKey || 'default');
    const preCheck = evaluateTurnCommitEligibility({ sourceRef, liveSession, guard });
    if (!preCheck.commitAllowed) {
      pendingByScope.delete(key);
      return {
        ok: false,
        committed: false,
        readOnly: true,
        aborted: preCheck.aborted,
        reason: preCheck.reason,
      };
    }

    let varWaitResult = null;
    if (varWaitOptions && typeof varWaitOptions === 'object') {
      varWaitResult = await waitForBoundedVariableReady({
        ...varWaitOptions,
        guard: varWaitOptions.guard || guard,
      });
      const postWait = evaluateTurnCommitEligibility({
        sourceRef,
        liveSession: typeof varWaitOptions.getLiveSession === 'function' ? varWaitOptions.getLiveSession() : liveSession,
        guard,
        varWaitResult,
      });
      if (!postWait.commitAllowed) {
        if (postWait.aborted) pendingByScope.delete(key);
        return {
          ok: !postWait.aborted,
          committed: false,
          readOnly: true,
          aborted: postWait.aborted,
          reason: postWait.reason,
          varWaitResult,
        };
      }
    }

    const dedupKey = turnKey ? `${key}::${String(turnKey).trim()}` : '';
    if (dedupKey && committedTurnKeys.has(dedupKey)) {
      pendingByScope.delete(key);
      return {
        ok: true,
        committed: false,
        deduped: true,
        readOnly: false,
        reason: 'ALREADY_COMMITTED',
        varWaitResult,
      };
    }

    const pending = pendingByScope.get(key) || null;
    const commitPayload = input || pending?.input || {};
    const result = typeof commitTurn === 'function'
      ? await commitTurn({ ...commitPayload, turnKey: turnKey || null, sourceRef, varWaitResult })
      : null;

    if (dedupKey) {
      committedTurnKeys.add(dedupKey);
      if (committedTurnKeys.size > 240) {
        const first = committedTurnKeys.values().next().value;
        committedTurnKeys.delete(first);
      }
    }
    pendingByScope.delete(key);

    return {
      ok: true,
      committed: true,
      deduped: false,
      readOnly: false,
      reason: 'COMMITTED',
      result,
      varWaitResult,
    };
  }

  return {
    preparePreview,
    getPendingPreview,
    discardPreview,
    commitConfirmedTurn,
  };
}
