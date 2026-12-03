/** Pure table operations: create, insert/delete rows and columns, resize, cell navigation, transforms. */
import { newId } from '../model/types';
import type { Cell, TableItem } from '../model/rich';
import { mapFrame } from './frame';
import { scaleDoc } from './richmodel';
import type { TextStyle } from './types';

export const MAX_ROWS = 12;
export const MAX_COLS = 8;
export const MIN_COL_W = 24;
export const MIN_ROW_H = 16;
export const CELL_PAD = 6;

type Mat = [number, number, number, number, number, number];
const emptyCell = (): Cell => ({ text: '' });

export function newTable(rows: number, cols: number, x: number, y: number, style: TextStyle, width = 360): TableItem {
  rows = Math.max(1, Math.min(MAX_ROWS, rows)); cols = Math.max(1, Math.min(MAX_COLS, cols));
  const cw = Math.max(MIN_COL_W, Math.round(width / cols));
  const rh = Math.round(style.fontSize * 1.3 + 2 * CELL_PAD);
  return {
    type: 'table', id: newId(), x, y, rotation: 0,
    cols: Array.from({ length: cols }, () => cw), rows: Array.from({ length: rows }, () => rh),
    cells: Array.from({ length: rows }, () => Array.from({ length: cols }, emptyCell)),
    style: { ...style, bg: null }, header: true, borderColor: '#8e8e93', borderWidth: 1,
  };
}

export function insertRow(t: TableItem, at: number): TableItem | null {
  if (t.rows.length >= MAX_ROWS) return null;
  at = Math.max(0, Math.min(t.rows.length, at));
  const h = t.rows[Math.min(at, t.rows.length - 1)];
  return { ...t, rows: [...t.rows.slice(0, at), h, ...t.rows.slice(at)], cells: [...t.cells.slice(0, at), t.cols.map(emptyCell), ...t.cells.slice(at)] };
}

export function deleteRow(t: TableItem, r: number): TableItem | null {
  if (t.rows.length <= 1 || r < 0 || r >= t.rows.length) return null;
  return { ...t, rows: t.rows.filter((_, i) => i !== r), cells: t.cells.filter((_, i) => i !== r) };
}

export function insertCol(t: TableItem, at: number): TableItem | null {
  if (t.cols.length >= MAX_COLS) return null;
  at = Math.max(0, Math.min(t.cols.length, at));
  const w = t.cols[Math.min(at, t.cols.length - 1)];
  return { ...t, cols: [...t.cols.slice(0, at), w, ...t.cols.slice(at)], cells: t.cells.map((row) => [...row.slice(0, at), emptyCell(), ...row.slice(at)]) };
}

export function deleteCol(t: TableItem, c: number): TableItem | null {
  if (t.cols.length <= 1 || c < 0 || c >= t.cols.length) return null;
  return { ...t, cols: t.cols.filter((_, i) => i !== c), cells: t.cells.map((row) => row.filter((_, i) => i !== c)) };
}

export const setColWidth = (t: TableItem, c: number, w: number): TableItem =>
  ({ ...t, cols: t.cols.map((x, i) => (i === c ? Math.max(MIN_COL_W, w) : x)) });
export const setRowHeight = (t: TableItem, r: number, h: number): TableItem =>
  ({ ...t, rows: t.rows.map((x, i) => (i === r ? Math.max(MIN_ROW_H, h) : x)) });

export function setCell(t: TableItem, r: number, c: number, cell: Cell): TableItem {
  return { ...t, cells: t.cells.map((row, i) => (i === r ? row.map((x, j) => (j === c ? cell : x)) : row)) };
}

export type NavDir = 'next' | 'prev' | 'up' | 'down' | 'left' | 'right';

/** Cell reached from (r, c); Tab order wraps across rows. Null at the edge. */
export function navCell(t: TableItem, r: number, c: number, dir: NavDir): [number, number] | null {
  const R = t.rows.length, C = t.cols.length;
  let nr = r, nc = c;
  if (dir === 'next') { nc++; if (nc >= C) { nc = 0; nr++; } }
  else if (dir === 'prev') { nc--; if (nc < 0) { nc = C - 1; nr--; } }
  else if (dir === 'up') nr--;
  else if (dir === 'down') nr++;
  else if (dir === 'left') nc--;
  else nc++;
  return nr >= 0 && nr < R && nc >= 0 && nc < C ? [nr, nc] : null;
}

/** Move / scale / turn: columns and rows scale per axis; text only on a uniform scale. */
export function transformTable(t: TableItem, m: Mat): TableItem {
  const w = t.cols.reduce((a, b) => a + b, 0), h = t.rows.reduce((a, b) => a + b, 0);
  const f = mapFrame(t.x, t.y, w, h, t.rotation, m);
  const uniform = Math.abs(f.sx - f.sy) <= 1e-3 * Math.max(f.sx, f.sy);
  const k = uniform ? f.sx : 1;
  const out: TableItem = {
    ...t, x: f.x, y: f.y, rotation: f.rotation,
    cols: t.cols.map((c) => Math.max(MIN_COL_W, c * f.sx)), rows: t.rows.map((r) => Math.max(MIN_ROW_H, r * f.sy)),
  };
  if (k !== 1) {
    out.style = { ...t.style, fontSize: Math.min(400, Math.max(4, t.style.fontSize * k)) };
    out.borderWidth = t.borderWidth * k;
    out.cells = t.cells.map((row) => row.map((c) => (c.rich ? { ...c, rich: scaleDoc(c.rich, k) } : c)));
  }
  return out;
}

/** All cell text, row by row (search). */
export const tableText = (t: TableItem) => t.cells.map((row) => row.map((c) => c.text).join('\t')).join('\n');
