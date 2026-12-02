import { useCallback, useEffect, useState } from 'react';
import type { Folder, Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { Confirm, MenuItem, Popover } from '../common/Overlay';
import { BackIcon, RestoreIcon, TrashIcon } from '../icons';
import { go } from '../router';
import { S } from '../strings';
import { FolderCard, NotebookCard } from './Cards';

type Entry = { kind: 'folder'; f: Folder } | { kind: 'notebook'; n: Notebook };

export function TrashView({ repo }: { repo: Repo }) {
  const [items, setItems] = useState<{ folders: Folder[]; notebooks: Notebook[] }>({ folders: [], notebooks: [] });
  const [version, setVersion] = useState(0);
  const [menu, setMenu] = useState<{ e: Entry; rect: DOMRect } | null>(null);
  const [confirm, setConfirm] = useState<{ text: string; run: () => Promise<void> } | null>(null);

  const refresh = useCallback(async () => {
    setItems(await repo.trash());
    setVersion((v) => v + 1);
  }, [repo]);
  useEffect(() => { void refresh(); }, [refresh]);

  const run = (fn: () => Promise<void>) => { setMenu(null); void fn().then(refresh); };
  const empty = items.folders.length === 0 && items.notebooks.length === 0;
  const e = menu?.e;

  return (
    <div className="library">
      <header className="topbar">
        <nav className="crumbs">
          <button type="button" className="btn" aria-label={S.back} onClick={() => go({ name: 'library', folderId: null })}>
            <BackIcon />
          </button>
          <span className="crumb" aria-current="page"><TrashIcon /></span>
        </nav>
        <div className="topbar-tools">
          <button type="button" className="pill danger" disabled={empty}
            onClick={() => setConfirm({ text: S.confirmEmpty, run: () => repo.emptyTrash() })}>{S.emptyTrash}</button>
        </div>
      </header>
      <main className="grid">
        {items.folders.map((f) => (
          <FolderCard key={f.id} folder={f} date={f.trashedAt}
            onOpen={() => undefined} onMenu={(rect) => setMenu({ e: { kind: 'folder', f }, rect })} />
        ))}
        {items.notebooks.map((n) => (
          <NotebookCard key={n.id} nb={n} repo={repo} version={version}
            onOpen={() => undefined} onMenu={(rect) => setMenu({ e: { kind: 'notebook', n }, rect })} />
        ))}
      </main>
      {menu && e && (
        <Popover anchor={menu.rect} onClose={() => setMenu(null)} label={S.more}>
          <MenuItem icon={<RestoreIcon />} label={S.restore}
            onClick={() => run(() => (e.kind === 'folder' ? repo.restoreFolder(e.f.id) : repo.restoreNotebook(e.n.id)))} />
          <MenuItem icon={<TrashIcon />} label={S.deleteForever} danger onClick={() => {
            setMenu(null);
            setConfirm({
              text: S.confirmForever,
              run: () => (e.kind === 'folder' ? repo.deleteFolderForever(e.f.id) : repo.deleteNotebookForever(e.n.id)),
            });
          }} />
        </Popover>
      )}
      {confirm && (
        <Confirm text={confirm.text} action={S.deleteForever} onClose={() => setConfirm(null)}
          onConfirm={() => void confirm.run().then(refresh)} />
      )}
    </div>
  );
}
