/** Text boxes: measuring (canvas, cached), bounds, hit test and drawing. Layout maths in textlayout.ts. */
import type { Box } from './geometry';
import { frameBox, frameHit, type Frame } from './frame';
import { inkColor } from './paper';
import { fontCss, layoutText, TEXT_PAD, type Measure, type TextLayout } from './textlayout';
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

const layouts = new WeakMap<TextItem, TextLayout>();
/** Layout cached per item object (items are replaced, never mutated). */
export function textLayout(it: TextItem): TextLayout {
  let l = layouts.get(it);
  if (!l) { l = layoutText(it, measureText); layouts.set(it, l); }
  return l;
}

export const textFrame = (it: TextItem): Frame => ({ x: it.x, y: it.y, w: it.w, h: textLayout(it).height, rotation: it.rotation });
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

/** PNG of a text box at `k` px per unit, covering its frame plus a small margin (for PDF export). */
export async function textPng(it: TextItem, dark: boolean, k = 3): Promise<{ png: Blob; x: number; y: number; w: number; h: number }> {
  const l = textLayout(it);
  const m = Math.ceil(it.fontSize * 0.5);
  const w = it.w + 2 * m, h = l.height + 2 * m;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D not available');
  ctx.setTransform(c.width / w, 0, 0, c.height / h, m * (c.width / w), m * (c.height / h));
  drawText(ctx, { ...it, x: 0, y: 0, rotation: 0 }, dark);
  const png = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
  c.width = c.height = 0;
  return { png, x: -m, y: -m, w, h };
}
