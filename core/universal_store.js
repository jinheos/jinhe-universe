// 局域网 HTTP 页面可能没有 Web Locks。用同源读写事务排队，只在事务回调内同步核对与落盘。
function exclusive(keys, work, locks) {
  if (!keys) throw Error('未确认存档');
  // Web Locks 串行化执行，但另一个渲染进程的 localStorage 快照可能滞后。
  // 两种环境都在同一 IndexedDB 事务读写版本，库内不存聊天与草稿。
  if (locks?.request) return locks.request(keys.card, () => globalThis.indexedDB ? transaction(keys, work) : work({}));
  return transaction(keys, work);
}

function transaction(keys, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('jh8-coordination', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('locks');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('locks', 'readwrite');
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => resolve();
        const table = tx.objectStore('locks');
        const card = table.get(keys.card);
        const chat = table.get(keys.chat);
        chat.onsuccess = () => {
          try {
            const saved = work({card:card.result, chat:chat.result});
            if (saved) table.put(saved.revision, keys[saved.kind]);
          } catch (e) { reject(e); tx.abort(); }
        };
      } catch (e) { reject(e); }
      finally { db.close(); }
    };
  });
}

export function createScopedWriter({keys, prefs, local, valid, store = globalThis.localStorage, locks = globalThis.navigator?.locks}) {
  const rev = obj => Number(obj.revision || 0);
  const expected = { card: rev(prefs), chat: rev(local) };
  let tail = Promise.resolve();
  let stopped = null;
  function check(versions) {
    if (stopped) throw stopped;
    if (!keys || !valid()) throw Error('聊天或回答已切换，请重新打开');
    for (const k of ['card','chat']) {
      if (versions[k] > expected[k] || rev(JSON.parse(store.getItem(keys[k]) ?? '{}')) !== expected[k])
        throw Error('另一页已更新，未覆盖新内容。请先复制输入，再重新打开');
    }
  }
  return async function save(kind = 'chat') {
    const obj = kind === 'card' ? prefs : local;
    const snapshot = JSON.stringify(obj);
    const task = tail.then(() => exclusive(keys, versions => {
      check(versions);
      if (kind === 'check') return;
      const revision = expected[kind] + 1;
      const next = JSON.parse(snapshot);
      const notify = kind === 'card' || JSON.stringify(next.paused) !== JSON.stringify(JSON.parse(store.getItem(keys.chat) || '{}').paused);
      store.setItem(keys[kind], JSON.stringify({ ...next, revision }));
      obj.revision = expected[kind] = revision;
      if (notify && globalThis.window?.dispatchEvent) window.dispatchEvent(new CustomEvent('jinhe:universal-prefs-changed'));
      return {kind,revision};
    }, locks));
    tail = task.catch(e => { stopped = e; });
    return task;
  };
}
