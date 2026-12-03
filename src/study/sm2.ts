/**
 * SM-2-style spaced repetition (pure). Ratings: 0 again, 1 hard, 2 good, 3 easy.
 * New and relearning cards stay due today (re-shown in the session) until hard / good / easy
 * graduates them; review cards grow their interval by the ease factor, a lapse halves it.
 */
import type { CardState } from '../model/media';

export type Rating = 0 | 1 | 2 | 3;
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
const DAY = 86_400_000;

/** Local calendar day number of wall-clock time `t` (`offsetMin` as Date#getTimezoneOffset gives it). */
export function dayOf(t: number, offsetMin = new Date(t).getTimezoneOffset()): number {
  return Math.floor((t - offsetMin * 60_000) / DAY);
}

export const newCard = (pageId: string): CardState => ({ pageId, ease: START_EASE, intervalDays: 0, due: 0, reps: 0, lapses: 0, last: 0 });

export const isNew = (c: CardState | undefined) => !c || c.reps === 0;
export const isLearning = (c: CardState) => c.reps > 0 && (c.step ?? 0) > 0;
/** Due on or before `today` and already seen once (new cards are counted apart). */
export const isDue = (c: CardState | undefined, today: number) => !!c && c.reps > 0 && c.due <= today;

/** The card after rating it at time `now` (calendar day `today`). */
export function rate(prev: CardState | undefined, pageId: string, r: Rating, now: number, today: number): CardState {
  const c: CardState = { ...(prev ?? newCard(pageId)), pageId, reps: (prev?.reps ?? 0) + 1, last: now };
  const learning = isNew(prev) || (prev!.step ?? 0) > 0;
  if (learning) {
    if (r === 0) return { ...c, step: 1, due: today };
    const iv = r === 3 ? Math.max(4, c.intervalDays * 2) : Math.max(1, c.intervalDays);
    const ease = r === 3 ? c.ease + 0.15 : c.ease;
    return { ...c, step: 0, intervalDays: iv, ease, due: today + iv };
  }
  const old = Math.max(1, c.intervalDays);
  if (r === 0) {
    const ease = Math.max(MIN_EASE, c.ease - 0.2);
    return { ...c, ease, lapses: c.lapses + 1, step: 1, intervalDays: Math.max(1, Math.round(old * 0.5)), due: today };
  }
  if (r === 1) {
    const ease = Math.max(MIN_EASE, c.ease - 0.15);
    const iv = Math.max(old + 1, Math.round(old * 1.2));
    return { ...c, ease, step: 0, intervalDays: iv, due: today + iv };
  }
  const ease = r === 3 ? c.ease + 0.15 : c.ease;
  const iv = Math.max(old + 1, Math.round(old * c.ease * (r === 3 ? 1.3 : 1)));
  return { ...c, ease, step: 0, intervalDays: iv, due: today + iv };
}
