/** Sticky notes: frame, text body, drawing, hit tests, transforms, and ink attached in note-local units. */
import { newId } from '../model/types';
import type { NoteItem, NoteShape } from '../model/rich';
import { editing } from './editstate';
import { frameBox, frameHit, frameToPage, mapFrame, pageToFrame, type Frame } from './frame';
import { strokeHit, type Box } from './geometry';
import { drawStroke } from './pen';
import { roundRectPath } from './richdraw';
import { scaleDoc } from './richmodel';
import { eraseStroke } from './split';
import { drawText } from './text';
import type { Stroke, TextItem, TextStyle } from './types';

export const NOTE_COLORS = ['#fde68a', '#fbcfe8', '#bfdbfe', '#bbf7d0', '#fed7aa', '#ddd6fe'];
export const NOTE_SHAPES: NoteShape[] = ['square', 'wide', 'tall'];
export const NOTE_SIZES: Record<NoteShape, [number, number]> = { square: [170, 170], wide: [250, 150], tall: [150, 240] };
export const NOTE_PAD = 12;
/** Collapsed pin size, page units. */
export const PIN = 26;

type Mat = [number, number, number, number, number, number];

export function newNote(x: number, y: number, color: string, shape: NoteShape, style: TextStyle): NoteItem {
  const [w, h] = NOTE_SIZES[shape];
  return { type: 'note', id: newId(), x: x - w / 2, y: y - h / 2, w, h, rotation: 0, color, shape, text: '', style: { ...style, bg: null }, ink: [] };
}

/** New size for a shape change, keeping the area roughly the same. */
export function reshapeNote(n: NoteItem, shape: NoteShape): NoteItem {
  const [w0, h0] = NOTE_SIZES[n.shape], [w1, h1] = NOTE_SIZES[shape];
  const k = Math.sqrt((n.w * n.h) / (w0 * h0));
  return { ...n, shape, w: w1 * k, h: h1 * k };
}

export const noteFrame = (n: NoteItem): Frame =>
  n.collapsed ? { x: n.x, y: n.y, w: PIN, h: PIN, rotation: n.rotation } : { x: n.x, y: n.y, w: n.w, h: n.h, rotation: n.rotation };
export const noteBox = (n: NoteItem): Box => frameBox(noteFrame(n));
export const noteHit = (n: NoteItem, ax: number, ay: number, bx: number, by: number, r: number) => frameHit(noteFrame(n), ax, ay, bx, by, r);

const bodies = new WeakMap<NoteItem, TextItem>();
/** The note's text as a (virtual) text box in page units: what the editor edits. */
export function noteBody(n: NoteItem): TextItem {
  let b = bodies.get(n);
  if (!b) {
    const [x, y] = frameToPage(noteFrame(n), NOTE_PAD, NOTE_PAD);
    b = { type: 'text', id: `${n.id}/n`, x, y, w: Math.max(10, n.w - 2 * NOTE_PAD), rotation: n.rotation, text: n.text, ...n.style, bg: null };
    if (n.rich) b.rich = n.rich;
    bodies.set(n, b);
  }
  return b;
}
const localBodies = new WeakMap<NoteItem, TextItem>();
const localBody = (n: NoteItem): TextItem => {
  let b = localBodies.get(n);
  if (!b) { b = { ...noteBody(n), x: NOTE_PAD, y: NOTE_PAD, rotation: 0 }; localBodies.set(n, b); }
  return b;
};

/** Edited text written back into the note. */
export function withNoteBody(n: NoteItem, d: TextItem): NoteItem {
  const out: NoteItem = { ...n, text: d.text, style: { font: d.font, fontSize: d.fontSize, color: d.color, bold: d.bold, italic: d.italic, align: d.align, bg: null } };
  if (d.rich) out.rich = d.rich; else delete out.rich;
  return out;
}

export function drawNote(ctx: CanvasRenderingContext2D, n: NoteItem, _dark: boolean): void {
  ctx.save();
  ctx.translate(n.x, n.y);
  if (n.rotation) ctx.rotate(n.rotation);
  if (n.collapsed) {
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    ctx.fillStyle = n.color;
    roundRectPath(ctx, 0, 0, PIN, PIN, 5);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    for (let i = 0; i < 3; i++) ctx.fillRect(PIN * 0.25, PIN * (0.3 + i * 0.17), PIN * (i === 2 ? 0.3 : 0.5), 1.6);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.fillStyle = n.color;
  roundRectPath(ctx, 0, 0, n.w, n.h, 3);
  ctx.fill();
  ctx.restore();
  const fold = Math.min(18, n.w * 0.12, n.h * 0.12);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath(); ctx.moveTo(n.w - fold, n.h); ctx.lineTo(n.w, n.h - fold); ctx.lineTo(n.w, n.h); ctx.closePath(); ctx.fill();
  roundRectPath(ctx, 0, 0, n.w, n.h, 3);
  ctx.clip();
  if (editing.id !== `${n.id}/n`) drawText(ctx, localBody(n), false);
  for (const s of n.ink) drawStroke(ctx, s, false);
  ctx.restore();
}

/** Move / scale / turn: the frame maps, ink and text scale with it (text only on a uniform scale). */
export function transformNote(n: NoteItem, m: Mat): NoteItem {
  const f = mapFrame(n.x, n.y, n.w, n.h, n.rotation, m);
  const uniform = Math.abs(f.sx - f.sy) <= 1e-3 * Math.max(f.sx, f.sy);
  const k = uniform ? f.sx : 1;
  const out: NoteItem = { ...n, x: f.x, y: f.y, rotation: f.rotation };
  if (n.collapsed) return out;
  out.w = Math.max(40, n.w * f.sx); out.h = Math.max(40, n.h * f.sy);
  const sx = out.w / n.w, sy = out.h / n.h, ws = Math.sqrt(sx * sy);
  out.ink = n.ink.map((s) => {
    const pts = s.pts.slice();
    for (let i = 0; i + 1 < pts.length; i += 3) { pts[i] *= sx; pts[i + 1] *= sy; }
    return { ...s, pts, size: s.size * ws };
  });
  if (k !== 1) {
    out.style = { ...n.style, fontSize: Math.min(400, Math.max(4, n.style.fontSize * k)) };
    if (n.rich) out.rich = scaleDoc(n.rich, k);
  }
  return out;
}

/** Share of a stroke's points inside the (expanded) note. */
export function inkShareIn(n: NoteItem, s: Stroke): number {
  if (n.collapsed || n.locked) return 0;
  const f = noteFrame(n);
  let inside = 0, count = 0;
  for (let i = 0; i + 1 < s.pts.length; i += 3) {
    const [lx, ly] = pageToFrame(f, s.pts[i], s.pts[i + 1]);
    count++;
    if (lx >= 0 && ly >= 0 && lx <= n.w && ly <= n.h) inside++;
  }
  return count ? inside / count : 0;
}

/** The stroke moved into the note (note-local units). */
export function attachInk(n: NoteItem, s: Stroke): NoteItem {
  const f = noteFrame(n);
  const pts = s.pts.slice();
  for (let i = 0; i + 1 < pts.length; i += 3) [pts[i], pts[i + 1]] = pageToFrame(f, pts[i], pts[i + 1]);
  return { ...n, ink: [...n.ink, { ...s, pts }] };
}

/** Ink of the note in page units (for tests and export). */
export function noteInkOnPage(n: NoteItem): Stroke[] {
  const f = noteFrame(n);
  return n.ink.map((s) => {
    const pts = s.pts.slice();
    for (let i = 0; i + 1 < pts.length; i += 3) [pts[i], pts[i + 1]] = frameToPage(f, pts[i], pts[i + 1]);
    return { ...s, pts };
  });
}

/** Erase the note's ink along a→b (page units): whole strokes, or only the touched parts when `precise`. Null if nothing changed. */
export function eraseNoteInk(n: NoteItem, ax: number, ay: number, bx: number, by: number, rad: number, precise: boolean): NoteItem | null {
  if (n.collapsed || n.locked || !n.ink.length) return null;
  const f = noteFrame(n);
  const [la, lb] = pageToFrame(f, ax, ay), [lc, ld] = pageToFrame(f, bx, by);
  let changed = false;
  const ink: Stroke[] = [];
  for (const s of n.ink) {
    if (!strokeHit(s, la, lb, lc, ld, rad)) { ink.push(s); continue; }
    changed = true;
    if (precise) ink.push(...(eraseStroke(s, la, lb, lc, ld, rad, newId) ?? [s]));
  }
  return changed ? { ...n, ink } : null;
}
