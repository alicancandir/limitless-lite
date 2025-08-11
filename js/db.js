// Lightweight IndexedDB key-value helper with simple indexes by prefix
export const db = (() => {
  const DB_NAME = 'limitless-lite';
  const DB_VERSION = 1;
  const STORE = 'kv';
  let _db;
  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function ensure() {
    if (!_db) _db = await open();
    return _db;
  }
  return {
    async get(key) {
      const dbi = await ensure();
      return new Promise((resolve, reject) => {
        const tx = dbi.transaction(STORE, 'readonly');
        const store = tx.objectStore(STORE);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async set(key, val) {
      const dbi = await ensure();
      return new Promise((resolve, reject) => {
        const tx = dbi.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        const req = val === null ? store.delete(key) : store.put(val, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    }
  };
})();
