import { useRef } from 'react';
import { PEN_STYLES, TAPE_COLORS, TAPE_SIZES, type PenStyle, type TextStyle } from '../../ink';
import type { ShapeKind, TapePattern } from '../../model/types';
import { SIZE_RANGE, type PresetTool, type ToolPrefs } from '../presets';
import { S } from '../strings';
import { PenStyleIcon, ShapeIcon, TapePatternIcon } from '../toolIcons';
import { Colors, Pick, TextRow } from './TextRow';
import { SHAPE_KINDS } from './ToolOptions';

export type RowKind = PresetTool | 'tape' | null;
const PATTERNS: TapePattern[] = ['solid', 'stripes', 'grid'];

interface Props {
  kind: RowKind;
  prefs: ToolPrefs;
  /** A colour or size slot was tapped (select it, or edit it when it already is selected). */
  onSlot(tool: PresetTool, what: 'color' | 'size', i: number, anchor: DOMRect): void;
  onStyle(s: PenStyle): void;
  shape: ShapeKind;
  onShape(k: ShapeKind): void;
  text: TextStyle;
  onText(patch: Partial<TextStyle>): void;
  onTape(patch: Partial<ToolPrefs['tape']>): void;
}

/** On-screen dot diameter for a size slot. */
export function dotSize(tool: PresetTool, v: number): number {
  const [a, b] = SIZE_RANGE[tool];
  return Math.round(5 + 13 * Math.sqrt(Math.max(0, Math.min(1, (v - a) / (b - a)))));
}

const Div = () => <span className="divider" />;

function InkRow({ tool, p }: { tool: Exclude<PresetTool, 'text'>; p: Props }) {
  const pr = p.prefs.presets[tool];
  return (
    <>
      {tool === 'pen' && (
        <>
          <div className="group">
            {PEN_STYLES.map((st) => (
              <Pick key={st} label={S.penStyles[st]} on={p.prefs.penStyle === st} onClick={() => p.onStyle(st)}><PenStyleIcon style={st} /></Pick>
            ))}
          </div>
          <Div />
        </>
      )}
      <Colors list={pr.colors} value={(_, i) => pr.color === i} onPick={(i, r) => p.onSlot(tool, 'color', i, r)} />
      <Div />
      <div className="group">
        {pr.sizes.map((v, i) => {
          const d = dotSize(tool, v);
          return (
            <Pick key={i} className="btn size" label={S.strokeSizes[i]} on={pr.size === i} onClick={(r) => p.onSlot(tool, 'size', i, r)}>
              <span style={{ width: d, height: d }} />
            </Pick>
          );
        })}
      </div>
      {tool === 'shape' && (
        <>
          <Div />
          <div className="group">
            {SHAPE_KINDS.map((k) => (
              <Pick key={k} label={S.shapeKinds[k]} on={p.shape === k} onClick={() => p.onShape(k)}><ShapeIcon kind={k} /></Pick>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function TapeRow({ p }: { p: Props }) {
  const t = p.prefs.tape;
  return (
    <>
      <Colors list={TAPE_COLORS} names={S.tapeColors} value={(_, i) => t.color === i} onPick={(i) => p.onTape({ color: i })} />
      <Div />
      <div className="group">
        {PATTERNS.map((k) => (
          <Pick key={k} label={S.tapePatterns[k]} on={t.pattern === k} onClick={() => p.onTape({ pattern: k })}>
            <span style={{ color: TAPE_COLORS[t.color], display: 'flex' }}><TapePatternIcon pattern={k} /></span>
          </Pick>
        ))}
      </div>
      <Div />
      <div className="group" role="group" aria-label={S.tapeWidth}>
        {TAPE_SIZES.map((w, i) => (
          <Pick key={w} className="btn size" label={`${S.tapeWidth} ${S.strokeSizes[i]}`} on={t.size === i} onClick={() => p.onTape({ size: i })}>
            <span className="bar" style={{ height: Math.round(w / 3), background: TAPE_COLORS[t.color] }} />
          </Pick>
        ))}
      </div>
    </>
  );
}

/** Row 2 of the dock: options of the active tool. Fades in/out without moving the page. */
export function OptionsRow(p: Props) {
  const last = useRef<RowKind>(null);
  if (p.kind) last.current = p.kind;
  const kind = p.kind ?? last.current;
  return (
    <div className="dock row2" role="toolbar" aria-label={S.toolRow} data-show={p.kind ? 'true' : 'false'} aria-hidden={!p.kind}>
      {kind === 'text' && <TextRow st={p.text} on={p.onText} colors={p.prefs.presets.text.colors} onColor={(i, r) => p.onSlot('text', 'color', i, r)} />}
      {kind === 'tape' && <TapeRow p={p} />}
      {(kind === 'pen' || kind === 'highlighter' || kind === 'shape') && <InkRow tool={kind} p={p} />}
    </div>
  );
}
