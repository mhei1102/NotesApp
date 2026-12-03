/**
 * Row 2 while rich text is being edited: character styles (apply to the selected range, or to what
 * is typed next) and paragraph styles (apply to the paragraphs touched by the selection).
 * Commands go to the open editor through richBus; buttons never take focus from it.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LINE_HEIGHTS, type BlockType, type RunStyle } from '../../model/rich';
import type { TextAlign, TextFont } from '../../model/types';
import { CheckListIcon, BulletIcon, IndentIcon, LineHeightIcon, NumberIcon } from '../richIcons';
import { LinkIcon } from '../b11Icons';
import { S } from '../strings';
import { AlignIcon, BgIcon } from '../toolIcons';
import { richBus, type RichState } from './richBus';
import { Colors, MAX_FONT, MIN_FONT, Pick } from './TextRow';
import { ToolPopover } from './ToolOptions';

const FONTS: TextFont[] = ['sans', 'serif', 'mono'];
const FONT_FAMILY: Record<TextFont, string> = { sans: 'inherit', serif: 'Songti TC, Georgia, serif', mono: 'ui-monospace, Menlo, monospace' };
const ALIGNS: TextAlign[] = ['left', 'center', 'right'];
export const HIGHLIGHTS: (string | null)[] = [null, '#fff59d', '#c5f0c0', '#bfe0ff', '#ffc9de'];
const BLOCKS: (BlockType | undefined)[] = [undefined, 'h', 'title'];
const Div = () => <span className="divider" />;

export function useRichState(): RichState | null {
  const [s, setS] = useState<RichState | null>(richBus.get());
  useEffect(() => richBus.on(setS), []);
  return s;
}

/** Alignment is one button that cycles; rarely used controls (strike, indent, line height, block, strike done) sit in "more" so the row fits at 1024 px. */
export function RichRow({ s, colors, onLink }: { s: RichState; colors: string[]; onLink?(): void }) {
  const [more, setMore] = useState<DOMRect | null>(null);
  const st = s.style, p = s.para, base = s.base;
  const font = st.font ?? base.font, size = st.size ?? base.fontSize, color = st.color ?? base.color;
  const b = st.b ?? base.bold, i = st.i ?? base.italic;
  const hl = Math.max(0, HIGHLIGHTS.indexOf(st.bg ?? null));
  const lh = (LINE_HEIGHTS as readonly number[]).indexOf(p.lh ?? 1.3);
  const blk = BLOCKS.indexOf(p.block);
  const align = p.align ?? base.align;
  const style = (patch: RunStyle) => richBus.run({ k: 'style', patch });
  const setSize = (d: number) => style({ size: Math.min(MAX_FONT, Math.max(MIN_FONT, Math.round(size) + d)) });
  const list = (l: 'bullet' | 'number' | 'check') => richBus.run({ k: 'para', patch: { list: p.list === l ? undefined : l } });
  return (
    <>
      <div className="group">
        {FONTS.map((f) => (
          <Pick key={f} label={S.fonts[f]} on={font === f} onClick={() => style({ font: f })}>
            <span className="aa" style={{ fontFamily: FONT_FAMILY[f] }}>Aa</span>
          </Pick>
        ))}
      </div>
      <Div />
      <div className="group stepper" role="group" aria-label={S.fontSize}>
        <button type="button" className="btn" aria-label={S.smaller} disabled={size <= MIN_FONT} onClick={() => setSize(-1)}>−</button>
        <span className="step-value" aria-live="polite">{Math.round(size)}</span>
        <button type="button" className="btn" aria-label={S.bigger} disabled={size >= MAX_FONT} onClick={() => setSize(1)}>+</button>
      </div>
      <Div />
      <Colors list={colors} value={(c) => color === c} onPick={(k) => style({ color: colors[k] })} />
      <Div />
      <div className="group">
        <Pick label={S.bold} on={b} onClick={() => richBus.run({ k: 'toggle', key: 'b' })}><b className="aa">B</b></Pick>
        <Pick label={S.italic} on={i} onClick={() => richBus.run({ k: 'toggle', key: 'i' })}><i className="aa serif">I</i></Pick>
        <Pick label={S.rich.underline} on={!!st.u} onClick={() => richBus.run({ k: 'toggle', key: 'u' })}><u className="aa">U</u></Pick>
        <Pick className="btn" label={`${S.rich.highlight}：${hl ? hl : S.rich.none}`} on={hl > 0}
          onClick={() => style({ bg: HIGHLIGHTS[(hl + 1) % HIGHLIGHTS.length] ?? undefined })}><BgIcon color={HIGHLIGHTS[hl]} /></Pick>
      </div>
      <Div />
      <div className="group">
        <Pick label={S.aligns[align]} onClick={() => richBus.run({ k: 'para', patch: { align: ALIGNS[(ALIGNS.indexOf(align) + 1) % ALIGNS.length] } })}><AlignIcon align={align} /></Pick>
        <Pick label={S.rich.lists.bullet} on={p.list === 'bullet'} onClick={() => list('bullet')}><BulletIcon /></Pick>
        <Pick label={S.rich.lists.number} on={p.list === 'number'} onClick={() => list('number')}><NumberIcon /></Pick>
        <Pick label={S.rich.lists.check} on={p.list === 'check'} onClick={() => list('check')}><CheckListIcon /></Pick>
        {onLink && (
          <button type="button" className="btn tool" aria-label={S.link} aria-pressed={!!st.link} disabled={!s.range && !st.link} onClick={onLink}><LinkIcon /></button>
        )}
        <Pick label={S.textMore} on={!!more} onClick={(r) => setMore(more ? null : r)}><span className="aa">⋯</span></Pick>
      </div>
      {more && createPortal(
        <ToolPopover anchor={more} onClose={() => setMore(null)}>
          <div className="group">
            <Pick label={S.rich.strike} on={!!st.s} onClick={() => richBus.run({ k: 'toggle', key: 's' })}><s className="aa">S</s></Pick>
            <Pick label={S.rich.indentLess} onClick={() => richBus.run({ k: 'indent', d: -1 })}><IndentIcon out /></Pick>
            <Pick label={S.rich.indentMore} onClick={() => richBus.run({ k: 'indent', d: 1 })}><IndentIcon /></Pick>
          </div>
          <div className="group">
            <Pick className="btn chip" label={`${S.rich.lineHeight} ${p.lh ?? 1.3}`}
              onClick={() => richBus.run({ k: 'para', patch: { lh: LINE_HEIGHTS[(lh + 1) % LINE_HEIGHTS.length] } })}>
              <LineHeightIcon /><span>{p.lh ?? 1.3}</span>
            </Pick>
            <Pick className="btn chip" label={S.rich.blocks[p.block ?? 'body']}
              onClick={() => richBus.run({ k: 'para', patch: { block: BLOCKS[(blk + 1) % BLOCKS.length] } })}>
              {S.rich.blocks[p.block ?? 'body']}
            </Pick>
            <Pick className="btn chip" label={S.rich.strikeDone} on={s.strikeDone} onClick={() => richBus.run({ k: 'strikeDone' })}>
              <s>{S.rich.lists.check}</s>
            </Pick>
          </div>
        </ToolPopover>,
        document.body,
      )}
    </>
  );
}
