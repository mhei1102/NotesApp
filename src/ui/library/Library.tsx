import { useCallback, useEffect, useMemo, useState } from 'react';
import { COVER_COLORS, type Folder, type Notebook } from '../../model/types';
import { titleFromFileName } from '../../pdf/import';
import type { Store } from '../../store';
import { MenuItem, Popover } from '../common/Overlay';
import { CopyIcon, FolderIcon, StarIcon, TrashIcon } from '../icons';
import { isPdfFile, usePdfImport } from '../pdfFlows';
import { go, type Route } from '../router';
import { S } from '../strings';
import { AddCard, FolderCard, NotebookCard } from './Cards';
import { FolderPicker, RenameSheet } from './Dialogs';
import { LookSheet } from './LookSheet';
import { PaletteIcon } from '../paperIcons';
import { NewSheet, type NewNotebookChoice } from './NewSheet';
import { TopBar, type Sort } from './TopBar';
import { TrashView } from './TrashView';
import { useBackup } from '../backupFlows';
import { BackupIcon } from '../navIcons';
import { tabs } from '../tabStore';
import { SearchResults } from './SearchResults';
import { SettingsSheet, useBackupDot } from './SettingsSheet';
import { useLibrarySearch } from './useLibrarySearch';

export type Target = { kind: 'folder'; f: Folder } | { kind: 'notebook'; n: Notebook };
type Dialog = { kind: 'rename' | 'move' | 'look'; t: Target } | { kind: 'new' } | { kind: 'settings' } | null;

export function Library({ store, route }: { store: Store; route: Route }) {
  const { repo, saver } = store;
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [favOnly, setFavOnly] = useState(false);
  const [menu, setMenu] = useState<{ t: Target; rect: DOMRect } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dropping, setDropping] = useState(false);
  const pdfImport = usePdfImport();

  const refresh = useCallback(async () => {
    await saver.flush();
    const [fs, ns] = await Promise.all([repo.folders(), repo.notebooks()]);
    setFolders(fs);
    setNotebooks(ns);
    tabs.prune(new Set(ns.filter((n) => n.trashedAt === undefined).map((n) => n.id)));
    setLoaded(true);
    setVersion((v) => v + 1);
  }, [repo, saver]);

  useEffect(() => { void refresh(); }, [refresh, route.name]); // also after returning from the trash
  useEffect(() => { void repo.meta<Sort>('librarySort').then((s) => { if (s) setSort(s); }); }, [repo]);

  const folderId = route.name === 'library' ? route.folderId : null;
  const live = useMemo(() => ({
    folders: folders.filter((f) => f.trashedAt === undefined),
    notebooks: notebooks.filter((n) => n.trashedAt === undefined),
  }), [folders, notebooks]);

  const path = useMemo(() => {
    const byId = new Map(live.folders.map((f) => [f.id, f]));
    const out: Folder[] = [];
    for (let f = folderId ? byId.get(folderId) : undefined; f && out.length < 50; f = f.parentId ? byId.get(f.parentId) : undefined) out.unshift(f);
    return out;
  }, [live.folders, folderId]);

  useEffect(() => {
    if (loaded && route.name === 'library' && folderId && path.length === 0) go({ name: 'library', folderId: null });
  }, [loaded, route.name, folderId, path.length]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let fs = live.folders, ns = live.notebooks;
    if (q) {
      fs = fs.filter((f) => f.name.toLowerCase().includes(q));
      ns = ns.filter((n) => n.title.toLowerCase().includes(q));
    } else if (!favOnly) {
      fs = fs.filter((f) => f.parentId === folderId);
      ns = ns.filter((n) => n.folderId === folderId);
    }
    if (favOnly) { fs = []; ns = ns.filter((n) => n.favorite); }
    const cmp = <T,>(key: (x: T) => string, time: (x: T) => number) => (a: T, b: T) =>
      sort === 'title' ? key(a).localeCompare(key(b), 'zh-Hant') : time(b) - time(a);
    return {
      folders: [...fs].sort(cmp((f) => f.name, (f) => f.updatedAt)),
      notebooks: [...ns].sort(cmp((n) => n.title, (n) => n.updatedAt)),
    };
  }, [live, query, favOnly, folderId, sort]);

  const count = (id: string) =>
    live.folders.filter((f) => f.parentId === id).length + live.notebooks.filter((n) => n.folderId === id).length;

  const act = (fn: () => Promise<unknown>) => () => { setMenu(null); void fn().then(refresh); };

  const createNotebook = (c: NewNotebookChoice) => void repo.createNotebook({
    title: c.title, folderId, w: c.w, h: c.h, paper: c.paper, coverColor: c.cover.color, coverDesign: c.cover.design,
  }).then((nb) => go({ name: 'notebook', id: nb.id }));

  /** Each PDF becomes a notebook in the current folder (cover = its first page). */
  const importPdfs = (files: File[]) => void pdfImport.run(files, async ({ asset, pages }, file) => {
    await repo.saveAsset(asset);
    const coverColor = COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];
    await repo.createNotebookFromPages({ title: titleFromFileName(file.name) || S.untitled, folderId, coverColor }, pages);
    await refresh();
  });

  const backups = useBackup(store, () => void refresh());
  const hits = useLibrarySearch(repo, query, live.folders, live.notebooks, version);
  const dot = useBackupDot(repo, useMemo(() => [...folders, ...notebooks].map((x) => x.updatedAt), [folders, notebooks]), version);

  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  const drop = {
    onDragOver: (e: React.DragEvent) => { if (hasFiles(e)) { e.preventDefault(); setDropping(true); } },
    onDragLeave: (e: React.DragEvent) => { if (e.currentTarget === e.target) setDropping(false); },
    onDrop: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDropping(false);
      const files = [...e.dataTransfer.files];
      importPdfs(files.filter(isPdfFile));
    },
  };

  const toggleSort = () => {
    const next: Sort = sort === 'recent' ? 'title' : 'recent';
    setSort(next);
    void repo.setMeta('librarySort', next);
  };

  if (route.name === 'trash') return <TrashView repo={repo} />;

  const empty = loaded && shown.folders.length === 0 && shown.notebooks.length === 0;
  const t = menu?.t;
  return (
    <div className={dropping ? 'library drop-hint' : 'library'} {...drop}>
      <TopBar path={path} query={query} onQuery={setQuery} sort={sort} onSort={toggleSort}
        favOnly={favOnly} onFav={() => setFavOnly((v) => !v)} onAdd={() => setDialog({ kind: 'new' })}
        onSettings={() => setDialog({ kind: 'settings' })} dot={dot} />
      <main className="grid">
        {shown.folders.map((f) => (
          <FolderCard key={f.id} folder={f} count={count(f.id)} date={f.updatedAt}
            onOpen={() => { setQuery(''); go({ name: 'library', folderId: f.id }); }}
            onMenu={(rect) => setMenu({ t: { kind: 'folder', f }, rect })} />
        ))}
        {shown.notebooks.map((n) => (
          <NotebookCard key={n.id} nb={n} repo={repo} version={version} onOpen={() => go({ name: 'notebook', id: n.id })}
            onMenu={(rect) => setMenu({ t: { kind: 'notebook', n }, rect })} />
        ))}
        {empty && !query && !favOnly && <AddCard big onAdd={() => setDialog({ kind: 'new' })} />}
        {query.trim() && <SearchResults groups={hits} query={query.trim()} />}
      </main>

      {menu && t && (
        <Popover anchor={menu.rect} onClose={() => setMenu(null)} label={S.more}>
          <MenuItem label={S.rename} onClick={() => { setMenu(null); setDialog({ kind: 'rename', t }); }} />
          <MenuItem icon={<FolderIcon />} label={S.move} onClick={() => { setMenu(null); setDialog({ kind: 'move', t }); }} />
          <MenuItem icon={<PaletteIcon />} label={t.kind === 'notebook' ? S.cover : S.look} onClick={() => { setMenu(null); setDialog({ kind: 'look', t }); }} />
          {t.kind === 'notebook' && <>
            <MenuItem icon={<CopyIcon />} label={S.duplicate} onClick={act(() => repo.duplicateNotebook(t.n.id, t.n.title + S.copySuffix))} />
            <MenuItem icon={<StarIcon filled={t.n.favorite} />} label={t.n.favorite ? S.unfavourite : S.favourite}
              onClick={act(() => repo.updateNotebook(t.n.id, { favorite: !t.n.favorite }))} />
            <MenuItem icon={<BackupIcon />} label={S.backupOne} onClick={() => { setMenu(null); void backups.backup(t.n); }} />
          </>}
          <MenuItem icon={<TrashIcon />} label={S.delete} danger
            onClick={act(() => (t.kind === 'folder' ? repo.trashFolder(t.f.id) : repo.trashNotebook(t.n.id)))} />
        </Popover>
      )}

      {dialog?.kind === 'new' && (
        <NewSheet repo={repo} onClose={() => setDialog(null)} onNotebook={createNotebook} onImport={importPdfs}
          onFolder={(name) => void repo.createFolder(name, folderId).then(refresh)} />
      )}
      {dialog?.kind === 'rename' && (
        <RenameSheet value={dialog.t.kind === 'folder' ? dialog.t.f.name : dialog.t.n.title} onClose={() => setDialog(null)}
          onSave={(v) => {
            const d = dialog.t;
            void (d.kind === 'folder' ? repo.renameFolder(d.f.id, v) : repo.updateNotebook(d.n.id, { title: v })).then(refresh);
          }} />
      )}
      {dialog?.kind === 'move' && (
        <FolderPicker folders={folders} onClose={() => setDialog(null)}
          current={dialog.t.kind === 'folder' ? dialog.t.f.parentId : dialog.t.n.folderId}
          exclude={dialog.t.kind === 'folder' ? dialog.t.f.id : undefined}
          onPick={(id) => {
            const d = dialog.t;
            void (d.kind === 'folder' ? repo.moveFolder(d.f.id, id) : repo.updateNotebook(d.n.id, { folderId: id })).then(refresh);
          }} />
      )}
      {dialog?.kind === 'look' && <LookSheet t={dialog.t} repo={repo} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.kind === 'settings' && (
        <SettingsSheet repo={repo} onClose={() => setDialog(null)} onBackup={() => void backups.backup().then(refresh)}
          onRestore={(f) => void backups.restore(f)} />
      )}
      {pdfImport.sheet}
      {backups.sheet}
    </div>
  );
}
