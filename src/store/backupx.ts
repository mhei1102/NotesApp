/** Backup pieces for recordings (clips + audio assets) and study records. */
import type { Clip, StudyRecord } from '../model/media';
import type { Backend } from './backend';
import { mergeRecords, type MergeResult } from './merge';
import { asScrollMode, scrollKey, type ScrollMode } from '../ink/paging';

export interface MediaPart { clips: Clip[]; study: StudyRecord[]; skipAssets: Set<string>; addAssets: string[] }

/** What a backup of `ids` (null = whole library) carries; without recordings, audio is left out. */
export async function mediaForBackup(b: Backend, ids: ReadonlySet<string> | null, recordings: boolean): Promise<MediaPart> {
  const allClips = await b.getAll<Clip>('clips');
  const mine = (nbId: string) => !ids || ids.has(nbId);
  const clips = recordings ? allClips.filter((c) => mine(c.notebookId)) : [];
  const skipAssets = new Set(recordings ? [] : allClips.map((c) => c.assetId));
  const addAssets = clips.filter((c) => c.deletedAt === undefined).map((c) => c.assetId);
  const study = (await b.getAll<StudyRecord>('study')).filter((r) => mine(r.notebookId));
  return { clips, study, skipAssets, addAssets };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
export const isClip = (c: Clip) => isObj(c) && typeof c.notebookId === 'string' && typeof c.assetId === 'string' && typeof c.durationMs === 'number';
export const isStudy = (r: StudyRecord) => isObj(r) && typeof r.notebookId === 'string' && isObj(r.cards) && isObj(r.days);

/** Merges clips and study records (last writer wins per record). */
export async function restoreMedia(b: Backend, clips: Clip[], study: StudyRecord[]): Promise<MergeResult<unknown>[]> {
  const c = mergeRecords(await b.getAll<Clip>('clips'), clips);
  const s = mergeRecords(await b.getAll<StudyRecord>('study'), study);
  await b.putMany('clips', c.writes);
  await b.putMany('study', s.writes);
  return [c, s];
}

/** A notebook's scroll mode (a meta value, not a stamped record). */
export interface ScrollRec { id: string; mode: ScrollMode }
export const isScrollRec = (r: ScrollRec) => isObj(r) && asScrollMode(r.mode) !== null;

export async function scrollForBackup(b: Backend, notebookIds: readonly string[]): Promise<ScrollRec[]> {
  const out: ScrollRec[] = [];
  for (const id of notebookIds) {
    const mode = asScrollMode(await b.get('meta', scrollKey(id)));
    if (mode) out.push({ id, mode });
  }
  return out;
}

/** It follows its notebook: taken when the backup's notebook won the merge (`taken`), or when none is set here. */
export async function restoreScroll(b: Backend, recs: readonly ScrollRec[], taken: ReadonlySet<string>): Promise<void> {
  for (const r of recs) {
    if (taken.has(r.id) || !asScrollMode(await b.get('meta', scrollKey(r.id)))) await b.put('meta', r.mode, scrollKey(r.id));
  }
}
