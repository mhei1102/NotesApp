/**
 * Presentation: the current page fitted to a black screen, with only a laser (trail or dot), a pen
 * whose ink is not stored unless "keep" is on, and page turns (edges, swipes, keys).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import type { Engine, Tool } from '../../ink';
import { DotIcon, ExitIcon, KeepIcon, TrailIcon } from '../b12bIcons';
import { PenIcon } from '../icons';
import { S } from '../strings';
import { keyStep, presentReducer, startPresent, type PresentTool } from './presentState';

const HIDE_MS = 2600;

export function Presenter({ engine, surface, tool, locked, onExit }: {
  engine: Engine; surface: HTMLElement; tool: Tool; locked: boolean; onExit(): void;
}) {
  const st0 = useRef(engine.pages().length);
  const [st, dispatch] = useReducer(presentReducer, null, () => startPresent(0, st0.current));
  const [shown, setShown] = useState(true);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  // Enter: fitted page on black, full screen, screen kept awake. Leave: everything back.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.present = '1';
    engine.present(true);
    engine.setInputMode({ readOnly: false });
    engine.setTempInk(true);
    let wake: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    void nav.wakeLock?.request('screen').then((w) => { wake = w; }, () => undefined);
    const fs = !!root.requestFullscreen && document.fullscreenEnabled && !document.fullscreenElement;
    let entered = false;
    if (fs) void root.requestFullscreen().then(() => { entered = true; }, () => undefined);
    const onFs = () => { if (entered && !document.fullscreenElement) exitRef.current(); };
    document.addEventListener('fullscreenchange', onFs);
    const off = engine.subscribe((s) => dispatch({ type: 'page', page: s.pageIndex, count: s.pageCount }));
    return () => {
      off();
      document.removeEventListener('fullscreenchange', onFs);
      if (entered && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      void wake?.release().catch(() => undefined);
      engine.setTempInk(false);
      engine.setOptions({ laserDot: false });
      engine.present(false);
      engine.setInputMode({ readOnly: locked });
      engine.setTool(tool);
      delete root.dataset.present;
    };
  }, [engine]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tool and "keep" into the engine.
  useEffect(() => {
    engine.setTool(st.tool === 'pen' ? 'pen' : 'laser');
    engine.setOptions({ laserDot: st.tool === 'dot' });
  }, [engine, st.tool]);
  useEffect(() => { engine.setTempInk(!st.keep); }, [engine, st.keep]);

  // Keys (before the notebook's own shortcuts) and the auto-hiding controls.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); exitRef.current(); return; }
      const step = keyStep(e.key, e.shiftKey);
      if (!step) return;
      e.preventDefault(); e.stopImmediatePropagation();
      engine.turnPage(step);
    };
    let timer = window.setTimeout(() => setShown(false), HIDE_MS);
    const poke = () => { setShown(true); window.clearTimeout(timer); timer = window.setTimeout(() => setShown(false), HIDE_MS); };
    // Mouse and pen taps reveal tapes too (finger taps already do).
    let down: { x: number; y: number; t: number } | null = null;
    const pd = (e: PointerEvent) => { poke(); down = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const pu = (e: PointerEvent) => {
      const d = down; down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 350) return;
      const r = surface.getBoundingClientRect();
      engine.tapAt(e.clientX - r.left, e.clientY - r.top);
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointermove', poke);
    surface.addEventListener('pointerdown', pd, true);
    surface.addEventListener('pointerup', pu, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointermove', poke);
      surface.removeEventListener('pointerdown', pd, true);
      surface.removeEventListener('pointerup', pu, true);
    };
  }, [engine, surface]);

  const pick = (tool: PresentTool) => dispatch({ type: 'tool', tool });
  const edge = (step: -1 | 1) => (e: React.PointerEvent) => { e.preventDefault(); engine.turnPage(step); };
  return (
    <>
      <button type="button" className="pr-edge left" aria-label={S.prevPage} onPointerDown={edge(-1)} />
      <button type="button" className="pr-edge right" aria-label={S.nextPage} onPointerDown={edge(1)} />
      <div className={shown ? 'pr-bar' : 'pr-bar hidden'} role="toolbar" aria-label={S.present} onPointerEnter={() => setShown(true)}>
        <span className="pr-count" aria-live="polite">{st.page + 1} / {st.count}</span>
        <button type="button" className="btn" aria-label={S.laser} aria-pressed={st.tool === 'laser'} onClick={() => pick('laser')}><TrailIcon /></button>
        <button type="button" className="btn" aria-label={S.laserDot} aria-pressed={st.tool === 'dot'} onClick={() => pick('dot')}><DotIcon /></button>
        <button type="button" className="btn" aria-label={S.tempPen} aria-pressed={st.tool === 'pen'} onClick={() => pick('pen')}><PenIcon /></button>
        {st.tool === 'pen' && !locked && (
          <button type="button" className="btn" aria-label={S.keepInk} aria-pressed={st.keep} onClick={() => dispatch({ type: 'keep', on: !st.keep })}><KeepIcon /></button>
        )}
        <button type="button" className="btn" aria-label={S.exitPresent} onClick={onExit}><ExitIcon /></button>
      </div>
    </>
  );
}
