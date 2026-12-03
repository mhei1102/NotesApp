/** Drawing study tapes (canvas). Geometry lives in tapemath.ts. */
import { imageBitmaps } from './images';
import { TAPE_ROUND, tapeBox, tapeOutline } from './tapemath';
import type { TapeItem } from './types';

export const TAPE_COLORS = ['#f2a65a', '#f5d25b', '#7fb3e3', '#9ccc7a'];
export const TAPE_SIZES = [14, 22, 32];
export const REVEALED_ALPHA = 0.18;
const PATTERN_GAP = 6;

function poly(ctx: CanvasRenderingContext2D, o: number[]): void {
  ctx.beginPath();
  ctx.moveTo(o[0], o[1]);
  for (let i = 2; i + 1 < o.length; i += 2) ctx.lineTo(o[i], o[i + 1]);
  ctx.closePath();
}

/** Custom pattern: the image tiled along the band (chord direction), its height scaled to the band width. */
function imagePattern(ctx: CanvasRenderingContext2D, t: TapeItem, img: ImageBitmap): boolean {
  const pat = ctx.createPattern(img, 'repeat');
  if (!pat || !img.height) return false;
  const n = t.pts.length, ang = Math.atan2(t.pts[n - 1] - t.pts[1], t.pts[n - 2] - t.pts[0]);
  const k = t.size / img.height, c = Math.cos(ang), s = Math.sin(ang);
  // Pattern space -> band: scale, turn along the chord, centre the image on the centre line.
  const ox = t.pts[0] + s * (t.size / 2), oy = t.pts[1] - c * (t.size / 2);
  pat.setTransform(new DOMMatrix([c * k, s * k, -s * k, c * k, ox, oy]));
  ctx.save();
  poly(ctx, tapeOutline(t.pts, t.size / 2));
  ctx.clip();
  ctx.fillStyle = pat;
  const b = tapeBox(t);
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  ctx.restore();
  return true;
}

function pattern(ctx: CanvasRenderingContext2D, t: TapeItem): void {
  if (t.image) { const img = imageBitmaps.get(t.image); if (img) imagePattern(ctx, t, img); return; }
  if (t.pattern === 'solid') return;
  const b = tapeBox(t);
  ctx.save();
  poly(ctx, tapeOutline(t.pts, t.size / 2 - TAPE_ROUND));
  ctx.clip();
  ctx.beginPath();
  if (t.pattern === 'stripes') {
    const h = b.y1 - b.y0;
    for (let x = Math.floor((b.x0 - h) / PATTERN_GAP) * PATTERN_GAP; x < b.x1; x += PATTERN_GAP) {
      ctx.moveTo(x, b.y1); ctx.lineTo(x + h, b.y0);
    }
  } else {
    for (let x = Math.floor(b.x0 / PATTERN_GAP) * PATTERN_GAP; x < b.x1; x += PATTERN_GAP) { ctx.moveTo(x, b.y0); ctx.lineTo(x, b.y1); }
    for (let y = Math.floor(b.y0 / PATTERN_GAP) * PATTERN_GAP; y < b.y1; y += PATTERN_GAP) { ctx.moveTo(b.x0, y); ctx.lineTo(b.x1, y); }
  }
  ctx.lineWidth = t.pattern === 'stripes' ? 1.6 : 0.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.stroke();
  ctx.restore();
}

/** Opaque band with slightly rounded ends; revealed = faint fill + dashed outline. */
export function drawTape(ctx: CanvasRenderingContext2D, t: TapeItem): void {
  if (t.pts.length < 4) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const inner = tapeOutline(t.pts, Math.max(0.5, t.size / 2 - TAPE_ROUND));
  ctx.fillStyle = ctx.strokeStyle = t.color;
  ctx.lineJoin = 'round';
  if (t.revealed) {
    ctx.globalAlpha = REVEALED_ALPHA;
    poly(ctx, inner);
    ctx.lineWidth = 2 * TAPE_ROUND;
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    poly(ctx, tapeOutline(t.pts, t.size / 2));
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
  } else {
    poly(ctx, inner);
    ctx.lineWidth = 2 * TAPE_ROUND;
    ctx.fill();
    ctx.stroke();
    pattern(ctx, t);
  }
  ctx.restore();
}

/** PNG of a tape for PDF export; (x, y, w, h) is the page-local rect it covers. */
export async function tapePng(t: TapeItem, k = 3): Promise<{ png: Blob; x: number; y: number; w: number; h: number }> {
  const b = tapeBox(t);
  const x = b.x0 - 1, y = b.y0 - 1, w = b.x1 - b.x0 + 2, h = b.y1 - b.y0 + 2;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D not available');
  ctx.setTransform(c.width / w, 0, 0, c.height / h, (-x * c.width) / w, (-y * c.height) / h);
  drawTape(ctx, t);
  const png = await new Promise<Blob>((res, rej) => c.toBlob((bl) => (bl ? res(bl) : rej(new Error('toBlob failed'))), 'image/png'));
  c.width = c.height = 0;
  return { png, x, y, w, h };
}
