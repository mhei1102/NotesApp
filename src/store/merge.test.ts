import { describe, expect, it } from 'vitest';
import { applyMerge, mergeRecords, orphanPages, type Stamped } from './merge';

type R = Stamped & { v: string };
const r = (id: string, updatedAt: number, v = id, deletedAt?: number): R =>
  deletedAt === undefined ? { id, updatedAt, v } : { id, updatedAt, v, deletedAt };

const merged = (local: R[], incoming: R[]) => {
  const m = mergeRecords(local, incoming);
  return applyMerge(local, m.writes).sort((a, b) => a.id.localeCompare(b.id));
};

describe('mergeRecords', () => {
  it('takes new ids', () => {
    const m = mergeRecords([r('a', 1)], [r('b', 1)]);
    expect(m).toMatchObject({ added: 1, updated: 0, unchanged: 0 });
    expect(m.writes.map((x) => x.id)).toEqual(['b']);
  });

  it('takes newer, keeps local when incoming is older or equal', () => {
    const local = [r('a', 5, 'local'), r('b', 5, 'local'), r('c', 5, 'local')];
    const m = mergeRecords(local, [r('a', 6, 'in'), r('b', 4, 'in'), r('c', 5, 'in')]);
    expect(m).toMatchObject({ added: 0, updated: 1, unchanged: 2 });
    expect(merged(local, [r('a', 6, 'in'), r('b', 4, 'in'), r('c', 5, 'in')]).map((x) => x.v)).toEqual(['in', 'local', 'local']);
  });

  it('a newer tombstone wins, an older one loses', () => {
    const local = [r('a', 5), r('b', 5)];
    const out = merged(local, [r('a', 6, 'a', 6), r('b', 4, 'b', 4)]);
    expect(out[0].deletedAt).toBe(6);
    expect(out[1].deletedAt).toBeUndefined();
  });

  it('deleted then recreated: the newer live record replaces the tombstone (and not the other way)', () => {
    expect(merged([r('a', 5, 'gone', 5)], [r('a', 9, 'back')])[0]).toEqual(r('a', 9, 'back'));
    expect(merged([r('a', 9, 'back')], [r('a', 5, 'gone', 5)])[0]).toEqual(r('a', 9, 'back'));
  });

  it('collapses duplicate incoming ids to the newest', () => {
    const m = mergeRecords([], [r('a', 1, 'old'), r('a', 3, 'new'), r('a', 2, 'mid')]);
    expect(m.writes).toEqual([r('a', 3, 'new')]);
    expect(m.added).toBe(1);
  });

  it('is idempotent: merging the same data twice changes nothing', () => {
    const local = [r('a', 1), r('b', 7)];
    const incoming = [r('a', 2), r('b', 3), r('c', 1, 'c', 1)];
    const once = merged(local, incoming);
    const again = mergeRecords(once, incoming);
    expect(again.writes).toEqual([]);
    expect(again.unchanged).toBe(3);
    expect(merged(once, incoming)).toEqual(once);
  });

  it('is commutative for independent edits', () => {
    const base = [r('a', 1), r('b', 1), r('c', 1)];
    const x = [r('a', 2, 'x')];
    const y = [r('b', 3, 'y'), r('c', 4, 'c', 4)];
    expect(merged(merged(base, x), y)).toEqual(merged(merged(base, y), x));
    // and the two replicas converge whichever direction they merge
    const left = merged(base, x), right = merged(base, y);
    expect(merged(left, right)).toEqual(merged(right, left));
  });

  it('reports live pages whose notebook is missing (kept, not re-attached)', () => {
    const pages = [
      { ...r('p1', 1), notebookId: 'n1' }, { ...r('p2', 1), notebookId: 'gone' },
      { ...r('p3', 1, 'p3', 1), notebookId: 'gone' },
    ];
    expect(orphanPages(pages, new Set(['n1'])).map((p) => p.id)).toEqual(['p2']);
    // they are still written by the merge
    expect(mergeRecords([], pages).writes).toHaveLength(3);
  });
});
