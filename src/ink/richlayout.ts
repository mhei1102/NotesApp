/**
 * Pure layout of rich text (paragraphs of styled runs), shared by the canvas renderer, hit tests,
 * export and the DOM editor (which uses the same paddings and marker widths). Wrapping follows
 * textlayout.ts (Latin per word, CJK per character, over-long words per character, trailing spaces
 * hang). Vertical metrics follow the CSS inline model: every inline box (and the paragraph's strut)
 * gets line-height × size, split by half-leading around its font's ascent/descent; the line box is
 * the union. A single-style paragraph therefore lays out exactly like a plain text box.
 */
import type { ListType, Para, RichDoc, RunStyle } from '../model/rich';
import type { Link, TextStyle } from '../model/types';
import { markers, paraText } from './richmodel';
import { alignOffset, LINE_HEIGHT, tokenize, type Measure } from './textlayout';

export interface FontMetrics { asc: number; desc: number }
export type Metrics = (st: TextStyle) => FontMetrics;

/** A run's full style: box/paragraph style with the run's overrides. */
export interface Resolved extends TextStyle { u?: boolean; s?: boolean; hl?: string; link?: Link }
export interface Frag { text: string; x: number; w: number; st: Resolved }
export interface RLine { y: number; h: number; base: number; x: number; width: number; para: number; start: number; end: number; frags: Frag[] }
export interface RPara {
  y0: number; y1: number; base: number; strut: Resolved;
  list?: ListType; checked?: boolean; marker: string;
  /** Marker area: left edge and width. */
  mx: number; mw: number;
  /** Checkbox square (checkbox items). */
  box?: { x: number; y: number; w: number; h: number };
}
export interface RichLayout { lines: RLine[]; paras: RPara[]; height: number }

/** Indent step and marker gutter, page units (the DOM editor uses the same numbers). */
export const INDENT_STEP = 24;
export const markerWidth = (p: Para, strut: TextStyle) => (p.list ? strut.fontSize * 1.5 : 0);
export const indentWidth = (p: Para) => (p.indent ?? 0) * INDENT_STEP;

/** Heading / title presets. */
export function blockStyle(base: TextStyle, p: Para): TextStyle {
  if (p.block === 'h') return { ...base, fontSize: Math.round(base.fontSize * 1.35), bold: true };
  if (p.block === 'title') return { ...base, fontSize: Math.round(base.fontSize * 1.8), bold: true };
  return base;
}

export function resolve(pb: TextStyle, r: RunStyle): Resolved {
  const out: Resolved = {
    ...pb, font: r.font ?? pb.font, fontSize: r.size ?? pb.fontSize, color: r.color ?? pb.color,
    bold: r.b || pb.bold, italic: r.i || pb.italic,
  };
  if (r.u) out.u = true;
  if (r.s) out.s = true;
  if (r.bg) out.hl = r.bg;
  if (r.link) out.link = r.link;
  return out;
}

const SPACE = /[ \t]/;

/** Token boundaries [start, end) of a paragraph (per character when tokenizing reorders text). */
function tokenSpans(text: string): [number, number][] {
  const toks = tokenize(text);
  const out: [number, number][] = [];
  if (toks.join('') === text) { let at = 0; for (const t of toks) { out.push([at, at + t.length]); at += t.length; } return out; }
  let at = 0;
  for (const ch of text) { out.push([at, at + ch.length]); at += ch.length; }
  return out;
}

export function layoutRich(base: TextStyle, doc: RichDoc, w: number, pad: number, measure: Measure, metrics: Metrics): RichLayout {
  const lines: RLine[] = [];
  const paras: RPara[] = [];
  const marks = markers(doc);
  let y = pad;
  doc.paras.forEach((p, pi) => {
    const pb = blockStyle(base, p);
    const strut = resolve(pb, {});
    const runs = p.runs.map((r) => ({ text: r.text, st: resolve(pb, r) }));
    const text = paraText(p);
    const mw = markerWidth(p, pb), ix = indentWidth(p);
    const left = pad + ix + mw;
    const avail = Math.max(1, w - 2 * pad - ix - mw);
    const lh = p.lh ?? LINE_HEIGHT;
    /** Width of [a, b) measured run by run. */
    const wid = (a: number, b: number) => {
      let at = 0, sum = 0;
      for (const r of runs) {
        const s = Math.max(a, at), e = Math.min(b, at + r.text.length);
        if (e > s) sum += measure(r.text.slice(s - at, e - at), r.st);
        at += r.text.length;
      }
      return sum;
    };
    const trim = (a: number, e: number) => { while (e > a && SPACE.test(text[e - 1])) e--; return e; };
    const fits = (a: number, e: number) => wid(a, trim(a, e)) <= avail;
    const spans: [number, number][] = [];
    let ls = 0, le = 0;
    const place = (ts: number, te: number) => {
      if (fits(ts, te)) { le = te; return; }
      for (let c = ts; c < te;) {
        const c2 = c + (text.codePointAt(c)! > 0xffff ? 2 : 1);
        if (le > ls && !fits(ls, c2)) { spans.push([ls, le]); ls = le; }
        le = c2; c = c2;
      }
    };
    for (const [ts, te] of tokenSpans(text)) {
      if (le === ls) place(ts, te);
      else if (fits(ls, te)) le = te;
      else { spans.push([ls, le]); ls = le = ts; place(ts, te); }
    }
    spans.push([ls, le]);
    const y0 = y;
    for (const [a, b] of spans) {
      const width = wid(a, trim(a, b));
      const x = left + alignOffset(p.align ?? base.align, avail, width);
      const frags: Frag[] = [];
      let at = 0, fx = x;
      for (const r of runs) {
        const s = Math.max(a, at), e = Math.min(b, at + r.text.length);
        if (e > s) { const t = r.text.slice(s - at, e - at); const fw = measure(t, r.st); frags.push({ text: t, x: fx, w: fw, st: r.st }); fx += fw; }
        at += r.text.length;
      }
      let top = 0, bot = 0;
      for (const st of [strut, ...frags.map((f) => f.st)]) {
        const L = st.fontSize * lh, m = metrics(st);
        const t = L / 2 + (m.asc - m.desc) / 2;
        top = Math.max(top, t); bot = Math.max(bot, L - t);
      }
      lines.push({ y, h: top + bot, base: y + top, x, width, para: pi, start: a, end: b, frags });
      y += top + bot;
    }
    const first = lines[lines.length - spans.length];
    const rp: RPara = { y0, y1: y, base: first.base, strut, marker: marks[pi], mx: pad + ix, mw };
    if (p.list) rp.list = p.list;
    if (p.checked) rp.checked = true;
    if (p.list === 'check') {
      const cs = pb.fontSize * 0.78, cx = pad + ix + mw * 0.45, cy = first.base - pb.fontSize * 0.33;
      rp.box = { x: cx - cs / 2, y: cy - cs / 2, w: cs, h: cs };
    }
    paras.push(rp);
  });
  return { lines, paras, height: y + pad };
}

/** Paragraph whose checkbox is at local point (x, y) (with `tol` slack), or -1. */
export function checkboxAt(l: RichLayout, x: number, y: number, tol = 4): number {
  return l.paras.findIndex((p) => !!p.box && x >= p.box.x - tol && x <= p.box.x + p.box.w + tol && y >= p.box.y - tol && y <= p.box.y + p.box.h + tol);
}
