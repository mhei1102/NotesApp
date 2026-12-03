/**
 * Dock sizes shared by the CSS (`notebook.css`, same numbers) and the layout test: row 1 must fit
 * an iPad in portrait (768 px) with room for two more tool buttons.
 */
export const BTN = 44;
/** 1 px line + 4 px margin either side. */
export const DIVIDER_W = 9;
export const ROW_PAD = 4;
export const ROW_BORDER = 1;
/** Viewport margin the dock keeps (max-width: calc(100vw - 16px)). */
export const VIEW_MARGIN = 16;

/** Tools: the ten default pins (toolRegistry.tsx) + the "more" button. */
export const ROW1 = { leading: 0, tools: 11, trailing: 3, dividers: 1 };

/** Width of row 1 in CSS px with `spare` extra tool buttons. */
export function row1Width(spare = 0): number {
  const buttons = ROW1.leading + ROW1.tools + spare + ROW1.trailing;
  return buttons * BTN + ROW1.dividers * DIVIDER_W + 2 * (ROW_PAD + ROW_BORDER);
}

export const fitsWithoutScroll = (viewport: number, spare = 0) => row1Width(spare) <= viewport - VIEW_MARGIN;

/** How many pinned tools fit next to the "more" button and the trailing buttons. */
export function pinSlots(viewport: number): number {
  const fixed = (1 + ROW1.trailing) * BTN + ROW1.dividers * DIVIDER_W + 2 * (ROW_PAD + ROW_BORDER);
  return Math.max(1, Math.floor((viewport - VIEW_MARGIN - fixed) / BTN));
}
