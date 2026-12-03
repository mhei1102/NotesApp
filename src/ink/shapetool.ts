/**
 * Shape tool: drag to draw any shape kind (with snapping). With "snap to shapes" on, the box lines
 * up with other shapes (guide lines) and line / connector ends stick to their corners and edge
 * midpoints. That link is made once, on drop: moving the other shape later does not re-route it.
 */
import { newId } from '../model/types';
import { liveStyle, toLocal, type Ctx, type Gesture, type ShapeSettings } from './ctx';
import { drawItem } from './items';
import { snapBox, snapLine } from './recognize';
import { isDark } from './render';
import { paintAdded } from './paint';
import { prepareLive } from './scene';
import { fillable, isConnector, isLinear } from './shapegeo';
import { drawGuides, shapeTargets, snapAnchor, snapPoint, type Guide } from './snap';
import type { ShapeItem, ShapeKind } from './types';

type Drawn = Omit<ShapeItem, 'id' | 'color' | 'size' | 'fill'>;

/** Shape from drag start (x0, y0) to (x1, y1), snapped. Boxes are normalised to w, h ≥ 0. */
export function dragShape(kind: ShapeKind, x0: number, y0: number, x1: number, y1: number): Drawn {
  if (kind === 'line' || kind === 'arrow') {
    const [w, h] = snapLine(x1 - x0, y1 - y0);
    return { type: 'shape', shape: kind, x: x0, y: y0, w, h, rotation: 0 };
  }
  if (kind === 'elbow' || kind === 'curve') return { type: 'shape', shape: kind, x: x0, y: y0, w: x1 - x0, h: y1 - y0, rotation: 0 };
  const [w, h] = snapBox(x1 - x0, y1 - y0);
  return { type: 'shape', shape: kind, x: Math.min(x0, x0 + w), y: Math.min(y0, y0 + h), w: Math.abs(w), h: Math.abs(h), rotation: 0 };
}

/** Style fields from the shape settings; defaults add nothing (old shapes stay byte-identical). */
export function shapeStyle(kind: ShapeKind, color: string, st: ShapeSettings): Partial<ShapeItem> & { fill: string | null } {
  const out: Partial<ShapeItem> & { fill: string | null } = { fill: null };
  if (st.dash) out.dash = st.dash;
  if (st.fill && fillable({ shape: kind } as ShapeItem)) {
    out.fill = color;
    if (st.fillAlpha !== 0.25) out.fillAlpha = st.fillAlpha;
  }
  if ((kind === 'line' || isConnector({ shape: kind } as ShapeItem)) && (st.heads[0] !== 'none' || st.heads[1] !== 'none')) out.heads = [...st.heads];
  return out;
}

const MIN_DRAG = 3;
const SNAP_PX = 8;

export function startShape(c: Ctx, pi: number, sx: number, sy: number): Gesture {
  const { s } = c;
  const { shape, color, size, shapes: st } = c.pen();
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const dark = isDark(page);
  const tol = SNAP_PX / s.view.scale;
  const none = new Set<string>();
  const targets = st.snap ? shapeTargets(page.items, none) : { xs: [], ys: [] };
  const linear = isLinear({ shape } as ShapeItem);
  /** Snapped drag point: anchors for line ends, else guide lines. */
  const snap = (x: number, y: number): { x: number; y: number; guides: Guide[] } => {
    if (!st.snap) return { x, y, guides: [] };
    const a = linear ? snapAnchor(x, y, page.items, none, tol) : null;
    return a ? { x: a[0], y: a[1], guides: [] } : snapPoint(x, y, targets, tol);
  };
  const start = snap(...toLocal(s, r, sx, sy));
  const x0 = start.x, y0 = start.y;
  const style = shapeStyle(shape, color, st);
  let item: ShapeItem | null = null;
  liveStyle(c.liveEl);
  prepareLive(s, r);
  return {
    move(samples) {
      const p = snap(...toLocal(s, r, samples[samples.length - 3], samples[samples.length - 2]));
      item = Math.hypot(p.x - x0, p.y - y0) < MIN_DRAG ? null
        : { ...dragShape(shape, x0, y0, p.x, p.y), id: item?.id ?? newId(), color, size, ...style };
      prepareLive(s, r);
      if (item) drawItem(s.live, item, dark);
      drawGuides(s.live, p.guides, page.w, page.h, s.view.scale);
    },
    end() {
      prepareLive(s, null);
      if (!item) { c.scheduleRender(); return; }
      const ch = c.history.add(page.id, item);
      paintAdded(c, pi, item);
      c.changed(ch, false);
      c.sel.set(page.id, [item.id]); // adjust it at once
    },
  };
}
