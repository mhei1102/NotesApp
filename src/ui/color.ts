/** Colour conversions for the colour editor (pure). h 0..360, s and v 0..1. */
export interface Hsv { h: number; s: number; v: number }

/** '#abc' / 'abc' / '#aabbcc' -> '#aabbcc' (lower case), or null when not a hex colour. */
export function normalizeHex(input: string): string | null {
  let t = input.trim().toLowerCase();
  if (t.startsWith('#')) t = t.slice(1);
  if (/^[0-9a-f]{3}$/.test(t)) t = t.split('').map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? '#000000';
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const hh = (((h % 360) + 360) % 360) / 60;
  const c = v * s, x = c * (1 - Math.abs((hh % 2) - 1)), m = v - c;
  const [r, g, b] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  const hex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Ready-made colours (3 rows of 8). */
export const READY_COLORS = [
  '#1d1d1f', '#4a4e57', '#8a8f98', '#c7cad1', '#ffffff', '#6b4226', '#a0522d', '#d2a679',
  '#d93025', '#f06292', '#ff7f50', '#f4a300', '#ffe14d', '#c0ca33', '#7cb342', '#188038',
  '#00897b', '#26c6da', '#7fd4ff', '#1f5fbf', '#3949ab', '#8e44ad', '#b39ddb', '#ff9ecb',
];
