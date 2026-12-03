import { describe, expect, it } from 'vitest';
import { edgeStep, keyStep, presentReducer, startPresent } from './presentState';

describe('presentation state', () => {
  it('turns within the notebook and clears temporary ink on a page change', () => {
    let s = startPresent(0, 3);
    s = presentReducer(s, { type: 'tool', tool: 'pen' });
    s = presentReducer(s, { type: 'stroke' });
    s = presentReducer(s, { type: 'stroke' });
    expect(s.temp).toBe(2);
    expect(presentReducer(s, { type: 'turn', step: -1 })).toBe(s); // already first
    s = presentReducer(s, { type: 'turn', step: 1 });
    expect(s).toMatchObject({ page: 1, temp: 0 });
    s = presentReducer(s, { type: 'turn', step: 5 });
    expect(s.page).toBe(2);
  });
  it('keeps temporary ink when the engine reports the same page, clears it on another', () => {
    let s = presentReducer(presentReducer(startPresent(1, 3), { type: 'tool', tool: 'pen' }), { type: 'stroke' });
    s = presentReducer(s, { type: 'page', page: 1, count: 4 });
    expect(s.temp).toBe(1);
    expect(presentReducer(s, { type: 'page', page: 0, count: 4 }).temp).toBe(0);
  });
  it('"keep what I draw" stores strokes instead (no temporary count)', () => {
    let s = presentReducer(startPresent(0, 1), { type: 'tool', tool: 'pen' });
    s = presentReducer(s, { type: 'stroke' });
    s = presentReducer(s, { type: 'keep', on: true });
    expect(s.temp).toBe(0);
    expect(presentReducer(s, { type: 'stroke' }).temp).toBe(0);
    expect(presentReducer(presentReducer(startPresent(0, 1), { type: 'tool', tool: 'dot' }), { type: 'stroke' }).temp).toBe(0);
  });
  it('edges and keys', () => {
    expect(edgeStep(10, 1000)).toBe(-1);
    expect(edgeStep(995, 1000)).toBe(1);
    expect(edgeStep(500, 1000)).toBe(0);
    expect(keyStep(' ', false)).toBe(1);
    expect(keyStep(' ', true)).toBe(-1);
    expect(keyStep('ArrowLeft', false)).toBe(-1);
    expect(keyStep('PageDown', false)).toBe(1);
    expect(keyStep('a', false)).toBe(0);
  });
});
