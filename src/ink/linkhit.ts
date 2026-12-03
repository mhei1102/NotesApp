/** Where links are on a page: linked items, linked text ranges in text boxes / notes, PDF link areas. */
import type { Box } from './geometry';
import { pageToFrame, frameToPage } from './frame';
import { itemBox, itemHit } from './items';
import { noteBody } from './notes';
import { inRect, type PageLinkArea } from './pdflinks';
import { richLayout, textFrame } from './text';
import type { Item, Link, TextItem } from './types';

export interface LinkHit {
  link: Link;
  /** Page-local box to anchor the bubble. */
  box: Box;
  /** Item carrying the link (whole item) or holding the linked text. */
  itemId?: string;
  /** The link is on text: remove it from that text only. */
  text?: boolean;
  /** A PDF link (read-only: cannot be edited or removed). */
  pdf?: boolean;
}

/** Linked text under page point (x, y) of a text box (rich text only). */
function textLinkAt(t: TextItem, x: number, y: number, tol: number): { link: Link; box: Box } | null {
  if (!t.rich || !t.rich.paras.some((p) => p.runs.some((r) => r.link))) return null;
  const f = textFrame(t);
  const [lx, ly] = pageToFrame(f, x, y);
  for (const ln of richLayout(t).lines) {
    if (ly < ln.y - tol || ly > ln.y + ln.h + tol) continue;
    for (const fr of ln.frags) {
      const link = fr.st.link;
      if (!link || lx < fr.x - tol || lx > fr.x + fr.w + tol) continue;
      const pts = [frameToPage(f, fr.x, ln.y), frameToPage(f, fr.x + fr.w, ln.y + ln.h)];
      return { link, box: { x0: Math.min(pts[0][0], pts[1][0]), y0: Math.min(pts[0][1], pts[1][1]), x1: Math.max(pts[0][0], pts[1][0]), y1: Math.max(pts[0][1], pts[1][1]) } };
    }
  }
  return null;
}

const bodyOf = (it: Item): TextItem | null => (it.type === 'text' ? it : it.type === 'note' && !it.collapsed ? noteBody(it) : null);

/** Top-most link at page point (x, y) within `tol` (page units). */
export function linkAt(items: readonly Item[], x: number, y: number, tol: number, pdf: readonly PageLinkArea[] = []): LinkHit | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const b = itemBox(it);
    if (x < b.x0 - tol || x > b.x1 + tol || y < b.y0 - tol || y > b.y1 + tol) continue;
    const body = bodyOf(it);
    const tl = body && textLinkAt(body, x, y, tol);
    if (tl) return { ...tl, itemId: it.id, text: true };
    if (it.link && itemHit(it, x, y, x, y, tol)) return { link: it.link, box: b, itemId: it.id };
  }
  for (let i = pdf.length - 1; i >= 0; i--) {
    const a = pdf[i];
    if (inRect(a.rect, x, y, tol)) return { link: a.link, box: { x0: a.rect.x, y0: a.rect.y, x1: a.rect.x + a.rect.w, y1: a.rect.y + a.rect.h }, pdf: true };
  }
  return null;
}

/** The link glyph's corner (top-right of the item box) for linked items. */
export const linkCorner = (it: Item): [number, number] => { const b = itemBox(it); return [b.x1, b.y0]; };
