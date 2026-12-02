import { describe, expect, it } from 'vitest';
import { PAPER_COLORS, SIZE_IDS, pageSize, TEMPLATES } from '../model/paper';
import type { Rotation } from '../model/types';
import { drawPaper, paperGeometry, paperScale, RULE_GAP } from './paper';

/** Minimal 2D context that counts drawing calls. */
function fakeCtx() {
  const n = { stroke: 0, fill: 0, fillRect: 0, segs: 0 };
  const noop = () => undefined;
  const ctx = {
    save: noop, restore: noop, beginPath: noop, transform: noop, arc: noop,
    moveTo: () => { n.segs++; }, lineTo: noop,
    stroke: () => { n.stroke++; }, fill: () => { n.fill++; }, fillRect: () => { n.fillRect++; },
    strokeStyle: '', fillStyle: '', lineWidth: 1,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, n };
}

const inside = (flat: number[], w: number, h: number) => flat.every((v, i) => (i % 2 === 0 ? v >= -0.01 && v <= w + 0.01 : v >= -0.01 && v <= h + 0.01));

describe('templates', () => {
  it('every template draws for every size, orientation, colour and turn', () => {
    for (const t of TEMPLATES) for (const id of SIZE_IDS) for (const land of [false, true]) {
      const { w, h } = pageSize(id, land);
      const g = paperGeometry(t, w, h);
      expect(inside(g.lines, w, h) && inside(g.accents, w, h) && inside(g.dots, w, h), `${t} ${id} ${land}`).toBe(true);
      if (t !== 'blank') expect(g.lines.length + g.accents.length + g.dots.length, `${t} ${id}`).toBeGreaterThan(0);
      for (const color of PAPER_COLORS) for (const rotation of [0, 90] as Rotation[]) {
        const { ctx, n } = fakeCtx();
        drawPaper(ctx, { template: t, color, rotation }, w, h, 2);
        expect(n.fillRect).toBe(1);
        if (t !== 'blank') {
          expect(n.stroke + n.fill).toBeGreaterThan(0);
          expect(n.segs).toBeGreaterThan(0);
        }
      }
    }
  });

  it('A4 layouts are unchanged; spacing grows with the page and shrinks for A5', () => {
    expect(paperScale(595, 842)).toBe(1);
    expect(paperScale(612, 792)).toBe(1);
    expect(paperScale(842, 595)).toBe(1);
    const gap = (w: number, h: number) => { const l = paperGeometry('ruled', w, h).lines; return l[5] - l[1]; };
    expect(gap(595, 842)).toBe(RULE_GAP);
    expect(gap(420, 595)).toBeLessThan(RULE_GAP);
    expect(gap(842, 1191)).toBeGreaterThan(RULE_GAP);
    expect(gap(768, 1024)).toBeGreaterThan(RULE_GAP);
    expect(gap(842, 1191) / gap(420, 595)).toBeLessThan(2.2);
    // Roughly the same number of ruled lines on A5 and A3 as on A4.
    const count = (w: number, h: number) => paperGeometry('ruled', w, h).lines.length / 4;
    expect(Math.abs(count(420, 595) - count(595, 842))).toBeLessThan(8);
    expect(Math.abs(count(842, 1191) - count(595, 842))).toBeLessThan(8);
  });

  it('planners and music keep their structure', () => {
    const m = paperGeometry('monthly', 595, 842);
    expect(m.lines.length / 4).toBe(6 + 4); // inner verticals + row lines
    const staffLines = paperGeometry('music', 595, 842).lines.length / 4;
    expect(staffLines % 5).toBe(0);
    expect(paperGeometry('guitarTab', 842, 595).lines.length / 4 % 6).toBe(0);
    const f = paperGeometry('flashcard', 595, 842);
    expect(f.accents.slice(0, 4)).toEqual([0, 421, 595, 421]);
    expect(paperGeometry('columns3', 595, 842).accents.length / 4).toBe(1 + 2);
  });
});
