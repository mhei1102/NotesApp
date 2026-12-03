/**
 * Text that lives in a text box, a sticky note or a table cell: the (virtual) text box the editor
 * edits, writing it back, and the tap toggles (checkboxes, collapsed note pins).
 */
import { pageToFrame } from './frame';
import { noteBody, withNoteBody } from './notes';
import { toggleCheck } from './richmodel';
import { cellAt, cellBody } from './tablelayout';
import { setCell } from './tables';
import { textCheckAt, textFrame } from './text';
import type { Item, TextItem } from './types';

export type Host = { kind: 'note'; id: string } | { kind: 'cell'; id: string; r: number; c: number };

/** Text body to edit for a tap on `it` at page-local (x, y) (tables: the cell there; default first cell). */
export function bodyFor(it: Item, x?: number, y?: number): { body: TextItem; host?: Host } | null {
  if (it.locked) return null;
  if (it.type === 'text') return { body: it };
  if (it.type === 'note') return it.collapsed ? null : { body: noteBody(it), host: { kind: 'note', id: it.id } };
  if (it.type === 'table') {
    const rc = x !== undefined && y !== undefined ? cellAt(it, x, y) : [0, 0];
    if (!rc) return null;
    return { body: cellBody(it, rc[0], rc[1]), host: { kind: 'cell', id: it.id, r: rc[0], c: rc[1] } };
  }
  return null;
}

export function bodyOf(it: Item, host: Host): TextItem | null {
  if (host.kind === 'note') return it.type === 'note' ? noteBody(it) : null;
  return it.type === 'table' && it.cells[host.r]?.[host.c] ? cellBody(it, host.r, host.c) : null;
}

/** Host item with the edited body `d` written back. */
export function applyBody(it: Item, host: Host, d: TextItem): Item {
  if (host.kind === 'note' && it.type === 'note') return withNoteBody(it, d);
  if (host.kind === 'cell' && it.type === 'table') {
    const cell = { ...it.cells[host.r][host.c], text: d.text };
    if (d.rich) cell.rich = d.rich; else delete cell.rich;
    return setCell(it, host.r, host.c, cell);
  }
  return it;
}

/** Checkbox paragraph of a body under page-local (x, y), or -1. */
function checkIn(body: TextItem, x: number, y: number, tol: number): number {
  const [lx, ly] = pageToFrame(textFrame(body), x, y);
  return textCheckAt(body, lx, ly, tol);
}

/**
 * What a tap at page-local (x, y) toggles without editing: a checkbox (text box, note, cell) or a
 * collapsed note's pin. Returns the new item, or null when nothing is there.
 */
export function tapToggle(it: Item, x: number, y: number, tol: number): Item | null {
  if (it.type === 'note' && it.collapsed) return { ...it, collapsed: false };
  const b = it.type === 'text' || it.type === 'note' || it.type === 'table' ? bodyFor({ ...it, locked: false } as Item, x, y) : null;
  if (!b || !b.body.rich) return null;
  const p = checkIn(b.body, x, y, tol);
  if (p < 0) return null;
  const d: TextItem = { ...b.body, rich: toggleCheck(b.body.rich, p) };
  return b.host ? applyBody(it, b.host, d) : d;
}
