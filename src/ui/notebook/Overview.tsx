import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../../ink';
import type { Page } from '../../model/types';
import { BackIcon, BookmarkIcon, CheckIcon, CopyIcon, DocImportIcon, PlusIcon, ShareIcon, TrashIcon } from '../icons';
import { S } from '../strings';
import { usePageThumb } from '../thumbs';
import { CopyToIcon } from '../navIcons';
import { useReorder } from './useReorder';
import type { PageSheets } from './PageSheets';
import { ImagePageIcon, PaperIcon, SizeIcon, TurnIcon } from '../paperIcons';

const THUMB_PX = 280;

function Tile({ page, n, current, selected, selecting, dragging, target, refFn, onPointerDown, onKey }: {
  page: Page; n: number; current: boolean; selected: boolean; selecting: boolean; dragging: boolean; target: boolean;
  refFn(el: HTMLElement | null): void; onPointerDown(e: React.PointerEvent<HTMLElement>): void; onKey(): void;
}) {
  const url = usePageThumb(page, THUMB_PX);
  const cls = ['ov-tile', current && 'current', selected && 'selected', dragging && 'dragging', target && 'target']
    .filter(Boolean).join(' ');
  return (
    <div className={cls} ref={refFn}>
      <button type="button" className="ov-thumb" aria-label={`${S.page} ${n}`} aria-pressed={selecting ? selected : undefined}
        style={{ aspectRatio: `${page.w} / ${page.h}` }} onPointerDown={onPointerDown}
        onClick={(e) => { if (e.detail === 0) onKey(); /* keyboard activation; pointer taps come from useReorder */ }}>
        {url && <img src={url} alt="" draggable={false} />}
        {page.bookmarked && <span className="ribbon"><BookmarkIcon filled /></span>}
        {selecting && <span className="check">{selected && <CheckIcon />}</span>}
      </button>
      <span className="ov-num">{n}</span>
    </div>
  );
}

export function Overview({ engine, current, onClose, onCopyTo, sheets, onExport, onInsertPdf }: {
  engine: Engine; current: number; onClose(): void; onCopyTo?(pages: Page[]): void; sheets?: PageSheets;
  onExport?(indices: number[]): void; onInsertPdf?(after: number): void;
}) {
  const [, setRev] = useState(0);
  const bump = () => setRev((r) => r + 1);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [onlyMarked, setOnlyMarked] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLElement | null)[]>([]);
  const pages = engine.pages();
  const shown = pages.map((page, index) => ({ page, index })).filter((x) => !onlyMarked || x.page.bookmarked);

  useEffect(() => engine.subscribe(bump), [engine]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const tap = (k: number) => {
    const { page, index } = shown[k];
    if (selecting) {
      setSelected((s) => { const n = new Set(s); if (n.has(page.id)) n.delete(page.id); else n.add(page.id); return n; });
    } else {
      engine.scrollToPage(index);
      onClose();
    }
  };
  const { drag, onPointerDown } = useReorder({
    enabled: !selecting && !onlyMarked, scroller, tiles,
    onTap: tap,
    onMove: (from, to) => { engine.movePage(shown[from].index, shown[to].index); bump(); },
  });

  const selIdx = () => pages.map((p, i) => (selected.has(p.id) ? i : -1)).filter((i) => i >= 0);
  const done = () => { setSelected(new Set()); setSelecting(false); bump(); };

  return (
    <div className="overview" role="dialog" aria-label={S.overview}>
      <header className="topbar">
        <nav className="crumbs">
          <button type="button" className="btn" aria-label={S.close} onClick={onClose}><BackIcon /></button>
        </nav>
        <div className="topbar-tools">
          {selecting ? <>
            {sheets && selected.size === 1 && <button type="button" className="btn" aria-label={S.addPages} title={S.addPages}
              onClick={() => sheets.addPage(selIdx()[0], 'after')}><PlusIcon /></button>}
            {sheets && selected.size === 1 && <button type="button" className="btn" aria-label={S.imagePage} title={S.imagePage}
              onClick={() => sheets.image(selIdx()[0])}><ImagePageIcon /></button>}
            {onInsertPdf && selected.size === 1 && <button type="button" className="btn" aria-label={S.insertPdf} title={S.insertPdf}
              onClick={() => onInsertPdf(selIdx()[0])}><DocImportIcon /></button>}
            {onExport && <button type="button" className="btn" aria-label={S.export} title={S.export}
              disabled={selected.size === 0} onClick={() => onExport(selIdx())}><ShareIcon /></button>}
            {(['left', 'right'] as const).map((d) => (
              <button key={d} type="button" className="btn" aria-label={d === 'left' ? S.turnLeft : S.turnRight}
                disabled={selected.size === 0} onClick={() => { engine.turnPages(selIdx(), d); bump(); }}><TurnIcon dir={d} /></button>
            ))}
            {sheets && <button type="button" className="btn" aria-label={S.changePaper} title={S.changePaper}
              disabled={selected.size === 0} onClick={() => sheets.paper(selIdx())}><PaperIcon /></button>}
            {sheets && <button type="button" className="btn" aria-label={S.pageSize} title={S.pageSize}
              disabled={selected.size === 0} onClick={() => sheets.size(selIdx())}><SizeIcon /></button>}
            <button type="button" className="btn" aria-label={S.duplicate} disabled={selected.size === 0}
              onClick={() => { engine.duplicatePages(selIdx()); done(); }}><CopyIcon /></button>
            {onCopyTo && <button type="button" className="btn" aria-label={S.copyToNotebook} title={S.copyToNotebook}
              disabled={selected.size === 0} onClick={() => { onCopyTo(selIdx().map((i) => pages[i])); done(); }}><CopyToIcon /></button>}
            <button type="button" className="btn danger-btn" aria-label={S.delete}
              disabled={selected.size === 0 || selected.size >= pages.length}
              onClick={() => { engine.deletePages(selIdx()); done(); }}><TrashIcon /></button>
            <button type="button" className="pill primary" onClick={done}>{S.done}</button>
          </> : <>
            <button type="button" className="chip" aria-pressed={onlyMarked} aria-label={S.bookmarks}
              onClick={() => setOnlyMarked((v) => !v)}><BookmarkIcon filled={onlyMarked} /></button>
            <button type="button" className="pill" onClick={() => setSelecting(true)}>{S.select}</button>
          </>}
        </div>
      </header>
      <div className="ov-grid" ref={scroller}>
        {shown.map(({ page, index }, k) => (
          <Tile key={page.id} page={page} n={index + 1} current={index === current} selecting={selecting}
            selected={selected.has(page.id)} dragging={drag?.from === k} target={!!drag && drag.to === k && drag.from !== k}
            refFn={(el) => { tiles.current[k] = el; }} onPointerDown={(e) => onPointerDown(e, k)} onKey={() => tap(k)} />
        ))}
        {!selecting && !onlyMarked && (
          <div className="ov-tile">
            <button type="button" className="ov-thumb ov-add" aria-label={S.addPage}
              style={{ aspectRatio: `${pages[pages.length - 1].w} / ${pages[pages.length - 1].h}` }}
              onClick={() => { if (sheets) sheets.addPage(pages.length - 1, 'end'); else { engine.addPageAfter(pages.length - 1); bump(); } }}>
              <PlusIcon />
            </button>
          </div>
        )}
      </div>
      {drag && (
        <div className="ov-ghost" style={{ width: drag.w, height: drag.h, transform: `translate(${drag.x - drag.w / 2}px, ${drag.y - drag.h / 2}px)` }} />
      )}
    </div>
  );
}
