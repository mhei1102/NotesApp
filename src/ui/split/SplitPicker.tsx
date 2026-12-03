/** Choose the notebook for the other pane: open tabs first, then recently opened ones. */
import { useEffect, useState } from 'react';
import type { Repo } from '../../store';
import { Sheet } from '../common/Overlay';
import { RECENTS_KEY } from '../library/recents';
import { S } from '../strings';
import { useTabs } from '../tabStore';

export function SplitPicker({ repo, onPick, onClose }: { repo: Repo; onPick(id: string): void; onClose(): void }) {
  const { state, titles } = useTabs();
  const [recent, setRecent] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const ids = ((await repo.meta<string[]>(RECENTS_KEY)) ?? []).filter((id) => !state.ids.includes(id));
      const nbs = await Promise.all(ids.map((id) => repo.notebook(id)));
      if (alive) setRecent(nbs.flatMap((n) => (n && n.trashedAt === undefined ? [{ id: n.id, title: n.title }] : [])));
    })();
    return () => { alive = false; };
  }, [repo, state.ids]);
  const item = (id: string, title: string) => (
    <button key={id} type="button" className="menu-item" onClick={() => onPick(id)}><span>{title || S.untitled}</span></button>
  );
  return (
    <Sheet onClose={onClose} label={S.split}>
      <div className="split-pick">
        {state.ids.map((id) => item(id, titles.get(id) ?? ''))}
        {recent.length > 0 && <h3 className="sheet-sub">{S.recent}</h3>}
        {recent.map((r) => item(r.id, r.title))}
      </div>
    </Sheet>
  );
}
