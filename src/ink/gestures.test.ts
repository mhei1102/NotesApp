import { describe, expect, it } from 'vitest';
import { closedLoop, isScribble, loopLasso, scribbleTargets } from './gestures';
import { recognize } from './recognize';
import type { Item, Stroke } from './types';

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
}

/** Pen samples (page units, scale 1) along a polyline every ~3 px, with a little noise. */
function trace(corners: [number, number][], noise = 0.6, seed = 3): number[] {
  const r = rng(seed);
  const out: number[] = [];
  for (let k = 0; k + 1 < corners.length; k++) {
    const [ax, ay] = corners[k], [bx, by] = corners[k + 1];
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 3));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      out.push(ax + (bx - ax) * t + r() * noise, ay + (by - ay) * t + r() * noise, 0.5);
    }
  }
  const [lx, ly] = corners[corners.length - 1];
  out.push(lx, ly, 0.5);
  return out;
}
const curve = (n: number, f: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
function length(pts: number[]): number {
  let l = 0;
  for (let i = 3; i < pts.length; i += 3) l += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2]);
  return l;
}
/** Duration for writing `pts` at `speed` px/ms. */
const ms = (pts: number[], speed: number) => length(pts) / speed;

/** Back-and-forth along `angle` (deg): `legs` legs of `amp` px, moving `drift` px sideways per leg. */
function scribble(cx: number, cy: number, amp: number, legs: number, drift: number, angle = 0): [number, number][] {
  const a = (angle * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const out: [number, number][] = [];
  for (let i = 0; i <= legs; i++) {
    const s = (i % 2 ? 0.5 : -0.5) * amp, d = (i - legs / 2) * drift;
    out.push([cx + ux * s + nx * d, cy + uy * s + ny * d]);
  }
  return out;
}

// Handwriting-like samples (x-height ~ 20 px, written left to right).
const humps = (n: number, x0: number, y0: number, w = 12, h = 20): [number, number][] => {
  const out: [number, number][] = [[x0, y0], [x0, y0 - h]];
  for (let i = 0; i < n; i++) out.push(...curve(6, (t) => [x0 + i * w + w * t, y0 - h - Math.sin(Math.PI * t) * 4] as [number, number]).slice(1), [x0 + (i + 1) * w, y0], [x0 + (i + 1) * w, y0 - h]);
  return out.slice(0, -1);
};
const vees = (n: number, x0: number, y0: number, w = 10, h = 20): [number, number][] => {
  const out: [number, number][] = [[x0, y0 - h]];
  for (let i = 0; i < n; i++) out.push([x0 + i * w + w / 2, y0], [x0 + (i + 1) * w, y0 - h]);
  return out;
};
const loops = (n: number, x0: number, y0: number, a: number, b: number, h: number): [number, number][] =>
  curve(n * 24, (t) => { const u = t * n * 2 * Math.PI; return [x0 + a * u - b * Math.sin(u), y0 - h * (1 - Math.cos(u)) / 2]; });

const word = (x: number, y: number, id: string): Stroke => ({ type: 'stroke', id, tool: 'pen', color: '#000', size: 2, pts: trace(humps(3, x, y)) });
const INK: Item[] = [word(100, 120, 'w1'), word(150, 122, 'w2')];

describe('scribble to erase', () => {
  it('recognises fast dense back-and-forth in any direction', () => {
    for (const angle of [0, 90, 30, -20]) {
      const p = trace(scribble(130, 110, 70, 9, 3, angle));
      expect(isScribble(p, ms(p, 1.2), 1)).toBe(true);
    }
  });
  it('recognises a tall zigzag drifting across a word (legs across the long side)', () => {
    const p = trace(scribble(125, 110, 62, 10, 13, 90));
    expect(isScribble(p, ms(p, 1.2), 1)).toBe(true);
    expect(scribbleTargets(INK, p, 1).length).toBeGreaterThan(0);
  });
  it('a tall zigzag next to a word erases nothing', () => {
    const p = trace(scribble(260, 110, 62, 10, 6, 90));
    expect(scribbleTargets(INK, p, 1)).toEqual([]);
  });
  it('a short zigzag drifting sideways (fast handwriting height) is not one', () => {
    const p = trace(scribble(125, 110, 22, 10, 7, 90));
    expect(isScribble(p, ms(p, 1.2), 1)).toBe(false);
  });
  it('works at another zoom (thresholds in screen px)', () => {
    const p = trace(scribble(130, 110, 35, 9, 1.5)); // page units at 2x zoom = the same hand movement
    expect(isScribble(p, ms(p, 0.6), 2)).toBe(true);
  });
  it('erases the items it covers', () => {
    const p = trace(scribble(125, 110, 60, 10, 2));
    expect(isScribble(p, ms(p, 1.2), 1)).toBe(true);
    expect(scribbleTargets(INK, p, 1)).toEqual(['w1']);
    const both = trace(scribble(150, 110, 120, 12, 2));
    expect(scribbleTargets(INK, both, 1).sort()).toEqual(['w1', 'w2']);
  });
  it('never erases locked items, images or text', () => {
    const locked: Item[] = [{ ...word(100, 120, 'l'), locked: true }];
    expect(scribbleTargets(locked, trace(scribble(125, 110, 60, 10, 2)), 1)).toEqual([]);
  });

  // Negatives: the shape test alone, or the item coverage, must say no.
  const writing: [string, [number, number][]][] = [
    ['mmm', humps(6, 40, 80)],
    ['nnnn', humps(4, 40, 80)],
    ['mm narrow', humps(4, 40, 80, 6, 22)],
    ['www', vees(6, 40, 80)],
    ['ww tall', vees(4, 40, 80, 6, 26)],
    ['llll loops', loops(4, 40, 80, 4, 6, 26)],
    ['eeee loops', loops(5, 40, 80, 3, 5, 12)],
    ['minimum', [...humps(4, 40, 80), ...vees(3, 88, 80), ...humps(4, 118, 80)]],
    ['sine wave', curve(120, (t) => [40 + t * 300, 80 + Math.sin(t * 30) * 8])],
    ['spiral', curve(200, (t) => [100 + Math.cos(t * 20) * t * 40, 100 + Math.sin(t * 20) * t * 40])],
    ['underline twice', [[40, 80], [240, 82], [42, 86]]],
    ['signature', [[40, 90], [60, 60], [70, 95], [90, 62], [95, 92], [130, 70], [125, 95], [170, 75], [200, 88], [230, 70]]],
  ];
  for (const [name, path] of writing) {
    for (const speed of [0.25, 0.9]) {
      it(`${name} at ${speed} px/ms on empty paper stays ink`, () => {
        const p = trace(path);
        expect(isScribble(p, ms(p, speed), 1) && scribbleTargets([], p, 1).length > 0).toBe(false);
      });
    }
    it(`${name} written fast over sparse ink erases nothing`, () => {
      const p = trace(path);
      const sparse: Item[] = [{ ...word(60, 82, 's1') }, { type: 'stroke', id: 'dot', tool: 'pen', color: '#000', size: 2, pts: trace([[90, 75], [92, 76]]) }];
      const erases = isScribble(p, ms(p, 1.2), 1) && scribbleTargets(sparse, p, 1).length > 0;
      expect(erases).toBe(false);
    });
  }
  it('hatching with nothing under it stays ink', () => {
    const p = trace(scribble(300, 300, 50, 12, 6, 45));
    expect(scribbleTargets(INK, p, 1)).toEqual([]);
  });
  it('a slow back-and-forth is drawing, not erasing', () => {
    const p = trace(scribble(125, 110, 60, 10, 2));
    expect(isScribble(p, ms(p, 0.2), 1)).toBe(false);
  });
  it('too few reversals, too big or too long is not a scribble', () => {
    const few = trace(scribble(125, 110, 60, 4, 2));
    expect(isScribble(few, ms(few, 1.2), 1)).toBe(false);
    const big = trace(scribble(300, 300, 600, 8, 10));
    expect(isScribble(big, ms(big, 3), 1)).toBe(false);
    const p = trace(scribble(125, 110, 60, 10, 2));
    expect(isScribble(p, 4000, 1)).toBe(false);
  });
  it('a scribble beside the ink (not over it) erases nothing', () => {
    const p = trace(scribble(125, 200, 60, 10, 2));
    expect(scribbleTargets(INK, p, 1)).toEqual([]);
  });
});

describe('circle to lasso', () => {
  const circle = (cx: number, cy: number, r: number, turn = 1) =>
    trace(curve(48, (t) => [cx + Math.cos(t * turn * 2 * Math.PI) * r, cy + Math.sin(t * turn * 2 * Math.PI) * r]), 0.4);
  it('finds closed loops only', () => {
    expect(closedLoop(circle(130, 110, 60), 1)).not.toBeNull();
    expect(closedLoop(circle(130, 110, 60, 0.6), 1)).toBeNull(); // an arc
    expect(closedLoop(circle(130, 110, 8), 1)).toBeNull(); // a small "o"
    expect(closedLoop(circle(130, 110, 8), 6)).not.toBeNull(); // the same loop at 6x zoom is big on screen
    expect(closedLoop(trace([[0, 0], [200, 0], [0, 4]]), 1)).toBeNull(); // flat there-and-back
  });
  it('a held loop around ink is a lasso; around nothing it is left to shape recognition', () => {
    const around = circle(150, 110, 90);
    expect(loopLasso(INK, around, 1).sort()).toEqual(['w1', 'w2']);
    const empty = circle(400, 400, 60);
    expect(loopLasso(INK, empty, 1)).toEqual([]);
    expect(recognize(empty)?.shape).toBe('ellipse');
  });
  it('respects the lasso kinds', () => {
    const kinds = { ink: false, highlighter: true, shapes: true, text: true, images: true, tape: true };
    expect(loopLasso(INK, circle(150, 110, 90), 1, kinds)).toEqual([]);
  });
});
