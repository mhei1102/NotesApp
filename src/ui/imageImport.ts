/** Image files -> stored assets: decode (EXIF orientation), downscale, re-encode. */
import { fitLongSide } from '../ink';
import { newId, type Asset } from '../model/types';

export const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|heif|bmp)$/i.test(f.name);

async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    // Older Safari: an <img> also applies EXIF orientation.
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  }
}

const mayHaveAlpha = (type: string) => !/jpe?g/i.test(type);

/** Any pixel not fully opaque? (sampled on a small copy: cheap, catches real transparency) */
function hasTransparency(src: CanvasImageSource, w: number, h: number): boolean {
  const k = Math.min(1, 256 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return true;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  c.width = c.height = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

export interface PreparedImage { asset: Asset; bitmap: ImageBitmap; w: number; h: number }

/** PNG when the image has transparency, otherwise JPEG q 0.9; long side ≤ 2400 px. */
export async function prepareImage(file: Blob, name: string): Promise<PreparedImage> {
  const src = await decode(file);
  const sw = 'naturalWidth' in src ? src.naturalWidth : src.width, sh = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const { w, h } = fitLongSide(sw, sh);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D not available');
  const alpha = mayHaveAlpha(file.type) && hasTransparency(src, sw, sh);
  if (!alpha) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  if ('close' in src) src.close();
  const type = alpha ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), type, 0.9));
  const bitmap = await createImageBitmap(canvas);
  canvas.width = canvas.height = 0;
  return { asset: { id: newId(), kind: 'image', blob, name, bytes: blob.size, createdAt: Date.now() }, bitmap, w, h };
}
