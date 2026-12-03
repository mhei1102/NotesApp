/**
 * PDF text selection maths (pure): glyph boxes from cached text runs, word / line selection, handle
 * adjustment and one merged rectangle per line. Coordinates are page-local units of the page as shown
 * (PDF /Rotate and the page's own quarter turns applied).
 */
import { bgRectToPage, bgSize, rotationOf } from './bgframe';
import { boxToPage, pageScale, pieceBox, type PdfPageText, type Rect } from '../search/pdfrects';
import type { MarkRect, Page } from './types';

/** One character: index in the page string, box, line number. */
export interface Glyph { i: number; x: number; y: number; w: number; h: number; line: number }
export interface PageGlyphs { text: string; glyphs: Glyph[]; /** Glyph index by character index. */ at: Map<number, number> }
/** Selected characters [a, b] (inclusive, page-string indices, a <= b). */
export interface TextRange { a: number; b: number }

const CJK = /[⺀-鿿豈-﫿　-〿＀-￯가-힯]/;
const WORD = /[\p{L}\p{N}_'’-]/u;

/** Character class for word snapping: 0 = space, 1 = word letter, 2 = CJK (one per word), 3 = other. */
function cls(ch: string | undefined): number {
  if (!ch || /\s/.test(ch)) return 0;
  if (CJK.test(ch)) return 2;
  return WORD.test(ch) ? 1 : 3;
}

/** Glyph boxes of a PDF page shown on `page`. */
export function pageGlyphs(t: PdfPageText, page: Page): PageGlyphs {
  const rot = rotationOf(page.paper);
  const { bw } = bgSize(page.paper, page.w, page.h);
  const k = pageScale(t, bw);
  const glyphs: Glyph[] = [];
  const at = new Map<number, number>();
  let line = -1, prevEnd = -1, prev: Rect | null = null;
  for (const it of t.items) {
    const n = it.e - it.s;
    if (n <= 0) continue;
    const whole = toPage(boxToPage(it.r, t.view, t.rotate, k), rot, page);
    // New line after an end-of-line in the text, or when the run does not sit beside the previous one.
    const brk = t.text.slice(Math.max(0, prevEnd), it.s).includes('\n');
    if (line < 0 || brk || !prev || !sameLine(prev, whole)) line++;
    for (let j = 0; j < n; j++) {
      const r = toPage(boxToPage(pieceBox(it, j / n, (j + 1) / n), t.view, t.rotate, k), rot, page);
      at.set(it.s + j, glyphs.length);
      glyphs.push({ i: it.s + j, ...r, line });
    }
    prevEnd = it.e;
    prev = whole;
  }
  return { text: t.text, glyphs, at };
}

const toPage = (r: Rect, rot: ReturnType<typeof rotationOf>, page: Page): Rect => (rot ? bgRectToPage(rot, page.w, page.h, r) : r);

/** Two runs on one line: their vertical spans overlap by half the smaller height (or horizontal spans for vertical text). */
function sameLine(a: Rect, b: Rect): boolean {
  const vert = a.h > a.w * 1.5 && b.h > b.w * 1.5 && Math.abs(a.x - b.x) < Math.min(a.w, b.w);
  if (vert) return true;
  const ov = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ov >= Math.min(a.h, b.h) * 0.5;
}

/** Glyph under (x, y), else the nearest one within `tol` (page units), else -1. */
export function glyphAt(g: PageGlyphs, x: number, y: number, tol = 0): number {
  let best = -1, bd = Infinity;
  g.glyphs.forEach((q, k) => {
    const dx = Math.max(q.x - x, 0, x - (q.x + q.w)), dy = Math.max(q.y - y, 0, y - (q.y + q.h));
    const d = dx * dx * 0.25 + dy * dy; // prefer the same line
    if (d < bd) { bd = d; best = k; }
  });
  return best >= 0 && bd <= tol * tol ? best : -1;
}

/** Characters of the word around character `i`. */
export function wordAt(text: string, i: number): TextRange {
  const c = cls(text[i]);
  if (c === 2 || c === 3 || c === 0) return { a: i, b: i };
  let a = i, b = i;
  while (a > 0 && cls(text[a - 1]) === 1) a--;
  while (b + 1 < text.length && cls(text[b + 1]) === 1) b++;
  return { a, b };
}

/** Characters of the line of glyph `k`. */
export function lineAt(g: PageGlyphs, k: number): TextRange {
  const line = g.glyphs[k].line;
  const on = g.glyphs.filter((q) => q.line === line);
  return { a: on[0].i, b: on[on.length - 1].i };
}

/** Range from a drag between two glyphs, widened to whole words. */
export function dragRange(g: PageGlyphs, k0: number, k1: number): TextRange {
  const i0 = g.glyphs[k0].i, i1 = g.glyphs[k1].i;
  const w0 = wordAt(g.text, Math.min(i0, i1)), w1 = wordAt(g.text, Math.max(i0, i1));
  return { a: w0.a, b: w1.b };
}

/** Move one end of `r` to glyph `k` (handles snap per character); the ends swap when they cross. */
export function moveEnd(g: PageGlyphs, r: TextRange, end: 'a' | 'b', k: number): { range: TextRange; end: 'a' | 'b' } {
  const i = g.glyphs[k].i;
  const other = end === 'a' ? r.b : r.a;
  if (end === 'a' ? i <= other : i >= other) return { range: end === 'a' ? { a: i, b: r.b } : { a: r.a, b: i }, end };
  return { range: i < other ? { a: i, b: other } : { a: other, b: i }, end: end === 'a' ? 'b' : 'a' };
}

/** One rectangle per line covering the selected glyphs (in reading order). */
export function rangeRects(g: PageGlyphs, r: TextRange): MarkRect[] {
  const out: MarkRect[] = [];
  let cur: { line: number; x0: number; y0: number; x1: number; y1: number } | null = null;
  const push = () => { if (cur) out.push({ x: cur.x0, y: cur.y0, w: cur.x1 - cur.x0, h: cur.y1 - cur.y0 }); };
  for (const q of g.glyphs) {
    if (q.i < r.a || q.i > r.b) continue;
    if (cur && cur.line === q.line) {
      cur.x0 = Math.min(cur.x0, q.x); cur.y0 = Math.min(cur.y0, q.y); cur.x1 = Math.max(cur.x1, q.x + q.w); cur.y1 = Math.max(cur.y1, q.y + q.h);
    } else { push(); cur = { line: q.line, x0: q.x, y0: q.y, x1: q.x + q.w, y1: q.y + q.h }; }
  }
  push();
  return out;
}

/** Selected text (line breaks kept). */
export const rangeText = (g: PageGlyphs, r: TextRange) => g.text.slice(r.a, r.b + 1);

/** Handle points: start (top-left of the first rect) and end (bottom-right of the last). */
export function handles(rects: MarkRect[]): [[number, number, number], [number, number, number]] | null {
  if (!rects.length) return null;
  const f = rects[0], l = rects[rects.length - 1];
  return [[f.x, f.y, f.h], [l.x + l.w, l.y + l.h, l.h]];
}
