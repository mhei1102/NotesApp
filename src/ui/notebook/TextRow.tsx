import type { ReactNode } from 'react';
import { TEXT_BGS, type TextStyle } from '../../ink';
import type { TextAlign, TextFont } from '../../model/types';
import { S } from '../strings';
import { AlignIcon, BgIcon } from '../toolIcons';

const FONTS: TextFont[] = ['sans', 'serif', 'mono'];
const ALIGNS: TextAlign[] = ['left', 'center', 'right'];
const BGS: (string | null)[] = [null, ...TEXT_BGS];
const FONT_FAMILY: Record<TextFont, string> = { sans: 'inherit', serif: 'Songti TC, Georgia, serif', mono: 'ui-monospace, Menlo, monospace' };
export const MIN_FONT = 10;
export const MAX_FONT = 72;

export function Pick({ label, on, onClick, children, className = 'btn tool' }: {
  label: string; on?: boolean; onClick(r: DOMRect): void; children: ReactNode; className?: string;
}) {
  return (
    <button type="button" className={className} aria-label={label} aria-pressed={on}
      onClick={(e) => onClick(e.currentTarget.getBoundingClientRect())}>{children}</button>
  );
}

export function Colors({ list, names, value, onPick }: {
  list: string[]; names?: string[]; value: (c: string, i: number) => boolean; onPick(i: number, r: DOMRect): void;
}) {
  return (
    <div className="group">
      {list.map((c, i) => (
        <Pick key={i} className="btn swatch" label={names?.[i] ?? `${S.colorSlot} ${i + 1}`} on={value(c, i)} onClick={(r) => onPick(i, r)}>
          <span style={{ background: c }} />
        </Pick>
      ))}
    </div>
  );
}

/** Row 2 for text: font, size, colour slots, bold/italic, alignment, background. */
export function TextRow({ st, on, colors, onColor }: { st: TextStyle; on(p: Partial<TextStyle>): void; colors: string[]; onColor(i: number, r: DOMRect): void }) {
  const size = (d: number) => on({ fontSize: Math.min(MAX_FONT, Math.max(MIN_FONT, Math.round(st.fontSize) + d)) });
  const bgIdx = Math.max(0, BGS.indexOf(st.bg));
  return (
    <>
      <div className="group">
        {FONTS.map((f) => (
          <Pick key={f} label={S.fonts[f]} on={st.font === f} onClick={() => on({ font: f })}>
            <span className="aa" style={{ fontFamily: FONT_FAMILY[f] }}>Aa</span>
          </Pick>
        ))}
      </div>
      <span className="divider" />
      <div className="group stepper" role="group" aria-label={S.fontSize}>
        <button type="button" className="btn" aria-label={S.smaller} disabled={st.fontSize <= MIN_FONT} onClick={() => size(-1)}>−</button>
        <span className="step-value" aria-live="polite">{Math.round(st.fontSize)}</span>
        <button type="button" className="btn" aria-label={S.bigger} disabled={st.fontSize >= MAX_FONT} onClick={() => size(1)}>+</button>
      </div>
      <span className="divider" />
      <Colors list={colors} value={(c) => st.color === c} onPick={onColor} />
      <span className="divider" />
      <div className="group">
        <Pick label={S.bold} on={st.bold} onClick={() => on({ bold: !st.bold })}><b className="aa">B</b></Pick>
        <Pick label={S.italic} on={st.italic} onClick={() => on({ italic: !st.italic })}><i className="aa serif">I</i></Pick>
      </div>
      <span className="divider" />
      <div className="group">
        {ALIGNS.map((a) => (
          <Pick key={a} label={S.aligns[a]} on={st.align === a} onClick={() => on({ align: a })}><AlignIcon align={a} /></Pick>
        ))}
        <Pick className="btn" label={`${S.textBg}：${S.textBgs[bgIdx]}`} onClick={() => on({ bg: BGS[(bgIdx + 1) % BGS.length] })}>
          <BgIcon color={st.bg} />
        </Pick>
      </div>
    </>
  );
}
