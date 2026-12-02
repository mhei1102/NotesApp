/** Data model shared by store, engine and UI. Pure types + constants, no DOM. */

export type Template =
  | 'blank' | 'ruled' | 'ruledNarrow' | 'ruledWide' | 'legal' | 'grid' | 'dots' | 'cornell'
  | 'columns1' | 'columns2' | 'columns3' | 'checklist' | 'todo' | 'accounting'
  | 'music' | 'guitarTab' | 'weekly' | 'monthly' | 'flashcard';
export type PaperColor = 'white' | 'cream' | 'dark' | 'grey' | 'green' | 'blue' | 'pink';
/** Clockwise quarter turns of a page's background (PDF, image or template). */
export type Rotation = 0 | 90 | 180 | 270;

export interface Paper {
  template: Template;
  color: PaperColor;
  pdf?: { assetId: string; pageIndex: number };
  /** Image background (custom template, image or scan as a page). */
  image?: { assetId: string };
  rotation?: Rotation;
}

export interface Stroke {
  type: 'stroke';
  id: string;
  tool: 'pen' | 'highlighter';
  style?: 'ball' | 'fountain' | 'brush';
  color: string;
  /** Base width in page units. */
  size: number;
  /** Flat [x, y, pressure, ...] in page-local units, pressure 0..1. */
  pts: number[];
  /** Highlighter opacity (missing = 0.35). */
  alpha?: number;
}

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle';

/**
 * Vector shape. rect/ellipse/triangle: box (x, y, w, h) rotated by `rotation` (radians) about its
 * centre; the triangle's apex is at the middle of the top edge (local frame). line/arrow: segment
 * from (x, y) to (x + w, y + h); w/h may be negative; rotation unused.
 */
export interface ShapeItem {
  type: 'shape';
  id: string;
  shape: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  color: string;
  /** Outline width in page units. */
  size: number;
  /** Fill colour (drawn at 25% opacity under the outline), or null. */
  fill: string | null;
}

export type TextFont = 'sans' | 'serif' | 'mono';
export type TextAlign = 'left' | 'center' | 'right';

/** Text style shared by a whole box (one style per box). */
export interface TextStyle {
  font: TextFont;
  /** Page units (= CSS px at zoom 1). */
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: TextAlign;
  /** Box background colour, or null. */
  bg: string | null;
}

/**
 * Plain-text box. (x, y) is the top-left corner of the unrotated box; the box turns by `rotation`
 * (radians) about that corner. Height is derived by wrapping `text` to `w` (see ink/textlayout.ts).
 */
export interface TextItem extends TextStyle {
  type: 'text';
  id: string;
  x: number;
  y: number;
  w: number;
  rotation: number;
  /** Plain text with `\n` line breaks. */
  text: string;
}

/** Visible part of the source image, as 0..1 fractions of its width/height. */
export interface Crop { x: number; y: number; w: number; h: number }

/** Bitmap stored as an Asset. Box (x, y, w, h) turns by `rotation` about its top-left corner. */
export interface ImageItem {
  type: 'image';
  id: string;
  assetId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  crop: Crop | null;
}

export type TapePattern = 'solid' | 'stripes' | 'grid';

/** Study tape: an opaque band covering content; tap to reveal (drawn faint) or cover again. */
export interface TapeItem {
  type: 'tape';
  id: string;
  /** Centre line, flat [x, y, ...] page-local units (2 points when straight). */
  pts: number[];
  /** Band width in page units. */
  size: number;
  pattern: TapePattern;
  color: string;
  revealed: boolean;
}

export type Item = Stroke | ShapeItem | TextItem | ImageItem | TapeItem;

/** Asset ids referenced by a page (PDF background + images). */
export function pageAssetIds(p: Page): string[] {
  const out: string[] = [];
  if (p.paper.pdf) out.push(p.paper.pdf.assetId);
  if (p.paper.image) out.push(p.paper.image.assetId);
  for (const it of p.items) if (it.type === 'image') out.push(it.assetId);
  return out;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
  color?: string;
  /** FOLDER_ICONS id. */
  icon?: string;
  /** Set when the folder sits in the trash (its contents get the same stamp). */
  trashedAt?: number;
  deletedAt?: number;
}

/** User outline entry (navigation panel). */
export interface OutlineEntry { id: string; title: string; pageId: string }

export interface Notebook {
  id: string;
  title: string;
  folderId: string | null;
  cover: { color: string; design?: string };
  pageIds: string[];
  /** Default for new pages. */
  paper: Paper;
  favorite: boolean;
  outline?: OutlineEntry[];
  trashedAt?: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface Page {
  id: string;
  notebookId: string;
  w: number;
  h: number;
  paper: Paper;
  /** z-order = array order. */
  items: Item[];
  bookmarked?: boolean;
  /** Optional name shown in the bookmarks list. */
  bookmarkName?: string;
  updatedAt: number;
  deletedAt?: number;
}

export interface Asset {
  id: string;
  kind: 'pdf' | 'image';
  blob: Blob;
  name: string;
  bytes: number;
  createdAt: number;
}

export {
  COVER_COLORS, PAGE_SIZES, PAPER_COLORS, SIZE_IDS, TEMPLATES, pageSize, sizeIdOf, type PageSizeId,
} from './paper';

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function makePage(notebookId: string, w: number, h: number, paper: Paper, now = Date.now()): Page {
  return { id: newId(), notebookId, w, h, paper: { ...paper }, items: [], updatedAt: now };
}

/** Deep copy with fresh page and item ids. */
export function clonePage(p: Page, notebookId = p.notebookId, now = Date.now()): Page {
  const copy: Page = structuredClone(p);
  copy.id = newId();
  copy.notebookId = notebookId;
  copy.updatedAt = now;
  delete copy.deletedAt;
  for (const it of copy.items) it.id = newId();
  return copy;
}
