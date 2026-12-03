import type { Paper, PaperColor } from '../model/types';
import { bgMatrix, bgSize, rotationOf } from './bgframe';
import type { PaperGeometry } from './paperGeo';
import { paperGeometry } from './paperTemplates';

export { CORNELL_CUE, CORNELL_HEADER, CORNELL_SUMMARY, GRID_PITCH, paperScale, RULE_GAP, RULE_TOP, type PaperGeometry } from './paperGeo';
export { paperGeometry } from './paperTemplates';

/** Desk behind the pages (app chrome: follows the light / dark appearance). */
export { DESK_COLOR, setDeskColor } from './desk';

export const PAPER_FILL: Record<PaperColor, string> = {
  white: '#ffffff', cream: '#fbf6e6', dark: '#1f2125', grey: '#eff0f1', green: '#eef5e9', blue: '#ecf2f9', pink: '#fbeff1',
};
export const LINE: Record<PaperColor, string> = {
  white: '#d5dde6', cream: '#e3d8bb', dark: '#3b3f46', grey: '#d1d5da', green: '#cddfc2', blue: '#c9d9ea', pink: '#ecd1d7',
};
export const ACCENT: Record<PaperColor, string> = {
  white: '#b9c4d1', cream: '#cfc19d', dark: '#565b64', grey: '#b3b9c1', green: '#adc69f', blue: '#a6bed8', pink: '#d9afb9',
};
export const DOT: Record<PaperColor, string> = {
  white: '#b7c0cc', cream: '#cbbf9f', dark: '#5a5f68', grey: '#adb3bb', green: '#a7c099', blue: '#a2b9d3', pink: '#d4a9b3',
};

/** Default pen black swaps to near-white on dark paper at render time (stored data unchanged). */
const SWAP: Record<string, string> = { '#1d1d1f': '#f2f2f2', '#f2f2f2': '#1d1d1f' };
export const inkColor = (color: string, dark: boolean) => (dark ? SWAP[color.toLowerCase()] ?? color : color);

const geoCache = new Map<string, PaperGeometry>();
function cachedGeometry(t: Paper['template'], w: number, h: number): PaperGeometry {
  const k = `${t}|${w}|${h}`;
  let g = geoCache.get(k);
  if (!g) {
    if (geoCache.size > 200) geoCache.clear();
    g = paperGeometry(t, w, h);
    geoCache.set(k, g);
  }
  return g;
}

/** Lines snapped to device-pixel centres (px = device px per unit) so hairlines stay even. */
function strokeLines(ctx: CanvasRenderingContext2D, flat: number[], color: string, width: number, px: number): void {
  if (flat.length === 0) return;
  const sn = (v: number) => (Math.floor(v * px) + 0.5) / px;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const [x0, y0, x1, y1] = [flat[i], flat[i + 1], flat[i + 2], flat[i + 3]];
    if (x0 === x1) { ctx.moveTo(sn(x0), y0); ctx.lineTo(sn(x1), y1); } else if (y0 === y1) { ctx.moveTo(x0, sn(y0)); ctx.lineTo(x1, sn(y1)); } else { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
  }
  ctx.stroke();
}

/**
 * Fill + lines for one page. Context transformed to page-local units; `px` = device pixels per
 * unit (keeps hairlines crisp at any zoom). `minDevicePx` keeps lines visible in tiny previews.
 * The template is laid out upright and turned by `paper.rotation` like any background.
 */
export function drawPaper(ctx: CanvasRenderingContext2D, paper: Paper, w: number, h: number, px: number, minDevicePx = 0): void {
  ctx.save();
  ctx.fillStyle = PAPER_FILL[paper.color] ?? PAPER_FILL.white;
  ctx.fillRect(0, 0, w, h);
  if (paper.template !== 'blank') {
    const r = rotationOf(paper);
    const { bw, bh } = bgSize(paper, w, h);
    if (r) ctx.transform(...bgMatrix(r, w, h));
    const g = cachedGeometry(paper.template, bw, bh);
    const c = paper.color in LINE ? paper.color : 'white';
    const floor = minDevicePx / px;
    strokeLines(ctx, g.lines, LINE[c], Math.max(floor, Math.min(0.8, 1 / px)), px);
    strokeLines(ctx, g.accents, ACCENT[c], Math.max(floor * 1.4, Math.min(1.2, 1.5 / px)), px);
    if (g.dots.length) {
      ctx.fillStyle = DOT[c];
      const rad = Math.max(0.75, 1.1 / px, floor);
      ctx.beginPath();
      for (let i = 0; i + 1 < g.dots.length; i += 2) {
        ctx.moveTo(g.dots[i] + rad, g.dots[i + 1]);
        ctx.arc(g.dots[i], g.dots[i + 1], rad, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
  ctx.restore();
}
