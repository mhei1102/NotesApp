/** View commands of the engine: saved position, scrolling, zoom steps, fit width. */
import type { SavedView } from './engineTypes';
import type { Scene } from './scene';
import { centreOn, fitWidth, toPage, zoomAt, type View } from './view';

export interface ViewApi {
  scrollToPage(i: number): void;
  /** Centre rect `r` (page-local units of page `i`) in the view, keeping the zoom. */
  scrollToRect(i: number, r: { x: number; y: number; w: number; h: number }): void;
  /** Zoom by `factor` around the view centre. */
  zoomBy(factor: number): void;
  /** Fit the current page's width (`actual`: 100 %, 1 px per point). */
  fit(actual?: boolean): void;
  scrollBy(dx: number, dy: number): void;
  /** Fit width, or back to the zoom before the last fit; already fitted: zoom in 2× at (x, y). */
  toggleFit(x?: number, y?: number): void;
}

export function createViewApi(s: Scene, pageIndex: () => number, setView: (v: View) => void, minScale: () => number) {
  let beforeFit: View | null = null;
  const centre = (): [number, number] => [s.width / 2, s.height / 2];

  function fitted(i: number): View {
    const r = s.layout.rects[i];
    const [, cy] = toPage(s.view, s.width / 2, s.height / 2);
    const v = fitWidth(s.width, s.height, r.w, r.h, r.y);
    // Keep the same spot of the page in the middle of the screen.
    return { ...v, ty: s.height / 2 - cy * v.scale };
  }

  const api: ViewApi = {
    scrollToRect(i, b) {
      const r = s.layout.rects[i];
      if (r) setView(centreOn(s.view, s.width, s.height, r.x + b.x + b.w / 2, r.y + b.y + b.h / 2));
    },
    scrollToPage(i) {
      const r = s.layout.rects[Math.max(0, Math.min(i, s.pages.length - 1))];
      if (r) setView({ ...s.view, ty: 72 - r.y * s.view.scale });
    },
    zoomBy(f) { setView(zoomAt(s.view, ...centre(), f, minScale())); },
    fit(actual = false) {
      if (!actual) { setView(fitted(pageIndex())); return; }
      setView(zoomAt(s.view, ...centre(), 1 / s.view.scale));
    },
    scrollBy(dx, dy) { setView({ ...s.view, tx: s.view.tx - dx, ty: s.view.ty - dy }); },
    toggleFit(x = s.width / 2, y = s.height / 2) {
      const f = fitted(pageIndex());
      const atFit = Math.abs(s.view.scale - f.scale) < 1e-3;
      if (beforeFit && atFit) { const b = beforeFit; beforeFit = null; setView(b); return; }
      // Already fitted (the opening view): a double tap would otherwise do nothing visible.
      if (atFit) { beforeFit = null; setView(zoomAt(s.view, x, y, 2, minScale())); return; }
      beforeFit = { ...s.view };
      setView(f);
    },
  };
  return {
    api,
    /** Restorable position of the view centre. */
    saved(): SavedView {
      const i = pageIndex(), r = s.layout.rects[i];
      const [cx, cy] = toPage(s.view, s.width / 2, s.height / 2);
      return { page: i, scale: s.view.scale, ox: cx - r.x, oy: cy - r.y };
    },
    /** The view a saved position stands for (null when unusable). */
    restore(sv: SavedView): View | null {
      const r = s.layout.rects[Math.max(0, Math.min(sv.page, s.pages.length - 1))];
      if (!r || !(sv.scale > 0)) return null;
      return { scale: sv.scale, tx: s.width / 2 - (r.x + sv.ox) * sv.scale, ty: s.height / 2 - (r.y + sv.oy) * sv.scale };
    },
    /** Saved view, else the first page fitted (vertical stack). */
    initial(v: View | null): View {
      const r = s.layout.rects[0];
      return v ?? fitWidth(s.width, s.height, r.w, r.h, r.y);
    },
    /** Pan so box b (page-local of page i) is visible above a strip of stripH px at the bottom. */
    reveal(i: number, x: number, y: number, w: number, h: number, stripH: number) {
      const r = s.layout.rects[i], v = s.view;
      const top = (r.y + y) * v.scale + v.ty, bottom = (r.y + y + h) * v.scale + v.ty;
      const room = s.height - stripH;
      if (top >= 72 && bottom <= room - 8) return;
      setView({ ...v, ty: v.ty + (72 + (room - 72) * 0.3) - top, tx: v.tx + (s.width / 2 - ((r.x + x + w / 2) * v.scale + v.tx)) * (w * v.scale > s.width ? 0 : 1) });
    },
  };
}
