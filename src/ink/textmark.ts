/** Text marks (highlight / underline / strike over PDF text): bounds, hit test, drawing, transform. */
import { distSqSegSeg, type Box } from './geometry';
import type { Mat } from './transform';
import type { Item, MarkRect, TextMarkItem } from './types';

export const MARK_ALPHA = 0.35;
/** Line weight of underline / strike relative to the line height. */
const LINE_K = 0.08;

export const lineWidth = (r: MarkRect) => Math.max(0.8, Math.min(2.4, r.h * LINE_K));
/** y of the drawn line inside rect `r`. */
export const lineY = (kind: TextMarkItem['kind'], r: MarkRect) => (kind === 'underline' ? r.y + r.h - lineWidth(r) / 2 : r.y + r.h * 0.55);

export function textmarkBox(t: TextMarkItem): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of t.rects) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  return x0 === Infinity ? { x0: 0, y0: 0, x1: 0, y1: 0 } : { x0, y0, x1, y1 };
}

/** Does segment a→b (within `radius`) touch any rect of the mark? */
export function textmarkHit(t: TextMarkItem, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  for (const r of t.rects) {
    const inside = (x: number, y: number) => x >= r.x - radius && x <= r.x + r.w + radius && y >= r.y - radius && y <= r.y + r.h + radius;
    if (inside(ax, ay) || inside(bx, by)) return true;
    const ed: [number, number, number, number][] = [[r.x, r.y, r.x + r.w, r.y], [r.x + r.w, r.y, r.x + r.w, r.y + r.h], [r.x, r.y + r.h, r.x + r.w, r.y + r.h], [r.x, r.y, r.x, r.y + r.h]];
    for (const e of ed) if (distSqSegSeg(ax, ay, bx, by, ...e) <= radius * radius) return true;
  }
  return false;
}

/** Top-most text mark under (x, y) within `tol`. */
export function topMark(items: readonly Item[], x: number, y: number, tol: number): TextMarkItem | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.type === 'textmark' && textmarkHit(it, x, y, x, y, tol)) return it;
  }
  return null;
}

export function drawTextmark(ctx: CanvasRenderingContext2D, t: TextMarkItem, dark: boolean): void {
  ctx.save();
  if (t.kind === 'highlight') {
    ctx.globalAlpha = MARK_ALPHA;
    ctx.globalCompositeOperation = dark ? 'screen' : 'multiply';
    ctx.fillStyle = t.color;
    for (const r of t.rects) ctx.fillRect(r.x, r.y, r.w, r.h);
  } else {
    ctx.strokeStyle = t.color;
    ctx.lineCap = 'round';
    for (const r of t.rects) {
      const y = lineY(t.kind, r);
      ctx.lineWidth = lineWidth(r);
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke();
    }
  }
  ctx.restore();
}

/** Rects mapped by `m` (each to its axis-aligned bounds). */
export function transformMark(t: TextMarkItem, m: Mat): TextMarkItem {
  const rects = t.rects.map((r) => {
    const xs: number[] = [], ys: number[] = [];
    for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
      xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]);
    }
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
  });
  return { ...t, rects };
}
