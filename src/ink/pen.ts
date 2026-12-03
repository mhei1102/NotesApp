import type { Box } from './geometry';
import { inkColor } from './paper';
import { drawDashed } from './dash';
import { drawPencil } from './pencil';
import { isTuned, tunedWidths } from './tuned';
import type { Stroke } from './types';
import { sampleWidth, SMOOTH, styleWidth, taperEnd, type PenStyle } from './width';

/* Path model for n samples p0..p(n-1), with midpoints m_i = (p_i + p_i+1) / 2:
 *   segment 0      : line p0 -> m0                (width w0)
 *   segment k>=1   : quad m(k-1) ~ctrl p_k~ m_k    (width w_k)
 *   tail           : line m(n-2) -> p(n-1)        (width w(n-1))
 * Segments 0..n-2 are final once sample n-1 exists; only the tail changes. */

export const HIGHLIGHT_ALPHA = 0.35;
/** Highlighter opacity of a stroke (missing = the original 35%). */
export const strokeAlpha = (s: Stroke) => s.alpha ?? HIGHLIGHT_ALPHA;

/** Fountain (default) pen target width. */
export function targetWidth(size: number, pressure: number): number {
  return styleWidth('fountain', size, pressure);
}

/** Low-pass the width so pressure noise does not make the line wobble. */
export function nextWidth(prev: number | undefined, size: number, pressure: number): number {
  const t = targetWidth(size, pressure);
  return prev === undefined ? t : prev + (t - prev) * SMOOTH;
}

/** Smoothed width per sample; the live stroke computes the same numbers incrementally. */
export function strokeWidths(s: Stroke): number[] {
  const out: number[] = [];
  const p = s.pts;
  if (s.tool === 'highlighter') { for (let i = 2; i < p.length; i += 3) out.push(s.size); return out; }
  if (isTuned(s)) return tunedWidths(s); // pencil, or non-default pen settings
  let w: number | undefined;
  if (!s.style || s.style === 'fountain') {
    for (let i = 2; i < p.length; i += 3) { w = nextWidth(w, s.size, p[i]); out.push(w); }
    return out;
  }
  for (let i = 2, k = 0; i < p.length; i += 3, k++) {
    const gap = k === 0 ? 0 : Math.hypot(p[i - 2] - p[i - 5], p[i - 1] - p[i - 4]);
    w = sampleWidth(s.style as PenStyle, s.size, w, p[i], gap, k);
    out.push(w);
  }
  if (s.style === 'brush') taperEnd(out);
  return out;
}

/** Quantise widths so runs of nearly equal segments can share one stroke() call. */
export function quantWidth(w: number, size: number): number {
  const q = size * 0.02;
  return Math.max(q, Math.round(w / q) * q);
}

export function pathSegment(ctx: CanvasRenderingContext2D, p: number[], k: number): void {
  const i = k * 3;
  if (k === 0) {
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo((p[0] + p[3]) / 2, (p[1] + p[4]) / 2);
  } else {
    ctx.moveTo((p[i - 3] + p[i]) / 2, (p[i - 2] + p[i + 1]) / 2);
    ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 3]) / 2, (p[i + 1] + p[i + 4]) / 2);
  }
}

export function segmentBox(p: number[], k: number, w: number): Box {
  const from = Math.max(0, k - 1) * 3;
  const to = (k + 1) * 3;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = from; i <= to; i += 3) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  const h = w / 2 + 1;
  return { x0: x0 - h, y0: y0 - h, x1: x1 + h, y1: y1 + h };
}

export function setInkStyle(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.beginPath();
  ctx.arc(x, y, w / 2, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw segments [from, to) grouping consecutive equal (quantised) widths. */
export function drawSegments(
  ctx: CanvasRenderingContext2D, p: number[], widths: number[], size: number, from: number, to: number,
): void {
  let k = from;
  while (k < to) {
    const w = quantWidth(widths[k], size);
    ctx.beginPath();
    while (k < to && quantWidth(widths[k], size) === w) pathSegment(ctx, p, k++);
    ctx.lineWidth = w;
    ctx.stroke();
  }
}

/** Draw a polyline tail starting at the last midpoint (or p0) through the last sample and extra points. */
export function drawTail(
  ctx: CanvasRenderingContext2D, p: number[], w: number, extra: number[],
): Box | null {
  const n = p.length / 3;
  if (n < 2 && extra.length === 0) return null;
  const sx = n < 2 ? p[0] : (p[p.length - 6] + p[p.length - 3]) / 2;
  const sy = n < 2 ? p[1] : (p[p.length - 5] + p[p.length - 2]) / 2;
  const xs = [sx, p[p.length - 3]];
  const ys = [sy, p[p.length - 2]];
  for (let i = 0; i + 1 < extra.length; i += 2) { xs.push(extra[i]); ys.push(extra[i + 1]); }
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < xs.length; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.lineWidth = w;
  ctx.stroke();
  const h = w / 2 + 1;
  return {
    x0: Math.min(...xs) - h, y0: Math.min(...ys) - h,
    x1: Math.max(...xs) + h, y1: Math.max(...ys) + h,
  };
}

/**
 * Draw a committed stroke onto the base canvas. Pen uses the same segments as the live path.
 * `dark`: page has dark paper (black ink shown light, highlighter screens instead of multiplies).
 */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, dark = false): void {
  const p = s.pts;
  const n = p.length / 3;
  if (n === 0) return;
  if (s.tool === 'pencil') { drawPencil(ctx, s, dark); return; }
  if (s.dash) { drawDashed(ctx, s, dark); return; }
  ctx.save();
  setInkStyle(ctx, inkColor(s.color, dark));
  if (s.tool === 'highlighter') {
    ctx.globalAlpha = strokeAlpha(s);
    ctx.globalCompositeOperation = dark ? 'screen' : 'multiply';
    if (n === 1) {
      drawDot(ctx, p[0], p[1], s.size);
    } else {
      // One path so self-overlaps are not darkened by the alpha.
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo((p[0] + p[3]) / 2, (p[1] + p[4]) / 2);
      for (let k = 1; k < n - 1; k++) {
        const i = k * 3;
        ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 3]) / 2, (p[i + 1] + p[i + 4]) / 2);
      }
      ctx.lineTo(p[p.length - 3], p[p.length - 2]);
      ctx.lineWidth = s.size;
      ctx.stroke();
    }
  } else {
    const widths = strokeWidths(s);
    if (n === 1) {
      drawDot(ctx, p[0], p[1], quantWidth(widths[0], s.size));
    } else {
      drawSegments(ctx, p, widths, s.size, 0, n - 1);
      drawTail(ctx, p, quantWidth(widths[n - 1], s.size), []);
    }
  }
  ctx.restore();
}
