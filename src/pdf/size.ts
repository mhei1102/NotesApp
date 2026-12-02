/** Pure page-size and canvas-limit maths for PDF pages. No DOM, no PDF libraries. */

/** Normalise a /Rotate value to 0, 90, 180 or 270. */
export function normRotation(deg: number): 0 | 90 | 180 | 270 {
  const r = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  return r as 0 | 90 | 180 | 270;
}

/**
 * Displayed page size in points: the (crop) box `[x0, y0, x1, y1]` with /Rotate applied.
 * 90 and 270 swap width and height.
 */
export function pdfPageSize(box: number[], rotate: number): { w: number; h: number } {
  const bw = Math.abs(box[2] - box[0]);
  const bh = Math.abs(box[3] - box[1]);
  const r = normRotation(rotate);
  return r === 90 || r === 270 ? { w: bh, h: bw } : { w: bw, h: bh };
}

/** iPad Safari canvas limits. */
export const MAX_CANVAS_SIDE = 4096;
export const MAX_CANVAS_AREA = 16_000_000;

/** Largest integer canvas size ≤ the wanted one that respects both limits, keeping the aspect ratio. */
export function fitCanvas(w: number, h: number, maxSide = MAX_CANVAS_SIDE, maxArea = MAX_CANVAS_AREA): { w: number; h: number } {
  let k = 1;
  if (w > maxSide || h > maxSide) k = Math.min(maxSide / w, maxSide / h);
  if (w * h * k * k > maxArea) k = Math.min(k, Math.sqrt(maxArea / (w * h)));
  return { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)) };
}
