import { withThumbDocs } from '../pdf/docs';
import { renderPdfPage } from '../pdf/raster';
import { fitCanvas } from '../pdf/size';
import { boxesOverlap, type Box } from './geometry';
import { preloadImages } from './images';
import { drawItem, itemBox } from './items';
import { drawBacking } from './backing';
import { bgSize } from './bgframe';
import { imageBitmaps } from './images';
import { drawPaper } from './paper';
import type { Page } from './types';

/** Drawing shared by the main view and thumbnails. Contexts are in page-local units. */

export const isDark = (p: Page) => p.paper.color === 'dark';

export function drawItems(ctx: CanvasRenderingContext2D, page: Page, visible: Box | null, skip?: Set<string>, skipId?: string | null): void {
  const dark = isDark(page);
  let tapes = false;
  for (const it of page.items) {
    if (it.type === 'tape') { tapes = true; continue; }
    if (skip?.has(it.id) || it.id === skipId) continue;
    if (!visible || boxesOverlap(itemBox(it), visible)) drawItem(ctx, it, dark);
  }
  if (!tapes) return;
  // Tapes cover everything, whatever their place in the z-order.
  for (const it of page.items) {
    if (it.type !== 'tape' || skip?.has(it.id) || it.id === skipId) continue;
    if (!visible || boxesOverlap(itemBox(it), visible)) drawItem(ctx, it, dark);
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const MAX_DIM = 4096;
const MAX_CACHE_PX = 20_000_000;

/**
 * Paper bitmaps per page and zoom bucket (1/16-octave steps of device px per unit, so a bitmap
 * is drawn within ±2% of its native size and hairlines stay ~1 device px). Returns null when the
 * bitmap would be too large; the caller
 * then draws the paper as vectors for the visible part only.
 */
export class BackgroundCache {
  private map = new Map<string, { canvas: HTMLCanvasElement; px: number; pixels: number }>();
  private total = 0;

  get(page: Page, px: number): { canvas: HTMLCanvasElement; px: number } | null {
    const bucket = 2 ** (Math.round(Math.log2(Math.max(px, 0.125)) * 16) / 16);
    if (Math.max(page.w, page.h) * bucket > MAX_DIM) return null;
    const { template, color, rotation } = page.paper;
    const key = `${page.id}|${template}|${color}|${rotation ?? 0}|${page.w}x${page.h}|${bucket}`;
    const hit = this.map.get(key);
    if (hit) { this.map.delete(key); this.map.set(key, hit); return hit; } // LRU touch
    const canvas = makeCanvas(page.w * bucket, page.h * bucket);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(canvas.width / page.w, 0, 0, canvas.height / page.h, 0, 0);
    drawPaper(ctx, page.paper, page.w, page.h, bucket);
    const entry = { canvas, px: bucket, pixels: canvas.width * canvas.height };
    this.map.set(key, entry);
    this.total += entry.pixels;
    for (const [k, v] of this.map) {
      if (this.total <= MAX_CACHE_PX || k === key) break;
      this.map.delete(k);
      this.total -= v.pixels;
      v.canvas.width = v.canvas.height = 0; // release memory early (Safari)
    }
    return entry;
  }

  clear(): void {
    for (const v of this.map.values()) v.canvas.width = v.canvas.height = 0;
    this.map.clear();
    this.total = 0;
  }
}

/** Render a whole page (paper or PDF + ink) at `widthPx` wide (capped by canvas limits). Works without an open notebook. */
export async function renderPageThumbnail(page: Page, widthPx: number, type = 'image/png'): Promise<Blob> {
  const size = fitCanvas(widthPx, (page.h * widthPx) / page.w);
  const canvas = makeCanvas(size.w, size.h);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D not available');
  const k = canvas.width / page.w;
  const { pdf, image } = page.paper;
  await preloadImages(page.items);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(canvas.width / page.w, 0, 0, canvas.height / page.h, 0, 0);
  if (pdf) {
    // A missing or broken PDF leaves the page white; the ink still shows.
    const { bw, bh } = bgSize(page.paper, page.w, page.h);
    const bg = makeCanvas(bw * k, bh * k);
    await withThumbDocs(async (docs) => renderPdfPage(await docs.get(pdf.assetId), pdf.pageIndex, bg).promise)
      .then(() => drawBacking(ctx, page, bg), () => undefined);
    bg.width = bg.height = 0;
  } else if (image) {
    drawBacking(ctx, page, await imageBitmaps.load(image.assetId));
  } else drawPaper(ctx, page.paper, page.w, page.h, k, 0.6);
  drawItems(ctx, page, null);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      canvas.width = canvas.height = 0;
      if (b) resolve(b); else reject(new Error('toBlob failed'));
    }, type);
  });
}
