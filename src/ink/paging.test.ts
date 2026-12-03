import { describe, expect, it } from 'vitest';
import { computeLayout, mostVisible, pageAt, visiblePages, STRIP_H } from './layout';
import { fitPage, keyAction, minScaleFor, overscroll, pageBounds, turnStep, turnThreshold } from './paging';
import { PAGE_GAP } from './types';

const sizes = [{ w: 595, h: 842 }, { w: 842, h: 595 }, { w: 400, h: 400 }];

describe('layout in each direction (mixed page sizes)', () => {
  it('vertical: stacked top to bottom, centred on x = 0, strip below', () => {
    const l = computeLayout(sizes, 'v');
    expect(l.rects.map((r) => [r.x, r.y])).toEqual([[-297.5, 0], [-421, 842 + PAGE_GAP], [-200, 842 + 595 + 2 * PAGE_GAP]]);
    expect(l.strip.y).toBe(842 + 595 + 400 + 3 * PAGE_GAP);
    expect(l.bounds).toEqual({ x0: -421, y0: 0, x1: 421, y1: l.strip.y + STRIP_H });
  });
  it('horizontal: left to right, centred on y = 0, strip to the right', () => {
    const l = computeLayout(sizes, 'h');
    expect(l.rects.map((r) => [r.x, r.y])).toEqual([[0, -421], [595 + PAGE_GAP, -297.5], [595 + 842 + 2 * PAGE_GAP, -200]]);
    expect(l.strip.x).toBe(595 + 842 + 400 + 3 * PAGE_GAP);
    expect(l.bounds.y0).toBe(-421);
    expect(l.bounds.x1).toBe(l.strip.x + STRIP_H);
  });
  it('no strip (whiteboard): bounds end at the last page', () => {
    const l = computeLayout([{ w: 100, h: 100 }], 'v', false);
    expect(l.hasStrip).toBe(false);
    expect(l.bounds.y1).toBe(100);
  });
  it('finds pages, visible ranges and the nearest page in both directions', () => {
    const v = computeLayout(sizes, 'v'), h = computeLayout(sizes, 'h');
    expect(pageAt(v, 0, 900)).toBe(1);
    expect(pageAt(v, 0, 850)).toBe(-1); // in the gap
    expect(pageAt(h, 700, 0)).toBe(1);
    expect(visiblePages(v, { x0: -500, y0: 800, x1: 500, y1: 900 })).toEqual([0, 1]);
    expect(visiblePages(h, { x0: 1400, y0: -10, x1: 1500, y1: 10 })).toEqual([1, 2]);
    expect(mostVisible(h, { x0: 600, y0: -100, x1: 1500, y1: 100 })).toBe(1);
    // nothing visible: nearest along the axis
    expect(mostVisible(h, { x0: 5000, y0: -10, x1: 5100, y1: 10 })).toBe(2);
    expect(mostVisible(v, { x0: 2000, y0: 860, x1: 2100, y1: 870 })).toBe(1);
  });
});

describe('paged modes', () => {
  const l = computeLayout(sizes, 'v');
  it('bounds are the page (the last page includes the add strip)', () => {
    expect(pageBounds(l, 0)).toEqual({ x0: -297.5, y0: 0, x1: 297.5, y1: 842 });
    expect(pageBounds(l, 2).y1).toBe(l.strip.y + STRIP_H);
    expect(pageBounds(l, 2, false).y1).toBe(l.rects[2].y + 400);
  });
  it('fits and centres a page', () => {
    const v = fitPage(1000, 800, l.rects[1], { top: 0, bottom: 0, side: 0 });
    expect(v.scale).toBeCloseTo(1000 / 842);
    const cy = (l.rects[1].y + 595 / 2) * v.scale + v.ty;
    expect(cy).toBeCloseTo(400);
  });
  it('turns only past the threshold and not past the ends', () => {
    expect(turnThreshold(300)).toBe(48);
    expect(turnThreshold(1000)).toBe(120);
    expect(turnStep(-100, 1000, 0, 3)).toBe(0);
    expect(turnStep(-130, 1000, 0, 3)).toBe(1);
    expect(turnStep(130, 1000, 1, 3)).toBe(-1);
    expect(turnStep(130, 1000, 0, 3)).toBe(0);
    expect(turnStep(-130, 1000, 2, 3)).toBe(0);
    expect(overscroll({ scale: 1, tx: 0, ty: 50 }, { scale: 1, tx: 0, ty: 0 }, 'v')).toBe(50);
    expect(overscroll({ scale: 1, tx: -20, ty: 50 }, { scale: 1, tx: 0, ty: 0 }, 'h')).toBe(-20);
  });
  it('keys follow the direction; paged modes turn', () => {
    expect(keyAction('vertical', 'down', 800, 600, true)).toEqual({ dx: 0, dy: 80 });
    expect(keyAction('horizontal', 'right', 800, 600, true)).toEqual({ dx: 80, dy: 0 });
    expect(keyAction('horizontal', 'pageDown', 800, 600, true)).toEqual({ dx: 680, dy: 0 });
    expect(keyAction('vpaged', 'down', 800, 600, true)).toEqual({ turn: 1 });
    expect(keyAction('vpaged', 'down', 800, 600, false)).toEqual({ dx: 0, dy: 80 }); // zoomed in: scroll first
    expect(keyAction('hpaged', 'pageUp', 800, 600, false)).toEqual({ turn: -1 });
    expect(keyAction('hpaged', 'left', 800, 600, true)).toEqual({ turn: -1 });
  });
  it('lowest zoom per kind', () => {
    expect(minScaleFor('board', 800)).toBeCloseTo(0.1);
    expect(minScaleFor('paged', 800, 0.7)).toBe(0.7);
  });
});
