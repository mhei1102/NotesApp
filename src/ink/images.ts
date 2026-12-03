/** Decoded image cache (shared by the editor, thumbnails and export) and image drawing. */
import { loadAsset } from '../pdf/docs';
import { cropOf } from './imagemath';
import { PixelLru } from './lru';
import type { ImageItem } from './types';

/** Decoded pixels kept (≈160 MB RGBA). */
export const IMAGE_CACHE_PX = 40_000_000;

class ImageBitmaps {
  private lru = new PixelLru<ImageBitmap>(IMAGE_CACHE_PX, (b) => b.close());
  private pending = new Map<string, Promise<ImageBitmap | null>>();
  private failed = new Set<string>();
  private fns = new Set<() => void>();

  /** Bitmap now, or null (and a decode is started). */
  get(id: string): ImageBitmap | null {
    const b = this.lru.get(id);
    if (b) return b;
    if (!this.failed.has(id)) void this.load(id);
    return null;
  }

  isFailed(id: string): boolean { return this.failed.has(id); }

  load(id: string): Promise<ImageBitmap | null> {
    const hit = this.lru.get(id);
    if (hit) return Promise.resolve(hit);
    if (this.failed.has(id)) return Promise.resolve(null);
    let p = this.pending.get(id);
    if (!p) {
      p = (async () => {
        try {
          const blob = await loadAsset(id);
          if (!blob) throw new Error('missing asset');
          const b = await createImageBitmap(blob);
          this.lru.set(id, b, b.width * b.height);
          return b;
        } catch {
          this.failed.add(id);
          return null;
        } finally {
          this.pending.delete(id);
          this.fns.forEach((fn) => fn());
        }
      })();
      this.pending.set(id, p);
    }
    return p;
  }

  /** Prime the cache with a bitmap decoded during insertion. */
  put(id: string, b: ImageBitmap): void { this.failed.delete(id); this.lru.set(id, b, b.width * b.height); this.fns.forEach((fn) => fn()); }

  /** Called whenever a decode finishes (ok or failed). */
  onReady(fn: () => void): () => void { this.fns.add(fn); return () => { this.fns.delete(fn); }; }

  clear(): void { this.lru.clear(); this.failed.clear(); }
}

export const imageBitmaps = new ImageBitmaps();

/** Wait until every image on the list is decoded (or failed). */
export async function preloadImages(items: readonly { type: string }[]): Promise<void> {
  const ids = new Set<string>();
  for (const it of items) {
    if (it.type === 'image') ids.add((it as ImageItem).assetId);
    else if (it.type === 'tape') { const im = (it as { image?: string }).image; if (im) ids.add(im); }
  }
  await Promise.all([...ids].map((id) => imageBitmaps.load(id)));
}

/** Draws in page-local units: the cropped bitmap, or a light placeholder until it is decoded. */
export function drawImageItem(ctx: CanvasRenderingContext2D, it: ImageItem): void {
  const b = imageBitmaps.get(it.assetId);
  ctx.save();
  ctx.translate(it.x, it.y);
  if (it.rotation) ctx.rotate(it.rotation);
  let drawn = false;
  if (b) {
    const c = cropOf(it);
    try {
      ctx.drawImage(b, c.x * b.width, c.y * b.height, c.w * b.width, c.h * b.height, 0, 0, it.w, it.h);
      drawn = true;
    } catch { /* bitmap closed by eviction: placeholder this frame */ }
  }
  if (!drawn) {
    ctx.fillStyle = 'rgba(120, 110, 100, 0.12)';
    ctx.fillRect(0, 0, it.w, it.h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(120, 110, 100, 0.3)';
    ctx.strokeRect(0, 0, it.w, it.h);
    if (imageBitmaps.isFailed(it.assetId)) {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(it.w, it.h); ctx.moveTo(it.w, 0); ctx.lineTo(0, it.h); ctx.stroke();
    }
  }
  ctx.restore();
}
