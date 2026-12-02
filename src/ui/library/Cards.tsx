import type { Folder, Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { CoverArt } from '../common/Cover';
import { useLongPress } from '../common/useLongPress';
import { FolderGlyph } from '../paperIcons';
import { MoreIcon, PlusIcon, StarIcon } from '../icons';
import { S } from '../strings';
import { useStoredThumb } from '../thumbs';

const dateFmt = new Intl.DateTimeFormat('zh-HK', { month: 'short', day: 'numeric' });
export const shortDate = (t: number) => dateFmt.format(new Date(t));

function MoreButton({ onMenu }: { onMenu: (r: DOMRect) => void }) {
  return (
    <button type="button" className="card-more" aria-label={S.more}
      onClick={(e) => { e.stopPropagation(); onMenu(e.currentTarget.getBoundingClientRect()); }}>
      <MoreIcon />
    </button>
  );
}

export function NotebookCard({ nb, repo, version, onOpen, onMenu }: {
  nb: Notebook; repo: Repo; version: number; onOpen(): void; onMenu(r: DOMRect): void;
}) {
  const press = useLongPress(onOpen, onMenu);
  const thumb = useStoredThumb(repo, nb.cover.design ? undefined : nb.pageIds[0], 300, version);
  return (
    <div className="card">
      <button type="button" className="card-hit" aria-label={nb.title} {...press}>
        {nb.cover.design ? (
          <span className="cover cover-art"><CoverArt color={nb.cover.color} design={nb.cover.design} /></span>
        ) : (
          <span className="cover" style={{ background: nb.cover.color }}>
            {thumb ? <img src={thumb} alt="" draggable={false} /> : <span className="cover-blank" />}
          </span>
        )}
      </button>
      <div className="card-foot">
        <div className="card-text">
          <span className="card-title">{nb.favorite && <span className="fav"><StarIcon filled /></span>}{nb.title}</span>
          <span className="card-date">{shortDate(nb.updatedAt)}</span>
        </div>
        <MoreButton onMenu={onMenu} />
      </div>
    </div>
  );
}

export function FolderCard({ folder, count, onOpen, onMenu, date }: {
  folder: Folder; count?: number; onOpen(): void; onMenu(r: DOMRect): void; date?: number;
}) {
  const press = useLongPress(onOpen, onMenu);
  return (
    <div className="card">
      <button type="button" className="card-hit" aria-label={folder.name} {...press}>
        <span className="folder-shape" style={folder.color ? { '--folder': folder.color } as React.CSSProperties : undefined}>
          <svg viewBox="0 0 150 116" aria-hidden="true">
            <path d="M8 14a8 8 0 0 1 8-8h38l12 12h68a8 8 0 0 1 8 8v80a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" className="folder-back" />
            <path d="M8 32a8 8 0 0 1 8-8h118a8 8 0 0 1 8 8v74a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" className="folder-front" />
          </svg>
          {folder.icon && folder.icon !== 'none' && <span className="folder-icon"><FolderGlyph id={folder.icon} /></span>}
          {count !== undefined && <span className="folder-count">{count}</span>}
        </span>
      </button>
      <div className="card-foot">
        <div className="card-text">
          <span className="card-title">{folder.name}</span>
          {date !== undefined && <span className="card-date">{shortDate(date)}</span>}
        </div>
        <MoreButton onMenu={onMenu} />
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
