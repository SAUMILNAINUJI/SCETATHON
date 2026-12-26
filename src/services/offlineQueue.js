const DB_NAME = 'iswachh_offline_db';
const STORE_NAME = 'pending_actions';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'clientId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const offlineQueue = {
  async enqueue(type, payload, actor) {
    const db = await openDB();
    const record = {
      clientId: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      payload,
      actor,
      status: 'pending',
      error: '',
      createdAt: new Date().toISOString(),
    };
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  },

  async getAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async markFailed(clientId, error) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(clientId);
      getReq.onsuccess = () => {
        if (getReq.result) {
          store.put({ ...getReq.result, status: 'failed', error: String(error || 'Sync failed') });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async clear(clientId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(clientId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async syncAll(dataService) {
    const items = await this.getAll();
    let synced = 0;
    let failed = 0;
    for (const item of items) {
      try {
        if (item.type === 'CREATE_COMPLAINT') {
          await Promise.resolve(dataService.createComplaint({ ...item.payload, clientId: item.clientId }, item.actor));
        } else if (item.type === 'SUBMIT_TASK') {
          await Promise.resolve(dataService.submitWorkerTask(item.payload.taskId, { ...item.payload.data, clientId: item.clientId }, item.actor));
        }
        await this.clear(item.clientId);
        synced += 1;
      } catch (err) {
        await this.markFailed(item.clientId, err?.message);
        failed += 1;
      }
    }
    return { synced, failed };
  },
};
