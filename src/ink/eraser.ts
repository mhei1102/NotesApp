/** Eraser gesture: whole items (stroke / object mode) or only the parts under it (precise mode). */
import { newId } from '../model/types';
import { liveStyle, toLocal, type Ctx, type EraserFilter, type EraserMode, type Gesture } from './ctx';
import { unionBox, type Box } from './geometry';
import { SpatialGrid } from './grid';
import { itemBox, itemHit } from './items';
import { prepareLive, type Scene } from './scene';
import { eraseStroke } from './split';
import { eraseNoteInk } from './notes';
import type { Item } from './types';

/** Eraser radii in screen px (constant on screen at any zoom). */
export const ERASER_SIZES = [6, 12, 24];

export function drawEraserCursor(s: Scene, pi: number, x: number, y: number, px: number): void {
  prepareLive(s, s.layout.rects[pi]);
  const ctx = s.live;
  ctx.beginPath();
  ctx.arc(x, y, px / s.view.scale, 0, Math.PI * 2);
  ctx.lineWidth = 1.25 / s.view.scale;
  ctx.strokeStyle = 'rgba(29, 29, 31, 0.55)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fill();
  ctx.stroke();
}

/** Highlighter ink, and text marks on PDF text (highlight / underline / strike), which erase like it. */
const isHighlighter = (it: Item) => (it.type === 'stroke' && it.tool === 'highlighter') || it.type === 'textmark';

/** Does the filter let the eraser touch this item? */
export function passesFilter(it: Item, filter: EraserFilter): boolean {
  if (filter === 'highlighter') return isHighlighter(it);
  if (filter === 'tape') return it.type === 'tape';
  if (filter === 'shapesHighlighter') return it.type === 'shape' || isHighlighter(it);
  return true;
}

/**
 * Which items an eraser with these settings may touch. Never locked items. precise: strokes (and whole text marks);
 * stroke: strokes, shapes, tapes, text marks; object: everything, images and text boxes too.
 */
export function erasable(it: Item, mode: EraserMode, filter: EraserFilter): boolean {
  if (it.locked || !passesFilter(it, filter)) return false;
  if (it.type === 'note' && mode !== 'object') return it.ink.length > 0; // erases the note's ink only
  if (mode === 'precise') return it.type === 'stroke' || it.type === 'textmark';
  if (mode === 'stroke') return it.type === 'stroke' || it.type === 'shape' || it.type === 'tape' || it.type === 'textmark';
  return true;
}

/** Grid of the erasable items of a page. */
export function eraserGrid(items: readonly Item[], mode: EraserMode, filter: EraserFilter): SpatialGrid {
  const g = new SpatialGrid();
  for (const it of items) if (erasable(it, mode, filter)) g.insert(it.id, itemBox(it));
  return g;
}

export function startEraser(c: Ctx, pi: number, sx: number, sy: number): Gesture {
  const { s } = c;
  const { px, mode, filter } = c.pen().eraser;
  const precise = mode === 'precise';
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const before = page.items.slice();
  const byId = new Map(before.map((it) => [it.id, it]));
  const grid = eraserGrid(before, mode, filter);
  const hidden = new Set<string>();
  const dirty: Box[] = [];
  let changed = false, notes = false;
  let [x, y] = toLocal(s, r, sx, sy);
  liveStyle(c.liveEl);
  if (!precise) { s.hidePage = pi; s.hideIds = hidden; }

  /** Erase along a→b; returns the region that needs repainting, or null. */
  function along(ax: number, ay: number, bx: number, by: number): Box | null {
    const rad = px / s.view.scale;
    const reach = { x0: Math.min(ax, bx) - rad, y0: Math.min(ay, by) - rad, x1: Math.max(ax, bx) + rad, y1: Math.max(ay, by) + rad };
    const hits: Box[] = [];
    for (const id of grid.query(reach)) {
      const it = byId.get(id)!;
      if (!itemHit(it, ax, ay, bx, by, rad)) continue;
      if (it.type === 'note' && mode !== 'object') {
        const n = eraseNoteInk(it, ax, ay, bx, by, rad, precise);
        const at = page.items.indexOf(it);
        if (!n || at < 0) continue;
        page.items[at] = n; byId.set(id, n); notes = true; hits.push(itemBox(it));
        continue;
      }
      if (!precise || it.type === 'textmark') { hidden.add(id); grid.remove(id); hits.push(itemBox(it)); continue; }
      if (it.type !== 'stroke') continue;
      const pieces = eraseStroke(it, ax, ay, bx, by, rad, newId);
      if (!pieces) continue;
      const at = page.items.indexOf(it);
      if (at >= 0) page.items.splice(at, 1, ...pieces);
      grid.remove(id); byId.delete(id);
      for (const p of pieces) { byId.set(p.id, p); grid.insert(p.id, itemBox(p)); }
      hits.push(itemBox(it));
    }
    if (!hits.length) return null;
    changed = true;
    return unionBox(hits);
  }

  function step(nx: number, ny: number): void {
    const b = along(x, y, nx, ny);
    x = nx; y = ny;
    if (b) { dirty.push(b); c.renderRegion(pi, b); }
  }

  step(x, y);
  drawEraserCursor(s, pi, x, y, px);
  return {
    move(samples) {
      for (let i = 0; i + 2 < samples.length; i += 3) {
        const [nx, ny] = toLocal(s, r, samples[i], samples[i + 1]);
        step(nx, ny);
      }
      drawEraserCursor(s, pi, x, y, px);
    },
    end() {
      s.hideIds = null;
      s.hidePage = -1;
      prepareLive(s, null);
      if (!changed) return;
      if (notes) page.items.splice(0, page.items.length, ...page.items.filter((it) => !hidden.has(it.id)));
      const ch = precise || notes ? c.history.commitItems(page.id, before, page.items) : c.history.erase(page.id, hidden);
      if (ch) c.changed(ch, false);
      const all = unionBox(dirty);
      if (all) c.renderRegion(pi, all);
    },
  };
}

