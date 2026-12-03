/**
 * Dock pins, pure. Row 1 shows the pinned tools in the user's order; on a narrow screen the ones
 * with the lowest priority move to the "more" tray first (see toolRegistry.tsx for the tools).
 */
export type DockId = 'pen' | 'pencil' | 'highlighter' | 'eraser' | 'lasso' | 'shape' | 'text' | 'image' | 'tape' | 'laser' | 'ruler' | 'zoom' | 'sticky' | 'table' | 'textselect' | 'elements' | 'record' | 'timer';

/** Every dock tool, in default order. */
export const DOCK_IDS: DockId[] = ['pen', 'pencil', 'highlighter', 'eraser', 'lasso', 'shape', 'text', 'image', 'tape', 'laser', 'textselect'];
export const DEFAULT_PINS: DockId[] = DOCK_IDS.filter((id) => id !== 'textselect');
/** On/off overlays and insert actions (not drawing tools): in the tray unless pinned. */
export const TOGGLE_IDS: DockId[] = ['ruler', 'zoom', 'sticky', 'table', 'elements', 'record', 'timer'];
/** Kept longest when space runs out (first = last to go). */
export const PRIORITY: DockId[] = ['pen', 'eraser', 'lasso', 'highlighter', 'text', 'record', 'shape', 'image', 'pencil', 'tape', 'laser', 'sticky', 'table', 'elements', 'textselect', 'ruler', 'zoom', 'timer'];

/** Known ids only, no repeats. An empty list is allowed (everything in the tray). */
export function normalizePins(raw: unknown[]): DockId[] {
  const out: DockId[] = [];
  const known = [...DOCK_IDS, ...TOGGLE_IDS];
  for (const v of raw) if (known.includes(v as DockId) && !out.includes(v as DockId)) out.push(v as DockId);
  return out;
}

/** Pin `id` at position `at` (end by default); moving an already pinned tool reorders it. */
export function pinAt(pins: DockId[], id: DockId, at = pins.length): DockId[] {
  const out = pins.filter((p) => p !== id);
  out.splice(Math.max(0, Math.min(at, out.length)), 0, id);
  return out;
}

export const unpin = (pins: DockId[], id: DockId): DockId[] => pins.filter((p) => p !== id);

/** Tools not pinned, in default order. */
export const unpinned = (pins: DockId[]): DockId[] => DOCK_IDS.filter((id) => !pins.includes(id));
/** Tools and toggles not pinned (the tray). */
export const unpinnedAll = (pins: DockId[]): DockId[] => [...unpinned(pins), ...TOGGLE_IDS.filter((id) => !pins.includes(id))];

/**
 * What fits in `slots` buttons: the shown pins (user order) and the overflow, which joins the tray.
 * The active tool stays visible when it is pinned.
 */
export function fitPins(pins: DockId[], slots: number, active?: DockId): { shown: DockId[]; overflow: DockId[] } {
  if (pins.length <= slots) return { shown: pins, overflow: [] };
  const keep = new Set<DockId>();
  if (active && pins.includes(active) && slots > 0) keep.add(active);
  for (const id of PRIORITY) { if (keep.size >= slots) break; if (pins.includes(id)) keep.add(id); }
  return { shown: pins.filter((p) => keep.has(p)), overflow: pins.filter((p) => !keep.has(p)) };
}
