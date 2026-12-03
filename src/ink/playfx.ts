/**
 * Note playback: which items to dim or light up at a playhead time (pure), tap-to-seek mapping,
 * the "being written now" page, and a canvas wrapper that scales every alpha the drawing code sets.
 */
import { itemHit } from './items';
import type { Item, Page } from './types';

export type PlayMode = 'off' | 'dim' | 'spotlight';

/** Per-frame drawing effect: opacity multiplier and glow strength (0..1) per item. */
export interface ItemFx { alpha(it: Item): number; glow(it: Item): number }

export const DIM_ALPHA = 0.25;
/** Fade-in after the playhead passes an item (ms). */
export const RAMP_MS = 400;
export const SPOT_MS = 4000;

export function playFx(mode: PlayMode, clipId: string, t: number): ItemFx | null {
  if (mode === 'off') return null;
  const mine = (it: Item) => (it.rec && it.rec.clipId === clipId ? it.rec.t : null);
  if (mode === 'dim') {
    return {
      alpha(it) {
        const at = mine(it);
        if (at === null) return 1;
        const d = t - at;
        if (d < 0) return DIM_ALPHA;
        return d >= RAMP_MS ? 1 : DIM_ALPHA + (1 - DIM_ALPHA) * (d / RAMP_MS);
      },
      glow: () => 0,
    };
  }
  return {
    alpha: () => 1,
    glow(it) {
      const at = mine(it);
      if (at === null) return 0;
      const d = t - at;
      return d < 0 || d > SPOT_MS ? 0 : 1 - d / SPOT_MS;
    },
  };
}

/** Where a tap on a marked item seeks to: one second before it was written (ms), or null. */
export function seekTarget(items: readonly Item[], x: number, y: number, radius: number, clipId: string): number | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.rec?.clipId === clipId && itemHit(it, x, y, x, y, radius)) return Math.max(0, it.rec.t - 1000);
  }
  return null;
}

/** Index of the page holding the latest item written at or before `t` (null: none yet). */
export function pageAtTime(pages: readonly Page[], clipId: string, t: number): number | null {
  let best = -1, idx: number | null = null;
  pages.forEach((p, i) => {
    for (const it of p.items) {
      const r = it.rec;
      if (r && r.clipId === clipId && r.t <= t && r.t > best) { best = r.t; idx = i; }
    }
  });
  return idx;
}

/** Any item of this clip in these pages. */
export const hasMarks = (pages: readonly Page[], clipId: string) => pages.some((p) => p.items.some((it) => it.rec?.clipId === clipId));

/**
 * A view of `ctx` whose `globalAlpha` is scaled by `k` (drawing code sets absolute alphas, e.g. a
 * highlighter's 0.35). Only used while playback dims items; the plain context is used otherwise.
 */
export function alphaScaled(ctx: CanvasRenderingContext2D): { ctx: CanvasRenderingContext2D; set(k: number): void } {
  let k = 1;
  const fns = new Map<PropertyKey, unknown>();
  const proxy = new Proxy(ctx, {
    get(target, prop) {
      if (prop === 'globalAlpha') return target.globalAlpha / k;
      const v = Reflect.get(target, prop, target);
      if (typeof v !== 'function') return v;
      let f = fns.get(prop);
      if (!f) { f = (v as (...a: unknown[]) => unknown).bind(target); fns.set(prop, f); }
      return f;
    },
    set(target, prop, value) {
      if (prop === 'globalAlpha') { target.globalAlpha = (value as number) * k; return true; }
      return Reflect.set(target, prop, value, target);
    },
  });
  return { ctx: proxy, set(next) { const logical = ctx.globalAlpha / k; k = next; ctx.globalAlpha = logical * k; } };
}

/** Draws one item through `fx` (dimmed and/or glowing); plain items go straight to `draw`. */
export function fxDrawer(ctx: CanvasRenderingContext2D, fx: ItemFx, draw: (c: CanvasRenderingContext2D, it: Item, dark: boolean) => void) {
  const sc = alphaScaled(ctx);
  return (_c: CanvasRenderingContext2D, it: Item, dark: boolean): void => {
    const a = fx.alpha(it), g = fx.glow(it);
    if (a >= 1 && g <= 0) { draw(ctx, it, dark); return; }
    if (a <= 0) return;
    if (g > 0) glow(ctx, g, () => draw(ctx, it, dark));
    ctx.save();
    sc.set(a);
    draw(sc.ctx, it, dark);
    sc.set(1);
    ctx.restore();
  };
}

/**
 * Soft amber halo only: the item is drawn far off to the side and its shadow is thrown back onto
 * the page (shadow offsets are in device pixels, so the shift is done in device space too).
 */
function glow(ctx: CanvasRenderingContext2D, g: number, draw: () => void): void {
  const D = ctx.canvas.width * 2 + 1000;
  const m = ctx.getTransform();
  ctx.save();
  ctx.setTransform(m.a, m.b, m.c, m.d, m.e - D, m.f);
  ctx.shadowOffsetX = D;
  ctx.shadowOffsetY = 0;
  ctx.shadowColor = `rgba(255, 168, 24, ${Math.min(1, g).toFixed(3)})`;
  ctx.shadowBlur = Math.min(36, 8 * Math.max(1, Math.hypot(m.a, m.b)));
  draw();
  draw(); // twice: a thin pen line alone gives too faint a halo
  ctx.restore();
}
