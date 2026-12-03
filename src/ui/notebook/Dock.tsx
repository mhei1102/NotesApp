import { useEffect, useRef, useState } from 'react';
import { usePane } from '../split/pane';
import type { Tool } from '../../ink';
import type { ShapeKind } from '../../model/types';
import { MoreIcon, RedoIcon, UndoIcon } from '../icons';
import { S } from '../strings';
import { pinSlots } from './dockLayout';
import { DockTray } from './DockTray';
import { TOOL_REGISTRY, type DockAction, type Toggle } from './toolRegistry';
import { fitPins, type DockId } from './toolPins';

interface Props {
  tool: Tool;
  shape: ShapeKind;
  pins: DockId[];
  onPins(pins: DockId[]): void;
  canUndo: boolean;
  canRedo: boolean;
  /** `anchor`: the button, for a popover when the active tool is tapped again. */
  onTool(t: Tool, anchor: DOMRect): void;
  /** Action buttons (image, sticky note, table) act at once instead of staying selected. */
  onAction(a: DockAction, anchor: DOMRect): void;
  /** Ruler / zoom window on or off. */
  toggles: Record<Toggle, boolean>;
  onToggle(t: Toggle): void;
  onUndo(): void;
  onRedo(): void;
  onPageMenu(r: DOMRect): void;
  /** Action buttons shown pressed (recording in progress). */
  active?: Partial<Record<DockId, boolean>>;
}

const LONG_MS = 500;

function useViewportWidth(): number {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

/** Row 1 of the dock: pinned tools, the "more" tray, undo/redo, page menu. Sizes: dockLayout.ts. */
export function Dock(p: Props) {
  const vw = useViewportWidth();
  const width = usePane().width ?? vw;
  const active = (Object.keys(TOOL_REGISTRY) as DockId[]).find((id) => TOOL_REGISTRY[id].tool === p.tool);
  const { shown, overflow } = fitPins(p.pins, pinSlots(width), active);
  const [tray, setTray] = useState<{ anchor: DOMRect; edit: boolean } | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const press = useRef<{ timer: number; long: boolean }>({ timer: 0, long: false });

  const pick = (id: DockId, anchor: DOMRect) => {
    const { tool: t, toggle, action } = TOOL_REGISTRY[id];
    if (t) p.onTool(t, anchor); else if (toggle) p.onToggle(toggle); else if (action) p.onAction(action, anchor);
  };
  // Long-press a pinned tool: open the tray to pin, unpin and reorder.
  const down = () => {
    press.current.long = false;
    window.clearTimeout(press.current.timer);
    press.current.timer = window.setTimeout(() => {
      press.current.long = true;
      setTray({ anchor: more.current!.getBoundingClientRect(), edit: true });
    }, LONG_MS);
  };
  const up = () => window.clearTimeout(press.current.timer);

  return (
    <div className="dock row1" role="toolbar" aria-label={S.tools}>
      <div className="group">
        {shown.map((id) => {
          const d = TOOL_REGISTRY[id];
          return (
            <button key={id} type="button" className="btn tool" aria-label={d.label}
              aria-pressed={d.tool ? p.tool === d.tool : d.toggle ? p.toggles[d.toggle] : p.active?.[id]}
              onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => { if (!press.current.long) pick(id, e.currentTarget.getBoundingClientRect()); }}>
              {d.icon(p.shape)}
            </button>
          );
        })}
        <button ref={more} type="button" className="btn tool" aria-label={S.moreTools} aria-expanded={!!tray}
          aria-pressed={!!active && !shown.includes(active)}
          onClick={(e) => setTray(tray ? null : { anchor: e.currentTarget.getBoundingClientRect(), edit: false })}>
          <span className="more-dots" aria-hidden="true" />
        </button>
      </div>
      <span className="divider" />
      <div className="group">
        <button type="button" className="btn" aria-label={S.undo} disabled={!p.canUndo} onClick={p.onUndo}><UndoIcon /></button>
        <button type="button" className="btn" aria-label={S.redo} disabled={!p.canRedo} onClick={p.onRedo}><RedoIcon /></button>
        <button type="button" className="btn" aria-label={S.pageMenu}
          onClick={(e) => p.onPageMenu(e.currentTarget.getBoundingClientRect())}><MoreIcon /></button>
      </div>
      {tray && (
        <DockTray anchor={tray.anchor} edit={tray.edit} pins={p.pins} overflow={overflow} tool={p.tool} shape={p.shape} toggles={p.toggles}
          onEdit={(edit) => setTray({ ...tray, edit })} onPins={p.onPins} onClose={() => setTray(null)}
          onPick={(id, r) => { setTray(null); pick(id, r); }} />
      )}
    </div>
  );
}
