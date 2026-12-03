/** Selection actions by name, and the desktop keyboard shortcuts for them. */
import type { AlignMode } from './arrange';
import { align, distribute, flip, setLocked } from './selactions';
import type { Selection } from './selection';

export type SelectionAction =
  | 'cut' | 'copy' | 'duplicate' | 'delete' | 'front' | 'back' | 'fill' | 'lock' | 'unlock' | 'selectAll'
  | 'flipH' | 'flipV' | 'distributeH' | 'distributeV' | `align-${AlignMode}`;

export function runAction(sel: Selection, a: SelectionAction): void {
  switch (a) {
    case 'cut': sel.cut(); break;
    case 'copy': sel.copy(); break;
    case 'duplicate': sel.duplicate(); break;
    case 'delete': sel.remove(); break;
    case 'front': sel.toFront(); break;
    case 'back': sel.toBack(); break;
    case 'fill': sel.toggleFill(); break;
    case 'lock': setLocked(sel, true); break;
    case 'unlock': setLocked(sel, false); break;
    case 'flipH': flip(sel, 'h'); break;
    case 'flipV': flip(sel, 'v'); break;
    case 'distributeH': distribute(sel, 'h'); break;
    case 'distributeV': distribute(sel, 'v'); break;
    case 'selectAll': break; // needs the page: the engine handles it
    default: align(sel, a.slice(6) as AlignMode);
  }
}

const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/** Delete/Backspace, ⌘/Ctrl+C/X/D, arrows (Shift = 10 units), Esc. True when handled. ⌘V is the UI's (paste event). */
export function selectionKey(sel: Selection, e: KeyboardEvent): boolean {
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (!sel.active) return false;
  if (sel.locked()) { if (k !== 'escape') return false; sel.clear(); return true; }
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
