/** What the tool gestures need from the engine. */
import type { Box } from './geometry';
import type { Change, History } from './history';
import type { PageRect } from './layout';
import { HIGHLIGHT_ALPHA } from './pen';
import type { Scene } from './scene';
import type { Selection } from './selection';
import type { ShapeKind, TapePattern, Tool } from './types';
import type { PenStyle } from './width';

export interface EraserSettings {
  /** Radius in screen px. */
  px: number;
  /** Cut strokes under the eraser instead of removing whole items. */
  precise: boolean;
  highlighterOnly: boolean;
}
export interface TapeSettings { color: string; pattern: TapePattern; size: number }

/** Settings of the drawing tools, set by the UI. */
export interface ToolSettings {
  tool: Tool;
  color: string;
  size: number;
  shape: ShapeKind;
  style: PenStyle;
  /** Highlighter opacity. */
  alpha: number;
  eraser: EraserSettings;
  tape: TapeSettings;
}

export const DEFAULT_TOOLS: ToolSettings = {
  tool: 'pen', color: '#1d1d1f', size: 2.4, shape: 'rect', style: 'fountain', alpha: HIGHLIGHT_ALPHA,
  eraser: { px: 12, precise: false, highlighterOnly: false }, tape: { color: '#f2a65a', pattern: 'solid', size: 22 },
};

export interface Ctx {
  s: Scene;
  history: History;
  liveEl: HTMLCanvasElement;
  sel: Selection;
  changed(c: Change, render?: boolean): void;
  scheduleRender(): void;
  /** Repaint only box `b` (page-local units of page `pi`) of the base canvas on the next frame. */
  renderRegion(pi: number, b: Box): void;
  /** Repaint the base canvas now. */
  renderNow(): void;
  pen(): ToolSettings;
  /** Does a stored asset still exist? (checked before pasting images) */
  assetExists?(id: string): Promise<boolean>;
  /** Short message for the UI. */
  notice?(kind: 'missingImage'): void;
  /** The system clipboard may hold an image: offer "paste" even with nothing copied here. */
  externalPaste?: boolean;
  /** A tap landed on text item `id` of page `pi` (double tap / text tool: edit it). */
  tapText?(pi: number, id: string, edit: boolean): boolean;
}

/** One pointer-down → pointer-up interaction. Coordinates are CSS px of the surface. */
export interface Gesture {
  move(samples: number[], predicted: number[]): void;
  end(): void;
  /** Repaint the live canvas after a resize blanked it. */
  redraw?(): void;
}

/** Screen px -> page-local units of rect `r`. */
export function toLocal(s: Scene, r: PageRect, sx: number, sy: number): [number, number] {
  const v = s.view;
  return [(sx - v.tx) / v.scale - r.x, (sy - v.ty) / v.scale - r.y];
}

/** Live canvas element style: highlighter carries its alpha + blend on the element. */
export function liveStyle(el: HTMLCanvasElement, highlighter = false, dark = false, alpha = HIGHLIGHT_ALPHA): void {
  el.style.opacity = highlighter ? String(alpha) : '1';
  el.style.mixBlendMode = highlighter ? (dark ? 'screen' : 'multiply') : 'normal';
}

export const SELECT_COLOR = '#1f5fbf';
