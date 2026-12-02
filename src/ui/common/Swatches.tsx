import { useEffect, useRef } from 'react';
import { drawPaper, PAPER_FILL } from '../../ink';
import { PAGE_SIZES, PAPER_COLORS, SIZE_IDS, sizeIdOf, type PageSizeId } from '../../model/paper';
import type { Paper, PaperColor } from '../../model/types';
import { OrientIcon } from '../paperIcons';
import { S } from '../strings';

/** Small live preview of a paper, drawn by the same code as the pages. */
export function PaperThumb({ paper, w, h, width = 44 }: { paper: Paper; w: number; h: number; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.round((width * h) / w);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const k = c.width / w;
    ctx.setTransform(k, 0, 0, c.height / h, 0, 0);
    // Thin floor: at picker size the pattern reads as a light texture, not a grey block.
    drawPaper(ctx, paper, w, h, k, 0.45 * dpr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.template, paper.color, paper.rotation, w, h, width, height]);
  return <canvas ref={ref} className="paper-preview" style={{ width, height }} aria-hidden="true" />;
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="swatch-row" role="radiogroup" aria-label={label}>{children}</div>;
}

export function PaperColorSwatches({ value, onChange }: { value: PaperColor; onChange(c: PaperColor): void }) {
  return (
    <Row label={S.paper}>
      {PAPER_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={S.paperColors[c]}
          className="dot-swatch" onClick={() => onChange(c)}>
          <span style={{ background: PAPER_FILL[c] }} />
        </button>
      ))}
    </Row>
  );
}

export function ColorDots({ colors, value, label, onChange }: { colors: string[]; value: string; label: string; onChange(c: string): void }) {
  return (
    <Row label={label}>
      {colors.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={label}
          className="dot-swatch" onClick={() => onChange(c)}>
          <span style={{ background: c }} />
        </button>
      ))}
    </Row>
  );
}

/** Size choice; 'same' = the size of the page it is relative to. */
/** A size choice; 'tpl' is a custom template's own size (w, h). */
export interface SizePick { id: PageSizeId | 'same' | 'tpl'; landscape: boolean; w?: number; h?: number }

/** The page size a custom template asks for: a standard size when it is one, else its own. */
export function templateSize(t: { w: number; h: number }): SizePick {
  const std = sizeIdOf(t.w, t.h);
  return std ?? { id: 'tpl', landscape: t.w > t.h, w: t.w, h: t.h };
}

export function resolveSize(p: SizePick, current?: { w: number; h: number }): { w: number; h: number } {
  const base = p.id === 'tpl' ? { w: p.w ?? 595, h: p.h ?? 842 } : p.id === 'same' ? (current ?? PAGE_SIZES.a4) : PAGE_SIZES[p.id];
  const isLand = base.w > base.h;
  return p.landscape === isLand ? { w: base.w, h: base.h } : { w: base.h, h: base.w };
}

export function SizePicker({ value, onChange, current }: { value: SizePick; onChange(v: SizePick): void; current?: { w: number; h: number } }) {
  const ids: (PageSizeId | 'same')[] = current ? ['same', ...SIZE_IDS] : SIZE_IDS;
  return (
    <div className="swatch-pair">
      <Row label={S.pageSize}>
        {ids.map((id) => {
          const { w, h } = resolveSize({ id, landscape: value.landscape }, current);
          const k = 30 / 1191;
          const name = id === 'same' ? S.sameSize : S.sizes[id];
          return (
            <button key={id} type="button" role="radio" aria-checked={value.id === id} aria-label={name}
              className="tile size-tile" onClick={() => onChange({ ...value, id })}>
              <span style={{ width: Math.max(8, w * k * 1.6), height: Math.max(8, h * k * 1.6) }} />
              <small>{id === 'same' ? '=' : name}</small>
            </button>
          );
        })}
      </Row>
      <span className="divider" />
      <Row label={S.pageSize}>
        {[false, true].map((land) => (
          <button key={String(land)} type="button" role="radio" aria-checked={value.landscape === land}
            aria-label={land ? S.landscape : S.portrait} className="tile orient-tile"
            onClick={() => onChange({ ...value, landscape: land })}><OrientIcon landscape={land} /></button>
        ))}
      </Row>
    </div>
  );
}
