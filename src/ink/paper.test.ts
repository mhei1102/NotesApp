import { describe, expect, it } from 'vitest';
import { CORNELL_CUE, CORNELL_SUMMARY, GRID_PITCH, paperGeometry } from './paper';

const ys = (flat: number[]) => flat.filter((_, i) => i % 4 === 1);

describe('paperGeometry', () => {
  it('blank has nothing', () => {
    expect(paperGeometry('blank', 595, 842)).toEqual({ lines: [], accents: [], dots: [] });
  });

  it('ruled: 28-unit lines after a top margin, full width', () => {
    const g = paperGeometry('ruled', 595, 842);
    expect(ys(g.lines).slice(0, 3)).toEqual([84, 112, 140]);
    expect(g.lines.slice(0, 4)).toEqual([0, 84, 595, 84]);
    expect(Math.max(...ys(g.lines))).toBeLessThan(842 - 14);
  });

  it('grid: 5 mm pitch, centred', () => {
    expect(GRID_PITCH).toBeCloseTo(14.17, 2);
    const g = paperGeometry('grid', 595, 842);
    const first = (595 % GRID_PITCH) / 2;
    expect(g.lines.slice(0, 4)).toEqual([first, 0, first, 842]);
    expect(g.lines[4]).toBeCloseTo(first + GRID_PITCH);
  });

  it('dots: same pitch as grid', () => {
    const g = paperGeometry('dots', 595, 842);
    const fx = (595 % GRID_PITCH) / 2, fy = (842 % GRID_PITCH) / 2;
    expect(g.dots[0]).toBeCloseTo(fx);
    expect(g.dots[1]).toBeCloseTo(fy);
    expect(g.dots[2]).toBeCloseTo(fx + GRID_PITCH);
    expect(g.dots[3]).toBeCloseTo(fy);
  });

  it('cornell: cue column, summary area and ruled main area', () => {
    const g = paperGeometry('cornell', 595, 842);
    const sy = 842 - CORNELL_SUMMARY;
    // header, cue column line, summary line
    expect(g.accents).toEqual([0, 56, 595, 56, CORNELL_CUE, 56, CORNELL_CUE, sy, 0, sy, 595, sy]);
    expect(g.lines.slice(0, 4)).toEqual([150, 84, 595, 84]);
    expect(Math.max(...ys(g.lines))).toBeLessThan(sy);
  });
});
