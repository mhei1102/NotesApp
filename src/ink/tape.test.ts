import { describe, expect, it } from 'vitest';
import { History } from './history';
import { chordDeviation, setAllTapes, STRAIGHT_TOL, tapeBox, tapeHit, tapePath, toggleTape, topTape } from './tapemath';
import { transformItem, translate } from './transform';
import type { Page, TapeItem } from './types';

const tape = (id: string, pts: number[], revealed = false): TapeItem => ({ type: 'tape', id, pts, size: 22, pattern: 'stripes', color: '#f2a65a', revealed });
const page = (items: Page['items']): Page => ({ id: 'pg', notebookId: 'nb', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items, updatedAt: 0 });

describe('tape', () => {
  it('straightens a path that deviates less than 6 units from straight', () => {
    const wobble = (amp: number) => { const p: number[] = []; for (let x = 0; x <= 200; x += 5) p.push(x, 100 + Math.sin((x / 200) * Math.PI * 2) * amp); return p; };
    expect(STRAIGHT_TOL).toBe(6);
    const nearly = wobble(5.5);
    expect(chordDeviation(nearly)).toBeLessThan(6);
    expect(tapePath(nearly)).toEqual([0, nearly[1], 200, nearly[nearly.length - 1]]);
    const curvy = wobble(6.5);
    expect(chordDeviation(curvy)).toBeGreaterThan(6);
    const p = tapePath(curvy);
    expect(p.length).toBeGreaterThan(4);
    expect([p[0], p[1]]).toEqual([curvy[0], curvy[1]]); // ends kept
    expect([p[p.length - 2], p[p.length - 1]]).toEqual([curvy[curvy.length - 2], curvy[curvy.length - 1]]);
  });

  it('hit-tests the band', () => {
    const t = tape('t', [0, 0, 100, 0]);
    expect(tapeHit(t, 50, 10, 50, 10, 0)).toBe(true); // inside (half-width 11)
    expect(tapeHit(t, 50, 12, 50, 12, 0)).toBe(false);
    expect(tapeHit(t, 50, 12, 50, 12, 2)).toBe(true);
    expect(tapeHit(t, 120, 0, 120, 0, 4)).toBe(false);
    expect(tapeBox(t)).toEqual({ x0: -11, y0: -11, x1: 111, y1: 11 });
    const items = [tape('a', [0, 0, 100, 0]), tape('b', [0, 5, 100, 5])];
    expect(topTape(items, 50, 3, 1)?.id).toBe('b');
    expect(topTape(items, 50, 60, 1)).toBeNull();
  });

  it('toggling and cover-all/reveal-all do not create history', () => {
    const a = tape('a', [0, 0, 100, 0]), b = tape('b', [0, 50, 100, 50], true);
    const p = page([a, b]);
    const h = new History([p]);
    expect(toggleTape(p, 'a')).toBe(true);
    expect(a.revealed).toBe(true);
    expect(h.canUndo).toBe(false);
    expect(setAllTapes(p, false)).toBe(true);
    expect([a.revealed, b.revealed]).toEqual([false, false]);
    expect(setAllTapes(p, false)).toBe(false); // nothing to change
    expect(setAllTapes(p, true)).toBe(true);
    expect([a.revealed, b.revealed]).toEqual([true, true]);
    expect(h.canUndo).toBe(false);
    expect(toggleTape(p, 'missing')).toBe(false);
  });

  it('reveal state survives undo/redo of the tape being added', () => {
    const p = page([]);
    const h = new History([p]);
    const t = tape('t', [0, 0, 50, 0]);
    h.add(p.id, t);
    toggleTape(p, 't');
    h.undo();
    expect(p.items).toEqual([]);
    h.redo();
    expect(p.items[0]).toBe(t);
    expect(t.revealed).toBe(true);
  });

  it('moves and scales with the selection', () => {
    const t = transformItem(tape('t', [0, 0, 10, 0]), translate(5, 7));
    expect(t.pts).toEqual([5, 7, 15, 7]);
    expect(t.size).toBe(22);
  });
});
