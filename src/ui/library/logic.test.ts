import { describe, expect, it } from 'vitest';
import type { Folder, Notebook } from '../../model/types';
import {
  compareEntries, entryKey, liveRecents, pushRecent, quickNoteTitle, readSort, selectReducer, sortEntries, splitKeys,
  EMPTY_SELECTION,
} from './logic';

const f = (id: string, name: string, created: number, updated: number): Folder => ({ id, name, parentId: null, createdAt: created, updatedAt: updated });
const n = (id: string, title: string, created: number, updated: number, extra: Partial<Notebook> = {}): Notebook => ({
  id, title, folderId: null, cover: { color: '#000' }, pageIds: [], paper: { template: 'blank', color: 'white' }, favorite: false,
  createdAt: created, updatedAt: updated, ...extra,
});

const folders = [f('a', 'Zeta', 5, 50), f('b', 'Alpha', 1, 10)];
const notebooks = [n('x', 'Note 10', 3, 30), n('y', 'Note 2', 4, 60), n('z', 'beta', 2, 20)];
const keys = (s: Parameters<typeof compareEntries>[0]) => sortEntries(folders, notebooks, s).map(entryKey);

describe('library sort', () => {
  it('last edited, newest first and reversed', () => {
    expect(keys({ key: 'edited', asc: false })).toEqual(['n:y', 'f:a', 'n:x', 'n:z', 'f:b']);
    expect(keys({ key: 'edited', asc: true })).toEqual(['f:b', 'n:z', 'n:x', 'f:a', 'n:y']);
  });
  it('created', () => {
    expect(keys({ key: 'created', asc: true })).toEqual(['f:b', 'n:z', 'n:x', 'n:y', 'f:a']);
  });
  it('title uses natural number order and ignores case', () => {
    expect(keys({ key: 'title', asc: true })).toEqual(['f:b', 'n:z', 'n:y', 'n:x', 'f:a']);
    expect(keys({ key: 'title', asc: false })).toEqual(['f:a', 'n:x', 'n:y', 'n:z', 'f:b']);
  });
  it('type puts folders first (descending: notebooks first), each group A→Z', () => {
    expect(keys({ key: 'type', asc: true })).toEqual(['f:b', 'f:a', 'n:z', 'n:y', 'n:x']);
    expect(keys({ key: 'type', asc: false })).toEqual(['n:z', 'n:y', 'n:x', 'f:b', 'f:a']);
  });
  it('reads old and new stored values', () => {
    expect(readSort('title')).toEqual({ key: 'title', asc: true });
    expect(readSort('recent')).toEqual({ key: 'edited', asc: false });
    expect(readSort({ key: 'created', asc: true })).toEqual({ key: 'created', asc: true });
    expect(readSort({ key: 'bogus' })).toEqual({ key: 'edited', asc: false });
  });
});

describe('multi-select reducer', () => {
  const order = ['f:a', 'n:x', 'n:y', 'n:z'];
  it('toggles and sets the anchor', () => {
    let s = selectReducer(EMPTY_SELECTION, { t: 'toggle', key: 'n:x' });
    expect([...s.keys]).toEqual(['n:x']);
    s = selectReducer(s, { t: 'toggle', key: 'n:x' });
    expect(s.keys.size).toBe(0);
    expect(s.anchor).toBe('n:x');
  });
  it('range-selects from the anchor either way and keeps earlier picks', () => {
    let s = selectReducer(EMPTY_SELECTION, { t: 'toggle', key: 'n:z' });
    s = selectReducer(s, { t: 'range', key: 'n:x', order });
    expect([...s.keys].sort()).toEqual(['n:x', 'n:y', 'n:z']);
    s = selectReducer(selectReducer(EMPTY_SELECTION, { t: 'toggle', key: 'f:a' }), { t: 'range', key: 'n:y', order });
    expect([...s.keys].sort()).toEqual(['f:a', 'n:x', 'n:y']);
  });
  it('range without anchor selects just the item; all and clear', () => {
    const s = selectReducer(EMPTY_SELECTION, { t: 'range', key: 'n:y', order });
    expect([...s.keys]).toEqual(['n:y']);
    expect(selectReducer(s, { t: 'all', order }).keys.size).toBe(4);
    expect(selectReducer(s, { t: 'clear' }).keys.size).toBe(0);
  });
  it('splits keys into folders and notebooks', () => {
    expect(splitKeys(['f:a', 'n:x', 'n:y'])).toEqual({ folders: ['a'], notebooks: ['x', 'y'] });
  });
});

describe('quick note and recents', () => {
  it('titles a quick note with the local date and time', () => {
    expect(quickNoteTitle(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05 09:07');
  });
  it('caps recents at 5 and dedupes, newest first', () => {
    let l: string[] = [];
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) l = pushRecent(l, id);
    expect(l).toEqual(['f', 'e', 'd', 'c', 'b']);
    expect(pushRecent(l, 'c')).toEqual(['c', 'f', 'e', 'd', 'b']);
  });
  it('drops trashed and missing notebooks', () => {
    const list = ['y', 'gone', 'x', 'z'];
    const ns = [notebooks[0], { ...notebooks[1], trashedAt: 1 }, notebooks[2]];
    expect(liveRecents(list, ns).map((x) => x.id)).toEqual(['x', 'z']);
  });
});
