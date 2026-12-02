import { describe, expect, it } from 'vitest';
import { DEFAULT_TOOLS, type Ctx } from './ctx';
import { History } from './history';
import { computeLayout } from './layout';
import type { Scene } from './scene';
import { Selection } from './selection';
import { DEFAULT_TEXT_STYLE, newTextItem, TextEdit } from './textedit';
import { rotateAbout, scaleAbout, transformItem, translate } from './transform';
import type { Page, TextItem } from './types';

const fake = new Proxy({ canvas: { width: 1, height: 1 } } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => undefined) }) as unknown as CanvasRenderingContext2D;
const text = (id: string, extra: Partial<TextItem> = {}): TextItem => ({ type: 'text', id, x: 100, y: 100, w: 200, rotation: 0, text: 'hello world', ...DEFAULT_TEXT_STYLE, ...extra });
const page = (items: TextItem[]): Page => ({ id: 'p1', notebookId: 'n', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items, updatedAt: 0 });

function setup(items: TextItem[]) {
  const pages = [page(items)];
  const history = new History(pages);
  const s = { base: fake, live: fake, pages: history.pages, layout: computeLayout(pages), view: { scale: 1, tx: 0, ty: 0 }, dpr: 1, width: 800, height: 600, hideIds: null, hidePage: -1, editId: null } as unknown as Scene;
  const c: Ctx = { s, history, liveEl: {} as HTMLCanvasElement, sel: null as unknown as Selection, changed: () => {}, scheduleRender: () => {}, renderRegion: () => {}, renderNow: () => {}, pen: () => ({ ...DEFAULT_TOOLS, tool: 'lasso', color: '#000', size: 2 }) };
  c.sel = new Selection(c);
  return { history, sel: c.sel, s, edit: new TextEdit(c), items: () => history.pages[0].items };
}

describe('text item transforms', () => {
  it('corner (uniform) scale changes font size and width together', () => {
    const t = transformItem(text('a'), scaleAbout(100, 100, 2, 2));
    expect(t.fontSize).toBe(32);
    expect(t.w).toBe(400);
    expect([t.x, t.y]).toEqual([100, 100]);
  });
  it('side (one-axis) scale changes the width only', () => {
    const t = transformItem(text('a'), scaleAbout(100, 100, 1.5, 1));
    expect(t.fontSize).toBe(16);
    expect(t.w).toBe(300);
  });
  it('rotation turns the box about its corner', () => {
    const t = transformItem(text('a'), rotateAbout(100, 100, Math.PI / 2));
    expect(t.rotation).toBeCloseTo(Math.PI / 2);
    expect(t.x).toBeCloseTo(100);
    expect(t.w).toBeCloseTo(200);
  });
  it('a transform through the selection is one undo step that restores exactly', () => {
    const a = text('a');
    const { sel, history, items } = setup([a]);
    sel.set('p1', ['a']);
    sel.commit(scaleAbout(100, 100, 2, 2));
    expect((items()[0] as TextItem).fontSize).toBe(32);
    history.undo();
    expect(items()[0]).toBe(a);
    sel.restyleText({ bold: true, color: '#d93025' });
    expect(items()[0]).toMatchObject({ bold: true, color: '#d93025' });
    history.undo();
    expect(items()[0]).toBe(a);
    sel.set('p1', ['a']);
    sel.commit(translate(5, 0));
    history.undo(); history.redo();
    expect((items()[0] as TextItem).x).toBe(105);
  });
});

describe('text editing sessions', () => {
  it('a new box is one undo step; an empty one is discarded', () => {
    const { edit, history, items, s } = setup([]);
    const t = newTextItem({ w: 595 }, 50, 60, DEFAULT_TEXT_STYLE);
    expect(t.w).toBe(260);
    edit.start('p1', t, true);
    expect(s.editId).toBe(t.id);
    edit.update({ text: '你好' });
    edit.update({ text: '你好 world', bold: true });
    edit.commit();
    expect(s.editId).toBeNull();
    expect(items()).toHaveLength(1);
    expect(items()[0]).toMatchObject({ text: '你好 world', bold: true });
    history.undo();
    expect(items()).toHaveLength(0);
    expect(history.canUndo).toBe(false);
    edit.start('p1', newTextItem({ w: 595 }, 50, 60, DEFAULT_TEXT_STYLE), true);
    edit.update({ text: '   ' });
    expect(edit.commit()).toBeNull();
    expect(items()).toHaveLength(0);
  });
  it('new boxes stop at the page edge', () => {
    expect(newTextItem({ w: 595 }, 500, 60, DEFAULT_TEXT_STYLE).w).toBeCloseTo(595 - 496);
  });
  it('editing an existing box replaces it; clearing it deletes it', () => {
    const a = text('a');
    const { edit, history, items } = setup([a]);
    edit.start('p1', a, false);
    edit.commit();
    expect(history.canUndo).toBe(false); // unchanged: no step
    edit.start('p1', a, false);
    edit.update({ text: 'changed', w: 120 });
    edit.commit();
    expect(items()[0]).toMatchObject({ id: 'a', text: 'changed', w: 120 });
    history.undo();
    expect(items()[0]).toBe(a);
    edit.start('p1', a, false);
    edit.update({ text: '' });
    edit.commit();
    expect(items()).toHaveLength(0);
    history.undo();
    expect(items()[0]).toBe(a);
  });
});
