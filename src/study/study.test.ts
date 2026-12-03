import { describe, expect, it } from 'vitest';
import { DEFAULT_STUDY_OPTIONS, type CardState, type StudyRecord } from '../model/media';
import { clonePage, type Page } from '../model/types';
import { emptyStudy } from '../store/study';
import { buildQueue, current, dueCount, rateCurrent, remaining, requeue, reviewStrip, startSession, stats, undoRating } from './session';
import { dayOf, isDue, isLearning, isNew, MIN_EASE, rate, START_EASE } from './sm2';

const T = 1_750_000_000_000;
const D = 20_000;
const card = (over: Partial<CardState>): CardState => ({ pageId: 'p', ease: START_EASE, intervalDays: 10, due: D, reps: 5, lapses: 0, last: 0, step: 0, ...over });

describe('SM-2', () => {
  it('new cards: again stays in learning today; hard/good graduate to 1 day; easy to 4 days', () => {
    const again = rate(undefined, 'p', 0, T, D);
    expect(again).toMatchObject({ reps: 1, step: 1, due: D, ease: START_EASE });
    expect(isLearning(again) && isDue(again, D)).toBe(true);
    expect(rate(undefined, 'p', 1, T, D)).toMatchObject({ step: 0, intervalDays: 1, due: D + 1 });
    expect(rate(undefined, 'p', 2, T, D)).toMatchObject({ step: 0, intervalDays: 1, due: D + 1 });
    expect(rate(undefined, 'p', 3, T, D)).toMatchObject({ intervalDays: 4, due: D + 4, ease: START_EASE + 0.15 });
  });

  it('learning cards graduate on any pass', () => {
    const l = rate(undefined, 'p', 0, T, D);
    expect(rate(l, 'p', 0, T, D)).toMatchObject({ step: 1, due: D, reps: 2 });
    expect(rate(l, 'p', 2, T, D)).toMatchObject({ step: 0, intervalDays: 1, due: D + 1 });
  });

  it('review cards: intervals grow by ease, hard grows slowly, a lapse halves and relearns', () => {
    const c = card({});
    expect(rate(c, 'p', 2, T, D)).toMatchObject({ intervalDays: 25, due: D + 25, ease: START_EASE });
    expect(rate(c, 'p', 3, T, D)).toMatchObject({ intervalDays: 33, ease: START_EASE + 0.15 });
    expect(rate(c, 'p', 1, T, D)).toMatchObject({ intervalDays: 12, ease: START_EASE - 0.15 });
    const lapse = rate(c, 'p', 0, T, D);
    expect(lapse).toMatchObject({ intervalDays: 5, lapses: 1, step: 1, due: D, ease: START_EASE - 0.2 });
    // Relearned: grows again from the halved interval.
    expect(rate(lapse, 'p', 2, T, D)).toMatchObject({ intervalDays: 5, due: D + 5, step: 0 });
    // Interval always grows by at least a day.
    expect(rate(card({ intervalDays: 1, ease: MIN_EASE }), 'p', 2, T, D).intervalDays).toBe(2);
  });

  it('ease never drops below the floor', () => {
    let c = card({ ease: 1.4 });
    for (let i = 0; i < 5; i++) c = rate({ ...c, step: 0 }, 'p', 0, T, D);
    expect(c.ease).toBe(MIN_EASE);
    expect(rate(card({ ease: MIN_EASE }), 'p', 1, T, D).ease).toBe(MIN_EASE);
  });

  it('day numbers follow the local calendar across midnight and time zones', () => {
    const hk = -480; // UTC+8
    const ny = 300; // UTC−5
    const lateHk = Date.UTC(2026, 11, 3, 15, 59); // 23:59 in Hong Kong
    const nextHk = Date.UTC(2026, 11, 3, 16, 1); // 00:01 next day there
    expect(dayOf(nextHk, hk) - dayOf(lateHk, hk)).toBe(1);
    expect(dayOf(nextHk, 0)).toBe(dayOf(lateHk, 0)); // same UTC day
    expect(dayOf(Date.UTC(2026, 11, 4, 3, 0), ny)).toBe(dayOf(Date.UTC(2026, 11, 3, 12, 0), 0)); // still Dec 3 in New York
    const rec: StudyRecord = { ...emptyStudy('n', 0), cards: { a: card({ pageId: 'a', due: dayOf(nextHk, hk) }) } };
    expect(dueCount(['a'], rec, dayOf(lateHk, hk))).toBe(0);
    expect(dueCount(['a'], rec, dayOf(nextHk, hk))).toBe(1);
  });
});

describe('study session', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const rec = (): StudyRecord => ({
    ...emptyStudy('n', 0),
    cards: { b: card({ pageId: 'b', due: D - 2 }), d: card({ pageId: 'd', due: D - 5 }), f: card({ pageId: 'f', due: D + 3 }) },
  });

  it('puts due cards first (oldest due first), then new ones up to the limit', () => {
    expect(buildQueue(ids, rec(), D, DEFAULT_STUDY_OPTIONS)).toEqual(['d', 'b', 'a', 'c', 'e']);
    expect(buildQueue(ids, rec(), D, { ...DEFAULT_STUDY_OPTIONS, newPerSession: 1 })).toEqual(['d', 'b', 'a']);
    expect(buildQueue(ids, rec(), D, { ...DEFAULT_STUDY_OPTIONS, order: 'page' })).toEqual(['b', 'd', 'a', 'c', 'e']);
    expect(buildQueue(ids, rec(), D, { ...DEFAULT_STUDY_OPTIONS, all: true, order: 'page' })).toEqual(['b', 'd', 'f', 'a', 'c', 'e']);
    const sh = buildQueue(ids, rec(), D, { ...DEFAULT_STUDY_OPTIONS, order: 'shuffle' }, () => 0);
    expect(sh.slice(0, 2).sort()).toEqual(['b', 'd']);
    expect(sh).toHaveLength(5);
  });

  it('"again" comes back after at least three other cards', () => {
    expect(requeue(['a', 'b', 'c', 'd', 'e', 'f'], 0, 'a')).toEqual(['a', 'b', 'c', 'd', 'a', 'e', 'f']);
    expect(requeue(['a', 'b'], 0, 'a')).toEqual(['a', 'b', 'a']);
    let s = startSession(['a', 'b', 'c', 'd', 'e']);
    let r = emptyStudy('n', 0);
    ({ s, rec: r } = rateCurrent(s, r, 0, T, D));
    expect(s.queue).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
    expect(current(s)).toBe('b');
    expect(remaining(s)).toBe(5);
    expect(r.cards.a.step).toBe(1);
    expect(r.days[D]).toBe(1);
  });

  it('undo puts the card, the queue and the log back', () => {
    let s = startSession(['a', 'b']);
    let r = emptyStudy('n', 0);
    ({ s, rec: r } = rateCurrent(s, r, 2, T, D));
    expect(r.cards.a.due).toBe(D + 1);
    const u = undoRating(s, T + 5)!;
    expect(current(u.s)).toBe('a');
    expect(u.rec.cards.a).toBeUndefined();
    expect(u.rec.days[D]).toBeUndefined();
    expect(u.rec.updatedAt).toBe(T + 5);
    expect(undoRating(u.s, T)).toBeNull();
  });

  it('a six-card set: every rating, then only due cards come back', () => {
    let s = startSession(buildQueue(ids, emptyStudy('n', 0), D, DEFAULT_STUDY_OPTIONS));
    let r = emptyStudy('n', 0);
    const plan = [0, 1, 2, 3, 2, 2, 2] as const; // a: again (re-queued), then b..f, then a again
    for (const x of plan) ({ s, rec: r } = rateCurrent(s, r, x, T, D));
    expect(current(s)).toBeNull();
    expect(r.cards.a).toMatchObject({ reps: 2, step: 0, due: D + 1 });
    expect(r.cards.d.due).toBe(D + 4);
    expect(stats(ids, r, D)).toEqual({ total: 6, due: 0, fresh: 0, learned: 6 });
    expect(buildQueue(ids, r, D, DEFAULT_STUDY_OPTIONS)).toEqual([]);
    expect(buildQueue(ids, r, D + 1, DEFAULT_STUDY_OPTIONS).sort()).toEqual(['a', 'b', 'c', 'e', 'f']);
    expect(stats(ids, r, D + 1).due).toBe(5);
  });

  it('review strip covers the last 14 days, oldest first', () => {
    const r: StudyRecord = { ...emptyStudy('n', 0), days: { [D]: 4, [D - 13]: 2, [D - 14]: 9 } };
    const strip = reviewStrip(r, D);
    expect(strip).toHaveLength(14);
    expect(strip[0]).toBe(2);
    expect(strip[13]).toBe(4);
    expect(strip.reduce((a, b) => a + b, 0)).toBe(6);
  });

  it('a duplicated card page starts as new; reordering keeps state (keyed by page id)', () => {
    const p: Page = { id: 'a', notebookId: 'n', w: 1024, h: 768, paper: { template: 'flashcard', color: 'white' }, items: [], updatedAt: 0 };
    const r: StudyRecord = { ...emptyStudy('n', 0), cards: { a: card({ pageId: 'a', due: D }) } };
    const dup = clonePage(p);
    expect(isNew(r.cards[dup.id])).toBe(true);
    expect(buildQueue([dup.id, 'a'], r, D, { ...DEFAULT_STUDY_OPTIONS, order: 'page' })).toEqual(['a', dup.id]);
    expect(dueCount([dup.id, 'a'], r, D)).toBe(1);
  });
});
