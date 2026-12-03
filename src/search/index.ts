/**
 * Search index over typed text, titles, folder names, bookmark/outline names and PDF text.
 * Handwriting is not searchable (no recognition). Pure: callers pass the records in.
 */
import { bgRectToPage, bgSize, rotationOf } from '../ink/bgframe';
import type { Folder, Item, Notebook, Page } from '../model/types';
import { tableText } from '../ink/tables';
import { hitRects, type PdfPageText, type PdfTextRecord, type Rect } from './pdfrects';
import { findAll, RESULT_CAP, snippet, type Snippet } from './text';

/** `mark`: text marked (highlight / underline / strike) on a PDF page. */
export type DocKind = 'title' | 'folder' | 'text' | 'bookmark' | 'outline' | 'pdf' | 'mark';

export interface Doc {
  kind: DocKind;
  text: string;
  nbId?: string;
  folderId?: string;
  pageId?: string;
  /** Text box, sticky note or table id (kind 'text'). */
  itemId?: string;
  /** PDF page text (kind 'pdf'). */
  pdf?: PdfPageText;
}

export interface Hit { doc: Doc; start: number; len: number; snippet: Snippet }

export type PdfTextLookup = (assetId: string) => PdfTextRecord | undefined;

/** Content of one notebook, in page order: text boxes, bookmark name, PDF text; then the outline. */
export function notebookDocs(nb: Notebook, pages: readonly Page[], pdfText: PdfTextLookup): Doc[] {
  const docs: Doc[] = [];
  for (const p of pages) {
    if (p.bookmarked && p.bookmarkName) docs.push({ kind: 'bookmark', text: p.bookmarkName, nbId: nb.id, pageId: p.id });
    for (const it of p.items) {
      const text = it.type === 'text' || it.type === 'note' ? it.text : it.type === 'table' ? tableText(it) : '';
      if (text.trim()) docs.push({ kind: 'text', text, nbId: nb.id, pageId: p.id, itemId: it.id });
      else if (it.type === 'textmark' && it.text.trim()) docs.push({ kind: 'mark', text: it.text, nbId: nb.id, pageId: p.id, itemId: it.id });
    }
    const ref = p.paper.pdf;
    const pt = ref ? pdfText(ref.assetId)?.pages[ref.pageIndex] : null;
    if (pt?.text) docs.push({ kind: 'pdf', text: pt.text, nbId: nb.id, pageId: p.id, pdf: pt });
  }
  const ids = new Set(pages.map((p) => p.id));
  for (const o of nb.outline ?? []) if (ids.has(o.pageId)) docs.push({ kind: 'outline', text: o.title, nbId: nb.id, pageId: o.pageId });
  return docs;
}

/**
 * Whole library: folder names, notebook titles, then every notebook's content. `hidden` notebooks
 * (password-locked) keep their title but none of their content.
 */
export function libraryDocs(folders: readonly Folder[], notebooks: readonly Notebook[], pageOf: (id: string) => Page | undefined, pdfText: PdfTextLookup, hidden: (nb: Notebook) => boolean = () => false): Doc[] {
  const docs: Doc[] = [];
  for (const f of folders) docs.push({ kind: 'folder', text: f.name, folderId: f.id });
  for (const n of notebooks) docs.push({ kind: 'title', text: n.title, nbId: n.id });
  for (const n of notebooks) {
    if (hidden(n)) continue;
    const pages = n.pageIds.map(pageOf).filter((p): p is Page => !!p);
    docs.push(...notebookDocs(n, pages, pdfText));
  }
  return docs;
}

/** Every match in `docs`, in order, at most `cap`. */
export function search(docs: readonly Doc[], q: string, cap = RESULT_CAP): Hit[] {
  const len = q.trim().length;
  const out: Hit[] = [];
  if (!len) return out;
  for (const doc of docs) {
    for (const start of findAll(doc.text, q, cap - out.length)) out.push({ doc, start, len, snippet: snippet(doc.text, start, len) });
    if (out.length >= cap) break;
  }
  return out;
}

/** Content hits grouped by notebook (first-hit order). */
export function groupByNotebook(hits: readonly Hit[]): { nbId: string; hits: Hit[] }[] {
  const groups = new Map<string, Hit[]>();
  for (const h of hits) {
    if (!h.doc.nbId || !h.doc.pageId) continue;
    let g = groups.get(h.doc.nbId);
    if (!g) groups.set(h.doc.nbId, (g = []));
    g.push(h);
  }
  return [...groups].map(([nbId, hs]) => ({ nbId, hits: hs }));
}

/**
 * Highlight rectangles of a hit in page-local units. Text boxes: the whole box (via `textBox`, which
 * measures text and so lives in the engine). PDF text: the matched characters.
 */
export function hitRectsOnPage(h: Hit, page: Page, textBox: (it: Item) => Rect): Rect[] {
  if (h.doc.kind === 'pdf' && h.doc.pdf) {
    // Rects are found in the upright PDF frame, then turned with the page.
    const r = rotationOf(page.paper);
    const rects = hitRects(h.doc.pdf, h.start, h.start + h.len, bgSize(page.paper, page.w, page.h).bw);
    return r ? rects.map((b) => bgRectToPage(r, page.w, page.h, b)) : rects;
  }
  if (h.doc.kind === 'mark') {
    const it = page.items.find((x) => x.id === h.doc.itemId);
    return it?.type === 'textmark' ? it.rects.map((r) => ({ ...r })) : [];
  }
  if (h.doc.kind === 'text') {
    const it = page.items.find((x) => x.id === h.doc.itemId);
    return it?.type === 'text' || it?.type === 'note' || it?.type === 'table' ? [textBox(it)] : [];
  }
  return [];
}
