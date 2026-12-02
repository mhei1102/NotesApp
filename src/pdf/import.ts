import { newId, type Asset, type Paper } from '../model/types';
import { blobBytes, openPdf, pdfErrorKind, type PdfError } from './pdfjs';
import { pdfPageSize } from './size';

export class PdfImportError extends Error {
  constructor(readonly kind: PdfError) { super(kind); }
}

export interface PdfPageSpec { w: number; h: number; paper: Paper }

/**
 * Reads a PDF file into an asset (bytes stored once) and one page spec per PDF page, sized in
 * points with /Rotate applied. `onProgress` gets 0..1.
 */
export async function readPdfFile(file: Blob & { name?: string }, onProgress?: (f: number) => void): Promise<{ asset: Asset; pages: PdfPageSpec[] }> {
  let doc;
  try {
    doc = await openPdf(await blobBytes(file));
  } catch (e) {
    throw new PdfImportError(pdfErrorKind(e));
  }
  const assetId = newId();
  const pages: PdfPageSpec[] = [];
  try {
    for (let i = 0; i < doc.numPages; i++) {
      const p = await doc.getPage(i + 1);
      pages.push({ ...pdfPageSize(p.view, p.rotate), paper: { template: 'blank', color: 'white', pdf: { assetId, pageIndex: i } } });
      if (i % 8 === 0) onProgress?.((i + 1) / doc.numPages);
    }
  } catch {
    throw new PdfImportError('invalid');
  } finally {
    void doc.loadingTask.destroy();
  }
  if (pages.length === 0) throw new PdfImportError('invalid');
  onProgress?.(1);
  const asset: Asset = { id: assetId, kind: 'pdf', blob: file, name: file.name ?? 'document.pdf', bytes: file.size, createdAt: Date.now() };
  return { asset, pages };
}

/** File name without the extension, for the notebook title. */
export const titleFromFileName = (name: string) => name.replace(/\.pdf$/i, '').trim();
