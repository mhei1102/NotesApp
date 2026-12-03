/**
 * Tiny builders for the built-in elements: every element is a list of our own items (shapes, strokes,
 * text boxes) drawn from these few primitives, all with one stroke weight. Ids are filled in when an
 * element is placed.
 */
import type { ArrowHead, Item, ShapeItem, ShapeKind, Stroke, TextItem } from '../model/types';

/** Common stroke weight (page units). */
export const SW = 2;
export const C = {
  ink: '#3a3a3c', red: '#d9534f', orange: '#e8873a', yellow: '#d4a72c', green: '#3f9e68', blue: '#3c7fd0',
  purple: '#8466c9', pink: '#d0679b', teal: '#2f9a96', white: '#ffffff', grey: '#9a9aa0',
} as const;

interface ShapeOpts { fill?: string | null; alpha?: number; size?: number; radius?: number; heads?: [ArrowHead, ArrowHead]; rotation?: number; bend?: number; dash?: 'dashed' | 'dotted'; pts?: number[] }

export function shape(kind: ShapeKind, x: number, y: number, w: number, h: number, color: string, o: ShapeOpts = {}): ShapeItem {
  const s: ShapeItem = { type: 'shape', id: '', shape: kind, x, y, w, h, rotation: o.rotation ?? 0, color, size: o.size ?? SW, fill: o.fill ?? null };
  if (o.alpha !== undefined) s.fillAlpha = o.alpha;
  if (o.radius !== undefined) s.radius = o.radius;
  if (o.heads) s.heads = o.heads;
  if (o.bend !== undefined) s.bend = o.bend;
  if (o.dash) s.dash = o.dash;
  if (o.pts) s.pts = o.pts;
  return s;
}

export const rect = (x: number, y: number, w: number, h: number, color: string, o?: ShapeOpts) => shape('rect', x, y, w, h, color, o);
export const round = (x: number, y: number, w: number, h: number, color: string, o: ShapeOpts = {}) => shape('roundRect', x, y, w, h, color, { radius: 8, ...o });
export const oval = (x: number, y: number, w: number, h: number, color: string, o?: ShapeOpts) => shape('ellipse', x, y, w, h, color, o);
export const line = (x0: number, y0: number, x1: number, y1: number, color: string, o?: ShapeOpts) => shape('line', x0, y0, x1 - x0, y1 - y0, color, o);
export const arrow = (x0: number, y0: number, x1: number, y1: number, color: string, o: ShapeOpts = {}) =>
  shape('arrow', x0, y0, x1 - x0, y1 - y0, color, { heads: ['none', 'solid'], ...o });

/** Constant-width pen stroke through flat [x, y, ...] points. */
export function pen(pts: number[], color: string, size = SW): Stroke {
  const out: number[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) out.push(pts[i], pts[i + 1], 0.5);
  return { type: 'stroke', id: '', tool: 'pen', style: 'ball', pressure: 0, color, size, pts: out };
}

/** Points along f(t), t in [0, 1], `n` steps. */
export function sample(f: (t: number) => [number, number], n = 24): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(...f(i / n));
  return out;
}

/** Quadratic Bézier points. */
export const quad = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 20) =>
  sample((t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1], n);

/** Arrow head (two short strokes) at (x, y) pointing along angle `a`. */
export function head(x: number, y: number, a: number, color: string, len = 9): Stroke {
  const s = 0.5;
  return pen([x - len * Math.cos(a - s), y - len * Math.sin(a - s), x, y, x - len * Math.cos(a + s), y - len * Math.sin(a + s)], color);
}

interface TextOpts { size?: number; bold?: boolean; align?: TextItem['align'] }

/** Text box of width `w` whose single line is vertically centred on `cy`. */
export function label(x: number, cy: number, w: number, text: string, color: string, o: TextOpts = {}): TextItem {
  const fontSize = o.size ?? 16;
  const h = fontSize * 1.3 + 8;
  return {
    type: 'text', id: '', x, y: cy - h / 2, w, rotation: 0, text,
    font: 'sans', fontSize, color, bold: o.bold ?? true, italic: false, align: o.align ?? 'center', bg: null,
  };
}

export interface ElementDef { id: string; items: Item[] }
export const el = (id: string, ...items: Item[]): ElementDef => ({ id, items });
