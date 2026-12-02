/** A PDF's own outline (bookmarks), resolved to the notebook's page indices. */
import type { Page } from '../model/types';
import { withThumbDocs } from './docs';

export interface PdfOutlineRow { title: string; depth: number; /** Notebook page index, or -1 when not in this notebook. */ index: number }

interface Node { title: string; dest: unknown; items?: Node[] }

const MAX_ROWS = 500;

export async function pdfOutline(pages: readonly Page[]): Promise<PdfOutlineRow[]> {
  const assets = [...new Set(pages.map((p) => p.paper.pdf?.assetId).filter((x): x is string => !!x))];
  if (assets.length === 0) return [];
  return withThumbDocs(async (docs) => {
    const rows: PdfOutlineRow[] = [];
    for (const id of assets) {
      let doc;
      try { doc = await docs.get(id); } catch { continue; }
      const outline = (await doc.getOutline().catch(() => null)) as Node[] | null;
      if (!outline) continue;
      const pageOf = (pi: number) => pages.findIndex((p) => p.paper.pdf?.assetId === id && p.paper.pdf.pageIndex === pi);
      const walk = async (nodes: Node[], depth: number) => {
        for (const n of nodes) {
          if (rows.length >= MAX_ROWS) return;
          let index = -1;
          try {
            const dest = typeof n.dest === 'string' ? await doc.getDestination(n.dest) : n.dest;
            const ref = Array.isArray(dest) ? dest[0] : null;
            const pi = ref && typeof ref === 'object' ? await doc.getPageIndex(ref as never) : Number.isInteger(ref) ? (ref as number) : -1;
            if (pi >= 0) index = pageOf(pi);
          } catch { /* unresolvable destination: row stays, not tappable */ }
          rows.push({ title: n.title || '·', depth, index });
          if (n.items?.length) await walk(n.items, depth + 1);
        }
      };
      await walk(outline, 0);
    }
    return rows;
  });
}
