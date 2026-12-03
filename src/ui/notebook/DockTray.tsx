/**
 * The dock's "more" tray: tools that are not pinned (or do not fit), and, after a long-press, the
 * pin / unpin / reorder controls. Changes are saved with the tool prefs.
 */
import { useRef } from 'react';
import type { Tool } from '../../ink';
import type { ShapeKind } from '../../model/types';
import { Popover } from '../common/Overlay';
import { S } from '../strings';
import { TOOL_REGISTRY, type Toggle } from './toolRegistry';
import { pinAt, unpin, unpinnedAll, type DockId } from './toolPins';

interface Props {
  anchor: DOMRect;
  edit: boolean;
  pins: DockId[];
  /** Pinned tools that do not fit row 1 right now. */
  overflow: DockId[];
  tool: Tool;
  shape: ShapeKind;
  toggles: Record<Toggle, boolean>;
  onEdit(edit: boolean): void;
  onPins(pins: DockId[]): void;
  onPick(id: DockId, anchor: DOMRect): void;
  onClose(): void;
}

export function DockTray(p: Props) {
  const timer = useRef(0);
  const long = useRef(false);
  const down = () => {
    long.current = false;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { long.current = true; p.onEdit(!p.edit); }, 500);
  };
  const up = () => window.clearTimeout(timer.current);
  const icon = (id: DockId, extra?: React.ReactNode) => {
    const d = TOOL_REGISTRY[id];
    return (
      <div key={id} className="tray-item">
        <button type="button" className="btn tool" aria-label={d.label}
          aria-pressed={d.tool ? p.tool === d.tool : d.toggle ? p.toggles[d.toggle] : undefined}
          onPointerDown={down} onPointerUp={up} onPointerLeave={up} onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => { if (!long.current && !p.edit) p.onPick(id, e.currentTarget.getBoundingClientRect()); }}>
          {d.icon(p.shape)}
        </button>
        {extra}
      </div>
    );
  };
  const ctl = (label: string, text: string, on: () => void, ok = true) => (
    <button type="button" className="tray-ctl" aria-label={label} disabled={!ok} onClick={on}>{text}</button>
  );
  const others = [...p.overflow, ...unpinnedAll(p.pins)];
  return (
    <Popover anchor={p.anchor} onClose={p.onClose} label={S.moreTools}>
      <div className="tray" data-edit={p.edit}>
        {p.edit && (
          <div className="tray-row">
            {p.pins.map((id, i) => icon(id, (
              <span className="tray-ctls">
                {ctl(S.moveLeft, '‹', () => p.onPins(pinAt(p.pins, id, i - 1)), i > 0)}
                {ctl(S.unpinTool, '−', () => p.onPins(unpin(p.pins, id)))}
                {ctl(S.moveRight, '›', () => p.onPins(pinAt(p.pins, id, i + 1)), i < p.pins.length - 1)}
              </span>
            )))}
          </div>
        )}
        <div className="tray-row">
          {(p.edit ? unpinnedAll(p.pins) : others).map((id) => icon(id, p.edit && (
            <span className="tray-ctls">{ctl(S.pinTool, '+', () => p.onPins(pinAt(p.pins, id)))}</span>
          )))}
        </div>
      </div>
    </Popover>
  );
}
