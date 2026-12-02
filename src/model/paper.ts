/** Paper, page-size, cover and folder-look tables (pure data + lookups, no DOM). */
import type { Paper, PaperColor, Template } from './types';

export type PageSizeId = 'a3' | 'a4' | 'a5' | 'letter' | 'tablet';
/** Portrait sizes in points. */
export const PAGE_SIZES: Record<PageSizeId, { w: number; h: number }> = {
  a3: { w: 842, h: 1191 },
  a4: { w: 595, h: 842 },
  a5: { w: 420, h: 595 },
  letter: { w: 612, h: 792 },
  tablet: { w: 768, h: 1024 },
};
export const SIZE_IDS = Object.keys(PAGE_SIZES) as PageSizeId[];

export function pageSize(id: PageSizeId, landscape = false): { w: number; h: number } {
  const { w, h } = PAGE_SIZES[id];
  return landscape ? { w: h, h: w } : { w, h };
}

/** The named size (and orientation) of a w×h page within 1 pt, or null (e.g. a PDF page). */
export function sizeIdOf(w: number, h: number): { id: PageSizeId; landscape: boolean } | null {
  for (const id of SIZE_IDS) {
    const s = PAGE_SIZES[id];
    if (Math.abs(s.w - w) <= 1 && Math.abs(s.h - h) <= 1) return { id, landscape: false };
    if (Math.abs(s.h - w) <= 1 && Math.abs(s.w - h) <= 1) return { id, landscape: true };
  }
  return null;
}

/** Size of a page showing an image of w×h: same aspect, as large as fits A4 in the image's orientation. */
export function fitPage(w: number, h: number): { w: number; h: number } {
  const land = w > h;
  const bw = land ? PAGE_SIZES.a4.h : PAGE_SIZES.a4.w, bh = land ? PAGE_SIZES.a4.w : PAGE_SIZES.a4.h;
  const k = Math.min(bw / Math.max(1, w), bh / Math.max(1, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

export type TemplateGroup = 'basic' | 'writing' | 'planners' | 'music';
export const TEMPLATE_GROUPS: Record<TemplateGroup, Template[]> = {
  basic: ['blank', 'ruled', 'grid', 'dots'],
  writing: ['ruledNarrow', 'ruledWide', 'legal', 'cornell', 'columns1', 'columns2', 'columns3', 'flashcard'],
  planners: ['checklist', 'todo', 'accounting', 'weekly', 'monthly'],
  music: ['music', 'guitarTab'],
};
export const TEMPLATES: Template[] = Object.values(TEMPLATE_GROUPS).flat();
export const PAPER_COLORS: PaperColor[] = ['white', 'cream', 'grey', 'green', 'blue', 'pink', 'dark'];

/** A user template made from a PDF page or an image (listed in meta `customTemplates`). */
export interface CustomTemplate {
  id: string;
  name: string;
  assetId: string;
  kind: 'pdf' | 'image';
  pageIndex?: number;
  w: number;
  h: number;
}
export const CUSTOM_TEMPLATES_KEY = 'customTemplates';

/** What a template picker hands back. */
export type PaperChoice =
  | { kind: 'builtin'; template: Template; color: PaperColor }
  | { kind: 'custom'; tpl: CustomTemplate; color: PaperColor }
  | { kind: 'removeBg' };

export const isBacked = (p: Paper) => !!(p.pdf || p.image);

/** New paper for a page after a picker choice. Built-in templates keep a PDF/image background. */
export function applyPaperChoice(paper: Paper, c: PaperChoice): Paper {
  if (c.kind === 'removeBg') return { template: paper.template, color: paper.color };
  if (c.kind === 'custom') {
    const bg = c.tpl.kind === 'pdf' ? { pdf: { assetId: c.tpl.assetId, pageIndex: c.tpl.pageIndex ?? 0 } } : { image: { assetId: c.tpl.assetId } };
    return { template: 'blank', color: c.color, ...bg };
  }
  const next: Paper = { ...paper, template: c.template, color: c.color };
  if (!isBacked(next)) delete next.rotation; // a fresh template sits upright
  return next;
}

/** Custom template whose background `paper` shows, if any. */
export const customOf = (paper: Paper, list: readonly CustomTemplate[]) => list.find((t) =>
  (paper.pdf && t.kind === 'pdf' && t.assetId === paper.pdf.assetId && (t.pageIndex ?? 0) === paper.pdf.pageIndex)
  || (paper.image && t.kind === 'image' && t.assetId === paper.image.assetId));

export const COVER_COLORS = [
  '#c8553d', '#e09f3e', '#6a994e', '#2a9d8f', '#3d5a80', '#7b6d8d', '#b5838d', '#4a4e57',
  '#d4a373', '#588157', '#9a8c98', '#264653',
];
export const COVER_DESIGNS = ['plain', 'band', 'spine', 'corners', 'diagonal', 'emboss', 'halftone', 'label', 'stitch', 'waves'] as const;
export type CoverDesign = (typeof COVER_DESIGNS)[number];
/** Known design id, or 'plain' for anything else (old or future data). */
export const coverDesignOf = (id: string | undefined): CoverDesign =>
  (COVER_DESIGNS as readonly string[]).includes(id ?? '') ? (id as CoverDesign) : 'plain';

export const FOLDER_COLORS = ['#cbb89a', '#d98f7a', '#e2b862', '#93b07c', '#7fb3ad', '#86a1c4', '#a596bd', '#c99aab', '#8d8f94'];
export const FOLDER_ICONS = ['none', 'book', 'star', 'heart', 'leaf', 'bolt', 'flask', 'note', 'pulse', 'bone', 'cap', 'cup', 'flag'] as const;
export type FolderIconId = (typeof FOLDER_ICONS)[number];
