/**
 * Recording and note playback inside the engine: stamping items at commit time while recording,
 * the per-frame playback effect, and tap-to-seek (finger tap, or a pen tap with the lasso).
 */
import type { Ctx, Gesture } from './ctx';
import { pageAt } from './layout';
import { seekTarget, type ItemFx } from './playfx';
import type { Item, RecMark } from './types';
import { toPage } from './view';

export interface B12Api {
  /** While recording: the mark for an item committed now (clip id + clip time); null stops stamping. */
  setRecMark(mark: (() => RecMark | null) | null): void;
  /** Playback effect for the next frames (null = normal drawing). */
  setPlayFx(fx: ItemFx | null): void;
  /** A clip is loaded: taps on its items call `seek` with the time to jump to (null = off). */
  setSeek(clipId: string | null, seek?: (t: number) => void): void;
}

const TAP_MS = 350, TAP_PX = 8;

export function createB12(c: Ctx, tool: () => string) {
  let seek: { clipId: string; fn: (t: number) => void } | null = null;

  function seekAt(x: number, y: number): boolean {
    if (!seek) return false;
    const [wx, wy] = toPage(c.s.view, x, y);
    const pi = pageAt(c.s.layout, wx, wy);
    if (pi < 0) return false;
    const r = c.s.layout.rects[pi];
    const t = seekTarget(c.s.pages[pi].items, wx - r.x, wy - r.y, 8 / c.s.view.scale, seek.clipId);
    if (t === null) return false;
    seek.fn(t);
    return true;
  }

  const hooks = {
    /** Finger tap. */
    tap: (x: number, y: number) => seekAt(x, y),
    /** Pen down with the lasso while a clip is loaded: a quick tap on a marked item seeks too. */
    wrap(g: Gesture | null, x: number, y: number): Gesture | null {
      if (!g || !seek || tool() !== 'lasso') return g;
      const t0 = performance.now();
      let still = true;
      return {
        move(samples, predicted) {
          const n = samples.length;
          if (still && n >= 3 && Math.hypot(samples[n - 3] - x, samples[n - 2] - y) > TAP_PX) still = false;
          g.move(samples, predicted);
        },
        end() {
          g.end();
          if (still && performance.now() - t0 < TAP_MS) seekAt(x, y);
        },
        redraw: () => g.redraw?.(),
      };
    },
  };

  const api: B12Api = {
    setRecMark(mark) {
      c.history.stamp = mark ? (it: Item) => { const m = mark(); if (m) it.rec = m; } : null;
    },
    setPlayFx(fx) { c.s.fx = fx; c.scheduleRender(); },
    setSeek(clipId, fn) { seek = clipId && fn ? { clipId, fn } : null; },
  };
  return { api, hooks };
}
