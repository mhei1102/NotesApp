import { describe, expect, it } from 'vitest';
import type { Folder, Notebook, Page } from '../model/types';
import { groupByNotebook, hitRectsOnPage, libraryDocs, notebookDocs, search } from './index';
import { boxToPage, hitRects, itemBox, joinItems, userToPage, type PdfPageText, type PdfTextRecord } from './pdfrects';
import { findAll, snippet } from './text';

const paper = { template: 'blank', color: 'white' } as const;
const textItem = (id: string, text: string) => ({
  type: 'text' as const, id, x: 10, y: 20, w: 100, rotation: 0, text, font: 'sans' as const, fontSize: 16,
  color: '#000', bold: false, italic: false, align: 'left' as const, bg: null,
});

const pdfPage: PdfPageText = {
  ...joinItems([
    { str: 'Rotator cuff', box: [100, 700, 160, 712], eol: true },
    { str: '肩袖肌群', box: [100, 680, 140, 690], eol: false },
  ]),
  view: [0, 0, 612, 792], rotate: 0,
};
const rec: PdfTextRecord = { id: 'pdf1', v: 1, pages: [pdfPage], done: true };

const nb: Notebook = {
  id: 'n1', title: 'Shoulder 肩膊', folderId: null, cover: { color: '#000' }, pageIds: ['p1', 'p2'], paper, favorite: false,
  createdAt: 0, updatedAt: 0, outline: [{ id: 'o', title: 'Cuff overview', pageId: 'p2' }, { id: 'x', title: 'cuff dead', pageId: 'gone' }],
};
const p1: Page = { id: 'p1', notebookId: 'n1', w: 595, h: 842, paper, items: [textItem('t1', 'The rotator CUFF has 4 muscles\n肩袖')], bookmarked: true, bookmarkName: 'Cuff test', updatedAt: 0 };
const p2: Page = { id: 'p2', notebookId: 'n1', w: 612, h: 792, paper: { ...paper, pdf: { assetId: 'pdf1', pageIndex: 0 } }, items: [], updatedAt: 0 };
const folder: Folder = { id: 'f', name: 'Cuff folder', parentId: null, createdAt: 0, updatedAt: 0 };
const pages = new Map([[p1.id, p1], [p2.id, p2]]);

describe('search text', () => {
  it('finds case-insensitive and CJK substrings', () => {
    expect(findAll('Rotator CUFF cuff', 'cuff')).toEqual([8, 13]);
    expect(findAll('肩袖肌群同肩袖', '肩袖')).toEqual([0, 5]);
    expect(findAll('abc', '  ')).toEqual([]);
  });

  it('makes one-line snippets with ellipses', () => {
    const t = 'a'.repeat(40) + 'MATCH\nnext line' + 'b'.repeat(40);
    const s = snippet(t, 40, 5, 10);
    expect(s).toEqual({ before: '…aaaaaaaaaa', match: 'MATCH', after: ' next line…' });
    expect(snippet('short match', 6, 5)).toEqual({ before: 'short ', match: 'match', after: '' });
  });
});

describe('search index', () => {
  const docs = libraryDocs([folder], [nb], (id) => pages.get(id), (id) => (id === 'pdf1' ? rec : undefined));

  it('indexes folders, titles, text boxes, bookmarks, outline and PDF text (not handwriting)', () => {
    expect(docs.map((d) => d.kind)).toEqual(['folder', 'title', 'bookmark', 'text', 'pdf', 'outline']);
    const kinds = search(docs, 'cuff').map((h) => h.doc.kind);
    expect(kinds).toEqual(['folder', 'bookmark', 'text', 'pdf', 'outline']);
    expect(search(docs, '肩袖').map((h) => h.doc.kind)).toEqual(['text', 'pdf']);
    expect(search(docs, '肩膊').map((h) => h.doc.kind)).toEqual(['title']);
  });

  it('groups content hits by notebook', () => {
    const g = groupByNotebook(search(docs, 'cuff'));
    expect(g).toHaveLength(1);
    expect(g[0].hits.map((h) => h.doc.pageId)).toEqual(['p1', 'p1', 'p2', 'p2']);
  });

  it('caps results', () => {
    const many = notebookDocs(nb, [{ ...p1, items: Array.from({ length: 300 }, (_, i) => textItem(`t${i}`, 'x x')) }], () => undefined);
    expect(search(many, 'x')).toHaveLength(200);
    expect(search(many, 'x', 5)).toHaveLength(5);
  });

  it('maps hits to highlight rectangles', () => {
    const hit = search(notebookDocs(nb, [p2], () => rec), 'cuff')[0];
    const [r] = hitRectsOnPage(hit, p2, () => ({ x: 0, y: 0, w: 0, h: 0 }));
    // "cuff" = characters 8..12 of the 12-character run spanning x 100..160
    expect(r.x).toBeCloseTo(140);
    expect(r.w).toBeCloseTo(20);
    expect(r.y).toBeCloseTo(792 - 712);
    const t = search(notebookDocs(nb, [p1], () => undefined), '4 muscles')[0];
    expect(hitRectsOnPage(t, p1, () => ({ x: 10, y: 20, w: 100, h: 40 }))).toEqual([{ x: 10, y: 20, w: 100, h: 40 }]);
  });
});

describe('pdf rects', () => {
  const view = [0, 0, 600, 800];
  it('maps user space to page units for every /Rotate', () => {
    expect(userToPage(10, 20, view, 0)).toEqual([10, 780]);
    expect(userToPage(10, 20, view, 90)).toEqual([20, 10]);
    expect(userToPage(10, 20, view, 180)).toEqual([590, 20]);
    expect(userToPage(10, 20, view, 270)).toEqual([780, 590]);
    expect(userToPage(10, 20, [50, 50, 650, 850], 0)).toEqual([-40, 830]);
  });

  it('normalises rotated boxes and scales to the page size', () => {
    expect(boxToPage([10, 20, 30, 25], view, 90)).toEqual({ x: 20, y: 10, w: 5, h: 20 });
    // rotated page shown 400 wide (displayed width 800): half scale
    const page: PdfPageText = { text: 'abcd', items: [{ s: 0, e: 4, r: [100, 200, 140, 210] }], view, rotate: 90 };
    expect(hitRects(page, 1, 3, 400)).toEqual([{ x: 100, y: 55, w: 5, h: 10 }]);
  });

  it('builds item boxes from the text matrix', () => {
    expect(itemBox([12, 0, 0, 12, 50, 100], 30, 12)).toEqual([50, 100 - 12 * 0.22, 80, 100 + 12 * 0.88]);
  });
});
