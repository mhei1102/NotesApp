/** Selection actions added in batch 10a: lock, align, distribute, flip, select all, screenshot. */
import { alignMoves, distributeMoves, flipMatrix, type AlignMode, type Axis } from './arrange';
import type { Ctx } from './ctx';
import { drawItem, itemBox } from './items';
import { isDark } from './render';
import { selectable } from './select';
import { selectionBox } from './select';
import type { Selection } from './selection';
import { apply, transformItem, translate } from './transform';
import type { Item } from './types';

/** Lock or unlock the selected items (one undo step). Locked items keep their selection for "unlock". */
export function setLocked(sel: Selection, locked: boolean): void {
  if (!sel.active) return;
  sel.edit(sel.pageItems().map((it) => {
    if (!sel.ids.has(it.id)) return it;
    if (locked) return { ...it, locked: true };
    const { locked: _drop, ...rest } = it;
    void _drop;
    return rest as Item;
  }), locked ? null : [...sel.ids]);
}

function moveEach(sel: Selection, moves: [number, number][]): void {
  const items = sel.items();
  if (!moves.some(([dx, dy]) => dx || dy)) return;
  const byId = new Map(items.map((it, i) => [it.id, transformItem(it, translate(moves[i][0], moves[i][1]))]));
  sel.edit(sel.pageItems().map((it) => byId.get(it.id) ?? it), [...sel.ids]);
}

export function align(sel: Selection, mode: AlignMode): void {
  if (sel.ids.size > 1 && !sel.locked()) moveEach(sel, alignMoves(sel.items().map(itemBox), mode));
}

export function distribute(sel: Selection, axis: Axis): void {
  if (sel.ids.size > 2 && !sel.locked()) moveEach(sel, distributeMoves(sel.items().map(itemBox), axis));
}

/** Mirror items about the bounds of all of them. Images and text boxes keep their orientation (only their place mirrors). */
export function flipItems(items: Item[], axis: Axis): Item[] {
  const b = selectionBox(items);
  if (!b) return items;
  const m = flipMatrix(b, axis);
  return items.map((it) => {
    if (it.type !== 'image' && it.type !== 'text' && it.type !== 'note' && it.type !== 'table') return transformItem(it, m);
    const ib = itemBox(it), cx = (ib.x0 + ib.x1) / 2, cy = (ib.y0 + ib.y1) / 2;
    const [nx, ny] = apply(m, cx, cy);
    return transformItem(it, translate(nx - cx, ny - cy));
  });
}

export function flip(sel: Selection, axis: Axis): void {
  if (!sel.active || sel.locked()) return;
  const byId = new Map(flipItems(sel.items(), axis).map((it) => [it.id, it]));
  sel.edit(sel.pageItems().map((it) => byId.get(it.id) ?? it), [...sel.ids]);
}

/** Select every item the lasso may pick on page `pi`. */
export function selectAll(c: Ctx, pi: number): void {
  const page = c.s.pages[pi];
  if (!page) return;
  const kinds = c.pen().lasso.kinds;
  const ids = page.items.filter((it) => selectable(it, kinds)).map((it) => it.id);
  if (ids.length) c.sel.set(page.id, ids); else c.sel.clear();
}

/** Scale of the selection screenshot. */
export const SHOT_SCALE = 3;

/** The selected items on a transparent PNG at 3× (images only if already loaded). */
export function selectionPng(c: Ctx): Promise<Blob | null> {
  const sel = c.sel, items = sel.items(), b = selectionBox(items);
  const page = c.s.pages[sel.pageIndex()];
  if (!b || !page) return Promise.resolve(null);
  const w = Math.max(1, Math.ceil((b.x1 - b.x0) * SHOT_SCALE)), h = Math.max(1, Math.ceil((b.y1 - b.y0) * SHOT_SCALE));
  const cv = document.createElement('canvas');
  cv.width = Math.min(w, 8192); cv.height = Math.min(h, 8192);
  const k = Math.min(SHOT_SCALE, (8192 / Math.max(w, h)) * SHOT_SCALE);
  const ctx = cv.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.setTransform(k, 0, 0, k, -b.x0 * k, -b.y0 * k);
  const dark = isDark(page);
  // Tapes cover everything, as on the page.
  for (const it of [...items.filter((x) => x.type !== 'tape'), ...items.filter((x) => x.type === 'tape')]) drawItem(ctx, it, dark);
  return new Promise((res) => cv.toBlob((bl) => res(bl), 'image/png'));
}
