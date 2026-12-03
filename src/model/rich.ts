/**
 * Rich text, sticky notes and tables (pure types). A text box without `rich` is the old plain box:
 * `text` + one style. Once edited it gains `rich` (paragraphs of styled runs); `text` always mirrors
 * the plain text (search, empty check, older code paths).
 */
import type { Link, Stroke, TextAlign, TextFont, TextStyle } from './types';

/** Inline style of a run; missing fields fall back to the paragraph / box style. */
export interface RunStyle {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  color?: string;
  /** Highlight (background) colour. */
  bg?: string;
  /** Font size in page units. */
  size?: number;
  font?: TextFont;
  link?: Link;
}

export interface Run extends RunStyle { text: string }

export type ListType = 'bullet' | 'number' | 'check';
/** Missing = body text. */
export type BlockType = 'h' | 'title';
export const LINE_HEIGHTS = [1, 1.15, 1.5, 2] as const;
export const MAX_INDENT = 4;

export interface Para {
  runs: Run[];
  align?: TextAlign;
  list?: ListType;
  /** 0..MAX_INDENT. */
  indent?: number;
  /** Line height factor (missing = the plain box value, 1.3). */
  lh?: number;
  block?: BlockType;
  /** Checkbox items only. */
  checked?: boolean;
}

export interface RichDoc {
  paras: Para[];
  /** Strike through checked items. */
  strikeDone?: boolean;
}

export type BorderKind = 'solid' | 'dashed';

/** Text box frame style (stored only when set). */
export interface BoxStyle {
  border?: BorderKind;
  borderColor?: string;
  borderWidth?: number;
  radius?: number;
  /** Inner padding, page units (missing = 4). */
  pad?: number;
  shadow?: boolean;
  /** Opacity of the fill (`bg`) 0..1 (missing = 1). */
  fillAlpha?: number;
}

/** Text that lives inside another item (a note, a table cell). */
export interface TextBody { text: string; rich?: RichDoc }

export type NoteShape = 'square' | 'wide' | 'tall';

/**
 * Sticky note: coloured box (x, y, w, h) turned by `rotation` about its top-left corner, with rich
 * text and ink in note-local units. Collapsed notes show as a small pin.
 */
export interface NoteItem extends TextBody {
  type: 'note';
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  color: string;
  shape: NoteShape;
  collapsed?: boolean;
  /** Default text style of the note. */
  style: TextStyle;
  /** Strokes in note-local units (move, scale and turn with the note). */
  ink: Stroke[];
  locked?: boolean;
  link?: Link;
  rec?: { clipId: string; t: number };
}

export interface Cell extends TextBody { fill?: string }

/** Table: column widths and minimum row heights in page units; rows grow with their content. */
export interface TableItem {
  type: 'table';
  id: string;
  x: number;
  y: number;
  rotation: number;
  cols: number[];
  rows: number[];
  /** cells[row][col]. */
  cells: Cell[][];
  style: TextStyle;
  header?: boolean;
  banded?: boolean;
  borderColor: string;
  borderWidth: number;
  locked?: boolean;
  link?: Link;
  rec?: { clipId: string; t: number };
}
