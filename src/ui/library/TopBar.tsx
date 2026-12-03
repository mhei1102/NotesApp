import { useState } from 'react';
import type { Folder } from '../../model/types';
import { MenuItem, Popover } from '../common/Overlay';
import { CheckIcon, PlusIcon, SearchIcon, StarIcon, TrashIcon } from '../icons';
import { ArrowIcon, GearIcon, GridIcon, ListIcon, QuickNoteIcon, SelectIcon, SortIcon } from '../navIcons';
import { go } from '../router';
import { S } from '../strings';
import { useDropTarget } from './dnd';
import { SORT_KEYS, type Sort } from './logic';

export type View = 'grid' | 'list';

/** Breadcrumb that also takes dragged items (desktop). */
function Crumb({ id, name, current, onDropTo }: { id: string | null; name: string; current: boolean; onDropTo?(id: string | null, keys: string[]): void }) {
  const drop = useDropTarget(onDropTo && ((keys) => onDropTo(id, keys)));
  return (
    <button type="button" className={drop.over ? 'crumb drop-over' : 'crumb'} {...drop.props}
      onClick={() => go({ name: 'library', folderId: id })} aria-current={current ? 'page' : undefined}>{name}</button>
  );
}

function SortMenu({ anchor, sort, onSort, onClose }: { anchor: DOMRect; sort: Sort; onSort(s: Sort): void; onClose(): void }) {
  return (
    <Popover anchor={anchor} onClose={onClose} label={S.sortBy}>
      {SORT_KEYS.map((key) => (
        <MenuItem key={key} label={S.sortKeys[key]} icon={sort.key === key ? <CheckIcon /> : <span className="menu-gap" />}
          onClick={() => onSort({ key, asc: key === 'title' || key === 'type' })} />
      ))}
      <div className="menu-row">
        {[true, false].map((asc) => (
          <button key={String(asc)} type="button" className="chip" aria-pressed={sort.asc === asc}
            aria-label={asc ? S.ascending : S.descending} title={asc ? S.ascending : S.descending}
            onClick={() => onSort({ ...sort, asc })}><ArrowIcon up={asc} /></button>
        ))}
      </div>
    </Popover>
  );
}

export function TopBar(p: {
  path: Folder[]; query: string; onQuery(q: string): void; sort: Sort; onSort(s: Sort): void;
  view: View; onView(v: View): void; selecting: boolean; onSelect(): void; onQuick(): void;
  favOnly: boolean; onFav(): void; onAdd(r: DOMRect): void; onSettings(): void; dot: boolean;
  onDropTo?(folderId: string | null, keys: string[]): void;
}) {
  const [sortAt, setSortAt] = useState<DOMRect | null>(null);
  return (
    <header className="topbar">
      <nav className="crumbs" aria-label={S.library}>
        <Crumb id={null} name={S.library} current={p.path.length === 0} onDropTo={p.onDropTo} />
        {p.path.map((f, i) => (
          <span key={f.id} className="crumb-wrap">
            <span className="crumb-sep" aria-hidden="true">/</span>
            <Crumb id={f.id} name={f.name} current={i === p.path.length - 1} onDropTo={p.onDropTo} />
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
        <button type="button" className="btn" aria-label={S.sortBy} title={S.sortKeys[p.sort.key]}
          onClick={(e) => setSortAt(e.currentTarget.getBoundingClientRect())}><SortIcon /></button>
        <button type="button" className="btn" aria-label={p.view === 'grid' ? S.viewList : S.viewGrid}
          title={p.view === 'grid' ? S.viewList : S.viewGrid} onClick={() => p.onView(p.view === 'grid' ? 'list' : 'grid')}>
          {p.view === 'grid' ? <ListIcon /> : <GridIcon />}
        </button>
        <button type="button" className="chip" aria-pressed={p.selecting} aria-label={S.select} title={S.select} onClick={p.onSelect}>
          <SelectIcon />
        </button>
        <button type="button" className="btn" aria-label={S.quickNote} title={S.quickNote} onClick={p.onQuick}><QuickNoteIcon /></button>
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
      {sortAt && <SortMenu anchor={sortAt} sort={p.sort} onClose={() => setSortAt(null)} onSort={(s) => { p.onSort(s); }} />}
    </header>
  );
}
