import { describe, expect, it } from 'vitest';
import { pointInPolygon } from './geometry';
import { inLasso, lassoSelect, topHit } from './select';
import type { ShapeItem, Stroke } from './types';

const stroke = (id: string, xy: number[]): Stroke => ({
  type: 'stroke', id, tool: 'pen', color: '#000', size: 2,
  pts: xy.flatMap((v, i) => (i % 2 ? [v, 0.5] : [v])),
});
const shape = (id: string, x: number, y: number, w: number, h: number, fill: string | null = null): ShapeItem =>
  ({ type: 'shape', id, shape: 'rect', x, y, w, h, rotation: 0, color: '#000', size: 2, fill });
const square = [0, 0, 100, 0, 100, 100, 0, 100];

describe('pointInPolygon', () => {
  it('inside, outside and concave', () => {
    expect(pointInPolygon(square, 50, 50)).toBe(true);
    expect(pointInPolygon(square, 150, 50)).toBe(false);
    const u = [0, 0, 30, 0, 30, 70, 70, 70, 70, 0, 100, 0, 100, 100, 0, 100];
    expect(pointInPolygon(u, 50, 30)).toBe(false); // in the notch
    expect(pointInPolygon(u, 15, 30)).toBe(true);
  });
});

describe('lasso 60% rule', () => {
  it('selects a stroke with >= 60% of points inside', () => {
    // 10 points, 6 inside (x 10..60), 4 outside (x 110..140)
    const xs = [10, 20, 30, 40, 50, 60, 110, 120, 130, 140];
    expect(inLasso(stroke('a', xs.flatMap((x) => [x, 50])), square)).toBe(true);
    const fewer = [10, 20, 30, 40, 50, 110, 120, 130, 140, 150];
    expect(inLasso(stroke('b', fewer.flatMap((x) => [x, 50])), square)).toBe(false);
  });
  it('shapes go by their centre', () => {
    expect(inLasso(shape('s', 40, 60, 80, 20), square)).toBe(true); // centre (80, 70), half outside
    expect(inLasso(shape('t', 70, 10, 100, 20), square)).toBe(false); // centre (120, 20)
  });
  it('lassoSelect returns ids in z-order', () => {
    const items = [stroke('a', [10, 10, 20, 20]), stroke('b', [200, 200, 210, 210]), shape('c', 20, 20, 40, 40)];
    expect(lassoSelect(items, square)).toEqual(['a', 'c']);
  });
});

describe('topHit', () => {
  it('returns the top-most of overlapping items', () => {
    const items = [stroke('under', [0, 50, 100, 50]), stroke('over', [50, 0, 50, 100])];
    expect(topHit(items, 50, 50, 3)?.id).toBe('over');
    expect(topHit(items, 10, 50, 3)?.id).toBe('under');
    expect(topHit(items, 10, 10, 3)).toBeNull();
  });
  it('filled shapes are hit inside, outline-only shapes only on the outline', () => {
    expect(topHit([shape('o', 0, 0, 100, 100)], 50, 50, 3)).toBeNull();
    expect(topHit([shape('o', 0, 0, 100, 100)], 0, 50, 3)?.id).toBe('o');
    expect(topHit([shape('f', 0, 0, 100, 100, '#000')], 50, 50, 3)?.id).toBe('f');
  });
});
