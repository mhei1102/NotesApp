import { S } from './strings';

export type DrawTool = 'pen' | 'highlighter';

export const COLORS: Record<DrawTool, string[]> = {
  pen: ['#1d1d1f', '#1f5fbf', '#d93025', '#188038', '#8e44ad'],
  highlighter: ['#ffe14d', '#8df27c', '#7fd4ff', '#ff9ecb', '#ffb054'],
};

export const SIZES: Record<DrawTool, number[]> = {
  pen: [1.4, 2.4, 4],
  highlighter: [10, 16, 24],
};

/** On-screen diameters (px) of the size dots. */
export const SIZE_DOTS = [6, 10, 15];

export const COLOR_NAMES: Record<DrawTool, string[]> = {
  pen: S.penColors,
  highlighter: S.highlighterColors,
};

export const SIZE_NAMES = S.strokeSizes;

/** Which colour/size set a tool uses (shapes use the pen's); null = tool has none (dimmed). */
export function inkOf(tool: string): DrawTool | null {
  if (tool === 'pen' || tool === 'shape') return 'pen';
  if (tool === 'highlighter') return 'highlighter';
  return null;
}
