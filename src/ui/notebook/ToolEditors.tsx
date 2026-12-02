import { ERASER_SIZES } from '../../ink';
import { currentColor, currentSize, SIZE_RANGE, type PresetTool, type ToolPrefs } from '../presets';
import { S } from '../strings';
import { ColorEditor } from './ColorEditor';
import { StrokePreview } from './StrokePreview';
import { ToolPopover } from './ToolOptions';

/** Which editor popover is open, and under which button. */
export type EditorState =
  | { kind: 'color'; tool: PresetTool; slot: number; anchor: DOMRect }
  | { kind: 'size'; tool: PresetTool; slot: number; anchor: DOMRect }
  | { kind: 'eraser'; anchor: DOMRect };

interface Props {
  open: EditorState;
  prefs: ToolPrefs;
  onClose(): void;
  onColor(tool: PresetTool, slot: number, hex: string): void;
  onSize(tool: PresetTool, slot: number, size: number): void;
  onAlpha(a: number): void;
  onEraser(patch: Partial<ToolPrefs['eraser']>): void;
}

function Preview({ prefs, tool, color, size }: { prefs: ToolPrefs; tool: PresetTool; color?: string; size?: number }) {
  if (tool === 'text') return null;
  return <StrokePreview tool={tool} style={prefs.penStyle} alpha={prefs.alpha}
    color={color ?? currentColor(prefs, tool)} size={size ?? currentSize(prefs, tool)} />;
}

export function ToolEditor({ open, prefs, onClose, onColor, onSize, onAlpha, onEraser }: Props) {
  if (open.kind === 'eraser') {
    const e = prefs.eraser;
    return (
      <ToolPopover anchor={open.anchor} onClose={onClose}>
        <div className="editor-col">
          <div className="group" role="radiogroup" aria-label={S.eraserSize}>
            {ERASER_SIZES.map((px, i) => (
              <button key={px} type="button" className="btn size" role="radio" aria-checked={e.size === i}
                aria-label={S.eraserSizes[i]} onClick={() => onEraser({ size: i as 0 | 1 | 2 })}>
                <span className="ring" style={{ width: px * 1.4, height: px * 1.4 }} />
              </button>
            ))}
          </div>
          <div className="segmented" role="radiogroup">
            <button type="button" role="radio" aria-checked={!e.precise} onClick={() => onEraser({ precise: false })}>{S.eraseStroke}</button>
            <button type="button" role="radio" aria-checked={e.precise} onClick={() => onEraser({ precise: true })}>{S.erasePrecise}</button>
          </div>
          <button type="button" className="toggle-row" role="switch" aria-checked={e.highlighterOnly}
            onClick={() => onEraser({ highlighterOnly: !e.highlighterOnly })}>
            <span>{S.eraseHighlighterOnly}</span><span className="switch" />
          </button>
        </div>
      </ToolPopover>
    );
  }
  const { tool, slot } = open;
  const p = prefs.presets[tool];
  if (open.kind === 'color') {
    return (
      <ToolPopover anchor={open.anchor} onClose={onClose}>
        <div className="editor-col">
          <Preview prefs={prefs} tool={tool} color={p.colors[slot]} />
          <ColorEditor color={p.colors[slot]} onChange={(h) => onColor(tool, slot, h)}
            alpha={tool === 'highlighter' ? prefs.alpha : undefined} onAlpha={onAlpha} />
        </div>
      </ToolPopover>
    );
  }
  const [min, max] = SIZE_RANGE[tool];
  const v = p.sizes[slot];
  return (
    <ToolPopover anchor={open.anchor} onClose={onClose}>
      <div className="editor-col">
        <Preview prefs={prefs} tool={tool} size={v} />
        <label className="range-row">
          <span>{S.editSize}</span>
          <input type="range" min={min} max={max} step={tool === 'highlighter' ? 0.5 : 0.1} value={v}
            onChange={(e) => onSize(tool, slot, Number(e.target.value))} />
          <span className="range-value">{v.toFixed(1)}</span>
        </label>
      </div>
    </ToolPopover>
  );
}
