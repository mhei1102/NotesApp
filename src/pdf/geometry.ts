/**
 * Pure export geometry: page-local units (points, origin top-left) -> PDF user space (origin
 * bottom-left), and items/paper -> PDF paths. Uses the same segment and width maths as the
 * on-screen renderer (`ink/pen.ts`) so exported ink looks the same. No PDF library here.
 */
import { bgMatrix, bgSize, rotationOf } from '../ink/bgframe';
import { ACCENT, DOT, inkColor, LINE, PAPER_FILL, paperGeometry } from '../ink/paper';
import { dashArray, dashOffsets } from '../ink/dash';
import { quantWidth, strokeAlpha, strokeWidths } from '../ink/pen';
import { pencilLevels } from '../ink/tuned';
import { fillable, fillAlphaOf, shapeOps, shapeParts, type ShapeOp } from '../ink/shapes';
import { PENCIL_LEVELS } from '../ink/width';
import type { Paper, ShapeItem, Stroke } from '../model/types';
import { normRotation } from './size';

/** Affine map [a, b, c, d, e, f]: X = a·x + c·y + e, Y = b·x + d·y + f. */
export type Matrix = [number, number, number, number, number, number];
export type PathOp = ['m', number, number] | ['l', number, number] | ['c', number, number, number, number, number, number];
export type Rgb = [number, number, number];

export interface PdfPath {
  paint: 'stroke' | 'fill';
  rgb: Rgb;
  /** Line width in PDF units (strokes only). */
  width: number;
  ops: PathOp[];
  /** Constant opacity + blend mode (highlighter). */
  alpha?: { a: number; blend: 'Multiply' | 'Screen' | 'Normal' };
  /** Dash array and phase in PDF units. */
  dash?: { array: number[]; phase: number };
}

/**
 * Matrix for a page whose (crop) box is `box` = [x0, y0, x1, y1] and whose /Rotate is `rotate`
 * (clockwise when displayed). `pageW` is the page width in our units (the rotated box width),
 * so the map also scales if they differ.
 */
export function pageMatrix(box: number[], rotate: number, pageW: number): Matrix {
  const [x0, y0, x1, y1] = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
  const r = normRotation(rotate);
  const shownW = r === 90 || r === 270 ? y1 - y0 : x1 - x0;
  const k = pageW > 0 ? shownW / pageW : 1;
  switch (r) {
    case 0: return [k, 0, 0, -k, x0, y1];
    case 90: return [0, k, k, 0, x0, y0];
    case 180: return [-k, 0, 0, k, x1, y0];
    case 270: return [0, -k, -k, 0, x1, y1];
  }
}

export const applyMatrix = (m: Matrix, x: number, y: number): [number, number] =>
  [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Length scale of the map (widths and radii). */
export const matrixScale = (m: Matrix) => Math.hypot(m[0], m[1]);

export function hexRgb(hex: string): Rgb {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [0, 0, 0] : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Path builder that transforms points as it goes. */
class Path {
  ops: PathOp[] = [];
  constructor(private m: Matrix) {}
  move(x: number, y: number) { this.ops.push(['m', ...applyMatrix(this.m, x, y)]); }
  line(x: number, y: number) { this.ops.push(['l', ...applyMatrix(this.m, x, y)]); }
  /** Quadratic from the current point (fx, fy) via (cx, cy) to (x, y), as the equivalent cubic. */
  quad(fx: number, fy: number, cx: number, cy: number, x: number, y: number) {
    const c1 = applyMatrix(this.m, fx + (2 / 3) * (cx - fx), fy + (2 / 3) * (cy - fy));
    const c2 = applyMatrix(this.m, x + (2 / 3) * (cx - x), y + (2 / 3) * (cy - y));
    this.ops.push(['c', ...c1, ...c2, ...applyMatrix(this.m, x, y)]);
  }
  circle(x: number, y: number, r: number) {
    const q = 0.5523 * r;
    this.move(x + r, y);
    this.cubic(x + r, y + q, x + q, y + r, x, y + r);
    this.cubic(x - q, y + r, x - r, y + q, x - r, y);
    this.cubic(x - r, y - q, x - q, y - r, x, y - r);
    this.cubic(x + q, y - r, x + r, y - q, x + r, y);
  }
  private cubic(a: number, b: number, c: number, d: number, e: number, f: number) {
    this.ops.push(['c', ...applyMatrix(this.m, a, b), ...applyMatrix(this.m, c, d), ...applyMatrix(this.m, e, f)]);
  }
}

const mid = (p: number[], k: number, o: number) => (p[k * 3 + o] + p[k * 3 + 3 + o]) / 2;

/** Pen segment k (see the path model in pen.ts) appended to `path`. */
function segment(path: Path, p: number[], k: number): void {
  if (k === 0) {
    path.move(p[0], p[1]);
    path.line(mid(p, 0, 0), mid(p, 0, 1));
  } else {
    const fx = mid(p, k - 1, 0), fy = mid(p, k - 1, 1);
    path.move(fx, fy);
    path.quad(fx, fy, p[k * 3], p[k * 3 + 1], mid(p, k, 0), mid(p, k, 1));
  }
}

/** A stroke as PDF paths: pen = runs of equal (quantised) width + tail; highlighter = one path. */
export function strokeToPdf(s: Stroke, m: Matrix, dark: boolean): PdfPath[] {
  const p = s.pts;
  const n = p.length / 3;
  if (n === 0) return [];
  const rgb = hexRgb(inkColor(s.color, dark));
  const k = matrixScale(m);
  if (s.tool === 'highlighter') {
    const alpha = { a: strokeAlpha(s), blend: dark ? 'Screen' as const : 'Multiply' as const };
    const path = new Path(m);
    if (n === 1) {
      path.circle(p[0], p[1], s.size / 2);
      return [{ paint: 'fill', rgb, width: 0, ops: path.ops, alpha }];
    }
    path.move(p[0], p[1]);
    path.line(mid(p, 0, 0), mid(p, 0, 1));
    for (let j = 1; j < n - 1; j++) path.quad(mid(p, j - 1, 0), mid(p, j - 1, 1), p[j * 3], p[j * 3 + 1], mid(p, j, 0), mid(p, j, 1));
    path.line(p[p.length - 3], p[p.length - 2]);
    return [{ paint: 'stroke', rgb, width: s.size * k, ops: path.ops, alpha }];
  }
  if (s.tool === 'pencil') return pencilToPdf(s, m, rgb, k);
  if (s.dash) return dashedToPdf(s, m, rgb, k);
  const widths = strokeWidths(s);
  if (n === 1) {
    const path = new Path(m);
    path.circle(p[0], p[1], quantWidth(widths[0], s.size) / 2);
    return [{ paint: 'fill', rgb, width: 0, ops: path.ops }];
  }
  const out: PdfPath[] = [];
  let j = 0;
  while (j < n - 1) {
    const w = quantWidth(widths[j], s.size);
    const path = new Path(m);
    while (j < n - 1 && quantWidth(widths[j], s.size) === w) segment(path, p, j++);
    out.push({ paint: 'stroke', rgb, width: w * k, ops: path.ops });
  }
  const tail = new Path(m);
  tail.move(mid(p, n - 2, 0), mid(p, n - 2, 1));
  tail.line(p[p.length - 3], p[p.length - 2]);
  out.push({ paint: 'stroke', rgb, width: quantWidth(widths[n - 1], s.size) * k, ops: tail.ops });
  return out;
}

/**
 * Pencil in PDF: approximated as one translucent vector stroke (mean width, opacity = mean grain
 * density). The grain itself is not exported.
 */
function pencilToPdf(s: Stroke, m: Matrix, rgb: Rgb, k: number): PdfPath[] {
  const p = s.pts, n = p.length / 3;
  const widths = strokeWidths(s), levels = pencilLevels(s);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const a = Math.round(((mean(levels) + 1) / PENCIL_LEVELS) * 100) / 100;
  const alpha = { a, blend: 'Normal' as const };
  const path = new Path(m);
  if (n === 1) { path.circle(p[0], p[1], widths[0] / 2); return [{ paint: 'fill', rgb, width: 0, ops: path.ops, alpha }]; }
  path.move(p[0], p[1]);
  path.line(mid(p, 0, 0), mid(p, 0, 1));
  for (let j = 1; j < n - 1; j++) path.quad(mid(p, j - 1, 0), mid(p, j - 1, 1), p[j * 3], p[j * 3 + 1], mid(p, j, 0), mid(p, j, 1));
  path.line(p[p.length - 3], p[p.length - 2]);
  return [{ paint: 'stroke', rgb, width: mean(widths) * k, ops: path.ops, alpha }];
}

/** Dashed / dotted ball pen: one path per segment with its dash phase, as on screen. */
function dashedToPdf(s: Stroke, m: Matrix, rgb: Rgb, k: number): PdfPath[] {
  const p = s.pts, n = p.length / 3;
  if (n === 1) { const path = new Path(m); path.circle(p[0], p[1], s.size / 2); return [{ paint: 'fill', rgb, width: 0, ops: path.ops }]; }
  const off = dashOffsets(p), array = dashArray(s.dash!, s.size).map((v) => v * k);
  const out: PdfPath[] = [];
  for (let j = 0; j < n - 1; j++) {
    const path = new Path(m);
    segment(path, p, j);
    out.push({ paint: 'stroke', rgb, width: s.size * k, ops: path.ops, dash: { array, phase: off[j] * k } });
  }
  const tail = new Path(m);
  tail.move(mid(p, n - 2, 0), mid(p, n - 2, 1));
  tail.line(p[p.length - 3], p[p.length - 2]);
  out.push({ paint: 'stroke', rgb, width: s.size * k, ops: tail.ops, dash: { array, phase: off[n - 1] * k } });
  return out;
}

const mapOps = (ops: ShapeOp[], m: Matrix): PathOp[] => ops.map((o) => {
  if (o[0] === 'm') return ['m', ...applyMatrix(m, o[1], o[2])];
  if (o[0] === 'l') return ['l', ...applyMatrix(m, o[1], o[2])];
  return ['c', ...applyMatrix(m, o[1], o[2]), ...applyMatrix(m, o[3], o[4]), ...applyMatrix(m, o[5], o[6])];
});

/** A shape as PDF paths: optional fill (25% by default) under a round-joined outline (same path as on screen). */
export function shapeToPdf(sh: ShapeItem, m: Matrix, dark: boolean): PdfPath[] {
  const parts = shapeParts(sh);
  const styled = !!sh.dash || parts.heads.some((h) => h.solid);
  const ops = mapOps(styled ? parts.body : shapeOps(sh), m);
  const out: PdfPath[] = [];
  const rgb = hexRgb(inkColor(sh.color, dark)), width = sh.size * matrixScale(m);
  if (sh.fill && fillable(sh)) {
    out.push({ paint: 'fill', rgb: hexRgb(inkColor(sh.fill, dark)), width: 0, ops, alpha: { a: fillAlphaOf(sh), blend: 'Normal' } });
  }
  out.push({ paint: 'stroke', rgb, width, ops, ...(sh.dash ? { dash: { array: dashArray(sh.dash, sh.size).map((v) => v * matrixScale(m)), phase: 0 } } : {}) });
  if (styled) {
    for (const h of parts.heads) {
      const hops = mapOps(h.ops, m);
      if (h.solid) out.push({ paint: 'fill', rgb, width: 0, ops: hops });
      out.push({ paint: 'stroke', rgb, width, ops: hops });
    }
  }
  return out;
}

/** m ∘ n (apply n first). */
export function mulM(m: Matrix, n: Matrix): Matrix {
  const [a, b, c, d, e, f] = n;
  const [A, B, C, D, E, F] = m;
  return [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
}

/** Paper colour and template lines as vectors (widths as seen at 100% on a retina screen). */
export function paperToPdf(paper: Paper, w: number, h: number, m: Matrix): PdfPath[] {
  const fill = new Path(m);
  fill.move(0, 0); fill.line(w, 0); fill.line(w, h); fill.line(0, h);
  const color = paper.color in LINE ? paper.color : 'white';
  const out: PdfPath[] = [{ paint: 'fill', rgb: hexRgb(PAPER_FILL[color]), width: 0, ops: fill.ops }];
  // The template is laid out upright and turned with the page, as on screen.
  const { bw, bh } = bgSize(paper, w, h);
  const bm = mulM(m, bgMatrix(rotationOf(paper), w, h));
  const g = paperGeometry(paper.template, bw, bh);
  const k = matrixScale(m);
  const lines = (flat: number[], c: string, width: number) => {
    if (!flat.length) return;
    const path = new Path(bm);
    for (let i = 0; i + 3 < flat.length; i += 4) { path.move(flat[i], flat[i + 1]); path.line(flat[i + 2], flat[i + 3]); }
    out.push({ paint: 'stroke', rgb: hexRgb(c), width: width * k, ops: path.ops });
  };
  lines(g.lines, LINE[color], 0.5);
  lines(g.accents, ACCENT[color], 0.75);
  if (g.dots.length) {
    const path = new Path(bm);
    for (let i = 0; i + 1 < g.dots.length; i += 2) path.circle(g.dots[i], g.dots[i + 1], 0.75);
    out.push({ paint: 'fill', rgb: hexRgb(DOT[color]), width: 0, ops: path.ops });
  }
  return out;
}
