/** Scroll modes and page turning: pure maths (no DOM), used by the engine's view constraint. */
import type { Dir, Layout, PageRect, Rect } from './layout';
import { MAX_SCALE, MIN_SCALE } from './types';
import { DEFAULT_INSETS, type Insets, type View } from './view';

export type ScrollMode = 'vertical' | 'horizontal' | 'vpaged' | 'hpaged';
export const SCROLL_MODES: readonly ScrollMode[] = ['vertical', 'horizontal', 'vpaged', 'hpaged'];

export const dirOf = (m: ScrollMode): Dir => (m === 'horizontal' || m === 'hpaged' ? 'h' : 'v');
export const isPaged = (m: ScrollMode) => m === 'vpaged' || m === 'hpaged';
export const asScrollMode = (v: unknown): ScrollMode | null => (SCROLL_MODES.includes(v as ScrollMode) ? (v as ScrollMode) : null);
/** Meta key of a notebook's scroll mode (travels with the notebook in backups). */
export const scrollKey = (notebookId: string) => `scroll:${notebookId}`;

/** Bounds the view may show in paged mode: page `i` (plus the add strip on the last page). */
export function pageBounds(l: Layout, i: number, withStrip = true): Rect {
  const r = l.rects[Math.max(0, Math.min(i, l.rects.length - 1))];
  const b = { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h };
  if (withStrip && l.hasStrip && i >= l.rects.length - 1) {
    const s = l.strip;
    return { x0: Math.min(b.x0, s.x), y0: Math.min(b.y0, s.y), x1: Math.max(b.x1, s.x + s.w), y1: Math.max(b.y1, s.y + s.h) };
  }
  return b;
}

/** Whole page `r` fitted and centred in the viewport (inside the insets). */
export function fitPage(vw: number, vh: number, r: PageRect, ins: Insets = DEFAULT_INSETS): View {
  const aw = Math.max(1, vw - ins.side * 2), ah = Math.max(1, vh - ins.top - ins.bottom);
  const scale = Math.min(MAX_SCALE, Math.max(0.05, Math.min(aw / r.w, ah / r.h)));
  return {
    scale,
    tx: ins.side + (aw - r.w * scale) / 2 - r.x * scale,
    ty: ins.top + (ah - r.h * scale) / 2 - r.y * scale,
  };
}

/** Start of a continuous view on page `r`: its leading edge at the inset, same zoom. */
export function startOf(v: View, r: PageRect, dir: Dir, ins: Insets = DEFAULT_INSETS): View {
  return dir === 'v' ? { ...v, ty: ins.top - r.y * v.scale } : { ...v, tx: ins.side - r.x * v.scale };
}

/** Screen px of overscroll (past the page edge) needed to turn the page. */
export const turnThreshold = (axisPx: number) => Math.max(48, axisPx * 0.12);

/**
 * Page step after a pull past the page edge: `pull` is the overscroll in screen px along the
 * stacking axis (positive: content dragged right / down, i.e. towards the previous page).
 */
export function turnStep(pull: number, axisPx: number, index: number, count: number): -1 | 0 | 1 {
  const th = turnThreshold(axisPx);
  if (pull > th && index > 0) return -1;
  if (pull < -th && index < count - 1) return 1;
  return 0;
}

/** Overscroll of `wanted` beyond `allowed` (screen px along the axis of `dir`). */
export const overscroll = (wanted: View, allowed: View, dir: Dir) => (dir === 'h' ? wanted.tx - allowed.tx : wanted.ty - allowed.ty);

/** Lowest zoom: paged = the fitted page; board = ~8000 units across; else the normal minimum. */
export function minScaleFor(kind: 'paged' | 'board' | 'cont', vw: number, fitScale = MIN_SCALE): number {
  if (kind === 'board') return Math.min(MIN_SCALE, Math.max(0.02, vw / 8000));
  if (kind === 'paged') return Math.min(fitScale, MAX_SCALE);
  return MIN_SCALE;
}

export type PageKey = 'up' | 'down' | 'left' | 'right' | 'pageUp' | 'pageDown' | 'space' | 'shiftSpace';

/**
 * What a key does in mode `m`: scroll by (dx, dy) screen px, or turn by `turn` pages (paged modes;
 * arrows across the stacking direction scroll). `fits`: the page fits along the stacking axis.
 */
export function keyAction(m: ScrollMode, k: PageKey, vw: number, vh: number, fits: boolean): { turn: -1 | 1 } | { dx: number; dy: number } {
  const h = dirOf(m) === 'h', line = 80;
  const page = Math.max(200, (h ? vw : vh) * 0.85);
  const fwd = k === 'pageDown' || k === 'space' || (h ? k === 'right' : k === 'down');
  const back = k === 'pageUp' || k === 'shiftSpace' || (h ? k === 'left' : k === 'up');
  const big = k === 'pageDown' || k === 'pageUp' || k === 'space' || k === 'shiftSpace';
  if (isPaged(m) && (fwd || back) && (big || fits)) return { turn: fwd ? 1 : -1 };
  if (fwd || back) {
    const d = (big ? page : line) * (fwd ? 1 : -1);
    return h ? { dx: d, dy: 0 } : { dx: 0, dy: d };
  }
  // Arrows across the stacking direction.
  const d = k === 'right' || k === 'down' ? line : -line;
  return k === 'left' || k === 'right' ? { dx: d, dy: 0 } : { dx: 0, dy: d };
}
