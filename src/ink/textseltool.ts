/**
 * "Select text" tool: drag over PDF text (word snapped), handles, double / triple tap, a tapped text
 * mark (recolour, change kind, delete) or a typed text box (copy). Draws its overlay on the live canvas
 * and reports a bubble anchor to the UI.
 */
import type { Ctx, Gesture } from './ctx';
import { pageAt } from './layout';
import { prepareLive } from './scene';
import { itemBox, itemHit } from './items';
import { topMark } from './textmark';
import { dragRange, glyphAt, handles, lineAt, moveEnd, pageGlyphs, rangeRects, rangeText, wordAt, type PageGlyphs, type TextRange } from './textsel';
import { toPage } from './view';
import { newId } from '../model/types';
import type { Item, Link, MarkRect, Page, TextMarkItem, TextMarkKind } from './types';
import type { PdfPageText } from '../search/pdfrects';

export interface TextSelInfo {
  /** Bubble anchor (surface px, top centre of the selection). */
  x: number; y: number; bottom: number;
  text: string;
  source: 'pdf' | 'item' | 'mark';
  mark?: { kind: TextMarkKind; color: string; linked: boolean };
}

type Sel =
  | { kind: 'pdf'; pi: number; g: PageGlyphs; range: TextRange }
  | { kind: 'item' | 'mark'; pi: number; id: string };

const HANDLE_PX = 22;
const COLOR = 'rgba(47, 111, 214, 0.28)';
const KNOB = '#2f6fd6';

export class TextSelector {
  private sel: Sel | null = null;
  private cache = new WeakMap<PdfPageText, { page: Page; g: PageGlyphs }>();
  private taps = { t: 0, x: 0, y: 0, n: 0 };
  private warned = new Set<string>();
  private fns = new Set<(i: TextSelInfo | null) => void>();

  constructor(private c: Ctx, private textOf: (page: Page) => PdfPageText | null | undefined, private noText: () => void) {}

  get active(): boolean { return this.sel !== null; }
  onInfo(fn: (i: TextSelInfo | null) => void): () => void { this.fns.add(fn); return () => { this.fns.delete(fn); }; }

  glyphs(page: Page): PageGlyphs | null {
    const t = this.textOf(page);
    if (!t) return null;
    const hit = this.cache.get(t);
    if (hit && hit.page === page) return hit.g;
    const g = pageGlyphs(t, page);
    this.cache.set(t, { page, g });
    return g;
  }

  clear(): void { if (!this.sel) return; this.sel = null; this.draw(); this.emit(); }

  private rects(): { pi: number; rects: MarkRect[] } | null {
    const s = this.sel;
    if (!s) return null;
    if (s.kind === 'pdf') return { pi: s.pi, rects: rangeRects(s.g, s.range) };
    const it = this.c.s.pages[s.pi]?.items.find((i) => i.id === s.id);
    if (!it) return null;
    if (it.type === 'textmark') return { pi: s.pi, rects: it.rects };
    const b = itemBox(it);
    return { pi: s.pi, rects: [{ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }] };
  }

  private screen(pi: number, x: number, y: number): [number, number] {
    const { s } = this.c, r = s.layout.rects[pi], v = s.view;
    return [(r.x + x) * v.scale + v.tx, (r.y + y) * v.scale + v.ty];
  }

  /** Highlight rects and the two handles (surface px). */
  draw(): void {
    const { s } = this.c;
    prepareLive(s, null);
    const rr = this.rects();
    if (!rr) return;
    const ctx = s.live;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.fillStyle = COLOR;
    for (const q of rr.rects) {
      const [x0, y0] = this.screen(rr.pi, q.x, q.y), [x1, y1] = this.screen(rr.pi, q.x + q.w, q.y + q.h);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (this.sel?.kind !== 'pdf') return;
    const hs = handles(rr.rects);
    if (!hs) return;
    ctx.fillStyle = KNOB; ctx.strokeStyle = KNOB; ctx.lineWidth = 2;
    hs.forEach(([x, y, h], k) => {
      const [sx, sy] = this.screen(rr.pi, x, y), len = h * s.view.scale;
      const top = k === 0 ? sy : sy - len;
      ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx, top + len); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx, k === 0 ? top - 5 : top + len + 5, 6, 0, Math.PI * 2); ctx.fill();
    });
  }

  info(): TextSelInfo | null {
    const rr = this.rects(), s = this.sel;
    if (!rr || !s || !rr.rects.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of rr.rects) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
    const [ax, ay] = this.screen(rr.pi, (x0 + x1) / 2, y0), [, by] = this.screen(rr.pi, x1, y1);
    const base = { x: ax, y: ay, bottom: by };
    if (s.kind === 'pdf') return { ...base, text: rangeText(s.g, s.range), source: 'pdf' };
    const it = this.c.s.pages[s.pi].items.find((i) => i.id === s.id)!;
    if (it.type === 'textmark') return { ...base, text: it.text, source: 'mark', mark: { kind: it.kind, color: it.color, linked: !!it.link } };
    return { ...base, text: itemText(it), source: 'item' };
  }

  emit(): void { const i = this.info(); this.fns.forEach((fn) => fn(i)); }

  /** Handle under surface point (x, y)? */
  handleAt(x: number, y: number): 'a' | 'b' | null {
    const rr = this.sel?.kind === 'pdf' ? this.rects() : null;
    const hs = rr && handles(rr.rects);
    if (!rr || !hs) return null;
    const v = this.c.s.view;
    for (const [k, [hx, hy, h]] of hs.entries()) {
      const [sx, sy] = this.screen(rr.pi, hx, hy);
      const cy = k === 0 ? sy - 5 : sy + 5, mid = k === 0 ? sy + (h * v.scale) / 2 : sy - (h * v.scale) / 2;
      if (Math.hypot(x - sx, y - cy) <= HANDLE_PX || Math.hypot(x - sx, y - mid) <= HANDLE_PX * 0.6) return k === 0 ? 'a' : 'b';
    }
    return null;
  }

  private local(sx: number, sy: number): { pi: number; x: number; y: number } | null {
    const { s } = this.c;
    const [wx, wy] = toPage(s.view, sx, sy);
    const pi = pageAt(s.layout, wx, wy);
    if (pi < 0) return null;
    const r = s.layout.rects[pi];
    return { pi, x: wx - r.x, y: wy - r.y };
  }

  /** Pointer-down with the tool (or a finger in read-only lock). */
  start(sx: number, sy: number): Gesture | null {
    const now = performance.now();
    const t = this.taps;
    t.n = now - t.t < 380 && Math.hypot(sx - t.x, sy - t.y) < 14 ? t.n + 1 : 1;
    Object.assign(t, { t: now, x: sx, y: sy });
    // A quick repeat tap (word → line) wins over the handle of the word it just selected.
    const end = t.n < 2 ? this.handleAt(sx, sy) : null;
    if (end && this.sel?.kind === 'pdf') return this.dragHandle(this.sel, end);
    const p = this.local(sx, sy);
    if (!p) { this.clear(); return null; }
    const page = this.c.s.pages[p.pi];
    const tol = 6 / this.c.s.view.scale;
    const g = page.paper.pdf ? this.glyphs(page) : null;
    const k = g ? glyphAt(g, p.x, p.y, tol) : -1;
    if (g && k >= 0 && t.n >= 2) {
      const range = t.n === 2 ? wordAt(g.text, g.glyphs[k].i) : lineAt(g, k);
      this.set({ kind: 'pdf', pi: p.pi, g, range });
      return null;
    }
    const mark = topMark(page.items, p.x, p.y, tol);
    if (mark && k < 0) { this.set({ kind: 'mark', pi: p.pi, id: mark.id }); return null; }
    if (g && k >= 0) return this.dragText(p.pi, g, k, mark?.id ?? null);
    const typed = topText(page.items, p.x, p.y, tol);
    if (typed) { this.set({ kind: 'item', pi: p.pi, id: typed.id }); return null; }
    // Nothing selectable on this page at all (scanned PDF, or a plain page without typed text): say so once.
    const noPdfText = page.paper.pdf ? !!g && !g.glyphs.length : true;
    const noTyped = !page.items.some((it) => it.type === 'text' || it.type === 'note' || it.type === 'table');
    if (noPdfText && noTyped && !this.warned.has(page.id)) { this.warned.add(page.id); this.noText(); }
    this.clear();
    return null;
  }

  private set(s: Sel | null): void { this.sel = s; this.draw(); this.emit(); }

  private dragText(pi: number, g: PageGlyphs, k0: number, markId: string | null): Gesture {
    let moved = false;
    const prev = this.sel;
    this.sel = { kind: 'pdf', pi, g, range: wordAt(g.text, g.glyphs[k0].i) };
    this.fns.forEach((fn) => fn(null));
    return {
      move: (samples) => {
        const n = samples.length;
        if (n < 3) return;
        const p = this.local(samples[n - 3], samples[n - 2]);
        if (!p || p.pi !== pi) return;
        const k1 = glyphAt(g, p.x, p.y, 30);
        if (k1 < 0) return;
        if (k1 !== k0) moved = true;
        this.sel = { kind: 'pdf', pi, g, range: dragRange(g, k0, k1) };
        this.draw();
      },
      end: () => {
        // A plain tap on a mark selects the mark; a tap elsewhere on text clears.
        if (!moved && markId) { this.set({ kind: 'mark', pi, id: markId }); return; }
        if (!moved && prev) { this.set(null); return; }
        if (!moved) { this.set(null); return; }
        this.draw(); this.emit();
      },
      redraw: () => this.draw(),
    };
  }

  private dragHandle(s: Extract<Sel, { kind: 'pdf' }>, end0: 'a' | 'b'): Gesture {
    let end = end0;
    this.fns.forEach((fn) => fn(null));
    return {
      move: (samples) => {
        const n = samples.length;
        const p = n >= 3 ? this.local(samples[n - 3], samples[n - 2]) : null;
        if (!p || p.pi !== s.pi || this.sel?.kind !== 'pdf') return;
        const k = glyphAt(s.g, p.x, p.y, 30);
        if (k < 0) return;
        const r = moveEnd(s.g, this.sel.range, end, k);
        end = r.end;
        this.sel = { ...s, range: r.range };
        this.draw();
      },
      end: () => { this.draw(); this.emit(); },
      redraw: () => this.draw(),
    };
  }

  /** Selected PDF text becomes a mark (optionally carrying a link); returns its id. */
  mark(kind: TextMarkKind, color: string, link?: Link): string | null {
    const s = this.sel;
    if (s?.kind !== 'pdf') return null;
    const rects = rangeRects(s.g, s.range);
    if (!rects.length) return null;
    const it: TextMarkItem = { type: 'textmark', id: newId(), kind, color, rects, text: rangeText(s.g, s.range) };
    if (link) it.link = link;
    const page = this.c.s.pages[s.pi];
    this.c.changed(this.c.history.add(page.id, it));
    this.set({ kind: 'mark', pi: s.pi, id: it.id });
    return it.id;
  }

  /** Change or delete the selected mark (one undo step). */
  editMark(patch: Partial<Pick<TextMarkItem, 'kind' | 'color'>> | null): void {
    const s = this.sel;
    if (s?.kind !== 'mark') return;
    const page = this.c.s.pages[s.pi];
    const before = page.items;
    const after = patch ? before.map((i) => (i.id === s.id && i.type === 'textmark' ? { ...i, ...patch } : i)) : before.filter((i) => i.id !== s.id);
    const c = this.c.history.commitItems(page.id, before, after);
    if (c) this.c.changed(c);
    if (!patch) this.set(null); else { this.draw(); this.emit(); }
  }
}

/** Plain text of a typed text item (text box, sticky note, table). */
export function itemText(it: Item): string {
  if (it.type === 'text' || it.type === 'note') return it.text;
  if (it.type === 'table') return it.cells.map((row) => row.map((c) => c.text).join('\t')).join('\n');
  return '';
}

function topText(items: readonly Item[], x: number, y: number, tol: number): Item | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if ((it.type === 'text' || it.type === 'note' || it.type === 'table') && itemHit(it, x, y, x, y, tol)) return it;
  }
  return null;
}
