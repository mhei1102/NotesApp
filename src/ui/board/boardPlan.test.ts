import { describe, expect, it } from 'vitest';
import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE } from '../../pdf/size';
import { fromMap, mapFit, mapRegion, pdfPlan, pngPlan, PDF_MAX_PT, toMap } from './boardPlan';

describe('whiteboard export sizes', () => {
  it('PDF: 1 unit = 1 pt, scaled down past the PDF limit', () => {
    expect(pdfPlan({ x0: 0, y0: 0, x1: 800, y1: 600 })).toEqual({ w: 800, h: 600, scale: 1, scaled: false });
    const big = pdfPlan({ x0: -12000, y0: -1000, x1: 12000, y1: 1000 });
    expect(big.scaled).toBe(true);
    expect(big.w).toBeCloseTo(PDF_MAX_PT);
    expect(big.h).toBeCloseTo(2000 * PDF_MAX_PT / 24000);
  });
  it('PNG: scale choice, capped by the canvas limits', () => {
    expect(pngPlan({ x0: 0, y0: 0, x1: 500, y1: 300 }, 2)).toEqual({ w: 1000, h: 600, capped: false });
    const p = pngPlan({ x0: 0, y0: 0, x1: 20000, y1: 10000 }, 3);
    expect(p.capped).toBe(true);
    expect(p.w).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(p.w * p.h).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(p.w / p.h).toBeCloseTo(2, 1);
  });
});

describe('mini-map mapping', () => {
  it('maps board points to the map and back', () => {
    const region = mapRegion({ x0: 100, y0: 200, x1: 4100, y1: 3200 }, { x0: 0, y0: 0, x1: 1200, y1: 800 });
    const f = mapFit(region, 168, 120);
    for (const [x, y] of [[0, 0], [4100, 3200], [2000, 1500]]) {
      const [mx, my] = toMap(f, x, y);
      expect(mx).toBeGreaterThanOrEqual(0);
      expect(mx).toBeLessThanOrEqual(168);
      expect(my).toBeGreaterThanOrEqual(0);
      expect(my).toBeLessThanOrEqual(120);
      const [bx, by] = fromMap(f, mx, my);
      expect(bx).toBeCloseTo(x);
      expect(by).toBeCloseTo(y);
    }
  });
  it('an empty board shows the view', () => {
    const r = mapRegion(null, { x0: 0, y0: 0, x1: 100, y1: 100 });
    expect(r).toEqual({ x0: -15, y0: -15, x1: 115, y1: 115 });
  });
});
