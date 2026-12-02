import { describe, expect, it } from 'vitest';
import { BTN, fitsWithoutScroll, ROW1, row1Width } from './dockLayout';

describe('dock row 1', () => {
  it('holds the tape and laser tools', () => {
    expect(ROW1.tools).toBe(9);
  });
  it('fits an iPad in portrait (768 px) with tape + laser, and still with two spare slots', () => {
    expect(row1Width()).toBe(12 * BTN + 1 * 9 + 10); // home button moved to the tab strip
    expect(fitsWithoutScroll(768)).toBe(true);
    expect(fitsWithoutScroll(768, 2)).toBe(true);
  });
  it('would scroll on a phone', () => {
    expect(fitsWithoutScroll(375, 0)).toBe(false);
  });
});
