import { PAGE_GAP } from './types';

/** Page rectangle in world units. */
export interface PageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Stacking direction: 'v' pages top to bottom (centred on x = 0), 'h' left to right (centred on y = 0). */
export type Dir = 'v' | 'h';

export interface Layout {
  rects: PageRect[];
  /** Bounds of everything in the world (pages + add-page strip when shown). */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  /** The add-page strip after the last page (below it, or to its right). */
  strip: PageRect;
  /** False: no strip (whiteboard). */
  hasStrip: boolean;
  dir: Dir;
}

export const STRIP_H = 44;

export function computeLayout(sizes: { w: number; h: number }[], dir: Dir = 'v', withStrip = true): Layout {
  const rects: PageRect[] = [];
  let at = 0;
  let cross = 0;
  for (const s of sizes) {
    if (dir === 'v') { rects.push({ x: -s.w / 2, y: at, w: s.w, h: s.h }); at += s.h + PAGE_GAP; cross = Math.max(cross, s.w); }
    else { rects.push({ x: at, y: -s.h / 2, w: s.w, h: s.h }); at += s.w + PAGE_GAP; cross = Math.max(cross, s.h); }
  }
  const last = rects[rects.length - 1];
  const extra = withStrip ? STRIP_H : -PAGE_GAP;
  if (dir === 'v') {
    const sw = last ? last.w : 595;
    return { rects, dir, hasStrip: withStrip, strip: { x: -sw / 2, y: at, w: sw, h: STRIP_H }, bounds: { x0: -cross / 2, y0: 0, x1: cross / 2, y1: at + extra } };
  }
  const sh = last ? last.h : 842;
  return { rects, dir, hasStrip: withStrip, strip: { x: at, y: -sh / 2, w: STRIP_H, h: sh }, bounds: { x0: 0, y0: -cross / 2, x1: at + extra, y1: cross / 2 } };
}

/** Index of the page containing world point (wx, wy), or -1 (gap / outside). */
export function pageAt(l: Layout, wx: number, wy: number): number {
  const v = l.dir !== 'h';
  for (let i = 0; i < l.rects.length; i++) {
    const r = l.rects[i];
    if (v ? wy < r.y : wx < r.x) return -1; // rects are sorted along the stacking direction
    if (wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h) return i;
  }
  return -1;
}

export const worldToPage = (r: PageRect, wx: number, wy: number): [number, number] => [wx - r.x, wy - r.y];
export const pageToWorld = (r: PageRect, px: number, py: number): [number, number] => [px + r.x, py + r.y];

export interface Rect { x0: number; y0: number; x1: number; y1: number }

/** Page with the largest visible area inside the world-space viewport rect (else the nearest one). */
export function mostVisible(l: Layout, v: Rect): number {
  let best = 0;
  let bestArea = 0;
  let nearest = 0;
  let nearestDist = Infinity;
  const h = l.dir === 'h';
  const c = h ? (v.x0 + v.x1) / 2 : (v.y0 + v.y1) / 2;
  for (let i = 0; i < l.rects.length; i++) {
    const r = l.rects[i];
    const w = Math.min(v.x1, r.x + r.w) - Math.max(v.x0, r.x);
    const ht = Math.min(v.y1, r.y + r.h) - Math.max(v.y0, r.y);
    const area = w > 0 && ht > 0 ? w * ht : 0;
    if (area > bestArea) { bestArea = area; best = i; }
    const a0 = h ? r.x : r.y, a1 = h ? r.x + r.w : r.y + r.h;
    const d = Math.max(0, a0 - c, c - a1);
    if (d < nearestDist) { nearestDist = d; nearest = i; }
  }
  return bestArea > 0 ? best : nearest;
}

/** Indices of pages overlapping the world rect. */
export function visiblePages(l: Layout, v: Rect): number[] {
  const out: number[] = [];
  const h = l.dir === 'h';
  for (let i = 0; i < l.rects.length; i++) {
    const r = l.rects[i];
    if (h ? r.x > v.x1 : r.y > v.y1) break;
    if (r.y + r.h >= v.y0 && r.x <= v.x1 && r.x + r.w >= v.x0 && r.y <= v.y1) out.push(i);
  }
  return out;
}
