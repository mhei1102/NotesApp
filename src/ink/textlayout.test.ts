import { describe, expect, it } from 'vitest';
import { alignOffset, layoutText, TEXT_PAD, tokenize, wrapLines, type Measure } from './textlayout';
import type { TextStyle } from './types';

/** Fake metrics: Latin 10 units per char, CJK 20. */
const measure: Measure = (t) => [...t].reduce((n, ch) => n + (/[　-鿿＀-￯]/u.test(ch) ? 20 : 10), 0);
const st: TextStyle = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null };
const wrap = (t: string, w: number) => wrapLines(t, w, st, measure);

describe('text wrapping', () => {
  it('wraps Latin per word, keeping trailing spaces on the line', () => {
    expect(wrap('hello big world', 100)).toEqual(['hello big ', 'world']);
    expect(wrap('aa bb', 50)).toEqual(['aa bb']);
  });
  it('wraps CJK per character', () => {
    expect(wrap('手寫筆記軟件', 60)).toEqual(['手寫筆', '記軟件']);
  });
  it('keeps closing punctuation off the start of a line', () => {
    expect(wrap('物理治，療', 60)).toEqual(['物理', '治，療']);
  });
  it('mixes Latin words and CJK characters', () => {
    expect(tokenize('ACL撕裂 test')).toEqual(['ACL', '撕', '裂 ', 'test']);
    expect(wrap('ACL撕裂 test', 80)).toEqual(['ACL撕裂 ', 'test']);
    expect(wrap('ACL撕裂 test', 60)).toEqual(['ACL撕', '裂 ', 'test']);
  });
  it('breaks on explicit newlines, including empty lines', () => {
    expect(wrap('a\n\nb', 100)).toEqual(['a', '', 'b']);
    expect(wrap('', 100)).toEqual(['']);
  });
  it('breaks a very long unbroken word per character', () => {
    expect(wrap('abcdefghij', 40)).toEqual(['abcd', 'efgh', 'ij']);
    expect(wrap('x abcdefgh', 40)).toEqual(['x ', 'abcd', 'efgh']);
  });
  it('alignment offsets ignore hanging spaces', () => {
    expect(alignOffset('left', 100, 40)).toBe(0);
    expect(alignOffset('center', 100, 40)).toBe(30);
    expect(alignOffset('right', 100, 40)).toBe(60);
    const l = layoutText({ ...st, align: 'right', text: 'hello big world', w: 100 + 2 * TEXT_PAD }, measure);
    expect(l.lines.map((x) => x.x)).toEqual([TEXT_PAD + 10, TEXT_PAD + 50]); // 'hello big' = 90, 'world' = 50
    expect(l.height).toBeCloseTo(2 * 16 * 1.3 + 2 * TEXT_PAD);
  });
});
