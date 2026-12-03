/**
 * Timer, stopwatch and focus intervals as one pure state with wall-clock end times, so a sleeping
 * tab (or a reload) never drifts: everything is computed from `now` when asked.
 */
export type TimerMode = 'timer' | 'stopwatch' | 'focus';
export type Phase = 'work' | 'break';

export interface TimerState {
  mode: TimerMode;
  visible: boolean;
  collapsed: boolean;
  chime: boolean;
  pos: { x: number; y: number } | null;
  timer: { durationMs: number; endAt: number | null; leftMs: number };
  watch: { startAt: number | null; accMs: number; laps: number[] };
  focus: { workMin: number; breakMin: number; rounds: number; round: number; phase: Phase; endAt: number | null; leftMs: number; done: boolean };
}

export type TimerAction =
  | { type: 'show'; on?: boolean } | { type: 'mode'; mode: TimerMode } | { type: 'collapse'; on: boolean }
  | { type: 'chime'; on: boolean } | { type: 'move'; pos: { x: number; y: number } }
  | { type: 'timerSet'; ms: number } | { type: 'timerStart' } | { type: 'timerPause' } | { type: 'timerReset' } | { type: 'timerAdd'; ms: number }
  | { type: 'watchStart' } | { type: 'watchPause' } | { type: 'watchReset' } | { type: 'lap' }
  | { type: 'focusSet'; workMin?: number; breakMin?: number; rounds?: number } | { type: 'focusStart' } | { type: 'focusPause' } | { type: 'focusReset' };

export type TimerEvent = 'timerEnd' | 'phaseEnd' | 'focusDone';

const MIN = 60_000;
export const PRESETS_MIN = [5, 10, 25, 45];

export const initialTimer = (): TimerState => ({
  mode: 'timer', visible: false, collapsed: false, chime: true, pos: null,
  timer: { durationMs: 25 * MIN, endAt: null, leftMs: 25 * MIN },
  watch: { startAt: null, accMs: 0, laps: [] },
  focus: { workMin: 25, breakMin: 5, rounds: 4, round: 1, phase: 'work', endAt: null, leftMs: 25 * MIN, done: false },
});

export const timerLeft = (s: TimerState, now: number) => (s.timer.endAt === null ? s.timer.leftMs : Math.max(0, s.timer.endAt - now));
export const watchTime = (s: TimerState, now: number) => s.watch.accMs + (s.watch.startAt === null ? 0 : Math.max(0, now - s.watch.startAt));
export const focusLeft = (s: TimerState, now: number) => (s.focus.endAt === null ? s.focus.leftMs : Math.max(0, s.focus.endAt - now));
const phaseMs = (f: TimerState['focus'], p: Phase) => (p === 'work' ? f.workMin : f.breakMin) * MIN;

/** Something is counting (page title shows the time). */
export const running = (s: TimerState) => s.timer.endAt !== null || s.watch.startAt !== null || s.focus.endAt !== null;

export function timerReduce(s: TimerState, a: TimerAction, now: number): TimerState {
  const t = s.timer, w = s.watch, f = s.focus;
  switch (a.type) {
    case 'show': return { ...s, visible: a.on ?? !s.visible };
    case 'mode': return { ...s, mode: a.mode };
    case 'collapse': return { ...s, collapsed: a.on };
    case 'chime': return { ...s, chime: a.on };
    case 'move': return { ...s, pos: a.pos };
    case 'timerSet': { const ms = Math.max(1000, a.ms); return { ...s, timer: { durationMs: ms, endAt: null, leftMs: ms } }; }
    case 'timerStart': {
      if (t.endAt !== null) return s;
      const left = t.leftMs > 0 ? t.leftMs : t.durationMs;
      return { ...s, timer: { ...t, endAt: now + left, leftMs: left } };
    }
    case 'timerPause': return t.endAt === null ? s : { ...s, timer: { ...t, endAt: null, leftMs: timerLeft(s, now) } };
    case 'timerReset': return { ...s, timer: { ...t, endAt: null, leftMs: t.durationMs } };
    case 'timerAdd':
      return t.endAt !== null ? { ...s, timer: { ...t, endAt: Math.max(now, t.endAt) + a.ms } } : { ...s, timer: { ...t, leftMs: t.leftMs + a.ms } };
    case 'watchStart': return w.startAt !== null ? s : { ...s, watch: { ...w, startAt: now } };
    case 'watchPause': return w.startAt === null ? s : { ...s, watch: { ...w, startAt: null, accMs: watchTime(s, now) } };
    case 'watchReset': return { ...s, watch: { startAt: null, accMs: 0, laps: [] } };
    case 'lap': return { ...s, watch: { ...w, laps: [...w.laps, watchTime(s, now)] } };
    case 'focusSet': {
      const nf = { ...f, workMin: clamp(a.workMin ?? f.workMin, 1, 180), breakMin: clamp(a.breakMin ?? f.breakMin, 1, 60), rounds: clamp(a.rounds ?? f.rounds, 1, 12) };
      return { ...s, focus: { ...nf, round: 1, phase: 'work', endAt: null, leftMs: nf.workMin * MIN, done: false } };
    }
    case 'focusStart': {
      if (f.endAt !== null) return s;
      const base = f.done ? { ...f, round: 1, phase: 'work' as Phase, leftMs: f.workMin * MIN, done: false } : f;
      return { ...s, focus: { ...base, endAt: now + base.leftMs } };
    }
    case 'focusPause': return f.endAt === null ? s : { ...s, focus: { ...f, endAt: null, leftMs: focusLeft(s, now) } };
    case 'focusReset': return { ...s, focus: { ...f, round: 1, phase: 'work', endAt: null, leftMs: f.workMin * MIN, done: false } };
  }
}

/** Advances to `now`: ends the timer, moves focus phases on (several, if the tab slept). */
export function timerTick(s: TimerState, now: number): { s: TimerState; events: TimerEvent[] } {
  const events: TimerEvent[] = [];
  let out = s;
  if (s.timer.endAt !== null && s.timer.endAt <= now) {
    out = { ...out, timer: { ...s.timer, endAt: null, leftMs: 0 } };
    events.push('timerEnd');
  }
  let f = out.focus;
  let guard = 0;
  while (f.endAt !== null && f.endAt <= now && guard++ < 100) {
    if (f.phase === 'work' && f.round >= f.rounds) { f = { ...f, endAt: null, leftMs: 0, done: true }; events.push('focusDone'); break; }
    const phase: Phase = f.phase === 'work' ? 'break' : 'work';
    const round = phase === 'work' ? f.round + 1 : f.round;
    const next = { ...f, phase, round };
    f = { ...next, endAt: f.endAt + phaseMs(next, phase), leftMs: phaseMs(next, phase) };
    events.push('phaseEnd');
  }
  if (f !== out.focus) out = { ...out, focus: f };
  return { s: out, events };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v) || lo));

/** m:ss, or h:mm:ss from an hour. Rounds up so a running timer never shows 0:00 early. */
export function fmtTime(ms: number, up = true): string {
  const total = up ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Stored state with any missing / bad parts replaced (old or hand-edited storage). */
export function normalizeTimer(raw: unknown): TimerState {
  const d = initialTimer();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<TimerState>;
  const ok = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const t = r.timer, w = r.watch, f = r.focus;
  return {
    mode: r.mode === 'stopwatch' || r.mode === 'focus' ? r.mode : 'timer',
    visible: !!r.visible, collapsed: !!r.collapsed, chime: r.chime !== false,
    pos: r.pos && ok(r.pos.x) && ok(r.pos.y) ? r.pos : null,
    timer: t && ok(t.durationMs) && ok(t.leftMs) ? { durationMs: t.durationMs, leftMs: t.leftMs, endAt: ok(t.endAt) ? t.endAt : null } : d.timer,
    watch: w && ok(w.accMs) && Array.isArray(w.laps) ? { accMs: w.accMs, laps: w.laps.filter(ok), startAt: ok(w.startAt) ? w.startAt : null } : d.watch,
    focus: f && ok(f.workMin) && ok(f.breakMin) && ok(f.rounds) && ok(f.round) && ok(f.leftMs)
      ? { ...f, phase: f.phase === 'break' ? 'break' : 'work', endAt: ok(f.endAt) ? f.endAt : null, done: !!f.done } : d.focus,
  };
}
