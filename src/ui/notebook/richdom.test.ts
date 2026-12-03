import { describe, expect, it } from 'vitest';
import { blockStyle, indentWidth, markerWidth } from '../../ink/richlayout';
import type { RichDoc, TextStyle } from '../../ink/types';
import { clipHtml, clipParas, docToHtml, docToNodes, nodesToDoc, type SNode } from './richdom';

const st: TextStyle = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null };
const doc: RichDoc = { paras: [
  { runs: [{ text: 'Bold', b: true }, { text: ' and 中文', color: '#c00', bg: '#fff59d' }], align: 'center' },
  { runs: [{ text: '' }], list: 'bullet', indent: 1 },
  { runs: [{ text: 'done', s: true }], list: 'check', checked: true, lh: 1.5, block: 'h' },
] };
const T = (v: string): SNode => ({ t: 'text', v });
const el = (tag: string, kids: SNode[], extra: Partial<Extract<SNode, { t: 'el' }>> = {}): SNode => ({ t: 'el', tag, kids, ...extra });

describe('editor DOM ⇄ model', () => {
  it('round-trips through the node shape', () => {
    expect(nodesToDoc(docToNodes(doc))).toEqual(doc);
  });

  it('reads what browsers leave behind while typing', () => {
    const nodes: SNode[] = [
      el('div', [el('span', [T('ab')], { r: { b: true } }), T('c')], { a: { list: 'number' } }),
      el('div', [el('div', [T('x\ny')])]),
      el('div', [el('br', [])]),
      T('​tail'),
    ];
    const d = nodesToDoc(nodes);
    expect(d.paras.map((p) => p.runs.map((r) => r.text).join(''))).toEqual(['abc', 'x', 'y', '', 'tail']);
    expect(d.paras[0]).toMatchObject({ list: 'number', runs: [{ text: 'ab', b: true }, { text: 'c' }] });
  });

  it('editor paragraphs use the canvas paddings, marker widths and line heights', () => {
    const f = 2;
    const html = docToHtml(doc, st, { f, color: (c) => c });
    const pads = [...html.matchAll(/padding-left:([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(pads).toEqual(doc.paras.map((p) => (indentWidth(p) + markerWidth(p, blockStyle(st, p))) * f));
    expect([...html.matchAll(/line-height:([\d.]+)/g)].map((m) => Number(m[1]))).toEqual([1.3, 1.3, 1.5]);
    expect(html).toContain('class="rp l-check done"');
    // quoted font names stay inside the style attribute
    expect([...html.matchAll(/style="([^"]*)"/g)].every((m) => m[1].includes('color:'))).toBe(true);
    expect(html).toContain('data-m="◦"');
  });

  it('copies styled fragments only between boxes of this app', () => {
    const html = clipHtml(doc.paras.slice(0, 1), 'Bold and 中文');
    expect(clipParas(html)).toEqual(doc.paras.slice(0, 1));
    expect(clipParas('<b>Bold</b> from a web page')).toBeNull();
  });
});
