/**
 * Engine API for rich text extras: sticky notes, tables, box style defaults, one-item edits,
 * live previews (table border drags), tap toggles (checkboxes, note pins) and ink attaching to notes.
 */
import type { Ctx, Gesture } from './ctx';
import { toLocal } from './ctx';
import type { Host } from './hosts';
import { tapToggle } from './hosts';
import { itemBox, itemHit } from './items';
import { attachInk, inkShareIn, newNote } from './notes';
import type { TextEdit } from './textedit';
import { newTable } from './tables';
import type { BoxStyle, Item, NoteShape, Page, TextStyle } from './types';
import { viewRect } from './view';
import { cellBody } from './tablelayout';

export interface RichApi {
  /** Frame style for new text boxes (undefined = none). */
  setBoxDefaults(b: BoxStyle | undefined): void;
  insertNote(color: string, shape: NoteShape): void;
  insertTable(rows: number, cols: number): void;
  /** Replace one item as one undo step (null result: no change). */
  replaceItem(id: string, fn: (it: Item) => Item | null): void;
  /** Show a changed item without history (dragging); `commitPreview` writes one undo step. */
  previewItem(item: Item): void;
  commitPreview(): void;
  /** Edit table cell (r, c). */
  editCell(tableId: string, r: number, c: number): void;
  /** Cell last edited (table menu target). */
  activeCell(): Extract<Host, { kind: 'cell' }> | null;
}

export interface RichDeps {
  c: Ctx;
  text: TextEdit;
  pageIndex(): number;
  busy(): boolean;
  useLasso(): void;
  textStyle: { current: TextStyle };
  boxStyle: { current: BoxStyle | undefined };
}

function pageOf(c: Ctx, id: string): { page: Page; pi: number; i: number } | null {
  for (let pi = 0; pi < c.s.pages.length; pi++) {
    const i = c.s.pages[pi].items.findIndex((it) => it.id === id);
    if (i >= 0) return { page: c.s.pages[pi], pi, i };
  }
  return null;
}

export function createRichApi(d: RichDeps): RichApi {
  const { c, text } = d;
  let active: Extract<Host, { kind: 'cell' }> | null = null;
  text.on((i) => { if (i?.host?.kind === 'cell') active = i.host; });
  let preview: { pageId: string; before: Item[] } | null = null;

  /** Centre of the visible part of the current page, page-local. */
  const centre = (): { page: Page; x: number; y: number } | null => {
    const pi = d.pageIndex(), page = c.s.pages[pi], r = c.s.layout.rects[pi];
    if (!page || !r) return null;
    const v = viewRect(c.s.view, c.s.width, c.s.height);
    const x0 = Math.max(v.x0, r.x) - r.x, x1 = Math.min(v.x1, r.x + page.w) - r.x;
    const y0 = Math.max(v.y0, r.y) - r.y, y1 = Math.min(v.y1, r.y + page.h) - r.y;
    return { page, x: x1 > x0 ? (x0 + x1) / 2 : page.w / 2, y: y1 > y0 ? (y0 + y1) / 2 : page.h / 2 };
  };
  const place = (page: Page, it: Item) => {
    const ch = c.history.setItems([{ pageId: page.id, items: [...page.items, it] }]);
    if (ch) c.changed(ch);
    d.useLasso();
    c.sel.set(page.id, [it.id]);
  };

  return {
    setBoxDefaults(b) { d.boxStyle.current = b; },
    insertNote(color, shape) {
      if (d.busy()) return;
      text.commit();
      const at = centre();
      if (at) place(at.page, newNote(at.x, at.y, color, shape, { ...d.textStyle.current, color: '#1d1d1f', bg: null }));
    },
    insertTable(rows, cols) {
      if (d.busy()) return;
      text.commit();
      const at = centre();
      if (!at) return;
      const w = Math.min(at.page.w - 40, cols * 90);
      const t = newTable(rows, cols, 0, 0, { ...d.textStyle.current, bg: null }, w);
      const tw = t.cols.reduce((a, b) => a + b, 0), th = t.rows.reduce((a, b) => a + b, 0);
      place(at.page, { ...t, x: Math.max(0, at.x - tw / 2), y: Math.max(0, at.y - th / 2) });
    },
    replaceItem(id, fn) {
      if (d.busy()) return;
      text.commit();
      const f = pageOf(c, id);
      const next = f && fn(f.page.items[f.i]);
      if (!f || !next) return;
      const items = f.page.items.map((it) => (it.id === id ? next : it));
      if (c.sel.active && c.sel.ids.has(id)) { c.sel.edit(items, [...c.sel.ids]); return; }
      const ch = c.history.setItems([{ pageId: f.page.id, items }]);
      if (ch) c.changed(ch);
    },
    previewItem(item) {
      const f = pageOf(c, item.id);
      if (!f) return;
      if (!preview) preview = { pageId: f.page.id, before: f.page.items.slice() };
      f.page.items[f.i] = item;
      c.scheduleRender();
      if (c.sel.active) c.sel.emit();
    },
    commitPreview() {
      const p = preview;
      preview = null;
      const page = p && c.history.page(p.pageId);
      if (!p || !page) return;
      const after = page.items.slice();
      page.items.splice(0, page.items.length, ...p.before);
      const ch = c.history.setItems([{ pageId: page.id, items: after }]);
      if (ch) c.changed(ch);
      if (c.sel.active) c.sel.emit();
    },
    editCell(id, r, cc) {
      const f = pageOf(c, id);
      const t = f?.page.items[f.i];
      if (!f || t?.type !== 'table' || !t.cells[r]?.[cc]) return;
      text.commit();
      const t2 = f.page.items[f.i]; // committing may have replaced it
      if (t2.type !== 'table') return;
      c.sel.clear();
      text.start(f.page.id, cellBody(t2, r, cc), false, { kind: 'cell', id, r, c: cc });
    },
    activeCell: () => active,
  };
}

/** Top-most toggle (checkbox / collapsed pin) under page-local (x, y): the replaced item. */
function findToggle(page: Page, x: number, y: number, tol: number): Item | null {
  for (let i = page.items.length - 1; i >= 0; i--) {
    const it = page.items[i];
    const b = itemBox(it);
    if (x < b.x0 - tol || x > b.x1 + tol || y < b.y0 - tol || y > b.y1 + tol) continue;
    if (it.type === 'text' || it.type === 'note' || it.type === 'table') { const n = tapToggle(it, x, y, tol); if (n) return n; }
    if (it.type !== 'stroke' && itemHit(it, x, y, x, y, 0)) return null; // covered
  }
  return null;
}

function applyToggle(c: Ctx, page: Page, next: Item): void {
  const ch = c.history.setItems([{ pageId: page.id, items: page.items.map((it) => (it.id === next.id ? next : it)) }]);
  if (ch) c.changed(ch);
}

/** A finger tap (or a pen/mouse tap when read-only) on a checkbox or pin. True if used. */
export function tapRich(c: Ctx, pi: number, x: number, y: number, tolPx = 6): boolean {
  const page = c.s.pages[pi];
  const next = page && findToggle(page, x, y, tolPx / c.s.view.scale);
  if (!next) return false;
  applyToggle(c, page, next);
  return true;
}

/** Pen-down on a checkbox or pin: a tap toggles it (a drag does nothing). Null when nothing is there. */
export function richTapGesture(c: Ctx, pi: number, sx: number, sy: number): Gesture | null {
  const page = c.s.pages[pi], r = c.s.layout.rects[pi];
  if (!page || !r) return null;
  const [x, y] = toLocal(c.s, r, sx, sy);
  if (!findToggle(page, x, y, 4 / c.s.view.scale)) return null;
  let moved = false;
  return {
    move(samples) { const n = samples.length; if (Math.hypot(samples[n - 3] - sx, samples[n - 2] - sy) > 8) moved = true; },
    end() { if (!moved) tapRich(c, pi, x, y, 4); },
  };
}

/** After an ink stroke: if it was drawn over a note (≥ 60% of its points), move it into the note (same undo step). */
export function attachNewInk(c: Ctx, pi: number, last: Item | undefined): void {
  const page = c.s.pages[pi];
  const st = page?.items[page.items.length - 1];
  if (!page || !st || st === last || st.type !== 'stroke') return;
  const note = [...page.items].reverse().find((it) => it.type === 'note' && inkShareIn(it, st) >= 0.6);
  if (!note || note.type !== 'note') return;
  c.history.undo();
  const ch = c.history.setItems([{ pageId: page.id, items: page.items.map((it) => (it === note ? attachInk(note, st) : it)) }]);
  if (ch) c.changed(ch);
}
