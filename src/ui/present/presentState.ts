/** Presentation state (pure): page turns, tool, and the life of the temporary ink. */

export type PresentTool = 'laser' | 'dot' | 'pen';

export interface PresentState {
  page: number;
  count: number;
  tool: PresentTool;
  /** Pen ink is stored normally ("keep what I draw"). */
  keep: boolean;
  /** Temporary strokes on the current page (cleared by a page turn, or by switching "keep" on). */
  temp: number;
}

export type PresentAction =
  | { type: 'turn'; step: number }
  | { type: 'page'; page: number; count: number }
  | { type: 'tool'; tool: PresentTool }
  | { type: 'keep'; on: boolean }
  | { type: 'stroke' };

export const startPresent = (page: number, count: number): PresentState => ({ page, count, tool: 'laser', keep: false, temp: 0 });

export function presentReducer(s: PresentState, a: PresentAction): PresentState {
  switch (a.type) {
    case 'turn': {
      const page = Math.max(0, Math.min(s.count - 1, s.page + a.step));
      return page === s.page ? s : { ...s, page, temp: 0 };
    }
    case 'page':
      return a.page === s.page && a.count === s.count ? s : { ...s, page: a.page, count: a.count, temp: a.page === s.page ? s.temp : 0 };
    case 'tool': return { ...s, tool: a.tool };
    case 'keep': return { ...s, keep: a.on, temp: 0 };
    case 'stroke': return s.tool === 'pen' && !s.keep ? { ...s, temp: s.temp + 1 } : s;
  }
}

/** A tap at x on a screen `w` wide: -1 / +1 near the left / right edge, else 0. */
export function edgeStep(x: number, w: number): -1 | 0 | 1 {
  const zone = Math.max(56, w * 0.1);
  return x < zone ? -1 : x > w - zone ? 1 : 0;
}

/** Page step of a key (arrows, page up / down, space), or 0. */
export function keyStep(key: string, shift: boolean): -1 | 0 | 1 {
  if (key === ' ') return shift ? -1 : 1;
  if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown') return 1;
  if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') return -1;
  return 0;
}
