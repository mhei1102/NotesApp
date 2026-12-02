import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { exportPdf } from '../pdf/export';
import { pageMatrix, shapeToPdf } from '../pdf/geometry';
import { flatten, shapeBox, shapeHit, shapeOps } from './shapes';
import type { ShapeItem } from './types';

const rect = (over: Partial<ShapeItem> = {}): ShapeItem =>
  ({ type: 'shape', id: 'r', shape: 'rect', x: 100, y: 100, w: 100, h: 50, rotation: 0, color: '#ff0000', size: 2, fill: null, ...over });

describe('shape eraser hit-test', () => {
  it('hits the outline, not the empty interior', () => {
    expect(shapeHit(rect(), 90, 120, 104, 120, 2)).toBe(true); // crosses the left edge
    expect(shapeHit(rect(), 150, 125, 152, 125, 5)).toBe(false); // middle of an unfilled rect
    expect(shapeHit(rect({ fill: '#ff0000' }), 150, 125, 152, 125, 5)).toBe(true);
    expect(shapeHit(rect(), 300, 300, 310, 300, 5)).toBe(false);
  });
  it('ellipse, line and arrow outlines', () => {
    const ell = rect({ shape: 'ellipse' });
    expect(shapeHit(ell, 200, 125, 200, 125, 2)).toBe(true); // rightmost point
    expect(shapeHit(ell, 102, 102, 102, 102, 2)).toBe(false); // box corner is outside the ellipse
    const line = rect({ shape: 'line', w: 100, h: 100 });
    expect(shapeHit(line, 150, 150, 150, 150, 1)).toBe(true);
    expect(shapeHit(line, 150, 120, 150, 120, 1)).toBe(false);
    expect(shapeHit(rect({ shape: 'arrow', w: 100, h: 0 }), 190, 104, 190, 104, 1)).toBe(true); // head barb
  });
  it('rotated triangle box contains its outline', () => {
    const t = rect({ shape: 'triangle', rotation: 0.7 });
    const b = shapeBox(t);
    const pts = flatten(shapeOps(t))[0];
    for (let i = 0; i < pts.length; i += 2) {
      expect(pts[i]).toBeGreaterThanOrEqual(b.x0 + 1 - 1e-9); expect(pts[i]).toBeLessThanOrEqual(b.x1 - 1 + 1e-9);
      expect(pts[i + 1]).toBeGreaterThanOrEqual(b.y0 + 1 - 1e-9); expect(pts[i + 1]).toBeLessThanOrEqual(b.y1 - 1 + 1e-9);
    }
  });
});

describe('shape -> PDF', () => {
  it('a rotated, filled rectangle becomes a 25% fill under a stroked outline', () => {
    const m = pageMatrix([0, 0, 595, 842], 0, 595);
    const paths = shapeToPdf(rect({ rotation: Math.PI / 2, fill: '#ff0000' }), m, false);
    expect(paths.map((p) => p.paint)).toEqual(['fill', 'stroke']);
    expect(paths[0].alpha).toEqual({ a: 0.25, blend: 'Normal' });
    expect(paths[1].rgb).toEqual([1, 0, 0]);
    expect(paths[1].width).toBeCloseTo(2);
    // Centre (150, 125), 100 × 50 turned 90°: corners at x 125..175, y 75..175 (page), y flipped in PDF.
    const pts = paths[1].ops.map((o) => [Math.round(o[1] as number), Math.round(o[2] as number)]);
    expect(pts).toEqual([[175, 842 - 75], [175, 842 - 175], [125, 842 - 175], [125, 842 - 75], [175, 842 - 75]]);
  });
});

describe('shape export end to end', () => {
  it('a page with a filled rotated rectangle exports and reloads with the fill state', async () => {
    const page = { id: 'p', notebookId: 'n', w: 595, h: 842, paper: { template: 'blank' as const, color: 'white' as const }, updatedAt: 0,
      items: [rect({ rotation: 0.4, fill: '#ff0000' }), rect({ shape: 'ellipse', id: 'e' }), rect({ shape: 'arrow', id: 'a' })] };
    const bytes = await exportPdf([page], { loadAsset: async () => undefined });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const gs = doc.getPages()[0].node.Resources()!.lookup(PDFName.of('ExtGState'), PDFDict);
    const states = gs.values().map((v) => doc.context.lookup(v) as PDFDict);
    expect(states.some((d) => d.get(PDFName.of('ca'))?.toString() === '0.25' && d.get(PDFName.of('BM'))?.toString() === '/Normal')).toBe(true);
  });
});
