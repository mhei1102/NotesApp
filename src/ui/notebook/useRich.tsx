/**
 * Batch 10c wiring for the notebook screen: the rich options row (editing, selected text box,
 * sticky note or table), saved styles, the dock actions for sticky notes and tables, the table
 * size picker and the table border handles.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Engine, TextEditInfo, TextStyle } from '../../ink';
import type { Item } from '../../model/types';
import type { Repo } from '../../store';
import { NOTE_COLORS } from '../../ink/notes';
import { TableIcon } from '../richIcons';
import { BoxRow, NoteRow, SavedChips, TableRow } from './ItemRows';
import { addSaved, normalizeRichPrefs, RICH_PREFS_KEY, styleOf, type RichPrefs } from './richPrefs';
import { RichRow, useRichState } from './RichRow';
import { TableCells, TableHandles, TablePicker } from './TableBits';
import type { CellRange } from '../../ink/tablerange';
import { Pick } from './TextRow';
import { S } from '../strings';

let cached: RichPrefs | null = null;

export interface RichDeps {
  engine: Engine | null;
  repo: Repo;
  editing: TextEditInfo | null;
  locked: boolean;
  textStyle: TextStyle;
  /** Apply a style to the text tool defaults. */
  onDefaults(style: Partial<TextStyle>): void;
  colors: string[];
  /** Add / edit the link on the selected text. */
  onTextLink?(): void;
}

export function useRich(d: RichDeps) {
  const { engine } = d;
  const [prefs, setPrefs] = useState<RichPrefs>(() => cached ?? normalizeRichPrefs(undefined, NOTE_COLORS[0]));
  const [one, setOne] = useState<Item | null>(null);
  const [picker, setPicker] = useState<DOMRect | null>(null);
  const [tableMenu, setTableMenu] = useState(false);
  const [range, setRange] = useState<CellRange | null>(null);
  const rs = useRichState();
  const loaded = useRef(!!cached);
  const dr = useRef(d);
  dr.current = d;

  useEffect(() => {
    if (loaded.current) return;
    void d.repo.meta(RICH_PREFS_KEY).catch(() => undefined).then((raw) => {
      loaded.current = true;
      const n = normalizeRichPrefs(raw, NOTE_COLORS[0]);
      setPrefs(n);
      if (n.style) dr.current.onDefaults(n.style);
    });
  }, [d.repo]);
  useEffect(() => {
    cached = prefs;
    engine?.setBoxDefaults(prefs.box);
  }, [engine, prefs]);
  const save = (fn: (p: RichPrefs) => RichPrefs) => setPrefs((p) => {
    const n = fn(p);
    void d.repo.setMeta(RICH_PREFS_KEY, n);
    return n;
  });
  useEffect(() => engine?.subscribeSelection((i) => setOne(i?.one ?? null)), [engine]);
  useEffect(() => { if (!d.editing) setTableMenu(false); }, [d.editing]);

  const onAction = (a: 'sticky' | 'table', anchor: DOMRect) => {
    if (!engine || d.locked) return;
    if (a === 'sticky') engine.insertNote(prefs.note.color, prefs.note.shape);
    else setPicker(anchor);
  };

  // The selected item, fresh from the engine (it changes after each edit).
  const cur = one && engine?.findItem(one.id)?.item;
  const host = d.editing?.host;
  const cellTable = host?.kind === 'cell' ? engine?.findItem(host.id)?.item : null;
  const cellKey = host?.kind === 'cell' ? `${host.id}/${host.r}/${host.c}` : '';
  useEffect(() => setRange(null), [cellKey, one?.id]);
  const onRange = (g: CellRange | null) => { setRange(g); if (g) setTableMenu(true); };

  let textRow: ((plain: ReactNode) => ReactNode) | undefined;
  if (engine && d.editing && rs) {
    const table = cellTable?.type === 'table' ? cellTable : null;
    textRow = () => (
      <>
        {table && <><Pick label={S.rich.table} on={tableMenu} onClick={() => setTableMenu((v) => !v)}><TableIcon /></Pick><span className="divider" /></>}
        {table && tableMenu ? <TableRow engine={engine} t={table} editing range={range} onDone={() => setRange(null)} /> : <RichRow s={rs} colors={d.colors} onLink={d.onTextLink} />}
      </>
    );
  } else if (engine && !d.editing && cur?.type === 'note') {
    textRow = () => <NoteRow engine={engine} n={cur} onPick={(color, shape) => save((p) => ({ ...p, note: { color, shape } }))} />;
  } else if (engine && !d.editing && cur?.type === 'table') {
    textRow = () => <TableRow engine={engine} t={cur} editing={false} range={null} onDone={() => undefined} />;
  } else if (engine && !d.editing && cur?.type === 'text') {
    const it = cur;
    textRow = (plain) => (
      <>
        {plain}
        <span className="divider" />
        <BoxRow engine={engine} it={it} saved={prefs.saved}
          onSaveDefault={() => { save((p) => ({ ...p, box: it.box, style: styleOf(it) })); d.onDefaults(styleOf(it)); }}
          onSave={() => save((p) => ({ ...p, saved: addSaved(p.saved, { style: styleOf(it), box: it.box }) }))} />
      </>
    );
  } else if (engine && !d.editing && !one) {
    textRow = (plain) => (
      <>
        {plain}
        <SavedChips saved={prefs.saved} onApply={(s) => { d.onDefaults(s.style); save((p) => ({ ...p, box: s.box, style: s.style })); }} />
      </>
    );
  }

  const node = (
    <>
      {picker && engine && <TablePicker anchor={picker} onClose={() => setPicker(null)} onPick={(r, c) => { setPicker(null); engine.insertTable(r, c); }} />}
      {engine && !d.locked && !d.editing && cur?.type === 'table' && <div className="objects-layer"><TableHandles engine={engine} t={cur} /></div>}
      {engine && !d.locked && host?.kind === 'cell' && cellTable?.type === 'table' && (
        <div className="objects-layer"><TableCells engine={engine} t={cellTable} at={[host.r, host.c]} range={range} onRange={onRange} /></div>
      )}
    </>
  );
  return { textRow, node, onAction, prefs };
}
