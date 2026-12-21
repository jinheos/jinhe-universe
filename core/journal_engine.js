/**
 * 金河宇宙 OS · 「留痕」随身手账引擎（v3.0.1 Phase 4）
 *
 * 功能：
 * - 名场面台词定格（captureMoment）：记录标题、台词摘录、地点、时刻、在场人物、来源楼层与分支
 * - 一键配图绑定（attachMedia）：直连立绘与场景工坊，严格限制体积防存档膨胀
 * - 乱红 0 阶段防剧透脱敏（luanhong_gate.js）+ 严格分支隔离 + 最多保留 80 条防内存增长
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const MAX_JOURNAL_ENTRIES = 80;
export const MAX_QUOTE_CHARS = 240;

const SAFE_JOURNAL_MEDIA_URL_RE = /^(?:https?:\/\/|\/(?!\/)|blob:|data:image\/(?:png|jpe?g|webp|gif|avif);base64,)/i;

function sanitizeJournalMediaUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  return SAFE_JOURNAL_MEDIA_URL_RE.test(trimmed) ? trimmed : null;
}

export function createJournalEngine({
  initialEntries = null,
  storageObj = null,
  storageKey = 'jinhe_os_journal_v1',
  onPersist = null,
} = {}) {
  const entries = [];

  function normalizeStoredRecord(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    return {
      id: String(raw.id),
      ...(raw.isPrivate || raw.private || ['private', 'secret', 'dark_visit', 'excluded', 'sealed'].includes(raw.visibility)
        ? { isPrivate: true } : {}),
      cardId: String(raw.cardId || 'generic'),
      chatKey: String(raw.chatKey || 'default'),
      branchKey: String(raw.branchKey || 'b.main'),
      floorIndex: Number(raw.floorIndex) || 0,
      title: String(raw.title || '此刻留痕').slice(0, 48),
      quote: String(raw.quote || '').slice(0, MAX_QUOTE_CHARS),
      placeName: String(raw.placeName || ''),
      timeText: String(raw.timeText || ''),
      actorNames: Array.isArray(raw.actorNames) ? raw.actorNames.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 6) : [],
      mediaUrl: sanitizeJournalMediaUrl(raw.mediaUrl),
      createdAt: String(raw.createdAt || new Date().toISOString()),
    };
  }

  function hydrate(records = []) {
    if (!Array.isArray(records) || records.length === 0) return entries.length;
    const seen = new Set(entries.map((e) => e.id));
    for (const raw of records) {
      const rec = normalizeStoredRecord(raw);
      if (!rec || seen.has(rec.id)) continue;
      seen.add(rec.id);
      entries.push(rec);
    }
    if (entries.length > MAX_JOURNAL_ENTRIES) {
      entries.length = MAX_JOURNAL_ENTRIES;
    }
    return entries.length;
  }

  function replaceAll(records = []) {
    entries.length = 0;
    if (!Array.isArray(records) || records.length === 0) return 0;
    const seen = new Set();
    for (const raw of records) {
      const rec = normalizeStoredRecord(raw);
      if (!rec || seen.has(rec.id)) continue;
      seen.add(rec.id);
      entries.push(rec);
      if (entries.length >= MAX_JOURNAL_ENTRIES) break;
    }
    return entries.length;
  }

  function persistNow() {
    const snapshot = entries.map((e) => ({ ...e, actorNames: [...e.actorNames] }));
    if (storageObj && typeof storageObj.setItem === 'function') {
      try {
        storageObj.setItem(storageKey, JSON.stringify(snapshot));
      } catch {
        // ignore quota errors
      }
    }
    if (typeof onPersist === 'function') {
      try {
        onPersist(snapshot);
      } catch {
        // ignore async persist errors
      }
    }
  }

  if (Array.isArray(initialEntries) && initialEntries.length > 0) {
    hydrate(initialEntries);
  } else if (storageObj && typeof storageObj.getItem === 'function') {
    try {
      const raw = storageObj.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) hydrate(parsed);
      }
    } catch {
      // ignore corrupted storage
    }
  }

  function captureMoment({
    id = null,
    cardId = 'generic',
    chatKey = 'default',
    branchKey = 'b.main',
    floorIndex = 0,
    title = '',
    quote = '',
    placeName = '',
    timeText = '',
    actorNames = [],
    mediaUrl = null,
    campusStage = 0,
    luanhongUnlocked = false,
  } = {}) {
    const cleanTitle = String(title || '').trim();
    const cleanQuote = String(quote || '').trim();
    if (!cleanTitle && !cleanQuote) {
      return { ok: false, error: { code: 'EMPTY_MOMENT', message: '请至少填写标题或名场面台词摘录' } };
    }

    const vis = evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: luanhongUnlocked,
    });
    const scrub = (s) => scrubLuanhongLeak(String(s || '').trim(), vis);

    const safeActors = (Array.isArray(actorNames) ? actorNames : [])
      .map((n) => String(n || '').trim())
      .filter(Boolean)
      .filter((n) => !(!vis.visible && /乱红|luanhong/i.test(n)))
      .map(scrub)
      .slice(0, 6);

    const safeQuote = scrub(cleanQuote).slice(0, MAX_QUOTE_CHARS);
    const safeTitle = scrub(cleanTitle || safeQuote.slice(0, 18) || '此刻留痕').slice(0, 48);

    const entryId = id || `jrn_${Date.now().toString(36)}_${entries.length + 1}`;
    const existingIdx = entries.findIndex((e) => e.id === entryId);

    const record = {
      id: entryId,
      cardId: String(cardId || 'generic'),
      chatKey: String(chatKey || 'default'),
      branchKey: String(branchKey || 'b.main'),
      floorIndex: Number(floorIndex) || 0,
      title: safeTitle,
      quote: safeQuote,
      placeName: scrub(placeName),
      timeText: scrub(timeText),
      actorNames: safeActors,
      mediaUrl: sanitizeJournalMediaUrl(mediaUrl),
      createdAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      entries[existingIdx] = record;
    } else {
      entries.unshift(record);
      if (entries.length > MAX_JOURNAL_ENTRIES) {
        entries.length = MAX_JOURNAL_ENTRIES;
      }
    }

    persistNow();
    return { ok: true, entry: { ...record } };
  }

  function attachMedia(entryId, mediaUrl) {
    const target = entries.find((e) => e.id === entryId);
    if (!target) {
      return { ok: false, error: { code: 'NOT_FOUND', message: '未找到对应的手账条目' } };
    }
    const url = sanitizeJournalMediaUrl(mediaUrl);
    if (!url) {
      return { ok: false, error: { code: 'INVALID_MEDIA_URL', message: '配图地址协议不安全、无效或超长' } };
    }
    target.mediaUrl = url;
    persistNow();
    return { ok: true, entry: { ...target } };
  }

  function removeMoment(entryId) {
    const idx = entries.findIndex((e) => e.id === entryId);
    if (idx < 0) return { ok: false, removed: false };
    entries.splice(idx, 1);
    persistNow();
    return { ok: true, removed: true };
  }

  function listMoments({ cardId = null, chatKey = null, branchKey = null } = {}) {
    return entries
      .filter((e) => {
        if (cardId && e.cardId !== cardId) return false;
        if (chatKey && e.chatKey !== chatKey) return false;
        if (branchKey && e.branchKey !== branchKey) return false;
        return true;
      })
      .map((e) => ({ ...e, actorNames: [...e.actorNames] }));
  }

  return {
    captureMoment,
    attachMedia,
    removeMoment,
    listMoments,
    hydrate,
    replaceAll,
  };
}
