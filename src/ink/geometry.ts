import { isTuned, tunedWidths } from './tuned';
import type { Stroke } from './types';
import { maxWidth, type PenStyle } from './width';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function distSqPointSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len > 0 ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

export function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

export function distSqSegSeg(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): number {
  if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
  return Math.min(
    distSqPointSeg(ax, ay, cx, cy, dx, dy),
    distSqPointSeg(bx, by, cx, cy, dx, dy),
    distSqPointSeg(cx, cy, ax, ay, bx, by),
    distSqPointSeg(dx, dy, ax, ay, bx, by),
  );
}

/** Largest half-width the stroke can reach (matches pen width formula). */
export function strokeHalfWidth(s: Stroke): number {
  if (s.tool === 'highlighter') return s.size / 2;
  if (s.dash) return s.size / 2;
  if (isTuned(s)) return tunedWidths(s).reduce((m, w) => Math.max(m, w), 0) / 2;
  let maxP = 0;
  for (let i = 2; i < s.pts.length; i += 3) maxP = Math.max(maxP, s.pts[i]);
  return maxWidth(s.style as PenStyle | undefined, s.size, maxP) / 2;
}

export function strokeBox(s: Stroke): Box {
  const p = s.pts;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  const h = strokeHalfWidth(s);
  return { x0: x0 - h, y0: y0 - h, x1: x1 + h, y1: y1 + h };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
}

/** Does the eraser segment a→b with `radius` touch the stroke? */
export function strokeHit(s: Stroke, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  const reach = radius + strokeHalfWidth(s);
  const r2 = reach * reach;
  const p = s.pts;
  if (p.length < 6) return p.length >= 3 && distSqPointSeg(p[0], p[1], ax, ay, bx, by) <= r2;
  for (let i = 0; i + 5 < p.length; i += 3) {
    if (distSqSegSeg(ax, ay, bx, by, p[i], p[i + 1], p[i + 3], p[i + 4]) <= r2) return true;
  }
  return false;
}

/** Even-odd test of point (x, y) against polygon `poly` = flat [x, y, ...] (implicitly closed). */
export function pointInPolygon(poly: number[], x: number, y: number): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function unionBox(boxes: Iterable<Box>): Box | null {
  let b: Box | null = null;
  for (const x of boxes) {
    b = b ? { x0: Math.min(b.x0, x.x0), y0: Math.min(b.y0, x.y0), x1: Math.max(b.x1, x.x1), y1: Math.max(b.y1, x.y1) } : { ...x };
  }
  return b;
}
