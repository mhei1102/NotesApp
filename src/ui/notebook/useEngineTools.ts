/** Pushes the tool choice and tool prefs into the engine (settings are read at the next stroke start). */
import { useEffect } from 'react';
import type { Engine, TextStyle, Tool } from '../../ink';
import type { ShapeKind } from '../../model/types';
import { currentColor, currentSize, type PresetTool, type ToolPrefs } from '../presets';
import { TAPE_COLORS } from '../../ink';

export const presetOf = (t: Tool): Exclude<PresetTool, 'text'> | null =>
  (t === 'pen' || t === 'pencil' || t === 'highlighter' || t === 'shape' ? t : null);

export function useEngineTools(engine: Engine | null, tool: Tool, shape: ShapeKind, prefs: ToolPrefs, textStyle: TextStyle): void {
  useEffect(() => {
    if (!engine) return;
    engine.setTool(tool);
    engine.setTextDefaults(textStyle);
    const pt = presetOf(tool), e = prefs.eraser, t = prefs.tape;
    const ink = tool === 'pencil' || tool === 'highlighter' ? prefs.ink[tool] : prefs.ink.pen;
    engine.setOptions({
      shape, style: prefs.penStyle, pencilStyle: prefs.pencilStyle, alpha: prefs.alpha, ink,
      eraser: { px: e.sizes[e.size], mode: e.mode, filter: e.filter },
      tape: { color: TAPE_COLORS[t.color], pattern: t.pattern, size: t.sizes[t.size], image: t.image ?? null },
      lasso: prefs.lasso, shapes: prefs.shapes,
      ...(pt ? { color: currentColor(prefs, pt), size: currentSize(prefs, pt) } : {}),
    });
  }, [engine, tool, shape, prefs, textStyle]);
}
