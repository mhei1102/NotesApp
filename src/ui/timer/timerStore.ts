/** App-wide timer state (survives notebook / library switches and reloads via localStorage). */
import { useSyncExternalStore } from 'react';
import { initialTimer, normalizeTimer, timerReduce, timerTick, type TimerAction, type TimerEvent, type TimerState } from '../../timer/timer';

const KEY = 'notesapp.timer';
let state: TimerState = load();
const fns = new Set<() => void>();

function load(): TimerState {
  try { return normalizeTimer(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return initialTimer(); }
}
function set(next: TimerState): void {
  if (next === state) return;
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked: still works this session */ }
  fns.forEach((f) => f());
}

export const timer = {
  get: () => state,
  dispatch: (a: TimerAction, now = Date.now()) => set(timerReduce(state, a, now)),
  /** Advances the clock; returns what just ended. */
  tick(now = Date.now()): TimerEvent[] {
    const r = timerTick(state, now);
    set(r.s);
    return r.events;
  },
  subscribe(f: () => void) { fns.add(f); return () => { fns.delete(f); }; },
};

export const useTimer = (): TimerState => useSyncExternalStore(timer.subscribe, timer.get);
