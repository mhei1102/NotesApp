import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_TEXT_STYLE, type Engine, type EngineState, type TextEditInfo, type TextItem, type TextStyle, type Tool } from '../../ink';
import type { Page } from '../../model/types';
import type { Store } from '../../store';
import { clearJump } from '../jump';
import { CornerTools } from '../nav/CornerTools';
import { FindBar } from '../nav/FindBar';
import { tabs } from '../tabStore';
import { isSealed, unlockSession } from '../lockSession';
import { UnlockScreen } from '../LockSheets';
import { recordRecent } from '../library/recents';
import { go } from '../router';
import { S } from '../strings';
import { CropOverlay } from './CropOverlay';
import { Dock } from './Dock';
import { PageMenu } from './PageMenu';
import { usePageSheets } from './PageSheets';
import { OptionsRow, type RowKind } from './OptionsRow';
import { PasteBubble, SelectionBar } from './SelectionBar';
import { TextEditor } from './TextEditor';
import { ToolEditor } from './ToolEditors';
import { EraserPanel, InkPanel, ShapePanel } from './ToolPanels';
import { presetOf, useEngineTools } from './useEngineTools';
import { lockKey, type Loaded } from './loadNotebook';
import { useToolPrefs } from './useToolPrefs';
import { TitleField } from './TitleField';
import { useImages } from './useImages';
import { useInsertFiles } from './useInsertFiles';
import { useFullscreen, useNotebookExtras } from './useNotebookExtras';
import { useRich } from './useRich';
import { HandleIcon } from '../b10Icons';
import { currentColor } from '../presets';
import { useB11 } from './useB11';
import { useB12 } from './useB12';
import { preloadB12b, useB12b } from './useB12b';
import { useEditorEngine } from './useEditorEngine';
import { CopyPagesSheet, ExportSheet, NavPanel, Overview, PrefsSheet, preloadOnIdle } from './lazyPanels';
import { usePane } from '../split/pane';
import { acquireNotebook, releaseNotebook, viewKey } from '../split/docs';
import { sharedTools, useSharedTools, useSplit } from '../split/splitStore';

/** Loads the notebook (or shares the copy the other pane has), opens its tab, then mounts the editor. */
export function NotebookScreen({ store, id }: { store: Store; id: string }) {
  const { slot } = usePane();
  const [data, setData] = useState<Loaded | null>(null);
  const [, setOpened] = useState(0);
  useEffect(() => {
    let alive = true, got = false;
    void acquireNotebook(store, id, slot).then((d) => {
      if (!d) { tabs.close(id); go({ name: 'library', folderId: null }); return; }
      if (!alive) { releaseNotebook(id); return; }
      got = true;
      tabs.open(id, d.nb.title);
      tabs.setHome(d.nb.folderId);
      setData(d);
    });
    return () => { alive = false; if (got) releaseNotebook(id); };
  }, [store, id, slot]);
  if (!data) return <div className="surface" />;
  if (isSealed(data.nb)) {
    return <UnlockScreen nb={data.nb} onBack={() => go({ name: 'library', folderId: data.nb.folderId })}
      onUnlock={() => { unlockSession(data.nb.id); setOpened((n) => n + 1); }} />;
  }
  return <Editor store={store} data={data} />;
}

/** Text style survives switching notebooks within a session (tool and shape: `sharedTools`). */
let lastText = DEFAULT_TEXT_STYLE;

function rowKind(tool: Tool, editing: boolean, selText: boolean): RowKind {
  if (editing || tool === 'text' || (tool === 'lasso' && selText)) return 'text';
  return presetOf(tool) ?? (tool === 'tape' || tool === 'lasso' ? tool : null);
}

function Editor({ store, data }: { store: Store; data: Loaded }) {
  const { nb, pages, prefs: initialPrefs, locked: initialLock, jump, scroll } = data;
  const pane = usePane();
  const sp = useSplit();
  const focused = pane.slot === null || sp?.focus === pane.slot;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { tool, shape } = useSharedTools();
  const setTool = useCallback((t: Tool) => sharedTools.set({ tool: t }), []);
  const [textStyle, setTextStyle] = useState<TextStyle>(lastText);
  const [editing, setEditing] = useState<TextEditInfo | null>(null);
  const [selText, setSelText] = useState<{ any: boolean; one: TextItem | null }>({ any: false, one: null });
  const [cropId, setCropId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [st, setSt] = useState<EngineState>({ canUndo: false, canRedo: false, pageIndex: 0, pageCount: pages.length });
  const [title, setTitle] = useState(nb.title);
  const [pageMenu, setPageMenu] = useState<DOMRect | null>(null);
  const [overview, setOverview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [locked, setLocked] = useState(initialLock);
  const [nav, setNav] = useState(false);
  const [find, setFind] = useState<{ query: string; pageId: string } | null | false>(jump?.query ? { query: jump.query, pageId: jump.pageId } : false);
  const [copying, setCopying] = useState<Page[] | null>(null);
  const [exportSel, setExportSel] = useState<number[] | undefined>();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const full = useFullscreen();
  const kind = rowKind(tool, !!editing, selText.any);
  const shownStyle: TextStyle = editing ? editing.item : (tool === 'lasso' && selText.one) || textStyle;
  const tp = useToolPrefs(store.repo, initialPrefs, { color: shownStyle.color, setColor: (color) => restyle({ color }) });
  const prefs = tp.prefs;
  /** Tool to go back to after one erasing gesture ("switch back" eraser option). */
  const backTo = useRef<Tool | null>(null);
  const pasteSystem = useRef<(at: { x: number; y: number } | null) => Promise<void> | void>(() => undefined);
  const stRef = useRef(st);
  stRef.current = st;
  const { engine, engineRef } = useEditorEngine(store, data, surfaceRef, {
    opts: () => ({ ...ex.engineOpts, ...b11.engineOpts }), setSt, setEditing, setSelText, setNotice: (s) => setNotice(s),
    pasteSystem, backTo, setTool, viewKey: viewKey(nb.id, pane.slot),
  });
  const getEngine = useCallback((): Engine | null => engineRef.current, [engineRef]);
  const inserts = useInsertFiles(getEngine, store, () => stRef.current.pageIndex, surfaceRef, setNotice);
  useEffect(() => { void recordRecent(store.repo, nb.id); }, [store, nb]);
  const images = useImages(getEngine, store, surfaceRef, () => setTool('lasso'), () => setNotice(S.imageFailed));
  const sheets = usePageSheets(getEngine, store, () => setNotice(S.imageFailed));
  pasteSystem.current = images.pasteSystem;
  const ex = useNotebookExtras({
    engine, nbId: nb.id, locked, tool, setTool, pageIndex: () => stRef.current.pageIndex, onImage: () => images.open(),
    onFind: () => setFind((f) => f || null), onLock: () => toggleLock(), onNav: () => setNav(true), inactive: () => !pane.active(),
  });
  const rich = useRich({ engine, repo: store.repo, editing, locked, textStyle, colors: prefs.presets.text.colors, onTextLink: () => b11.textLink(),
    onDefaults: (s) => { setTextStyle((t) => ({ ...t, ...s })); engine?.setTextStyle(s); } });
  const b11 = useB11({ engine, store, nb, jump, locked, pageIndex: () => stRef.current.pageIndex, notice: setNotice,
    markColors: () => [...new Set([currentColor(prefs, 'highlighter'), ...prefs.presets.highlighter.colors])], onFind: (query, pageId) => setFind({ query, pageId }) });
  const b12 = useB12({ engine, store, nb, locked, notice: setNotice });
  const b12b = useB12b({ engine, store, nb, scroll, surface: surfaceRef, tool, locked, title });
  useEffect(() => preloadOnIdle([preloadB12b]), []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);
  useEffect(() => { engine?.setInputMode({ readOnly: locked }); }, [engine, locked]);
  useEffect(() => { engine?.setFocused(focused); }, [engine, focused]);
  useEffect(() => { if (jump) clearJump(); }, [jump]);
  const toggleLock = () => {
    const next = !locked;
    setLocked(next);
    if (next) { setPageMenu(null); tp.setEditor(null); }
    void store.repo.setMeta(lockKey(nb.id), next);
  };

  useEffect(() => { lastText = textStyle; }, [textStyle]);
  useEngineTools(engine, tool, shape, prefs, textStyle);

  const rename = (v: string) => {
    setTitle(v);
    tabs.setTitle(nb.id, v);
    nb.title = v;
    nb.updatedAt = Date.now();
    store.saver.queueNotebook(nb);
  };
  const restyle = (patch: Partial<TextStyle>) => {
    // A text box selected with the lasso is restyled on its own; the defaults stay.
    if (editing || !(tool === 'lasso' && selText.any)) setTextStyle((t) => ({ ...t, ...patch }));
    engine?.setTextStyle(patch);
  };
  const onTool = (t: Tool, anchor: DOMRect) => {
    if (t === tool) {
      if (t === 'eraser') tp.setEditor({ kind: 'eraser', anchor });
      else if (t === 'pen' || t === 'pencil' || t === 'highlighter') tp.setEditor({ kind: 'ink', tool: t, anchor });
      else if (t === 'shape') tp.setEditor({ kind: 'shapes', anchor });
      return;
    }
    backTo.current = t === 'eraser' && prefs.eraser.auto ? tool : null;
    setTool(t);
  };
  const set = tp.setPrefs;

  const closeOverview = useCallback(() => setOverview(false), []);
  const e = engine;
  const i = st.pageIndex;
  const page = e?.pages()[i];
  /** Chrome belongs to the focused pane; presentation hides it all. */
  const chrome = focused && !b12b.presenting;
  const edit = chrome && !locked;

  return (
    <>
      <div ref={surfaceRef} className={locked ? 'surface locked' : 'surface'} />
      {e && <div className="objects-layer"><TextEditor engine={e} /></div>}
      {!b12b.presenting && <div className="nb-corner left"><TitleField value={title} onChange={rename} /></div>}
      {edit && <>
      <Dock tool={tool} shape={shape} pins={prefs.pins} onPins={(pins) => set((x) => ({ ...x, pins }))}
        canUndo={st.canUndo} canRedo={st.canRedo} onTool={onTool}
        onAction={(a, r) => (a === 'image' ? images.open() : a === 'elements' ? b11.openElements() : b12.onAction(a) || rich.onAction(a as 'sticky', r))}
        active={{ record: b12.recording }} toggles={ex.toggles} onToggle={ex.onToggle}
        onUndo={() => e?.undo()} onRedo={() => e?.redo()} onPageMenu={setPageMenu} />
      <div className="row2-slot" onMouseDown={(ev) => ev.preventDefault()}>
        <OptionsRow kind={kind} prefs={prefs} onSlot={tp.onSlot}
          onStyle={(penStyle) => set((x) => ({ ...x, penStyle }))} onPencil={(pencilStyle) => set((x) => ({ ...x, pencilStyle }))}
          onTape={(patch) => set((x) => ({ ...x, tape: { ...x.tape, ...patch } }))} tapeExtra={b11.tapeImages(prefs.tape.image, (image) => set((x) => ({ ...x, tape: { ...x.tape, image } })))}
          onLasso={(patch) => set((x) => ({ ...x, lasso: { ...x.lasso, ...patch } }))} onSelectAll={() => e?.selectionAction('selectAll')}
          onShapeSettings={(anchor) => tp.setEditor({ kind: 'shapes', anchor })}
          shape={shape} onShape={(s) => sharedTools.set({ shape: s })} text={shownStyle} onText={restyle} textRow={rich.textRow} />
      </div>
      </>}
      {tp.editor && edit && (
        <ToolEditor open={tp.editor} prefs={prefs} onClose={() => tp.setEditor(null)}
          onColor={tp.editColor} onSize={tp.editSize}
          onAlpha={(alpha) => set((x) => ({ ...x, alpha }))} />
      )}
      {tp.editor?.kind === 'ink' && edit && <InkPanel tool={tp.editor.tool} prefs={prefs} anchor={tp.editor.anchor} onClose={() => tp.setEditor(null)}
        onInk={(t, v) => set((x) => ({ ...x, ink: { ...x.ink, [t]: v } }))} />}
      {tp.editor?.kind === 'eraser' && edit && <EraserPanel e={prefs.eraser} anchor={tp.editor.anchor} onClose={() => tp.setEditor(null)}
        onEraser={(patch) => set((x) => ({ ...x, eraser: { ...x.eraser, ...patch } }))} />}
      {tp.editor?.kind === 'shapes' && edit && <ShapePanel st={prefs.shapes} anchor={tp.editor.anchor} onClose={() => tp.setEditor(null)}
        onShapes={(patch) => set((x) => ({ ...x, shapes: { ...x.shapes, ...patch } }))} />}
      {chrome && <CornerTools index={i} count={st.pageCount} locked={locked} onNav={() => setNav(true)} onFind={() => setFind((f) => f || null)}
        onLock={toggleLock} onOverview={b12b.board ? undefined : () => setOverview(true)} onPrefs={() => setPrefsOpen(true)} indicator={b12b.indicator} />}
      {ex.node}
      {edit && rich.node}
      {full.on && full.fallback && <button type="button" className="full-handle" aria-label={S.showDock} onClick={full.toggle}><HandleIcon /></button>}
      <Suspense fallback={null}>
        {prefsOpen && <PrefsSheet onClose={() => setPrefsOpen(false)} full={full} extra={b12b.prefsExtra(() => setPrefsOpen(false))} />}
        {e && nav && <NavPanel engine={e} nb={nb} current={i} onClose={() => setNav(false)} onOutline={() => store.saver.queueNotebook(nb)} />}
        {overview && e && <Overview engine={e} current={i} onClose={closeOverview} onCopyTo={setCopying} sheets={sheets}
          onExport={(sel) => { setExportSel(sel); setExporting(true); }} onInsertPdf={inserts.open} />}
        {exporting && e && <ExportSheet title={title} pages={e.pages} index={i} selected={exportSel} onClose={() => setExporting(false)} />}
        {copying && (
          <CopyPagesSheet repo={store.repo} exclude={nb.id} onClose={() => setCopying(null)}
            onPick={(target) => void store.saver.flush().then(() => store.repo.copyPagesTo(target.id, copying))
              .then(() => setNotice(S.copiedTo(target.title)))} />
        )}
      </Suspense>
      {e && focused && find !== false && (
        <FindBar engine={e} nb={nb} repo={store.repo} initial={find ?? undefined} onClose={() => setFind(false)} />
      )}
      {e && <SelectionBar engine={e} hidden={cropId !== null || locked || !focused} onCrop={setCropId} onNotice={setNotice} {...b11.selection} />}
      {e && <PasteBubble engine={e} />}
      {e && cropId && <CropOverlay engine={e} id={cropId} onDone={() => setCropId(null)} />}
      {notice && <div className="toast" role="status">{notice}</div>}
      {pageMenu && e && page && (
        <PageMenu anchor={pageMenu} page={page} canDelete={st.pageCount > 1} onClose={() => setPageMenu(null)} board={b12b.board}
          onAdd={() => sheets.addPage(i, 'after')} onDuplicate={() => e.duplicatePages([i])} onClear={() => e.clearPage(i)}
          onDelete={() => e.deletePages([i])} onBookmark={() => e.toggleBookmark(i)}
          onPaper={() => sheets.paper([i])} onSize={() => sheets.size([i])} onTurn={(d) => e.turnPages([i], d)}
          onImage={() => sheets.image(i)} onScan={() => sheets.scan(i)}
          onInsertPdf={() => inserts.open(i)} onExport={b12b.exportBoard ?? (() => { setExportSel(undefined); setExporting(true); })}
          onTapes={(revealed) => e.setTapesRevealed(i, revealed)} {...b11.pageMenu} {...b12.pageMenu} />
      )}
      {inserts.node}
      {images.picker}
      {sheets.node}
      {b11.node}
      {b12.node}
      {b12b.node}
    </>
  );
}
