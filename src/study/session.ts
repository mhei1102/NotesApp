/** Study session queue, rating with undo, the review log and stats (pure). */
import type { CardState, StudyOptions, StudyRecord } from '../model/media';
import { isDue, isNew, rate, type Rating } from './sm2';

/** Cards to show: due ones first (oldest due first unless `order` says otherwise), then up to N new ones. */
export function buildQueue(pageIds: readonly string[], rec: StudyRecord, today: number, o: StudyOptions, rand: () => number = Math.random): string[] {
  const pos = new Map(pageIds.map((id, i) => [id, i]));
  const card = (id: string) => rec.cards[id];
  let due = pageIds.filter((id) => !isNew(card(id)) && (o.all || isDue(card(id), today)));
  let fresh = pageIds.filter((id) => isNew(card(id)));
  if (!o.all) fresh = fresh.slice(0, Math.max(0, o.newPerSession));
  if (o.order === 'due') due.sort((a, b) => card(a).due - card(b).due || pos.get(a)! - pos.get(b)!);
  if (o.order === 'shuffle') { due = shuffle(due, rand); fresh = shuffle(fresh, rand); }
  return [...due, ...fresh];
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Puts `id` back after at least `gap` other cards (at the end when fewer remain). */
export function requeue(queue: readonly string[], pos: number, id: string, gap = 3): string[] {
  const out = queue.slice();
  out.splice(Math.min(out.length, pos + 1 + gap), 0, id);
  return out;
}

export interface Session {
  queue: string[];
  pos: number;
  /** Ratings given (for the progress bar). */
  done: number;
  undo: { rec: StudyRecord; queue: string[]; pos: number; done: number }[];
}

export const startSession = (queue: string[]): Session => ({ queue, pos: 0, done: 0, undo: [] });
export const current = (s: Session): string | null => s.queue[s.pos] ?? null;
export const remaining = (s: Session) => Math.max(0, s.queue.length - s.pos);

/** Rates the current card: new record (card + day log) and session; "again" re-queues it. */
export function rateCurrent(s: Session, rec: StudyRecord, r: Rating, now: number, today: number): { s: Session; rec: StudyRecord } {
  const id = current(s);
  if (!id) return { s, rec };
  const next: CardState = rate(rec.cards[id], id, r, now, today);
  const days = pruneDays({ ...rec.days, [today]: (rec.days[today] ?? 0) + 1 }, today);
  const out: StudyRecord = { ...rec, cards: { ...rec.cards, [id]: next }, days, updatedAt: now };
  const relearn = next.due <= today;
  const queue = relearn ? requeue(s.queue, s.pos, id) : s.queue;
  return {
    rec: out,
    s: { queue, pos: s.pos + 1, done: s.done + 1, undo: [...s.undo, { rec, queue: s.queue, pos: s.pos, done: s.done }] },
  };
}

/** Takes back the last rating (the record goes back too; the caller saves it with a new stamp). */
export function undoRating(s: Session, now: number): { s: Session; rec: StudyRecord } | null {
  const u = s.undo[s.undo.length - 1];
  if (!u) return null;
  return { s: { queue: u.queue, pos: u.pos, done: u.done, undo: s.undo.slice(0, -1) }, rec: { ...u.rec, updatedAt: now } };
}

function pruneDays(days: Record<string, number>, today: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(days)) if (Number(k) > today - 60) out[k] = v;
  return out;
}

export interface StudyStats { total: number; due: number; fresh: number; learned: number }

export function stats(pageIds: readonly string[], rec: StudyRecord, today: number): StudyStats {
  let due = 0, fresh = 0, learned = 0;
  for (const id of pageIds) {
    const c = rec.cards[id];
    if (isNew(c)) fresh++;
    else { if (isDue(c, today)) due++; if ((c.step ?? 0) === 0) learned++; }
  }
  return { total: pageIds.length, due, fresh, learned };
}

/** Reviews per day for the last `n` days, oldest first. */
export const reviewStrip = (rec: StudyRecord, today: number, n = 14): number[] =>
  Array.from({ length: n }, (_, i) => rec.days[today - n + 1 + i] ?? 0);

/** Due cards among `pageIds` (library dot). */
export const dueCount = (pageIds: readonly string[], rec: StudyRecord, today: number) =>
  pageIds.reduce((n, id) => n + (isDue(rec.cards[id], today) ? 1 : 0), 0);
