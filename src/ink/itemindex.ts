/**
 * Spatial index of a page's items for drawing: only items whose cells touch the visible box are
 * tested. Used for crowded pages (whiteboards); small pages keep the plain loop. The index checks
 * itself against the item list on every query (a pointer comparison per item) and appends or
 * rebuilds as needed, so callers never invalidate it.
 */
import type { Box } from './geometry';
import { itemBox } from './items';
import type { Item, Page } from './types';

export const INDEX_MIN_ITEMS = 300;
const CELL = 512;
const OFF = 2048;
const key = (cx: number, cy: number) => (cx + OFF) * 8192 + (cy + OFF);

interface Index {
  list: Item[];
  cells: Map<number, number[]>;
  stamp: Int32Array;
  gen: number;
}

const cache = new WeakMap<Page, Index>();

function insert(idx: Index, it: Item, i: number): void {
  const b = itemBox(it);
  const cx0 = Math.floor(b.x0 / CELL), cx1 = Math.floor(b.x1 / CELL);
  const cy0 = Math.floor(b.y0 / CELL), cy1 = Math.floor(b.y1 / CELL);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cy = cy0; cy <= cy1; cy++) {
      const k = key(cx, cy);
      const cell = idx.cells.get(k);
      if (cell) cell.push(i); else idx.cells.set(k, [i]);
    }
  }
}

function build(items: Item[]): Index {
  const idx: Index = { list: items.slice(), cells: new Map(), stamp: new Int32Array(items.length + 64), gen: 0 };
  items.forEach((it, i) => insert(idx, it, i));
  return idx;
}

/** The index for the page's current items (appended to, or rebuilt when items changed). */
function indexOf(page: Page): Index {
  const items = page.items;
  let idx = cache.get(page);
  if (idx) {
    const n = idx.list.length;
    let same = n <= items.length;
    for (let i = 0; same && i < n; i++) same = idx.list[i] === items[i];
    if (!same) idx = undefined;
    else if (items.length > n) {
      for (let i = n; i < items.length; i++) { idx.list.push(items[i]); insert(idx, items[i], i); }
      if (idx.stamp.length < items.length) { const s = new Int32Array(items.length * 2); s.set(idx.stamp); idx.stamp = s; }
    }
  }
  if (!idx) { idx = build(items); cache.set(page, idx); }
  return idx;
}

/** Items whose cells overlap `b` (page-local), in z-order; a superset of the visible ones. */
export function itemsNear(page: Page, b: Box): Item[] {
  const idx = indexOf(page);
  const gen = ++idx.gen;
  const out: number[] = [];
  const cx0 = Math.floor(b.x0 / CELL), cx1 = Math.floor(b.x1 / CELL);
  const cy0 = Math.floor(b.y0 / CELL), cy1 = Math.floor(b.y1 / CELL);
  if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > idx.cells.size) {
    // Zoomed far out: walking the filled cells is cheaper than the empty grid.
    for (const [k, cell] of idx.cells) {
      const cx = Math.floor(k / 8192) - OFF, cy = (k % 8192) - OFF;
      if (cx < cx0 || cx > cx1 || cy < cy0 || cy > cy1) continue;
      for (const i of cell) if (idx.stamp[i] !== gen) { idx.stamp[i] = gen; out.push(i); }
    }
  } else {
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const cell = idx.cells.get(key(cx, cy));
        if (cell) for (const i of cell) if (idx.stamp[i] !== gen) { idx.stamp[i] = gen; out.push(i); }
      }
    }
  }
  out.sort((a, c) => a - c);
  return out.map((i) => idx.list[i]);
}

/** Items to consider for drawing box `visible` of `page`. */
export const drawList = (page: Page, visible: Box | null): Item[] =>
  visible && page.items.length >= INDEX_MIN_ITEMS ? itemsNear(page, visible) : page.items;

/** Union of the item boxes, or null for an empty page. */
export function contentBounds(items: readonly Item[]): Box | null {
  if (!items.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) {
    const b = itemBox(it);
    if (b.x0 < x0) x0 = b.x0;
    if (b.y0 < y0) y0 = b.y0;
    if (b.x1 > x1) x1 = b.x1;
    if (b.y1 > y1) y1 = b.y1;
  }
  return { x0, y0, x1, y1 };
}
