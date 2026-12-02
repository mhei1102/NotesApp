/** Selection actions by name, and the desktop keyboard shortcuts for them. */
import type { Selection } from './selection';

export type SelectionAction = 'cut' | 'copy' | 'duplicate' | 'delete' | 'front' | 'back' | 'fill';

export function runAction(sel: Selection, a: SelectionAction): void {
  switch (a) {
    case 'cut': sel.cut(); break;
    case 'copy': sel.copy(); break;
    case 'duplicate': sel.duplicate(); break;
    case 'delete': sel.remove(); break;
    case 'front': sel.toFront(); break;
    case 'back': sel.toBack(); break;
    case 'fill': sel.toggleFill(); break;
  }
}

const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/** Delete/Backspace, ⌘/Ctrl+C/X/D, arrows (Shift = 10 units), Esc. True when handled. ⌘V is the UI's (paste event). */
export function selectionKey(sel: Selection, e: KeyboardEvent): boolean {
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (!sel.active) return false;
  if (mod) {
    if (k === 'c') runAction(sel, 'copy');
    else if (k === 'x') runAction(sel, 'cut');
    else if (k === 'd') runAction(sel, 'duplicate');
    else return false;
    return true;
  }
  if (k === 'escape') { sel.clear(); return true; }
  if (k === 'delete' || k === 'backspace') { sel.remove(); return true; }
  const a = ARROWS[k];
  if (a) { const step = e.shiftKey ? 10 : 1; sel.nudge(a[0] * step, a[1] * step); return true; }
  return false;
}
