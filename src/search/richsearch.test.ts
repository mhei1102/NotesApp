import { describe, expect, it } from 'vitest';
import type { Notebook, Page } from '../model/types';
import { newNote } from '../ink/notes';
import { newTable, setCell } from '../ink/tables';
import { hitRectsOnPage, libraryDocs, search } from './index';
import { itemBox } from '../ink';
import type { Item } from '../model/types';

const rect = (it: Item) => { const b = itemBox(it); return { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }; };

const st = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null } as const;
const paper = { template: 'blank', color: 'white' } as const;
const note = { ...newNote(100, 100, '#fde68a', 'square', st), text: 'Rotator cuff 肩袖' };
const table = setCell(setCell(newTable(2, 2, 20, 300, st), 0, 0, { text: 'Muscle' }), 1, 1, { text: 'Supraspinatus 岡上肌' });
const nb: Notebook = { id: 'n', title: 'T', folderId: null, cover: { color: '#000' }, pageIds: ['p'], paper, favorite: false, createdAt: 0, updatedAt: 0 };
const page: Page = { id: 'p', notebookId: 'n', w: 595, h: 842, paper, items: [note, table], updatedAt: 0 };

describe('search in notes and tables', () => {
  const docs = libraryDocs([], [nb], () => page, () => undefined);
  it('indexes sticky note text and table cells', () => {
    expect(search(docs, 'cuff').map((h) => h.doc.itemId)).toEqual([note.id]);
    expect(search(docs, '岡上').length).toBe(1);
    expect(search(docs, 'muscle').length).toBe(1);
  });
  it('highlights the matching item on the page', () => {
    const r = hitRectsOnPage(search(docs, 'supraspinatus')[0], page, rect);
    expect(r).toEqual([rect(table)]);
  });
});
