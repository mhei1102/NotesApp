/** Public engine types. */
import type { Change } from './history';
import type { ObjectApi } from './objects';
import type { PageOps } from './pageops';
import type { SelectionAction } from './selkeys';
import type { SelectionInfo } from './selection';
import type { ToolSettings } from './ctx';
import type { Page, Tool } from './types';

export interface EngineState {
  canUndo: boolean;
  canRedo: boolean;
  /** Most visible page. */
  pageIndex: number;
  pageCount: number;
}

/** Restorable position: page index, zoom, and world offset of the viewport centre from that page's origin. */
export interface SavedView { page: number; scale: number; ox: number; oy: number }

export interface EngineOptions {
  pages: Page[];
  view?: SavedView;
  addPageLabel: string;
  /** Called after every document change (content, paper, page order/set). */
  onChange(change: Change, pages: Page[]): void;
  onView?(v: SavedView): void;
  /** Checked before pasting images copied elsewhere (their asset may have been purged). */
  assetExists?(id: string): Promise<boolean>;
  onNotice?(kind: 'missingImage'): void;
  /** "Paste" with nothing copied here: try the system clipboard (surface px, or null = view centre). */
  onPasteExternal?(at: { x: number; y: number } | null): void;
}

export type { SelectionAction };

/** Input modes: one finger draws (two pan/zoom); read-only: pen and mouse pan, taps only toggle tapes. */
export interface InputMode { fingerDraw: boolean; readOnly: boolean }
export type { Mark } from './scene';

export interface Engine extends PageOps, ObjectApi {
  setTool(tool: Tool): void;
  /** Colour, size, shape kind, pen style, highlighter opacity, eraser and tape settings. */
  setOptions(o: Partial<Omit<ToolSettings, 'tool'>>): void;
  undo(): void;
  redo(): void;
  scrollToPage(i: number): void;
  /** Centre rect `r` (page-local units of page `i`) in the view, keeping the zoom. */
  scrollToRect(i: number, r: { x: number; y: number; w: number; h: number }): void;
  /** Search highlights per page id (null clears). */
  setMarks(m: Map<string, import('./scene').Mark[]> | null): void;
  setInputMode(m: Partial<InputMode>): void;
  pages(): readonly Page[];
  subscribe(fn: (s: EngineState) => void): () => void;
  /** Selection frame for the action bar (called on select, drag start/end, view changes). */
  subscribeSelection(fn: (i: SelectionInfo | null) => void): () => void;
  /** "Paste here" offer (long-press / right-click on empty paper with the lasso), in surface px. */
  subscribeBubble(fn: (b: { x: number; y: number } | null) => void): () => void;
  selectionAction(a: SelectionAction): void;
  recolorSelection(color: string): void;
  /** Paste at the offered point, or the view centre. */
  paste(): void;
  dismissBubble(): void;
  /** Write an open text box to history (before the page is hidden or closed). */
  commitPending(): void;
  dispose(): void;
}

