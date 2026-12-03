import { describe, expect, it } from 'vitest';
import type { Item, Page, Stroke } from './types';
import { markCount, patternPitch, tileRange, BOARD_SIZE } from './boardbg';
import { contentBounds, drawList, INDEX_MIN_ITEMS, itemsNear } from './itemindex';
import { itemBox } from './items';
import { fitPage } from './paging';
import { GRID_PITCH } from './paperGeo';

const stroke = (id: string, x: number, y: number): Stroke => ({ type: 'stroke', id, tool: 'pen', color: '#000', size: 2, pts: [x, y, 0.5, x + 20, y + 10, 0.5] });
const board = (items: Item[]): Page => ({ id: 'b', notebookId: 'n', w: BOARD_SIZE, h: BOARD_SIZE, paper: { template: 'dots', color: 'white' }, items, updatedAt: 0, board: true });
const overlaps = (a: { x0: number; y0: number; x1: number; y1: number }, b: typeof a) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

describe('whiteboard background tiling', () => {
  it('covers only the visible box', () => {
    expect(tileRange(10, 95, 20)).toEqual([1, 4]);
    expect(tileRange(-45, 5, 20)).toEqual([-2, 0]);
    expect(markCount({ x0: 0, y0: 0, x1: 100, y1: 40 }, 20)).toBe(6 * 3);
    expect(markCount({ x0: 5, y0: 5, x1: 6, y1: 6 }, 20)).toBe(0);
  });
  it('coarsens the pattern when zoomed out, so marks stay apart and few', () => {
    expect(patternPitch(1)).toBe(GRID_PITCH);
    const far = patternPitch(0.02);
    expect(far * 0.02).toBeGreaterThanOrEqual(14);
    // a 1200 px wide screen at the lowest zoom (~8000 units across) draws a bounded number of marks
    const box = { x0: 0, y0: 0, x1: 8000, y1: 6000 };
    expect(markCount(box, patternPitch(1200 / 8000))).toBeLessThan(10_000);
  });
});

describe('content bounds and the spatial index', () => {
  it('content bounds: union of items, null when empty', () => {
    expect(contentBounds([])).toBeNull();
    const b = contentBounds([stroke('a', 100, 100), stroke('b', 5000, -300)])!;
    expect(b.x0).toBeLessThanOrEqual(100);
    expect(b.x1).toBeGreaterThanOrEqual(5020);
    expect(b.y0).toBeLessThanOrEqual(-300);
  });
  it('finds the same items as a full scan, also after appending', () => {
    const items: Item[] = [];
    for (let i = 0; i < 2000; i++) items.push(stroke(`s${i}`, (i * 7919) % 20000, (i * 104729) % 20000));
    const page = board(items);
    const box = { x0: 3000, y0: 4000, x1: 5200, y1: 6100 };
    const brute = () => page.items.filter((it) => overlaps(itemBox(it), box)).map((it) => it.id).sort();
    const near = () => itemsNear(page, box).filter((it) => overlaps(itemBox(it), box)).map((it) => it.id).sort();
    expect(near()).toEqual(brute());
    expect(itemsNear(page, box).length).toBeLessThan(items.length / 4);
    page.items.push(stroke('new', 4000, 5000));
    expect(near()).toEqual(brute());
    page.items.splice(10, 1);
    expect(near()).toEqual(brute());
    expect(drawList(board(items.slice(0, INDEX_MIN_ITEMS - 1)), box)).toHaveLength(INDEX_MIN_ITEMS - 1);
  });
  it('fit content: the content box fitted and centred on screen', () => {
    const c = { x: 1000, y: 2000, w: 4000, h: 1000 };
    const v = fitPage(1200, 800, c, { top: 0, bottom: 0, side: 0 });
    expect(v.scale).toBeCloseTo(0.3);
    expect((c.x + c.w / 2) * v.scale + v.tx).toBeCloseTo(600);
    expect((c.y + c.h / 2) * v.scale + v.ty).toBeCloseTo(400);
  });
});
