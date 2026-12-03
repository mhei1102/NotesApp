/** Floating recording pill: elapsed time, level meter, pause / resume, stop, clip list. */
import { useEffect, useRef } from 'react';
import type { Recorder } from '../../rec/recorder';
import { fmtTime } from '../../timer/timer';
import { ClipsIcon, PauseIcon, StopIcon, MicIcon } from '../b12Icons';
import { S } from '../strings';

/** Drives the meter bar and the clock text directly (no React state per frame). */
function useMeter(r: Recorder, bar: React.RefObject<HTMLSpanElement | null>, clock: React.RefObject<HTMLSpanElement | null>) {
  useEffect(() => {
    let ac: AudioContext | null = null, an: AnalyserNode | null = null, raf = 0;
    const buf = new Uint8Array(256);
    try {
      if (r.stream && typeof AudioContext !== 'undefined') {
        ac = new AudioContext();
        an = ac.createAnalyser();
        an.fftSize = 256;
        ac.createMediaStreamSource(r.stream).connect(an);
      }
    } catch { ac = null; an = null; }
    const loop = () => {
      raf = 0;
      if (document.hidden) return; // resumed by visibilitychange
      let level = 0;
      if (an && r.state === 'recording') {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
        level = Math.min(1, Math.sqrt(sum / buf.length) * 4);
      }
      if (bar.current) bar.current.style.transform = `scaleX(${level.toFixed(3)})`;
      raf = requestAnimationFrame(loop);
    };
    const tick = () => { if (clock.current) clock.current.textContent = fmtTime(r.clipTime(), false); };
    const vis = () => { if (!document.hidden && !raf) raf = requestAnimationFrame(loop); };
    tick();
    const timer = window.setInterval(tick, 250);
    raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', vis);
      void ac?.close().catch(() => undefined);
    };
  }, [r, bar, clock]);
}

export function RecPill({ r, paused, onPause, onResume, onStop, onList }: {
  r: Recorder; paused: boolean; onPause(): void; onResume(): void; onStop(): void; onList(): void;
}) {
  const bar = useRef<HTMLSpanElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  useMeter(r, bar, clock);
  return (
    <div className="rec-pill" role="status" aria-label={S.record}>
      <span className={paused ? 'rec-dot paused' : 'rec-dot'} aria-hidden="true" />
      <span ref={clock} className="rec-clock">0:00</span>
      <span className="rec-meter" aria-hidden="true"><span ref={bar} /></span>
      <button type="button" className="btn" aria-label={paused ? S.resumeRec : S.pauseRec} onClick={paused ? onResume : onPause}>
        {paused ? <MicIcon /> : <PauseIcon />}
      </button>
      <button type="button" className="btn rec-stop" aria-label={S.stopRec} onClick={onStop}><StopIcon /></button>
      <button type="button" className="btn" aria-label={S.recordings} onClick={onList}><ClipsIcon /></button>
    </div>
  );
}
