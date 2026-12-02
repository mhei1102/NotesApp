/** Study tape geometry and reveal state (pure, no DOM). */
import { distSqPointSeg, distSqSegSeg, type Box } from './geometry';
import type { Item, Page, TapeItem } from './types';

/** A drawn path closer than this (page units) to its chord becomes a straight band. */
export const STRAIGHT_TOL = 6;
export const TAPE_SIZE = 22;
/** Corner radius of the band ends. */
export const TAPE_ROUND = 2.5;

/** Max distance of the points of `p` (flat [x, y, ...]) from the chord first → last. */
export function chordDeviation(p: number[]): number {
  const n = p.length;
  if (n < 6) return 0;
  const ax = p[0], ay = p[1], bx = p[n - 2], by = p[n - 1];
  let m = 0;
  for (let i = 2; i < n - 2; i += 2) m = Math.max(m, distSqPointSeg(p[i], p[i + 1], ax, ay, bx, by));
  return Math.sqrt(m);
}

/** Centre line from a dragged path: straight when it deviates < STRAIGHT_TOL, else thinned + smoothed. */
export function tapePath(raw: number[]): number[] {
  const n = raw.length;
  if (n < 4) return raw.slice();
  if (chordDeviation(raw) < STRAIGHT_TOL) return [raw[0], raw[1], raw[n - 2], raw[n - 1]];
  const thin = [raw[0], raw[1]];
  for (let i = 2; i < n; i += 2) {
    const lx = thin[thin.length - 2], ly = thin[thin.length - 1];
    if (Math.hypot(raw[i] - lx, raw[i + 1] - ly) >= 4 || i === n - 2) thin.push(raw[i], raw[i + 1]);
  }
  let p = thin;
  for (let pass = 0; pass < 2; pass++) {
    const q = p.slice();
    for (let i = 2; i < p.length - 2; i += 2) {
      q[i] = (p[i - 2] + 2 * p[i] + p[i + 2]) / 4;
      q[i + 1] = (p[i - 1] + 2 * p[i + 1] + p[i + 3]) / 4;
    }
    p = q;
  }
  return p;
}

export function tapeBox(t: TapeItem): Box {
  const p = t.pts, h = t.size / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  return { x0: x0 - h, y0: y0 - h, x1: x1 + h, y1: y1 + h };
}

/** Does segment a→b with `radius` touch the band? */
export function tapeHit(t: TapeItem, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  const reach = t.size / 2 + radius, r2 = reach * reach, p = t.pts;
  if (p.length < 4) return p.length >= 2 && distSqPointSeg(p[0], p[1], ax, ay, bx, by) <= r2;
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (distSqSegSeg(ax, ay, bx, by, p[i], p[i + 1], p[i + 2], p[i + 3]) <= r2) return true;
  }
  return false;
}

/** Band outline at half-width `half`: left side forwards, right side backwards (flat, closed). */
export function tapeOutline(p: number[], half: number): number[] {
  const n = p.length / 2;
  if (n < 2) return [];
  const left: number[] = [], right: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    let dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    left.push(p[k * 2] - dy * half, p[k * 2 + 1] + dx * half);
    right.push(p[k * 2] + dy * half, p[k * 2 + 1] - dx * half);
  }
  const out = left;
  for (let k = n - 1; k >= 0; k--) out.push(right[k * 2], right[k * 2 + 1]);
  return out;
}

export const isTape = (it: Item): it is TapeItem => it.type === 'tape';

/**
 * Reveal state is saved but not an undo step: it is flipped on the item object itself so every
 * history entry holding it sees the same state (geometry, and so cached bounds, never change).
 */
export function toggleTape(page: Page, id: string): boolean {
  const t = page.items.find((it) => it.id === id);
  if (!t || t.type !== 'tape') return false;
  t.revealed = !t.revealed;
  return true;
}

/** Cover (revealed = false) or reveal every tape of the page. True if any changed. */
export function setAllTapes(page: Page, revealed: boolean): boolean {
  let changed = false;
  for (const it of page.items) if (it.type === 'tape' && it.revealed !== revealed) { it.revealed = revealed; changed = true; }
  return changed;
}

/** Top-most tape within `tol` of (x, y). */
export function topTape(items: readonly Item[], x: number, y: number, tol: number): TapeItem | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.type === 'tape' && tapeHit(it, x, y, x, y, tol)) return it;
  }
  return null;
}
