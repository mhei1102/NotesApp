import { describe, expect, it } from 'vitest';
import { degrees, PDFDocument } from 'pdf-lib';
import { PixelLru } from '../ink/lru';
import { makePage, type Page, type Stroke } from '../model/types';
import { memoryBackend } from '../store/backend';
import { Repo } from '../store/repo';
import { exportPdf } from './export';
import { applyMatrix, pageMatrix, strokeToPdf } from './geometry';
import { fitCanvas, normRotation, pdfPageSize } from './size';

const stroke = (pts: number[], o: Partial<Stroke> = {}): Stroke =>
  ({ type: 'stroke', id: 's', tool: 'pen', color: '#1d1d1f', size: 2, pts, ...o });

describe('PDF page size', () => {
  it('applies /Rotate', () => {
    expect(pdfPageSize([0, 0, 612, 792], 0)).toEqual({ w: 612, h: 792 });
    expect(pdfPageSize([0, 0, 612, 792], 90)).toEqual({ w: 792, h: 612 });
    expect(pdfPageSize([0, 0, 612, 792], 270)).toEqual({ w: 792, h: 612 });
    expect(pdfPageSize([0, 0, 612, 792], 180)).toEqual({ w: 612, h: 792 });
    expect(pdfPageSize([10, 20, 310, 420], -90)).toEqual({ w: 400, h: 300 });
    expect(normRotation(450)).toBe(90);
  });

  it('fits canvases inside the iPad limits', () => {
    expect(fitCanvas(1000, 2000)).toEqual({ w: 1000, h: 2000 });
    expect(fitCanvas(8000, 4000)).toEqual({ w: 4096, h: 2048 });
    const big = fitCanvas(4000, 4000);
    expect(big.w * big.h).toBeLessThanOrEqual(16_000_000);
    expect(big.w).toBe(4000);
    const sq = fitCanvas(4096, 4096);
    expect(sq.w * sq.h).toBeLessThanOrEqual(16_000_000);
    expect(sq.w).toBe(4000);
  });
});

describe('stroke -> PDF path', () => {
  it('flips y on an unrotated page', () => {
    const m = pageMatrix([0, 0, 595, 842], 0, 595);
    expect(applyMatrix(m, 10, 20)).toEqual([10, 822]);
    const paths = strokeToPdf(stroke([10, 20, 0.5, 30, 60, 0.5]), m, false);
    // One run (segment 0) + tail, both at width size·(0.35 + 0.9·0.5) = 1.6.
    expect(paths).toHaveLength(2);
    expect(paths[0].width).toBeCloseTo(1.6);
    expect(paths[0].ops).toEqual([['m', 10, 822], ['l', 20, 802]]);
    expect(paths[1].ops).toEqual([['m', 20, 802], ['l', 30, 782]]);
    expect(paths[0].rgb[0]).toBeCloseTo(0x1d / 255);
  });

  it('maps into rotated source pages', () => {
    // Box 612 x 792 shown rotated: 792 wide, 612 tall.
    const r90 = pageMatrix([0, 0, 612, 792], 90, 792);
    expect(applyMatrix(r90, 0, 0)).toEqual([0, 0]);
    expect(applyMatrix(r90, 100, 50)).toEqual([50, 100]);
    const r270 = pageMatrix([0, 0, 612, 792], 270, 792);
    expect(applyMatrix(r270, 0, 0)).toEqual([612, 792]);
    expect(applyMatrix(r270, 100, 50)).toEqual([562, 692]);
    const r180 = pageMatrix([0, 0, 612, 792], 180, 612);
    expect(applyMatrix(r180, 100, 50)).toEqual([512, 50]);
  });

  it('scales widths with the page and groups equal widths', () => {
    const m = pageMatrix([0, 0, 1190, 1684], 0, 595); // source twice our size
    const pts = [0, 0, 0.5, 10, 0, 0.5, 20, 0, 0.5, 30, 0, 0.5];
    const paths = strokeToPdf(stroke(pts), m, false);
    expect(paths).toHaveLength(2); // segments 0..2 share one width, then the tail
    expect(paths[0].width).toBeCloseTo(3.2);
    expect(paths[0].ops.filter((o) => o[0] === 'm')).toHaveLength(3);
    expect(paths[0].ops[2][0]).toBe('m');
    expect(paths[0].ops[3]).toEqual(['c', expect.closeTo(16.667), 1684, expect.closeTo(23.333), 1684, 30, 1684]);
  });

  it('highlighter is one translucent multiply path (screen on dark paper)', () => {
    const m = pageMatrix([0, 0, 100, 100], 0, 100);
    const h = stroke([0, 0, 1, 10, 10, 1, 20, 0, 1], { tool: 'highlighter', size: 12, color: '#ffd60a' });
    const [p] = strokeToPdf(h, m, false);
    expect(strokeToPdf(h, m, false)).toHaveLength(1);
    expect(p.width).toBe(12);
    expect(p.alpha).toEqual({ a: 0.35, blend: 'Multiply' });
    expect(strokeToPdf(h, m, true)[0].alpha!.blend).toBe('Screen');
    expect(strokeToPdf(stroke([0, 0, 1], { color: '#1d1d1f' }), m, true)[0].rgb[0]).toBeCloseTo(0xf2 / 255);
  });
});

describe('PDF export', () => {
  it('writes a 3-page notebook (one PDF-backed, rotated) and reloads it', async () => {
    const src = await PDFDocument.create();
    src.addPage([300, 400]).setRotation(degrees(90));
    const srcBytes = await src.save();
    const pdfPage: Page = makePage('nb', 400, 300, { template: 'blank', color: 'white', pdf: { assetId: 'a1', pageIndex: 0 } });
    pdfPage.items.push(stroke([10, 10, 0.5, 50, 50, 0.5, 90, 20, 0.5]));
    const a4 = makePage('nb', 595, 842, { template: 'ruled', color: 'white' });
    a4.items.push(stroke([100, 100, 0.7, 200, 150, 0.7]));
    const letterL = makePage('nb', 792, 612, { template: 'dots', color: 'dark' });
    letterL.items.push(stroke([5, 5, 1, 80, 40, 1], { tool: 'highlighter', size: 14, color: '#ffd60a' }));
    const progress: number[] = [];
    const bytes = await exportPdf([pdfPage, a4, letterL], {
      loadAsset: async (id) => (id === 'a1' ? new Blob([srcBytes as BlobPart]) : undefined),
      onProgress: (d) => progress.push(d),
    });
    const back = await PDFDocument.load(bytes);
    expect(back.getPageCount()).toBe(3);
    const [p0, p1, p2] = back.getPages();
    expect(p0.getSize()).toEqual({ width: 300, height: 400 });
    expect(p0.getRotation().angle).toBe(90);
    expect(p1.getSize()).toEqual({ width: 595, height: 842 });
    expect(p2.getSize()).toEqual({ width: 792, height: 612 });
    expect(progress).toEqual([1, 2, 3]);
  });
});

describe('asset reference counting', () => {
  it('keeps an asset while any live page uses it', async () => {
    const repo = new Repo(memoryBackend());
    await repo.saveAsset({ id: 'pdf1', kind: 'pdf', blob: new Blob(['x']), name: 'a.pdf', bytes: 1, createdAt: 0 });
    const paper = { template: 'blank', color: 'white', pdf: { assetId: 'pdf1', pageIndex: 0 } } as const;
    const nb = await repo.createNotebookFromPages({ title: 'A', folderId: null, coverColor: '#000' }, [{ w: 100, h: 100, paper }]);
    const copy = (await repo.duplicateNotebook(nb.id, 'B'))!;
    await repo.trashNotebook(nb.id);
    await repo.deleteNotebookForever(nb.id);
    expect(await repo.asset('pdf1')).toBeDefined(); // the copy still uses it
    await repo.trashNotebook(copy.id);
    await repo.purgeAssets();
    expect(await repo.asset('pdf1')).toBeDefined(); // trashed pages are still live
    await repo.emptyTrash();
    expect(await repo.asset('pdf1')).toBeUndefined();
  });
});

describe('PixelLru', () => {
  it('evicts least recently used entries by pixel budget', () => {
    const released: string[] = [];
    const lru = new PixelLru<string>(100, (v) => released.push(v));
    lru.set('a', 'A', 40);
    lru.set('b', 'B', 40);
    lru.get('a'); // a is now newest
    lru.set('c', 'C', 40);
    expect(released).toEqual(['B']);
    expect(lru.keys()).toEqual(['a', 'c']);
    expect(lru.total).toBe(80);
    lru.set('huge', 'H', 500); // kept even alone over budget
    expect(lru.keys()).toEqual(['huge']);
    expect(released).toEqual(['B', 'A', 'C']);
    lru.clear();
    expect(lru.total).toBe(0);
  });
});
