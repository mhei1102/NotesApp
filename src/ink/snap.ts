/**
 * Snapping to other shapes on the page: box edges and centres (with guide lines), and connector
 * endpoints to shape corners / edge midpoints. Pure maths except `drawGuides`. A connector only
 * remembers where it was dropped: it does not follow a shape that moves later.
 */
import type { Box } from './geometry';
import { isLinear, linearPoints, localToPage } from './shapegeo';
import type { Item, ShapeItem } from './types';

export interface Guide { x?: number; y?: number }
export interface SnapTargets { xs: number[]; ys: number[] }

/** Outline bounds of a shape (no line width). */
export function outlineBox(sh: ShapeItem): Box {
  const pts = anchorsOf(sh);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return { x0, y0, x1, y1 };
}

/** Edges and centres of the shapes not in `exclude`. */
export function shapeTargets(items: readonly Item[], exclude: ReadonlySet<string>): SnapTargets {
  const xs: number[] = [], ys: number[] = [];
  for (const it of items) {
    if (it.type !== 'shape' || exclude.has(it.id)) continue;
    const b = outlineBox(it);
    xs.push(b.x0, (b.x0 + b.x1) / 2, b.x1);
    ys.push(b.y0, (b.y0 + b.y1) / 2, b.y1);
  }
  return { xs, ys };
}

/** Offset that brings the closest of `vals` onto a target within `tol`, or null. */
function bestShift(vals: number[], targets: number[], tol: number): { d: number; at: number } | null {
  let best: { d: number; at: number } | null = null;
  for (const v of vals) for (const t of targets) {
    const d = t - v;
    if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: t };
  }
  return best;
}

/** Move box `b` so an edge or centre lines up with a target. */
export function snapMove(b: Box, t: SnapTargets, tol: number): { dx: number; dy: number; guides: Guide[] } {
  const sx = bestShift([b.x0, (b.x0 + b.x1) / 2, b.x1], t.xs, tol);
  const sy = bestShift([b.y0, (b.y0 + b.y1) / 2, b.y1], t.ys, tol);
  const guides: Guide[] = [];
  if (sx) guides.push({ x: sx.at });
  if (sy) guides.push({ y: sy.at });
  return { dx: sx?.d ?? 0, dy: sy?.d ?? 0, guides };
}

/** Snap a dragged point (shape corner, resize handle) on each axis. */
export function snapPoint(x: number, y: number, t: SnapTargets, tol: number): { x: number; y: number; guides: Guide[] } {
  const sx = bestShift([x], t.xs, tol), sy = bestShift([y], t.ys, tol);
  const guides: Guide[] = [];
  if (sx) guides.push({ x: sx.at });
  if (sy) guides.push({ y: sy.at });
  return { x: x + (sx?.d ?? 0), y: y + (sy?.d ?? 0), guides };
}

/** Corners and edge midpoints of a box shape (flat [x, y, ...]); a linear shape's endpoints. */
export function anchorsOf(sh: ShapeItem): number[] {
  if (isLinear(sh)) { const v = linearPoints(sh); return [v[0], v[1], v[v.length - 2], v[v.length - 1]]; }
  const hw = sh.w / 2, hh = sh.h / 2;
  const out: number[] = [];
  for (const [lx, ly] of [[-hw, -hh], [0, -hh], [hw, -hh], [hw, 0], [hw, hh], [0, hh], [-hw, hh], [-hw, 0]]) out.push(...localToPage(sh, lx, ly));
  return out;
}

/** Nearest anchor of another (box) shape within `tol` of (x, y), or null. */
export function snapAnchor(x: number, y: number, items: readonly Item[], exclude: ReadonlySet<string>, tol: number): [number, number] | null {
  let best: [number, number] | null = null, bd = tol;
  for (const it of items) {
    if (it.type !== 'shape' || exclude.has(it.id) || isLinear(it)) continue;
    const a = anchorsOf(it);
    for (let i = 0; i < a.length; i += 2) {
      const d = Math.hypot(a[i] - x, a[i + 1] - y);
      if (d <= bd) { bd = d; best = [a[i], a[i + 1]]; }
    }
  }
  return best;
}

/** Thin guide lines across the page (page-local units; ctx already in page space). */
export function drawGuides(ctx: CanvasRenderingContext2D, guides: Guide[], w: number, h: number, scale: number): void {
  if (!guides.length) return;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1 / scale;
  ctx.strokeStyle = '#e0457b';
  ctx.beginPath();
  for (const g of guides) {
    if (g.x !== undefined) { ctx.moveTo(g.x, 0); ctx.lineTo(g.x, h); }
    if (g.y !== undefined) { ctx.moveTo(0, g.y); ctx.lineTo(w, g.y); }
  }
  ctx.stroke();
  ctx.restore();
}
