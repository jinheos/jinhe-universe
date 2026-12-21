/**
 * 金河宇宙 OS · 结构化记忆引擎 v2（全系列时代通用 · MVU 0耗协同）
 *
 * 设计原则：
 * 1. 时代无关：适用于古代、现代、废土及未来全部金河系列角色卡，不写死任何姓氏或单一时代术语。
 * 2. 5+1 结构化记忆表（只存“变化与细节”，绝不重复注入 MVU 已有的实时数值）：
 *    - events      剧情细录（关键事件、对话原话、情绪转折、前因后果，按需召回）
 *    - characters  人物记忆（习惯、印象、恩怨、难忘原话，在场或提及时注入；联动细察密档与暗室小剧场）
 *    - threads     伏笔与约定（未了约定、秘密、把柄；原生支持耳目司 witnesses 隔离，进行中常驻）
 *    - world       世界与势力（势力态度、已建成/改造地标、永久格局变化，精简常驻不遗忘）
 *    - items       重要物品（信物、契约、赠礼、关键道具，支持跨世传承标记）
 *    - playerMemo  玩家备忘（用户置顶铁律、称呼、避雷，始终常驻）
 * 3. 本地 0 Token MVU 变动提取（extractMvuDiffToVault）：
 *    - 对比前后 MVU stat_data 快照，本地提取「变化量」写入记忆表，实时数值只读不重复注入。
 * 4. 副模型轻量补记（buildVaultSupplementPrompt / parseVaultSupplementJson）：
 *    - 只补记 MVU 记不到的细节（对话原话、情绪转折、人物习惯、口头约定与秘密）。
 * 5. 楼层与刷卡安全（filterVaultByLiveMessages）+ 一键撤销上次自动更新（undoLastVaultBatch）。
 *
 * 纯 ESM，零 DOM / innerHTML / eval。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { composeMemoryMessages } from './memory_prompts.js';

export const MEMORY_VAULT_VERSION = 2;

export const VAULT_TABLES = [
  { key: 'events', label: '剧情细录', desc: '关键事件、原话与前因后果（按需召回）' },
  { key: 'characters', label: '人物记忆', desc: '习惯、印象、恩怨与难忘原话（在场/提及注入）' },
  { key: 'threads', label: '伏笔与约定', desc: '未了约定、秘密与把柄（支持耳目司知情人隔离）' },
  { key: 'world', label: '世界与势力', desc: '势力态度、地标变化与永久格局（常驻不遗忘）' },
  { key: 'items', label: '重要物品', desc: '信物、契约、赠礼与传承物（关联石碑）' },
];

export const VAULT_BUDGET_CHARS = {
  compact: 750,
  balanced: 1400,
  rich: 2400,
};

function makeId(prefix = 'mv') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function cleanText(raw, maxLen = 420) {
  return String(raw ?? '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
    .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
    .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultilineText(raw, maxLen = 600) {
  return String(raw ?? '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
    .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, '')
    .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, maxLen);
}

function normalizeStrList(val, maxItems = 12, itemMaxLen = 32) {
  if (!val) return [];
  const raw = Array.isArray(val)
    ? val
    : String(val)
        .split(/[、,，/｜|;\n]+/)
        .map((s) => s.trim());
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const s = cleanText(item, itemMaxLen);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function cloneJson(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

export function createEmptyVault() {
  return {
    version: MEMORY_VAULT_VERSION,
    events: [],
    characters: [],
    threads: [],
    world: [],
    items: [],
    playerMemo: '',
    lastMvuSnapshot: null,
    lastMvuFloor: -1,
    lastSupplementFloor: -1,
    undoSnapshot: null,
    updatedAt: 0,
  };
}

export function normalizeVault(raw) {
  const base = createEmptyVault();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    version: MEMORY_VAULT_VERSION,
    events: Array.isArray(raw.events) ? raw.events.map((x) => normalizeRow('events', x)).filter(Boolean) : [],
    characters: Array.isArray(raw.characters) ? raw.characters.map((x) => normalizeRow('characters', x)).filter(Boolean) : [],
    threads: Array.isArray(raw.threads) ? raw.threads.map((x) => normalizeRow('threads', x)).filter(Boolean) : [],
    world: Array.isArray(raw.world) ? raw.world.map((x) => normalizeRow('world', x)).filter(Boolean) : [],
    items: Array.isArray(raw.items) ? raw.items.map((x) => normalizeRow('items', x)).filter(Boolean) : [],
    playerMemo: cleanMultilineText(raw.playerMemo || '', 600),
    lastMvuSnapshot: raw.lastMvuSnapshot && typeof raw.lastMvuSnapshot === 'object' ? raw.lastMvuSnapshot : null,
    lastMvuFloor: Number.isFinite(Number(raw.lastMvuFloor)) ? Number(raw.lastMvuFloor) : -1,
    lastSupplementFloor: Number.isFinite(Number(raw.lastSupplementFloor)) ? Number(raw.lastSupplementFloor) : -1,
    undoSnapshot: raw.undoSnapshot && typeof raw.undoSnapshot === 'object' ? raw.undoSnapshot : null,
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

export function computeFloorFingerprint(msg) {
  if (!msg || typeof msg !== 'object') return '';
  const text = String(msg.mes ?? msg.text ?? msg.content ?? '').replace(/\r\n/g, '\n').trim();
  const swipe = msg.swipe_id != null ? String(msg.swipe_id) : '';
  const raw = `${swipe}|${text}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(16)}_${text.length}`;
}

function normalizeSourceFloors(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const fl = Number(item.floor);
    if (!Number.isInteger(fl) || fl < 0) continue;
    out.push({
      floor: fl,
      swipeId: item.swipeId != null && Number.isFinite(Number(item.swipeId)) ? Number(item.swipeId) : null,
      hash: typeof item.hash === 'string' ? item.hash.slice(0, 40) : '',
    });
    if (out.length >= 24) break;
  }
  return out;
}

export function normalizeRow(tableKey, item = {}) {
  if (!item || typeof item !== 'object') return null;
  const now = Date.now();
  const base = {
    id: cleanText(item.id || '', 64) || makeId(tableKey.slice(0, 2)),
    ...(item.isPrivate || item.private || ['private', 'secret', 'dark_visit', 'excluded', 'sealed'].includes(item.visibility)
      ? { isPrivate: true } : {}),
    source: ['manual', 'mvu_diff', 'sub_model', 'local'].includes(item.source) ? item.source : 'manual',
    sourceFloor: item.sourceFloor != null && Number.isFinite(Number(item.sourceFloor)) ? Number(item.sourceFloor) : null,
    sourceSwipe: item.sourceSwipe != null && Number.isFinite(Number(item.sourceSwipe)) ? Number(item.sourceSwipe) : null,
    sourceFloors: normalizeSourceFloors(item.sourceFloors),
    locked: Boolean(item.locked),
    updatedAt: Number(item.updatedAt) || now,
  };

  if (tableKey === 'events') {
    const title = cleanText(item.title || '', 60);
    const detail = cleanText(item.detail || item.summary || '', 420);
    if (!title && !detail) return null;
    return {
      ...base,
      title: title || detail.slice(0, 24),
      timeLabel: cleanText(item.timeLabel || item.time || '', 40),
      place: cleanText(item.place || '', 40),
      actors: normalizeStrList(item.actors, 10, 24),
      detail,
    };
  }

  if (tableKey === 'characters') {
    const name = cleanText(item.name || item.title || '', 36);
    if (!name) return null;
    return {
      ...base,
      name,
      role: cleanText(item.role || '', 40),
      impression: cleanText(item.impression || '', 200),
      habits: cleanText(item.habits || '', 180),
      quotes: cleanText(item.quotes || '', 180),
      relationNotes: cleanText(item.relationNotes || item.notes || '', 240),
    };
  }

  if (tableKey === 'threads') {
    const title = cleanText(item.title || '', 60);
    const detail = cleanText(item.detail || '', 260);
    if (!title && !detail) return null;
    const status = ['active', 'resolved', 'exposed'].includes(item.status) ? item.status : 'active';
    return {
      ...base,
      title: title || detail.slice(0, 24),
      detail,
      parties: normalizeStrList(item.parties, 8, 24),
      witnesses: normalizeStrList(item.witnesses, 8, 24),
      status,
    };
  }

  if (tableKey === 'world') {
    const topic = cleanText(item.topic || item.title || '', 60);
    const state = cleanText(item.state || item.detail || '', 220);
    if (!topic && !state) return null;
    return {
      ...base,
      topic: topic || state.slice(0, 24),
      category: cleanText(item.category || '格局', 24),
      state,
      impact: cleanText(item.impact || '', 160),
    };
  }

  if (tableKey === 'items') {
    const name = cleanText(item.name || item.title || '', 48);
    if (!name) return null;
    return {
      ...base,
      name,
      holder: cleanText(item.holder || '', 36),
      ...(item.state ? { state: cleanText(item.state, 40) } : {}),
      ...(item.inscription ? { inscription: cleanText(item.inscription, 200) } : {}),
      ...(item.storageCondition ? { storageCondition: cleanText(item.storageCondition, 120) } : {}),
      provenance: cleanText(item.provenance || item.detail || '', 200),
      effect: cleanText(item.effect || '', 140),
      heirloom: Boolean(item.heirloom),
    };
  }

  return null;
}

export function createUndoSnapshot(vault, reason = 'auto') {
  const v = normalizeVault(vault);
  return {
    reason,
    createdAt: Date.now(),
    events: cloneJson(v.events),
    characters: cloneJson(v.characters),
    threads: cloneJson(v.threads),
    world: cloneJson(v.world),
    items: cloneJson(v.items),
    lastMvuFloor: v.lastMvuFloor,
    lastSupplementFloor: v.lastSupplementFloor,
  };
}

export function undoLastVaultBatch(vault) {
  const v = normalizeVault(vault);
  if (!v.undoSnapshot) {
    return { ok: false, vault: v, reason: 'NO_UNDO_SNAPSHOT' };
  }
  const snap = v.undoSnapshot;
  const restored = normalizeVault({
    ...v,
    events: snap.events || [],
    characters: snap.characters || [],
    threads: snap.threads || [],
    world: snap.world || [],
    items: snap.items || [],
    lastMvuFloor: snap.lastMvuFloor ?? v.lastMvuFloor,
    lastSupplementFloor: snap.lastSupplementFloor ?? v.lastSupplementFloor,
    undoSnapshot: null,
    updatedAt: Date.now(),
  });
  return { ok: true, vault: restored, undoneReason: snap.reason || 'auto' };
}

export function upsertVaultRow(vault, tableKey, rowInput) {
  const v = normalizeVault(vault);
  if (!Array.isArray(v[tableKey])) return { ok: false, vault: v, reason: 'INVALID_TABLE' };
  const row = normalizeRow(tableKey, rowInput);
  if (!row) return { ok: false, vault: v, reason: 'EMPTY_ROW' };
  const list = [...v[tableKey]];
  const idx = list.findIndex((x) => x.id === row.id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...row, updatedAt: Date.now() };
  } else {
    list.unshift(row);
  }
  v[tableKey] = list;
  v.updatedAt = Date.now();
  return { ok: true, vault: v, row };
}

export function deleteVaultRow(vault, tableKey, rowId) {
  const v = normalizeVault(vault);
  if (!Array.isArray(v[tableKey])) return { ok: false, vault: v };
  const before = v[tableKey].length;
  v[tableKey] = v[tableKey].filter((x) => x.id !== rowId);
  v.updatedAt = Date.now();
  return { ok: v[tableKey].length < before, vault: v };
}

// ============================================================================
// 1. 通用 MVU stat_data 轻量快照提取 & 0-Token 变动差分
// ============================================================================

function pickFirstString(obj, keys) {
  if (!obj || typeof obj !== 'object') return '';
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

/**
 * 将任意金河卡的 MVU stat_data 归一为轻量结构快照（仅用于前后对比变动，不直接注入主模型）
 */
export function buildCompactMvuSnapshot(statData, { cardId = '', campusStage = 0, luanhongUnlocked = false } = {}) {
  if (!isPlainObject(statData)) return null;
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const luanhongSealed = cardId === 'jinhe.modern.campus' && !vis.canMentionName;
  const scrubIfSealed = (s) => (luanhongSealed ? scrubLuanhongLeak(String(s || ''), vis) : String(s || ''));
  const snap = {
    date: '',
    place: '',
    presentActors: [],
    actors: {}, // name -> { relation, role, status, events: string[] }
    items: {}, // name -> { holder, desc }
    world: {}, // topic -> state
  };

  // 日期/时间/地点（兼容中英嵌套）
  const envObj =
    statData['环境'] || statData['场景'] || statData['世界'] || statData.scene || statData.environment || statData.world || {};
  snap.date = scrubIfSealed(
    pickFirstString(statData, ['当前日期', '日期', '时间', 'date', 'time', '纪年']) ||
    pickFirstString(envObj, ['当前日期', '日期', '时间', 'date', 'time', '时辰', '节气']),
  );
  snap.place = scrubIfSealed(
    pickFirstString(statData, ['当前地点', '地点', '位置', 'location', 'place']) ||
    pickFirstString(envObj, ['当前地点', '地点', '位置', 'location', 'place']),
  );

  // 人物集合（兼容 角色 / 人物 / 重要人物 / characters / actors / npcs）
  const actorContainers = [
    statData['角色'],
    statData['人物'],
    statData['重要人物'],
    statData['关系'],
    statData.characters,
    statData.actors,
    statData.npcs,
  ].filter(isPlainObject);

  for (const container of actorContainers) {
    for (const [rawKey, val] of Object.entries(container)) {
      if (!rawKey || rawKey.startsWith('_') || rawKey.startsWith('$')) continue;
      if (!isPlainObject(val)) continue;
      const name = pickFirstString(val, ['姓名', '名字', 'name']) || rawKey;
      if (luanhongSealed && /乱红|jinhe\.person\.luanhong/i.test(String(name))) continue;
      const loc = pickFirstString(val, ['当前地点', '所在位置', '位置', '地点', 'location', 'place']);
      if (snap.place && loc && (loc.includes(snap.place) || snap.place.includes(loc))) {
        if (!snap.presentActors.includes(name)) snap.presentActors.push(name);
      }
      const eventsRaw = val['共同经历'] || val['重要经历'] || val['经历'] || val['记忆'] || val.memories || val.events;
      const events = Array.isArray(eventsRaw)
        ? eventsRaw.map((e) => scrubIfSealed(cleanText(typeof e === 'string' ? e : e?.summary || e?.title || '', 120))).filter(Boolean)
        : typeof eventsRaw === 'string' && eventsRaw.trim()
          ? [scrubIfSealed(cleanText(eventsRaw, 120))]
          : [];
      snap.actors[name] = {
        relation: scrubIfSealed(pickFirstString(val, ['关系', '称呼', '身份关系', 'relation', 'relationship'])),
        role: scrubIfSealed(pickFirstString(val, ['身份', '职位', '职业', 'role', 'title'])),
        status: scrubIfSealed(pickFirstString(val, ['状态', '阶段', 'status', 'stage'])),
        events: events.slice(-6),
      };
    }
  }

  // 物品/私产/资产集合
  const itemContainers = [
    statData['物品'],
    statData['道具'],
    statData['背包'],
    statData['私产'],
    statData['信物'],
    statData.items,
    statData.inventory,
    statData.assets,
  ];
  for (const container of itemContainers) {
    if (Array.isArray(container)) {
      for (const entry of container) {
        if (typeof entry === 'string' && entry.trim()) {
          const n = scrubIfSealed(cleanText(entry, 48));
          if (luanhongSealed && /乱红|jinhe\.person\.luanhong/i.test(String(entry))) continue;
          snap.items[n] = { holder: '主角', desc: '' };
        } else if (isPlainObject(entry)) {
          const rawN = pickFirstString(entry, ['名称', '名字', 'name', 'title']);
          if (rawN) {
            if (luanhongSealed && /乱红|jinhe\.person\.luanhong/i.test(String(rawN))) continue;
            const n = scrubIfSealed(rawN);
            snap.items[n] = {
              holder: scrubIfSealed(pickFirstString(entry, ['持有者', '归属', 'holder', 'owner']) || '主角'),
              desc: scrubIfSealed(cleanText(pickFirstString(entry, ['说明', '描述', '来源', '效用', 'desc', 'description']), 120)),
            };
          }
        }
      }
    } else if (isPlainObject(container)) {
      for (const [k, val] of Object.entries(container)) {
        if (!k || k.startsWith('_') || k.startsWith('$')) continue;
        if (luanhongSealed && /乱红|jinhe\.person\.luanhong/i.test(String(k))) continue;
        if (typeof val === 'string' || typeof val === 'number') {
          snap.items[scrubIfSealed(cleanText(k, 48))] = { holder: '主角', desc: scrubIfSealed(cleanText(String(val), 80)) };
        } else if (isPlainObject(val)) {
          const rawN = pickFirstString(val, ['名称', '名字', 'name']) || k;
          if (luanhongSealed && /乱红|jinhe\.person\.luanhong/i.test(String(rawN))) continue;
          snap.items[scrubIfSealed(cleanText(rawN, 48))] = {
            holder: scrubIfSealed(pickFirstString(val, ['持有者', '归属', 'holder', 'owner']) || '主角'),
            desc: scrubIfSealed(cleanText(pickFirstString(val, ['说明', '描述', '状态', 'desc', 'status']), 120)),
          };
        }
      }
    }
  }

  // 势力/世界格局
  const worldContainers = [
    statData['势力'],
    statData['格局'],
    statData['产业'],
    statData['地标'],
    statData.factions,
    statData.landmarks,
  ].filter(isPlainObject);
  for (const container of worldContainers) {
    for (const [k, val] of Object.entries(container)) {
      if (!k || k.startsWith('_') || k.startsWith('$')) continue;
      if (luanhongSealed && /乱红|jinhe\.person\.luanhong/i.test(String(k))) continue;
      const topicKey = scrubIfSealed(cleanText(k, 48));
      if (typeof val === 'string' || typeof val === 'number') {
        snap.world[topicKey] = scrubIfSealed(cleanText(String(val), 140));
      } else if (isPlainObject(val)) {
        const summary = [
          pickFirstString(val, ['态度', '立场', '状态', '等级', 'status', 'stance']),
          pickFirstString(val, ['说明', '备注', '变化', 'note', 'desc']),
        ]
          .filter(Boolean)
          .join(' · ');
        if (summary) snap.world[topicKey] = scrubIfSealed(cleanText(summary, 140));
      }
    }
  }

  return snap;
}

/**
 * 本地 0-Token MVU 变动提取：对比上次快照与当前 MVU，只将「有意义的变化」自动落表
 */
export function extractMvuDiffToVault(
  vault,
  currentStatData,
  { floor = null, swipeId = null, recordUndo = false, allowFloorRollback = false, cardId = '', campusStage = 0, luanhongUnlocked = false } = {},
) {
  const v = normalizeVault(vault);
  const curr = buildCompactMvuSnapshot(currentStatData, { cardId, campusStage, luanhongUnlocked });
  if (!curr) {
    return { vault: v, synced: false, changes: [], diffSummary: '', anchors: { date: '', place: '', presentActors: [] } };
  }
  const hasNumericFloor = floor != null && Number.isFinite(Number(floor));
  const isLowerFloor = v.lastMvuFloor != null && hasNumericFloor && Number(floor) < Number(v.lastMvuFloor);
  // 单调楼层保护：禁止旧楼层异步回包覆盖更新楼层的 MVU 快照；真实删楼后的主动同步（allowFloorRollback）允许按当前有效楼重建
  if (isLowerFloor && !allowFloorRollback) {
    return {
      vault: v,
      synced: false,
      changes: [],
      diffSummary: '',
      skippedStaleFloor: true,
      anchors: { date: curr.date || '', place: curr.place || '', presentActors: curr.presentActors || [] },
    };
  }
  const rolledBackFromFloor = isLowerFloor && allowFloorRollback ? Number(v.lastMvuFloor) : null;

  const prev = rolledBackFromFloor !== null ? null : v.lastMvuSnapshot;
  const changes = [];
  const next = normalizeVault(v);
  if (recordUndo) {
    next.undoSnapshot = createUndoSnapshot(v, 'mvu_diff');
  }
  if (rolledBackFromFloor !== null) {
    const targetFloor = Number(floor);
    const keepRow = (row) => row?.locked || row?.sourceFloor == null || Number(row.sourceFloor) <= targetFloor;
    next.events = next.events.filter(keepRow);
    next.characters = next.characters.filter(keepRow);
    next.threads = next.threads.filter(keepRow);
    next.world = next.world.filter(keepRow);
    next.items = next.items.filter(keepRow);
    if (Number.isFinite(Number(next.lastSupplementFloor))) {
      next.lastSupplementFloor = Math.min(Number(next.lastSupplementFloor), targetFloor);
    }
  }

  const now = Date.now();
  const findChar = (name) => next.characters.find((c) => c.name === name);
  const findItem = (name) => next.items.find((it) => it.name === name);
  const findWorld = (topic) => next.world.find((w) => w.topic === topic);

  // 1) 人物变动（首次登场 / 关系标签变化 / 新增共同经历）
  for (const [name, info] of Object.entries(curr.actors)) {
    const prevInfo = prev?.actors?.[name] || null;
    let charRow = findChar(name);
    if (!prevInfo && !charRow) {
      charRow = normalizeRow('characters', {
        name,
        role: info.role || '',
        relationNotes: info.relation ? `初始关系：${info.relation}` : '',
        source: 'mvu_diff',
        sourceFloor: floor,
        sourceSwipe: swipeId,
        updatedAt: now,
      });
      if (charRow) {
        next.characters.unshift(charRow);
        changes.push(`人物建档：${name}${info.role ? `（${info.role}）` : ''}`);
      }
    } else if (prevInfo && info.relation && info.relation !== prevInfo.relation) {
      const note = `关系变为「${info.relation}」${curr.date ? `（${curr.date}）` : ''}`;
      if (charRow && !charRow.locked) {
        charRow.relationNotes = cleanText([charRow.relationNotes, note].filter(Boolean).join('；'), 240);
        charRow.sourceFloor = floor ?? charRow.sourceFloor;
        charRow.sourceSwipe = swipeId ?? charRow.sourceSwipe;
        charRow.updatedAt = now;
      } else if (!charRow) {
        const created = normalizeRow('characters', {
          name,
          role: info.role || '',
          relationNotes: note,
          source: 'mvu_diff',
          sourceFloor: floor,
          sourceSwipe: swipeId,
          updatedAt: now,
        });
        if (created) next.characters.unshift(created);
      }
      changes.push(`${name}${note}`);
    }

    // 新增共同经历
    const prevEvents = new Set(prevInfo?.events || []);
    for (const evText of info.events || []) {
      if (!evText || prevEvents.has(evText)) continue;
      if (prev) {
        const evRow = normalizeRow('events', {
          title: `${name}：${evText.slice(0, 22)}`,
          timeLabel: curr.date || '',
          place: curr.place || '',
          actors: [name],
          detail: evText,
          source: 'mvu_diff',
          sourceFloor: floor,
          sourceSwipe: swipeId,
          updatedAt: now,
        });
        if (evRow) {
          next.events.unshift(evRow);
          changes.push(`人物经历：${name} — ${evText.slice(0, 32)}`);
        }
      }
    }
  }

  // 2) 物品/资产变动（首次获得或归属变更）
  if (prev) {
    for (const [itemName, info] of Object.entries(curr.items)) {
      const prevInfo = prev.items?.[itemName];
      if (!prevInfo) {
        const existing = findItem(itemName);
        if (!existing) {
          const row = normalizeRow('items', {
            name: itemName,
            holder: info.holder || '主角',
            provenance: cleanText([curr.date, curr.place, info.desc].filter(Boolean).join(' · '), 200),
            source: 'mvu_diff',
            sourceFloor: floor,
            sourceSwipe: swipeId,
            updatedAt: now,
          });
          if (row) {
            next.items.unshift(row);
            changes.push(`获得物品/资产：${itemName}${info.holder ? `（归属：${info.holder}）` : ''}`);
          }
        }
      } else if (info.holder && info.holder !== prevInfo.holder) {
        const existing = findItem(itemName);
        if (existing && !existing.locked) {
          existing.holder = info.holder;
          existing.provenance = cleanText(
            [existing.provenance, `转归 ${info.holder}`].filter(Boolean).join('；'),
            200,
          );
          existing.sourceFloor = floor ?? existing.sourceFloor;
          existing.sourceSwipe = swipeId ?? existing.sourceSwipe;
          existing.updatedAt = now;
        }
        changes.push(`物品易主：${itemName} → ${info.holder}`);
      }
    }

    // 3) 势力/世界格局变动
    for (const [topic, state] of Object.entries(curr.world)) {
      const prevState = prev.world?.[topic];
      if (state && state !== prevState) {
        const existing = findWorld(topic);
        if (existing && !existing.locked) {
          existing.state = state;
          existing.sourceFloor = floor ?? existing.sourceFloor;
          existing.sourceSwipe = swipeId ?? existing.sourceSwipe;
          existing.updatedAt = now;
        } else if (!existing) {
          const row = normalizeRow('world', {
            topic,
            category: '格局',
            state,
            source: 'mvu_diff',
            sourceFloor: floor,
            sourceSwipe: swipeId,
            updatedAt: now,
          });
          if (row) next.world.unshift(row);
        }
        changes.push(`世界/势力变动：${topic} → ${state}`);
      }
    }
  }

  next.lastMvuSnapshot = curr;
  if (floor != null && Number.isFinite(Number(floor))) {
    next.lastMvuFloor = Number(floor);
  }
  if (changes.length > 0) {
    next.updatedAt = now;
  } else if (recordUndo) {
    // 没有任何变动则不覆盖原有撤销点
    next.undoSnapshot = v.undoSnapshot;
  }

  return {
    vault: next,
    synced: true,
    skippedStaleFloor: false,
    rolledBackFromFloor,
    changes,
    diffSummary: changes.join('\n'),
    anchors: {
      date: curr.date,
      place: curr.place,
      presentActors: curr.presentActors,
    },
  };
}

// ============================================================================
// 2. 副模型轻量补记（只补 MVU 记不到的细节）& 本地 L0 降级
// ============================================================================

export function buildVaultSupplementPrompt({
  messages = [],
  floorRange = [0, 0],
  mvuDiffSummary = '',
  anchors = {},
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
  memoryPrompts = null,
  stContext = null,
} = {}) {
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const [startF, endF] = floorRange;
  const slice = [];
  for (let i = Math.max(0, startF); i <= Math.min(messages.length - 1, endF); i += 1) {
    const m = messages[i];
    if (!m) continue;
    const speaker = m.is_user ? '玩家' : m.name || '角色/旁白';
    const body = scrubLuanhongLeak(cleanText(m.mes || '', 700), vis);
    if (body) slice.push(`[${i}楼 · ${speaker}] ${body}`);
  }
  const transcript = slice.join('\n').slice(0, 4200);

  const lockedContractPrompt = [
    '你是金河宇宙的「结构化记忆整理员」。',
    '核心原则：角色卡的 MVU 变量系统已经自动记录了当前好感、地点、金钱、衣着等实时数值，你【严禁】重复抄录这些实时数值。',
    '你只负责补记 MVU 记不到的叙事细节，严格输出合法 JSON（不要附加任何 Markdown 解释文字）：',
    '{',
    '  "events": [{"title":"短标题","timeLabel":"时间","place":"地点","actors":["人物"],"detail":"150~320字剧情细录，保留关键对话原话、情绪转折与前因后果"}],',
    '  "characters": [{"name":"人物名","impression":"对主角的态度/印象变化","habits":"展露的小习惯/口癖/弱点","quotes":"令人印象深刻的对话原话","relationNotes":"恩怨/人情/隐秘关联"}],',
    '  "threads": [{"title":"约定/伏笔/秘密标题","detail":"具体内容","parties":["相关人"],"witnesses":["现场知情人，空数组代表公开"],"status":"active|resolved|exposed"}],',
    '  "world": [{"topic":"势力/地标/规则名","category":"势力|地标|格局","state":"最新状态","impact":"对主角的影响"}],',
    '  "items": [{"name":"重要物品/信物名","holder":"持有者","provenance":"来历与意义","effect":"作用","heirloom":false}]',
    '}',
    '要求：',
    '1. 没发生变化的表直接返回空数组 []，宁缺毋滥，不要编造。',
    '2. threads 中若是私下约定或秘密，务必准确填写 witnesses（仅含真正在场知情的人物名），用于防串台隔离。',
    '3. 不要使用特定时代的固定称呼，保持与原文语境一致。',
  ].join('\n');

  const userPrompt = [
    anchors.date || anchors.place
      ? `【当前时空锚点】时间：${anchors.date || '见原文'} ｜ 地点：${anchors.place || '见原文'} ｜ 在场人物：${(anchors.presentActors || []).join('、') || '见原文'}`
      : '',
    mvuDiffSummary ? `【MVU 本段已自动捕获的变动（请勿重复照抄）】\n${mvuDiffSummary}` : '',
    `【待补记的第 ${startF}~${endF} 楼正文】\n${transcript}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const composed = composeMemoryMessages({
    taskType: 'vault',
    lockedContractPrompt,
    userContent: userPrompt,
    memoryPrompts,
    stContext,
  });

  return {
    systemPrompt: composed.systemPrompt,
    userPrompt: composed.userPrompt,
    messages: composed.messages,
    resolvedPreset: composed.resolvedPreset,
    transcript,
  };
}

export function parseVaultSupplementJson(rawText, { cardId = null, campusStage = 0, luanhongUnlocked = false } = {}) {
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const text = String(rawText || '').trim();
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    if (!parsed || typeof parsed !== 'object') return null;
    const scrubObj = (obj) => {
      if (typeof obj === 'string') return scrubLuanhongLeak(obj, vis);
      if (Array.isArray(obj)) return obj.map(scrubObj);
      if (obj && typeof obj === 'object') {
        const out = {};
        for (const [k, val] of Object.entries(obj)) out[k] = scrubObj(val);
        return out;
      }
      return obj;
    };
    return scrubObj({
      events: Array.isArray(parsed.events) ? parsed.events.slice(0, 4) : [],
      characters: Array.isArray(parsed.characters) ? parsed.characters.slice(0, 6) : [],
      threads: Array.isArray(parsed.threads) ? parsed.threads.slice(0, 5) : [],
      world: Array.isArray(parsed.world) ? parsed.world.slice(0, 4) : [],
      items: Array.isArray(parsed.items) ? parsed.items.slice(0, 4) : [],
    });
  } catch {
    return null;
  }
}

/**
 * 本地 0-Token 兜底补记（未配置副模型或副模型超时时使用）
 */
export function extractLocalVaultSupplement({
  messages = [],
  floorRange = [0, 0],
  anchors = {},
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const [startF, endF] = floorRange;
  const snippets = [];
  const quotes = [];
  const threads = [];

  for (let i = Math.max(0, startF); i <= Math.min(messages.length - 1, endF); i += 1) {
    const m = messages[i];
    if (!m) continue;
    const body = scrubLuanhongLeak(cleanText(m.mes || '', 600), vis);
    if (!body) continue;
    snippets.push(body.slice(0, 140));
    const qMatches = body.match(/[「“][^」”]{6,60}[」”]/g);
    if (qMatches) {
      for (const q of qMatches.slice(0, 2)) quotes.push(q);
    }
    if (/约定|答应|秘密|别告诉|保密|欠你|日后|发誓|条件/.test(body)) {
      const sentence = body.split(/[。！？\n]/).find((s) => /约定|答应|秘密|别告诉|保密|欠你|日后|发誓|条件/.test(s));
      if (sentence) {
        threads.push({
          title: cleanText(sentence, 28),
          detail: cleanText(sentence, 160),
          parties: anchors.presentActors || [],
          witnesses: anchors.presentActors || [],
          status: 'active',
        });
      }
    }
  }

  const events = [];
  if (snippets.length > 0) {
    const detail = cleanText(
      [snippets.join('；'), quotes.length ? `关键原话：${quotes.slice(0, 2).join(' / ')}` : ''].filter(Boolean).join(' '),
      340,
    );
    events.push({
      title: `第 ${startF}~${endF} 楼纪要${anchors.place ? ` · ${anchors.place}` : ''}`,
      timeLabel: anchors.date || '',
      place: anchors.place || '',
      actors: anchors.presentActors || [],
      detail,
    });
  }

  return {
    events,
    characters: [],
    threads: threads.slice(0, 2),
    world: [],
    items: [],
  };
}

export function applySupplementToVault(
  vault,
  supplement,
  { source = 'sub_model', floor = null, swipeId = null, sourceFloors = null, recordUndo = true } = {},
) {
  const v = normalizeVault(vault);
  if (!supplement || typeof supplement !== 'object') {
    return { vault: v, addedCount: 0, updatedCount: 0 };
  }
  const next = normalizeVault(v);
  if (recordUndo) {
    next.undoSnapshot = createUndoSnapshot(v, source);
  }
  const now = Date.now();
  const normalizedFloors = normalizeSourceFloors(sourceFloors);
  let addedCount = 0;
  let updatedCount = 0;

  // events: 按标题去重追加
  for (const raw of supplement.events || []) {
    const row = normalizeRow('events', { ...raw, source, sourceFloor: floor, sourceSwipe: swipeId, sourceFloors: normalizedFloors, updatedAt: now });
    if (!row) continue;
    const dup = next.events.find((e) => e.title === row.title && e.sourceFloor === row.sourceFloor);
    if (dup) {
      if (!dup.locked) {
        dup.detail = row.detail || dup.detail;
        if (normalizedFloors.length) dup.sourceFloors = normalizedFloors;
        dup.updatedAt = now;
        updatedCount += 1;
      }
    } else {
      next.events.unshift(row);
      addedCount += 1;
    }
  }

  // characters: 按人物名合并（尊重锁定）
  for (const raw of supplement.characters || []) {
    const row = normalizeRow('characters', { ...raw, source, sourceFloor: floor, sourceSwipe: swipeId, sourceFloors: normalizedFloors, updatedAt: now });
    if (!row) continue;
    const existing = next.characters.find((c) => c.name === row.name);
    if (existing) {
      if (!existing.locked) {
        if (row.role) existing.role = row.role;
        if (row.impression) existing.impression = row.impression;
        if (row.habits) existing.habits = cleanText([existing.habits, row.habits].filter(Boolean).join('；'), 180);
        if (row.quotes) existing.quotes = cleanText([existing.quotes, row.quotes].filter(Boolean).join(' / '), 180);
        if (row.relationNotes) {
          existing.relationNotes = cleanText([existing.relationNotes, row.relationNotes].filter(Boolean).join('；'), 240);
        }
        existing.sourceFloor = floor ?? existing.sourceFloor;
        existing.sourceSwipe = swipeId ?? existing.sourceSwipe;
        if (normalizedFloors.length) existing.sourceFloors = normalizedFloors;
        existing.updatedAt = now;
        updatedCount += 1;
      }
    } else {
      next.characters.unshift(row);
      addedCount += 1;
    }
  }

  // threads: 按标题合并状态与详情
  for (const raw of supplement.threads || []) {
    const row = normalizeRow('threads', { ...raw, source, sourceFloor: floor, sourceSwipe: swipeId, sourceFloors: normalizedFloors, updatedAt: now });
    if (!row) continue;
    const existing = next.threads.find((t) => t.title === row.title);
    if (existing) {
      if (!existing.locked) {
        existing.detail = row.detail || existing.detail;
        existing.status = row.status || existing.status;
        if (row.witnesses.length) existing.witnesses = Array.from(new Set([...existing.witnesses, ...row.witnesses]));
        existing.sourceFloor = floor ?? existing.sourceFloor;
        existing.sourceSwipe = swipeId ?? existing.sourceSwipe;
        if (normalizedFloors.length) existing.sourceFloors = normalizedFloors;
        existing.updatedAt = now;
        updatedCount += 1;
      }
    } else {
      next.threads.unshift(row);
      addedCount += 1;
    }
  }

  // world: 按 topic 合并
  for (const raw of supplement.world || []) {
    const row = normalizeRow('world', { ...raw, source, sourceFloor: floor, sourceSwipe: swipeId, sourceFloors: normalizedFloors, updatedAt: now });
    if (!row) continue;
    const existing = next.world.find((w) => w.topic === row.topic);
    if (existing) {
      if (!existing.locked) {
        existing.state = row.state || existing.state;
        if (row.impact) existing.impact = row.impact;
        existing.sourceFloor = floor ?? existing.sourceFloor;
        existing.sourceSwipe = swipeId ?? existing.sourceSwipe;
        if (normalizedFloors.length) existing.sourceFloors = normalizedFloors;
        existing.updatedAt = now;
        updatedCount += 1;
      }
    } else {
      next.world.unshift(row);
      addedCount += 1;
    }
  }

  // items: 按 name 合并
  for (const raw of supplement.items || []) {
    const row = normalizeRow('items', { ...raw, source, sourceFloor: floor, sourceSwipe: swipeId, sourceFloors: normalizedFloors, updatedAt: now });
    if (!row) continue;
    const existing = next.items.find((it) => it.name === row.name);
    if (existing) {
      if (!existing.locked) {
        if (row.holder) existing.holder = row.holder;
        if (row.provenance) existing.provenance = row.provenance;
        if (row.effect) existing.effect = row.effect;
        if (row.heirloom) existing.heirloom = true;
        existing.sourceFloor = floor ?? existing.sourceFloor;
        existing.sourceSwipe = swipeId ?? existing.sourceSwipe;
        if (normalizedFloors.length) existing.sourceFloors = normalizedFloors;
        existing.updatedAt = now;
        updatedCount += 1;
      }
    } else {
      next.items.unshift(row);
      addedCount += 1;
    }
  }

  if (floor != null && Number.isFinite(Number(floor))) {
    next.lastSupplementFloor = Math.max(next.lastSupplementFloor, Number(floor));
  }
  if (addedCount > 0 || updatedCount > 0) {
    next.updatedAt = now;
  } else if (recordUndo) {
    next.undoSnapshot = v.undoSnapshot;
  }

  return { vault: next, addedCount, updatedCount };
}

// ============================================================================
// 3. 楼层与刷卡安全过滤（删楼 / 切分支 / 刷卡自动隐身）
// ============================================================================

export function filterVaultByLiveMessages(vault, liveMessages = null) {
  const v = normalizeVault(vault);
  if (!Array.isArray(liveMessages)) {
    return { filtered: v, hiddenCount: 0 };
  }
  const maxFloor = liveMessages.length - 1;
  let hiddenCount = 0;

  const keepRow = (row) => {
    if (!row) return false;
    if (row.locked || row.source === 'manual') return true;
    const floors = Array.isArray(row.sourceFloors) ? row.sourceFloors : [];
    if (floors.length > 0) {
      for (const sf of floors) {
        if (sf.floor > maxFloor) {
          hiddenCount += 1;
          return false;
        }
        const msg = liveMessages[sf.floor];
        if (!msg) {
          hiddenCount += 1;
          return false;
        }
        if (sf.swipeId != null && msg.swipe_id != null && Number(msg.swipe_id) !== Number(sf.swipeId)) {
          hiddenCount += 1;
          return false;
        }
        if (sf.hash && computeFloorFingerprint(msg) !== sf.hash) {
          hiddenCount += 1;
          return false;
        }
      }
      return true;
    }
    if (row.sourceFloor != null && row.sourceFloor > maxFloor) {
      hiddenCount += 1;
      return false;
    }
    if (row.sourceFloor != null && row.sourceSwipe != null) {
      const msg = liveMessages[row.sourceFloor];
      if (!msg || (msg.swipe_id != null && Number(msg.swipe_id) !== Number(row.sourceSwipe))) {
        hiddenCount += 1;
        return false;
      }
    }
    return true;
  };

  return {
    filtered: {
      ...v,
      events: v.events.filter(keepRow),
      characters: v.characters.filter(keepRow),
      threads: v.threads.filter(keepRow),
      world: v.world.filter(keepRow),
      items: v.items.filter(keepRow),
    },
    hiddenCount,
  };
}

// ============================================================================
// 4. 分层硬预算注入拼装（原生耳目司隔离 + 乱红防剧透）
// ============================================================================

export function buildVaultPromptInjection({
  vault,
  budgetPreset = 'balanced',
  maxChars = null,
  presentActorNames = [],
  placeName = '',
  recentText = '',
  liveMessages = null,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const hasExplicitMax = maxChars !== null && maxChars !== undefined && maxChars !== '' && Number.isFinite(Number(maxChars));
  const unlimitedBudget = hasExplicitMax && Number(maxChars) <= 0;
  const budgetChars = unlimitedBudget
    ? 0
    : hasExplicitMax && Number(maxChars) > 0
      ? Math.round(Number(maxChars))
      : VAULT_BUDGET_CHARS[budgetPreset] || VAULT_BUDGET_CHARS.balanced;
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const { filtered, hiddenCount } = filterVaultByLiveMessages(vault, liveMessages);

  const presentSet = new Set(normalizeStrList(presentActorNames, 20, 32));
  const recentStr = String(recentText || '');
  const placeStr = String(placeName || '');

  const lines = [];
  const included = [];
  const blockedByEarmusi = [];
  let usedChars = 0;

  const tryPush = (section, label, text, id = '') => {
    const safe = scrubLuanhongLeak(cleanText(text, unlimitedBudget ? 100000 : 360), vis);
    if (!safe) return false;
    const line = `- ${safe}`;
    if (!unlimitedBudget && usedChars + line.length + 2 > budgetChars) return false;
    lines.push({ section, line });
    usedChars += line.length + 1;
    included.push({ section, id, label, chars: line.length });
    return true;
  };

  // Layer 1: 玩家置顶备忘（最高优先级，完整保留多行铁律，不压平换行）
  if (filtered.playerMemo) {
    const memoLines = String(filtered.playerMemo)
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => scrubLuanhongLeak(l.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim(), vis))
      .filter(Boolean);
    const memoBody = unlimitedBudget ? memoLines.join('\n') : memoLines.join('\n').slice(0, 600);
    if (memoBody) {
      const remaining = unlimitedBudget ? memoBody.length : Math.max(0, budgetChars - usedChars - 4);
      const clipped = remaining > 0 ? memoBody.slice(0, remaining) : '';
      if (clipped) {
        const formatted = clipped
          .split('\n')
          .map((l) => `- ${l}`)
          .join('\n');
        lines.push({ section: '玩家铁律与备忘', line: formatted });
        usedChars += formatted.length + 1;
        included.push({ section: '玩家铁律与备忘', id: 'playerMemo', label: 'playerMemo', chars: formatted.length });
      }
    }
  }

  // Layer 2: 在场或近期提及的人物记忆
  const scoredChars = filtered.characters
    .map((c) => {
      let score = 0;
      if (presentSet.has(c.name)) score += 100;
      if (recentStr.includes(c.name)) score += 50;
      if (c.locked) score += 20;
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.c.updatedAt || 0) - (a.c.updatedAt || 0));

  for (const { c } of scoredChars) {
    const parts = [
      `${c.name}${c.role ? `（${c.role}）` : ''}`,
      c.impression ? `印象：${c.impression}` : '',
      c.habits ? `习惯：${c.habits}` : '',
      c.relationNotes ? `关联：${c.relationNotes}` : '',
      c.quotes ? `原话：${c.quotes}` : '',
    ].filter(Boolean);
    if (parts.length > 1) {
      tryPush('在场/提及人物记忆', c.name, parts.join('；'), c.id);
    }
  }

  // Layer 3: 进行中的伏笔与约定（原生耳目司隔离）
  const activeThreads = filtered.threads
    .filter((t) => t.status === 'active')
    .sort((a, b) => (b.locked ? 1 : 0) - (a.locked ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));

  for (const t of activeThreads) {
    const hasWitnessLimit = Array.isArray(t.witnesses) && t.witnesses.length > 0;
    if (hasWitnessLimit && presentSet.size > 0) {
      const anyWitnessPresent = t.witnesses.some((w) => presentSet.has(w));
      const hasOutsiderPresent = [...presentSet].some(
        (p) => p !== '主角' && p !== '你' && !t.witnesses.includes(p),
      );
      const mentionedNow = recentStr.includes(t.title);
      if (hasOutsiderPresent || (!anyWitnessPresent && !mentionedNow)) {
        blockedByEarmusi.push({ id: t.id, title: t.title, witnesses: t.witnesses });
        continue;
      }
    }
    const tag = hasWitnessLimit ? `[仅${t.witnesses.join('/')}知情]` : '[公开/未了]';
    tryPush('未了伏笔与约定', t.title, `${tag} ${t.title}：${t.detail}`, t.id);
  }

  // Layer 4: 世界与势力（常驻精简）
  const worldSorted = [...filtered.world].sort(
    (a, b) => (b.locked ? 1 : 0) - (a.locked ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0),
  );
  for (const w of worldSorted.slice(0, 6)) {
    tryPush('世界与势力格局', w.topic, `${w.topic}：${w.state}${w.impact ? `（${w.impact}）` : ''}`, w.id);
  }

  // Layer 5: 重要物品（优先提及/在场持有者/传承物）
  const scoredItems = filtered.items
    .map((it) => {
      let score = 0;
      if (recentStr.includes(it.name)) score += 60;
      if (it.holder && presentSet.has(it.holder)) score += 30;
      if (it.heirloom) score += 25;
      if (it.locked) score += 15;
      return { it, score };
    })
    .filter((x) => x.score > 0 || filtered.items.length <= 4)
    .sort((a, b) => b.score - a.score || (b.it.updatedAt || 0) - (a.it.updatedAt || 0));

  for (const { it } of scoredItems.slice(0, 5)) {
    tryPush(
      '重要物品与信物',
      it.name,
      `${it.name}${it.heirloom ? '[传承]' : ''}${it.holder ? `（持有：${it.holder}）` : ''}：${it.provenance || it.effect || '关键物品'}`,
      it.id,
    );
  }

  // Layer 6: 剧情细录（按在场人物、地点、近期文本关键词召回）
  const scoredEvents = filtered.events
    .map((ev) => {
      let score = 0;
      if (ev.locked) score += 40;
      if (placeStr && ev.place && (ev.place.includes(placeStr) || placeStr.includes(ev.place))) score += 35;
      for (const a of ev.actors || []) {
        if (presentSet.has(a)) score += 30;
        if (recentStr.includes(a)) score += 20;
      }
      if (ev.title && recentStr.includes(ev.title.slice(0, 4))) score += 25;
      return { ev, score };
    })
    .sort((a, b) => b.score - a.score || (b.ev.updatedAt || 0) - (a.ev.updatedAt || 0));

  for (const { ev } of scoredEvents.slice(0, 4)) {
    const head = [ev.timeLabel, ev.place, ev.title].filter(Boolean).join(' · ');
    tryPush('相关剧情细录', ev.title, `${head}：${ev.detail}`, ev.id);
  }

  if (lines.length === 0) {
    return {
      promptText: '',
      totalChars: 0,
      estimatedTokens: 0,
      included: [],
      blockedByEarmusi,
      hiddenByFloorOrSwipe: hiddenCount,
      budgetChars,
    };
  }

  // 按分组归类输出，清晰易读
  const grouped = new Map();
  for (const item of lines) {
    if (!grouped.has(item.section)) grouped.set(item.section, []);
    grouped.get(item.section).push(item.line);
  }
  const chunks = ['【金河结构化记忆（仅含 MVU 未涵盖的细节与变动）】'];
  for (const [sec, secLines] of grouped.entries()) {
    chunks.push(`[${sec}]`);
    chunks.push(...secLines);
  }
  const joined = chunks.join('\n');
  const promptText = unlimitedBudget ? joined : joined.slice(0, budgetChars + 120);

  return {
    promptText,
    totalChars: promptText.length,
    estimatedTokens: Math.ceil(promptText.length / 1.5),
    included,
    blockedByEarmusi,
    hiddenByFloorOrSwipe: hiddenCount,
    budgetChars,
  };
}

/**
 * 为「细察密档」与「暗室小剧场」提取某一位人物的专属结构化记忆片段
 */
export function buildActorVaultContext(
  vault,
  actorName,
  { maxChars = 420, cardId = null, campusStage = 0, luanhongUnlocked = false, liveMessages = null } = {},
) {
  const name = cleanText(actorName, 36);
  if (!name || !vault) return '';
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const { filtered } = filterVaultByLiveMessages(vault, liveMessages);
  const parts = [];

  const charRow = filtered.characters.find((c) => c.name === name || c.name.includes(name) || name.includes(c.name));
  if (charRow) {
    const segs = [
      charRow.impression ? `印象：${charRow.impression}` : '',
      charRow.habits ? `习惯：${charRow.habits}` : '',
      charRow.relationNotes ? `关系/恩怨：${charRow.relationNotes}` : '',
      charRow.quotes ? `原话：${charRow.quotes}` : '',
    ].filter(Boolean);
    if (segs.length) parts.push(`【人物记忆】${segs.join('；')}`);
  }

  const relThreads = filtered.threads
    .filter((t) => {
      if (t.status !== 'active') return false;
      const hasWitnessLimit = Array.isArray(t.witnesses) && t.witnesses.length > 0;
      if (hasWitnessLimit && !t.witnesses.includes(name)) return false;
      return (t.parties || []).includes(name) || (t.witnesses || []).includes(name) || t.detail.includes(name);
    })
    .slice(0, 2);
  if (relThreads.length) {
    parts.push(`【约定/秘密】${relThreads.map((t) => `${t.title}（${t.detail}）`).join('；')}`);
  }

  const relItems = filtered.items
    .filter((it) => it.holder === name || (it.provenance || '').includes(name))
    .slice(0, 2);
  if (relItems.length) {
    parts.push(`【关联物品】${relItems.map((it) => `${it.name}（${it.provenance || it.holder}）`).join('；')}`);
  }

  const relEvents = filtered.events
    .filter((ev) => (ev.actors || []).includes(name) || ev.detail.includes(name))
    .slice(0, 2);
  if (relEvents.length) {
    parts.push(`【近期细录】${relEvents.map((ev) => `${ev.title}：${ev.detail.slice(0, 90)}`).join('；')}`);
  }

  return scrubLuanhongLeak(parts.join('\n'), vis).slice(0, maxChars);
}

/**
 * 从结构化记忆表提取可刻入「万世石碑」的跨世传承物、世界格局与重大事件
 */
export function extractVaultStoneHighlights(
  vault,
  { cardId = null, campusStage = 0, luanhongUnlocked = false, liveMessages = null } = {},
) {
  const vis = evaluateLuanhongVisibility({ cardId, campusStage, explicitlyUnlocked: luanhongUnlocked });
  const { filtered } = filterVaultByLiveMessages(vault, liveMessages);
  const clean = (s, max = 60) => scrubLuanhongLeak(cleanText(s, max), vis);

  const heirlooms = filtered.items
    .filter((it) => it.heirloom)
    .slice(0, 6)
    .map((it) => ({
      name: clean(it.name, 24),
      holder: clean(it.holder, 20),
      note: clean(it.provenance || it.effect || '跨世传承物', 60),
    }))
    .filter((x) => x.name);

  const worldHighlights = filtered.world
    .slice(0, 5)
    .map((w) => clean(`${w.topic}：${w.state}`, 64))
    .filter(Boolean);

  const eventHighlights = [...filtered.events]
    .sort((a, b) => (b.locked ? 1 : 0) - (a.locked ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 5)
    .map((ev) => clean(`${ev.title}：${ev.detail}`, 80))
    .filter(Boolean);

  return { heirlooms, worldHighlights, eventHighlights };
}

/**
 * 长局防膨胀：将早期未锁定的剧情细录合并精简为一条阶段纪要（支持一键撤销）
 */
export function compactOldVaultEvents(vault, { keepRecent = 10, recordUndo = true } = {}) {
  const v = normalizeVault(vault);
  const locked = v.events.filter((e) => e.locked);
  const unlocked = v.events.filter((e) => !e.locked);
  if (unlocked.length <= keepRecent) {
    return { ok: false, vault: v, mergedCount: 0, reason: 'NOT_ENOUGH_EVENTS' };
  }
  const next = normalizeVault(v);
  if (recordUndo) {
    next.undoSnapshot = createUndoSnapshot(v, 'compact_events');
  }
  const kept = unlocked.slice(0, keepRecent);
  const toMerge = unlocked.slice(keepRecent);
  const actors = Array.from(new Set(toMerge.flatMap((e) => e.actors || []))).slice(0, 10);
  const mergedDetail = cleanText(
    toMerge
      .reverse()
      .map((e) => `${e.title}：${(e.detail || '').slice(0, 48)}`)
      .join('；'),
    400,
  );
  const summaryRow = normalizeRow('events', {
    title: `早期剧情精简合集（合并 ${toMerge.length} 条）`,
    timeLabel: toMerge[0]?.timeLabel || '',
    place: toMerge[0]?.place || '',
    actors,
    detail: mergedDetail,
    source: 'local',
    sourceFloor: toMerge[toMerge.length - 1]?.sourceFloor ?? null,
    updatedAt: Date.now(),
  });
  next.events = [...locked, ...kept, ...(summaryRow ? [summaryRow] : [])];
  next.updatedAt = Date.now();
  return { ok: true, vault: next, mergedCount: toMerge.length, summaryRow };
}
