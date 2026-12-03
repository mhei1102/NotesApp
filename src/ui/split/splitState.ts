/**
 * Split view state (pure). Two slots ('a' = 0, 'b' = 1) each hold a notebook id (the same id twice
 * is allowed). `left` says which slot is shown first, so swapping never remounts a pane.
 */

export type Slot = 0 | 1;

export interface SplitState {
  ids: [string, string];
  /** Slot shown on the left (or on top when stacked). */
  left: Slot;
  /** Slot last touched: owns the dock, keys, find, undo. */
  focus: Slot;
  /** Share of the width (or height) given to the left / top pane. */
  ratio: number;
}

export const MIN_RATIO = 0.3;
export const MAX_RATIO = 0.7;
/** Narrower than this (CSS px): no side-by-side panes. */
export const SPLIT_MIN_W = 900;

export const clampRatio = (r: number) => (Number.isFinite(r) ? Math.max(MIN_RATIO, Math.min(MAX_RATIO, r)) : 0.5);

/** Panes side by side when wide enough and not portrait-narrow; otherwise stacked. */
export const splitAxis = (w: number, h: number): 'row' | 'column' => (w >= SPLIT_MIN_W && w >= h ? 'row' : 'column');

export type SplitAction =
  | { type: 'openBeside'; current: string; other: string }
  | { type: 'swap' }
  | { type: 'focus'; slot: Slot }
  | { type: 'ratio'; ratio: number }
  | { type: 'resetRatio' }
  | { type: 'replace'; id: string }
  | { type: 'close'; slot: Slot }
  | { type: 'route'; id: string };

export function splitReducer(s: SplitState | null, a: SplitAction): SplitState | null {
  switch (a.type) {
    case 'openBeside':
      // The current notebook stays on the left; the new one opens on the right and takes focus.
      return { ids: [a.current, a.other], left: 0, focus: 1, ratio: s ? s.ratio : 0.5 };
    case 'close': return null;
    case 'route':
      // Opening a notebook that is not in the split (library, link) leaves split view.
      if (!s || !s.ids.includes(a.id)) return null;
      return s.ids[s.focus] === a.id ? s : { ...s, focus: s.ids[0] === a.id ? 0 : 1 };
  }
  if (!s) return s;
  switch (a.type) {
    case 'swap': return { ...s, left: other(s.left), ratio: 1 - s.ratio };
    case 'focus': return s.focus === a.slot ? s : { ...s, focus: a.slot };
    case 'ratio': { const ratio = clampRatio(a.ratio); return ratio === s.ratio ? s : { ...s, ratio }; }
    case 'resetRatio': return { ...s, ratio: 0.5 };
    case 'replace': {
      // A tab picked in split view goes into the focused pane.
      const ids = [...s.ids] as [string, string];
      ids[s.focus] = a.id;
      return { ...s, ids };
    }
  }
}

export const other = (s: Slot): Slot => (s === 0 ? 1 : 0);

/** The notebook left open when a pane closes. */
export const survivor = (s: SplitState, closed: Slot) => s.ids[other(closed)];

/** The stored value, repaired (anything malformed means "no split"). */
export function normalizeSplit(raw: unknown): SplitState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SplitState>;
  if (!Array.isArray(r.ids) || r.ids.length !== 2 || !r.ids.every((x) => typeof x === 'string' && x)) return null;
  const slot = (v: unknown): Slot => (v === 1 ? 1 : 0);
  return { ids: [r.ids[0], r.ids[1]], left: slot(r.left), focus: slot(r.focus), ratio: clampRatio(Number(r.ratio)) };
}

/** Slot order on screen: [first, second]. */
export const order = (s: SplitState): [Slot, Slot] => [s.left, other(s.left)];
