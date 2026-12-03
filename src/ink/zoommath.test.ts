import { describe, expect, it } from 'vitest';
import { advance, back, bandScale, bandSize, clampMag, inZone, lineGap, newLine, pageToStrip, stripToPage, type Band } from './zoommath';
import type { Page } from './types';

const PAGE = { w: 595, h: 842 };
const ruled = { w: 595, h: 842, paper: { template: 'ruled', color: 'white' } } as Pick<Page, 'w' | 'h' | 'paper'>;

describe('zoom window', () => {
  const stripW = 1000, stripH = 300;
  const b: Band = { pi: 0, x: 100, y: 200, mag: 3, margin: 40 };
  const k = bandScale(stripW, PAGE.w, b.mag);
  const s = bandSize(stripW, stripH, PAGE.w, b.mag);

  it('maps strip px to page units and back', () => {
    expect(s.w).toBeCloseTo(PAGE.w / 3);
    const [px, py] = stripToPage(b, k, 500, 150);
    expect(px).toBeCloseTo(100 + PAGE.w / 6);
    expect(py).toBeCloseTo(200 + 150 / k);
    const [sx, sy] = pageToStrip(b, k, px, py);
    expect(sx).toBeCloseTo(500);
    expect(sy).toBeCloseTo(150);
  });
  it('magnification stays within 2–5×', () => {
    expect(clampMag(1)).toBe(2);
    expect(clampMag(9)).toBe(5);
  });
  it('advance zone: right 20 %, left 20 % when left-handed', () => {
    expect(inZone(850, stripW)).toBe(true);
    expect(inZone(700, stripW)).toBe(false);
    expect(inZone(150, stripW, true)).toBe(true);
    expect(inZone(850, stripW, true)).toBe(false);
  });
  it('advances by 70 % of the band, stops at the right edge, then returns one line lower', () => {
    const gap = lineGap(ruled);
    expect(gap).toBe(28);
    let x = { ...b, x: 40 };
    x = advance(x, s, PAGE, gap);
    expect(x.x).toBeCloseTo(40 + s.w * 0.7);
    x = advance(advance(x, s, PAGE, gap), s, PAGE, gap);
    expect(x.x).toBeCloseTo(PAGE.w - s.w); // clamped at the right edge
    expect(x.y).toBe(200);
    x = advance(x, s, PAGE, gap);
    expect(x.x).toBe(40); // the margin
    expect(x.y).toBe(228);
  });
  it('without lines the new line is one band height', () => {
    const blank = { ...ruled, paper: { template: 'blank', color: 'white' } } as typeof ruled;
    expect(lineGap(blank)).toBe(0);
    expect(newLine(b, s, PAGE, 0).y).toBeCloseTo(200 + s.h);
  });
  it('grid paper has a line gap too; moving left stops at the page edge', () => {
    expect(lineGap({ ...ruled, paper: { template: 'grid', color: 'white' } } as typeof ruled)).toBeGreaterThan(10);
    expect(back({ ...b, x: 20 }, s, PAGE).x).toBe(0);
  });
  it('stays on the page at the bottom', () => {
    const low = newLine({ ...b, y: PAGE.h - s.h }, s, PAGE, 28);
    expect(low.y).toBeCloseTo(PAGE.h - s.h);
  });
});
