/** Text box editing session (one undo step) and the text tool's tap gesture. */
import { newId } from '../model/types';
import { toLocal, type Ctx, type Gesture } from './ctx';
import { topHit } from './select';
import { MIN_TEXT_W, TEXT_PAD, LINE_HEIGHT } from './textlayout';
import type { Change } from './history';
import type { BoxStyle, Item, TextItem, TextStyle } from './types';
import { applyBody, bodyFor, type Host } from './hosts';
import { editing } from './editstate';

export interface TextEditInfo {
  pageId: string;
  /** Current draft (not yet in history). For a note or table cell: its text as a virtual box. */
  item: TextItem;
  isNew: boolean;
  /** Set when the text lives in a note or a table cell. */
  host?: Host;
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'sans', fontSize: 16, color: '#1d1d1f', bold: false, italic: false, align: 'left', bg: null,
};

export const NEW_TEXT_W = 260;

/** A fresh box whose first line is centred on the tap at (x, y). */
export function newTextItem(page: { w: number }, x: number, y: number, style: TextStyle, box?: BoxStyle): TextItem {
  const pad = box?.pad ?? TEXT_PAD;
  const left = Math.max(0, Math.min(x - pad, page.w - MIN_TEXT_W));
  const w = Math.max(MIN_TEXT_W, Math.min(NEW_TEXT_W, page.w - left));
  const it: TextItem = { type: 'text', id: newId(), x: left, y: y - (style.fontSize * LINE_HEIGHT) / 2 - pad, w, rotation: 0, text: '', ...style };
  if (box && Object.keys(box).length) it.box = { ...box };
  return it;
}

function same(a: TextItem, b: TextItem): boolean {
  return (Object.keys(a) as (keyof TextItem)[]).every((k) => a[k] === b[k]);
}

export class TextEdit {
  private cur: (TextEditInfo & { original: TextItem | null; before?: Item[] }) | null = null;
  private fns = new Set<(i: TextEditInfo | null) => void>();

  constructor(private c: Pick<Ctx, 's' | 'history' | 'changed' | 'scheduleRender'>) {}

  get active(): boolean { return this.cur !== null; }
  info(): TextEditInfo | null { return this.cur && { pageId: this.cur.pageId, item: this.cur.item, isNew: this.cur.isNew, host: this.cur.host }; }

  start(pageId: string, item: TextItem, isNew: boolean, host?: Host): void {
    this.commit();
    const page = this.c.history.page(pageId);
    this.cur = { pageId, item, isNew, original: isNew ? null : item, host, before: host && page ? page.items.slice() : undefined };
    this.c.s.editId = host ? null : item.id;
    editing.id = host ? item.id : null;
    this.c.scheduleRender();
    this.emit();
  }

  update(patch: Partial<TextItem>): void {
    const e = this.cur;
    if (!e) return;
    e.item = { ...e.item, ...patch, id: e.item.id, type: 'text' };
    for (const k of Object.keys(patch) as (keyof TextItem)[]) if (patch[k] === undefined) delete e.item[k];
    // Notes and cells: show the host growing (rows, wrapping) live; history gets one step on commit.
    const page = e.host && this.c.history.page(e.pageId);
    if (page && e.host && e.before) {
      const i = page.items.findIndex((it) => it.id === e.host!.id), orig = e.before.find((it) => it.id === e.host!.id);
      if (i >= 0 && orig) { page.items[i] = applyBody(orig, e.host, e.item); this.c.scheduleRender(); }
    }
    this.emit();
  }

  /** Write the session to history (an empty box is dropped). Returns the change, if any. */
  commit(): Change | null {
    const e = this.cur;
    if (!e) return null;
    this.cur = null;
    this.c.s.editId = null;
    editing.id = null;
    const { history } = this.c;
    const page = history.page(e.pageId);
    const d = e.item, o = e.original;
    if (e.host && e.before) {
      let ch: Change | null = null;
      if (page) {
        const after = page.items.slice();
        page.items.splice(0, page.items.length, ...e.before);
        if (o && !same(d, o)) ch = history.setItems([{ pageId: page.id, items: after }]);
      }
      if (ch) this.c.changed(ch); else this.c.scheduleRender();
      this.emit();
      return ch;
    }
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

/** Text tool: a tap on a text box, note or table cell edits it, a tap on empty paper makes a new box. Drags do nothing. */
export function startTextTap(c: Ctx, pi: number, sx: number, sy: number, edit: TextEdit, style: () => TextStyle, box?: () => BoxStyle | undefined): Gesture {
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
      const hit = topHit(page.items.filter((it) => (it.type === 'text' || it.type === 'note' || it.type === 'table') && !it.locked), x0, y0, TAP_PX / s.view.scale);
      const b = hit && bodyFor(hit, x0, y0);
      if (b) edit.start(page.id, b.body, false, b.host);
      else if (!hit) edit.start(page.id, newTextItem(page, x0, y0, style(), box?.()), true);
    },
  };
}

/** Tap handler for text boxes: edits on a double tap (or when `edit` is set). */
export function textTapper(c: Pick<Ctx, 's' | 'sel'>, text: TextEdit): NonNullable<Ctx['tapText']> {
  let last = { id: '', t: 0 };
  return (pi, id, edit, x, y) => {
    const now = performance.now(), double = last.id === id && now - last.t < 450;
    last = { id, t: now };
    const it = c.s.pages[pi]?.items.find((i) => i.id === id);
    const b = it && (edit || double) ? bodyFor(it, x, y) : null;
    if (!b) return false;
    c.sel.clear();
    text.start(c.s.pages[pi].id, b.body, false, b.host);
    return true;
  };
}
