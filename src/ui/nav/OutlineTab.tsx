import { useEffect, useRef, useState } from 'react';
import { newId, type Notebook, type OutlineEntry, type Page } from '../../model/types';
import { pdfOutline, type PdfOutlineRow } from '../../pdf/outline';
import { useLongPress } from '../common/useLongPress';
import { PlusIcon } from '../icons';
import { CloseIcon, GripIcon } from '../navIcons';
import { S } from '../strings';

function Row({ e, n, editing, onJump, onEdit, onRename, onDelete, onGrip }: {
  e: OutlineEntry; n: number; editing: boolean; onJump(): void; onEdit(): void; onRename(v: string): void; onDelete(): void;
  onGrip(ev: React.PointerEvent): void;
}) {
  const press = useLongPress(onJump, onEdit);
  return (
    <div className="nav-row" data-id={e.id}>
      <span className="nav-grip" aria-label={S.reorder} onPointerDown={onGrip}><GripIcon /></span>
      {editing ? (
        <input className="nav-input" autoFocus defaultValue={e.title} aria-label={S.rename}
          onFocus={(ev) => ev.currentTarget.select()}
          onBlur={(ev) => onRename(ev.currentTarget.value)}
          onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === 'Escape') ev.currentTarget.blur(); }} />
      ) : (
        <button type="button" className="nav-name" {...press}>{e.title}<span className="nav-sub">{n > 0 ? n : ''}</span></button>
      )}
      <button type="button" className="btn nav-x" aria-label={S.removeOutline} onClick={onDelete}><CloseIcon /></button>
    </div>
  );
}

/** User outline (add current page, rename by long-press, delete, drag to reorder) + the PDF's own outline. */
export function OutlineTab({ nb, pages, current, onJump, onChange }: {
  nb: Notebook; pages: readonly Page[]; current: number; onJump(i: number): void; onChange(): void;
}) {
  const [entries, setEntries] = useState<OutlineEntry[]>(nb.outline ?? []);
  const [editing, setEditing] = useState<string | null>(null);
  const [pdfRows, setPdfRows] = useState<PdfOutlineRow[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; y: number } | null>(null);
  const indexOf = (pageId: string) => pages.findIndex((p) => p.id === pageId);
  const pdfKey = pages.map((p) => p.paper.pdf?.assetId ?? '').join();

  useEffect(() => {
    let alive = true;
    void pdfOutline(pages).then((r) => { if (alive) setPdfRows(r); }, () => undefined);
    return () => { alive = false; };
  }, [pdfKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (next: OutlineEntry[]) => { setEntries(next); nb.outline = next; nb.updatedAt = Date.now(); onChange(); };
  const add = () => {
    const page = pages[current];
    if (!page) return;
    const e: OutlineEntry = { id: newId(), title: S.pageN(current + 1), pageId: page.id };
    commit([...entries, e]);
    setEditing(e.id);
  };
  const shown = entries.filter((e) => indexOf(e.pageId) >= 0);

  // Drag by the grip: the row follows the pointer's row slot.
  const onGrip = (id: string) => (ev: React.PointerEvent) => {
    ev.preventDefault();
    drag.current = { id, y: ev.clientY };
    const move = (m: PointerEvent) => {
      const d = drag.current;
      const rows = [...(box.current?.querySelectorAll<HTMLElement>('[data-id]') ?? [])];
      if (!d) return;
      const to = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return m.clientY >= b.top && m.clientY < b.bottom; });
      const from = rows.findIndex((r) => r.dataset.id === d.id);
      if (to < 0 || from < 0 || to === from) return;
      setEntries((cur) => {
        const vis = cur.filter((e) => indexOf(e.pageId) >= 0);
        const [x] = vis.splice(from, 1);
        vis.splice(to, 0, x);
        return [...vis, ...cur.filter((e) => indexOf(e.pageId) < 0)];
      });
    };
    const up = () => {
      drag.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setEntries((cur) => { nb.outline = cur; nb.updatedAt = Date.now(); onChange(); return cur; });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div ref={box}>
      <button type="button" className="menu-item" onClick={add}><PlusIcon /><span>{S.addOutline}</span></button>
      {shown.map((e) => (
        <Row key={e.id} e={e} n={indexOf(e.pageId) + 1} editing={editing === e.id}
          onJump={() => onJump(indexOf(e.pageId))} onEdit={() => setEditing(e.id)} onGrip={onGrip(e.id)}
          onRename={(v) => { setEditing(null); if (v.trim()) commit(entries.map((x) => (x.id === e.id ? { ...x, title: v.trim() } : x))); }}
          onDelete={() => commit(entries.filter((x) => x.id !== e.id))} />
      ))}
      {pdfRows.length > 0 && <hr className="nav-sep" />}
      {pdfRows.map((r, k) => (
        <button key={k} type="button" className="nav-pdf" style={{ paddingLeft: 12 + r.depth * 16 }} disabled={r.index < 0}
          onClick={() => onJump(r.index)}>
          <span>{r.title}</span><span className="nav-sub">{r.index >= 0 ? r.index + 1 : ''}</span>
        </button>
      ))}
    </div>
  );
}
