/** Due flashcards per notebook for the library dots (loaded once, updated after study). */
import { useSyncExternalStore } from 'react';
import type { StudyRecord } from '../../model/media';
import type { Repo } from '../../store';
import { allStudy } from '../../store/study';
import { dueCount } from '../../study/session';
import { dayOf } from '../../study/sm2';

let counts = new Map<string, number>();
const fns = new Set<() => void>();
const emit = () => fns.forEach((f) => f());

export async function refreshDue(repo: Repo): Promise<void> {
  const [recs, nbs] = await Promise.all([allStudy(repo.b), repo.notebooks()]);
  const today = dayOf(Date.now());
  const pages = new Map(nbs.map((n) => [n.id, n.pageIds]));
  const next = new Map<string, number>();
  for (const r of recs) { const ids = pages.get(r.notebookId); if (ids) next.set(r.notebookId, dueCount(ids, r, today)); }
  counts = next;
  emit();
}

export function setDue(rec: StudyRecord, pageIds: readonly string[]): void {
  counts = new Map(counts).set(rec.notebookId, dueCount(pageIds, rec, dayOf(Date.now())));
  emit();
}

const subscribe = (f: () => void) => { fns.add(f); return () => { fns.delete(f); }; };
export const useDue = (nbId: string): number => useSyncExternalStore(subscribe, () => counts.get(nbId) ?? 0);
