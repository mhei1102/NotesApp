/**
 * Shape geometry shared by the canvas renderer, the eraser and PDF export. Pure maths except
 * `drawShape`. Paths are in page-local units.
 */
import { dashArray } from './dash';
import { distSqSegSeg, pointInPolygon, type Box } from './geometry';
import { inkColor } from './paper';
import { fillable, shapeOps, shapeParts, type ShapeOp } from './shapegeo';
import type { ShapeItem } from './types';

export { arrowHead, fillable, isLinear, shapeCentre, shapeOps, shapeParts, type ShapeOp } from './shapegeo';

export const FILL_ALPHA = 0.25;
export const fillAlphaOf = (sh: ShapeItem) => sh.fillAlpha ?? FILL_ALPHA;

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

/** Fill (25% opacity by default) under a round-joined outline. */
export function drawShape(ctx: CanvasRenderingContext2D, sh: ShapeItem, dark = false): void {
  const parts = shapeParts(sh);
  if (sh.dash || parts.heads.some((h) => h.solid)) { drawStyled(ctx, sh, dark); return; }
  const ops = shapeOps(sh);
  ctx.save();
  trace(ctx, ops);
  if (sh.fill && fillable(sh)) {
    ctx.globalAlpha = fillAlphaOf(sh);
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

/** Dashed border and/or solid arrow heads: body, then heads (always solid lines, filled when solid). */
function drawStyled(ctx: CanvasRenderingContext2D, sh: ShapeItem, dark: boolean): void {
  const { body, heads } = shapeParts(sh);
  const color = inkColor(sh.color, dark);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = sh.size;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  trace(ctx, body);
  if (sh.fill && fillable(sh)) {
    ctx.globalAlpha = fillAlphaOf(sh);
    ctx.fillStyle = inkColor(sh.fill, dark);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
  }
  if (sh.dash) ctx.setLineDash(dashArray(sh.dash, sh.size));
  ctx.stroke();
  ctx.setLineDash([]);
  for (const h of heads) {
    trace(ctx, h.ops);
    if (h.solid) { ctx.closePath(); ctx.fill(); }
    ctx.stroke();
  }
  ctx.restore();
}
