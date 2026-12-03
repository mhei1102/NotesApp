/**
 * Batch 12b wiring for the notebook screen: scroll mode, presentation, and the whiteboard chrome
 * (zoom chip, mini-map, background, export). Sheets load on first use.
 */
import { lazy, Suspense, useState, type RefObject } from 'react';
import type { Engine, ScrollMode, Tool } from '../../ink';
import { kindOf, type Notebook } from '../../model/types';
import type { Store } from '../../store';
import { PresentIcon } from '../b12bIcons';
import { BoardPrefs, MiniMap, ZoomChip } from '../board/BoardChrome';
import { S } from '../strings';
import { ScrollSeg } from './lazyPanels';
import { scrollKey } from './loadNotebook';

const Presenter = lazy(() => import('../present/Presenter').then((m) => ({ default: m.Presenter })));
const BoardExport = lazy(() => import('../board/BoardExport').then((m) => ({ default: m.BoardExport })));

const MINI_KEY = 'boardMiniMap';
const readMini = () => { try { return localStorage.getItem(MINI_KEY) !== '0'; } catch { return true; } };

export function useB12b({ engine, store, nb, scroll: initial, surface, tool, locked, title }: {
  engine: Engine | null; store: Store; nb: Notebook; scroll: ScrollMode; surface: RefObject<HTMLDivElement | null>;
  tool: Tool; locked: boolean; title: string;
}) {
  const board = kindOf(nb) === 'board';
  const [scroll, setScroll] = useState(initial);
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [mini, setMini] = useState(readMini);

  const changeScroll = (m: ScrollMode) => {
    setScroll(m);
    engine?.setScrollMode(m);
    void store.repo.setMeta(scrollKey(nb.id), m);
  };
  const toggleMini = () => setMini((v) => { try { localStorage.setItem(MINI_KEY, v ? '0' : '1'); } catch { /* this session only */ } return !v; });

  /** Rows at the top of the notebook settings sheet. */
  const prefsExtra = (close: () => void) => (board
    ? engine && <BoardPrefs engine={engine} />
    : <>
      <div className="pref-row"><span>{S.scrollMode}</span><ScrollSeg value={scroll} on={changeScroll} /></div>
      <button type="button" className="menu-item" onClick={() => { close(); setPresenting(true); }}><PresentIcon /><span>{S.present}</span></button>
    </>);

  const node = (
    <>
      {board && engine && mini && <MiniMap engine={engine} />}
      {presenting && engine && surface.current && (
        <Suspense fallback={null}>
          <Presenter engine={engine} surface={surface.current} tool={tool} locked={locked} onExit={() => setPresenting(false)} />
        </Suspense>
      )}
      {exporting && engine && <Suspense fallback={null}><BoardExport engine={engine} title={title} onClose={() => setExporting(false)} /></Suspense>}
    </>
  );

  return {
    board, presenting, node, prefsExtra,
    /** Board: zoom chip in place of the page indicator. */
    indicator: board && engine ? <ZoomChip engine={engine} mini={mini} onMini={toggleMini} /> : undefined,
    /** Board: its own export sheet; null = the notebook one. */
    exportBoard: board ? () => setExporting(true) : null,
    present: () => setPresenting(true),
  };
}

/** Preload the on-demand sheets of this file (idle time after first paint). */
export const preloadB12b = () => [import('../present/Presenter'), import('../board/BoardExport')];
