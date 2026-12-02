import type { ReactNode } from 'react';
import type { Tool } from '../../ink';
import type { ShapeKind } from '../../model/types';
import { EraserIcon, HighlighterIcon, MoreIcon, PenIcon, RedoIcon, UndoIcon } from '../icons';
import { S } from '../strings';
import { ImageIcon, LaserIcon, LassoIcon, ShapeIcon, TapeIcon, TextIcon } from '../toolIcons';

interface Props {
  tool: Tool;
  shape: ShapeKind;
  canUndo: boolean;
  canRedo: boolean;
  /** `anchor`: the button, for a popover when the active tool is tapped again. */
  onTool(t: Tool, anchor: DOMRect): void;
  /** The image button acts at once (file picker) instead of staying selected. */
  onImage(): void;
  onUndo(): void;
  onRedo(): void;
  onPageMenu(r: DOMRect): void;
}

const TOOLS: { id: Tool; label: string; icon: (shape: ShapeKind) => ReactNode }[] = [
  { id: 'pen', label: S.pen, icon: () => <PenIcon /> },
  { id: 'highlighter', label: S.highlighter, icon: () => <HighlighterIcon /> },
  { id: 'eraser', label: S.eraser, icon: () => <EraserIcon /> },
  { id: 'lasso', label: S.lasso, icon: () => <LassoIcon /> },
  { id: 'shape', label: S.shape, icon: (k) => <ShapeIcon kind={k} /> },
  { id: 'text', label: S.text, icon: () => <TextIcon /> },
  { id: 'tape', label: S.tape, icon: () => <TapeIcon /> },
  { id: 'laser', label: S.laser, icon: () => <LaserIcon /> },
];

/** Row 1 of the dock: tools, undo/redo, page menu (home is in the tab strip). Sizes: dockLayout.ts. */
export function Dock(p: Props) {
  return (
    <div className="dock row1" role="toolbar" aria-label={S.tools}>
      <div className="group">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className="btn tool" aria-label={t.label}
            aria-pressed={p.tool === t.id} onClick={(e) => p.onTool(t.id, e.currentTarget.getBoundingClientRect())}>
            {t.icon(p.shape)}
          </button>
        ))}
        <button type="button" className="btn tool" aria-label={S.image} onClick={p.onImage}><ImageIcon /></button>
      </div>
      <span className="divider" />
      <div className="group">
        <button type="button" className="btn" aria-label={S.undo} disabled={!p.canUndo} onClick={p.onUndo}><UndoIcon /></button>
        <button type="button" className="btn" aria-label={S.redo} disabled={!p.canRedo} onClick={p.onRedo}><RedoIcon /></button>
        <button type="button" className="btn" aria-label={S.pageMenu}
          onClick={(e) => p.onPageMenu(e.currentTarget.getBoundingClientRect())}><MoreIcon /></button>
      </div>
    </div>
  );
}
