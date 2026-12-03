/** Study records (one per notebook, merged by `updatedAt` like every other record). */
import type { StudyRecord } from '../model/media';
import type { Backend } from './backend';

export function emptyStudy(notebookId: string, now = Date.now()): StudyRecord {
  return { id: notebookId, notebookId, cards: {}, days: {}, updatedAt: now };
}

export async function loadStudy(b: Backend, notebookId: string): Promise<StudyRecord> {
  const r = await b.get<StudyRecord>('study', notebookId);
  return r && r.deletedAt === undefined ? r : emptyStudy(notebookId, 0);
}

export const saveStudy = (b: Backend, r: StudyRecord): Promise<void> => b.put('study', r);

export async function allStudy(b: Backend): Promise<StudyRecord[]> {
  return (await b.getAll<StudyRecord>('study')).filter((r) => r.deletedAt === undefined);
}
