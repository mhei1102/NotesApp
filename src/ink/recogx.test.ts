import { describe, expect, it } from 'vitest';
import { recognize } from './recognize';

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
}
/** Hand-drawn polyline: evenly sampled along each leg, with a little jitter. */
function hand(corners: [number, number][], noise = 1.5, seed = 3): number[] {
  const r = rng(seed), out: number[] = [];
  for (let k = 0; k + 1 < corners.length; k++) {
    const [ax, ay] = corners[k], [bx, by] = corners[k + 1];
    const n = Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) / 3));
    for (let i = 0; i < n; i++) { const t = i / n; out.push(ax + (bx - ax) * t + r() * noise, ay + (by - ay) * t + r() * noise, 0.5); }
  }
  const [x, y] = corners[corners.length - 1];
  out.push(x, y, 0.5);
  return out;
}
const starPts = (cx: number, cy: number, R: number, inner: number): [number, number][] => {
  const v: [number, number][] = [];
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R * inner : R; v.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return v;
};
const pentagram = (cx: number, cy: number, R: number): [number, number][] =>
  [0, 2, 4, 1, 3, 0].map((k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });

describe('recognize: new kinds', () => {
  it('diamond', () => {
    const r = recognize(hand([[100, 20], [160, 100], [100, 180], [40, 100], [100, 20]]));
    expect(r?.shape).toBe('diamond');
    expect(r!.w).toBeGreaterThan(100);
    expect(r!.h).toBeGreaterThan(140);
  });
  it('a tilted square that is not a diamond stays a rect', () => {
    const r = recognize(hand([[20, 20], [180, 40], [170, 160], [10, 140], [20, 20]]));
    expect(r?.shape).toBe('rect');
  });
  it('star outline and pentagram', () => {
    expect(recognize(hand(starPts(150, 150, 100, 0.42)))?.shape).toBe('star');
    expect(recognize(hand(pentagram(150, 150, 100)))?.shape).toBe('star');
  });
  it('one-stroke arrow', () => {
    const r = recognize(hand([[20, 100], [220, 100], [185, 80], [221, 101], [185, 122]]));
    expect(r?.shape).toBe('arrow');
    expect(r!.x).toBeCloseTo(20, -1);
    expect(r!.w).toBeGreaterThan(180);
  });
  it('handwriting stays ink', () => {
    const neg: [string, [number, number][]][] = [
      ['M', [[20, 200], [40, 20], [100, 150], [160, 20], [180, 200]]],
      ['W', [[20, 20], [60, 200], [100, 60], [140, 200], [180, 20]]],
      ['N', [[20, 200], [20, 20], [160, 200], [160, 20]]],
      ['Z', [[20, 20], [180, 20], [20, 200], [180, 200]]],
      ['v', [[20, 20], [80, 160], [140, 20]]],
      ['tick', [[20, 100], [60, 160], [200, 10]]],
      ['zigzag', [[0, 50], [40, 0], [80, 50], [120, 0], [160, 50], [200, 0], [240, 50]]],
      ['4', [[120, 200], [120, 10], [20, 140], [170, 140]]],
      ['loop e', [[20, 100], [140, 100], [120, 40], [60, 30], [20, 100], [60, 170], [160, 160]]],
      ['arrow-ish w/ long barbs', [[20, 100], [120, 100], [40, 40], [121, 101], [40, 160]]],
    ];
    for (const [name, c] of neg) expect(['diamond', 'star', 'arrow'], name).not.toContain(recognize(hand(c))?.shape ?? 'ink');
  });
});
