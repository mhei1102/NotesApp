/**
 * Audio clips: chunk persistence while recording, assembly on stop, recovery of orphaned chunks
 * after a crash, rename / tombstone, and the asset bytes they use. Works on any Backend.
 */
import type { Clip, RecChunk } from '../model/media';
import { newId, type Asset } from '../model/types';
import type { Backend } from './backend';

const live = (c: Clip) => c.deletedAt === undefined;

/** Live clips, newest first (one notebook, or all). */
export async function listClips(b: Backend, notebookId?: string): Promise<Clip[]> {
  const all = (await b.getAll<Clip>('clips')).filter(live);
  return all.filter((c) => !notebookId || c.notebookId === notebookId).sort((x, y) => y.startedAt - x.startedAt);
}

export const putChunk = (b: Backend, c: RecChunk): Promise<void> => b.put('recChunks', c);

async function chunksOf(b: Backend, clipId: string): Promise<RecChunk[]> {
  return (await b.getAll<RecChunk>('recChunks')).filter((c) => c.clipId === clipId).sort((x, y) => x.seq - y.seq);
}

export interface FinishMeta { clipId: string; notebookId: string; name: string; startedAt: number; durationMs: number; mime: string }

/** Joins the stored chunks of a recording into one audio asset plus its clip record, then drops the chunks. */
export async function finishClip(b: Backend, m: FinishMeta, now = Date.now()): Promise<Clip | null> {
  const chunks = await chunksOf(b, m.clipId);
  const blob = new Blob(chunks.map((c) => c.blob), { type: m.mime });
  if (blob.size === 0) { await b.remove('recChunks', chunks.map((c) => c.id)); return null; }
  const assetId = newId();
  const clip: Clip = { id: m.clipId, notebookId: m.notebookId, name: m.name, assetId, startedAt: m.startedAt, durationMs: Math.max(0, Math.round(m.durationMs)), mime: m.mime, updatedAt: now };
  const asset: Asset = { id: assetId, kind: 'audio', blob, name: `${m.name}.${extFor(m.mime)}`, bytes: blob.size, createdAt: now };
  // Clip first: a purge running in between keeps an asset a clip refers to.
  await b.put('clips', clip);
  await b.put('assets', asset);
  await b.remove('recChunks', chunks.map((c) => c.id));
  return clip;
}

/**
 * Chunks left behind by a recording that never stopped (tab killed, crash). Groups whose newest
 * chunk is older than `quietMs` (not still being written by another tab) become a clip named `name`.
 */
export async function recoverClips(b: Backend, name: string, now = Date.now(), quietMs = 20_000): Promise<Clip[]> {
  const all = await b.getAll<RecChunk>('recChunks');
  if (all.length === 0) return [];
  const known = new Set(await b.keys('clips'));
  const groups = new Map<string, RecChunk[]>();
  for (const c of all) groups.set(c.clipId, [...(groups.get(c.clipId) ?? []), c]);
  const out: Clip[] = [];
  for (const [clipId, cs] of groups) {
    if (Math.max(...cs.map((c) => c.at)) > now - quietMs) continue;
    if (known.has(clipId)) { await b.remove('recChunks', cs.map((c) => c.id)); continue; }
    const f = cs[0];
    const clip = await finishClip(b, {
      clipId, notebookId: f.notebookId, name, startedAt: f.startedAt, durationMs: Math.max(...cs.map((c) => c.t)), mime: f.mime,
    }, now);
    if (clip) out.push(clip);
  }
  return out;
}

export async function renameClip(b: Backend, id: string, name: string, now = Date.now()): Promise<void> {
  const c = await b.get<Clip>('clips', id);
  if (c && live(c) && name.trim()) await b.put('clips', { ...c, name: name.trim(), updatedAt: now });
}

/** Tombstone; the asset is dropped by the caller's purge (Repo.purgeAssets) once nothing uses it. */
export async function deleteClip(b: Backend, id: string, now = Date.now()): Promise<void> {
  const c = await b.get<Clip>('clips', id);
  if (c && live(c)) await b.put('clips', { ...c, deletedAt: now, updatedAt: now });
}

/** Bytes per clip id (reads asset sizes without loading blobs into memory twice). */
export async function clipSizes(b: Backend, clips: readonly Clip[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const c of clips) out.set(c.id, (await b.get<Asset>('assets', c.assetId))?.bytes ?? 0);
  return out;
}

/** File extension for an audio mime type. */
export function extFor(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('mp4') || m.includes('aac') || m.includes('m4a')) return 'm4a';
  if (m.includes('webm')) return 'webm';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg')) return 'mp3';
  return 'audio';
}
