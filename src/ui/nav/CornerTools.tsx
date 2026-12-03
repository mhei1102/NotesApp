import type { ReactNode } from 'react';
import { PagesIcon, SearchIcon } from '../icons';
import { GearIcon, LockIcon, SidebarIcon } from '../navIcons';
import { S } from '../strings';

/** Right corner of the notebook screen: page indicator, navigation, find, lock, overview. */
export function CornerTools({ index, count, locked, onNav, onFind, onLock, onOverview, onPrefs, indicator }: {
  index: number; count: number; locked: boolean; onNav(): void; onFind(): void; onLock(): void; onOverview?: () => void;
  onPrefs(): void;
  /** Shown in place of the page count (whiteboard zoom). */
  indicator?: ReactNode;
}) {
  return (
    <div className="nb-corner right">
      <button type="button" className="btn float-btn" aria-label={S.navigate} onClick={onNav}><SidebarIcon /></button>
      {indicator ?? <span className="page-indicator" aria-live="polite">{index + 1} / {count}</span>}
      <button type="button" className="btn float-btn" aria-label={S.find} onClick={onFind}><SearchIcon /></button>
      <button type="button" className={locked ? 'btn float-btn locked' : 'btn float-btn'} aria-label={locked ? S.unlock : S.lock}
        aria-pressed={locked} onClick={onLock}><LockIcon locked={locked} /></button>
      {!locked && onOverview && <button type="button" className="btn float-btn" aria-label={S.overview} onClick={onOverview}><PagesIcon /></button>}
      <button type="button" className="btn float-btn" aria-label={S.settings} onClick={onPrefs}><GearIcon /></button>
    </div>
  );
}
