/** Text boxes: measuring (canvas, cached), bounds, hit test and drawing. Layout maths in textlayout.ts. */
import type { Box } from './geometry';
import { frameBox, frameHit, type Frame } from './frame';
import { inkColor } from './paper';
import { fontCss, layoutText, TEXT_PAD, type Measure, type TextLayout } from './textlayout';
import { checkboxAt, layoutRich, type FontMetrics, type Metrics, type RichLayout } from './richlayout';
import { drawBoxFrame, drawRichText } from './richdraw';
import { plainDoc } from './richmodel';
import type { TextItem, TextStyle } from './types';

let mctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
function measureCtx() {
  if (mctx !== undefined) return mctx;
  try {
    if (typeof OffscreenCanvas !== 'undefined') mctx = new OffscreenCanvas(1, 1).getContext('2d');
    else if (typeof document !== 'undefined') mctx = document.createElement('canvas').getContext('2d');
    else mctx = null;
  } catch { mctx = null; }
  return mctx;
}

/** Rough metrics where no canvas exists (tests, workers): CJK 1 em, others 0.55 em. */
export const approxMeasure: Measure = (t, st) => {
  let n = 0;
  for (const ch of t) n += /[⺀-鿿가-힯豈-﫿＀-￯]/u.test(ch) ? 1 : 0.55;
  return n * st.fontSize;
};

const widths = new Map<string, number>();
/** Text width in page units (font px = units), measured with the canvas. */
export const measureText: Measure = (t, st) => {
  const ctx = measureCtx();
  if (!ctx) return approxMeasure(t, st);
  const font = fontCss(st);
  const key = `${font}|${t}`;
  let w = widths.get(key);
  if (w === undefined) {
    if (ctx.font !== font) ctx.font = font;
    w = ctx.measureText(t).width;
    if (widths.size > 20000) widths.clear();
    widths.set(key, w);
  }
  return w;
};

const metricsCache = new Map<string, FontMetrics>();
/** Font ascent / descent (the CSS line model), measured once per font. */
export const fontMetrics: Metrics = (st) => {
  const font = fontCss(st, 100);
  let m = metricsCache.get(font);
  const ctx = measureCtx();
  if (!m) {
    m = { asc: 0.8, desc: 0.2 };
    if (ctx) {
      ctx.font = font;
      const t = ctx.measureText('Hg永');
      if (t.fontBoundingBoxAscent !== undefined) m = { asc: t.fontBoundingBoxAscent / 100, desc: t.fontBoundingBoxDescent / 100 };
    }
    metricsCache.set(font, m);
  }
  return { asc: m.asc * st.fontSize, desc: m.desc * st.fontSize };
};

/** Rich path: edited boxes and boxes with a frame style. Old plain boxes keep the plain path. */
export const isRich = (it: TextItem) => !!(it.rich || it.box);
const padOf = (it: TextItem) => it.box?.pad ?? TEXT_PAD;

const layouts = new WeakMap<TextItem, TextLayout>();
/** Plain layout cached per item object (items are replaced, never mutated). */
export function textLayout(it: TextItem): TextLayout {
  let l = layouts.get(it);
  if (!l) { l = layoutText(it, measureText); layouts.set(it, l); }
  return l;
}
const richLayouts = new WeakMap<TextItem, RichLayout>();
export function richLayout(it: TextItem): RichLayout {
  let l = richLayouts.get(it);
  if (!l) { l = layoutRich(it, it.rich ?? plainDoc(it.text), it.w, padOf(it), measureText, fontMetrics); richLayouts.set(it, l); }
  return l;
}
export const textHeight = (it: TextItem): number => (isRich(it) ? richLayout(it).height : textLayout(it).height);
/** Checkbox paragraph under local point (x, y) of a text box, or -1. */
export const textCheckAt = (it: TextItem, x: number, y: number, tol?: number) => (it.rich ? checkboxAt(richLayout(it), x, y, tol) : -1);

export const textFrame = (it: TextItem): Frame => ({ x: it.x, y: it.y, w: it.w, h: textHeight(it), rotation: it.rotation });
export const textBox = (it: TextItem): Box => frameBox(textFrame(it));
export const textHit = (it: TextItem, ax: number, ay: number, bx: number, by: number, r: number) =>
  frameHit(textFrame(it), ax, ay, bx, by, r);

export const TEXT_BGS = ['#fff3b0', '#dcebff'];

/** Vertical position of the alphabetic baseline inside a line box (CSS half-leading model). */
function baseline(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, st: TextStyle, lh: number): number {
  const m = ctx.measureText('Hg永');
  const asc = m.fontBoundingBoxAscent ?? st.fontSize * 0.8;
  const desc = m.fontBoundingBoxDescent ?? st.fontSize * 0.2;
  return (lh - (asc + desc)) / 2 + asc;
}

/** Draws in page-local units (ctx already transformed to the page). */
export function drawText(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, it: TextItem, dark: boolean): void {
  if (isRich(it)) { drawRichItem(ctx, it, dark); return; }
  const l = textLayout(it);
  ctx.save();
  ctx.translate(it.x, it.y);
  if (it.rotation) ctx.rotate(it.rotation);
  if (it.bg) { ctx.fillStyle = it.bg; ctx.fillRect(0, 0, it.w, l.height); }
  ctx.font = fontCss(it);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = it.bg ? it.color : inkColor(it.color, dark);
  const b = baseline(ctx, it, l.lineHeight);
  l.lines.forEach((ln, i) => { if (ln.text) ctx.fillText(ln.text, ln.x, TEXT_PAD + i * l.lineHeight + b); });
  ctx.restore();
}

function drawRichItem(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, it: TextItem, dark: boolean): void {
  const l = richLayout(it);
  ctx.save();
  ctx.translate(it.x, it.y);
  if (it.rotation) ctx.rotate(it.rotation);
  drawBoxFrame(ctx, it.w, l.height, it.bg, it.box);
  drawRichText(ctx, l, dark, !!it.bg, !!it.rich?.strikeDone);
  ctx.restore();
}
