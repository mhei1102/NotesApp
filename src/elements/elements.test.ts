import { describe, expect, it } from 'vitest';
import { BUILTIN, BUILTIN_TYPES, builtinElement, instantiate, itemAssets, normaliseItems, useRecent } from '.';
import type { ElementCollection } from '../model/elements';
import {
  addElement, addPattern, deleteCollection, elementAssetRefs, isCollection, mergePatterns, moveElement, newCollection,
  removeElement, removePattern, renameCollection, reorderCollections, sortedCollections,
} from '../store/elements';
import type { ImageItem, Item, TapeItem } from '../ink/types';

const img = (id: string, assetId: string, x = 0, y = 0): ImageItem =>
  ({ type: 'image', id, assetId, x, y, w: 10, h: 10, rotation: 0 } as ImageItem);

describe('built-in elements', () => {
  it('has the agreed counts, unique ids and only allowed item kinds', () => {
    expect(Object.fromEntries(BUILTIN.map((b) => [b.id, b.elements.length]))).toEqual({ notes: 8, stamps: 12, marks: 16, mindmap: 10, study: 12 });
    const ids = BUILTIN.flatMap((b) => b.elements.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of BUILTIN.flatMap((b) => b.elements)) {
      expect(e.items.length).toBeGreaterThan(0);
      for (const it of e.items) expect(BUILTIN_TYPES as readonly string[]).toContain(it.type);
      expect(normaliseItems(e.items)).not.toBeNull();
      expect(builtinElement(e.id)).toBe(e);
    }
  });
  it('marks include numbered circles 1–9', () => {
    const texts = BUILTIN.find((b) => b.id === 'marks')!.elements.flatMap((e) => e.items.flatMap((i) => (i.type === 'text' ? [i.text] : [])));
    for (let n = 1; n <= 9; n++) expect(texts).toContain(String(n));
  });
});

describe('element items', () => {
  it('normalise to the bounding box, drop text marks', () => {
    const items: Item[] = [img('a', 'A', 30, 40), img('b', 'B', 50, 45), { type: 'textmark', id: 'm', kind: 'highlight', color: '#ff0', rects: [{ x: 0, y: 0, w: 5, h: 5 }], text: '' }];
    const n = normaliseItems(items)!;
    expect(n).toMatchObject({ w: 30, h: 15 });
    expect(n.items.map((i) => [i.id, (i as ImageItem).x, (i as ImageItem).y])).toEqual([['a', 0, 0], ['b', 20, 5]]);
    expect((items[0] as ImageItem).x).toBe(30); // originals untouched
  });
  it('instantiate gives fresh ids; assets are listed', () => {
    const tape = { type: 'tape', id: 't', image: 'P' } as unknown as TapeItem;
    const out = instantiate([img('a', 'A'), tape]);
    expect(out.map((i) => i.id)).not.toContain('a');
    expect(new Set(out.map((i) => i.id)).size).toBe(2);
    expect(itemAssets([img('a', 'A'), tape])).toEqual(['A', 'P']);
  });
  it('recent keeps 16, most recent first, no repeats', () => {
    let r: string[] = [];
    for (let i = 0; i < 20; i++) r = useRecent(r, `b:${i}`);
    r = useRecent(r, 'b:10');
    expect(r).toHaveLength(16);
    expect(r[0]).toBe('b:10');
    expect(r.filter((x) => x === 'b:10')).toHaveLength(1);
  });
});

describe('user collections', () => {
  const el = (id: string, asset?: string) => ({ id, items: asset ? [img(`i${id}`, asset)] : [], w: 1, h: 1, createdAt: 0 });
  it('create, rename, reorder, delete (tombstone)', () => {
    const a = newCollection('a', 'A', [], 1);
    const b = newCollection('b', 'B', [a], 2);
    expect(b.order).toBeGreaterThan(a.order);
    expect(renameCollection(a, '  ', 3).name).toBe('A');
    expect(renameCollection(a, 'New', 3)).toMatchObject({ name: 'New', updatedAt: 3 });
    const re = reorderCollections([a, b], 'b', 0, 4);
    const merged = [a, b].map((c) => re.find((x) => x.id === c.id) ?? c);
    expect(sortedCollections(merged).map((c) => c.id)).toEqual(['b', 'a']);
    const gone = deleteCollection(a, 5);
    expect(gone.deletedAt).toBe(5);
    expect(sortedCollections([gone, b]).map((c) => c.id)).toEqual(['b']);
    expect(isCollection(gone)).toBe(true);
    expect(isCollection({ id: 1 })).toBe(false);
  });
  it('add, move, remove elements and count asset refs', () => {
    let a: ElementCollection = newCollection('a', 'A', [], 0);
    let b: ElementCollection = newCollection('b', 'B', [a], 0);
    a = addElement(a, el('1', 'X'), 1);
    a = addElement(a, el('2', 'X'), 1);
    b = addElement(b, el('3', 'Y'), 1);
    expect(elementAssetRefs([a, b])).toEqual(new Map([['X', 2], ['Y', 1]]));
    [a, b] = moveElement(a, b, '1', 2)!;
    expect(a.elements.map((e) => e.id)).toEqual(['2']);
    expect(b.elements.map((e) => e.id)).toEqual(['3', '1']);
    expect(moveElement(a, a, '2', 2)).toBeNull();
    a = removeElement(a, '2', 3);
    expect(elementAssetRefs([a, b]).get('X')).toBe(1);
    expect(elementAssetRefs([deleteCollection(b, 4), a]).size).toBe(0);
  });
});

describe('tape patterns', () => {
  it('add replaces by id, remove, merge keeps local and adds new', () => {
    const p = (id: string, assetId = id.toUpperCase()) => ({ id, assetId, createdAt: 0 });
    let l = addPattern([], p('a'));
    l = addPattern(l, p('b'));
    l = addPattern(l, p('a', 'Z'));
    expect(l.map((x) => `${x.id}${x.assetId}`)).toEqual(['bB', 'aZ']);
    expect(removePattern(l, 'b').map((x) => x.id)).toEqual(['a']);
    expect(mergePatterns([p('a')], [p('a', 'Q'), p('c')]).map((x) => `${x.id}${x.assetId}`)).toEqual(['aA', 'cC']);
  });
});
