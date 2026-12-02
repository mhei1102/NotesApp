/** Dragging a selection: move, scale by a handle, or rotate. Previewed on the live canvas; one undo step on release. */
import { liveStyle, SELECT_COLOR, toLocal, type Ctx, type Gesture } from './ctx';
import { drawItem } from './items';
import { isDark } from './render';
import { pageTransform, prepareLive } from './scene';
import type { Target } from './selection';
import { apply, handleMatrix, handlePoint, IDENTITY, isIdentity, rotateMatrix, translate, type Mat } from './transform';

export function startSelectionDrag(c: Ctx, target: Target, sx: number, sy: number): Gesture | null {
  const { s, sel } = c;
  const pi = sel.pageIndex();
  const f0 = sel.frame();
  if (pi < 0 || !f0) return null;
  const r = s.layout.rects[pi];
  const items = sel.items();
  const dark = isDark(s.pages[pi]);
  const [x0, y0] = toLocal(s, r, sx, sy);
  let m: Mat = IDENTITY;
  let raf = 0;

  // Hide the originals once; afterwards only the live canvas is redrawn.
  sel.dragging = true;
  sel.emit();
  s.hidePage = pi;
  s.hideIds = new Set(sel.ids);
  c.renderNow();
  liveStyle(c.liveEl);

  function draw() {
    raf = 0;
    prepareLive(s, null);
    const ctx = s.live;
    pageTransform(s, ctx, r);
    ctx.save();
    ctx.transform(...m);
    for (const it of items) drawItem(ctx, it, dark);
    ctx.restore();
    // Transformed frame, in surface px.
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.beginPath();
    for (const [i, h] of ([0, 2, 4, 6] as const).entries()) {
      const [px, py] = apply(m, ...handlePoint(f0!, h));
      const [X, Y] = sel.screen(px, py, r);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.closePath();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = SELECT_COLOR;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  draw();

  return {
    move(samples) {
      const [x, y] = toLocal(s, r, samples[samples.length - 3], samples[samples.length - 2]);
      if (target === 'move') m = translate(x - x0, y - y0);
      else if (target === 'rotate') m = rotateMatrix(f0, x0, y0, x, y);
      else {
        // Keep the grab offset so the handle does not jump to the pointer.
        const [hx, hy] = handlePoint(f0, target);
        m = handleMatrix(f0, target, x + hx - x0, y + hy - y0);
      }
      if (!raf) raf = requestAnimationFrame(draw);
    },
    end() {
      cancelAnimationFrame(raf);
      s.hideIds = null;
      s.hidePage = -1;
      sel.dragging = false;
      if (isIdentity(m)) {
        c.scheduleRender();
        sel.redraw();
        if (items.length === 1 && items[0].type === 'text') c.tapText?.(pi, items[0].id, false); // double tap: edit
        return;
      }
      sel.commit(m);
    },
  };
}
