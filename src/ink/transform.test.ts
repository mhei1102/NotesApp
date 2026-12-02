import { describe, expect, it } from 'vitest';
import { History } from './history';
import { flatten, shapeOps } from './shapes';
import { apply, handleMatrix, rotateMatrix, transformItem, translate } from './transform';
import type { Page, ShapeItem, ShapeKind, Stroke } from './types';

const st: Stroke = { type: 'stroke', id: 's', tool: 'pen', color: '#000', size: 2, pts: [10, 10, 0.5, 30, 20, 0.7] };
const sh = (shape: ShapeKind): ShapeItem => ({ type: 'shape', id: shape, shape, x: 10, y: 10, w: 40, h: 20, rotation: 0, color: '#000', size: 2, fill: null });
const KINDS: ShapeKind[] = ['line', 'arrow', 'rect', 'ellipse', 'triangle'];
const box = { x0: 0, y0: 0, x1: 100, y1: 100 };

/** Outline points of a shape, to compare geometry independent of representation. */
const outline = (s: ShapeItem) => flatten(shapeOps(s), 4)[0];
function expectMapped(before: ShapeItem, after: ShapeItem, m: Parameters<typeof apply>[0]) {
  const a = outline(before), b = outline(after);
  for (let i = 0; i < a.length; i += 2) {
    const [x, y] = apply(m, a[i], a[i + 1]);
    expect(b[i]).toBeCloseTo(x, 6);
    expect(b[i + 1]).toBeCloseTo(y, 6);
  }
}

describe('transform maths', () => {
  it('move translates strokes and every shape', () => {
    const m = translate(5, -3);
    expect(transformItem(st, m).pts).toEqual([15, 7, 0.5, 35, 17, 0.7]);
    for (const k of KINDS) {
      const t = transformItem(sh(k), m);
      expect([t.x, t.y, t.w, t.h, t.size]).toEqual([15, 7, 40, 20, 2]);
    }
  });

  it('corner handle scales uniformly about the opposite corner', () => {
    const m = handleMatrix(box, 4, 200, 180); // se corner, projected scale 1.9
    const s = transformItem(st, m);
    expect(s.pts[0]).toBeCloseTo(19); expect(s.pts[1]).toBeCloseTo(19);
    expect(s.size).toBeCloseTo(3.8);
    expect(s.pts[2]).toBe(0.5); // pressure untouched
    const nw = handleMatrix(box, 0, -100, -100); // nw corner about se (100, 100): scale 2
    expect(apply(nw, 100, 100)).toEqual([100, 100]);
    for (const k of KINDS) expectMapped(sh(k), transformItem(sh(k), m), m);
  });

  it('side handle scales one axis', () => {
    const m = handleMatrix(box, 3, 200, 999); // east side: x by 2, y untouched
    expect(apply(m, 0, 40)).toEqual([0, 40]);
    expect(apply(m, 50, 40)).toEqual([100, 40]);
    expect(transformItem(st, m).size).toBeCloseTo(2 * Math.SQRT2);
    for (const k of KINDS) expectMapped(sh(k), transformItem(sh(k), m), m);
  });

  it('rotation about the box centre', () => {
    const m = rotateMatrix(box, 100, 50, 50, 100); // a quarter turn clockwise on screen
    const [x, y] = apply(m, 100, 50);
    expect(x).toBeCloseTo(50); expect(y).toBeCloseTo(100);
    for (const k of KINDS) {
      const t = transformItem(sh(k), m);
      if (k !== 'line' && k !== 'arrow') expect(t.rotation).toBeCloseTo(Math.PI / 2);
      expectMapped(sh(k), t, m);
    }
    const s = transformItem(st, m);
    expect(s.pts[0]).toBeCloseTo(90); expect(s.pts[1]).toBeCloseTo(10);
    expect(s.size).toBeCloseTo(2);
  });

  it('non-uniform scale of a rotated box scales in the item\'s local axes', () => {
    const r = transformItem(sh('rect'), rotateMatrix(box, 100, 50, 50, 100));
    const t = transformItem(r, handleMatrix(box, 3, 200, 0));
    expectMapped(r, t, handleMatrix(box, 3, 200, 0)); // 90° turn: axis-aligned, so still exact
  });

  it('undo restores the exact original items', () => {
    const page: Page = { id: 'p', notebookId: 'n', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items: [st, ...KINDS.map(sh)], updatedAt: 0 };
    const original = page.items.slice();
    const snapshot = structuredClone(original);
    const h = new History([page]);
    const m = rotateMatrix(box, 100, 50, 30, 120);
    h.setItems([{ pageId: 'p', items: page.items.map((it) => transformItem(it, m)) }]);
    expect(page.items[0]).not.toBe(original[0]);
    h.undo();
    page.items.forEach((it, i) => expect(it).toBe(original[i]));
    expect(page.items).toEqual(snapshot);
  });
});
