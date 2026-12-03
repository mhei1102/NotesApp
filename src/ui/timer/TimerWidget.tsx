/**
 * Floating timer / stopwatch / focus-interval widget, mounted once for the whole app. It ticks from
 * wall-clock timestamps, chimes at the end, shows the time in the page title, collapses to a chip.
 */
import { useEffect, useRef, useState } from 'react';
import { focusLeft, fmtTime, PRESETS_MIN, running, timerLeft, watchTime, type TimerMode, type TimerState } from '../../timer/timer';
import { BellIcon, ShrinkIcon, TimerIcon } from '../b12Icons';
import { CloseIcon } from '../navIcons';
import { matchShortcut } from '../shortcuts';
import { S } from '../strings';
import { chime, unlockChime } from './chime';
import { timer, useTimer } from './timerStore';

const MODES: TimerMode[] = ['timer', 'stopwatch', 'focus'];
const BASE_TITLE = typeof document !== 'undefined' ? document.title : '';

/** The number the widget shows now. */
function shown(s: TimerState, now: number): number {
  return s.mode === 'timer' ? timerLeft(s, now) : s.mode === 'stopwatch' ? watchTime(s, now) : focusLeft(s, now);
}
/** Title text: the timer, else the focus phase, else the stopwatch. */
const titleTime = (s: TimerState, now: number) =>
  s.timer.endAt !== null ? fmtTime(timerLeft(s, now)) : s.focus.endAt !== null ? fmtTime(focusLeft(s, now)) : fmtTime(watchTime(s, now), false);
const counting = (s: TimerState) => (s.mode === 'timer' ? s.timer.endAt !== null : s.mode === 'stopwatch' ? s.watch.startAt !== null : s.focus.endAt !== null);

/** Ticks (4×/s while something runs), chimes, keeps the title; also the show/hide shortcut. */
function useTicker(s: TimerState): number {
  const [now, setNow] = useState(Date.now());
  const on = running(s);
  useEffect(() => {
    const step = () => {
      const t = Date.now();
      const ev = timer.tick(t);
      if (ev.length && timer.get().chime) chime();
      setNow(t);
    };
    step();
    if (!on) return;
    const id = window.setInterval(step, 250);
    const vis = () => { if (!document.hidden) step(); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [on]);
  useEffect(() => {
    document.title = on ? `${titleTime(s, now)} · ${BASE_TITLE}` : BASE_TITLE;
  }, [on, s, now]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (matchShortcut(e)?.id === 'timer') { e.preventDefault(); timer.dispatch({ type: 'show' }); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return now;
}

function useDrag(box: React.RefObject<HTMLDivElement | null>) {
  return (e: React.PointerEvent) => {
    const el = box.current;
    if (!el || (e.target as HTMLElement).closest('button,input')) return;
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const at = (ev: PointerEvent) => ({
      x: Math.min(window.innerWidth - r.width - 4, Math.max(4, ev.clientX - dx)),
      y: Math.min(window.innerHeight - r.height - 4, Math.max(4, ev.clientY - dy)),
    });
    const move = (ev: PointerEvent) => { const p = at(ev); el.style.left = `${p.x}px`; el.style.top = `${p.y}px`; el.style.right = 'auto'; el.style.bottom = 'auto'; };
    const up = (ev: PointerEvent) => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); timer.dispatch({ type: 'move', pos: at(ev) }); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
}

export function TimerWidget() {
  const s = useTimer();
  const now = useTicker(s);
  const box = useRef<HTMLDivElement>(null);
  const drag = useDrag(box);
  const [custom, setCustom] = useState('');
  if (!s.visible) return null;
  const d = (a: Parameters<typeof timer.dispatch>[0]) => { unlockChime(); timer.dispatch(a); };
  const style = s.pos ? { left: s.pos.x, top: s.pos.y, right: 'auto', bottom: 'auto' } : undefined;
  const time = fmtTime(shown(s, now), s.mode !== 'stopwatch');
  const go = counting(s);
  const kind = s.mode === 'timer' ? 'timer' : s.mode === 'stopwatch' ? 'watch' : 'focus';
  const startStop = () => d({ type: `${kind}${go ? 'Pause' : 'Start'}` as 'timerStart' });

  if (s.collapsed) {
    return (
      <div ref={box} className="timer-chip" style={style} onPointerDown={drag}>
        <button type="button" className={go ? 'chip on' : 'chip'} aria-label={S.expand} onClick={() => timer.dispatch({ type: 'collapse', on: false })}>
          <TimerIcon /><span>{time}</span>
        </button>
      </div>
    );
  }
  return (
    <div ref={box} className="timer-box" style={style} role="dialog" aria-label={S.timer} onPointerDown={drag}>
      <div className="timer-head" aria-label={S.dragTimer}>
        <div className="segmented" role="tablist">
          {MODES.map((m) => <button key={m} type="button" role="tab" aria-selected={s.mode === m} onClick={() => d({ type: 'mode', mode: m })}>{S.timerModes[m]}</button>)}
        </div>
        <button type="button" className="btn" aria-label={S.chime} aria-pressed={s.chime} onClick={() => d({ type: 'chime', on: !s.chime })}><BellIcon off={!s.chime} /></button>
        <button type="button" className="btn" aria-label={S.collapse} onClick={() => d({ type: 'collapse', on: true })}><ShrinkIcon /></button>
        <button type="button" className="btn" aria-label={S.close} onClick={() => d({ type: 'show', on: false })}><CloseIcon /></button>
      </div>
      {s.mode === 'focus' && <div className="timer-phase">{s.focus.phase === 'work' ? S.work : S.rest} · {s.focus.round}/{s.focus.rounds}</div>}
      <div className={go ? 'timer-time on' : 'timer-time'} role="timer">{s.mode === 'timer' && !go && s.timer.leftMs === 0 ? S.timesUp : time}</div>
      {s.mode === 'timer' && !go && (
        <div className="timer-presets">
          {PRESETS_MIN.map((m) => <button key={m} type="button" className="chip" onClick={() => d({ type: 'timerSet', ms: m * 60_000 })}>{m}</button>)}
          <form onSubmit={(e) => { e.preventDefault(); const m = Number(custom); if (m > 0) d({ type: 'timerSet', ms: m * 60_000 }); setCustom(''); }}>
            <input className="text-field timer-custom" inputMode="decimal" placeholder={S.custom} aria-label={`${S.custom} ${S.minutes}`} value={custom} onChange={(e) => setCustom(e.target.value)} />
          </form>
        </div>
      )}
      {s.mode === 'focus' && !go && (
        <div className="timer-presets">
          {([['workMin', S.work, s.focus.workMin], ['breakMin', S.rest, s.focus.breakMin], ['rounds', S.rounds, s.focus.rounds]] as const).map(([k, label, v]) => (
            <label key={k} className="timer-field"><span>{label}</span>
              <input className="text-field" type="number" min={1} value={v} onChange={(e) => d({ type: 'focusSet', [k]: Number(e.target.value) })} /></label>
          ))}
        </div>
      )}
      <div className="timer-actions">
        <button type="button" className="pill primary" onClick={startStop}>{go ? S.pause : S.start}</button>
        {s.mode === 'timer' && <button type="button" className="pill" onClick={() => d({ type: 'timerAdd', ms: 60_000 })}>{S.plusMin}</button>}
        {s.mode === 'stopwatch' && go && <button type="button" className="pill" onClick={() => d({ type: 'lap' })}>{S.lap}</button>}
        <button type="button" className="pill" onClick={() => d({ type: `${kind}Reset` as 'timerReset' })}>{S.resetTimer}</button>
      </div>
      {s.mode === 'stopwatch' && s.watch.laps.length > 0 && (
        <ol className="timer-laps">
          {s.watch.laps.map((t, i) => <li key={i}><span>{i + 1}</span><span>{fmtTime(t - (s.watch.laps[i - 1] ?? 0), false)}</span><span>{fmtTime(t, false)}</span></li>).reverse()}
        </ol>
      )}
    </div>
  );
}
