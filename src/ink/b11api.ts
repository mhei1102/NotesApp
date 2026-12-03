/**
 * Elements, links and text selection inside the engine: placing element items, link hits (taps, pen
 * long-press, read-only taps), link glyphs, the "select text" tool and text marks.
 */
import type { Ctx, Gesture, ToolSettings } from './ctx';
import type { InputMode } from './engineTypes';
import { pageAt } from './layout';
import { linkAt, linkCorner, type LinkHit } from './linkhit';
import { pdfPageLinks, type PageLinkArea } from './pdflinks';
import { pasteItems } from './selpaste';
import { TextSelector, type TextSelInfo } from './textseltool';
import { toPage } from './view';
import type { Item, Link, Page, TextMarkItem, TextMarkKind } from './types';
import type { PdfPageText } from '../search/pdfrects';

/** A link was tapped: `open` it now, or offer open / edit / remove (`menu`). Surface px. */
export interface LinkEvent { hit: LinkHit; x: number; y: number; how: 'open' | 'menu' }

export interface B11Api {
  /** Place copies of `items` centred on surface point (x, y) or the view centre; selects them. */
  placeItems(items: readonly Item[], at?: { x: number; y: number } | null): void;
  /** Set (null: remove) the link of every selected item. */
  setSelectionLink(link: Link | null): void;
  /** Change (null: remove) the link of item `id` (a link bubble's edit / remove). */
  setItemLink(id: string, link: Link | null): void;
  subscribeTextSel(fn: (i: TextSelInfo | null) => void): () => void;
  /** Mark the selected PDF text; with a link, an underline that carries it. */
  markText(kind: TextMarkKind, color: string, link?: Link): void;
  /** Recolour / change / delete (null) the selected text mark. */
  editMark(patch: Partial<Pick<TextMarkItem, 'kind' | 'color'>> | null): void;
  clearTextSel(): void;
  /** Items of the current selection (for "add as element" and the link sheet). */
  selectedItems(): Item[];
}

export interface B11Deps {
  c: Ctx;
  t: ToolSettings;
  mode: InputMode;
  pageIndex(): number;
  busy(): boolean;
  pdfText?(assetId: string, pageIndex: number): PdfPageText | null | undefined;
  onLink?(e: LinkEvent): void;
  noText?(): void;
  useLasso(): void;
}

const INK = new Set(['pen', 'pencil', 'highlighter', 'shape', 'tape', 'eraser']);
const HOLD_MS = 550;

export function createB11(d: B11Deps) {
  const { c } = d;
  const textOf = (page: Page) => (page.paper.pdf ? d.pdfText?.(page.paper.pdf.assetId, page.paper.pdf.pageIndex) : null);
  const tsel = new TextSelector(c, textOf, () => d.noText?.());
  const areas = new WeakMap<PdfPageText, { page: Page; pages: readonly Page[]; a: PageLinkArea[] }>();

  function pdfAreas(page: Page): PageLinkArea[] {
    const t = textOf(page);
    if (!t?.links?.length) return [];
    const hit = areas.get(t);
    if (hit && hit.page === page && hit.pages === c.s.pages) return hit.a;
    const a = pdfPageLinks(t, page, c.s.pages);
    areas.set(t, { page, pages: c.s.pages, a });
    return a;
  }

  /** Link under surface point (x, y). */
  function linkAtSurface(x: number, y: number): LinkHit | null {
    const [wx, wy] = toPage(c.s.view, x, y);
    const pi = pageAt(c.s.layout, wx, wy);
    if (pi < 0) return null;
    const r = c.s.layout.rects[pi], page = c.s.pages[pi];
    return linkAt(page.items, wx - r.x, wy - r.y, 6 / c.s.view.scale, pdfAreas(page));
  }

  function editLink(pageId: string, ids: Set<string>, link: Link | null): void {
    const page = c.s.pages.find((p) => p.id === pageId);
    if (!page) return;
    const after = page.items.map((it) => {
      if (!ids.has(it.id)) return it;
      const n = { ...it } as Item;
      if (link) n.link = link; else delete n.link;
      return n;
    });
    const ch = c.history.commitItems(page.id, page.items, after);
    if (ch) c.changed(ch);
  }

  /** Pen long-press on a link: the pen's gesture runs, and if the pen holds still the link menu opens (the dot is dropped). */
  function holdWrap(g: Gesture, hit: LinkHit, x: number, y: number): Gesture {
    const depth = c.history.depth;
    let fired = false;
    const timer = window.setTimeout(() => { fired = true; d.onLink?.({ hit, x, y, how: 'menu' }); }, HOLD_MS);
    return {
      move(samples, predicted) {
        const n = samples.length;
        if (!fired && n >= 3 && Math.hypot(samples[n - 3] - x, samples[n - 2] - y) > 6) window.clearTimeout(timer);
        if (!fired) g.move(samples, predicted);
      },
      end() {
        window.clearTimeout(timer);
        g.end();
        if (fired && INK.has(d.t.tool) && c.history.depth > depth) { const ch = c.history.dropLast(); if (ch) c.changed(ch); }
      },
      redraw: () => g.redraw?.(),
    };
  }

  const hooks = {
    tsel,
    /** Pointer-down before the tool runs: text selection, or a pen long-press watch. */
    start(x: number, y: number, run: () => Gesture | null): Gesture | null {
      if (d.t.tool === 'textselect' || d.mode.readOnly) return tsel.start(x, y);
      tsel.clear();
      const g = run();
      if (!g || d.t.tool === 'lasso' || d.t.tool === 'laser') return g;
      const hit = linkAtSurface(x, y);
      return hit ? holdWrap(g, hit, x, y) : g;
    },
    /** A quick finger tap (or any tap in read-only lock). */
    tap(x: number, y: number): boolean {
      const hit = linkAtSurface(x, y);
      if (hit && d.mode.readOnly) { d.onLink?.({ hit, x, y, how: 'open' }); return true; }
      // With the select-text tool a tap selects (linked text too); otherwise a link shows its menu.
      if (hit && !d.mode.fingerDraw && d.t.tool !== 'textselect') { d.onLink?.({ hit, x, y, how: 'menu' }); return true; }
      if (d.mode.readOnly || d.t.tool === 'textselect') { tsel.start(x, y)?.end(); return tsel.active; }
      return false;
    },
    /** Read-only lock: a finger on a selection handle drags it instead of panning. */
    grabReadOnly: (x: number, y: number) => tsel.handleAt(x, y) !== null,
    /** After each base repaint: link glyphs, then the text selection overlay. */
    frame(gesture: boolean): void {
      drawLinkGlyphs(c);
      if (!gesture && tsel.active) tsel.draw();
    },
    viewChanged(): void { if (tsel.active) { tsel.draw(); tsel.emit(); } },
  };

  const api: B11Api = {
    placeItems(items, at) {
      if (d.busy() || d.mode.readOnly || !items.length) return;
      tsel.clear();
      d.useLasso();
      pasteItems(c.sel, c, [...items], d.pageIndex(), at?.x, at?.y);
    },
    setSelectionLink(link) {
      if (d.busy() || !c.sel.active) return;
      const page = c.s.pages[c.sel.pageIndex()];
      const ids = c.sel.items().map((i) => i.id);
      editLink(page.id, new Set(ids), link);
      c.sel.set(page.id, ids);
    },
    setItemLink(id, link) {
      const page = c.s.pages.find((p) => p.items.some((i) => i.id === id));
      if (page && !d.busy()) editLink(page.id, new Set([id]), link);
    },
    subscribeTextSel: (fn) => tsel.onInfo(fn),
    markText(kind, color, link) { tsel.mark(kind, color, link); },
    editMark(patch) { tsel.editMark(patch); },
    clearTextSel: () => tsel.clear(),
    selectedItems: () => (c.sel.active ? c.sel.items() : []),
  };
  return { api, hooks };
}

/** Small chain-link badge at the top-right of each visible linked item (drawn opaque, so repeats are harmless). */
function drawLinkGlyphs(c: Ctx): void {
  const { s } = c;
  const ctx = s.base;
  const R = 8;
  ctx.save();
  ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  s.pages.forEach((page, pi) => {
    const r = s.layout.rects[pi];
    if (!r) return;
    for (const it of page.items) {
      if (!it.link || it.type === 'textmark') continue;
      const [lx, ly] = linkCorner(it);
      const x = (r.x + lx) * s.view.scale + s.view.tx, y = (r.y + ly) * s.view.scale + s.view.ty;
      if (x < -R || y < -R || x > s.width + R || y > s.height + R) continue;
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fillStyle = '#2f6fd6'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 3.2, y + 3.2); ctx.lineTo(x + 3.2, y - 3.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 2.4, y + 2.4, 2.2, Math.PI * 0.25, Math.PI * 1.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 2.4, y - 2.4, 2.2, Math.PI * 1.25, Math.PI * 2.25); ctx.stroke();
    }
  });
  ctx.restore();
}

export type { TextSelInfo, LinkHit };
