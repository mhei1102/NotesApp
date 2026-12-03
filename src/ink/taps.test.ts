import { describe, expect, it } from 'vitest';
import { DOUBLE_MS, TapGestures, TapTracker, type Tap } from './taps';

function fingers(n: number, opts: { dur?: number; move?: number; pen?: boolean; veto?: boolean; t0?: number } = {}): Tap | null {
  const tr = new TapTracker();
  const t0 = opts.t0 ?? 1000;
  for (let i = 0; i < n; i++) tr.press(i, 100 + i * 60, 200, t0 + i * 10, opts.pen && i === n - 1);
  if (opts.move) tr.move(0, 100 + opts.move, 200);
  if (opts.veto) tr.veto();
  let out: Tap | null = null;
  for (let i = 0; i < n; i++) out = tr.release(i, t0 + (opts.dur ?? 120) + i * 5) ?? out;
  return out;
}

describe('tap classifier', () => {
  it('counts fingers', () => {
    expect(fingers(1)?.fingers).toBe(1);
    expect(fingers(2)?.fingers).toBe(2);
    expect(fingers(3)?.fingers).toBe(3);
  });
  it('movement of 10 px or more is a pan, not a tap', () => {
    expect(fingers(2, { move: 9 })).not.toBeNull();
    expect(fingers(2, { move: 10 })).toBeNull();
  });
  it('250 ms or longer is not a tap', () => {
    expect(fingers(2, { dur: 200 })).not.toBeNull();
    expect(fingers(2, { dur: 250 })).toBeNull();
  });
  it('never fires while a pen stroke is in progress', () => {
    expect(fingers(2, { pen: true })).toBeNull();
    expect(fingers(2, { veto: true })).toBeNull();
  });
  it('a cancelled touch spoils the tap', () => {
    const tr = new TapTracker();
    tr.press(1, 0, 0, 0); tr.press(2, 50, 0, 5);
    expect(tr.release(1, 50, true)).toBeNull();
    expect(tr.release(2, 60)).toBeNull();
  });
  it('a second finger that lands later still counts', () => {
    const tr = new TapTracker();
    tr.press(1, 0, 0, 0); tr.press(2, 50, 0, 80);
    tr.release(1, 120);
    expect(tr.release(2, 140)?.fingers).toBe(2);
  });
});

describe('tap actions', () => {
  const tap = (f: number, t: number, x = 100): Tap => ({ fingers: f, x, y: 100, t });
  const make = (taps = true, double = true) => new TapGestures({ taps: () => taps, double: () => double });
  it('two fingers undo after the double-tap window; three fingers redo at once', () => {
    const g = make();
    expect(g.tap(tap(2, 0))).toEqual([]);
    expect(g.flush(DOUBLE_MS - 1)).toEqual([]);
    expect(g.flush(DOUBLE_MS)).toEqual(['undo']);
    expect(g.tap(tap(3, 1000))).toEqual(['redo']);
  });
  it('two-finger double tap fits the width (no undo)', () => {
    const g = make();
    g.tap(tap(2, 0));
    expect(g.tap(tap(2, 200))).toEqual(['fit']);
    expect(g.flush(1000)).toEqual([]);
  });
  it('without double taps undo fires at once', () => {
    expect(make(true, false).tap(tap(2, 0))).toEqual(['undo']);
  });
  it('switched off: nothing', () => {
    const g = make(false, false);
    expect(g.tap(tap(2, 0))).toEqual([]);
    expect(g.tap(tap(3, 10))).toEqual([]);
  });
  it('one-finger double tap toggles zoom when close in time and place', () => {
    const g = make();
    expect(g.tap(tap(1, 0))).toEqual([]);
    expect(g.tap(tap(1, 200))).toEqual(['toggleZoom']);
    expect(g.tap(tap(1, 1000))).toEqual([]);
    expect(g.tap(tap(1, 1500))).toEqual([]); // too slow
    expect(g.tap(tap(1, 1600, 300))).toEqual([]); // too far
    g.reset();
    expect(g.tap(tap(1, 1700, 300))).toEqual([]);
  });
});
