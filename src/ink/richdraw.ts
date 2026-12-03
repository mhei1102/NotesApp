/** Canvas drawing of rich text layouts and text box frames (border, radius, shadow, fill). */
import type { BoxStyle } from '../model/rich';
import { inkColor } from './paper';
import type { RichLayout } from './richlayout';
import { fontCss } from './textlayout';

type C2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function roundRectPath(ctx: C2D, x: number, y: number, w: number, h: number, r: number): void {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Frame of a text box in its local units: shadow, fill (with opacity) and border. */
export function drawBoxFrame(ctx: C2D, w: number, h: number, fill: string | null, box: BoxStyle | undefined): void {
  const r = box?.radius ?? 0;
  if (fill || box?.shadow) {
    ctx.save();
    if (box?.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; }
    ctx.globalAlpha = fill ? (box?.fillAlpha ?? 1) : 1;
    ctx.fillStyle = fill ?? '#ffffff';
    if (!fill) ctx.globalAlpha = 0.01; // shadow only: an (almost) invisible body casts it
    if (r > 0) { roundRectPath(ctx, 0, 0, w, h, r); ctx.fill(); } else ctx.fillRect(0, 0, w, h); // fillRect: same edges as plain boxes
    ctx.restore();
  }
  if (box?.border) {
    const bw = box.borderWidth ?? 1;
    ctx.save();
    ctx.lineWidth = bw;
    ctx.strokeStyle = box.borderColor ?? '#1d1d1f';
    if (box.border === 'dashed') ctx.setLineDash([bw * 4, bw * 3]);
    roundRectPath(ctx, bw / 2, bw / 2, w - bw, h - bw, Math.max(0, r - bw / 2));
    ctx.stroke();
    ctx.restore();
  }
}

/** Linked text (and the link glyph on linked items). */
export const LINK_COLOR = '#2f6fd6';

/**
 * Text of a layout in local units. `onFill`: text sits on a coloured fill (colours kept as they are);
 * otherwise colours are adapted to dark paper. `strikeDone`: strike through checked items.
 */
export function drawRichText(ctx: C2D, l: RichLayout, dark: boolean, onFill: boolean, strikeDone = false): void {
  const col = (c: string) => (onFill ? c : inkColor(c, dark));
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  for (const ln of l.lines) {
    const done = !!l.paras[ln.para]?.checked;
    for (const f of ln.frags) {
      const st = f.st;
      if (st.hl) {
        ctx.fillStyle = st.hl;
        ctx.fillRect(f.x, ln.base - st.fontSize * 0.92, f.w, st.fontSize * 1.18);
      }
      ctx.globalAlpha = done ? 0.5 : 1;
      ctx.font = fontCss(st);
      ctx.textAlign = 'left';
      ctx.fillStyle = st.link ? LINK_COLOR : col(st.color);
      if (f.text.trim()) ctx.fillText(f.text, f.x, ln.base);
      const lw = Math.max(0.6, st.fontSize / 15);
      const line = (dy: number) => { ctx.fillRect(f.x, ln.base + dy - lw / 2, f.w, lw); };
      if (st.u || st.link) line(st.fontSize * 0.12);
      if (st.s || (done && strikeDone)) line(-st.fontSize * 0.3);
      ctx.globalAlpha = 1;
    }
  }
  for (const p of l.paras) {
    if (!p.list) continue;
    const st = p.strut;
    ctx.fillStyle = col(st.color);
    ctx.strokeStyle = col(st.color);
    if (p.box) {
      const b = p.box, lw = Math.max(1, st.fontSize / 14);
      ctx.lineWidth = lw;
      roundRectPath(ctx, b.x, b.y, b.w, b.h, b.w * 0.2);
      if (p.checked) {
        ctx.fill();
        ctx.strokeStyle = onFill || !dark ? '#ffffff' : '#1d1d1f';
        ctx.lineWidth = lw * 1.4;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.22, b.y + b.h * 0.52);
        ctx.lineTo(b.x + b.w * 0.42, b.y + b.h * 0.72);
        ctx.lineTo(b.x + b.w * 0.78, b.y + b.h * 0.3);
        ctx.stroke();
      } else ctx.stroke();
      continue;
    }
    ctx.font = fontCss({ ...st, bold: false, italic: false });
    if (p.list === 'number') { ctx.textAlign = 'right'; ctx.fillText(p.marker, p.mx + p.mw - st.fontSize * 0.3, p.base); }
    else { ctx.textAlign = 'center'; ctx.fillText(p.marker, p.mx + p.mw * 0.45, p.base); }
  }
  ctx.restore();
}
