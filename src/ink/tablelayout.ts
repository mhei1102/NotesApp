/** Table layout (rows grow with their content), cell text bodies, drawing and hit tests. */
import type { TableItem } from '../model/rich';
import { editing } from './editstate';
import { frameBox, frameHit, frameToPage, pageToFrame, type Frame } from './frame';
import type { Box } from './geometry';
import { inkColor } from './paper';
import { drawText, textHeight } from './text';
import { CELL_PAD } from './tables';
import type { TextItem } from './types';

export interface TableLayout { colX: number[]; rowY: number[]; rowH: number[]; w: number; h: number; local: TextItem[][] }

export const HEADER_TINT = 'rgba(120, 120, 128, 0.16)';
export const BAND_TINT = 'rgba(120, 120, 128, 0.07)';

const cellId = (t: TableItem, r: number, c: number) => `${t.id}/${r}/${c}`;

/** Cell text as a text box at local (0, 0) of the cell (header row bold). */
function localCell(t: TableItem, r: number, c: number): TextItem {
  const cell = t.cells[r][c];
  const it: TextItem = {
    type: 'text', id: cellId(t, r, c), x: 0, y: 0, w: t.cols[c], rotation: 0, text: cell.text,
    ...t.style, bold: t.style.bold || (!!t.header && r === 0), bg: null, box: { pad: CELL_PAD },
  };
  if (cell.rich) it.rich = cell.rich;
  return it;
}

const layouts = new WeakMap<TableItem, TableLayout>();
export function tableLayout(t: TableItem): TableLayout {
  let l = layouts.get(t);
  if (l) return l;
  const local = t.cells.map((row, r) => row.map((_, c) => localCell(t, r, c)));
  const colX: number[] = [], rowY: number[] = [], rowH: number[] = [];
  let x = 0;
  for (const w of t.cols) { colX.push(x); x += w; }
  let y = 0;
  t.rows.forEach((min, r) => {
    rowY.push(y);
    const h = Math.max(min, ...local[r].map(textHeight));
    rowH.push(h);
    y += h;
  });
  l = { colX, rowY, rowH, w: x, h: y, local };
  layouts.set(t, l);
  return l;
}

export const tableFrame = (t: TableItem): Frame => { const l = tableLayout(t); return { x: t.x, y: t.y, w: l.w, h: l.h, rotation: t.rotation }; };
export const tableBox = (t: TableItem): Box => frameBox(tableFrame(t));
export const tableHit = (t: TableItem, ax: number, ay: number, bx: number, by: number, r: number) => frameHit(tableFrame(t), ax, ay, bx, by, r);

/** Cell (row, col) under page-local point (x, y), or null. */
export function cellAt(t: TableItem, x: number, y: number): [number, number] | null {
  const l = tableLayout(t);
  const [lx, ly] = pageToFrame(tableFrame(t), x, y);
  if (lx < 0 || ly < 0 || lx > l.w || ly > l.h) return null;
  let r = l.rowY.length - 1, c = l.colX.length - 1;
  while (r > 0 && l.rowY[r] > ly) r--;
  while (c > 0 && l.colX[c] > lx) c--;
  return [r, c];
}

/** The cell's text as a (virtual) text box in page units: what the editor edits. */
export function cellBody(t: TableItem, r: number, c: number): TextItem {
  const l = tableLayout(t);
  const [x, y] = frameToPage(tableFrame(t), l.colX[c], l.rowY[r]);
  return { ...l.local[r][c], x, y, rotation: t.rotation };
}

export function drawTable(ctx: CanvasRenderingContext2D, t: TableItem, dark: boolean): void {
  const l = tableLayout(t);
  ctx.save();
  ctx.translate(t.x, t.y);
  if (t.rotation) ctx.rotate(t.rotation);
  t.cells.forEach((row, r) => row.forEach((cell, c) => {
    const fill = cell.fill ?? (t.header && r === 0 ? HEADER_TINT : t.banded && (r - (t.header ? 1 : 0)) % 2 === 1 ? BAND_TINT : null);
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(l.colX[c], l.rowY[r], t.cols[c], l.rowH[r]); }
  }));
  t.cells.forEach((row, r) => row.forEach((_, c) => {
    const it = l.local[r][c];
    if (editing.id === it.id || !it.text) return;
    ctx.save();
    ctx.translate(l.colX[c], l.rowY[r]);
    drawText(ctx, it, dark);
    ctx.restore();
  }));
  const bw = t.borderWidth;
  if (bw > 0) {
    ctx.strokeStyle = inkColor(t.borderColor, dark);
    ctx.lineWidth = bw;
    ctx.beginPath();
    for (const y of [...l.rowY, l.h]) { ctx.moveTo(0, y); ctx.lineTo(l.w, y); }
    for (const x of [...l.colX, l.w]) { ctx.moveTo(x, 0); ctx.lineTo(x, l.h); }
    ctx.stroke();
  }
  ctx.restore();
}
