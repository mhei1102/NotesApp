/** Pure selection rules: lasso loop and tap. */
import { boxesOverlap, pointInPolygon, unionBox, type Box } from './geometry';
import type { LassoKind } from './ctx';
import { itemBox, itemCentre, itemHit } from './items';
import type { Item } from './types';

/** Lasso filter group of an item. */
export function lassoKind(it: Item): LassoKind {
  switch (it.type) {
    case 'stroke': return it.tool === 'highlighter' ? 'highlighter' : 'ink';
    case 'shape': return 'shapes';
    case 'text': case 'note': case 'table': return 'text';
    case 'image': return 'images';
    case 'tape': return 'tape';
    case 'textmark': return 'highlighter';
  }
}

/** May a lasso pick this item? Never a locked one. */
export const selectable = (it: Item, kinds?: Record<LassoKind, boolean>) => !it.locked && it.type !== 'textmark' && (!kinds || kinds[lassoKind(it)]);

/** Rectangle (two opposite corners) as a lasso loop. */
export const rectLoop = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1];

/** Share of a stroke's points that must be inside the loop. */
export const LASSO_SHARE = 0.6;

function loopBox(loop: number[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < loop.length; i += 2) {
    x0 = Math.min(x0, loop[i]); x1 = Math.max(x1, loop[i]);
    y0 = Math.min(y0, loop[i + 1]); y1 = Math.max(y1, loop[i + 1]);
  }
  return { x0, y0, x1, y1 };
}

/** Is the item caught by lasso `loop` (flat [x, y, ...])? Strokes: ≥ 60% of points; others: centre. */
export function inLasso(it: Item, loop: number[]): boolean {
  if (it.type !== 'stroke') { const [cx, cy] = itemCentre(it); return pointInPolygon(loop, cx, cy); }
  const p = it.pts;
  const n = p.length / 3;
  if (n === 0) return false;
  let inside = 0;
  for (let i = 0; i < p.length; i += 3) if (pointInPolygon(loop, p[i], p[i + 1])) inside++;
  return inside >= n * LASSO_SHARE;
}

export function lassoSelect(items: readonly Item[], loop: number[], kinds?: Record<LassoKind, boolean>): string[] {
  if (loop.length < 6) return [];
  const lb = loopBox(loop);
  return items.filter((it) => selectable(it, kinds) && boxesOverlap(itemBox(it), lb) && inLasso(it, loop)).map((it) => it.id);
}

/** Top-most item (last in z-order) within `tol` of (x, y), or null. */
export function topHit(items: readonly Item[], x: number, y: number, tol: number, kinds?: Record<LassoKind, boolean>): Item | null {
  // Tapes are drawn above everything, so they are hit first.
  const order = items.some((it) => it.type === 'tape') ? [...items.filter((it) => it.type !== 'tape'), ...items.filter((it) => it.type === 'tape')] : items;
  for (let i = order.length - 1; i >= 0; i--) {
    const it = order[i];
    if (kinds && !kinds[lassoKind(it)]) continue;
    const b = itemBox(it);
    if (x < b.x0 - tol || x > b.x1 + tol || y < b.y0 - tol || y > b.y1 + tol) continue;
    if (itemHit(it, x, y, x, y, tol)) return it;
  }
  return null;
}

export function selectionBox(items: readonly Item[]): Box | null {
  return unionBox(items.map(itemBox));
}
