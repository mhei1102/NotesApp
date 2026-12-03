/**
 * Extra recogniser fits (batch 10a): diamond, star and a one-stroke arrow. Thresholds are kept
 * strict so handwriting (M, W, N, Z, 4, ticks, zigzags) stays ink.
 */
import type { Recognized } from './recognize';

type V = number[][];
const DEG = Math.PI / 180;
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function bbox(v: V) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of v) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Four corners, each near the middle of a different side of their bounding box. */
export function fitDiamond(v: V): Recognized | null {
  if (v.length !== 4) return null;
  const b = bbox(v);
  if (b.w < 1 || b.h < 1 || b.w / b.h > 3 || b.h / b.w > 3) return null;
  const mids = [[(b.x0 + b.x1) / 2, b.y0], [b.x1, (b.y0 + b.y1) / 2], [(b.x0 + b.x1) / 2, b.y1], [b.x0, (b.y0 + b.y1) / 2]];
  const tol = 0.15 * Math.max(b.w, b.h);
  const used = new Set<number>();
  for (const m of mids) {
    let k = -1;
    for (let i = 0; i < 4; i++) if (!used.has(i) && dist(v[i], m) <= tol && (k < 0 || dist(v[i], m) < dist(v[k], m))) k = i;
    if (k < 0) return null;
    used.add(k);
  }
  return { shape: 'diamond', x: b.x0, y: b.y0, w: b.w, h: b.h, rotation: 0 };
}

/** Polar angle and radius of each vertex about the vertex centroid. */
function polar(v: V): { r: number[]; a: number[] } {
  const cx = v.reduce((s, p) => s + p[0], 0) / v.length, cy = v.reduce((s, p) => s + p[1], 0) / v.length;
  return { r: v.map((p) => Math.hypot(p[0] - cx, p[1] - cy)), a: v.map((p) => Math.atan2(p[1] - cy, p[0] - cx)) };
}
const angGap = (a: number, b: number) => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d; };
const spread = (xs: number[]) => (Math.max(...xs) - Math.min(...xs)) / (Math.max(...xs) || 1);

/** A five-pointed star: a 10-corner outline (alternating radii) or a 5-corner pentagram (crossing strokes). */
export function fitStar(v: V): Recognized | null {
  const { r, a } = polar(v);
  if (v.length === 10) {
    const outer = r.filter((_, i) => i % 2 === 0), inner = r.filter((_, i) => i % 2 === 1);
    const [o, n] = Math.max(...outer) > Math.max(...inner) ? [outer, inner] : [inner, outer];
    const ratio = n.reduce((s, x) => s + x, 0) / n.length / (o.reduce((s, x) => s + x, 0) / o.length);
    if (spread(o) > 0.3 || spread(n) > 0.35 || ratio < 0.25 || ratio > 0.65) return null;
    for (let i = 0; i < 10; i++) if (Math.abs(angGap(a[i], a[(i + 1) % 10]) - 36 * DEG) > 14 * DEG) return null;
    const tips = v.filter((_, i) => (o === outer ? i % 2 === 0 : i % 2 === 1));
    const b = bbox(tips);
    return { shape: 'star', x: b.x0, y: b.y0, w: b.w, h: b.h, rotation: 0 };
  }
  if (v.length === 5) {
    if (spread(r) > 0.3) return null;
    // Consecutive corners of a pentagram sit 144° apart around the centre.
    for (let i = 0; i < 5; i++) if (Math.abs(angGap(a[i], a[(i + 1) % 5]) - 144 * DEG) > 16 * DEG) return null;
    const b = bbox(v);
    return { shape: 'star', x: b.x0, y: b.y0, w: b.w, h: b.h, rotation: 0 };
  }
  return null;
}

/**
 * One-stroke arrow A→B→C→B→D (shaft, then one barb out and back, then the other barb). The barbs are
 * short, point back along the shaft at 15–65°, and lie on opposite sides of it.
 */
export function fitArrow(v: V): Recognized | null {
  if (v.length !== 5) return null;
  const [A, B, C, B2, D] = v;
  const shaft = dist(A, B);
  if (shaft < 1 || dist(B, B2) > 0.15 * shaft) return null;
  const back = Math.atan2(A[1] - B[1], A[0] - B[0]);
  let side = 0;
  for (const P of [C, D]) {
    const len = dist(B, P);
    if (len < 0.08 * shaft || len > 0.5 * shaft) return null;
    const t = Math.atan2(P[1] - B[1], P[0] - B[0]);
    if (angGap(t, back) < 15 * DEG || angGap(t, back) > 65 * DEG) return null;
    const cross = Math.sign((A[0] - B[0]) * (P[1] - B[1]) - (A[1] - B[1]) * (P[0] - B[0]));
    if (cross === side) return null;
    side = cross;
  }
  return { shape: 'arrow', x: A[0], y: A[1], w: B[0] - A[0], h: B[1] - A[1], rotation: 0 };
}
