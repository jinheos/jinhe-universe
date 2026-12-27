/**
 * 金河宇宙 OS · 万世列传无人物长图 & 跨世成就殿导出引擎（0 Token · 0 服务端）
 *
 * 严格约束：
 * 1. 100% 无人物水墨/宣纸/玄墨长卷 SVG，绝不插人物立绘或外部远程图片；
 * 2. 所有文本严格 XML 转义，经乱红防剧透总闸过滤；
 * 3. 绝不硬编码任何固定姓氏（族姓严格取自实际石碑或动态参数，空值时使用「金河」）；
 * 4. 所有成就均基于本机真实已存档证据判定，绝不伪造未达成的进度。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { sanitizeLoreText } from './protocol_v1.js';

function xmlEsc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapLines(text, maxCharsPerLine = 32, maxLines = 3) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const lines = [];
  for (let i = 0; i < clean.length && lines.length < maxLines; i += maxCharsPerLine) {
    lines.push(clean.slice(i, i + maxCharsPerLine));
  }
  if (clean.length > maxCharsPerLine * maxLines && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`;
  }
  return lines;
}

export const ACHIEVEMENT_CATEGORIES = [
  { id: 'stones', label: '刻碑传世篇' },
  { id: 'guests', label: '异客与胶囊篇' },
  { id: 'atlas', label: '万世舆图行迹篇' },
  { id: 'scribe', label: '金河太史令篇' },
  { id: 'timelines', label: '平行时空与卡带篇' },
  { id: 'universes', label: '跨卡宇宙与长卷篇' },
  { id: 'eras', label: '各时代足迹篇' },
  { id: 'studio', label: '立绘与创意工坊篇' },
  { id: 'tools', label: '契书气泡与工具篇' },
  { id: 'hidden', label: '隐藏彩蛋篇' },
];

export const RARITY_LABELS = {
  common: '凡品',
  rare: '珍品',
  epic: '传世',
  legendary: '绝世',
};

const CATEGORY_LABEL_MAP = Object.fromEntries(ACHIEVEMENT_CATEGORIES.map((c) => [c.id, c.label]));

const EAST_ASIA_IDS = new Set([
  'rusttown', 'longcheng', 'blackiron', 'redrail', 'jinzhou', 'donghai', 'nanhai', 'beijiang',
  'xiyu', 'shuzhou', 'chuzhou', 'wuzhou', 'yuezhou', 'qizhou', 'yanzhou', 'jizhou',
  'qingzhou', 'xuzhou', 'yangzhou', 'jingzhou',
]);
const UNDERGROUND_IDS = new Set(['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10']);
const WASTELAND_SURFACE_IDS = new Set(['gate', 'town_hall', 'slum_w', 'black_market', 'jinshui_fort', 'farm_zone', 'river_bridge', 'old_uni']);
const PLANET_PORT_IDS = new Set([
  'jinhe', 'tide', 'westhaven', 'wind', 'sails', 'mirror', 'sunrise', 'coral', 'frost', 'ember',
  'amber', 'cedar', 'ivory', 'obsidian', 'jade', 'pearl',
]);

/**
 * 依据真实本机证据计算跨世成就殿（万世百零八刻 · 108 项 · 0 幻觉、0 伪造、0 Token）
 */
export function evaluateCrossEraAchievements({
  stones = [],
  chronicles = [],
  allChronicles = null,
  capsules = [],
  exploredCount = 0,
  exploredIds = [],
  allExploredIds = [],
  bindings = [],
  timelineNodes = [],
  universes = [],
  packs = [],
  gallery = [],
  installedCardIds = [],
  settings = null,
  metrics = null,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });

  const stoneRecords = (stones || []).filter(Boolean);
  const stoneObjs = stoneRecords.map((r) => (r?.stone ? r.stone : r)).filter(Boolean);
  const rawChronicles = Array.isArray(allChronicles) ? allChronicles : chronicles || [];
  const activeChronicles = rawChronicles.filter((c) => c && !c.voided);
  const voidedChronicles = rawChronicles.filter((c) => c && c.voided);
  const capsuleList = Array.isArray(capsules) ? capsules : [];
  const bindingList = Array.isArray(bindings) ? bindings : [];
  const nodeList = Array.isArray(timelineNodes)
    ? timelineNodes
    : timelineNodes && typeof timelineNodes === 'object'
      ? Object.values(timelineNodes)
      : [];
  const universeList = Array.isArray(universes)
    ? universes
    : universes && typeof universes === 'object'
      ? Object.values(universes)
      : [];
  const packList = Array.isArray(packs) ? packs : [];
  const galleryList = Array.isArray(gallery) ? gallery : [];
  const installedSet = new Set(installedCardIds || []);
  const m = metrics || settings?.achievementMetrics || {};

  const exploredSet = new Set([...(exploredIds || []), ...(allExploredIds || [])]);
  const totalExploredCount = Math.max(Number(exploredCount || 0), exploredSet.size);

  // 派生聚合统计（全部来自真实本机数据）
  const timelineIds = new Set(stoneObjs.map((s) => s.timelineId).filter(Boolean));
  const branchPairs = new Set(stoneObjs.map((s) => `${s.timelineId || ''}::${s.branchId || ''}`).filter((x) => x !== '::'));
  const maxRevision = stoneObjs.reduce((acc, s) => Math.max(acc, Number(s.revision) || 1), 0);
  const hasBuiltBridge = stoneObjs.some((s) => (s.sites || []).some((site) => site.kind === 'bridge' && site.state === 'built'));
  const hasAncestralHall = stoneObjs.some((s) =>
    (s.sites || []).some((site) => site.kind === 'hall' || /宗祠|祠堂|祖庙/.test(String(site.name || ''))),
  );
  const hasAcademy = stoneObjs.some((s) =>
    (s.sites || []).some((site) => site.kind === 'academy' || /书院|义学|学堂/.test(String(site.name || ''))),
  );
  const hasLaw = stoneObjs.some((s) => Boolean(s.law?.text));
  const hasCenturyRelic = stoneObjs.some((s) => s.relic && Array.isArray(s.relic.trail) && s.relic.trail.length >= 2);
  const hasReturnedRelic = stoneObjs.some(
    (s) => s.relic && (s.relic.state === 'returned' || (Array.isArray(s.relic.trail) && s.relic.trail.length >= 3)),
  );
  const hasFragmentEcho = stoneObjs.some((s) => Array.isArray(s.fragments) && s.fragments.length > 0) || stoneObjs.some((s) => Boolean(s.parent));

  const guestCount = Math.max(
    Array.isArray(settings?.guestStoneHashes) ? settings.guestStoneHashes.length : 0,
    stoneRecords.filter((r) => r?.origin === 'imported').length,
  );
  const hasCrossAxisBinding = bindingList.some((b) => Boolean(b?.allowCrossAxis));
  const hasOriginalWorldBinding = bindingList.some((b) => Boolean(b?.originalWorld));
  const mutedCount = Array.isArray(settings?.mutedEntityIds) ? settings.mutedEntityIds.length : 0;

  // 舆图分域统计
  const eastAsiaExplored = [...exploredSet].filter((id) => EAST_ASIA_IDS.has(id)).length;
  const planetExplored = [...exploredSet].filter((id) => PLANET_PORT_IDS.has(id)).length;
  const wastelandExplored = [...exploredSet].filter((id) => WASTELAND_SURFACE_IDS.has(id)).length;
  const undergroundExplored = [...exploredSet].filter((id) => UNDERGROUND_IDS.has(id)).length;
  const hasPlace = (...ids) => ids.some((id) => exploredSet.has(id));

  // 太史令统计
  const diaryCount = activeChronicles.filter((c) => c.tier === 'diary').length;
  const gazetteCount = activeChronicles.filter((c) => c.tier === 'gazette' || c.tier === 'gazetteer' || c.tier === 'chronicle').length;
  const lockedChronicles = activeChronicles.filter((c) => Boolean(c.locked));
  const linkedChronicles = activeChronicles.filter(
    (c) => (Array.isArray(c.links) && c.links.length > 0) || (Array.isArray(c.anchors) && c.anchors.length >= 2),
  );
  const anchorSet = new Set();
  for (const c of activeChronicles) {
    for (const a of c.anchors || []) anchorSet.add(a);
  }
  const scribeCfg = settings?.scribeAssistants;
  const scribeSlotCount = scribeCfg?.slots
    ? Object.values(scribeCfg.slots).filter((sl) => Boolean(sl?.enabled && (sl?.baseUrl || sl?.base || sl?.model))).length
    : 0;

  // 平行时空与卡带统计
  const forkedNodes = nodeList.filter((n) => Boolean(n?.parentBranchKey || (n?.branchKey && n.branchKey !== 'b.main')));
  const namedNodes = nodeList.filter((n) => Boolean(n?.label && String(n.label).trim()));
  const notedNodes = nodeList.filter((n) => Boolean(n?.note && String(n.note).trim()));
  const archivedNodes = nodeList.filter((n) => Boolean(n?.archived));
  const activeNodes = nodeList.filter((n) => !n?.archived);
  const visitedCards = new Set([
    ...nodeList.map((n) => n?.cardId).filter(Boolean),
    ...bindingList.map((b) => b?.cardId).filter(Boolean),
    ...(cardId ? [cardId] : []),
  ]);

  // 跨卡宇宙统计
  const univMemberCardSets = universeList.map((u) => {
    const members = u?.members && typeof u.members === 'object' ? Object.keys(u.members) : Array.isArray(u?.chain) ? u.chain.map((x) => x.cardId) : [];
    return new Set(members.filter(Boolean));
  });
  const maxUnivMembers = univMemberCardSets.reduce((acc, set) => Math.max(acc, set.size), 0);
  const hasAncientModernUniv = univMemberCardSets.some(
    (s) => s.has('jinhe.ancient.family') && (s.has('jinhe.modern.county') || s.has('jinhe.modern.campus') || s.has('jinhe.modern.carnation')),
  );
  const hasModernWasteUniv = univMemberCardSets.some(
    (s) => s.has('jinhe.wasteland.torch') && (s.has('jinhe.modern.county') || s.has('jinhe.modern.campus') || s.has('jinhe.modern.carnation')),
  );
  const hasThreeEraUniv = univMemberCardSets.some(
    (s) =>
      s.has('jinhe.ancient.family') &&
      (s.has('jinhe.modern.county') || s.has('jinhe.modern.campus') || s.has('jinhe.modern.carnation')) &&
      s.has('jinhe.wasteland.torch'),
  );
  const maxUnivExplored = universeList.reduce((acc, u) => Math.max(acc, Number(u?.totalExploredNodes || 0)), 0);

  // 立绘与工坊统计
  const distinctGalleryStyles = new Set(galleryList.map((g) => g?.styleName || g?.styleId).filter(Boolean)).size;
  const enabledPacks = packList.filter((p) => p && p.enabled !== false);

  // 导演调音台是否调过
  const dir = settings?.director || {};
  const directorTuned =
    (dir.romanceMode && dir.romanceMode !== 'balanced') ||
    (dir.conflictLevel && dir.conflictLevel !== 'medium') ||
    (dir.economyStyle && dir.economyStyle !== 'balanced') ||
    (dir.proactivity && dir.proactivity !== 'medium') ||
    (dir.tone && dir.tone !== 'default');

  const rawList = [];
  const add = (id, category, title, desc, rarity, unlocked, hidden = false) => {
    rawList.push({
      id,
      category,
      categoryLabel: CATEGORY_LABEL_MAP[category] || category,
      title,
      desc,
      rarity,
      rarityLabel: RARITY_LABELS[rarity] || rarity,
      hidden: Boolean(hidden),
      unlocked: Boolean(unlocked),
    });
  };

  // === 1. 刻碑传世篇（14 项） ===
  add('ach.first_stone', 'stones', '初刻宗碑', '留存至少一枚经 SHA-256 校验的 JH1 万世石碑', 'common', stoneObjs.length >= 1);
  add('ach.two_stones', 'stones', '双碑并立', '本机石碑收藏达到 2 枚及以上', 'common', stoneObjs.length >= 2);
  add('ach.five_stones', 'stones', '五代同堂', '本机石碑收藏达到 5 枚及以上', 'rare', stoneObjs.length >= 5);
  add('ach.ten_stones', 'stones', '十碑成林', '本机石碑收藏达到 10 枚及以上', 'epic', stoneObjs.length >= 10);
  add('ach.revision_continue', 'stones', '续刻新章', '在同一家族时间线上续刻出 v2 及以上版本石碑', 'common', maxRevision >= 2);
  add('ach.five_revisions', 'stones', '五世延绵', '单条家族时间线续刻达到 v5 及以上', 'epic', maxRevision >= 5);
  add('ach.branch_clan', 'stones', '分叉立宗', '在石碑库中衍生出 2 条及以上不同分支或时间线', 'rare', branchPairs.size >= 2 || timelineIds.size >= 2);
  add('ach.bridge_three_eras', 'stones', '桥通三世', '于石碑中录有已落成之津梁古桥', 'common', hasBuiltBridge);
  add('ach.ancestral_hall', 'stones', '宗祠香火', '于石碑中录有家族宗祠或祖庙地标', 'common', hasAncestralHall);
  add('ach.academy_fire', 'stones', '义学薪火', '于石碑中录有义学或书院地标', 'rare', hasAcademy);
  add('ach.law_boomerang', 'stones', '祖训回旋镖', '为后世立下一条见于石碑的祖宗之法', 'common', hasLaw);
  add('ach.promise_century', 'stones', '一诺百年', '一件传世重器留有两段及以上流转实录', 'rare', hasCenturyRelic);
  add('ach.relic_returned', 'stones', '物归原主', '一件传世重器留有归还或三段以上流转记录', 'rare', hasReturnedRelic);
  add('ach.fragment_echo', 'stones', '残片余音', '石碑中包含历史承接指针或补录残片', 'rare', hasFragmentEcho);

  // === 2. 异客与胶囊篇（10 项） ===
  add('ach.guest_first', 'guests', '群友来访', '导入或收纳至少 1 枚异客石碑', 'common', guestCount >= 1);
  add('ach.guest_five', 'guests', '五客临门', '异客碑池或外来导入石碑累计达到 5 枚', 'epic', guestCount >= 5);
  add('ach.cross_axis', 'guests', '异闻交汇', '在任意存档中显式开启跨轴异闻传承绑定', 'rare', hasCrossAxisBinding);
  add('ach.time_messenger', 'guests', '时空信使', '向金河地标封存至少一枚跨世时间胶囊', 'common', capsuleList.length >= 1);
  add('ach.capsule_five', 'guests', '五匣寄世', '累计封存 5 枚及以上跨世时间胶囊', 'rare', capsuleList.length >= 5);
  add('ach.capsule_ten', 'guests', '十封家书', '累计封存 10 枚及以上跨世时间胶囊', 'epic', capsuleList.length >= 10);
  add('ach.capsule_unseal', 'guests', '百年启封', '启封或跨时代核验至少一枚时间胶囊', 'rare', Boolean(m.capsuleOpened) || capsuleList.some((c) => Boolean(c.openedAt)));
  add('ach.original_watcher', 'guests', '原初守望者', '为至少一个存档选择「原初金河」独立起点', 'common', hasOriginalWorldBinding);
  add('ach.mute_entity', 'guests', '断舍离', '主动静音或屏蔽至少 1 条不愿带入本局的历史条目', 'common', mutedCount >= 1);
  add('ach.archive_ferry', 'guests', '史海摆渡人', '完成至少 1 次安全备份导出或跨设备恢复导入', 'rare', Boolean(m.archiveExported || m.archiveImported));

  // === 3. 万世舆图行迹篇（18 项） ===
  add('ach.map_first', 'atlas', '初踏金河', '在《金河万世舆图》点亮第 1 处探索足迹', 'common', totalExploredCount >= 1);
  add('ach.map_county_10', 'atlas', '县城熟客', '累计点亮 10 处及以上舆图探索足迹', 'common', totalExploredCount >= 10);
  add('ach.map_county_25', 'atlas', '金河通', '累计点亮 25 处及以上舆图探索足迹', 'rare', totalExploredCount >= 25);
  add('ach.map_county_50', 'atlas', '百街行者', '累计点亮 50 处及以上舆图探索足迹', 'epic', totalExploredCount >= 50);
  add('ach.map_jianglan', 'atlas', '江岚行脚', '在江岚/金河域内点亮至少 5 处不同地标', 'common', totalExploredCount >= 5);
  add('ach.map_eastasia_5', 'atlas', '东亚游历', '在东亚地区层点亮 5 个及以上地域节点', 'rare', eastAsiaExplored >= 5);
  add('ach.map_eastasia_20', 'atlas', '二十州全览', '在东亚地区层点亮全部 20 个地域节点', 'epic', eastAsiaExplored >= 20);
  add('ach.four_seas', 'atlas', '四海行舟', '在《金河万世舆图》亲历并点亮三处以上探索足迹', 'common', totalExploredCount >= 3);
  add('ach.map_voyage_calc', 'atlas', '四季通航', '在远洋航线层完成至少 1 次航季最短航路试算', 'common', Boolean(m.voyageComputed));
  add('ach.map_world_10', 'atlas', '环球远航', '在远洋航线层点亮 10 处及以上海港节点', 'epic', planetExplored >= 10);
  add('ach.map_xihe', 'atlas', '西河桥畔', '足迹踏至西河堤、古渡或西河桥一带', 'common', hasPlace('xihe_dyke', 'xihe_ancient_wharf', 'bridge_north', 'xihe.bridge'));
  add('ach.map_changming', 'atlas', '长明街夜游', '足迹踏至夜市或长明街烟火地段', 'common', hasPlace('night_market', 'jinjie_square', 'billiard_hall'));
  add('ach.map_jinshui', 'atlas', '金水湾听潮', '足迹踏至金水湾度假区或游船码头', 'common', hasPlace('jinshui_resort', 'jinshui_cruise_pier', 'jinshui_fort'));
  add('ach.map_nangang', 'atlas', '南岗登高', '足迹踏至南岗果园或云顶高处', 'common', hasPlace('nangang_orchard', 'yunding_mansions'));
  add('ach.map_academy', 'atlas', '书院问道', '足迹踏至大学城校门、图书馆或县学旧址', 'common', hasPlace('university_town_gate', 'county_library', 'county_school', 'old_uni'));
  add('ach.map_wasteland', 'atlas', '废土初探', '在锈镇地表层点亮至少 2 处废土地标', 'common', wastelandExplored >= 2);
  add('ach.map_underground', 'atlas', '深入地底', '在锈镇地下层点亮至少 1 处地下节点', 'rare', undergroundExplored >= 1);
  add('ach.map_cross_overlay', 'atlas', '跨世叠图', '在舆图中启用跨卡宇宙只读聚合视野叠加留痕', 'rare', Boolean(m.atlasOverlayUsed) || maxUnivExplored >= 2);

  // === 4. 金河太史令篇（14 项） ===
  add('ach.diary_first', 'scribe', '起居初记', '在《金河太史令》写下第 1 条起居注', 'common', diaryCount >= 1);
  add('ach.diary_ten', 'scribe', '十卷起居', '累计记录 10 条及以上起居注', 'rare', diaryCount >= 10);
  add('ach.diary_hundred', 'scribe', '百卷实录', '累计记录 100 条及以上有效太史令卷宗', 'legendary', activeChronicles.length >= 100);
  add('ach.gazette_first', 'scribe', '县志初成', '编纂至少 1 条县志或大事记卷宗', 'common', gazetteCount >= 1);
  add('ach.gazette_ten', 'scribe', '地方通志', '累计编纂 10 条及以上县志卷宗', 'rare', gazetteCount >= 10);
  add('ach.ink_sealed', 'scribe', '太史定墨', '于《金河太史令》中以朱印加锁至少一条县志卷宗', 'common', lockedChronicles.length >= 1);
  add('ach.ink_sealed_five', 'scribe', '金匮石室', '以朱印加锁 5 条及以上重要卷宗', 'rare', lockedChronicles.length >= 5);
  add('ach.chronicle_edit', 'scribe', '秉笔直书', '总纂官手动修订至少 1 条历史卷宗原文', 'common', Boolean(m.chronicleEdited) || activeChronicles.some((c) => Number(c.revision || 1) > 1));
  add('ach.chronicle_void', 'scribe', '去伪存真', '作废至少 1 条失实或不需要的卷宗记录', 'common', voidedChronicles.length >= 1);
  add('ach.chronicle_links', 'scribe', '牵丝引线', '建立至少 1 条卷宗之间的因果牵丝引关联', 'rare', linkedChronicles.length >= 1);
  add('ach.chronicle_anchors', 'scribe', '耳目分明', '在太史令卷宗中标记 5 个及以上不同地点或人物锚点', 'rare', anchorSet.size >= 5);
  add('ach.chronicle_fold', 'scribe', '省墨大师', '开启并完成至少 1 次非破坏性旧楼软收卷', 'rare', Boolean(m.softFoldUsed || settings?.behavior?.switches?.autoFold === true));
  add('ach.scribe_four', 'scribe', '文房四宝', '配置并启用全部 4 槽可选「文房副手」', 'epic', scribeSlotCount >= 4);
  add('ach.manual_ink', 'scribe', '纯墨手写', '在手动记录模式下保存至少 1 条纯手写卷宗', 'common', activeChronicles.some((c) => c.source === 'manual') || settings?.behavior?.memoryMode === 'manual_only');

  // === 5. 平行时空与卡带篇（12 项） ===
  add('ach.branch_first', 'timelines', '初见分叉', '记录至少 1 条派生分支或检查点时空节点', 'common', forkedNodes.length >= 1);
  add('ach.branch_three', 'timelines', '三岔路口', '累计记录 3 条及以上派生分支节点', 'rare', forkedNodes.length >= 3);
  add('ach.branch_ten', 'timelines', '枝繁叶茂', '平行时空树累计登记 10 个及以上时空节点', 'epic', nodeList.length >= 10);
  add('ach.node_named', 'timelines', '史官题名', '为至少 1 个存档或分支起好自定义别名', 'common', namedNodes.length >= 1);
  add('ach.node_noted', 'timelines', '批注留痕', '为至少 1 个时空节点写下剧情走向备注', 'common', notedNodes.length >= 1);
  add('ach.node_archived', 'timelines', '封存旧梦', '将至少 1 个不再游玩的旧时空节点安全封存', 'common', archivedNodes.length >= 1);
  add('ach.multi_active', 'timelines', '多线并行', '同时保有 3 个及以上未封存的活跃时空节点', 'rare', activeNodes.length >= 3);
  add('ach.past_chat_jump', 'timelines', '时空回溯', '通过世界启动器或时空树切回历史存档 1 次', 'common', Boolean(m.pastChatOpened));
  add('ach.keep_old_lock', 'timelines', '守旧不移', '不同存档或分支各自锁定不同的石碑版本', 'rare', new Set(bindingList.map((b) => b?.stoneSha256).filter(Boolean)).size >= 2);
  add('ach.branch_isolated', 'timelines', '绝不串档', '在同一张卡下独立维护 2 个及以上隔离绑定', 'rare', (() => {
    const byCard = new Map();
    for (const b of bindingList) {
      if (!b?.cardId) continue;
      byCard.set(b.cardId, (byCard.get(b.cardId) || 0) + 1);
    }
    return [...byCard.values()].some((cnt) => cnt >= 2);
  })());
  add('ach.cards_two', 'timelines', '卡带收藏家', '酒馆已安装或体验过 2 张及以上金河角色卡', 'common', Math.max(installedSet.size, visitedCards.size) >= 2);
  add('ach.cards_four', 'timelines', '全卡齐聚', '酒馆已安装全部 4 张现役金河角色卡', 'epic', installedSet.size >= 4);

  // === 6. 跨卡宇宙与长卷篇（12 项） ===
  add('ach.univ_first', 'universes', '创世之初', '创建第 1 个跨卡宇宙', 'common', universeList.length >= 1);
  add('ach.univ_three', 'universes', '多元宇宙', '同时管理 3 个及以上跨卡宇宙', 'rare', universeList.length >= 3);
  add('ach.univ_two_cards', 'universes', '古今对话', '单个跨卡宇宙编入 2 张及以上不同角色卡存档', 'common', maxUnivMembers >= 2);
  add('ach.univ_three_cards', 'universes', '三世同堂', '单个跨卡宇宙编入 3 张及以上不同角色卡存档', 'epic', maxUnivMembers >= 3);
  add('ach.univ_four_cards', 'universes', '四卡归一', '单个跨卡宇宙编入 4 张及以上不同角色卡存档', 'legendary', maxUnivMembers >= 4);
  add('ach.univ_ancient_modern', 'universes', '古往今来', '同一宇宙串联古代篇与现代篇存档', 'rare', hasAncientModernUniv);
  add('ach.univ_modern_waste', 'universes', '尘世余烬', '同一宇宙串联现代篇与废土篇存档', 'rare', hasModernWasteUniv);
  add('ach.univ_three_eras', 'universes', '三纪贯通', '同一宇宙贯通古代、现代与废土三纪存档', 'legendary', hasThreeEraUniv);
  add('ach.univ_sync_stone', 'universes', '一宇同源', '在跨卡宇宙中为未绑碑成员一键同步锚定石碑', 'rare', Boolean(m.universeStoneSynced));
  add('ach.univ_footprints', 'universes', '多世足迹', '单个跨卡宇宙聚合留痕地标达到 15 处及以上', 'epic', maxUnivExplored >= 15);
  add('ach.scroll_exported', 'universes', '长卷铸成', '导出至少 1 份无人物《万世列传》长图或电子卷', 'common', Boolean(m.scrollExported));
  add('ach.scroll_dark', 'universes', '玄墨珍藏', '以「玄墨鎏金」皮肤铸造或预览《万世列传》长卷', 'rare', Boolean(m.darkScrollExported));

  // === 7. 各时代足迹篇（10 项） ===
  add('ach.era_county', 'eras', '初临夜市', '踏入《金河县的精神小妹们》并留下会话足迹', 'common', visitedCards.has('jinhe.modern.county'));
  add('ach.era_campus', 'eras', '青葱岁华', '踏入《金河大学》并留下会话足迹', 'common', visitedCards.has('jinhe.modern.campus'));
  add('ach.era_carnation', 'eras', '夜色留影', '踏入《康乃馨俱乐部》并留下会话足迹（严守隐私红线）', 'common', visitedCards.has('jinhe.modern.carnation'));
  add('ach.era_wasteland', 'eras', '废土镇长', '踏入《执火者》并留下会话足迹', 'common', visitedCards.has('jinhe.wasteland.torch'));
  add('ach.era_ancient', 'eras', '古族开基', '踏入《金河 · 祖宗在上》或留有古代源石碑', 'common', visitedCards.has('jinhe.ancient.family') || stoneObjs.some((s) => s.source?.cardId === 'jinhe.ancient.family'));
  add('ach.era_xihe_record', 'eras', '西河桥志', '石碑或卷宗中录有关于西河桥的跨世记载', 'rare', hasBuiltBridge || activeChronicles.some((c) => /西河桥|西河渡/.test(String(c.truthText || ''))));
  add('ach.era_relic_unearthed', 'eras', '旧物出土', '在废土存档中绑定带有传世重器的石碑', 'rare', bindingList.some((b) => b?.cardId === 'jinhe.wasteland.torch' && b?.stoneSha256) && stoneObjs.some((s) => Boolean(s.relic)));
  add('ach.era_campus_papers', 'eras', '校园故纸', '在《金河大学》中记录至少 1 条卷宗或绑定历史石碑', 'rare', activeChronicles.some((c) => c.cardId === 'jinhe.modern.campus') || bindingList.some((b) => b?.cardId === 'jinhe.modern.campus' && b?.stoneSha256));
  add('ach.era_street_lore', 'eras', '老街掌故', '在《金河县的精神小妹们》中记录至少 1 条卷宗或绑定历史石碑', 'rare', activeChronicles.some((c) => c.cardId === 'jinhe.modern.county') || bindingList.some((b) => b?.cardId === 'jinhe.modern.county' && b?.stoneSha256));
  add('ach.era_peaceful_mode', 'eras', '双模和平', '保持默认「仅跨世历史」非独占模式与原卡界面保留', 'common', (settings?.behavior?.memoryMode || 'cross_era_only') === 'cross_era_only' && settings?.behavior?.preserveOriginalCardUI !== false && (visitedCards.size >= 1 || stoneObjs.length >= 1));

  // === 8. 立绘与创意工坊篇（8 项） ===
  add('ach.media_first', 'studio', '初绘芳容', '在角色立绘与场景工坊收藏第 1 张立绘或场景图', 'common', galleryList.length >= 1 || Boolean(m.imageGenerated));
  add('ach.media_ten', 'studio', '绘卷十帧', '本机轻量立绘库累计收藏 10 张及以上作品', 'epic', galleryList.length >= 10);
  add('ach.media_styles_three', 'studio', '百变画风', '在立绘库中使用过 3 种及以上不同画风模板', 'rare', distinctGalleryStyles >= 3);
  add('ach.media_legacy', 'studio', '旧韵收编', '完成 1 次《金河县的精神小妹们》旧配置只读无痛收编', 'rare', Boolean(settings?.legacyAdoptedAt));
  add('ach.pack_first', 'studio', '初装工坊包', '在创意工坊成功安装第 1 个纯数据扩展包', 'common', packList.length >= 1);
  add('ach.pack_three', 'studio', '风物收藏家', '创意工坊同时启用 3 个及以上纯数据扩展包', 'rare', enabledPacks.length >= 3);
  add('ach.pack_export', 'studio', '自制传世包', '通过创意工坊打包导出 1 份自制 .jinhe-pack.json', 'epic', Boolean(m.packExported));
  add('ach.pack_reject', 'studio', '火眼金睛', '安全校验拦截至少 1 次含脚本或注入的违规扩展包', 'rare', Boolean(m.packRejected));

  // === 9. 契书气泡与工具篇（5 项） ===
  add('ach.bubble_seal', 'tools', '朱印落契', '通过统一气泡或抽屉完成至少 1 次落印确认', 'common', Boolean(m.bubbleSealed) || stoneObjs.length >= 1 && bindingList.length >= 1);
  add('ach.bubble_envelope', 'tools', '火漆启封', '拆开至少 1 封跨世火漆信封或未拆密函', 'common', Boolean(m.envelopeOpened));
  add('ach.director_tuned', 'tools', '调音有道', '在导演调音台中调整至少 1 项全局叙事偏好', 'common', directorTuned);
  add('ach.sound_bronze', 'tools', '青铜拟音', '开启金河零大文件 Web Audio 轻拟音反馈', 'common', Boolean(settings?.soundEnabled));
  add('ach.doctor_check', 'tools', '体检达人', '打开诊断医生完成至少 1 次本机边界与性能体检', 'common', Boolean(m.doctorChecked));

  // === 10. 隐藏彩蛋篇（5 项，未解锁前以 ？？？ 遮罩防剧透） ===
  const canUnlockXiheWait = Boolean(visibility.canMentionName && (luanhongUnlocked || settings?.luanhongGlobalUnlocked));
  add('ach.hidden_xihe_wait', 'hidden', '隐·西河等字', '跨世解封之后，于西河旧卷间辨出那位守望千年的故人印记', 'legendary', canUnlockXiheWait, true);
  add('ach.hidden_pawn_ticket', 'hidden', '隐·信诚旧票', '在解封态下推开信诚跨界当铺，查验真实跨世凭条', 'legendary', Boolean(visibility.canMentionName && m.pawnshopVisited), true);
  add('ach.hidden_four_mirrors', 'hidden', '隐·史书四面', '对比检阅同一枚石碑在四重史书失真下的不同叙事', 'epic', Boolean(m.distortionViewed), true);
  add('ach.hidden_zero_token', 'hidden', '隐·零耗真经', '零额外模型请求且拥有 3 枚以上石碑与 1 个跨卡宇宙', 'epic', stoneObjs.length >= 3 && universeList.length >= 1 && (settings?.behavior?.memoryMode || 'cross_era_only') === 'cross_era_only', true);

  // 第 108 项：隐·万世宗师（累计解锁 60+ 成就点亮）
  const preUnlockedCount = rawList.filter((a) => a.unlocked).length;
  add('ach.hidden_grandmaster', 'hidden', '隐·万世宗师', '累计点亮 60 项及以上万世成就，见证金河百世流转', 'legendary', preUnlockedCount >= 60, true);

  // 对未解锁的隐藏彩蛋进行严格 ？？？ 遮罩，绝不提前剧透
  const catalog = rawList.map((a) => {
    if (a.hidden && !a.unlocked) {
      return {
        ...a,
        title: '？？？',
        desc: '隐藏彩蛋：达成特定真实历程后自动显现',
      };
    }
    return a;
  });

  const unlockedCount = catalog.filter((a) => a.unlocked).length;
  const byCategory = ACHIEVEMENT_CATEGORIES.map((cat) => {
    const items = catalog.filter((a) => a.category === cat.id);
    return {
      id: cat.id,
      label: cat.label,
      total: items.length,
      unlocked: items.filter((a) => a.unlocked).length,
    };
  });

  return {
    unlockedCount,
    totalCount: catalog.length,
    percent: catalog.length ? Math.round((unlockedCount / catalog.length) * 100) : 0,
    byCategory,
    list: catalog,
  };
}

/**
 * 生成无人物水墨/宣纸《万世列传》长卷 SVG（纯矢量字符串，支持 Node 与浏览器）
 */
export function buildChronicleScrollSvg({
  stoneRecord = null,
  stones = null,
  chronicles = [],
  allChronicles = null,
  capsules = [],
  exploredCount = 0,
  exploredIds = [],
  allExploredIds = [],
  bindings = [],
  timelineNodes = [],
  universes = [],
  packs = [],
  gallery = [],
  installedCardIds = [],
  settings = null,
  skin = 'paper', // 'paper' (宣纸青绿) | 'dark' (玄墨鎏金)
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  const safeText = (t, max = 120) => scrubLuanhongLeak(sanitizeLoreText(t, max), visibility);

  const stone = stoneRecord?.stone || null;
  const clan = stone ? safeText(stone.clan, 12) : '';
  const sealChar = clan ? clan.slice(0, 2) : '金河';
  const titleText = clan ? `金河${clan}氏 · 万世列传` : '金河宇宙 · 万世留痕长卷';
  const subText = stone
    ? `最高门第：${safeText(stone.peakRank, 20)} ｜ 时间线 ${stone.timelineId}/${stone.branchId} v${stone.revision}`
    : '本机历世实录 · 零人物宣纸纪念长卷';

  const ach = evaluateCrossEraAchievements({
    stones: Array.isArray(stones) ? stones : stoneRecord ? [stoneRecord] : [],
    chronicles,
    allChronicles,
    capsules,
    exploredCount,
    exploredIds,
    allExploredIds,
    bindings,
    timelineNodes,
    universes,
    packs,
    gallery,
    installedCardIds,
    settings,
    cardId,
    campusStage,
    luanhongUnlocked,
  });

  const unlockedAchs = ach.list.filter((a) => a.unlocked);
  const activeChronicles = (chronicles || []).filter((c) => c && !c.voided).slice(0, 4);

  const isDark = skin === 'dark';
  const pal = isDark
    ? {
        bg: '#10161f',
        card: '#182230',
        ink: '#eee6d4',
        muted: '#99a8b8',
        accent: '#d64b42',
        gold: '#d8ab54',
        river: '#2c5c66',
        hill1: '#1d333c',
        hill2: '#26444a',
        line: '#3a4a5c',
      }
    : {
        bg: '#f4ecd9',
        card: '#fbf6ea',
        ink: '#231b15',
        muted: '#695747',
        accent: '#a8241c',
        gold: '#8b6427',
        river: '#7aa9a2',
        hill1: '#9fb495',
        hill2: '#7d9b84',
        line: '#cfc1a3',
      };

  const W = 760;
  let y = 265;
  const sections = [];

  // 板块 1：跨世石碑五格摘要
  if (stone) {
    const lines = [];
    const siteNames = (stone.sites || []).map((s) => `${safeText(s.name, 20)}（${s.state}）`).join('、') || '暂无公开地标';
    lines.push(...wrapLines(`留痕地标：${siteNames}`, 36, 2));
    if (stone.law?.text) {
      lines.push(...wrapLines(`祖宗之法：「${safeText(stone.law.text, 80)}」`, 36, 2));
    }
    if (stone.relic) {
      const trail = (stone.relic.trail || []).map((t) => safeText(t, 28)).join(' → ');
      lines.push(
        ...wrapLines(
          `传世重器：${safeText(stone.relic.owner, 16)}的「${safeText(stone.relic.name, 20)}」（${trail}）`,
          36,
          2,
        ),
      );
    }
    const boxH = 52 + lines.length * 24;
    sections.push({ title: '一、万世石碑公开实录', y, h: boxH, lines });
    y += boxH + 18;
  }

  // 板块 2：金河太史令 · 精选县志卷宗
  if (activeChronicles.length > 0) {
    const lines = [];
    for (const c of activeChronicles) {
      const tag = c.locked ? '【朱印】' : c.tier === 'diary' ? '【起居注】' : '【县志】';
      lines.push(...wrapLines(`${tag}${safeText(c.truthText, 90)}`, 36, 2));
    }
    const boxH = 52 + lines.length * 24;
    sections.push({ title: '二、金河太史令 · 精选卷宗', y, h: boxH, lines });
    y += boxH + 18;
  }

  // 板块 3：跨世成就殿（长卷展示前 12 条已点亮印记，超额折叠汇总以控制卷长）
  const visibleUnlocked = unlockedAchs.slice(0, 12);
  const achLines = visibleUnlocked.length
    ? visibleUnlocked.map((a) => `◆ [${a.rarityLabel}] ${a.title} —— ${a.desc}`)
    : ['尚待启程：刻下第一枚石碑、加锁第一条卷宗或封存时间胶囊即可点亮印记。'];
  if (unlockedAchs.length > 12) {
    achLines.push(`……另有 ${unlockedAchs.length - 12} 项已点亮印记收于万世成就殿。`);
  }
  const achBoxH = 52 + achLines.length * 24;
  sections.push({
    title: `三、跨世成就殿（已点亮 ${ach.unlockedCount} / ${ach.totalCount}）`,
    y,
    h: achBoxH,
    lines: achLines,
  });
  y += achBoxH + 22;

  const H = Math.max(640, y + 66);

  const svgParts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${xmlEsc(titleText)}">`,
    `<rect width="${W}" height="${H}" fill="${pal.bg}"/>`,
    `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="${pal.line}" stroke-width="2" rx="8"/>`,
    `<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="${pal.line}" stroke-width="0.8" stroke-dasharray="6 4" rx="5"/>`,
    // 顶部青绿远山与金水河无人物意象
    `<path d="M22 215 Q140 135 270 185 T520 155 T738 195 L738 238 L22 238 Z" fill="${pal.hill1}" opacity="0.48"/>`,
    `<path d="M22 225 Q185 162 340 202 T610 175 T738 210 L738 238 L22 238 Z" fill="${pal.hill2}" opacity="0.52"/>`,
    `<path d="M22 232 Q200 218 390 232 T738 228" fill="none" stroke="${pal.river}" stroke-width="10" opacity="0.72"/>`,
    // 朱砂方印
    `<rect x="44" y="46" width="54" height="54" rx="6" fill="${pal.accent}"/>`,
    `<rect x="48" y="50" width="46" height="46" rx="4" fill="none" stroke="#fdf4e3" stroke-width="1.3"/>`,
    `<text x="71" y="81" text-anchor="middle" font-family="STKaiti,KaiTi,Songti SC,serif" font-size="22" font-weight="700" fill="#fff8ec">${xmlEsc(sealChar)}</text>`,
    // 标题与副题
    `<text x="116" y="72" font-family="STKaiti,KaiTi,Songti SC,serif" font-size="28" font-weight="700" fill="${pal.ink}">${xmlEsc(titleText)}</text>`,
    `<text x="116" y="100" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="13" fill="${pal.muted}">${xmlEsc(subText)}</text>`,
    `<text x="${W - 44}" y="72" text-anchor="end" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="12" fill="${pal.gold}">金河万世 · 山海同源</text>`,
  ];

  for (const sec of sections) {
    svgParts.push(
      `<rect x="38" y="${sec.y}" width="${W - 76}" height="${sec.h}" rx="7" fill="${pal.card}" stroke="${pal.line}" stroke-width="1"/>`,
    );
    svgParts.push(
      `<text x="56" y="${sec.y + 30}" font-family="STKaiti,KaiTi,Songti SC,serif" font-size="17" font-weight="700" fill="${pal.gold}">${xmlEsc(sec.title)}</text>`,
    );
    sec.lines.forEach((ln, idx) => {
      svgParts.push(
        `<text x="56" y="${sec.y + 56 + idx * 24}" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="13.5" fill="${pal.ink}">${xmlEsc(ln)}</text>`,
      );
    });
  }

  const footerText = stoneRecord?.shortHash
    ? `金河宇宙 · 万世留痕 OS ｜ 石碑校验指纹：${stoneRecord.shortHash} ｜ 纯本地生成（0 Token）`
    : '金河宇宙 · 万世留痕 OS ｜ 纯本地生成（0 Token · 无人物纪念长卷）';

  svgParts.push(
    `<text x="${W / 2}" y="${H - 30}" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="11.5" fill="${pal.muted}">${xmlEsc(footerText)}</text>`,
    '</svg>',
  );

  return {
    svg: svgParts.join('\n'),
    width: W,
    height: H,
    achievements: ach,
  };
}

/**
 * 封装为可离线单独打开的《万世列传》HTML 单页卷轴
 */
export function buildChronicleScrollHtml(params = {}) {
  const { svg } = buildChronicleScrollSvg(params);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>金河宇宙 · 万世列传纪念长卷</title>
<style>
body{margin:0;padding:18px 10px;background:#1a1916;display:flex;justify-content:center;font-family:system-ui,sans-serif}
svg{max-width:100%;height:auto;box-shadow:0 16px 42px rgba(0,0,0,.45);border-radius:8px}
</style>
</head>
<body>
${svg}
</body>
</html>`;
}

/**
 * 浏览器端将无人物长卷 SVG 光栅化为 PNG Blob（移动端低内存失败时回退 SVG Blob）
 */
export async function renderScrollToPngBlob(svgString, width, height) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { ok: false, format: 'svg', blob: null };
  }
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const scale = Math.min(2, globalThis.devicePixelRatio || 1.5);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: true, format: 'svg', blob: svgBlob };
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (pngBlob) return { ok: true, format: 'png', blob: pngBlob };
    return { ok: true, format: 'svg', blob: svgBlob };
  } catch {
    return { ok: true, format: 'svg', blob: svgBlob };
  } finally {
    URL.revokeObjectURL(url);
  }
}
