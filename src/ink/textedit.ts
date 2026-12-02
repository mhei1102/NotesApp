/** Text box editing session (one undo step) and the text tool's tap gesture. */
import { newId } from '../model/types';
import { toLocal, type Ctx, type Gesture } from './ctx';
import { topHit } from './select';
import { MIN_TEXT_W, TEXT_PAD, LINE_HEIGHT } from './textlayout';
import type { Change } from './history';
import type { TextItem, TextStyle } from './types';

export interface TextEditInfo {
  pageId: string;
  /** Current draft (not yet in history). */
  item: TextItem;
  isNew: boolean;
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'sans', fontSize: 16, color: '#1d1d1f', bold: false, italic: false, align: 'left', bg: null,
};

export const NEW_TEXT_W = 260;

/** A fresh box whose first line is centred on the tap at (x, y). */
export function newTextItem(page: { w: number }, x: number, y: number, style: TextStyle): TextItem {
  const left = Math.max(0, Math.min(x - TEXT_PAD, page.w - MIN_TEXT_W));
  const w = Math.max(MIN_TEXT_W, Math.min(NEW_TEXT_W, page.w - left));
  return { type: 'text', id: newId(), x: left, y: y - (style.fontSize * LINE_HEIGHT) / 2 - TEXT_PAD, w, rotation: 0, text: '', ...style };
}

function same(a: TextItem, b: TextItem): boolean {
  return (Object.keys(a) as (keyof TextItem)[]).every((k) => a[k] === b[k]);
}

export class TextEdit {
  private cur: (TextEditInfo & { original: TextItem | null }) | null = null;
  private fns = new Set<(i: TextEditInfo | null) => void>();

  constructor(private c: Pick<Ctx, 's' | 'history' | 'changed' | 'scheduleRender'>) {}

  get active(): boolean { return this.cur !== null; }
  info(): TextEditInfo | null { return this.cur && { pageId: this.cur.pageId, item: this.cur.item, isNew: this.cur.isNew }; }

  start(pageId: string, item: TextItem, isNew: boolean): void {
    this.commit();
    this.cur = { pageId, item, isNew, original: isNew ? null : item };
    this.c.s.editId = item.id;
    this.c.scheduleRender();
    this.emit();
  }

  update(patch: Partial<TextItem>): void {
    if (!this.cur) return;
    this.cur.item = { ...this.cur.item, ...patch, id: this.cur.item.id, type: 'text' };
    this.emit();
  }

  /** Write the session to history (an empty box is dropped). Returns the change, if any. */
  commit(): Change | null {
    const e = this.cur;
    if (!e) return null;
    this.cur = null;
    this.c.s.editId = null;
    const { history } = this.c;
    const page = history.page(e.pageId);
    const d = e.item, o = e.original;
    const empty = d.text.trim() === '';
    let ch: Change | null = null;
    if (page) {
      if (!o) { if (!empty) ch = history.add(page.id, d); }
      else if (empty) ch = history.erase(page.id, [o.id]);
      else if (!same(d, o)) ch = history.setItems([{ pageId: page.id, items: page.items.map((it) => (it.id === o.id ? d : it)) }]);
    }
    if (ch) this.c.changed(ch); else this.c.scheduleRender();
    this.emit();
    return ch;
  }

  on(fn: (i: TextEditInfo | null) => void): () => void {
    this.fns.add(fn); fn(this.info());
    return () => { this.fns.delete(fn); };
  }
  private emit(): void { const i = this.info(); this.fns.forEach((fn) => fn(i)); }
}

const TAP_PX = 8;

/** Text tool: a tap on a text box edits it, a tap on empty paper makes a new box. Drags do nothing. */
export function startTextTap(c: Ctx, pi: number, sx: number, sy: number, edit: TextEdit, style: () => TextStyle): Gesture {
  const { s } = c;
  const r = s.layout.rects[pi];
  const page = s.pages[pi];
  const [x0, y0] = toLocal(s, r, sx, sy);
  let moved = false;
  return {
    move(samples) {
      const n = samples.length;
      if (Math.hypot(samples[n - 3] - sx, samples[n - 2] - sy) > TAP_PX) moved = true;
    },
    end() {
      if (moved) return;
      const hit = topHit(page.items.filter((it) => it.type === 'text'), x0, y0, TAP_PX / s.view.scale);
      if (hit && hit.type === 'text') edit.start(page.id, hit, false);
      else edit.start(page.id, newTextItem(page, x0, y0, style()), true);
    },
  };
}

/** Tap handler for text boxes: edits on a double tap (or when `edit` is set). */
export function textTapper(c: Pick<Ctx, 's' | 'sel'>, text: TextEdit): NonNullable<Ctx['tapText']> {
  let last = { id: '', t: 0 };
  return (pi, id, edit) => {
    const now = performance.now(), double = last.id === id && now - last.t < 450;
    last = { id, t: now };
    const it = c.s.pages[pi]?.items.find((x) => x.id === id);
    if ((!edit && !double) || it?.type !== 'text') return false;
    c.sel.clear();
    text.start(c.s.pages[pi].id, it, false);
    return true;
  };
}
