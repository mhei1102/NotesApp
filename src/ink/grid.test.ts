import { describe, expect, it } from 'vitest';
import { boxesOverlap, type Box } from './geometry';
import { SpatialGrid } from './grid';

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
function box(r: () => number, max: number): Box {
  const x = r() * 900 - 100, y = r() * 1000 - 100, w = r() * max, h = r() * max;
  return { x0: x, y0: y, x1: x + w, y1: y + h };
}

describe('spatial grid prefilter', () => {
  it('returns the same hits as brute force on random data', () => {
    const r = rng(7);
    const g = new SpatialGrid();
    const all = new Map<string, Box>();
    for (let i = 0; i < 3000; i++) { const b = box(r, i % 50 === 0 ? 400 : 40); all.set(`i${i}`, b); g.insert(`i${i}`, b); }
    // Remove and re-insert some, as the precise eraser does.
    for (let i = 0; i < 3000; i += 7) { g.remove(`i${i}`); all.delete(`i${i}`); }
    for (let i = 0; i < 200; i++) { const b = box(r, 60); all.set(`n${i}`, b); g.insert(`n${i}`, b); }
    expect(g.size).toBe(all.size);
    for (let q = 0; q < 300; q++) {
      const qb = box(r, q % 10 === 0 ? 300 : 30);
      const brute = [...all].filter(([, b]) => boxesOverlap(b, qb)).map(([k]) => k).sort();
      expect(g.query(qb).sort()).toEqual(brute);
    }
  });
});
