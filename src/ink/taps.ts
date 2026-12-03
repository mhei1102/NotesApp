/**
 * Finger taps, pure: a touch sequence (first finger down → last finger up) is a tap when no finger
 * moved TAP_MOVE px and it lasted under TAP_MS, and no pen stroke happened meanwhile.
 * TapGestures turns taps into actions: 2 fingers = undo (or fit width when tapped twice),
 * 3 fingers = redo, one finger tapped twice = toggle zoom.
 */
export const TAP_MOVE = 10;
export const TAP_MS = 250;
/** Second tap of a double tap: within DOUBLE_MS of the first and DOUBLE_PX of it. */
export const DOUBLE_MS = 300;
export const DOUBLE_PX = 40;

export interface Tap { fingers: number; x: number; y: number; t: number }

export class TapTracker {
  private down = new Map<number, { x: number; y: number }>();
  private start = 0;
  private max = 0;
  private spoiled = false;
  private sx = 0;
  private sy = 0;

  /** A finger touches. `penBusy`: a pen stroke is in progress (palm). */
  press(id: number, x: number, y: number, t: number, penBusy = false): void {
    if (this.down.size === 0) { this.start = t; this.max = 0; this.spoiled = false; this.sx = 0; this.sy = 0; }
    if (penBusy) this.spoiled = true;
    this.down.set(id, { x, y });
    this.sx += x; this.sy += y;
    this.max = Math.max(this.max, this.down.size);
  }

  move(id: number, x: number, y: number): void {
    const d = this.down.get(id);
    if (d && Math.hypot(x - d.x, y - d.y) >= TAP_MOVE) this.spoiled = true;
  }

  /** A pen stroke started: whatever the fingers are doing is not a tap. */
  veto(): void { if (this.down.size) this.spoiled = true; }

  /** A finger lifts (`cancel`: pointercancel). Returns the tap when this was the last finger of one. */
  release(id: number, t: number, cancel = false): Tap | null {
    if (!this.down.delete(id)) return null;
    if (cancel) this.spoiled = true;
    if (this.down.size > 0) return null;
    if (this.spoiled || t - this.start >= TAP_MS) return null;
    return { fingers: this.max, x: this.sx / this.max, y: this.sy / this.max, t };
  }
}

export type TapAction = 'undo' | 'redo' | 'fit' | 'toggleZoom';

/**
 * Taps → actions. A two-finger tap waits DOUBLE_MS for a second one when double taps are on (then it
 * is "fit width", not undo twice). `flush(now)` releases a waiting action once its window is over.
 */
export class TapGestures {
  private pending: Tap | null = null;
  private lastOne: Tap | null = null;

  constructor(private opts: { taps: () => boolean; double: () => boolean }) {}

  tap(tp: Tap): TapAction[] {
    const out = this.flush(tp.t);
    if (tp.fingers === 1) {
      const prev = this.lastOne;
      this.lastOne = tp;
      if (prev && this.opts.double() && tp.t - prev.t < DOUBLE_MS && Math.hypot(tp.x - prev.x, tp.y - prev.y) < DOUBLE_PX) {
        this.lastOne = null;
        out.push('toggleZoom');
      }
      return out;
    }
    this.lastOne = null;
    if (tp.fingers === 3) { if (this.opts.taps()) out.push('redo'); return out; }
    if (tp.fingers !== 2) return out;
    const p = this.pending;
    if (p && this.opts.double() && tp.t - p.t < DOUBLE_MS) { this.pending = null; out.push('fit'); return out; }
    if (this.opts.double()) this.pending = tp;
    else if (this.opts.taps()) out.push('undo');
    return out;
  }

  /** Is an action waiting (call flush after DOUBLE_MS)? */
  get waiting(): boolean { return this.pending !== null; }

  flush(now: number): TapAction[] {
    const p = this.pending;
    if (!p || now - p.t < DOUBLE_MS) return [];
    this.pending = null;
    return this.opts.taps() ? ['undo'] : [];
  }

  /** A stroke or pan happened: no double tap across it. */
  reset(): void { this.lastOne = null; }
}
