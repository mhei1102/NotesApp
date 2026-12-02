import { describe, expect, it } from 'vitest';
import { recognize, snapBox, snapLine } from './recognize';

/** Deterministic noise. */
function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
}
const flat = (xy: [number, number][]) => xy.flatMap(([x, y]) => [x, y, 0.5]);
function polyline(corners: [number, number][], per: number, noise: number, seed = 1): number[] {
  const r = rng(seed);
  const out: [number, number][] = [];
  for (let k = 0; k + 1 < corners.length; k++) {
    const [ax, ay] = corners[k], [bx, by] = corners[k + 1];
    for (let i = 0; i < per; i++) {
      const t = i / per;
      out.push([ax + (bx - ax) * t + r() * noise, ay + (by - ay) * t + r() * noise]);
    }
  }
  out.push(corners[corners.length - 1]);
  return flat(out);
}
function ellipse(cx: number, cy: number, a: number, b: number, noise: number, turns = 1.03, seed = 2): number[] {
  const r = rng(seed);
  const out: [number, number][] = [];
  const n = 90;
  for (let i = 0; i <= n * turns; i++) {
    const t = (i / n) * Math.PI * 2 - 1.2;
    const wob = 1 + r() * noise;
    out.push([cx + a * Math.cos(t) * wob, cy + b * Math.sin(t) * wob]);
  }
  return flat(out);
}

describe('recognize', () => {
  it('noisy straight line -> line', () => {
    const r = recognize(polyline([[10, 10], [210, 60]], 60, 2.5));
    expect(r?.shape).toBe('line');
    expect(r!.x).toBeCloseTo(10, -1);
    expect(r!.w).toBeGreaterThan(180);
  });
  it('hand-drawn circle -> ellipse (snapped round)', () => {
    const r = recognize(ellipse(100, 100, 60, 60, 0.06));
    expect(r?.shape).toBe('ellipse');
    expect(r!.w).toBeCloseTo(r!.h, 5);
    expect(r!.w).toBeGreaterThan(105);
    expect(r!.w).toBeLessThan(135);
  });
  it('hand-drawn ellipse -> ellipse', () => {
    const r = recognize(ellipse(200, 120, 90, 45, 0.05));
    expect(r?.shape).toBe('ellipse');
    expect(r!.w / r!.h).toBeGreaterThan(1.6);
  });
  it('rough rectangle -> rect', () => {
    const r = recognize(polyline([[20, 20], [180, 24], [178, 120], [22, 118], [24, 26]], 25, 3));
    expect(r?.shape).toBe('rect');
    expect(r!.rotation).toBe(0);
    expect(r!.w).toBeGreaterThan(140);
    expect(r!.h).toBeGreaterThan(80);
  });
  it('rotated rough rectangle keeps its angle', () => {
    const c = Math.cos(0.5), s = Math.sin(0.5);
    const pts: [number, number][] = [[0, 0], [160, 0], [160, 90], [0, 90], [0, 4]];
    const r = recognize(polyline(pts.map(([x, y]) => [200 + x * c - y * s, 50 + x * s + y * c]), 25, 2));
    expect(r?.shape).toBe('rect');
    expect(Math.abs(r!.rotation - 0.5)).toBeLessThan(0.08);
  });
  it('rough triangle -> triangle', () => {
    const r = recognize(polyline([[100, 20], [180, 160], [20, 158], [98, 24]], 30, 3));
    expect(r?.shape).toBe('triangle');
    expect(r!.rotation).toBe(0);
    expect(r!.h).toBeGreaterThan(120);
  });
  it('scribble -> null', () => {
    const r = rng(9);
    const pts: [number, number][] = [];
    for (let i = 0; i < 120; i++) pts.push([100 + Math.sin(i * 0.7) * 60 + r() * 30, 100 + Math.cos(i * 1.3) * 40 + r() * 30]);
    expect(recognize(flat(pts))).toBeNull();
  });
  it('wavy line -> null', () => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 40; i++) pts.push([i * 6, Math.sin(i / 2) * 8]);
    expect(recognize(flat(pts))).toBeNull();
  });
  it('letter S -> null', () => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const t = (i / 60) * Math.PI * 1.5;
      pts.push([50 + 30 * Math.cos(t + 0.3), 30 + 25 * Math.sin(t + 0.3)]);
    }
    for (let i = 0; i <= 60; i++) {
      const t = Math.PI * 0.5 - (i / 60) * Math.PI * 1.5;
      pts.push([50 + 30 * Math.cos(t), 105 + 25 * Math.sin(t)]);
    }
    expect(recognize(flat(pts))).toBeNull();
  });
  it('tiny marks are ignored', () => {
    expect(recognize(polyline([[0, 0], [8, 1]], 10, 0.2))).toBeNull();
  });
});

describe('snapping', () => {
  it('lines snap to 15° steps within 4°', () => {
    const [x, y] = snapLine(100, Math.tan((32 * Math.PI) / 180) * 100);
    expect((Math.atan2(y, x) * 180) / Math.PI).toBeCloseTo(30, 6);
    expect(Math.hypot(x, y)).toBeCloseTo(Math.hypot(100, Math.tan((32 * Math.PI) / 180) * 100), 6);
    expect(snapLine(100, 2)[1]).toBeCloseTo(0, 9);
    const off = snapLine(100, Math.tan((37 * Math.PI) / 180) * 100);
    expect((Math.atan2(off[1], off[0]) * 180) / Math.PI).toBeCloseTo(37, 6);
  });
  it('boxes snap to square within 6%', () => {
    expect(snapBox(100, -96)).toEqual([100, -100]);
    expect(snapBox(100, 90)).toEqual([100, 90]);
  });
});
