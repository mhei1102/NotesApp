import type { Folder, Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { CoverArt } from '../common/Cover';
import { BoardIcon } from '../b12bIcons';
import { kindOf } from '../../model/types';
import { useLongPress } from '../common/useLongPress';
import { FolderGlyph } from '../paperIcons';
import { CheckIcon, MoreIcon, PlusIcon, StarIcon } from '../icons';
import { LockIcon } from '../navIcons';
import { isSealed } from '../lockSession';
import { S } from '../strings';
import { useStoredThumb } from '../thumbs';
import { useDropTarget } from './dnd';
import { useDue } from '../study/dueStore';

const dateFmt = new Intl.DateTimeFormat('zh-HK', { month: 'short', day: 'numeric' });
export const shortDate = (t: number) => dateFmt.format(new Date(t));

/** What every card and list row shares: tap (with modifier keys), menu, selection, drag. */
export interface ItemUi {
  onTap(e?: React.MouseEvent<HTMLElement>): void;
  onMenu(r: DOMRect): void;
  selecting?: boolean;
  selected?: boolean;
  drag?: { draggable: boolean; onDragStart(e: React.DragEvent): void };
}

export function MoreButton({ onMenu }: { onMenu: (r: DOMRect) => void }) {
  return (
    <button type="button" className="card-more" aria-label={S.more}
      onClick={(e) => { e.stopPropagation(); onMenu(e.currentTarget.getBoundingClientRect()); }}>
      <MoreIcon />
    </button>
  );
}

export const SelectMark = ({ ui }: { ui: ItemUi }) =>
  ui.selecting ? <span className={ui.selected ? 'sel-mark on' : 'sel-mark'} aria-hidden="true">{ui.selected && <CheckIcon />}</span> : null;

/** Cover art, first-page thumbnail, or (password-locked) a blurred colour with a lock badge. */
export function NotebookCover({ nb, repo, version, small }: { nb: Notebook; repo: Repo; version: number; small?: boolean }) {
  const sealed = isSealed(nb);
  const thumb = useStoredThumb(repo, nb.cover.design || sealed ? undefined : nb.pageIds[0], small ? 120 : 300, version);
  const cls = ['cover', nb.cover.design && 'cover-art', sealed && 'sealed', small && 'small'].filter(Boolean).join(' ');
  return (
    <span className={cls} style={nb.cover.design ? undefined : { background: nb.cover.color }}>
      {nb.cover.design ? <CoverArt color={nb.cover.color} design={nb.cover.design} />
        : thumb && !sealed ? <img src={thumb} alt="" draggable={false} /> : <span className="cover-blank" />}
      {sealed && <span className="lock-badge" aria-label={S.lockedBook}><LockIcon locked /></span>}
      {kindOf(nb) === 'board' && <span className="board-badge" aria-label={S.whiteboard}><BoardIcon /></span>}
    </span>
  );
}

export function NotebookCard({ nb, repo, version, ui }: { nb: Notebook; repo: Repo; version: number; ui: ItemUi }) {
  const press = useLongPress(ui.onTap, ui.onMenu);
  const due = useDue(nb.id);
  return (
    <div className={ui.selected ? 'card selected' : 'card'}>
      {due > 0 && !isSealed(nb) && <span className="due-dot" aria-label={S.dueN(due)}>{due}</span>}
      <button type="button" className="card-hit" aria-label={nb.title} aria-pressed={ui.selecting ? !!ui.selected : undefined} {...press} {...ui.drag}>
        <NotebookCover nb={nb} repo={repo} version={version} />
        <SelectMark ui={ui} />
      </button>
      <div className="card-foot">
        <div className="card-text">
          <span className="card-title">{nb.favorite && <span className="fav"><StarIcon filled /></span>}{nb.title}</span>
          <span className="card-date">{shortDate(nb.updatedAt)}</span>
        </div>
        <MoreButton onMenu={ui.onMenu} />
      </div>
    </div>
  );
}

export function FolderShape({ folder, count }: { folder: Folder; count?: number }) {
  return (
    <span className="folder-shape" style={folder.color ? { '--folder': folder.color } as React.CSSProperties : undefined}>
      <svg viewBox="0 0 150 116" aria-hidden="true">
        <path d="M8 14a8 8 0 0 1 8-8h38l12 12h68a8 8 0 0 1 8 8v80a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" className="folder-back" />
        <path d="M8 32a8 8 0 0 1 8-8h118a8 8 0 0 1 8 8v74a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" className="folder-front" />
      </svg>
      {folder.icon && folder.icon !== 'none' && <span className="folder-icon"><FolderGlyph id={folder.icon} /></span>}
      {count !== undefined && <span className="folder-count">{count}</span>}
    </span>
  );
}

export function FolderCard({ folder, count, ui, onDropItems }: {
  folder: Folder; count?: number; ui: ItemUi; onDropItems?(keys: string[]): void;
}) {
  const press = useLongPress(ui.onTap, ui.onMenu);
  const drop = useDropTarget(onDropItems);
  const cls = ['card', ui.selected && 'selected', drop.over && 'drop-over'].filter(Boolean).join(' ');
  return (
    <div className={cls} {...drop.props}>
      <button type="button" className="card-hit" aria-label={folder.name} aria-pressed={ui.selecting ? !!ui.selected : undefined} {...press} {...ui.drag}>
        <FolderShape folder={folder} count={count} />
        <SelectMark ui={ui} />
      </button>
      <div className="card-foot">
        <div className="card-text">
          <span className="card-title">{folder.name}</span>
          <span className="card-date">{shortDate(folder.updatedAt)}</span>
        </div>
        <MoreButton onMenu={ui.onMenu} />
      </div>
    </div>
  );
}

export function AddCard({ onAdd, big }: { onAdd(r: DOMRect): void; big?: boolean }) {
  return (
    <div className={big ? 'card add-card big' : 'card add-card'}>
      <button type="button" className="card-hit" aria-label={S.add}
        onClick={(e) => onAdd(e.currentTarget.getBoundingClientRect())}>
        <span className="add-shape"><PlusIcon /></span>
      </button>
    </div>
  );
}
