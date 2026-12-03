import { describe, expect, it } from 'vitest';
import { erasable } from './eraser';
import { History } from './history';
import { eraseStroke } from './split';
import type { Item, Page, Stroke } from './types';

let n = 0;
const id = () => `p${n++}`;
/** Straight stroke along y = 0 with samples at x = 0, 10, ..., 100. */
const line = (extra: Partial<Stroke> = {}): Stroke => {
  const pts: number[] = [];
  for (let x = 0; x <= 100; x += 10) pts.push(x, 0, 0.5);
  return { type: 'stroke', id: 's', tool: 'pen', color: '#123456', size: 2, style: 'ball', pts, ...extra };
};
const xs = (s: Stroke) => s.pts.filter((_, i) => i % 3 === 0).map((v) => +v.toFixed(3));

describe('precise eraser', () => {
  it('splits a straight stroke in the middle into two strokes', () => {
    const s = line();
    const out = eraseStroke(s, 50, 0, 50, 0, 5, id)!;
    expect(out).toHaveLength(2);
    // Reach = 5 + half of the max width / 2 (ball, p 0.5: width 2 -> 0.5); segments under it are resampled every 2.5.
    expect(xs(out[0])).toEqual([0, 10, 20, 30, 40, 42.5]);
    expect(xs(out[1])).toEqual([57.5, 60, 70, 80, 90, 100]);
    for (const p of out) {
      expect(p.id).not.toBe(s.id);
      expect([p.tool, p.style, p.color, p.size]).toEqual([s.tool, s.style, s.color, s.size]);
    }
    expect(out[0].id).not.toBe(out[1].id);
    expect(s.pts).toHaveLength(33); // the original is untouched
  });

  it('erases an end', () => {
    const out = eraseStroke(line(), 100, 0, 100, 0, 5, id)!;
    expect(out).toHaveLength(1);
    expect(xs(out[0])).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 92.5]);
  });

  it('erases everything along the stroke', () => {
    expect(eraseStroke(line(), -5, 0, 105, 0, 5, id)).toEqual([]);
  });

  it('returns null when the eraser misses', () => {
    expect(eraseStroke(line(), 50, 40, 60, 40, 5, id)).toBeNull();
  });

  it('drops pieces shorter than 2 samples', () => {
    const s: Stroke = { ...line(), pts: [0, 0, 0.5, 10, 0, 0.5, 20, 0, 0.5] };
    // Eraser over x = 10 with a step larger than the gaps: one sample left on each side.
    const out = eraseStroke(s, 10, 0, 10, 0, 9.9, id)!;
    expect(out).toEqual([]);
  });

  it('highlighter-only filter and what precise mode touches', () => {
    const pen = line(), hl = line({ tool: 'highlighter' });
    const shape: Item = { type: 'shape', id: 'sh', shape: 'rect', x: 0, y: 0, w: 10, h: 10, rotation: 0, color: '#000', size: 1, fill: null };
    const tape: Item = { type: 'tape', id: 't', pts: [0, 0, 10, 0], size: 22, pattern: 'solid', color: '#f00', revealed: false };
    expect([pen, hl, shape, tape].map((it) => erasable(it, 'precise', 'all'))).toEqual([true, true, false, false]);
    expect([pen, hl, shape, tape].map((it) => erasable(it, 'precise', 'highlighter'))).toEqual([false, true, false, false]);
    expect([pen, hl, shape, tape].map((it) => erasable(it, 'stroke', 'highlighter'))).toEqual([false, true, false, false]);
    expect([pen, hl, shape, tape].map((it) => erasable(it, 'stroke', 'all'))).toEqual([true, true, true, true]);
  });

  it('one drag is one undo step that restores the original strokes exactly', () => {
    const a = line({ id: 'a' }), b = line({ id: 'b', pts: line().pts.map((v, i) => (i % 3 === 1 ? 30 : v)) });
    const page: Page = { id: 'pg', notebookId: 'nb', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items: [a, b], updatedAt: 0 };
    const h = new History([page]);
    const before = page.items.slice();
    // Two moves of the same drag, editing the page in place as the gesture does.
    for (const [x, y] of [[50, 0], [50, 30]]) {
      for (const it of page.items.slice()) {
        const pieces = it.type === 'stroke' ? eraseStroke(it, x, y, x, y, 5, id) : null;
        if (pieces) page.items.splice(page.items.indexOf(it), 1, ...pieces);
      }
    }
    expect(page.items).toHaveLength(4);
    h.commitItems(page.id, before, page.items);
    expect(h.canUndo).toBe(true);
    h.undo();
    expect(page.items).toEqual([a, b]);
    expect(page.items[0]).toBe(a); // the same objects
    expect(page.items[1]).toBe(b);
    expect(h.canUndo).toBe(false);
    h.redo();
    expect(page.items).toHaveLength(4);
  });
});
