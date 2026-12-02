/** PDF / image page backgrounds drawn into their (possibly turned) background frame. */
import type { Page } from '../model/types';
import { bgMatrix, bgSize, rotationOf } from './bgframe';

/** Draws `src` stretched over the page background frame. Context in page-local units. */
export function drawBacking(ctx: CanvasRenderingContext2D, page: Page, src: CanvasImageSource | null): void {
  if (!src) return;
  const { bw, bh } = bgSize(page.paper, page.w, page.h);
  ctx.save();
  const r = rotationOf(page.paper);
  if (r) ctx.transform(...bgMatrix(r, page.w, page.h));
  try { ctx.drawImage(src, 0, 0, bw, bh); } catch { /* bitmap closed by eviction: skip this frame */ }
  ctx.restore();
}
