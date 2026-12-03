/** Link annotations of a PDF page mapped onto our page (pure). */
import { safeUrl } from '../model/links';
import { boxToPage, pageScale, type PdfPageText, type Rect } from '../search/pdfrects';
import { bgRectToPage, bgSize, rotationOf } from './bgframe';
import type { Link, Page } from './types';

export interface PageLinkArea { rect: Rect; link: Link }

/**
 * Hit areas (page-local units, rotation applied) of the PDF links on `page`. Internal links go to
 * whichever page of `pages` now shows the target PDF page (found by asset and page index, so reordering
 * or deleting pages never points a link at the wrong page); a target that is gone drops the link.
 */
export function pdfPageLinks(t: PdfPageText, page: Page, pages: readonly Page[]): PageLinkArea[] {
  const src = page.paper.pdf;
  if (!src || !t.links?.length) return [];
  const rot = rotationOf(page.paper);
  const { bw } = bgSize(page.paper, page.w, page.h);
  const k = pageScale(t, bw);
  const out: PageLinkArea[] = [];
  for (const l of t.links) {
    let link: Link | null = null;
    if (l.url) { const url = safeUrl(l.url); if (url) link = { kind: 'url', url }; }
    else if (l.page !== undefined) {
      const target = pages.find((p) => p.paper.pdf?.assetId === src.assetId && p.paper.pdf.pageIndex === l.page);
      if (target) link = { kind: 'page', notebookId: target.notebookId, pageId: target.id };
    }
    if (!link) continue;
    const r = boxToPage(l.r, t.view, t.rotate, k);
    out.push({ rect: rot ? bgRectToPage(rot, page.w, page.h, r) : r, link });
  }
  return out;
}

export const inRect = (r: Rect, x: number, y: number, tol = 0) => x >= r.x - tol && x <= r.x + r.w + tol && y >= r.y - tol && y <= r.y + r.h + tol;
