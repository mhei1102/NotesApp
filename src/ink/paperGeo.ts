/** Shared building blocks for paper template geometry (pure, page-local units). */

export interface PaperGeometry {
  /** Thin lines, flat [x0, y0, x1, y1, ...]. */
  lines: number[];
  /** Slightly stronger separator lines (frames, margins, marks), same layout. */
  accents: number[];
  /** Dot centres, flat [x, y, ...]. */
  dots: number[];
}

export const RULE_GAP = 28;
export const RULE_TOP = RULE_GAP * 3;
/** 5 mm in points. */
export const GRID_PITCH = (5 / 25.4) * 72;
export const CORNELL_CUE = 150;
export const CORNELL_SUMMARY = 110;
export const CORNELL_HEADER = 56;

/**
 * Spacing factor for a page: A4/Letter (and anything with a short side of 500–760 pt) = 1, so
 * existing pages keep their lines exactly; A5 is tighter, A3 and tablet pages wider (pages are shown
 * fitted to the screen width, so the number of lines across stays similar).
 */
export function paperScale(w: number, h: number): number {
  const s = Math.min(w, h);
  if (s < 500) return 0.75;
  if (s < 760) return 1;
  return Math.round((s / 595) * 8) / 8;
}

export const empty = (): PaperGeometry => ({ lines: [], accents: [], dots: [] });

export function ruled(out: number[], x0: number, x1: number, from: number, to: number, gap: number): void {
  for (let y = from; y < to; y += gap) out.push(x0, y, x1, y);
}

export function rect(out: number[], x0: number, y0: number, x1: number, y1: number): void {
  out.push(x0, y0, x1, y0, x1, y0, x1, y1, x1, y1, x0, y1, x0, y1, x0, y0);
}

/** Leftover space split evenly so a grid sits centred on the page. */
export const gridStart = (len: number, pitch: number) => (len % pitch) / 2 || pitch;

/** Small "Q" (ring + tail) as line segments, top-left at (x, y), size s. */
export function markQ(out: number[], x: number, y: number, s: number): void {
  const r = s / 2, cx = x + r, cy = y + r, n = 12;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    out.push(cx + r * Math.cos(a0), cy + r * Math.sin(a0), cx + r * Math.cos(a1), cy + r * Math.sin(a1));
  }
  out.push(cx + r * 0.35, cy + r * 0.35, cx + r * 1.15, cy + r * 1.15);
}

/** Small "A" as line segments, top-left at (x, y), size s. */
export function markA(out: number[], x: number, y: number, s: number): void {
  const mx = x + s / 2;
  out.push(x, y + s, mx, y, mx, y, x + s, y + s, x + s * 0.25, y + s * 0.62, x + s * 0.75, y + s * 0.62);
}
