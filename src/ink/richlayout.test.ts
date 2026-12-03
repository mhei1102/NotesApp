import { describe, expect, it } from 'vitest';
import { checkboxAt, INDENT_STEP, layoutRich, type Metrics } from './richlayout';
import { plainDoc } from './richmodel';
import { layoutText, TEXT_PAD, type Measure } from './textlayout';
import type { RichDoc, TextStyle } from './types';

/** Fixed metrics: Latin 10 per char at size 16 (scaled by size), CJK 20; ascent 0.8, descent 0.2. */
const measure: Measure = (t, st) => [...t].reduce((n, ch) => n + (/[　-鿿＀-￯]/u.test(ch) ? 20 : 10), 0) * (st.fontSize / 16);
const metrics: Metrics = (st) => ({ asc: st.fontSize * 0.8, desc: st.fontSize * 0.2 });
const st: TextStyle = { font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null };
const lineText = (l: ReturnType<typeof layoutRich>, text: string) => l.lines.map((x) => text.split('\n')[x.para].slice(x.start, x.end));

describe('rich layout', () => {
  it('a plain box laid out as rich text matches the old layout exactly', () => {
    for (const [text, w, align] of [
      ['The rotator CUFF has 4 muscles\n肩袖肌群 supraspinatus', 120, 'left'],
      ['ACL撕裂 test\n\nend', 70, 'center'],
      ['abcdefghijklmnop', 48, 'right'],
    ] as const) {
      const old = layoutText({ ...st, align, text, w }, measure);
      const rich = layoutRich({ ...st, align }, plainDoc(text), w, TEXT_PAD, measure, metrics);
      expect(lineText(rich, text)).toEqual(old.lines.map((l) => l.text));
      expect(rich.lines.map((l) => l.x)).toEqual(old.lines.map((l) => l.x));
      expect(rich.lines.map((l) => l.y)).toEqual(old.lines.map((_, i) => TEXT_PAD + i * old.lineHeight));
      expect(rich.height).toBeCloseTo(old.height, 9);
    }
  });

  it('wraps mixed CJK and Latin across styled runs; bigger runs make taller lines', () => {
    const d: RichDoc = { paras: [{ runs: [{ text: 'ACL' }, { text: '撕裂', size: 32 }, { text: ' test' }] }] };
    const l = layoutRich(st, d, 2 * TEXT_PAD + 80, TEXT_PAD, measure, metrics);
    // ACL = 30, 撕 = 40 at size 32 → 'ACL撕' = 70; '裂 test' = 90 > 80.
    expect(lineText(l, 'ACL撕裂 test')).toEqual(['ACL撕', '裂 ', 'test']);
    expect(l.lines[0].h).toBeCloseTo(32 * 1.3);
    expect(l.lines[2].h).toBeCloseTo(16 * 1.3);
    expect(l.lines[0].frags.map((f) => f.w)).toEqual([30, 40]);
  });

  it('places markers in a gutter after the indent; checkbox hits use that box', () => {
    const d: RichDoc = { paras: [
      { runs: [{ text: 'item' }], list: 'number' },
      { runs: [{ text: 'sub' }], list: 'bullet', indent: 2 },
      { runs: [{ text: 'todo' }], list: 'check' },
    ] };
    const l = layoutRich(st, d, 300, TEXT_PAD, measure, metrics);
    const gutter = 16 * 1.5;
    expect(l.lines[0].x).toBe(TEXT_PAD + gutter);
    expect(l.lines[1].x).toBe(TEXT_PAD + 2 * INDENT_STEP + gutter);
    expect(l.paras.map((p) => p.marker)).toEqual(['1.', '▪', '']);
    expect(l.paras[1].mx).toBe(TEXT_PAD + 2 * INDENT_STEP);
    const box = l.paras[2].box!;
    expect(checkboxAt(l, box.x + box.w / 2, box.y + box.h / 2)).toBe(2);
    expect(checkboxAt(l, box.x + 60, box.y)).toBe(-1);
    expect(checkboxAt(l, l.paras[0].mx + 2, l.paras[0].base - 4)).toBe(-1); // numbers are not checkboxes
  });

  it('line height and block styles change line boxes', () => {
    const d: RichDoc = { paras: [{ runs: [{ text: 'Head' }], block: 'title' }, { runs: [{ text: 'body' }], lh: 2 }] };
    const l = layoutRich(st, d, 300, TEXT_PAD, measure, metrics);
    expect(l.lines[0].h).toBeCloseTo(Math.round(16 * 1.8) * 1.3);
    expect(l.lines[0].frags[0].st.bold).toBe(true);
    expect(l.lines[1].h).toBeCloseTo(32);
  });
});
