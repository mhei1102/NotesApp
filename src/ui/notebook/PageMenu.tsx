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
}

export function PageMenu({ anchor, page, canDelete, onClose, ...a }: {
  anchor: DOMRect; page: Page; canDelete: boolean; onClose(): void;
} & PageMenuActions) {
  const tapes = page.items.some((it) => it.type === 'tape');
  const close = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <Popover anchor={anchor} onClose={onClose} label={S.pageMenu}>
      <div className="menu-row">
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
      <MenuItem icon={<BookmarkIcon filled={page.bookmarked} />} label={page.bookmarked ? S.unbookmark : S.bookmark}
        onClick={close(a.onBookmark)} />
      <MenuItem icon={<ShareIcon />} label={S.export} onClick={close(a.onExport)} />
      {tapes && <>
        <MenuItem icon={<TapeIcon />} label={S.coverAll} onClick={close(() => a.onTapes(false))} />
        <MenuItem icon={<RevealIcon />} label={S.revealAll} onClick={close(() => a.onTapes(true))} />
      </>}
      <MenuItem icon={<EraserIcon />} label={S.clearPage} onClick={close(a.onClear)} />
      <MenuItem icon={<TrashIcon />} label={S.deletePage} danger disabled={!canDelete} onClick={close(a.onDelete)} />
    </Popover>
  );
}
