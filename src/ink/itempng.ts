/** PNG of a text box, sticky note or table covering its frame plus a margin (PDF export). */
import { drawItem } from './items';
import { noteFrame } from './notes';
import { tableFrame } from './tablelayout';
import { textFrame } from './text';
import type { NoteItem, TableItem, TextItem } from './types';

export type BoxItem = TextItem | NoteItem | TableItem;

export async function textPng(it: BoxItem, dark: boolean, k = 3): Promise<{ png: Blob; x: number; y: number; w: number; h: number }> {
  const f = it.type === 'text' ? textFrame(it) : it.type === 'note' ? noteFrame(it) : tableFrame(it);
  const m = it.type === 'text' ? Math.ceil(it.fontSize * 0.5) : it.type === 'note' ? 14 : Math.ceil(it.borderWidth + 2);
  const w = f.w + 2 * m, h = f.h + 2 * m;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D not available');
  ctx.setTransform(c.width / w, 0, 0, c.height / h, m * (c.width / w), m * (c.height / h));
  drawItem(ctx, { ...it, x: 0, y: 0, rotation: 0 }, dark);
  const png = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
  c.width = c.height = 0;
  return { png, x: -m, y: -m, w, h };
}
