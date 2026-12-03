import { boxesOverlap, type Box } from './geometry';
import { drawDot, drawSegments, drawTail, nextWidth, quantWidth, segmentBox, setInkStyle } from './pen';
import { isTuned, tunedWidth } from './tuned';
import { sampleWidth, type PenStyle } from './width';
import type { Stroke } from './types';

export function clearCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

/**
 * The stroke being drawn, rendered incrementally on the live canvas.
 * Finished segments are drawn once. The tail (last half-segment + predicted points) changes on
 * every move, so its bounding box is cleared and any finished pieces inside it are redrawn,
 * clipped to that box. Highlighter is drawn opaque here; the canvas element carries the alpha.
 */
export class LiveStroke {
  protected widths: number[] = [];
  /** Box per drawn piece: index 0 is the start dot, index k+1 is segment k. */
  private boxes: Box[] = [];
  private tailBox: Box | null = null;
  /** Pencil or non-default pen settings: widths come from tuned.ts (read once, here). */
  private readonly tuned: boolean;

  /** `color`: display colour (may differ from the stored one on dark paper). */
  constructor(protected ctx: CanvasRenderingContext2D, readonly stroke: Stroke, protected color = stroke.color) {
    this.tuned = isTuned(stroke);
  }

  get count(): number {
    return this.stroke.pts.length / 3;
  }

  /** samples: flat [x, y, p, ...]; predicted: flat [x, y, ...] (not stored). */
  extend(samples: number[], predicted: number[]): void {
    const ctx = this.ctx;
    ctx.save();
    setInkStyle(ctx, this.color);
    this.eraseTail();
    for (let i = 0; i + 2 < samples.length; i += 3) this.push(samples[i], samples[i + 1], samples[i + 2]);
    this.drawTailNow(predicted);
    ctx.restore();
  }

  /** Full repaint (after resize / DPR change). */
  redrawAll(): void {
    clearCanvas(this.ctx);
    const n = this.count;
    if (n === 0) return;
    const ctx = this.ctx;
    ctx.save();
    setInkStyle(ctx, this.color);
    for (let i = 0; i < this.boxes.length; i++) this.drawPiece(i);
    this.drawTailNow([]);
    ctx.restore();
  }

  /** False for a duplicate sample (not stored). */
  protected push(x: number, y: number, pressure: number): boolean {
    const s = this.stroke;
    const p = s.pts;
    const n = this.count;
    let d2 = 0;
    if (n > 0) {
      const dx = x - p[p.length - 3];
      const dy = y - p[p.length - 2];
      d2 = dx * dx + dy * dy;
      if (d2 < 0.0004) return false; // duplicate sample
    }
    p.push(x, y, pressure);
    const prev = this.widths[this.widths.length - 1];
    const style = s.style;
    this.widths.push(s.tool === 'highlighter' ? s.size
      : this.tuned ? tunedWidth(s, prev, pressure, Math.sqrt(d2), n)
      : !style || style === 'fountain' ? nextWidth(prev, s.size, pressure)
        : sampleWidth(style as PenStyle, s.size, prev, pressure, Math.sqrt(d2), n));
    if (n === 0) {
      const w = quantWidth(this.widths[0], s.size);
      this.boxes.push({ x0: x - w, y0: y - w, x1: x + w, y1: y + w });
    } else {
      const k = n - 1; // segment that just became final
      this.boxes.push(segmentBox(p, k, quantWidth(this.widths[k], s.size)));
    }
    this.drawPiece(this.boxes.length - 1);
    return true;
  }

  protected drawPiece(i: number): void {
    const s = this.stroke;
    if (i === 0) drawDot(this.ctx, s.pts[0], s.pts[1], quantWidth(this.widths[0], s.size));
    else drawSegments(this.ctx, s.pts, this.widths, s.size, i - 1, i);
  }

  private eraseTail(): void {
    const b = this.tailBox;
    if (!b) return;
    this.tailBox = null;
    const ctx = this.ctx;
    const m = ctx.getTransform();
    // Snap the dirty rect to whole device pixels so clear + redraw leaves no seams.
    const X0 = Math.floor(b.x0 * m.a + m.e) - 1;
    const Y0 = Math.floor(b.y0 * m.d + m.f) - 1;
    const X1 = Math.ceil(b.x1 * m.a + m.e) + 1;
    const Y1 = Math.ceil(b.y1 * m.d + m.f) + 1;
    const pad = 2 / m.a;
    const hit: Box = { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(X0, Y0, X1 - X0, Y1 - Y0);
    ctx.clip();
    ctx.clearRect(X0, Y0, X1 - X0, Y1 - Y0);
    ctx.setTransform(m);
    for (let i = 0; i < this.boxes.length; i++) if (boxesOverlap(this.boxes[i], hit)) this.drawPiece(i);
    ctx.restore();
  }

  protected drawTailNow(predicted: number[]): void {
    const s = this.stroke;
    if (this.count === 0) return;
    const w = quantWidth(this.widths[this.widths.length - 1], s.size);
    this.tailBox = drawTail(this.ctx, s.pts, w, predicted);
  }
}
