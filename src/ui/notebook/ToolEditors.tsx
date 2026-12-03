import { currentColor, currentSize, SIZE_RANGE, type PresetTool, type SizeTool, type ToolPrefs } from '../presets';
import type { InkTool } from '../presetsx';
import { S } from '../strings';
import { ColorEditor } from './ColorEditor';
import { StrokePreview } from './StrokePreview';
import { ToolPopover } from './ToolOptions';

/** Which editor popover is open, and under which button. */
export type EditorState =
  | { kind: 'color'; tool: PresetTool; slot: number; anchor: DOMRect }
  | { kind: 'size'; tool: SizeTool; slot: number; anchor: DOMRect }
  | { kind: 'eraser'; anchor: DOMRect }
  | { kind: 'ink'; tool: InkTool; anchor: DOMRect }
  | { kind: 'shapes'; anchor: DOMRect };

interface Props {
  open: EditorState;
  prefs: ToolPrefs;
  onClose(): void;
  onColor(tool: PresetTool, slot: number, hex: string): void;
  onSize(tool: SizeTool, slot: number, size: number): void;
  onAlpha(a: number): void;
}

function Preview({ prefs, tool, color, size }: { prefs: ToolPrefs; tool: SizeTool; color?: string; size?: number }) {
  if (tool === 'text' || tool === 'eraser' || tool === 'tape') return null;
  const ink = tool === 'shape' ? undefined : prefs.ink[tool];
  return <StrokePreview tool={tool} style={prefs.penStyle} pencil={prefs.pencilStyle} ink={ink} alpha={prefs.alpha}
    color={color ?? currentColor(prefs, tool)} size={size ?? currentSize(prefs, tool)} />;
}

/** Size slots of any tool with a slider. */
const sizesOf = (prefs: ToolPrefs, tool: SizeTool) => (tool === 'eraser' || tool === 'tape' ? prefs[tool].sizes : prefs.presets[tool].sizes);

export function ToolEditor({ open, prefs, onClose, onColor, onSize, onAlpha }: Props) {
  if (open.kind === 'eraser' || open.kind === 'ink' || open.kind === 'shapes') return null; // ToolPanels.tsx
  if (open.kind === 'color') {
    const { tool, slot } = open, p = prefs.presets[tool];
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
  const { tool, slot } = open;
  const [min, max] = SIZE_RANGE[tool];
  const v = sizesOf(prefs, tool)[slot];
  return (
    <ToolPopover anchor={open.anchor} onClose={onClose}>
      <div className="editor-col">
        <Preview prefs={prefs} tool={tool} size={v} />
        <label className="range-row">
          <span>{S.editSize}</span>
          <input type="range" min={min} max={max} step={0.1} value={v} onChange={(e) => onSize(tool, slot, Number(e.target.value))} />
          <span className="range-value">{v.toFixed(1)}</span>
        </label>
      </div>
    </ToolPopover>
  );
}
