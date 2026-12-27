/**
 * 金河宇宙 · 全局导演调音台（Director Mixer）
 *
 * 极省 Token：全默认时输出空串（0 字符）；有非默认偏好时压缩成 <= 55 字的导演定调提示。
 */

export const DEFAULT_DIRECTOR = {
  romanceMode: 'balanced', // 'monogamy' | 'balanced' | 'harem'
  conflictLevel: 'medium', // 'low' | 'medium' | 'high'
  economyStyle: 'balanced', // 'story' | 'balanced' | 'hardcore'
  proactivity: 'medium', // 'low' | 'medium' | 'high'
  tone: 'default', // 'default' | 'gritty' | 'warm' | 'dramatic'
};

const CUE_MAP = {
  romanceMode: {
    monogamy: '感情偏专一深耕',
    harem: '允许多线情缘并行',
  },
  conflictLevel: {
    low: '人物冲突偏克制',
    high: '加强冲突与利益博弈',
  },
  economyStyle: {
    story: '轻算账重人情演出',
    hardcore: '强调账目约束与风险代价',
  },
  proactivity: {
    low: '人物偏内敛等玩家推动',
    high: '人物主动采取行动',
  },
  tone: {
    gritty: '写实冷峻市井质感',
    warm: '烟火温情留白',
    dramatic: '强冲突戏剧反转',
  },
};

export function normalizeDirectorConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    romanceMode: ['monogamy', 'balanced', 'harem'].includes(src.romanceMode) ? src.romanceMode : 'balanced',
    conflictLevel: ['low', 'medium', 'high'].includes(src.conflictLevel) ? src.conflictLevel : 'medium',
    economyStyle: ['story', 'balanced', 'hardcore'].includes(src.economyStyle) ? src.economyStyle : 'balanced',
    proactivity: ['low', 'medium', 'high'].includes(src.proactivity) ? src.proactivity : 'medium',
    tone: ['default', 'gritty', 'warm', 'dramatic'].includes(src.tone) ? src.tone : 'default',
  };
}

export function buildDirectorCue(rawConfig) {
  const cfg = normalizeDirectorConfig(rawConfig);
  const parts = [];
  for (const [key, map] of Object.entries(CUE_MAP)) {
    const val = cfg[key];
    if (map[val]) parts.push(map[val]);
  }
  if (!parts.length) return '';
  return `〔金河演出偏好：${parts.join('；')}〕`;
}
