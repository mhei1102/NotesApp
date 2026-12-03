/** Long mixed session: undo everything = start, redo everything = end; history stays bounded. */
import { describe, expect, it } from 'vitest';
import { History, HISTORY_LIMIT } from './history';
import type { Item, Page } from './types';

const paper = { template: 'blank', color: 'white' } as const;
const pg = (id: string): Page => ({ id, notebookId: 'n', w: 595, h: 842, paper: { ...paper }, items: [], updatedAt: 0 });
const style = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null } as const;
const make = (k: number): Item => {
  const id = `i${k}`;
  switch (k % 8) {
    case 0: return { type: 'stroke', id, tool: 'pencil', style: 'hard', color: '#333', size: 2, pts: [k, k, 0.5, k + 9, k + 3, 0.6] };
    case 1: return { type: 'shape', id, shape: 'star', x: k, y: 2, w: 30, h: 30, rotation: 0, color: '#c00', size: 2 } as Item;
    case 2: return { type: 'text', id, x: 10, y: k, w: 100, rotation: 0, text: 't', ...style, rich: { paras: [{ runs: [{ text: 't', b: true }], list: 'check', checked: false }] } } as Item;
    case 3: return { type: 'note', id, x: 5, y: k, w: 100, h: 100, rotation: 0, color: '#fde68a', shape: 'square', collapsed: false, text: '', style, ink: [] } as Item;
    case 4: return { type: 'table', id, x: 5, y: k, rotation: 0, cols: [40], rows: [20], header: false, banded: false, borderColor: '#888', borderWidth: 1, style, cells: [[{ text: 'c' }]] } as Item;
    case 5: return { type: 'textmark', id, kind: 'underline', color: '#00f', rects: [{ x: 1, y: k, w: 9, h: 2 }], text: 'w' };
    case 6: return { type: 'tape', id, pts: [0, k, 50, k], size: 10, pattern: 'grid', color: '#999', revealed: false };
    default: return { type: 'image', id, assetId: 'a', x: 0, y: k, w: 10, h: 10, rotation: 0, crop: null, link: { kind: 'url', url: 'https://x.y' } };
  }
};
const snap = (h: History) => JSON.parse(JSON.stringify(h.pages));

describe('long mixed undo/redo session', () => {
  it('70 commands of every kind undo to the start and redo to the end', () => {
    const h = new History([pg('a'), pg('b')]);
    const start = snap(h);
    let k = 0, cmds = 0;
    const run = (c: unknown) => { if (c) cmds++; };
    for (let round = 0; round < 7; round++) {
      const p = h.pages[round % h.pages.length].id;
      run(h.add(p, make(k++)));
      run(h.add(p, make(k++)));
      run(h.setItems([{ pageId: p, items: h.page(p)!.items.map((it) => ('x' in it ? { ...it, x: it.x + 5 } : it)) }]));
      run(h.erase(p, [h.page(p)!.items[0].id]));
      run(h.insertPages([{ page: pg(`new${round}`), index: 1 }]));
      run(h.setPaper(p, { template: 'grid', color: 'cream', rotation: 90 }));
      run(h.setPageStates([{ pageId: p, state: { w: 842, h: 595, paper: { ...paper, rotation: 270 }, items: h.page(p)!.items.slice() } }]));
      run(h.movePage(0, h.pages.length - 1));
      run(h.removePages([1]));
      const q = h.pages[0].id;
      run(h.commitItems(q, h.page(q)!.items.slice(), [...h.page(q)!.items, make(k++)]));
    }
    expect(cmds).toBeGreaterThanOrEqual(60);
    const end = snap(h);
    while (h.canUndo) h.undo();
    expect(snap(h)).toEqual(start);
    while (h.canRedo) h.redo();
    expect(snap(h)).toEqual(end);
  });

  it('keeps at most HISTORY_LIMIT steps and depth still grows per step', () => {
    const h = new History([pg('a')]);
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h.add('a', make(i * 8));
    const d = h.depth;
    h.add('a', make(9999 * 8));
    expect(h.depth).toBe(d + 1);
    let n = 0;
    while (h.canUndo) { h.undo(); n++; }
    expect(n).toBe(HISTORY_LIMIT);
  });
});
