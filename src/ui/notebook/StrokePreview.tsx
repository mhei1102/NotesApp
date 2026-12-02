import { useEffect, useRef } from 'react';
import { drawStroke, type PenStyle } from '../../ink';
import type { Stroke } from '../../model/types';
import type { PresetTool } from '../presets';

const W = 220, H = 56;

/** Sample stroke drawn with the real renderer: style, colour, size (and highlighter opacity). */
export function StrokePreview({ tool, style, color, size, alpha }: {
  tool: PresetTool; style: PenStyle; color: string; size: number; alpha: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = W * dpr; c.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    const pts: number[] = [];
    const n = 48;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      pts.push(24 + t * (W - 48), H / 2 + Math.sin(t * Math.PI * 2) * (H / 2 - 16), 0.25 + 0.65 * Math.sin(t * Math.PI));
    }
    if (tool === 'shape') { pts.length = 0; pts.push(24, H / 2, 0.5, W - 24, H / 2, 0.5); }
    const s: Stroke = {
      type: 'stroke', id: 'preview', tool: tool === 'highlighter' ? 'highlighter' : 'pen', color,
      // Shapes have an even outline: a ball-pen line at pressure 0.5 has exactly `size` width.
      size, pts,
      ...(tool === 'highlighter' ? { alpha } : tool === 'pen' && style !== 'fountain' ? { style } : tool === 'shape' ? { style: 'ball' as const } : {}),
    };
    drawStroke(ctx, s);
  }, [tool, style, color, size, alpha]);
  return <canvas ref={ref} className="stroke-preview" style={{ width: W, height: H }} aria-hidden="true" />;
}
