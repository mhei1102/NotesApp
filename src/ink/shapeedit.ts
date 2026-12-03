/**
 * Edit handles of a single selected shape: line / connector endpoints (`a`, `b`), connector bend,
 * polygon vertices (`v0`...), round-rect corner radius. Pure: `editShape` returns a new item.
 */
import {
  bendOf, isConnector, isLinear, isPolygon, linearPoints, localToPage, normalizeVerts, pageToLocal, polyVerts, radiusOf,
} from './shapegeo';
import type { ShapeItem } from './types';

export interface ShapeHandle { id: string; x: number; y: number }

/** Midpoint of the connector's middle part (where its bend handle sits). */
function bendPoint(sh: ShapeItem): [number, number] {
  const b = bendOf(sh);
  if (sh.shape === 'curve') return [sh.x + (sh.w * (6 * b + 1)) / 8, sh.y + sh.h / 2];
  return [sh.x + sh.w * b, sh.y + sh.h / 2];
}

export function shapeHandles(sh: ShapeItem): ShapeHandle[] {
  if (isLinear(sh)) {
    const v = linearPoints(sh);
    const out = [{ id: 'a', x: v[0], y: v[1] }, { id: 'b', x: v[v.length - 2], y: v[v.length - 1] }];
    if (isConnector(sh)) { const [x, y] = bendPoint(sh); out.push({ id: 'bend', x, y }); }
    return out;
  }
  if (isPolygon(sh)) {
    const v = polyVerts(sh);
    const out: ShapeHandle[] = [];
    for (let i = 0; i < v.length; i += 2) { const [x, y] = localToPage(sh, v[i] * sh.w, v[i + 1] * sh.h); out.push({ id: `v${i / 2}`, x, y }); }
    return out;
  }
  if (sh.shape === 'roundRect') {
    const [x, y] = localToPage(sh, -sh.w / 2 + radiusOf(sh) * Math.sign(sh.w || 1), -sh.h / 2);
    return [{ id: 'radius', x, y }];
  }
  return [];
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Shape with handle `id` dragged to page point (px, py). */
export function editShape(sh: ShapeItem, id: string, px: number, py: number): ShapeItem {
  if (id === 'a') return { ...sh, x: px, y: py, w: sh.x + sh.w - px, h: sh.y + sh.h - py };
  if (id === 'b') return { ...sh, w: px - sh.x, h: py - sh.y };
  if (id === 'bend') {
    if (Math.abs(sh.w) < 1) return sh;
    const t = (px - sh.x) / sh.w;
    return { ...sh, bend: clamp(sh.shape === 'curve' ? (t * 8 - 1) / 6 : t, 0, 1) };
  }
  if (id === 'radius') {
    const [lx] = pageToLocal(sh, px, py);
    const r = (lx + sh.w / 2) * Math.sign(sh.w || 1);
    return { ...sh, radius: clamp(r, 0, Math.min(Math.abs(sh.w), Math.abs(sh.h)) / 2) };
  }
  if (id[0] === 'v') return moveVertex(sh, Number(id.slice(1)), px, py);
  return sh;
}

/** Move one vertex, then refit the box to the new outline so the vertices stay in the unit box. */
function moveVertex(sh: ShapeItem, i: number, px: number, py: number): ShapeItem {
  if (!isPolygon(sh)) return sh;
  const W = sh.w || 1, H = sh.h || 1;
  const v = polyVerts(sh).slice();
  if (i < 0 || i * 2 >= v.length) return sh;
  const [lx, ly] = pageToLocal(sh, px, py);
  v[i * 2] = lx / W; v[i * 2 + 1] = ly / H;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < v.length; k += 2) { x0 = Math.min(x0, v[k]); x1 = Math.max(x1, v[k]); y0 = Math.min(y0, v[k + 1]); y1 = Math.max(y1, v[k + 1]); }
  const w = W * Math.max(x1 - x0, 1 / Math.abs(W)), h = H * Math.max(y1 - y0, 1 / Math.abs(H));
  const [cx, cy] = localToPage(sh, ((x0 + x1) / 2) * W, ((y0 + y1) / 2) * H);
  return { ...sh, x: cx - w / 2, y: cy - h / 2, w, h, pts: normalizeVerts(v) };
}
