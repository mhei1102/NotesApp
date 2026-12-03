/**
 * Row 2 for a selected item: a text box's frame (border, radius, padding, shadow, fill opacity,
 * saved styles), a sticky note (colour, shape, collapse) and a table (rows, columns, header,
 * bands, borders, cell fill). Each change is one undo step through engine.replaceItem.
 */
import type { Engine } from '../../ink';
import { NOTE_COLORS, NOTE_SHAPES, reshapeNote } from '../../ink/notes';
import { insertCol, insertRow } from '../../ink/tables';
import { cellRange, clampRange, deleteCols, deleteRows, fillRange, type CellRange } from '../../ink/tablerange';
import type { BoxStyle, NoteItem, TableItem } from '../../model/rich';
import type { TextItem } from '../../model/types';
import { PinIcon } from '../richIcons';
import { S } from '../strings';
import { Colors, Pick } from './TextRow';
import type { SavedStyle } from './richPrefs';

const Div = () => <span className="divider" />;
const BORDERS: (BoxStyle['border'])[] = [undefined, 'solid', 'dashed'];
const EDGE_COLORS = ['#1d1d1f', '#8e8e93', '#1f5fbf', '#c0392b', '#2e8b57'];
const WIDTHS = [1, 2, 4];
const RADII = [0, 6, 12, 20];
const PADS = [4, 8, 14];
const ALPHAS = [1, 0.6, 0.3];
const CELL_FILLS: (string | undefined)[] = [undefined, '#fff3b0', '#d7f0d2', '#d6e8ff', '#f9d9e6', '#e8e8ed'];
const next = <T,>(list: readonly T[], v: T) => list[(list.indexOf(v) + 1) % list.length];

function Chips({ saved, onApply }: { saved: SavedStyle[]; onApply(s: SavedStyle): void }) {
  if (!saved.length) return null;
  return (
    <>
      <Div />
      <div className="group chips">
        {saved.map((s, i) => (
          <button key={i} type="button" className="chip" aria-label={S.rich.styleN(i + 1)} onClick={() => onApply(s)}
            style={{ background: s.style.bg ?? undefined, border: s.box?.border ? `${s.box.borderWidth ?? 1}px ${s.box.border} ${s.box.borderColor ?? '#1d1d1f'}` : undefined,
              borderRadius: Math.min(16, s.box?.radius ?? 16), fontWeight: s.style.bold ? 700 : undefined, color: s.style.color }}>{i + 1}</button>
        ))}
      </div>
    </>
  );
}
export { Chips as SavedChips };

export function BoxRow({ engine, it, saved, onSaveDefault, onSave }: {
  engine: Engine; it: TextItem; saved: SavedStyle[]; onSaveDefault(): void; onSave(): void;
}) {
  const b = it.box ?? {};
  const set = (patch: Partial<BoxStyle>) => engine.replaceItem(it.id, (x) => (x.type === 'text' ? { ...x, box: { ...x.box, ...patch } } : null));
  const apply = (s: SavedStyle) => engine.replaceItem(it.id, (x) => (x.type === 'text' ? { ...x, ...s.style, box: s.box } : null));
  return (
    <>
      <div className="group chips">
        <button type="button" className="chip" onClick={() => set({ border: next(BORDERS, b.border) })}>{S.rich.borders[b.border ?? 'none']}</button>
        {b.border && <>
          <Pick className="btn swatch" label={S.rich.borderColor} onClick={() => set({ borderColor: next(EDGE_COLORS, b.borderColor ?? '#1d1d1f') })}>
            <span style={{ background: b.borderColor ?? '#1d1d1f' }} />
          </Pick>
          <button type="button" className="chip" aria-label={S.rich.borderWidth} onClick={() => set({ borderWidth: next(WIDTHS, b.borderWidth ?? 1) })}>{b.borderWidth ?? 1}</button>
        </>}
        <button type="button" className="chip" aria-label={S.rich.radius} onClick={() => set({ radius: next(RADII, b.radius ?? 0) })}>◜{b.radius ?? 0}</button>
        <button type="button" className="chip" aria-label={S.rich.padding} onClick={() => set({ pad: next(PADS, b.pad ?? 4) })}>⇲{b.pad ?? 4}</button>
        <button type="button" className="chip" aria-pressed={!!b.shadow} onClick={() => set({ shadow: !b.shadow || undefined })}>{S.rich.shadow}</button>
        {it.bg && <button type="button" className="chip" aria-label={S.rich.fillOpacity} onClick={() => set({ fillAlpha: next(ALPHAS, b.fillAlpha ?? 1) })}>{Math.round((b.fillAlpha ?? 1) * 100)}%</button>}
      </div>
      <Div />
      <div className="group chips">
        <button type="button" className="chip" onClick={onSaveDefault}>{S.rich.saveDefault}</button>
        <button type="button" className="chip" onClick={onSave}>{S.rich.saveStyle}</button>
      </div>
      <Chips saved={saved} onApply={apply} />
    </>
  );
}

export function NoteRow({ engine, n, onPick }: { engine: Engine; n: NoteItem; onPick(color: string, shape: NoteItem['shape']): void }) {
  const set = (fn: (x: NoteItem) => NoteItem) => engine.replaceItem(n.id, (x) => (x.type === 'note' ? fn(x) : null));
  return (
    <>
      <Colors list={NOTE_COLORS} value={(c) => n.color === c} onPick={(i) => { set((x) => ({ ...x, color: NOTE_COLORS[i] })); onPick(NOTE_COLORS[i], n.shape); }} />
      <Div />
      <div className="group chips">
        {NOTE_SHAPES.map((sh) => (
          <button key={sh} type="button" className="chip" aria-pressed={n.shape === sh}
            onClick={() => { set((x) => reshapeNote(x, sh)); onPick(n.color, sh); }}>{S.rich.noteShapes[sh]}</button>
        ))}
      </div>
      <Div />
      <Pick label={S.rich.collapse} on={!!n.collapsed} onClick={() => set((x) => ({ ...x, collapsed: !x.collapsed || undefined }))}><PinIcon /></Pick>
    </>
  );
}

/**
 * Table row. Row / column edits and the cell fill act on the cell range (drag or shift-tap across cells)
 * or the cell being edited; with the table merely selected there is no cell, so deleting is off and
 * the fill applies to every cell.
 */
export function TableRow({ engine, t, editing, range, onDone }: { engine: Engine; t: TableItem; editing: boolean; range: CellRange | null; onDone(): void }) {
  const a = editing ? engine.activeCell() : null;
  const cell = a && a.id === t.id && a.r < t.rows.length && a.c < t.cols.length ? a : null;
  const g = (range && clampRange(t, range)) ?? (cell ? cellRange([cell.r, cell.c], [cell.r, cell.c]) : null);
  const all = cellRange([0, 0], [t.rows.length - 1, t.cols.length - 1]);
  const set = (fn: (x: TableItem) => TableItem | null, to?: [number, number]) => {
    engine.replaceItem(t.id, (x) => (x.type === 'table' ? fn(x) : null));
    if (editing && to) engine.editCell(t.id, to[0], to[1]);
    onDone();
  };
  const tg = g ?? all;
  const fill = t.cells[tg.r0]?.[tg.c0]?.fill;
  const r = g?.r0 ?? 0, c = g?.c0 ?? 0;
  return (
    <>
      <div className="group chips">
        <button type="button" className="chip" onClick={() => set((x) => insertRow(x, g ? g.r0 : 0), [r, c])}>{S.rich.rowAbove}</button>
        <button type="button" className="chip" onClick={() => set((x) => insertRow(x, g ? g.r1 + 1 : x.rows.length), [g ? g.r1 + 1 : t.rows.length, c])}>{S.rich.rowBelow}</button>
        <button type="button" className="chip" disabled={!g || !deleteRows(t, g)} onClick={() => g && set((x) => deleteRows(x, g), [Math.max(0, g.r0 - 1), c])}>{S.rich.delRow}</button>
      </div>
      <Div />
      <div className="group chips">
        <button type="button" className="chip" onClick={() => set((x) => insertCol(x, g ? g.c0 : 0), [r, c])}>{S.rich.colLeft}</button>
        <button type="button" className="chip" onClick={() => set((x) => insertCol(x, g ? g.c1 + 1 : x.cols.length), [r, g ? g.c1 + 1 : t.cols.length])}>{S.rich.colRight}</button>
        <button type="button" className="chip" disabled={!g || !deleteCols(t, g)} onClick={() => g && set((x) => deleteCols(x, g), [r, Math.max(0, g.c0 - 1)])}>{S.rich.delCol}</button>
      </div>
      <Div />
      <div className="group chips">
        <button type="button" className="chip" aria-pressed={!!t.header} onClick={() => set((x) => ({ ...x, header: !x.header || undefined }))}>{S.rich.header}</button>
        <button type="button" className="chip" aria-pressed={!!t.banded} onClick={() => set((x) => ({ ...x, banded: !x.banded || undefined }))}>{S.rich.banded}</button>
        <Pick className="btn swatch" label={S.rich.borderColor} onClick={() => set((x) => ({ ...x, borderColor: next(EDGE_COLORS, x.borderColor) }))}>
          <span style={{ background: t.borderColor }} />
        </Pick>
        <button type="button" className="chip" aria-label={S.rich.borderWidth} onClick={() => set((x) => ({ ...x, borderWidth: next(WIDTHS, x.borderWidth) }))}>{t.borderWidth}</button>
        <Pick className="btn swatch" label={S.rich.cellFill}
          onClick={() => set((x) => fillRange(x, tg, next(CELL_FILLS, fill)), cell ? [cell.r, cell.c] : undefined)}>
          <span style={{ background: fill ?? 'transparent', border: '1px dashed #8e8e93' }} />
        </Pick>
      </div>
    </>
  );
}
