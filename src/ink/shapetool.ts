/** Shape tool: drag to draw a line, arrow, rectangle, ellipse or triangle (with snapping). */
import { newId } from '../model/types';
import { liveStyle, toLocal, type Ctx, type Gesture } from './ctx';
import { drawItem } from './items';
import { snapBox, snapLine } from './recognize';
import { isDark } from './render';
import { paintAdded } from './paint';
import { prepareLive } from './scene';
import type { ShapeItem, ShapeKind } from './types';

/** Shape from drag start (x0, y0) to (x1, y1), snapped. Boxes are normalised to w, h ≥ 0. */
export function dragShape(kind: ShapeKind, x0: number, y0: number, x1: number, y1: number): Omit<ShapeItem, 'id' | 'color' | 'size' | 'fill'> {
  if (kind === 'line' || kind === 'arrow') {
    const [w, h] = snapLine(x1 - x0, y1 - y0);
    return { type: 'shape', shape: kind, x: x0, y: y0, w, h, rotation: 0 };
  }
  const [w, h] = snapBox(x1 - x0, y1 - y0);
  return { type: 'shape', shape: kind, x: Math.min(x0, x0 + w), y: Math.min(y0, y0 + h), w: Math.abs(w), h: Math.abs(h), rotation: 0 };
}

const MIN_DRAG = 3;

export function startShape(c: Ctx, pi: number, sx: number, sy: number): Gesture {
  const { s } = c;
  const { shape, color, size } = c.pen();
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const dark = isDark(page);
  const [x0, y0] = toLocal(s, r, sx, sy);
  let item: ShapeItem | null = null;
  liveStyle(c.liveEl);
  prepareLive(s, r);
  return {
    move(samples) {
      const [x1, y1] = toLocal(s, r, samples[samples.length - 3], samples[samples.length - 2]);
      item = Math.hypot(x1 - x0, y1 - y0) < MIN_DRAG ? null
        : { ...dragShape(shape, x0, y0, x1, y1), id: item?.id ?? newId(), color, size, fill: null };
      prepareLive(s, r);
      if (item) drawItem(s.live, item, dark);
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
