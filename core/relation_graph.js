/**
 * 金河宇宙 OS · 确定性力导向「人物羁绊图谱」引擎（纯函数，零 DOM / 零外部表依赖）
 *
 * 特点：
 * - 使用 FNV-1a 32位哈希 + mulberry32 确定性 PRNG：相同人物与关系数据每次打开布局完全稳定不乱跳；
 * - 直读金河万相快照（在场 + 幕外人物）与 MVU 关系对象，自动识别爱意、信任、修罗场火花与戒备；
 * - 严格遵守 luanhong_gate，不泄露未解锁人物。
 */

import { isPhysicallyPresent, normalizePresenceState, queryDirectedRelations } from './bond_network.js';

function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function classifyRelationTone(actor = {}) {
  const p = actor.profile || {};
  const meters = Array.isArray(p.meters) ? p.meters : [];
  const romance = meters.find((m) => /爱意|好感|心动|亲密|欲/.test(m.label))?.value ?? 0;
  const trust = meters.find((m) => /信任|敬重|安心/.test(m.label))?.value ?? 0;
  const tension = meters.find((m) => /委屈|戒备|醋|嫉|敌/.test(m.label))?.value ?? 0;
  const label = [p.relationLabel, p.intimacyStage]
    .filter(Boolean)
    .map((s) => String(s).replace(/未越界/g, '初涉情愫').replace(/越界/g, '亲密升温'))
    .join(' · ');

  if (/敌|仇|死敌|决裂/.test(label) || (tension >= 55 && romance < 20)) {
    return { tone: 'rival', label: label || '暗藏戒备', weight: Math.max(20, tension) };
  }
  if (romance >= 45 || /恋人|妻|妾|心许|沉沦|暧昧|亲密/.test(label)) {
    return { tone: 'romance', label: label || '情愫炽热', weight: Math.max(45, romance) };
  }
  if (tension >= 25 && romance >= 20) {
    return { tone: 'spark', label: label || '暗涌拉扯', weight: Math.round((romance + tension) / 2) };
  }
  if (trust >= 15 || /合伙|伙伴|盟友|家人|知己|同窗/.test(label)) {
    return { tone: 'trust', label: label || '互信相交', weight: Math.max(25, trust) };
  }
  return { tone: 'romance', label: label || '初识试探', weight: Math.max(15, romance || trust || 15) };
}

/**
 * 从万相快照构建羁绊图谱节点与边（中心为主角「你」）
 * - 同名不同 actorId 保留为独立节点；
 * - 离场(off_stage)与仅电话联系(phone_only)不算物理在场，不参与同场边；
 * - 支持有向关系边（from -> to），隐藏且未解锁的关系绝不进入图谱或检索结果。
 */
export function buildRelationGraphData(
  snapshot = {},
  { protagonistName = '你', directedRelations = [], includeHidden = false } = {},
) {
  const cast = Array.isArray(snapshot?.cast) ? snapshot.cast : [];
  const offStage = Array.isArray(snapshot?.offStageCast) ? snapshot.offStageCast : [];
  const allActors = [...cast, ...offStage];

  const nodes = [
    {
      id: '__protagonist__',
      name: protagonistName,
      isProtagonist: true,
      present: true,
      presenceState: 'present',
      identity: snapshot?.meta?.title || '金河主角',
      emotionLabel: '故事中心',
      actor: null,
    },
  ];
  const edges = [];
  const seenIds = new Set(['__protagonist__']);

  for (const actor of allActors) {
    if (!includeHidden && actor?.hidden && !actor?.unlocked) continue;
    const id = String(actor.actorId || actor.id || actor.name || '').trim();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);

    const presenceState = normalizePresenceState(actor);
    const present = isPhysicallyPresent(actor);
    const rel = classifyRelationTone(actor);
    nodes.push({
      id,
      name: actor.name || id,
      isProtagonist: false,
      present,
      presenceState,
      identity: actor.profile?.identity || actor.blocks?.identity || '',
      emotionLabel: rel.label,
      tone: rel.tone,
      weight: rel.weight,
      actor,
    });

    edges.push({
      id: `edge:__protagonist__->${id}`,
      from: '__protagonist__',
      to: id,
      directed: true,
      tone: rel.tone,
      label: rel.label,
      weight: rel.weight,
      source: actor.profile?.source || actor.source || '快照在场档案',
      detail: actor.profile?.currentStatus || actor.profile?.identity || '宿命交汇',
    });
  }

  // 叠加可见的有向关系边（隐藏且未解锁边被严格过滤）
  const visibleDirected = queryDirectedRelations(directedRelations, { includeHidden });
  for (const dr of visibleDirected) {
    if (!seenIds.has(dr.fromId) || !seenIds.has(dr.toId)) continue;
    const dimVals = Object.values(dr.dimensions || {}).filter((v) => Number.isFinite(Number(v)));
    const maxDim = dimVals.length ? Math.max(...dimVals.map(Number)) : 25;
    edges.push({
      id: `directed:${dr.fromId}->${dr.toId}`,
      from: dr.fromId,
      to: dr.toId,
      directed: true,
      tone: 'trust',
      label: dr.label || '有向关系',
      dimensions: { ...(dr.dimensions || {}) },
      weight: Math.max(15, maxDim),
      source: dr.source || '',
      detail: dr.note || dr.label || `${dr.fromId} 对 ${dr.toId}`,
    });
  }

  // 检测物理在场多位角色间的潜在修罗场/同场交织边（离场与仅电话联系绝不算同场）
  const presentRomantic = nodes.filter((n) => !n.isProtagonist && n.present);
  for (let i = 0; i < presentRomantic.length; i += 1) {
    for (let j = i + 1; j < presentRomantic.length; j += 1) {
      const a = presentRomantic[i];
      const b = presentRomantic[j];
      const bothHot = a.weight >= 30 && b.weight >= 30;
      edges.push({
        id: `edge:${a.id}<->${b.id}`,
        from: a.id,
        to: b.id,
        tone: bothHot ? 'spark' : 'trust',
        label: bothHot ? '修罗场暗涌' : '同场相识',
        weight: bothHot ? 60 : 25,
        source: '当前在场互动',
        detail: bothHot
          ? `${a.name}与${b.name}同处一室，各自对你心怀暗涌，气氛微妙。`
          : `${a.name}与${b.name}此刻同在当前场景。`,
      });
    }
  }

  return { nodes, edges };
}

/**
 * 图谱只读检索：仅搜索已进入可见图谱的节点与边，隐藏未解锁关系绝不可被搜出
 */
export function searchRelationGraph(graph = { nodes: [], edges: [] }, query = '') {
  const q = String(query || '').trim().toLowerCase();
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  if (!q) return { nodes, edges };
  return {
    nodes: nodes.filter((n) =>
      [n.id, n.name, n.identity, n.emotionLabel].join(' ').toLowerCase().includes(q),
    ),
    edges: edges.filter((e) =>
      [e.from, e.to, e.label, e.detail, e.source].join(' ').toLowerCase().includes(q),
    ),
  };
}

/**
 * 确定性力导向布局（固定坐标系 760 × 480，主角稳居视觉中心）
 */
export function computeDeterministicGraphLayout(
  { nodes = [], edges = [] } = {},
  { width = 760, height = 480, iterations = 70 } = {},
) {
  const positions = new Map();
  const n = nodes.length;
  if (n === 0) return positions;

  const cx = width / 2;
  const cy = height / 2;
  if (n === 1) {
    positions.set(nodes[0].id, { x: cx, y: cy });
    return positions;
  }

  const seedStr = [
    ...nodes.map((nd) => nd.id).sort(),
    ...edges.map((e) => (e.from < e.to ? `${e.from}:${e.to}` : `${e.to}:${e.from}`)).sort(),
  ].join('|');
  const rng = mulberry32(fnv1a32(seedStr));

  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const idToIdx = new Map();

  const others = nodes.filter((nd) => !nd.isProtagonist);
  const ringR = Math.min(width, height) * 0.32;

  let nonProtIdx = 0;
  nodes.forEach((nd, idx) => {
    idToIdx.set(nd.id, idx);
    if (nd.isProtagonist) {
      px[idx] = cx;
      py[idx] = cy;
    } else {
      const angle = -Math.PI / 2 + (nonProtIdx * 2 * Math.PI) / Math.max(1, others.length);
      const jitter = (rng() - 0.5) * 18;
      const r = ringR + (nd.present ? -16 : 24) + jitter;
      px[idx] = cx + Math.cos(angle) * r;
      py[idx] = cy + Math.sin(angle) * r;
      nonProtIdx += 1;
    }
  });

  // 仅当节点 >= 4 时运行轻量力导向防重叠；<= 3 直接几何对称更美观
  if (n >= 4) {
    const padX = 76;
    const padY = 64;
    for (let iter = 0; iter < iterations; iter += 1) {
      const damping = 0.82;
      // 节点斥力
      for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
          let dx = px[j] - px[i];
          let dy = py[j] - py[i];
          const distSq = dx * dx + dy * dy + 1;
          const dist = Math.sqrt(distSq);
          const force = 12000 / distSq;
          dx = (dx / dist) * force;
          dy = (dy / dist) * force;
          if (!nodes[i].isProtagonist) {
            vx[i] -= dx;
            vy[i] -= dy;
          }
          if (!nodes[j].isProtagonist) {
            vx[j] += dx;
            vy[j] += dy;
          }
        }
      }
      // 弹簧引力
      for (const e of edges) {
        const a = idToIdx.get(e.from);
        const b = idToIdx.get(e.to);
        if (a === undefined || b === undefined) continue;
        const dx = px[b] - px[a];
        const dy = py[b] - py[a];
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = e.from === '__protagonist__' || e.to === '__protagonist__' ? ringR : ringR * 0.85;
        const spring = (dist - ideal) * 0.045;
        const fx = (dx / dist) * spring;
        const fy = (dy / dist) * spring;
        if (!nodes[a].isProtagonist) {
          vx[a] += fx;
          vy[a] += fy;
        }
        if (!nodes[b].isProtagonist) {
          vx[b] -= fx;
          vy[b] -= fy;
        }
      }
      // 积分与边界钳制
      for (let i = 0; i < n; i += 1) {
        if (nodes[i].isProtagonist) {
          px[i] = cx;
          py[i] = cy;
          continue;
        }
        vx[i] *= damping;
        vy[i] *= damping;
        px[i] = Math.min(width - padX, Math.max(padX, px[i] + vx[i] * 0.25));
        py[i] = Math.min(height - padY, Math.max(padY, py[i] + vy[i] * 0.25));
      }
    }
  }

  nodes.forEach((nd, idx) => {
    positions.set(nd.id, { x: Math.round(px[idx]), y: Math.round(py[idx]) });
  });
  return positions;
}
