/** Eraser gesture: whole items (stroke mode) or only the parts under it (precise mode). */
import { newId } from '../model/types';
import { liveStyle, toLocal, type Ctx, type Gesture } from './ctx';
import { unionBox, type Box } from './geometry';
import { SpatialGrid } from './grid';
import { itemBox, itemHit } from './items';
import { prepareLive, type Scene } from './scene';
import { eraseStroke } from './split';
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

/** Which items an eraser with these settings may touch. Images never; precise: pen/highlighter strokes only. */
export function erasable(it: Item, precise: boolean, highlighterOnly: boolean): boolean {
  if (highlighterOnly) return it.type === 'stroke' && it.tool === 'highlighter';
  if (precise) return it.type === 'stroke';
  return it.type !== 'image';
}

/** Grid of the erasable items of a page. */
export function eraserGrid(items: readonly Item[], precise: boolean, highlighterOnly: boolean): SpatialGrid {
  const g = new SpatialGrid();
  for (const it of items) if (erasable(it, precise, highlighterOnly)) g.insert(it.id, itemBox(it));
  return g;
}

export function startEraser(c: Ctx, pi: number, sx: number, sy: number): Gesture {
  const { s } = c;
  const { px, precise, highlighterOnly } = c.pen().eraser;
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const before = page.items.slice();
  const byId = new Map(before.map((it) => [it.id, it]));
  const grid = eraserGrid(before, precise, highlighterOnly);
  const hidden = new Set<string>();
  const dirty: Box[] = [];
  let changed = false;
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
      if (!precise) { hidden.add(id); grid.remove(id); hits.push(itemBox(it)); continue; }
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
      const ch = precise ? c.history.commitItems(page.id, before, page.items) : c.history.erase(page.id, hidden);
      if (ch) c.changed(ch, false);
      const all = unionBox(dirty);
      if (all) c.renderRegion(pi, all);
    },
  };
}

