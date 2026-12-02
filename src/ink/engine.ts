import { context, makeCanvas } from './surface';
import { DEFAULT_TOOLS, type Ctx, type Gesture, type ToolSettings } from './ctx';
import type { Box } from './geometry';
import type { Engine, EngineOptions, EngineState, InputMode } from './engineTypes';
import { History, type Change } from './history';
import { attachInput } from './input';
import { startEraser } from './eraser';
import { startInk } from './inktool';
import { Laser } from './laser';
import { startTape, tapTape } from './tapetool';
import { startLasso } from './lassotool';
import { computeLayout, mostVisible, pageAt } from './layout';
import { createPageOps } from './pageops';
import { PdfBackground } from './pdfbg';
import { BackgroundCache } from './render';
import { prepareLive, renderBase, type Scene } from './scene';
import { startSelectionDrag } from './seldrag';
import { runAction, selectionKey } from './selkeys';
import { Selection } from './selection';
import { startShape } from './shapetool';
import { centreOn, clampView, fitWidth, panBy, toPage, viewRect, zoomAt } from './view';
import { createStrip } from './strip';
import { clipboardItems } from './clipboard';
import { imageBitmaps } from './images';
import { createObjectApi } from './objects';
import { DEFAULT_TEXT_STYLE, startTextTap, TextEdit, textTapper } from './textedit';

export type { Engine, EngineOptions, EngineState, InputMode, Mark, SavedView, SelectionAction } from './engineTypes';

export function createEngine(container: HTMLElement, opts: EngineOptions): Engine {
  const baseCanvas = makeCanvas();
  const liveCanvas = makeCanvas();
  container.append(baseCanvas, liveCanvas);
  const history = new History(opts.pages);
  const s: Scene = {
    base: context(baseCanvas), live: context(liveCanvas), pages: history.pages,
    layout: computeLayout(history.pages), view: { scale: 1, tx: 0, ty: 0 }, dpr: 1, width: 0, height: 0,
    bg: new BackgroundCache(), hideIds: null, hidePage: -1, editId: null, marks: null,
    pdf: new PdfBackground(() => scheduleRender(), () => busy()),
  };
  const listeners = new Set<(st: EngineState) => void>();
  const viewFns = new Set<() => void>();
  const textStyle = { current: DEFAULT_TEXT_STYLE };
  const strip = createStrip(container, opts.addPageLabel, () => ops.addPageAfter(s.pages.length - 1));

  let userMovedView = !!opts.view;
  const t: ToolSettings = structuredClone(DEFAULT_TOOLS);
  const mode: InputMode = { fingerDraw: false, readOnly: false };
  let gesture: Gesture | null = null;
  let raf = 0, viewTimer = 0, disposed = false, pageIndex = 0;
  /** Pending repaint: the whole view, or only `dirty` (world units). */
  let full = false, dirty: Box | null = null;
  const laser = new Laser(s, liveCanvas);

  const busy = () => gesture !== null;

  const state = (): EngineState => ({
    canUndo: history.canUndo, canRedo: history.canRedo, pageIndex, pageCount: s.pages.length,
  });
  const notify = () => { const st = state(); listeners.forEach((fn) => fn(st)); };

  function frame(): void {
    const d = full ? null : dirty;
    full = false; dirty = null;
    renderBase(s, d);
    if (!gesture && sel.active && !d) sel.drawOverlay();
  }

  function request(): void {
    if (raf || disposed) return;
    raf = requestAnimationFrame(() => { raf = 0; frame(); });
  }
  function scheduleRender(): void { full = true; request(); }
  /** Repaint only box `b` (page-local units of page `pi`); coalesced per frame. */
  function renderRegion(pi: number, b: Box): void {
    const r = s.layout.rects[pi];
    if (!r) return;
    const w = { x0: b.x0 + r.x, y0: b.y0 + r.y, x1: b.x1 + r.x, y1: b.y1 + r.y };
    dirty = dirty ? { x0: Math.min(dirty.x0, w.x0), y0: Math.min(dirty.y0, w.y0), x1: Math.max(dirty.x1, w.x1), y1: Math.max(dirty.y1, w.y1) } : w;
    request();
  }

  /** Clamp, recompute the visible page, move the strip, schedule a save of the position. */
  function viewChanged(): void {
    s.view = clampView(s.view, s.layout.bounds, s.width, s.height);
    strip.place(s.layout.strip, s.view);
    const idx = mostVisible(s.layout, viewRect(s.view, s.width, s.height));
    if (idx !== pageIndex) { pageIndex = idx; notify(); }
    scheduleRender();
    if (sel.active) sel.emit();
    sel.hideBubble();
    viewFns.forEach((fn) => fn());
    if (opts.onView) {
      window.clearTimeout(viewTimer);
      viewTimer = window.setTimeout(() => opts.onView?.(savedView()), 500);
    }
  }

  function savedView() {
    const r = s.layout.rects[pageIndex];
    const [cx, cy] = toPage(s.view, s.width / 2, s.height / 2);
    return { page: pageIndex, scale: s.view.scale, ox: cx - r.x, oy: cy - r.y };
  }

  function initialView(): void {
    const sv = opts.view;
    const r = s.layout.rects[sv ? Math.min(sv.page, s.pages.length - 1) : 0];
    s.view = fitWidth(s.width, s.height, r.w, r.h, r.y);
    if (sv && sv.scale > 0) {
      const scale = sv.scale;
      s.view = { scale, tx: s.width / 2 - (r.x + sv.ox) * scale, ty: s.height / 2 - (r.y + sv.oy) * scale };
    }
  }

  function resize(): void {
    const rect = container.getBoundingClientRect();
    const nextDpr = window.devicePixelRatio || 1;
    if (rect.width === s.width && rect.height === s.height && nextDpr === s.dpr) return;
    const first = s.width === 0;
    s.width = rect.width; s.height = rect.height; s.dpr = nextDpr;
    for (const c of [baseCanvas, liveCanvas]) {
      c.width = Math.max(1, Math.round(s.width * s.dpr));
      c.height = Math.max(1, Math.round(s.height * s.dpr));
    }
    if (first || !userMovedView) initialView();
    viewChanged();
    gesture?.redraw?.(); // the live canvas was just blanked
    full = true;
    frame(); // synchronously: resizing just blanked the canvas
  }

  /** Apply a history result: relayout if needed, stamp pages, tell the owner, redraw. */
  function changed(c: Change, render = true): void {
    const t = Date.now();
    for (const id of c.pageIds) { const p = history.page(id); if (p) p.updatedAt = t; }
    if (c.structure) s.layout = computeLayout(s.pages);
    opts.onChange(c, s.pages);
    if (c.structure) { viewChanged(); sel.validate(); }
    notify();
    if (render) scheduleRender();
  }

  const ctx: Ctx = {
    s, history, liveEl: liveCanvas, sel: null as unknown as Selection,
    changed, scheduleRender, renderRegion, renderNow: () => renderBase(s),
    pen: () => t,
    assetExists: opts.assetExists, notice: opts.onNotice, externalPaste: !!opts.onPasteExternal,
  };
  const sel = new Selection(ctx);
  ctx.sel = sel;
  const text = new TextEdit(ctx);
  ctx.tapText = textTapper(ctx, text);
  const offImages = imageBitmaps.onReady(() => scheduleRender());

  const ops = createPageOps(history, () => pageIndex, changed, (i) => api.scrollToPage(i), busy);

  const selecting = () => t.tool === 'lasso' || t.tool === 'shape';

  const detachInput = attachInput(container, {
    mode,
    strokeStart(sx, sy, pressure) {
      sel.hideBubble();
      if (text.active) { text.commit(); if (t.tool === 'text') return; }
      const grab = selecting() ? sel.hit(sx, sy) : null;
      if (grab !== null) { gesture = startSelectionDrag(ctx, grab, sx, sy); return; }
      sel.clear();
      if (t.tool === 'laser') { gesture = laser.start(sx, sy); return; }
      const [wx, wy] = toPage(s.view, sx, sy);
      const pi = pageAt(s.layout, wx, wy);
      if (pi < 0) return; // pen-down outside any page does nothing
      const tool = t.tool;
      if (tool === 'eraser') gesture = startEraser(ctx, pi, sx, sy);
      else if (tool === 'lasso') gesture = startLasso(ctx, pi, sx, sy);
      else if (tool === 'shape') gesture = startShape(ctx, pi, sx, sy);
      else if (tool === 'text') gesture = startTextTap(ctx, pi, sx, sy, text, () => textStyle.current);
      else if (tool === 'tape') gesture = startTape(ctx, pi, sx, sy);
      else gesture = startInk(ctx, pi, sx, sy, pressure);
    },
    strokeMove(samples, predicted) {
      gesture?.move(samples, predicted);
    },
    strokeEnd() {
      const g = gesture;
      gesture = null;
      g?.end();
    },
    grab: (x, y) => selecting() && sel.hit(x, y) !== null,
    tap(x, y) {
      if (busy() || text.active) return false;
      const [wx, wy] = toPage(s.view, x, y);
      const pi = pageAt(s.layout, wx, wy);
      const r = s.layout.rects[pi];
      return pi >= 0 && tapTape(ctx, pi, wx - r.x, wy - r.y, 8);
    },
    context(x, y) {
      if (t.tool !== 'lasso' || busy()) return;
      const [wx, wy] = toPage(s.view, x, y);
      const pi = pageAt(s.layout, wx, wy);
      if (pi >= 0 && !sel.hit(x, y)) sel.showBubble(pi, x, y);
    },
    key: (e) => !busy() && !text.active && selectionKey(sel, e),
    pan(dx, dy) {
      if (busy()) return;
      s.view = panBy(s.view, dx, dy);
      userMovedView = true;
      viewChanged();
    },
    zoom(x, y, factor) {
      if (busy()) return;
      s.view = zoomAt(s.view, x, y, factor);
      userMovedView = true;
      viewChanged();
    },
    undo: () => api.undo(),
    redo: () => api.redo(),
  });

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  window.addEventListener('resize', resize);
  resize();

  const api: Engine = {
    ...ops,
    ...createObjectApi({
      s, history, sel, text, changed, scheduleRender, pageIndex: () => pageIndex, busy, viewFns, textStyle,
      useLasso: () => { t.tool = 'lasso'; },
      pan: (dx, dy) => { s.view = panBy(s.view, dx, dy); userMovedView = true; viewChanged(); },
    }),
    setTool(next) {
      if (next === t.tool) return;
      text.commit();
      t.tool = next;
      if (!busy()) { laser.stop(); sel.clear(); sel.hideBubble(); }
    },
    setOptions(o) { Object.assign(t, o); },
    undo() { if (busy()) return; text.commit(); sel.clear(); const c = history.undo(); if (c) changed(c); },
    redo() { if (busy()) return; text.commit(); sel.clear(); const c = history.redo(); if (c) changed(c); },
    scrollToRect(i, b) {
      const r = s.layout.rects[i];
      if (!r) return;
      s.view = centreOn(s.view, s.width, s.height, r.x + b.x + b.w / 2, r.y + b.y + b.h / 2);
      userMovedView = true;
      viewChanged();
    },
    setMarks(m) { s.marks = m; scheduleRender(); },
    setInputMode(m) { Object.assign(mode, m); if (m.readOnly && !busy()) { text.commit(); sel.clear(); sel.hideBubble(); } },
    scrollToPage(i) {
      const r = s.layout.rects[Math.max(0, Math.min(i, s.pages.length - 1))];
      if (!r) return;
      s.view = { ...s.view, ty: 72 - r.y * s.view.scale };
      userMovedView = true;
      viewChanged();
    },
    pages: () => s.pages,
    subscribe(fn) {
      listeners.add(fn);
      fn(state());
      return () => { listeners.delete(fn); };
    },
    subscribeSelection: (fn) => sel.onInfo(fn),
    subscribeBubble: (fn) => sel.onBubble(fn),
    selectionAction(a) { if (!busy()) runAction(sel, a); },
    recolorSelection(c) { if (!busy()) sel.recolor(c); },
    paste() {
      if (busy()) return;
      const b = sel.bubble;
      if (!clipboardItems()) { sel.hideBubble(); opts.onPasteExternal?.(b && { x: b.x, y: b.y }); return; }
      if (b) sel.paste(b.pi, b.x, b.y); else sel.paste(pageIndex);
    },
    dismissBubble: () => sel.hideBubble(),
    commitPending() { if (!disposed) text.commit(); },
    dispose() {
      if (disposed) return;
      const g = gesture; gesture = null; g?.end(); // a stroke in progress is kept, not dropped
      text.commit();
      disposed = true;
      offImages();
      viewFns.clear();
      if (opts.onView) { window.clearTimeout(viewTimer); opts.onView(savedView()); }
      cancelAnimationFrame(raf);
      laser.stop();
      detachInput();
      ro.disconnect();
      window.removeEventListener('resize', resize);
      listeners.clear();
      strip.remove();
      s.bg.clear();
      s.pdf.dispose();
      baseCanvas.remove();
      liveCanvas.remove();
    },
  };
  prepareLive(s, null);
  return api;
}
