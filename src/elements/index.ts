/** Element library: built-in collections, normalising a selection into an element, placing copies. */
import { newId, type Item } from '../model/types';
import { RECENT_MAX, type ElementRef } from '../model/elements';
import { selectionBox } from '../ink/select';
import { transformItem, translate } from '../ink/transform';
import { MARKS, NOTES, STAMPS } from './builtinA';
import { MINDMAP, STUDY } from './builtinB';
import type { ElementDef } from './prims';

export type { ElementDef } from './prims';
export type BuiltinId = 'notes' | 'stamps' | 'marks' | 'mindmap' | 'study';
export const BUILTIN: { id: BuiltinId; elements: ElementDef[] }[] = [
  { id: 'notes', elements: NOTES }, { id: 'stamps', elements: STAMPS }, { id: 'marks', elements: MARKS },
  { id: 'mindmap', elements: MINDMAP }, { id: 'study', elements: STUDY },
];
/** Item kinds built-in elements may use. */
export const BUILTIN_TYPES = ['shape', 'stroke', 'text'] as const;

const byId = new Map(BUILTIN.flatMap((c) => c.elements.map((e) => [e.id, e] as const)));
export const builtinElement = (id: string) => byId.get(id);

/** Copies of `items` moved so their bounds start at (0, 0), without lock or link state, plus that size. */
export function normaliseItems(items: readonly Item[]): { items: Item[]; w: number; h: number } | null {
  const keep = items.filter((it) => it.type !== 'textmark'); // marks belong to the page text under them
  const b = selectionBox(keep);
  if (!b) return null;
  const m = translate(-b.x0, -b.y0);
  const out = keep.map((it) => {
    const c = transformItem(structuredClone(it), m) as Item & { locked?: boolean };
    delete c.locked;
    return c;
  });
  return out.length ? { items: out, w: b.x1 - b.x0, h: b.y1 - b.y0 } : null;
}

/** Fresh items (new ids) of an element. */
export const instantiate = (items: readonly Item[]): Item[] => items.map((it) => { const c = { ...structuredClone(it), id: newId() }; delete c.rec; return c; });

export { itemAssets } from '../model/elements';

/** Recent list after using `ref` (most recent first, at most 16, no repeats). */
export const useRecent = (list: readonly ElementRef[], ref: ElementRef): ElementRef[] => [ref, ...list.filter((r) => r !== ref)].slice(0, RECENT_MAX);
