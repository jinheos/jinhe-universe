/**
 * 乱红剧场 · 信诚跨界当铺（严格服从 luanhong_gate.js 防剧透总闸）
 *
 * 红线：
 * 1. 《金河大学》阶段未知或为 0 时，绝不暴露真名、ID 或当铺入口；
 * 2. 《执火者》绝不篡改 stat_data.角色.绯鸢，旧游商走卡内柜台，当铺仅留跨世凭条；
 * 3. 当铺只串联真实存在且已留痕的跨世重器与凭条，绝不向任何单卡凭空发放超模装备或现金。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { sanitizeLoreText } from './protocol_v1.js';

export function buildPawnshopInventory({
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
  stones = [],
  chronicles = [],
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });

  if (!visibility.visible) {
    return {
      unlocked: false,
      sealedReason: visibility.reason,
      shopTitle: '信诚旧货铺（未启封）',
      keeperAlias: null,
      items: [],
    };
  }

  const items = [];
  const seen = new Set();

  // 1. 来自全宇宙已收藏石碑的传世重器
  for (const rec of stones || []) {
    const relic = rec?.stone?.relic;
    if (!relic || seen.has(relic.id)) continue;
    seen.add(relic.id);
    const destroyed = relic.state === 'destroyed' || relic.state === 'lost';
    items.push({
      id: relic.id,
      kind: destroyed ? 'receipt_only' : 'relic_trace',
      name: scrubLuanhongLeak(sanitizeLoreText(relic.name, 28), visibility),
      clan: scrubLuanhongLeak(sanitizeLoreText(rec.stone.clan, 12), visibility),
      owner: scrubLuanhongLeak(sanitizeLoreText(relic.owner, 24), visibility),
      state: relic.state,
      trail: (relic.trail || []).map((t) => scrubLuanhongLeak(sanitizeLoreText(t, 48), visibility)),
      sourceStoneHash: rec.shortHash || '',
      voucherText: scrubLuanhongLeak(
        destroyed
          ? `【跨世残票】原件已${relic.state === 'destroyed' ? '毁损' : '散佚'}，仅留「${relic.name}」赎票一张，可供后世查证旧约。`
          : `【跨世当票】「${relic.name}」（原主${relic.owner}），流转有据，可作剧情奇遇凭条（不直接折现）。`,
        visibility,
      ),
    });
  }

  // 2. 来自《金河太史令》带 relic.* 锚点的本局卷宗
  for (const ch of chronicles || []) {
    if (ch.voided) continue;
    const relicAnchor = (ch.anchors || []).find((a) => String(a).startsWith('relic.'));
    if (!relicAnchor || seen.has(relicAnchor)) continue;
    seen.add(relicAnchor);
    items.push({
      id: relicAnchor,
      kind: 'chronicle_relic',
      name: scrubLuanhongLeak(relicAnchor, visibility),
      clan: '',
      owner: '本局实录',
      state: 'recorded',
      trail: [scrubLuanhongLeak(sanitizeLoreText(ch.truthText, 48), visibility)],
      sourceStoneHash: '',
      voucherText: scrubLuanhongLeak(`【太史令留底】${sanitizeLoreText(ch.truthText, 80)}`, visibility),
    });
  }

  return {
    unlocked: true,
    sealedReason: null,
    shopTitle: visibility.canMentionName ? '信诚跨界当铺 · 乱红剧场' : '信诚旧货铺 · 跨世凭条窗',
    keeperAlias: visibility.displayAlias,
    items,
  };
}
