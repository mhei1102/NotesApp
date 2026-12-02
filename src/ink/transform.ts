/** Pure transform maths for selections: affine matrices, handle drags, applying to items. */
import type { Box } from './geometry';
import { isLinear } from './shapes';
import { MIN_TEXT_W } from './textlayout';
import { textLayout } from './text';
import type { ImageItem, Item, ShapeItem, TextItem } from './types';

/** [a, b, c, d, e, f]: X = a·x + c·y + e, Y = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

/** m2 ∘ m1 (apply m1 first). */
export function compose(m2: Mat, m1: Mat): Mat {
  const [a, b, c, d, e, f] = m1;
  const [A, B, C, D, E, F] = m2;
  return [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
}

export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const translate = (dx: number, dy: number): Mat => [1, 0, 0, 1, dx, dy];
export const scaleAbout = (ax: number, ay: number, sx: number, sy: number): Mat => [sx, 0, 0, sy, ax - sx * ax, ay - sy * ay];
export function rotateAbout(cx: number, cy: number, t: number): Mat {
  const c = Math.cos(t), s = Math.sin(t);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
}
export const isIdentity = (m: Mat) => m.every((v, i) => Math.abs(v - IDENTITY[i]) < 1e-9);

/** Handles: 0 nw, 1 n, 2 ne, 3 e, 4 se, 5 s, 6 sw, 7 w. */
export type Handle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
const HX = [0, 0.5, 1, 1, 1, 0.5, 0, 0];
const HY = [0, 0, 0, 0.5, 1, 1, 1, 0.5];

export function handlePoint(b: Box, h: Handle): [number, number] {
  return [b.x0 + (b.x1 - b.x0) * HX[h], b.y0 + (b.y1 - b.y0) * HY[h]];
}

const MIN_SCALE = 0.02;
const clampScale = (s: number) => (Math.abs(s) < MIN_SCALE ? (s < 0 ? -MIN_SCALE : MIN_SCALE) : s);

/**
 * Matrix for dragging handle `h` of box `b` to (px, py). Corners scale uniformly about the
 * opposite corner; side handles scale one axis about the opposite side.
 */
export function handleMatrix(b: Box, h: Handle, px: number, py: number): Mat {
  const [ax, ay] = handlePoint(b, ((h + 4) % 8) as Handle);
  const [hx, hy] = handlePoint(b, h);
  if (h % 2 === 0) {
    const vx = hx - ax, vy = hy - ay;
    const len2 = vx * vx + vy * vy || 1;
    const s = clampScale(((px - ax) * vx + (py - ay) * vy) / len2);
    return scaleAbout(ax, ay, s, s);
  }
  if (h === 1 || h === 5) return scaleAbout(ax, ay, 1, clampScale((py - ay) / ((hy - ay) || 1)));
  return scaleAbout(ax, ay, clampScale((px - ax) / ((hx - ax) || 1)), 1);
}

/** Rotation about the box centre so that the start point (sx, sy) turns towards (px, py). */
export function rotateMatrix(b: Box, sx: number, sy: number, px: number, py: number, snap = false): Mat {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  let t = Math.atan2(py - cy, px - cx) - Math.atan2(sy - cy, sx - cx);
  if (snap) t = Math.round(t / (Math.PI / 12)) * (Math.PI / 12);
  return rotateAbout(cx, cy, t);
}

/** Length scale for widths: sqrt(|det|). */
export const widthScale = (m: Mat) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

function transformShape(sh: ShapeItem, m: Mat): ShapeItem {
  const size = sh.size * widthScale(m);
  if (isLinear(sh)) {
    const [x0, y0] = apply(m, sh.x, sh.y);
    const [x1, y1] = apply(m, sh.x + sh.w, sh.y + sh.h);
    return { ...sh, x: x0, y: y0, w: x1 - x0, h: y1 - y0, size };
  }
  // Local axes scaled by the box size, mapped by the linear part; skew is dropped.
  const c = Math.cos(sh.rotation), s = Math.sin(sh.rotation);
  const ux = m[0] * c + m[2] * s, uy = m[1] * c + m[3] * s;
  const vx = -m[0] * s + m[2] * c, vy = -m[1] * s + m[3] * c;
  const [cx, cy] = apply(m, sh.x + sh.w / 2, sh.y + sh.h / 2);
  const w = Math.hypot(ux, uy) * sh.w;
  const det = m[0] * m[3] - m[1] * m[2];
  const h = Math.hypot(vx, vy) * sh.h * (det < 0 ? -1 : 1); // mirrored: flip the local y axis
  return { ...sh, x: cx - w / 2, y: cy - h / 2, w, h, rotation: Math.atan2(uy, ux), size };
}

/**
 * Box rotated about its top-left corner under `m`: new corner, rotation and the scale of the
 * local x / y axes. Mirroring is dropped (the box keeps its centre instead).
 */
function mapFrame(x: number, y: number, w: number, h: number, rot: number, m: Mat) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const ux = m[0] * c + m[2] * s, uy = m[1] * c + m[3] * s;
  const vx = -m[0] * s + m[2] * c, vy = -m[1] * s + m[3] * c;
  const rotation = Math.atan2(uy, ux);
  const sx = Math.hypot(ux, uy), sy = Math.hypot(vx, vy);
  if (m[0] * m[3] - m[1] * m[2] >= 0) { const [nx, ny] = apply(m, x, y); return { x: nx, y: ny, rotation, sx, sy }; }
  const [cx, cy] = apply(m, x + (w / 2) * c - (h / 2) * s, y + (w / 2) * s + (h / 2) * c);
  const W = w * sx, H = h * sy, C = Math.cos(rotation), S = Math.sin(rotation);
  return { x: cx - (W / 2) * C + (H / 2) * S, y: cy - (W / 2) * S - (H / 2) * C, rotation, sx, sy };
}

/** Uniform scale (corner handles) scales font size and width together; a one-axis scale changes the width only. */
function transformText(t: TextItem, m: Mat): TextItem {
  const f = mapFrame(t.x, t.y, t.w, textLayout(t).height, t.rotation, m);
  const uniform = Math.abs(f.sx - f.sy) <= 1e-3 * Math.max(f.sx, f.sy);
  const k = uniform ? f.sx : 1;
  return { ...t, x: f.x, y: f.y, rotation: f.rotation, w: Math.max(MIN_TEXT_W, t.w * f.sx), fontSize: Math.min(400, Math.max(4, t.fontSize * k)) };
}

function transformImage(im: ImageItem, m: Mat): ImageItem {
  const f = mapFrame(im.x, im.y, im.w, im.h, im.rotation, m);
  return { ...im, x: f.x, y: f.y, rotation: f.rotation, w: im.w * f.sx, h: im.h * f.sy };
}

/** New item object (same id) with `m` applied. Strokes scale their size by sqrt(|det|). */
export function transformItem<T extends Item>(it: T, m: Mat): T {
  if (it.type === 'shape') return transformShape(it, m) as T;
  if (it.type === 'text') return transformText(it, m) as T;
  if (it.type === 'image') return transformImage(it, m) as T;
  if (it.type === 'tape') {
    const pts = it.pts.slice();
    for (let i = 0; i + 1 < pts.length; i += 2) [pts[i], pts[i + 1]] = apply(m, pts[i], pts[i + 1]);
    return { ...it, pts, size: it.size * widthScale(m) };
  }
  const pts = it.pts.slice();
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1];
    pts[i] = m[0] * x + m[2] * y + m[4];
    pts[i + 1] = m[1] * x + m[3] * y + m[5];
  }
  return { ...it, pts, size: it.size * widthScale(m) };
}
