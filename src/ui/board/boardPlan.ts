/** Whiteboard export sizes and mini-map mapping (pure). */
import { fitCanvas } from '../../pdf/size';

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Largest PDF page side in points (the PDF format's practical limit). */
export const PDF_MAX_PT = 14400;

/** PDF page for box `b` (1 unit = 1 pt): scaled down when a side would pass the limit. */
export function pdfPlan(b: Box): { w: number; h: number; scale: number; scaled: boolean } {
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const scale = Math.min(1, PDF_MAX_PT / bw, PDF_MAX_PT / bh);
  return { w: bw * scale, h: bh * scale, scale, scaled: scale < 1 };
}

/** PNG pixel size for box `b` at `scale` px per unit, within the canvas limits. */
export function pngPlan(b: Box, scale: number): { w: number; h: number; capped: boolean } {
  const ww = Math.round((b.x1 - b.x0) * scale), wh = Math.round((b.y1 - b.y0) * scale);
  const f = fitCanvas(ww, wh);
  return { w: f.w, h: f.h, capped: f.w < ww || f.h < wh };
}

/** Mini-map: region of the board fitted into a w x h box with padding. */
export interface MapFit { k: number; ox: number; oy: number }

export function mapFit(region: Box, w: number, h: number, pad = 6): MapFit {
  const rw = Math.max(1, region.x1 - region.x0), rh = Math.max(1, region.y1 - region.y0);
  const k = Math.min((w - 2 * pad) / rw, (h - 2 * pad) / rh);
  return { k, ox: (w - rw * k) / 2 - region.x0 * k, oy: (h - rh * k) / 2 - region.y0 * k };
}
export const toMap = (f: MapFit, x: number, y: number): [number, number] => [x * f.k + f.ox, y * f.k + f.oy];
export const fromMap = (f: MapFit, mx: number, my: number): [number, number] => [(mx - f.ox) / f.k, (my - f.oy) / f.k];

/** What the mini-map shows: the content and the view, with some room around. */
export function mapRegion(content: Box | null, view: Box): Box {
  const b = content
    ? { x0: Math.min(content.x0, view.x0), y0: Math.min(content.y0, view.y0), x1: Math.max(content.x1, view.x1), y1: Math.max(content.y1, view.y1) }
    : view;
  const mx = (b.x1 - b.x0) * 0.15, my = (b.y1 - b.y0) * 0.15;
  return { x0: b.x0 - mx, y0: b.y0 - my, x1: b.x1 + mx, y1: b.y1 + my };
}
