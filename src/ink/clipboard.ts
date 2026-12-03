/** Internal clipboard for selections: kept in memory and mirrored to localStorage (works across notebooks). */
import { newId } from '../model/types';
import { selectionBox } from './select';
import { transformItem, translate } from './transform';
import type { Item } from './types';

export { clipboardItems, copyItems } from './clipstore';

/** A copy with a new id and no recording mark (copies are not "written" at that time). */
export function freshCopy<T extends Item>(it: T): T {
  const c = { ...it, id: newId() };
  delete c.rec;
  return c;
}

/** Fresh copies (new ids) of `items`, moved so their bounding box is centred on (x, y). */
export function placeCopies(items: readonly Item[], x: number, y: number): Item[] {
  const b = selectionBox(items);
  if (!b) return [];
  const m = translate(x - (b.x0 + b.x1) / 2, y - (b.y0 + b.y1) / 2);
  return items.map((it) => freshCopy(transformItem(structuredClone(it), m)));
}
