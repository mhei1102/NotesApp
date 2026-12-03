/** Pure maths for align, distribute and flip of a multi-selection (item bounds in page units). */
import { unionBox, type Box } from './geometry';
import { scaleAbout, type Mat } from './transform';

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type Axis = 'h' | 'v';

/** Offset of each box so it lines up with the selection bounds. */
export function alignMoves(boxes: Box[], mode: AlignMode): [number, number][] {
  const u = unionBox(boxes);
  if (!u) return [];
  return boxes.map((b) => {
    switch (mode) {
      case 'left': return [u.x0 - b.x0, 0];
      case 'right': return [u.x1 - b.x1, 0];
      case 'center': return [(u.x0 + u.x1) / 2 - (b.x0 + b.x1) / 2, 0];
      case 'top': return [0, u.y0 - b.y0];
      case 'bottom': return [0, u.y1 - b.y1];
      case 'middle': return [0, (u.y0 + u.y1) / 2 - (b.y0 + b.y1) / 2];
    }
  });
}

/**
 * Equal gaps between boxes along an axis; the first and last stay put (needs 3 or more). When the
 * boxes are wider than the span (gaps would be negative), their centres are spaced evenly instead.
 */
export function distributeMoves(boxes: Box[], axis: Axis): [number, number][] {
  const out: [number, number][] = boxes.map(() => [0, 0]);
  if (boxes.length < 3) return out;
  const lo = (b: Box) => (axis === 'h' ? b.x0 : b.y0), hi = (b: Box) => (axis === 'h' ? b.x1 : b.y1);
  const order = boxes.map((_, i) => i).sort((a, b) => (lo(boxes[a]) + hi(boxes[a])) - (lo(boxes[b]) + hi(boxes[b])));
  const first = boxes[order[0]], last = boxes[order[order.length - 1]];
  const sizes = order.reduce((s, i) => s + hi(boxes[i]) - lo(boxes[i]), 0);
  const gap = (hi(last) - lo(first) - sizes) / (order.length - 1);
  if (gap < 0) {
    const mid = (b: Box) => (lo(b) + hi(b)) / 2, c0 = mid(first), step = (mid(last) - c0) / (order.length - 1);
    for (let k = 1; k < order.length - 1; k++) {
      const d = c0 + step * k - mid(boxes[order[k]]);
      out[order[k]] = axis === 'h' ? [d, 0] : [0, d];
    }
    return out;
  }
  let at = hi(first) + gap;
  for (let k = 1; k < order.length - 1; k++) {
    const b = boxes[order[k]];
    const d = at - lo(b);
    out[order[k]] = axis === 'h' ? [d, 0] : [0, d];
    at += hi(b) - lo(b) + gap;
  }
  return out;
}

/** Mirror about the centre of `b`: 'h' flips left-right, 'v' top-bottom. */
export function flipMatrix(b: Box, axis: Axis): Mat {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return axis === 'h' ? scaleAbout(cx, cy, -1, 1) : scaleAbout(cx, cy, 1, -1);
}
