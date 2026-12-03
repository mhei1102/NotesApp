import { describe, expect, it } from 'vitest';
import type { Asset, Folder, Item, Notebook, Page } from '../model/types';
import { memoryBackend, type Backend, type StoreName } from './backend';
import { BackupError, needsBackup, readBackup, restoreBackup, writeBackup } from './backup';

const paper = { template: 'ruled', color: 'white' } as const;
const items: Item[] = [
  { type: 'stroke', id: 's1', tool: 'pen', style: 'ball', color: '#111', size: 2, pts: [1, 2, 0.5, 3, 4, 0.6] },
  { type: 'stroke', id: 's2', tool: 'highlighter', color: '#ff0', size: 12, pts: [0, 0, 0.5, 9, 9, 0.5], alpha: 0.4 },
  { type: 'shape', id: 'sh', shape: 'ellipse', x: 1, y: 2, w: 30, h: 20, rotation: 0.3, color: '#00f', size: 2, fill: '#0f0' },
  { type: 'text', id: 't', x: 10, y: 10, w: 100, rotation: 0, text: '肌肉 Muscle', font: 'sans', fontSize: 16, color: '#000', bold: true, italic: false, align: 'left', bg: null },
  { type: 'image', id: 'im', assetId: 'img1', x: 0, y: 0, w: 50, h: 40, rotation: 0, crop: { x: 0.1, y: 0, w: 0.8, h: 1 } },
  { type: 'tape', id: 'tp', pts: [0, 0, 100, 0], size: 20, pattern: 'stripes', color: '#f2a65a', revealed: false },
  { type: 'text', id: 'rt', x: 10, y: 60, w: 160, rotation: 0, text: 'A\nb', font: 'sans', fontSize: 16, color: '#000', bold: false, italic: false, align: 'left', bg: '#fff',
    rich: { paras: [{ runs: [{ text: 'A', b: true, color: '#c00' }], list: 'check', checked: true }, { runs: [{ text: 'b' }], indent: 1 }], strikeDone: true },
    box: { border: 'dashed', borderWidth: 2, radius: 6, shadow: true, fillAlpha: 0.6 } },
  { type: 'note', id: 'nt', x: 200, y: 20, w: 170, h: 170, rotation: 0.1, color: '#fde68a', shape: 'square', collapsed: true, text: '便條',
    style: { font: 'sans', fontSize: 16, color: '#1d1d1f', bold: false, italic: false, align: 'left', bg: null },
    ink: [{ type: 'stroke', id: 'ns', tool: 'pen', color: '#111', size: 2, pts: [5, 5, 0.5, 20, 20, 0.5] }] },
  { type: 'table', id: 'tb', x: 20, y: 300, rotation: 0, cols: [80, 90], rows: [24, 24], header: true, banded: true, borderColor: '#8e8e93', borderWidth: 1,
    style: { font: 'sans', fontSize: 14, color: '#000', bold: false, italic: false, align: 'left', bg: null },
    cells: [[{ text: 'Muscle' }, { text: '神經' }], [{ text: 'Deltoid', fill: '#fff3b0' }, { text: 'Axillary', rich: { paras: [{ runs: [{ text: 'Axillary', i: true }] }] } }]] },
];

function library(): { b: Backend; seed: Promise<void> } {
  const b = memoryBackend();
  const f1: Folder = { id: 'f1', name: 'Anatomy', parentId: null, createdAt: 1, updatedAt: 1 };
  const f2: Folder = { id: 'f2', name: 'Sub', parentId: 'f1', createdAt: 1, updatedAt: 2 };
  const n1: Notebook = {
    id: 'n1', title: 'Upper limb', folderId: 'f2', cover: { color: '#c8553d' }, pageIds: ['p1', 'p2'], paper,
    favorite: true, createdAt: 1, updatedAt: 3, outline: [{ id: 'o1', title: 'Shoulder', pageId: 'p2' }],
  };
  const n2: Notebook = { ...n1, id: 'n2', title: 'Gone', folderId: null, pageIds: [], outline: undefined, deletedAt: 4, updatedAt: 4 };
  delete n2.outline;
  const p1: Page = { id: 'p1', notebookId: 'n1', w: 595, h: 842, paper, items, bookmarked: true, bookmarkName: '重點', updatedAt: 3 };
  const p2: Page = { id: 'p2', notebookId: 'n1', w: 612, h: 792, paper: { ...paper, pdf: { assetId: 'pdf1', pageIndex: 0 } }, items: [], updatedAt: 3 };
  const pdf: Asset = { id: 'pdf1', kind: 'pdf', blob: new Blob([new Uint8Array([37, 80, 68, 70, 1, 2, 3])], { type: 'application/pdf' }), name: 'a.pdf', bytes: 7, createdAt: 1 };
  const img: Asset = { id: 'img1', kind: 'image', blob: new Blob([new Uint8Array([137, 80, 78, 71, 9])], { type: 'image/png' }), name: 'b.png', bytes: 5, createdAt: 1 };
  const seed = (async () => {
    await b.putMany('folders', [f1, f2]);
    await b.putMany('notebooks', [n1, n2]);
    await b.putMany('pages', [p1, p2]);
    await b.putMany('assets', [pdf, img]);
  })();
  return { b, seed };
}

async function dump(b: Backend) {
  const out: Record<string, unknown[]> = {};
  for (const s of ['folders', 'notebooks', 'pages', 'assets'] as StoreName[]) {
    const all = await b.getAll<{ id: string; blob?: Blob }>(s);
    out[s] = await Promise.all(all.sort((x, y) => x.id.localeCompare(y.id)).map(async (r) =>
      (r.blob ? { ...r, blob: [r.blob.type, [...new Uint8Array(await r.blob.arrayBuffer())]] } : r)));
  }
  return out;
}

describe('backup', () => {
  it('round-trips a whole library into an empty store', async () => {
    const { b, seed } = library();
    await seed;
    const file = await writeBackup(b, {}, 1000);
    const parsed = await readBackup(file);
    expect(parsed.manifest.counts).toEqual({ folders: 2, notebooks: 2, pages: 2, assets: 2 });
    const empty = memoryBackend();
    const sum = await restoreBackup(empty, parsed);
    expect(sum).toEqual({ added: 8, updated: 0, unchanged: 0, orphans: 0 });
    expect(await dump(empty)).toEqual(await dump(b));
    // restoring again changes nothing
    expect(await restoreBackup(empty, await readBackup(file))).toEqual({ added: 0, updated: 0, unchanged: 8, orphans: 0 });
  });

  it('merges into a diverged store record by record', async () => {
    const { b, seed } = library();
    await seed;
    const file = await writeBackup(b);
    const { b: local, seed: s2 } = library();
    await s2;
    const n1 = (await local.get<Notebook>('notebooks', 'n1'))!;
    await local.put('notebooks', { ...n1, title: 'Local newer', updatedAt: 10 }); // local wins
    await local.put('folders', { id: 'f1', name: 'Old', parentId: null, createdAt: 1, updatedAt: 0 }); // backup wins
    await local.remove('pages', ['p2']); // missing locally: added back
    await local.put('notebooks', { ...n1, id: 'n2', title: 'Recreated', updatedAt: 2 }); // older than backup tombstone
    const sum = await restoreBackup(local, await readBackup(file));
    expect(sum).toEqual({ added: 1, updated: 2, unchanged: 5, orphans: 0 });
    expect((await local.get<Notebook>('notebooks', 'n1'))!.title).toBe('Local newer');
    expect((await local.get<Folder>('folders', 'f1'))!.name).toBe('Anatomy');
    expect((await local.get<Page>('pages', 'p2'))).toBeTruthy();
    expect((await local.get<Notebook>('notebooks', 'n2'))!.deletedAt).toBe(4);
  });

  it('backs up one notebook with its folder chain and assets', async () => {
    const { b, seed } = library();
    await seed;
    const parsed = await readBackup(await writeBackup(b, { notebookId: 'n1' }));
    expect(parsed.notebooks.map((n) => n.id)).toEqual(['n1']);
    expect(parsed.folders.map((f) => f.id).sort()).toEqual(['f1', 'f2']);
    expect(parsed.assets.map((a) => a.id).sort()).toEqual(['img1', 'pdf1']);
  });

  it('rejects broken files without writing anything', async () => {
    const local = memoryBackend();
    await expect(readBackup(new Blob([new Uint8Array([1, 2, 3, 4])]))).rejects.toBeInstanceOf(BackupError);
    const { zipSync, strToU8 } = await import('fflate');
    const bad = zipSync({ 'manifest.json': strToU8(JSON.stringify({ format: 'notesbackup', version: 1 })), 'folders.json': strToU8('[{"id":1}]') });
    await expect(readBackup(new Blob([bad as BlobPart]))).rejects.toBeInstanceOf(BackupError);
    expect(await local.getAll('folders')).toEqual([]);
  });

  it('flags a backup reminder after 7 days with edits', () => {
    const day = 86_400_000;
    expect(needsBackup(undefined, [], 10 * day)).toBe(false);
    expect(needsBackup(undefined, [1 * day], 5 * day)).toBe(false);
    expect(needsBackup(undefined, [1 * day], 8 * day)).toBe(true);
    expect(needsBackup(2 * day, [1 * day], 20 * day)).toBe(false);
    expect(needsBackup(2 * day, [3 * day], 9 * day)).toBe(true);
  });
});
