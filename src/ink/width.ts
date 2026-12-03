/**
 * Pen styles: one pure width function shared by live drawing, base rendering, thumbnails, eraser
 * hit tests and PDF export. `fountain` (also a missing style) is the original pen, unchanged.
 */
export type PenStyle = 'fountain' | 'ball' | 'brush';
export const PEN_STYLES: PenStyle[] = ['fountain', 'ball', 'brush'];

/** Width low-pass so pressure noise does not make the line wobble. */
export const SMOOTH = 0.3;

/** Brush: samples over which the start and end taper in. */
export const TAPER_SAMPLES = 6;
/** Brush: sample spacing (page units) where thinning starts, and the spacing of full thinning. */
const SLOW_GAP = 1.5;
const FAST_GAP = 12;

/** Target width before smoothing. `speedFactor` (0.6..1) only affects the brush. */
export function styleWidth(style: PenStyle | undefined, size: number, pressure: number, speedFactor = 1): number {
  if (style === 'ball') return size * (0.9 + 0.2 * pressure);
  if (style === 'brush') return size * (0.2 + 1.9 * pressure) * speedFactor;
  return size * (0.35 + 0.9 * pressure);
}

/** Faster = thinner: spacing of consecutive samples (page units) -> factor clamped to 0.6..1. */
export function speedFactor(gap: number): number {
  const t = Math.min(1, Math.max(0, (gap - SLOW_GAP) / (FAST_GAP - SLOW_GAP)));
  return 1 - 0.4 * t;
}

/** Brush start taper for sample `index` (1 = none). */
export const startTaper = (index: number) => (index >= TAPER_SAMPLES ? 1 : 0.35 + (0.65 * index) / TAPER_SAMPLES);

/**
 * Smoothed width of sample `index` given the previous smoothed width, its pressure and the
 * distance to the previous sample. Fountain: exactly the original formula and smoothing.
 */
export function sampleWidth(
  style: PenStyle | undefined, size: number, prev: number | undefined, pressure: number, gap: number, index: number,
): number {
  let t: number;
  if (style === 'brush') t = styleWidth('brush', size, pressure, speedFactor(gap)) * startTaper(index);
  else t = styleWidth(style, size, pressure);
  return prev === undefined ? t : prev + (t - prev) * SMOOTH;
}

/** Brush end taper applied to finished widths (in place). */
export function taperEnd(widths: number[]): void {
  const n = widths.length;
  for (let k = 0; k < TAPER_SAMPLES && k < n; k++) widths[n - 1 - k] *= startTaper(k);
}

/** Upper bound of the width for a stroke whose highest pressure is `maxP`. */
export const maxWidth = (style: PenStyle | undefined, size: number, maxP: number) => styleWidth(style, size, maxP, 1);

/* ---- Batch 10a: pen settings and the pencil. Default settings never reach this code. ---- */

/** Pressure sensitivity: k = 1 is the default (identity), 0 = constant width (pressure 0.5), 2 = twice the effect. */
export function mapPressure(p: number, k: number): number {
  return Math.min(1, Math.max(0, 0.5 + (p - 0.5) * k));
}

/** Default tip sharpness per pen style (fountain: no taper; brush: the original 6-sample taper). */
export const DEFAULT_TAPER: Record<'fountain' | 'brush', number> = { fountain: 0, brush: 0.5 };

/** Taper factor of sample `index` (from either end) for sharpness `t` 0..1; t = 0.5 matches the brush taper. */
export function taperAt(index: number, t: number): number {
  const n = Math.round(12 * t);
  if (index >= n) return 1;
  const min = Math.max(0.08, 1 - 1.3 * t);
  return min + ((1 - min) * index) / n;
}

/** End taper with sharpness `t` (in place). */
export function taperEndAt(widths: number[], t: number): void {
  const n = widths.length;
  for (let k = 0; k < n; k++) { const f = taperAt(k, t); if (f === 1) break; widths[n - 1 - k] *= f; }
}

export type PencilStyle = 'hard' | 'standard' | 'soft';
export const PENCIL_STYLES: PencilStyle[] = ['hard', 'standard', 'soft'];
/** Number of darkness levels of the pencil grain (nested: a darker level covers every lighter one). */
export const PENCIL_LEVELS = 8;

const PENCIL: Record<PencilStyle, { w0: number; w1: number; d0: number; d1: number }> = {
  hard: { w0: 0.8, w1: 0.3, d0: 0.22, d1: 0.45 },
  standard: { w0: 0.85, w1: 0.4, d0: 0.32, d1: 0.5 },
  soft: { w0: 1.25, w1: 0.6, d0: 0.48, d1: 0.5 },
};
export const pencilStyle = (s: string | undefined): PencilStyle => (s === 'hard' || s === 'soft' ? s : 'standard');

/** Pencil width: pressure changes it only a little (darkness does the rest); soft is wider. */
export const pencilWidth = (style: PencilStyle, size: number, p: number) => size * (PENCIL[style].w0 + PENCIL[style].w1 * p);

/** Grain density 0..1 for a pressure: more pressure, darker; soft is darker. */
export const pencilDensity = (style: PencilStyle, p: number) => Math.min(0.97, PENCIL[style].d0 + PENCIL[style].d1 * p);

/** Darkness level 0..PENCIL_LEVELS-1 of a sample. */
export function pencilLevel(style: PencilStyle, p: number): number {
  return Math.min(PENCIL_LEVELS - 1, Math.max(0, Math.round(pencilDensity(style, p) * (PENCIL_LEVELS - 1))));
}
