import { describe, expect, it } from 'vitest';
import { fmtTime, focusLeft, initialTimer, normalizeTimer, running, timerLeft, timerReduce, timerTick, watchTime, type TimerAction, type TimerState } from './timer';

const MIN = 60_000;
const run = (s: TimerState, now: number, ...as: TimerAction[]) => as.reduce((x, a) => timerReduce(x, a, now), s);

describe('timer', () => {
  it('counts down from wall-clock time, even after the tab slept', () => {
    let s = run(initialTimer(), 0, { type: 'timerSet', ms: 5 * MIN }, { type: 'timerStart' });
    expect(timerLeft(s, 60_000)).toBe(4 * MIN);
    expect(timerTick(s, 4 * MIN).events).toEqual([]);
    const woke = timerTick(s, 3 * 3_600_000); // slept for hours
    expect(woke.events).toEqual(['timerEnd']);
    expect(woke.s.timer).toMatchObject({ endAt: null, leftMs: 0 });
    expect(running(woke.s)).toBe(false);
    s = run(initialTimer(), 0, { type: 'timerSet', ms: 10 * MIN }, { type: 'timerStart' });
    s = run(s, MIN, { type: 'timerPause' });
    expect(timerLeft(s, 50 * MIN)).toBe(9 * MIN); // paused: the clock does not run
    s = run(s, 50 * MIN, { type: 'timerStart' }, { type: 'timerAdd', ms: MIN });
    expect(timerLeft(s, 50 * MIN)).toBe(10 * MIN);
    s = run(s, 51 * MIN, { type: 'timerReset' });
    expect(timerLeft(s, 99 * MIN)).toBe(10 * MIN);
  });

  it('stopwatch keeps laps and survives pauses', () => {
    let s = run(initialTimer(), 1000, { type: 'watchStart' });
    s = run(s, 4000, { type: 'lap' });
    s = run(s, 6000, { type: 'watchPause' });
    s = run(s, 100_000, { type: 'watchStart' });
    s = run(s, 101_000, { type: 'lap' });
    expect(s.watch.laps).toEqual([3000, 6000]);
    expect(watchTime(s, 102_000)).toBe(7000);
    expect(run(s, 0, { type: 'watchReset' }).watch).toEqual({ startAt: null, accMs: 0, laps: [] });
  });

  it('focus intervals auto-advance work → break → work and finish after the last round', () => {
    let s = run(initialTimer(), 0, { type: 'focusSet', workMin: 25, breakMin: 5, rounds: 2 }, { type: 'focusStart' });
    let r = timerTick(s, 25 * MIN);
    expect(r.events).toEqual(['phaseEnd']);
    expect(r.s.focus).toMatchObject({ phase: 'break', round: 1 });
    expect(focusLeft(r.s, 27 * MIN)).toBe(3 * MIN);
    r = timerTick(r.s, 30 * MIN + 1);
    expect(r.s.focus).toMatchObject({ phase: 'work', round: 2 });
    r = timerTick(r.s, 55 * MIN);
    expect(r.events).toEqual(['focusDone']);
    expect(r.s.focus).toMatchObject({ done: true, endAt: null });
    // A tab that slept through everything catches up in one tick, phases kept on schedule.
    s = run(initialTimer(), 0, { type: 'focusSet', workMin: 10, breakMin: 2, rounds: 3 }, { type: 'focusStart' });
    const mid = timerTick(s, 23 * MIN);
    expect(mid.events).toEqual(['phaseEnd', 'phaseEnd', 'phaseEnd']);
    expect(mid.s.focus).toMatchObject({ phase: 'break', round: 2 });
    expect(focusLeft(mid.s, 23 * MIN)).toBe(1 * MIN);
    expect(timerTick(s, 999 * MIN).events.at(-1)).toBe('focusDone');
    // Start again after done: back to round 1.
    const again = run(timerTick(s, 999 * MIN).s, 1000 * MIN, { type: 'focusStart' });
    expect(again.focus).toMatchObject({ round: 1, phase: 'work', done: false });
  });

  it('formats time and repairs stored state', () => {
    expect(fmtTime(61_000)).toBe('1:01');
    expect(fmtTime(60_001)).toBe('1:01'); // counting down rounds up
    expect(fmtTime(60_999, false)).toBe('1:00');
    expect(fmtTime(3_600_000)).toBe('1:00:00');
    expect(normalizeTimer(null)).toEqual(initialTimer());
    expect(normalizeTimer({ mode: 'bogus', timer: { durationMs: 'x' } }).mode).toBe('timer');
    const s = run(initialTimer(), 0, { type: 'show' }, { type: 'timerSet', ms: MIN }, { type: 'timerStart' });
    expect(normalizeTimer(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});
