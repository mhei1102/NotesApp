import { clonePage, makePage, type Page, type Paper } from '../model/types';
import type { Change, History } from './history';
import { resizedPage, stateOf, turnedPage, type Turn } from './pagegeom';

/** Page-level commands of an open notebook. Indices refer to the current page order. */
export interface PageOps {
  /** Clears the given page (default: most visible) as one undo step. */
  clearPage(i?: number): void;
  addPageAfter(i: number): void;
  /** Inserts ready-made pages (e.g. from a PDF) after page `i` as one undo step. */
  insertPagesAfter(i: number, pages: Page[]): void;
  duplicatePages(indices: number[]): void;
  deletePages(indices: number[]): void;
  movePage(from: number, to: number): void;
  setPaper(i: number, paper: Paper): void;
  /** New blank page of size w×h with `paper`, inserted so it ends up at index `at`. */
  addPageAt(at: number, spec: { w: number; h: number; paper: Paper }): void;
  /** Paper of several pages as one undo step (`fn` maps each page's paper). */
  setPapers(indices: number[], fn: (p: Paper) => Paper): void;
  /** Quarter turn of pages with everything on them, one undo step. */
  turnPages(indices: number[], dir: Turn): void;
  /** New size for pages; items keep their positions. One undo step. */
  resizePages(indices: number[], w: number, h: number): void;
  /** Not an undo step (like a sticky note on the page edge). */
  toggleBookmark(i: number): void;
  /** Bookmark label (empty clears it). Not an undo step. */
  setBookmarkName(i: number, name: string): void;
}

export function createPageOps(
  h: History, current: () => number, changed: (c: Change) => void, scrollTo: (i: number) => void, busy: () => boolean,
): PageOps {
  const run = (c: Change | null) => { if (c) changed(c); return !!c; };
  const pick = (indices: number[]) => [...new Set(indices)].map((i) => h.pages[i]).filter((p) => !!p);
  return {
    clearPage(i = current()) {
      const p = h.pages[i];
      if (!busy() && p) run(h.clear(p.id));
    },
    addPageAfter(i) {
      const src = h.pages[Math.max(0, Math.min(i, h.pages.length - 1))];
      if (busy() || !src) return;
      const page = makePage(src.notebookId, src.w, src.h, src.paper);
      if (run(h.insertPages([{ page, index: i + 1 }]))) scrollTo(i + 1);
    },
    insertPagesAfter(i, pages) {
      if (busy() || pages.length === 0) return;
      const at = Math.max(-1, Math.min(i, h.pages.length - 1)) + 1;
      if (run(h.insertPages(pages.map((page, k) => ({ page, index: at + k }))))) scrollTo(at);
    },
    duplicatePages(indices) {
      if (busy()) return;
      const sorted = [...new Set(indices)].filter((i) => h.pages[i]).sort((a, b) => a - b);
      // Each copy goes right after its original; later indices shift by the copies before them.
      const entries = sorted.map((i, k) => ({ page: clonePage(h.pages[i]), index: i + k + 1 }));
      if (run(h.insertPages(entries)) && sorted.length === 1) scrollTo(sorted[0] + 1);
    },
    deletePages(indices) {
      if (!busy()) run(h.removePages(indices));
    },
    movePage(from, to) {
      if (!busy()) run(h.movePage(from, to));
    },
    setPaper(i, paper) {
      const p = h.pages[i];
      if (!busy() && p) run(h.setPaper(p.id, paper));
    },
    addPageAt(at, spec) {
      const src = h.pages[0];
      if (busy() || !src) return;
      const index = Math.max(0, Math.min(at, h.pages.length));
      if (run(h.insertPages([{ page: makePage(src.notebookId, spec.w, spec.h, spec.paper), index }]))) scrollTo(index);
    },
    setPapers(indices, fn) {
      if (!busy()) run(h.setPageStates(pick(indices).map((p) => ({ pageId: p.id, state: { ...stateOf(p), paper: fn(p.paper) } }))));
    },
    turnPages(indices, dir) {
      if (!busy()) run(h.setPageStates(pick(indices).map((p) => ({ pageId: p.id, state: turnedPage(stateOf(p), dir) }))));
    },
    resizePages(indices, w, hh) {
      if (!busy()) run(h.setPageStates(pick(indices).map((p) => ({ pageId: p.id, state: resizedPage(stateOf(p), w, hh) }))));
    },
    toggleBookmark(i) {
      const p = h.pages[i];
      if (!p) return;
      p.bookmarked = !p.bookmarked;
      changed({ pageIds: [p.id], structure: false, removed: [], added: [] });
    },
    setBookmarkName(i, name) {
      const p = h.pages[i];
      if (!p) return;
      if (name.trim()) p.bookmarkName = name.trim(); else delete p.bookmarkName;
      changed({ pageIds: [p.id], structure: false, removed: [], added: [] });
    },
  };
}
