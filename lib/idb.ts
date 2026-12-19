'use client';

export type PendingNote = {
  id: string;
  recorded_at: string;
  duration_ms: number;
  mime: string;
  blob: Blob;
};

const DB_NAME = 'recorder';
const STORE = 'pending';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  });
}

export function putPending(note: PendingNote): Promise<IDBValidKey> {
  return tx('readwrite', (s) => s.put(note));
}

export function listPending(): Promise<PendingNote[]> {
  return tx('readonly', (s) => s.getAll() as IDBRequest<PendingNote[]>);
}

export function deletePending(id: string): Promise<undefined> {
  return tx('readwrite', (s) => s.delete(id) as IDBRequest<undefined>);
}
