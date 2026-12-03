/** Engine API for text boxes and images (kept out of engine.ts to keep that file small). */
import { newId } from '../model/types';
import type { Change, History } from './history';
import { placeImage } from './imagemath';
import { pageAt } from './layout';
import type { Scene } from './scene';
import { setAllTapes } from './tapemath';
import type { Selection } from './selection';
import type { TextEdit, TextEditInfo } from './textedit';
import type { Crop, ImageItem, Item, TextItem, TextStyle } from './types';
import { toPage, viewRect } from './view';

export interface NewImage { assetId: string; /** Stored pixel size. */ w: number; h: number }

export interface ObjectApi {
  /** Style for new text boxes. */
  setTextDefaults(st: TextStyle): void;
  /** Restyle the box being edited, else the selected text boxes. */
  setTextStyle(patch: Partial<TextStyle>): void;
  subscribeText(fn: (i: TextEditInfo | null) => void): () => void;
  /** Change the draft being edited (text, width...). */
  updateText(patch: Partial<TextItem>): void;
  commitText(): void;
  /** Place images (centred in the visible part of the page, or at surface point `at`), select them with the lasso. */
  insertImages(list: NewImage[], at?: { x: number; y: number }): void;
  cropImage(id: string, crop: Crop): void;
  /** Hide one item from the canvas while a DOM overlay stands in for it (null = none). */
  setHidden(id: string | null): void;
  findItem(id: string): { item: Item; pageId: string } | null;
  /** Surface px of a page's origin and the zoom, for DOM overlays. */
  pageScreen(pageId: string): { x: number; y: number; scale: number } | null;
  /** Called after every pan/zoom/resize. */
  subscribeView(fn: () => void): () => void;
  panBy(dx: number, dy: number): void;
  /** Cover (false) or reveal (true) every tape on page `i`; saved, not an undo step. */
  setTapesRevealed(i: number, revealed: boolean): void;
  /** Remove every tape on page `i` (one undo step). */
  removeTapes(i: number): void;
}

export interface ObjectDeps {
  s: Scene;
  history: History;
  sel: Selection;
  text: TextEdit;
  changed(c: Change): void;
  scheduleRender(): void;
  pageIndex(): number;
  busy(): boolean;
  /** Switch the engine to the lasso (no selection clearing). */
  useLasso(): void;
  pan(dx: number, dy: number): void;
  viewFns: Set<() => void>;
  textStyle: { current: TextStyle };
}

export function createObjectApi(d: ObjectDeps): ObjectApi {
  const { s, history, sel, text } = d;
  return {
    setTextDefaults(st) { d.textStyle.current = { ...st }; },
    setTextStyle(patch) {
      // Selected boxes (lasso) are restyled on their own; otherwise the defaults change.
      const selected = !text.active && sel.items().some((it) => it.type === 'text');
      if (!selected) d.textStyle.current = { ...d.textStyle.current, ...patch };
      if (text.active) text.update(patch);
      else if (selected && !d.busy()) sel.restyleText(patch);
    },
    subscribeText: (fn) => text.on(fn),
    updateText: (patch) => text.update(patch),
    commitText() { text.commit(); },
    insertImages(list, at) {
      if (d.busy() || list.length === 0) return;
      text.commit();
      let pi = d.pageIndex();
      let point: [number, number] | null = null;
      if (at) {
        const [wx, wy] = toPage(s.view, at.x, at.y);
        const hit = pageAt(s.layout, wx, wy);
        if (hit >= 0) { pi = hit; point = [wx - s.layout.rects[hit].x, wy - s.layout.rects[hit].y]; }
      }
      const page = s.pages[pi], r = s.layout.rects[pi];
      if (!page) return;
      const v = viewRect(s.view, s.width, s.height);
      const vis = { x0: v.x0 - r.x, y0: v.y0 - r.y, x1: v.x1 - r.x, y1: v.y1 - r.y };
      const items: ImageItem[] = list.map((im, k) => {
        const b = placeImage(page, vis, im, k);
        if (point) { b.x = point[0] - b.w / 2 + 16 * k; b.y = point[1] - b.h / 2 + 16 * k; }
        return { type: 'image', id: newId(), assetId: im.assetId, ...b, rotation: 0, crop: null };
      });
      const ch = history.setItems([{ pageId: page.id, items: [...page.items, ...items] }]);
      if (ch) d.changed(ch);
      d.useLasso();
      sel.set(page.id, items.map((it) => it.id));
    },
    cropImage(id, crop) { if (!d.busy()) sel.crop(id, crop); },
    setHidden(id) { s.editId = id; d.scheduleRender(); },
    findItem(id) {
      for (const p of s.pages) { const item = p.items.find((it) => it.id === id); if (item) return { item, pageId: p.id }; }
      return null;
    },
    pageScreen(pageId) {
      const i = s.pages.findIndex((p) => p.id === pageId);
      const r = s.layout.rects[i];
      if (!r) return null;
      return { x: r.x * s.view.scale + s.view.tx, y: r.y * s.view.scale + s.view.ty, scale: s.view.scale };
    },
    subscribeView(fn) { d.viewFns.add(fn); return () => { d.viewFns.delete(fn); }; },
    panBy: (dx, dy) => d.pan(dx, dy),
    setTapesRevealed(i, revealed) {
      const page = s.pages[i];
      if (!page || d.busy() || !setAllTapes(page, revealed)) return;
      d.changed({ pageIds: [page.id], structure: false, removed: [], added: [] });
    },
    removeTapes(i) {
      const page = s.pages[i];
      if (!page || d.busy() || !page.items.some((it) => it.type === 'tape')) return;
      sel.clear();
      const ch = history.setItems([{ pageId: page.id, items: page.items.filter((it) => it.type !== 'tape') }]);
      if (ch) d.changed(ch);
    },
  };
}
