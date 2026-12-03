/**
 * Editing controller for the contenteditable rich-text editor. The model is the source of truth:
 * plain typing, IME composition, autocorrect and in-paragraph deletes are left to the browser and
 * read back afterwards (the DOM is never touched while composing); paragraph breaks, deletes across
 * paragraphs, styles, lists, paste, undo and redo are done on the model and re-rendered.
 */
import {
  applyStyle, backspaceAtStart, cmpPos, deleteRange, docEnd, docText, indentParas, insertText, ordered, paraText,
  rangeHas, setParas, sliceDoc, splitPara, styleAt, toggleCheck, type Pos,
} from '../../ink/richmodel';
import type { NavDir } from '../../ink/tables';
import type { RichDoc, RunStyle } from '../../model/rich';
import type { TextStyle } from '../../model/types';
import { richBus, type RichCmd } from './richBus';
import { clipHtml, docToHtml, nodesToDoc, pasteInto, type HtmlOpts, type SNode } from './richdom';

export interface Sel { a: Pos; b: Pos }

const json = (s: string | undefined) => { if (!s) return undefined; try { return JSON.parse(s); } catch { return undefined; } };
export function domToNodes(root: Node): SNode[] {
  const out: SNode[] = [];
  root.childNodes.forEach((n) => {
    if (n.nodeType === 3) out.push({ t: 'text', v: (n as Text).data });
    else if (n.nodeType === 1) { const el = n as HTMLElement; out.push({ t: 'el', tag: el.tagName.toLowerCase(), r: json(el.dataset.r), a: json(el.dataset.a), kids: domToNodes(el) }); }
  });
  return out;
}

function posOf(root: HTMLElement, node: Node, off: number): Pos | null {
  if (node === root) {
    const n = root.children.length;
    if (off >= n) { const el = root.children[n - 1]; return el ? { p: n - 1, o: (el.textContent ?? '').length } : null; }
    return { p: off, o: 0 };
  }
  let el: Node | null = node;
  while (el && el.parentNode !== root) el = el.parentNode;
  if (!el) return null;
  const p = Array.prototype.indexOf.call(root.children, el);
  if (p < 0) return null;
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEnd(node, off);
  return { p, o: r.toString().length };
}

export function getSel(root: HTMLElement): Sel | null {
  const s = window.getSelection();
  if (!s || !s.rangeCount || !s.anchorNode || !root.contains(s.anchorNode) || !s.focusNode) return null;
  const a = posOf(root, s.anchorNode, s.anchorOffset), b = posOf(root, s.focusNode, s.focusOffset);
  return a && b ? { a, b } : null;
}

function locate(root: HTMLElement, pos: Pos): [Node, number] {
  const el = root.children[pos.p];
  if (!el) return [root, root.childNodes.length];
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let left = pos.o;
  let last: Text | null = null;
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
    if (left <= n.data.length) return [n, left];
    left -= n.data.length; last = n;
  }
  if (last) return [last, last.data.length];
  return [el.querySelector('span') ?? el, 0];
}

export function setSel(root: HTMLElement, sel: Sel): void {
  const s = window.getSelection();
  if (!s) return;
  const [an, ao] = locate(root, sel.a), [fn, fo] = locate(root, sel.b);
  try { s.setBaseAndExtent(an, ao, fn, fo); } catch { /* node gone */ }
}

export interface EditorHost {
  base(): TextStyle;
  html: Omit<HtmlOpts, 'color'> & { color(c: string): string };
  change(doc: RichDoc): void;
  commit(): void;
  /** Table cells: move to another cell. False when not in a table or at its edge. */
  nav(dir: NavDir): boolean;
  cell: boolean;
}

interface Snap { doc: RichDoc; sel: Sel }
const NATIVE = new Set(['insertText', 'insertReplacementText', 'deleteContentBackward', 'deleteContentForward', 'deleteWordBackward', 'deleteWordForward', 'deleteSoftLineBackward', 'deleteHardLineBackward']);

export class RichController {
  sel: Sel;
  private composing = false;
  private pending: RunStyle | null = null;
  private undos: Snap[] = [];
  private redos: Snap[] = [];
  private lastPush = 0;

  constructor(private root: HTMLElement, public doc: RichDoc, private host: EditorHost) {
    this.sel = { a: docEnd(doc), b: docEnd(doc) };
  }

  render(sel = this.sel): void {
    if (this.composing) return;
    this.root.innerHTML = docToHtml(this.doc, this.host.base(), this.host.html);
    this.sel = sel;
    if (document.activeElement === this.root) setSel(this.root, sel);
    this.publish();
  }

  private snap(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastPush < 1000) { this.lastPush = now; return; }
    this.lastPush = force ? 0 : now;
    this.undos.push({ doc: this.doc, sel: this.sel });
    if (this.undos.length > 200) this.undos.shift();
    this.redos = [];
  }

  /** Apply a model edit: snapshot, re-render, tell the engine. */
  private edit(doc: RichDoc, sel: Sel): void {
    this.snap(true);
    this.doc = doc;
    this.pending = null;
    this.render(sel);
    this.host.change(doc);
  }

  private history(undo: boolean): void {
    const from = undo ? this.undos : this.redos, to = undo ? this.redos : this.undos;
    const s = from.pop();
    if (!s) return;
    to.push({ doc: this.doc, sel: this.sel });
    this.doc = s.doc;
    this.render(s.sel);
    this.host.change(s.doc);
  }

  /** Read the DOM back after the browser edited it. */
  sync(): void {
    if (this.composing) return;
    const doc = { ...nodesToDoc(domToNodes(this.root)), ...(this.doc.strikeDone ? { strikeDone: true } : {}) };
    const clean = this.root.childNodes.length === doc.paras.length && [...this.root.childNodes].every((n) => n.nodeName === 'DIV');
    const sel = getSel(this.root);
    this.doc = doc;
    if (!clean) this.render(sel ?? { a: docEnd(doc), b: docEnd(doc) });
    else if (sel) this.sel = sel;
    this.host.change(doc);
    this.publish();
  }

  publish(): void {
    const [a, b] = ordered(this.sel.a, this.sel.b);
    const range = cmpPos(a, b) !== 0;
    const at = range && a.o < paraText(this.doc.paras[a.p] ?? { runs: [] }).length ? { p: a.p, o: a.o + 1 } : a;
    const { runs: _r, ...para } = this.doc.paras[a.p] ?? { runs: [] };
    richBus.set({ style: { ...styleAt(this.doc, at), ...this.pending }, para, range, strikeDone: !!this.doc.strikeDone, base: this.host.base() });
  }

  /** Delete the selection (model), returning the caret. */
  private cut(): { doc: RichDoc; pos: Pos } {
    const [a, b] = ordered(this.sel.a, this.sel.b);
    return cmpPos(a, b) ? deleteRange(this.doc, a, b) : { doc: this.doc, pos: a };
  }

  run(c: RichCmd): void {
    if (this.composing) return;
    const [a, b] = ordered(this.sel.a, this.sel.b);
    const range = cmpPos(a, b) !== 0;
    const emptyPara = !range && paraText(this.doc.paras[a.p]).length === 0;
    const inline = (patch: RunStyle) => {
      if (range || emptyPara) this.edit(applyStyle(this.doc, a, b, patch), this.sel);
      else { this.pending = { ...this.pending, ...patch }; this.publish(); }
    };
    if (c.k === 'toggle') {
      const on = this.pending?.[c.key] ?? rangeHas(this.doc, range ? a : a, range ? b : a, c.key);
      inline({ [c.key]: on ? undefined : true });
    } else if (c.k === 'style') inline(c.patch);
    else if (c.k === 'para') this.edit(setParas(this.doc, a.p, b.p, c.patch), this.sel);
    else if (c.k === 'indent') this.edit(indentParas(this.doc, a.p, b.p, c.d), this.sel);
    else this.edit({ ...this.doc, strikeDone: !this.doc.strikeDone || undefined }, this.sel);
    this.root.focus({ preventScroll: true });
    setSel(this.root, this.sel);
  }

  onBeforeInput = (e: InputEvent): void => {
    if (e.isComposing || e.inputType.includes('Composition')) return;
    const [a, b] = ordered(this.sel.a, this.sel.b);
    const range = cmpPos(a, b) !== 0, multi = a.p !== b.p;
    const t = e.inputType;
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); this.history(t === 'historyUndo'); return; }
    if (t === 'formatBold' || t === 'formatItalic' || t === 'formatUnderline') {
      e.preventDefault(); this.run({ k: 'toggle', key: t === 'formatBold' ? 'b' : t === 'formatItalic' ? 'i' : 'u' }); return;
    }
    if (t === 'insertParagraph' || t === 'insertLineBreak') {
      e.preventDefault();
      const c = this.cut(), r = splitPara(c.doc, c.pos);
      this.edit(r.doc, { a: r.pos, b: r.pos });
      return;
    }
    if (t === 'insertText' && (this.pending || multi)) {
      e.preventDefault();
      const c = this.cut(), st = { ...styleAt(c.doc, c.pos), ...this.pending };
      const r = insertText(c.doc, c.pos, e.data ?? '', st);
      this.edit(r.doc, { a: r.pos, b: r.pos });
      return;
    }
    if (t === 'deleteContentBackward' && !range && a.o === 0) {
      e.preventDefault();
      const r = backspaceAtStart(this.doc, a.p);
      if (r) this.edit(r.doc, { a: r.pos, b: r.pos });
      return;
    }
    if (t === 'deleteContentForward' && !range && a.o === paraText(this.doc.paras[a.p]).length) {
      e.preventDefault();
      if (a.p + 1 < this.doc.paras.length) { const r = deleteRange(this.doc, a, { p: a.p + 1, o: 0 }); this.edit(r.doc, { a: r.pos, b: r.pos }); }
      return;
    }
    if (t.startsWith('delete') && multi) { e.preventDefault(); const r = this.cut(); this.edit(r.doc, { a: r.pos, b: r.pos }); return; }
    if (t === 'insertFromPaste' || t === 'insertFromDrop' || t.startsWith('format')) { e.preventDefault(); return; }
    if (NATIVE.has(t)) this.snap();
  };

  onInput = (e: Event): void => { if (!(e as InputEvent).isComposing) this.sync(); };
  onCompStart = (): void => { this.snap(true); this.composing = true; };
  onCompEnd = (): void => { this.composing = false; window.setTimeout(() => this.sync(), 0); };

  onKey = (e: KeyboardEvent): void => {
    if (e.isComposing || this.composing) return;
    const mod = e.metaKey || e.ctrlKey;
    const [a, b] = ordered(this.sel.a, this.sel.b);
    const collapsed = cmpPos(a, b) === 0;
    if (e.key === 'Escape') { e.preventDefault(); this.host.commit(); return; }
    if (mod && !e.altKey && ['b', 'i', 'u'].includes(e.key.toLowerCase())) { e.preventDefault(); this.run({ k: 'toggle', key: e.key.toLowerCase() as 'b' | 'i' | 'u' }); return; }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); this.history(!e.shiftKey); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.history(false); return; }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (this.host.cell) this.host.nav(e.shiftKey ? 'prev' : 'next');
      else this.run({ k: 'indent', d: e.shiftKey ? -1 : 1 });
      return;
    }
    if (!this.host.cell || !collapsed || e.shiftKey || mod) return;
    const end = docEnd(this.doc);
    const dir: NavDir | null =
      e.key === 'ArrowUp' && a.p === 0 ? 'up' : e.key === 'ArrowDown' && a.p === end.p ? 'down'
        : e.key === 'ArrowLeft' && a.p === 0 && a.o === 0 ? 'left' : e.key === 'ArrowRight' && cmpPos(a, end) === 0 ? 'right' : null;
    if (dir && this.host.nav(dir)) e.preventDefault();
  };

  onSelChange = (): void => { const s = getSel(this.root); if (s && !this.composing) { if (cmpPos(s.a, this.sel.a) || cmpPos(s.b, this.sel.b)) this.pending = null; this.sel = s; this.publish(); } };

  onCopy = (e: ClipboardEvent, cut = false): void => {
    const [a, b] = ordered(this.sel.a, this.sel.b);
    if (!cmpPos(a, b) || !e.clipboardData) return;
    e.preventDefault();
    const paras = sliceDoc(this.doc, a, b), text = docText({ paras });
    e.clipboardData.setData('text/plain', text);
    e.clipboardData.setData('text/html', clipHtml(paras, text));
    if (cut) { const r = this.cut(); this.edit(r.doc, { a: r.pos, b: r.pos }); }
  };

  onPaste = (e: ClipboardEvent): void => {
    e.preventDefault();
    const d = e.clipboardData;
    if (!d || this.composing) return; // the DOM is read back after composing: a model edit now would be lost or doubled
    const r = pasteInto(this.doc, this.sel.a, this.sel.b, d.getData('text/html'), d.getData('text/plain'), this.pending);
    this.edit(r.doc, { a: r.pos, b: r.pos });
  };

  /** Tap on a checkbox in the marker gutter toggles it. */
  onPointer = (e: PointerEvent): void => {
    const el = e.target as HTMLElement;
    if (!el.classList?.contains('l-check') || el.parentNode !== this.root) return;
    const ix = parseFloat(el.style.getPropertyValue('--ix')) || 0, mw = parseFloat(el.style.getPropertyValue('--mw')) || 0;
    if (e.offsetX < ix || e.offsetX > ix + mw) return;
    e.preventDefault();
    const p = Array.prototype.indexOf.call(this.root.children, el);
    this.edit(toggleCheck(this.doc, p), this.sel);
  };

  attach(): () => void {
    const r = this.root;
    const copy = (e: ClipboardEvent) => this.onCopy(e), cutH = (e: ClipboardEvent) => this.onCopy(e, true);
    const on: [string, EventListener][] = [
      ['beforeinput', this.onBeforeInput as EventListener], ['input', this.onInput], ['compositionstart', this.onCompStart],
      ['compositionend', this.onCompEnd], ['keydown', this.onKey as EventListener], ['copy', copy as EventListener],
      ['cut', cutH as EventListener], ['paste', this.onPaste as EventListener], ['pointerdown', this.onPointer as EventListener],
    ];
    on.forEach(([k, f]) => r.addEventListener(k, f));
    document.addEventListener('selectionchange', this.onSelChange);
    richBus.handle((c) => this.run(c));
    return () => {
      on.forEach(([k, f]) => r.removeEventListener(k, f));
      document.removeEventListener('selectionchange', this.onSelChange);
      richBus.handle(null);
      richBus.set(null);
    };
  }
}
