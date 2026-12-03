/**
 * Export extras: text marks as vector paths, link annotations (web addresses and jumps to exported
 * pages), and an invisible, selectable text layer for typed text.
 *
 * The text layer uses one composite font (Type0, Identity-H) with no embedded glyphs: every distinct
 * character gets its own code, and a ToUnicode map turns codes back into characters, so Latin and
 * Chinese text can be selected, searched and copied while the drawn (raster) text stays as it is.
 */
import type { PDFDict, PDFDocument, PDFName, PDFPage, PDFRef } from 'pdf-lib';
import { safeUrl } from '../model/links';
import type { Link, MarkRect, TextMarkItem } from '../model/types';
import { MARK_ALPHA, lineWidth, lineY } from '../ink/textmark';
import { applyMatrix, hexRgb, type Matrix, type PdfPath } from './geometry';

type Lib = typeof import('pdf-lib');

/** Highlight: filled rects (multiply / screen); underline and strike: lines. */
export function markPaths(t: TextMarkItem, m: Matrix, dark: boolean): PdfPath[] {
  const rgb = hexRgb(t.color);
  const k = Math.hypot(m[0], m[1]);
  const pt = (x: number, y: number) => applyMatrix(m, x, y);
  if (t.kind === 'highlight') {
    return t.rects.map((r) => {
      const [a, b, c, d] = [pt(r.x, r.y), pt(r.x + r.w, r.y), pt(r.x + r.w, r.y + r.h), pt(r.x, r.y + r.h)];
      return { paint: 'fill', rgb, width: 0, alpha: { a: MARK_ALPHA, blend: dark ? 'Screen' : 'Multiply' }, ops: [['m', ...a], ['l', ...b], ['l', ...c], ['l', ...d], ['l', ...a]] } as PdfPath;
    });
  }
  return t.rects.map((r) => {
    const y = lineY(t.kind, r);
    return { paint: 'stroke', rgb, width: lineWidth(r) * k, ops: [['m', ...pt(r.x, y)], ['l', ...pt(r.x + r.w, y)]] } as PdfPath;
  });
}

/** Axis-aligned PDF rect [x0, y0, x1, y1] of a local rect under matrix `m`. */
export function pdfRect(m: Matrix, r: MarkRect): [number, number, number, number] {
  const ps = [applyMatrix(m, r.x, r.y), applyMatrix(m, r.x + r.w, r.y), applyMatrix(m, r.x, r.y + r.h), applyMatrix(m, r.x + r.w, r.y + r.h)];
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

interface PendingLink { pg: PDFPage; rect: [number, number, number, number]; link: Link }

/** Collects link areas while pages are written; `finish` adds the annotations once every page exists. */
export class LinkAnnots {
  private list: PendingLink[] = [];
  add(pg: PDFPage, rect: [number, number, number, number], link: Link): void { this.list.push({ pg, rect, link }); }

  finish(lib: Lib, doc: PDFDocument, pageRefs: ReadonlyMap<string, PDFRef>): number {
    let n = 0;
    for (const { pg, rect, link } of this.list) {
      let action: Record<string, unknown> | null = null;
      if (link.kind === 'url') {
        const url = safeUrl(link.url);
        if (url) action = { A: { Type: 'Action', S: 'URI', URI: lib.PDFString.of(url) } };
      } else {
        const ref = pageRefs.get(link.pageId);
        if (ref) action = { Dest: [ref, 'Fit'] };
      }
      if (!action) continue; // target page not in this export
      const annot = doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect.map((v) => Math.round(v * 100) / 100), Border: [0, 0, 0], ...action } as never);
      pg.node.addAnnot(doc.context.register(annot));
      n++;
    }
    return n;
  }
}

/** One positioned line of text: PDF matrix of its text space (1 unit = 1 em, y up) and the text. */
export interface TextLine { tm: Matrix; size: number; text: string }

export class InvisibleText {
  private codes = new Map<string, number>();
  private dict: PDFDict;
  private ref: PDFRef;
  private names = new Map<PDFPage, PDFName>();

  constructor(private lib: Lib, private doc: PDFDocument) {
    const ctx = doc.context;
    const desc = ctx.register(ctx.obj({
      Type: 'FontDescriptor', FontName: 'NotesAppText', Flags: 4, FontBBox: [0, -200, 1000, 900],
      ItalicAngle: 0, Ascent: 880, Descent: -120, CapHeight: 700, StemV: 80,
    }));
    const cid = ctx.register(ctx.obj({
      Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'NotesAppText', FontDescriptor: desc, DW: 1000, CIDToGIDMap: 'Identity',
      CIDSystemInfo: { Registry: lib.PDFString.of('Adobe'), Ordering: lib.PDFString.of('Identity'), Supplement: 0 },
    } as never));
    this.dict = ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'NotesAppText', Encoding: 'Identity-H', DescendantFonts: [cid] });
    this.ref = ctx.register(this.dict);
  }

  private code(ch: string): number {
    let c = this.codes.get(ch);
    if (c === undefined) { c = this.codes.size + 1; this.codes.set(ch, c); }
    return c;
  }

  /** Writes `lines` on `pg` in text render mode 3 (invisible). */
  write(pg: PDFPage, lines: TextLine[]): void {
    if (!lines.length) return;
    const { lib } = this;
    let name = this.names.get(pg);
    if (!name) { name = pg.node.newFontDictionary('NAT', this.ref); this.names.set(pg, name); }
    const ops = [lib.pushGraphicsState(), lib.beginText(), lib.setTextRenderingMode(lib.TextRenderingMode.Invisible)];
    for (const l of lines) {
      const chars = Array.from(l.text);
      if (!chars.length || this.codes.size + chars.length > 0xfff0) continue;
      const hex = chars.map((ch) => this.code(ch).toString(16).padStart(4, '0')).join('');
      ops.push(lib.setFontAndSize(name, 1), lib.setTextMatrix(...l.tm.map((v) => Math.round(v * 1e4) / 1e4) as Matrix), lib.showText(lib.PDFHexString.of(hex)));
    }
    ops.push(lib.endText(), lib.popGraphicsState());
    pg.pushOperators(...ops);
  }

  /** Adds the code → character map (call once, after the last page). */
  finish(): void {
    if (!this.codes.size) return;
    const entries = [...this.codes].map(([ch, c]) => `<${c.toString(16).padStart(4, '0')}> <${utf16Hex(ch)}>`);
    const blocks: string[] = [];
    for (let i = 0; i < entries.length; i += 100) {
      const part = entries.slice(i, i + 100);
      blocks.push(`${part.length} beginbfchar\n${part.join('\n')}\nendbfchar`);
    }
    const cmap = [
      '/CIDInit /ProcSet findresource begin', '12 dict begin', 'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def', '/CMapName /Adobe-Identity-UCS def', '/CMapType 2 def',
      '1 begincodespacerange', '<0000> <FFFF>', 'endcodespacerange', ...blocks,
      'endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end',
    ].join('\n');
    const ctx = this.doc.context;
    this.dict.set(this.lib.PDFName.of('ToUnicode'), ctx.register(ctx.flateStream(cmap)));
  }
}

/** UTF-16BE hex of one character (surrogate pairs for characters past U+FFFF). */
export function utf16Hex(ch: string): string {
  let out = '';
  for (let i = 0; i < ch.length; i++) out += ch.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return out;
}

/** Text matrix for a line: frame matrix `fm`, left x, baseline, width `w`, `n` characters at `size`. */
export function lineMatrix(fm: Matrix, x: number, base: number, w: number, n: number, size: number): Matrix {
  const sx = n > 0 ? w / n : size; // every code advances 1 em: stretch the line to its drawn width
  const [a, b, c, d, e, f] = fm;
  // fm ∘ [sx, 0, 0, -size, x, base]
  return [a * sx, b * sx, -c * size, -d * size, a * x + c * base + e, b * x + d * base + f];
}
