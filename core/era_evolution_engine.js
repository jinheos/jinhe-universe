/**
 * 金河宇宙 OS v5.0「万世流芳」· 史志采集与岁月推演引擎（Era Evolution Engine）
 *
 * 职责：
 * 1. 「封存此生」候选采集器：只读汇聚太史令 memory_vault、随身手账、MVU 快照与石碑，默认排除私密/暗室内容；
 * 2. 构造受 6 条硬约束保护的副模型 Prompt（默认不人为截断字数与条目数）；
 * 3. 严格 JSON 解析与二次安全清洗（断链/坏 JSON 绝不抛出未捕获异常，由调用方提示切本地兜底或手动重试）；
 * 4. 计算宇宙时代定史锁定键。
 *
 * 硬红线：纯浏览器 ESM，严禁动态 HTML 注入、动态代码求值或 Node 模块依赖。
 */

import {
  ANNALS_CATEGORIES,
  buildDeterministicEraCanon,
  computeBehaviorWeights,
  DIRECTION_PRESETS,
  FAMILY_OUTCOMES,
  FORBIDDEN_SEAL_CARDS,
  MAX_AUTHOR_NOTE_CHARS,
  normalizeChronicleSeal,
  publicSealSummary,
  relicDetail,
  normalizeEraEvolutionCanon,
  resolveDirectionPreset,
  sanitizeAnnalsText,
} from './annals_schema.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const MAX_MODEL_INPUT_CHARS = Infinity;

function isPrivateRecord(rec) {
  if (!rec || typeof rec !== 'object') return false;
  if (rec.isPrivate === true || rec.private === true) return true;
  const vis = String(rec.visibility || rec.scope || rec.privacy || '').toLowerCase();
  if (vis === 'private' || vis === 'secret' || vis === 'dark_visit' || vis === 'excluded') return true;
  const src = String(rec.source || rec.kind || rec.category || '').toLowerCase();
  if (src.includes('private_visit') || src.includes('dark') || src.includes('secret')) return true;
  return false;
}

export function computeCanonKey(universeId, targetEra, sourceSealSha256 = '') {
  const uid = sanitizeAnnalsText(universeId || 'univ_default', 48).replace(/[^a-zA-Z0-9._-]/g, '_') || 'univ_default';
  const era = ['ancient', 'modern', 'wasteland'].includes(targetEra) ? targetEra : 'modern';
  const shortHash = String(sourceSealSha256 || 'local0000000').replace(/[^a-f0-9]/gi, '').slice(0, 12) || 'local0000000';
  return `${uid}::${era}::${shortHash}`;
}

export function computeUniverseEraLockKey(universeId, targetEra) {
  const uid = sanitizeAnnalsText(universeId || 'univ_default', 48).replace(/[^a-zA-Z0-9._-]/g, '_') || 'univ_default';
  const era = ['ancient', 'modern', 'wasteland'].includes(targetEra) ? targetEra : 'modern';
  return `${uid}::${era}`;
}

/**
 * 「封存此生」候选事实采集器（只读汇聚，绝不修改原存档）
 */
export function collectSealCandidates({
  cardId = 'generic',
  chatKey = '',
  branchKey = '',
  era = 'ancient',
  universeId = 'univ_default',
  timelineId = 'w.main',
  branchId = 'b.main',
  protagonistName = '',
  spanLabel = '',
  vault = null,
  journalEntries = [],
  mvuStat = null,
  stoneRecord = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  const luanhongSealed = cardId === 'jinhe.modern.campus' && !visibility.canMentionName;

  const annals = {
    clans: [],
    figures: [],
    places: [],
    relics: [],
    businesses: [],
    customs: [],
    events: [],
    slices: [],
  };

  const signals = {
    educationFocus: 0,
    publicWorksCount: 0,
    descendantBreadth: 0,
    courtEntanglement: 0,
    overseasTrade: 0,
    commercialScale: 0,
  };

  // 1. 从 MVU 状态提取家族/主角/产业/建筑/传世重器/家法基础线索（只读，同时兼容《祖宗在上》真实 schema 与旧测试结构）
  let detectedProtagonist = protagonistName;
  const barredItems = new Set();
  const barredEvents = new Set();
  const recordedEvents = new Set();
  const publicEvents = [];
  if (mvuStat && typeof mvuStat === 'object') {
    const clanObj = mvuStat.家族 || mvuStat.clan || mvuStat.宗族 || null;
    if (clanObj && typeof clanObj === 'object') {
      const cName = clanObj.族姓 || clanObj.姓氏 || clanObj.名号 || clanObj.名称 || clanObj.name || '';
      const ancestorName = String(clanObj.始祖名 || '').trim();
      if (!detectedProtagonist && ancestorName && ancestorName !== '未定') detectedProtagonist = ancestorName;
      const rankLabel = String(clanObj.最高门第 || clanObj.门第名称 || clanObj.门第 || clanObj.分支 || '');
      const ethos = clanObj.八大家风 && typeof clanObj.八大家风 === 'object'
        ? Object.entries(clanObj.八大家风).filter(([, v]) => Number(v) > 0).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 3).map(([k]) => k).join('、')
        : '';
      const rep = clanObj.声望维度 && typeof clanObj.声望维度 === 'object' ? clanObj.声望维度 : null;
      if (cName && String(cName).trim() !== '未定') {
        const repNote = rep
          ? `文望${Number(rep.文望 || 0)}·官势${Number(rep.官势 || 0)}·清誉${Number(rep.清誉 || 0)}·人心${Number(rep.人心 || 0)}`
          : '';
        annals.clans.push({
          id: 'clan_mvu_01',
          name: `${String(cName).replace(/氏$/, '')}氏`,
          motto: String(clanObj.家训 || clanObj.祖训 || ethos || ''),
          branchHint: rankLabel,
          note: String(clanObj.简介 || repNote || clanObj.声望 || '本局起家门第'),
          visibility: 'public',
        });
      }
      if (Number(clanObj.子嗣数 || clanObj.族人数 || 0) > 2) signals.descendantBreadth = Math.min(10, signals.descendantBreadth + 2);
      if (Number(clanObj.文教 || clanObj.书院 || 0) > 0 || Number(rep?.文望 || 0) > 0) signals.educationFocus = Math.min(10, signals.educationFocus + 2);
      if (Number(clanObj.朝堂 || clanObj.官阶 || 0) > 0 || Number(rep?.官势 || 0) > 0) signals.courtEntanglement = Math.min(10, signals.courtEntanglement + 2);
      if (Number(clanObj.海贸 || clanObj.商路 || 0) > 0) signals.overseasTrade = Math.min(10, signals.overseasTrade + 2);
      if (Number(rep?.人心 || 0) > 0 || Number(rep?.清誉 || 0) > 0) signals.publicWorksCount = Math.min(10, signals.publicWorksCount + 1);
    }
    const proObj = mvuStat.主角 || mvuStat.玩家 || mvuStat.protagonist || null;
    if (!detectedProtagonist && proObj && typeof proObj === 'object') {
      detectedProtagonist = String(proObj.姓名 || proObj.名字 || proObj.name || '');
    }
    const lineageObj = mvuStat.宗谱与门庭 && typeof mvuStat.宗谱与门庭 === 'object' ? mvuStat.宗谱与门庭 : null;
    const childrenRaw = lineageObj?.子嗣;
    const childrenList = Array.isArray(childrenRaw) ? childrenRaw : (childrenRaw && typeof childrenRaw === 'object' ? Object.values(childrenRaw) : []);
    if (childrenList.length > 0) {
      signals.descendantBreadth = Math.min(10, signals.descendantBreadth + Math.min(4, childrenList.length));
      childrenList.forEach((ch, idx) => {
        if (!ch || typeof ch !== 'object' || isPrivateRecord(ch) || ch.可公开刻碑 === false) return;
        const name = String(ch.姓名 || ch.名字 || ch.name || '').trim();
        if (!name) return;
        annals.figures.push({
          id: `fig_mvu_ch_${idx + 1}`,
          name,
          role: String(ch.称谓 || ch.行第 || ch.身份 || '宗族子嗣'),
          note: String(ch.生平 || ch.备注 || ch.去向 || ''),
          visibility: 'public',
        });
      });
    }
    const fortuneObj = mvuStat.家业与命运 && typeof mvuStat.家业与命运 === 'object' ? mvuStat.家业与命运 : null;
    const coreBiz = fortuneObj?.核心产业;
    if (coreBiz && typeof coreBiz === 'object') {
      const entries = Array.isArray(coreBiz) ? coreBiz.map((v, i) => [v?.名称 || v?.name || `biz_${i}`, v]) : Object.entries(coreBiz);
      entries.forEach(([k, s], idx) => {
        if (!s || isPrivateRecord(s) || s.可公开刻碑 === false) return;
        const name = typeof s === 'string' ? s : String(s.名称 || s.name || k || '').trim();
        if (!name) return;
        const scale = Number(s?.规模等级 || s?.等级 || 1);
        annals.businesses.push({
          id: `biz_mvu_core_${idx + 1}`,
          name,
          sector: typeof s === 'object' ? String(s.行业 || s.类型 || s.sector || '核心产业') : '核心产业',
          note: typeof s === 'object' ? String(s.备注 || (scale > 0 ? `规模等级 ${scale}` : '')) : '',
          visibility: 'public',
        });
        signals.commercialScale = Math.min(10, signals.commercialScale + Math.max(1, Math.min(3, Math.round(scale || 1))));
        if (/(海贸|漕运|洋行|商船|外贸)/.test(name)) signals.overseasTrade = Math.min(10, signals.overseasTrade + 2);
      });
    }
    const assetsRaw = fortuneObj?.重要资产;
    const assetsList = Array.isArray(assetsRaw) ? assetsRaw : (assetsRaw && typeof assetsRaw === 'object' ? Object.values(assetsRaw) : []);
    assetsList.forEach((a, idx) => {
      if (!a || typeof a !== 'object') return;
      const name = String(a.名称 || a.name || '').trim();
      if (isPrivateRecord(a) || a.可公开刻碑 === false || a.权属类型 === '私产') {
        barredItems.add(name);
        return;
      }
      if (!name) return;
      annals.businesses.push({
        id: `biz_mvu_asset_${idx + 1}`,
        name,
        sector: String(a.权属类型 || a.类型 || '重要资产'),
        note: String(a.备注 || a.说明 || ''),
        visibility: 'public',
      });
      signals.commercialScale = Math.min(10, signals.commercialScale + 1);
    });
    const shops = mvuStat.产业 || mvuStat.商铺 || mvuStat.businesses || null;
    if (Array.isArray(shops)) {
      shops.forEach((s, idx) => {
        if (isPrivateRecord(s) || s?.可公开刻碑 === false) return;
        const name = typeof s === 'string' ? s : (s?.名称 || s?.name || '');
        if (!name) return;
        annals.businesses.push({
          id: `biz_mvu_${idx + 1}`,
          name,
          sector: typeof s === 'object' ? String(s?.行业 || s?.sector || '地方产业') : '地方产业',
          note: typeof s === 'object' ? String(s?.备注 || s?.note || '') : '',
          visibility: 'public',
        });
        signals.commercialScale = Math.min(10, signals.commercialScale + 1);
      });
    }
    const estateObj = mvuStat.府邸与营造 && typeof mvuStat.府邸与营造 === 'object' ? mvuStat.府邸与营造 : null;
    const rawBuildings = estateObj?.建筑名册 || mvuStat.地标与营造 || null;
    const buildingList = Array.isArray(rawBuildings) ? rawBuildings : (rawBuildings && typeof rawBuildings === 'object' ? Object.values(rawBuildings) : []);
    buildingList.forEach((b, idx) => {
      if (!b || typeof b !== 'object' || isPrivateRecord(b) || b.可公开刻碑 === false) return;
      const name = String(b.名称 || b.建筑名 || b.name || '').trim();
      if (!name) return;
      annals.places.push({
        id: `plc_mvu_${idx + 1}`,
        name,
        kind: String(b.类型 || b.kind || 'landmark'),
        state: String(b.状态 || b.state || 'built'),
        note: String(b.说明 || b.备注 || b.note || ''),
        visibility: 'public',
      });
      if (/(书院|学堂|义塾|学校)/.test(name)) signals.educationFocus = Math.min(10, signals.educationFocus + 2);
      if (/(桥|堤|仓|亭|庙|渠|路|祠)/.test(name)) signals.publicWorksCount = Math.min(10, signals.publicWorksCount + 2);
    });
    const lawsRaw = mvuStat.万世家乘?.已落印家法 || null;
    const lawsList = Array.isArray(lawsRaw) ? lawsRaw : (lawsRaw && typeof lawsRaw === 'object' ? Object.values(lawsRaw) : []);
    lawsList.forEach((law, idx) => {
      if (!law || isPrivateRecord(law) || law?.可公开刻碑 === false) return;
      const text = typeof law === 'string' ? law : String(law.原文 || law.条文 || law.内容 || law.text || law.note || '').trim();
      const title = typeof law === 'object' ? String(law.标题 || law.名称 || law.title || '已落印家法').trim() : '已落印家法';
      if (!text) return;
      annals.customs.push({
        id: `cus_mvu_law_${idx + 1}`,
        title,
        note: text,
        visibility: 'public',
      });
    });
    for (const ev of Object.values(mvuStat.春秋大事录?.已提交大事 || {})) {
      const title = String(ev?.标题 || '').trim();
      if (!title) continue;
      if (ev.可公开刻碑 !== true || ev.知情范围 !== 'public' || isPrivateRecord(ev)) {
        barredEvents.add(title);
        continue;
      }
      publicEvents.push({ title, detail: ev.经过, timeLabel: ev.日期 });
    }
    const heirloomsRaw = mvuStat.传世重器 || null;
    const heirloomsList = Array.isArray(heirloomsRaw) ? heirloomsRaw : (heirloomsRaw && typeof heirloomsRaw === 'object' ? Object.values(heirloomsRaw) : []);
    heirloomsList.forEach((h, idx) => {
      if (!h || typeof h !== 'object') return;
      const name = String(h.名称 || h.器物名 || h.name || '').trim();
      if (isPrivateRecord(h) || h.可公开刻碑 === false || h.物主已授权刻碑 === false ||
          (h.权属类型 === '私产' && h.物主已授权刻碑 !== true)) {
        barredItems.add(name);
        return;
      }
      if (!name) return;
      annals.relics.push({
        id: `rel_mvu_${idx + 1}`,
        name,
        owner: String(h.物主 || h.持有人 || detectedProtagonist || ''),
        storageCondition: String(h.保存方式 || h.存放处 || h.storageCondition || ''),
        inscription: String(h.铭文 || h.来历 || h.备注 || ''),
        provenance: Array.isArray(h.流转轨迹) ? h.流转轨迹.join(' → ') : '',
        state: String(h.状态 || h.state || 'kept'),
        visibility: 'public',
      });
    });
  }

  // 2. 从太史令 memory_vault 只读抽取公开人物、地点、事件、器物（兼容 characters/actors、world/places）
  if (publicEvents.length || (vault && typeof vault === 'object')) {
    vault = vault || {};
    const rawActors = [
      ...(Array.isArray(vault.characters) ? vault.characters : Object.values(vault.characters || {})),
      ...(Array.isArray(vault.actors) ? vault.actors : Object.values(vault.actors || {})),
    ];
    const seenFig = new Set(annals.figures.map((f) => f.name));
    for (let i = 0; i < rawActors.length; i += 1) {
      const a = rawActors[i];
      if (!a || isPrivateRecord(a)) continue;
      const name = String(a.name || a.title || '').trim();
      if (!name || seenFig.has(name)) continue;
      seenFig.add(name);
      annals.figures.push({
        id: `fig_v_${i + 1}`,
        name,
        role: String(a.role || a.relation || a.identity || '故人'),
        note: String(a.summary || a.note || a.impression || ''),
        visibility: 'public',
      });
    }

    const rawPlaces = [
      ...(Array.isArray(vault.world) ? vault.world : Object.values(vault.world || {})),
      ...(Array.isArray(vault.places) ? vault.places : Object.values(vault.places || {})),
    ];
    const seenPlace = new Set(annals.places.map((p) => p.name));
    for (let i = 0; i < rawPlaces.length; i += 1) {
      const p = rawPlaces[i];
      if (!p || isPrivateRecord(p)) continue;
      const name = String(p.name || p.title || p.place || p.topic || '').trim();
      if (!name || seenPlace.has(name)) continue;
      seenPlace.add(name);
      annals.places.push({
        id: `plc_v_${i + 1}`,
        name,
        kind: String(p.kind || p.category || 'landmark'),
        state: String(p.state || 'visited'),
        note: String(p.summary || p.note || p.detail || p.impact || p.state || ''),
        visibility: 'public',
      });
      if (/(书院|学堂|义塾|学校)/.test(name)) signals.educationFocus = Math.min(10, signals.educationFocus + 2);
      if (/(桥|堤|仓|亭|庙|渠|路)/.test(name)) signals.publicWorksCount = Math.min(10, signals.publicWorksCount + 2);
    }

    const events = [...publicEvents, ...Object.values(vault.events || {})];
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (!ev || isPrivateRecord(ev)) continue;
      const title = String(ev.title || ev.summary || '').trim();
      const text = String(ev.text || ev.detail || ev.summary || '').trim();
      if ((!title && !text) || barredEvents.has(title)) continue;
      const eventKey = JSON.stringify([title, text, ev.timeLabel || ev.time || ev.floorLabel || '']);
      if (recordedEvents.has(eventKey)) continue;
      recordedEvents.add(eventKey);
      if (ev.place) {
        const pName = String(ev.place).trim();
        if (pName && !seenPlace.has(pName)) {
          seenPlace.add(pName);
          annals.places.push({
            id: `plc_ev_${i + 1}`,
            name: pName,
            kind: 'landmark',
            state: 'visited',
            note: '',
            visibility: 'public',
          });
        }
      }
      annals.events.push({
        id: `evt_v_${i + 1}`,
        title: title || '本局纪事',
        time: String(ev.timeLabel || ev.time || ev.floorLabel || ''),
        text,
        visibility: 'public',
      });
      const blob = `${title} ${text}`;
      if (/(赈灾|放粮|修桥|义诊|捐建)/.test(blob)) signals.publicWorksCount = Math.min(10, signals.publicWorksCount + 2);
      if (/(科考|书院|藏书|办学|授课)/.test(blob)) signals.educationFocus = Math.min(10, signals.educationFocus + 2);
      if (/(朝廷|圣旨|入仕|弹劾|封爵)/.test(blob)) signals.courtEntanglement = Math.min(10, signals.courtEntanglement + 2);
      if (/(出海|洋行|外贸|漕运|商队)/.test(blob)) signals.overseasTrade = Math.min(10, signals.overseasTrade + 2);
      if (/(开店|商号|营收|奶茶|夜市|酒楼)/.test(blob)) signals.commercialScale = Math.min(10, signals.commercialScale + 1);
    }

    const items = Array.isArray(vault.items) ? vault.items : Object.values(vault.items || {});
    const seenRelic = new Set(annals.relics.map((r) => r.name));
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (!it || isPrivateRecord(it)) continue;
      const name = String(it.name || it.title || '').trim();
      if (!name || seenRelic.has(name) || barredItems.has(name)) continue;
      seenRelic.add(name);
      annals.relics.push({
        id: `rel_v_${i + 1}`,
        name,
        owner: String(it.holder || it.owner || detectedProtagonist || ''),
        storageCondition: String(it.storageCondition || it.location || ''),
        provenance: String(it.provenance || ''),
        inscription: String(it.inscription || it.note || it.effect || ''),
        state: String(it.state || 'kept'),
        visibility: 'public',
      });
    }
  }

  // 3. 从随身手账提取《浮生录》候选（严格过滤私密条、跨卡/跨存档条与禁封卡条）
  if (Array.isArray(journalEntries)) {
    for (let i = 0; i < journalEntries.length; i += 1) {
      const j = journalEntries[i];
      if (!j || isPrivateRecord(j)) continue;
      if (j.cardId && FORBIDDEN_SEAL_CARDS.includes(j.cardId)) continue;
      if (j.cardId && cardId && cardId !== 'generic' && j.cardId !== cardId) continue;
      if (j.chatKey && chatKey && j.chatKey !== chatKey) continue;
      if (branchKey && (j.branchKey || 'b.main') !== branchKey) continue;
      const excerpt = String(j.quote || j.excerpt || j.text || j.note || '').trim();
      const title = String(j.title || j.label || '').trim();
      if (!excerpt && !title) continue;
      annals.slices.push({
        id: `slc_j_${i + 1}`,
        mediaType: String(j.mediaType || (j.mediaUrl || j.imageUrl ? 'photo' : 'quote')),
        title: title || '浮生摘录',
        excerpt,
        placeHint: String(j.placeName || j.placeHint || ''),
        visibility: 'public',
        unlockHint: '',
      });
    }
  }

  // 4. 若已有绑定旧石碑且同局产出，补充兼容地标/家训（正确解析 stone.law 对象）
  if (stoneRecord?.stone && typeof stoneRecord.stone === 'object') {
    const st = stoneRecord.stone;
    if (st.law) {
      const lawText = typeof st.law === 'object'
        ? String(st.law.text || st.law.title || st.law.note || '').trim()
        : String(st.law).trim();
      if (lawText) {
        annals.customs.push({
          id: 'cus_stone_law',
          title: '旧碑家训',
          note: lawText,
          visibility: 'public',
        });
      }
    }
  }

  const summaryParts = [];
  if (annals.clans[0]?.name) summaryParts.push(`记有${annals.clans[0].name}门第`);
  if (annals.places[0]?.name) summaryParts.push(`涉足${annals.places[0].name}等处`);
  if (annals.businesses[0]?.name) summaryParts.push(`曾营${annals.businesses[0].name}`);
  if (annals.slices[0]?.title) summaryParts.push(`留存《浮生录》「${annals.slices[0].title}」等片段`);

  return normalizeChronicleSeal(
    {
      universeId,
      timelineId,
      branchId,
      source: {
        cardId,
        era,
        protagonistName: detectedProtagonist || '无名氏',
        spanLabel,
        sealedBy: 'local',
      },
      behaviorSignals: signals,
      summary: summaryParts.length > 0
        ? `${detectedProtagonist || '此世主角'}在金河${summaryParts.join('，')}。`
        : `${detectedProtagonist || '此世主角'}在金河留下的一段封存史志。`,
      annals,
    },
    { visibility, luanhongSealed },
  );
}

/**
 * 将史志序列化为受 <= 2800 汉字严格裁剪的副模型输入摘要
 */
export function buildClippedSealDigest(seal, maxChars = MAX_MODEL_INPUT_CHARS, { luanhongSealed = false, visibility = null } = {}) {
  const norm = normalizeChronicleSeal(seal || {}, { luanhongSealed, visibility });
  const lines = [
    `[源时代] ${norm.source.era} | [源卡] ${norm.source.cardId} | [主角] ${norm.source.protagonistName}`,
    `[总览] ${publicSealSummary(norm)}`,
    `[行为信号] 文教:${norm.behaviorSignals.educationFocus} 公建:${norm.behaviorSignals.publicWorksCount} 子嗣:${norm.behaviorSignals.descendantBreadth} 朝堂:${norm.behaviorSignals.courtEntanglement} 海贸:${norm.behaviorSignals.overseasTrade} 商贸:${norm.behaviorSignals.commercialScale}`,
  ];
  for (const cat of ANNALS_CATEGORIES) {
    const items = norm.annals[cat.key] || [];
    if (items.length === 0) continue;
    lines.push(`${cat.label}:`);
    for (const item of items) {
      if (item.visibility === 'sealed') {
        // 只提供器物的公开线索。其他密封类别不生成公开衍生记录。
        if (cat.key === 'relics' || cat.key === 'slices') {
          lines.push(`- [密封] ${item.name || item.title}（sourceRelicId=${item.id}，只写外观，保留 sealed）`);
        }
        continue;
      }
      const tag = '[公开]';
      const label = item.name || item.title || item.id;
      const body = cat.key === 'relics' ? relicDetail(item) : item.note || item.text || item.excerpt || '';
      lines.push(`- ${tag} ${label}${body ? `：${body}` : ''}`);
    }
  }
  let joined = lines.join('\n');
  if (luanhongSealed) {
    joined = scrubLuanhongLeak(joined, { canMentionName: false });
  }
  if (!Number.isFinite(maxChars) || joined.length <= maxChars) return joined;
  return `${joined.slice(0, maxChars - 12)}\n[已按预算裁剪]`;
}

export function getDefaultEraEvolutionSystemPrompt({ luanhongSealed = false } = {}) {
  return [
    '你是《金河宇宙》史志推演史官，负责将前世封存的 ChronicleSealV1 推演为目标时代的 EraEvolutionCanonV1。',
    '【必须严格遵守以下 6 条硬约束】',
    '1. 只输出合法纯 JSON 对象，严格匹配给定字段结构，不得附带任何解释废话、前导语或非 JSON 文本。',
    '2. 只能基于传入的前世史志、推演方向限定与行为权重合理推演，严禁凭空捏造前世未曾修建的宗祠或未曾发生的大功绩。',
    '3. 生成的后人必须是独立的新人物（isPresetCharacter 必须为 false），严禁将原卡预设人物（如周雨柔、林晚晴、绯鸢等）改写成玩家家族血亲。',
    '4. 世界书与线索内容仅作叙事背景与偶遇线索，严禁写入任何“直接给予玩家金钱/房产/物资/强制好感/改写变量/stat_data”的数值或指令文本。',
    '5. 必须遵守目标时代物理常识（例如现代普通手机历经废土百年不可直接开机，只能以残骸、防磁冷备或残损音轨存在；纸质合影会受潮卷曲发黄）。',
    luanhongSealed
      ? '6. 当前处于《金河大学》乱红未解封阶段（luanhongSealed=true），严禁在任何字段中出现「乱红」二字、jinhe.person.luanhong 或任何相关剧透暗示。'
      : '6. 细节丰厚生动，充分展开人物性格、地标变迁、旧物风化与民间传闻，不必刻意压缩篇幅。',
  ].join('\n');
}

export const DEFAULT_ERA_EVOLUTION_USER_TEMPLATE = [
  '目标时代：{{targetEra}}',
  '推演方向限定：{{directionLabel}}（{{directionDesc}}）',
  '方向发展要求：{{directionGuidance}}',
  '玩家作者叮嘱：{{authorNote}}',
  '行为权重参考：{{weightsText}}',
  '--- 前世史志摘要 ---',
  '{{sealDigest}}',
  '--- 请输出严格 JSON（包含 timelineSummary, familyFate{clanName,outcome,presentStatus,worldBackdrop}, descendants[], placeEvolutions[], relicEvolutions[], folkloreAndDisputes[], gossipHooks[]）---',
].join('\n');

export function getDefaultSealCompilationSystemPrompt({ luanhongSealed = false } = {}) {
  return [
    '你是《金河宇宙》太史令史志编纂官，负责将本局候选记录润色整理为结构化 ChronicleSealV1 JSON。',
    '1. 只输出合法纯 JSON 对象（含 summary 与 annals 八大分类），不得附带多余解释。',
    '2. 严禁虚构本局未发生的功绩、未建的建筑或私密暗室内容。',
    '3. 保留每条记录原有的 visibility（public/sealed），不擅自公开密封项。',
    '4. 严禁包含任何改写游戏数值、发放物品或提示词注入文本。',
    luanhongSealed
      ? '5. 严禁出现「乱红」二字或 jinhe.person.luanhong。'
      : '5. 完整保留丰富细节，文风生动传神，不必刻意压缩篇幅。',
  ].join('\n');
}

export const DEFAULT_SEAL_COMPILATION_USER_TEMPLATE = '请润色以下本局史志草稿并输出纯 JSON：\n{{sealDigest}}';

function renderPromptTemplate(template, vars) {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
    return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key] ?? '') : '';
  });
}

/**
 * 构造「岁月推演」副模型 Prompt（支持推演方向限定、自定义本地方向与自定义提示词模板）
 */
export function buildEraEvolutionPrompt({
  seal,
  targetEra = 'modern',
  directionPreset = 'auto',
  customDirections = [],
  authorNote = '',
  luanhongSealed = false,
  promptConfig = null,
} = {}) {
  const digest = buildClippedSealDigest(seal, MAX_MODEL_INPUT_CHARS, { luanhongSealed });
  const weights = computeBehaviorWeights(seal?.behaviorSignals, directionPreset, customDirections);
  const presetMeta = resolveDirectionPreset(directionPreset, customDirections);
  const scrubIfSealed = (s) => (luanhongSealed ? scrubLuanhongLeak(String(s || ''), { canMentionName: false }) : String(s || ''));
  const cleanNote = scrubIfSealed(sanitizeAnnalsText(authorNote, MAX_AUTHOR_NOTE_CHARS));

  const customSys = typeof promptConfig?.evolutionSystemPrompt === 'string' ? promptConfig.evolutionSystemPrompt.trim() : '';
  let systemContent = customSys || getDefaultEraEvolutionSystemPrompt({ luanhongSealed });
  if (luanhongSealed && !systemContent.includes('jinhe.person.luanhong')) {
    systemContent += '\n【系统防剧透红线】当前处于《金河大学》乱红未解封阶段，严禁在任何字段中出现「乱红」二字、jinhe.person.luanhong 或任何相关剧透暗示。';
  }

  const customUserTpl = typeof promptConfig?.evolutionUserPromptTemplate === 'string' ? promptConfig.evolutionUserPromptTemplate.trim() : '';
  const tpl = customUserTpl || DEFAULT_ERA_EVOLUTION_USER_TEMPLATE;
  const userRaw = scrubIfSealed(renderPromptTemplate(tpl, {
    targetEra,
    directionLabel: scrubIfSealed(presetMeta.label),
    directionDesc: scrubIfSealed(presetMeta.desc || ''),
    directionGuidance: scrubIfSealed(presetMeta.promptGuidance || presetMeta.desc || '按前世史志自然推演。'),
    authorNote: cleanNote || '无',
    weightsText: Object.entries(weights).map(([k, v]) => `${FAMILY_OUTCOMES[k].label}(${k})=${v}`).join('，'),
    sealDigest: digest,
  }));
  const userContent = Number.isFinite(MAX_MODEL_INPUT_CHARS) ? userRaw.slice(0, MAX_MODEL_INPUT_CHARS) : userRaw;
  return [
    { role: 'system', content: systemContent },
    { role: 'user', content: userContent },
  ];
}

/**
 * 构造「封存此生」副模型润色 Prompt（支持自定义提示词模板，不人为截断）
 */
export function buildSealCompilationPrompt(draftSeal, { luanhongSealed = false, promptConfig = null } = {}) {
  const digest = buildClippedSealDigest(draftSeal, MAX_MODEL_INPUT_CHARS, { luanhongSealed });
  const customSys = typeof promptConfig?.sealSystemPrompt === 'string' ? promptConfig.sealSystemPrompt.trim() : '';
  let systemContent = customSys || getDefaultSealCompilationSystemPrompt({ luanhongSealed });
  if (luanhongSealed && !systemContent.includes('jinhe.person.luanhong')) {
    systemContent += '\n【系统防剧透红线】严禁出现「乱红」二字或 jinhe.person.luanhong。';
  }
  const customUserTpl = typeof promptConfig?.sealUserPromptTemplate === 'string' ? promptConfig.sealUserPromptTemplate.trim() : '';
  const tpl = customUserTpl || DEFAULT_SEAL_COMPILATION_USER_TEMPLATE;
  const userRawRaw = renderPromptTemplate(tpl, { sealDigest: digest });
  const userRaw = luanhongSealed ? scrubLuanhongLeak(userRawRaw, { canMentionName: false }) : userRawRaw;
  const userContent = Number.isFinite(MAX_MODEL_INPUT_CHARS) ? userRaw.slice(0, MAX_MODEL_INPUT_CHARS) : userRaw;
  return [
    { role: 'system', content: systemContent },
    { role: 'user', content: userContent },
  ];
}

export function stripJsonFences(rawText) {
  let s = String(rawText || '').trim();
  if (!s) return '';
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    s = fenced[1].trim();
  }
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }
  return s;
}

export function parseStrictJsonResponse(rawText) {
  const cleaned = stripJsonFences(rawText);
  if (!cleaned) {
    return { ok: false, parsed: null, error: 'EMPTY_MODEL_RESPONSE' };
  }
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, parsed: null, error: 'JSON_NOT_OBJECT' };
    }
    return { ok: true, parsed, error: null };
  } catch (err) {
    return { ok: false, parsed: null, error: `INVALID_JSON: ${err?.message || 'parse failed'}` };
  }
}

export function parseAndValidateCanonResponse(
  rawText,
  {
    seal,
    universeId = '',
    targetEra = 'modern',
    modelLabel = 'submodel',
    luanhongSealed = false,
    visibility = null,
  } = {},
) {
  const parsedRes = parseStrictJsonResponse(rawText);
  if (!parsedRes.ok) {
    return {
      ok: false,
      canon: null,
      warnings: [],
      error: parsedRes.error,
    };
  }
  const raw = parsedRes.parsed;
  if (!raw.familyFate || typeof raw.familyFate !== 'object') {
    return {
      ok: false,
      canon: null,
      warnings: [],
      error: 'MISSING_FAMILY_FATE',
    };
  }
  const uid = universeId || seal?.universeId || 'univ_default';
  const canonKey = computeCanonKey(uid, targetEra, seal?.sealSha256 || seal?.sealId || '');
  const merged = {
    ...raw,
    canonKey,
    universeId: uid,
    sourceSealId: seal?.sealId || '',
    sourceSealSha256: seal?.sealSha256 || '',
    sourceEra: seal?.source?.era || 'ancient',
    targetEra,
    locked: false,
    generatedBy: 'model',
    modelLabel,
    createdAt: Date.now(),
  };
  const { canon, warnings } = normalizeEraEvolutionCanon(merged, { luanhongSealed, visibility });
  // 强制继承源史志中标记为 sealed 的器物/浮生录，防止副模型擅自降级为 public
  const sealedById = new Map();
  const sealedByName = new Map();
  for (const r of (seal?.annals?.relics || [])) {
    if (r?.visibility === 'sealed') {
      if (r.id) sealedById.set(r.id, r);
      if (r.name) sealedByName.set(String(r.name).trim(), r);
    }
  }
  for (const s of (seal?.annals?.slices || [])) {
    if (s?.visibility === 'sealed') {
      if (s.id) sealedById.set(s.id, s);
      if (s.title) sealedByName.set(String(s.title).trim(), s);
    }
  }
  if (sealedById.size > 0 || sealedByName.size > 0) {
    for (const rel of (canon.relicEvolutions || [])) {
      const srcSealed = sealedById.get(rel.sourceRelicId) || sealedByName.get(String(rel.name || '').trim());
      if (srcSealed) {
        rel.sourceRelicId = srcSealed.id;
        rel.discoveryHook = '';
        rel.visibility = 'sealed';
        if (!rel.unlockHint && srcSealed.unlockHint) rel.unlockHint = srcSealed.unlockHint;
      }
    }
  }
  // 若乱红防剧透开启，对整份定史做最终保险断言
  if (luanhongSealed) {
    const checkJson = JSON.stringify(canon);
    if (/乱红|jinhe\.person\.luanhong/i.test(checkJson)) {
      const scrubbed = JSON.parse(scrubLuanhongLeak(checkJson, { canMentionName: false }));
      return { ok: true, canon: scrubbed, warnings, error: null };
    }
  }
  return { ok: true, canon, warnings, error: null };
}

export function parseAndValidateSealResponse(rawText, baseDraft, { luanhongSealed = false, visibility = null } = {}) {
  const parsedRes = parseStrictJsonResponse(rawText);
  if (!parsedRes.ok) {
    return { ok: false, seal: null, error: parsedRes.error };
  }
  const raw = parsedRes.parsed;
  const rawAnnals = raw.annals && typeof raw.annals === 'object' ? raw.annals : null;
  const hasAnyRawAnnals = Boolean(
    rawAnnals && Object.values(rawAnnals).some((arr) => Array.isArray(arr) && arr.length > 0),
  );
  const merged = {
    ...baseDraft,
    summary: raw.summary || baseDraft?.summary || '',
    annals: hasAnyRawAnnals ? rawAnnals : baseDraft?.annals,
    source: {
      ...(baseDraft?.source || {}),
      sealedBy: 'model',
    },
  };
  const seal = normalizeChronicleSeal(merged, { luanhongSealed, visibility });
  return { ok: true, seal, error: null };
}

export { buildDeterministicEraCanon };
