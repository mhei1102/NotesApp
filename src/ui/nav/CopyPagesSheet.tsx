import { useEffect, useState } from 'react';
import type { Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { Sheet } from '../common/Overlay';
import { NotebookIcon } from '../icons';
import { S } from '../strings';
import { isSealed } from '../lockSession';

/** Pick another notebook to copy the selected pages into. */
export function CopyPagesSheet({ repo, exclude, onPick, onClose }: {
  repo: Repo; exclude: string; onPick(nb: Notebook): void; onClose(): void;
}) {
  const [list, setList] = useState<Notebook[] | null>(null);
  useEffect(() => {
    void repo.notebooks().then((ns) => setList(ns.filter((n) => n.id !== exclude && n.trashedAt === undefined && !isSealed(n))
      .sort((a, b) => b.updatedAt - a.updatedAt)));
  }, [repo, exclude]);
  return (
    <Sheet onClose={onClose} label={S.copyToNotebook}>
      <div className="picker">
        {list?.map((n) => (
          <button key={n.id} type="button" className="menu-item" onClick={() => { onPick(n); onClose(); }}>
            <NotebookIcon /><span>{n.title}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
