/** What the tool gestures need from the engine. */
import type { Box } from './geometry';
import type { Change, History } from './history';
import type { PageRect } from './layout';
import { HIGHLIGHT_ALPHA } from './pen';
import type { Scene } from './scene';
import type { Selection } from './selection';
import type { ArrowHead, LineDash, ShapeKind, TapePattern, Tool } from './types';
import type { PencilStyle, PenStyle } from './width';

/** stroke: whole strokes, shapes and tapes; precise: cut strokes; object: any item (images, text too). */
export type EraserMode = 'stroke' | 'precise' | 'object';
export type EraserFilter = 'all' | 'highlighter' | 'tape' | 'shapesHighlighter';
export interface EraserSettings {
  /** Radius in screen px. */
  px: number;
  mode: EraserMode;
  filter: EraserFilter;
}

/** Pen / pencil / highlighter settings, read once when a stroke starts. Defaults change nothing. */
export interface InkSettings {
  /** Pressure sensitivity factor (1 = default). */
  pressure: number;
  /** Tip sharpness 0..1, or null for the style's own default. */
  taper: number | null;
  /** Stroke stabilisation 0..1 (0 = points used as they come). */
  stabilize: number;
  /** Ball pen line style (null = solid). */
  dash: LineDash | null;
  /** Draw-and-hold shape recognition. */
  hold: boolean;
  /** Highlighter: every stroke a straight segment. */
  straight: boolean;
}
export const DEFAULT_INK: InkSettings = { pressure: 1, taper: null, stabilize: 0, dash: null, hold: true, straight: false };

/** Item kinds a lasso may pick. */
export type LassoKind = 'ink' | 'highlighter' | 'shapes' | 'text' | 'images' | 'tape';
export interface LassoSettings { rect: boolean; kinds: Record<LassoKind, boolean> }
export const ALL_KINDS: Record<LassoKind, boolean> = { ink: true, highlighter: true, shapes: true, text: true, images: true, tape: true };

/** New-shape style and the snapping switch. */
export interface ShapeSettings {
  dash: LineDash | null;
  fill: boolean;
  fillAlpha: number;
  heads: [ArrowHead, ArrowHead];
  snap: boolean;
}
export const DEFAULT_SHAPES: ShapeSettings = { dash: null, fill: false, fillAlpha: 0.25, heads: ['none', 'none'], snap: false };
export interface TapeSettings { color: string; pattern: TapePattern; size: number; /** Custom pattern asset, or null. */ image?: string | null }

/** Pen and finger gestures and the hover outline (app preferences). */
export { DEFAULT_GESTURES, type GestureSettings } from './gestureprefs';
import { DEFAULT_GESTURES, type GestureSettings } from './gestureprefs';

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
  ink: InkSettings;
  pencilStyle: PencilStyle;
  lasso: LassoSettings;
  shapes: ShapeSettings;
  gestures: GestureSettings;
  /** Left-handed: the zoom window advances when the pen lifts on its left side. */
  leftHanded: boolean;
  /** Laser as a dot without a trail (presentation). */
  laserDot?: boolean;
}

export const DEFAULT_TOOLS: ToolSettings = {
  tool: 'pen', color: '#1d1d1f', size: 2.4, shape: 'rect', style: 'fountain', alpha: HIGHLIGHT_ALPHA,
  eraser: { px: 12, mode: 'stroke', filter: 'all' }, tape: { color: '#f2a65a', pattern: 'solid', size: 22 },
  ink: DEFAULT_INK, pencilStyle: 'standard', lasso: { rect: false, kinds: ALL_KINDS }, shapes: DEFAULT_SHAPES,
  gestures: DEFAULT_GESTURES, leftHanded: false,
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
  notice?(kind: 'missingImage' | 'noText'): void;
  /** The system clipboard may hold an image: offer "paste" even with nothing copied here. */
  externalPaste?: boolean;
  /** A tap landed on text item `id` of page `pi` (double tap / text tool: edit it). */
  tapText?(pi: number, id: string, edit: boolean, x?: number, y?: number): boolean;
  /** Shift held (desktop): straight highlighter, inverted keep-ratio. */
  shift?(): boolean;
  /** Switch to the lasso (circle to lasso made a selection). */
  useLasso?(): void;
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
