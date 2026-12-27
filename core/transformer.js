/**
 * 金河宇宙 · 时代转换器与史书四重失真引擎（0 Token 本地确定性生成）
 *
 * 原则：
 * 1. 只消费石碑中真实存在的事实，绝不凭空编造未修建的宗祠、桥梁或血缘；
 * 2. 同轴正史提供四重失真版本（真相原档 / 官修美颜正史 / 敌家黑料 / 市井野史）；
 * 3. 跨轴（如修真/航海/邪教）仅在显式授权后，按旧物主题生成合法剧情线索，绝不越权发放装备。
 */

import { sanitizeLoreText } from './protocol_v1.js';
import { ANCHOR_CLASSES, evaluateInheritancePolicy, getCardMeta } from './registry.js';

function inferAnchorClass(site) {
  const hay = `${site.id || ''} ${site.name || ''} ${site.kind || ''}`.toLowerCase();
  if (site.kind === 'bridge' || site.kind === 'wharf' || hay.includes('xihe') || hay.includes('西河')) {
    return 'ferry';
  }
  if (site.kind === 'school' || hay.includes('书院') || hay.includes('义学') || hay.includes('学')) {
    return 'academy';
  }
  if (hay.includes('金水湾') || hay.includes('bay')) return 'bay';
  if (hay.includes('南岗') || hay.includes('岭')) return 'hill';
  if (hay.includes('金水河') || hay.includes('river')) return 'river';
  return 'street';
}

/**
 * 为一条古代事实生成四重史书失真版本（供《历史长卷》面板阅读与按需择一注入）
 */
export function buildHistoricalDistortions(stone) {
  const clan = sanitizeLoreText(stone.clan, 12);
  const rank = sanitizeLoreText(stone.peakRank, 20);
  const items = [];

  for (const site of stone.sites || []) {
    const sName = sanitizeLoreText(site.name, 28);
    if (site.kind === 'bridge' && site.state === 'built') {
      items.push({
        entityId: site.id,
        title: `${clan}氏修${sName}`,
        truth: `旧谱实录：${clan}氏曾于${rank}年间出资修建${sName}。`,
        official: `县志正史：${clan}氏先贤慷慨解囊，筑${sName}济渡两岸，至今列为金河旧迹。`,
        rival: `敌家旧帖：有人翻旧账称当年${clan}氏修桥实为垄断西河渡口码头税权。`,
        folklore: `市井野史：老一辈传闻${sName}东头石狮下压着当年开族家主的旧账本与镇河铜钱。`,
      });
    } else if (site.kind === 'school' && site.state === 'built') {
      items.push({
        entityId: site.id,
        title: `${clan}氏兴办${sName}`,
        truth: `旧谱实录：${clan}氏曾设${sName}，资助族内外子弟读书。`,
        official: `校史档案：金河文教渊源可溯至旧日${sName}，馆藏尚留匾额拓片。`,
        rival: `敌家旧帖：外姓落榜生私下议论，当年义学好师资终究偏着${clan}氏自家子弟。`,
        folklore: `市井野史：老街坊说考前摸一摸当年${sName}留下的旧青石台阶，能沾一分文运。`,
      });
    } else if (site.kind === 'hall' && site.state === 'built') {
      items.push({
        entityId: site.id,
        title: `${clan}氏宗祠「${sName}」`,
        truth: `旧谱实录：${clan}氏立${sName}为祭祖议事之所。`,
        official: `地方文保：老城遗留${sName}旧址，记录着金河昔日大族兴衰。`,
        rival: `敌家旧帖：坊间传当年宗祠气派过甚，占过邻巷两户旧宅地基。`,
        folklore: `市井野史：雨夜经过旧祠门廊，总有人说听见里头算盘声响。`,
      });
    }
  }

  if (stone.relic) {
    const rName = sanitizeLoreText(stone.relic.name, 28);
    const owner = sanitizeLoreText(stone.relic.owner, 24);
    const trail = (stone.relic.trail || []).map((t) => sanitizeLoreText(t, 48)).join('、');
    items.push({
      entityId: stone.relic.id,
      title: `传世物 · ${owner}的${rName}`,
      truth: `物主${owner}，现状「${stone.relic.state}」，公开流转：${trail}。`,
      official: `博物馆/藏家录：金河旧物${rName}，传为${clan}氏发迹见证，工艺古朴。`,
      rival: `古玩市闲话：倒腾旧货的贩子嘀咕，这物件早年进过当铺，未必真如传闻那般风光。`,
      folklore: `夜谈异闻：听说${rName}背面刻着当年一段没写进正史的旧约。`,
    });
  }

  if (stone.law) {
    const lawText = sanitizeLoreText(stone.law.text, 80);
    items.push({
      entityId: stone.law.id,
      title: `${clan}氏祖训`,
      truth: `原载家法：「${lawText}」`,
      official: `地方风俗志：金河昔日${clan}氏以「${lawText}」治家，至今被老辈引用。`,
      rival: `茶馆讥评：规矩立得好听，传到后代有几个真按祖宗的话办的？`,
      folklore: `市井传言：当年写下这条家法的人，自己晚年也差点被后人拿这句话顶回来。`,
    });
  }

  return items;
}

/**
 * 跨轴物件主题映射（仅在跨世界线显式授权时生成剧情线索，不直接发放数值装备）
 */
function buildCrossAxisRelicClue(stone, targetMeta) {
  if (!stone.relic) return null;
  const rName = sanitizeLoreText(stone.relic.name, 28);
  const owner = sanitizeLoreText(stone.relic.owner, 24);
  const trail = (stone.relic.trail || []).map((t) => sanitizeLoreText(t, 48)).join('，');

  const axisFlavor = {
    maritime: `海港异闻：老船工传说曾有一枚「${rName}」（旧主${owner}，${trail}），被视作守诺不负的镇船信物。`,
    wuxia_xianxia: `尘缘异闻：典籍残页载有一枚「${rName}」（原属${owner}，${trail}），江湖/宗门中偶有人借此问心。`,
    occult: `旧档怪谈：一份来历不明的典当抄本夹着「${rName}」的素描，落款写着${owner}与「${trail}」。`,
    shelter: `地下档案：封存旧箱里留着一张标注「${rName}·原主${owner}」的泛黄照片，背面记着：${trail}。`,
    meta: `万界源档：${sanitizeLoreText(stone.clan, 12)}氏世界线留痕物件「${rName}」（原主${owner}，现状${sanitizeLoreText(stone.relic.state, 16)}，${trail}）。`,
  };

  return {
    ruleId: `cross_axis.relic.${targetMeta.axis}.v1`,
    type: 'relic_clue',
    entityId: stone.relic.id,
    anchorClass: 'street',
    sourceLabel: `平行异闻 · ${sanitizeLoreText(stone.clan, 12)}氏旧档`,
    text: axisFlavor[targetMeta.axis] || axisFlavor.meta,
    canBePhysicalItem: false,
  };
}

/**
 * 将一枚石碑按目标卡片规则转换为候选地点与传世物线索（纯函数，无副作用）
 */
export function resolveStoneForCard(stone, targetCardId, { allowCrossAxis = false } = {}) {
  const targetMeta = getCardMeta(targetCardId);
  if (!stone || !targetMeta) {
    return { allowed: false, policy: { allowed: false, reason: 'UNKNOWN_CARD' }, sites: [], relics: [], lawClue: null };
  }

  const policy = evaluateInheritancePolicy(stone.source?.cardId, targetCardId, { allowCrossAxis });
  if (!policy.allowed) {
    return { allowed: false, policy, sites: [], relics: [], lawClue: null };
  }

  const clan = sanitizeLoreText(stone.clan, 12);
  const sites = [];
  const relics = [];
  let lawClue = null;

  // 跨轴模式：仅输出经抽象转化的主题异闻线索，不直接套用同轴地理
  if (policy.mode === 'cross_axis_motif') {
    const relicClue = buildCrossAxisRelicClue(stone, targetMeta);
    if (relicClue) relics.push(relicClue);
    return { allowed: true, policy, sites, relics, lawClue };
  }

  // 同轴正史 / 万界中枢
  for (const site of stone.sites || []) {
    const sName = sanitizeLoreText(site.name, 28);
    const anchorClass = inferAnchorClass(site);
    const anchor = ANCHOR_CLASSES[anchorClass];

    const isModernSource = stone?.source?.era === 'modern';
    if (targetCardId === 'jinhe.modern.county') {
      if (isModernSource) {
        sites.push({
          ruleId: 'county.modern.peer.v1',
          entityId: site.id,
          anchorClass,
          modernPlaceIds: anchor.modernIds,
          keywords: [...anchor.keywords, sName, clan],
          sourceLabel: `同城档案 · ${clan}记录`,
          text: `同城公开记录提及「${sName}」（来源：${clan}，状态：${site.state}），可作现代街区背景参考。`,
        });
      } else if (site.kind === 'bridge' && site.state === 'built') {
        const lawSuffix = stone.law
          ? `底座背面隐约可见半行旧刻：「${sanitizeLoreText(stone.law.text, 30)}」。`
          : '';
        sites.push({
          ruleId: 'county.xihe.bridge.v1',
          entityId: site.id,
          anchorClass,
          modernPlaceIds: anchor.modernIds,
          keywords: [...anchor.keywords, sName, `${clan}氏`],
          sourceLabel: `地方志 · ${clan}氏石碑`,
          text: `西河老桥栏新换过，东头旧石狮仍刻着「${clan}」字，地方志载昔年${clan}氏出资建${sName}。${lawSuffix}`,
        });
      } else if (site.kind === 'hall' && site.state === 'built') {
        sites.push({
          ruleId: 'county.clan.hall.v1',
          entityId: site.id,
          anchorClass,
          modernPlaceIds: anchor.modernIds,
          keywords: [...anchor.keywords, sName, '宗祠', `${clan}氏`],
          sourceLabel: `街区档案 · ${clan}氏石碑`,
          text: `老城区街区档案记有「${sName}」旧址，为昔年${clan}氏所立，未记今世后人住址。`,
        });
      } else {
        sites.push({
          ruleId: 'county.site.record.v1',
          entityId: site.id,
          anchorClass,
          modernPlaceIds: anchor.modernIds,
          keywords: [...anchor.keywords, sName],
          sourceLabel: `县志简录 · ${clan}氏石碑`,
          text: `县志提过旧金河曾有「${sName}」（现状记载：${site.state}），与${clan}氏有关。`,
        });
      }
    } else if (targetCardId === 'jinhe.modern.campus') {
      if (site.kind === 'school' && site.state === 'built') {
        sites.push({
          ruleId: 'campus.history.school.v1',
          entityId: site.id,
          anchorClass: 'academy',
          modernPlaceIds: ANCHOR_CLASSES.academy.modernIds,
          keywords: [...ANCHOR_CLASSES.academy.keywords, sName, isModernSource ? clan : `${clan}氏`],
          sourceLabel: isModernSource ? `同城文教 · ${clan}记录` : `校史展陈 · ${clan}氏石碑`,
          text: isModernSource
            ? `金河同城资料提及「${sName}」（${clan}记录），可作校园文教参考。`
            : `金河图书馆校史展提及旧日${clan}氏曾办「${sName}」，作为地方文教旧闻陈列，未断言直接前身关系。`,
        });
      } else if (isModernSource && site.state === 'built') {
        sites.push({
          ruleId: 'campus.modern.peer.v1',
          entityId: site.id,
          anchorClass,
          modernPlaceIds: anchor.modernIds,
          keywords: [...anchor.keywords, sName, clan],
          sourceLabel: `同城风闻 · ${clan}记录`,
          text: `同城现代记录提及金河地标「${sName}」（来源：${clan}），仅作校外背景风闻参考。`,
        });
      }
    } else if (targetCardId === 'jinhe.modern.carnation') {
      sites.push({
        ruleId: isModernSource ? 'carnation.modern.peer.v1' : 'carnation.district.note.v1',
        entityId: site.id,
        anchorClass,
        modernPlaceIds: anchor.modernIds,
        keywords: [...anchor.keywords, sName],
        sourceLabel: isModernSource ? `同城档案 · ${clan}记录` : `旧城掌故 · ${clan}氏石碑`,
        text: isModernSource
          ? `金河同城公开记录提及「${sName}」（来源：${clan}），仅作现代街区公开背景。`
          : `老街掌故提及旧日${clan}氏与「${sName}」渊源，仅作公开街区背景。`,
      });
    } else if (targetCardId === 'jinhe.wasteland.torch' || targetMeta.axis === 'meta') {
      sites.push({
        ruleId: 'torch.ruin.trace.v1',
        entityId: site.id,
        anchorClass,
        modernPlaceIds: anchor.modernIds,
        keywords: [...anchor.keywords, sName, '旧金河', '残碑', '残桥'],
        sourceLabel: `废墟残刻 · ${clan}氏旧史`,
        text: `旧金河残存石基上尚辨得出「${sName}」与「${clan}」字迹，早已风化半截。`,
      });
    }
  }

  // 传世物转换（严格校验 state：destroyed/lost 不生成实物商品候选，仅生成文献/残片线索）
  if (stone.relic) {
    const rName = sanitizeLoreText(stone.relic.name, 28);
    const owner = sanitizeLoreText(stone.relic.owner, 24);
    const trail = (stone.relic.trail || []).map((t) => sanitizeLoreText(t, 48)).join('、');
    const canBePhysical = stone.relic.state === 'kept' || stone.relic.state === 'transferred';

    if (targetCardId === 'jinhe.wasteland.torch' || targetMeta.axis === 'meta') {
      relics.push({
        ruleId: 'torch.relic.clue.v1',
        entityId: stone.relic.id,
        anchorClass: 'street',
        keywords: ['黑市', '旧物', '血月', '游商', '绯鸢', '银簪', '船契', rName, owner],
        sourceLabel: `旧纪元遗物线索 · ${clan}氏石碑`,
        canBePhysicalItem: canBePhysical,
        state: stone.relic.state,
        text: canBePhysical
          ? `黑市传闻流出百年前旧物「${rName}」（原主${owner}，流转记：${trail}），实货须经本镇交易结算核验。`
          : `旧档仅见「${rName}」（原主${owner}，${trail}）的残缺凭条记载，原件已${stone.relic.state === 'destroyed' ? '毁损' : '下落不明'}。`,
      });
    } else if (targetMeta.era === 'modern') {
      relics.push({
        ruleId: 'modern.relic.clue.v1',
        entityId: stone.relic.id,
        anchorClass: 'street',
        keywords: ['典当', '信诚', '旧物', '博物馆', '银簪', '船契', rName, owner],
        sourceLabel: `民间收藏录 · ${clan}氏石碑`,
        canBePhysicalItem: canBePhysical,
        state: stone.relic.state,
        text: `旧货行与地方志提及${clan}氏传世「${rName}」（史载原主${owner}：${trail}），仅作考据线索。`,
      });
    }
  }

  if (stone.law) {
    const lawText = sanitizeLoreText(stone.law.text, 80);
    lawClue = {
      ruleId: 'common.law.memory.v1',
      entityId: stone.law.id,
      keywords: ['祖训', '家法', '宗祠', '赈灾', `${clan}氏`],
      sourceLabel: `旧碑家法 · ${clan}氏`,
      text: `旧碑记载${clan}氏昔年立有家法「${lawText}」（仅供史料背景参考，不具强制规则效力）。`,
    };
  }

  // 扩展跨世遗物列表（relics[]）
  if (Array.isArray(stone.relics)) {
    for (const rel of stone.relics.slice(0, 30)) {
      if (!rel?.name) continue;
      const rName = sanitizeLoreText(rel.name, 28);
      const rOwner = sanitizeLoreText(rel.owner || clan, 24);
      const rNote = sanitizeLoreText(rel.note || '', 80);
      relics.push({
        ruleId: 'extended.relic.clue.v1',
        entityId: rel.id || `relic.${rName}`,
        anchorClass: 'street',
        keywords: ['旧物', '遗物', '黑市', '收藏', rName, rOwner],
        sourceLabel: `传世旧物 · ${clan}`,
        canBePhysicalItem: rel.state !== 'destroyed' && rel.state !== 'lost',
        state: rel.state || 'kept',
        text: `旧纪元留存「${rName}」（原主${rOwner}${rNote ? '，' + rNote : ''}）。`,
      });
    }
  }

  // 扩展人物、事件、资产与自由纪事（figures / events / assets / summary）
  const figures = Array.isArray(stone.figures)
    ? stone.figures.filter(f => f?.name).slice(0, 40).map(f => ({
        name: sanitizeLoreText(f.name, 24),
        role: sanitizeLoreText(f.role || '', 28),
        relation: sanitizeLoreText(f.relation || '', 28),
        note: sanitizeLoreText(f.note || '', 80),
      }))
    : [];
  const events = Array.isArray(stone.events)
    ? stone.events.filter(e => e?.text).slice(0, 50).map(e => ({
        title: sanitizeLoreText(e.title || '', 32),
        text: sanitizeLoreText(e.text, 120),
        time: sanitizeLoreText(e.time || '', 24),
      }))
    : [];
  const assets = stone.assets ? sanitizeLoreText(stone.assets, 500) : '';
  const summary = stone.summary ? sanitizeLoreText(stone.summary, 1000) : '';

  return { allowed: true, policy, sites, relics, lawClue, figures, events, assets, summary };
}
