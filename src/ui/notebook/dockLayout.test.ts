import { describe, expect, it } from 'vitest';
import { BTN, fitsWithoutScroll, pinSlots, ROW1, row1Width } from './dockLayout';

describe('dock row 1', () => {
  it('holds the ten default pins and the "more" button', () => {
    expect(ROW1.tools).toBe(11);
  });
  it('fits an iPad in portrait (768 px) with every default pin, and still with two spare slots', () => {
    expect(row1Width()).toBe(14 * BTN + 1 * 9 + 10); // home button moved to the tab strip
    expect(pinSlots(768)).toBeGreaterThanOrEqual(10);
    expect(pinSlots(1024)).toBeGreaterThanOrEqual(10);
    expect(pinSlots(375)).toBeLessThan(10);
    expect(fitsWithoutScroll(768)).toBe(true);
    expect(fitsWithoutScroll(768, 2)).toBe(true);
  });
  it('would scroll on a phone', () => {
    expect(fitsWithoutScroll(375, 0)).toBe(false);
  });
});
