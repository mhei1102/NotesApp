import { describe, expect, it } from 'vitest';
import { computeLayout, mostVisible, pageAt, pageToWorld, worldToPage } from './layout';
import { clampView, viewRect } from './view';

// A4 portrait, A4 landscape, square.
const l = computeLayout([{ w: 595, h: 842 }, { w: 842, h: 595 }, { w: 700, h: 700 }]);

describe('layout', () => {
  it('stacks pages with a 16-unit gap, centred on x = 0', () => {
    expect(l.rects.map((r) => [r.x, r.y])).toEqual([[-297.5, 0], [-421, 858], [-350, 1469]]);
    expect(l.bounds.x0).toBe(-421);
    expect(l.bounds.x1).toBe(421);
    expect(l.strip.y).toBe(1469 + 700 + 16);
  });

  it('maps world <-> page-local coordinates', () => {
    expect(worldToPage(l.rects[1], 0, 1000)).toEqual([421, 142]);
    expect(pageToWorld(l.rects[2], 10, 20)).toEqual([-340, 1489]);
    const [x, y] = pageToWorld(l.rects[0], ...worldToPage(l.rects[0], 12.5, 99));
    expect([x, y]).toEqual([12.5, 99]);
  });

  it('finds the page under a point, -1 in gaps and beside narrow pages', () => {
    expect(pageAt(l, 0, 10)).toBe(0);
    expect(pageAt(l, 0, 850)).toBe(-1); // gap
    expect(pageAt(l, 400, 900)).toBe(1); // landscape is wider
    expect(pageAt(l, 400, 100)).toBe(-1); // beside the portrait page
    expect(pageAt(l, 0, 2168)).toBe(2);
    expect(pageAt(l, 0, 3000)).toBe(-1);
  });

  it('most visible page is the one covering most of the viewport', () => {
    expect(mostVisible(l, { x0: -400, y0: 0, x1: 400, y1: 800 })).toBe(0);
    expect(mostVisible(l, { x0: -400, y0: 700, x1: 400, y1: 1300 })).toBe(1);
    expect(mostVisible(l, { x0: -400, y0: 1300, x1: 400, y1: 2100 })).toBe(2);
    // Only the gap visible: nearest page edge wins.
    expect(mostVisible(l, { x0: -400, y0: 843, x1: 400, y1: 851 })).toBe(0);
    expect(mostVisible(l, { x0: -400, y0: 850, x1: 400, y1: 857 })).toBe(1);
  });

  it('clamps scrolling so the stack stays on screen', () => {
    const vw = 800, vh = 1000;
    // Too far down: bottom of content (strip) meets the bottom inset.
    const down = clampView({ scale: 1, tx: 0, ty: -99999 }, l.bounds, vw, vh);
    expect(viewRect(down, vw, vh).y1).toBeCloseTo(l.bounds.y1 + 16);
    // Too far up: top of first page sits at the top inset.
    const up = clampView({ scale: 1, tx: 0, ty: 5000 }, l.bounds, vw, vh);
    expect(up.ty).toBe(72);
    // Narrower than the viewport: centred horizontally.
    const small = clampView({ scale: 0.5, tx: -300, ty: 0 }, l.bounds, vw, vh);
    expect(small.tx).toBe(400);
    // Wider than the viewport: may pan until an edge meets the side inset.
    const wide = clampView({ scale: 2, tx: 99999, ty: 0 }, l.bounds, vw, vh);
    expect(wide.tx).toBe(16 + 421 * 2);
  });
});
