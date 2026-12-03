/** Laser pointer: a glowing trail on the live canvas that fades after the pointer lifts. Nothing is stored. */
import { liveStyle, type Gesture } from './ctx';
import { prepareLive, type Scene } from './scene';
import { toPage } from './view';

export const LASER_FADE_MS = 1200;
const COLOR = '#ff2d2d';

interface Trail { pts: number[]; end: number | null }

export class Laser {
  private trails: Trail[] = [];
  private raf = 0;

  /** `dot()`: only a dot that follows the pointer, no trail. */
  constructor(private s: Scene, private el: HTMLCanvasElement, private dot: () => boolean = () => false) {}

  get visible(): boolean { return this.trails.length > 0; }

  start(sx: number, sy: number): Gesture {
    liveStyle(this.el);
    const trail: Trail = { pts: [...toPage(this.s.view, sx, sy)], end: null };
    this.trails.push(trail);
    this.draw();
    return {
      move: (samples) => {
        for (let i = 0; i + 2 < samples.length; i += 3) trail.pts.push(...toPage(this.s.view, samples[i], samples[i + 1]));
        if (this.dot() && trail.pts.length > 2) trail.pts = trail.pts.slice(-2);
        if (!this.raf) this.draw();
      },
      end: () => { trail.end = performance.now(); this.loop(); },
      redraw: () => this.draw(),
    };
  }

  /** Drop every trail at once (tool change, dispose). */
  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (!this.trails.length) return;
    this.trails = [];
    prepareLive(this.s, null);
  }

  private loop(): void {
    if (this.raf) return;
    const tick = () => {
      this.raf = 0;
      this.draw();
      if (this.trails.some((t) => t.end !== null)) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private draw(): void {
    const { s } = this;
    const now = performance.now();
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.trails = this.trails.filter((t) => t.end === null || now - t.end < LASER_FADE_MS);
    prepareLive(s, null);
    const ctx = s.live;
    const k = s.dpr * s.view.scale;
    ctx.setTransform(k, 0, 0, k, s.dpr * s.view.tx, s.dpr * s.view.ty);
    const px = 1 / s.view.scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const t of this.trails) {
      const fade = t.end === null || reduced ? 1 : 1 - (now - t.end) / LASER_FADE_MS;
      const p = t.pts;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 12 * s.dpr;
      ctx.strokeStyle = ctx.fillStyle = COLOR;
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      };
      path();
      ctx.lineWidth = 4 * px;
      ctx.stroke();
      // Dot at the tip (all there is while the pointer stands still).
      const x = p[p.length - 2], y = p[p.length - 1];
      ctx.beginPath(); ctx.arc(x, y, 4 * px, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = ctx.fillStyle = 'rgba(255, 236, 236, 0.95)';
      ctx.lineWidth = 1.5 * px;
      path();
      ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 1.6 * px, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }
}
