import type { PDFDocumentProxy } from 'pdfjs-dist';

/** pdf.js, loaded on first use (legacy build: carries polyfills that iPad Safari may need). */
type Lib = typeof import('pdfjs-dist');
let lib: Promise<Lib> | null = null;

export function loadPdfjs(): Promise<Lib> {
  if (!lib) {
    lib = (async () => {
      const [m, worker] = await Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs') as Promise<Lib>,
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
      ]);
      m.GlobalWorkerOptions.workerSrc = worker.default;
      return m;
    })();
    lib.catch(() => { lib = null; });
  }
  return lib;
}

const dataUrl = (dir: string) => new URL(`pdfjs/${dir}/`, document.baseURI).href;

export type PdfError = 'encrypted' | 'invalid';

/** Opens a PDF from bytes. The buffer is handed to the worker, so pass a copy you no longer need. */
export async function openPdf(data: Uint8Array): Promise<PDFDocumentProxy> {
  const m = await loadPdfjs();
  const task = m.getDocument({
    data,
    cMapUrl: dataUrl('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: dataUrl('standard_fonts'),
    wasmUrl: dataUrl('wasm'),
    iccUrl: dataUrl('iccs'),
  });
  try {
    return await task.promise;
  } catch (e) {
    void task.destroy();
    throw e;
  }
}

/** Classifies a pdf.js load error for the UI. */
export function pdfErrorKind(e: unknown): PdfError {
  return (e as { name?: string })?.name === 'PasswordException' ? 'encrypted' : 'invalid';
}

export async function blobBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer());
}
