import { asScrollMode, type SavedView, type ScrollMode, type SharedDoc } from '../../ink';
import { appPrefs } from '../appPrefs';
import { scrollKey } from '../../ink/paging';
import { makePage, type Notebook, type Page } from '../../model/types';
import type { Store } from '../../store';
import { peekJump, type Jump } from '../jump';
import type { ToolPrefs } from '../presets';
import { loadPrefs } from './useToolPrefs';

export interface Loaded {
  nb: Notebook; pages: Page[]; view?: SavedView; prefs: ToolPrefs;
  locked: boolean; fingerDraw: boolean; jump: Jump | null;
  scroll: ScrollMode;
  /** Split view with the same notebook in both panes: shared pages and undo stack. */
  doc?: SharedDoc;
}

export { scrollKey };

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
  const [view, prefs, locked, fingerDraw, scroll] = await Promise.all([
    repo.meta<SavedView>(`view:${id}`), loadPrefs(repo), repo.meta<boolean>(lockKey(id)), repo.meta<boolean>('fingerDraw'), repo.meta(scrollKey(id)),
  ]);
  return { nb, pages, view, prefs, locked: !!locked, fingerDraw: !!fingerDraw, jump: peekJump(id), scroll: asScrollMode(scroll) ?? appPrefs().scroll };
}
