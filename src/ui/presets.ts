/**
 * Tool preferences kept in `meta` (key `toolPrefs`): 5 colour and 3 size slots per tool, the
 * selected slot, pen style, highlighter opacity, eraser and tape settings. Pure.
 */
import type { PenStyle } from '../ink';
import type { TapePattern } from '../model/types';

export const PREFS_KEY = 'toolPrefs';
export type PresetTool = 'pen' | 'highlighter' | 'shape' | 'text';
export const PRESET_TOOLS: PresetTool[] = ['pen', 'highlighter', 'shape', 'text'];

export interface ToolPreset { colors: string[]; sizes: number[]; color: number; size: number }
export type EraserSize = 0 | 1 | 2;
export interface ToolPrefs {
  presets: Record<PresetTool, ToolPreset>;
  penStyle: PenStyle;
  /** Highlighter opacity 0.2..0.6. */
  alpha: number;
  eraser: { size: EraserSize; precise: boolean; highlighterOnly: boolean };
  tape: { color: number; pattern: TapePattern; size: number };
}

/** Slider range per tool (page units). */
export const SIZE_RANGE: Record<PresetTool, [number, number]> = {
  pen: [0.5, 12], highlighter: [4, 40], shape: [0.5, 12], text: [10, 72],
};
export const ALPHA_RANGE: [number, number] = [0.2, 0.6];

const PEN_COLORS = ['#1d1d1f', '#1f5fbf', '#d93025', '#188038', '#8e44ad'];
export const DEFAULT_PREFS: ToolPrefs = {
  presets: {
    pen: { colors: PEN_COLORS, sizes: [1.4, 2.4, 4], color: 0, size: 1 },
    highlighter: { colors: ['#ffe14d', '#8df27c', '#7fd4ff', '#ff9ecb', '#ffb054'], sizes: [10, 16, 24], color: 0, size: 1 },
    shape: { colors: PEN_COLORS, sizes: [1.4, 2.4, 4], color: 0, size: 1 },
    text: { colors: PEN_COLORS, sizes: [12, 16, 24], color: 0, size: 1 },
  },
  penStyle: 'fountain',
  alpha: 0.35,
  eraser: { size: 1, precise: false, highlighterOnly: false },
  tape: { color: 0, pattern: 'solid', size: 1 },
};

const clamp = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const isIndex = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? v as Record<string, unknown> : {});

function preset(raw: unknown, def: ToolPreset, tool: PresetTool): ToolPreset {
  const r = obj(raw);
  const colors = def.colors.map((c, i) => (Array.isArray(r.colors) && isHex(r.colors[i]) ? r.colors[i] as string : c));
  const sizes = def.sizes.map((v, i) => {
    const x = Array.isArray(r.sizes) ? r.sizes[i] : undefined;
    return typeof x === 'number' && Number.isFinite(x) ? clamp(x, SIZE_RANGE[tool]) : v;
  });
  return { colors, sizes, color: isIndex(r.color, 5) ? r.color : def.color, size: isIndex(r.size, 3) ? r.size : def.size };
}

/** Stored value (any shape, possibly from an older version) -> complete, valid prefs. */
export function normalizePrefs(raw: unknown): ToolPrefs {
  const r = obj(raw), d = DEFAULT_PREFS, e = obj(r.eraser), t = obj(r.tape), p = obj(r.presets);
  return {
    presets: {
      pen: preset(p.pen, d.presets.pen, 'pen'),
      highlighter: preset(p.highlighter, d.presets.highlighter, 'highlighter'),
      shape: preset(p.shape, d.presets.shape, 'shape'),
      text: preset(p.text, d.presets.text, 'text'),
    },
    penStyle: r.penStyle === 'ball' || r.penStyle === 'brush' ? r.penStyle : 'fountain',
    alpha: typeof r.alpha === 'number' && Number.isFinite(r.alpha) ? clamp(r.alpha, ALPHA_RANGE) : d.alpha,
    eraser: {
      size: isIndex(e.size, 3) ? e.size as EraserSize : d.eraser.size,
      precise: e.precise === true,
      highlighterOnly: e.highlighterOnly === true,
    },
    tape: {
      color: isIndex(t.color, 4) ? t.color : 0,
      pattern: t.pattern === 'stripes' || t.pattern === 'grid' ? t.pattern : 'solid',
      size: isIndex(t.size, 3) ? t.size : 1,
    },
  };
}

function withPreset(p: ToolPrefs, tool: PresetTool, patch: Partial<ToolPreset>): ToolPrefs {
  return { ...p, presets: { ...p.presets, [tool]: { ...p.presets[tool], ...patch } } };
}

export function setColorSlot(p: ToolPrefs, tool: PresetTool, i: number, color: string): ToolPrefs {
  if (!isIndex(i, 5) || !isHex(color)) return p;
  const colors = p.presets[tool].colors.slice();
  colors[i] = color.toLowerCase();
  return withPreset(p, tool, { colors });
}

export function setSizeSlot(p: ToolPrefs, tool: PresetTool, i: number, size: number): ToolPrefs {
  if (!isIndex(i, 3) || !Number.isFinite(size)) return p;
  const sizes = p.presets[tool].sizes.slice();
  sizes[i] = clamp(size, SIZE_RANGE[tool]);
  return withPreset(p, tool, { sizes });
}

export const selectColor = (p: ToolPrefs, tool: PresetTool, i: number) => (isIndex(i, 5) ? withPreset(p, tool, { color: i }) : p);
export const selectSize = (p: ToolPrefs, tool: PresetTool, i: number) => (isIndex(i, 3) ? withPreset(p, tool, { size: i }) : p);

export const currentColor = (p: ToolPrefs, tool: PresetTool) => p.presets[tool].colors[p.presets[tool].color];
export const currentSize = (p: ToolPrefs, tool: PresetTool) => p.presets[tool].sizes[p.presets[tool].size];
