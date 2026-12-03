/**
 * Pen gestures, decided once at stroke end (never per pointer event):
 * - scribble to erase: a fast, dense back-and-forth over existing items;
 * - circle to lasso: a closed loop (the hold itself is timed by the ink tool).
 * Points are page units; `scale` converts them to screen px so thresholds match what the hand does.
 */
import { itemBox, itemHit } from './items';
import type { LassoKind } from './ctx';
import { lassoSelect } from './select';
import type { Item } from './types';

export const SCRIBBLE = {
  minReversals: 5,
  /** Average speed in screen px per ms (handwriting is well below). */
  minSpeed: 0.45,
  maxMs: 2500,
  /** Bounding box diagonal in screen px. */
  minDiag: 18, maxDiag: 520,
  /** Path length / extent along the main axis (how often it goes back over itself). */
  minRetrace: 4,
  /** Mean cosine between consecutive legs: back-and-forth legs point nearly opposite ways. */
  maxLegCos: -0.75,
  /** Share of the path lying over the items it erases. */
  minOver: 0.55,
  /** Screen px a zigzag's legs need when they run across the scribble's long side. */
  minLeg: 36,
};

interface Axis { ux: number; uy: number; cx: number; cy: number }

/** Principal axis of the points (`segments`: of the segment vectors, i.e. the way the pen mostly moves). */
function mainAxis(xy: number[], segments = false): Axis {
  const n = xy.length / 2;
  let cx = 0, cy = 0;
  for (let i = 0; i < xy.length; i += 2) { cx += xy[i]; cy += xy[i + 1]; }
  cx /= n; cy /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = segments ? 2 : 0; i < xy.length; i += 2) {
    const dx = segments ? xy[i] - xy[i - 2] : xy[i] - cx, dy = segments ? xy[i + 1] - xy[i - 1] : xy[i + 1] - cy;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  const a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { ux: Math.cos(a), uy: Math.sin(a), cx, cy };
}

/** Indices (into the point list) of the turning points along the axis, with hysteresis `h`. */
function turns(proj: number[], h: number): number[] {
  const out: number[] = [];
  let dir = 0, ext = proj[0], extAt = 0;
  for (let i = 1; i < proj.length; i++) {
    const v = proj[i];
    if (dir >= 0 && v > ext) { ext = v; extAt = i; if (dir === 0 && v - proj[0] >= h) dir = 1; continue; }
    if (dir <= 0 && v < ext) { ext = v; extAt = i; if (dir === 0 && proj[0] - v >= h) dir = -1; continue; }
    if (dir === 0) { if (Math.abs(v - proj[0]) >= h) { dir = v > proj[0] ? 1 : -1; ext = v; extAt = i; } continue; }
    if (Math.abs(v - ext) >= h) { out.push(extAt); dir = -dir; ext = v; extAt = i; }
  }
  return out;
}

/** Screen-px copy of the x/y of flat [x, y, p, ...] points. */
function screenXY(pts: number[], scale: number): number[] {
  const out: number[] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) out.push(pts[i] * scale, pts[i + 1] * scale);
  return out;
}

/** Shape and timing test (no items involved). */
export function isScribble(pts: number[], ms: number, scale: number): boolean {
  const xy = screenXY(pts, scale);
  const n = xy.length / 2;
  if (n < 12 || ms <= 0 || ms > SCRIBBLE.maxMs) return false;
  let len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    if (i) len += Math.hypot(xy[i] - xy[i - 2], xy[i + 1] - xy[i - 1]);
    x0 = Math.min(x0, xy[i]); x1 = Math.max(x1, xy[i]); y0 = Math.min(y0, xy[i + 1]); y1 = Math.max(y1, xy[i + 1]);
  }
  const diag = Math.hypot(x1 - x0, y1 - y0);
  if (diag < SCRIBBLE.minDiag || diag > SCRIBBLE.maxDiag || len / ms < SCRIBBLE.minSpeed) return false;
  // Back and forth along the long side; or a tall zigzag drifting across a word (legs taller than
  // handwriting, so fast "mmm" written over ink is not taken for one).
  return backAndForth(xy, len, mainAxis(xy), 0) || backAndForth(xy, len, mainAxis(xy, true), SCRIBBLE.minLeg);
}

function backAndForth(xy: number[], len: number, ax: Axis, minExtent: number): boolean {
  const n = xy.length / 2;
  const proj: number[] = [];
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    const v = (xy[i] - ax.cx) * ax.ux + (xy[i + 1] - ax.cy) * ax.uy;
    proj.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  const extent = hi - lo;
  if (extent < Math.max(10, minExtent) || len / extent < SCRIBBLE.minRetrace) return false;
  const t = turns(proj, Math.max(4, extent * 0.3));
  if (t.length < SCRIBBLE.minReversals) return false;
  // Legs between turning points must point (nearly) opposite ways.
  const legs: [number, number][] = [];
  const at = [0, ...t, n - 1];
  for (let k = 1; k < at.length; k++) {
    const a = at[k - 1] * 2, b = at[k] * 2;
    const dx = xy[b] - xy[a], dy = xy[b + 1] - xy[a + 1], d = Math.hypot(dx, dy);
    if (d > 1e-6) legs.push([dx / d, dy / d]);
  }
  let cos = 0;
  for (let k = 1; k < legs.length; k++) cos += legs[k][0] * legs[k - 1][0] + legs[k][1] * legs[k - 1][1];
  return legs.length > 1 && cos / (legs.length - 1) <= SCRIBBLE.maxLegCos;
}

/**
 * Items a scribble erases: hit by its path, at least half of each item's box inside the scribble's
 * box, and most of the path lying over those items. Empty when the scribble covers nothing.
 */
export function scribbleTargets(items: readonly Item[], pts: number[], scale: number): string[] {
  if (pts.length < 6) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 2 < pts.length; i += 3) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  const pad = 4 / scale;
  const rad = 3 / scale;
  const hits: Item[] = [];
  for (const it of items) {
    if (it.locked || it.type === 'image' || it.type === 'text' || it.type === 'note' || it.type === 'table') continue;
    const b = itemBox(it);
    const ix = Math.max(0, Math.min(b.x1, x1 + pad) - Math.max(b.x0, x0 - pad));
    const iy = Math.max(0, Math.min(b.y1, y1 + pad) - Math.max(b.y0, y0 - pad));
    const area = Math.max(1e-6, (b.x1 - b.x0) * (b.y1 - b.y0));
    if ((ix * iy) / area < 0.5 && !(ix >= (b.x1 - b.x0) * 0.6 && iy >= (b.y1 - b.y0) * 0.6)) continue;
    let hit = false;
    for (let i = 3; i + 2 < pts.length && !hit; i += 3) hit = itemHit(it, pts[i - 3], pts[i - 2], pts[i], pts[i + 1], rad);
    if (hit) hits.push(it);
  }
  if (!hits.length) return [];
  // Most of the scribble must sweep over what it erases (not a word written next to some ink):
  // measured across its legs, so legs reaching above and below a word still count.
  const xy: number[] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) xy.push(pts[i], pts[i + 1]);
  const ax = mainAxis(xy, true);
  const wx = -ax.uy, wy = ax.ux;
  const m = 6 / scale;
  const spans = hits.map(itemBox).map((b) => {
    const c = [b.x0 * wx + b.y0 * wy, b.x1 * wx + b.y0 * wy, b.x0 * wx + b.y1 * wy, b.x1 * wx + b.y1 * wy];
    return [Math.min(...c) - m, Math.max(...c) + m];
  });
  let over = 0, total = 0;
  for (let i = 0; i < xy.length; i += 2) {
    total++;
    const v = xy[i] * wx + xy[i + 1] * wy;
    if (spans.some(([lo, hi]) => v >= lo && v <= hi)) over++;
  }
  return over / total >= SCRIBBLE.minOver ? hits.map((it) => it.id) : [];
}

/** A closed loop: long enough, ends near its start and encloses some area. Returns its x/y loop or null. */
export function closedLoop(pts: number[], scale: number): number[] | null {
  const n = pts.length / 3;
  if (n < 8) return null;
  let len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, area = 0;
  const loop: number[] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1];
    loop.push(x, y);
    if (i) { len += Math.hypot(x - pts[i - 3], y - pts[i - 2]); area += pts[i - 3] * y - x * pts[i - 2]; }
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const w = (x1 - x0) * scale, h = (y1 - y0) * scale;
  if (w < 24 || h < 24 || len * scale < 90) return null;
  const gap = Math.hypot(pts[0] - pts[pts.length - 3], pts[1] - pts[pts.length - 2]) * scale;
  if (gap > Math.max(24, 0.25 * Math.hypot(w, h))) return null;
  area += pts[pts.length - 3] * pts[1] - pts[0] * pts[pts.length - 2];
  return Math.abs(area / 2) * scale * scale >= 0.3 * w * h ? loop : null;
}

/** Circle to lasso: the items a held closed loop encloses (empty: not a lasso, shape recognition decides). */
export function loopLasso(items: readonly Item[], pts: number[], scale: number, kinds?: Record<LassoKind, boolean>): string[] {
  const loop = closedLoop(pts, scale);
  return loop ? lassoSelect(items, loop, kinds) : [];
}
