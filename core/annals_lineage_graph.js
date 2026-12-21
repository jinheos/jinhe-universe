/**
 * 金河宇宙 OS v5.2「万世流芳 · Phase 3」· 岁月脉络可视化引擎（纯浏览器 ESM，零 DOM / 零 Node 依赖）
 *
 * 将已封存史志（ChronicleSealV1）与锁盘定史（EraEvolutionCanonV1）编译为三套确定性可视化模型：
 * 1. familyTree：跨时代家族兴衰树（古代源流 → 现代流变 → 废土余脉，含 SVG 布局坐标与贝塞尔连线）
 * 2. relicChains：器物三世流转链（前世原物 → 现代传世 → 废土风化残骸）
 * 3. civilizationChronicle：跨世文明年表（按时代纵深归并封存纪事、百年流变与地标变迁）
 *
 * 硬红线：严守乱红 0 阶段防剧透总闸；纯函数零副作用；绝不触碰原卡或存档。
 */

import { publicSealSummary } from './annals_schema.js';
import { scrubLuanhongLeak } from './luanhong_gate.js';

const ERA_ORDER = Object.freeze({
  ancient: 0,
  modern: 1,
  wasteland: 2,
});

const ERA_TITLES = Object.freeze({
  ancient: '古代源流',
  modern: '现代流变',
  wasteland: '废土余脉',
});

const ERA_COLUMN_X = Object.freeze({
  ancient: 120,
  modern: 380,
  wasteland: 640,
});

function safeText(raw, luanhongSealed, visibility) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (luanhongSealed || (visibility && visibility.canMentionName === false)) {
    return scrubLuanhongLeak(s, visibility || { canMentionName: false });
  }
  return s;
}

function normalizeMatchKey(name) {
  return String(name || '')
    .replace(/[\s·\-_—《》「」『』()（）\[\]【】]/g, '')
    .toLowerCase();
}

function longestCommonSubstringLen(a, b) {
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  let best = 0;
  const prev = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i += 1) {
    for (let j = n; j >= 1; j -= 1) {
      if (a[i - 1] === b[j - 1]) {
        prev[j] = prev[j - 1] + 1;
        if (prev[j] > best) best = prev[j];
      } else {
        prev[j] = 0;
      }
    }
  }
  return best;
}

function outcomeTone(outcome) {
  const code = String(outcome || '').trim();
  if (code === 'thriving' || code === 'transformed' || code === 'scholarly') return 'gold';
  if (code === 'declined' || code === 'branch_only' || code === 'scattered') return 'crimson';
  if (code === 'extinct_remembered') return 'muted';
  return 'crimson';
}

/**
 * 构建跨时代岁月脉络图谱（家族兴衰树 + 器物三世流转链 + 文明年表）
 */
export function buildAnnalsLineageGraph({
  seals = [],
  canons = [],
  universeId = '',
  luanhongSealed = false,
  visibility = null,
} = {}) {
  const clean = (v) => safeText(v, luanhongSealed, visibility);
  const targetUniv = String(universeId || '').trim();

  const universeSet = new Set();
  for (const s of seals || []) {
    if (s?.universeId) universeSet.add(s.universeId);
  }
  for (const c of canons || []) {
    if (c?.universeId) universeSet.add(c.universeId);
  }
  const universes = Array.from(universeSet);

  const filteredSeals = (seals || [])
    .filter((s) => s && (!targetUniv || s.universeId === targetUniv))
    .sort((a, b) => (ERA_ORDER[a?.source?.era] ?? 0) - (ERA_ORDER[b?.source?.era] ?? 0));
  const filteredCanons = (canons || [])
    .filter((c) => c && (!targetUniv || c.universeId === targetUniv))
    .sort((a, b) => (ERA_ORDER[a?.targetEra] ?? 1) - (ERA_ORDER[b?.targetEra] ?? 1));

  // ==================== 1. 跨时代家族兴衰树 ====================
  const nodesByEra = { ancient: [], modern: [], wasteland: [] };
  const nodeMap = new Map();
  const edges = [];
  const edgeKeys = new Set();

  const addNode = (node) => {
    const era = ERA_ORDER[node.era] !== undefined ? node.era : 'modern';
    if (nodeMap.has(node.id)) return nodeMap.get(node.id);
    const rec = {
      id: node.id,
      era,
      eraLabel: ERA_TITLES[era],
      kind: node.kind || 'clan', // clan | fate | descendant
      title: clean(node.title || '旧族'),
      subtitle: clean(node.subtitle || ''),
      badge: clean(node.badge || ''),
      detail: clean(node.detail || ''),
      tone: node.tone || 'crimson',
      universeId: node.universeId || '',
      x: ERA_COLUMN_X[era],
      y: 0,
    };
    nodeMap.set(rec.id, rec);
    nodesByEra[era].push(rec);
    return rec;
  };

  const addEdge = (fromId, toId, label = '', tone = 'gold') => {
    if (!fromId || !toId || fromId === toId) return;
    if (!nodeMap.has(fromId) || !nodeMap.has(toId)) return;
    const k = `${fromId}->${toId}`;
    if (edgeKeys.has(k)) return;
    edgeKeys.add(k);
    edges.push({
      id: `e_${edges.length + 1}`,
      from: fromId,
      to: toId,
      label: clean(label),
      tone,
    });
  };

  const sealRootNodeId = new Map();

  for (const s of filteredSeals) {
    const era = ERA_ORDER[s.source?.era] !== undefined ? s.source.era : 'ancient';
    const primaryClan = (s.annals?.clans || []).find((c) => c && (!c.visibility || c.visibility === 'public'));
    const clanTitle = primaryClan?.name || s.source?.protagonistName || '无名旧族';
    const rootId = `seal::${s.sealId}`;
    addNode({
      id: rootId,
      era,
      kind: 'clan',
      title: clanTitle,
      subtitle: s.source?.protagonistName ? `先祖/主角：${s.source.protagonistName}` : `${ERA_TITLES[era]}史志`,
      badge: `史志 r${s.revision || 1}`,
      detail: publicSealSummary(s) || primaryClan?.note || '已封存史志源头。',
      tone: era === 'ancient' ? 'crimson' : era === 'modern' ? 'indigo' : 'emerald',
      universeId: s.universeId || '',
    });
    sealRootNodeId.set(s.sealId, rootId);
  }

  // 第一遍：先注册全部定史与后人节点，避免输入顺序导致边被静默丢弃
  const pendingCanonEdges = [];
  for (const c of filteredCanons) {
    const targetEra = ERA_ORDER[c.targetEra] !== undefined ? c.targetEra : 'modern';
    const fateId = `canon::${c.canonKey}`;
    const clanName = c.familyFate?.clanName || '旧族';
    const outcomeLabel = c.familyFate?.outcomeLabel || '沧桑流变';
    const tone = outcomeTone(c.familyFate?.outcome);

    addNode({
      id: fateId,
      era: targetEra,
      kind: 'fate',
      title: `${clanName}（${ERA_TITLES[targetEra]}）`,
      subtitle: c.familyFate?.presentStatus || outcomeLabel,
      badge: outcomeLabel,
      detail: c.familyFate?.worldBackdrop || c.familyFate?.presentStatus || '',
      tone,
      universeId: c.universeId || '',
    });

    pendingCanonEdges.push({ canon: c, targetEra, fateId, outcomeLabel, tone });

    // 挂载本时代独立后人分支节点
    const descendants = Array.isArray(c.descendants) ? c.descendants : [];
    for (let i = 0; i < descendants.length; i += 1) {
      const d = descendants[i];
      if (!d || !d.name) continue;
      const descId = `desc::${c.canonKey}::${d.id || i}`;
      addNode({
        id: descId,
        era: targetEra,
        kind: 'descendant',
        title: d.name,
        subtitle: d.occupation || '后世支脉',
        badge: d.awarenessLabel || '略有耳闻',
        detail: [d.personaHook, Array.isArray(d.encounterPlaces) && d.encounterPlaces.length ? `常出没：${d.encounterPlaces.join(' / ')}` : '']
          .filter(Boolean)
          .join('\n'),
        tone: 'gold',
        universeId: c.universeId || '',
      });
      pendingCanonEdges.push({ direct: true, fromId: fateId, toId: descId, label: d.awarenessLabel || '后世支脉', tone: 'gold' });
    }
  }

  // 第二遍：所有节点就位后统一连线（现代→废土不因倒序丢边）
  for (const item of pendingCanonEdges) {
    if (item.direct) {
      addEdge(item.fromId, item.toId, item.label, item.tone);
      continue;
    }
    const { canon: c, targetEra, fateId, outcomeLabel, tone } = item;
    let parentId = c.sourceSealId && sealRootNodeId.has(c.sourceSealId) ? sealRootNodeId.get(c.sourceSealId) : null;
    if (!parentId) {
      const sameUnivPrev = filteredSeals.find(
        (s) => s.universeId === c.universeId && (ERA_ORDER[s.source?.era] ?? 0) < ERA_ORDER[targetEra],
      );
      if (sameUnivPrev) parentId = sealRootNodeId.get(sameUnivPrev.sealId);
    }
    if (!parentId && targetEra === 'wasteland') {
      const prevModernCanon = filteredCanons.find(
        (other) => other.universeId === c.universeId && other.targetEra === 'modern',
      );
      if (prevModernCanon) parentId = `canon::${prevModernCanon.canonKey}`;
    }
    if (parentId) {
      addEdge(parentId, fateId, outcomeLabel, tone);
    }
  }

  // 确定性分配 Y 坐标（按列均布，兼容宽屏与窄屏 SVG 自适应）
  const NODE_H = 66;
  const GAP_Y = 22;
  const TOP_PAD = 64;
  let maxColHeight = 220;
  for (const era of ['ancient', 'modern', 'wasteland']) {
    const col = nodesByEra[era];
    for (let i = 0; i < col.length; i += 1) {
      col[i].x = ERA_COLUMN_X[era];
      col[i].y = TOP_PAD + i * (NODE_H + GAP_Y) + NODE_H / 2;
    }
    const h = TOP_PAD + col.length * (NODE_H + GAP_Y) + 32;
    if (h > maxColHeight) maxColHeight = h;
  }

  const allNodes = [...nodesByEra.ancient, ...nodesByEra.modern, ...nodesByEra.wasteland];
  const familyTree = {
    viewBoxWidth: 760,
    viewBoxHeight: maxColHeight,
    columns: [
      { era: 'ancient', label: ERA_TITLES.ancient, x: ERA_COLUMN_X.ancient },
      { era: 'modern', label: ERA_TITLES.modern, x: ERA_COLUMN_X.modern },
      { era: 'wasteland', label: ERA_TITLES.wasteland, x: ERA_COLUMN_X.wasteland },
    ],
    nodes: allNodes,
    edges,
  };

  // ==================== 2. 器物三世流转链 ====================
  const relicChainMap = new Map();

  const ensureChain = (rawName, rawId, fallbackKind = 'relic') => {
    const key = normalizeMatchKey(rawName) || String(rawId || 'unknown');
    if (!relicChainMap.has(key)) {
      relicChainMap.set(key, {
        id: `rc_${relicChainMap.size + 1}`,
        matchKey: key,
        name: clean(rawName || '旧世遗物'),
        kind: fallbackKind,
        stages: {
          ancient: null,
          modern: null,
          wasteland: null,
        },
      });
    }
    return relicChainMap.get(key);
  };

  for (const s of filteredSeals) {
    const era = ERA_ORDER[s.source?.era] !== undefined ? s.source.era : 'ancient';
    for (const r of s.annals?.relics || []) {
      if (!r || r.visibility === 'excluded') continue;
      const chain = ensureChain(r.name || r.title, r.id, 'relic');
      chain.stages[era] = {
        era,
        eraLabel: ERA_TITLES[era],
        title: clean(r.name || r.title || chain.name),
        note: r.visibility === 'sealed' ? '火漆密封' : clean(r.note || r.inscription || '前世留存器物。'),
        visibility: r.visibility || 'public',
        unsealedAt: r.unsealedAt || null,
        sourceLabel: clean(`${s.source?.protagonistName || '史志'} · 封存原件`),
      };
    }
    for (const sl of s.annals?.slices || []) {
      if (!sl || sl.visibility === 'excluded') continue;
      const chain = ensureChain(sl.title || sl.name, sl.id, 'slice');
      chain.stages[era] = {
        era,
        eraLabel: ERA_TITLES[era],
        title: clean(sl.title || sl.name || chain.name),
        note: sl.visibility === 'sealed' ? '火漆密封' : clean(sl.excerpt || sl.note || '浮生片段留存。'),
        visibility: sl.visibility || 'public',
        unsealedAt: sl.unsealedAt || null,
        sourceLabel: clean(`${s.source?.protagonistName || '浮生录'} · 生活碎片`),
      };
    }
  }

  for (const c of filteredCanons) {
    const era = ERA_ORDER[c.targetEra] !== undefined ? c.targetEra : 'modern';
    for (const r of c.relicEvolutions || []) {
      if (!r || !r.name) continue;
      const rKey = normalizeMatchKey(r.name);
      let chain = relicChainMap.get(rKey);
      if (!chain) {
        // 模糊归并包含关系或共享核心器物词根（如「鎏金青玉算盘」与「青玉算盘残珠」共享 4 字核心「青玉算盘」）
        for (const existing of relicChainMap.values()) {
          if (
            existing.matchKey &&
            rKey &&
            ((existing.matchKey.length >= 2 && rKey.length >= 2 && (existing.matchKey.includes(rKey) || rKey.includes(existing.matchKey))) ||
              longestCommonSubstringLen(existing.matchKey, rKey) >= 4)
          ) {
            chain = existing;
            break;
          }
        }
      }
      if (!chain) chain = ensureChain(r.name, r.id, 'relic');
      chain.stages[era] = {
        era,
        eraLabel: ERA_TITLES[era],
        title: clean(r.name),
        note: r.visibility === 'sealed' ? '火漆密封' : clean([r.weatheringNote, r.discoveryHook ? `线索：${r.discoveryHook}` : ''].filter(Boolean).join('\n')),
        visibility: r.visibility || 'public',
        unsealedAt: r.unsealedAt || null,
        sourceLabel: clean(`${c.familyFate?.clanName || '定史'} · ${ERA_TITLES[era]}演变`),
      };
    }
  }

  const relicChains = Array.from(relicChainMap.values()).map((rc) => ({
    id: rc.id,
    name: rc.name,
    kind: rc.kind,
    stageCount: ['ancient', 'modern', 'wasteland'].filter((e) => Boolean(rc.stages[e])).length,
    stages: rc.stages,
  }));

  // ==================== 3. 跨世文明年表 ====================
  const chronicleItems = [];

  for (const s of filteredSeals) {
    const era = ERA_ORDER[s.source?.era] !== undefined ? s.source.era : 'ancient';
    chronicleItems.push({
      id: `chr_seal_${s.sealId}`,
      era,
      eraOrder: ERA_ORDER[era],
      subOrder: 0,
      eraLabel: ERA_TITLES[era],
      period: clean(s.source?.spanLabel || `${ERA_TITLES[era]} · 封存纪事`),
      clanName: clean((s.annals?.clans?.find(c => c && (!c.visibility || c.visibility === 'public'))?.name) || s.source?.protagonistName || '金河旧事'),
      kind: 'seal',
      text: clean(publicSealSummary(s) || '封存此生史志。'),
    });
    for (const ev of s.annals?.events || []) {
      if (!ev || (ev.visibility && ev.visibility !== 'public')) continue;
      chronicleItems.push({
        id: `chr_ev_${s.sealId}_${ev.id || chronicleItems.length}`,
        era,
        eraOrder: ERA_ORDER[era],
        subOrder: 1,
        eraLabel: ERA_TITLES[era],
        period: clean(ev.title || `${ERA_TITLES[era]}大事`),
        clanName: clean(s.source?.protagonistName || '大事志'),
        kind: 'event',
        text: clean(ev.text || ev.note || ev.title || ''),
      });
    }
  }

  for (const c of filteredCanons) {
    const era = ERA_ORDER[c.targetEra] !== undefined ? c.targetEra : 'modern';
    const clanName = clean(c.familyFate?.clanName || '旧族');
    const tl = Array.isArray(c.timelineSummary) ? c.timelineSummary : [];
    for (let i = 0; i < tl.length; i += 1) {
      const node = tl[i];
      if (!node || (!node.period && !node.summary)) continue;
      chronicleItems.push({
        id: `chr_tl_${c.canonKey}_${i}`,
        era,
        eraOrder: ERA_ORDER[era],
        subOrder: 2 + i,
        eraLabel: ERA_TITLES[era],
        period: clean(node.period || `${ERA_TITLES[era]}流变`),
        clanName,
        kind: 'evolution',
        text: clean(node.summary || ''),
      });
    }
    if (tl.length === 0 && c.familyFate?.worldBackdrop) {
      chronicleItems.push({
        id: `chr_bd_${c.canonKey}`,
        era,
        eraOrder: ERA_ORDER[era],
        subOrder: 2,
        eraLabel: ERA_TITLES[era],
        period: clean(`${ERA_TITLES[era]} · ${c.familyFate?.outcomeLabel || '时代定史'}`),
        clanName,
        kind: 'evolution',
        text: clean(c.familyFate.worldBackdrop),
      });
    }
  }

  chronicleItems.sort((a, b) => (a.eraOrder - b.eraOrder) || (a.subOrder - b.subOrder));

  return {
    universeId: targetUniv || 'all',
    universes,
    stats: {
      sealCount: filteredSeals.length,
      canonCount: filteredCanons.length,
      lineageNodeCount: allNodes.length,
      lineageEdgeCount: edges.length,
      relicChainCount: relicChains.length,
      chronicleCount: chronicleItems.length,
    },
    familyTree,
    relicChains,
    civilizationChronicle: chronicleItems,
  };
}
