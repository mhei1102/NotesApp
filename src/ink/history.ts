import type { PageState } from './pagegeom';
import type { Item, Page, Paper } from './types';

interface Erased { item: Item; index: number }
interface PageAt { page: Page; index: number }
/** Whole item lists of one page before and after an edit (arrays are never mutated later). */
interface ItemsEdit { pageId: string; before: Item[]; after: Item[] }

/** Every command names the page(s) it touches. */
/** Undo steps kept per open notebook (each step holds item references, so memory stays bounded). */
export const HISTORY_LIMIT = 500;

export type Command =
  | { kind: 'add'; pageId: string; item: Item }
  | { kind: 'erase'; pageId: string; items: Erased[] }
  | { kind: 'insertPages'; entries: PageAt[] }
  | { kind: 'removePages'; entries: PageAt[] }
  | { kind: 'movePage'; from: number; to: number }
  | { kind: 'paper'; pageId: string; before: Paper; after: Paper }
  | { kind: 'items'; edits: ItemsEdit[] }
  | { kind: 'pageState'; edits: { pageId: string; before: PageState; after: PageState }[] };

/** What an apply/revert did, so the engine knows what to save and redraw. */
export interface Change {
  /** Pages whose content or paper changed. */
  pageIds: string[];
  /** Page order or set changed. */
  structure: boolean;
  removed: Page[];
  added: Page[];
}

const content = (pageId: string): Change => ({ pageIds: [pageId], structure: false, removed: [], added: [] });

/** Ordered pages of one open notebook plus an undo/redo command stack. Pure, no DOM. */
export class History {
  pages: Page[] = [];
  private undoStack: Command[] = [];
  /** Oldest steps forgotten to keep memory bounded (see HISTORY_LIMIT). */
  private dropped = 0;
  private redoStack: Command[] = [];

  /**
   * Set while recording: marks each item created or edited by a command, once, at commit time
   * (never per pointer event). Erasing does not stamp.
   */
  stamp: ((item: Item) => void) | null = null;

  constructor(pages: Page[] = []) { this.pages = pages; }

  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }

  page(id: string): Page | undefined { return this.pages.find((p) => p.id === id); }

  add(pageId: string, item: Item): Change { this.stamp?.(item); return this.run({ kind: 'add', pageId, item }); }

  /** Erase items by id on one page as one undo step. Null if nothing matched. */
  erase(pageId: string, ids: Iterable<string>): Change | null {
    const page = this.page(pageId);
    if (!page) return null;
    const set = new Set(ids);
    const items: Erased[] = [];
    page.items.forEach((item, index) => { if (set.has(item.id)) items.push({ item, index }); });
    return items.length ? this.run({ kind: 'erase', pageId, items }) : null;
  }

  /**
   * Replace the item lists of one or more pages as one undo step (move, scale, delete, paste,
   * recolour, z-order, moves between pages). Undo puts the original item objects back.
   */
  setItems(entries: { pageId: string; items: Item[] }[]): Change | null {
    const edits: ItemsEdit[] = [];
    for (const { pageId, items } of entries) {
      const page = this.page(pageId);
      if (page) edits.push({ pageId, before: page.items.slice(), after: items.slice() });
    }
    if (this.stamp) {
      const old = new Set(edits.flatMap((e) => e.before));
      for (const e of edits) for (const it of e.after) if (!old.has(it)) this.stamp(it);
    }
    return edits.length ? this.run({ kind: 'items', edits }) : null;
  }

  /**
   * Record an edit already made to a page's item list (precise eraser splits strokes while
   * dragging): one undo step from `before` to `after`.
   */
  commitItems(pageId: string, before: Item[], after: Item[]): Change | null {
    if (!this.page(pageId)) return null;
    return this.run({ kind: 'items', edits: [{ pageId, before: before.slice(), after: after.slice() }] });
  }

  clear(pageId: string): Change | null {
    const page = this.page(pageId);
    return page ? this.erase(pageId, page.items.map((i) => i.id)) : null;
  }

  /** Insert pages so each ends up at its `index` (give entries in ascending index order). */
  insertPages(entries: PageAt[]): Change | null {
    return entries.length ? this.run({ kind: 'insertPages', entries: [...entries].sort((a, b) => a.index - b.index) }) : null;
  }

  removePages(indices: number[]): Change | null {
    const uniq = [...new Set(indices)].filter((i) => i >= 0 && i < this.pages.length).sort((a, b) => a - b);
    if (uniq.length === 0 || uniq.length >= this.pages.length) return null; // a notebook keeps one page
    return this.run({ kind: 'removePages', entries: uniq.map((index) => ({ page: this.pages[index], index })) });
  }

  movePage(from: number, to: number): Change | null {
    const n = this.pages.length;
    if (from === to || from < 0 || to < 0 || from >= n || to >= n) return null;
    return this.run({ kind: 'movePage', from, to });
  }

  setPaper(pageId: string, after: Paper): Change | null {
    const page = this.page(pageId);
    if (!page) return null;
    return this.run({ kind: 'paper', pageId, before: { ...page.paper }, after: { ...after } });
  }

  /** Replace size, paper and items of pages as one undo step (turn, resize, paper of many pages). */
  setPageStates(entries: { pageId: string; state: PageState }[]): Change | null {
    const edits = [];
    for (const { pageId, state } of entries) {
      const p = this.page(pageId);
      if (p) edits.push({ pageId, before: { w: p.w, h: p.h, paper: { ...p.paper }, items: p.items.slice() }, after: state });
    }
    return edits.length ? this.run({ kind: 'pageState', edits }) : null;
  }

  undo(): Change | null {
    const cmd = this.undoStack.pop();
    if (!cmd) return null;
    this.redoStack.push(cmd);
    return this.revert(cmd);
  }

  /** Number of undo steps (to tell whether a gesture added one). */
  get depth(): number { return this.undoStack.length + this.dropped; }

  /** Revert and forget the last step (a dot drawn by a pen long-press that opened a link). */
  dropLast(): Change | null {
    const cmd = this.undoStack.pop();
    return cmd ? this.revert(cmd) : null;
  }

  redo(): Change | null {
    const cmd = this.redoStack.pop();
    if (!cmd) return null;
    this.undoStack.push(cmd);
    return this.apply(cmd);
  }

  private run(cmd: Command): Change {
    const c = this.apply(cmd);
    this.undoStack.push(cmd);
    if (this.undoStack.length > HISTORY_LIMIT) { this.undoStack.shift(); this.dropped++; }
    this.redoStack = [];
    return c;
  }

  private apply(cmd: Command): Change {
    switch (cmd.kind) {
      case 'add':
        this.page(cmd.pageId)?.items.push(cmd.item);
        return content(cmd.pageId);
      case 'erase': {
        const page = this.page(cmd.pageId);
        const ids = new Set(cmd.items.map((i) => i.item.id));
        if (page) page.items = page.items.filter((s) => !ids.has(s.id));
        return content(cmd.pageId);
      }
      case 'paper':
        this.setPaperOf(cmd.pageId, cmd.after);
        return content(cmd.pageId);
      case 'items':
        return this.putItems(cmd.edits, 'after');
      case 'pageState':
        return this.putStates(cmd.edits, 'after');
      case 'movePage':
        this.pages.splice(cmd.to, 0, this.pages.splice(cmd.from, 1)[0]);
        return { pageIds: [], structure: true, removed: [], added: [] };
      case 'insertPages':
        return this.insert(cmd.entries);
      case 'removePages':
        return this.remove(cmd.entries);
    }
  }

  private revert(cmd: Command): Change {
    switch (cmd.kind) {
      case 'add': {
        const page = this.page(cmd.pageId);
        const i = page ? page.items.lastIndexOf(cmd.item) : -1;
        if (page && i >= 0) page.items.splice(i, 1);
        return content(cmd.pageId);
      }
      case 'erase': {
        // Items are in ascending original index, so inserting in order rebuilds the z-order.
        const page = this.page(cmd.pageId);
        if (page) for (const { item, index } of cmd.items) page.items.splice(index, 0, item);
        return content(cmd.pageId);
      }
      case 'paper':
        this.setPaperOf(cmd.pageId, cmd.before);
        return content(cmd.pageId);
      case 'items':
        return this.putItems(cmd.edits, 'before');
      case 'pageState':
        return this.putStates(cmd.edits, 'before');
      case 'movePage':
        this.pages.splice(cmd.from, 0, this.pages.splice(cmd.to, 1)[0]);
        return { pageIds: [], structure: true, removed: [], added: [] };
      case 'insertPages':
        return this.remove(cmd.entries);
      case 'removePages':
        return this.insert(cmd.entries);
    }
  }

  private putItems(edits: ItemsEdit[], which: 'before' | 'after'): Change {
    for (const e of edits) { const p = this.page(e.pageId); if (p) p.items = e[which].slice(); }
    return { pageIds: edits.map((e) => e.pageId), structure: false, removed: [], added: [] };
  }

  private putStates(edits: { pageId: string; before: PageState; after: PageState }[], which: 'before' | 'after'): Change {
    let structure = false;
    for (const e of edits) {
      const p = this.page(e.pageId);
      const st = e[which];
      if (!p) continue;
      if (p.w !== st.w || p.h !== st.h) structure = true; // sizes changed: the layout must be rebuilt
      Object.assign(p, { w: st.w, h: st.h, paper: { ...st.paper }, items: st.items.slice() });
    }
    return { pageIds: edits.map((e) => e.pageId), structure, removed: [], added: [] };
  }

  private setPaperOf(pageId: string, paper: Paper): void {
    const page = this.page(pageId);
    if (page) page.paper = { ...paper };
  }

  private insert(entries: PageAt[]): Change {
    for (const { page, index } of entries) this.pages.splice(index, 0, page);
    const added = entries.map((e) => e.page);
    return { pageIds: added.map((p) => p.id), structure: true, removed: [], added };
  }

  private remove(entries: PageAt[]): Change {
    for (let k = entries.length - 1; k >= 0; k--) this.pages.splice(entries[k].index, 1);
    return { pageIds: [], structure: true, removed: entries.map((e) => e.page), added: [] };
  }
}
