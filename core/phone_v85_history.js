/**
 * 金河宇宙 OS 8.5 · P6 生活记录、私人备忘录、日历与全机中文增量搜索（懒加载，零 DOM）
 *
 * 边界原则（大中枢管理游戏，随身机在世界里生活）：
 * - 剧情记忆、人物记忆、世界变化、伏笔与约定、AI 自动总结与召回统一归大中枢「金河太史令」；
 * - 手机取消独立记忆本 App，不建第二套记忆库，只保留真实手机生活记录：
 *   1. 私人备忘录：玩家自己的便签、清单、私人想法，默认不进入 AI 上下文；
 *      仅当玩家主动选中某条点击「收藏到太史令」并经二次确认后，才生成移交载荷交给大中枢。
 *   2. 生活日历：约会、生日、预约、活动提醒（可复用 P7 约定数据），锁屏脱敏、过滤隐藏人物。
 *   3. 全机搜索：仅存本档有权访问的最小检索字段，完整词/双字倒排/别名，先权限复验再计数，
 *      锁屏只搜应用，删楼/隐藏/撤权即摘除，重建零重复、零模型调用。
 */

export const SEARCH_GROUPS = Object.freeze([
  'app', 'acquaintance', 'wechat', 'platform', 'place', 'order', 'album', 'call', 'note', 'calendar',
]);

/**
 * 1. 私人备忘录管理器（默认绝不进入 AI 上下文，支持显式二次确认「收藏到太史令」）
 */
export function createPrivateNotesManager(initialNotes = []) {
  const notes = new Map();
  const pendingHandoffs = new Map(); // token -> { noteId, createdAt }
  let seq = 0;

  const normalizeNote = (raw = {}) => {
    const id = String(raw.id || '').trim() || `note_${++seq}`;
    const checklist = Array.isArray(raw.checklist)
      ? raw.checklist.map((item, i) => ({
        id: String(item?.id || `chk_${i + 1}`),
        text: String(item?.text || '').trim(),
        done: Boolean(item?.done),
      })).filter((item) => item.text)
      : [];
    return {
      id,
      title: String(raw.title || '').trim(),
      body: String(raw.body ?? raw.text ?? '').trim(),
      checklist,
      tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t || '').trim()).filter(Boolean) : [],
      pinned: Boolean(raw.pinned),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      // 硬红线：手机私人备忘默认绝不进入 AI 上下文、社交或主线
      entersModel: false,
      entersSocial: false,
      entersMainline: false,
      syncedToTaishiling: Boolean(raw.syncedToTaishiling),
      taishilingHandoffId: String(raw.taishilingHandoffId || ''),
    };
  };

  for (const n of (Array.isArray(initialNotes) ? initialNotes : [])) {
    const norm = normalizeNote(n);
    notes.set(norm.id, norm);
  }

  return {
    upsert(input = {}) {
      const existing = input.id ? notes.get(String(input.id)) : null;
      const merged = normalizeNote({
        ...(existing || {}),
        ...input,
        updatedAt: Number(input.updatedAt) || Date.now(),
      });
      notes.set(merged.id, merged);
      return { ...merged };
    },

    toggleChecklistItem(noteId, itemId) {
      const n = notes.get(String(noteId || ''));
      if (!n) return null;
      const item = n.checklist.find((x) => x.id === String(itemId || ''));
      if (!item) return null;
      item.done = !item.done;
      n.updatedAt = Date.now();
      return { ...n, checklist: n.checklist.map((x) => ({ ...x })) };
    },

    remove(noteId) {
      const id = String(noteId || '');
      for (const [tok, h] of [...pendingHandoffs.entries()]) {
        if (h.noteId === id) pendingHandoffs.delete(tok);
      }
      return notes.delete(id);
    },

    list() {
      return [...notes.values()]
        .map((n) => ({ ...n, checklist: n.checklist.map((x) => ({ ...x })) }))
        .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.updatedAt - a.updatedAt));
    },

    /**
     * 第一步：玩家点击某条备忘录的「收藏到太史令」，仅生成待确认预览，不自动写入大中枢。
     */
    requestCollectToTaishiling(noteId) {
      const n = notes.get(String(noteId || ''));
      if (!n) return { ok: false, code: 'NOTE_NOT_FOUND' };
      seq += 1;
      const confirmToken = `tsl_confirm_${seq}`;
      pendingHandoffs.set(confirmToken, { noteId: n.id, createdAt: Date.now() });
      return {
        ok: true,
        confirmToken,
        requiresConfirmation: true,
        preview: {
          noteId: n.id,
          title: n.title || '未命名备忘',
          body: n.body,
          checklistCount: n.checklist.length,
          targetHub: '金河太史令',
        },
        modelCalls: 0,
      };
    },

    /**
     * 第二步：经玩家明确确认后，才产出移交大中枢「金河太史令」的标准化条目。
     */
    confirmCollectToTaishiling(confirmToken, { confirmed = false, scopeKey = '' } = {}) {
      const tok = String(confirmToken || '');
      const pending = pendingHandoffs.get(tok);
      if (!pending) return { ok: false, code: 'INVALID_OR_EXPIRED_TOKEN' };
      pendingHandoffs.delete(tok);
      if (!confirmed) return { ok: false, code: 'USER_CANCELLED', synced: false };

      const n = notes.get(pending.noteId);
      if (!n) return { ok: false, code: 'NOTE_NOT_FOUND' };
      const handoffId = `taishiling_note_${n.id}_${Date.now()}`;
      n.syncedToTaishiling = true;
      n.taishilingHandoffId = handoffId;

      return {
        ok: true,
        synced: true,
        handoff: {
          handoffId,
          target: 'taishiling_player_memo',
          source: 'phone_private_notes',
          scopeKey: String(scopeKey || ''),
          noteId: n.id,
          title: n.title || '玩家备忘',
          content: n.body,
          checklist: n.checklist.map((x) => ({ text: x.text, done: x.done })),
          tags: [...n.tags],
          explicitUserApproved: true,
        },
        modelCalls: 0,
      };
    },
  };
}

/**
 * 2. 手机生活日历模型（约会、生日、预约、活动提醒；锁屏脱敏、过滤隐藏人物、零模型调用）
 */
export function buildLifeCalendarModel({
  appointments = [],
  birthdays = [],
  reminders = [],
  hiddenActorIds = [],
  locked = false,
} = {}) {
  const hiddenSet = new Set((Array.isArray(hiddenActorIds) ? hiddenActorIds : []).map(String));
  const isVisible = (it) => it && !hiddenSet.has(String(it.actorId || ''));

  const entries = [];
  for (const ap of (Array.isArray(appointments) ? appointments : []).filter(isVisible)) {
    entries.push({
      id: String(ap.id || ''),
      kind: 'appointment',
      dateKey: String(ap.dateKey || ap.gameDay || ''),
      timeText: String(ap.timeText || ''),
      sortTs: Number(ap.gameTime) || 0,
      title: locked ? '日程提醒' : String(ap.title || `与${ap.actorName || '联系人'}的约定`),
      placeName: locked ? '' : String(ap.placeName || ''),
      actorId: String(ap.actorId || ''),
      status: String(ap.status || 'confirmed'),
    });
  }
  for (const bd of (Array.isArray(birthdays) ? birthdays : []).filter(isVisible)) {
    entries.push({
      id: String(bd.id || `bday_${bd.actorId || ''}`),
      kind: 'birthday',
      dateKey: String(bd.dateKey || ''),
      timeText: '全天',
      sortTs: Number(bd.sortTs) || 0,
      title: locked ? '生日提醒' : `${String(bd.name || '联系人')}的生日`,
      placeName: '',
      actorId: String(bd.actorId || ''),
      status: 'recurring',
    });
  }
  for (const rm of (Array.isArray(reminders) ? reminders : []).filter(isVisible)) {
    entries.push({
      id: String(rm.id || ''),
      kind: String(rm.kind || 'activity'),
      dateKey: String(rm.dateKey || ''),
      timeText: String(rm.timeText || ''),
      sortTs: Number(rm.gameTime) || 0,
      title: locked ? '活动提醒' : String(rm.title || '待办提醒'),
      placeName: locked ? '' : String(rm.placeName || ''),
      actorId: String(rm.actorId || ''),
      status: String(rm.status || 'scheduled'),
    });
  }

  entries.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || (a.sortTs - b.sortTs) || a.id.localeCompare(b.id));
  const byDate = {};
  for (const e of entries) {
    const k = e.dateKey || 'unscheduled';
    if (!byDate[k]) byDate[k] = [];
    byDate[k].push(e);
  }

  return {
    entries,
    byDate,
    total: entries.length,
    modelCalls: 0,
  };
}

/**
 * 3. 全机中文增量搜索索引（完整词、相邻双字、别名；精确标题优先；先权限复验再计数）
 */
function extractBigrams(text) {
  const s = String(text || '').toLowerCase().replace(/\s+/g, '');
  const grams = new Set();
  for (let i = 0; i < s.length - 1; i += 1) {
    grams.add(s.slice(i, i + 2));
  }
  return grams;
}

export function createUnifiedSearchIndex() {
  const docs = new Map(); // docId -> entry
  const bigramPostings = new Map(); // gram -> Set<docId>

  const addPostings = (docId, entry) => {
    const bag = `${entry.title} ${(entry.aliases || []).join(' ')} ${entry.snippet}`;
    for (const g of extractBigrams(bag)) {
      if (!bigramPostings.has(g)) bigramPostings.set(g, new Set());
      bigramPostings.get(g).add(docId);
    }
  };

  const removePostings = (docId, entry) => {
    if (!entry) return;
    const bag = `${entry.title} ${(entry.aliases || []).join(' ')} ${entry.snippet}`;
    for (const g of extractBigrams(bag)) {
      const set = bigramPostings.get(g);
      if (set) {
        set.delete(docId);
        if (set.size === 0) bigramPostings.delete(g);
      }
    }
  };

  return {
    upsert(entry = {}) {
      const docId = String(entry.id || '').trim();
      if (!docId || !SEARCH_GROUPS.includes(entry.group)) return false;
      if (entry.hidden || entry.revoked || entry.privateBodyExcluded) {
        this.remove(docId);
        return false;
      }
      if (docs.has(docId)) removePostings(docId, docs.get(docId));
      const clean = {
        id: docId,
        group: entry.group,
        title: String(entry.title || '').slice(0, 80),
        aliases: Array.isArray(entry.aliases) ? entry.aliases.map((a) => String(a || '').slice(0, 40)).filter(Boolean) : [],
        snippet: String(entry.snippet || '').slice(0, 160),
        sourceId: String(entry.sourceId || ''),
        floorId: String(entry.floorId || ''),
        actorId: String(entry.actorId || ''),
        version: Number(entry.version) || 1,
        targetRoute: String(entry.targetRoute || entry.group),
      };
      docs.set(docId, clean);
      addPostings(docId, clean);
      return true;
    },

    remove(docId) {
      const prev = docs.get(String(docId || ''));
      if (!prev) return false;
      removePostings(prev.id, prev);
      docs.delete(prev.id);
      return true;
    },

    invalidateByFloor(floorId) {
      const fid = String(floorId || '');
      let removed = 0;
      for (const [id, doc] of [...docs.entries()]) {
        if (doc.floorId === fid) {
          this.remove(id);
          removed += 1;
        }
      }
      return removed;
    },

    invalidateByActor(actorId) {
      const aid = String(actorId || '');
      let removed = 0;
      for (const [id, doc] of [...docs.entries()]) {
        if (doc.actorId === aid) {
          this.remove(id);
          removed += 1;
        }
      }
      return removed;
    },

    rebuild(entries = []) {
      docs.clear();
      bigramPostings.clear();
      for (const e of entries) this.upsert(e);
      return { indexedCount: docs.size };
    },

    size() {
      return docs.size;
    },

    search(query, { locked = false, canAccess = null, perGroupLimit = 3 } = {}) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return { query: '', groups: {}, totalAuthorizedHits: 0, modelCalls: 0 };

      let candidateIds;
      if (q.length >= 2) {
        const qGrams = [...extractBigrams(q)];
        candidateIds = new Set();
        for (const g of qGrams) {
          const hit = bigramPostings.get(g);
          if (hit) for (const id of hit) candidateIds.add(id);
        }
      } else {
        candidateIds = new Set(docs.keys());
      }

      const grouped = {};
      let totalAuthorizedHits = 0;

      for (const id of candidateIds) {
        const doc = docs.get(id);
        if (!doc) continue;
        // 锁屏只允许搜应用
        if (locked && doc.group !== 'app') continue;
        // 先按当前权限复验再计数，杜绝泄露被隐藏条数
        if (typeof canAccess === 'function' && !canAccess(doc)) continue;

        const titleLow = doc.title.toLowerCase();
        const aliasHit = doc.aliases.some((a) => a.toLowerCase().includes(q));
        const snippetLow = doc.snippet.toLowerCase();
        const exactTitle = titleLow === q;
        const titleHit = titleLow.includes(q);
        const snippetHit = snippetLow.includes(q);
        if (!exactTitle && !titleHit && !aliasHit && !snippetHit) continue;

        const score = (exactTitle ? 100 : 0) + (titleHit ? 40 : 0) + (aliasHit ? 30 : 0) + (snippetHit ? 10 : 0);
        if (!grouped[doc.group]) grouped[doc.group] = [];
        grouped[doc.group].push({ ...doc, score });
        totalAuthorizedHits += 1;
      }

      const groups = {};
      for (const [g, list] of Object.entries(grouped)) {
        list.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        groups[g] = {
          items: list.slice(0, perGroupLimit),
          total: list.length,
          hasMore: list.length > perGroupLimit,
        };
      }

      return { query: q, groups, totalAuthorizedHits, modelCalls: 0 };
    },
  };
}
