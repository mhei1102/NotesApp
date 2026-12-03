export type {
  ArrowHead, Crop, ImageItem, LineDash, Item, Page, Paper, ShapeItem, ShapeKind, Stroke, TapeItem, TapePattern, TextAlign, TextFont, TextItem, TextStyle,
  NoteItem, TableItem, RichDoc, BoxStyle, Para, Run, RunStyle, NoteShape, Cell, TextBody, TextMarkItem, TextMarkKind, MarkRect, Link, RecMark,
} from '../model/types';

export type Tool = 'pen' | 'pencil' | 'highlighter' | 'eraser' | 'lasso' | 'shape' | 'text' | 'tape' | 'laser' | 'textselect';

/** Vertical gap between stacked pages, in world units. */
export const PAGE_GAP = 16;
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 8;
