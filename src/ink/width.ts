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
