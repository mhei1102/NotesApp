import type { Folder } from '../../model/types';
import { AlphaIcon, ClockIcon, PlusIcon, SearchIcon, StarIcon, TrashIcon } from '../icons';
import { GearIcon } from '../navIcons';
import { go } from '../router';
import { S } from '../strings';

export type Sort = 'recent' | 'title';

export function TopBar(p: {
  path: Folder[]; query: string; onQuery(q: string): void; sort: Sort; onSort(): void;
  favOnly: boolean; onFav(): void; onAdd(r: DOMRect): void; onSettings(): void; dot: boolean;
}) {
  return (
    <header className="topbar">
      <nav className="crumbs" aria-label={S.library}>
        <button type="button" className="crumb" onClick={() => go({ name: 'library', folderId: null })}
          aria-current={p.path.length === 0 ? 'page' : undefined}>{S.library}</button>
        {p.path.map((f, i) => (
          <span key={f.id} className="crumb-wrap">
            <span className="crumb-sep" aria-hidden="true">/</span>
            <button type="button" className="crumb" onClick={() => go({ name: 'library', folderId: f.id })}
              aria-current={i === p.path.length - 1 ? 'page' : undefined}>{f.name}</button>
          </span>
        ))}
      </nav>
      <div className="topbar-tools">
        <label className="search">
          <SearchIcon />
          <input type="search" value={p.query} onChange={(e) => p.onQuery(e.target.value)} placeholder={S.search}
            aria-label={S.search} />
        </label>
        <button type="button" className="chip" aria-pressed={p.favOnly} onClick={p.onFav} aria-label={S.favourites}>
          <StarIcon filled={p.favOnly} />
        </button>
        <button type="button" className="btn" onClick={p.onSort}
          aria-label={p.sort === 'recent' ? S.sortRecent : S.sortTitle} title={p.sort === 'recent' ? S.sortRecent : S.sortTitle}>
          {p.sort === 'recent' ? <ClockIcon /> : <AlphaIcon />}
        </button>
        <button type="button" className="btn primary-btn" aria-label={S.add}
          onClick={(e) => p.onAdd(e.currentTarget.getBoundingClientRect())}>
          <PlusIcon />
        </button>
        <button type="button" className="btn" aria-label={S.trash} onClick={() => go({ name: 'trash' })}>
          <TrashIcon />
        </button>
        <button type="button" className="btn dot-host" aria-label={S.settings} onClick={p.onSettings}>
          <GearIcon />{p.dot && <span className="dot" aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
