import { useEffect, useState } from 'react';
import type { Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { ChevronIcon } from '../navIcons';
import { S } from '../strings';
import { NotebookCard } from './Cards';
import { DEFAULT_SORT, readSort, type Sort } from './logic';
import type { View } from './TopBar';

/** Grid/list, sort and the recents row's open state, kept in meta. */
export function useLibraryPrefs(repo: Repo) {
  const [view, setView] = useState<View>('grid');
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [recentsOpen, setRecentsOpen] = useState(true);
  useEffect(() => {
    void Promise.all([repo.meta<View>('libraryView'), repo.meta<unknown>('librarySort'), repo.meta<boolean>('recentsOpen')])
      .then(([v, s, r]) => { if (v === 'list') setView('list'); setSort(readSort(s)); if (r === false) setRecentsOpen(false); });
  }, [repo]);
  const persist = <T,>(key: string, set: (v: T) => void) => (v: T) => { set(v); void repo.setMeta(key, v); };
  return {
    view, setView: persist('libraryView', setView),
    sort, setSort: persist('librarySort', setSort),
    recentsOpen, setRecentsOpen: persist('recentsOpen', setRecentsOpen),
  };
}

/** The last opened notebooks, collapsible. */
export function RecentsRow({ list, open, onToggle, repo, version, onOpen, onMenu }: {
  list: Notebook[]; open: boolean; onToggle(): void; repo: Repo; version: number;
  onOpen(n: Notebook): void; onMenu(n: Notebook, r: DOMRect): void;
}) {
  return (
    <section className="recents" aria-label={S.recents}>
      <button type="button" className="recents-head" aria-expanded={open} onClick={onToggle}>
        <span>{S.recents}</span><ChevronIcon up={open} />
      </button>
      {open && (
        <div className="recents-row">
          {list.map((n) => (
            <NotebookCard key={n.id} nb={n} repo={repo} version={version}
              ui={{ onTap: () => onOpen(n), onMenu: (r) => onMenu(n, r) }} />
          ))}
        </div>
      )}
    </section>
  );
}
