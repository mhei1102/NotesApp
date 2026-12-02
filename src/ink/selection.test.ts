import { describe, expect, it } from 'vitest';
import { DEFAULT_TOOLS, type Ctx } from './ctx';
import { History } from './history';
import { computeLayout } from './layout';
import type { Scene } from './scene';
import { Selection } from './selection';
import { translate } from './transform';
import type { Item, Page, ShapeItem, Stroke } from './types';

/** Canvas context stand-in: every method is a no-op. */
const fakeCtx = new Proxy({ canvas: { width: 1, height: 1 } } as Record<string, unknown>, {
  get: (t, k) => (k in t ? t[k as string] : () => undefined),
}) as unknown as CanvasRenderingContext2D;

const stroke = (id: string, x = 10): Stroke => ({ type: 'stroke', id, tool: 'pen', color: '#000', size: 2, pts: [x, 10, 0.5, x + 20, 30, 0.5] });
const shape = (id: string): ShapeItem => ({ type: 'shape', id, shape: 'rect', x: 50, y: 50, w: 40, h: 20, rotation: 0, color: '#000', size: 2, fill: null });
const page = (id: string, items: Item[]): Page => ({ id, notebookId: 'n', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items, updatedAt: 0 });

function setup() {
  const pages = [page('p1', [stroke('a'), stroke('b', 100), shape('c')]), page('p2', [stroke('z')])];
  const history = new History(pages);
  const s = { base: fakeCtx, live: fakeCtx, pages: history.pages, layout: computeLayout(pages), view: { scale: 1, tx: 0, ty: 0 }, dpr: 1, width: 800, height: 600, hideIds: null, hidePage: -1 } as unknown as Scene;
  const c: Ctx = { s, history, liveEl: {} as HTMLCanvasElement, sel: null as unknown as Selection, changed: () => {}, scheduleRender: () => {}, renderRegion: () => {}, renderNow: () => {}, pen: () => ({ ...DEFAULT_TOOLS, tool: 'lasso', color: '#000', size: 2 }) };
  const sel = new Selection(c);
  c.sel = sel;
  const ids = (i = 0) => history.pages[i].items.map((it) => it.id);
  /** Undo then redo, checking the page lists match before/after. */
  const roundTrip = (before: string[][], after: string[][]) => {
    const now = () => [ids(0), ids(1)];
    expect(now()).toEqual(after);
    history.undo(); expect(now()).toEqual(before);
    history.redo(); expect(now()).toEqual(after);
  };
  return { history, sel, ids, roundTrip, pages: history.pages };
}

describe('selection actions are single undo steps', () => {
  it('transform (move) undo/redo', () => {
    const { sel, history, pages } = setup();
    const a0 = pages[0].items[0];
    sel.set('p1', ['a', 'c']);
    sel.commit(translate(5, 5));
    expect((pages[0].items[0] as Stroke).pts[0]).toBe(15);
    expect((pages[0].items[2] as ShapeItem).x).toBe(55);
    history.undo();
    expect(pages[0].items[0]).toBe(a0);
    history.redo();
    expect((pages[0].items[0] as Stroke).pts[0]).toBe(15);
  });
  it('delete', () => {
    const { sel, roundTrip } = setup();
    sel.set('p1', ['b']); sel.remove();
    roundTrip([['a', 'b', 'c'], ['z']], [['a', 'c'], ['z']]);
    expect(sel.active).toBe(false);
  });
  it('copy + paste selects the pasted copies', () => {
    const { sel, ids, roundTrip } = setup();
    sel.set('p1', ['a']); sel.copy();
    sel.paste(1, 300, 300);
    const pasted = ids(1)[1];
    expect(pasted).not.toBe('a');
    expect([...sel.ids]).toEqual([pasted]);
    roundTrip([['a', 'b', 'c'], ['z']], [['a', 'b', 'c'], ['z', pasted]]);
  });
  it('recolour', () => {
    const { sel, history, pages } = setup();
    sel.set('p1', ['a', 'c']); sel.recolor('#d93025');
    expect(pages[0].items.map((it) => (it as Stroke).color)).toEqual(['#d93025', '#000', '#d93025']);
    history.undo();
    expect(pages[0].items.map((it) => (it as Stroke).color)).toEqual(['#000', '#000', '#000']);
    history.redo();
    expect((pages[0].items[2] as ShapeItem).color).toBe('#d93025');
  });
  it('fill toggle', () => {
    const { sel, history, pages } = setup();
    sel.set('p1', ['a', 'c']); sel.toggleFill();
    expect((pages[0].items[2] as ShapeItem).fill).toBe('#000');
    sel.toggleFill();
    expect((pages[0].items[2] as ShapeItem).fill).toBeNull();
    history.undo();
    expect((pages[0].items[2] as ShapeItem).fill).toBe('#000');
  });
  it('bring to front / send to back', () => {
    const { sel, roundTrip, history } = setup();
    sel.set('p1', ['a']); sel.toFront();
    roundTrip([['a', 'b', 'c'], ['z']], [['b', 'c', 'a'], ['z']]);
    history.undo();
    sel.set('p1', ['c']); sel.toBack();
    roundTrip([['a', 'b', 'c'], ['z']], [['c', 'a', 'b'], ['z']]);
  });
  it('duplicate', () => {
    const { sel, ids, roundTrip } = setup();
    sel.set('p1', ['b']); sel.duplicate();
    const copy = ids(0)[3];
    roundTrip([['a', 'b', 'c'], ['z']], [['a', 'b', 'c', copy], ['z']]);
  });
  it('moving the centre onto another page transfers the items', () => {
    const { sel, roundTrip, pages } = setup();
    sel.set('p1', ['a']);
    sel.commit(translate(0, 842 + 16 + 100)); // page 2 starts 16 units below page 1
    expect(sel.pageId).toBe('p2');
    expect((pages[1].items[1] as Stroke).pts[1]).toBeCloseTo(110);
    roundTrip([['a', 'b', 'c'], ['z']], [['b', 'c'], ['z', 'a']]);
  });
});
