/**
 * 乱红跨世界防剧透总闸（jinhe.person.luanhong）
 *
 * 严格遵循：00_系列共用/设定/乱红_跨世界人物约定.md
 * 红线：
 * 1. 《金河大学》阶段未知或为 0 时，绝不泄漏“乱红”真名、ID 或跨卡提示；
 * 2. 《执火者》绝不篡改 stat_data.角色.绯鸢，旧游商与乱红线索严格区分不重复播报；
 * 3. 乱红仅提供重新理解旧事的契机，绝不篡改已落账事实。
 */

export const LUANHONG_ID = 'jinhe.person.luanhong';

export function evaluateLuanhongVisibility({ cardId, campusStage = 0, explicitlyUnlocked = false } = {}) {
  // 大学篇未解封前（0 阶段或未知）实行绝对静默，任何标志或好感均不可绕过
  if (cardId === 'jinhe.modern.campus') {
    const stageNum = Number(campusStage);
    if (!Number.isFinite(stageNum) || stageNum <= 0) {
      return {
        visible: false,
        canMentionName: false,
        displayAlias: null,
        reason: 'CAMPUS_STAGE_ZERO_SEALED',
      };
    }
    const canRevealName = stageNum >= 2 || Boolean(explicitlyUnlocked);
    return {
      visible: true,
      canMentionName: canRevealName,
      displayAlias: canRevealName ? '乱红' : '不明来信人',
      reason: canRevealName ? 'CAMPUS_STAGE_ALLOWED' : 'CAMPUS_STAGE_HINT_ONLY',
    };
  }

  // 未经大学篇/显式解锁前，其他卡片默认只给低调异闻称谓，绝不在低玄幻开局硬塞真名
  if (!explicitlyUnlocked) {
    return {
      visible: false,
      canMentionName: false,
      displayAlias: null,
      reason: 'NOT_UNLOCKED',
    };
  }

  if (cardId === 'jinhe.wasteland.torch') {
    return {
      visible: true,
      canMentionName: true,
      displayAlias: '乱红（仅留寄卖凭条，不覆盖旧游商绯鸢）',
      preserveFeiyuanKey: true,
      reason: 'UNLOCKED_TORCH_RECEIPT_ONLY',
    };
  }

  return {
    visible: true,
    canMentionName: true,
    displayAlias: '乱红',
    reason: 'UNLOCKED',
  };
}

/**
 * 在任何输出文本进入提示词或 UI 前做防剧透断言（用于大学 0 阶段硬兜底）
 */
export function scrubLuanhongLeak(text, visibility) {
  if (!text || visibility?.canMentionName) return String(text || '');
  return String(text)
    .replace(/乱红/g, '旧人')
    .replace(/jinhe\.person\.luanhong/gi, '[sealed]');
}
