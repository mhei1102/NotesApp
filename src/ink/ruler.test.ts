import { describe, expect, it } from 'vitest';
import { edgeNear, EDGE_PX, lengthLabel, project, RULER_W, shownAngle, snapAngle, ticks, turned, type RulerState } from './ruler';

const R: RulerState = { cx: 400, cy: 300, angle: 0, unit: 'cm' };

describe('ruler geometry', () => {
  it('snaps to edges near either side only', () => {
    const top = edgeNear(R, 100, 300 - RULER_W / 2 - 10)!;
    expect(top.oy).toBeCloseTo(300 - RULER_W / 2);
    const bottom = edgeNear(R, 100, 300 + RULER_W / 2 + 5)!;
    expect(bottom.oy).toBeCloseTo(300 + RULER_W / 2);
    expect(edgeNear(R, 100, 300 - RULER_W / 2 - EDGE_PX - 1)).toBeNull();
    expect(edgeNear(R, 100, 300)).toBeNull(); // middle of the body
  });
  it('projects onto a rotated edge: every point on one straight line', () => {
    const r = { ...R, angle: 30 };
    const l = edgeNear(r, 400 - 30, 300 + 40)!;
    expect(l).not.toBeNull();
    const pts = [[380, 350], [450, 380], [520, 420], [300, 290]].map(([x, y]) => project(l, x, y));
    for (const [x, y] of pts) {
      // cross product with the direction is 0: on the line
      expect((x - l.ox) * l.uy - (y - l.oy) * l.ux).toBeCloseTo(0, 9);
    }
  });
  it('snaps angles at 0/45/90 with a small magnet', () => {
    expect(snapAngle(2)).toBe(0);
    expect(snapAngle(-2.5)).toBe(0);
    expect(snapAngle(44)).toBe(45);
    expect(snapAngle(92.9)).toBe(90);
    expect(snapAngle(10)).toBe(10);
    expect(snapAngle(50)).toBe(50);
    expect(shownAngle(225)).toBe(45);
  });
  it('two-finger turn adds the change in finger direction', () => {
    expect(turned(10, [0, 0, 100, 0], [0, 0, 100, 100])).toBeCloseTo(55);
  });
  it('cm ticks: mm at normal zoom, coarser when zoomed out', () => {
    const k = 1.5; // px per pt: 1 cm = 42.5 px
    const t = ticks('cm', k, 200);
    expect(t[1].at).toBeCloseTo(4.252, 2); // 1 mm
    expect(t.filter((x) => x.level === 2).length).toBe(5); // 0..4 cm
    expect(t[10]).toMatchObject({ level: 2, label: '1' });
    expect(t[5].level).toBe(1);
    const out = ticks('cm', 0.4, 300); // 1 cm = 11.3 px: 5 mm ticks, labels every 5 cm
    expect(out[1].at).toBeCloseTo(5.67, 1);
    expect(out.filter((x) => x.label).map((x) => x.label).slice(0, 3)).toEqual(['0', '5', '10']);
    const big = ticks('cm', 4, 300);
    expect(big.filter((x) => x.label).length).toBe(big.filter((x) => x.level === 2).length);
  });
  it('inch ticks: sixteenths when there is room', () => {
    const t = ticks('in', 1, 150); // 72 px per inch
    expect(t[1].at).toBeCloseTo(4.5);
    expect(t[8].level).toBe(1);
    expect(t[16]).toMatchObject({ level: 2, label: '1' });
    expect(ticks('in', 0.25, 100)[1].at).toBeCloseTo(4.5); // 18 px/in: quarters
  });
  it('length readout in the unit at the current zoom', () => {
    expect(lengthLabel(72 / 2.54 * 2 * 3, 2, 'cm')).toBe('3.0');
    expect(lengthLabel(144, 1, 'in')).toBe('2.00');
  });
});
