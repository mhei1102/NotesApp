/** Data model shared by store, engine and UI. Pure types + constants, no DOM. */
import type { BoxStyle, NoteItem, RichDoc, TableItem } from './rich';
import { uuid } from './ids';
export type * from './rich';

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

/** Fields every item may carry. */
interface ItemBase {
  /** Locked items cannot be lasso-selected, moved or erased (a lasso tap offers only "unlock"). */
  locked?: boolean;
  /** Tappable link (see model/links.ts). */
  link?: Link;
  /** Made or last edited while recording: clip id and ms from the clip start (copies drop it). */
  rec?: RecMark;
}

export interface RecMark { clipId: string; t: number }

/** A web address (http, https, mailto only) or a page of a notebook. */
export type Link = { kind: 'url'; url: string } | { kind: 'page'; notebookId: string; pageId: string };

export type LineDash = 'dashed' | 'dotted';

/** Pen and pencil options are stored only when they differ from the default (old strokes have none). */
export interface Stroke extends ItemBase {
  type: 'stroke';
  id: string;
  tool: 'pen' | 'highlighter' | 'pencil';
  /** Pen: ball | fountain | brush. Pencil: hard | standard | soft (missing = standard). */
  style?: 'ball' | 'fountain' | 'brush' | 'hard' | 'standard' | 'soft';
  /** Pressure sensitivity factor (1 = default; 0 = constant width). */
  pressure?: number;
  /** Tip sharpness 0..1 (start/end taper of fountain and brush strokes). */
  taper?: number;
  /** Ball pen line style (missing = solid). */
  dash?: LineDash;
  color: string;
  /** Base width in page units. */
  size: number;
  /** Flat [x, y, pressure, ...] in page-local units, pressure 0..1. */
  pts: number[];
  /** Highlighter opacity (missing = 0.35). */
  alpha?: number;
}

export type ShapeKind =
  | 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle'
  | 'roundRect' | 'diamond' | 'pentagon' | 'hexagon' | 'star' | 'rightTriangle' | 'elbow' | 'curve';
export type ArrowHead = 'none' | 'open' | 'solid';

/**
 * Vector shape. rect/ellipse/triangle: box (x, y, w, h) rotated by `rotation` (radians) about its
 * centre; the triangle's apex is at the middle of the top edge (local frame). line/arrow: segment
 * from (x, y) to (x + w, y + h); w/h may be negative; rotation unused. elbow/curve connectors are
 * linear too: an elbow turns at x + w·bend; a curve's controls sit at x + w·bend.
 * Optional fields are stored only when not the default.
 */
export interface ShapeItem extends ItemBase {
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
  /** Fill colour (drawn at `fillAlpha`, default 25%, under the outline), or null. */
  fill: string | null;
  fillAlpha?: number;
  /** Border style (missing = solid). */
  dash?: LineDash;
  /** Linear shapes: arrow heads at start / end (missing: line none/none, arrow none/open). */
  heads?: [ArrowHead, ArrowHead];
  /** roundRect corner radius (page units; missing = 20% of the shorter side). */
  radius?: number;
  /** Polygon vertices in the unit box (-0.5..0.5, centre-relative), after a vertex edit. */
  pts?: number[];
  /** Connector bend position 0..1 (missing = 0.5). */
  bend?: number;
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
export interface TextItem extends TextStyle, ItemBase {
  type: 'text';
  id: string;
  x: number;
  y: number;
  w: number;
  rotation: number;
  /** Plain text with `\n` line breaks (mirrors `rich` when set). */
  text: string;
  /** Rich content (set once the box is edited with styles). */
  rich?: RichDoc;
  /** Frame style (border, radius, padding, shadow, fill opacity). */
  box?: BoxStyle;
}

/** Visible part of the source image, as 0..1 fractions of its width/height. */
export interface Crop { x: number; y: number; w: number; h: number }

/** Bitmap stored as an Asset. Box (x, y, w, h) turns by `rotation` about its top-left corner. */
export interface ImageItem extends ItemBase {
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
export interface TapeItem extends ItemBase {
  type: 'tape';
  id: string;
  /** Centre line, flat [x, y, ...] page-local units (2 points when straight). */
  pts: number[];
  /** Band width in page units. */
  size: number;
  pattern: TapePattern;
  /** Custom pattern image (asset id), tiled along the band; overrides `pattern`. */
  image?: string;
  color: string;
  revealed: boolean;
}

export type TextMarkKind = 'highlight' | 'underline' | 'strike';
/** Rectangle in page-local units. */
export interface MarkRect { x: number; y: number; w: number; h: number }

/** Highlight / underline / strike-out over PDF text, anchored to the page. */
export interface TextMarkItem extends ItemBase {
  type: 'textmark';
  id: string;
  kind: TextMarkKind;
  color: string;
  /** One rect per line, page-local units. */
  rects: MarkRect[];
  /** The marked text (search). */
  text: string;
}

export type Item = Stroke | ShapeItem | TextItem | ImageItem | TapeItem | NoteItem | TableItem | TextMarkItem;

/** Asset ids referenced by a page (PDF background + images). */
export function pageAssetIds(p: Page): string[] {
  const out: string[] = [];
  if (p.paper.pdf) out.push(p.paper.pdf.assetId);
  if (p.paper.image) out.push(p.paper.image.assetId);
  for (const it of p.items) {
    if (it.type === 'image') out.push(it.assetId);
    else if (it.type === 'tape' && it.image) out.push(it.image);
  }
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

/** Password verifier (PBKDF2-HMAC-SHA-256, hex). The notebook data itself is not encrypted. */
export interface NotebookLock { algo: 'pbkdf2-sha256'; salt: string; iter: number; hash: string; hint?: string }

/** User outline entry (navigation panel). */
export interface OutlineEntry { id: string; title: string; pageId: string }

export type NotebookKind = 'notebook' | 'board';
export const kindOf = (nb: { kind?: NotebookKind }): NotebookKind => (nb.kind === 'board' ? 'board' : 'notebook');

export interface Notebook {
  id: string;
  title: string;
  folderId: string | null;
  cover: { color: string; design?: string };
  pageIds: string[];
  /** Default for new pages. */
  paper: Paper;
  favorite: boolean;
  /** Missing on older records: a notebook. */
  kind?: NotebookKind;
  outline?: OutlineEntry[];
  lock?: NotebookLock;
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
  /** The single endless page of a whiteboard (no edge, tiled background). */
  board?: boolean;
  updatedAt: number;
  deletedAt?: number;
}

export interface Asset {
  id: string;
  kind: 'pdf' | 'image' | 'audio';
  blob: Blob;
  name: string;
  bytes: number;
  createdAt: number;
}

export {
  COVER_COLORS, PAGE_SIZES, PAPER_COLORS, SIZE_IDS, TEMPLATES, pageSize, sizeIdOf, type PageSizeId,
} from './paper';

export const newId = (): string => uuid();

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
  for (const it of copy.items) { it.id = newId(); delete it.rec; }
  return copy;
}
