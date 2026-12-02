import { describe, expect, it } from 'vitest';
import { distSqPointSeg, strokeHit } from './geometry';
import type { Stroke } from './types';

const line = (size: number, pts: number[]): Stroke => ({ type: 'stroke', id: 'a', tool: 'pen', color: '#000', size, pts });

describe('distSqPointSeg', () => {
  it('measures perpendicular, endpoint and degenerate cases', () => {
    expect(distSqPointSeg(5, 3, 0, 0, 10, 0)).toBeCloseTo(9);
    expect(distSqPointSeg(13, 4, 0, 0, 10, 0)).toBeCloseTo(25);
    expect(distSqPointSeg(3, 4, 0, 0, 0, 0)).toBeCloseTo(25);
  });
});

describe('strokeHit', () => {
  // Horizontal stroke from (0,50) to (100,50), pressure 1 -> half width = 2 * 1.25 / 2 = 1.25
  const s = line(2, [0, 50, 1, 50, 50, 1, 100, 50, 1]);

  it('hits a stroke the eraser path crosses', () => {
    expect(strokeHit(s, 40, 0, 40, 100, 1)).toBe(true);
  });

  it('misses a stroke far away', () => {
    expect(strokeHit(s, 0, 200, 100, 200, 10)).toBe(false);
  });

  it('respects the stroke width', () => {
    // Eraser point 5 units away with radius 3: thin stroke misses, thick stroke hits.
    expect(strokeHit(s, 50, 55, 50, 55, 3)).toBe(false);
    const thick = line(4, [0, 50, 1, 100, 50, 1]); // half width 2.5
    expect(strokeHit(thick, 50, 55, 50, 55, 3)).toBe(true);
  });

  it('hits a single-point dot', () => {
    expect(strokeHit(line(2, [10, 10, 0.5]), 12, 10, 12, 10, 2)).toBe(true);
  });
});
