/** New shape kinds: path, bounds, hit test, 4 quarter turns, PDF; connector snapping; edit handles. */
import { describe, expect, it } from 'vitest';
import { shapeToPdf } from '../pdf/geometry';
import { editShape, shapeHandles } from './shapeedit';
import { flatten, shapeBox, shapeHit, shapeOps } from './shapes';
import { shapeStyle } from './shapetool';
import { snapAnchor, snapMove, shapeTargets } from './snap';
import { rotateAbout, transformItem } from './transform';
import type { ShapeItem, ShapeKind } from './types';
import { DEFAULT_SHAPES } from './ctx';

const NEW: ShapeKind[] = ['roundRect', 'diamond', 'pentagon', 'hexagon', 'star', 'rightTriangle', 'elbow', 'curve'];
const mk = (shape: ShapeKind, extra: Partial<ShapeItem> = {}): ShapeItem =>
  ({ type: 'shape', id: shape, shape, x: 100, y: 80, w: 120, h: 90, rotation: 0.3, color: '#123456', size: 2, fill: null, ...extra });

function close(a: ShapeItem, b: ShapeItem) {
  for (const k of ['x', 'y', 'w', 'h', 'size'] as const) expect(a[k]).toBeCloseTo(b[k], 6);
  const d = Math.atan2(Math.sin(a.rotation - b.rotation), Math.cos(a.rotation - b.rotation));
  expect(d).toBeCloseTo(0, 6);
}

describe.each(NEW)('%s', (kind) => {
  const sh = mk(kind, kind === 'elbow' || kind === 'curve' ? { rotation: 0 } : {});
  const outline = flatten(shapeOps(sh)).flat();
  it('path, bounds and hit test', () => {
    expect(shapeOps(sh)[0][0]).toBe('m');
    expect(outline.length).toBeGreaterThan(4);
    const b = shapeBox(sh);
    for (let i = 0; i < outline.length; i += 2) {
      expect(outline[i]).toBeGreaterThanOrEqual(b.x0 - 1e-6); expect(outline[i]).toBeLessThanOrEqual(b.x1 + 1e-6);
      expect(outline[i + 1]).toBeGreaterThanOrEqual(b.y0 - 1e-6); expect(outline[i + 1]).toBeLessThanOrEqual(b.y1 + 1e-6);
    }
    expect(shapeHit(sh, outline[2], outline[3], outline[2], outline[3], 2)).toBe(true);
    expect(shapeHit(sh, b.x1 + 50, b.y1 + 50, b.x1 + 50, b.y1 + 50, 2)).toBe(false);
  });
  it('four quarter turns are the identity', () => {
    let t = sh;
    for (let i = 0; i < 4; i++) t = transformItem(t, rotateAbout(150, 120, Math.PI / 2));
    close(t, sh);
  });
  it('exports to PDF, dashed and filled', () => {
    const plain = shapeToPdf(sh, [1, 0, 0, -1, 0, 842], false);
    expect(plain.length).toBeGreaterThan(0);
    expect(plain.every((p) => p.ops.length > 1)).toBe(true);
    const styled = shapeToPdf({ ...sh, ...shapeStyle(kind, '#ff0000', { ...DEFAULT_SHAPES, dash: 'dashed', fill: true, fillAlpha: 0.5 }) }, [1, 0, 0, -1, 0, 842], false);
    expect(styled.some((p) => p.dash)).toBe(true);
    if (kind !== 'elbow' && kind !== 'curve') expect(styled.some((p) => p.paint === 'fill' && p.alpha?.a === 0.5)).toBe(true);
  });
});

describe('connectors and snapping', () => {
  const rect = mk('rect', { id: 'r', rotation: 0, x: 0, y: 0, w: 100, h: 60 });
  it('endpoints snap to corners and edge midpoints of other shapes', () => {
    expect(snapAnchor(103, 2, [rect], new Set(), 8)).toEqual([100, 0]);
    expect(snapAnchor(48, 63, [rect], new Set(), 8)).toEqual([50, 60]);
    expect(snapAnchor(200, 200, [rect], new Set(), 8)).toBeNull();
    expect(snapAnchor(103, 2, [rect], new Set(['r']), 8)).toBeNull();
  });
  it('dragging an endpoint onto an anchor', () => {
    const c = mk('elbow', { rotation: 0, x: 200, y: 200, w: 50, h: 50 });
    const [ax, ay] = snapAnchor(102, 31, [rect, c], new Set([c.id]), 8)!;
    const e = editShape(c, 'b', ax, ay);
    const h = shapeHandles(e);
    expect(h.find((k) => k.id === 'b')).toMatchObject({ x: 100, y: 30 });
    expect(h.find((k) => k.id === 'a')).toMatchObject({ x: 200, y: 200 });
  });
  it('moves line up with other shapes and report a guide', () => {
    const r = snapMove({ x0: 3, y0: 100, x1: 53, y1: 140 }, shapeTargets([rect], new Set()), 5);
    expect(r.dx).toBe(-3);
    expect(r.guides).toEqual([{ x: 0 }]);
  });
});

describe('edit handles', () => {
  it('vertex edit round trip', () => {
    const p = mk('pentagon');
    const h = shapeHandles(p).find((k) => k.id === 'v2')!;
    const moved = editShape(p, 'v2', h.x + 30, h.y + 25);
    expect(shapeHandles(moved).find((k) => k.id === 'v2')).toMatchObject({ x: expect.closeTo(h.x + 30, 6), y: expect.closeTo(h.y + 25, 6) });
    const back = editShape(moved, 'v2', h.x, h.y);
    const a = shapeHandles(p), b = shapeHandles(back);
    a.forEach((k, i) => { expect(b[i].x).toBeCloseTo(k.x, 6); expect(b[i].y).toBeCloseTo(k.y, 6); });
  });
  it('radius and bend handles follow the pointer', () => {
    const rr = mk('roundRect', { rotation: 0 });
    const r = shapeHandles(rr)[0];
    const e = editShape(rr, 'radius', r.x + 10, r.y);
    expect(shapeHandles(e)[0].x).toBeCloseTo(r.x + 10, 6);
    for (const kind of ['elbow', 'curve'] as const) {
      const c = mk(kind, { rotation: 0 });
      const b = editShape(c, 'bend', c.x + c.w * 0.4, 0);
      expect(shapeHandles(b).find((k) => k.id === 'bend')!.x).toBeCloseTo(c.x + c.w * 0.4, 6);
    }
  });
});
