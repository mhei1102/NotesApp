/**
 * Record merge shared by backup restore and (later) cloud sync. Pure: no storage, no clocks.
 *
 * Rule: last writer wins per record, judged by `updatedAt`. An incoming record is taken when its
 * id is unknown locally or its `updatedAt` is strictly newer. Tombstones (`deletedAt`) are ordinary
 * records here: a newer tombstone replaces a live record, a newer live record (deleted, then
 * recreated or edited elsewhere) replaces an older tombstone. On equal `updatedAt` the local
 * record stays (so merging the same data twice changes nothing).
 */

export interface Stamped { id: string; updatedAt: number; deletedAt?: number }

export interface MergeResult<T> {
  /** Incoming records to write (new ids + newer versions). */
  writes: T[];
  added: number;
  updated: number;
  unchanged: number;
}

export function mergeRecords<T extends Stamped>(local: readonly T[], incoming: readonly T[]): MergeResult<T> {
  const byId = new Map<string, T>();
  for (const r of local) byId.set(r.id, r);
  // Duplicates inside `incoming` collapse to their newest version first.
  const newest = new Map<string, T>();
  for (const r of incoming) {
    const prev = newest.get(r.id);
    if (!prev || r.updatedAt > prev.updatedAt) newest.set(r.id, r);
  }
  const out: MergeResult<T> = { writes: [], added: 0, updated: 0, unchanged: 0 };
  for (const r of newest.values()) {
    const mine = byId.get(r.id);
    if (!mine) { out.writes.push(r); out.added++; }
    else if (r.updatedAt > mine.updatedAt) { out.writes.push(r); out.updated++; }
    else out.unchanged++;
  }
  return out;
}

/** `local` with `writes` applied (what the store holds after a merge). */
export function applyMerge<T extends Stamped>(local: readonly T[], writes: readonly T[]): T[] {
  const m = new Map<string, T>();
  for (const r of local) m.set(r.id, r);
  for (const r of writes) m.set(r.id, r);
  return [...m.values()];
}

/**
 * Pages whose notebook exists in neither set. Decision: such pages are still written (nothing is
 * thrown away, a later sync may bring the notebook) and reported, but never re-attached or shown.
 */
export function orphanPages<P extends Stamped & { notebookId: string }>(
  pages: readonly P[], notebookIds: ReadonlySet<string>,
): P[] {
  return pages.filter((p) => p.deletedAt === undefined && !notebookIds.has(p.notebookId));
}
