/** Pure image maths: downscaling, placement on the page, cropping. */
import type { Box } from './geometry';
import { frameToPage } from './frame';
import type { Crop, ImageItem } from './types';

export const MAX_IMAGE_PX = 2400;
/** Page units per stored pixel at natural size (a 2400 px photo is 1200 units before fitting). */
export const UNITS_PER_PX = 0.5;
export const MIN_CROP = 0.02;

/** Size after downscaling so the long side is at most `max` (never upscales). */
export function fitLongSide(w: number, h: number, max = MAX_IMAGE_PX): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/**
 * Box for an image of `px` (stored pixels) centred in the visible part of the page (`visible`,
 * page-local; null = whole page): at most 60% of the page width and 90% of the visible area.
 * `index` cascades several images by 16 units.
 */
export function placeImage(page: { w: number; h: number }, visible: Box | null, px: { w: number; h: number }, index = 0): { x: number; y: number; w: number; h: number } {
  const v = visible ?? { x0: 0, y0: 0, x1: page.w, y1: page.h };
  let a = { x0: Math.max(0, v.x0), y0: Math.max(0, v.y0), x1: Math.min(page.w, v.x1), y1: Math.min(page.h, v.y1) };
  if (a.x1 - a.x0 < 40 || a.y1 - a.y0 < 40) a = { x0: 0, y0: 0, x1: page.w, y1: page.h };
  const k = Math.min(UNITS_PER_PX, (0.6 * page.w) / px.w, (0.9 * (a.x1 - a.x0)) / px.w, (0.9 * (a.y1 - a.y0)) / px.h);
  const w = px.w * k, h = px.h * k;
  const off = 16 * index;
  return { x: (a.x0 + a.x1) / 2 - w / 2 + off, y: (a.y0 + a.y1) / 2 - h / 2 + off, w, h };
}

const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };
export const cropOf = (it: ImageItem): Crop => it.crop ?? FULL;

/** The whole (uncropped) source in the item's local frame: origin offset and size, page units. */
export function fullFrame(it: ImageItem): { ox: number; oy: number; fw: number; fh: number } {
  const c = cropOf(it);
  const fw = it.w / c.w, fh = it.h / c.h;
  return { ox: -c.x * fw, oy: -c.y * fh, fw, fh };
}

/** Keep a crop inside the source and at least MIN_CROP wide/high. */
export function clampCrop(c: Crop): Crop {
  const w = Math.min(1, Math.max(MIN_CROP, c.w)), h = Math.min(1, Math.max(MIN_CROP, c.h));
  return { x: Math.min(1 - w, Math.max(0, c.x)), y: Math.min(1 - h, Math.max(0, c.y)), w, h };
}

/** New item showing `crop` of the source, with the source staying where it is on the page. */
export function applyCrop(it: ImageItem, crop: Crop): ImageItem {
  const c = clampCrop(crop);
  const { ox, oy, fw, fh } = fullFrame(it);
  const [x, y] = frameToPage(it, ox + c.x * fw, oy + c.y * fh);
  const full = c.x <= 1e-6 && c.y <= 1e-6 && c.w >= 1 - 1e-6 && c.h >= 1 - 1e-6;
  return { ...it, x, y, w: c.w * fw, h: c.h * fh, crop: full ? null : c };
}
