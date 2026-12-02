import { PAGE_SIZES, type Stroke } from '../model/types';
import type { Repo } from './repo';

export const OLD_DB = 'notesapp';
const MIGRATED = 'migratedV1';

/** Open an existing database without creating it (aborts the upgrade if it does not exist). */
function openExisting(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let created = false;
    const r = indexedDB.open(name);
    r.onupgradeneeded = () => { created = true; r.transaction?.abort(); };
    r.onsuccess = () => {
      if (created) { r.result.close(); resolve(null); } else resolve(r.result);
    };
    r.onerror = () => resolve(null);
    r.onblocked = () => resolve(null);
  });
}

async function readOldStrokes(name: string): Promise<Stroke[]> {
  const db = await openExisting(name);
  if (!db) return [];
  try {
    if (!db.objectStoreNames.contains('pages')) return [];
    const value = await new Promise<unknown>((resolve, reject) => {
      const r = db.transaction('pages', 'readonly').objectStore('pages').get('page-1');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const raw = (value as { strokes?: unknown[] } | undefined)?.strokes;
    if (!Array.isArray(raw)) return [];
    return raw.filter(isOldStroke).map((s) => ({ ...s, type: 'stroke' as const }));
  } catch {
    return [];
  } finally {
    db.close();
  }
}

function isOldStroke(v: unknown): v is Omit<Stroke, 'type'> {
  const s = v as Stroke;
  return !!s && typeof s.id === 'string' && Array.isArray(s.pts) && typeof s.size === 'number'
    && (s.tool === 'pen' || s.tool === 'highlighter') && typeof s.color === 'string';
}

/**
 * Milestone 1 kept one page of strokes in `notesapp`. If that exists and the new store is empty,
 * copy it into a notebook. The old database is only read, never changed.
 */
export async function migrateV1(repo: Repo, title: string, oldName = OLD_DB): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  if (await repo.meta<boolean>(MIGRATED)) return false;
  const empty = (await repo.notebooks()).length === 0 && (await repo.folders()).length === 0;
  const strokes = empty ? await readOldStrokes(oldName) : [];
  let made = false;
  if (strokes.length > 0) {
    const { w, h } = PAGE_SIZES.a4;
    const nb = await repo.createNotebook({
      title, folderId: null, w, h, paper: { template: 'ruled', color: 'white' }, coverColor: '#3d5a80',
    });
    const [page] = await repo.pages(nb);
    page.items = strokes;
    await repo.savePages([page]);
    made = true;
  }
  await repo.setMeta(MIGRATED, true);
  return made;
}
