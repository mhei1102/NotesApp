/** Per-item-type dispatch for bounds, hit tests and drawing. */
import { frameBox, frameCentre, frameHit } from './frame';
import { strokeBox, strokeHit, type Box } from './geometry';
import { drawImageItem } from './images';
import { drawStroke } from './pen';
import { drawShape, shapeBox, shapeCentre, shapeHit } from './shapes';
import { drawText, textBox, textFrame, textHit } from './text';
import { drawTape } from './tape';
import { tapeBox, tapeHit } from './tapemath';
import { drawNote, noteBox, noteFrame, noteHit } from './notes';
import { drawTable, tableBox, tableFrame, tableHit } from './tablelayout';
import { drawTextmark, textmarkBox, textmarkHit } from './textmark';
import type { Item } from './types';

const boxes = new WeakMap<Item, Box>();

function computeBox(it: Item): Box {
  switch (it.type) {
    case 'stroke': return strokeBox(it);
    case 'shape': return shapeBox(it);
    case 'text': return textBox(it);
    case 'image': return frameBox(it);
    case 'tape': return tapeBox(it);
    case 'note': return noteBox(it);
    case 'table': return tableBox(it);
    case 'textmark': return textmarkBox(it);
  }
}

/** Bounds including line width. Cached per item object (items are replaced, never mutated). */
export function itemBox(it: Item): Box {
  let b = boxes.get(it);
  if (!b) { b = computeBox(it); boxes.set(it, b); }
  return b;
}

export function itemHit(it: Item, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  switch (it.type) {
    case 'stroke': return strokeHit(it, ax, ay, bx, by, radius);
    case 'shape': return shapeHit(it, ax, ay, bx, by, radius);
    case 'text': return textHit(it, ax, ay, bx, by, radius);
    case 'image': return frameHit(it, ax, ay, bx, by, radius);
    case 'tape': return tapeHit(it, ax, ay, bx, by, radius);
    case 'note': return noteHit(it, ax, ay, bx, by, radius);
    case 'table': return tableHit(it, ax, ay, bx, by, radius);
    case 'textmark': return textmarkHit(it, ax, ay, bx, by, radius);
  }
}

export function drawItem(ctx: CanvasRenderingContext2D, it: Item, dark: boolean): void {
  switch (it.type) {
    case 'stroke': drawStroke(ctx, it, dark); break;
    case 'shape': drawShape(ctx, it, dark); break;
    case 'text': drawText(ctx, it, dark); break;
    case 'image': drawImageItem(ctx, it); break;
    case 'tape': drawTape(ctx, it); break;
    case 'note': drawNote(ctx, it, dark); break;
    case 'table': drawTable(ctx, it, dark); break;
    case 'textmark': drawTextmark(ctx, it, dark); break;
  }
}

export function itemCentre(it: Item): [number, number] {
  if (it.type === 'shape') return shapeCentre(it);
  if (it.type === 'text') return frameCentre(textFrame(it));
  if (it.type === 'image') return frameCentre(it);
  if (it.type === 'note') return frameCentre(noteFrame(it));
  if (it.type === 'table') return frameCentre(tableFrame(it));
  const b = itemBox(it);
  return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
}
