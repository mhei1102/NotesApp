/**
 * Geometric shape recogniser for draw-and-hold (no ML) plus the snapping rules of the shape tool.
 * Pure functions on page-local units.
 */
import { fitArrow, fitDiamond, fitStar } from './recogx';
import type { ShapeKind } from './types';

export interface Recognized { shape: ShapeKind; x: number; y: number; w: number; h: number; rotation: number }

const DEG = Math.PI / 180;

/** Lines snap to multiples of 15° when within 4°. */
export function snapLine(dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy);
  if (len === 0) return [dx, dy];
  const a = Math.atan2(dy, dx);
  const step = 15 * DEG;
  const near = Math.round(a / step) * step;
  if (Math.abs(a - near) > 4 * DEG) return [dx, dy];
  return [len * Math.cos(near), len * Math.sin(near)];
}

/** Boxes snap to a square (circle) when |w| and |h| are within 6%. */
export function snapBox(w: number, h: number): [number, number] {
  const m = Math.max(Math.abs(w), Math.abs(h));
  if (m === 0 || Math.abs(Math.abs(w) - Math.abs(h)) / m > 0.06) return [w, h];
  return [Math.sign(w || 1) * m, Math.sign(h || 1) * m];
}

/** Resample the stroke (flat [x, y, p, ...]) to `n` points evenly spaced along its length. */
export function resample(pts: number[], n = 64): { xy: number[]; length: number } {
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i + 1 < pts.length; i += 3) { xs.push(pts[i]); ys.push(pts[i + 1]); }
  let length = 0;
  for (let i = 1; i < xs.length; i++) length += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  if (xs.length < 2 || length === 0) return { xy: [], length: 0 };
  const step = length / (n - 1);
  const xy = [xs[0], ys[0]];
  let acc = 0, px = xs[0], py = ys[0];
  for (let i = 1; i < xs.length && xy.length < n * 2; i++) {
    let seg = Math.hypot(xs[i] - px, ys[i] - py);
    while (acc + seg >= step && xy.length < n * 2) {
      const t = (step - acc) / seg;
      px += (xs[i] - px) * t; py += (ys[i] - py) * t;
      xy.push(px, py);
      seg = Math.hypot(xs[i] - px, ys[i] - py);
      acc = 0;
    }
    acc += seg; px = xs[i]; py = ys[i];
  }
  while (xy.length < n * 2) xy.push(xs[xs.length - 1], ys[ys.length - 1]);
  return { xy, length };
}

function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx - px, ay + t * dy - py);
}

/** Ramer–Douglas–Peucker on points [from..to] (indices into xy pairs); returns kept indices. */
function rdp(xy: number[], from: number, to: number, eps: number, out: number[]): void {
  let best = -1, dmax = 0;
  for (let i = from + 1; i < to; i++) {
    const d = distToSeg(xy[i * 2], xy[i * 2 + 1], xy[from * 2], xy[from * 2 + 1], xy[to * 2], xy[to * 2 + 1]);
    if (d > dmax) { dmax = d; best = i; }
  }
  if (best >= 0 && dmax > eps) { rdp(xy, from, best, eps, out); rdp(xy, best, to, eps, out); }
  else out.push(to);
}

/** Corners of a closed loop: RDP, then drop vertices where the outline barely turns. */
function corners(xy: number[], eps: number): number[][] {
  const n = xy.length / 2;
  let far = 0, fd = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(xy[i * 2] - xy[0], xy[i * 2 + 1] - xy[1]);
    if (d > fd) { fd = d; far = i; }
  }
  const idx: number[] = [0];
  rdp(xy, 0, far, eps, idx);
  rdp(xy, far, n - 1, eps, idx);
  idx.pop(); // last point closes onto the first
  let v = idx.map((i) => [xy[i * 2], xy[i * 2 + 1]]);
  for (let changed = true; changed && v.length > 3;) {
    changed = false;
    for (let i = 0; i < v.length; i++) {
      const a = v[(i + v.length - 1) % v.length], b = v[i], c = v[(i + 1) % v.length];
      const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let turn = Math.abs(t2 - t1);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn < 30 * DEG || Math.hypot(b[0] - a[0], b[1] - a[1]) < eps) { v.splice(i, 1); changed = true; break; }
    }
  }
  return v;
}

function polygonError(xy: number[], v: number[][]): number {
  let sum = 0;
  for (let i = 0; i < xy.length; i += 2) {
    let d = Infinity;
    for (let k = 0; k < v.length; k++) {
      const a = v[k], b = v[(k + 1) % v.length];
      d = Math.min(d, distToSeg(xy[i], xy[i + 1], a[0], a[1], b[0], b[1]));
    }
    sum += d;
  }
  return sum / (xy.length / 2);
}

/** Snap an angle to the nearest multiple of 90° when within 8°. */
function squareUp(t: number): number {
  const q = Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(t - q) < 8 * DEG ? q : t;
}

/** Rotated box centred at (cx, cy) with local size w × h -> shape fields. */
const boxed = (shape: ShapeKind, cx: number, cy: number, w: number, h: number, rotation: number): Recognized =>
  ({ shape, x: cx - w / 2, y: cy - h / 2, w, h, rotation });

function fitEllipse(xy: number[]): { r: Recognized; err: number } {
  const n = xy.length / 2;
  let cx = 0, cy = 0;
  for (let i = 0; i < xy.length; i += 2) { cx += xy[i]; cy += xy[i + 1]; }
  cx /= n; cy /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < xy.length; i += 2) {
    const dx = xy[i] - cx, dy = xy[i + 1] - cy;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  sxx /= n; syy /= n; sxy /= n;
  const t = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const tr = (sxx + syy) / 2, det = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
  let a = Math.sqrt(2 * (tr + det)), b = Math.sqrt(2 * Math.max(tr - det, 1e-9));
  const c = Math.cos(t), s = Math.sin(t);
  const rho = (i: number) => {
    const dx = xy[i] - cx, dy = xy[i + 1] - cy;
    return Math.hypot((dx * c + dy * s) / a, (-dx * s + dy * c) / b);
  };
  let mean = 0;
  for (let i = 0; i < xy.length; i += 2) mean += rho(i);
  mean /= n;
  a *= mean; b *= mean;
  let err = 0;
  for (let i = 0; i < xy.length; i += 2) {
    const r = rho(i);
    err += Math.abs(r - 1) * Math.hypot(xy[i] - cx, xy[i + 1] - cy) / Math.max(r, 1e-9);
  }
  err /= n;
  if (Math.abs(a - b) / Math.max(a, b) < 0.1) return { r: boxed('ellipse', cx, cy, a + b, a + b, 0), err };
  const rot = squareUp(t);
  return { r: boxed('ellipse', cx, cy, 2 * a, 2 * b, rot), err };
}

function fitRect(v: number[][]): Recognized {
  let best: { area: number; t: number; box: number[] } | null = null;
  for (let k = 0; k < v.length; k++) {
    const a = v[k], b = v[(k + 1) % v.length];
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(t), s = Math.sin(t);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of v) {
      const u = p[0] * c + p[1] * s, w = -p[0] * s + p[1] * c;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w);
    }
    const area = (x1 - x0) * (y1 - y0);
    if (!best || area < best.area) best = { area, t, box: [x0, y0, x1, y1] };
  }
  const { t, box } = best!;
  // Express the same box with the rotation folded into (-45°, 45°].
  let w = box[2] - box[0], h = box[3] - box[1];
  const uc = (box[0] + box[2]) / 2, wc = (box[1] + box[3]) / 2;
  const cx = uc * Math.cos(t) - wc * Math.sin(t), cy = uc * Math.sin(t) + wc * Math.cos(t);
  let rot = t;
  while (rot > Math.PI / 4) { rot -= Math.PI / 2; [w, h] = [h, w]; }
  while (rot <= -Math.PI / 4) { rot += Math.PI / 2; [w, h] = [h, w]; }
  return boxed('rect', cx, cy, w, h, squareUp(rot));
}

function fitTriangle(v: number[][]): Recognized {
  let best: Recognized | null = null, bestSkew = Infinity;
  for (let k = 0; k < 3; k++) {
    const apex = v[k];
    let b1 = v[(k + 1) % 3], b2 = v[(k + 2) % 3];
    let ux = b2[0] - b1[0], uy = b2[1] - b1[1];
    const w = Math.hypot(ux, uy) || 1;
    ux /= w; uy /= w;
    // Local y axis v = (-uy, ux); the apex must sit on its negative side (above the base).
    if ((apex[0] - b1[0]) * -uy + (apex[1] - b1[1]) * ux > 0) { [b1, b2] = [b2, b1]; ux = -ux; uy = -uy; }
    const h = -((apex[0] - b1[0]) * -uy + (apex[1] - b1[1]) * ux);
    const mx = (b1[0] + b2[0]) / 2, my = (b1[1] + b2[1]) / 2;
    // Prefer an isosceles fit, then an upright one (ties for near-equilateral triangles).
    const skew = Math.abs((apex[0] - mx) * ux + (apex[1] - my) * uy) / w + 0.15 * Math.abs(Math.atan2(uy, ux)) / Math.PI;
    if (skew < bestSkew) {
      bestSkew = skew;
      const cx = mx + uy * (h / 2), cy = my - ux * (h / 2); // centre = M - v·h/2
      best = boxed('triangle', cx, cy, w, h, squareUp(Math.atan2(uy, ux)));
    }
  }
  return best!;
}

/** Recognise a hand-drawn stroke (flat [x, y, p, ...]). Null when it is not clearly a shape. */
export function recognize(pts: number[], opts: { minSize?: number; linesOnly?: boolean } = {}): Recognized | null {
  const { xy, length } = resample(pts);
  if (xy.length < 8) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    x0 = Math.min(x0, xy[i]); x1 = Math.max(x1, xy[i]); y0 = Math.min(y0, xy[i + 1]); y1 = Math.max(y1, xy[i + 1]);
  }
  const diag = Math.hypot(x1 - x0, y1 - y0);
  if (diag < (opts.minSize ?? 20)) return null;
  const sx = xy[0], sy = xy[1], ex = xy[xy.length - 2], ey = xy[xy.length - 1];
  const chord = Math.hypot(ex - sx, ey - sy);
  let dev = 0;
  for (let i = 0; i < xy.length; i += 2) dev = Math.max(dev, distToSeg(xy[i], xy[i + 1], sx, sy, ex, ey));
  if (chord / length > 0.92 && dev < Math.max(2, 0.04 * chord)) {
    const [w, h] = snapLine(ex - sx, ey - sy);
    return { shape: 'line', x: sx, y: sy, w, h, rotation: 0 };
  }
  if (opts.linesOnly) return null;
  if (chord > 0.25 * diag) return arrowOf(xy, diag);
  if (length < 2 * diag) return null;
  const v = corners(xy, 0.06 * diag);
  const star = v.length === 5 || v.length === 10 ? fitStar(v) : null;
  if (star && polygonError(xy, v) < 0.035 * diag) return star;
  const ell = fitEllipse(xy);
  const polyErr = v.length === 3 || v.length === 4 ? polygonError(xy, v) : Infinity;
  if (polyErr < 0.035 * diag && polyErr <= ell.err) return v.length === 3 ? fitTriangle(v) : fitDiamond(v) ?? fitRect(v);
  if (ell.err < 0.04 * diag) return ell.r;
  return null;
}

/** An open stroke that is a one-stroke arrow (corners within 4% of the stroke's size). */
function arrowOf(xy: number[], diag: number): Recognized | null {
  const n = xy.length / 2, eps = 0.05 * diag;
  const idx = [0];
  rdp(xy, 0, n - 1, eps, idx);
  if (idx.length !== 5) return null;
  const v = idx.map((i) => [xy[i * 2], xy[i * 2 + 1]]);
  let err = 0;
  for (let i = 0; i < n; i++) {
    let d = Infinity;
    for (let k = 0; k + 1 < 5; k++) d = Math.min(d, distToSeg(xy[i * 2], xy[i * 2 + 1], v[k][0], v[k][1], v[k + 1][0], v[k + 1][1]));
    err = Math.max(err, d);
  }
  return err < 0.04 * diag ? fitArrow(v) : null;
}
