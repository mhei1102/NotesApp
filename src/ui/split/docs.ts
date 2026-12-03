/** Open notebooks by id, so the same notebook in both panes shares one set of pages and one undo stack. */
import { createSharedDoc, type SavedView, type SharedDoc } from '../../ink';
import type { Store } from '../../store';
import { loadNotebook, type Loaded } from '../notebook/loadNotebook';

interface Entry { loaded: Loaded; doc: SharedDoc; refs: number }
const open = new Map<string, Promise<Entry | null>>();

/** Saved position of a pane (slot b keeps its own). */
export const viewKey = (id: string, slot: 0 | 1 | null) => (slot === 1 ? `view:${id}:b` : `view:${id}`);

/** Loads a notebook, or shares the copy another pane already has open. Pair with `releaseNotebook`. */
export async function acquireNotebook(store: Store, id: string, slot: 0 | 1 | null): Promise<Loaded | null> {
  let p = open.get(id);
  if (!p) {
    p = loadNotebook(store, id).then((loaded) => (loaded ? { loaded, doc: createSharedDoc(loaded.pages), refs: 0 } : null));
    open.set(id, p);
  }
  const e = await p;
  if (!e) { open.delete(id); return null; }
  e.refs++;
  if (!open.has(id)) open.set(id, p); // released by the other pane meanwhile: still the live copy
  const view = slot === 1 ? await store.repo.meta<SavedView>(viewKey(id, 1)) : e.loaded.view;
  return { ...e.loaded, view, doc: e.doc };
}

export function releaseNotebook(id: string): void {
  const p = open.get(id);
  void p?.then((e) => {
    if (!e || --e.refs > 0) return;
    if (open.get(id) === p) open.delete(id);
  });
}
