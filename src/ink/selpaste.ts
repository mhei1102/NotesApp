/** Pasting the in-app clipboard into a page (images whose asset is gone are skipped). */
import { clipboardItems, placeCopies } from './clipboard';
import type { Ctx } from './ctx';
import type { Selection } from './selection';
import type { Item } from './types';
import { toPage } from './view';

export function pasteClipboard(sel: Selection, c: Ctx, pi: number, x?: number, y?: number): void {
    const src = clipboardItems();
    if (!src) return;
    const ids = [...new Set(src.flatMap((it) => (it.type === 'image' ? [it.assetId] : [])))];
    const exists = c.assetExists;
    if (!ids.length || !exists) { pasteItems(sel, c, src, pi, x, y); return; }
    // An image whose asset was purged since copying is skipped (pasting re-adds the reference otherwise).
    void Promise.all(ids.map((id) => exists(id).catch(() => false))).then((ok) => {
      const live = new Set(ids.filter((_, k) => ok[k]));
      const keep = src.filter((it) => it.type !== 'image' || live.has(it.assetId));
      if (keep.length < src.length) c.notice?.('missingImage');
      if (keep.length) pasteItems(sel, c, keep, pi, x, y);
    });
  }

export function pasteItems(sel: Selection, c: Ctx, src: Item[], pi: number, x?: number, y?: number): void {
    const { s } = c;
    const page = s.pages[pi];
    if (!page) return;
    const r = s.layout.rects[pi];
    const [wx, wy] = x === undefined || y === undefined ? toPage(s.view, s.width / 2, s.height / 2) : toPage(s.view, x, y);
    const px = Math.max(0, Math.min(page.w, wx - r.x)), py = Math.max(0, Math.min(page.h, wy - r.y));
    const copies = placeCopies(src, px, py);
    const ch = c.history.setItems([{ pageId: page.id, items: [...page.items, ...copies] }]);
    sel.hideBubble();
    if (ch) c.changed(ch);
    sel.set(page.id, copies.map((it) => it.id));
  }
