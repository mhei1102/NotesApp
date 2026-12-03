import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_PREFS, normalizePrefs } from './appPrefs';
import { capsFor, matchShortcut, SHORTCUTS } from './shortcuts';
import { resolveTheme, TOKENS } from './theme';

const key = (k: string, m: Partial<KeyboardEvent> = {}, target: unknown = null) =>
  ({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, target, ...m }) as KeyboardEvent;

describe('shortcut table', () => {
  it('has no duplicate key combinations or ids', () => {
    const combos = SHORTCUTS.flatMap((s) => s.keys.map((k) => `${k}|${!!s.mod}|${!!s.ctrl}|${!!s.shift}`));
    expect(new Set(combos).size).toBe(combos.length);
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
    expect(SHORTCUTS.every((s) => s.label && s.caps)).toBe(true);
  });
  it('matches single keys, ⌘ / Ctrl combos and Ctrl+Tab', () => {
    expect(matchShortcut(key('p'))?.id).toBe('pen');
    expect(matchShortcut(key('R', { shiftKey: true }))).toBeNull(); // Shift+R is not R
    expect(matchShortcut(key('l', { metaKey: true }))?.id).toBe('lock');
    expect(matchShortcut(key('l', { ctrlKey: true }))?.id).toBe('lock');
    expect(matchShortcut(key('+', { metaKey: true, shiftKey: true }))?.id).toBe('zoomIn');
    expect(matchShortcut(key('=', { ctrlKey: true }))?.id).toBe('zoomIn');
    expect(matchShortcut(key('N', { metaKey: true, shiftKey: true }))?.id).toBe('addPage');
    expect(matchShortcut(key('n', { metaKey: true }))).toBeNull();
    expect(matchShortcut(key('Tab', { ctrlKey: true }))?.id).toBe('nextTab');
    expect(matchShortcut(key('Tab', { ctrlKey: true, shiftKey: true }))?.id).toBe('prevTab');
    expect(matchShortcut(key('Tab', { metaKey: true }))).toBeNull();
    expect(matchShortcut(key('\\', { metaKey: true }))?.id).toBe('nav');
    expect(matchShortcut(key('PageDown'))?.id).toBe('pageDown');
    expect(matchShortcut(key('p', { altKey: true }))).toBeNull();
  });
  it('never fires while typing in a field', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      for (const sc of SHORTCUTS) {
        const e = key(sc.keys[0], { metaKey: !!sc.mod, ctrlKey: !!sc.ctrl, shiftKey: !!sc.shift }, { tagName, isContentEditable: false });
        expect(matchShortcut(e)).toBeNull();
      }
    }
    expect(matchShortcut(key('p', {}, { tagName: 'DIV', isContentEditable: true }))).toBeNull();
    expect(matchShortcut(key('p', {}, { tagName: 'DIV', isContentEditable: false }))?.id).toBe('pen');
  });
  it('shows Ctrl instead of ⌘ off Apple keyboards', () => {
    const f = SHORTCUTS.find((s) => s.id === 'find')!;
    expect(capsFor(f, true)).toBe('⌘ F');
    expect(capsFor(f, false)).toBe('Ctrl F');
  });
});

describe('appearance and preferences', () => {
  it('both themes define the same tokens, all non-empty', () => {
    const light = Object.keys(TOKENS.light).sort(), dark = Object.keys(TOKENS.dark).sort();
    expect(dark).toEqual(light);
    for (const k of ['--desk', '--ink', '--hairline', '--glass', '--panel', '--muted', '--on-ink', '--accent']) expect(light).toContain(k);
    expect(Object.values(TOKENS.dark).every(Boolean)).toBe(true);
  });
  it('text tokens contrast with their backgrounds in both modes', () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    for (const t of [TOKENS.light, TOKENS.dark]) {
      expect(ratio(t['--ink'], t['--desk'])).toBeGreaterThan(7);
      expect(ratio(t['--ink'], t['--panel'])).toBeGreaterThan(7);
      expect(ratio(t['--on-ink'], t['--ink'])).toBeGreaterThan(7);
    }
  });
  it('follows the system only when asked', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });
  it('repairs stored preferences', () => {
    expect(normalizePrefs(undefined)).toEqual(DEFAULT_APP_PREFS);
    const p = normalizePrefs({ appearance: 'dark', dock: 'bottom', leftHanded: true, gestures: { scribble: false, hover: 'x' } });
    expect(p).toMatchObject({ appearance: 'dark', dock: 'bottom', leftHanded: true });
    expect(p.gestures).toMatchObject({ scribble: false, hover: true, circleLasso: true });
  });
});
