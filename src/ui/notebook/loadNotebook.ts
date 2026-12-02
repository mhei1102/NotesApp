import type { SavedView } from '../../ink';
import { makePage, type Notebook, type Page } from '../../model/types';
import type { Store } from '../../store';
import { peekJump, type Jump } from '../jump';
import type { ToolPrefs } from '../presets';
import { loadPrefs } from './useToolPrefs';

export interface Loaded {
  nb: Notebook; pages: Page[]; view?: SavedView; prefs: ToolPrefs;
  locked: boolean; fingerDraw: boolean; jump: Jump | null;
}

export const lockKey = (id: string) => `readOnly:${id}`;

/** Loads the notebook (repairing an empty one) and its per-notebook UI state; null when gone or trashed. */
export async function loadNotebook(store: Store, id: string): Promise<Loaded | null> {
  const { repo, saver } = store;
  await saver.flush();
  const nb = await repo.notebook(id);
  if (!nb || nb.trashedAt !== undefined) return null;
  let pages = await repo.pages(nb);
  if (pages.length === 0) {
    pages = [makePage(nb.id, 595, 842, nb.paper)];
    await repo.savePages(pages);
  }
  if (pages.length !== nb.pageIds.length) { nb.pageIds = pages.map((p) => p.id); await repo.saveNotebook(nb); }
  const [view, prefs, locked, fingerDraw] = await Promise.all([
    repo.meta<SavedView>(`view:${id}`), loadPrefs(repo), repo.meta<boolean>(lockKey(id)), repo.meta<boolean>('fingerDraw'),
  ]);
  return { nb, pages, view, prefs, locked: !!locked, fingerDraw: !!fingerDraw, jump: peekJump(id) };
}
