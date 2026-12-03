/** Draw a group of items (an element) scaled to fit a canvas: library tiles and saved thumbnails. */
import { drawItems } from './render';
import { selectionBox } from './select';
import type { Item, Page } from './types';

/** Fit `items` into the canvas (its pixel size) with `pad` px of margin; never enlarged past 1.6×. */
export function drawElement(c: HTMLCanvasElement, items: readonly Item[], pad = 6): void {
  const ctx = c.getContext('2d');
  const b = selectionBox(items);
  if (!ctx || !b) return;
  const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
  const k = Math.min((c.width - 2 * pad) / w, (c.height - 2 * pad) / h, 1.6);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(k, 0, 0, k, (c.width - w * k) / 2 - b.x0 * k, (c.height - h * k) / 2 - b.y0 * k);
  const page = { id: '', notebookId: '', w, h, paper: { template: 'blank', color: 'white' }, items: [...items], createdAt: 0, updatedAt: 0 } as unknown as Page;
  drawItems(ctx, page, null);
}

/** Small PNG data URL of an element (saved with user elements). */
export function elementThumb(items: readonly Item[], size = 96): string {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawElement(c, items, 4);
  const url = c.toDataURL('image/png');
  c.width = c.height = 0;
  return url;
}
