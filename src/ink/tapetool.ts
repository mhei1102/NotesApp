/** Tape tool: drag to lay a band (straightened when nearly straight); tap a tape to cover/reveal it. */
import { newId } from '../model/types';
import { liveStyle, toLocal, type Ctx, type Gesture } from './ctx';
import { itemBox } from './items';
import { paintAdded } from './paint';
import { prepareLive } from './scene';
import { drawTape } from './tape';
import { tapePath, toggleTape, topTape } from './tapemath';
import type { TapeItem } from './types';

/** A touch/pen that moves less than this (screen px) is a tap. */
export const TAP_PX = 8;

/** Flip the tape under page-local point (x, y) of page `pi`: saved, but not an undo step. */
export function tapTape(c: Ctx, pi: number, x: number, y: number, tolPx = 4): boolean {
  const { s } = c;
  const page = s.pages[pi];
  const t = page && topTape(page.items, x, y, tolPx / s.view.scale);
  if (!t || !toggleTape(page, t.id)) return false;
  c.changed({ pageIds: [page.id], structure: false, removed: [], added: [] }, false);
  c.renderRegion(pi, itemBox(t));
  return true;
}

export function startTape(c: Ctx, pi: number, sx: number, sy: number): Gesture {
  const { s } = c;
  const { color, pattern, size, image } = c.pen().tape;
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const [x0, y0] = toLocal(s, r, sx, sy);
  const raw = [x0, y0];
  let moved = false;
  liveStyle(c.liveEl);
  prepareLive(s, r);
  const item = (): TapeItem => ({ type: 'tape', id: '', pts: tapePath(raw), size, pattern, color, revealed: false, ...(image ? { image } : {}) });
  return {
    move(samples) {
      for (let i = 0; i + 2 < samples.length; i += 3) {
        if (!moved && Math.hypot(samples[i] - sx, samples[i + 1] - sy) >= TAP_PX) moved = true;
        const [x, y] = toLocal(s, r, samples[i], samples[i + 1]);
        raw.push(x, y);
      }
      if (!moved) return;
      prepareLive(s, r);
      drawTape(s.live, item());
    },
    redraw() { prepareLive(s, r); if (moved) drawTape(s.live, item()); },
    end() {
      prepareLive(s, null);
      if (!moved) { tapTape(c, pi, x0, y0); return; }
      const t = { ...item(), id: newId() };
      if (t.pts.length < 4) return;
      const ch = c.history.add(page.id, t);
      paintAdded(c, pi, t);
      c.changed(ch, false);
    },
  };
}
