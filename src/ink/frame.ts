/** Pure geometry of a box (x, y, w, h) turned by `rotation` about its top-left corner (text and images). */
import { distSqSegSeg, pointInPolygon, type Box } from './geometry';

export interface Frame { x: number; y: number; w: number; h: number; rotation: number }

/** Local (box frame, y down) -> page. */
export function frameToPage(f: Frame, lx: number, ly: number): [number, number] {
  const c = Math.cos(f.rotation), s = Math.sin(f.rotation);
  return [f.x + lx * c - ly * s, f.y + lx * s + ly * c];
}

/** Page -> local (box frame). */
export function pageToFrame(f: Frame, px: number, py: number): [number, number] {
  const c = Math.cos(f.rotation), s = Math.sin(f.rotation);
  const dx = px - f.x, dy = py - f.y;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Corners as flat [x, y, ...]: tl, tr, br, bl. */
export function frameCorners(f: Frame): number[] {
  return [...frameToPage(f, 0, 0), ...frameToPage(f, f.w, 0), ...frameToPage(f, f.w, f.h), ...frameToPage(f, 0, f.h)];
}

export function frameBox(f: Frame, pad = 0): Box {
  const c = frameCorners(f);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i += 2) {
    x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]);
    y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]);
  }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

export const frameCentre = (f: Frame): [number, number] => frameToPage(f, f.w / 2, f.h / 2);

/** Does segment a→b with `radius` touch the (filled) box? */
export function frameHit(f: Frame, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  const c = frameCorners(f);
  if (pointInPolygon(c, ax, ay) || pointInPolygon(c, bx, by)) return true;
  const r2 = radius * radius;
  for (let i = 0; i < 8; i += 2) {
    const j = (i + 2) % 8;
    if (distSqSegSeg(ax, ay, bx, by, c[i], c[i + 1], c[j], c[j + 1]) <= r2) return true;
  }
  return false;
}

type Mat = [number, number, number, number, number, number];

/**
 * Box rotated about its top-left corner under affine `m`: new corner, rotation and the scale of the
 * local x / y axes. Mirroring is dropped (the box keeps its centre instead).
 */
export function mapFrame(x: number, y: number, w: number, h: number, rot: number, m: Mat) {
  const apply = (px: number, py: number): [number, number] => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]];
  const c = Math.cos(rot), s = Math.sin(rot);
  const ux = m[0] * c + m[2] * s, uy = m[1] * c + m[3] * s;
  const vx = -m[0] * s + m[2] * c, vy = -m[1] * s + m[3] * c;
  const rotation = Math.atan2(uy, ux);
  const sx = Math.hypot(ux, uy), sy = Math.hypot(vx, vy);
  if (m[0] * m[3] - m[1] * m[2] >= 0) { const [nx, ny] = apply(x, y); return { x: nx, y: ny, rotation, sx, sy }; }
  const [cx, cy] = apply(x + (w / 2) * c - (h / 2) * s, y + (w / 2) * s + (h / 2) * c);
  const W = w * sx, H = h * sy, C = Math.cos(rotation), S = Math.sin(rotation);
  return { x: cx - (W / 2) * C + (H / 2) * S, y: cy - (W / 2) * S - (H / 2) * C, rotation, sx, sy };
}
