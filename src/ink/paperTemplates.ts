/** Layout of every built-in paper template for a page of w×h units (pure). */
import type { Template } from '../model/types';
import {
  CORNELL_CUE, CORNELL_HEADER, CORNELL_SUMMARY, empty, GRID_PITCH, gridStart, markA, markQ, paperScale, rect, ruled,
  RULE_GAP, RULE_TOP, type PaperGeometry,
} from './paperGeo';

type Build = (g: PaperGeometry, w: number, h: number, u: number) => void;

const lined = (gap: number): Build => (g, w, h, u) => ruled(g.lines, 0, w, RULE_TOP * u, h - (gap * u) / 2, gap * u);

function columns(n: number): Build {
  return (g, w, h, u) => {
    const m = 36 * u, gut = 24 * u, top = RULE_TOP * u, gap = RULE_GAP * u;
    const cw = (w - 2 * m - (n - 1) * gut) / n;
    g.accents.push(m, top - gap, w - m, top - gap);
    for (let k = 0; k < n; k++) {
      const x0 = m + k * (cw + gut);
      ruled(g.lines, x0, x0 + cw, top, h - m, gap);
      if (k > 0) g.accents.push(x0 - gut / 2, top - gap, x0 - gut / 2, h - m);
    }
  };
}

/** Rows with a small box at the left, starting at `from`. Returns the last row line. */
function boxRows(g: PaperGeometry, w: number, h: number, u: number, from: number): number {
  const m = 36 * u, row = 32 * u, box = 11 * u;
  let last = from;
  for (let y = from; y <= h - m; y += row) {
    g.lines.push(m + box + 10 * u, y, w - m, y);
    rect(g.accents, m, y - box - 7 * u, m + box, y - 7 * u);
    last = y;
  }
  return last;
}

function grid(g: PaperGeometry, w: number, h: number, u: number): void {
  const p = GRID_PITCH * u;
  for (let x = gridStart(w, p); x < w; x += p) g.lines.push(x, 0, x, h);
  for (let y = gridStart(h, p); y < h; y += p) g.lines.push(0, y, w, y);
}

function dots(g: PaperGeometry, w: number, h: number, u: number): void {
  const p = GRID_PITCH * u;
  for (let y = gridStart(h, p); y < h; y += p) for (let x = gridStart(w, p); x < w; x += p) g.dots.push(x, y);
}

function cornell(g: PaperGeometry, w: number, h: number, u: number): void {
  const sy = h - CORNELL_SUMMARY * u, cue = Math.min(CORNELL_CUE * u, w * 0.3), head = CORNELL_HEADER * u;
  g.accents.push(0, head, w, head, cue, head, cue, sy, 0, sy, w, sy);
  ruled(g.lines, cue, w, RULE_TOP * u, sy - (RULE_GAP * u) / 2, RULE_GAP * u);
}

function staves(count: number, gapPt: number, spacePt: number): Build {
  return (g, w, h, u) => {
    const m = 36 * u, lg = gapPt * u, staff = (count - 1) * lg;
    for (let y = 72 * u; y + staff <= h - m; y += staff + spacePt * u) {
      for (let i = 0; i < count; i++) g.lines.push(m, y + i * lg, w - m, y + i * lg);
      g.accents.push(m, y, m, y + staff, w - m, y, w - m, y + staff);
    }
  };
}

function accounting(g: PaperGeometry, w: number, h: number, u: number): void {
  const m = 36 * u, row = 24 * u, money = 70 * u, hdr = RULE_TOP * u;
  g.accents.push(m, hdr - row, w - m, hdr - row, m, hdr, w - m, hdr);
  let last = hdr;
  for (let y = hdr + row; y <= h - m; y += row) { g.lines.push(m, y, w - m, y); last = y; }
  for (const x of [m, m + 60 * u, w - m - 3 * money, w - m - 2 * money, w - m - money, w - m]) g.accents.push(x, hdr - row, x, last);
}

function weekly(g: PaperGeometry, w: number, h: number, u: number): void {
  const m = 36 * u, gut = 12 * u, top = 72 * u;
  const cols = w > h ? 4 : 2, rows = 8 / cols;
  const cw = (w - 2 * m - (cols - 1) * gut) / cols, rh = (h - top - m - (rows - 1) * gut) / rows;
  for (let i = 0; i < 8; i++) {
    const x0 = m + (i % cols) * (cw + gut), y0 = top + Math.floor(i / cols) * (rh + gut);
    rect(g.accents, x0, y0, x0 + cw, y0 + rh);
    if (i < 7) g.lines.push(x0, y0 + 24 * u, x0 + cw, y0 + 24 * u);
    else ruled(g.lines, x0 + 8 * u, x0 + cw - 8 * u, y0 + RULE_GAP * u, y0 + rh - 8 * u, RULE_GAP * u);
  }
}

function monthly(g: PaperGeometry, w: number, h: number, u: number): void {
  const m = 36 * u, top = RULE_TOP * u, head = 22 * u, bottom = h - m;
  const cw = (w - 2 * m) / 7, rh = (bottom - top - head) / 5;
  rect(g.accents, m, top, w - m, bottom);
  g.accents.push(m, top + head, w - m, top + head);
  for (let c = 1; c < 7; c++) g.lines.push(m + c * cw, top, m + c * cw, bottom);
  for (let r = 1; r < 5; r++) g.lines.push(m, top + head + r * rh, w - m, top + head + r * rh);
}

function flashcard(g: PaperGeometry, w: number, h: number, u: number): void {
  const s = 10 * u, pad = 16 * u;
  g.accents.push(0, h / 2, w, h / 2);
  markQ(g.accents, pad, pad, s);
  markA(g.accents, pad, h / 2 + pad, s);
}

const BUILD: Record<Template, Build> = {
  blank: () => undefined,
  ruled: lined(RULE_GAP),
  ruledNarrow: lined(22),
  ruledWide: lined(34),
  legal: (g, w, h, u) => {
    lined(RULE_GAP)(g, w, h, u);
    g.accents.push(64 * u, 0, 64 * u, h, 68 * u, 0, 68 * u, h, 0, (RULE_TOP - RULE_GAP) * u, w, (RULE_TOP - RULE_GAP) * u);
  },
  grid,
  dots,
  cornell,
  columns1: columns(1),
  columns2: columns(2),
  columns3: columns(3),
  checklist: (g, w, h, u) => { boxRows(g, w, h, u, RULE_TOP * u); },
  todo: (g, w, h, u) => {
    const m = 36 * u;
    rect(g.accents, m, 28 * u, w - m, 84 * u);
    const last = boxRows(g, w, h, u, 84 * u + 40 * u);
    g.accents.push(w - m - 64 * u, 84 * u + 12 * u, w - m - 64 * u, last);
  },
  accounting,
  music: staves(5, 7, 36),
  guitarTab: staves(6, 8, 40),
  weekly,
  monthly,
  flashcard,
};

/** Pure layout of the paper lines/dots for a page of w×h units (unknown ids draw blank). */
export function paperGeometry(t: Template, w: number, h: number): PaperGeometry {
  const g = empty();
  BUILD[t]?.(g, w, h, paperScale(w, h));
  return g;
}
