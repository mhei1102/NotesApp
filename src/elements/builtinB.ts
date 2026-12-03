/** Built-in elements: mind map pieces and generic study diagrams (original vector artwork). */
import type { Item } from '../model/types';
import { arrow, C, el, head, label, line, oval, pen, quad, rect, round, sample, shape, type ElementDef } from './prims';

const cloud = sample((t) => {
  const a = t * Math.PI * 2;
  const r = 1 + 0.13 * Math.abs(Math.sin(a * 4));
  return [70 + 62 * r * Math.cos(a), 42 + 34 * r * Math.sin(a)];
}, 96);

const branch = (dir: 1 | -1): Item[] => {
  const x0 = dir > 0 ? 0 : 120, x1 = dir > 0 ? 120 : 0, cx = 60;
  return [-40, 0, 40].map((dy) => pen(quad(x0, 50, cx, 50 + dy * 0.1, x1, 50 + dy), C.ink));
};

export const MINDMAP: ElementDef[] = [
  el('mm-centre', round(0, 0, 140, 64, C.blue, { fill: C.blue, alpha: 0.16, radius: 16, size: 2.6 })),
  el('mm-oval', oval(0, 0, 120, 60, C.green, { fill: C.green, alpha: 0.16 })),
  el('mm-cloud', pen(cloud, C.purple)),
  el('mm-box', rect(0, 0, 120, 56, C.orange, { fill: C.orange, alpha: 0.14 })),
  el('mm-diamond', shape('diamond', 0, 0, 110, 72, C.pink, { fill: C.pink, alpha: 0.14 })),
  el('mm-hex', shape('hexagon', 0, 0, 120, 60, C.teal, { fill: C.teal, alpha: 0.14 })),
  el('mm-link', line(6, 6, 126, 6, C.ink), oval(0, 0, 12, 12, C.ink, { fill: C.ink, alpha: 1 }), oval(120, 0, 12, 12, C.ink, { fill: C.ink, alpha: 1 })),
  el('mm-elbow', shape('elbow', 0, 0, 120, 60, C.ink, { heads: ['none', 'solid'] })),
  el('mm-branch-r', ...branch(1)),
  el('mm-branch-l', ...branch(-1)),
];

const ticks = (y: number, xs: number[], h = 6) => xs.map((x) => line(x, y - h, x, y + h, C.ink, { size: 1.6 }));
const flowBox = (x: number, color: string) => round(x, 0, 52, 34, color, { fill: color, alpha: 0.14, radius: 6 });
const cycleArc = (a0: number): Item[] => {
  const pts = sample((t) => { const a = a0 + t * 1.6; return [50 + 40 * Math.cos(a), 50 + 40 * Math.sin(a)]; }, 20);
  const a1 = a0 + 1.6, ex = 50 + 40 * Math.cos(a1), ey = 50 + 40 * Math.sin(a1);
  return [pen(pts, C.blue), head(ex, ey, a1 + Math.PI / 2, C.blue)];
};
const tri = (y: number) => { const half = (y / 120) * 70; return line(70 - half, y, 70 + half, y, C.ink); };

export const STUDY: ElementDef[] = [
  el('sd-axes', arrow(10, 130, 10, 0, C.ink), arrow(10, 130, 170, 130, C.ink), ...ticks(130, [50, 90, 130], 4)),
  el('sd-numberline', arrow(0, 20, 200, 20, C.ink, { heads: ['solid', 'solid'] }), ...ticks(20, [30, 65, 100, 135, 170]), label(85, 42, 30, '0', C.ink, { size: 13, bold: false })),
  el('sd-timeline', line(0, 20, 200, 20, C.ink, { size: 2.4 }),
    ...[20, 75, 130, 185].map((x, k) => oval(x - 7, 13, 14, 14, [C.blue, C.green, C.orange, C.purple][k], { fill: [C.blue, C.green, C.orange, C.purple][k], alpha: 1 }))),
  el('sd-venn2', oval(0, 0, 110, 110, C.blue, { fill: C.blue, alpha: 0.12 }), oval(70, 0, 110, 110, C.pink, { fill: C.pink, alpha: 0.12 })),
  el('sd-venn3', oval(0, 0, 100, 100, C.blue, { fill: C.blue, alpha: 0.12 }), oval(60, 0, 100, 100, C.pink, { fill: C.pink, alpha: 0.12 }),
    oval(30, 52, 100, 100, C.green, { fill: C.green, alpha: 0.12 })),
  el('sd-table', rect(0, 0, 180, 30, C.ink, { fill: C.grey, alpha: 0.18, size: 0.5 }), rect(0, 0, 180, 120, C.ink),
    line(60, 0, 60, 120, C.ink, { size: 1.4 }), line(120, 0, 120, 120, C.ink, { size: 1.4 }), line(0, 30, 180, 30, C.ink, { size: 1.4 }), line(0, 75, 180, 75, C.ink, { size: 1.4 })),
  el('sd-flow', flowBox(0, C.blue), arrow(56, 17, 78, 17, C.ink), flowBox(82, C.green), arrow(138, 17, 160, 17, C.ink), flowBox(164, C.orange)),
  el('sd-proscons', round(0, 0, 200, 130, C.ink, { radius: 8 }), line(100, 0, 100, 130, C.ink), line(0, 32, 200, 32, C.ink),
    label(0, 16, 100, '優點', C.green, { size: 15 }), label(100, 16, 100, '缺點', C.red, { size: 15 })),
  el('sd-cycle', ...cycleArc(-Math.PI / 2 + 0.25), ...cycleArc(-Math.PI / 2 + 0.25 + (2 * Math.PI) / 3), ...cycleArc(-Math.PI / 2 + 0.25 + (4 * Math.PI) / 3)),
  el('sd-pyramid', shape('triangle', 0, 0, 140, 120, C.orange, { fill: C.orange, alpha: 0.12 }), tri(40), tri(80)),
  el('sd-checklist', ...[0, 1, 2].flatMap((k) => [round(0, k * 34, 20, 20, C.ink, { radius: 4 }), line(32, k * 34 + 14, 170, k * 34 + 14, C.grey, { size: 1.4 })])),
  el('sd-bars', line(0, 0, 0, 120, C.ink), line(0, 120, 170, 120, C.ink),
    rect(20, 70, 30, 50, C.blue, { fill: C.blue, alpha: 0.5 }), rect(70, 35, 30, 85, C.green, { fill: C.green, alpha: 0.5 }), rect(120, 55, 30, 65, C.orange, { fill: C.orange, alpha: 0.5 })),
];
