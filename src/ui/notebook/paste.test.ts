import { describe, expect, it } from 'vitest';
import { docText } from '../../ink/richmodel';
import type { RichDoc } from '../../model/rich';
import { clipHtml, editorTookPaste, pasteInto } from './richdom';

const doc = (...paras: string[]): RichDoc => ({ paras: paras.map((text) => ({ runs: [{ text }] })) });

describe('rich text paste', () => {
  it('inserts plain text once at the caret', () => {
    const r = pasteInto(doc('ab'), { p: 0, o: 1 }, { p: 0, o: 1 }, '', 'XY', null);
    expect(docText(r.doc)).toBe('aXYb');
    expect(r.pos).toEqual({ p: 0, o: 3 });
  });
  it('replaces the selection and splits lines', () => {
    const r = pasteInto(doc('hello', 'world'), { p: 1, o: 0 }, { p: 0, o: 2 }, '', 'X\r\nY', null);
    expect(docText(r.doc)).toBe('heX\nYworld');
  });
  it('uses our own rich fragment once and ignores its plain-text twin', () => {
    const frag = doc('copied').paras;
    const r = pasteInto(doc('[]'), { p: 0, o: 1 }, { p: 0, o: 1 }, clipHtml(frag, 'copied'), 'copied', null);
    expect(docText(r.doc)).toBe('[copied]');
  });
  it('the page handler leaves a paste the editor already took', () => {
    expect(editorTookPaste({ defaultPrevented: true })).toBe(true);
    expect(editorTookPaste({ defaultPrevented: false })).toBe(false);
  });
});
