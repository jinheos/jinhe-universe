/**
 * 金河宇宙 OS 7.0 · S6.1 五张现役原版角色卡共存、只读保护与专属规则守卫
 *
 * 硬红线：
 * 1. 纯浏览器原生 ESM，零外部依赖、零 DOM、零 Node 内置模块。
 * 2. 五张现役原版角色卡原件永不改写；同卡同名多份按副本指纹区分，绝不靠标题判定，不承诺跨版本自动搬档。
 * 3. 旧卡绝不启动第二部手机；天机阁未主动打开时绝不加载命理计算资源。
 * 4. 金河大学 v1.3 乱红阶段 0 从人物、搜索、图片、通知到实际模型提示词全链路零泄漏。
 * 5. 康乃馨私密记录严禁进入公区；祖宗保留家乘与自有结算；废土保留专属坐标与资源规则。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { LEGACY_READONLY_CARD_IDS } from './v3_contracts.js';

export const LEGACY_COEXISTENCE_VERSION = 'jinhe.legacy_coexistence.v1';

export const FIVE_ORIGINAL_CARDS_POLICY = Object.freeze({
  'jinhe.ancient.family': Object.freeze({
    cardId: 'jinhe.ancient.family',
    displayName: '《古代·祖宗在上》',
    readonlyProtected: true,
    hasEmbeddedPhone: false,
    forbidSecondPhone: true,
    preserveOwnUi: true,
    preserveOriginalModelPath: true,
    publicHistoryOnly: true,
    exclusiveProtections: Object.freeze(['jiacheng_book', 'own_settlement_authority']),
  }),
  'jinhe.modern.county': Object.freeze({
    cardId: 'jinhe.modern.county',
    displayName: '《现代·金河夜市》',
    readonlyProtected: true,
    hasEmbeddedPhone: true,
    forbidSecondPhone: true,
    preserveOwnUi: true,
    preserveOriginalModelPath: true,
    publicHistoryOnly: true,
    exclusiveProtections: Object.freeze(['legacy_nine_phone_retained_until_s62']),
  }),
  'jinhe.modern.campus': Object.freeze({
    cardId: 'jinhe.modern.campus',
    displayName: '《现代·金河大学》',
    readonlyProtected: true,
    hasEmbeddedPhone: true,
    forbidSecondPhone: true,
    preserveOwnUi: true,
    preserveOriginalModelPath: true,
    publicHistoryOnly: true,
    protectedScriptPrefixes: Object.freeze(['05_', '06_', '07_', '08_', '09_', '10_']),
    exclusiveProtections: Object.freeze(['uniphone_six_readonly_scripts', 'luanhong_stage0_zero_leak']),
  }),
  'jinhe.modern.carnation': Object.freeze({
    cardId: 'jinhe.modern.carnation',
    displayName: '《现代·康乃馨俱乐部》',
    readonlyProtected: true,
    hasEmbeddedPhone: false,
    forbidSecondPhone: true,
    preserveOwnUi: true,
    preserveOriginalModelPath: true,
    publicHistoryOnly: true,
    exclusiveProtections: Object.freeze(['private_records_blocked_from_public']),
  }),
  'jinhe.wasteland.torch': Object.freeze({
    cardId: 'jinhe.wasteland.torch',
    displayName: '《废土·执火者》',
    readonlyProtected: true,
    hasEmbeddedPhone: false,
    forbidSecondPhone: true,
    preserveOwnUi: true,
    preserveOriginalModelPath: true,
    publicHistoryOnly: true,
    exclusiveProtections: Object.freeze(['wasteland_exclusive_coords', 'wasteland_resource_rules', 'preserve_feiyuan_key']),
  }),
});

const VALID_SESSION_ACTIONS = new Set(['continue', 'new_chat', 'switch_save']);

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

/**
 * 评估五张原版旧卡的继续 / 新开 / 切档会话策略
 * - 按 cardCopyHash（而非仅靠标题）区分同名多份副本
 * - 不承诺跨版本自动搬档
 * - 旧卡绝不启动第二部手机，天机阁未开绝不加载命理资源
 * - 退回旧卡配旧档时，新版新增资料独立保留
 */
export function evaluateLegacyCoexistenceSession({
  cardId,
  cardTitle = '',
  cardCopyHash = '',
  cardVersion = 'legacy',
  action = 'continue',
  chatId = '',
  hasEmbeddedPhone = null,
  tianjigeOpened = false,
  rollbackToOldCard = false,
} = {}) {
  const policy = FIVE_ORIGINAL_CARDS_POLICY[cardId] || null;
  if (!policy) {
    throw new Error(`UNKNOWN_LEGACY_CARD: 未登记的五卡原件标识 ${String(cardId || '')}`);
  }
  const normalizedAction = VALID_SESSION_ACTIONS.has(action) ? action : 'continue';
  const copyFingerprint = String(cardCopyHash || '').trim() || `unhashed:${cardId}`;
  const isLegacyReadonly = LEGACY_READONLY_CARD_IDS.includes(cardId) || policy.readonlyProtected;
  const embeddedPhoneActive = hasEmbeddedPhone === null ? policy.hasEmbeddedPhone : Boolean(hasEmbeddedPhone);

  return deepFreeze({
    ok: true,
    coexistenceVersion: LEGACY_COEXISTENCE_VERSION,
    cardId,
    cardTitle: String(cardTitle || policy.displayName),
    cardVersion: String(cardVersion || 'legacy'),
    action: normalizedAction,
    chatId: String(chatId || ''),
    // 绝不靠标题判定同卡多份，必须含副本指纹
    instanceSlotKey: `${cardId}::copy:${copyFingerprint}::chat:${String(chatId || 'default')}`,
    distinguishedByTitleOnly: false,
    autoMigrateCrossVersion: false,
    readonlyProtected: isLegacyReadonly,
    preserveCardOwnUi: policy.preserveOwnUi,
    preserveOriginalModelPath: policy.preserveOriginalModelPath,
    publicHistoryOnly: policy.publicHistoryOnly,
    launchSecondPhone: false,
    embeddedPhoneRetained: embeddedPhoneActive,
    loadTianjigeResources: Boolean(tianjigeOpened),
    rollbackMode: Boolean(rollbackToOldCard),
    rollbackPreservesNewDataSeparately: true,
    oldSaveMutatedByRollback: false,
    exclusiveProtections: policy.exclusiveProtections,
  });
}

/**
 * 大学 v1.3 乱红阶段 0 全链路防剧透审查：
 * 覆盖人物(actors)、搜索(search)、图片(images)、通知(notifications)、实际模型提示词(modelPrompt)五大通道。
 */
export function auditLuanhongStage0ZeroLeak({
  cardId = 'jinhe.modern.campus',
  campusStage = 0,
  luanhongUnlocked = false,
  channels = {},
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });

  const forbiddenPattern = /乱红|luanhong|天意锁|吃醋神明/i;
  const channelNames = ['actors', 'search', 'images', 'notifications', 'modelPrompt'];
  const sanitized = {};
  const leakedChannels = [];

  for (const ch of channelNames) {
    const rawItems = Array.isArray(channels[ch])
      ? channels[ch]
      : (channels[ch] !== undefined && channels[ch] !== null ? [String(channels[ch])] : []);

    const cleanedItems = rawItems
      .map((item) => scrubLuanhongLeak(String(item || ''), visibility))
      .filter((s) => {
        if (!visibility.canMentionName && forbiddenPattern.test(s)) {
          return false;
        }
        return true;
      });

    sanitized[ch] = cleanedItems;

    if (!visibility.canMentionName) {
      const stillLeaks = cleanedItems.some((s) => forbiddenPattern.test(s));
      if (stillLeaks) {
        leakedChannels.push(ch);
      }
    }
  }

  return deepFreeze({
    ok: leakedChannels.length === 0,
    cardId,
    campusStage,
    canMentionName: visibility.canMentionName,
    checkedChannels: channelNames,
    leakedChannels,
    zeroLeakVerified: !visibility.canMentionName && leakedChannels.length === 0,
    sanitized,
  });
}

/**
 * 康乃馨俱乐部私密记录隔离审查：
 * 凡带 isPrivate / private / confidential / private_visit / secret 标记的记录一律阻断进入公区。
 */
export function auditCarnationPrivateIsolation(records = []) {
  const list = Array.isArray(records) ? records : [];
  const publicAreaRecords = [];
  const blockedPrivateRecords = [];

  for (const rec of list) {
    if (!rec || typeof rec !== 'object') continue;
    const scope = String(rec.scope || rec.visibility || rec.channel || 'public').toLowerCase();
    const isPrivate = (
      rec.isPrivate === true
      || rec.confidential === true
      || scope === 'private'
      || scope === 'private_visit'
      || scope === 'secret'
      || scope === 'carnation_private'
      || String(rec.kind || '').toLowerCase() === 'private_visit'
    );
    if (isPrivate) {
      blockedPrivateRecords.push({
        id: rec.id || null,
        reason: 'CARNATION_PRIVATE_BLOCKED_FROM_PUBLIC',
      });
    } else {
      publicAreaRecords.push({ ...rec });
    }
  }

  const publicHasPrivateLeak = publicAreaRecords.some((r) => r.isPrivate === true || r.confidential === true);
  return deepFreeze({
    ok: !publicHasPrivateLeak,
    cardId: 'jinhe.modern.carnation',
    publicCount: publicAreaRecords.length,
    blockedCount: blockedPrivateRecords.length,
    publicAreaRecords,
    blockedPrivateRecords,
    zeroPrivateLeakInPublic: !publicHasPrivateLeak,
  });
}

/**
 * 校验《祖宗在上》家乘/自有结算 与 《执火者》废土专属坐标/资源规则保护
 */
export function verifyCardExclusiveRules({ cardId, state = {} } = {}) {
  if (cardId === 'jinhe.ancient.family') {
    const hasJiacheng = state.jiachengEnabled !== false;
    const settlementOwner = state.settlementOwner || 'card_settlement_js';
    const pluginHijackedSettlement = settlementOwner !== 'card_settlement_js';
    return deepFreeze({
      ok: hasJiacheng && !pluginHijackedSettlement,
      cardId,
      jiachengPreserved: hasJiacheng,
      settlementOwner,
      pluginHijackedSettlement,
    });
  }

  if (cardId === 'jinhe.wasteland.torch') {
    const coordSystem = state.coordSystem || 'wasteland_exclusive_grid';
    const resourceAuthority = state.resourceAuthority || 'wasteland_settlement_js';
    const vis = evaluateLuanhongVisibility({ cardId: 'jinhe.wasteland.torch', explicitlyUnlocked: true });
    const exclusiveCoordKept = coordSystem === 'wasteland_exclusive_grid';
    const resourceRuleKept = resourceAuthority === 'wasteland_settlement_js';
    return deepFreeze({
      ok: exclusiveCoordKept && resourceRuleKept && vis.preserveFeiyuanKey === true,
      cardId,
      coordSystem,
      resourceAuthority,
      preserveFeiyuanKey: vis.preserveFeiyuanKey,
      exclusiveCoordKept,
      resourceRuleKept,
    });
  }

  return deepFreeze({
    ok: Boolean(FIVE_ORIGINAL_CARDS_POLICY[cardId]),
    cardId,
    note: '通用五卡只读保护已启用',
  });
}

/**
 * 汇总 S6.1 五卡共存离线核验报告（诚实区分离线已验与隔离宿主/实机未验）
 */
export function buildLegacyFiveCardsAuditReport({
  cardFingerprints = [],
  universityReadonlyScripts = [],
} = {}) {
  const allCardsOk = Array.isArray(cardFingerprints)
    && cardFingerprints.length >= 5
    && cardFingerprints.every((c) => c.exists && c.sha256);
  const allUniScriptsOk = Array.isArray(universityReadonlyScripts)
    && universityReadonlyScripts.length === 6
    && universityReadonlyScripts.every((s) => s.exists && s.sha256);

  return deepFreeze({
    coexistenceVersion: LEGACY_COEXISTENCE_VERSION,
    offlineVerified: allCardsOk && allUniScriptsOk,
    cardCount: cardFingerprints.length,
    universityReadonlyScriptCount: universityReadonlyScripts.length,
    cardFingerprints,
    universityReadonlyScripts,
    hostVerification: 'UNVERIFIED',
    realDeviceVerification: 'UNVERIFIED',
    singleCardModificationAuthorized: false,
  });
}
