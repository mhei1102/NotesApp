import { describe, expect, it } from 'vitest';
import { strokeWidths, targetWidth } from './pen';
import { speedFactor, styleWidth, TAPER_SAMPLES } from './width';
import type { Stroke } from './types';

// Numbers produced by the pen code before pen styles existed (snapshot taken before the change).
const OLD_TARGETS = [0.175, 0.22, 0.4, 0.5215, 0.625, 0.49, 0.616, 1.12, 1.4602, 1.75, 0.84, 1.056, 1.92, 2.5032, 3, 1.4, 1.76, 3.2, 4.172, 5, 4.2, 5.28, 9.6, 12.516, 15];
const OLD_WIDTHS = [1.056, 1.5744, 1.61328, 1.770096, 2.1390672, 1.87894704, 1.632062928, 1.9776440496, 1.8955508347, 1.9676855843, 2.277379909, 1.9757659363];
const SIZES = [0.5, 1.4, 2.4, 4, 12];
const PRESSURES = [0, 0.1, 0.5, 0.77, 1];

function samplePts(): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 12; i++) pts.push(i * 3, i % 4, [0.1, 0.9, 0.4, 0.6, 1, 0.2][i % 6]);
  return pts;
}
const stroke = (extra: Partial<Stroke> = {}): Stroke => ({ type: 'stroke', id: 'x', tool: 'pen', color: '#000', size: 2.4, pts: samplePts(), ...extra });

describe('pen width function', () => {
  it('fountain (and a missing style) equals the original formula', () => {
    const got: number[] = [];
    for (const size of SIZES) for (const p of PRESSURES) got.push(+styleWidth('fountain', size, p).toFixed(10));
    expect(got).toEqual(OLD_TARGETS);
    for (const size of SIZES) for (const p of PRESSURES) {
      expect(styleWidth(undefined, size, p)).toBe(styleWidth('fountain', size, p));
      expect(targetWidth(size, p)).toBe(styleWidth('fountain', size, p));
      expect(styleWidth('fountain', size, p, 0.6)).toBe(styleWidth('fountain', size, p)); // speed ignored
    }
  });

  it('fountain smoothing is unchanged (with and without the style field)', () => {
    expect(strokeWidths(stroke()).map((v) => +v.toFixed(10))).toEqual(OLD_WIDTHS);
    expect(strokeWidths(stroke({ style: 'fountain' }))).toEqual(strokeWidths(stroke()));
  });

  it('ball is nearly constant', () => {
    expect(styleWidth('ball', 2, 0)).toBeCloseTo(1.8);
    expect(styleWidth('ball', 2, 0.5)).toBeCloseTo(2);
    expect(styleWidth('ball', 2, 1)).toBeCloseTo(2.2);
  });

  it('brush follows pressure and thins with speed', () => {
    expect(styleWidth('brush', 2, 0)).toBeCloseTo(0.4);
    expect(styleWidth('brush', 2, 1)).toBeCloseTo(4.2);
    expect(styleWidth('brush', 2, 1, 0.6)).toBeCloseTo(2.52);
    expect(speedFactor(0)).toBe(1);
    expect(speedFactor(1.5)).toBe(1);
    expect(speedFactor(100)).toBeCloseTo(0.6);
    const mid = speedFactor(6);
    expect(mid).toBeGreaterThan(0.6);
    expect(mid).toBeLessThan(1);
  });

  it('brush tapers both ends', () => {
    const pts: number[] = [];
    for (let i = 0; i < 40; i++) pts.push(i, 0, 0.6);
    const w = strokeWidths(stroke({ style: 'brush', pts }));
    const middle = w[20];
    expect(middle).toBeCloseTo(styleWidth('brush', 2.4, 0.6, 1), 2); // spacing 1: no thinning
    expect(w[0]).toBeLessThan(middle * 0.5);
    expect(w[w.length - 1]).toBeLessThan(middle * 0.5);
    expect(w[TAPER_SAMPLES]).toBeLessThan(middle);
  });

  it('highlighter width stays the size', () => {
    expect(strokeWidths(stroke({ tool: 'highlighter', size: 16 }))).toEqual(new Array(12).fill(16));
  });
});
