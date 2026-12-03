/**
 * Lasso: freeform loop (or a dragged rectangle) selects the items its filter allows; a tap selects
 * the top-most item (a locked one is selected only to offer "unlock"); long-press offers paste.
 */
import { clipboardItems } from './clipboard';
import { liveStyle, SELECT_COLOR, toLocal, type Ctx, type Gesture } from './ctx';
import { prepareLive, pageTransform } from './scene';
import { lassoSelect, rectLoop, topHit } from './select';

const TAP_PX = 6;
const LONG_PRESS_MS = 500;


export function startLasso(c: Ctx, pi: number, sx: number, sy: number): Gesture {
  const { s } = c;
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const [x0, y0] = toLocal(s, r, sx, sy);
  const { rect, kinds } = c.pen().lasso;
  let loop = [x0, y0];
  let moved = false, cancelled = false;
  liveStyle(c.liveEl);
  prepareLive(s, null);

  const timer = clipboardItems() || c.externalPaste ? window.setTimeout(() => {
    if (moved) return;
    cancelled = true;
    c.sel.showBubble(pi, sx, sy);
  }, LONG_PRESS_MS) : 0;

  function draw() {
    prepareLive(s, null);
    const ctx = s.live;
    pageTransform(s, ctx, r);
    ctx.beginPath();
    ctx.moveTo(loop[0], loop[1]);
    for (let i = 2; i < loop.length; i += 2) ctx.lineTo(loop[i], loop[i + 1]);
    if (rect) ctx.closePath();
    ctx.setLineDash([6 / s.view.scale, 5 / s.view.scale]);
    ctx.lineWidth = 1.5 / s.view.scale;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = SELECT_COLOR;
    ctx.stroke();
  }

  return {
    move(samples) {
      if (cancelled) return;
      for (let i = 0; i + 2 < samples.length; i += 3) {
        if (!moved && Math.hypot(samples[i] - sx, samples[i + 1] - sy) > TAP_PX) { moved = true; window.clearTimeout(timer); }
        const [x, y] = toLocal(s, r, samples[i], samples[i + 1]);
        if (rect) { loop = rectLoop(x0, y0, x, y); continue; }
        const lx = loop[loop.length - 2], ly = loop[loop.length - 1];
        if (Math.hypot(x - lx, y - ly) * s.view.scale >= 2) loop.push(x, y);
      }
      if (moved) draw();
    },
    end() {
      window.clearTimeout(timer);
      prepareLive(s, null);
      if (cancelled) return;
      if (!moved) {
        const hit = topHit(page.items, x0, y0, TAP_PX / s.view.scale, kinds);
        if ((hit?.type === 'text' || hit?.type === 'note' || hit?.type === 'table') && !hit.locked && c.tapText?.(pi, hit.id, false, x0, y0)) return; // double tap: edit
        if (hit) c.sel.set(page.id, [hit.id]); else c.sel.clear();
        return;
      }
      const ids = lassoSelect(page.items, loop, kinds);
      if (ids.length) c.sel.set(page.id, ids); else c.sel.clear();
    },
  };
}
