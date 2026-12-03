import { useRef, useState, type ReactNode } from 'react';
import { PEN_STYLES, PENCIL_STYLES, TAPE_COLORS, type LassoKind, type PencilStyle, type PenStyle, type TextStyle } from '../../ink';
import type { ShapeKind, TapePattern } from '../../model/types';
import { PencilStyleIcon, RectLassoIcon, SelectAllIcon, SlidersIcon } from '../editIcons';
import { SIZE_RANGE, type PresetTool, type SizeTool, type ToolPrefs } from '../presets';
import { S } from '../strings';
import { LassoIcon, PenStyleIcon, ShapeIcon, TapePatternIcon } from '../toolIcons';
import { Colors, Pick, TextRow } from './TextRow';
import { SHAPE_KINDS, ToolPopover } from './ToolOptions';

export type RowKind = PresetTool | 'tape' | 'lasso' | null;
const LASSO_KINDS: LassoKind[] = ['ink', 'highlighter', 'shapes', 'text', 'images', 'tape'];
const PATTERNS: TapePattern[] = ['solid', 'stripes', 'grid'];

interface Props {
  kind: RowKind;
  prefs: ToolPrefs;
  /** A colour or size slot was tapped (select it, or edit it when it already is selected). */
  onSlot(tool: SizeTool, what: 'color' | 'size', i: number, anchor: DOMRect): void;
  onStyle(s: PenStyle): void;
  onPencil(s: PencilStyle): void;
  onLasso(patch: Partial<ToolPrefs['lasso']>): void;
  onSelectAll(): void;
  /** Shape settings popover under this button. */
  onShapeSettings(anchor: DOMRect): void;
  shape: ShapeKind;
  onShape(k: ShapeKind): void;
  text: TextStyle;
  onText(patch: Partial<TextStyle>): void;
  onTape(patch: Partial<ToolPrefs['tape']>): void;
  /** Rich text row (editing, a selected box, note or table); gets the plain text row to include. */
  textRow?: (plain: ReactNode) => ReactNode;
  /** Custom tape pattern picker. */
  tapeExtra?: ReactNode;
}

/** On-screen dot diameter for a size slot. */
export function dotSize(tool: SizeTool, v: number): number {
  const [a, b] = SIZE_RANGE[tool];
  return Math.round(5 + 13 * Math.sqrt(Math.max(0, Math.min(1, (v - a) / (b - a)))));
}

const Div = () => <span className="divider" />;

function InkRow({ tool, p }: { tool: Exclude<PresetTool, 'text'>; p: Props }) {
  const pr = p.prefs.presets[tool];
  return (
    <>
      {tool === 'pencil' && (
        <>
          <div className="group">
            {PENCIL_STYLES.map((st) => (
              <Pick key={st} label={S.pencilStyles[st]} on={p.prefs.pencilStyle === st} onClick={() => p.onPencil(st)}><PencilStyleIcon style={st} /></Pick>
            ))}
          </div>
          <Div />
        </>
      )}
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
      {tool === 'shape' && <ShapeKinds p={p} />}
    </>
  );
}

/** Current shape kind (tap: all kinds) and the shape settings button. */
function ShapeKinds({ p }: { p: Props }) {
  const [open, setOpen] = useState<DOMRect | null>(null);
  return (
    <>
      <Div />
      <div className="group">
        <Pick label={S.shapeKinds[p.shape]} on onClick={setOpen}><ShapeIcon kind={p.shape} /></Pick>
        <Pick label={S.shapeSettings} onClick={p.onShapeSettings}><SlidersIcon /></Pick>
      </div>
      {open && (
        <ToolPopover anchor={open} onClose={() => setOpen(null)}>
          <div className="kind-grid">
            {SHAPE_KINDS.map((k) => (
              <Pick key={k} label={S.shapeKinds[k]} on={p.shape === k} onClick={() => { p.onShape(k); setOpen(null); }}><ShapeIcon kind={k} /></Pick>
            ))}
          </div>
        </ToolPopover>
      )}
    </>
  );
}

function LassoRow({ p }: { p: Props }) {
  const l = p.prefs.lasso;
  return (
    <>
      <div className="group">
        <Pick label={S.lassoFree} on={!l.rect} onClick={() => p.onLasso({ rect: false })}><LassoIcon /></Pick>
        <Pick label={S.lassoRect} on={l.rect} onClick={() => p.onLasso({ rect: true })}><RectLassoIcon /></Pick>
      </div>
      <Div />
      <div className="group chips">
        {LASSO_KINDS.map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={l.kinds[k]}
            onClick={() => p.onLasso({ kinds: { ...l.kinds, [k]: !l.kinds[k] } })}>{S.lassoKinds[k]}</button>
        ))}
      </div>
      <Div />
      <Pick label={S.selectAll} onClick={p.onSelectAll}><SelectAllIcon /></Pick>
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
      {p.tapeExtra && <><Div />{p.tapeExtra}</>}
      <Div />
      <div className="group" role="group" aria-label={S.tapeWidth}>
        {t.sizes.map((w, i) => (
          <Pick key={i} className="btn size" label={`${S.tapeWidth} ${S.strokeSizes[i]}`} on={t.size === i} onClick={(r) => p.onSlot('tape', 'size', i, r)}>
            <span className="bar" style={{ height: Math.min(18, Math.round(w / 3)), background: TAPE_COLORS[t.color] }} />
          </Pick>
        ))}
      </div>
    </>
  );
}

const textRow = (p: Props, plain: ReactNode) => (p.textRow ? p.textRow(plain) : plain);

/** Row 2 of the dock: options of the active tool. Fades in/out without moving the page. */
export function OptionsRow(p: Props) {
  const last = useRef<RowKind>(null);
  if (p.kind) last.current = p.kind;
  const kind = p.kind ?? last.current;
  return (
    <div className="dock row2" role="toolbar" aria-label={S.toolRow} data-show={p.kind ? 'true' : 'false'} aria-hidden={!p.kind}>
      {kind === 'text' && textRow(p, <TextRow st={p.text} on={p.onText} colors={p.prefs.presets.text.colors} onColor={(i, r) => p.onSlot('text', 'color', i, r)} />)}
      {kind === 'tape' && <TapeRow p={p} />}
      {kind === 'lasso' && <LassoRow p={p} />}
      {(kind === 'pen' || kind === 'pencil' || kind === 'highlighter' || kind === 'shape') && <InkRow tool={kind} p={p} />}
    </div>
  );
}
