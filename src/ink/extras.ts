/**
 * Engine add-ons outside the pen path: ruler (+ ruled strokes), hover outline, finger taps and the
 * zoom window. Everything here runs at stroke start / end or on non-drawing events; while a feature
 * is off it costs nothing per pointer event.
 */
import type { Ctx, Gesture, ToolSettings } from './ctx';
import type { Change } from './history';
import { createHover } from './hover';
import type { InputSink } from './input';
import { along, type Line } from './ruler';
import { createRuler, type RulerLabels } from './rulerview';
import { TapGestures, type Tap, type TapAction } from './taps';
import type { TextEdit } from './textedit';
import type { TextStyle } from './types';
import type { ViewApi } from './viewapi';
import { createZoomWindow, type ZoomInfo } from './zoomwin';

export interface ExtrasDeps {
  container: HTMLElement;
  ctx: Ctx;
  t: ToolSettings;
  sink: InputSink;
  text: TextEdit;
  style: () => TextStyle;
  view: ViewApi;
  reveal(pi: number, x: number, y: number, w: number, h: number, stripH: number): void;
  pageIndex(): number;
  beforeLocal(): void;
  changed(c: Change): void;
  /** Is there an item at surface point (x, y)? (double tap only zooms on empty paper) */
  itemAt(x: number, y: number): boolean;
  labels: RulerLabels;
  onGesture?(kind: 'undo' | 'redo'): void;
  onZoom?(i: ZoomInfo): void;
}

const INK = new Set(['pen', 'pencil', 'highlighter']);

/** A stroke held on a ruler edge: every sample projected onto the line (pressure untouched). */
export function ruledGesture(g: Gesture, l: Line, sx: number, sy: number, readout: (px: number | null) => void): Gesture {
  const a0 = along(l, sx, sy);
  return {
    move(samples, predicted) {
      let t = a0;
      for (let i = 0; i + 2 < samples.length; i += 3) {
        t = (samples[i] - l.ox) * l.ux + (samples[i + 1] - l.oy) * l.uy;
        samples[i] = l.ox + t * l.ux; samples[i + 1] = l.oy + t * l.uy;
      }
      for (let i = 0; i + 1 < predicted.length; i += 2) {
        const u = (predicted[i] - l.ox) * l.ux + (predicted[i + 1] - l.oy) * l.uy;
        predicted[i] = l.ox + u * l.ux; predicted[i + 1] = l.oy + u * l.uy;
      }
      g.move(samples, predicted);
      readout(Math.abs(t - a0));
    },
    end() { g.end(); readout(null); },
    redraw: () => g.redraw?.(),
  };
}

export function createExtras(d: ExtrasDeps) {
  const { t, ctx } = d;
  const hover = createHover(d.container);
  const ruler = createRuler(d.container, () => ctx.s.view.scale, d.labels);
  const taps = new TapGestures({ taps: () => t.gestures.fingerTaps, double: () => t.gestures.doubleTap });
  let flushTimer = 0, lastScale = 0;
  const zoom = createZoomWindow({
    container: d.container, ctx, main: d.sink, text: d.text, style: d.style, pageIndex: d.pageIndex,
    beforeLocal: d.beforeLocal, changed: d.changed, reveal: d.reveal, onInfo: (i) => d.onZoom?.(i),
  });
  const readout = (px: number | null) => ruler.readout(px);

  function run(list: TapAction[], x: number, y: number): void {
    for (const a of list) {
      if (a === 'undo' || a === 'redo') { (a === 'undo' ? d.sink.undo : d.sink.redo)(); d.onGesture?.(a); }
      else if (a === 'fit') d.view.fit();
      else if (INK.has(t.tool) && !d.itemAt(x, y)) d.view.toggleFit(x, y);
    }
  }

  return {
    ruler, zoom,
    hover(x: number, y: number): void { if (t.gestures.hover) hover.show(x, y, t, ctx.s.view.scale); },
    leave: () => hover.hide(),
    fingerTap(tp: Tap): void {
      run(taps.tap(tp), tp.x, tp.y);
      window.clearTimeout(flushTimer);
      if (taps.waiting) flushTimer = window.setTimeout(() => run(taps.flush(performance.now()), tp.x, tp.y), 320);
    },
    /** Ruler edge for a stroke of the current tool starting at (x, y), or null. */
    edge: (x: number, y: number): Line | null => (INK.has(t.tool) ? ruler.line(x, y) : null),
    ruled: (g: Gesture, l: Line, x: number, y: number) => ruledGesture(g, l, x, y, readout),
    /** Main view moved or zoomed. */
    viewChanged(): void {
      zoom.viewChanged();
      if (ctx.s.view.scale !== lastScale) { lastScale = ctx.s.view.scale; ruler.rescale(); }
    },
    /** A stroke or pan: no double tap across it. */
    reset: () => taps.reset(),
    dispose(): void { window.clearTimeout(flushTimer); zoom.close(); ruler.remove(); hover.remove(); },
  };
}
