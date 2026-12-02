/** Show an item just added to a page without a full repaint. */
import type { Ctx } from './ctx';
import { drawItem, itemBox } from './items';
import { isDark } from './render';
import { clipPage, pageTransform } from './scene';
import type { Item } from './types';

/** Draw `item` straight onto the base canvas, or repaint its region when a tape must stay on top of it. */
export function paintAdded(c: Ctx, pi: number, item: Item): void {
  const { s } = c;
  const page = s.pages[pi], r = s.layout.rects[pi];
  if (item.type !== 'tape' && page.items.some((it) => it.type === 'tape')) { c.renderRegion(pi, itemBox(item)); return; }
  s.base.save();
  pageTransform(s, s.base, r);
  clipPage(s.base, r);
  drawItem(s.base, item, isDark(page));
  s.base.restore();
}
