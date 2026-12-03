import { describe, expect, it } from 'vitest';
import { memoryBackend } from '../store/backend';
import { readBackup, restoreBackup, writeBackup } from '../store/backup';
import { kindOf, type Notebook, type Page } from './types';

describe('notebook kind', () => {
  it('old records (no kind) are notebooks', () => {
    expect(kindOf({})).toBe('notebook');
    expect(kindOf({ kind: 'notebook' })).toBe('notebook');
    expect(kindOf({ kind: 'board' })).toBe('board');
    expect(kindOf({ kind: 'nonsense' as never })).toBe('notebook');
  });
  it('a whiteboard survives a backup round trip', async () => {
    const b = memoryBackend();
    const paper = { template: 'dots', color: 'dark' } as const;
    const nb: Notebook = { id: 'w1', title: 'Board', folderId: null, cover: { color: '#333' }, pageIds: ['wp'], paper, favorite: false, kind: 'board', createdAt: 1, updatedAt: 2 };
    const page: Page = { id: 'wp', notebookId: 'w1', w: 24000, h: 24000, paper, board: true, updatedAt: 2,
      items: [{ type: 'stroke', id: 's', tool: 'pen', color: '#fff', size: 2, pts: [12000, 12000, 0.5, 12100, 12050, 0.5] }] };
    await b.putMany('notebooks', [nb]);
    await b.putMany('pages', [page]);
    const empty = memoryBackend();
    await restoreBackup(empty, await readBackup(await writeBackup(b, {}, 1000)));
    expect(await empty.get('notebooks', 'w1')).toEqual(nb);
    expect(await empty.get('pages', 'wp')).toEqual(page);
  });
});
