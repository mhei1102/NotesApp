import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Notebook, Page } from '../model/types';
import { idbBackend, memoryBackend, openIdb } from './backend';
import { migrateV1 } from './migrate';
import { Repo } from './repo';

const paper = { template: 'ruled', color: 'white' } as const;
const make = (r: Repo, folderId: string | null = null, title = 'A') =>
  r.createNotebook({ title, folderId, w: 595, h: 842, paper, coverColor: '#000' });

let n = 0;
async function freshRepo(): Promise<Repo> {
  return new Repo(idbBackend(await openIdb(`test-${n++}`)));
}

describe('Repo', () => {
  let repo: Repo;
  beforeEach(async () => { repo = await freshRepo(); });

  it('creates, renames and moves notebooks and folders', async () => {
    const f = await repo.createFolder('Anatomy', null);
    const g = await repo.createFolder('Sub', f.id);
    const nb = await make(repo);
    expect((await repo.pages(nb))).toHaveLength(1);
    await repo.updateNotebook(nb.id, { title: 'B', folderId: f.id });
    await repo.renameFolder(f.id, 'Biology');
    expect((await repo.notebook(nb.id))!.title).toBe('B');
    expect((await repo.notebook(nb.id))!.folderId).toBe(f.id);
    expect((await repo.folders()).find((x) => x.id === f.id)!.name).toBe('Biology');
    expect(await repo.moveFolder(f.id, g.id)).toBe(false); // no cycles
    expect(await repo.moveFolder(g.id, null)).toBe(true);
  });

  it('trashes and restores a notebook', async () => {
    const nb = await make(repo);
    await repo.trashNotebook(nb.id);
    expect((await repo.notebook(nb.id))!.trashedAt).toBeTypeOf('number');
    expect((await repo.trash()).notebooks.map((x) => x.id)).toEqual([nb.id]);
    await repo.restoreNotebook(nb.id);
    expect((await repo.notebook(nb.id))!.trashedAt).toBeUndefined();
  });

  it('trashing a folder takes its contents; restore brings them back', async () => {
    const f = await repo.createFolder('F', null);
    const sub = await repo.createFolder('S', f.id);
    const a = await make(repo, f.id);
    const b = await make(repo, sub.id);
    await repo.trashFolder(f.id);
    const t = await repo.trash();
    expect(t.folders.map((x) => x.id)).toEqual([f.id]); // only top-level entry listed
    expect(t.notebooks).toEqual([]);
    expect((await repo.notebook(b.id))!.trashedAt).toBeTypeOf('number');
    await repo.restoreFolder(f.id);
    expect((await repo.notebook(a.id))!.trashedAt).toBeUndefined();
    expect((await repo.notebook(b.id))!.trashedAt).toBeUndefined();
    expect((await repo.folders()).every((x) => x.trashedAt === undefined)).toBe(true);
  });

  it('delete forever leaves tombstones with deletedAt; empty trash hard-deletes', async () => {
    const nb = await make(repo);
    const pageId = nb.pageIds[0];
    await repo.trashNotebook(nb.id);
    await repo.deleteNotebookForever(nb.id);
    expect(await repo.notebook(nb.id)).toBeUndefined();
    const raw = await repo.b.get<Notebook>('notebooks', nb.id);
    expect(raw!.deletedAt).toBeTypeOf('number');
    expect((await repo.b.get<Page>('pages', pageId))!.deletedAt).toBeTypeOf('number');
    const other = await make(repo);
    await repo.trashNotebook(other.id);
    await repo.emptyTrash();
    expect(await repo.b.get('notebooks', other.id)).toBeUndefined();
    expect(await repo.b.get('pages', other.pageIds[0])).toBeUndefined();
  });

  it('duplicate copies pages with new ids', async () => {
    const nb = await make(repo);
    const [p] = await repo.pages(nb);
    p.items.push({ type: 'stroke', id: 's1', tool: 'pen', color: '#000', size: 2, pts: [1, 2, 0.5] });
    await repo.savePages([p]);
    const copy = (await repo.duplicateNotebook(nb.id, 'A copy'))!;
    expect(copy.id).not.toBe(nb.id);
    expect(copy.pageIds).toHaveLength(1);
    expect(copy.pageIds[0]).not.toBe(p.id);
    const [cp] = await repo.pages(copy);
    expect(cp.notebookId).toBe(copy.id);
    expect((cp.items[0] as { pts: number[] }).pts).toEqual([1, 2, 0.5]);
    expect((await repo.pages(nb))[0].items).toHaveLength(1); // original untouched
  });

  it('memory backend behaves the same for basic use', async () => {
    const m = new Repo(memoryBackend());
    const nb = await make(m);
    await m.trashNotebook(nb.id);
    expect((await m.trash()).notebooks).toHaveLength(1);
  });
});

describe('migrateV1', () => {
  async function seedOld(name: string, strokes: unknown[]) {
    await new Promise<void>((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pages');
      r.onsuccess = () => {
        const tx = r.result.transaction('pages', 'readwrite');
        tx.objectStore('pages').put({ version: 1, strokes }, 'page-1');
        tx.oncomplete = () => { r.result.close(); resolve(); };
      };
      r.onerror = () => reject(r.error);
    });
  }
  const old = { id: 'x', tool: 'pen', color: '#1d1d1f', size: 2.4, pts: [10, 20, 0.5, 30, 40, 0.6] };

  it('copies the old single page into a notebook once', async () => {
    await seedOld('old-a', [old, { junk: true }]);
    const repo = await freshRepo();
    expect(await migrateV1(repo, '試寫', 'old-a')).toBe(true);
    const [nb] = await repo.notebooks();
    expect(nb.title).toBe('試寫');
    const [page] = await repo.pages(nb);
    expect(page.items).toEqual([{ ...old, type: 'stroke' }]);
    expect(await migrateV1(repo, '試寫', 'old-a')).toBe(false); // not twice
  });

  it('does nothing when the new store already has data or the old db is missing', async () => {
    await seedOld('old-b', [old]);
    const repo = await freshRepo();
    await make(repo);
    expect(await migrateV1(repo, '試寫', 'old-b')).toBe(false);
    const repo2 = await freshRepo();
    expect(await migrateV1(repo2, '試寫', 'never-existed')).toBe(false);
    expect((await indexedDB.databases()).some((d) => d.name === 'never-existed')).toBe(false);
  });
});

describe('Repo.copyPagesTo', () => {
  it('appends copies with new ids, keeping assets shared', async () => {
    const repo = new Repo(memoryBackend());
    const a = await make(repo, null, 'A');
    const b = await make(repo, null, 'B');
    const [src] = await repo.pages(a);
    src.items = [{ type: 'image', id: 'i1', assetId: 'asset-1', x: 0, y: 0, w: 10, h: 10, rotation: 0, crop: null }];
    src.bookmarked = true;
    const next = (await repo.copyPagesTo(b.id, [src]))!;
    expect(next.pageIds).toHaveLength(2);
    const copy = (await repo.page(next.pageIds[1]))!;
    expect(copy.id).not.toBe(src.id);
    expect(copy.notebookId).toBe(b.id);
    expect(copy.items[0].id).not.toBe('i1');
    expect(copy.items[0]).toMatchObject({ assetId: 'asset-1' });
    expect((await repo.notebook(a.id))!.pageIds).toEqual(a.pageIds);
  });

  it('purge keeps assets still referenced outside pages (clipboard)', async () => {
    const repo = await freshRepo();
    const a = { kind: 'image' as const, blob: new Blob(['x']), name: 'x', bytes: 1, createdAt: 0 };
    await repo.saveAsset({ ...a, id: 'kept' });
    await repo.saveAsset({ ...a, id: 'gone' });
    repo.extraAssetRefs = () => ['kept'];
    expect(await repo.purgeAssets()).toEqual(['gone']);
    expect(await repo.hasAsset('kept')).toBe(true);
  });
});
