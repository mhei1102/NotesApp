/**
 * Zoom window geometry, pure. The band is a rectangle of one page (page-local units) shown magnified
 * in a strip; at magnification 1 the page width fills the strip.
 */
import { paperGeometry } from './paper';
import type { Page } from './types';

export interface Band { pi: number; x: number; y: number; mag: number; margin: number }
export interface Size { w: number; h: number }

export const MIN_MAG = 2;
export const MAX_MAG = 5;
/** Lifting the pen in this share of the strip's width (right side, left when left-handed) advances. */
export const ZONE = 0.2;
/** Each advance moves the band by this share of its width. */
export const STEP = 0.7;

export const clampMag = (m: number) => Math.min(MAX_MAG, Math.max(MIN_MAG, m));

/** Strip px per page unit. */
export const bandScale = (stripW: number, pageW: number, mag: number) => (mag * stripW) / pageW;

/** Band size in page units for a strip of stripW × stripH px. */
export function bandSize(stripW: number, stripH: number, pageW: number, mag: number): Size {
  const k = bandScale(stripW, pageW, mag);
  return { w: stripW / k, h: stripH / k };
}

/** Strip px → page-local units. */
export function stripToPage(b: Band, k: number, sx: number, sy: number): [number, number] {
  return [b.x + sx / k, b.y + sy / k];
}

/** Page-local units → strip px. */
export function pageToStrip(b: Band, k: number, px: number, py: number): [number, number] {
  return [(px - b.x) * k, (py - b.y) * k];
}

/** Keep the band on its page. */
export function clampBand(b: Band, s: Size, page: Size): Band {
  const x = Math.min(Math.max(0, b.x), Math.max(0, page.w - s.w));
  const y = Math.min(Math.max(0, b.y), Math.max(0, page.h - s.h));
  return { ...b, x, y, margin: Math.min(Math.max(0, b.margin), Math.max(0, page.w - s.w)) };
}

/** Did the pen lift in the advance zone (strip px)? */
export const inZone = (sx: number, stripW: number, leftHanded = false) =>
  (leftHanded ? sx <= stripW * ZONE : sx >= stripW * (1 - ZONE));

/** Back to the left margin, one line lower. */
export function newLine(b: Band, s: Size, page: Size, gap: number): Band {
  return clampBand({ ...b, x: b.margin, y: b.y + (gap > 0 ? gap : s.h) }, s, page);
}

/** Move right by STEP of the band; at the page's right edge, return to the margin one line lower. */
export function advance(b: Band, s: Size, page: Size, gap: number): Band {
  const end = Math.max(0, page.w - s.w);
  if (b.x >= end - 0.5) return newLine(b, s, page, gap);
  return clampBand({ ...b, x: Math.min(end, b.x + s.w * STEP) }, s, page);
}

/** Move left by STEP of the band (not past the page's left edge). */
export function back(b: Band, s: Size, page: Size): Band {
  return clampBand({ ...b, x: b.x - s.w * STEP }, s, page);
}

/** Line spacing of the page's paper (the most common gap between horizontal lines), or 0 when it has none. */
export function lineGap(page: Pick<Page, 'w' | 'h' | 'paper'>): number {
  if (page.paper.pdf || page.paper.image) return 0;
  const g = paperGeometry(page.paper.template, page.w, page.h);
  const ys: number[] = [];
  for (let i = 0; i + 3 < g.lines.length; i += 4) if (Math.abs(g.lines[i + 1] - g.lines[i + 3]) < 0.01) ys.push(g.lines[i + 1]);
  ys.sort((a, b) => a - b);
  const count = new Map<number, number>();
  for (let i = 1; i < ys.length; i++) {
    const d = Math.round((ys[i] - ys[i - 1]) * 10) / 10;
    if (d > 4) count.set(d, (count.get(d) ?? 0) + 1);
  }
  let best = 0, n = 0;
  for (const [d, c] of count) if (c > n) { best = d; n = c; }
  return n >= 3 ? best : 0;
}

/** Initial band: top-left of the page content area. */
export function startBand(pi: number, page: Size, s: Size, mag: number, y = 0): Band {
  return clampBand({ pi, x: 0, y, mag, margin: 0 }, s, page);
}
