import { DbTooNewError, openBackend } from './backend';
import { migrateV1 } from './migrate';
import { Repo } from './repo';
import { Saver } from './saver';

export { Repo, type NewNotebook } from './repo';
export type { Saver } from './saver';
import { readBackup, restoreBackup, writeBackup, type RestoreSummary } from './backup';
export { backupFileName, BackupError, needsBackup, type RestoreSummary } from './backup';

/** Backup of the whole library, or some notebooks (pending edits are flushed first). */
export async function backupLibrary(store: Store, notebookIds?: readonly string[], recordings = true): Promise<Blob> {
  await store.saver.flush();
  return writeBackup(store.repo.b, { notebookIds, recordings });
}

/** Validates the whole file first (throws BackupError, nothing written), then merges it in. */
export async function restoreLibrary(store: Store, file: Blob): Promise<RestoreSummary> {
  const parsed = await readBackup(file);
  await store.saver.flush();
  return restoreBackup(store.repo.b, parsed);
}

export interface Store {
  repo: Repo;
  saver: Saver;
  /** False when IndexedDB was unavailable and data lives in memory only. */
  persistent: boolean;
}

/** Storage problems the UI must show: another tab blocks the upgrade, a stale build, or a failed save. */
export type StoreProblem = 'blocked' | 'tooNew' | 'saveFailed';
const problemFns = new Set<(p: StoreProblem | null) => void>();
const report = (p: StoreProblem | null) => problemFns.forEach((fn) => fn(p));
export function onStoreProblem(fn: (p: StoreProblem | null) => void): () => void {
  problemFns.add(fn);
  return () => { problemFns.delete(fn); };
}

const RELOADED = 'notesapp:versionReload';

let storePromise: Promise<Store> | null = null;

/** Opens storage once per app run (safe under React StrictMode double effects). */
export function initStore(migrationTitle: string): Promise<Store> {
  if (!storePromise) storePromise = open(migrationTitle);
  return storePromise;
}

async function open(migrationTitle: string): Promise<Store> {
  let saver: Saver | null = null;
  let opened;
  try {
    opened = await openBackend(undefined, {
      onBlocked: () => report('blocked'),
      // A newer app version in another tab wants to upgrade: save, step aside, then reload once.
      onVersionChange: (db) => {
        const leave = () => {
          db.close();
          let again = false;
          try { again = Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 10_000; sessionStorage.setItem(RELOADED, String(Date.now())); } catch { /* no session storage */ }
          if (!again) location.reload();
        };
        const pending = saver?.flush() ?? Promise.resolve();
        void Promise.race([pending, new Promise((r) => setTimeout(r, 1500))]).then(leave);
      },
    });
  } catch (e) {
    if (e instanceof DbTooNewError) report('tooNew');
    throw e;
  }
  report(null);
  const { backend, persistent } = opened;
  const repo = new Repo(backend);
  saver = new Saver(repo);
  saver.onError = () => report('saveFailed');
  if (persistent) {
    try { await migrateV1(repo, migrationTitle); } catch { /* old data unreadable: start fresh */ }
    void askPersist(repo);
  }
  const s = saver;
  const flush = () => void s.flush();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  return { repo, saver: s, persistent };
}

async function askPersist(repo: Repo): Promise<void> {
  try {
    if (await repo.meta('persistAsked')) return;
    await navigator.storage?.persist?.();
    await repo.setMeta('persistAsked', true);
  } catch { /* not supported */ }
}
