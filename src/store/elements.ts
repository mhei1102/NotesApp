/** User element collections and custom tape patterns: pure list bookkeeping (stored by Repo). */
import type { ElementCollection, UserElement } from '../model/elements';
import { itemAssets } from '../model/elements';

export function newCollection(id: string, name: string, list: readonly ElementCollection[], now: number): ElementCollection {
  const order = list.reduce((m, c) => Math.max(m, c.order), -1) + 1;
  return { id, name, order, elements: [], createdAt: now, updatedAt: now };
}

const live = (list: readonly ElementCollection[]) => list.filter((c) => c.deletedAt === undefined);
/** Live collections in display order. */
export const sortedCollections = (list: readonly ElementCollection[]) => live(list).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

export const renameCollection = (c: ElementCollection, name: string, now: number): ElementCollection => ({ ...c, name: name.trim() || c.name, updatedAt: now });
/** Tombstone (merge-safe deletion). */
export const deleteCollection = (c: ElementCollection, now: number): ElementCollection => ({ ...c, elements: [], deletedAt: now, updatedAt: now });

/** Collections whose order changed after moving `id` to position `to` (display order). */
export function reorderCollections(list: readonly ElementCollection[], id: string, to: number, now: number): ElementCollection[] {
  const cur = sortedCollections(list);
  const from = cur.findIndex((c) => c.id === id);
  if (from < 0) return [];
  const [m] = cur.splice(from, 1);
  cur.splice(Math.max(0, Math.min(to, cur.length)), 0, m);
  return cur.flatMap((c, i) => (c.order === i ? [] : [{ ...c, order: i, updatedAt: now }]));
}

export const addElement = (c: ElementCollection, e: UserElement, now: number): ElementCollection => ({ ...c, elements: [...c.elements, e], updatedAt: now });
export const removeElement = (c: ElementCollection, id: string, now: number): ElementCollection => ({ ...c, elements: c.elements.filter((e) => e.id !== id), updatedAt: now });

/** Move an element to another collection: both records change. */
export function moveElement(from: ElementCollection, to: ElementCollection, id: string, now: number): [ElementCollection, ElementCollection] | null {
  const e = from.elements.find((x) => x.id === id);
  if (!e || from.id === to.id) return null;
  return [removeElement(from, id, now), addElement(to, e, now)];
}

/**
 * How many live elements use each asset. An asset stays stored while its count is above zero (or a
 * page, template or tape pattern uses it); deleting the last element that uses it lets it be purged.
 */
export function elementAssetRefs(list: readonly ElementCollection[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of live(list)) for (const e of c.elements) for (const id of itemAssets(e.items)) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}

export const isCollection = (x: unknown): x is ElementCollection => {
  const c = x as ElementCollection;
  return !!c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.updatedAt === 'number' && Array.isArray(c.elements)
    && c.elements.every((e) => e && typeof e.id === 'string' && Array.isArray(e.items));
};

/** A custom tape pattern (image asset). Stored in meta `tapePatterns`. */
export interface TapePatternRec { id: string; assetId: string; createdAt: number }
export const TAPE_PATTERNS_KEY = 'tapePatterns';
export const addPattern = (list: readonly TapePatternRec[], p: TapePatternRec) => [...list.filter((x) => x.id !== p.id), p];
export const removePattern = (list: readonly TapePatternRec[], id: string) => list.filter((x) => x.id !== id);
export function mergePatterns(local: readonly TapePatternRec[], incoming: readonly TapePatternRec[]): TapePatternRec[] {
  const have = new Set(local.map((p) => p.id));
  return [...local, ...incoming.filter((p) => !have.has(p.id))];
}
export const isPattern = (x: unknown): x is TapePatternRec => {
  const p = x as TapePatternRec;
  return !!p && typeof p.id === 'string' && typeof p.assetId === 'string';
};
