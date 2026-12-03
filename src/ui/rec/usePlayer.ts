/**
 * Clip player: one audio element, playhead at ≤10 updates a second, note playback (dim / spotlight)
 * pushed to the engine as a per-frame effect, "follow" scrolling and tap-to-seek.
 */
import { useEffect, useRef, useState } from 'react';
import { pageAtTime, playFx, type Engine, type PlayMode } from '../../ink';
import type { Clip } from '../../model/media';
import type { Store } from '../../store';
import { isTyping } from '../shortcuts';
import { usePane } from '../split/pane';

export const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export interface PlayerState { clip: Clip; playing: boolean; t: number; total: number; rate: number; mode: PlayMode; follow: boolean }

export function usePlayer(store: Store, engine: Engine | null) {
  const pane = usePane();
  const [st, setSt] = useState<PlayerState | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const live = useRef(st);
  live.current = st;
  const followed = useRef<number | null>(null);

  const release = () => {
    audio.current?.pause();
    if (url.current) URL.revokeObjectURL(url.current);
    audio.current = null; url.current = null;
  };

  const open = async (clip: Clip, autoplay = true) => {
    release();
    const asset = await store.repo.asset(clip.assetId);
    if (!asset) return;
    const a = new Audio();
    url.current = URL.createObjectURL(asset.blob);
    a.src = url.current;
    a.preload = 'auto';
    // Recorded WebM has no duration until the end is found: jump far, then back.
    a.addEventListener('loadedmetadata', () => {
      if (a.duration === Infinity) { const back = () => { a.removeEventListener('durationchange', back); a.currentTime = 0; }; a.addEventListener('durationchange', back); a.currentTime = 1e9; }
    });
    a.addEventListener('ended', () => setSt((s) => s && { ...s, playing: false }));
    a.addEventListener('pause', () => setSt((s) => s && { ...s, playing: false }));
    a.addEventListener('play', () => setSt((s) => s && { ...s, playing: true }));
    audio.current = a;
    followed.current = null;
    setSt((s) => ({ clip, playing: false, t: 0, total: clip.durationMs, rate: s?.rate ?? 1, mode: s?.mode ?? 'dim', follow: s?.follow ?? true }));
    a.playbackRate = live.current?.rate ?? 1;
    if (autoplay) void a.play().catch(() => undefined);
  };

  const seek = (ms: number, play = false) => {
    const a = audio.current, s = live.current;
    if (!a || !s) return;
    const t = Math.max(0, Math.min(s.total || ms, ms));
    a.currentTime = t / 1000;
    setSt({ ...s, t });
    if (play) void a.play().catch(() => undefined);
  };

  // Playhead: 10 updates a second while playing.
  useEffect(() => {
    if (!st?.playing) return;
    const id = window.setInterval(() => {
      const a = audio.current;
      if (a) setSt((s) => s && { ...s, t: a.currentTime * 1000 });
    }, 100);
    return () => window.clearInterval(id);
  }, [st?.playing]);

  // Note playback effect + follow, from the (≤10 Hz) playhead.
  const clipId = st?.clip.id, t = st?.t ?? 0, mode = st?.mode ?? 'off', follow = st?.follow;
  useEffect(() => {
    if (!engine) return;
    engine.setPlayFx(clipId ? playFx(mode, clipId, t) : null);
    if (!clipId || !follow) return;
    const pi = pageAtTime(engine.pages(), clipId, t);
    if (pi !== null && pi !== followed.current) { followed.current = pi; engine.scrollToPage(pi); }
  }, [engine, clipId, t, mode, follow]);

  // Tap a marked item: back one second before it was written, and play.
  useEffect(() => {
    if (!engine) return;
    engine.setSeek(clipId ?? null, (ms) => seek(ms, true));
    return () => engine.setSeek(null);
  }, [engine, clipId]);

  // Space toggles play / pause when no field is focused.
  useEffect(() => {
    if (!clipId) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== ' ' || isTyping(e.target) || e.metaKey || e.ctrlKey || !pane.active()) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [clipId]);

  useEffect(() => () => { release(); engine?.setPlayFx(null); }, [engine]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => undefined); else a.pause();
  };

  return {
    st, open, seek, toggle,
    skip: (d: number) => { const s = live.current; if (s) seek(s.t + d); },
    setRate: (rate: number) => { if (audio.current) audio.current.playbackRate = rate; setSt((s) => s && { ...s, rate }); },
    setMode: (m: PlayMode) => setSt((s) => s && { ...s, mode: m }),
    setFollow: (f: boolean) => { followed.current = null; setSt((s) => s && { ...s, follow: f }); },
    close: () => { release(); setSt(null); engine?.setPlayFx(null); },
  };
}
