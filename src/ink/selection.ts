/** Selection state (one page), its on-screen frame and handles, and the edit actions on it. */
import { clipboardItems, copyItems, freshCopy } from './clipboard';
import { SELECT_COLOR, type Ctx } from './ctx';
import type { Box } from './geometry';
import { pageAt, type PageRect } from './layout';
import { prepareLive } from './scene';
import { selectionBox } from './select';
import { fillable } from './shapes';
import { compose, handlePoint, transformItem, translate, type Handle, type Mat } from './transform';
import { applyCrop } from './imagemath';
import type { Crop, Item, TextItem, TextStyle } from './types';
import { pasteClipboard } from './selpaste';
import { shapeHandles } from './shapeedit';
import { isLinear } from './shapegeo';

export interface SelectionInfo {
  /** Frame in CSS px of the surface. */
  left: number; top: number; right: number; bottom: number;
  count: number;
  /** Any shape that can be filled, and whether all of those are filled. */
  fillable: boolean;
  filled: boolean;
  dragging: boolean;
  /** Any text box selected (the text row applies to it). */
  text: boolean;
  /** Id of the only selected item when it is an image (crop offered). */
  image: string | null;
  /** Only images selected (nothing to recolour). */
  onlyImages: boolean;
  /** The selected text box when exactly one is selected (row 2 shows and edits its style). */
  textItem: TextItem | null;
  /** The only selected item (box style, note and table rows). */
  one: Item | null;
  /** Any locked item selected: only "unlock" is offered. */
  locked: boolean;
  /** Corner handles keep the aspect ratio. */
  keepRatio: boolean;
}

/** `edit`: a shape edit handle (see shapeedit.ts). */
export type Target = 'move' | 'rotate' | Handle | { edit: string };

const PAD_PX = 8;
const MIN_FRAME_PX = 56;
const HIT_R = 22;
const KNOB_R = 14;
const ROTATE_PX = 36;
const SIDES_MIN_PX = 120;

export class Selection {
  pageId: string | null = null;
  ids = new Set<string>();
  dragging = false;
  /** Where a paste was offered (long-press / right-click), in surface px. */
  bubble: { pi: number; x: number; y: number } | null = null;
  /** Keep-ratio switch for corner handles; null = automatic (on for images only). */
  keepRatio: boolean | null = null;
  private infoFns = new Set<(i: SelectionInfo | null) => void>();
  private bubbleFns = new Set<(b: { x: number; y: number } | null) => void>();

  constructor(private c: Ctx) {}

  get active(): boolean { return this.pageId !== null && this.ids.size > 0; }
  pageIndex(): number { return this.pageId ? this.c.s.pages.findIndex((p) => p.id === this.pageId) : -1; }
  items(): Item[] {
    const p = this.c.s.pages[this.pageIndex()];
    return p ? p.items.filter((it) => this.ids.has(it.id)) : [];
  }

  /** Any selected item locked? */
  locked(): boolean { return this.items().some((it) => !!it.locked); }
  /** Keep ratio before the shift key: the switch, or on when only images are selected. */
  keepRatioBase(): boolean { return this.keepRatio ?? this.items().every((it) => it.type === 'image'); }
  /** The one selected shape, when exactly one shape is selected. */
  oneShape() { const it = this.ids.size === 1 ? this.items()[0] : undefined; return it?.type === 'shape' ? it : null; }

  set(pageId: string, ids: string[]): void {
    if (pageId !== this.pageId || ids.length !== this.ids.size || ids.some((id) => !this.ids.has(id))) this.keepRatio = null;
    this.pageId = pageId;
    this.ids = new Set(ids);
    this.hideBubble();
    this.redraw();
  }

  clear(): void {
    if (!this.pageId && !this.ids.size) return;
    this.pageId = null;
    this.ids.clear();
    this.dragging = false;
    this.redraw();
  }

  /** Drop the selection if its page or items are gone (after undo, page deletion...). */
  validate(): void {
    if (!this.active) return;
    const live = new Set(this.items().map((it) => it.id));
    if (live.size === 0) this.clear(); else if (live.size !== this.ids.size) { this.ids = live; this.redraw(); }
  }

  /** Frame in page-local units: item bounds padded, at least MIN_FRAME_PX on screen. */
  frame(): Box | null {
    const b = selectionBox(this.items());
    if (!b) return null;
    const k = this.c.s.view.scale;
    const pad = PAD_PX / k, min = MIN_FRAME_PX / k;
    const f = { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
    const grow = (a: number, z: number): [number, number] => (z - a >= min ? [a, z] : [(a + z) / 2 - min / 2, (a + z) / 2 + min / 2]);
    [f.x0, f.x1] = grow(f.x0, f.x1);
    [f.y0, f.y1] = grow(f.y0, f.y1);
    return f;
  }

  rect(): PageRect { return this.c.s.layout.rects[this.pageIndex()]; }

  /** Page-local -> surface px. */
  screen(x: number, y: number, r = this.rect()): [number, number] {
    const v = this.c.s.view;
    return [(r.x + x) * v.scale + v.tx, (r.y + y) * v.scale + v.ty];
  }

  info(): SelectionInfo | null {
    const f = this.active ? this.frame() : null;
    if (!f) return null;
    const [left, top] = this.screen(f.x0, f.y0), [right, bottom] = this.screen(f.x1, f.y1);
    const items = this.items();
    const shapes = items.filter((it) => it.type === 'shape' && fillable(it));
    const texts = items.filter((it): it is TextItem => it.type === 'text');
    return {
      onlyImages: items.every((it) => it.type === 'image'), textItem: texts.length === 1 ? texts[0] : null,
      left, top, right, bottom, count: this.ids.size, dragging: this.dragging,
      fillable: shapes.length > 0, filled: shapes.length > 0 && shapes.every((it) => it.type === 'shape' && it.fill),
      text: items.some((it) => it.type === 'text' || it.type === 'note' || it.type === 'table'), one: items.length === 1 ? items[0] : null, image: items.length === 1 && items[0].type === 'image' ? items[0].id : null,
      locked: items.some((it) => !!it.locked), keepRatio: this.keepRatioBase(),
    };
  }

  onInfo(fn: (i: SelectionInfo | null) => void): () => void {
    this.infoFns.add(fn); fn(this.info());
    return () => { this.infoFns.delete(fn); };
  }
  onBubble(fn: (b: { x: number; y: number } | null) => void): () => void {
    this.bubbleFns.add(fn);
    return () => { this.bubbleFns.delete(fn); };
  }
  emit(): void { const i = this.info(); this.infoFns.forEach((fn) => fn(i)); }

  showBubble(pi: number, x: number, y: number): void {
    if (!clipboardItems() && !this.c.externalPaste) return;
    this.clear();
    this.bubble = { pi, x, y };
    this.bubbleFns.forEach((fn) => fn({ x, y }));
  }
  hideBubble(): void {
    if (!this.bubble) return;
    this.bubble = null;
    this.bubbleFns.forEach((fn) => fn(null));
  }

  /** Repaint the overlay and tell listeners. */
  redraw(): void { this.drawOverlay(); this.emit(); }

  /** Dashed frame, 8 resize knobs and the rotate knob on the live canvas (surface px). */
  drawOverlay(): void {
    const { s } = this.c;
    prepareLive(s, null);
    const f = this.active && !this.dragging ? this.frame() : null;
    if (!f) return;
    const ctx = s.live;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    const [x0, y0] = this.screen(f.x0, f.y0), [x1, y1] = this.screen(f.x1, f.y1);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = SELECT_COLOR;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.setLineDash([]);
    const knobs = this.knobs(f);
    const cx = (x0 + x1) / 2;
    if (knobs.some((k) => k[2] === 'rotate')) { ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y0 - ROTATE_PX); ctx.stroke(); }
    for (const [hx, hy, t] of knobs) knob(ctx, hx, hy, typeof t === 'object');
  }

  /** Visible knobs in surface px: [x, y, target]. */
  private knobs(f: Box): [number, number, Target][] {
    if (this.locked()) return [];
    const [x0, y0] = this.screen(f.x0, f.y0), [x1, y1] = this.screen(f.x1, f.y1);
    const one = this.oneShape();
    const edits: [number, number, Target][] = one ? shapeHandles(one).map((h) => [...this.screen(h.x, h.y), { edit: h.id }]) : [];
    if (one && isLinear(one)) return edits; // lines and connectors: endpoints and bend only
    const out: [number, number, Target][] = [...edits, [(x0 + x1) / 2, y0 - ROTATE_PX, 'rotate']];
    // Images keep their aspect (corners only); text boxes only change width from the sides.
    const items = this.items();
    const image = items.some((it) => it.type === 'image'), text = items.some((it) => it.type === 'text');
    for (const h of [0, 2, 4, 6, 1, 3, 5, 7] as Handle[]) {
      if ((h === 1 || h === 5) && (x1 - x0 < SIDES_MIN_PX || image || text)) continue;
      if ((h === 3 || h === 7) && (y1 - y0 < SIDES_MIN_PX || image)) continue;
      const [px, py] = handlePoint(f, h);
      out.push([...this.screen(px, py), h]);
    }
    return out;
  }

  /** What a pointer-down at surface (x, y) grabs, or null. */
  hit(x: number, y: number): Target | null {
    const f = this.active && !this.locked() ? this.frame() : null;
    if (!f) return null;
    for (const [hx, hy, t] of this.knobs(f)) if (Math.hypot(x - hx, y - hy) <= HIT_R) return t;
    const [x0, y0] = this.screen(f.x0, f.y0), [x1, y1] = this.screen(f.x1, f.y1);
    return x >= x0 && x <= x1 && y >= y0 && y <= y1 ? 'move' : null;
  }

  /** Apply `m` (page-local units of the selection page) as one undo step; may move items to another page. */
  commit(m: Mat): void {
    const { s, history } = this.c;
    const pi = this.pageIndex();
    const page = s.pages[pi];
    if (!page) return;
    const r = s.layout.rects[pi];
    const moved = this.items().map((it) => transformItem(it, m));
    const b = selectionBox(moved)!;
    const ti = pageAt(s.layout, r.x + (b.x0 + b.x1) / 2, r.y + (b.y0 + b.y1) / 2);
    let ch;
    if (ti >= 0 && ti !== pi) {
      const target = s.pages[ti], tr = s.layout.rects[ti];
      const mm = compose(translate(r.x - tr.x, r.y - tr.y), m);
      const out = this.items().map((it) => transformItem(it, mm));
      ch = history.setItems([
        { pageId: page.id, items: page.items.filter((it) => !this.ids.has(it.id)) },
        { pageId: target.id, items: [...target.items, ...out] },
      ]);
      this.pageId = target.id;
    } else {
      const byId = new Map(moved.map((it) => [it.id, it]));
      ch = history.setItems([{ pageId: page.id, items: page.items.map((it) => byId.get(it.id) ?? it) }]);
    }
    if (ch) this.c.changed(ch);
    this.redraw();
  }

  /** Replace the selection page's items (one undo step), then select `ids`. */
  edit(items: Item[], ids: string[] | null): void {
    const page = this.c.s.pages[this.pageIndex()];
    if (!page) return;
    const ch = this.c.history.setItems([{ pageId: page.id, items }]);
    if (ch) this.c.changed(ch);
    if (ids) this.set(page.id, ids); else this.clear();
  }

  pageItems(): Item[] { return this.c.s.pages[this.pageIndex()]?.items ?? []; }
  private has = (it: Item) => this.ids.has(it.id);

  copy(): void { if (this.active) copyItems(this.items()); }
  cut(): void { this.copy(); this.remove(); }
  remove(): void { if (this.active) this.edit(this.pageItems().filter((it) => !this.has(it)), null); }
  duplicate(): void {
    if (!this.active) return;
    const copies = this.items().map((it) => freshCopy(transformItem(structuredClone(it), translate(16, 16))));
    this.edit([...this.pageItems(), ...copies], copies.map((it) => it.id));
  }
  recolor(color: string): void {
    if (!this.active) return;
    this.edit(this.pageItems().map((it) => (this.has(it) && it.type !== 'image' ? { ...it, color, ...(it.type === 'shape' && it.fill ? { fill: color } : {}) } : it)), [...this.ids]);
  }
  /** Restyle the selected text boxes (one undo step). */
  restyleText(patch: Partial<TextStyle>): void {
    if (this.items().some((it) => it.type === 'text')) this.edit(this.pageItems().map((it) => (this.has(it) && it.type === 'text' ? { ...it, ...patch } : it)), [...this.ids]);
  }
  /** Crop the selected image (one undo step); the visible part stays in place. */
  crop(id: string, crop: Crop): void {
    this.edit(this.pageItems().map((it) => (it.id === id && it.type === 'image' ? applyCrop(it, crop) : it)), [...this.ids]);
  }
  toggleFill(): void {
    const i = this.info();
    if (!i || !i.fillable) return;
    this.edit(this.pageItems().map((it) => (this.has(it) && it.type === 'shape' && fillable(it) ? { ...it, fill: i.filled ? null : it.color } : it)), [...this.ids]);
  }
  toFront(): void { if (this.active) this.edit([...this.pageItems().filter((it) => !this.has(it)), ...this.items()], [...this.ids]); }
  toBack(): void { if (this.active) this.edit([...this.items(), ...this.pageItems().filter((it) => !this.has(it))], [...this.ids]); }
  nudge(dx: number, dy: number): void { if (this.active) this.commit(translate(dx, dy)); }

  /** Paste the clipboard centred on surface point (x, y) of page `pi` (default: the view centre). */
  paste(pi: number, x?: number, y?: number): void { pasteClipboard(this, this.c, pi, x, y); }
}

function knob(ctx: CanvasRenderingContext2D, x: number, y: number, edit = false): void {
  ctx.beginPath();
  ctx.arc(x, y, KNOB_R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(31, 95, 191, 0.12)';
  ctx.fill();
  ctx.beginPath();
  if (edit) ctx.rect(x - 5, y - 5, 10, 10); else ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = SELECT_COLOR;
  ctx.stroke();
}
