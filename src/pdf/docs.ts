import type { PDFDocumentProxy } from 'pdfjs-dist';
import { blobBytes, openPdf } from './pdfjs';

/** Where PDF bytes come from (set once by the UI from the store). Keeps the engine free of storage. */
export type AssetLoader = (id: string) => Promise<Blob | undefined>;
let loader: AssetLoader = async () => undefined;
export function setAssetLoader(fn: AssetLoader): void { loader = fn; }
export const loadAsset = (id: string) => loader(id);

/** One pdf.js document per asset, opened on first use, all destroyed together. */
export class DocSet {
  private docs = new Map<string, Promise<PDFDocumentProxy>>();

  get(assetId: string): Promise<PDFDocumentProxy> {
    let p = this.docs.get(assetId);
    if (!p) {
      p = (async () => {
        const blob = await loader(assetId);
        if (!blob) throw new Error('missing asset');
        return openPdf(await blobBytes(blob));
      })();
      p.catch(() => undefined); // failures stay cached: no retry storm
      this.docs.set(assetId, p);
    }
    return p;
  }

  destroy(): void {
    for (const p of this.docs.values()) p.then((d) => d.loadingTask.destroy(), () => undefined);
    this.docs.clear();
  }
}

/** Shared documents for thumbnails (no open notebook); closed a few seconds after the last use. */
let thumbDocs: DocSet | null = null;
let users = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
export async function withThumbDocs<T>(fn: (docs: DocSet) => Promise<T>): Promise<T> {
  clearTimeout(idle);
  thumbDocs ??= new DocSet();
  users++;
  try {
    return await fn(thumbDocs);
  } finally {
    if (--users === 0) idle = setTimeout(() => { thumbDocs?.destroy(); thumbDocs = null; }, 4000);
  }
}
