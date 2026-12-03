import type { Box } from './geometry';
import type { Layout, PageRect } from './layout';
import { visiblePages } from './layout';
import { drawBacking } from './backing';
import { imageBitmaps } from './images';
import { DESK_COLOR, drawPaper, PAPER_FILL } from './paper';
import { drawBoardBg } from './boardbg';
import type { PdfBackground } from './pdfbg';
import { BackgroundCache, drawItems } from './render';
import type { Item, Page } from './types';
import type { ItemFx } from './playfx';
import { viewRect, type View } from './view';

/** The engine's mutable view state, shared with the render functions below. */
export interface Scene {
  base: CanvasRenderingContext2D;
  live: CanvasRenderingContext2D;
  pages: Page[];
  layout: Layout;
  view: View;
  dpr: number;
  width: number;
  height: number;
  bg: BackgroundCache;
  /** PDF page bitmaps (async; requests a repaint when one is ready). */
  pdf: PdfBackground;
  /** Ids hidden from the base canvas on page `hidePage` (erased so far, or a dragged selection). */
  hideIds: Set<string> | null;
  hidePage: number;
  /** Item drawn by a DOM overlay instead (text being edited, image being cropped). */
  editId: string | null;
  /** Search highlights per page id, page-local units (`cur`: the current hit). */
  marks: Map<string, Mark[]> | null;
  /** Note playback effect (dim / glow per item), set by the player; null = draw normally. */
  fx?: ItemFx | null;
  /** Whiteboard: one endless page, no edge or shadow, tiled background. */
  board?: boolean;
  /** Colour around the pages instead of the desk (presentation: black). */
  desk?: string | null;
  /** Presentation: draw only this page (no neighbours beside it). */
  only?: number | null;
  /** Presentation ink per page id: drawn, never stored (null = pen writes normally). */
  temp?: Map<string, Item[]> | null;
}

export interface Mark { x: number; y: number; w: number; h: number; cur?: boolean }

function drawMarks(ctx: CanvasRenderingContext2D, marks: Mark[]): void {
  for (const m of marks) {
    ctx.fillStyle = m.cur ? 'rgba(255, 140, 0, 0.42)' : 'rgba(255, 214, 0, 0.36)';
    ctx.fillRect(m.x - 1, m.y - 1, m.w + 2, m.h + 2);
  }
}

/** Device-pixel transform mapping page-local units of rect `r` to the canvas. */
export function pageTransform(s: Scene, ctx: CanvasRenderingContext2D, r: PageRect): void {
  const k = s.dpr * s.view.scale;
  ctx.setTransform(k, 0, 0, k, s.dpr * (r.x * s.view.scale + s.view.tx), s.dpr * (r.y * s.view.scale + s.view.ty));
}

export function clipPage(ctx: CanvasRenderingContext2D, r: PageRect): void {
  ctx.beginPath();
  ctx.rect(0, 0, r.w, r.h);
  ctx.clip();
}

/**
 * Repaint of the base canvas: desk, visible pages (cached paper bitmaps) and their ink.
 * `dirty` (world units) limits the repaint to that region (eraser); null = everything.
 */
export function renderBase(s: Scene, dirty: Box | null = null): void {
  const { base, view, dpr } = s;
  base.setTransform(1, 0, 0, 1, 0, 0);
  base.globalAlpha = 1;
  base.globalCompositeOperation = 'source-over';
  let vr = viewRect(view, s.width, s.height);
  base.save();
  if (dirty) {
    vr = { x0: Math.max(vr.x0, dirty.x0), y0: Math.max(vr.y0, dirty.y0), x1: Math.min(vr.x1, dirty.x1), y1: Math.min(vr.y1, dirty.y1) };
    if (vr.x0 >= vr.x1 || vr.y0 >= vr.y1) { base.restore(); return; }
    const k = dpr * view.scale;
    const X0 = Math.floor(vr.x0 * k + dpr * view.tx) - 1, Y0 = Math.floor(vr.y0 * k + dpr * view.ty) - 1;
    const X1 = Math.ceil(vr.x1 * k + dpr * view.tx) + 1, Y1 = Math.ceil(vr.y1 * k + dpr * view.ty) + 1;
    base.beginPath();
    base.rect(X0, Y0, X1 - X0, Y1 - Y0);
    base.clip();
  }
  base.fillStyle = s.desk ?? DESK_COLOR;
  base.fillRect(0, 0, base.canvas.width, base.canvas.height);
  const k = dpr * view.scale;
  if (s.board) { renderBoard(s, vr, k); base.restore(); return; }
  const shown = new Set<string>();
  for (const i of visiblePages(s.layout, vr)) {
    if (s.only != null && i !== s.only) continue;
    const r = s.layout.rects[i];
    const page = s.pages[i];
    const X = dpr * (r.x * view.scale + view.tx);
    const Y = dpr * (r.y * view.scale + view.ty);
    const W = r.w * k;
    const H = r.h * k;
    base.save();
    // Shadow parameters are in device pixels and ignore the transform.
    base.shadowColor = 'rgba(60, 50, 40, 0.16)';
    base.shadowBlur = 18 * dpr;
    base.shadowOffsetY = 4 * dpr;
    base.fillStyle = PAPER_FILL[page.paper.color] ?? '#fff';
    base.fillRect(X, Y, W, H);
    base.restore();

    // PDF / image pages: that bitmap (paper colour until it is ready) instead of a template; ink always on top.
    const { pdf, image } = page.paper;
    if (pdf) shown.add(page.id);
    const backed = !!(pdf || image);
    const bitmap = backed ? null : s.bg.get(page, k);
    base.save();
    if (bitmap) base.drawImage(bitmap.canvas, Math.round(X), Math.round(Y), W, H); // whole px: crisp lines
    pageTransform(s, base, r);
    clipPage(base, r);
    if (backed) drawBacking(base, page, pdf ? s.pdf.draw(page, k) : imageBitmaps.get(image!.assetId));
    else if (!bitmap) drawPaper(base, page.paper, r.w, r.h, k);
    const local: Box = { x0: vr.x0 - r.x, y0: vr.y0 - r.y, x1: vr.x1 - r.x, y1: vr.y1 - r.y };
    drawItems(base, page, local, i === s.hidePage && s.hideIds ? s.hideIds : undefined, s.editId, s.fx);
    const marks = s.marks?.get(page.id);
    if (marks) drawMarks(base, marks);
    const tmp = s.temp?.get(page.id);
    if (tmp) drawItems(base, { ...page, items: tmp }, local);
    base.restore();
  }
  base.restore();
  if (!dirty) s.pdf.frame(shown);
}

/** Whiteboard: background for the visible region only, then the (spatially indexed) items. */
function renderBoard(s: Scene, vr: Box, k: number): void {
  const r = s.layout.rects[0], page = s.pages[0];
  if (!r || !page) return;
  const base = s.base;
  base.save();
  pageTransform(s, base, r);
  clipPage(base, r);
  const local: Box = { x0: vr.x0 - r.x, y0: vr.y0 - r.y, x1: vr.x1 - r.x, y1: vr.y1 - r.y };
  drawBoardBg(base, page.paper, local, k);
  drawItems(base, page, local, s.hidePage === 0 && s.hideIds ? s.hideIds : undefined, s.editId, s.fx);
  const marks = s.marks?.get(page.id);
  if (marks) drawMarks(base, marks);
  base.restore();
}

/** Live canvas: reset, then transform + clip to page rect `r` (null = plain view, no clip). */
export function prepareLive(s: Scene, r: PageRect | null): void {
  const ctx = s.live;
  ctx.restore(); // drop a previous clip (no-op when the state stack is empty)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  if (r) { pageTransform(s, ctx, r); clipPage(ctx, r); }
}
