/** Full-screen study: the question half enlarged, tap to show the answer half, then rate it. */
import { useEffect, useRef, useState } from 'react';
import { drawPageInto } from '../../ink';
import type { StudyOptions, StudyRecord } from '../../model/media';
import type { Page } from '../../model/types';
import { buildQueue, current, rateCurrent, remaining, startSession, undoRating, type Session } from '../../study/session';
import { dayOf, type Rating } from '../../study/sm2';
import { UndoIcon } from '../icons';
import { CloseIcon } from '../navIcons';
import { isTyping } from '../shortcuts';
import { S } from '../strings';

function Card({ page, reveal }: { page: Page; reveal: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const w = Math.min(1600, Math.round(Math.min(window.innerWidth - 32, 1100) * (window.devicePixelRatio || 1)));
    c.width = w;
    c.height = Math.round((w * page.h) / page.w);
    void drawPageInto(c, page);
  }, [page]);
  return (
    <div className={reveal ? 'study-card open' : 'study-card'} style={{ aspectRatio: `${page.w} / ${reveal ? page.h : page.h / 2}` }}>
      <canvas ref={ref} />
    </div>
  );
}

const RATINGS: Rating[] = [0, 1, 2, 3];

export function StudyMode({ pages, rec: initial, options, onSave, onExit }: {
  pages: Page[]; rec: StudyRecord; options: StudyOptions; onSave(r: StudyRecord): void; onExit(): void;
}) {
  const [rec, setRec] = useState(initial);
  const [s, setS] = useState<Session>(() => startSession(buildQueue(pages.map((p) => p.id), initial, dayOf(Date.now()), options)));
  const [reveal, setReveal] = useState(false);
  const total = s.queue.length;
  const id = current(s);
  const page = id ? pages.find((p) => p.id === id) : undefined;

  const rate = (r: Rating) => {
    if (!reveal || !id) return;
    const now = Date.now();
    const out = rateCurrent(s, rec, r, now, dayOf(now));
    setS(out.s); setRec(out.rec); setReveal(false); onSave(out.rec);
  };
  const undo = () => {
    const out = undoRating(s, Date.now());
    if (!out) return;
    setS(out.s); setRec(out.rec); setReveal(true); onSave(out.rec);
  };

  const live = useRef({ rate, undo, reveal, setReveal, onExit });
  live.current = { rate, undo, reveal, setReveal, onExit };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const l = live.current;
      if (e.key === 'Escape') { l.onExit(); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); l.undo(); return; }
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!l.reveal) l.setReveal(true); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= 4) l.rate((n - 1) as Rating);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  return (
    <div className="study" role="dialog" aria-modal="true" aria-label={S.study}>
      <div className="study-top">
        <button type="button" className="btn" aria-label={S.exitStudy} onClick={onExit}><CloseIcon /></button>
        <div className="study-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={s.pos}>
          <span style={{ width: `${total ? (s.pos / total) * 100 : 100}%` }} />
        </div>
        <span className="study-left">{S.left(remaining(s))}</span>
        <button type="button" className="btn" aria-label={S.undoRating} disabled={s.undo.length === 0} onClick={undo}><UndoIcon /></button>
      </div>
      {page ? (
        <button type="button" className="study-stage" aria-label={reveal ? S.card : S.reveal} onClick={() => setReveal(true)}>
          <Card page={page} reveal={reveal} />
        </button>
      ) : (
        <div className="study-end">
          <p>{total ? S.studyDone : S.nothingDue}</p>
          <button type="button" className="pill primary" onClick={onExit}>{S.done}</button>
        </div>
      )}
      {page && (
        <div className="study-actions">
          {!reveal ? <button type="button" className="pill primary study-reveal" onClick={() => setReveal(true)}>{S.reveal}</button>
            : RATINGS.map((r) => (
              <button key={r} type="button" className={`study-rate r${r}`} onClick={() => rate(r)}>
                <span aria-hidden="true">{S.ratingGlyphs[r]}</span>{S.ratings[r]}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
