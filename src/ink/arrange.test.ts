/** Align / distribute / flip maths, lock rules, eraser modes and filters, rectangle lasso. */
import { describe, expect, it } from 'vitest';
import { alignMoves, distributeMoves, flipMatrix } from './arrange';
import { ALL_KINDS } from './ctx';
import { erasable } from './eraser';
import { lassoSelect, rectLoop, selectable, topHit } from './select';
import { flipItems } from './selactions';
import { apply, compose, isIdentity } from './transform';
import type { Item } from './types';

const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });

describe('arrange', () => {
  const bs = [box(0, 0, 10, 10), box(30, 5, 50, 25), box(100, 40, 110, 60)];
  it('align edges and centres', () => {
    expect(alignMoves(bs, 'left').map((m) => m[0])).toEqual([0, -30, -100]);
    expect(alignMoves(bs, 'right').map((m) => m[0])).toEqual([100, 60, 0]);
    expect(alignMoves(bs, 'bottom').map((m) => m[1])).toEqual([50, 35, 0]);
    expect(alignMoves(bs, 'middle').map((m) => m[1])).toEqual([25, 15, -20]);
    expect(alignMoves(bs, 'center').map((m) => m[0])).toEqual([50, 15, -50]);
    expect(alignMoves(bs, 'top').map((m) => m[1])).toEqual([0, -5, -40]);
  });
  it('distribute leaves equal gaps, ends fixed', () => {
    const m = distributeMoves(bs, 'h');
    expect(m[0]).toEqual([0, 0]);
    expect(m[2]).toEqual([0, 0]);
    const mid = box(30 + m[1][0], 5, 50 + m[1][0], 25);
    expect(mid.x0 - 10).toBeCloseTo(100 - mid.x1, 9);
    expect(distributeMoves(bs.slice(0, 2), 'v')).toEqual([[0, 0], [0, 0]]);
    // Overlapping (same left edge, wide boxes): centres spaced evenly, nothing pushed outside.
    const wide = [box(0, 0, 100, 10), box(0, 20, 300, 30), box(0, 40, 120, 50)];
    const w = distributeMoves(wide, 'h');
    expect(w[2][0]).toBeCloseTo(40, 9); // centre 60 moves to 100, halfway between 50 and 150
    expect(w[0]).toEqual([0, 0]);
    expect(w[1]).toEqual([0, 0]);
  });
  it('flip twice is the identity and keeps the box', () => {
    const b = box(10, 20, 50, 40);
    for (const a of ['h', 'v'] as const) {
      const f = flipMatrix(b, a);
      expect(isIdentity(compose(f, f))).toBe(true);
      expect(apply(f, 10, 20)).toEqual(a === 'h' ? [50, 20] : [10, 40]);
    }
  });
});

const stroke = (id: string, x: number, extra: Partial<Item> = {}): Item => ({ type: 'stroke', id, tool: 'pen', color: '#000', size: 2, pts: [x, 10, 0.5, x + 10, 20, 0.5], ...extra } as Item);
const hl = (id: string, x: number) => stroke(id, x, { tool: 'highlighter' } as Partial<Item>);
const shape: Item = { type: 'shape', id: 'sh', shape: 'rect', x: 60, y: 0, w: 20, h: 20, rotation: 0, color: '#000', size: 2, fill: null };
const tape: Item = { type: 'tape', id: 'tp', pts: [100, 10, 130, 10], size: 12, pattern: 'grid', color: '#f00', revealed: false };
const img: Item = { type: 'image', id: 'im', assetId: 'a', x: 140, y: 0, w: 20, h: 20, rotation: 0, crop: null };
const txt: Item = { type: 'text', id: 'tx', x: 180, y: 0, w: 40, rotation: 0, text: 'Hi', font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null };
const mark: Item = { type: 'textmark', id: 'tm', kind: 'underline', color: '#f00', rects: [{ x: 0, y: 40, w: 30, h: 10 }], text: 'x' };
const all = [stroke('s', 0), hl('h', 30), shape, tape, img, txt, mark];

describe('eraser modes and filters', () => {
  const ids = (mode: 'precise' | 'stroke' | 'object', f: 'all' | 'highlighter' | 'tape' | 'shapesHighlighter') =>
    all.filter((it) => erasable(it, mode, f)).map((it) => it.id);
  it('modes', () => {
    expect(ids('precise', 'all')).toEqual(['s', 'h', 'tm']);
    expect(ids('stroke', 'all')).toEqual(['s', 'h', 'sh', 'tp', 'tm']);
    expect(ids('object', 'all')).toEqual(['s', 'h', 'sh', 'tp', 'im', 'tx', 'tm']);
  });
  it('filters', () => {
    expect(ids('object', 'highlighter')).toEqual(['h', 'tm']);
    expect(ids('object', 'tape')).toEqual(['tp']);
    expect(ids('object', 'shapesHighlighter')).toEqual(['h', 'sh', 'tm']);
    expect(ids('precise', 'tape')).toEqual([]);
  });
  it('locked items are never erased', () => {
    for (const it of all) expect(erasable({ ...it, locked: true } as Item, 'object', 'all')).toBe(false);
  });
});

describe('lock and lasso filter', () => {
  it('locked items cannot be lassoed but a tap still finds them', () => {
    const locked = { ...shape, locked: true } as Item;
    expect(selectable(locked)).toBe(false);
    const loop = rectLoop(-5, -5, 300, 100);
    expect(lassoSelect([locked, stroke('s', 0)], loop)).toEqual(['s']);
    expect(topHit([locked], 60, 10, 4)?.id).toBe('sh');
  });
  it('rectangle lasso honours the type chips', () => {
    const loop = rectLoop(-5, -5, 300, 100);
    expect(lassoSelect(all, loop).sort()).toEqual(['h', 'im', 's', 'sh', 'tp', 'tx']);
    expect(lassoSelect(all, loop, { ...ALL_KINDS, ink: false, images: false })).toEqual(['h', 'sh', 'tp', 'tx']);
    expect(lassoSelect(all, rectLoop(55, -5, 85, 30), ALL_KINDS)).toEqual(['sh']);
  });
  it('flip keeps images upright and mirrors their position', () => {
    const [s2, im2] = flipItems([stroke('s', 0), img], 'h') as [Item, Extract<Item, { type: 'image' }>];
    expect(im2.rotation).toBe(0);
    expect(Math.abs(im2.x)).toBeLessThan(2); // union ≈ 0..160: the image at 140..160 lands at ≈ 0..20
    expect(Math.abs((s2 as Extract<Item, { type: 'stroke' }>).pts[0] - 160)).toBeLessThan(2);
  });
});
