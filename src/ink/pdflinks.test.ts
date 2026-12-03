import { describe, expect, it } from 'vitest';
import type { PdfPageText } from '../search/pdfrects';
import { pdfPageLinks } from './pdflinks';
import type { Page } from './types';
import type { Rotation } from '../model/types';

const text = (rotate = 0): PdfPageText => ({
  text: '', items: [], view: [0, 0, 200, 100], rotate,
  links: [{ r: [10, 80, 50, 90], url: 'https://a.example/' }, { r: [0, 0, 20, 10], page: 1 }, { r: [0, 0, 1, 1], url: 'javascript:x' }, { r: [0, 0, 1, 1], page: 9 }],
});
const page = (id: string, pageIndex: number, w: number, h: number, rotation?: Rotation): Page =>
  ({ id, notebookId: 'n', w, h, paper: { template: 'blank', color: 'white', pdf: { assetId: 'A', pageIndex }, ...(rotation ? { rotation } : {}) }, items: [], updatedAt: 0 });

describe('PDF link areas', () => {
  it('maps rects (y flipped) and resolves page targets by asset + index', () => {
    const p0 = page('p0', 0, 200, 100), p1 = page('p1', 1, 200, 100);
    const out = pdfPageLinks(text(), p0, [p1, p0]);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ rect: { x: 10, y: 10, w: 40, h: 10 }, link: { kind: 'url', url: 'https://a.example/' } });
    expect(out[1].link).toEqual({ kind: 'page', notebookId: 'n', pageId: 'p1' });
  });
  it('drops a target page that was deleted', () => {
    const p0 = page('p0', 0, 200, 100);
    expect(pdfPageLinks(text(), p0, [p0]).map((a) => a.link.kind)).toEqual(['url']);
  });
  it('follows our page rotation', () => {
    const at = (r: Rotation) => pdfPageLinks(text(), page('p', 0, r % 180 ? 100 : 200, r % 180 ? 200 : 100, r), [])[0].rect;
    expect(at(0)).toEqual({ x: 10, y: 10, w: 40, h: 10 });
    expect(at(90)).toEqual({ x: 80, y: 10, w: 10, h: 40 });
    expect(at(180)).toEqual({ x: 150, y: 80, w: 40, h: 10 });
    expect(at(270)).toEqual({ x: 10, y: 150, w: 10, h: 40 });
  });
  it('follows the PDF /Rotate', () => {
    const r = pdfPageLinks(text(90), page('p', 0, 100, 200), [])[0].rect;
    expect(r).toEqual({ x: 80, y: 10, w: 10, h: 40 });
  });
});
