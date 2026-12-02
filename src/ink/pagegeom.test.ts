import { describe, expect, it } from 'vitest';
import type { Item, Page } from '../model/types';
import { History } from './history';
import { resizedPage, stateOf, turnedPage, turnPoint, type PageState } from './pagegeom';

const items: Item[] = [
  { type: 'stroke', id: 's', tool: 'pen', color: '#111', size: 2, pts: [10, 20, 0.5, 30, 45, 0.7, 50, 60, 1] },
  { type: 'shape', id: 'r', shape: 'rect', x: 40, y: 50, w: 120, h: 60, rotation: 0.3, color: '#00f', size: 2, fill: null },
  { type: 'shape', id: 'a', shape: 'arrow', x: 100, y: 100, w: -40, h: 70, rotation: 0, color: '#00f', size: 2, fill: null },
  { type: 'text', id: 't', x: 200, y: 300, w: 150, rotation: -2.5, text: 'Hi', font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null },
  { type: 'image', id: 'i', assetId: 'a', x: 5, y: 400, w: 200, h: 100, rotation: 3, crop: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 } },
  { type: 'tape', id: 'p', pts: [0, 10, 300, 10, 310, 200], size: 20, pattern: 'grid', color: '#f00', revealed: true },
];
const page: PageState = { w: 595, h: 842, paper: { template: 'ruled', color: 'white', pdf: { assetId: 'x', pageIndex: 0 } }, items };

function expectClose(a: unknown, b: unknown, path = ''): void {
  if (typeof a === 'number' && typeof b === 'number') { expect(Math.abs(a - b), path).toBeLessThan(1e-6); return; }
  if (a && typeof a === 'object' && b && typeof b === 'object') {
    expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
    for (const k of Object.keys(a)) expectClose((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
    return;
  }
  expect(a, path).toEqual(b);
}

describe('turning a page', () => {
  it('right: (x, y) -> (h - y, x); left is its inverse', () => {
    expect(turnPoint('right', 595, 842, 10, 20)).toEqual([822, 10]);
    const [x, y] = turnPoint('right', 595, 842, 10, 20);
    expect(turnPoint('left', 842, 595, x, y)).toEqual([10, 20]);
  });

  it('swaps the size, turns the background and moves every item type', () => {
    const r = turnedPage(page, 'right');
    expect([r.w, r.h]).toEqual([842, 595]);
    expect(r.paper.rotation).toBe(90);
    const s = r.items[0] as Extract<Item, { type: 'stroke' }>;
    expect(s.pts.slice(0, 3)).toEqual([822, 10, 0.5]); // pressure untouched
    const rect = r.items[1] as Extract<Item, { type: 'shape' }>;
    expect(rect.w).toBe(120);
    expect(rect.x + rect.w / 2).toBeCloseTo(842 - 80);
    expect(rect.y + rect.h / 2).toBeCloseTo(100);
    expect(rect.rotation).toBeCloseTo(0.3 + Math.PI / 2);
    expect((r.items[4] as Extract<Item, { type: 'image' }>).crop).toEqual({ x: 0.1, y: 0.2, w: 0.5, h: 0.6 });
    expect(turnedPage(turnedPage(page, 'left'), 'left').paper.rotation).toBe(180);
  });

  it('four turns either way give back the original within 1e-6; right then left too', () => {
    for (const dir of ['right', 'left'] as const) {
      let p = page;
      for (let k = 0; k < 4; k++) p = turnedPage(p, dir);
      expectClose(p, page);
    }
    expectClose(turnedPage(turnedPage(page, 'right'), 'left'), page);
  });

  it('is one undo step and relayouts', () => {
    const pg: Page = { id: 'p', notebookId: 'n', updatedAt: 0, ...structuredClone(page) };
    const h = new History([pg]);
    const c = h.setPageStates([{ pageId: 'p', state: turnedPage(stateOf(pg), 'right') }]);
    expect(c?.structure).toBe(true);
    expect([pg.w, pg.h]).toEqual([842, 595]);
    h.undo();
    expectClose(stateOf(pg), page);
    h.redo();
    expect(pg.paper.rotation).toBe(90);
  });
});

describe('changing the page size', () => {
  it('keeps item coordinates from the top-left (nothing scaled)', () => {
    const r = resizedPage(page, 842, 1191);
    expect([r.w, r.h]).toEqual([842, 1191]);
    expect(r.items).toEqual(page.items);
    expect(r.paper).toEqual(page.paper);
    const h = new History([{ id: 'p', notebookId: 'n', updatedAt: 0, ...structuredClone(page) }]);
    expect(h.setPageStates([{ pageId: 'p', state: { ...resizedPage(stateOf(h.pages[0]), 420, 595) } }])?.structure).toBe(true);
    expect(h.pages[0].items).toEqual(page.items);
    h.undo();
    expect(h.pages[0].w).toBe(595);
  });
});
