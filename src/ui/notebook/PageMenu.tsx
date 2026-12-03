import { LinkIcon } from '../b11Icons';
import { CardsIcon, ClipsIcon } from '../b12Icons';
import type { Page } from '../../model/types';
import { MenuItem, Popover } from '../common/Overlay';
import { BookmarkIcon, CopyIcon, DocImportIcon, EraserIcon, PlusIcon, ShareIcon, TrashIcon } from '../icons';
import { CameraIcon, ImagePageIcon, PaperIcon, SizeIcon, TurnIcon } from '../paperIcons';
import { S } from '../strings';
import { RevealIcon, TapeIcon } from '../toolIcons';

export interface PageMenuActions {
  onAdd(): void; onDuplicate(): void; onClear(): void; onDelete(): void; onBookmark(): void;
  onInsertPdf(): void; onExport(): void; onTapes(revealed: boolean): void;
  onPaper(): void; onSize(): void; onTurn(dir: 'left' | 'right'): void; onImage(): void; onScan(): void;
  onCopyLink(): void; onRemoveTapes(): void;
  onRecordings(): void; onStudy?: () => void;
}

export function PageMenu({ anchor, page, canDelete, onClose, board, ...a }: {
  anchor: DOMRect; page: Page; canDelete: boolean; onClose(): void;
  /** Whiteboard: one endless page, so no page structure, sizes or flashcards. */
  board?: boolean;
} & PageMenuActions) {
  const tapes = page.items.some((it) => it.type === 'tape');
  const close = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <Popover anchor={anchor} onClose={onClose} label={S.pageMenu}>
      {!board && <><div className="menu-row">
        {(['left', 'right'] as const).map((d) => (
          <button key={d} type="button" className="btn" aria-label={d === 'left' ? S.turnLeft : S.turnRight}
            title={d === 'left' ? S.turnLeft : S.turnRight} onClick={() => a.onTurn(d)}><TurnIcon dir={d} /></button>
        ))}
        <button type="button" className="btn" aria-label={S.changePaper} title={S.changePaper} onClick={close(a.onPaper)}><PaperIcon /></button>
        <button type="button" className="btn" aria-label={S.pageSize} title={S.pageSize} onClick={close(a.onSize)}><SizeIcon /></button>
      </div>
      <MenuItem icon={<PlusIcon />} label={S.addPages} onClick={close(a.onAdd)} />
      <MenuItem icon={<ImagePageIcon />} label={S.imagePage} onClick={close(a.onImage)} />
      <MenuItem icon={<CameraIcon />} label={S.scanPage} onClick={close(a.onScan)} />
      <MenuItem icon={<DocImportIcon />} label={S.insertPdf} onClick={close(a.onInsertPdf)} />
      <MenuItem icon={<CopyIcon />} label={S.duplicatePage} onClick={close(a.onDuplicate)} />
      </>}
      {!board && <MenuItem icon={<BookmarkIcon filled={page.bookmarked} />} label={page.bookmarked ? S.unbookmark : S.bookmark}
        onClick={close(a.onBookmark)} />}
      <MenuItem icon={<ShareIcon />} label={S.export} onClick={close(a.onExport)} />
      {!board && <MenuItem icon={<CardsIcon />} label={S.study} disabled={!a.onStudy} onClick={close(() => a.onStudy?.())} />}
      <MenuItem icon={<ClipsIcon />} label={S.recordings} onClick={close(a.onRecordings)} />
      {tapes && <>
        <MenuItem icon={<TapeIcon />} label={S.coverAll} onClick={close(() => a.onTapes(false))} />
        <MenuItem icon={<RevealIcon />} label={S.revealAll} onClick={close(() => a.onTapes(true))} />
        <MenuItem icon={<TrashIcon />} label={S.removeAllTape} onClick={close(a.onRemoveTapes)} />
      </>}
      {!board && <MenuItem icon={<LinkIcon />} label={S.copyPageLink} onClick={close(a.onCopyLink)} />}
      <MenuItem icon={<EraserIcon />} label={S.clearPage} onClick={close(a.onClear)} />
      {!board && <MenuItem icon={<TrashIcon />} label={S.deletePage} danger disabled={!canDelete} onClick={close(a.onDelete)} />}
    </Popover>
  );
}
