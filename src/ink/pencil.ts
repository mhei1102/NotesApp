/**
 * Pencil look: the stroke is painted with a binary grain pattern (each tile pixel fully inked or
 * empty). Darker = more inked pixels, and the levels are nested (a darker level inks every pixel
 * of a lighter one), so overlapping round caps never darken the joints. The grain lives in
 * page-local units with a per-stroke offset taken from the stroke id: redraws, thumbnails and zoom
 * show exactly the same grain.
 */
import { drawDot, pathSegment, quantWidth } from './pen';
import { inkColor } from './paper';
import { pencilLevels, tunedWidths } from './tuned';
import type { Stroke } from './types';
import { PENCIL_LEVELS } from './width';

export const TILE = 64;
/** Page units per tile pixel. */
export const GRAIN_UNIT = 0.4;

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Grain value 0..1 at tile pixel (x, y): fine speckle plus a coarser, slightly streaky clump. */
export function grainValue(x: number, y: number): number {
  const fx = ((x % TILE) + TILE) % TILE, fy = ((y % TILE) + TILE) % TILE;
  const coarse = hash2(fx >> 2, fy >> 1, 7);
  return 0.62 * hash2(fx, fy, 3) + 0.38 * coarse;
}

/** Inked pixels of level `l` (0..PENCIL_LEVELS-1) as a TILE×TILE mask. Levels are nested. */
export function grainMask(l: number): Uint8Array {
  const m = new Uint8Array(TILE * TILE);
  const keep = (l + 1) / PENCIL_LEVELS;
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) m[y * TILE + x] = grainValue(x, y) < keep ? 1 : 0;
  return m;
}

/** Per-stroke grain offset in page units (deterministic from the id). */
export function grainOffset(id: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return [(h % TILE) * GRAIN_UNIT, ((h >>> 8) % TILE) * GRAIN_UNIT];
}

const tiles = new Map<string, HTMLCanvasElement>();
const patterns = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern | null>>();

function tile(color: string, l: number): HTMLCanvasElement {
  const key = `${color}|${l}`;
  let c = tiles.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = TILE; c.height = TILE;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  const img = g.createImageData(TILE, TILE);
  const m = grainMask(l);
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  g.clearRect(0, 0, TILE, TILE);
  g.putImageData(img, 0, 0);
  tiles.set(key, c);
  return c;
}

/** Grain pattern for `color` and level `l`, placed for stroke `id`. Falls back to the plain colour. */
export function grainStyle(ctx: CanvasRenderingContext2D, color: string, l: number, id: string): CanvasPattern | string {
  let m = patterns.get(ctx);
  if (!m) { m = new Map(); patterns.set(ctx, m); }
  const key = `${color}|${l}`;
  let p = m.get(key);
  if (p === undefined) {
    p = typeof document === 'undefined' ? null : ctx.createPattern(tile(color, l), 'repeat');
    m.set(key, p);
  }
  if (!p) return color;
  const [ox, oy] = grainOffset(id);
  if (typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix([GRAIN_UNIT, 0, 0, GRAIN_UNIT, ox, oy]));
  return p;
}

/** Pencil segments [from, to) grouped by equal width and level. */
export function drawPencilSegments(
  ctx: CanvasRenderingContext2D, s: Stroke, color: string, widths: number[], levels: number[], from: number, to: number,
): void {
  const p = s.pts;
  let k = from;
  while (k < to) {
    const w = quantWidth(widths[k], s.size), l = levels[k];
    ctx.beginPath();
    while (k < to && quantWidth(widths[k], s.size) === w && levels[k] === l) pathSegment(ctx, p, k++);
    ctx.lineWidth = w;
    ctx.strokeStyle = grainStyle(ctx, color, l, s.id);
    ctx.stroke();
  }
}

export function drawPencilDot(ctx: CanvasRenderingContext2D, s: Stroke, color: string, w: number, l: number): void {
  ctx.fillStyle = grainStyle(ctx, color, l, s.id);
  drawDot(ctx, s.pts[0], s.pts[1], w);
}

/** Committed pencil stroke. */
export function drawPencil(ctx: CanvasRenderingContext2D, s: Stroke, dark: boolean): void {
  const p = s.pts, n = p.length / 3;
  if (n === 0) return;
  const color = inkColor(s.color, dark);
  const widths = tunedWidths(s), levels = pencilLevels(s);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (n === 1) drawPencilDot(ctx, s, color, quantWidth(widths[0], s.size), levels[0]);
  else {
    drawPencilSegments(ctx, s, color, widths, levels, 0, n - 1);
    ctx.beginPath();
    ctx.moveTo((p[p.length - 6] + p[p.length - 3]) / 2, (p[p.length - 5] + p[p.length - 2]) / 2);
    ctx.lineTo(p[p.length - 3], p[p.length - 2]);
    ctx.lineWidth = quantWidth(widths[n - 1], s.size);
    ctx.strokeStyle = grainStyle(ctx, color, levels[n - 1], s.id);
    ctx.stroke();
  }
  ctx.restore();
}
