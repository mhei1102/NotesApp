/**
 * The notebook's recorder: start / pause / stop, item stamping in the engine while recording,
 * and saving on page hide, notebook switch and tab close.
 */
import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../../ink';
import type { Clip } from '../../model/media';
import { browserEnv } from '../../rec/mime';
import { Recorder, type RecError, type RecState } from '../../rec/recorder';
import { finishClip, putChunk } from '../../store/clips';
import type { Store } from '../../store';
import { S } from '../strings';

export const recErrorText = (e: RecError) =>
  e === 'insecure' ? S.recInsecure : e === 'unsupported' ? S.recUnsupported : e === 'denied' ? S.recDenied : S.recFailed;

export function useRec(store: Store, nbId: string, engine: Engine | null, notice: (s: string) => void, onSaved: (c: Clip) => void) {
  const [state, setState] = useState<RecState>('idle');
  const cb = useRef({ notice, onSaved });
  cb.current = { notice, onSaved };
  const rec = useRef<Recorder | null>(null);
  if (!rec.current) {
    const b = store.repo.b;
    rec.current = new Recorder({ env: browserEnv(), putChunk: (c) => putChunk(b, c), finish: (m) => finishClip(b, m) });
  }
  const r = rec.current;

  useEffect(() => {
    r.onChange = () => setState(r.state);
    return () => { r.onChange = null; };
  }, [r]);

  // Items committed while recording carry the clip time (one stamp per finished item, never per point).
  useEffect(() => {
    if (!engine) return;
    const on = state === 'recording' || state === 'paused';
    engine.setRecMark(on ? () => (r.clipId ? { clipId: r.clipId, t: Math.round(r.clipTime()) } : null) : null);
  }, [engine, state, r]);

  const stop = async () => {
    const clip = await r.stop();
    if (clip) { cb.current.onSaved(clip); cb.current.notice(S.recSaved); }
  };

  // Leaving: page hidden saves the data so far; tab close / notebook switch stops and saves.
  useEffect(() => {
    const vis = () => { if (document.visibilityState === 'hidden') r.flushNow(); };
    const hide = () => { r.flushNow(); void r.stop(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pagehide', hide);
      void r.stop();
    };
  }, [r]);

  const start = async () => {
    const err = await r.start(nbId, S.clipName(Date.now()));
    if (err) cb.current.notice(recErrorText(err));
  };

  return {
    state, recorder: r,
    toggle: () => (r.active ? void stop() : r.state === 'idle' ? void start() : undefined),
    stop: () => void stop(),
    pause: () => r.pause(),
    resume: () => r.resume(),
  };
}
