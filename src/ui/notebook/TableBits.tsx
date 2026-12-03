/** Table size picker (up to 12 × 8), the column / row border handles over a selected table, and cell ranges while editing a cell. */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { Engine } from '../../ink';
import { MAX_COLS, MAX_ROWS, setColWidth, setRowHeight } from '../../ink/tables';
import { cellRange, inRange, type CellRange } from '../../ink/tablerange';
import { tableLayout } from '../../ink/tablelayout';
import type { TableItem } from '../../model/rich';
import { S } from '../strings';
import { ToolPopover } from './ToolOptions';

export function TablePicker({ anchor, onPick, onClose }: { anchor: DOMRect; onPick(r: number, c: number): void; onClose(): void }) {
  const [at, setAt] = useState<[number, number]>([3, 3]);
  const cells = [];
  for (let r = 1; r <= MAX_ROWS; r++) {
    for (let c = 1; c <= MAX_COLS; c++) {
      cells.push(<button key={`${r}-${c}`} type="button" aria-label={S.rich.tableSize(r, c)} data-on={r <= at[0] && c <= at[1]}
        onPointerEnter={() => setAt([r, c])} onClick={() => onPick(r, c)} />);
    }
  }
  return (
    <ToolPopover anchor={anchor} onClose={onClose}>
      <div className="table-grid" style={{ gridTemplateColumns: `repeat(${MAX_COLS}, 22px)` }}>{cells}</div>
      <div className="table-grid-label" aria-live="polite">{S.rich.tableSize(at[0], at[1])}</div>
    </ToolPopover>
  );
}

/** Keeps an overlay laid over table `t` (page position, rotation, zoom). */
function useOverTable(engine: Engine, t: TableItem) {
  const wrap = useRef<HTMLDivElement>(null);
  const tr = useRef(t);
  tr.current = t;
  const place = () => {
    const el = wrap.current, f = engine.findItem(tr.current.id), ps = f && engine.pageScreen(f.pageId);
    if (!el || !ps) return;
    const it = tr.current;
    el.style.transform = `translate(${ps.x + it.x * ps.scale}px, ${ps.y + it.y * ps.scale}px) rotate(${it.rotation}rad) scale(${ps.scale})`;
    el.style.setProperty('--k', String(1 / ps.scale));
  };
  useLayoutEffect(() => { place(); });
  useEffect(() => engine.subscribeView(place));
  return { wrap, tr };
}

/**
 * While a cell is being edited: tap another cell to edit it, shift-tap to select the range from the
 * edited cell, or drag across cells to select a range (the edited cell itself stays a text field).
 */
export function TableCells({ engine, t, at, range, onRange }: { engine: Engine; t: TableItem; at: [number, number]; range: CellRange | null; onRange(g: CellRange | null): void }) {
  const { wrap } = useOverTable(engine, t);
  const l = tableLayout(t);
  const down = (r: number, c: number) => (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey) { onRange(cellRange(at, [r, c])); return; }
    const el = e.currentTarget, id = e.pointerId;
    el.setPointerCapture(id);
    let moved = false;
    const move = (ev: PointerEvent) => {
      const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-cell]');
      const k = hit?.dataset.cell?.split(',').map(Number);
      if (!k || (k[0] === r && k[1] === c && !moved)) return;
      moved = true;
      onRange(cellRange([r, c], [k[0], k[1]]));
    };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      if (!moved) { onRange(null); engine.editCell(t.id, r, c); }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  return (
    <div ref={wrap} className="text-edit tbl-cells" style={{ width: l.w, height: l.h, pointerEvents: 'none' }}>
      {t.cols.flatMap((w, c) => l.rowH.map((h, r) => {
        const self = r === at[0] && c === at[1];
        return (
          <div key={`${r},${c}`} data-cell={`${r},${c}`} data-in={!!range && inRange(range, r, c)}
            style={{ left: l.colX[c], top: l.rowY[r], width: w, height: h, pointerEvents: self ? 'none' : 'auto' }} onPointerDown={down(r, c)} />
        );
      }))}
    </div>
  );
}

/** Drag handles on the inner and outer borders of a selected table (one undo step per drag). */
export function TableHandles({ engine, t }: { engine: Engine; t: TableItem }) {
  const { wrap, tr } = useOverTable(engine, t);
  const l = tableLayout(t);

  const drag = (kind: 'col' | 'row', i: number) => (e: RPointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget, id = e.pointerId;
    el.setPointerCapture(id);
    const x0 = e.clientX, y0 = e.clientY, start = tr.current;
    const c = Math.cos(start.rotation), s = Math.sin(start.rotation);
    const move = (ev: PointerEvent) => {
      const f = engine.findItem(start.id), scale = (f && engine.pageScreen(f.pageId)?.scale) || 1;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      const d = (kind === 'col' ? dx * c + dy * s : -dx * s + dy * c) / scale;
      engine.previewItem(kind === 'col' ? setColWidth(start, i, start.cols[i] + d) : setRowHeight(start, i, tableLayout(start).rowH[i] + d));
    };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      engine.commitPreview();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div ref={wrap} className="text-edit tbl-handles" style={{ width: l.w, height: l.h, pointerEvents: 'none' }}>
      {t.cols.map((w, i) => (
        <span key={`c${i}`} className="tbl-handle col" role="slider" aria-label={`${S.rich.colWidth} ${i + 1}`} aria-valuenow={Math.round(w)}
          style={{ left: l.colX[i] + w, top: 0, height: l.h, transform: 'scaleX(var(--k))' }} onPointerDown={drag('col', i)} />
      ))}
      {l.rowH.map((h, i) => (
        <span key={`r${i}`} className="tbl-handle row" role="slider" aria-label={`${S.rich.rowHeight} ${i + 1}`} aria-valuenow={Math.round(h)}
          style={{ top: l.rowY[i] + h, left: 0, width: l.w, transform: 'scaleY(var(--k))' }} onPointerDown={drag('row', i)} />
      ))}
    </div>
  );
}
