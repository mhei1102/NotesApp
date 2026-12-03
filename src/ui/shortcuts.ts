/**
 * Keyboard shortcuts, one table (pure). The notebook acts on them; the shortcuts sheet lists them.
 * `mod` = ⌘ on Apple keyboards, Ctrl elsewhere; `ctrl` = the Control key itself (tab switching).
 */
import { S } from './strings';

export type ShortcutId =
  | 'pen' | 'pencil' | 'highlighter' | 'eraser' | 'lasso' | 'shape' | 'text' | 'image' | 'ruler' | 'zoomWindow'
  | 'zoomIn' | 'zoomOut' | 'fit' | 'actual' | 'up' | 'down' | 'left' | 'right' | 'pageUp' | 'pageDown' | 'first' | 'last'
  | 'addPage' | 'duplicate' | 'closeTab' | 'nextTab' | 'prevTab' | 'find' | 'lock' | 'nav' | 'timer';

export interface Shortcut {
  id: ShortcutId;
  /** `KeyboardEvent.key` values, lower case. */
  keys: string[];
  mod?: boolean;
  ctrl?: boolean;
  shift?: boolean;
  /** Shown in the sheet (key caps). */
  caps: string;
  label: string;
}

const tool = (id: ShortcutId, key: string, label: string): Shortcut => ({ id, keys: [key], caps: key.toUpperCase(), label });

export const SHORTCUTS: Shortcut[] = [
  tool('pen', 'p', S.pen), tool('pencil', 'c', S.pencil), tool('highlighter', 'h', S.highlighter), tool('eraser', 'e', S.eraser),
  tool('lasso', 'l', S.lasso), tool('shape', 's', S.shape), tool('text', 't', S.text), tool('image', 'i', S.image),
  tool('ruler', 'r', S.ruler), tool('zoomWindow', 'z', S.zoomWindow),
  { id: 'zoomIn', keys: ['=', '+'], mod: true, caps: '⌘ +', label: S.zoomIn },
  { id: 'zoomOut', keys: ['-', '_'], mod: true, caps: '⌘ −', label: S.zoomOut },
  { id: 'fit', keys: ['0'], mod: true, caps: '⌘ 0', label: S.fitWidth },
  { id: 'actual', keys: ['1'], mod: true, caps: '⌘ 1', label: S.actualSize },
  { id: 'up', keys: ['arrowup'], caps: '↑', label: S.scroll },
  { id: 'down', keys: ['arrowdown'], caps: '↓', label: S.scroll },
  { id: 'left', keys: ['arrowleft'], caps: '←', label: S.scroll },
  { id: 'right', keys: ['arrowright'], caps: '→', label: S.scroll },
  { id: 'pageUp', keys: ['pageup'], caps: '⇞', label: S.pageUpDown },
  { id: 'pageDown', keys: ['pagedown'], caps: '⇟', label: S.pageUpDown },
  { id: 'first', keys: ['home'], caps: '↖', label: S.firstLast },
  { id: 'last', keys: ['end'], caps: '↘', label: S.firstLast },
  { id: 'addPage', keys: ['n'], mod: true, shift: true, caps: '⌘ ⇧ N', label: S.addPage },
  { id: 'duplicate', keys: ['d'], mod: true, caps: '⌘ D', label: S.duplicateSel },
  { id: 'closeTab', keys: ['w'], mod: true, caps: '⌘ W', label: S.closeTab },
  { id: 'nextTab', keys: ['tab'], ctrl: true, caps: '⌃ ⇥', label: S.nextTab },
  { id: 'prevTab', keys: ['tab'], ctrl: true, shift: true, caps: '⌃ ⇧ ⇥', label: S.prevTab },
  { id: 'find', keys: ['f'], mod: true, caps: '⌘ F', label: S.find },
  { id: 'lock', keys: ['l'], mod: true, caps: '⌘ L', label: S.lockToggle },
  { id: 'nav', keys: ['\\'], mod: true, caps: '⌘ \\', label: S.navigate },
  { id: 'timer', keys: ['k'], mod: true, shift: true, caps: '⌘ ⇧ K', label: S.timer },
];

/** Typing in a field: no shortcut fires. */
export function isTyping(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object' || !('tagName' in target)) return false;
  const el = target as HTMLElement;
  return !!el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

type KeyLike = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'target'>;

/** The shortcut for this key press, or null. */
export function matchShortcut(e: KeyLike): Shortcut | null {
  if (e.altKey || isTyping(e.target)) return null;
  const key = e.key.toLowerCase();
  const mod = e.metaKey || e.ctrlKey;
  for (const sc of SHORTCUTS) {
    if (!sc.keys.includes(key)) continue;
    if (sc.ctrl) { if (e.ctrlKey && !e.metaKey && e.shiftKey === !!sc.shift) return sc; continue; }
    if (mod !== !!sc.mod) continue;
    // ⌘+ is often typed with Shift ("+"); otherwise Shift must match.
    if (sc.id !== 'zoomIn' && sc.id !== 'zoomOut' && e.shiftKey !== !!sc.shift) continue;
    return sc;
  }
  return null;
}

/** Caps for this platform (Ctrl instead of ⌘ off Apple devices). */
export const capsFor = (sc: Shortcut, apple: boolean) => (apple ? sc.caps : sc.caps.replace('⌘', 'Ctrl'));
