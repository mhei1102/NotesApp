import { MAX_SCALE, MIN_SCALE } from './types';
import type { Rect } from './layout';

/** screen = world * scale + t (CSS pixels). */
export interface View {
  scale: number;
  tx: number;
  ty: number;
}

export function toPage(v: View, sx: number, sy: number): [number, number] {
  return [(sx - v.tx) / v.scale, (sy - v.ty) / v.scale];
}

export function toScreen(v: View, px: number, py: number): [number, number] {
  return [px * v.scale + v.tx, py * v.scale + v.ty];
}

export function clampScale(s: number, min = MIN_SCALE): number {
  return Math.min(MAX_SCALE, Math.max(min, s));
}

/** Multiply scale by `factor`, keeping screen point (sx, sy) over the same world point. */
export function zoomAt(v: View, sx: number, sy: number, factor: number, min = MIN_SCALE): View {
  const scale = clampScale(v.scale * factor, Math.min(min, v.scale));
  const [px, py] = toPage(v, sx, sy);
  return { scale, tx: sx - px * scale, ty: sy - py * scale };
}

export function panBy(v: View, dx: number, dy: number): View {
  return { scale: v.scale, tx: v.tx + dx, ty: v.ty + dy };
}

/** World rect currently on screen. */
export function viewRect(v: View, vw: number, vh: number): Rect {
  const [x0, y0] = toPage(v, 0, 0);
  const [x1, y1] = toPage(v, vw, vh);
  return { x0, y0, x1, y1 };
}

export interface Insets { top: number; bottom: number; side: number }
export const DEFAULT_INSETS: Insets = { top: 72, bottom: 16, side: 16 };
export const NO_INSETS: Insets = { top: 0, bottom: 0, side: 0 };

/**
 * Keep the content reachable: an axis that fits is centred (horizontal) or pinned below the top
 * inset (vertical); an axis that does not fit may scroll only until its edge meets the inset.
 */
export function clampView(v: View, b: Rect, vw: number, vh: number, ins: Insets = DEFAULT_INSETS, centreY = false): View {
  const s = v.scale;
  const cw = (b.x1 - b.x0) * s;
  const ch = (b.y1 - b.y0) * s;
  let { tx, ty } = v;
  if (cw <= vw - 2 * ins.side) tx = vw / 2 - ((b.x0 + b.x1) / 2) * s;
  else tx = Math.min(ins.side - b.x0 * s, Math.max(vw - ins.side - b.x1 * s, tx));
  if (ch <= vh - ins.top - ins.bottom) ty = ins.top - b.y0 * s + (centreY ? (vh - ins.top - ins.bottom - ch) / 2 : 0);
  else ty = Math.min(ins.top - b.y0 * s, Math.max(vh - ins.bottom - b.y1 * s, ty));
  return { scale: s, tx, ty };
}

/** Fit a page of width w: by width on narrow screens, whole page on wide ones; top of page y. */
export function fitWidth(vw: number, vh: number, w: number, h: number, y: number, ins: Insets = DEFAULT_INSETS): View {
  const byWidth = (vw - ins.side * 2) / w;
  const byHeight = (vh - ins.top - ins.bottom) / h;
  const wide = vw >= 900 && vw > vh * 0.9;
  const scale = clampScale(wide ? Math.min(byWidth, byHeight) : byWidth);
  return { scale, tx: vw / 2, ty: ins.top - y * scale };
}

/** View moved so world point (wx, wy) sits at the centre of a w x h viewport, same zoom. */
export function centreOn(v: View, w: number, h: number, wx: number, wy: number): View {
  return { ...v, tx: w / 2 - wx * v.scale, ty: h / 2 - wy * v.scale };
}
