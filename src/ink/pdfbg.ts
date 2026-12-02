import { DocSet } from '../pdf/docs';
import { isCancel, renderPdfPage, type RasterTask } from '../pdf/raster';
import { fitCanvas } from '../pdf/size';
import { bgSize } from './bgframe';
import { PixelLru } from './lru';
import type { Page } from './types';

/** Total cached PDF bitmap pixels (≈240 MB RGBA). */
export const PDF_CACHE_PX = 60_000_000;
const SETTLE_MS = 200;
const BUSY_RETRY_MS = 120;

interface Bitmap { canvas: HTMLCanvasElement; w: number }
interface Want { page: Page; key: string; w: number; h: number; urgent: boolean }

/** Half-octave zoom buckets, rounded up (never noticeably under-resolved). */
export function pdfBucket(k: number): number {
  return 2 ** (Math.ceil(Math.log2(Math.max(k, 0.0625)) * 2 - 0.25) / 2);
}

const prefixOf = (p: Page) => `${p.id}|${p.paper.pdf!.assetId}|${p.paper.pdf!.pageIndex}|`;

/**
 * PDF page bitmaps for the open notebook. Rendering is async: `draw` returns the best bitmap
 * available now (maybe another zoom's, scaled) and queues a render at the current zoom; new zoom
 * levels wait until zooming settles. One render at a time, none while the pen is down.
 */
export class PdfBackground {
  private lru = new PixelLru<Bitmap>(PDF_CACHE_PX, (b) => { b.canvas.width = b.canvas.height = 0; });
  private docs = new DocSet();
  private wanted = new Map<string, Want>();
  private running: { pageId: string; task: RasterTask | null; cancelled: boolean } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failed = new Set<string>();
  private disposed = false;

  constructor(private onReady: () => void, private busy: () => boolean) {}

  /** Bitmap to draw for `page` at device px per unit `k`, or null (draw plain white). */
  draw(page: Page, k: number): HTMLCanvasElement | null {
    const pdf = page.paper.pdf;
    const prefix = pdf ? prefixOf(page) : '';
    if (!pdf || this.failed.has(pdf.assetId) || this.failed.has(prefix)) return null;
    const { bw, bh } = bgSize(page.paper, page.w, page.h);
    const size = fitCanvas(bw * pdfBucket(k), bh * pdfBucket(k));
    const key = `${prefix}${size.w}x${size.h}`;
    const hit = this.lru.get(key);
    if (hit) { this.wanted.delete(page.id); return hit.canvas; }
    let alt: Bitmap | undefined;
    for (const kk of this.lru.keys()) {
      const b = kk.startsWith(prefix) ? this.lru.peek(kk) : undefined;
      if (b && (!alt || b.w > alt.w)) alt = b;
    }
    // No bitmap at all: render now. Another zoom's bitmap: wait until zooming settles.
    this.wanted.set(page.id, { page, key, ...size, urgent: !alt });
    const urgent = [...this.wanted.values()].some((w) => w.urgent);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.pump(), urgent ? 0 : SETTLE_MS);
    return alt?.canvas ?? null;
  }

  /** End of a repaint: forget and cancel work for pages that are no longer visible. */
  frame(visible: Set<string>): void {
    for (const id of this.wanted.keys()) if (!visible.has(id)) this.wanted.delete(id);
    const r = this.running;
    if (r && !visible.has(r.pageId)) { r.cancelled = true; r.task?.cancel(); }
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    if (this.running) { this.running.cancelled = true; this.running.task?.cancel(); }
    this.wanted.clear();
    this.lru.clear();
    this.docs.destroy();
  }

  private pump(): void {
    if (this.running || this.disposed || this.wanted.size === 0) return;
    if (this.busy()) { clearTimeout(this.timer); this.timer = setTimeout(() => this.pump(), BUSY_RETRY_MS); return; }
    const all = [...this.wanted.values()];
    const want = all.find((w) => w.urgent) ?? all[0];
    this.wanted.delete(want.page.id);
    if (this.lru.has(want.key)) { this.pump(); return; }
    void this.render(want);
  }

  private async render(want: Want): Promise<void> {
    const pdf = want.page.paper.pdf!;
    const run: { pageId: string; task: RasterTask | null; cancelled: boolean } = { pageId: want.page.id, task: null, cancelled: false };
    this.running = run;
    const canvas = document.createElement('canvas');
    canvas.width = want.w;
    canvas.height = want.h;
    let stage = 'doc';
    try {
      const doc = await this.docs.get(pdf.assetId);
      stage = 'page';
      if (run.cancelled) throw Object.assign(new Error(), { name: 'RenderingCancelledException' });
      run.task = renderPdfPage(doc, pdf.pageIndex, canvas);
      await run.task.promise;
      if (this.disposed) throw new Error('disposed');
      this.lru.set(want.key, { canvas, w: want.w }, want.w * want.h);
      this.onReady();
    } catch (e) {
      canvas.width = canvas.height = 0;
      if (!isCancel(e) && !this.disposed) this.failed.add(stage === 'doc' ? pdf.assetId : prefixOf(want.page));
    } finally {
      if (this.running === run) this.running = null;
      this.pump();
    }
  }
}
