import { describe, expect, it } from 'vitest';
import { cellRange, clampRange, deleteCols, deleteRows, fillRange, inRange, rangeText } from './tablerange';
import { newTable, setCell } from './tables';
import type { TableItem, TextStyle } from './types';

const style = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, underline: false, align: 'left', bg: null } as unknown as TextStyle;
function table(rows: number, cols: number): TableItem {
  let t = newTable(rows, cols, 0, 0, style);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) t = setCell(t, r, c, { ...t.cells[r][c], text: `${r}${c}` });
  return t;
}

describe('table cell ranges', () => {
  it('orders the corners of a drag either way', () => {
    expect(cellRange([2, 3], [0, 1])).toEqual({ r0: 0, c0: 1, r1: 2, c1: 3 });
    expect(inRange(cellRange([0, 0], [1, 1]), 1, 1)).toBe(true);
    expect(inRange(cellRange([0, 0], [1, 1]), 2, 0)).toBe(false);
  });
  it('deletes the rows / columns of a range but never all of them', () => {
    const t = table(4, 3);
    const g = cellRange([1, 0], [2, 1]);
    expect(deleteRows(t, g)!.cells.map((r) => r[0].text)).toEqual(['00', '30']);
    expect(deleteRows(t, g)!.rows).toHaveLength(2);
    expect(deleteCols(t, g)!.cells[0].map((c) => c.text)).toEqual(['02']);
    expect(deleteCols(t, g)!.cols).toHaveLength(1);
    expect(deleteRows(t, cellRange([0, 0], [3, 0]))).toBeNull();
    expect(deleteCols(t, cellRange([0, 0], [0, 2]))).toBeNull();
  });
  it('fills every cell of the range only', () => {
    const t = fillRange(table(3, 3), cellRange([0, 1], [1, 2]), '#fff3b0');
    expect(t.cells.map((r) => r.map((c) => (c.fill ? 'x' : '.')).join(''))).toEqual(['.xx', '.xx', '...']);
  });
  it('clamps to the table after it shrank, copies as tab-separated text', () => {
    const t = table(2, 2);
    expect(clampRange(t, cellRange([1, 1], [5, 5]))).toEqual({ r0: 1, c0: 1, r1: 1, c1: 1 });
    expect(clampRange(t, cellRange([3, 0], [4, 1]))).toBeNull();
    expect(rangeText(t, cellRange([0, 0], [1, 1]))).toBe('00\t01\n10\t11');
  });
});
