/**
 * Pure text wrapping shared by the canvas renderer, hit tests, thumbnails and export. Width is
 * measured through a callback so tests (and the browser) supply their own metrics.
 * Rules match the editing <textarea> (white-space: pre-wrap; overflow-wrap: anywhere):
 * Latin wraps per word, CJK per character, explicit `\n` always breaks, an over-long word breaks
 * per character, trailing spaces hang (never counted for alignment).
 */
import type { TextAlign, TextStyle } from './types';

export type Measure = (text: string, style: TextStyle) => number;

/** Inner padding of a text box, page units. */
export const TEXT_PAD = 4;
export const LINE_HEIGHT = 1.3;
export const MIN_TEXT_W = 24;

export const FONT_STACKS: Record<TextStyle['font'], string> = {
  sans: '-apple-system, "PingFang HK", "Helvetica Neue", sans-serif',
  serif: '"Songti TC", Georgia, serif',
  mono: 'ui-monospace, Menlo, monospace',
};

/** CSS/canvas font shorthand at `px`. */
export const fontCss = (st: TextStyle, px = st.fontSize) =>
  `${st.italic ? 'italic ' : ''}${st.bold ? 'bold ' : ''}${px}px ${FONT_STACKS[st.font]}`;

const CJK = /[⺀-⿿　-〿぀-ヿ㄀-ㄯ㆐-ㇿ㐀-䶿一-鿿가-힯豈-﫿︰-﹏＀-￯\u{20000}-\u{3FFFF}]/u;
/** May not start a line (sticks to the character before). */
const CLOSING = /[、。，．：；？！〉》」』】）〕〗’”)\].,;:!?%]/u;
/** May not end a line (sticks to the character after). */
const OPENING = /[〈《「『【（〔〖‘“]/u;

/** Break units of one paragraph: a word (+ its trailing spaces) or one CJK character (+ closing marks). */
export function tokenize(par: string): string[] {
  const out: string[] = [];
  let cur = '';
  let open = '';
  const flush = () => { if (cur) { out.push(cur); cur = ''; } };
  for (const ch of par) {
    if (ch === ' ' || ch === '\t') { cur += ch; continue; }
    const endsInSpace = /[ \t]$/.test(cur);
    if (CLOSING.test(ch) && cur && !endsInSpace) { cur += ch; continue; }
    if (OPENING.test(ch)) { flush(); open += ch; continue; }
    if (CJK.test(ch)) { flush(); cur = open + ch; open = ''; continue; }
    // Latin-like character: continues a Latin word, otherwise starts one.
    if (cur && !endsInSpace && !CJK.test([...cur].pop()!)) cur += ch;
    else { flush(); cur = open + ch; open = ''; }
  }
  if (open) cur += open;
  flush();
  return out;
}

/** Wrap `text` to `maxW` (page units). Returns the line strings (trailing spaces kept). */
export function wrapLines(text: string, maxW: number, style: TextStyle, measure: Measure): string[] {
  const width = (s: string) => measure(s.replace(/[ \t]+$/, ''), style);
  const lines: string[] = [];
  for (const par of text.split('\n')) {
    let line = '';
    const place = (tok: string) => {
      if (width(tok) <= maxW) { line = tok; return; }
      for (const ch of tok) { // over-long word: break anywhere
        if (line && width(line + ch) > maxW) { lines.push(line); line = ''; }
        line += ch;
      }
    };
    for (const tok of tokenize(par)) {
      if (!line) place(tok);
      else if (width(line + tok) <= maxW) line += tok;
      else { lines.push(line); line = ''; place(tok); }
    }
    lines.push(line);
  }
  return lines;
}

export interface TextLine { text: string; /** x offset of the line inside the box. */ x: number; width: number }
export interface TextLayout { lines: TextLine[]; lineHeight: number; height: number }

export function alignOffset(align: TextAlign, inner: number, w: number): number {
  return align === 'left' ? 0 : align === 'center' ? (inner - w) / 2 : inner - w;
}

/** Lines, offsets and total box height for a box of width `w`. */
export function layoutText(st: TextStyle & { text: string; w: number }, measure: Measure): TextLayout {
  const inner = Math.max(1, st.w - 2 * TEXT_PAD);
  const lineHeight = st.fontSize * LINE_HEIGHT;
  const lines = wrapLines(st.text, inner, st, measure).map((text) => {
    const width = measure(text.replace(/[ \t]+$/, ''), st);
    return { text, width, x: TEXT_PAD + alignOffset(st.align, inner, width) };
  });
  return { lines, lineHeight, height: lines.length * lineHeight + 2 * TEXT_PAD };
}
