import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { Folder, Notebook } from '../../model/types';
import type { Store } from '../../store';
import { useBackup } from '../backupFlows';
import { isSealed, lockAllNow } from '../lockSession';
import { PasswordSheet } from '../LockSheets';
import { go, type Route } from '../router';
import { S } from '../strings';
import { tabs } from '../tabStore';
import { AddCard, FolderCard, NotebookCard, type ItemUi } from './Cards';
import { CardMenu, InfoSheet, type CardActions, type PwMode, type Target } from './CardMenu';
import { FolderPicker, RenameSheet } from './Dialogs';
import { dragSource } from './dnd';
import { duplicateMany, favouriteMany, LAST_PAPER_KEY, moveMany, notebooksIn, quickNote, trashMany, type Picked } from './libraryOps';
import { FolderRow, NotebookRow } from './ListRows';
import { EMPTY_SELECTION, entryKey, liveRecents, selectReducer, sortEntries, splitKeys, type Entry } from './logic';
import { LookSheet } from './LookSheet';
import { NewSheet, type NewNotebookChoice } from './NewSheet';
import { RECENTS_KEY } from './recents';
import { SearchResults } from './SearchResults';
import { SelectBar } from './SelectBar';
import { SettingsSheet, useBackupDot } from './SettingsSheet';
import { TopBar } from './TopBar';
import { TrashView } from './TrashView';
import { RecentsRow, useLibraryPrefs } from './useLibraryPrefs';
import { useLibraryImport } from './useLibraryImport';
import { useLibrarySearch } from './useLibrarySearch';
const ClipList = lazy(() => import('../rec/ClipList').then((m) => ({ default: m.ClipList })));
import { refreshDue } from '../study/dueStore';

export type { Target } from './CardMenu';
type Dialog = { kind: 'rename' | 'move' | 'look'; t: Target } | { kind: 'moveMany' } | { kind: 'new' } | { kind: 'settings' } | { kind: 'clips' }
  | { kind: 'info'; n: Notebook } | { kind: 'password'; n: Notebook; mode: PwMode } | null;

const toTarget = (e: Entry): Target => (e.kind === 'folder' ? { kind: 'folder', f: e.f } : { kind: 'notebook', n: e.n });

export function Library({ store, route }: { store: Store; route: Route }) {
  const { repo, saver } = store;
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [menu, setMenu] = useState<{ t: Target; rect: DOMRect } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dropping, setDropping] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [sel, dispatch] = useReducer(selectReducer, EMPTY_SELECTION);
  const [notice, setNotice] = useState<string | null>(null);
  const prefs = useLibraryPrefs(repo);

  const refresh = useCallback(async () => {
    await saver.flush();
    const [fs, ns, rs] = await Promise.all([repo.folders(), repo.notebooks(), repo.meta<string[]>(RECENTS_KEY)]);
    setFolders(fs);
    setNotebooks(ns);
    setRecentIds(rs ?? []);
    tabs.prune(new Set(ns.filter((n) => n.trashedAt === undefined).map((n) => n.id)));
    setLoaded(true);
    setVersion((v) => v + 1);
  }, [repo, saver]);

  useEffect(() => { void refresh(); }, [refresh, route.name]); // also after returning from the trash
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const folderId = route.name === 'library' ? route.folderId : null;
  useEffect(() => { dispatch({ t: 'clear' }); setSelecting(false); }, [folderId]);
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

  const q = query.trim().toLowerCase();
  const entries = useMemo(() => {
    let fs = live.folders, ns = live.notebooks;
    if (q) {
      fs = fs.filter((f) => f.name.toLowerCase().includes(q));
      ns = ns.filter((n) => n.title.toLowerCase().includes(q));
    } else if (!favOnly) {
      fs = fs.filter((f) => f.parentId === folderId);
      ns = ns.filter((n) => n.folderId === folderId);
    }
    if (favOnly) { fs = []; ns = ns.filter((n) => n.favorite); }
    return sortEntries(fs, ns, prefs.sort);
  }, [live, q, favOnly, folderId, prefs.sort]);
  const order = useMemo(() => entries.map(entryKey), [entries]);
  const recents = useMemo(() => liveRecents(recentIds, live.notebooks), [recentIds, live.notebooks]);

  const count = (id: string) =>
    live.folders.filter((f) => f.parentId === id).length + live.notebooks.filter((n) => n.folderId === id).length;
  const after = (p: Promise<unknown>) => void p.then(refresh);
  const openNb = (n: Notebook) => go({ name: 'notebook', id: n.id });
  const importer = useLibraryImport(repo, folderId, refresh);
  const backups = useBackup(store, () => void refresh());
  const hits = useLibrarySearch(repo, query, live.folders, live.notebooks, version);
  const dot = useBackupDot(repo, useMemo(() => [...folders, ...notebooks].map((x) => x.updatedAt), [folders, notebooks]), version);

  useEffect(() => { void refreshDue(repo).catch(() => undefined); }, [repo, version]);

  const createNotebook = (c: NewNotebookChoice) => {
    if (!c.kind) void repo.setMeta(LAST_PAPER_KEY, { w: c.w, h: c.h, paper: c.paper });
    void repo.createNotebook({
      title: c.title, folderId, w: c.w, h: c.h, paper: c.paper, coverColor: c.cover.color, coverDesign: c.cover.design, kind: c.kind,
    }).then(openNb);
  };

  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  const drop = {
    onDragOver: (e: React.DragEvent) => { if (hasFiles(e)) { e.preventDefault(); setDropping(true); } },
    onDragLeave: (e: React.DragEvent) => { if (e.currentTarget === e.target) setDropping(false); },
    onDrop: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDropping(false);
      importer.run([...e.dataTransfer.files]);
    },
  };

  const moveTo = (to: string | null, keys: string[]) => {
    const p = splitKeys(keys);
    after(moveMany(repo, { folders: p.folders.filter((id) => id !== to), notebooks: p.notebooks }, to));
    dispatch({ t: 'clear' });
    setSelecting(false);
  };
  const tap = (e: Entry) => (ev?: React.MouseEvent<HTMLElement>) => {
    const key = entryKey(e);
    if (ev && (ev.metaKey || ev.ctrlKey)) { setSelecting(true); dispatch({ t: 'toggle', key }); return; }
    if (ev?.shiftKey && (selecting || sel.anchor)) { setSelecting(true); dispatch({ t: 'range', key, order }); return; }
    if (selecting) { dispatch({ t: 'toggle', key }); return; }
    if (e.kind === 'folder') { setQuery(''); go({ name: 'library', folderId: e.f.id }); } else openNb(e.n);
  };
  const ui = (e: Entry): ItemUi => {
    const key = entryKey(e);
    return {
      onTap: tap(e), onMenu: (rect) => setMenu({ t: toTarget(e), rect }), selecting, selected: sel.keys.has(key),
      drag: dragSource(() => (sel.keys.has(key) ? [...sel.keys] : [key])),
    };
  };
  const dropInto = (f: Folder) => (keys: string[]) => moveTo(f.id, keys.filter((k) => k !== `f:${f.id}`));

  const picked = (): Picked => splitKeys(sel.keys);
  const endSelect = () => { dispatch({ t: 'clear' }); setSelecting(false); };
  const backupOf = (ns: Notebook[], title: string) => {
    const open = ns.filter((n) => !isSealed(n));
    if (open.length < ns.length) setNotice(S.sealedSkipped);
    if (open.length) void backups.backup({ ids: open.map((n) => n.id), title });
  };
  const bulk = {
    move: () => setDialog({ kind: 'moveMany' }),
    favourite: () => after(favouriteMany(repo, picked().notebooks, live.notebooks)),
    duplicate: () => after(duplicateMany(repo, picked(), folders, notebooks).then((n) => { if (n) setNotice(S.sealedSkipped); })),
    backup: () => backupOf(notebooksIn(picked(), live.folders, live.notebooks), path[path.length - 1]?.name ?? S.library),
    trash: () => { after(trashMany(repo, picked())); endSelect(); },
    all: () => dispatch({ t: 'all', order }),
    done: endSelect,
  };
  const card: CardActions = {
    rename: () => menu && setDialog({ kind: 'rename', t: menu.t }),
    move: () => menu && setDialog({ kind: 'move', t: menu.t }),
    look: () => menu && setDialog({ kind: 'look', t: menu.t }),
    remove: () => { const t = menu?.t; if (t) after(t.kind === 'folder' ? repo.trashFolder(t.f.id) : repo.trashNotebook(t.n.id)); },
    duplicate: (n) => after(repo.duplicateNotebook(n.id, n.title + S.copySuffix)),
    favourite: (n) => after(repo.updateNotebook(n.id, { favorite: !n.favorite })),
    backup: (n) => backupOf([n], n.title),
    info: (n) => setDialog({ kind: 'info', n }),
    password: (n, mode) => setDialog({ kind: 'password', n, mode }),
  };

  if (route.name === 'trash') return <TrashView repo={repo} />;

  const empty = loaded && entries.length === 0;
  const showRecents = !q && !favOnly && folderId === null && recents.length > 0 && !selecting;
  const list = prefs.view === 'list';
  return (
    <div className={dropping ? 'library drop-hint' : 'library'} {...drop}>
      <TopBar path={path} query={query} onQuery={setQuery} sort={prefs.sort} onSort={prefs.setSort}
        view={prefs.view} onView={prefs.setView} selecting={selecting} onSelect={() => (selecting ? endSelect() : setSelecting(true))}
        onQuick={() => void quickNote(repo, folderId).then(openNb)} onDropTo={moveTo}
        favOnly={favOnly} onFav={() => setFavOnly((v) => !v)} onAdd={() => setDialog({ kind: 'new' })}
        onSettings={() => setDialog({ kind: 'settings' })} dot={dot} />
      <div className="library-scroll">
        {showRecents && <RecentsRow list={recents} open={prefs.recentsOpen} onToggle={() => prefs.setRecentsOpen(!prefs.recentsOpen)}
          repo={repo} version={version} onOpen={openNb} onMenu={(n, rect) => setMenu({ t: { kind: 'notebook', n }, rect })} />}
        <main className={list ? 'lrows' : 'grid'}>
          {entries.map((e) => e.kind === 'folder'
            ? (list ? <FolderRow key={e.f.id} folder={e.f} count={count(e.f.id)} ui={ui(e)} onDropItems={dropInto(e.f)} />
              : <FolderCard key={e.f.id} folder={e.f} count={count(e.f.id)} ui={ui(e)} onDropItems={dropInto(e.f)} />)
            : (list ? <NotebookRow key={e.n.id} nb={e.n} repo={repo} version={version} ui={ui(e)} onFavourite={() => card.favourite(e.n)} />
              : <NotebookCard key={e.n.id} nb={e.n} repo={repo} version={version} ui={ui(e)} />))}
          {empty && !query && !favOnly && <AddCard big onAdd={() => setDialog({ kind: 'new' })} />}
          {query.trim() && <SearchResults groups={hits} query={query.trim()} />}
        </main>
      </div>
      {selecting && <SelectBar count={sel.keys.size} notebooks={picked().notebooks.length} a={bulk} />}
      {notice && <div className="toast" role="status">{notice}</div>}

      {menu && <CardMenu t={menu.t} anchor={menu.rect} onClose={() => setMenu(null)} a={card} />}
      {dialog?.kind === 'new' && (
        <NewSheet repo={repo} onClose={() => setDialog(null)} onNotebook={createNotebook} onImport={importer.run}
          onFolder={(name) => after(repo.createFolder(name, folderId))} />
      )}
      {dialog?.kind === 'rename' && (
        <RenameSheet value={dialog.t.kind === 'folder' ? dialog.t.f.name : dialog.t.n.title} onClose={() => setDialog(null)}
          onSave={(v) => {
            const d = dialog.t;
            after(d.kind === 'folder' ? repo.renameFolder(d.f.id, v) : repo.updateNotebook(d.n.id, { title: v }));
          }} />
      )}
      {dialog?.kind === 'move' && (
        <FolderPicker folders={folders} onClose={() => setDialog(null)}
          current={dialog.t.kind === 'folder' ? dialog.t.f.parentId : dialog.t.n.folderId}
          exclude={dialog.t.kind === 'folder' ? [dialog.t.f.id] : undefined}
          onPick={(id) => moveTo(id, [dialog.t.kind === 'folder' ? `f:${dialog.t.f.id}` : `n:${dialog.t.n.id}`])} />
      )}
      {dialog?.kind === 'moveMany' && (
        <FolderPicker folders={folders} onClose={() => setDialog(null)} current={folderId} exclude={picked().folders}
          onPick={(id) => moveTo(id, [...sel.keys])} />
      )}
      {dialog?.kind === 'look' && <LookSheet t={dialog.t} repo={repo} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.kind === 'info' && <InfoSheet repo={repo} nb={dialog.n} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'password' && (
        <PasswordSheet nb={dialog.n} mode={dialog.mode} onClose={() => setDialog(null)}
          onDone={(lock) => after(repo.updateNotebook(dialog.n.id, { lock: lock ?? undefined }))} />
      )}
      {dialog?.kind === 'settings' && (
        <SettingsSheet repo={repo} onClose={() => setDialog(null)} onBackup={() => void backups.backup().then(refresh)}
          onRecordings={() => setDialog({ kind: 'clips' })}
          onRestore={(f) => void backups.restore(f)} onLockNow={() => { lockAllNow(); void refresh(); }} />
      )}
      {dialog?.kind === 'clips' && <Suspense fallback={null}><ClipList repo={repo} names={new Map(live.notebooks.map((n) => [n.id, n.title]))} onClose={() => setDialog(null)} /></Suspense>}
      {importer.sheet}
      {backups.sheet}
    </div>
  );
}
