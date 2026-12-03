/** Study entry: card stats, the 14-day review strip, session options, start. */
import { useState } from 'react';
import { DEFAULT_STUDY_OPTIONS, type StudyOptions, type StudyOrder, type StudyRecord } from '../../model/media';
import { reviewStrip, stats } from '../../study/session';
import { dayOf } from '../../study/sm2';
import { Sheet } from '../common/Overlay';
import { MinusIcon, PlusSmallIcon } from '../b10Icons';
import { S } from '../strings';

const ORDERS: StudyOrder[] = ['due', 'shuffle', 'page'];

export function StudySheet({ pageIds, rec, onStart, onOptions, onClose }: {
  pageIds: string[]; rec: StudyRecord; onStart(o: StudyOptions): void; onOptions(o: StudyOptions): void; onClose(): void;
}) {
  const [o, setO] = useState<StudyOptions>({ ...DEFAULT_STUDY_OPTIONS, ...rec.options });
  const today = dayOf(Date.now());
  const st = stats(pageIds, rec, today);
  const strip = reviewStrip(rec, today);
  const max = Math.max(1, ...strip);
  const set = (patch: Partial<StudyOptions>) => { const n = { ...o, ...patch }; setO(n); onOptions(n); };
  const cells: [string, number][] = [[S.statTotal, st.total], [S.statDue, st.due], [S.statNew, st.fresh], [S.statLearned, st.learned]];
  return (
    <Sheet onClose={onClose} label={S.study}>
      <dl className="study-stats">
        {cells.map(([k, v]) => <div key={k}><dd>{v}</dd><dt>{k}</dt></div>)}
      </dl>
      <div className="study-strip" role="img" aria-label={`${S.last14}: ${strip.join(', ')}`}>
        {strip.map((n, i) => <span key={i} style={{ height: `${Math.max(4, (n / max) * 100)}%` }} className={n ? 'on' : ''} />)}
      </div>
      <div className="segmented" role="tablist" aria-label={S.studyOptions}>
        {ORDERS.map((k) => <button key={k} type="button" role="tab" aria-selected={o.order === k} onClick={() => set({ order: k })}>{S.orders[k]}</button>)}
      </div>
      <div className="set-row">
        <span>{S.newPerSession}</span>
        <span className="stepper">
          <button type="button" className="btn" aria-label={`${S.newPerSession} −`} onClick={() => set({ newPerSession: Math.max(0, o.newPerSession - 5) })}><MinusIcon /></button>
          <span className="step-value">{o.newPerSession}</span>
          <button type="button" className="btn" aria-label={`${S.newPerSession} +`} onClick={() => set({ newPerSession: Math.min(500, o.newPerSession + 5) })}><PlusSmallIcon /></button>
        </span>
      </div>
      <label className="set-row">
        <span>{S.studyAll}</span>
        <input type="checkbox" role="switch" className="switch" checked={o.all} onChange={() => set({ all: !o.all })} />
      </label>
      <div className="sheet-actions">
        <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
        <button type="button" className="pill primary" disabled={st.total === 0} onClick={() => onStart(o)}>{S.startStudy}</button>
      </div>
    </Sheet>
  );
}
