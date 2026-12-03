/**
 * Ruler geometry, pure. The ruler lives in screen px (it stays put while the page pans); its ticks
 * follow the zoom. Page units are points: 72 per inch.
 */
export type RulerUnit = 'cm' | 'in';
export interface RulerState { cx: number; cy: number; angle: number; unit: RulerUnit }

/** Thickness of the straightedge (screen px). */
export const RULER_W = 72;
/** A stroke starting this close to an edge (screen px, either side) follows it. */
export const EDGE_PX = 22;
/** Magnet around 0/45/90/... degrees. */
export const SNAP_DEG = 3;

export const PT_PER: Record<RulerUnit, number> = { cm: 72 / 2.54, in: 72 };

export const normAngle = (a: number) => ((a % 360) + 360) % 360;

/** Angle with a slight magnet to multiples of 45°. */
export function snapAngle(a: number): number {
  const n = normAngle(a);
  const t = Math.round(n / 45) * 45;
  return Math.abs(n - t) <= SNAP_DEG ? normAngle(t) : n;
}

/** Shown angle, 0–179 (a ruler turned 180° is the same line). */
export const shownAngle = (a: number) => Math.round(normAngle(a)) % 180;

/** A line: origin and unit direction (screen px). */
export interface Line { ox: number; oy: number; ux: number; uy: number }

/** Unit vectors along and across the ruler. */
export function axes(r: RulerState): { ux: number; uy: number; nx: number; ny: number } {
  const a = (r.angle * Math.PI) / 180;
  const ux = Math.cos(a), uy = Math.sin(a);
  return { ux, uy, nx: -uy, ny: ux };
}

/**
 * The edge a stroke starting at (x, y) snaps to, or null. `half`: half the ruler's length.
 * Inside the body or just outside, within EDGE_PX of an edge.
 */
export function edgeNear(r: RulerState, x: number, y: number, half = 4000): Line | null {
  const { ux, uy, nx, ny } = axes(r);
  const dx = x - r.cx, dy = y - r.cy;
  if (Math.abs(dx * ux + dy * uy) > half) return null;
  const d = dx * nx + dy * ny;
  const side = d >= 0 ? 1 : -1;
  if (Math.abs(Math.abs(d) - RULER_W / 2) > EDGE_PX) return null;
  const o = (side * RULER_W) / 2;
  return { ox: r.cx + nx * o, oy: r.cy + ny * o, ux, uy };
}

/** (x, y) projected onto the line. */
export function project(l: Line, x: number, y: number): [number, number] {
  const t = (x - l.ox) * l.ux + (y - l.oy) * l.uy;
  return [l.ox + t * l.ux, l.oy + t * l.uy];
}

/** Position along the line (screen px). */
export const along = (l: Line, x: number, y: number) => (x - l.ox) * l.ux + (y - l.oy) * l.uy;

export interface Tick { at: number; level: 0 | 1 | 2; label?: string }

/**
 * Ticks from 0 to `len` screen px for view scale `scale` (px per point): level 2 = labelled
 * (cm / inch), 1 = half, 0 = finest that stays at least 4 px apart (mm, 1/8 in, …).
 */
export function ticks(unit: RulerUnit, scale: number, len: number): Tick[] {
  const major = PT_PER[unit] * scale;
  const divs = unit === 'cm' ? [10, 2, 1] : [16, 8, 4, 2, 1];
  const sub = divs.find((d) => major / d >= 4) ?? 1;
  // Label every 1, 2, 5, 10… units so labels stay ~28 px apart.
  const every = [1, 2, 5, 10, 20, 50, 100].find((k) => k * major >= 28) ?? 100;
  const out: Tick[] = [];
  const step = major / sub;
  const n = Math.floor(len / step + 1e-9);
  for (let i = 0; i <= n; i++) {
    const at = i * step;
    if (i % sub === 0) {
      const u = i / sub;
      out.push(u % every === 0 ? { at, level: 2, label: String(u) } : { at, level: 2 });
    } else out.push({ at, level: sub % 2 === 0 && i % (sub / 2) === 0 ? 1 : 0 });
  }
  return out;
}

/** Measured length of `screenPx` at view scale `scale`, in the unit, one decimal (two for inches). */
export function lengthLabel(screenPx: number, scale: number, unit: RulerUnit): string {
  const v = screenPx / scale / PT_PER[unit];
  return unit === 'cm' ? v.toFixed(1) : v.toFixed(2);
}

/** Two-finger turn: new angle from the change of the finger-to-finger direction. */
export function turned(angle: number, a0: [number, number, number, number], a1: [number, number, number, number]): number {
  const d0 = Math.atan2(a0[3] - a0[1], a0[2] - a0[0]);
  const d1 = Math.atan2(a1[3] - a1[1], a1[2] - a1[0]);
  return normAngle(angle + ((d1 - d0) * 180) / Math.PI);
}
