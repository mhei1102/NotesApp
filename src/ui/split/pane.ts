/** Per-pane context for split view (which pane, whether it owns the keyboard, its size). */
import { createContext, useContext } from 'react';

export interface Pane {
  /** Split slot, or null when the notebook fills the screen. */
  slot: 0 | 1 | null;
  /** This pane owns keyboard shortcuts and window-wide events right now. */
  active(): boolean;
  /** Pane width in CSS px (split view only). */
  width?: number;
}

export const SOLO: Pane = { slot: null, active: () => true };
export const PaneContext = createContext<Pane>(SOLO);
export const usePane = () => useContext(PaneContext);

/** The pane rectangle holding `el` (fixed elements inside a pane are placed relative to it). */
export function paneBox(el: Element | null): { left: number; top: number; width: number; height: number } {
  const p = el?.closest('.pane');
  if (!p) return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  const r = p.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}
