import type { PDFDocument, PDFImage, PDFName, PDFPage } from 'pdf-lib';
import type { ImageItem, Page, ShapeItem, Stroke, TapeItem, TextItem } from '../model/types';
import { fullFrame } from '../ink/imagemath';
import { bgMatrix, bgSize, rotationOf } from '../ink/bgframe';
import { pageMatrix, paperToPdf, shapeToPdf, strokeToPdf, type Matrix, type PdfPath } from './geometry';
import { blobBytes } from './pdfjs';

type Lib = typeof import('pdf-lib');

type VectorItem = Stroke | ShapeItem;

/**
 * Per-item-type vector drawing (images and text boxes are placed bitmaps, see below); the mapped
 * type makes a missing entry a compile error.
 */
export const drawToPdf: { [K in VectorItem['type']]: (item: Extract<VectorItem, { type: K }>, m: Matrix, dark: boolean) => PdfPath[] } = {
  stroke: strokeToPdf,
  shape: shapeToPdf,
};

const itemPaths = (it: VectorItem, m: Matrix, dark: boolean): PdfPath[] =>
  (drawToPdf[it.type] as (i: VectorItem, m: Matrix, d: boolean) => PdfPath[])(it, m, dark);

/** m2 ∘ m1 (apply m1 first). */
export function mul(m2: Matrix, m1: Matrix): Matrix {
  const [a, b, c, d, e, f] = m1;
  const [A, B, C, D, E, F] = m2;
  return [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
}

/** Box frame (origin x, y, turned by rotation about it; y down) -> PDF user space. */
export function frameMatrix(m: Matrix, it: { x: number; y: number; rotation: number }): Matrix {
  const c = Math.cos(it.rotation), s = Math.sin(it.rotation);
  return mul(m, [c, s, -s, c, it.x, it.y]);
}

/** Unit square of an image XObject (y up) -> local rect (lx, ly, lw, lh) of a frame (y down). */
export const unitToRect = (lx: number, ly: number, lw: number, lh: number): Matrix => [lw, 0, 0, -lh, lx, ly + lh];

/** A text box rendered to PNG covering local rect (x, y, w, h) of its frame. */
export interface TextRaster { png: Blob; x: number; y: number; w: number; h: number }

export interface ExportOptions {
  loadAsset(id: string): Promise<Blob | undefined>;
  onProgress?(done: number, total: number): void;
  /** Fallback for a source PDF pdf-lib cannot read: a JPEG of that page (pdf.js render). */
  rasterize?(page: Page): Promise<Blob | null>;
  /** Text boxes are embedded as PNGs (no font embedding); without this they are left out. */
  rasterText?(item: TextItem, dark: boolean): Promise<TextRaster | null>;
  /** Tapes as PNGs in page-local units (drawn last: they cover everything); without this they are left out. */
  rasterTape?(item: TapeItem): Promise<TextRaster | null>;
}

async function embedBytes(doc: PDFDocument, blob: Blob): Promise<PDFImage | null> {
  const b = await blobBytes(blob);
  if (b[0] === 0x89 && b[1] === 0x50) return doc.embedPng(b);
  if (b[0] === 0xff && b[1] === 0xd8) return doc.embedJpg(b);
  return null;
}

/** Draws `img` mapped by `place` (unit square -> PDF), clipped to the local rect `clip` of frame matrix `fm`. */
function placeImage(lib: Lib, pg: PDFPage, img: PDFImage, fm: Matrix, place: Matrix, clip: [number, number] | null): void {
  const name = pg.node.newXObject('Image', img.ref);
  const ops = [lib.pushGraphicsState(), lib.concatTransformationMatrix(...fm.map(r3) as Matrix)];
  if (clip) ops.push(lib.rectangle(0, 0, r3(clip[0]), r3(clip[1])), lib.clip(), lib.endPath());
  ops.push(lib.concatTransformationMatrix(...place.map((v) => Math.round(v * 1e4) / 1e4) as Matrix), lib.drawObject(name), lib.popGraphicsState());
  pg.pushOperators(...ops);
}

/** 1/1000 pt is far below visible; keeps big notebooks small. */
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Writes paths as raw PDF operators (one q/Q per path so styles never leak). */
function emit(lib: Lib, doc: PDFDocument, pg: PDFPage, paths: PdfPath[], states: Map<string, PDFName>): void {
  const ops = [];
  for (const p of paths) {
    if (p.ops.length === 0) continue;
    ops.push(lib.pushGraphicsState());
    if (p.alpha) {
      const key = `${p.alpha.a}|${p.alpha.blend}`;
      let name = states.get(key);
      if (!name) {
        const gs = doc.context.obj({ Type: 'ExtGState', CA: p.alpha.a, ca: p.alpha.a, BM: p.alpha.blend });
        name = pg.node.newExtGState('GS', doc.context.register(gs));
        states.set(key, name);
      }
      ops.push(lib.setGraphicsState(name));
    }
    const [r, g, b] = p.rgb.map(r3);
    if (p.paint === 'stroke') {
      ops.push(lib.setStrokingRgbColor(r, g, b), lib.setLineWidth(r3(p.width)),
        lib.setLineCap(lib.LineCapStyle.Round), lib.setLineJoin(lib.LineJoinStyle.Round));
    } else {
      ops.push(lib.setFillingRgbColor(r, g, b));
    }
    for (const o of p.ops) {
      if (o[0] === 'm') ops.push(lib.moveTo(r3(o[1]), r3(o[2])));
      else if (o[0] === 'l') ops.push(lib.lineTo(r3(o[1]), r3(o[2])));
      else ops.push(lib.appendBezierCurve(r3(o[1]), r3(o[2]), r3(o[3]), r3(o[4]), r3(o[5]), r3(o[6])));
    }
    ops.push(p.paint === 'stroke' ? lib.stroke() : lib.fill(), lib.popGraphicsState());
  }
  if (ops.length) pg.pushOperators(...ops);
}

/**
 * Copies every PDF page the notebook uses, one `copyPages` call per source and round so shared
 * fonts/images are copied once. A page used twice (duplicated) gets its own copy in a later round.
 */
async function copySources(lib: Lib, out: PDFDocument, pages: readonly Page[], o: ExportOptions): Promise<Map<Page, PDFPage>> {
  const byAsset = new Map<string, Page[]>();
  for (const p of pages) if (p.paper.pdf) byAsset.set(p.paper.pdf.assetId, [...(byAsset.get(p.paper.pdf.assetId) ?? []), p]);
  const copied = new Map<Page, PDFPage>();
  for (const [assetId, users] of byAsset) {
    const blob = await o.loadAsset(assetId);
    let src: PDFDocument | null = null;
    try {
      if (blob) src = await lib.PDFDocument.load(await blobBytes(blob), { updateMetadata: false });
    } catch { src = null; }
    if (!src) continue;
    const count = src.getPageCount();
    let rest = users.filter((p) => p.paper.pdf!.pageIndex < count);
    while (rest.length) {
      const round: Page[] = [];
      const seen = new Set<number>();
      const later: Page[] = [];
      for (const p of rest) {
        const idx = p.paper.pdf!.pageIndex;
        if (seen.has(idx)) later.push(p); else { seen.add(idx); round.push(p); }
      }
      const got = await out.copyPages(src, round.map((p) => p.paper.pdf!.pageIndex));
      round.forEach((p, i) => copied.set(p, got[i]));
      rest = later;
    }
  }
  return copied;
}

/** Vector PDF of `pages`, built page by page (yields between pages so the UI stays responsive). */
export async function exportPdf(pages: readonly Page[], o: ExportOptions): Promise<Uint8Array> {
  const lib = await import('pdf-lib');
  const out = await lib.PDFDocument.create();
  const copied = await copySources(lib, out, pages, o);
  // Each image asset is embedded once, however many times it is used.
  const embedded = new Map<string, Promise<PDFImage | null>>();
  const embedAsset = (id: string) => {
    let p = embedded.get(id);
    if (!p) { p = o.loadAsset(id).then((b) => (b ? embedBytes(out, b) : null)).catch(() => null); embedded.set(id, p); }
    return p;
  };
  let pg!: PDFPage;
  let m!: Matrix;
  const drawImage = async (it: ImageItem) => {
    const img = await embedAsset(it.assetId);
    if (!img) return;
    const f = fullFrame(it);
    placeImage(lib, pg, img, frameMatrix(m, it), unitToRect(f.ox, f.oy, f.fw, f.fh), it.crop ? [it.w, it.h] : null);
  };
  const drawText = async (it: TextItem, dark: boolean) => {
    const r = await o.rasterText?.(it, dark).catch(() => null);
    if (!r) return;
    const img = await out.embedPng(await blobBytes(r.png));
    placeImage(lib, pg, img, frameMatrix(m, it), unitToRect(r.x, r.y, r.w, r.h), null);
  };
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const dark = page.paper.color === 'dark';
    const src = copied.get(page);
    const states = new Map<string, PDFName>();
    const rot = rotationOf(page.paper);
    const { bw, bh } = bgSize(page.paper, page.w, page.h);
    /** A background image (upright frame bw×bh) placed on the turned page. */
    const placeBg = (img: PDFImage) => placeImage(lib, pg, img, mul(m, bgMatrix(rot, page.w, page.h)), unitToRect(0, 0, bw, bh), null);
    if (src) {
      pg = out.addPage(src);
      if (rot) pg.setRotation(lib.degrees((pg.getRotation().angle + rot) % 360));
      const b = pg.getCropBox();
      m = pageMatrix([b.x, b.y, b.x + b.width, b.y + b.height], pg.getRotation().angle, page.w);
    } else {
      pg = out.addPage([page.w, page.h]);
      m = pageMatrix([0, 0, page.w, page.h], 0, page.w);
      if (!page.paper.pdf) emit(lib, out, pg, paperToPdf(page.paper.image ? { ...page.paper, template: 'blank' } : page.paper, page.w, page.h, m), states);
      if (page.paper.image) {
        const img = await embedAsset(page.paper.image.assetId);
        if (img) placeBg(img);
      } else if (page.paper.pdf) {
        const jpg = await o.rasterize?.(page).catch(() => null);
        if (jpg) placeBg(await out.embedJpg(await blobBytes(jpg)));
      }
    }
    let batch: PdfPath[] = [];
    const flush = () => { emit(lib, out, pg, batch, states); batch = []; };
    for (const it of page.items) {
      if (it.type === 'tape') continue;
      if (it.type === 'stroke' || it.type === 'shape') { batch.push(...itemPaths(it, m, dark)); continue; }
      flush(); // keep z-order: vectors before this item are written first
      if (it.type === 'image') await drawImage(it);
      else await drawText(it, dark);
    }
    flush();
    for (const it of page.items) {
      if (it.type !== 'tape') continue;
      const r = await o.rasterTape?.(it).catch(() => null);
      if (r) placeImage(lib, pg, await out.embedPng(await blobBytes(r.png)), m, unitToRect(r.x, r.y, r.w, r.h), null);
    }
    o.onProgress?.(i + 1, pages.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out.save();
}
