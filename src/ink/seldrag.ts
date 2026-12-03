/**
 * Dragging a selection: move, scale by a handle, rotate, or drag a shape edit handle. Previewed on
 * the live canvas; one undo step on release. With shape snapping on, moves and handles line up
 * with other shapes (guide lines), and connector endpoints stick to shape anchors.
 */
import { liveStyle, SELECT_COLOR, toLocal, type Ctx, type Gesture } from './ctx';
import { drawItem } from './items';
import { isDark } from './render';
import { pageTransform, prepareLive } from './scene';
import type { Target } from './selection';
import { editShape } from './shapeedit';
import { isConnector, isLinear } from './shapegeo';
import { drawGuides, shapeTargets, snapAnchor, snapMove, snapPoint, type Guide } from './snap';
import { apply, handleMatrix, handlePoint, IDENTITY, isIdentity, rotateMatrix, translate, type Mat } from './transform';
import type { Item, ShapeItem } from './types';

/** Snap distance in screen px. */
const SNAP_PX = 8;

export function startSelectionDrag(c: Ctx, target: Target, sx: number, sy: number): Gesture | null {
  const { s, sel } = c;
  const pi = sel.pageIndex();
  const f0 = sel.frame();
  if (pi < 0 || !f0) return null;
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const items = sel.items();
  const dark = isDark(page);
  const [x0, y0] = toLocal(s, r, sx, sy);
  const snapOn = c.pen().shapes.snap && items.some((it) => it.type === 'shape');
  const targets = snapOn ? shapeTargets(page.items, sel.ids) : { xs: [], ys: [] };
  const tol = SNAP_PX / s.view.scale;
  const editId = typeof target === 'object' ? target.edit : null;
  const shape0 = editId ? (items[0] as ShapeItem) : null;
  let m: Mat = IDENTITY;
  let edited: ShapeItem | null = null;
  let guides: Guide[] = [];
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
    if (edited) drawItem(ctx, edited, dark);
    else {
      ctx.save();
      ctx.transform(...m);
      for (const it of items) drawItem(ctx, it, dark);
      ctx.restore();
    }
    drawGuides(ctx, guides, page.w, page.h, s.view.scale);
    if (edited) return;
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

  /** Edit handle dragged to (x, y): endpoints of a connector stick to anchors, others to guides. */
  function editTo(x: number, y: number) {
    guides = [];
    let px = x, py = y;
    if (snapOn && (editId === 'a' || editId === 'b') && isLinear(shape0!)) {
      const a = isConnector(shape0!) || shape0!.shape === 'line' || shape0!.shape === 'arrow' ? snapAnchor(x, y, page.items, sel.ids, tol) : null;
      if (a) [px, py] = a;
      else ({ x: px, y: py, guides } = snapPoint(x, y, targets, tol));
    } else if (snapOn) ({ x: px, y: py, guides } = snapPoint(x, y, targets, tol));
    edited = editShape(shape0!, editId!, px, py);
  }

  return {
    move(samples) {
      const [x, y] = toLocal(s, r, samples[samples.length - 3], samples[samples.length - 2]);
      guides = [];
      if (editId) editTo(x, y);
      else if (target === 'move') {
        m = translate(x - x0, y - y0);
        if (snapOn) {
          const b = { x0: f0.x0 + m[4], y0: f0.y0 + m[5], x1: f0.x1 + m[4], y1: f0.y1 + m[5] };
          const sn = snapMove(b, targets, tol);
          m = translate(x - x0 + sn.dx, y - y0 + sn.dy);
          guides = sn.guides;
        }
      } else if (target === 'rotate') m = rotateMatrix(f0, x0, y0, x, y);
      else if (typeof target === 'number') {
        // Keep the grab offset so the handle does not jump to the pointer.
        const [hx, hy] = handlePoint(f0, target);
        let px = x + hx - x0, py = y + hy - y0;
        if (snapOn) ({ x: px, y: py, guides } = snapPoint(px, py, targets, tol));
        const keep = sel.keepRatioBase() !== !!c.shift?.(); // shift inverts the switch
        m = handleMatrix(f0, target, px, py, keep);
      }
      if (!raf) raf = requestAnimationFrame(draw);
    },
    end() {
      cancelAnimationFrame(raf);
      s.hideIds = null;
      s.hidePage = -1;
      sel.dragging = false;
      if (edited) {
        const done = edited;
        sel.edit(sel.pageItems().map((it): Item => (it.id === done.id ? done : it)), [done.id]);
        return;
      }
      if (isIdentity(m) || editId) {
        c.scheduleRender();
        sel.redraw();
        if (!editId && items.length === 1 && ['text', 'note', 'table'].includes(items[0].type)) c.tapText?.(pi, items[0].id, false, x0, y0); // double tap: edit
        return;
      }
      sel.commit(m);
    },
  };
}
