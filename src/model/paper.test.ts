import { describe, expect, it } from 'vitest';
import {
  applyPaperChoice, COVER_DESIGNS, coverDesignOf, customOf, fitPage, PAGE_SIZES, pageSize, PAPER_COLORS, SIZE_IDS,
  sizeIdOf, TEMPLATE_GROUPS, TEMPLATES, type CustomTemplate,
} from './paper';

describe('page sizes', () => {
  it('portrait table in points', () => {
    expect(PAGE_SIZES).toEqual({
      a3: { w: 842, h: 1191 }, a4: { w: 595, h: 842 }, a5: { w: 420, h: 595 }, letter: { w: 612, h: 792 }, tablet: { w: 768, h: 1024 },
    });
    expect(PAGE_SIZES.tablet.w / PAGE_SIZES.tablet.h).toBeCloseTo(3 / 4);
  });
  it('landscape swaps sides and sizeIdOf finds both orientations', () => {
    for (const id of SIZE_IDS) {
      const p = pageSize(id), l = pageSize(id, true);
      expect(p.w).toBeLessThan(p.h);
      expect(l).toEqual({ w: p.h, h: p.w });
      expect(sizeIdOf(p.w, p.h)).toEqual({ id, landscape: false });
      expect(sizeIdOf(l.w, l.h)).toEqual({ id, landscape: true });
    }
    expect(sizeIdOf(700, 700)).toBeNull();
  });
  it('image pages keep the image aspect within A4 in its orientation', () => {
    expect(fitPage(1200, 1600)).toEqual({ w: 595, h: 793 });
    const l = fitPage(4000, 1000);
    expect(l.w).toBe(842);
    expect(Math.abs(l.h - 842 / 4)).toBeLessThanOrEqual(0.5);
    const tall = fitPage(500, 2000);
    expect(tall.h).toBe(842);
  });
});

describe('templates and paper choice', () => {
  it('every template sits in exactly one group; flashcard id is stable', () => {
    const all = Object.values(TEMPLATE_GROUPS).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(TEMPLATES).toHaveLength(19);
    expect(TEMPLATES).toContain('flashcard');
    expect(PAPER_COLORS).toEqual(['white', 'cream', 'grey', 'green', 'blue', 'pink', 'dark']);
  });
  const tpl: CustomTemplate = { id: 't', name: 'Form', assetId: 'a1', kind: 'pdf', pageIndex: 2, w: 595, h: 842 };
  it('built-in keeps a PDF background, custom replaces it, removeBg drops it', () => {
    const pdfPaper = { template: 'blank', color: 'white', pdf: { assetId: 'x', pageIndex: 0 }, rotation: 90 } as const;
    expect(applyPaperChoice(pdfPaper, { kind: 'builtin', template: 'grid', color: 'cream' }))
      .toEqual({ template: 'grid', color: 'cream', pdf: { assetId: 'x', pageIndex: 0 }, rotation: 90 });
    expect(applyPaperChoice(pdfPaper, { kind: 'custom', tpl, color: 'white' }))
      .toEqual({ template: 'blank', color: 'white', pdf: { assetId: 'a1', pageIndex: 2 } });
    expect(applyPaperChoice(pdfPaper, { kind: 'removeBg' })).toEqual({ template: 'blank', color: 'white' });
    expect(applyPaperChoice({ template: 'ruled', color: 'white', rotation: 90 }, { kind: 'builtin', template: 'dots', color: 'white' }))
      .toEqual({ template: 'dots', color: 'white' });
    const img = applyPaperChoice({ template: 'ruled', color: 'white' }, { kind: 'custom', tpl: { ...tpl, kind: 'image' }, color: 'white' });
    expect(img.image).toEqual({ assetId: 'a1' });
    expect(customOf({ template: 'blank', color: 'white', pdf: { assetId: 'a1', pageIndex: 2 } }, [tpl])).toBe(tpl);
    expect(customOf({ template: 'blank', color: 'white', pdf: { assetId: 'a1', pageIndex: 1 } }, [tpl])).toBeUndefined();
  });
});

describe('covers', () => {
  it('has at least 8 designs; unknown or missing ids fall back to plain', () => {
    expect(COVER_DESIGNS.length).toBeGreaterThanOrEqual(8);
    expect(coverDesignOf('halftone')).toBe('halftone');
    expect(coverDesignOf('nope')).toBe('plain');
    expect(coverDesignOf(undefined)).toBe('plain');
  });
});
