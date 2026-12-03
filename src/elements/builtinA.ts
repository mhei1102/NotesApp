/** Built-in elements: notes and labels, stamps, arrows and marks (original vector artwork). */
import { arrow, C, el, head, label, line, oval, pen, quad, rect, round, sample, shape, SW, type ElementDef } from './prims';

const W = 150, H = 100;

/** Paper note: soft fill, outline, faint rules. */
function note(id: string, color: string, rule: string): ElementDef {
  const rules = [34, 56, 78].map((y) => line(16, y, W - 16, y, rule, { size: 1 }));
  return el(id, round(0, 0, W, H, color, { fill: color, alpha: 0.22, radius: 6 }), ...rules);
}

export const NOTES: ElementDef[] = [
  note('note-yellow', C.yellow, '#e6cf86'),
  note('note-pink', C.pink, '#efbfd6'),
  el('note-tab', round(0, 14, W, 86, C.blue, { fill: C.blue, alpha: 0.16, radius: 6 }), round(10, 0, 52, 22, C.blue, { fill: C.blue, alpha: 0.4, radius: 5 })),
  el('note-pill', round(0, 0, 140, 40, C.green, { fill: C.green, alpha: 0.22, radius: 20 })),
  el('note-tag', shape('pentagon', 0, 0, 140, 48, C.orange, { fill: C.orange, alpha: 0.22, pts: [-0.5, -0.5, 0.32, -0.5, 0.5, 0, 0.32, 0.5, -0.5, 0.5] }), oval(14, 18, 12, 12, C.orange)),
  el('note-bubble', round(0, 0, W, 80, C.purple, { fill: C.purple, alpha: 0.18, radius: 18 }),
    shape('triangle', 22, 78, 20, 18, C.purple, { fill: C.purple, alpha: 0.18, rotation: Math.PI })),
  el('note-header', round(0, 0, W, H, C.teal, { radius: 6 }), rect(1, 1, W - 2, 26, C.teal, { fill: C.teal, alpha: 0.3, size: 0.5 }), line(0, 27, W, 27, C.teal)),
  el('note-flag', round(0, 0, W, 64, C.red, { fill: C.red, alpha: 0.1, radius: 6 }), rect(0, 0, 8, 64, C.red, { fill: C.red, alpha: 1, size: 0.5 })),
];

/** Rounded stamp border with a bold word inside. */
function word(id: string, text: string, color: string): ElementDef {
  const w = 30 + text.length * 22;
  return el(id, round(0, 0, w, 40, color, { fill: color, alpha: 0.1, radius: 10, size: 2.4 }), label(0, 20, w, text, color, { size: 18 }));
}

/** Round stamp holding a symbol (items drawn in a 44 × 44 box). */
const disc = (id: string, color: string, ...inner: ElementDef['items']) =>
  el(id, round(0, 0, 44, 44, color, { fill: color, alpha: 0.1, radius: 22, size: 2.4 }), ...inner);

export const STAMPS: ElementDef[] = [
  word('st-important', '重要', C.red),
  word('st-review', '待覆習', C.orange),
  word('st-exam', '考試', C.purple),
  word('st-question', '疑問', C.blue),
  word('st-done', '完成', C.green),
  word('st-key', '重點', C.pink),
  word('st-remember', '記住', C.teal),
  disc('st-check', C.green, pen([12, 23, 19, 31, 33, 14], C.green, 3)),
  disc('st-cross', C.red, pen([14, 14, 30, 30], C.red, 3), pen([30, 14, 14, 30], C.red, 3)),
  disc('st-star', C.yellow, shape('star', 10, 10, 24, 24, C.yellow, { fill: C.yellow, alpha: 0.6 })),
  disc('st-bang', C.orange, label(0, 22, 44, '!', C.orange, { size: 22 })),
  disc('st-ask', C.blue, label(0, 22, 44, '?', C.blue, { size: 22 })),
];

const curl = quad(0, 50, 50, -10, 100, 30);
const brace = [
  ...quad(18, 0, 8, 0, 8, 12, 8), ...quad(8, 12, 8, 30, 0, 36, 8).slice(2),
  ...quad(0, 36, 8, 42, 8, 60, 8).slice(2), ...quad(8, 60, 8, 72, 18, 72, 8).slice(2),
];
const wave = sample((t) => [t * 120, 6 + 5 * Math.sin(t * Math.PI * 6)], 48);
const loop = sample((t) => { const a = -0.6 + t * (Math.PI * 2 + 0.5); const r = 1 + 0.04 * Math.sin(a * 3); return [60 + 58 * r * Math.cos(a), 34 + 32 * r * Math.sin(a)]; }, 48);

/** Numbered disc 1–9. */
const num = (n: number) => el(`mk-${n}`, oval(0, 0, 32, 32, C.blue, { fill: C.blue, alpha: 1 }), label(0, 16, 32, String(n), C.white, { size: 17 }));

export const MARKS: ElementDef[] = [
  el('mk-arrow', arrow(0, 10, 110, 10, C.ink, { size: 2.4 })),
  el('mk-curve', pen(curl, C.red, 2.4), head(100, 30, Math.atan2(30 - 20, 100 - 75), C.red, 11)),
  el('mk-brace', pen(brace, C.ink)),
  el('mk-wave', pen(wave, C.red)),
  el('mk-loop', pen(loop, C.red, 2.4)),
  el('mk-check', pen([0, 18, 12, 32, 38, 0], C.green, 3.2)),
  el('mk-cross', pen([0, 0, 30, 30], C.red, 3.2), pen([30, 0, 0, 30], C.red, 3.2)),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num),
];

export const BASE_SW = SW;
