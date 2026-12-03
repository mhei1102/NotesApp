import { describe, expect, it } from 'vitest';
import type { Clip, StudyRecord } from '../model/media';
import type { Asset, Notebook, Page } from '../model/types';
import { memoryBackend, type Backend } from './backend';
import { readBackup, restoreBackup, writeBackup } from './backup';
import { clipSizes, deleteClip, extFor, listClips, renameClip } from './clips';
import { Repo } from './repo';
import { loadStudy, saveStudy } from './study';

const paper = { template: 'flashcard', color: 'white' } as const;
const audio = (id: string, bytes: number[]): Asset => ({ id, kind: 'audio', blob: new Blob([new Uint8Array(bytes)], { type: 'audio/webm' }), name: `${id}.webm`, bytes: bytes.length, createdAt: 1 });
const clip = (id: string, nb: string, at: number, over: Partial<Clip> = {}): Clip =>
  ({ id, notebookId: nb, name: id, assetId: `a-${id}`, startedAt: at, durationMs: 3000, mime: 'audio/webm', updatedAt: at, ...over });

async function seed(): Promise<Backend> {
  const b = memoryBackend();
  const nb = (id: string): Notebook => ({ id, title: id, folderId: null, cover: { color: '#000' }, pageIds: [`p-${id}`], paper, favorite: false, createdAt: 1, updatedAt: 1 });
  const pg = (id: string): Page => ({ id: `p-${id}`, notebookId: id, w: 1024, h: 768, paper, items: [], updatedAt: 1 });
  await b.putMany('notebooks', [nb('n1'), nb('n2')]);
  await b.putMany('pages', [pg('n1'), pg('n2')]);
  await b.putMany('clips', [clip('c1', 'n1', 10), clip('c2', 'n1', 20), clip('c3', 'n2', 30)]);
  await b.putMany('assets', [audio('a-c1', [1]), audio('a-c2', [2, 2]), audio('a-c3', [3, 3, 3])]);
  const st: StudyRecord = { id: 'n1', notebookId: 'n1', cards: { 'p-n1': { pageId: 'p-n1', ease: 2.5, intervalDays: 1, due: 5, reps: 1, lapses: 0, last: 1 } }, days: { 4: 1 }, updatedAt: 5 };
  await saveStudy(b, st);
  return b;
}

describe('clips', () => {
  it('lists newest first per notebook, renames, sizes, tombstones and frees the audio', async () => {
    const b = await seed();
    expect((await listClips(b)).map((c) => c.id)).toEqual(['c3', 'c2', 'c1']);
    expect((await listClips(b, 'n1')).map((c) => c.id)).toEqual(['c2', 'c1']);
    await renameClip(b, 'c1', '  Lecture 1 ', 99);
    expect((await b.get<Clip>('clips', 'c1'))).toMatchObject({ name: 'Lecture 1', updatedAt: 99 });
    expect([...(await clipSizes(b, await listClips(b))).values()]).toEqual([3, 2, 1]);
    const repo = new Repo(b);
    expect(await repo.purgeAssets()).toEqual([]); // live clips keep their audio
    await deleteClip(b, 'c2', 100);
    expect((await b.get<Clip>('clips', 'c2'))!.deletedAt).toBe(100);
    expect((await listClips(b, 'n1')).map((c) => c.id)).toEqual(['c1']);
    expect(await repo.purgeAssets()).toEqual(['a-c2']);
    expect(await b.get('assets', 'a-c1')).toBeDefined();
  });

  it('names exports with a proper extension', () => {
    expect(extFor('audio/mp4')).toBe('m4a');
    expect(extFor('audio/webm;codecs=opus')).toBe('webm');
    expect(extFor('audio/ogg;codecs=opus')).toBe('ogg');
    expect(extFor('')).toBe('audio');
  });

  it('backs up and restores clips, audio and study records', async () => {
    const b = await seed();
    const parsed = await readBackup(await writeBackup(b, {}, 1000));
    expect(parsed.clips.map((c) => c.id).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(parsed.assets.filter((a) => a.kind === 'audio')).toHaveLength(3);
    const empty = memoryBackend();
    await restoreBackup(empty, parsed);
    expect((await listClips(empty)).map((c) => c.id)).toEqual(['c3', 'c2', 'c1']);
    const a = await empty.get<Asset>('assets', 'a-c3');
    expect([...new Uint8Array(await a!.blob.arrayBuffer())]).toEqual([3, 3, 3]);
    expect((await loadStudy(empty, 'n1')).cards['p-n1'].due).toBe(5);
  });

  it('can leave recordings out, and a notebook backup carries only its clips', async () => {
    const b = await seed();
    const none = await readBackup(await writeBackup(b, { recordings: false }, 1000));
    expect(none.clips).toEqual([]);
    expect(none.assets.some((a) => a.kind === 'audio')).toBe(false);
    expect(none.study).toHaveLength(1); // study state still travels
    const one = await readBackup(await writeBackup(b, { notebookIds: ['n2'] }, 1000));
    expect(one.clips.map((c) => c.id)).toEqual(['c3']);
    expect(one.assets.map((x) => x.id)).toEqual(['a-c3']);
    expect(one.study).toEqual([]);
  });

  it('merges by updatedAt: newer local rename and newer study state win', async () => {
    const b = await seed();
    const parsed = await readBackup(await writeBackup(b, {}, 1000));
    await renameClip(b, 'c1', 'Newer', 500);
    await saveStudy(b, { ...(await loadStudy(b, 'n1')), days: { 4: 9 }, updatedAt: 600 });
    await restoreBackup(b, parsed);
    expect((await b.get<Clip>('clips', 'c1'))!.name).toBe('Newer');
    expect((await loadStudy(b, 'n1')).days[4]).toBe(9);
    const other = memoryBackend();
    await other.put('clips', clip('c1', 'n1', 10, { name: 'Stale', updatedAt: 1 }));
    await restoreBackup(other, parsed);
    expect((await other.get<Clip>('clips', 'c1'))!.name).toBe('c1');
  });
});
