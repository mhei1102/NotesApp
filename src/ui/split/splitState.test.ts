import { describe, expect, it } from 'vitest';
import { clampRatio, normalizeSplit, order, splitAxis, splitReducer, survivor, type SplitState } from './splitState';

const open = (): SplitState => splitReducer(null, { type: 'openBeside', current: 'a', other: 'b' })!;

describe('split view state', () => {
  it('opens beside: current left, new pane right and focused', () => {
    expect(open()).toEqual({ ids: ['a', 'b'], left: 0, focus: 1, ratio: 0.5 });
  });
  it('swaps sides without moving notebooks between slots', () => {
    const s = splitReducer({ ...open(), ratio: 0.6 }, { type: 'swap' })!;
    expect(s.ids).toEqual(['a', 'b']);
    expect(order(s)).toEqual([1, 0]);
    expect(s.ratio).toBeCloseTo(0.4);
    expect(s.focus).toBe(1);
  });
  it('focus, divider clamp and reset', () => {
    let s = splitReducer(open(), { type: 'focus', slot: 0 })!;
    expect(s.focus).toBe(0);
    expect(splitReducer(s, { type: 'focus', slot: 0 })).toBe(s);
    s = splitReducer(s, { type: 'ratio', ratio: 0.95 })!;
    expect(s.ratio).toBe(0.7);
    s = splitReducer(s, { type: 'ratio', ratio: 0.1 })!;
    expect(s.ratio).toBe(0.3);
    expect(splitReducer(s, { type: 'resetRatio' })!.ratio).toBe(0.5);
    expect(clampRatio(NaN)).toBe(0.5);
  });
  it('closing a pane leaves the other notebook', () => {
    const s = open();
    expect(survivor(s, 1)).toBe('a');
    expect(survivor(s, 0)).toBe('b');
    expect(splitReducer(s, { type: 'close', slot: 1 })).toBeNull();
  });
  it('routes: a notebook in the split takes focus; another one leaves split view', () => {
    const s = open();
    expect(splitReducer(s, { type: 'route', id: 'a' })!.focus).toBe(0);
    expect(splitReducer(s, { type: 'route', id: 'b' })).toBe(s);
    expect(splitReducer(s, { type: 'route', id: 'c' })).toBeNull();
    expect(splitReducer(s, { type: 'replace', id: 'c' })!.ids).toEqual(['a', 'c']);
  });
  it('same notebook twice', () => {
    const s = splitReducer(null, { type: 'openBeside', current: 'a', other: 'a' })!;
    expect(s.ids).toEqual(['a', 'a']);
    expect(splitReducer(s, { type: 'route', id: 'a' })).toBe(s);
    expect(survivor(s, 0)).toBe('a');
  });
  it('persists and repairs', () => {
    const s = { ...open(), ratio: 0.62, left: 1 as const };
    expect(normalizeSplit(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(normalizeSplit({ ids: ['a'], left: 0 })).toBeNull();
    expect(normalizeSplit(null)).toBeNull();
    expect(normalizeSplit({ ids: ['a', 'b'], left: 7, focus: 'x', ratio: 3 })).toEqual({ ids: ['a', 'b'], left: 0, focus: 0, ratio: 0.7 });
  });
  it('side by side only when wide and not portrait', () => {
    expect(splitAxis(1366, 1024)).toBe('row');
    expect(splitAxis(1024, 1366)).toBe('column');
    expect(splitAxis(800, 600)).toBe('column');
  });
});
