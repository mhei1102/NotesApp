import type { ReactNode } from 'react';
import type { ShapeKind } from '../../model/types';
import { Popover } from '../common/Overlay';
import { S } from '../strings';

/** Small popover under a dock button (kept for later tools). */
export function ToolPopover({ anchor, onClose, children }: { anchor: DOMRect; onClose(): void; children: ReactNode }) {
  return (
    <Popover anchor={anchor} onClose={onClose} label={S.toolOptions}>
      <div className="tool-options">{children}</div>
    </Popover>
  );
}

export const SHAPE_KINDS: ShapeKind[] = [
  'line', 'arrow', 'elbow', 'curve', 'rect', 'roundRect', 'ellipse', 'triangle', 'rightTriangle', 'diamond', 'pentagon', 'hexagon', 'star',
];
