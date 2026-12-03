/** Public engine types. */
import type { Change } from './history';
import type { ObjectApi } from './objects';
import type { RichApi } from './richapi';
import type { PageOps } from './pageops';
import type { SelectionAction } from './selkeys';
import type { SelectionInfo } from './selection';
import type { ToolSettings } from './ctx';
import type { Page, Tool } from './types';
import type { RulerLabels } from './rulerview';
import type { ViewApi } from './viewapi';
import type { ZoomAction, ZoomInfo } from './zoomwin';
import type { B11Api, LinkEvent } from './b11api';
import type { B12Api } from './b12api';
import type { ModesApi } from './modes';
import type { ScrollMode } from './paging';
import type { SharedDoc } from './shared';
import type { PdfPageText } from '../search/pdfrects';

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
  onNotice?(kind: 'missingImage' | 'noText'): void;
  /** Cached text (and links) of PDF page `pageIndex` of asset `assetId`, if extracted. */
  pdfText?(assetId: string, pageIndex: number): PdfPageText | null | undefined;
  /** A link was tapped (open it, or offer open / edit / remove). */
  onLink?(e: LinkEvent): void;
  /** An eraser gesture just ended (for "switch back after erasing"). */
  onEraseEnd?(): void;
  /** "Paste" with nothing copied here: try the system clipboard (surface px, or null = view centre). */
  onPasteExternal?(at: { x: number; y: number } | null): void;
  /** Words on the ruler (unit names, accessible labels). */
  rulerLabels: RulerLabels;
  /** A finger tap undid / redid something (for a brief glyph). */
  onGesture?(kind: 'undo' | 'redo'): void;
  /** The engine switched tools itself (circle to lasso). */
  onTool?(tool: Tool): void;
  /** Zoom window opened / closed / changed. */
  onZoom?(info: ZoomInfo): void;
  /** Whiteboard: one endless page. */
  board?: boolean;
  scrollMode?: ScrollMode;
  /** Same document open in another view (split view): shared pages and undo stack. */
  doc?: SharedDoc;
}

export type { SelectionAction };

/** Input modes: one finger draws (two pan/zoom); read-only: pen and mouse pan, taps only toggle tapes. */
export interface InputMode { fingerDraw: boolean; readOnly: boolean; /** Split view: the other pane has the keyboard. */ unfocused?: boolean }
export type { Mark } from './scene';

export interface Engine extends PageOps, ObjectApi, ViewApi, RichApi, B11Api, B12Api, ModesApi {
  /** A finger-style tap at surface point (x, y) (tapes, checkboxes, links); true if used. */
  tapAt(x: number, y: number): boolean;
  /** Split view: only the focused view takes keys. */
  setFocused(on: boolean): void;
  setRuler(on: boolean): void;
  /** Redraw everything (the desk colour changed). */
  repaint(): void;
  zoomWindow(on: boolean): void;
  zoomAction(a: ZoomAction): void;
  /** Zoom window magnification (2–5). */
  zoomMag(m: number): void;
  setTool(tool: Tool): void;
  /** Colour, size, shape kind, pen style, highlighter opacity, eraser and tape settings. */
  setOptions(o: Partial<Omit<ToolSettings, 'tool'>>): void;
  undo(): void;
  redo(): void;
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
  /** Transparent PNG (3×) of the selection, or null. */
  selectionImage(): Promise<Blob | null>;
  /** Corner handles keep the aspect ratio (Shift inverts while dragging). */
  setKeepRatio(on: boolean): void;
  /** Paste at the offered point, or the view centre. */
  paste(): void;
  dismissBubble(): void;
  /** Write an open text box to history (before the page is hidden or closed). */
  commitPending(): void;
  dispose(): void;
}

