import { describe, expect, it } from 'vitest';
import { makePage, type Page, type TextItem, type TextMarkItem } from '../model/types';
import { exportPdf } from './export';
import { lineMatrix, utf16Hex } from './exportB11';

async function pdfjs() {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return lib;
}

const text = (id: string, s: string, y: number, o: Partial<TextItem> = {}): TextItem => ({
  type: 'text', id, x: 40, y, w: 400, rotation: 0, text: s, font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: null, ...o,
});

function pages(): Page[] {
  const a = makePage('nb', 600, 800, { template: 'blank', color: 'white' });
  const b = makePage('nb', 600, 800, { template: 'blank', color: 'white' });
  a.items = [
    text('t1', 'Hello PDF world', 60, { link: { kind: 'url', url: 'https://example.com/x' } }),
    text('t2', '手寫筆記軟件示範', 120),
    text('t3', 'go to page two', 180, { link: { kind: 'page', notebookId: 'nb', pageId: b.id } }),
    { type: 'textmark', id: 'm1', kind: 'highlight', color: '#f7d64a', rects: [{ x: 40, y: 300, w: 120, h: 18 }], text: 'marked' } as TextMarkItem,
    text('t4', 'bad link', 240, { link: { kind: 'url', url: 'javascript:alert(1)' } }),
  ];
  return [a, b];
}

describe('PDF export extras', () => {
  it('writes selectable Latin and Chinese text, links and marks', async () => {
    const ps = pages();
    const bytes = await exportPdf(ps, { loadAsset: async () => undefined });
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes, useSystemFonts: false }).promise;
    const p1 = await doc.getPage(1);
    const tc = await p1.getTextContent();
    const all = (tc.items as { str?: string }[]).map((i) => i.str ?? '').join('');
    expect(all).toContain('Hello PDF world');
    expect(all).toContain('手寫筆記軟件示範');
    const annots = (await p1.getAnnotations()) as { subtype: string; url?: string; dest?: unknown }[];
    const ls = annots.filter((a) => a.subtype === 'Link');
    expect(ls.some((a) => a.url === 'https://example.com/x')).toBe(true);
    expect(ls.some((a) => Array.isArray(a.dest))).toBe(true);
    expect(ls.length).toBe(2); // javascript: dropped
    const dest = ls.find((a) => Array.isArray(a.dest))!.dest as unknown[];
    expect(await doc.getPageIndex(dest[0] as never)).toBe(1);
  });

  it('drops page links whose target is not exported', async () => {
    const ps = pages();
    const bytes = await exportPdf([ps[0]], { loadAsset: async () => undefined });
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes }).promise;
    const annots = (await (await doc.getPage(1)).getAnnotations()) as { subtype: string }[];
    expect(annots.filter((a) => a.subtype === 'Link').length).toBe(1);
  });

  it('exports a tall dotted page (whiteboard crop) without overflowing the stack', async () => {
    const p = makePage('nb', 582, 2782, { template: 'dots', color: 'white' });
    const bytes = await exportPdf([p], { loadAsset: async () => undefined });
    const doc = await (await pdfjs()).getDocument({ data: bytes }).promise;
    const vp = (await doc.getPage(1)).getViewport({ scale: 1 });
    expect([Math.round(vp.width), Math.round(vp.height)]).toEqual([582, 2782]);
  });

  it('helpers', () => {
    expect(utf16Hex('A')).toBe('0041');
    expect(utf16Hex('😀')).toBe('D83DDE00');
    const m = lineMatrix([1, 0, 0, -1, 0, 800], 10, 20, 100, 10, 12);
    expect(m.map((v) => v + 0)).toEqual([10, 0, 0, 12, 10, 780]);
  });
});
