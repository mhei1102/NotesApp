/**
 * Zoom window: a strip docked at the bottom showing a magnified band of one page. It is a second
 * view onto the same scene (same pages, layout, background cache, renderer and tool gestures; its
 * own canvases and view transform). Drawing tools run in the strip; lasso, text and the laser are
 * passed to the main view at the mapped point. A frame on the page shows (and drags) the band.
 */
import type { Ctx, Gesture } from './ctx';
import type { Change } from './history';
import { attachInput, type InputSink } from './input';
import type { PdfBackground } from './pdfbg';
import { prepareLive, renderBase, type Scene } from './scene';
import { context, makeCanvas } from './surface';
import type { TextEdit } from './textedit';
import { startTool } from './tooldispatch';
import type { TextStyle, Tool } from './types';
import {
  advance, back, bandScale, bandSize, clampBand, clampMag, inZone, lineGap, newLine, startBand, type Band,
} from './zoommath';

export interface ZoomInfo { open: boolean; mag: number; margin: boolean }
export type ZoomAction = 'left' | 'right' | 'newline' | 'margin';

interface Deps {
  container: HTMLElement;
  ctx: Ctx;
  /** The main view's input sink (for tools that act in the main view). */
  main: InputSink;
  text: TextEdit;
  style: () => TextStyle;
  pageIndex(): number;
  /** Before a drawing gesture in the strip: commit text, clear the selection. */
  beforeLocal(): void;
  changed(c: Change): void;
  /** Keep the band's frame visible above the strip (page-local box of page `pi`). */
  reveal(pi: number, x: number, y: number, w: number, h: number, stripH: number): void;
  onInfo(i: ZoomInfo): void;
}

const LOCAL = new Set<Tool>(['pen', 'pencil', 'highlighter', 'eraser', 'shape', 'tape']);
const INK = new Set<Tool>(['pen', 'pencil', 'highlighter']);
/** Screen px under the two toolbar rows: where a new band starts. */
const TOP_PX = 160;

export function createZoomWindow(d: Deps) {
  const s = d.ctx.s;
  let root: HTMLDivElement | null = null, frame: HTMLDivElement, guide: HTMLDivElement, zone: HTMLDivElement;
  let zs: Scene, zctx: Ctx, detach = () => {}, ro: ResizeObserver | null = null;
  let band: Band = { pi: 0, x: 0, y: 0, mag: 3, margin: 0 };
  let k = 1, g: Gesture | null = null, fwd = false, lastX = 0, margin = false, raf = 0, full = false;

  const page = () => s.pages[band.pi];
  const size = () => bandSize(zs.width, zs.height, page().w, band.mag);
  const info = () => d.onInfo({ open: !!root, mag: band.mag, margin });
  const toMain = (x: number, y: number): [number, number] => {
    const r = s.layout.rects[band.pi], v = s.view;
    return [(r.x + band.x + x / k) * v.scale + v.tx, (r.y + band.y + y / k) * v.scale + v.ty];
  };
  const mapFlat = (a: number[], stride: number) => {
    const out = a.slice();
    for (let i = 0; i + 1 < out.length; i += stride) [out[i], out[i + 1]] = toMain(out[i], out[i + 1]);
    return out;
  };

  function update(rerender = true): void {
    if (!root) return;
    band.pi = Math.min(band.pi, s.pages.length - 1);
    k = bandScale(zs.width, page().w, band.mag);
    band = clampBand(band, size(), page());
    const r = s.layout.rects[band.pi];
    zs.view = { scale: k, tx: -(r.x + band.x) * k, ty: -(r.y + band.y) * k };
    const left = d.ctx.pen().leftHanded;
    zone.style.left = left ? '0' : '80%';
    guide.style.display = margin ? '' : 'none';
    guide.style.transform = `translateX(${(band.margin - band.x) * k}px)`;
    place();
    if (rerender) schedule();
  }
  /** Frame on the main view. */
  function place(): void {
    if (!root) return;
    const r = s.layout.rects[band.pi], v = s.view, sz = size();
    frame.style.transform = `translate(${(r.x + band.x) * v.scale + v.tx}px, ${(r.y + band.y) * v.scale + v.ty}px)`;
    frame.style.width = `${sz.w * v.scale}px`;
    frame.style.height = `${sz.h * v.scale}px`;
  }
  function schedule(): void {
    if (!root) return;
    full = true;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (root && full) { full = false; renderBase(zs); } });
  }
  function move(b: Band): void {
    band = b;
    update();
    const sz = size();
    d.reveal(band.pi, band.x, band.y, sz.w, sz.h, zs.height);
  }

  function resize(): void {
    if (!root) return;
    const rect = root.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    zs.width = rect.width; zs.height = rect.height; zs.dpr = dpr;
    for (const c of [zs.base.canvas, zs.live.canvas]) { c.width = Math.max(1, Math.round(rect.width * dpr)); c.height = Math.max(1, Math.round(rect.height * dpr)); }
    update(false);
    renderBase(zs);
    g?.redraw?.();
  }

  const sink: InputSink = {
    mode: d.main.mode,
    strokeStart(sx, sy, p) {
      const tool = d.ctx.pen().tool;
      if (LOCAL.has(tool)) {
        const px = band.x + sx / k, py = band.y + sy / k;
        if (px < 0 || py < 0 || px > page().w || py > page().h) return;
        d.beforeLocal();
        g = startTool(zctx, tool, band.pi, sx, sy, p, d.text, d.style);
        lastX = sx;
        return;
      }
      fwd = true;
      const [mx, my] = toMain(sx, sy);
      d.main.strokeStart(mx, my, p);
    },
    strokeMove(samples, predicted) {
      if (g) { g.move(samples, predicted); lastX = samples[samples.length - 3]; return; }
      if (fwd) d.main.strokeMove(mapFlat(samples, 3), mapFlat(predicted, 2));
    },
    strokeEnd() {
      if (g) {
        const gg = g;
        g = null;
        gg.end();
        if (INK.has(d.ctx.pen().tool) && inZone(lastX, zs.width, d.ctx.pen().leftHanded)) action('right');
        return;
      }
      if (fwd) { fwd = false; d.main.strokeEnd(); }
    },
    pan(dx, dy) { band = { ...band, x: band.x - dx / k, y: band.y - dy / k }; update(); },
    zoom(_x, _y, f) { setMag(band.mag * f); },
    undo: () => d.main.undo(),
    redo: () => d.main.redo(),
    grab: (x, y) => d.main.grab(...toMain(x, y)),
    tap: (x, y) => d.main.tap?.(...toMain(x, y)) ?? false,
    context: (x, y) => d.main.context(...toMain(x, y)),
    key: () => false,
    fingerTap: (tp) => { if (tp.fingers > 1) d.main.fingerTap?.(tp); },
  };

  function setMag(m: number): void { band = { ...band, mag: clampMag(m) }; update(); info(); }

  function action(a: ZoomAction): void {
    if (!root) return;
    const sz = size(), gap = lineGap(page());
    if (a === 'right') move(advance(band, sz, page(), gap));
    else if (a === 'left') move(back(band, sz, page()));
    else if (a === 'newline') move(newLine(band, sz, page(), gap));
    else {
      margin = !margin;
      if (margin) band = { ...band, x: Math.max(0, band.margin - sz.w * 0.1) };
      update();
      info();
    }
  }

  function dragger(el: HTMLElement, onDrag: (dx: number, dy: number) => void): void {
    let last: [number, number] | null = null;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); el.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; });
    el.addEventListener('pointermove', (e) => {
      if (!last) return;
      e.stopPropagation();
      onDrag(e.clientX - last[0], e.clientY - last[1]);
      last = [e.clientX, e.clientY];
    });
    const end = (e: PointerEvent) => { if (last) { e.stopPropagation(); last = null; } };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  function open(): void {
    if (root) return;
    root = document.createElement('div');
    root.className = 'zoomwin';
    const baseC = makeCanvas(), liveC = makeCanvas();
    zone = document.createElement('div');
    zone.className = 'zoom-zone';
    guide = document.createElement('div');
    guide.className = 'zoom-guide';
    root.append(baseC, liveC, zone, guide);
    frame = document.createElement('div');
    frame.className = 'zoom-frame';
    const grip = document.createElement('div');
    grip.className = 'zoom-grip';
    frame.append(grip);
    d.container.append(frame, root);
    document.body.classList.add('has-zoomwin'); // :has() fallback for older Safari
    const pdf = { draw: (p, z) => s.pdf.draw(p, z), frame: () => undefined } as Pick<PdfBackground, 'draw' | 'frame'> as PdfBackground;
    zs = {
      base: context(baseC), live: context(liveC), get pages() { return s.pages; }, get layout() { return s.layout; },
      view: { scale: 1, tx: 0, ty: 0 }, dpr: 1, width: 0, height: 0, bg: s.bg, pdf, hideIds: null, hidePage: -1,
      get editId() { return s.editId; }, get marks() { return s.marks; }, get board() { return s.board; },
    } as Scene;
    zctx = {
      ...d.ctx, s: zs, liveEl: liveC,
      changed: (c) => { d.changed(c); schedule(); },
      scheduleRender: schedule,
      renderRegion: () => schedule(),
      renderNow: () => renderBase(zs),
    };
    detach = attachInput(root, sink, false);
    const stop = (e: Event) => e.stopPropagation();
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) root.addEventListener(t, stop);
    dragger(grip, (dx, dy) => { band = { ...band, x: band.x + dx / s.view.scale, y: band.y + dy / s.view.scale }; update(); });
    dragger(guide, (dx) => { band = { ...band, margin: band.margin + dx / k }; update(false); });
    ro = new ResizeObserver(resize);
    ro.observe(root);
    const rect = root.getBoundingClientRect();
    const pi = d.pageIndex();
    const pr = s.layout.rects[pi], v = s.view;
    const topY = Math.max(0, (TOP_PX - v.ty) / v.scale - pr.y); // first page area below the toolbar
    band = startBand(pi, s.pages[pi], bandSize(rect.width, rect.height, s.pages[pi].w, band.mag), band.mag, topY);
    zs.width = rect.width; zs.height = rect.height;
    resize();
    prepareLive(zs, null);
    info();
  }

  function close(): void {
    if (!root) return;
    const gg = g; g = null; gg?.end();
    detach();
    ro?.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    root.remove(); frame.remove();
    root = null;
    if (!document.querySelector('.zoomwin')) document.body.classList.remove('has-zoomwin');
    margin = false;
    info();
  }

  return {
    open, close, action, setMag, schedule,
    get isOpen() { return !!root; },
    busy: () => g !== null || fwd,
    /** Main view moved: move the frame. */
    viewChanged: () => place(),
    /** Pages added / removed / resized. */
    structure: () => update(),
  };
}
