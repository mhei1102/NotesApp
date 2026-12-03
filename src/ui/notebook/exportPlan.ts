/** Pure export planning: which pages, file names, print page CSS. */
import { safeFileName } from '../share';

export type ExportScope =
  | { k: 'current' }
  | { k: 'range'; from: number; to: number } // 1-based, inclusive, either order
  | { k: 'selected'; indices: readonly number[] }
  | { k: 'all' };

/** Page indices (0-based, ascending, unique, in bounds) for a scope. */
export function scopeIndices(scope: ExportScope, count: number, current: number): number[] {
  if (count <= 0) return [];
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));
  switch (scope.k) {
    case 'current': return [clamp(current)];
    case 'all': return Array.from({ length: count }, (_, i) => i);
    case 'range': {
      const a = clamp(Math.round(scope.from) - 1), b = clamp(Math.round(scope.to) - 1);
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    }
    case 'selected':
      return [...new Set(scope.indices)].filter((i) => Number.isInteger(i) && i >= 0 && i < count).sort((x, y) => x - y);
  }
}

const base = (title: string) => safeFileName(title, 'x').slice(0, -2);

/** "Title-p07.png": page numbers padded to the notebook's page count width so files sort right. */
export function pngName(title: string, pageNumber: number, pageCount: number): string {
  const w = String(Math.max(pageCount, pageNumber)).length;
  return `${base(title)}-p${String(pageNumber).padStart(w, '0')}.png`;
}

export const zipName = (title: string) => safeFileName(title, 'zip');

/** Unique page sizes -> named @page rules; `names[i]` is the page name for `sizes[i]`. */
export function printCss(sizes: readonly { w: number; h: number }[]): { css: string; names: string[] } {
  const seen = new Map<string, string>();
  const names = sizes.map(({ w, h }) => {
    const key = `${Math.round(w)}x${Math.round(h)}`;
    let n = seen.get(key);
    if (!n) { n = `np${seen.size}`; seen.set(key, n); }
    return n;
  });
  const rules = [...seen].map(([key, n]) => {
    const [w, h] = key.split('x');
    return `@page ${n} { size: ${w}pt ${h}pt; margin: 0; }`;
  });
  const first = sizes[0] ? `@page { size: ${Math.round(sizes[0].w)}pt ${Math.round(sizes[0].h)}pt; margin: 0; }` : '';
  return { css: [first, ...rules].join('\n'), names };
}
