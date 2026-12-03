/** Pure library logic: sorting, multi-select, quick-note title, recents. */
import type { Folder, Notebook } from '../../model/types';

export type SortKey = 'edited' | 'created' | 'title' | 'type';
export interface Sort { key: SortKey; asc: boolean }
export const DEFAULT_SORT: Sort = { key: 'edited', asc: false };
export const SORT_KEYS: SortKey[] = ['edited', 'created', 'title', 'type'];

/** Stored value (also the older 'recent' | 'title' strings) -> Sort. */
export function readSort(v: unknown): Sort {
  if (v === 'title') return { key: 'title', asc: true };
  if (v && typeof v === 'object' && SORT_KEYS.includes((v as Sort).key)) return { key: (v as Sort).key, asc: !!(v as Sort).asc };
  return DEFAULT_SORT;
}

export type Entry = { kind: 'folder'; f: Folder } | { kind: 'notebook'; n: Notebook };
export const entryKey = (e: Entry) => (e.kind === 'folder' ? `f:${e.f.id}` : `n:${e.n.id}`);
const nameOf = (e: Entry) => (e.kind === 'folder' ? e.f.name : e.n.title);
const rec = (e: Entry) => (e.kind === 'folder' ? e.f : e.n);
const byName = (a: Entry, b: Entry) => nameOf(a).localeCompare(nameOf(b), 'zh-Hant', { numeric: true });

/** Comparator for `s`. Ties fall back to title, then id, so the order is stable. */
export function compareEntries(s: Sort): (a: Entry, b: Entry) => number {
  const dir = s.asc ? 1 : -1;
  return (a, b) => {
    let d = 0;
    if (s.key === 'edited') d = rec(a).updatedAt - rec(b).updatedAt;
    else if (s.key === 'created') d = rec(a).createdAt - rec(b).createdAt;
    else if (s.key === 'title') d = byName(a, b);
    else d = a.kind === b.kind ? 0 : a.kind === 'folder' ? -1 : 1; // then by title, A→Z
    return d * dir || byName(a, b) || rec(a).id.localeCompare(rec(b).id);
  };
}

export function sortEntries(folders: readonly Folder[], notebooks: readonly Notebook[], s: Sort): Entry[] {
  const all: Entry[] = [...folders.map((f) => ({ kind: 'folder' as const, f })), ...notebooks.map((n) => ({ kind: 'notebook' as const, n }))];
  return all.sort(compareEntries(s));
}

// ---- multi-select ----
export interface Selection { keys: ReadonlySet<string>; anchor: string | null }
export const EMPTY_SELECTION: Selection = { keys: new Set(), anchor: null };
export type SelectAction =
  | { t: 'toggle'; key: string }
  | { t: 'range'; key: string; order: readonly string[] }
  | { t: 'all'; order: readonly string[] }
  | { t: 'clear' };

export function selectReducer(s: Selection, a: SelectAction): Selection {
  switch (a.t) {
    case 'toggle': {
      const keys = new Set(s.keys);
      if (keys.has(a.key)) keys.delete(a.key); else keys.add(a.key);
      return { keys, anchor: a.key };
    }
    case 'range': {
      const from = s.anchor ? a.order.indexOf(s.anchor) : -1;
      const to = a.order.indexOf(a.key);
      if (to < 0) return s;
      if (from < 0) return { keys: new Set([...s.keys, a.key]), anchor: a.key };
      const [lo, hi] = from < to ? [from, to] : [to, from];
      return { keys: new Set([...s.keys, ...a.order.slice(lo, hi + 1)]), anchor: s.anchor };
    }
    case 'all': return { keys: new Set(a.order), anchor: s.anchor };
    case 'clear': return EMPTY_SELECTION;
  }
}

/** Split selection keys into folder and notebook ids. */
export function splitKeys(keys: Iterable<string>): { folders: string[]; notebooks: string[] } {
  const folders: string[] = [], notebooks: string[] = [];
  for (const k of keys) (k.startsWith('f:') ? folders : notebooks).push(k.slice(2));
  return { folders, notebooks };
}

// ---- quick note ----
const two = (n: number) => String(n).padStart(2, '0');
export const quickNoteTitle = (d: Date) =>
  `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;

// ---- recents ----
export const RECENTS_MAX = 5;
/** `id` moved to the front, no duplicates, at most RECENTS_MAX. */
export const pushRecent = (list: readonly string[], id: string): string[] => [id, ...list.filter((x) => x !== id)].slice(0, RECENTS_MAX);
/** Recent notebooks that still exist and are not in the trash, in recency order. */
export function liveRecents(list: readonly string[], notebooks: readonly Notebook[]): Notebook[] {
  const byId = new Map(notebooks.filter((n) => n.trashedAt === undefined).map((n) => [n.id, n]));
  return list.map((id) => byId.get(id)).filter((n): n is Notebook => !!n).slice(0, RECENTS_MAX);
}
