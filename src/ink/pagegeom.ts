/** Whole-page geometry edits: quarter turns and size changes (pure, exact for right angles). */
import type { Item, Page, Paper, Rotation } from '../model/types';

/** What a page-level geometry edit replaces (one undo step stores before + after). */
export interface PageState { w: number; h: number; paper: Paper; items: Item[] }

export type Turn = 'right' | 'left';

/**
 * Point map for turning a w×h page a quarter turn. Right (clockwise): (x, y) -> (h - y, x);
 * left: (x, y) -> (y, w - x). The turned page is h×w.
 */
export function turnPoint(dir: Turn, w: number, h: number, x: number, y: number): [number, number] {
  return dir === 'right' ? [h - y, x] : [y, w - x];
}

const QUARTER = Math.PI / 2;
/** Angle in (-π, π]. */
function wrap(a: number): number {
  let r = a;
  while (r > Math.PI) r -= 2 * Math.PI;
  while (r <= -Math.PI) r += 2 * Math.PI;
  return r;
}

export function turnItem(it: Item, dir: Turn, w: number, h: number): Item {
  const d = dir === 'right' ? QUARTER : -QUARTER;
  const tp = (x: number, y: number) => turnPoint(dir, w, h, x, y);
  switch (it.type) {
    case 'stroke': {
      const pts = it.pts.slice();
      for (let i = 0; i + 1 < pts.length; i += 3) [pts[i], pts[i + 1]] = tp(pts[i], pts[i + 1]);
      return { ...it, pts };
    }
    case 'tape': {
      const pts = it.pts.slice();
      for (let i = 0; i + 1 < pts.length; i += 2) [pts[i], pts[i + 1]] = tp(pts[i], pts[i + 1]);
      return { ...it, pts };
    }
    case 'shape': {
      if (it.shape === 'line' || it.shape === 'arrow') {
        const [x0, y0] = tp(it.x, it.y);
        const [x1, y1] = tp(it.x + it.w, it.y + it.h);
        return { ...it, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      // Boxes turn about their centre: the centre moves, the box keeps its size and gains a quarter turn.
      const [cx, cy] = tp(it.x + it.w / 2, it.y + it.h / 2);
      return { ...it, x: cx - it.w / 2, y: cy - it.h / 2, rotation: wrap(it.rotation + d) };
    }
    case 'text':
    case 'note':
    case 'table':
    case 'image': {
      // Frames turn about their top-left corner, so the corner moves and the angle grows; the crop is frame-relative.
      const [x, y] = tp(it.x, it.y);
      return { ...it, x, y, rotation: wrap(it.rotation + d) };
    }
    case 'textmark': {
      const rects = it.rects.map((r) => {
        const [ax, ay] = tp(r.x, r.y), [bx, by] = tp(r.x + r.w, r.y + r.h);
        return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
      });
      return { ...it, rects };
    }
  }
}

export const turnRotation = (r: Rotation | undefined, dir: Turn): Rotation =>
  ((((r ?? 0) + (dir === 'right' ? 90 : 270)) % 360) as Rotation);

/** The page turned a quarter: size swapped, every item and the background turned with it. */
export function turnedPage(p: PageState, dir: Turn): PageState {
  const rotation = turnRotation(p.paper.rotation, dir);
  const paper: Paper = { ...p.paper, rotation };
  if (rotation === 0) delete paper.rotation;
  return { w: p.h, h: p.w, paper, items: p.items.map((it) => turnItem(it, dir, p.w, p.h)) };
}

/** New page size; items keep their coordinates from the top-left, nothing is scaled. */
export const resizedPage = (p: PageState, w: number, h: number): PageState => ({ w, h, paper: { ...p.paper }, items: p.items.slice() });

export const stateOf = (p: Page): PageState => ({ w: p.w, h: p.h, paper: { ...p.paper }, items: p.items.slice() });
