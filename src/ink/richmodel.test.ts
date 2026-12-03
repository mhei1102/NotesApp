import { describe, expect, it } from 'vitest';
import {
  applyStyle, backspaceAtStart, deleteRange, docText, indentParas, insertDoc, insertText, markers, plainDoc, rangeHas,
  scaleDoc, setParas, sliceDoc, splitPara, styleAt, toggleCheck,
} from './richmodel';
import type { RichDoc } from './types';

const P = (p: number, o: number) => ({ p, o });

describe('rich text model', () => {
  it('styles a range, splitting and merging runs', () => {
    let d = plainDoc('hello world');
    d = applyStyle(d, P(0, 0), P(0, 5), { b: true });
    expect(d.paras[0].runs).toEqual([{ text: 'hello', b: true }, { text: ' world' }]);
    expect(rangeHas(d, P(0, 0), P(0, 5), 'b')).toBe(true);
    expect(rangeHas(d, P(0, 0), P(0, 7), 'b')).toBe(false);
    d = applyStyle(d, P(0, 5), P(0, 11), { b: true });
    expect(d.paras[0].runs).toEqual([{ text: 'hello world', b: true }]);
    d = applyStyle(d, P(0, 0), P(0, 11), { b: undefined, color: '#c00' });
    expect(d.paras[0].runs).toEqual([{ text: 'hello world', color: '#c00' }]);
  });

  it('inserts with the style at the caret, deletes across paragraphs', () => {
    let d = applyStyle(plainDoc('ab\ncd'), P(0, 0), P(0, 2), { i: true });
    expect(styleAt(d, P(0, 1))).toEqual({ i: true });
    d = insertText(d, P(0, 2), 'X').doc;
    expect(d.paras[0].runs).toEqual([{ text: 'abX', i: true }]);
    const r = deleteRange(d, P(0, 1), P(1, 1));
    expect(docText(r.doc)).toBe('ad');
    expect(r.pos).toEqual(P(0, 1));
  });

  it('Enter continues a list; Enter on an empty item ends it; a heading continues as body', () => {
    let d: RichDoc = setParas(plainDoc('one'), 0, 0, { list: 'number' });
    d = splitPara(d, P(0, 3)).doc;
    expect(d.paras.map((p) => p.list)).toEqual(['number', 'number']);
    d = splitPara(d, P(1, 0)).doc; // empty item
    expect(d.paras).toHaveLength(2);
    expect(d.paras[1].list).toBeUndefined();
    const h = splitPara(setParas(plainDoc('Title'), 0, 0, { block: 'h' }), P(0, 5)).doc;
    expect(h.paras.map((p) => p.block)).toEqual(['h', undefined]);
  });

  it('Backspace at a paragraph start drops the list, then the indent, then joins', () => {
    let d: RichDoc = { paras: [{ runs: [{ text: 'a' }] }, { runs: [{ text: 'b' }], list: 'bullet', indent: 1 }] };
    d = backspaceAtStart(d, 1)!.doc;
    expect(d.paras[1]).toMatchObject({ indent: 1 });
    expect(d.paras[1].list).toBeUndefined();
    d = backspaceAtStart(d, 1)!.doc;
    expect(d.paras[1].indent ?? 0).toBe(0);
    d = backspaceAtStart(d, 1)!.doc;
    expect(docText(d)).toBe('ab');
  });

  it('indents within 0..4 and renumbers per level', () => {
    let d: RichDoc = { paras: ['a', 'b', 'c', 'd', 'e'].map((t) => ({ runs: [{ text: t }], list: 'number' as const })) };
    d = indentParas(d, 1, 2, 1);
    expect(markers(d)).toEqual(['1.', 'a.', 'b.', '2.', '3.']);
    d = indentParas(d, 1, 1, 9);
    expect(d.paras[1].indent).toBe(4);
    d = setParas(d, 3, 3, { list: undefined });
    expect(markers(d)).toEqual(['1.', '1.', 'a.', '', '1.']); // level 4 counts on its own; a plain paragraph restarts level 0
    expect(markers({ paras: [0, 1, 2].map((i) => ({ runs: [{ text: '' }], list: 'bullet' as const, indent: i })) })).toEqual(['•', '◦', '▪']);
  });

  it('toggles checkboxes, slices and pastes fragments, scales sizes', () => {
    let d: RichDoc = { paras: [{ runs: [{ text: 'task' }], list: 'check' }] };
    d = toggleCheck(d, 0);
    expect(d.paras[0].checked).toBe(true);
    expect(toggleCheck(d, 0).paras[0].checked).toBeFalsy();
    const src = applyStyle(plainDoc('red\nblue'), P(0, 0), P(1, 4), { color: '#c00' });
    const frag = sliceDoc(src, P(0, 1), P(1, 2));
    expect(frag.map((p) => p.runs.map((r) => r.text).join(''))).toEqual(['ed', 'bl']);
    const r = insertDoc(plainDoc('XY'), P(0, 1), frag);
    expect(docText(r.doc)).toBe('Xed\nblY');
    expect(r.pos).toEqual(P(1, 2));
    expect(scaleDoc({ paras: [{ runs: [{ text: 'a', size: 20 }, { text: 'b' }] }] }, 2).paras[0].runs).toEqual([{ text: 'a', size: 40 }, { text: 'b' }]);
  });
});
