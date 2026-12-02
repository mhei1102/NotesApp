/**
 * Background PDF text extraction: one page per idle slot, cached per asset in the `pdfText` store,
 * mirrored in memory for synchronous search. Restartable: finished pages are kept.
 */
import { withThumbDocs } from '../pdf/docs';
import type { Repo } from '../store';
import { PDF_TEXT_VERSION, type PdfTextRecord } from './pdfrects';

const cache = new Map<string, PdfTextRecord>();
const listeners = new Set<() => void>();
let queue: string[] = [];
let running = false;

export const pdfTextOf = (assetId: string) => cache.get(assetId);
export function onPdfText(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

const idle = () => new Promise<void>((r) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(() => r(), { timeout: 1500 });
  else setTimeout(r, 60);
});

/** Loads cached text into memory and queues anything not yet extracted. */
export async function indexPdfs(repo: Repo, assetIds: Iterable<string>): Promise<void> {
  const fresh: string[] = [];
  for (const id of new Set(assetIds)) {
    if (cache.get(id)?.done) continue;
    const rec = await repo.pdfText<PdfTextRecord>(id).catch(() => undefined);
    if (rec && rec.v === PDF_TEXT_VERSION) cache.set(id, rec);
    if (!rec?.done || rec.v !== PDF_TEXT_VERSION) fresh.push(id);
  }
  if (fresh.length) listeners.forEach((fn) => fn());
  queue = [...new Set([...queue, ...fresh])];
  if (!running) void run(repo);
}

async function run(repo: Repo): Promise<void> {
  running = true;
  try {
    while (queue.length) {
      const id = queue.shift()!;
      await extractAsset(repo, id).catch(() => undefined);
    }
  } finally {
    running = false;
  }
}

async function extractAsset(repo: Repo, id: string): Promise<void> {
  const asset = await repo.asset(id);
  if (!asset || asset.kind !== 'pdf') return;
  await withThumbDocs(async (docs) => {
    const { extractPageText } = await import('../pdf/text');
    const doc = await docs.get(id);
    const prev = cache.get(id);
    const rec: PdfTextRecord = prev && prev.v === PDF_TEXT_VERSION ? prev : { id, v: PDF_TEXT_VERSION, pages: [], done: false };
    for (let i = 0; i < doc.numPages; i++) {
      if (rec.pages[i] !== undefined && rec.pages[i] !== null) continue;
      await idle();
      rec.pages[i] = await extractPageText(doc, i).catch(() => null);
      cache.set(id, rec);
      if (i % 10 === 9) { await repo.savePdfText(rec); listeners.forEach((fn) => fn()); }
    }
    rec.done = true;
    await repo.savePdfText(rec);
    listeners.forEach((fn) => fn());
  });
}
