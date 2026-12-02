/**
 * Shape geometry shared by the canvas renderer, the eraser and PDF export. Pure maths except
 * `drawShape`. Paths are in page-local units.
 */
import { distSqSegSeg, pointInPolygon, type Box } from './geometry';
import { inkColor } from './paper';
import type { ShapeItem } from './types';

export type ShapeOp = ['m', number, number] | ['l', number, number] | ['c', number, number, number, number, number, number];

export const FILL_ALPHA = 0.25;
const KAPPA = 0.5523;
export const isLinear = (sh: ShapeItem) => sh.shape === 'line' || sh.shape === 'arrow';
export const fillable = (sh: ShapeItem) => !isLinear(sh);

/** Centre of the shape (box centre, or segment midpoint). */
export const shapeCentre = (sh: ShapeItem): [number, number] => [sh.x + sh.w / 2, sh.y + sh.h / 2];

/** Local (centre-relative, unrotated) point -> page point. */
function toPage(sh: ShapeItem, lx: number, ly: number): [number, number] {
  const [cx, cy] = shapeCentre(sh);
  const c = Math.cos(sh.rotation), s = Math.sin(sh.rotation);
  return [cx + lx * c - ly * s, cy + lx * s + ly * c];
}

/** Arrow head: two points either side of the tip. */
export function arrowHead(sh: ShapeItem): [number, number, number, number] {
  const len = Math.hypot(sh.w, sh.h) || 1;
  const head = Math.min(Math.max(10, sh.size * 4), len * 0.45);
  const ux = sh.w / len, uy = sh.h / len;
  const tx = sh.x + sh.w, ty = sh.y + sh.h;
  const a = (28 * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  return [
    tx - head * (ux * ca - uy * sa), ty - head * (uy * ca + ux * sa),
    tx - head * (ux * ca + uy * sa), ty - head * (uy * ca - ux * sa),
  ];
}

/** Outline as subpaths (closed shapes end where they start). */
export function shapeOps(sh: ShapeItem): ShapeOp[] {
  const hw = sh.w / 2, hh = sh.h / 2;
  const P = (lx: number, ly: number) => toPage(sh, lx, ly);
  switch (sh.shape) {
    case 'line':
      return [['m', sh.x, sh.y], ['l', sh.x + sh.w, sh.y + sh.h]];
    case 'arrow': {
      const [ax, ay, bx, by] = arrowHead(sh);
      const tx = sh.x + sh.w, ty = sh.y + sh.h;
      return [['m', sh.x, sh.y], ['l', tx, ty], ['m', ax, ay], ['l', tx, ty], ['l', bx, by]];
    }
    case 'rect': {
      const c = [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)];
      return [['m', ...c[0]], ['l', ...c[1]], ['l', ...c[2]], ['l', ...c[3]], ['l', ...c[0]]];
    }
    case 'triangle': {
      const c = [P(0, -hh), P(hw, hh), P(-hw, hh)];
      return [['m', ...c[0]], ['l', ...c[1]], ['l', ...c[2]], ['l', ...c[0]]];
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
  }
}

/** Flatten ops into polylines (flat [x, y, ...] each); cubics sampled. */
export function flatten(ops: ShapeOp[], steps = 12): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  for (const o of ops) {
    if (o[0] === 'm') { if (cur.length) out.push(cur); cur = [o[1], o[2]]; }
    else if (o[0] === 'l') cur.push(o[1], o[2]);
    else {
      const x0 = cur[cur.length - 2], y0 = cur[cur.length - 1];
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        cur.push(a * x0 + b * o[1] + c * o[3] + d * o[5], a * y0 + b * o[2] + c * o[4] + d * o[6]);
      }
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

export function shapeBox(sh: ShapeItem): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pl of flatten(shapeOps(sh), 8)) {
    for (let i = 0; i < pl.length; i += 2) {
      x0 = Math.min(x0, pl[i]); x1 = Math.max(x1, pl[i]);
      y0 = Math.min(y0, pl[i + 1]); y1 = Math.max(y1, pl[i + 1]);
    }
  }
  const h = sh.size / 2;
  return { x0: x0 - h, y0: y0 - h, x1: x1 + h, y1: y1 + h };
}

/** Does segment a→b with `radius` touch the outline (or the interior when filled)? */
export function shapeHit(sh: ShapeItem, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  const reach = radius + sh.size / 2;
  const r2 = reach * reach;
  const lines = flatten(shapeOps(sh));
  for (const pl of lines) {
    for (let i = 0; i + 3 < pl.length; i += 2) {
      if (distSqSegSeg(ax, ay, bx, by, pl[i], pl[i + 1], pl[i + 2], pl[i + 3]) <= r2) return true;
    }
  }
  if (sh.fill && fillable(sh)) return pointInPolygon(lines[0], ax, ay) || pointInPolygon(lines[0], bx, by);
  return false;
}

function trace(ctx: CanvasRenderingContext2D, ops: ShapeOp[]): void {
  ctx.beginPath();
  for (const o of ops) {
    if (o[0] === 'm') ctx.moveTo(o[1], o[2]);
    else if (o[0] === 'l') ctx.lineTo(o[1], o[2]);
    else ctx.bezierCurveTo(o[1], o[2], o[3], o[4], o[5], o[6]);
  }
}

/** Fill (25% opacity) under a round-joined outline. */
export function drawShape(ctx: CanvasRenderingContext2D, sh: ShapeItem, dark = false): void {
  const ops = shapeOps(sh);
  ctx.save();
  trace(ctx, ops);
  if (sh.fill && fillable(sh)) {
    ctx.globalAlpha = FILL_ALPHA;
    ctx.fillStyle = inkColor(sh.fill, dark);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = sh.size;
  ctx.strokeStyle = inkColor(sh.color, dark);
  ctx.stroke();
  ctx.restore();
}
