/** Pen settings maths (0 / default = identity), dash phases and pencil grain. */
import { describe, expect, it } from 'vitest';
import { dashArray, dashOffsets, segmentLength } from './dash';
import { catchUp, stabilizeWeight, strokeFields } from './inktool';
import { grainMask, grainOffset, grainValue, TILE } from './pencil';
import { strokeWidths } from './pen';
import { pencilLevels, tunedWidths } from './tuned';
import type { Stroke } from './types';
import { DEFAULT_INK } from './ctx';
import { mapPressure, pencilDensity, pencilLevel, pencilWidth, taperAt } from './width';

const pts = (n: number) => Array.from({ length: n }, (_, i) => [i * 7, Math.sin(i / 3) * 20, 0.2 + 0.6 * ((i * 37) % 11) / 10]).flat();
const pen = (extra: Partial<Stroke> = {}): Stroke => ({ type: 'stroke', id: 'k', tool: 'pen', color: '#000', size: 2, pts: pts(30), ...extra });

describe('pressure sensitivity', () => {
  it('100% is the identity; 0% is flat', () => {
    for (const p of [0, 0.13, 0.5, 0.9, 1]) {
      expect(mapPressure(p, 1)).toBeCloseTo(p, 12);
      expect(mapPressure(p, 0)).toBe(0.5);
    }
  });
  it('a stroke stored with pressure 1 widths like the default fountain', () => {
    expect(tunedWidths(pen({ pressure: 1 }))).toEqual(strokeWidths(pen()));
  });
  it('0% gives a constant ball width', () => {
    const w = tunedWidths(pen({ style: 'ball', pressure: 0 }));
    expect(Math.max(...w) - Math.min(...w)).toBeLessThan(1e-9);
  });
});

describe('tip sharpness', () => {
  it('0 does nothing; higher tapers more samples', () => {
    expect(taperAt(0, 0)).toBe(1);
    expect(taperAt(3, 1)).toBeLessThan(taperAt(3, 0.3));
    expect(taperAt(50, 1)).toBe(1);
  });
  it('brush at its default sharpness equals the stock brush', () => {
    expect(tunedWidths(pen({ style: 'brush', taper: 0.5 }))).toEqual(strokeWidths(pen({ style: 'brush' })));
  });
});

describe('stored fields', () => {
  it('default settings add nothing', () => {
    expect(strokeFields('pen', 'fountain', 'standard', 0.3, DEFAULT_INK)).toEqual({});
    expect(strokeFields('pen', 'ball', 'standard', 0.3, DEFAULT_INK)).toEqual({ style: 'ball' });
    expect(strokeFields('pen', 'ball', 'standard', 0.3, { ...DEFAULT_INK, dash: 'dotted' })).toEqual({ style: 'ball', dash: 'dotted' });
  });
  it('stabilisation 0 = no smoothing', () => {
    expect(stabilizeWeight(0)).toBe(1);
    expect(stabilizeWeight(1)).toBeCloseTo(0.2, 12);
  });
  it('pen-up eases into the tip and ends exactly on it', () => {
    const pts = catchUp(0, 0, 10, 0, 0.5, 0.4, 0.5);
    expect(pts.slice(-3)).toEqual([10, 0, 0.4]);
    expect(pts[0]).toBe(5);
    expect(catchUp(10, 0, 10, 0, 0.5, 0.4, 0.5)).toEqual([10, 0, 0.4]);
  });
});

describe('dashes', () => {
  it('phases accumulate the path length', () => {
    const p = pts(12);
    const o = dashOffsets(p);
    expect(o.length).toBe(12);
    expect(o[0]).toBe(0);
    for (let k = 1; k < o.length; k++) expect(o[k] - o[k - 1]).toBeCloseTo(segmentLength(p, k - 1), 9);
    // A straight line: total ≈ distance from the first point to the last midpoint.
    const line = [0, 0, 0.5, 10, 0, 0.5, 20, 0, 0.5, 30, 0, 0.5];
    expect(dashOffsets(line)[3]).toBeCloseTo(25, 6);
  });
  it('patterns scale with width', () => {
    expect(dashArray('dashed', 4)[0]).toBeGreaterThan(dashArray('dashed', 1)[0]);
    expect(dashArray('dotted', 2)[0]).toBeLessThan(0.01);
  });
});

describe('pencil', () => {
  it('grain is deterministic and levels are nested', () => {
    expect(grainValue(5, 9)).toBe(grainValue(5 + TILE, 9 - TILE));
    expect(grainOffset('abc')).toEqual(grainOffset('abc'));
    expect(grainOffset('abc')).not.toEqual(grainOffset('abd'));
    const a = grainMask(2), b = grainMask(5);
    for (let i = 0; i < a.length; i++) if (a[i]) expect(b[i]).toBe(1);
    expect(b.reduce((s, v) => s + v, 0)).toBeGreaterThan(a.reduce((s, v) => s + v, 0));
  });
  it('pressure darkens more than it widens; soft is wider and darker', () => {
    const wr = pencilWidth('standard', 2, 1) / pencilWidth('standard', 2, 0.1);
    const dr = pencilDensity('standard', 1) / pencilDensity('standard', 0.1);
    expect(dr).toBeGreaterThan(wr);
    expect(pencilWidth('soft', 2, 0.5)).toBeGreaterThan(pencilWidth('hard', 2, 0.5));
    expect(pencilDensity('soft', 0.5)).toBeGreaterThan(pencilDensity('hard', 0.5));
    expect(pencilLevel('soft', 1)).toBeGreaterThanOrEqual(pencilLevel('hard', 1));
  });
  it('levels per sample are stable for the same stroke', () => {
    const s = pen({ tool: 'pencil' });
    expect(pencilLevels(s)).toEqual(pencilLevels({ ...s }));
  });
});
