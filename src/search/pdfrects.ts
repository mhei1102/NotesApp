/** Pure maths for PDF text positions: pdf.js items -> page-local rectangles. No DOM, no pdf.js. */

/**
 * One text run: characters [s, e) of the page string, box [x0, y0, x1, y1] in PDF user space.
 * `d`: writing direction in user space (degrees anticlockwise, 0 / 90 / 180 / 270; missing = 0).
 */
export interface PdfTextItem { s: number; e: number; r: [number, number, number, number]; d?: number }

/** A link annotation: rect in user space, and an allowed URL or a 0-based page of the same PDF. */
export interface PdfLinkRaw { r: [number, number, number, number]; url?: string; page?: number }

export interface PdfPageText {
  text: string;
  items: PdfTextItem[];
  /** pdf.js `page.view` (the crop box) and `/Rotate`. */
  view: number[];
  rotate: number;
  /** Link annotations (version 2+). */
  links?: PdfLinkRaw[];
}

/** Cached extraction of one PDF asset (IndexedDB store `pdfText`, id = asset id). */
export interface PdfTextRecord { id: string; v: number; pages: (PdfPageText | null)[]; done: boolean }
export const PDF_TEXT_VERSION = 2;

export interface Rect { x: number; y: number; w: number; h: number }

/**
 * PDF user-space point -> displayed page units (top-left origin, /Rotate applied, y down), the same
 * frame pdf.js renders and our page uses. Matches pdf.js PageViewport at scale 1.
 */
export function userToPage(x: number, y: number, view: number[], rotate: number): [number, number] {
  const [x0, y0, x1, y1] = view;
  const r = (((Math.round(rotate / 90) * 90) % 360) + 360) % 360;
  if (r === 90) return [y - y0, x - x0];
  if (r === 180) return [x1 - x, y - y0];
  if (r === 270) return [y1 - y, x1 - x];
  return [x - x0, y1 - y];
}

/** User-space box -> page rect (both corners mapped, then normalised). */
export function boxToPage(b: [number, number, number, number], view: number[], rotate: number, k = 1): Rect {
  const [ax, ay] = userToPage(b[0], b[1], view, rotate);
  const [bx, by] = userToPage(b[2], b[3], view, rotate);
  return { x: Math.min(ax, bx) * k, y: Math.min(ay, by) * k, w: Math.abs(bx - ax) * k, h: Math.abs(by - ay) * k };
}

/** Writing direction of a text matrix, snapped to quarter turns (degrees anticlockwise). */
export function textDir(transform: number[]): number {
  const q = Math.round(Math.atan2(transform[1], transform[0]) / (Math.PI / 2));
  return (((q % 4) + 4) % 4) * 90;
}

/** Box of a pdf.js text item: transform [a b c d e f], advance width, font height, along its direction. */
export function itemBox(transform: number[], width: number, height: number): [number, number, number, number] {
  const [a, b, , , e, f] = transform;
  const h = height || Math.hypot(a, b) || 10;
  const d = textDir(transform);
  if (d === 90) return [e - h * 0.88, f, e + h * 0.22, f + width];
  if (d === 180) return [e - width, f - h * 0.88, e, f + h * 0.22];
  if (d === 270) return [e - h * 0.22, f - width, e + h * 0.88, f];
  return [e, f - h * 0.22, e + width, f + h * 0.88];
}

/** User-space box of fraction [f0, f1) of an item, cut along its writing direction. */
export function pieceBox(it: PdfTextItem, f0: number, f1: number): [number, number, number, number] {
  const [x0, y0, x1, y1] = it.r;
  const W = x1 - x0, H = y1 - y0;
  switch (it.d ?? 0) {
    case 90: return [x0, y0 + H * f0, x1, y0 + H * f1];
    case 180: return [x1 - W * f1, y0, x1 - W * f0, y1];
    case 270: return [x0, y1 - H * f1, x1, y1 - H * f0];
    default: return [x0 + W * f0, y0, x0 + W * f1, y1];
  }
}

/**
 * Rectangles (page units of a page `pageW` wide) covering characters [start, end) of the page
 * string. Partly covered runs are cut proportionally to their characters.
 */
export function hitRects(page: PdfPageText, start: number, end: number, pageW: number): Rect[] {
  const dispW = rotatedWidth(page.view, page.rotate);
  const k = dispW > 0 ? pageW / dispW : 1;
  const out: Rect[] = [];
  for (const it of page.items) {
    if (it.e <= start || it.s >= end || it.e <= it.s) continue;
    const n = it.e - it.s;
    const f0 = (Math.max(start, it.s) - it.s) / n, f1 = (Math.min(end, it.e) - it.s) / n;
    out.push(boxToPage(pieceBox(it, f0, f1), page.view, page.rotate, k));
  }
  return out;
}

/** Page units per displayed PDF unit for a page `pageW` wide. */
export function pageScale(page: PdfPageText, pageW: number): number {
  const dispW = rotatedWidth(page.view, page.rotate);
  return dispW > 0 ? pageW / dispW : 1;
}

function rotatedWidth(view: number[], rotate: number): number {
  const w = Math.abs(view[2] - view[0]), h = Math.abs(view[3] - view[1]);
  const r = (((Math.round(rotate / 90) * 90) % 360) + 360) % 360;
  return r === 90 || r === 270 ? h : w;
}

/** Joins pdf.js items into one string, recording each item's character range. */
export function joinItems(items: { str: string; box: [number, number, number, number]; eol: boolean; d?: number }[]): { text: string; items: PdfTextItem[] } {
  let text = '';
  const out: PdfTextItem[] = [];
  for (const it of items) {
    if (it.str) {
      const rec: PdfTextItem = { s: text.length, e: text.length + it.str.length, r: it.box.map((v) => Math.round(v * 100) / 100) as PdfTextItem['r'] };
      if (it.d) rec.d = it.d;
      out.push(rec);
      text += it.str;
    }
    if (it.eol) text += '\n';
  }
  return { text, items: out };
}
