import { describe, expect, it } from 'vitest';
import { clonePage, type Item, type Page } from '../model/types';
import { clipboardItems, copyItems, freshCopy, placeCopies } from './clipboard';
import { History } from './history';
import { DIM_ALPHA, pageAtTime, playFx, RAMP_MS, seekTarget, SPOT_MS, hasMarks } from './playfx';

const stroke = (id: string, x: number, t?: number, clipId = 'c1'): Item => ({
  type: 'stroke', id, tool: 'pen', style: 'ball', color: '#111', size: 2, pts: [x, 10, 0.5, x + 20, 10, 0.5],
  ...(t === undefined ? {} : { rec: { clipId, t } }),
});
const page = (id: string, items: Item[]): Page => ({ id, notebookId: 'n', w: 600, h: 800, paper: { template: 'blank', color: 'white' }, items, updatedAt: 0 });

describe('recording marks', () => {
  it('stamps items once at commit (add and setItems), not erase, and only new objects', () => {
    const h = new History([page('p', [stroke('old', 0)])]);
    let clock = 5000, calls = 0;
    h.stamp = (it) => { calls++; it.rec = { clipId: 'c1', t: clock }; };
    const a = stroke('a', 50);
    h.add('p', a);
    expect(a.rec).toEqual({ clipId: 'c1', t: 5000 });
    clock = 7000;
    const moved = { ...a, id: 'a', pts: [60, 10, 0.5, 80, 10, 0.5] } as Item;
    h.setItems([{ pageId: 'p', items: [h.pages[0].items[0], moved] }]);
    expect(h.pages[0].items[0].rec).toBeUndefined(); // untouched item keeps no mark
    expect(moved.rec).toEqual({ clipId: 'c1', t: 7000 });
    h.erase('p', ['a']);
    expect(calls).toBe(2);
    h.stamp = null;
    const b = stroke('b', 90);
    h.add('p', b);
    expect(b.rec).toBeUndefined();
  });

  it('copies, duplicates and page clones lose the mark', () => {
    const it0 = stroke('a', 0, 1200);
    expect(freshCopy(it0).rec).toBeUndefined();
    expect(it0.rec).toBeDefined();
    copyItems([it0]);
    expect(clipboardItems()![0].rec).toBeUndefined();
    expect(placeCopies([it0], 10, 10).every((x) => x.rec === undefined)).toBe(true);
    const c = clonePage(page('p', [it0]));
    expect(c.items[0].rec).toBeUndefined();
  });
});

describe('note playback', () => {
  const early = stroke('e', 0, 1000), late = stroke('l', 100, 9000), other = stroke('o', 200, 2000, 'c2'), plain = stroke('x', 300);

  it('dims items written later, brightening them as the playhead passes', () => {
    const fx = playFx('dim', 'c1', 5000)!;
    expect(fx.alpha(early)).toBe(1);
    expect(fx.alpha(late)).toBe(DIM_ALPHA);
    expect(fx.alpha(other)).toBe(1);
    expect(fx.alpha(plain)).toBe(1);
    const mid = playFx('dim', 'c1', 9000 + RAMP_MS / 2)!.alpha(late);
    expect(mid).toBeGreaterThan(DIM_ALPHA);
    expect(mid).toBeLessThan(1);
    expect(playFx('dim', 'c1', 9000 + RAMP_MS)!.alpha(late)).toBe(1);
    expect(playFx('off', 'c1', 0)).toBeNull();
  });

  it('spotlights items for a few seconds after they were written', () => {
    expect(playFx('spotlight', 'c1', 999)!.glow(early)).toBe(0);
    expect(playFx('spotlight', 'c1', 1000)!.glow(early)).toBe(1);
    expect(playFx('spotlight', 'c1', 1000 + SPOT_MS / 2)!.glow(early)).toBeCloseTo(0.5);
    expect(playFx('spotlight', 'c1', 1000 + SPOT_MS + 1)!.glow(early)).toBe(0);
    expect(playFx('spotlight', 'c1', 1500)!.alpha(early)).toBe(1);
  });

  it('a tap on marked ink seeks to one second before it was written', () => {
    const items = [early, late, other, plain];
    expect(seekTarget(items, 110, 10, 6, 'c1')).toBe(8000);
    expect(seekTarget(items, 5, 10, 6, 'c1')).toBe(0); // clamped at the start
    expect(seekTarget(items, 210, 10, 6, 'c1')).toBeNull(); // another clip
    expect(seekTarget(items, 310, 10, 6, 'c1')).toBeNull(); // not recorded
    expect(seekTarget(items, 500, 500, 6, 'c1')).toBeNull();
  });

  it('follows the page of the latest item at the playhead', () => {
    const pages = [page('a', [early]), page('b', [late])];
    expect(pageAtTime(pages, 'c1', 500)).toBeNull();
    expect(pageAtTime(pages, 'c1', 5000)).toBe(0);
    expect(pageAtTime(pages, 'c1', 9500)).toBe(1);
    expect(hasMarks(pages, 'c1')).toBe(true);
    expect(hasMarks(pages, 'zz')).toBe(false);
  });
});
