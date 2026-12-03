/**
 * Batch 12a wiring for the notebook screen: recording (pill), clip list, player with note playback,
 * and flashcard study (entry sheet + full-screen mode).
 */
import { lazy, Suspense, useState } from 'react';
import { isCard, type Engine } from '../../ink';
import type { StudyOptions, StudyRecord } from '../../model/media';
import type { Notebook, Page } from '../../model/types';
import type { Store } from '../../store';
import { loadStudy, saveStudy } from '../../store/study';
const ClipList = lazy(() => import('../rec/ClipList').then((m) => ({ default: m.ClipList })));
import { PlayerBar } from '../rec/PlayerBar';
import { RecPill } from '../rec/RecPill';
import { usePlayer } from '../rec/usePlayer';
import { useRec } from '../rec/useRec';
import { setDue } from '../study/dueStore';
const StudyMode = lazy(() => import('../study/StudyMode').then((m) => ({ default: m.StudyMode })));
import { StudySheet } from '../study/StudySheet';
import { timer } from '../timer/timerStore';

export function useB12({ store, nb, engine, locked, notice }: { store: Store; nb: Notebook; engine: Engine | null; locked: boolean; notice(s: string): void }) {
  const [list, setList] = useState(false);
  const [rev, setRev] = useState(0);
  const [study, setStudy] = useState<{ rec: StudyRecord; pages: Page[]; run?: StudyOptions } | null>(null);
  const player = usePlayer(store, engine);
  const rec = useRec(store, nb.id, engine, notice, () => setRev((n) => n + 1));
  const recording = rec.state === 'recording' || rec.state === 'paused';
  const cards = () => (engine?.pages() ?? []).filter(isCard);

  const save = (r: StudyRecord) => {
    void saveStudy(store.repo.b, r);
    setDue(r, nb.pageIds);
    setStudy((s) => s && { ...s, rec: r });
  };
  const openStudy = async () => {
    const r = await loadStudy(store.repo.b, nb.id);
    setStudy({ rec: r, pages: cards() });
  };

  const node = (
    <>
      {recording && <RecPill r={rec.recorder} paused={rec.state === 'paused'} onPause={rec.pause} onResume={rec.resume} onStop={rec.stop} onList={() => setList(true)} />}
      {!recording && <PlayerBar p={player} />}
      {list && (<Suspense fallback={null}>
        <ClipList repo={store.repo} notebookId={nb.id} rev={rev} playing={player.st?.playing ? player.st.clip.id : null} onClose={() => setList(false)}
          onPlay={(c) => { if (player.st?.clip.id === c.id) player.toggle(); else void player.open(c); setList(false); }} />
      </Suspense>)}
      {study && !study.run && (
        <StudySheet pageIds={study.pages.map((p) => p.id)} rec={study.rec} onClose={() => setStudy(null)}
          onOptions={(o) => save({ ...study.rec, options: o, updatedAt: Date.now() })}
          onStart={(o) => setStudy({ ...study, run: o, pages: cards() })} />
      )}
      {study?.run && <Suspense fallback={null}><StudyMode pages={study.pages} rec={study.rec} options={study.run} onSave={save} onExit={() => setStudy(null)} /></Suspense>}
    </>
  );

  return {
    node,
    recording,
    /** Dock buttons of this batch; false when `a` is someone else's. */
    onAction(a: string): boolean {
      if (a === 'record') { if (!locked || recording) rec.toggle(); return true; }
      if (a === 'timer') { timer.dispatch({ type: 'show' }); return true; }
      return false;
    },
    pageMenu: {
      onRecordings: () => setList(true),
      onStudy: engine && engine.pages().some(isCard) ? () => void openStudy() : undefined,
    },
  };
}
