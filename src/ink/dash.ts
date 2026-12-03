/**
 * Dashed and dotted ball-pen strokes. Each segment of the pen path model (see pen.ts) is stroked
 * on its own with the dash phase set to the path length before it, so the pattern runs on across
 * segments the same way live, committed, thumbnails and PDF. Pure maths except the draw helpers.
 */
import type { LineDash, Stroke } from '../model/types';
import { inkColor } from './paper';
import { drawDot, drawTail, pathSegment, setInkStyle } from './pen';

/** Dash array in page units for a line of width `w` (round caps add w to each dash). */
export function dashArray(dash: LineDash, w: number): number[] {
  return dash === 'dotted' ? [0.001, Math.max(1, 2.2 * w)] : [Math.max(1.5, 2.6 * w), Math.max(2, 3 * w)];
}

const mid = (p: number[], k: number, o: number) => (p[k * 3 + o] + p[k * 3 + 3 + o]) / 2;

/** Length of segment k of the pen path (k = 0: p0 -> m0; k >= 1: quad m(k-1) ~ p_k ~ m_k). */
export function segmentLength(p: number[], k: number): number {
  if (k === 0) return Math.hypot(mid(p, 0, 0) - p[0], mid(p, 0, 1) - p[1]);
  const ax = mid(p, k - 1, 0), ay = mid(p, k - 1, 1), cx = p[k * 3], cy = p[k * 3 + 1], bx = mid(p, k, 0), by = mid(p, k, 1);
  let len = 0, px = ax, py = ay;
  for (let i = 1; i <= 6; i++) {
    const t = i / 6, u = 1 - t;
    const x = u * u * ax + 2 * u * t * cx + t * t * bx, y = u * u * ay + 2 * u * t * cy + t * t * by;
    len += Math.hypot(x - px, y - py);
    px = x; py = y;
  }
  return len;
}

/** Phase at the start of each segment 0..n-2 and of the tail (index n-1). */
export function dashOffsets(p: number[]): number[] {
  const n = p.length / 3;
  const out: number[] = [];
  let acc = 0;
  for (let k = 0; k < n - 1; k++) { out.push(acc); acc += segmentLength(p, k); }
  if (n > 0) out.push(acc);
  return out;
}

export function setDash(ctx: CanvasRenderingContext2D, dash: LineDash, w: number, offset: number): void {
  ctx.setLineDash(dashArray(dash, w));
  ctx.lineDashOffset = offset;
}

/** Committed dashed / dotted stroke: constant width `size`, one stroke() per segment with its phase. */
export function drawDashed(ctx: CanvasRenderingContext2D, s: Stroke, dark: boolean): void {
  const p = s.pts, n = p.length / 3;
  ctx.save();
  setInkStyle(ctx, inkColor(s.color, dark));
  if (n === 1) { drawDot(ctx, p[0], p[1], s.size); ctx.restore(); return; }
  const off = dashOffsets(p);
  ctx.lineWidth = s.size;
  for (let k = 0; k < n - 1; k++) {
    setDash(ctx, s.dash!, s.size, off[k]);
    ctx.beginPath();
    pathSegment(ctx, p, k);
    ctx.stroke();
  }
  setDash(ctx, s.dash!, s.size, off[n - 1]);
  drawTail(ctx, p, s.size, []);
  ctx.restore();
}
