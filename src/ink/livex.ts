/** Live (incremental) drawing of pencil and dashed strokes; the plain pen uses LiveStroke as is. */
import { segmentLength, setDash } from './dash';
import { LiveStroke } from './live';
import { drawDot, pathSegment, quantWidth } from './pen';
import { drawPencilDot, drawPencilSegments, grainStyle } from './pencil';
import { nextLevelPressure, strokePressure } from './tuned';
import type { Stroke } from './types';
import { pencilLevel, pencilStyle } from './width';

export class LivePencil extends LiveStroke {
  private levels: number[] = [];
  private lp: number | undefined;
  private readonly st = pencilStyle(this.stroke.style);

  protected push(x: number, y: number, pressure: number): boolean {
    const prev = this.lp;
    this.lp = nextLevelPressure(prev, strokePressure(this.stroke, pressure));
    this.levels.push(pencilLevel(this.st, this.lp));
    if (super.push(x, y, pressure)) return true;
    this.levels.pop();
    this.lp = prev;
    return false;
  }

  protected drawPiece(i: number): void {
    const s = this.stroke;
    if (i === 0) drawPencilDot(this.ctx, s, this.color, quantWidth(this.widths[0], s.size), this.levels[0]);
    else drawPencilSegments(this.ctx, s, this.color, this.widths, this.levels, i - 1, i);
  }

  protected drawTailNow(predicted: number[]): void {
    if (this.levels.length) this.ctx.strokeStyle = grainStyle(this.ctx, this.color, this.levels[this.levels.length - 1], this.stroke.id);
    super.drawTailNow(predicted);
  }
}

/** Dashed / dotted ball pen: constant width, each segment stroked with its own dash phase. */
export class LiveDash extends LiveStroke {
  /** Phase at the start of segment k; the last entry is the phase of the tail. */
  private offsets: number[] = [0];

  protected push(x: number, y: number, pressure: number): boolean {
    const p = this.stroke.pts;
    if (!super.push(x, y, pressure)) return false;
    const n = p.length / 3;
    this.widths[n - 1] = this.stroke.size; // constant width (the tail reads it)
    if (n >= 2) this.offsets.push(this.offsets[n - 2] + segmentLength(p, n - 2));
    return true;
  }

  protected drawPiece(i: number): void {
    const s = this.stroke;
    if (i === 0) { this.ctx.setLineDash([]); drawDot(this.ctx, s.pts[0], s.pts[1], s.size); return; }
    setDash(this.ctx, s.dash!, s.size, this.offsets[i - 1]);
    this.ctx.lineWidth = s.size;
    this.ctx.beginPath();
    pathSegment(this.ctx, s.pts, i - 1);
    this.ctx.stroke();
  }

  protected drawTailNow(predicted: number[]): void {
    const s = this.stroke;
    setDash(this.ctx, s.dash!, s.size, this.offsets[this.offsets.length - 1]);
    super.drawTailNow(predicted);
  }
}

/** Live renderer for a stroke (decided once at stroke start). */
export function liveFor(ctx: CanvasRenderingContext2D, s: Stroke, color: string): LiveStroke {
  if (s.tool === 'pencil') return new LivePencil(ctx, s, color);
  if (s.dash) return new LiveDash(ctx, s, color);
  return new LiveStroke(ctx, s, color);
}
