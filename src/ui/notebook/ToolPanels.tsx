/** Settings popovers opened from the active tool: pen / pencil / highlighter, eraser, shapes. */
import { DEFAULT_INK, type ArrowHead, type EraserFilter, type EraserMode, type InkSettings, type LineDash, type ShapeSettings } from '../../ink';
import { currentColor, currentSize, SIZE_RANGE, type ToolPrefs } from '../presets';
import type { EraserPrefs, InkTool } from '../presetsx';
import { HeadEndIcon } from '../b10Icons';
import { S } from '../strings';
import { StrokePreview } from './StrokePreview';
import { ToolPopover } from './ToolOptions';

function Seg<T extends string>({ value, list, names, on, label }: { value: T; list: readonly T[]; names: Record<T, string>; on(v: T): void; label?: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {list.map((v) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => on(v)}>{names[v]}</button>)}
    </div>
  );
}

function Slider({ label, value, on, min = 0, max = 100, step = 1, shown }: {
  label: string; value: number; on(v: number): void; min?: number; max?: number; step?: number; shown?: string;
}) {
  return (
    <label className="range-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => on(Number(e.target.value))} />
      <span className="range-value">{shown ?? Math.round(value)}</span>
    </label>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set(v: boolean): void }) {
  return (
    <button type="button" className="toggle-row" role="switch" aria-checked={on} onClick={() => set(!on)}>
      <span>{label}</span><span className="switch" />
    </button>
  );
}

const pct = (v: number) => Math.round(v * 100);
type DashOpt = 'solid' | LineDash;
const DASH_OPTS: DashOpt[] = ['solid', 'dashed', 'dotted'];

export function InkPanel({ tool, prefs, anchor, onClose, onInk }: {
  tool: InkTool; prefs: ToolPrefs; anchor: DOMRect; onClose(): void; onInk(tool: InkTool, ink: InkSettings): void;
}) {
  const ink = prefs.ink[tool];
  const set = (patch: Partial<InkSettings>) => onInk(tool, { ...ink, ...patch });
  const pen = tool === 'pen', style = prefs.penStyle;
  const defTaper = style === 'brush' ? 0.5 : 0;
  return (
    <ToolPopover anchor={anchor} onClose={onClose}>
      <div className="editor-col">
        <StrokePreview tool={tool} style={style} pencil={prefs.pencilStyle} ink={ink} alpha={prefs.alpha}
          color={currentColor(prefs, tool)} size={currentSize(prefs, tool)} />
        {tool !== 'highlighter' && <Slider label={S.pressure} value={pct(ink.pressure)} on={(v) => set({ pressure: v / 100 })} shown={`${pct(ink.pressure)}%`} />}
        {pen && style !== 'ball' && (
          <Slider label={S.sharpness} value={pct(ink.taper ?? defTaper)} on={(v) => set({ taper: v / 100 })} />
        )}
        <Slider label={S.stabilize} value={pct(ink.stabilize)} on={(v) => set({ stabilize: v / 100 })} shown={`${pct(ink.stabilize)}%`} />
        {pen && style === 'ball' && (
          <Seg label={S.lineStyle} value={ink.dash ?? 'solid'} list={DASH_OPTS} names={S.lineStyles} on={(v) => set({ dash: v === 'solid' ? null : v })} />
        )}
        {tool === 'highlighter' && <Toggle label={S.straight} on={ink.straight} set={(straight) => set({ straight })} />}
        <Toggle label={S.hold} on={ink.hold} set={(hold) => set({ hold })} />
        <button type="button" className="text-btn" onClick={() => onInk(tool, DEFAULT_INK)}>{S.reset}</button>
      </div>
    </ToolPopover>
  );
}

const MODES: EraserMode[] = ['stroke', 'precise', 'object'];
const FILTERS: EraserFilter[] = ['all', 'highlighter', 'tape', 'shapesHighlighter'];

export function EraserPanel({ e, anchor, onClose, onEraser }: { e: EraserPrefs; anchor: DOMRect; onClose(): void; onEraser(p: Partial<EraserPrefs>): void }) {
  const [min, max] = SIZE_RANGE.eraser;
  const px = e.sizes[e.size];
  return (
    <ToolPopover anchor={anchor} onClose={onClose}>
      <div className="editor-col">
        <div className="group" role="radiogroup" aria-label={S.eraserSize}>
          {e.sizes.map((v, i) => (
            <button key={i} type="button" className="btn size" role="radio" aria-checked={e.size === i}
              aria-label={S.eraserSizes[i]} onClick={() => onEraser({ size: i as 0 | 1 | 2 })}>
              <span className="ring" style={{ width: Math.min(40, v * 1.4), height: Math.min(40, v * 1.4) }} />
            </button>
          ))}
        </div>
        <Slider label={S.editSize} value={px} min={min} max={max} step={0.1} shown={px.toFixed(1)}
          on={(v) => onEraser({ sizes: e.sizes.map((x, i) => (i === e.size ? v : x)) })} />
        <Seg value={e.mode} list={MODES} names={{ stroke: S.eraseStroke, precise: S.erasePrecise, object: S.eraseObject }} on={(mode) => onEraser({ mode })} />
        <Seg label={S.eraseFilter} value={e.filter} list={FILTERS} names={S.eraseFilters} on={(filter) => onEraser({ filter })} />
        <Toggle label={S.eraseAuto} on={e.auto} set={(auto) => onEraser({ auto })} />
      </div>
    </ToolPopover>
  );
}

const HEADS: ArrowHead[] = ['none', 'open', 'solid'];

export function ShapePanel({ st, anchor, onClose, onShapes }: { st: ShapeSettings; anchor: DOMRect; onClose(): void; onShapes(p: Partial<ShapeSettings>): void }) {
  return (
    <ToolPopover anchor={anchor} onClose={onClose}>
      <div className="editor-col">
        <Seg label={S.border} value={st.dash ?? 'solid'} list={DASH_OPTS} names={S.lineStyles} on={(v) => onShapes({ dash: v === 'solid' ? null : v })} />
        <Toggle label={S.fill} on={st.fill} set={(fill) => onShapes({ fill })} />
        {st.fill && <Slider label={S.fillOpacity} value={pct(st.fillAlpha)} min={5} max={100} on={(v) => onShapes({ fillAlpha: v / 100 })} shown={`${pct(st.fillAlpha)}%`} />}
        {[0, 1].map((k) => (
          <div key={k} className="head-row"><HeadEndIcon end={k === 1} />
            <Seg label={S.heads[k]} value={st.heads[k]} list={HEADS} names={S.headKinds}
              on={(v) => onShapes({ heads: (k === 0 ? [v, st.heads[1]] : [st.heads[0], v]) as [ArrowHead, ArrowHead] })} /></div>
        ))}
        <Toggle label={S.snapShapes} on={st.snap} set={(snap) => onShapes({ snap })} />
      </div>
    </ToolPopover>
  );
}
