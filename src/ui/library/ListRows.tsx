import type { Folder, Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { useLongPress } from '../common/useLongPress';
import { StarIcon } from '../icons';
import { S } from '../strings';
import { FolderShape, MoreButton, NotebookCover, SelectMark, shortDate, type ItemUi } from './Cards';
import { useDropTarget } from './dnd';

export function NotebookRow({ nb, repo, version, ui, onFavourite }: {
  nb: Notebook; repo: Repo; version: number; ui: ItemUi; onFavourite(): void;
}) {
  const press = useLongPress(ui.onTap, ui.onMenu);
  return (
    <div className={ui.selected ? 'lrow selected' : 'lrow'}>
      <button type="button" className="lrow-hit" aria-label={nb.title} aria-pressed={ui.selecting ? !!ui.selected : undefined} {...press} {...ui.drag}>
        <SelectMark ui={ui} />
        <span className="lrow-cover"><NotebookCover nb={nb} repo={repo} version={version} small /></span>
        <span className="lrow-title">{nb.title}</span>
        <span className="lrow-meta">{S.pagesN(nb.pageIds.length)}</span>
        <span className="lrow-meta lrow-date">{shortDate(nb.updatedAt)}</span>
      </button>
      <button type="button" className={nb.favorite ? 'card-more fav-btn on' : 'card-more fav-btn'} aria-pressed={nb.favorite}
        aria-label={nb.favorite ? S.unfavourite : S.favourite} onClick={onFavourite}><StarIcon filled={nb.favorite} /></button>
      <MoreButton onMenu={ui.onMenu} />
    </div>
  );
}

export function FolderRow({ folder, count, ui, onDropItems }: {
  folder: Folder; count: number; ui: ItemUi; onDropItems?(keys: string[]): void;
}) {
  const press = useLongPress(ui.onTap, ui.onMenu);
  const drop = useDropTarget(onDropItems);
  const cls = ['lrow', ui.selected && 'selected', drop.over && 'drop-over'].filter(Boolean).join(' ');
  return (
    <div className={cls} {...drop.props}>
      <button type="button" className="lrow-hit" aria-label={folder.name} aria-pressed={ui.selecting ? !!ui.selected : undefined} {...press} {...ui.drag}>
        <SelectMark ui={ui} />
        <span className="lrow-cover lrow-folder"><FolderShape folder={folder} /></span>
        <span className="lrow-title">{folder.name}</span>
        <span className="lrow-meta">{count}</span>
        <span className="lrow-meta lrow-date">{shortDate(folder.updatedAt)}</span>
      </button>
      <span className="card-more" aria-hidden="true" />
      <MoreButton onMenu={ui.onMenu} />
    </div>
  );
}
