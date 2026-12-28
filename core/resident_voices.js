// Shared with the 6.2 card build. Only the current save's phone book is authoritative.
export function residentLine(book, appId, key) {
  const rows = book?.aiVoices?.[appId];
  if (!rows || !Object.hasOwn(rows, key)) return '';
  const line = rows[key];
  return typeof line === 'string' && !/[<>]/.test(line) ? line.trim() : '';
}

export function mergeResidentVoices(book, appId, voices, hidden) {
  const company = book.companies?.[appId];
  const feed = company?.town?.feed;
  if (!Array.isArray(feed) || !Object.hasOwn(book.companies, appId)) throw Error('找不到本局应用');
  const incoming = Object.entries(voices || {});
  if (!incoming.length || incoming.length > 8) throw Error('每次只能保存一至八条对白');
  const events = new Map(feed.map(e => [e.key, e]));
  const next = new Map(Object.entries(book.aiVoices?.[appId] || {}).filter(([key]) => events.has(key)));
  for (const [key, value] of incoming) {
    const event = events.get(key);
    if (!event?.voice || event.dialogue || residentLine(book, appId, key) ||
        typeof value !== 'string' || !value.trim() || value.length > 160 ||
        /[<>]/.test(value) || hidden(JSON.stringify(event)) || hidden(value)) {
      throw Error('对白已存在、不可见或事件已过期');
    }
    next.set(key, value.trim());
  }
  book.aiVoices ||= {};
  book.aiVoices[appId] = Object.fromEntries(next);
  return book.aiVoices[appId];
}
