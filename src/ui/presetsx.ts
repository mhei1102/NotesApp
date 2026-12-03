/**
 * The newer tool preferences (batch 10a): per-tool ink settings, eraser mode / filter, lasso and
 * shape settings and the dock pins. Pure; repairs bad or old stored values.
 */
import {
  ALL_KINDS, DEFAULT_INK, DEFAULT_SHAPES, type ArrowHead, type EraserFilter, type EraserMode, type InkSettings, type LassoKind,
  type ShapeSettings,
} from '../ink';
import { DEFAULT_PINS, normalizePins, type DockId } from './notebook/toolPins';

export type InkTool = 'pen' | 'pencil' | 'highlighter';
export const INK_TOOLS: InkTool[] = ['pen', 'pencil', 'highlighter'];

export interface EraserPrefs {
  size: 0 | 1 | 2;
  /** Radius per size slot (screen px). */
  sizes: number[];
  mode: EraserMode;
  filter: EraserFilter;
  /** Go back to the previous tool after one erasing gesture. */
  auto: boolean;
}

export interface Extras {
  ink: Record<InkTool, InkSettings>;
  eraser: EraserPrefs;
  lasso: { rect: boolean; kinds: Record<LassoKind, boolean> };
  shapes: ShapeSettings;
  pins: DockId[];
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? v as Record<string, unknown> : {});
const unit = (v: unknown, d: number, max = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? v as T : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const dashOf = (v: unknown) => (v === 'dashed' || v === 'dotted' ? v : null);
const HEADS: ArrowHead[] = ['none', 'open', 'solid'];

export function normalizeInk(raw: unknown): InkSettings {
  const r = obj(raw), d = DEFAULT_INK;
  return {
    pressure: unit(r.pressure, d.pressure),
    taper: r.taper === null || r.taper === undefined ? null : unit(r.taper, 0),
    stabilize: unit(r.stabilize, d.stabilize),
    dash: dashOf(r.dash),
    hold: bool(r.hold, d.hold),
    straight: bool(r.straight, d.straight),
  };
}

/** Older prefs had `precise` and `highlighterOnly` instead of mode / filter. */
function normalizeEraser(raw: unknown, sizes: number[]): EraserPrefs {
  const e = obj(raw);
  const size = e.size === 0 || e.size === 1 || e.size === 2 ? e.size : 1;
  const mode = oneOf<EraserMode>(e.mode, ['stroke', 'precise', 'object'], e.precise === true ? 'precise' : 'stroke');
  const filter = oneOf<EraserFilter>(e.filter, ['all', 'highlighter', 'tape', 'shapesHighlighter'], e.highlighterOnly === true ? 'highlighter' : 'all');
  return { size, sizes, mode, filter, auto: bool(e.auto, false) };
}

function normalizeShapes(raw: unknown): ShapeSettings {
  const r = obj(raw), d = DEFAULT_SHAPES;
  const h = Array.isArray(r.heads) ? r.heads : [];
  return {
    dash: dashOf(r.dash),
    fill: bool(r.fill, d.fill),
    fillAlpha: Math.max(0.05, unit(r.fillAlpha, d.fillAlpha)),
    heads: [oneOf(h[0], HEADS, d.heads[0]), oneOf(h[1], HEADS, d.heads[1])],
    snap: bool(r.snap, d.snap),
  };
}

export function normalizeExtras(raw: unknown, eraserSizes: number[]): Extras {
  const r = obj(raw), ink = obj(r.ink), l = obj(r.lasso), k = obj(l.kinds);
  const kinds = { ...ALL_KINDS };
  for (const key of Object.keys(kinds) as LassoKind[]) kinds[key] = bool(k[key], true);
  return {
    ink: { pen: normalizeInk(ink.pen), pencil: normalizeInk(ink.pencil), highlighter: normalizeInk(ink.highlighter) },
    eraser: normalizeEraser(r.eraser, eraserSizes.slice()),
    lasso: { rect: bool(l.rect, false), kinds },
    shapes: normalizeShapes(r.shapes),
    pins: Array.isArray(r.pins) ? normalizePins(r.pins) : DEFAULT_PINS.slice(),
  };
}
