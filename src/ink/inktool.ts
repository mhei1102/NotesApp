/** Pen / highlighter gesture (with draw-and-hold shape recognition). */
import { newId } from '../model/types';
import { toLocal, liveStyle, type Ctx, type Gesture } from './ctx';
import { drawItem } from './items';
import { LiveStroke } from './live';
import { inkColor } from './paper';
import { paintAdded } from './paint';
import { setInkStyle } from './pen';
import { recognize, snapLine } from './recognize';
import { isDark } from './render';
import { prepareLive } from './scene';
import type { Item, ShapeItem, Stroke } from './types';
import { PEN_STYLES } from './width';

const MAX_PREDICT_PX = 24;
/** Draw-and-hold: the pointer must stay within HOLD_PX screen px for HOLD_MS. */
const HOLD_PX2 = 3 * 3;
const HOLD_MS = 450;

/** A recognised shape being adjusted while the pointer is still held down. */
interface Held { item: ShapeItem | Stroke; base: ShapeItem | Stroke; ax: number; ay: number }

export function startInk(c: Ctx, pi: number, sx: number, sy: number, pressure: number): Gesture {
  const { s } = c;
  const { tool, color, size, style, alpha } = c.pen();
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const dark = isDark(page);
  const hl = tool === 'highlighter';
  liveStyle(c.liveEl, hl, dark, alpha);
  prepareLive(s, r);
  const [x0, y0] = toLocal(s, r, sx, sy);
  // The default (fountain) pen stores no style, exactly as before styles existed.
  const extra: Partial<Stroke> = hl ? { alpha } : style !== 'fountain' && PEN_STYLES.includes(style) ? { style } : {};
  const stroke: Stroke = { type: 'stroke', id: newId(), tool: hl ? 'highlighter' : 'pen', color, size, pts: [], ...extra };
  let live: LiveStroke | null = new LiveStroke(s.live, stroke, inkColor(color, dark));
  live.extend([x0, y0, pressure], []);

  // Hold detection: pointer events only store the anchor; a timer does the checking.
  let hx = sx, hy = sy, ht = performance.now();
  let held: Held | null = null;
  let timer = window.setTimeout(check, HOLD_MS);
  function check() {
    if (!live) return;
    const wait = ht + HOLD_MS - performance.now();
    if (wait > 0) { timer = window.setTimeout(check, wait); return; }
    const shape = recognize(live.stroke.pts, { linesOnly: hl });
    if (!shape) return; // not a shape: keep writing, no second try
    const base: ShapeItem | Stroke = hl
      ? { ...live.stroke, pts: [shape.x, shape.y, 0.5, shape.x + shape.w, shape.y + shape.h, 0.5] }
      : { type: 'shape', id: live.stroke.id, ...shape, color, size, fill: null };
    const [ax, ay] = toLocal(s, r, hx, hy);
    held = { item: base, base, ax, ay };
    drawHeld();
  }
  function drawHeld() {
    if (!held) return;
    prepareLive(s, r);
    const it = held.item;
    if (it.type === 'stroke') { // highlighter: opaque here, the canvas element carries the alpha
      const p = it.pts;
      setInkStyle(s.live, inkColor(it.color, dark));
      s.live.lineWidth = it.size;
      s.live.beginPath(); s.live.moveTo(p[0], p[1]); s.live.lineTo(p[3], p[4]); s.live.stroke();
    } else drawItem(s.live, it, dark);
  }
  function adjust(px: number, py: number) {
    const h = held!;
    const b = h.base;
    if (b.type === 'stroke') {
      const [w, hh] = snapLine(px - b.pts[0], py - b.pts[1]);
      h.item = { ...b, pts: [b.pts[0], b.pts[1], 0.5, b.pts[0] + w, b.pts[1] + hh, 0.5] };
    } else if (b.shape === 'line') {
      const [w, hh] = snapLine(px - b.x, py - b.y);
      h.item = { ...b, w, h: hh };
    } else {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const d0 = Math.hypot(h.ax - cx, h.ay - cy);
      const k = d0 > 1 ? Math.max(0.1, Math.hypot(px - cx, py - cy) / d0) : 1;
      h.item = { ...b, x: cx - (b.w * k) / 2, y: cy - (b.h * k) / 2, w: b.w * k, h: b.h * k };
    }
    drawHeld();
  }

  return {
    redraw() {
      if (held) drawHeld();
      else if (live) { prepareLive(s, r); live.redrawAll(); }
    },
    move(samples, predicted) {
      const lx = samples[samples.length - 3], ly = samples[samples.length - 2];
      const dx = lx - hx, dy = ly - hy;
      if (dx * dx + dy * dy > HOLD_PX2) { hx = lx; hy = ly; ht = performance.now(); }
      if (held) { const [px, py] = toLocal(s, r, lx, ly); adjust(px, py); return; }
      const pageSamples: number[] = [];
      for (let i = 0; i + 2 < samples.length; i += 3) {
        const [x, y] = toLocal(s, r, samples[i], samples[i + 1]);
        pageSamples.push(x, y, samples[i + 2]);
      }
      // Keep only predictions close to the last real sample; wild guesses look worse than none.
      const pagePred: number[] = [];
      for (let i = 0; i + 1 < predicted.length; i += 2) {
        if (Math.hypot(predicted[i] - lx, predicted[i + 1] - ly) > MAX_PREDICT_PX) break;
        const [x, y] = toLocal(s, r, predicted[i], predicted[i + 1]);
        pagePred.push(x, y);
      }
      live!.extend(pageSamples, pagePred);
    },
    end() {
      window.clearTimeout(timer);
      const item: Item = held ? held.item : live!.stroke;
      live = null;
      if (item.type === 'shape' || item.pts.length > 0) {
        const ch = c.history.add(page.id, item);
        paintAdded(c, pi, item); // no full redraw
        c.changed(ch, false);
      }
      prepareLive(s, null);
    },
  };
}
