import { useRef, useState } from 'react';
import type { Page } from '../../model/types';
import { Sheet } from '../common/Overlay';
import { Progress } from '../common/Progress';
import { ShareIcon } from '../icons';
import { deliver, shareFile } from '../share';
import { S } from '../strings';
import { scopeIndices, type ExportScope } from './exportPlan';
import { Cancelled, exportPdfFile, exportPngFile, printPages, type ExportOpts } from './exportRun';

type ScopeKind = ExportScope['k'];
type Phase = { k: 'choose' } | { k: 'work'; v: number } | { k: 'tap'; file: File } | { k: 'error' };

function Seg<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { v: T; label: string }[]; onChange(v: T): void;
}) {
  return (
    <div className="ex-row">
      <span className="ex-label">{label}</span>
      <div className="segmented small" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange(v: boolean): void }) {
  return (
    <label className="ex-row">
      <span className="ex-label">{label}</span>
      <input type="checkbox" role="switch" className="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** Export / print a scope of pages as PDF or PNG images. `selected`: page indices picked in the overview. */
export function ExportSheet({ title, pages, index, selected, onClose }: {
  title: string; pages: () => readonly Page[]; index: number; selected?: readonly number[]; onClose(): void;
}) {
  const count = pages().length;
  const [phase, setPhase] = useState<Phase>({ k: 'choose' });
  const [scope, setScope] = useState<ScopeKind>(selected?.length ? 'selected' : 'current');
  const [from, setFrom] = useState(index + 1);
  const [to, setTo] = useState(count);
  const [format, setFormat] = useState<'pdf' | 'png'>('pdf');
  const [scale, setScale] = useState(2);
  const [background, setBackground] = useState(true);
  const [tapes, setTapes] = useState(true);
  const [notes, setNotes] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const plan = (): ExportScope =>
    scope === 'range' ? { k: 'range', from, to } : scope === 'selected' ? { k: 'selected', indices: selected ?? [] } : { k: scope };

  const run = async (print: boolean) => {
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase({ k: 'work', v: 0 });
    const progress = (v: number) => setPhase((p) => (p.k === 'work' ? { k: 'work', v } : p));
    try {
      const all = pages();
      const idx = scopeIndices(plan(), all.length, index);
      const list = idx.map((i) => all[i]);
      const o: ExportOpts = { background, tapes, scale, notes };
      if (print) { await printPages(list, o, progress, ctl.signal); onClose(); return; }
      const file = format === 'pdf'
        ? await exportPdfFile(title, list, o, progress, ctl.signal)
        : await exportPngFile(title, list, idx.map((i) => i + 1), all.length, o, progress, ctl.signal);
      if ((await deliver(file)) === 'tap') setPhase({ k: 'tap', file }); else onClose();
    } catch (e) {
      if (e instanceof Cancelled) setPhase({ k: 'choose' }); else setPhase({ k: 'error' });
    }
  };

  const scopes: { v: ScopeKind; label: string }[] = [
    { v: 'current', label: S.scopes.current }, { v: 'range', label: S.scopes.range },
    ...(selected?.length ? [{ v: 'selected' as const, label: `${S.scopes.selected} (${selected.length})` }] : []),
    { v: 'all', label: S.scopes.all },
  ];
  const num = (v: number, set: (n: number) => void, label: string) => (
    <input className="text-field ex-num" type="number" inputMode="numeric" min={1} max={count} value={v} aria-label={label}
      onChange={(e) => set(Math.max(1, Math.min(count, Number(e.target.value) || 1)))} />
  );
  const working = phase.k === 'work';
  return (
    <Sheet onClose={working ? () => undefined : onClose} label={S.export}>
      {phase.k === 'choose' && (
        <div className="ex-form">
          <Seg<ScopeKind> label={S.scope} value={scope} options={scopes} onChange={setScope} />
          {scope === 'range' && (
            <div className="ex-row ex-range">
              <span className="ex-label">{S.pageFrom}</span>{num(from, setFrom, S.pageFrom)}
              <span className="ex-label">{S.pageTo}</span>{num(to, setTo, S.pageTo)}
            </div>
          )}
          <Seg<'pdf' | 'png'> label={S.format} value={format} options={[{ v: 'pdf', label: 'PDF' }, { v: 'png', label: S.formatImages }]} onChange={setFormat} />
          {format === 'png' && <Seg<number> label={S.scale} value={scale} options={[1, 2, 3].map((v) => ({ v, label: `${v}×` }))} onChange={setScale} />}
          <Toggle label={S.withBackground} on={background} onChange={setBackground} />
          <Toggle label={S.withTapes} on={tapes} onChange={setTapes} />
          {pages().some((p) => p.items.some((it) => it.type === 'note' && it.collapsed)) && <Toggle label={S.rich.expandNotes} on={notes} onChange={setNotes} />}
          <div className="sheet-actions">
            <button type="button" className="pill" onClick={() => void run(true)}>{S.print}</button>
            <button type="button" className="pill primary" onClick={() => void run(false)}><ShareIcon /> {S.export}</button>
          </div>
        </div>
      )}
      {working && (<>
        <p className="sheet-note">{S.exporting}…</p>
        <Progress value={phase.v} label={S.exporting} />
        <div className="sheet-actions"><button type="button" className="pill" onClick={() => abort.current?.abort()}>{S.cancel}</button></div>
      </>)}
      {phase.k === 'tap' && (
        <div className="sheet-actions">
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="button" className="pill primary" onClick={() => { void shareFile(phase.file); onClose(); }}>
            <ShareIcon /> {S.share}
          </button>
        </div>
      )}
      {phase.k === 'error' && (
        <>
          <p className="confirm-text">{S.exportFailed}</p>
          <div className="sheet-actions"><button type="button" className="pill primary" onClick={onClose}>{S.ok}</button></div>
        </>
      )}
    </Sheet>
  );
}
