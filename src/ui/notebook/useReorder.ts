import { useEffect, useRef, useState } from 'react';

export interface DragState { from: number; to: number; x: number; y: number; w: number; h: number }

/**
 * Hand-written drag-to-reorder for a grid of tiles. Mouse drags after a small move; touch and
 * pen need a short hold first so a normal swipe still scrolls the grid.
 */
export function useReorder(opts: {
  enabled: boolean;
  scroller: React.RefObject<HTMLElement | null>;
  tiles: React.RefObject<(HTMLElement | null)[]>;
  onTap(i: number): void;
  onMove(from: number, to: number): void;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const o = useRef(opts);
  o.current = opts;

  // While dragging, stop the browser from scrolling the grid under the finger.
  useEffect(() => {
    const el = opts.scroller.current;
    if (!el) return;
    const stop = (e: TouchEvent) => { if (dragRef.current) e.preventDefault(); };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, [opts.scroller]);

  const targetAt = (x: number, y: number): number => {
    let best = -1, bestD = Infinity;
    o.current.tiles.current.forEach((t, i) => {
      if (!t) return;
      const r = t.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  };

  const set = (d: DragState | null) => { dragRef.current = d; setDrag(d); };

  function onPointerDown(e: React.PointerEvent<HTMLElement>, i: number): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.currentTarget;
    const sx = e.clientX, sy = e.clientY, id = e.pointerId;
    const mouse = e.pointerType === 'mouse';
    let started = false, cancelled = false;
    const begin = (x: number, y: number) => {
      if (!o.current.enabled) return;
      started = true;
      const r = el.getBoundingClientRect();
      set({ from: i, to: i, x, y, w: r.width, h: r.height });
    };
    const hold = mouse ? 0 : window.setTimeout(() => { if (!cancelled) begin(sx, sy); }, 280);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      const moved = Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6;
      if (!started) {
        if (!moved) return;
        if (mouse) begin(ev.clientX, ev.clientY);
        else { cancelled = true; window.clearTimeout(hold); return; } // a scroll, not a drag
        if (!started) return;
      }
      const sc = o.current.scroller.current;
      if (sc) {
        const r = sc.getBoundingClientRect();
        if (ev.clientY < r.top + 60) sc.scrollTop -= 14;
        else if (ev.clientY > r.bottom - 60) sc.scrollTop += 14;
      }
      const to = targetAt(ev.clientX, ev.clientY);
      const d = dragRef.current!;
      set({ ...d, x: ev.clientX, y: ev.clientY, to: to < 0 ? d.to : to });
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.clearTimeout(hold);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const d = dragRef.current;
      if (started && d) {
        set(null);
        if (ev.type === 'pointerup' && d.to !== d.from) o.current.onMove(d.from, d.to);
      } else if (!cancelled && ev.type === 'pointerup' && Math.hypot(ev.clientX - sx, ev.clientY - sy) <= 6) {
        o.current.onTap(i);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  return { drag, onPointerDown };
}
