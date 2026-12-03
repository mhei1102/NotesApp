/** Which gesture a pen-down starts for each drawing tool. */
import type { Ctx, Gesture } from './ctx';
import { startEraser } from './eraser';
import { startInk } from './inktool';
import { startLasso } from './lassotool';
import { startShape } from './shapetool';
import { startTape } from './tapetool';
import { startTextTap, type TextEdit } from './textedit';
import type { BoxStyle, TextStyle, Tool } from './types';

export function startTool(c: Ctx, tool: Tool, pi: number, sx: number, sy: number, pressure: number, text: TextEdit, style: () => TextStyle, box?: () => BoxStyle | undefined): Gesture {
  switch (tool) {
    case 'eraser': return startEraser(c, pi, sx, sy);
    case 'lasso': return startLasso(c, pi, sx, sy);
    case 'shape': return startShape(c, pi, sx, sy);
    case 'text': return startTextTap(c, pi, sx, sy, text, style, box);
    case 'tape': return startTape(c, pi, sx, sy);
    default: return startInk(c, pi, sx, sy, pressure); // pen, pencil, highlighter
  }
}

/** Shift key state on desktop (straight highlighter, keep-ratio toggle). */
export function trackShift(): { down: () => boolean; dispose: () => void } {
  let on = false;
  const set = (e: KeyboardEvent) => { on = e.shiftKey; };
  const off = () => { on = false; };
  window.addEventListener('keydown', set);
  window.addEventListener('keyup', set);
  window.addEventListener('blur', off);
  return {
    down: () => on,
    dispose() { window.removeEventListener('keydown', set); window.removeEventListener('keyup', set); window.removeEventListener('blur', off); },
  };
}
