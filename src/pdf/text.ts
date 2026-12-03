/** PDF text and link extraction with pdf.js (search, text selection, links). */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { safeUrl } from '../model/links';
import { itemBox, joinItems, textDir, type PdfLinkRaw, type PdfPageText } from '../search/pdfrects';

interface RawItem { str?: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean }
interface RawAnnot { subtype?: string; rect?: number[]; url?: string; unsafeUrl?: string; dest?: unknown }

/** 0-based page index of an internal destination (explicit array or named), or undefined. */
async function destPage(doc: PDFDocumentProxy, dest: unknown): Promise<number | undefined> {
  try {
    const arr = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(arr) || !arr.length) return undefined;
    const ref = arr[0];
    if (typeof ref === 'number') return ref;
    if (ref && typeof ref === 'object') return await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
  } catch { /* broken destination */ }
  return undefined;
}

export async function extractLinks(doc: PDFDocumentProxy, annots: RawAnnot[]): Promise<PdfLinkRaw[]> {
  const out: PdfLinkRaw[] = [];
  for (const a of annots) {
    if (a.subtype !== 'Link' || !a.rect || a.rect.length < 4) continue;
    const r = [Math.min(a.rect[0], a.rect[2]), Math.min(a.rect[1], a.rect[3]), Math.max(a.rect[0], a.rect[2]), Math.max(a.rect[1], a.rect[3])]
      .map((v) => Math.round(v * 100) / 100) as PdfLinkRaw['r'];
    const raw = a.url ?? a.unsafeUrl;
    if (raw) { const url = safeUrl(raw); if (url) out.push({ r, url }); continue; }
    if (a.dest !== undefined && a.dest !== null) {
      const page = await destPage(doc, a.dest);
      if (page !== undefined) out.push({ r, page });
    }
  }
  return out;
}

export async function extractPageText(doc: PDFDocumentProxy, pageIndex: number): Promise<PdfPageText> {
  const page = await doc.getPage(pageIndex + 1);
  try {
    const tc = await page.getTextContent();
    const items = (tc.items as RawItem[])
      .filter((it) => typeof it.str === 'string' && it.transform)
      .map((it) => ({ str: it.str!, box: itemBox(it.transform!, it.width ?? 0, it.height ?? 0), eol: !!it.hasEOL, d: textDir(it.transform!) }));
    const out: PdfPageText = { ...joinItems(items), view: [...page.view], rotate: page.rotate };
    const links = await extractLinks(doc, (await page.getAnnotations().catch(() => [])) as RawAnnot[]);
    if (links.length) out.links = links;
    return out;
  } finally {
    page.cleanup();
  }
}
