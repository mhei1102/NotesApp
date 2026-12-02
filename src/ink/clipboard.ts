/** Internal clipboard for selections: kept in memory and mirrored to localStorage (works across notebooks). */
import { newId } from '../model/types';
import { selectionBox } from './select';
import { transformItem, translate } from './transform';
import type { Item } from './types';

const KEY = 'notesapp.clipboard';
let memory: Item[] | null = null;

const valid = (v: unknown): v is Item[] =>
  Array.isArray(v) && v.every((it) => it && ['stroke', 'shape', 'text', 'image', 'tape'].includes(it.type) && typeof it.id === 'string');

export function copyItems(items: readonly Item[]): void {
  memory = structuredClone([...items]);
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* storage full or blocked: memory still works */ }
}

export function clipboardItems(): Item[] | null {
  if (!memory) {
    try {
      const raw = localStorage.getItem(KEY);
      const v: unknown = raw ? JSON.parse(raw) : null;
      if (valid(v) && v.length) memory = v;
    } catch { /* unreadable: treat as empty */ }
  }
  return memory && memory.length ? memory : null;
}

/** Fresh copies (new ids) of `items`, moved so their bounding box is centred on (x, y). */
export function placeCopies(items: readonly Item[], x: number, y: number): Item[] {
  const b = selectionBox(items);
  if (!b) return [];
  const m = translate(x - (b.x0 + b.x1) / 2, y - (b.y0 + b.y1) / 2);
  return items.map((it) => ({ ...transformItem(structuredClone(it), m), id: newId() }));
}
