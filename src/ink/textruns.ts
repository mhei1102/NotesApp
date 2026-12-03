/**
 * Typed text as positioned lines (text boxes, sticky notes, table cells), for the PDF export's
 * selectable text layer. Each line: its frame, left x, baseline, width, font size and text.
 */
import type { Frame } from './frame';
import { noteBody } from './notes';
import { cellBody, tableLayout } from './tablelayout';
import { richLayout, textFrame } from './text';
import type { Item, TextItem } from './types';

export interface TextRun { frame: Frame; x: number; base: number; w: number; size: number; text: string }

function bodyRuns(t: TextItem): TextRun[] {
  if (!t.text.trim()) return [];
  const frame = textFrame(t);
  const out: TextRun[] = [];
  for (const ln of richLayout(t).lines) {
    const frags = ln.frags.filter((f) => f.text.length);
    if (!frags.length) continue;
    const text = frags.map((f) => f.text).join('');
    if (!text.trim()) continue;
    const x = frags[0].x, last = frags[frags.length - 1];
    out.push({ frame, x, base: ln.base, w: Math.max(1, last.x + last.w - x), size: Math.max(...frags.map((f) => f.st.fontSize)), text });
  }
  return out;
}

export function textRuns(it: Item): TextRun[] {
  if (it.type === 'text') return bodyRuns(it);
  if (it.type === 'note') return it.collapsed ? [] : bodyRuns(noteBody(it));
  if (it.type !== 'table') return [];
  const l = tableLayout(it);
  return l.local.flatMap((row, r) => row.flatMap((_, c) => bodyRuns(cellBody(it, r, c))));
}

/** Linked stretches of rich text (frame-local rects) in text boxes and notes. */
export interface LinkedRun { frame: Frame; x: number; y: number; w: number; h: number; link: NonNullable<Item['link']> }

export function linkedRuns(it: Item): LinkedRun[] {
  const t = it.type === 'text' ? it : it.type === 'note' && !it.collapsed ? noteBody(it) : null;
  if (!t?.rich || !t.rich.paras.some((p) => p.runs.some((r) => r.link))) return [];
  const frame = textFrame(t);
  const out: LinkedRun[] = [];
  for (const ln of richLayout(t).lines) {
    for (const f of ln.frags) if (f.st.link) out.push({ frame, x: f.x, y: ln.y, w: f.w, h: ln.h, link: f.st.link });
  }
  return out;
}
