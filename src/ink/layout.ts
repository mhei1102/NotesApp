import { PAGE_GAP } from './types';

/** Page rectangle in world units. World x = 0 is the stack's centre line; y grows downward. */
export interface PageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  rects: PageRect[];
  /** Bounds of everything in the world (pages + add-page strip). */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  /** The add-page strip under the last page. */
  strip: PageRect;
}

export const STRIP_H = 44;

export function computeLayout(sizes: { w: number; h: number }[]): Layout {
  const rects: PageRect[] = [];
  let y = 0;
  let maxW = 0;
  for (const s of sizes) {
    rects.push({ x: -s.w / 2, y, w: s.w, h: s.h });
    y += s.h + PAGE_GAP;
    maxW = Math.max(maxW, s.w);
  }
  const last = rects[rects.length - 1];
  const sw = last ? last.w : 595;
  const strip = { x: -sw / 2, y, w: sw, h: STRIP_H };
  return { rects, strip, bounds: { x0: -maxW / 2, y0: 0, x1: maxW / 2, y1: y + STRIP_H } };
}

/** Index of the page containing world point (wx, wy), or -1 (gap / outside). */
export function pageAt(l: Layout, wx: number, wy: number): number {
  for (let i = 0; i < l.rects.length; i++) {
    const r = l.rects[i];
    if (wy < r.y) return -1; // rects are sorted top to bottom
    if (wx >= r.x && wx <= r.x + r.w && wy <= r.y + r.h) return i;
  }
  return -1;
}

export const worldToPage = (r: PageRect, wx: number, wy: number): [number, number] => [wx - r.x, wy - r.y];
export const pageToWorld = (r: PageRect, px: number, py: number): [number, number] => [px + r.x, py + r.y];

export interface Rect { x0: number; y0: number; x1: number; y1: number }

/** Page with the largest visible area inside the world-space viewport rect (0 if none visible). */
export function mostVisible(l: Layout, v: Rect): number {
  let best = 0;
  let bestArea = 0;
  let nearest = 0;
  let nearestDist = Infinity;
  const cy = (v.y0 + v.y1) / 2;
  for (let i = 0; i < l.rects.length; i++) {
    const r = l.rects[i];
    const w = Math.min(v.x1, r.x + r.w) - Math.max(v.x0, r.x);
    const h = Math.min(v.y1, r.y + r.h) - Math.max(v.y0, r.y);
    const area = w > 0 && h > 0 ? w * h : 0;
    if (area > bestArea) { bestArea = area; best = i; }
    const d = Math.max(0, r.y - cy, cy - (r.y + r.h));
    if (d < nearestDist) { nearestDist = d; nearest = i; }
  }
  return bestArea > 0 ? best : nearest;
}

/** Indices of pages overlapping the world rect. */
export function visiblePages(l: Layout, v: Rect): number[] {
  const out: number[] = [];
  for (let i = 0; i < l.rects.length; i++) {
    const r = l.rects[i];
    if (r.y > v.y1) break;
    if (r.y + r.h >= v.y0 && r.x <= v.x1 && r.x + r.w >= v.x0) out.push(i);
  }
  return out;
}
