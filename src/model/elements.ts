/** Elements (reusable stickers): user collections stored in IndexedDB store `elements`. Pure types. */
import type { Item } from './types';

/** Items normalised so their bounds start at (0, 0); `w` × `h` is that size. Images keep their asset ids. */
export interface UserElement { id: string; items: Item[]; w: number; h: number; /** PNG data URL. */ thumb?: string; createdAt: number }

export interface ElementCollection {
  id: string;
  name: string;
  /** Sort key (ascending). */
  order: number;
  elements: UserElement[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/** Reference to an element for "recent": `b:<builtin id>` or `u:<collection id>/<element id>`. */
export type ElementRef = string;
export const RECENT_KEY = 'elementsRecent';
export const RECENT_MAX = 16;

/** Asset ids an element's items use (images, custom tape patterns). */
export function itemAssets(items: readonly Item[]): string[] {
  const out: string[] = [];
  for (const it of items) {
    if (it.type === 'image') out.push(it.assetId);
    else if (it.type === 'tape' && it.image) out.push(it.image);
  }
  return out;
}
