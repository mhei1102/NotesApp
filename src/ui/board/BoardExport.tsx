/** Whiteboard export: the content (plus a margin) or the current view, as one PDF page or a PNG. */
import { useState } from 'react';
import { boardBox, renderBoardBox, transformItem, type Engine } from '../../ink';
import { itemBox } from '../../ink';
import type { Page } from '../../model/types';
import { Sheet } from '../common/Overlay';
import { ShareIcon } from '../icons';
import { deliver, safeFileName, shareFile } from '../share';
import { S } from '../strings';
import { exportPdfFile } from '../notebook/exportRun';
import { pdfPlan, pngPlan, type Box } from './boardPlan';

type Area = 'content' | 'view';
type Phase = { k: 'choose' } | { k: 'work' } | { k: 'tap'; file: File; note?: string } | { k: 'error' };

const overlaps = (a: Box, b: Box) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** The board cropped to `b` and scaled by `k`, as an ordinary page (for the PDF exporter). */
export function croppedPage(page: Page, b: Box, k: number): Page {
  const m: [number, number, number, number, number, number] = [k, 0, 0, k, -b.x0 * k, -b.y0 * k];
  const items = page.items.filter((it) => overlaps(itemBox(it), b)).map((it) => transformItem(it, m));
  const out: Page = { ...page, w: (b.x1 - b.x0) * k, h: (b.y1 - b.y0) * k, items };
  delete out.board;
  return out;
}

function Seg<T extends string | number>({ label, value, options, on }: { label: string; value: T; options: { v: T; label: string }[]; on(v: T): void }) {
  return (
    <div className="ex-row">
      <span className="ex-label">{label}</span>
      <div className="segmented small" role="radiogroup" aria-label={label}>
        {options.map((o) => <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => on(o.v)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export function BoardExport({ engine, title, onClose }: { engine: Engine; title: string; onClose(): void }) {
  const [area, setArea] = useState<Area>('content');
  const [format, setFormat] = useState<'pdf' | 'png'>('pdf');
  const [scale, setScale] = useState(2);
  const [phase, setPhase] = useState<Phase>({ k: 'choose' });

  const run = async () => {
    const page = engine.pages()[0];
    const info = engine.boardInfo();
    if (!page || !info) return;
    setPhase({ k: 'work' });
    try {
      const b = area === 'view' ? info.view : boardBox(page);
      let file: File, note: string | undefined;
      if (format === 'pdf') {
        const plan = pdfPlan(b);
        file = await exportPdfFile(title, [croppedPage(page, b, plan.scale)], { background: true, tapes: true, scale: 2 }, () => undefined, new AbortController().signal);
        if (plan.scaled) note = S.scaledNote(Math.round(plan.scale * 100));
      } else {
        const plan = pngPlan(b, scale);
        const canvas = await renderBoardBox(page, b, plan.w);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        canvas.width = canvas.height = 0;
        if (!blob) throw new Error('png');
        file = new File([blob], safeFileName(title, 'png'), { type: 'image/png' });
        if (plan.capped) note = S.scaledNote(Math.round((plan.w / ((b.x1 - b.x0) * scale)) * 100));
      }
      if (note || (await deliver(file)) === 'tap') setPhase({ k: 'tap', file, note }); else onClose();
    } catch {
      setPhase({ k: 'error' });
    }
  };

  return (
    <Sheet onClose={phase.k === 'work' ? () => undefined : onClose} label={S.export}>
      {phase.k === 'choose' && (
        <div className="ex-form">
          <Seg<Area> label={S.exportArea} value={area} on={setArea} options={[{ v: 'content', label: S.areaContent }, { v: 'view', label: S.areaView }]} />
          <Seg<'pdf' | 'png'> label={S.format} value={format} on={setFormat} options={[{ v: 'pdf', label: 'PDF' }, { v: 'png', label: 'PNG' }]} />
          {format === 'png' && <Seg<number> label={S.scale} value={scale} on={setScale} options={[1, 2, 3].map((v) => ({ v, label: `${v}×` }))} />}
          <div className="sheet-actions">
            <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
            <button type="button" className="pill primary" onClick={() => void run()}><ShareIcon /> {S.export}</button>
          </div>
        </div>
      )}
      {phase.k === 'work' && <p className="sheet-note">{S.exporting}…</p>}
      {phase.k === 'tap' && (<>
        {phase.note && <p className="sheet-note">{phase.note}</p>}
        <div className="sheet-actions">
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="button" className="pill primary" onClick={() => { void shareFile(phase.file); onClose(); }}><ShareIcon /> {S.share}</button>
        </div>
      </>)}
      {phase.k === 'error' && (<>
        <p className="confirm-text">{S.exportFailed}</p>
        <div className="sheet-actions"><button type="button" className="pill primary" onClick={onClose}>{S.ok}</button></div>
      </>)}
    </Sheet>
  );
}
