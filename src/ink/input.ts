/** Translates DOM input into engine calls. All coordinates are CSS px relative to the element. */
import { TapTracker, type Tap } from './taps';

export interface InputSink {
  strokeStart(x: number, y: number, pressure: number): void;
  /** samples: flat [x, y, p, ...]; predicted: flat [x, y, ...]. */
  strokeMove(samples: number[], predicted: number[]): void;
  strokeEnd(): void;
  /** `wheel`: from a wheel / trackpad scroll (no end event). */
  pan(dx: number, dy: number, wheel?: boolean): void;
  /** The last finger of a pan lifted. */
  panEnd?(): void;
  zoom(x: number, y: number, factor: number): void;
  undo(): void;
  redo(): void;
  /** Should a one-finger touch at (x, y) act like a pen (e.g. it starts inside the selection)? */
  grab(x: number, y: number): boolean;
  /** Read-only lock: should this one-finger touch drag (a text selection handle) instead of panning? */
  grabReadOnly?(x: number, y: number): boolean;
  /** A quick one-finger tap at (x, y) that did not pan (moved < 8 px, < 300 ms). True if used. */
  tap?(x: number, y: number): boolean;
  /** Secondary click at (x, y). */
  context(x: number, y: number): void;
  /** Keys outside text fields; true when handled. */
  key(e: KeyboardEvent): boolean;
  /** Pen hovering (no button) at (x, y); `leave`: it went away. */
  hover?(x: number, y: number): void;
  leave?(): void;
  /** A quick finger tap (1–3 fingers) that nothing else used. */
  fingerTap?(tap: Tap): void;
  /** Read live on every pointer-down (see InputMode). */
  mode?: { fingerDraw: boolean; readOnly: boolean; unfocused?: boolean };
}

type GestureLike = Event & { scale: number; clientX: number; clientY: number };

const MAX_PREDICTED = 2;
/** A finger tap: moves less than TAP_PX and lifts within TAP_MS (two fingers never tap). */
const TAP_PX = 8;
const TAP_MS = 300;
/** Finger drawing: a stroke starts once the finger moves FINGER_PX or stays down FINGER_MS without a second finger. */
const FINGER_PX = 4;
const FINGER_MS = 60;

/** `global`: also listen to keys, Safari gestures, context menu and text selection on the document. */
export function attachInput(el: HTMLElement, sink: InputSink, global = true): () => void {
  let drawingId: number | null = null;
  let drawingIsPen = false;
  const touches = new Map<number, { x: number; y: number }>();
  let rect = el.getBoundingClientRect();
  let gestureScale = 1;
  let tap: { id: number; x: number; y: number; t: number; ok: boolean } | null = null;
  /** One finger down in finger-drawing mode, not yet known to be a stroke (a second finger makes it a pinch). */
  let pending: { id: number; t: number; samples: number[] } | null = null;
  const taps = new TapTracker();

  const capture = (id: number) => {
    try { el.setPointerCapture(id); } catch { /* pointer already gone; keep going without capture */ }
  };

  const pressureOf = (e: PointerEvent) => (drawingIsPen ? (e.pressure > 0 ? e.pressure : 0.5) : 0.5);

  const onDown = (e: PointerEvent) => {
    rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const ro = !!sink.mode?.readOnly;
    // Read-only: pen and mouse (primary button) behave like a finger: pan, and tap tapes.
    const asTouch = e.pointerType === 'touch' || (ro && (e.pointerType === 'pen' || (e.pointerType === 'mouse' && e.button === 0)));
    if (asTouch) {
      if (drawingId !== null) return; // palm rejection while the pen is down
      if (e.pointerType !== 'touch') e.preventDefault();
      if (pending) pending = null; // second finger: pan / zoom instead of drawing
      else if (!ro && touches.size === 0 && sink.mode?.fingerDraw) {
        pending = { id: e.pointerId, t: performance.now(), samples: [x, y, 0.5] };
      }
      if (!pending && touches.size === 0 && (ro ? !!sink.grabReadOnly?.(x, y) : sink.grab(x, y))) {
        drawingId = e.pointerId;
        drawingIsPen = false;
        capture(e.pointerId);
        sink.strokeStart(x, y, 0.5);
        return;
      }
      taps.press(e.pointerId, x, y, performance.now());
      if (touches.size === 0) tap = { id: e.pointerId, x, y, t: performance.now(), ok: true };
      else if (tap) tap.ok = false;
      touches.set(e.pointerId, { x, y });
      capture(e.pointerId);
      return;
    }
    if (e.pointerType === 'mouse' && e.button === 2 && drawingId === null) { sink.context(x, y); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drawingId !== null) return;
    e.preventDefault();
    drawingId = e.pointerId;
    drawingIsPen = e.pointerType === 'pen';
    taps.veto();
    touches.clear();
    pending = null; // a resting finger/palm (finger drawing) must not take over the pen stroke
    tap = null;
    capture(e.pointerId);
    sink.strokeStart(x, y, pressureOf(e));
  };

  const onMove = (e: PointerEvent) => {
    if (pending?.id === e.pointerId && drawingId === null) {
      const x = e.clientX - rect.left, y = e.clientY - rect.top, p = pending;
      p.samples.push(x, y, 0.5);
      if (Math.hypot(x - p.samples[0], y - p.samples[1]) < FINGER_PX && performance.now() - p.t < FINGER_MS) return;
      pending = null;
      tap = null;
      taps.veto();
      touches.delete(p.id);
      drawingId = p.id;
      drawingIsPen = false;
      sink.strokeStart(p.samples[0], p.samples[1], 0.5);
      sink.strokeMove(p.samples.slice(3), []);
      return;
    }
    if (e.pointerId === drawingId) {
      const list = e.getCoalescedEvents?.() ?? [];
      const events = list.length > 0 ? list : [e];
      const samples: number[] = [];
      for (const ev of events) samples.push(ev.clientX - rect.left, ev.clientY - rect.top, pressureOf(ev));
      const predicted: number[] = [];
      const pred = typeof e.getPredictedEvents === 'function' ? e.getPredictedEvents() : [];
      for (let i = 0; i < pred.length && i < MAX_PREDICTED; i++) {
        predicted.push(pred[i].clientX - rect.left, pred[i].clientY - rect.top);
      }
      sink.strokeMove(samples, predicted);
      return;
    }
    const t = touches.get(e.pointerId);
    if (!t) { if (e.buttons === 0 && e.pointerType === 'pen') sink.hover?.(e.clientX - rect.left, e.clientY - rect.top); return; }
    if (drawingId !== null) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    taps.move(e.pointerId, x, y);
    if (tap?.id === e.pointerId && Math.hypot(x - tap.x, y - tap.y) >= TAP_PX) tap.ok = false;
    const ids = [...touches.keys()].slice(0, 2);
    if (ids.length === 2 && ids.includes(e.pointerId)) {
      const a = touches.get(ids[0])!;
      const b = touches.get(ids[1])!;
      const mx0 = (a.x + b.x) / 2, my0 = (a.y + b.y) / 2;
      const d0 = Math.hypot(a.x - b.x, a.y - b.y);
      t.x = x; t.y = y;
      const mx1 = (a.x + b.x) / 2, my1 = (a.y + b.y) / 2;
      const d1 = Math.hypot(a.x - b.x, a.y - b.y);
      if (d0 > 1 && d1 > 1) sink.zoom(mx0, my0, d1 / d0);
      sink.pan(mx1 - mx0, my1 - my0);
    } else if (ids.length === 1) {
      sink.pan(x - t.x, y - t.y);
      t.x = x; t.y = y;
    } else {
      t.x = x; t.y = y;
    }
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId === drawingId) {
      drawingId = null;
      sink.strokeEnd(); // on pointercancel too: keep what was drawn rather than lose it
    }
    const wasPending = pending?.id === e.pointerId;
    if (wasPending) pending = null;
    let used = false;
    if (tap?.id === e.pointerId) {
      const t = tap;
      tap = null;
      used = t.ok && e.type === 'pointerup' && touches.size === 1 && performance.now() - t.t < TAP_MS && !!sink.tap?.(t.x, t.y);
      if (wasPending && !used && e.type === 'pointerup') { sink.strokeStart(t.x, t.y, 0.5); sink.strokeEnd(); } // a dot
    }
    const ft = taps.release(e.pointerId, performance.now(), e.type === 'pointercancel');
    if (ft && (ft.fingers > 1 || (!used && !wasPending))) sink.fingerTap?.(ft);
    if (touches.delete(e.pointerId) && touches.size === 0) sink.panEnd?.();
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };

  const onLeave = (e: PointerEvent) => { if (e.pointerType === 'pen') sink.leave?.(); };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (drawingId !== null) return;
    rect = el.getBoundingClientRect();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1;
    if (e.ctrlKey || e.metaKey) {
      sink.zoom(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * unit * 0.01));
    } else {
      sink.pan(-e.deltaX * unit, -e.deltaY * unit, true);
    }
  };

  // Safari (macOS trackpad) sends gesture events for pinch. On iOS touches already handle it.
  const onGestureStart = (e: Event) => { e.preventDefault(); gestureScale = (e as GestureLike).scale || 1; };
  const onGestureChange = (e: Event) => {
    e.preventDefault();
    const g = e as GestureLike;
    if (touches.size > 0 || drawingId !== null || !g.scale || sink.mode?.unfocused) return;
    rect = el.getBoundingClientRect();
    sink.zoom(g.clientX - rect.left, g.clientY - rect.top, g.scale / gestureScale);
    gestureScale = g.scale;
  };
  const prevent = (e: Event) => e.preventDefault();

  const isField = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName));
  const preventSelect = (e: Event) => { if (!isField(e.target)) e.preventDefault(); };

  const onKey = (e: KeyboardEvent) => {
    if (isField(e.target) || sink.mode?.readOnly || sink.mode?.unfocused) return;
    if (sink.key(e)) { e.preventDefault(); return; }
    if (!(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) sink.redo(); else sink.undo(); }
    else if (k === 'y' && e.ctrlKey) { e.preventDefault(); sink.redo(); }
  };

  const opts = { passive: false } as const;
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('wheel', onWheel, opts);
  el.addEventListener('touchstart', prevent, opts);
  el.addEventListener('touchmove', prevent, opts);
  if (global) {
    document.addEventListener('gesturestart', onGestureStart, opts);
    document.addEventListener('gesturechange', onGestureChange, opts);
    document.addEventListener('gestureend', prevent, opts);
    document.addEventListener('contextmenu', prevent);
    document.addEventListener('selectstart', preventSelect);
    window.addEventListener('keydown', onKey);
  }

  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onUp);
    el.removeEventListener('pointerleave', onLeave);
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('touchstart', prevent);
    el.removeEventListener('touchmove', prevent);
    document.removeEventListener('gesturestart', onGestureStart);
    document.removeEventListener('gesturechange', onGestureChange);
    document.removeEventListener('gestureend', prevent);
    document.removeEventListener('contextmenu', prevent);
    document.removeEventListener('selectstart', preventSelect);
    window.removeEventListener('keydown', onKey);
  };
}
