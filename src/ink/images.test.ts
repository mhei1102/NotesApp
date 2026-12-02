import { describe, expect, it, vi } from 'vitest';
import { memoryBackend } from '../store/backend';
import { Repo } from '../store/repo';
import { copyItems } from './clipboard';
import { DEFAULT_TOOLS, type Ctx } from './ctx';
import { frameToPage } from './frame';
import { History } from './history';
import { applyCrop, clampCrop, fitLongSide, fullFrame, placeImage } from './imagemath';
import { computeLayout } from './layout';
import { createObjectApi } from './objects';
import type { Scene } from './scene';
import { Selection } from './selection';
import { TextEdit } from './textedit';
import { rotateAbout, scaleAbout, transformItem } from './transform';
import type { ImageItem, Page } from './types';

const fake = new Proxy({ canvas: { width: 1, height: 1 } } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => undefined) }) as unknown as CanvasRenderingContext2D;
const img = (extra: Partial<ImageItem> = {}): ImageItem => ({ type: 'image', id: 'i', assetId: 'img1', x: 100, y: 100, w: 200, h: 100, rotation: 0, crop: null, ...extra });
const page = (id: string, items: ImageItem[] = []): Page => ({ id, notebookId: 'n', w: 595, h: 842, paper: { template: 'blank', color: 'white' }, items, updatedAt: 0 });

function setup(pages: Page[], assetExists?: (id: string) => Promise<boolean>) {
  const history = new History(pages);
  const s = { base: fake, live: fake, pages: history.pages, layout: computeLayout(pages), view: { scale: 1, tx: 400, ty: 0 }, dpr: 1, width: 800, height: 600, hideIds: null, hidePage: -1, editId: null } as unknown as Scene;
  const notices: string[] = [];
  const c: Ctx = { s, history, liveEl: {} as HTMLCanvasElement, sel: null as unknown as Selection, changed: () => {}, scheduleRender: () => {}, renderRegion: () => {}, renderNow: () => {}, pen: () => ({ ...DEFAULT_TOOLS, tool: 'lasso', color: '#000', size: 2 }), assetExists, notice: (k) => notices.push(k) };
  c.sel = new Selection(c);
  const useLasso = vi.fn();
  const api = createObjectApi({ s, history, sel: c.sel, text: new TextEdit(c), changed: () => {}, scheduleRender: () => {}, pageIndex: () => 0, busy: () => false, useLasso, pan: () => {}, viewFns: new Set(), textStyle: { current: {} as never } });
  return { history, sel: c.sel, api, useLasso, notices, items: (i = 0) => history.pages[i].items };
}

describe('image maths', () => {
  it('downscales so the long side is at most 2400 px, never upscales', () => {
    expect(fitLongSide(4032, 3024)).toEqual({ w: 2400, h: 1800 });
    expect(fitLongSide(1000, 3000)).toEqual({ w: 800, h: 2400 });
    expect(fitLongSide(640, 480)).toEqual({ w: 640, h: 480 });
  });
  it('places at most 60% of the page width, centred in the visible part', () => {
    const b = placeImage({ w: 595, h: 842 }, { x0: 0, y0: 300, x1: 595, y1: 700 }, { w: 2400, h: 1200 });
    expect(b.w).toBeCloseTo(357);
    expect(b.h).toBeCloseTo(178.5);
    expect(b.x + b.w / 2).toBeCloseTo(297.5);
    expect(b.y + b.h / 2).toBeCloseTo(500);
    const tall = placeImage({ w: 595, h: 842 }, { x0: 0, y0: 0, x1: 595, y1: 200 }, { w: 1000, h: 2000 });
    expect(tall.h).toBeCloseTo(180); // 90% of the visible height
    const small = placeImage({ w: 595, h: 842 }, null, { w: 100, h: 80 });
    expect(small.w).toBe(50); // natural size: 0.5 units per px
  });
  it('cropping keeps the visible part where it was', () => {
    const it = img({ rotation: 0.7 });
    const c = applyCrop(it, { x: 0.25, y: 0.5, w: 0.5, h: 0.5 });
    expect(c.w).toBeCloseTo(100);
    expect(c.h).toBeCloseTo(50);
    // The source pixel at fraction (0.25, 0.5) stays at the same page point.
    const before = frameToPage(it, 0.25 * 200, 0.5 * 100);
    const after = frameToPage(c, 0, 0);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
    // Re-cropping from a crop works on the whole source; back to full clears it.
    const full = applyCrop(c, { x: 0, y: 0, w: 1, h: 1 });
    expect(full.crop).toBeNull();
    expect(full.x).toBeCloseTo(it.x);
    expect(full.y).toBeCloseTo(it.y);
    expect(full.w).toBeCloseTo(200);
    expect(fullFrame(c)).toMatchObject({ fw: 200, fh: 100 });
    expect(clampCrop({ x: 0.9, y: -1, w: 0.5, h: 0 })).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.02 });
  });
  it('transforms with rotation and keeps the aspect on corner scale', () => {
    const r = transformItem(img(), rotateAbout(200, 150, Math.PI / 2));
    expect(r.rotation).toBeCloseTo(Math.PI / 2);
    expect([r.w, r.h]).toEqual([200, 100]);
    expect(r.x).toBeCloseTo(250); // top-left corner turned about the centre
    expect(r.y).toBeCloseTo(50);
    const s = transformItem(r, scaleAbout(0, 0, 1.5, 1.5));
    expect(s.w).toBeCloseTo(300);
    expect(s.h).toBeCloseTo(150);
    expect(s.rotation).toBeCloseTo(Math.PI / 2);
  });
});

describe('image history and assets', () => {
  it('insert, crop and delete are single undo steps', () => {
    const { api, history, items, sel, useLasso } = setup([page('p1')]);
    api.insertImages([{ assetId: 'img1', w: 800, h: 600 }, { assetId: 'img2', w: 100, h: 100 }]);
    expect(items()).toHaveLength(2);
    expect(useLasso).toHaveBeenCalled();
    expect(sel.ids.size).toBe(2);
    const id = items()[0].id;
    api.cropImage(id, { x: 0, y: 0, w: 0.5, h: 1 });
    expect((items()[0] as ImageItem).crop).toEqual({ x: 0, y: 0, w: 0.5, h: 1 });
    history.undo();
    expect((items()[0] as ImageItem).crop).toBeNull();
    sel.set('p1', [id]);
    sel.remove();
    expect(items()).toHaveLength(1);
    history.undo();
    expect(items()).toHaveLength(2);
    history.undo();
    expect(items()).toHaveLength(0);
  });
  it('duplicate and copy-paste share the asset; a purged asset is skipped on paste', async () => {
    const exists = new Set(['img1']);
    const { sel, items, notices } = setup([page('p1', [img()]), page('p2')], async (id) => exists.has(id));
    sel.set('p1', ['i']);
    sel.duplicate();
    expect(items().map((it) => (it as ImageItem).assetId)).toEqual(['img1', 'img1']);
    copyItems([img()]);
    sel.paste(1, 300, 300);
    await new Promise((r) => setTimeout(r, 0));
    expect((items(1)[0] as ImageItem).assetId).toBe('img1');
    exists.clear();
    sel.paste(1, 300, 300);
    await new Promise((r) => setTimeout(r, 0));
    expect(items(1)).toHaveLength(1);
    expect(notices).toEqual(['missingImage']);
  });
  it('keeps an image asset while any live page references it', async () => {
    const repo = new Repo(memoryBackend());
    await repo.saveAsset({ id: 'img1', kind: 'image', blob: new Blob(['x']), name: 'a.jpg', bytes: 1, createdAt: 0 });
    await repo.saveAsset({ id: 'orphan', kind: 'image', blob: new Blob(['y']), name: 'b.jpg', bytes: 1, createdAt: 0 });
    const nb = await repo.createNotebook({ title: 'A', folderId: null, w: 595, h: 842, paper: { template: 'blank', color: 'white' }, coverColor: '#000' });
    const [p] = await repo.pages(nb);
    p.items = [img()];
    await repo.savePages([p]);
    const copy = (await repo.duplicateNotebook(nb.id, 'B'))!;
    expect(await repo.purgeAssets()).toEqual(['orphan']);
    await repo.trashNotebook(nb.id);
    await repo.deleteNotebookForever(nb.id);
    expect(await repo.hasAsset('img1')).toBe(true); // the copy still uses it
    await repo.trashNotebook(copy.id);
    await repo.emptyTrash();
    expect(await repo.hasAsset('img1')).toBe(false);
  });
});
