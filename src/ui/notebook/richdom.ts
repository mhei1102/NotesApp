/**
 * Pure conversion between the rich-text model and the editor's DOM. The model renders to an HTML
 * string (one <div> per paragraph, one <span data-r> per run); the DOM is read back through a tiny
 * node shape (`SNode`, built from real DOM nodes by the editor) so the conversion is testable
 * without a browser. Reading tolerates what browsers leave behind while typing: text outside spans,
 * spans without data, nested divs, <br>s.
 */
import { blockStyle, indentWidth, markerWidth, resolve } from '../../ink/richlayout';
import { LINK_COLOR } from '../../ink/richdraw';
import { cmpPos, deleteRange, insertDoc, insertText, markers, normRuns, ordered, runStyle, styleAt, type Pos } from '../../ink/richmodel';
import { fontCss } from '../../ink/textlayout';
import type { Para, RichDoc, Run, RunStyle } from '../../model/rich';
import type { TextStyle } from '../../model/types';

export type ParaAttrs = Omit<Para, 'runs'>;
export type SNode = { t: 'text'; v: string } | { t: 'el'; tag: string; r?: RunStyle; a?: ParaAttrs; kids: SNode[] };

const BLOCK = new Set(['div', 'p', 'li', 'h1', 'h2', 'h3']);

export function docToNodes(d: RichDoc): SNode[] {
  return d.paras.map((p): SNode => {
    const { runs, ...a } = p;
    const kids: SNode[] = runs.filter((r) => r.text).map((r) => ({ t: 'el', tag: 'span', r: runStyle(r), kids: [{ t: 'text', v: r.text }] }));
    if (!kids.length) kids.push({ t: 'el', tag: 'span', r: runStyle(runs[0] ?? {}), kids: [{ t: 'el', tag: 'br', kids: [] }] });
    return { t: 'el', tag: 'div', a, kids };
  });
}

/** Model from editor nodes. Paragraph attributes come from data-a, run styles from the nearest data-r. */
export function nodesToDoc(nodes: SNode[]): RichDoc {
  const paras: Para[] = [];
  let cur: { a: ParaAttrs; runs: Run[] } | null = null;
  const end = () => { if (cur) paras.push({ ...cur.a, runs: normRuns(cur.runs) }); cur = null; };
  const text = (v: string, st: RunStyle, a: ParaAttrs) => {
    const parts = v.replace(/​/g, '').split('\n');
    parts.forEach((part, i) => {
      if (i > 0) { const keep: ParaAttrs = cur?.a ?? a; end(); cur = { a: clean({ ...keep, checked: undefined }), runs: [] }; }
      if (!cur) cur = { a, runs: [] };
      cur.runs.push({ ...st, text: part });
    });
  };
  const walk = (n: SNode, st: RunStyle, a: ParaAttrs) => {
    if (n.t === 'text') { text(n.v, st, a); return; }
    if (n.tag === 'br') { if (!cur) cur = { a, runs: [{ ...st, text: '' }] }; else if (!cur.runs.length) cur.runs.push({ ...st, text: '' }); return; }
    const style = n.r ? { ...st, ...n.r } : st;
    if (BLOCK.has(n.tag)) {
      if (cur && !(cur as { runs: Run[] }).runs.length) cur = null; // a block that only wraps blocks adds no paragraph
      else end();
      const pa = n.a ? clean(n.a) : {};
      cur = { a: pa, runs: [] };
      n.kids.forEach((k) => walk(k, style, pa));
      if (cur && !(cur as { runs: Run[] }).runs.length) (cur as { runs: Run[] }).runs.push({ ...style, text: '' });
      end();
      return;
    }
    n.kids.forEach((k) => walk(k, style, a));
  };
  nodes.forEach((n) => walk(n, {}, {}));
  end();
  return { paras: paras.length ? paras : [{ runs: [{ text: '' }] }] };
}

function clean(a: ParaAttrs): ParaAttrs {
  const out: ParaAttrs = {};
  if (a.align) out.align = a.align;
  if (a.list) out.list = a.list;
  if (a.indent) out.indent = a.indent;
  if (a.lh) out.lh = a.lh;
  if (a.block) out.block = a.block;
  if (a.checked && a.list === 'check') out.checked = true;
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = (v: unknown) => esc(JSON.stringify(v));

export interface HtmlOpts {
  /** Editor scale (font px per page unit). */
  f: number;
  /** Colour as shown (dark paper adapts ink colours). */
  color(c: string): string;
}

/** Editor HTML for a document: same paddings, marker widths, fonts and line heights as the canvas layout. */
export function docToHtml(d: RichDoc, base: TextStyle, o: HtmlOpts): string {
  const marks = markers(d);
  return d.paras.map((p, i) => {
    const { runs, ...a } = p;
    const pb = blockStyle(base, p);
    const strut = resolve(pb, {});
    const ix = indentWidth(p) * o.f, mw = markerWidth(p, pb) * o.f;
    const cls = ['rp', p.list ? `l-${p.list}` : '', p.checked ? 'done' : '', p.checked && d.strikeDone ? 'struck' : ''].filter(Boolean).join(' ');
    // font first: the shorthand resets line-height
    const style = `font:${fontCss(strut, strut.fontSize * o.f)};padding-left:${ix + mw}px;text-align:${p.align ?? base.align};line-height:${p.lh ?? 1.3};color:${o.color(strut.color)};--ix:${ix}px;--mw:${mw}px`;
    const inner = runs.filter((r) => r.text).map((r) => span(r, pb, o)).join('') || `<span data-r="${attr(runStyle(runs[0] ?? {}))}"><br></span>`;
    return `<div class="${cls}" data-a="${attr(a)}" data-m="${esc(marks[i])}" style="${esc(style)}">${inner}</div>`;
  }).join('');
}

function span(r: Run, pb: TextStyle, o: HtmlOpts): string {
  const st = resolve(pb, r);
  const deco = [st.u || st.link ? 'underline' : '', st.s ? 'line-through' : ''].filter(Boolean).join(' ');
  const css = `font:${fontCss(st, st.fontSize * o.f)};line-height:inherit;color:${st.link ? LINK_COLOR : o.color(st.color)}${st.hl ? `;background:${st.hl}` : ''}${deco ? `;text-decoration:${deco}` : ''}`;
  return `<span data-r="${attr(runStyle(r))}" style="${esc(css)}">${esc(r.text)}</span>`;
}

/** Clipboard HTML carrying the styled fragment (pasted with styles only into this app). */
export const clipHtml = (paras: Para[], text: string) => `<div data-nbrich="${attr(paras)}">${esc(text).replace(/\n/g, '<br>')}</div>`;

export function clipParas(html: string): Para[] | null {
  const m = /data-nbrich="([^"]*)"/.exec(html);
  if (!m) return null;
  try {
    const v = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) as unknown;
    return Array.isArray(v) && v.every((p) => p && Array.isArray((p as Para).runs)) ? (v as Para[]) : null;
  } catch { return null; }
}

/**
 * Paste into the model: replace the selection [a, b] with our own rich fragment (from `html`) or else
 * the plain text, exactly once. Returns the new document and caret.
 */
export function pasteInto(d: RichDoc, a0: Pos, b0: Pos, html: string, text: string, pending: RunStyle | null): { doc: RichDoc; pos: Pos } {
  const [a, b] = ordered(a0, b0);
  const c = cmpPos(a, b) ? deleteRange(d, a, b) : { doc: d, pos: a };
  const own = clipParas(html);
  if (own) return insertDoc(c.doc, c.pos, own);
  return insertText(c.doc, c.pos, text.replace(/\r\n?/g, '\n'), { ...styleAt(c.doc, c.pos), ...pending });
}

/** The page-level paste handler must leave a paste alone once a text editor took it (its target may be gone). */
export const editorTookPaste = (e: { defaultPrevented: boolean }) => e.defaultPrevented;
