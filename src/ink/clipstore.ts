/** The internal clipboard's contents: memory, mirrored to localStorage (no drawing code, loads with the app shell). */
import type { Item } from './types';

const KEY = 'notesapp.clipboard';
let memory: Item[] | null = null;

const valid = (v: unknown): v is Item[] =>
  Array.isArray(v) && v.every((it) => it && ['stroke', 'shape', 'text', 'image', 'tape', 'note', 'table'].includes(it.type) && typeof it.id === 'string');

export function copyItems(items: readonly Item[]): void {
  memory = structuredClone([...items]);
  for (const it of memory) delete it.rec;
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
