/** Pen / pencil / highlighter gesture (with draw-and-hold shape recognition). */
import { newId } from '../model/types';
import { toLocal, liveStyle, SELECT_COLOR, type Ctx, type Gesture, type InkSettings } from './ctx';
import { isScribble, loopLasso, scribbleTargets } from './gestures';
import { drawItem } from './items';
import { liveFor } from './livex';
import type { LiveStroke } from './live';
import { inkColor } from './paper';
import { paintAdded } from './paint';
import { setInkStyle } from './pen';
import { recognize, snapLine } from './recognize';
import { isDark } from './render';
import { prepareLive } from './scene';
import type { Item, ShapeItem, Stroke, Tool } from './types';
import { DEFAULT_TAPER, PEN_STYLES, type PencilStyle, type PenStyle } from './width';

const MAX_PREDICT_PX = 24;
/** Draw-and-hold: the pointer must stay within HOLD_PX screen px for HOLD_MS. */
const HOLD_PX2 = 3 * 3;
const HOLD_MS = 450;

/** A recognised shape being adjusted while the pointer is still held down. */
interface Held { item: ShapeItem | Stroke; base: ShapeItem | Stroke; ax: number; ay: number }

/** Stored stroke fields for the current settings. Default settings add nothing (old strokes look the same). */
export function strokeFields(tool: Tool, style: PenStyle, pencil: PencilStyle, alpha: number, ink: InkSettings): Partial<Stroke> {
  if (tool === 'highlighter') return { alpha };
  const out: Partial<Stroke> = {};
  if (tool === 'pencil') { if (pencil !== 'standard') out.style = pencil; }
  else if (style !== 'fountain' && PEN_STYLES.includes(style)) out.style = style; // fountain stores no style, as before
  if (ink.pressure !== 1) out.pressure = ink.pressure;
  if (tool === 'pen' && style !== 'ball' && ink.taper !== null && ink.taper !== DEFAULT_TAPER[style]) out.taper = ink.taper;
  if (tool === 'pen' && style === 'ball' && ink.dash) out.dash = ink.dash;
  return out;
}

/** Exponential smoothing weight of a new sample for stabilisation `s` (0 = 1: no smoothing). */
export const stabilizeWeight = (s: number) => 1 - 0.8 * Math.min(1, Math.max(0, s));

/** On pen-up the smoothed point keeps easing towards the tip, so the stroke ends on a curve, not a jump. */
export function catchUp(fx: number, fy: number, rx: number, ry: number, a: number, p: number, tol: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 24 && Math.hypot(rx - fx, ry - fy) > tol; i++) {
    fx += (rx - fx) * a; fy += (ry - fy) * a;
    out.push(fx, fy, p);
  }
  out.push(rx, ry, p);
  return out;
}

export function startInk(c: Ctx, pi: number, sx: number, sy: number, pressure: number): Gesture {
  const { s } = c;
  const { tool, color, size, style, alpha, ink, pencilStyle, gestures: gs } = c.pen();
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const dark = isDark(page);
  const hl = tool === 'highlighter';
  liveStyle(c.liveEl, hl, dark, alpha);
  prepareLive(s, r);
  const [x0, y0] = toLocal(s, r, sx, sy);
  const extra = strokeFields(tool, style, pencilStyle, alpha, ink);
  const kind = hl ? 'highlighter' : tool === 'pencil' ? 'pencil' : 'pen';
  const stroke: Stroke = { type: 'stroke', id: newId(), tool: kind, color, size, pts: [], ...extra };
  let live: LiveStroke | null = liveFor(s.live, stroke, inkColor(color, dark));
  live.extend([x0, y0, pressure], []);
  // Stabilisation: smoothed position (page units); a = 1 means off.
  const a = stabilizeWeight(ink.stabilize);
  let fx = x0, fy = y0, rx = x0, ry = y0, rp = pressure;
  /** Straight highlighter (setting, or shift held at some point): only the end point moves. */
  let straight = hl && (ink.straight || !!c.shift?.());

  // Hold detection: pointer events only store the anchor; a timer does the checking.
  let hx = sx, hy = sy, ht = performance.now();
  let held: Held | null = null;
  /** Circle to lasso: a held loop around items selects them (`held` is set too, so moves are ignored). */
  let lassoIds: string[] | null = null;
  const t0 = gs.scribble ? performance.now() : 0;
  let timer = ink.hold || gs.circleLasso ? window.setTimeout(check, HOLD_MS) : 0;
  function check() {
    if (!live || straight) return;
    const wait = ht + HOLD_MS - performance.now();
    if (wait > 0) { timer = window.setTimeout(check, wait); return; }
    if (gs.circleLasso) {
      const ids = loopLasso(page.items, live.stroke.pts, s.view.scale, c.pen().lasso.kinds);
      if (ids.length) { lassoIds = ids; held = { item: live.stroke, base: live.stroke, ax: 0, ay: 0 }; drawHeld(); return; }
    }
    if (!ink.hold) return;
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
    if (lassoIds) { drawLoop(held.item as Stroke); return; }
    const it = held.item;
    if (it.type === 'stroke') drawLine(it);
    else drawItem(s.live, it, dark);
  }
  /** Highlighter segment: opaque here, the canvas element carries the alpha. */
  function drawLine(it: Stroke) {
    const p = it.pts;
    setInkStyle(s.live, inkColor(it.color, dark));
    s.live.lineWidth = it.size;
    s.live.beginPath(); s.live.moveTo(p[0], p[1]); s.live.lineTo(p[3], p[4]); s.live.stroke();
  }
  /** The held loop as a dashed selection outline. */
  function drawLoop(it: Stroke) {
    const p = it.pts, k = s.view.scale, ctx = s.live;
    liveStyle(c.liveEl);
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 3; i + 2 < p.length; i += 3) ctx.lineTo(p[i], p[i + 1]);
    ctx.closePath();
    ctx.setLineDash([6 / k, 5 / k]);
    ctx.lineWidth = 1.5 / k;
    ctx.strokeStyle = SELECT_COLOR;
    ctx.stroke();
  }
  const straightItem = (): Stroke => ({ ...stroke, pts: [x0, y0, 0.5, rx, ry, 0.5] });
  function adjust(px: number, py: number) {
    const h = held!;
    const b = h.base;
    if (b.type === 'stroke') {
      const [w, hh] = snapLine(px - b.pts[0], py - b.pts[1]);
      h.item = { ...b, pts: [b.pts[0], b.pts[1], 0.5, b.pts[0] + w, b.pts[1] + hh, 0.5] };
    } else if (b.shape === 'line' || b.shape === 'arrow') {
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
      else if (straight) { prepareLive(s, r); drawLine(straightItem()); }
      else if (live) { prepareLive(s, r); live.redrawAll(); }
    },
    move(samples, predicted) {
      const lx = samples[samples.length - 3], ly = samples[samples.length - 2];
      const dx = lx - hx, dy = ly - hy;
      if (dx * dx + dy * dy > HOLD_PX2) { hx = lx; hy = ly; ht = performance.now(); }
      if (held) { if (lassoIds) return; const [px, py] = toLocal(s, r, lx, ly); adjust(px, py); return; }
      if (hl && !straight && !!c.shift?.()) straight = true;
      if (straight) {
        [rx, ry] = toLocal(s, r, lx, ly);
        prepareLive(s, r);
        drawLine(straightItem());
        return;
      }
      const pageSamples: number[] = [];
      for (let i = 0; i + 2 < samples.length; i += 3) {
        const [x, y] = toLocal(s, r, samples[i], samples[i + 1]);
        if (a < 1) { rx = x; ry = y; rp = samples[i + 2]; fx += (x - fx) * a; fy += (y - fy) * a; pageSamples.push(fx, fy, rp); }
        else pageSamples.push(x, y, samples[i + 2]);
      }
      // Keep only predictions close to the last real sample; wild guesses look worse than none.
      // Stabilised: the tail runs on from the smoothed point through the real tip.
      const pagePred: number[] = a < 1 ? [rx, ry] : [];
      for (let i = 0; i + 1 < predicted.length; i += 2) {
        if (Math.hypot(predicted[i] - lx, predicted[i + 1] - ly) > MAX_PREDICT_PX) break;
        const [x, y] = toLocal(s, r, predicted[i], predicted[i + 1]);
        pagePred.push(x, y);
      }
      live!.extend(pageSamples, pagePred);
    },
    end() {
      window.clearTimeout(timer);
      if (lassoIds) { live = null; prepareLive(s, null); c.sel.set(page.id, lassoIds); c.useLasso?.(); return; }
      if (!s.temp && !held && !straight && t0 && live && isScribble(live.stroke.pts, performance.now() - t0, s.view.scale)) {
        const ids = scribbleTargets(page.items, live.stroke.pts, s.view.scale);
        if (ids.length) {
          live = null;
          prepareLive(s, null);
          const ch = c.history.erase(page.id, ids);
          if (ch) c.changed(ch);
          return;
        }
      }
      if (!held && !straight && a < 1 && live) live.extend(catchUp(fx, fy, rx, ry, a, rp, 0.5), []); // ease into the pen tip
      const item: Item = held ? held.item : straight ? straightItem() : live!.stroke;
      live = null;
      const tmp = s.temp;
      if (tmp && (item.type === 'shape' || item.pts.length > 0)) { tmp.set(page.id, [...(tmp.get(page.id) ?? []), item]); paintAdded(c, pi, item); }
      else if (item.type === 'shape' || item.pts.length > 0) {
        const ch = c.history.add(page.id, item);
        paintAdded(c, pi, item); // no full redraw
        c.changed(ch, false);
      }
      prepareLive(s, null);
    },
  };
}
