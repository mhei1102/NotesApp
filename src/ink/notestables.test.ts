import { describe, expect, it } from 'vitest';
import { bodyFor, tapToggle } from './hosts';
import { itemBox } from './items';
import { attachInk, eraseNoteInk, inkShareIn, newNote, noteBox, noteInkOnPage, PIN, reshapeNote, transformNote } from './notes';
import { cellAt, tableLayout } from './tablelayout';
import { deleteCol, deleteRow, insertCol, insertRow, MAX_ROWS, navCell, newTable, setCell, setColWidth, tableText, transformTable } from './tables';
import { rotateAbout, scaleAbout, translate } from './transform';
import type { NoteItem, Stroke, TextStyle } from './types';

const st: TextStyle = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null };
const stroke = (pts: number[]): Stroke => ({ type: 'stroke', id: 's', tool: 'pen', color: '#000', size: 2, pts });
const close = (a: number[], b: number[]) => b.forEach((v, i) => expect(a[i]).toBeCloseTo(v, 6));

describe('sticky notes', () => {
  const n0 = newNote(200, 200, '#fde68a', 'square', st); // 170 × 170 centred at (200, 200)

  it('ink drawn over a note attaches in note-local units and follows move, scale and rotation', () => {
    const s = stroke([150, 150, 0.5, 180, 190, 0.5]);
    expect(inkShareIn(n0, s)).toBe(1);
    expect(inkShareIn(n0, stroke([0, 0, 0.5, 10, 10, 0.5]))).toBe(0);
    const n = attachInk(n0, s);
    expect(n.ink[0].pts.slice(0, 2)).toEqual([150 - n0.x, 150 - n0.y]);
    close(noteInkOnPage(n)[0].pts, s.pts);
    const moved = transformNote(n, translate(30, -10));
    close(noteInkOnPage(moved)[0].pts, [180, 140, 0.5, 210, 180, 0.5]);
    const turned = transformNote(n, rotateAbout(200, 200, Math.PI / 2));
    const [x, y] = noteInkOnPage(turned)[0].pts;
    expect(x).toBeCloseTo(200 - (150 - 200), 6); // (150,150) turns to (250,150)
    expect(y).toBeCloseTo(150, 6);
    const big = transformNote({ ...n, text: 'x', rich: { paras: [{ runs: [{ text: 'x', size: 20 }] }] } }, scaleAbout(n.x, n.y, 2, 2));
    expect([big.w, big.h, big.style.fontSize, big.rich!.paras[0].runs[0].size]).toEqual([340, 340, 32, 40]);
    close(noteInkOnPage(big)[0].pts, [n.x + 2 * (150 - n.x), n.y + 2 * (150 - n.y), 0.5]);
    const wide = transformNote(n, scaleAbout(n.x, n.y, 2, 1));
    expect(wide.style.fontSize).toBe(16); // text keeps its size on a one-axis stretch
  });

  it('collapses to a pin that a tap expands; moves keep the pin size', () => {
    const c: NoteItem = { ...n0, collapsed: true };
    const b = noteBox(c);
    expect([b.x1 - b.x0, b.y1 - b.y0]).toEqual([PIN, PIN]);
    const moved = transformNote(c, translate(5, 5));
    expect([moved.w, moved.h, moved.x]).toEqual([n0.w, n0.h, n0.x + 5]);
    expect(tapToggle(c, c.x + 5, c.y + 5, 2)).toMatchObject({ collapsed: false });
    expect(bodyFor(c)).toBeNull(); // nothing to edit until expanded
  });

  it('reshapes keeping the area; erasing touches only its ink', () => {
    const r = reshapeNote(n0, 'wide');
    expect(r.w * r.h).toBeCloseTo(250 * 150, 6);
    const n = attachInk(n0, stroke([150, 150, 0.5, 180, 150, 0.5]));
    expect(eraseNoteInk(n, 0, 0, 10, 10, 4, false)).toBeNull();
    expect(eraseNoteInk(n, 165, 140, 165, 160, 4, false)!.ink).toHaveLength(0);
    expect(eraseNoteInk(n, 165, 140, 165, 160, 4, true)!.ink.length).toBeGreaterThan(0);
  });

  it('a checkbox in a note toggles on tap', () => {
    const n: NoteItem = { ...n0, text: 'todo', rich: { paras: [{ runs: [{ text: 'todo' }], list: 'check' }] } };
    const body = bodyFor(n)!.body;
    expect(body.id).toBe(`${n.id}/n`);
    let hit: NoteItem | null = null;
    for (let y = n.y; y < n.y + 40 && !hit; y += 1) {
      for (let x = n.x; x < n.x + 40 && !hit; x += 1) { const t = tapToggle(n, x, y, 0); if (t?.type === 'note') hit = t; }
    }
    expect(hit?.rich?.paras[0].checked).toBe(true);
  });
});

describe('tables', () => {
  const t0 = newTable(2, 3, 10, 20, st, 300);

  it('inserts and deletes rows and columns within the limits', () => {
    const a = insertRow(t0, 1)!;
    expect(a.rows).toHaveLength(3);
    expect(a.cells[1].map((c) => c.text)).toEqual(['', '', '']);
    expect(insertCol(t0, 0)!.cols).toHaveLength(4);
    expect(deleteRow(deleteRow(t0, 0)!, 0)).toBeNull();
    expect(deleteCol(t0, 2)!.cells[0]).toHaveLength(2);
    let full = t0;
    while (full.rows.length < MAX_ROWS) full = insertRow(full, 0)!;
    expect(insertRow(full, 0)).toBeNull();
  });

  it('moves between cells with Tab / Shift-Tab / arrows', () => {
    expect(navCell(t0, 0, 2, 'next')).toEqual([1, 0]);
    expect(navCell(t0, 1, 0, 'prev')).toEqual([0, 2]);
    expect(navCell(t0, 1, 2, 'next')).toBeNull();
    expect(navCell(t0, 0, 1, 'down')).toEqual([1, 1]);
    expect(navCell(t0, 0, 0, 'left')).toBeNull();
  });

  it('rows grow with their content; columns resize; hits find cells', () => {
    const h0 = tableLayout(t0).rowH[1];
    const t = setCell(t0, 1, 0, { text: 'a long line of text that has to wrap over several lines in this narrow cell' });
    expect(tableLayout(t).rowH[1]).toBeGreaterThan(h0 * 2);
    expect(tableLayout(t).rowH[0]).toBe(h0);
    const w = setColWidth(t, 0, 150);
    expect(tableLayout(w).w).toBe(150 + 200);
    expect(cellAt(t0, 10 + 105, 20 + 5)).toEqual([0, 1]);
    expect(cellAt(t0, 0, 0)).toBeNull();
    expect(tableText(setCell(t0, 0, 1, { text: 'Deltoid' }))).toContain('Deltoid');
  });

  it('scales per axis and turns like other items', () => {
    const s = transformTable(t0, scaleAbout(10, 20, 2, 1));
    expect(s.cols).toEqual(t0.cols.map((c) => c * 2));
    expect(s.style.fontSize).toBe(16);
    const u = transformTable(t0, scaleAbout(10, 20, 2, 2));
    expect(u.style.fontSize).toBe(32);
    const b = itemBox(transformTable(t0, translate(5, 6)));
    expect([b.x0, b.y0]).toEqual([15, 26]);
  });
});
