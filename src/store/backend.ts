/** Minimal key-value backend over IndexedDB, with an in-memory fallback when IDB is unavailable. */

export type StoreName = 'folders' | 'notebooks' | 'pages' | 'assets' | 'meta' | 'pdfText' | 'elements' | 'clips' | 'recChunks' | 'study';
/**
 * `pdfText`: extracted PDF text per asset (record id = asset id), a cache that can be rebuilt.
 * `elements` (version 3): user element collections (stamped records, merged like pages).
 * Version 4: `clips` (audio recordings, stamped), `recChunks` (pieces of a recording in progress),
 * `study` (spaced-repetition state per notebook, stamped).
 */
export const STORES: StoreName[] = ['folders', 'notebooks', 'pages', 'assets', 'meta', 'pdfText', 'elements', 'clips', 'recChunks', 'study'];
export const DB_NAME = 'notesapp2';

export interface Backend {
  get<T>(store: StoreName, key: string): Promise<T | undefined>;
  getAll<T>(store: StoreName): Promise<T[]>;
  /** Primary keys only (cheap: does not load blobs). */
  keys(store: StoreName): Promise<string[]>;
  /** Records in the data stores carry their own `id`; meta uses explicit keys. */
  put(store: StoreName, value: unknown, key?: string): Promise<void>;
  putMany(store: StoreName, values: unknown[]): Promise<void>;
  remove(store: StoreName, keys: string[]): Promise<void>;
}

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    // Commit now instead of waiting for the event loop: a write made in `pagehide` must land before unload.
    tx.commit?.();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

export const DB_VERSION = 4;

export interface OpenHooks {
  /** Another tab holds an older version open; the open waits until it closes. */
  onBlocked?: () => void;
  /** A newer version of the app wants to upgrade. The connection must be closed (after saving). */
  onVersionChange?: (db: IDBDatabase) => void;
}

/** Thrown when the stored database is newer than this copy of the app (a stale cached build). */
export class DbTooNewError extends Error {}

export function openIdb(name = DB_NAME, hooks: OpenHooks = {}): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, DB_VERSION);
    r.onupgradeneeded = () => {
      for (const s of STORES) {
        if (r.result.objectStoreNames.contains(s)) continue;
        if (s === 'meta') r.result.createObjectStore(s);
        else r.result.createObjectStore(s, { keyPath: 'id' });
      }
    };
    r.onsuccess = () => {
      // Let a newer version of the app (another tab) upgrade the database.
      const db = r.result;
      db.onversionchange = () => { if (hooks.onVersionChange) hooks.onVersionChange(db); else db.close(); };
      resolve(db);
    };
    r.onerror = () => reject(r.error?.name === 'VersionError' ? new DbTooNewError(r.error.message) : r.error);
    // Blocked: an older tab still holds the previous version; the open completes once it closes or reloads.
    r.onblocked = () => hooks.onBlocked?.();
  });
}

export function idbBackend(db: IDBDatabase): Backend {
  return {
    get: (s, k) => req(db.transaction(s, 'readonly').objectStore(s).get(k)),
    getAll: (s) => req(db.transaction(s, 'readonly').objectStore(s).getAll()),
    keys: async (s) => (await req(db.transaction(s, 'readonly').objectStore(s).getAllKeys())).map(String),
    async put(s, v, k) {
      const tx = db.transaction(s, 'readwrite');
      if (k === undefined) tx.objectStore(s).put(v); else tx.objectStore(s).put(v, k);
      await done(tx);
    },
    async putMany(s, vs) {
      const tx = db.transaction(s, 'readwrite');
      for (const v of vs) tx.objectStore(s).put(v);
      await done(tx);
    },
    async remove(s, ks) {
      const tx = db.transaction(s, 'readwrite');
      for (const k of ks) tx.objectStore(s).delete(k);
      await done(tx);
    },
  };
}

/** Same contract, no persistence. Values are cloned so callers cannot alias stored records. */
export function memoryBackend(): Backend {
  const data = new Map<StoreName, Map<string, unknown>>(STORES.map((s) => [s, new Map()]));
  const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  const keyOf = (v: unknown, k?: string) => k ?? (v as { id: string }).id;
  return {
    get: async (s, k) => clone(data.get(s)!.get(k)) as never,
    getAll: async (s) => [...data.get(s)!.values()].map(clone) as never,
    keys: async (s) => [...data.get(s)!.keys()],
    async put(s, v, k) { data.get(s)!.set(keyOf(v, k), clone(v)); },
    async putMany(s, vs) { for (const v of vs) data.get(s)!.set(keyOf(v), clone(v)); },
    async remove(s, ks) { for (const k of ks) data.get(s)!.delete(k); },
  };
}

/** Try IndexedDB; fall back to memory (private mode, blocked storage, old browsers). */
export async function openBackend(name = DB_NAME, hooks: OpenHooks = {}): Promise<{ backend: Backend; persistent: boolean }> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no idb');
    const db = await openIdb(name, hooks);
    return { backend: idbBackend(db), persistent: true };
  } catch (e) {
    // A newer database must never be hidden behind an empty in-memory library.
    if (e instanceof DbTooNewError) throw e;
    return { backend: memoryBackend(), persistent: false };
  }
}
