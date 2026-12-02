import { describe, expect, it } from 'vitest';
import { History } from './history';
import type { Page, Stroke } from './types';

const st = (id: string): Stroke => ({ type: 'stroke', id, tool: 'pen', color: '#000', size: 2, pts: [0, 0, 0.5] });
const pg = (id: string): Page => ({
  id, notebookId: 'n', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items: [], updatedAt: 0,
});
const ids = (h: History, page = 'p') => h.page(page)!.items.map((s) => s.id);
const order = (h: History) => h.pages.map((p) => p.id);

describe('History', () => {
  it('add -> undo -> redo', () => {
    const h = new History([pg('p')]);
    h.add('p', st('a'));
    expect(ids(h)).toEqual(['a']);
    expect(h.undo()).not.toBeNull();
    expect(ids(h)).toEqual([]);
    expect(h.canRedo).toBe(true);
    expect(h.redo()).not.toBeNull();
    expect(ids(h)).toEqual(['a']);
  });

  it('erase -> undo restores original order', () => {
    const h = new History([pg('p')]);
    ['a', 'b', 'c', 'd', 'e'].forEach((id) => h.add('p', st(id)));
    h.erase('p', ['b', 'd']);
    expect(ids(h)).toEqual(['a', 'c', 'e']);
    h.undo();
    expect(ids(h)).toEqual(['a', 'b', 'c', 'd', 'e']);
    h.redo();
    expect(ids(h)).toEqual(['a', 'c', 'e']);
  });

  it('clear is a single undoable step', () => {
    const h = new History([pg('p')]);
    ['a', 'b'].forEach((id) => h.add('p', st(id)));
    h.clear('p');
    expect(ids(h)).toEqual([]);
    h.undo();
    expect(ids(h)).toEqual(['a', 'b']);
  });

  it('a new action clears redo', () => {
    const h = new History([pg('p')]);
    h.add('p', st('a'));
    h.undo();
    h.add('p', st('b'));
    expect(h.canRedo).toBe(false);
    expect(h.redo()).toBeNull();
    expect(ids(h)).toEqual(['b']);
  });

  it('undo/redo across two pages restores the right page', () => {
    const h = new History([pg('p'), pg('q')]);
    h.add('p', st('a'));
    h.add('q', st('b'));
    h.add('p', st('c'));
    expect(h.undo()!.pageIds).toEqual(['p']);
    expect(ids(h, 'p')).toEqual(['a']);
    expect(ids(h, 'q')).toEqual(['b']);
    expect(h.undo()!.pageIds).toEqual(['q']);
    expect(ids(h, 'q')).toEqual([]);
    expect(ids(h, 'p')).toEqual(['a']);
    h.redo();
    h.redo();
    expect(ids(h, 'p')).toEqual(['a', 'c']);
    expect(ids(h, 'q')).toEqual(['b']);
  });

  it('delete-page undo restores the page and its items at the same index', () => {
    const h = new History([pg('p'), pg('q'), pg('r')]);
    h.add('q', st('x'));
    const c = h.removePages([1])!;
    expect(c.removed.map((p) => p.id)).toEqual(['q']);
    expect(order(h)).toEqual(['p', 'r']);
    const u = h.undo()!;
    expect(u.added.map((p) => p.id)).toEqual(['q']);
    expect(order(h)).toEqual(['p', 'q', 'r']);
    expect(ids(h, 'q')).toEqual(['x']);
  });

  it('never removes the last page; move and multi-delete undo', () => {
    const h = new History([pg('p'), pg('q'), pg('r'), pg('s')]);
    expect(h.removePages([0, 1, 2, 3])).toBeNull();
    h.movePage(0, 2);
    expect(order(h)).toEqual(['q', 'r', 'p', 's']);
    h.removePages([3, 0]);
    expect(order(h)).toEqual(['r', 'p']);
    h.undo();
    expect(order(h)).toEqual(['q', 'r', 'p', 's']);
    h.undo();
    expect(order(h)).toEqual(['p', 'q', 'r', 's']);
  });

  it('paper change is undoable per page', () => {
    const h = new History([pg('p')]);
    h.setPaper('p', { template: 'grid', color: 'dark' });
    expect(h.page('p')!.paper.template).toBe('grid');
    h.undo();
    expect(h.page('p')!.paper).toEqual({ template: 'blank', color: 'white' });
  });
});
