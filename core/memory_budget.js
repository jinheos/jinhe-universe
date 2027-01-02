/**
 * 金河宇宙 OS · 记忆预算档位与解析（轻量无依赖纯函数）
 * 从 core/context_radar.js 剥离，避免首屏静态拉入场景雷达与蓝绿灯世界书编译器。
 */

export const MEMORY_BUDGET_PRESETS = Object.freeze({
  compact: Object.freeze({
    id: 'compact',
    label: '省流档',
    stoneMaxItems: 1,
    stoneMaxChars: 150,
    chronicleMaxItems: 2,
    chronicleMaxChars: 320,
    itemMaxChars: 160,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: '均衡档（推荐）',
    stoneMaxItems: 2,
    stoneMaxChars: 240,
    chronicleMaxItems: 4,
    chronicleMaxChars: 650,
    itemMaxChars: 220,
  }),
  rich: Object.freeze({
    id: 'rich',
    label: '丰厚档',
    stoneMaxItems: 3,
    stoneMaxChars: 360,
    chronicleMaxItems: 6,
    chronicleMaxChars: 1100,
    itemMaxChars: 260,
  }),
});

export function resolveMemoryBudget(presetOrObj = 'balanced') {
  if (typeof presetOrObj === 'string' && MEMORY_BUDGET_PRESETS[presetOrObj]) {
    return MEMORY_BUDGET_PRESETS[presetOrObj];
  }
  if (presetOrObj && typeof presetOrObj === 'object') {
    const base = MEMORY_BUDGET_PRESETS[presetOrObj.id] || MEMORY_BUDGET_PRESETS.balanced;
    const pickBudgetNum = (val, fallback) => {
      if (val === undefined || val === null || val === '') return fallback;
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return n <= 0 ? 0 : Math.max(1, Math.round(n));
    };
    return {
      ...base,
      id: presetOrObj.id || 'custom',
      label: presetOrObj.label || (presetOrObj.id === 'custom' ? '自定义预算' : base.label),
      stoneMaxItems: pickBudgetNum(presetOrObj.stoneMaxItems, base.stoneMaxItems),
      stoneMaxChars: pickBudgetNum(presetOrObj.stoneMaxChars, base.stoneMaxChars),
      chronicleMaxItems: pickBudgetNum(presetOrObj.chronicleMaxItems, base.chronicleMaxItems),
      chronicleMaxChars: pickBudgetNum(presetOrObj.chronicleMaxChars, base.chronicleMaxChars),
      itemMaxChars: pickBudgetNum(presetOrObj.itemMaxChars, base.itemMaxChars),
    };
  }
  return MEMORY_BUDGET_PRESETS.balanced;
}
