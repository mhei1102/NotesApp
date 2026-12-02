/**
 * Page background frame: a PDF page, image or template is laid out in its own upright frame
 * (bw×bh) and turned clockwise by `paper.rotation` onto the w×h page. Pure.
 */
import type { Paper, Rotation } from '../model/types';

/** [a, b, c, d, e, f]: X = a·x + c·y + e, Y = b·x + d·y + f (y down on both sides). */
export type BgMatrix = [number, number, number, number, number, number];

export const rotationOf = (p: Paper): Rotation => p.rotation ?? 0;

/** Upright size of the background of a w×h page. */
export function bgSize(p: Paper, w: number, h: number): { bw: number; bh: number } {
  const r = rotationOf(p);
  return r === 90 || r === 270 ? { bw: h, bh: w } : { bw: w, bh: h };
}

/** Background frame -> page, for a page that is w×h after the turn. */
export function bgMatrix(r: Rotation, w: number, h: number): BgMatrix {
  switch (r) {
    case 90: return [0, 1, -1, 0, w, 0];
    case 180: return [-1, 0, 0, -1, w, h];
    case 270: return [0, -1, 1, 0, 0, h];
    default: return [1, 0, 0, 1, 0, 0];
  }
}

/** Axis-aligned rect of the background frame mapped onto the page. */
export function bgRectToPage(r: Rotation, w: number, h: number, b: { x: number; y: number; w: number; h: number }) {
  const m = bgMatrix(r, w, h);
  const xs: number[] = [], ys: number[] = [];
  for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y + b.h]]) {
    xs.push(m[0] * x + m[2] * y + m[4]);
    ys.push(m[1] * x + m[3] * y + m[5]);
  }
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.abs(xs[1] - xs[0]), h: Math.abs(ys[1] - ys[0]) };
}
