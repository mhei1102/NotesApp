/**
 * Two notebooks side by side (stacked when the screen is narrow or portrait). The last pane touched
 * is focused and owns the dock, keys and undo; the divider drags between 30 % and 70 %.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Store } from '../../store';
import { SwapIcon } from '../b12bIcons';
import { CloseIcon } from '../navIcons';
import { NotebookScreen } from '../notebook/NotebookScreen';
import { go } from '../router';
import { S } from '../strings';
import { PaneContext, type Pane } from './pane';
import { order, splitAxis, survivor, type Slot, type SplitState } from './splitState';
import { split } from './splitStore';

function useWindowSize() {
  const [s, setS] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setS({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return s;
}

export function SplitView({ store, s }: { store: Store; s: SplitState }) {
  const { w, h } = useWindowSize();
  const axis = splitAxis(w, h);
  const row = axis === 'row';
  const box = useRef<HTMLDivElement>(null);
  const [first] = order(s);
  const share = (slot: Slot) => (slot === first ? s.ratio : 1 - s.ratio);
  const width0 = Math.round(row ? w * share(0) : w), width1 = Math.round(row ? w * share(1) : w);
  const panes = useMemo<[Pane, Pane]>(() => [
    { slot: 0, active: () => split.get()?.focus === 0, width: width0 },
    { slot: 1, active: () => split.get()?.focus === 1, width: width1 },
  ], [width0, width1]);

  const lastDown = useRef(0);
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    // Double tap (touch has no reliable dblclick): back to half and half.
    if (e.timeStamp - lastDown.current < 320) { split.dispatch({ type: 'resetRatio' }); lastDown.current = 0; return; }
    lastDown.current = e.timeStamp;
    const el = e.currentTarget, r = box.current!.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => split.dispatch({ type: 'ratio', ratio: row ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height });
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: -0.05, ArrowUp: -0.05, ArrowRight: 0.05, ArrowDown: 0.05 }[e.key];
    if (d) { e.preventDefault(); split.dispatch({ type: 'ratio', ratio: s.ratio + d }); }
  };
  const close = (slot: Slot) => {
    const rest = survivor(s, slot);
    split.dispatch({ type: 'close', slot });
    go({ name: 'notebook', id: rest });
  };

  return (
    <div ref={box} className={row ? 'split row' : 'split column'}>
      {([0, 1] as const).map((slot) => (
        <div key={slot} className={s.focus === slot ? 'pane focused' : 'pane'} style={{ order: slot === first ? 0 : 2, flexBasis: `${share(slot) * 100}%` }}
          onPointerDownCapture={() => { if (s.focus !== slot) { split.dispatch({ type: 'focus', slot }); go({ name: 'notebook', id: s.ids[slot] }); } }}>
          <PaneContext.Provider value={panes[slot]}>
            <NotebookScreen key={s.ids[slot]} store={store} id={s.ids[slot]} />
          </PaneContext.Provider>
          <button type="button" className={`btn pane-close ${slot === first ? 'end' : 'start'}`} aria-label={S.closePane} onClick={() => close(slot)}><CloseIcon /></button>
        </div>
      ))}
      <div className="split-divider" role="separator" tabIndex={0} aria-label={S.divider} aria-orientation={row ? 'vertical' : 'horizontal'}
        aria-valuenow={Math.round(s.ratio * 100)} aria-valuemin={30} aria-valuemax={70} style={{ order: 1 }}
        onPointerDown={drag} onKeyDown={key}>
        <button type="button" className="btn split-swap" aria-label={S.swapPanes} onClick={() => split.dispatch({ type: 'swap' })}><SwapIcon /></button>
      </div>
    </div>
  );
}
