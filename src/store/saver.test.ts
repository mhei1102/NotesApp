import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DB_VERSION, DbTooNewError, memoryBackend, openBackend, openIdb, type Backend } from './backend';
import { Repo } from './repo';
import { Saver } from './saver';
import type { Page } from '../model/types';

const page = (id: string, n: number) => ({ id, notebookId: 'nb', w: 1, h: 1, paper: { template: 'blank', color: 'white' }, items: [], updatedAt: n }) as unknown as Page;

describe('Saver', () => {
  it('keeps failed pages queued, reports, and writes them on the next flush', async () => {
    const mem = memoryBackend();
    let fail = true;
    const b: Backend = { ...mem, putMany: (s, v) => (fail ? Promise.reject(new Error('quota')) : mem.putMany(s, v)) };
    const saver = new Saver(new Repo(b), 10_000);
    const errors: unknown[] = [];
    saver.onError = (e) => errors.push(e);
    saver.queuePage(page('p1', 1));
    await saver.flush();
    expect(errors).toHaveLength(1);
    expect(saver.pending).toBe(true);
    fail = false;
    await saver.flush();
    expect(saver.pending).toBe(false);
    expect((await mem.get<Page>('pages', 'p1'))?.updatedAt).toBe(1);
  });

  it('does not let a failed older copy replace a newer queued edit', async () => {
    const mem = memoryBackend();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const b: Backend = { ...mem, putMany: async (s, v) => { if (calls++ === 0) { await gate; throw new Error('x'); } return mem.putMany(s, v); } };
    const saver = new Saver(new Repo(b), 10_000);
    saver.queuePage(page('p1', 1));
    const first = saver.flush();
    saver.queuePage(page('p1', 2));
    release();
    await first;
    await saver.flush();
    expect((await mem.get<Page>('pages', 'p1'))?.updatedAt).toBe(2);
  });
});

describe('openBackend', () => {
  it('refuses to fall back to memory when the stored database is newer', async () => {
    await new Promise<void>((res) => {
      const r = indexedDB.open('too-new', 99);
      r.onsuccess = () => { r.result.close(); res(); };
    });
    await expect(openIdb('too-new')).rejects.toBeInstanceOf(DbTooNewError);
    await expect(openBackend('too-new')).rejects.toBeInstanceOf(DbTooNewError);
  });

  it('reports a blocked upgrade and hands the old connection a versionchange', async () => {
    const old = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('blocked-db', 1);
      r.onsuccess = () => res(r.result);
    });
    let blocked = false;
    const p = openIdb('blocked-db', { onBlocked: () => { blocked = true; old.close(); } });
    const db = await p;
    expect(blocked).toBe(true);
    expect(db.version).toBe(DB_VERSION);
    let asked = false;
    db.onversionchange = () => { asked = true; db.close(); };
    await new Promise<void>((res) => { const r = indexedDB.open('blocked-db', DB_VERSION + 1); r.onsuccess = () => { r.result.close(); res(); }; });
    expect(asked).toBe(true);
  });
});
