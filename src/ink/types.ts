export type {
  Crop, ImageItem, Item, Page, Paper, ShapeItem, ShapeKind, Stroke, TapeItem, TapePattern, TextAlign, TextFont, TextItem, TextStyle,
} from '../model/types';

export type Tool = 'pen' | 'highlighter' | 'eraser' | 'lasso' | 'shape' | 'text' | 'tape' | 'laser';

/** Vertical gap between stacked pages, in world units. */
export const PAGE_GAP = 16;
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 8;
