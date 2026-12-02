import { describe, expect, it } from 'vitest';
import { toPage, toScreen, zoomAt, type View } from './view';

describe('view transform', () => {
  const v: View = { scale: 1.7, tx: 40, ty: -120 };

  it('screen -> page -> screen round-trips', () => {
    const [px, py] = toPage(v, 300, 450);
    const [sx, sy] = toScreen(v, px, py);
    expect(sx).toBeCloseTo(300);
    expect(sy).toBeCloseTo(450);
  });

  it('zoom around a point keeps that point fixed', () => {
    const before = toPage(v, 220, 310);
    const z = zoomAt(v, 220, 310, 2.5);
    expect(z.scale).toBeCloseTo(4.25);
    const after = toPage(z, 220, 310);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
  });

  it('clamps scale to 0.5..8', () => {
    expect(zoomAt(v, 0, 0, 100).scale).toBe(8);
    expect(zoomAt(v, 0, 0, 0.01).scale).toBe(0.5);
  });
});
