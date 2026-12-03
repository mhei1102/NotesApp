import { context, makeCanvas } from './surface';
import { DEFAULT_TOOLS, type Ctx, type Gesture, type ToolSettings } from './ctx';
import type { Box } from './geometry';
import type { Engine, EngineOptions, EngineState, InputMode } from './engineTypes';
import { History, type Change } from './history';
import { attachInput, type InputSink } from './input';
import { Laser } from './laser';
import { computeLayout, mostVisible, pageAt } from './layout';
import { createPageOps } from './pageops';
import { PdfBackground } from './pdfbg';
import { BackgroundCache } from './render';
import { prepareLive, renderBase, type Scene } from './scene';
import { startSelectionDrag } from './seldrag';
import { selectionKey } from './selkeys';
import { Selection } from './selection';
import { panBy, toPage, viewRect, zoomAt, type View } from './view';
import { createViewApi } from './viewapi';
import { createExtras } from './extras';
import { project } from './ruler';
import { topHit } from './select';
import { createStrip } from './strip';
import { imageBitmaps } from './images';
import { createObjectApi } from './objects';
import { DEFAULT_TEXT_STYLE, TextEdit, textTapper } from './textedit';
import { tapTape } from './tapetool';
import { createSelApi } from './selapi';
import { createModes } from './modes';
import { startTool, trackShift } from './tooldispatch';
import { attachNewInk, createRichApi, richTapGesture, tapRich } from './richapi';
import type { BoxStyle, Item } from './types';
import { createB11 } from './b11api';
import { createB12 } from './b12api';

export type { Engine, EngineOptions, EngineState, InputMode, Mark, SavedView, SelectionAction } from './engineTypes';

export function createEngine(container: HTMLElement, opts: EngineOptions): Engine {
  const baseCanvas = makeCanvas();
  const liveCanvas = makeCanvas();
  container.append(baseCanvas, liveCanvas);
  const history = opts.doc?.history ?? new History(opts.pages);
  const s: Scene = {
    base: context(baseCanvas), live: context(liveCanvas), pages: history.pages, board: !!opts.board,
    layout: computeLayout(history.pages), view: { scale: 1, tx: 0, ty: 0 }, dpr: 1, width: 0, height: 0,
    bg: new BackgroundCache(), hideIds: null, hidePage: -1, editId: null, marks: null,
    pdf: new PdfBackground(() => scheduleRender(), () => busy()),
  };
  const listeners = new Set<(st: EngineState) => void>();
  const viewFns = new Set<() => void>();
  const textStyle = { current: DEFAULT_TEXT_STYLE };
  const boxStyle: { current: BoxStyle | undefined } = { current: undefined };
  let inkMark: { pi: number; last: Item | undefined } | null = null; // ink drawn over a sticky note joins it
  const strip = createStrip(container, opts.addPageLabel, () => ops.addPageAfter(s.pages.length - 1));

  let userMovedView = !!opts.view;
  const t: ToolSettings = structuredClone(DEFAULT_TOOLS);
  const mode: InputMode = { fingerDraw: false, readOnly: false, unfocused: false };
  let gesture: Gesture | null = null;
  let raf = 0, viewTimer = 0, disposed = false, pageIndex = 0;
  /** Pending repaint: the whole view, or only `dirty` (world units). */
  let full = false, dirty: Box | null = null;
  const laser = new Laser(s, liveCanvas, () => !!t.laserDot);
  const shift = trackShift();

  const busy = () => gesture !== null || extras.zoom.busy();
  /** Read-only lock: API edits (paste, insert, restyle) do nothing; tape reveal and checkboxes go through taps. */
  const roBusy = () => busy() || mode.readOnly;

  const state = (): EngineState => ({
    canUndo: history.canUndo, canRedo: history.canRedo, pageIndex, pageCount: s.pages.length,
  });
  const notify = () => { const st = state(); listeners.forEach((fn) => fn(st)); };

  function frame(): void {
    const d = full ? null : dirty;
    full = false; dirty = null;
    renderBase(s, d);
    if (!gesture && sel.active && !d) sel.drawOverlay();
    b11.hooks.frame(!!gesture);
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
    s.view = modes.hooks.constrain(s.view);
    strip.place(s.layout.hasStrip ? s.layout.strip : null, s.view);
    extras.viewChanged();
    const idx = mostVisible(s.layout, viewRect(s.view, s.width, s.height));
    if (idx !== pageIndex) { pageIndex = idx; notify(); }
    scheduleRender();
    if (sel.active) sel.emit();
    sel.hideBubble();
    b11.hooks.viewChanged();
    viewFns.forEach((fn) => fn());
    if (opts.onView) {
      window.clearTimeout(viewTimer);
      viewTimer = window.setTimeout(() => opts.onView?.(vapi.saved()), 500);
    }
  }
  function setView(v: View): void { s.view = v; userMovedView = true; viewChanged(); }
  const vapi = createViewApi(s, () => pageIndex, setView, () => modes.hooks.minScale());
  const modes = createModes(s, { setView, pageIndex: () => pageIndex, initial: (v) => vapi.initial(v), render: () => scheduleRender() }, opts.scrollMode ?? 'vertical');
  s.layout = modes.hooks.layout();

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
    if (first || !userMovedView) s.view = modes.hooks.initial(opts.view ? vapi.restore(opts.view) : null, opts.view?.page ?? null);
    viewChanged();
    gesture?.redraw?.(); // the live canvas was just blanked
    full = true;
    frame(); // synchronously: resizing just blanked the canvas
  }

  /** Apply a history result: relayout if needed, stamp pages, tell the owner, redraw. */
  function changed(c: Change, render = true): void {
    const t = Date.now();
    for (const id of c.pageIds) { const p = history.page(id); if (p) p.updatedAt = t; }
    if (c.structure) s.layout = modes.hooks.layout();
    opts.onChange(c, s.pages);
    opts.doc?.peers.forEach((fn) => fn(c, api));
    if (c.structure) { viewChanged(); sel.validate(); extras.zoom.structure(); }
    extras.zoom.schedule();
    notify();
    if (render) scheduleRender();
  }

  const ctx: Ctx = {
    s, history, liveEl: liveCanvas, sel: null as unknown as Selection,
    changed, scheduleRender, renderRegion, renderNow: () => renderBase(s),
    pen: () => t, shift: shift.down, useLasso: () => { t.tool = 'lasso'; opts.onTool?.('lasso'); },
    assetExists: opts.assetExists, notice: opts.onNotice, externalPaste: !!opts.onPasteExternal,
  };
  const sel = new Selection(ctx);
  ctx.sel = sel;
  const text = new TextEdit(ctx);
  ctx.tapText = textTapper(ctx, text);
  const offImages = imageBitmaps.onReady(() => scheduleRender());

  const ops = createPageOps(history, () => pageIndex, changed, (i) => api.scrollToPage(i), busy);

  const selecting = () => t.tool === 'lasso' || t.tool === 'shape';

  const sink: InputSink = {
    mode,
    strokeStart(sx, sy, pressure) {
      sel.hideBubble();
      extras.leave();
      extras.reset();
      if (text.active) { text.commit(); if (t.tool === 'text') return; }
      if (mode.readOnly || t.tool === 'textselect') { sel.clear(); gesture = b11.hooks.start(sx, sy, () => null); return; }
      const grab = selecting() ? sel.hit(sx, sy) : null;
      if (grab !== null) { gesture = startSelectionDrag(ctx, grab, sx, sy); return; }
      sel.clear();
      if (t.tool === 'laser') { gesture = laser.start(sx, sy); return; }
      const [wx, wy] = toPage(s.view, sx, sy);
      const pi = pageAt(s.layout, wx, wy);
      if (pi < 0) return; // pen-down outside any page does nothing
      const tg = t.tool !== 'lasso' && t.tool !== 'eraser' ? richTapGesture(ctx, pi, sx, sy) : null; // checkbox / note pin
      if (tg) { gesture = tg; return; }
      inkMark = t.tool === 'pen' || t.tool === 'pencil' || t.tool === 'highlighter' ? { pi, last: s.pages[pi].items[s.pages[pi].items.length - 1] } : null;
      const edge = extras.edge(sx, sy); // null unless the ruler is shown
      const run = () => startTool(ctx, t.tool, pi, sx, sy, pressure, text, () => textStyle.current, () => boxStyle.current);
      if (edge) { [sx, sy] = project(edge, sx, sy); gesture = extras.ruled(run(), edge, sx, sy); return; }
      gesture = b12.hooks.wrap(b11.hooks.start(sx, sy, run), sx, sy);
    },
    strokeMove(samples, predicted) {
      gesture?.move(samples, predicted);
    },
    strokeEnd() {
      const g = gesture;
      gesture = null;
      g?.end();
      if (g && inkMark) attachNewInk(ctx, inkMark.pi, inkMark.last);
      inkMark = null;
      if (g && t.tool === 'eraser') opts.onEraseEnd?.();
    },
    grab: (x, y) => selecting() && sel.hit(x, y) !== null,
    grabReadOnly: (x, y) => b11.hooks.grabReadOnly(x, y),
    tap(x, y) {
      if (busy() || text.active) return false;
      if (b12.hooks.tap(x, y) || b11.hooks.tap(x, y)) return true;
      const [wx, wy] = toPage(s.view, x, y);
      const pi = pageAt(s.layout, wx, wy);
      const r = s.layout.rects[pi];
      return pi >= 0 && (tapTape(ctx, pi, wx - r.x, wy - r.y, 8) || tapRich(ctx, pi, wx - r.x, wy - r.y));
    },
    context(x, y) {
      if (t.tool !== 'lasso' || busy()) return;
      const [wx, wy] = toPage(s.view, x, y);
      const pi = pageAt(s.layout, wx, wy);
      if (pi >= 0 && !sel.hit(x, y)) sel.showBubble(pi, x, y);
    },
    key: (e) => !busy() && !text.active && selectionKey(sel, e),
    pan(dx, dy, wheel) { if (!busy() && !modes.hooks.pan(dx, dy, !!wheel)) setView(panBy(s.view, dx, dy)); },
    panEnd: () => modes.hooks.panEnd(),
    zoom(x, y, factor) { if (!busy()) { modes.hooks.zoomed(factor); setView(zoomAt(s.view, x, y, factor, modes.hooks.minScale())); } },
    undo: () => api.undo(),
    redo: () => api.redo(),
    hover: (x, y) => { if (!busy()) extras.hover(x, y); },
    leave: () => extras.leave(),
    fingerTap: (tp) => { if (!busy()) extras.fingerTap(tp); },
  };
  const useLasso = () => { t.tool = 'lasso'; opts.onTool?.('lasso'); };
  const b11 = createB11({ c: ctx, t, mode, pageIndex: () => pageIndex, busy, pdfText: opts.pdfText, onLink: opts.onLink, noText: () => opts.onNotice?.('noText'), useLasso });
  const b12 = createB12(ctx, () => t.tool);
  const detachInput = attachInput(container, sink);
  const extras = createExtras({
    container, ctx, t, sink, text, style: () => textStyle.current, view: vapi.api, reveal: vapi.reveal,
    pageIndex: () => pageIndex, changed: (c) => changed(c), labels: opts.rulerLabels,
    beforeLocal: () => { sel.hideBubble(); text.commit(); sel.clear(); },
    itemAt(x, y) {
      const [wx, wy] = toPage(s.view, x, y);
      const pi = pageAt(s.layout, wx, wy), r = s.layout.rects[pi];
      return pi >= 0 && !!topHit(s.pages[pi].items, wx - r.x, wy - r.y, 10 / s.view.scale); // the desk is never an item
    },
    onGesture: opts.onGesture, onZoom: opts.onZoom,
  });

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  window.addEventListener('resize', resize);
  resize();

  const api: Engine = {
    ...ops,
    ...createObjectApi({ s, history, sel, text, changed, scheduleRender, pageIndex: () => pageIndex, busy: roBusy, viewFns, textStyle,
      useLasso: () => { t.tool = 'lasso'; }, pan: (dx, dy) => setView(panBy(s.view, dx, dy)) }),
    ...createRichApi({ c: ctx, text, pageIndex: () => pageIndex, busy: roBusy, useLasso, textStyle, boxStyle }),
    ...b11.api,
    ...b12.api,
    setTool(next) {
      if (next === t.tool) return;
      text.commit();
      t.tool = next;
      if (!busy()) { laser.stop(); sel.clear(); sel.hideBubble(); b11.hooks.tsel.clear(); }
    },
    setOptions(o) { Object.assign(t, o); },
    undo() { if (busy() || mode.readOnly) return; text.commit(); sel.clear(); const c = history.undo(); if (c) changed(c); },
    redo() { if (busy() || mode.readOnly) return; text.commit(); sel.clear(); const c = history.redo(); if (c) changed(c); },
    ...vapi.api,
    ...modes.api,
    tapAt: (x, y) => !!sink.tap?.(x, y),
    setFocused(on) { mode.unfocused = !on; },
    setRuler(on) { extras.ruler.show(on); },
    repaint: () => { scheduleRender(); extras.zoom.schedule(); },
    zoomWindow: (on) => (on ? extras.zoom.open() : extras.zoom.close()),
    zoomAction: (a) => extras.zoom.action(a),
    zoomMag: (m) => extras.zoom.setMag(m),
    setMarks(m) { s.marks = m; scheduleRender(); },
    setInputMode(m) { Object.assign(mode, m); if (m.readOnly !== undefined && !busy()) { text.commit(); sel.clear(); sel.hideBubble(); b11.hooks.tsel.clear(); } },
    pages: () => s.pages,
    subscribe(fn) { listeners.add(fn); fn(state()); return () => { listeners.delete(fn); }; },
    subscribeSelection: (fn) => sel.onInfo(fn),
    subscribeBubble: (fn) => sel.onBubble(fn),
    ...createSelApi(ctx, { t, text, busy: roBusy, pageIndex: () => pageIndex, pasteExternal: opts.onPasteExternal }),
    commitPending() { if (!disposed) text.commit(); },
    dispose() {
      if (disposed) return;
      const g = gesture; gesture = null; g?.end(); // a stroke in progress is kept, not dropped
      text.commit();
      disposed = true;
      offImages(); viewFns.clear(); modes.hooks.dispose(); opts.doc?.peers.delete(onPeer);
      if (opts.onView) { window.clearTimeout(viewTimer); opts.onView(vapi.saved()); }
      extras.dispose();
      cancelAnimationFrame(raf); laser.stop(); shift.dispose(); detachInput(); ro.disconnect();
      window.removeEventListener('resize', resize); listeners.clear(); strip.remove();
      s.bg.clear(); s.pdf.dispose(); baseCanvas.remove(); liveCanvas.remove();
    },
  };
  /** The other view of a shared document changed it. */
  function onPeer(c: Change, from: unknown): void {
    if (from === api || disposed) return;
    if (c.structure) { s.layout = modes.hooks.layout(); viewChanged(); }
    sel.validate(); notify(); scheduleRender(); extras.zoom.schedule();
  }
  opts.doc?.peers.add(onPeer);
  prepareLive(s, null);
  return api;
}
