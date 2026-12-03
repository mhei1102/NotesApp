/** Export work: PDF, PNG (zipped when several), print. One page rendered at a time; cancellable. */
import { bgSize, renderPageThumbnail, tapePng, textPng } from '../../ink';
import type { Page } from '../../model/types';
import { loadAsset, withThumbDocs } from '../../pdf/docs';
import { pdfPageJpeg } from '../../pdf/raster';
import { safeFileName } from '../share';
import { pngName, printCss, zipName } from './exportPlan';

export interface ExportOpts { background: boolean; tapes: boolean; scale: number; /** Show collapsed sticky notes open. */ notes?: boolean }
export class Cancelled extends Error {}

type Progress = (v: number) => void;
const check = (signal: AbortSignal) => { if (signal.aborted) throw new Cancelled(); };
const breathe = () => new Promise((r) => setTimeout(r, 0));

/** Pages as exported: tapes dropped when not wanted. */
const prepare = (pages: readonly Page[], o: ExportOpts) => pages.map((p) => (o.tapes && !o.notes ? p : {
  ...p, items: p.items.filter((it) => o.tapes || it.type !== 'tape').map((it) => (o.notes && it.type === 'note' && it.collapsed ? { ...it, collapsed: false } : it)),
}));

export async function exportPdfFile(title: string, pages: readonly Page[], o: ExportOpts, progress: Progress, signal: AbortSignal): Promise<File> {
  const { exportPdf } = await import('../../pdf/export');
  const bytes = await exportPdf(prepare(pages, o), {
    loadAsset,
    background: o.background,
    onProgress: (d, t) => { check(signal); progress(d / t); },
    rasterText: (it, dark) => textPng(it, dark, 3),
    rasterTape: (it) => tapePng(it, 3),
    rasterize: (p) => {
      const { bw, bh } = bgSize(p.paper, p.w, p.h);
      return withThumbDocs((docs) => pdfPageJpeg(docs, p.paper.pdf!.assetId, p.paper.pdf!.pageIndex, bw, bh));
    },
  });
  check(signal);
  return new File([bytes as BlobPart], safeFileName(title, 'pdf'), { type: 'application/pdf' });
}

const pagePng = (p: Page, o: ExportOpts) => renderPageThumbnail(p, Math.round(p.w * o.scale), 'image/png', { background: o.background });

/** One PNG, or a ZIP of PNGs (stored, not re-compressed) named by page number. */
export async function exportPngFile(title: string, pages: readonly Page[], numbers: readonly number[], pageCount: number,
  o: ExportOpts, progress: Progress, signal: AbortSignal): Promise<File> {
  const list = prepare(pages, o);
  if (list.length === 1) {
    const blob = await pagePng(list[0], o);
    check(signal);
    return new File([blob], pngName(title, numbers[0], pageCount), { type: 'image/png' });
  }
  const { Zip, ZipPassThrough } = await import('fflate');
  const parts: Uint8Array[] = [];
  let fail: (e: unknown) => void = () => undefined;
  let finish: () => void = () => undefined;
  const done = new Promise<void>((res, rej) => { finish = res; fail = rej; });
  const zip = new Zip((err, data, final) => { if (err) fail(err); else { parts.push(data); if (final) finish(); } });
  for (let i = 0; i < list.length; i++) {
    check(signal);
    const png = new Uint8Array(await (await pagePng(list[i], o)).arrayBuffer());
    const entry = new ZipPassThrough(pngName(title, numbers[i], pageCount));
    zip.add(entry);
    entry.push(png, true);
    progress((i + 1) / list.length);
    await breathe();
  }
  zip.end();
  await done;
  return new File([new Blob(parts as BlobPart[])], zipName(title), { type: 'application/zip' });
}

let cleanupPrint: (() => void) | null = null;

/** Page images in a print-only DOM with one @page size per page size; removed after printing. */
export async function printPages(pages: readonly Page[], o: ExportOpts, progress: Progress, signal: AbortSignal): Promise<void> {
  cleanupPrint?.();
  const list = prepare(pages, o);
  const { css, names } = printCss(list);
  const urls: string[] = [];
  const root = document.createElement('div');
  root.id = 'print-root';
  const style = document.createElement('style');
  style.textContent = `${css}
@media screen { #print-root { display: none !important; } }
@media print {
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body > *:not(#print-root) { display: none !important; }
  #print-root .print-page { break-after: page; overflow: hidden; }
  #print-root .print-page:last-child { break-after: auto; }
  #print-root img { display: block; width: 100%; height: 100%; }
}`;
  const cleanup = () => {
    root.remove(); style.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
    window.removeEventListener('afterprint', cleanup);
    if (cleanupPrint === cleanup) cleanupPrint = null;
  };
  cleanupPrint = cleanup;
  try {
    for (let i = 0; i < list.length; i++) {
      check(signal);
      const p = list[i];
      const url = URL.createObjectURL(await pagePng(p, { ...o, scale: Math.max(2, o.scale) }));
      urls.push(url);
      const box = document.createElement('div');
      box.className = 'print-page';
      box.style.cssText = `page: ${names[i]}; width: ${Math.round(p.w)}pt; height: ${Math.round(p.h)}pt;`;
      const img = document.createElement('img');
      img.alt = '';
      img.src = url;
      box.append(img);
      root.append(box);
      progress((i + 1) / list.length);
      await breathe();
    }
    check(signal);
    document.head.append(style);
    document.body.append(root);
    await Promise.all([...root.querySelectorAll('img')].map((im) => im.decode().catch(() => undefined)));
  } catch (e) {
    cleanup();
    throw e;
  }
  window.addEventListener('afterprint', cleanup);
  window.print();
}
