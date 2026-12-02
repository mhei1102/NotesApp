import type { PDFDocumentProxy } from 'pdfjs-dist';
import { fitCanvas } from './size';

export interface RasterTask { promise: Promise<void>; cancel(): void }

/** Renders PDF page `pageIndex` (0-based, /Rotate applied) to fill `canvas`. */
export function renderPdfPage(doc: PDFDocumentProxy, pageIndex: number, canvas: HTMLCanvasElement): RasterTask {
  let cancelled = false;
  let cancelRender: (() => void) | null = null;
  const promise = (async () => {
    const page = await doc.getPage(pageIndex + 1);
    if (cancelled) throw cancelError();
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: canvas.width / base.width });
    const task = page.render({ canvas, viewport });
    cancelRender = () => task.cancel();
    try {
      await task.promise;
    } finally {
      cancelRender = null;
      page.cleanup(); // drop parsed operator lists; the bitmap is what we keep
    }
  })();
  return {
    promise,
    cancel() { cancelled = true; cancelRender?.(); },
  };
}

const cancelError = () => Object.assign(new Error('cancelled'), { name: 'RenderingCancelledException' });
export const isCancel = (e: unknown) => (e as { name?: string })?.name === 'RenderingCancelledException';

/** JPEG of a PDF page at `scale` × its point size (export fallback when pdf-lib cannot read the source). */
export async function pdfPageJpeg(
  docs: { get(id: string): Promise<PDFDocumentProxy> }, assetId: string, pageIndex: number, w: number, h: number, scale = 2.5,
): Promise<Blob | null> {
  const size = fitCanvas(w * scale, h * scale);
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  try {
    await renderPdfPage(await docs.get(assetId), pageIndex, canvas).promise;
    return await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
  } finally {
    canvas.width = canvas.height = 0;
  }
}
