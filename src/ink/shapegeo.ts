/**
 * Shape outlines as path ops, shared by canvas, eraser, selection and PDF export. Pure maths.
 * The original kinds (line, arrow, rect, ellipse, triangle) produce exactly the ops they always did.
 */
import type { ArrowHead, ShapeItem, ShapeKind } from './types';

export type ShapeOp = ['m', number, number] | ['l', number, number] | ['c', number, number, number, number, number, number];

const KAPPA = 0.5523;
const LINEAR: ReadonlySet<ShapeKind> = new Set<ShapeKind>(['line', 'arrow', 'elbow', 'curve']);
export const isLinear = (sh: ShapeItem) => LINEAR.has(sh.shape);
export const fillable = (sh: ShapeItem) => !isLinear(sh);
export const isConnector = (sh: ShapeItem) => sh.shape === 'elbow' || sh.shape === 'curve';

export type PolyKind = 'triangle' | 'rightTriangle' | 'diamond' | 'pentagon' | 'hexagon' | 'star';
export const POLY_KINDS: readonly PolyKind[] = ['triangle', 'rightTriangle', 'diamond', 'pentagon', 'hexagon', 'star'];
export const isPolygon = (sh: ShapeItem): sh is ShapeItem & { shape: PolyKind } => (POLY_KINDS as readonly string[]).includes(sh.shape);

/** Scale flat [x, y, ...] so its bounds are exactly -0.5..0.5 on both axes. */
export function normalizeVerts(v: number[]): number[] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < v.length; i += 2) { x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]); y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1]); }
  const w = x1 - x0 || 1, h = y1 - y0 || 1;
  return v.map((c, i) => (i % 2 === 0 ? (c - x0) / w - 0.5 : (c - y0) / h - 0.5));
}

function regular(n: number, inner = 0): number[] {
  const out: number[] = [];
  const count = inner ? n * 2 : n;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const r = inner && i % 2 ? inner : 1;
    out.push(r * Math.cos(a), r * Math.sin(a));
  }
  return normalizeVerts(out);
}

/** Unit-box vertices of each polygon kind (centre-relative, y down). */
export const DEFAULT_VERTS: Record<PolyKind, number[]> = {
  triangle: [0, -0.5, 0.5, 0.5, -0.5, 0.5],
  rightTriangle: [-0.5, -0.5, 0.5, 0.5, -0.5, 0.5],
  diamond: [0, -0.5, 0.5, 0, 0, 0.5, -0.5, 0],
  pentagon: regular(5),
  hexagon: [-0.5, 0, -0.25, -0.5, 0.25, -0.5, 0.5, 0, 0.25, 0.5, -0.25, 0.5],
  star: regular(5, 0.42),
};
export const polyVerts = (sh: ShapeItem & { shape: PolyKind }) => sh.pts ?? DEFAULT_VERTS[sh.shape];

export const headsOf = (sh: ShapeItem): [ArrowHead, ArrowHead] => sh.heads ?? (sh.shape === 'arrow' ? ['none', 'open'] : ['none', 'none']);
export const bendOf = (sh: ShapeItem) => sh.bend ?? 0.5;
export const radiusOf = (sh: ShapeItem) => Math.min(sh.radius ?? 0.2 * Math.min(Math.abs(sh.w), Math.abs(sh.h)), Math.min(Math.abs(sh.w), Math.abs(sh.h)) / 2);

/** Centre of the shape (box centre, or segment midpoint). */
export const shapeCentre = (sh: ShapeItem): [number, number] => [sh.x + sh.w / 2, sh.y + sh.h / 2];

/** Local (centre-relative, unrotated) point -> page point. */
export function localToPage(sh: ShapeItem, lx: number, ly: number): [number, number] {
  const [cx, cy] = shapeCentre(sh);
  const c = Math.cos(sh.rotation), s = Math.sin(sh.rotation);
  return [cx + lx * c - ly * s, cy + lx * s + ly * c];
}

/** Page point -> local (centre-relative, unrotated). */
export function pageToLocal(sh: ShapeItem, px: number, py: number): [number, number] {
  const [cx, cy] = shapeCentre(sh);
  const c = Math.cos(sh.rotation), s = Math.sin(sh.rotation);
  const dx = px - cx, dy = py - cy;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Control polygon of a linear shape: line [a, b]; elbow [a, turn1, turn2, b]; curve [a, c1, c2, b]. */
export function linearPoints(sh: ShapeItem): number[] {
  const { x, y, w, h } = sh;
  if (sh.shape === 'elbow' || sh.shape === 'curve') { const bx = x + w * bendOf(sh); return [x, y, bx, y, bx, y + h, x + w, y + h]; }
  return [x, y, x + w, y + h];
}

function pathLength(v: number[]): number {
  let len = 0;
  for (let i = 2; i < v.length; i += 2) len += Math.hypot(v[i] - v[i - 2], v[i + 1] - v[i - 1]);
  return len;
}

/** Two points either side of a tip (tx, ty) for direction (ux, uy) (unit) and head length. */
function headPoints(tx: number, ty: number, ux: number, uy: number, head: number): [number, number, number, number] {
  const a = (28 * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  return [
    tx - head * (ux * ca - uy * sa), ty - head * (uy * ca + ux * sa),
    tx - head * (ux * ca + uy * sa), ty - head * (uy * ca - ux * sa),
  ];
}

/** Arrow head at the end of a straight line (the original arrow). */
export function arrowHead(sh: ShapeItem): [number, number, number, number] {
  const len = Math.hypot(sh.w, sh.h) || 1;
  const head = Math.min(Math.max(10, sh.size * 4), len * 0.45);
  return headPoints(sh.x + sh.w, sh.y + sh.h, sh.w / len, sh.h / len, head);
}

export interface HeadPart { ops: ShapeOp[]; solid: boolean }
export interface ShapeParts { body: ShapeOp[]; heads: HeadPart[] }

function headPart(sh: ShapeItem, v: number[], end: boolean, kind: ArrowHead): HeadPart | null {
  if (kind === 'none') return null;
  const n = v.length;
  if (sh.shape === 'line' || sh.shape === 'arrow') {
    // Same numbers as the original arrow for the end head.
    const len = Math.hypot(sh.w, sh.h) || 1;
    const head = Math.min(Math.max(10, sh.size * 4), len * 0.45);
    const [tx, ty, ux, uy] = end ? [v[2], v[3], sh.w / len, sh.h / len] : [v[0], v[1], -sh.w / len, -sh.h / len];
    const [ax, ay, bx, by] = headPoints(tx, ty, ux, uy, head);
    return { ops: [['m', ax, ay], ['l', tx, ty], ['l', bx, by], ...(kind === 'solid' ? [['l', ax, ay] as ShapeOp] : [])], solid: kind === 'solid' };
  }
  const [tx, ty] = end ? [v[n - 2], v[n - 1]] : [v[0], v[1]];
  let k = end ? n - 4 : 2;
  // Direction from the nearest control point that is not on the tip.
  while (k >= 0 && k < n && Math.hypot(v[k] - tx, v[k + 1] - ty) < 1e-6) k += end ? -2 : 2;
  const [fx, fy] = k >= 0 && k < n ? [v[k], v[k + 1]] : end ? [v[0], v[1]] : [v[n - 2], v[n - 1]];
  const d = Math.hypot(tx - fx, ty - fy) || 1;
  const head = Math.min(Math.max(10, sh.size * 4), pathLength(v) * 0.45);
  const [ax, ay, bx, by] = headPoints(tx, ty, (tx - fx) / d, (ty - fy) / d, head);
  return { ops: [['m', ax, ay], ['l', tx, ty], ['l', bx, by], ...(kind === 'solid' ? [['l', ax, ay] as ShapeOp] : [])], solid: kind === 'solid' };
}

function boxBody(sh: ShapeItem): ShapeOp[] {
  const hw = sh.w / 2, hh = sh.h / 2;
  const P = (lx: number, ly: number) => localToPage(sh, lx, ly);
  switch (sh.shape) {
    case 'rect': {
      const c = [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)];
      return [['m', ...c[0]], ['l', ...c[1]], ['l', ...c[2]], ['l', ...c[3]], ['l', ...c[0]]];
    }
    case 'ellipse': {
      const kx = hw * KAPPA, ky = hh * KAPPA;
      const ops: ShapeOp[] = [['m', ...P(hw, 0)]];
      const quarter = (a: number[], b: number[], c: number[]) =>
        ops.push(['c', ...P(a[0], a[1]), ...P(b[0], b[1]), ...P(c[0], c[1])]);
      quarter([hw, ky], [kx, hh], [0, hh]);
      quarter([-kx, hh], [-hw, ky], [-hw, 0]);
      quarter([-hw, -ky], [-kx, -hh], [0, -hh]);
      quarter([kx, -hh], [hw, -ky], [hw, 0]);
      return ops;
    }
    case 'roundRect': {
      const r = radiusOf(sh), rx = r * Math.sign(sh.w || 1), ry = r * Math.sign(sh.h || 1), kx = rx * (1 - KAPPA), ky = ry * (1 - KAPPA);
      const ops: ShapeOp[] = [['m', ...P(-hw + rx, -hh)], ['l', ...P(hw - rx, -hh)]];
      const corner = (c1: number[], c2: number[], e: number[], next: number[]) => {
        ops.push(['c', ...P(c1[0], c1[1]), ...P(c2[0], c2[1]), ...P(e[0], e[1])], ['l', ...P(next[0], next[1])]);
      };
      corner([hw - kx, -hh], [hw, -hh + ky], [hw, -hh + ry], [hw, hh - ry]);
      corner([hw, hh - ky], [hw - kx, hh], [hw - rx, hh], [-hw + rx, hh]);
      corner([-hw + kx, hh], [-hw, hh - ky], [-hw, hh - ry], [-hw, -hh + ry]);
      corner([-hw, -hh + ky], [-hw + kx, -hh], [-hw + rx, -hh], [-hw + rx, -hh]);
      ops.pop();
      return ops;
    }
    default: {
      if (sh.shape === 'triangle' && !sh.pts) { // the original triangle, op for op
        const c = [P(0, -hh), P(hw, hh), P(-hw, hh)];
        return [['m', ...c[0]], ['l', ...c[1]], ['l', ...c[2]], ['l', ...c[0]]];
      }
      const v = isPolygon(sh) ? polyVerts(sh) : DEFAULT_VERTS.diamond;
      const ops: ShapeOp[] = [];
      for (let i = 0; i < v.length; i += 2) ops.push([i ? 'l' : 'm', ...P(v[i] * sh.w, v[i + 1] * sh.h)] as ShapeOp);
      ops.push(['l', ...P(v[0] * sh.w, v[1] * sh.h)]);
      return ops;
    }
  }
}

export function shapeParts(sh: ShapeItem): ShapeParts {
  if (!isLinear(sh)) return { body: boxBody(sh), heads: [] };
  const v = linearPoints(sh);
  const body: ShapeOp[] = sh.shape === 'curve'
    ? [['m', v[0], v[1]], ['c', v[2], v[3], v[4], v[5], v[6], v[7]]]
    : v.reduce<ShapeOp[]>((o, _, i) => (i % 2 ? o : [...o, [i ? 'l' : 'm', v[i], v[i + 1]] as ShapeOp]), []);
  const [hs, he] = headsOf(sh);
  const heads = [headPart(sh, v, false, hs), headPart(sh, v, true, he)].filter((h): h is HeadPart => !!h);
  return { body, heads };
}

/** Outline as subpaths (closed shapes end where they start), heads included. */
export function shapeOps(sh: ShapeItem): ShapeOp[] {
  const { body, heads } = shapeParts(sh);
  return heads.length ? [...body, ...heads.flatMap((h) => h.ops)] : body;
}
