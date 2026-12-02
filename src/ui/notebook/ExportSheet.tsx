import { useState } from 'react';
import { bgSize, renderPageThumbnail, tapePng, textPng } from '../../ink';
import type { Page } from '../../model/types';
import { loadAsset, withThumbDocs } from '../../pdf/docs';
import { pdfPageJpeg } from '../../pdf/raster';
import { Sheet } from '../common/Overlay';
import { Progress } from '../common/Progress';
import { NotebookIcon, PagesIcon, ShareIcon } from '../icons';
import { deliver, safeFileName, shareFile } from '../share';
import { S } from '../strings';

type Kind = 'notebook' | 'page' | 'png';
type Phase = { k: 'choose' } | { k: 'work'; v: number } | { k: 'tap'; file: File } | { k: 'error' };

/** Export pdf-lib pages; JPEG fallback for a source PDF pdf-lib cannot parse. */
async function makePdf(pages: Page[], onProgress: (v: number) => void): Promise<Uint8Array> {
  const { exportPdf } = await import('../../pdf/export');
  return exportPdf(pages, {
    loadAsset,
    onProgress: (d, t) => onProgress(d / t),
    rasterText: (it, dark) => textPng(it, dark, 3),
    rasterTape: (it) => tapePng(it, 3),
    rasterize: (p) => {
      const { bw, bh } = bgSize(p.paper, p.w, p.h);
      return withThumbDocs((docs) => pdfPageJpeg(docs, p.paper.pdf!.assetId, p.paper.pdf!.pageIndex, bw, bh));
    },
  });
}

export function ExportSheet({ title, pages, index, onClose }: {
  title: string; pages: () => readonly Page[]; index: number; onClose(): void;
}) {
  const [phase, setPhase] = useState<Phase>({ k: 'choose' });

  const run = async (kind: Kind) => {
    setPhase({ k: 'work', v: 0 });
    try {
      const all = [...pages()];
      const page = all[Math.min(index, all.length - 1)];
      let file: File;
      if (kind === 'png') {
        const blob = await renderPageThumbnail(page, Math.round(page.w * 3));
        file = new File([blob], safeFileName(title, 'png'), { type: 'image/png' });
      } else {
        const bytes = await makePdf(kind === 'notebook' ? all : [page], (v) => setPhase({ k: 'work', v }));
        file = new File([bytes as BlobPart], safeFileName(title, 'pdf'), { type: 'application/pdf' });
      }
      if ((await deliver(file)) === 'tap') setPhase({ k: 'tap', file }); else onClose();
    } catch {
      setPhase({ k: 'error' });
    }
  };

  const working = phase.k === 'work';
  return (
    <Sheet onClose={working ? () => undefined : onClose} label={S.export}>
      {phase.k === 'choose' && (
        <div className="picker">
          <button type="button" className="menu-item" onClick={() => void run('notebook')}><NotebookIcon /><span>{S.exportNotebookPdf}</span></button>
          <button type="button" className="menu-item" onClick={() => void run('page')}><PagesIcon /><span>{S.exportPagePdf}</span></button>
          <button type="button" className="menu-item" onClick={() => void run('png')}><PagesIcon /><span>{S.exportPagePng}</span></button>
        </div>
      )}
      {working && (<><p className="sheet-note">{S.exporting}…</p><Progress value={phase.v} label={S.exporting} /></>)}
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
