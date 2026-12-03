/** Read-only drawing of one page into a given canvas (study cards), with the page renderer. */
import { drawBacking } from './backing';
import { imageBitmaps, preloadImages } from './images';
import { drawPaper } from './paper';
import { drawItems } from './render';
import type { Page } from './types';

/** Draws `page` to fill `canvas` (already sized in device px). PDF backgrounds are left plain. */
export async function drawPageInto(canvas: HTMLCanvasElement, page: Page): Promise<void> {
  await preloadImages(page.items);
  const image = page.paper.image ? await imageBitmaps.load(page.paper.image.assetId) : null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const k = canvas.width / page.w;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, canvas.height / page.h, 0, 0);
  drawPaper(ctx, page.paper, page.w, page.h, k);
  if (image) drawBacking(ctx, page, image);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, page.w, page.h);
  ctx.clip();
  drawItems(ctx, page, null);
  ctx.restore();
}

export const isCard = (p: Page) => p.paper.template === 'flashcard' && p.deletedAt === undefined;
