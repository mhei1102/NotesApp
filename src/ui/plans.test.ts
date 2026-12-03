import { describe, expect, it } from 'vitest';
import { groupPdfs, splitFiles, titleOf } from './importPlan';
import { pngName, printCss, scopeIndices, zipName } from './notebook/exportPlan';

describe('export scope', () => {
  it('current, all', () => {
    expect(scopeIndices({ k: 'current' }, 5, 2)).toEqual([2]);
    expect(scopeIndices({ k: 'current' }, 5, 9)).toEqual([4]);
    expect(scopeIndices({ k: 'all' }, 3, 0)).toEqual([0, 1, 2]);
    expect(scopeIndices({ k: 'all' }, 0, 0)).toEqual([]);
  });
  it('range is 1-based, inclusive, clamped, either order', () => {
    expect(scopeIndices({ k: 'range', from: 2, to: 4 }, 10, 0)).toEqual([1, 2, 3]);
    expect(scopeIndices({ k: 'range', from: 4, to: 2 }, 10, 0)).toEqual([1, 2, 3]);
    expect(scopeIndices({ k: 'range', from: 0, to: 99 }, 3, 0)).toEqual([0, 1, 2]);
  });
  it('selected: sorted, unique, in bounds', () => {
    expect(scopeIndices({ k: 'selected', indices: [4, 1, 1, 9, -1] }, 5, 0)).toEqual([1, 4]);
  });
});

describe('export names', () => {
  it('pads page numbers to the page count', () => {
    expect(pngName('Anatomy', 7, 120)).toBe('Anatomy-p007.png');
    expect(pngName('Anatomy', 3, 9)).toBe('Anatomy-p3.png');
    expect(pngName('a/b:c', 1, 10)).toBe('a_b_c-p01.png');
    expect(zipName('Anatomy')).toBe('Anatomy.zip');
  });
  it('print CSS names one @page per distinct size', () => {
    const r = printCss([{ w: 595, h: 842 }, { w: 842, h: 595 }, { w: 595.2, h: 842 }]);
    expect(r.names).toEqual(['np0', 'np1', 'np0']);
    expect(r.css).toContain('@page np0 { size: 595pt 842pt; margin: 0; }');
    expect(r.css).toContain('@page np1 { size: 842pt 595pt; margin: 0; }');
    expect(r.css.startsWith('@page { size: 595pt 842pt')).toBe(true);
  });
});

describe('import grouping', () => {
  const file = (name: string, type = '') => ({ name, type });
  it('splits by type and sorts names naturally', () => {
    const s = splitFiles([file('10.png', 'image/png'), file('b.pdf'), file('2.jpg', 'image/jpeg'), file('notes.txt', 'text/plain'), file('a.PDF')]);
    expect(s.image.map((f) => f.name)).toEqual(['2.jpg', '10.png']);
    expect(s.pdf.map((f) => f.name)).toEqual(['a.PDF', 'b.pdf']);
    expect(s.other.map((f) => f.name)).toEqual(['notes.txt']);
  });
  it('PDFs: one notebook each, or merged in name order', () => {
    const fs = [file('Week 10.pdf'), file('Week 2.pdf'), file('Week 1.pdf')];
    expect(groupPdfs(fs, false).map((g) => g.title)).toEqual(['Week 1', 'Week 2', 'Week 10']);
    const merged = groupPdfs(fs, true);
    expect(merged).toHaveLength(1);
    expect(merged[0].title).toBe('Week 1');
    expect(merged[0].files.map((f) => f.name)).toEqual(['Week 1.pdf', 'Week 2.pdf', 'Week 10.pdf']);
    expect(groupPdfs([file('One.pdf')], true)).toEqual([{ title: 'One', files: [file('One.pdf')] }]);
  });
  it('titles drop the extension only', () => {
    expect(titleOf('Lecture 3.v2.pdf')).toBe('Lecture 3.v2');
    expect(titleOf('noext')).toBe('noext');
  });
});
