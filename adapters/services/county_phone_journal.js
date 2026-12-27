// One atomic record for each answer. A changed ancestor invalidates the entire descendant chain.
export function openPhoneJournal() {
  let ready;
  function db() {
    return ready ||= new Promise((resolve,reject)=>{
      const request=indexedDB.open('jinhe.county.phone.v1',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('phone_messages');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }
  async function run(key,write,value) {
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('phone_messages',write?'readwrite':'readonly');
      const store=tx.objectStore('phone_messages');
      const op=write?store.put(value,key):store.get(key);
      tx.oncomplete=()=>resolve(op.result);
      tx.onabort=()=>reject(tx.error||Error('本机存储空间不足'));
    });
  }
  return {
    async load(key,chain) {
      const pending=await run([key,'pending']);
      for (let i=chain.length-1;i>=0;--i) {
        const state=await run([key,chain[i]]);
        if (state) return {state,pending};
      }
      return {pending};
    },
    save:(key,source,state)=>run([key,source],true,state),
    pending:(key,value)=>run([key,'pending'],true,value),
  };
}
