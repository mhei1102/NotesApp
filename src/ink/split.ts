/** Precise eraser: cut the samples under the eraser out of a stroke (pure, vector result). */
import { distSqPointSeg, distSqSegSeg, strokeHalfWidth } from './geometry';
import type { Stroke } from './types';

/** Pieces shorter than this many samples are dropped. */
export const MIN_PIECE = 2;

/**
 * Samples of `s` within reach of eraser segment a→b (radius `r`) are removed; the rest becomes
 * separate strokes (fresh ids, same tool/style/colour/size/alpha). Long segments under the
 * eraser are first resampled so a sparse stroke is still cut where the eraser crosses it.
 * Returns null when nothing is erased.
 */
export function eraseStroke(
  s: Stroke, ax: number, ay: number, bx: number, by: number, r: number, makeId: () => string,
): Stroke[] | null {
  const src = s.pts;
  const n = src.length / 3;
  if (n === 0) return null;
  const reach = r + strokeHalfWidth(s) * 0.5;
  const r2 = reach * reach;
  const step = Math.max(0.5, r * 0.5);
  const pts: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = k * 3;
    pts.push(src[i], src[i + 1], src[i + 2]);
    if (k === n - 1) break;
    const x0 = src[i], y0 = src[i + 1], x1 = src[i + 3], y1 = src[i + 4];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len <= step || distSqSegSeg(ax, ay, bx, by, x0, y0, x1, y1) > r2) continue;
    const m = Math.ceil(len / step);
    for (let j = 1; j < m; j++) {
      const t = j / m;
      pts.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, src[i + 2] + (src[i + 5] - src[i + 2]) * t);
    }
  }
  const out: Stroke[] = [];
  let run: number[] = [];
  let erased = false;
  const flush = () => {
    if (run.length / 3 >= MIN_PIECE) out.push({ ...s, id: makeId(), pts: run });
    run = [];
  };
  for (let i = 0; i < pts.length; i += 3) {
    if (distSqPointSeg(pts[i], pts[i + 1], ax, ay, bx, by) <= r2) { erased = true; flush(); continue; }
    run.push(pts[i], pts[i + 1], pts[i + 2]);
  }
  if (!erased) return null;
  flush();
  return out;
}
