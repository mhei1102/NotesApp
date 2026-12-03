/**
 * Whiteboard background: paper colour plus a dot or square grid drawn for the visible region only,
 * as an endless tiling (no cached bitmap). Pitch coarsens when zoomed out so marks stay apart.
 */
import type { Box } from './geometry';
import { DOT, LINE, PAPER_FILL } from './paper';
import { GRID_PITCH } from './paperGeo';
import type { Paper } from './types';

/** Board page size in units, and the board kinds of paper. */
export const BOARD_SIZE = 24000;
export const BOARD_COLORS = ['white', 'cream', 'dark', 'grey'] as const;
export const BOARD_PATTERNS = ['blank', 'dots', 'grid'] as const;

/** Indices i with a0 <= i * pitch <= a1. */
export function tileRange(a0: number, a1: number, pitch: number): [number, number] {
  return [Math.ceil(a0 / pitch), Math.floor(a1 / pitch)];
}

/** Pitch (units) of the pattern at `px` device px per unit: the base pitch times 5^n, at least `minPx` apart. */
export function patternPitch(px: number, minPx = 14, base = GRID_PITCH): number {
  let p = base;
  while (p * px < minPx) p *= 5;
  return p;
}

/** Number of marks drawn for box `b` (tests / budget). */
export function markCount(b: Box, pitch: number): number {
  const [i0, i1] = tileRange(b.x0, b.x1, pitch), [j0, j1] = tileRange(b.y0, b.y1, pitch);
  return Math.max(0, i1 - i0 + 1) * Math.max(0, j1 - j0 + 1);
}

/** Draw the background of box `b` (page-local units; ctx in page units, `px` device px per unit). */
export function drawBoardBg(ctx: CanvasRenderingContext2D, paper: Paper, b: Box, px: number): void {
  ctx.fillStyle = PAPER_FILL[paper.color] ?? '#fff';
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  const t = paper.template;
  if (t !== 'dots' && t !== 'grid') return;
  const pitch = patternPitch(px, t === 'dots' ? 14 : 10);
  const [i0, i1] = tileRange(b.x0, b.x1, pitch), [j0, j1] = tileRange(b.y0, b.y1, pitch);
  ctx.beginPath();
  if (t === 'dots') {
    const r = 1.4 / px;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) ctx.rect(i * pitch - r, j * pitch - r, 2 * r, 2 * r);
    ctx.fillStyle = DOT[paper.color] ?? DOT.white;
    ctx.fill();
    return;
  }
  for (let i = i0; i <= i1; i++) { ctx.moveTo(i * pitch, b.y0); ctx.lineTo(i * pitch, b.y1); }
  for (let j = j0; j <= j1; j++) { ctx.moveTo(b.x0, j * pitch); ctx.lineTo(b.x1, j * pitch); }
  ctx.strokeStyle = LINE[paper.color] ?? LINE.white;
  ctx.lineWidth = 1 / px;
  ctx.stroke();
}
