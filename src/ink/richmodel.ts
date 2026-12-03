/**
 * Pure rich-text operations. Documents are never mutated: every op returns a new doc (and caret).
 * A position is { p: paragraph index, o: UTF-16 offset in that paragraph's text }.
 */
import type { Para, RichDoc, Run, RunStyle } from '../model/rich';
import { MAX_INDENT } from '../model/rich';

export interface Pos { p: number; o: number }
export const STYLE_KEYS = ['b', 'i', 'u', 's', 'color', 'bg', 'size', 'font', 'link'] as const;
type StyleKey = (typeof STYLE_KEYS)[number];

export const plainDoc = (text: string): RichDoc => ({ paras: text.split('\n').map((t) => ({ runs: [{ text: t }] })) });
export const paraText = (p: Para) => p.runs.map((r) => r.text).join('');
export const docText = (d: RichDoc) => d.paras.map(paraText).join('\n');

export const cmpPos = (a: Pos, b: Pos) => (a.p - b.p) || (a.o - b.o);
export const ordered = (a: Pos, b: Pos): [Pos, Pos] => (cmpPos(a, b) <= 0 ? [a, b] : [b, a]);

export function runStyle(r: RunStyle): RunStyle {
  const out: RunStyle = {};
  for (const k of STYLE_KEYS) if (r[k] !== undefined && r[k] !== false) (out as Record<StyleKey, unknown>)[k] = r[k];
  return out;
}
const same = (x: unknown, y: unknown) => x === y || (typeof x === 'object' && typeof y === 'object' && JSON.stringify(x) === JSON.stringify(y));
export const sameStyle = (a: RunStyle, b: RunStyle) => STYLE_KEYS.every((k) => same(a[k] ?? false, b[k] ?? false));

/** Merge neighbours with the same style, drop empty runs (an empty paragraph keeps one, for its style). */
export function normRuns(runs: Run[], fallback: RunStyle = runs[0] ?? {}): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && sameStyle(last, r)) out[out.length - 1] = { ...last, text: last.text + r.text };
    else out.push({ ...runStyle(r), text: r.text });
  }
  return out.length ? out : [{ ...runStyle(fallback), text: '' }];
}

/** Runs of [a, b) of a paragraph. */
export function sliceRuns(runs: Run[], a: number, b: number): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const r of runs) {
    const s = Math.max(a, at), e = Math.min(b, at + r.text.length);
    if (e > s) out.push({ ...r, text: r.text.slice(s - at, e - at) });
    at += r.text.length;
  }
  return out;
}

/** Style of the character before `pos` (or after it at a paragraph start). */
export function styleAt(d: RichDoc, pos: Pos): RunStyle {
  const runs = d.paras[pos.p]?.runs ?? [];
  let at = 0;
  for (const r of runs) {
    const end = at + r.text.length;
    if (pos.o > at && pos.o <= end) return runStyle(r);
    if (pos.o === 0 && at === 0) return runStyle(r);
    at = end;
  }
  return runStyle(runs[runs.length - 1] ?? {});
}

const paraAttrs = (p: Para): Omit<Para, 'runs'> => { const { runs: _r, ...rest } = p; return rest; };
const withParas = (d: RichDoc, paras: Para[]): RichDoc => ({ ...d, paras });
const clampPos = (d: RichDoc, x: Pos): Pos => {
  const p = Math.max(0, Math.min(d.paras.length - 1, x.p));
  return { p, o: Math.max(0, Math.min(paraText(d.paras[p]).length, x.o)) };
};

/** Delete [a, b): the first paragraph keeps its attributes. */
export function deleteRange(d: RichDoc, a0: Pos, b0: Pos): { doc: RichDoc; pos: Pos } {
  const [a, b] = ordered(clampPos(d, a0), clampPos(d, b0));
  const pa = d.paras[a.p], pb = d.paras[b.p];
  const runs = normRuns([...sliceRuns(pa.runs, 0, a.o), ...sliceRuns(pb.runs, b.o, Infinity)], styleAt(d, a.o ? a : { p: a.p, o: 0 }));
  const merged: Para = { ...paraAttrs(pa), runs };
  return { doc: withParas(d, [...d.paras.slice(0, a.p), merged, ...d.paras.slice(b.p + 1)]), pos: a };
}

/** Insert a fragment (paragraphs) at `pos`; the first and last fragment paragraphs join the text around. */
export function insertDoc(d: RichDoc, pos0: Pos, frag: Para[]): { doc: RichDoc; pos: Pos } {
  const pos = clampPos(d, pos0);
  const cur = d.paras[pos.p];
  const head = sliceRuns(cur.runs, 0, pos.o), tail = sliceRuns(cur.runs, pos.o, Infinity);
  if (frag.length === 0) return { doc: d, pos };
  if (frag.length === 1) {
    const ins = frag[0].runs;
    const runs = normRuns([...head, ...ins, ...tail], cur.runs[0]);
    const o = pos.o + ins.reduce((n, r) => n + r.text.length, 0);
    return { doc: withParas(d, [...d.paras.slice(0, pos.p), { ...cur, runs }, ...d.paras.slice(pos.p + 1)]), pos: { p: pos.p, o } };
  }
  const first: Para = { ...cur, runs: normRuns([...head, ...frag[0].runs]) };
  const lastF = frag[frag.length - 1];
  const lastLen = lastF.runs.reduce((n, r) => n + r.text.length, 0);
  const last: Para = { ...paraAttrs(lastF), runs: normRuns([...lastF.runs, ...tail]) };
  const mid = frag.slice(1, -1).map((p) => ({ ...p, runs: normRuns(p.runs) }));
  const paras = [...d.paras.slice(0, pos.p), first, ...mid, last, ...d.paras.slice(pos.p + 1)];
  return { doc: withParas(d, paras), pos: { p: pos.p + frag.length - 1, o: lastLen } };
}

/** Insert plain text (with `\n` as paragraph breaks) in `style`; new paragraphs copy the current one's attributes. */
export function insertText(d: RichDoc, pos: Pos, text: string, style: RunStyle = styleAt(d, pos)): { doc: RichDoc; pos: Pos } {
  const attrs = paraAttrs(d.paras[clampPos(d, pos).p]);
  const st = runStyle(style);
  const frag = text.split('\n').map((t, i): Para => (i === 0 ? { runs: [{ ...st, text: t }] } : { ...attrs, checked: undefined, runs: [{ ...st, text: t }] }));
  return insertDoc(d, pos, frag);
}

/** Enter: split the paragraph (lists continue); Enter on an empty list item ends the list instead. */
export function splitPara(d: RichDoc, pos0: Pos): { doc: RichDoc; pos: Pos } {
  const pos = clampPos(d, pos0);
  const cur = d.paras[pos.p];
  if (cur.list && paraText(cur) === '') {
    const { list: _l, checked: _c, ...rest } = cur;
    return { doc: withParas(d, d.paras.map((p, i) => (i === pos.p ? rest : p))), pos };
  }
  const st = styleAt(d, pos);
  const head: Para = { ...cur, runs: normRuns(sliceRuns(cur.runs, 0, pos.o)) };
  const tailRuns = sliceRuns(cur.runs, pos.o, Infinity);
  const next: Para = { ...paraAttrs(cur), runs: normRuns(tailRuns.length && tailRuns.some((r) => r.text) ? tailRuns : [{ ...st, text: '' }]) };
  delete next.checked;
  if (pos.o === paraText(cur).length && next.block) delete next.block; // a heading continues as body text
  return { doc: withParas(d, [...d.paras.slice(0, pos.p), head, next, ...d.paras.slice(pos.p + 1)]), pos: { p: pos.p + 1, o: 0 } };
}

/** Backspace at a paragraph start: drop the list marker, then the indent, then join with the paragraph before. */
export function backspaceAtStart(d: RichDoc, p: number): { doc: RichDoc; pos: Pos } | null {
  const cur = d.paras[p];
  if (!cur) return null;
  if (cur.list) { const { list: _l, checked: _c, ...rest } = cur; return { doc: withParas(d, d.paras.map((x, i) => (i === p ? rest : x))), pos: { p, o: 0 } }; }
  if (cur.indent) return { doc: setParas(d, p, p, { indent: cur.indent - 1 }), pos: { p, o: 0 } };
  if (p === 0) return null;
  return deleteRange(d, { p: p - 1, o: paraText(d.paras[p - 1]).length }, { p, o: 0 });
}

/** Apply (or with `undefined` / false values, remove) inline style over [a, b). */
export function applyStyle(d: RichDoc, a0: Pos, b0: Pos, patch: RunStyle): RichDoc {
  const [a, b] = ordered(a0, b0);
  const paras = d.paras.map((p, i) => {
    if (i < a.p || i > b.p) return p;
    const len = paraText(p).length;
    const s = i === a.p ? a.o : 0, e = i === b.p ? b.o : len;
    if (e <= s && len > 0) return p;
    const mid = len === 0 ? p.runs : sliceRuns(p.runs, s, e);
    const styled = mid.map((r) => ({ ...runStyle({ ...r, ...patch }), text: r.text }));
    return { ...p, runs: normRuns([...sliceRuns(p.runs, 0, s), ...styled, ...sliceRuns(p.runs, e, Infinity)]) };
  });
  return withParas(d, paras);
}

/** Does every character of [a, b) have `key` set (to `value` when given)? */
export function rangeHas(d: RichDoc, a0: Pos, b0: Pos, key: StyleKey, value?: unknown): boolean {
  const [a, b] = ordered(a0, b0);
  if (cmpPos(a, b) === 0) { const v = styleAt(d, a)[key]; return value === undefined ? !!v : same(v, value); }
  let any = false;
  for (let i = a.p; i <= b.p; i++) {
    const p = d.paras[i];
    const runs = sliceRuns(p.runs, i === a.p ? a.o : 0, i === b.p ? b.o : Infinity).filter((r) => r.text);
    for (const r of runs) { any = true; if (value === undefined ? !r[key] : !same(r[key], value)) return false; }
  }
  return any;
}

/** Set paragraph attributes on paragraphs pa..pb (undefined removes). */
export function setParas(d: RichDoc, pa: number, pb: number, patch: Partial<Omit<Para, 'runs'>>): RichDoc {
  const [lo, hi] = pa <= pb ? [pa, pb] : [pb, pa];
  return withParas(d, d.paras.map((p, i) => {
    if (i < lo || i > hi) return p;
    const n: Para = { ...p, ...patch };
    for (const k of Object.keys(n) as (keyof Para)[]) if (n[k] === undefined) delete n[k];
    if (n.list !== 'check') delete n.checked;
    if (!n.indent) delete n.indent;
    return n;
  }));
}

export function indentParas(d: RichDoc, pa: number, pb: number, delta: number): RichDoc {
  const [lo, hi] = pa <= pb ? [pa, pb] : [pb, pa];
  let out = d;
  for (let i = lo; i <= hi; i++) out = setParas(out, i, i, { indent: Math.max(0, Math.min(MAX_INDENT, (d.paras[i].indent ?? 0) + delta)) });
  return out;
}

export const toggleCheck = (d: RichDoc, p: number): RichDoc =>
  d.paras[p]?.list === 'check' ? setParas(d, p, p, { checked: !d.paras[p].checked || undefined }) : d;

const BULLETS = ['•', '◦', '▪'];
const alpha = (n: number) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s; return s; };

/** Marker text per paragraph: bullets by level, numbers renumbered per indent level ('' for none / checkbox). */
export function markers(d: RichDoc): string[] {
  const counters: number[] = [];
  return d.paras.map((p) => {
    const lvl = p.indent ?? 0;
    if (p.list === 'number') {
      counters[lvl] = (counters[lvl] ?? 0) + 1;
      counters.length = lvl + 1;
      const n = counters[lvl];
      return `${lvl % 2 === 1 ? alpha(n) : n}.`;
    }
    counters.length = Math.min(counters.length, lvl); // anything else restarts numbering at its level and deeper
    return p.list === 'bullet' ? BULLETS[lvl % BULLETS.length] : '';
  });
}

/** Copy of [a, b) as paragraphs (for the clipboard). */
export function sliceDoc(d: RichDoc, a0: Pos, b0: Pos): Para[] {
  const [a, b] = ordered(a0, b0);
  const out: Para[] = [];
  for (let i = a.p; i <= b.p; i++) {
    const p = d.paras[i];
    out.push({ ...p, runs: normRuns(sliceRuns(p.runs, i === a.p ? a.o : 0, i === b.p ? b.o : Infinity)) });
  }
  return out;
}

/** Scale every explicit font size (uniform resize). */
export const scaleDoc = (d: RichDoc, k: number): RichDoc =>
  withParas(d, d.paras.map((p) => ({ ...p, runs: p.runs.map((r) => (r.size ? { ...r, size: Math.min(400, Math.max(4, r.size * k)) } : r)) })));

export const docEnd = (d: RichDoc): Pos => ({ p: d.paras.length - 1, o: paraText(d.paras[d.paras.length - 1]).length });
