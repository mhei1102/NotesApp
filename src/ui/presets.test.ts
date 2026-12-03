import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { idbBackend, openIdb } from '../store/backend';
import { Repo } from '../store/repo';
import { hexToHsv, hsvToHex, normalizeHex } from './color';
import {
  currentColor, currentSize, DEFAULT_PREFS, normalizePrefs, PREFS_KEY, selectColor, setColorSlot, setSizeSlot,
} from './presets';

describe('tool presets', () => {
  it('defaults are the colours and sizes the app had before', () => {
    const p = normalizePrefs(undefined);
    expect(p).toEqual(DEFAULT_PREFS);
    expect(p.presets.pen.colors).toEqual(['#1d1d1f', '#1f5fbf', '#d93025', '#188038', '#8e44ad']);
    expect(p.presets.pen.sizes).toEqual([1.4, 2.4, 4]);
    expect(p.presets.highlighter.sizes).toEqual([10, 16, 24]);
    expect(currentColor(p, 'pen')).toBe('#1d1d1f');
    expect(currentSize(p, 'pen')).toBe(2.4);
    expect(p.penStyle).toBe('fountain');
    expect(p.alpha).toBe(0.35);
    expect(p.eraser).toEqual({ size: 1, sizes: [6, 12, 24], mode: 'stroke', filter: 'all', auto: false });
  });

  it('updates one slot without touching the others', () => {
    const p = setColorSlot(DEFAULT_PREFS, 'highlighter', 2, '#ABCDEF');
    expect(p.presets.highlighter.colors[2]).toBe('#abcdef');
    expect(p.presets.highlighter.colors[0]).toBe(DEFAULT_PREFS.presets.highlighter.colors[0]);
    expect(p.presets.pen).toBe(DEFAULT_PREFS.presets.pen);
    expect(DEFAULT_PREFS.presets.highlighter.colors[2]).toBe('#7fd4ff'); // not mutated
    const q = setSizeSlot(p, 'pen', 0, 99);
    expect(q.presets.pen.sizes).toEqual([12, 2.4, 4]); // clamped to the slider range
    expect(setSizeSlot(p, 'highlighter', 1, 2).presets.highlighter.sizes[1]).toBe(4);
    expect(selectColor(q, 'pen', 3).presets.pen.color).toBe(3);
    expect(setColorSlot(p, 'pen', 7, '#000000')).toBe(p); // bad slot ignored
    expect(setColorSlot(p, 'pen', 0, 'red')).toBe(p); // bad colour ignored
  });

  it('repairs bad or partial stored values', () => {
    const p = normalizePrefs({ presets: { pen: { colors: ['#112233', 5], sizes: [-1], color: 9 } }, alpha: 0.9, penStyle: 'crayon', eraser: { size: 2, precise: true } });
    expect(p.presets.pen.colors.slice(0, 2)).toEqual(['#112233', '#1f5fbf']);
    expect(p.presets.pen.sizes[0]).toBe(0.5);
    expect(p.presets.pen.color).toBe(0);
    expect(p.alpha).toBe(0.6);
    expect(p.penStyle).toBe('fountain');
    expect(p.eraser).toEqual({ size: 2, sizes: [6, 12, 24], mode: 'precise', filter: 'all', auto: false }); // old `precise` migrated
  });

  it('round-trips through meta storage', async () => {
    const repo = new Repo(idbBackend(await openIdb('prefs-test')));
    let p = setColorSlot(DEFAULT_PREFS, 'pen', 4, '#ff8800');
    p = setSizeSlot(p, 'shape', 2, 7.5);
    p = {
      ...p, penStyle: 'brush', alpha: 0.5, eraser: { size: 0, sizes: [6, 9.5, 24], mode: 'object', filter: 'tape', auto: true },
      tape: { color: 2, pattern: 'grid', size: 0, sizes: [14, 22, 40] }, pins: ['lasso', 'pen'],
      ink: { ...p.ink, pen: { ...p.ink.pen, stabilize: 0.4, dash: 'dotted' } }, shapes: { ...p.shapes, heads: ['solid', 'open'], snap: true },
    };
    await repo.setMeta(PREFS_KEY, p);
    expect(normalizePrefs(await repo.meta(PREFS_KEY))).toEqual(p);
  });
});

describe('colour conversions', () => {
  it('hex <-> HSV', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 });
    expect(hexToHsv('#00ff00').h).toBe(120);
    expect(hexToHsv('#0000ff').h).toBe(240);
    expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 });
    expect(hexToHsv('#ffffff')).toEqual({ h: 0, s: 0, v: 1 });
    expect(hsvToHex({ h: 60, s: 1, v: 1 })).toBe('#ffff00');
    expect(hsvToHex({ h: 360, s: 1, v: 0.5 })).toBe('#800000');
    for (const c of ['#1d1d1f', '#1f5fbf', '#d93025', '#7fd4ff', '#8e44ad', '#ffe14d', '#123456']) expect(hsvToHex(hexToHsv(c))).toBe(c);
  });
  it('normalises hex input', () => {
    expect(normalizeHex('ABC')).toBe('#aabbcc');
    expect(normalizeHex(' #12ab3F ')).toBe('#12ab3f');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
  });
});
