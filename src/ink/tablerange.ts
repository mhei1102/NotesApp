/** Cell ranges in a table (drag or shift-tap across cells) and the edits that apply to a range. Pure. */
import { setCell } from './tables';
import type { TableItem } from './types';

/** Inclusive, ordered: r0 ≤ r1, c0 ≤ c1. */
export interface CellRange { r0: number; c0: number; r1: number; c1: number }

export const cellRange = (a: readonly [number, number], b: readonly [number, number]): CellRange =>
  ({ r0: Math.min(a[0], b[0]), c0: Math.min(a[1], b[1]), r1: Math.max(a[0], b[0]), c1: Math.max(a[1], b[1]) });

export const inRange = (g: CellRange, r: number, c: number) => r >= g.r0 && r <= g.r1 && c >= g.c0 && c <= g.c1;

/** The range clipped to the table (null when nothing is left). */
export function clampRange(t: TableItem, g: CellRange): CellRange | null {
  const r1 = Math.min(g.r1, t.rows.length - 1), c1 = Math.min(g.c1, t.cols.length - 1);
  return g.r0 > r1 || g.c0 > c1 ? null : { r0: g.r0, c0: g.c0, r1, c1 };
}

/** Delete rows r0..r1 (never all of them). */
export function deleteRows(t: TableItem, g: CellRange): TableItem | null {
  if (g.r1 - g.r0 + 1 >= t.rows.length) return null;
  const keep = (_: unknown, i: number) => i < g.r0 || i > g.r1;
  return { ...t, rows: t.rows.filter(keep), cells: t.cells.filter(keep) };
}

/** Delete columns c0..c1 (never all of them). */
export function deleteCols(t: TableItem, g: CellRange): TableItem | null {
  if (g.c1 - g.c0 + 1 >= t.cols.length) return null;
  const keep = (_: unknown, i: number) => i < g.c0 || i > g.c1;
  return { ...t, cols: t.cols.filter(keep), cells: t.cells.map((row) => row.filter(keep)) };
}

/** Same fill on every cell of the range. */
export function fillRange(t: TableItem, g: CellRange, fill: string | undefined): TableItem {
  let out = t;
  for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) if (out.cells[r]?.[c]) out = setCell(out, r, c, { ...out.cells[r][c], fill });
  return out;
}

/** Text of the range: tab between cells, new line between rows. */
export const rangeText = (t: TableItem, g: CellRange) =>
  t.cells.slice(g.r0, g.r1 + 1).map((row) => row.slice(g.c0, g.c1 + 1).map((c) => c.text).join('\t')).join('\n');
