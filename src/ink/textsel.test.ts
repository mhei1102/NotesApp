import { describe, expect, it } from 'vitest';
import type { PdfPageText } from '../search/pdfrects';
import { History } from './history';
import { topMark, textmarkHit } from './textmark';
import { dragRange, glyphAt, handles, lineAt, moveEnd, pageGlyphs, rangeRects, rangeText, wordAt } from './textsel';
import type { Page, TextMarkItem } from './types';

// Two lines on a 200×100 PDF page: "hello world" (y 80..90 in PDF space) and "肌肉 ok" (y 60..70).
const L1 = 'hello world', L2 = '肌肉 ok';
const t: PdfPageText = {
  text: `${L1}\n${L2}`, view: [0, 0, 200, 100], rotate: 0,
  items: [{ s: 0, e: 11, r: [0, 80, 110, 90] }, { s: 12, e: 17, r: [0, 60, 50, 70] }],
};
const page: Page = { id: 'p', notebookId: 'n', w: 200, h: 100, paper: { template: 'blank', color: 'white', pdf: { assetId: 'A', pageIndex: 0 } }, items: [], updatedAt: 0 };
const g = pageGlyphs(t, page);

describe('PDF text selection', () => {
  it('lays out glyphs per character on two lines', () => {
    expect(g.glyphs).toHaveLength(16);
    expect(g.glyphs[0]).toMatchObject({ i: 0, x: 0, y: 10, w: 10, h: 10, line: 0 });
    expect(g.glyphs[11]).toMatchObject({ i: 12, line: 1, y: 30 });
    expect(glyphAt(g, 15, 15)).toBe(1);
    expect(glyphAt(g, 150, 50)).toBe(-1);
    expect(glyphAt(g, 113, 15, 5)).toBe(10);
  });
  it('words: Latin runs, one CJK character at a time', () => {
    expect(wordAt(t.text, 7)).toEqual({ a: 6, b: 10 });
    expect(wordAt(t.text, 12)).toEqual({ a: 12, b: 12 });
    expect(wordAt(t.text, 5)).toEqual({ a: 5, b: 5 });
  });
  it('line, drag by words, text and one rect per line', () => {
    expect(rangeText(g, lineAt(g, 12))).toBe(L2);
    const r = dragRange(g, 2, 12); // from "l" to "肉" → whole words, across lines
    expect(r).toEqual({ a: 0, b: 13 });
    expect(rangeText(g, r)).toBe(`${L1}\n肌肉`);
    const rects = rangeRects(g, r);
    expect(rects).toEqual([{ x: 0, y: 10, w: 110, h: 10 }, { x: 0, y: 30, w: 20, h: 10 }]);
    expect(handles(rects)).toEqual([[0, 10, 10], [20, 40, 10]]);
  });
  it('handles move per character and swap when crossing', () => {
    const r = { a: 6, b: 10 };
    expect(moveEnd(g, r, 'b', 8)).toEqual({ range: { a: 6, b: 8 }, end: 'b' });
    expect(moveEnd(g, r, 'b', 2)).toEqual({ range: { a: 2, b: 6 }, end: 'a' });
    expect(moveEnd(g, r, 'a', 0)).toEqual({ range: { a: 0, b: 10 }, end: 'a' });
  });
});

describe('text marks', () => {
  const m = (id: string, x: number): TextMarkItem => ({ type: 'textmark', id, kind: 'highlight', color: '#ff0', rects: [{ x, y: 10, w: 50, h: 10 }], text: 'x' });
  it('hit-tests rects and segments', () => {
    const a = m('a', 0);
    expect(textmarkHit(a, 25, 15, 25, 15, 0)).toBe(true);
    expect(textmarkHit(a, 25, 0, 25, 40, 0)).toBe(true); // eraser stroke crossing it
    expect(textmarkHit(a, 70, 0, 70, 40, 2)).toBe(false);
  });
  it('picks the top-most mark', () => {
    expect(topMark([m('a', 0), m('b', 20)], 30, 15, 0)?.id).toBe('b');
    expect(topMark([m('a', 0)], 100, 15, 4)).toBeNull();
  });
  it('remove-all-tape style edits and a dropped pen dot are undoable / forgotten', () => {
    const h = new History([{ ...page, items: [] }]);
    h.add('p', m('a', 0));
    h.add('p', { type: 'stroke', id: 'dot', tool: 'pen', color: '#000', size: 2, pts: [0, 0, 0.5] });
    expect(h.depth).toBe(2);
    h.dropLast();
    expect(h.depth).toBe(1);
    expect(h.page('p')!.items.map((i) => i.id)).toEqual(['a']);
    expect(h.canRedo).toBe(false);
  });
});
