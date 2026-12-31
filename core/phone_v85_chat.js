/**
 * 金河宇宙 OS 8.5 · P3 绿泡泡与通用微信升级引擎（懒加载，纯逻辑，零 DOM 写死）
 *
 * 覆盖：
 * 1. 位置选点保草稿（当前位置 / 地图选点 / 已收藏，协议不支持时不偷换当前位置，不移动角色）；
 * 2. 连发批次与暂存队列彻底分离（只发送 0 模型调用、失败仅重试原批次、取消停止多气泡）；
 * 3. 单条 NPC 文本重说（禁止改写收据/已同步事实/系统消息，点采用才切换，原版可还原）；
 * 4. 表情专辑管理（类型/体积校验、批量去重与失败回滚、删专辑不损坏既有消息、失效回退文字）；
 * 5. 群聊成员知情过滤、主动联系去重与通话挂断即停音。
 */

export const MAX_EMOJI_BYTES = 512 * 1024;
export const ALLOWED_EMOJI_MIME = Object.freeze(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

/**
 * 1. 位置选点与草稿保护会话
 */
export function createLocationPickerSession({
  threadId = '',
  recipientId = '',
  draftText = '',
  quoteId = '',
  cursorPos = 0,
  currentPlace = null,
  savedPlaces = [],
  supportsTargetLocation = false,
} = {}) {
  let state = {
    open: true,
    mode: 'map', // 'current' | 'map' | 'saved'
    selected: null,
    draftText: String(draftText || ''),
    quoteId: String(quoteId || ''),
    cursorPos: Math.max(0, Number(cursorPos) || 0),
    recipientId: String(recipientId || ''),
    threadId: String(threadId || ''),
  };

  return {
    getState() {
      return { ...state, selected: state.selected ? { ...state.selected } : null };
    },
    selectMode(mode) {
      if (['current', 'map', 'saved'].includes(mode)) state.mode = mode;
      return this.getState();
    },
    pickPlace(place) {
      if (!place || !String(place.name || '').trim()) {
        return { ok: false, code: 'INVALID_PLACE', error: '请选择有效地点' };
      }
      if (place.deleted || place.expired) {
        return { ok: false, code: 'SOURCE_EXPIRED', error: '该收藏地点来源已失效，未自动替换为当前位置' };
      }
      state.selected = {
        id: String(place.id || ''),
        name: String(place.name).trim(),
        summary: String(place.summary || '').trim(),
        source: state.mode,
      };
      return { ok: true, preview: { ...state.selected } };
    },
    cancel() {
      state.open = false;
      state.selected = null;
      return {
        cancelled: true,
        draftPreserved: true,
        draftText: state.draftText,
        quoteId: state.quoteId,
        cursorPos: state.cursorPos,
        movedPlayer: false,
      };
    },
    confirmSend() {
      const target = state.mode === 'current'
        ? (currentPlace && !currentPlace.deleted ? { id: String(currentPlace.id || ''), name: String(currentPlace.name || ''), summary: String(currentPlace.summary || '') } : null)
        : state.selected;
      if (!target || !target.name) {
        return { ok: false, code: 'NO_PLACE_SELECTED', error: '尚未选择地点' };
      }
      state.open = false;
      // 严禁把目标地点静默替换成当前位置；协议不支持坐标卡时发送经确认的可见地点描述
      const confirmedCard = Boolean(supportsTargetLocation);
      const message = {
        id: `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        threadId: state.threadId,
        recipientId: state.recipientId,
        mine: true,
        kind: confirmedCard ? 'location' : 'location_desc',
        confirmedCard,
        placeId: target.id,
        placeName: target.name,
        summary: target.summary || (confirmedCard ? `位置卡：${target.name}` : `地点描述：${target.name}`),
        text: confirmedCard ? `[位置] ${target.name}` : `[地点描述] ${target.name}`,
      };
      return {
        ok: true,
        message,
        movedPlayer: false,
        draftPreserved: true,
        draftText: state.draftText,
        quoteId: state.quoteId,
        cursorPos: state.cursorPos,
      };
    },
    listSavedPlaces() {
      return (Array.isArray(savedPlaces) ? savedPlaces : []).map((p) => ({ ...p }));
    },
  };
}

/**
 * 2. 连发批次与暂存队列分离管理器
 */
export function createWechatComposerQueue() {
  let seq = 0;
  let batchSeq = 0;
  const sentByThread = new Map();
  const stagedByThread = new Map();
  const batches = new Map();

  const getList = (map, tid) => {
    const k = String(tid || '');
    if (!map.has(k)) map.set(k, []);
    return map.get(k);
  };

  return {
    sendMessage(threadId, text, { sendOnly = false, quoteId = '', kind = 'text', meta = null } = {}) {
      const clean = String(text || '').trim();
      if (!clean) return { ok: false, code: 'EMPTY_TEXT' };
      seq += 1;
      const msg = {
        id: `m_${seq}`,
        threadId: String(threadId),
        mine: true,
        kind,
        text: clean,
        quoteId: String(quoteId || ''),
        meta: meta || null,
        sendOnly: Boolean(sendOnly),
        responded: Boolean(sendOnly),
        createdAt: Date.now() + seq,
      };
      getList(sentByThread, threadId).push(msg);
      return { ok: true, message: msg, modelCalls: 0 };
    },

    stageDraft(threadId, text) {
      const clean = String(text || '').trim();
      if (!clean) return { ok: false, code: 'EMPTY_DRAFT' };
      seq += 1;
      const item = { id: `st_${seq}`, text: clean };
      getList(stagedByThread, threadId).push(item);
      return { ok: true, item };
    },

    editStaged(threadId, draftId, nextText) {
      const list = getList(stagedByThread, threadId);
      const hit = list.find((d) => d.id === draftId);
      if (!hit) return { ok: false, code: 'NOT_FOUND' };
      hit.text = String(nextText || '').trim();
      return { ok: true, item: { ...hit } };
    },

    deleteStaged(threadId, draftId) {
      const list = getList(stagedByThread, threadId);
      const idx = list.findIndex((d) => d.id === draftId);
      if (idx < 0) return { ok: false, code: 'NOT_FOUND' };
      list.splice(idx, 1);
      return { ok: true };
    },

    mergeStagedToStory(threadId) {
      const list = getList(stagedByThread, threadId);
      const merged = list.map((d) => d.text).filter(Boolean).join('\n');
      list.length = 0;
      return { ok: Boolean(merged), text: merged, countedAsSent: false };
    },

    buildPendingBatch(threadId) {
      const list = getList(sentByThread, threadId);
      const pending = list.filter((m) => m.mine && !m.responded && !m.sendOnly);
      if (!pending.length) return null;
      batchSeq += 1;
      const batch = {
        batchId: `b_${batchSeq}`,
        threadId: String(threadId),
        messageIds: pending.map((m) => m.id),
        messages: pending.map((m) => ({ ...m })),
        status: 'in_flight',
      };
      batches.set(batch.batchId, batch);
      return batch;
    },

    markBatchResult(batchId, { ok, replies = [] } = {}) {
      const batch = batches.get(batchId);
      if (!batch) return { ok: false, code: 'BATCH_NOT_FOUND' };
      if (!ok) {
        batch.status = 'failed';
        return { ok: false, batchId, retryable: true };
      }
      batch.status = 'done';
      const list = getList(sentByThread, batch.threadId);
      const idSet = new Set(batch.messageIds);
      for (const m of list) {
        if (idSet.has(m.id)) m.responded = true;
      }
      for (const r of replies) {
        seq += 1;
        list.push({
          id: `r_${seq}`,
          threadId: batch.threadId,
          mine: false,
          kind: 'text',
          text: String(r.text || ''),
          sender: String(r.sender || ''),
          alternatives: [],
          originalText: String(r.text || ''),
        });
      }
      return { ok: true, batchId, appended: replies.length };
    },

    retryFailedBatch(batchId) {
      const batch = batches.get(batchId);
      if (!batch || batch.status !== 'failed') return null;
      batch.status = 'in_flight';
      return { ...batch, messageIds: [...batch.messageIds] };
    },

    getThreadMessages(threadId) {
      return getList(sentByThread, threadId).map((m) => ({ ...m }));
    },

    getStagedDrafts(threadId) {
      return getList(stagedByThread, threadId).map((d) => ({ ...d }));
    },
  };
}

/**
 * 3. 单条 NPC 文本重说（禁止改写支付凭证、已同步事实、系统消息）
 */
export function canRegenerateMessage(msg) {
  if (!msg || typeof msg !== 'object') return { ok: false, reason: '消息不存在' };
  if (msg.mine) return { ok: false, reason: '仅支持对普通角色回复执行重说' };
  if (msg.kind !== 'text') return { ok: false, reason: '支付凭证、位置卡与系统消息不可重说' };
  if (msg.syncedFact || msg.receiptId || msg.locked) return { ok: false, reason: '已同步事实或已落账凭证不可改写' };
  return { ok: true };
}

export function createRegenerateController(messages = []) {
  const list = messages.map((m) => ({
    ...m,
    originalText: m.originalText ?? m.text,
    alternatives: Array.isArray(m.alternatives) ? [...m.alternatives] : [],
  }));

  return {
    proposeAlternative(msgId, candidateText) {
      const msg = list.find((m) => m.id === msgId);
      const check = canRegenerateMessage(msg);
      if (!check.ok) return check;
      const clean = String(candidateText || '').trim();
      if (!clean) return { ok: false, reason: '备选回复为空' };
      msg.alternatives.push({ text: clean, createdAt: Date.now() });
      // 仅生成备选，不自动替换原展示文本，必须由玩家显式点采用
      return { ok: true, msgId, altIndex: msg.alternatives.length - 1, currentText: msg.text };
    },
    adoptAlternative(msgId, altIndex) {
      const msg = list.find((m) => m.id === msgId);
      const check = canRegenerateMessage(msg);
      if (!check.ok) return check;
      const alt = msg.alternatives[altIndex];
      if (!alt) return { ok: false, reason: '备选版本不存在' };
      const hasQuotes = list.some((m) => m.quoteId === msgId);
      msg.text = alt.text;
      msg.adoptedAltIndex = altIndex;
      return { ok: true, msgId, text: msg.text, preservedQuotedOriginal: hasQuotes ? msg.originalText : '' };
    },
    restoreOriginal(msgId) {
      const msg = list.find((m) => m.id === msgId);
      if (!msg) return { ok: false, reason: '消息不存在' };
      msg.text = msg.originalText;
      msg.adoptedAltIndex = -1;
      return { ok: true, msgId, text: msg.text };
    },
    getMessage(msgId) {
      const msg = list.find((m) => m.id === msgId);
      return msg ? { ...msg, alternatives: [...msg.alternatives] } : null;
    },
  };
}

/**
 * 4. 表情专辑管理（类型/容量校验、批量去重与回滚、删专辑不损坏既有消息）
 */
export function createEmojiAlbumManager() {
  const albums = new Map();
  const recent = [];
  const favorites = new Set();

  return {
    createAlbum(albumId, title) {
      const id = String(albumId || '').trim();
      if (!id) return { ok: false, code: 'INVALID_ID' };
      if (!albums.has(id)) albums.set(id, { id, title: String(title || id), items: [] });
      return { ok: true, album: albums.get(id) };
    },
    batchImport(albumId, entries = []) {
      const album = albums.get(albumId);
      if (!album) return { ok: false, code: 'ALBUM_NOT_FOUND' };
      const snapshot = album.items.map((x) => ({ ...x }));
      const existingHashes = new Set(album.items.map((x) => x.hash || x.id));
      let added = 0;
      let skippedDupes = 0;
      try {
        for (const item of entries) {
          if (!ALLOWED_EMOJI_MIME.includes(String(item.mime || ''))) {
            throw new Error(`UNSUPPORTED_MIME:${item.mime}`);
          }
          if (Number(item.bytes) <= 0 || Number(item.bytes) > MAX_EMOJI_BYTES) {
            throw new Error(`SIZE_EXCEEDED:${item.bytes}`);
          }
          const h = String(item.hash || item.id || '');
          if (!h) throw new Error('MISSING_HASH');
          if (existingHashes.has(h)) {
            skippedDupes += 1;
            continue;
          }
          existingHashes.add(h);
          album.items.push({
            id: String(item.id || h),
            hash: h,
            label: String(item.label || '表情'),
            mime: item.mime,
            bytes: Number(item.bytes),
            authorized: item.authorized !== false,
            broken: Boolean(item.broken),
          });
          added += 1;
        }
        return { ok: true, added, skippedDupes };
      } catch (err) {
        // 批量导入失败整体回滚，保留原专辑完整状态
        album.items = snapshot;
        return { ok: false, rolledBack: true, error: err.message };
      }
    },
    deleteAlbum(albumId) {
      return albums.delete(albumId);
    },
    renderEmojiMessage(msgSnapshot) {
      if (!msgSnapshot || msgSnapshot.broken) {
        return { kind: 'text_fallback', text: `[表情已失效：${String(msgSnapshot?.label || '表情')}]` };
      }
      return { kind: 'emoji', id: msgSnapshot.id, label: msgSnapshot.label };
    },
    exportAuthorized(albumId) {
      const album = albums.get(albumId);
      if (!album) return [];
      return album.items.filter((i) => i.authorized).map((i) => ({ ...i }));
    },
    markFavorite(emojiId) { favorites.add(emojiId); },
    recordRecent(emojiId) {
      const idx = recent.indexOf(emojiId);
      if (idx >= 0) recent.splice(idx, 1);
      recent.unshift(emojiId);
    },
    getAlbum(albumId) {
      const a = albums.get(albumId);
      return a ? { ...a, items: a.items.map((x) => ({ ...x })) } : null;
    },
  };
}

/**
 * 5. 群聊成员过滤、主动联系去重与通话挂断即停音
 */
export function filterGroupResponders(members = [], { topicKnownBy = null, maxResponders = 2 } = {}) {
  const knownSet = topicKnownBy ? new Set(topicKnownBy) : null;
  const eligible = (Array.isArray(members) ? members : []).filter((m) => {
    if (!m || m.hidden || m.blocked || m.exited) return false;
    if (knownSet && !knownSet.has(m.id)) return false;
    return true;
  });
  return {
    responders: eligible.filter((m) => m.role !== 'spectator').slice(0, maxResponders),
    spectators: eligible.filter((m) => m.role === 'spectator' && m.authorizedSpectator),
    canClaimRedPacket: (memberId) => {
      const hit = eligible.find((m) => m.id === memberId);
      return Boolean(hit && hit.role !== 'spectator');
    },
  };
}

export function createOutreachTaskDeduper() {
  const activeByEvent = new Map();
  return {
    enqueue({ eventId, channel = 'wechat', actorId = '' }) {
      const key = String(eventId || '').trim();
      if (!key) return { ok: false, reason: 'MISSING_EVENT_ID' };
      if (activeByEvent.has(key)) {
        return { ok: false, deduped: true, existingChannel: activeByEvent.get(key).channel };
      }
      const task = { eventId: key, channel, actorId, createdAt: Date.now() };
      activeByEvent.set(key, task);
      return { ok: true, task };
    },
    collectResult(tasks = []) {
      if (!tasks.length) return { hasNew: false, notice: '暂时没有新来信', items: [] };
      return { hasNew: true, notice: '', items: tasks };
    },
    complete(eventId) {
      activeByEvent.delete(String(eventId || ''));
    },
  };
}

export function createCallSessionGuard() {
  let active = false;
  let callToken = 0;
  let stoppedCount = 0;
  return {
    start() {
      callToken += 1;
      active = true;
      return callToken;
    },
    hangup(stopAudioFn) {
      active = false;
      callToken += 1;
      if (typeof stopAudioFn === 'function') {
        stopAudioFn();
        stoppedCount += 1;
      }
      return { active: false, stoppedCount };
    },
    canPlayAudio(token) {
      return active && token === callToken;
    },
  };
}
