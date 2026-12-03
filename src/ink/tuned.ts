/**
 * Widths of strokes drawn with non-default pen settings (pressure sensitivity, tip sharpness) and
 * of pencil strokes. Strokes without those fields never come here: their widths are computed by
 * the original code in pen.ts / live.ts, unchanged.
 */
import type { Stroke } from './types';
import {
  mapPressure, pencilLevel, pencilStyle, pencilWidth, SMOOTH, speedFactor, styleWidth, taperAt, taperEndAt,
} from './width';

export const isTuned = (s: Stroke) => s.tool === 'pencil' || s.pressure !== undefined || s.taper !== undefined;

/** Pressure after the sensitivity setting. */
export const strokePressure = (s: Stroke, p: number) => (s.pressure === undefined ? p : mapPressure(p, s.pressure));

/** Effective tip sharpness (0 = no taper). */
export function strokeTaper(s: Stroke): number {
  if (s.tool !== 'pen' || s.style === 'ball') return 0;
  return s.taper ?? (s.style === 'brush' ? 0.5 : 0);
}

/** Smoothed width of sample `index` (same role as width.ts `sampleWidth`). */
export function tunedWidth(s: Stroke, prev: number | undefined, pressure: number, gap: number, index: number): number {
  const pr = strokePressure(s, pressure);
  let t: number;
  if (s.tool === 'pencil') t = pencilWidth(pencilStyle(s.style), s.size, pr);
  else if (s.style === 'ball') t = styleWidth('ball', s.size, pr);
  else if (s.style === 'brush') t = styleWidth('brush', s.size, pr, speedFactor(gap)) * taperAt(index, strokeTaper(s));
  else { const tp = strokeTaper(s); t = styleWidth('fountain', s.size, pr) * (tp > 0 ? taperAt(index, tp) : 1); }
  return prev === undefined ? t : prev + (t - prev) * SMOOTH;
}

export function tunedWidths(s: Stroke): number[] {
  const p = s.pts, out: number[] = [];
  let w: number | undefined;
  for (let i = 2, k = 0; i < p.length; i += 3, k++) {
    const gap = k === 0 ? 0 : Math.hypot(p[i - 2] - p[i - 5], p[i - 1] - p[i - 4]);
    w = tunedWidth(s, w, p[i], gap, k);
    out.push(w);
  }
  const tp = strokeTaper(s);
  if (tp > 0) taperEndAt(out, tp);
  return out;
}

/** Smoothed pressure for the pencil darkness (so the grain level does not flicker). */
export const nextLevelPressure = (prev: number | undefined, p: number) => (prev === undefined ? p : prev + (p - prev) * SMOOTH);

/** Grain level per sample of a pencil stroke. */
export function pencilLevels(s: Stroke): number[] {
  const out: number[] = [], st = pencilStyle(s.style);
  let lp: number | undefined;
  for (let i = 2; i < s.pts.length; i += 3) { lp = nextLevelPressure(lp, strokePressure(s, s.pts[i])); out.push(pencilLevel(st, lp)); }
  return out;
}
