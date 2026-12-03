import { describe, expect, it } from 'vitest';
import { normalizeExtras } from '../presetsx';
import { DEFAULT_PINS, fitPins, normalizePins, pinAt, unpin, unpinned } from './toolPins';

describe('dock pins', () => {
  it('pin, unpin and reorder', () => {
    let p = unpin(DEFAULT_PINS, 'laser');
    expect(p).not.toContain('laser');
    expect(unpinned(p)).toEqual(['laser', 'textselect']); // select-text starts unpinned
    p = pinAt(p, 'laser', 0);
    expect(p[0]).toBe('laser');
    p = pinAt(p, 'laser', 3); // move
    expect(p.indexOf('laser')).toBe(3);
    expect(p.length).toBe(DEFAULT_PINS.length);
  });
  it('drops low-priority pins first on a narrow screen, keeping the order', () => {
    const { shown, overflow } = fitPins(DEFAULT_PINS, 4);
    expect(shown).toEqual(['pen', 'highlighter', 'eraser', 'lasso']);
    expect(overflow).toEqual(['pencil', 'shape', 'text', 'image', 'tape', 'laser']);
    expect(fitPins(DEFAULT_PINS, 4, 'laser').shown).toContain('laser');
    expect(fitPins(DEFAULT_PINS, 12).overflow).toEqual([]);
  });
  it('repairs stored pins and migrates old eraser prefs', () => {
    expect(normalizePins(['pen', 'pen', 'nope', 'text'])).toEqual(['pen', 'text']);
    const x = normalizeExtras({ eraser: { highlighterOnly: true, precise: true }, pins: ['shape'] }, [6, 12, 24]);
    expect(x.eraser).toMatchObject({ mode: 'precise', filter: 'highlighter' });
    expect(x.pins).toEqual(['shape']);
    expect(normalizeExtras(undefined, [6, 12, 24]).pins).toEqual(DEFAULT_PINS);
  });
});
