/** PDF text extraction with pdf.js (for search). */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { itemBox, joinItems, type PdfPageText } from '../search/pdfrects';

interface RawItem { str?: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean }

export async function extractPageText(doc: PDFDocumentProxy, pageIndex: number): Promise<PdfPageText> {
  const page = await doc.getPage(pageIndex + 1);
  try {
    const tc = await page.getTextContent();
    const items = (tc.items as RawItem[])
      .filter((it) => typeof it.str === 'string' && it.transform)
      .map((it) => ({ str: it.str!, box: itemBox(it.transform!, it.width ?? 0, it.height ?? 0), eol: !!it.hasEOL }));
    return { ...joinItems(items), view: [...page.view], rotate: page.rotate };
  } finally {
    page.cleanup();
  }
}
