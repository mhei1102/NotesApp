import { useRef } from 'react';

/**
 * Long-press (≈500 ms without moving) calls `onLong` with the element's rect; a normal tap calls
 * `onTap`. The click that follows a long press is swallowed.
 */
export function useLongPress(onTap: (e?: React.MouseEvent<HTMLElement>) => void, onLong: (r: DOMRect) => void, ms = 500) {
  const timer = useRef(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => { window.clearTimeout(timer.current); start.current = null; };
  return {
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      const el = e.currentTarget;
      timer.current = window.setTimeout(() => { fired.current = true; onLong(el.getBoundingClientRect()); }, ms);
    },
    onPointerMove(e: React.PointerEvent<HTMLElement>) {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClick(e: React.MouseEvent<HTMLElement>) { if (fired.current) { fired.current = false; return; } onTap(e); },
    onContextMenu(e: React.MouseEvent<HTMLElement>) {
      e.preventDefault();
      cancel();
      fired.current = true;
      onLong(e.currentTarget.getBoundingClientRect());
    },
  };
}
