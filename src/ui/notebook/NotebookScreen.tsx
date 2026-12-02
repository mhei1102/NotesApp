import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createEngine, DEFAULT_TEXT_STYLE, ERASER_SIZES, TAPE_COLORS, TAPE_SIZES,
  type Engine, type EngineState, type TextEditInfo, type TextItem, type TextStyle, type Tool,
} from '../../ink';
import { makePage, type Page, type ShapeKind } from '../../model/types';
import type { Store } from '../../store';
import { clearJump } from '../jump';
import { CopyPagesSheet } from '../nav/CopyPagesSheet';
import { CornerTools } from '../nav/CornerTools';
import { FindBar } from '../nav/FindBar';
import { NavPanel } from '../nav/NavPanel';
import { currentColor, currentSize, type PresetTool } from '../presets';
import { tabs } from '../tabStore';
import { usePdfImport, usePdfPicker } from '../pdfFlows';
import { go } from '../router';
import { S } from '../strings';
import { CropOverlay } from './CropOverlay';
import { Dock } from './Dock';
import { ExportSheet } from './ExportSheet';
import { Overview } from './Overview';
import { PageMenu } from './PageMenu';
import { usePageSheets } from './PageSheets';
import { OptionsRow, type RowKind } from './OptionsRow';
import { PasteBubble, SelectionBar } from './SelectionBar';
import { TextEditor } from './TextEditor';
import { ToolEditor } from './ToolEditors';
import { loadNotebook, lockKey, type Loaded } from './loadNotebook';
import { useToolPrefs } from './useToolPrefs';
import { TitleField } from './TitleField';
import { useImages } from './useImages';

/** Loads the notebook, opens its tab, then mounts the editor. */
export function NotebookScreen({ store, id }: { store: Store; id: string }) {
  const [data, setData] = useState<Loaded | null>(null);
  useEffect(() => {
    let alive = true;
    void loadNotebook(store, id).then((d) => {
      if (!d) { tabs.close(id); go({ name: 'library', folderId: null }); return; }
      tabs.open(id, d.nb.title);
      tabs.setHome(d.nb.folderId);
      if (alive) setData(d);
    });
    return () => { alive = false; };
  }, [store, id]);
  if (!data) return <div className="surface" />;
  return <Editor store={store} {...data} />;
}

/** Tool choice survives switching notebooks within a session. */
const lastTools = {
  tool: 'pen' as Tool,
  shape: 'rect' as ShapeKind,
  text: DEFAULT_TEXT_STYLE,
};

const presetOf = (t: Tool): Exclude<PresetTool, 'text'> | null => (t === 'pen' || t === 'highlighter' || t === 'shape' ? t : null);

function rowKind(tool: Tool, editing: boolean, selText: boolean): RowKind {
  if (editing || tool === 'text' || (tool === 'lasso' && selText)) return 'text';
  return presetOf(tool) ?? (tool === 'tape' ? 'tape' : null);
}

function Editor({ store, nb, pages, view, prefs: initialPrefs, locked: initialLock, fingerDraw, jump }: { store: Store } & Loaded) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [tool, setTool] = useState<Tool>(lastTools.tool);
  const [shape, setShape] = useState<ShapeKind>(lastTools.shape);
  const [textStyle, setTextStyle] = useState<TextStyle>(lastTools.text);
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
  const [find, setFind] = useState<{ query: string; pageId: string } | null | false>(jump ? { query: jump.query, pageId: jump.pageId } : false);
  const [copying, setCopying] = useState<Page[] | null>(null);
  const kind = rowKind(tool, !!editing, selText.any);
  const shownStyle: TextStyle = editing ? editing.item : (tool === 'lasso' && selText.one) || textStyle;
  const tp = useToolPrefs(store.repo, initialPrefs, { color: shownStyle.color, setColor: (color) => restyle({ color }) });
  const prefs = tp.prefs;
  const pdfImport = usePdfImport();
  // Each PDF's pages go after the current page (then after the previous PDF's pages).
  const picker = usePdfPicker((files) => {
    let at = engineRef.current?.pages().length ? st.pageIndex : 0;
    void pdfImport.run(files, async ({ asset, pages: specs }) => {
      await store.repo.saveAsset(asset);
      engineRef.current?.insertPagesAfter(at, specs.map((sp) => makePage(nb.id, sp.w, sp.h, sp.paper)));
      at += specs.length;
    });
  });
  const getEngine = useCallback(() => engineRef.current, []);
  const images = useImages(getEngine, store, surfaceRef, () => setTool('lasso'), () => setNotice(S.imageFailed));
  const sheets = usePageSheets(getEngine, store, () => setNotice(S.imageFailed));
  const pasteSystem = useRef(images.pasteSystem);
  pasteSystem.current = images.pasteSystem;

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const { repo, saver } = store;
    const engine = createEngine(surfaceRef.current!, {
      pages,
      view,
      addPageLabel: S.addPage,
      onChange(c, ps) {
        const t = Date.now();
        for (const id of c.pageIds) { const p = ps.find((x) => x.id === id); if (p) saver.queuePage(p); }
        for (const p of c.removed) { p.deletedAt = t; saver.queuePage(p); }
        for (const p of c.added) { delete p.deletedAt; p.notebookId = nb.id; saver.queuePage(p); }
        nb.pageIds = ps.map((p) => p.id);
        nb.updatedAt = t;
        saver.queueNotebook(nb);
      },
      onView: (v) => void repo.setMeta(`view:${nb.id}`, v),
      assetExists: (id) => repo.hasAsset(id),
      onNotice: () => setNotice(S.missingImage),
      onPasteExternal: (at) => void pasteSystem.current(at),
    });
    engineRef.current = engine;
    engine.setInputMode({ fingerDraw });
    const offs = [
      engine.subscribe(setSt),
      engine.subscribeText(setEditing),
      engine.subscribeSelection((i) => setSelText((p) => (p.any === !!i?.text && p.one === (i?.textItem ?? null) ? p : { any: !!i?.text, one: i?.textItem ?? null }))),
    ];
    // Leaving the page (app switch, tab close, reload): an open text box is saved too.
    const leave = () => { if (document.visibilityState === 'hidden') { engine.commitPending(); void saver.flush(); } };
    const hide = () => { engine.commitPending(); void saver.flush(); };
    document.addEventListener('visibilitychange', leave);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      window.removeEventListener('pagehide', hide);
      offs.forEach((off) => off());
      engine.dispose();
      engineRef.current = null;
      void saver.flush();
    };
  }, [store, nb, pages, view, fingerDraw]);

  useEffect(() => { engineRef.current?.setInputMode({ readOnly: locked }); }, [locked]);
  useEffect(() => { if (jump) clearJump(); }, [jump]);
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'f') { ev.preventDefault(); setFind((f) => f || null); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const toggleLock = () => {
    const next = !locked;
    setLocked(next);
    if (next) { setPageMenu(null); tp.setEditor(null); }
    void store.repo.setMeta(lockKey(nb.id), next);
  };

  // Push the current tool settings into the engine (also re-applies after a StrictMode remount).
  useEffect(() => {
    Object.assign(lastTools, { tool, shape, text: textStyle });
    const engine = engineRef.current;
    if (!engine) return;
    engine.setTool(tool);
    engine.setTextDefaults(textStyle);
    const pt = presetOf(tool), e = prefs.eraser, t = prefs.tape;
    engine.setOptions({
      shape, style: prefs.penStyle, alpha: prefs.alpha,
      eraser: { px: ERASER_SIZES[e.size], precise: e.precise, highlighterOnly: e.highlighterOnly },
      tape: { color: TAPE_COLORS[t.color], pattern: t.pattern, size: TAPE_SIZES[t.size] },
      ...(pt ? { color: currentColor(prefs, pt), size: currentSize(prefs, pt) } : {}),
    });
  }, [tool, shape, prefs, textStyle]);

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
    engineRef.current?.setTextStyle(patch);
  };
  const onTool = (t: Tool, anchor: DOMRect) => {
    if (t === tool && t === 'eraser') tp.setEditor({ kind: 'eraser', anchor });
    else setTool(t);
  };

  const closeOverview = useCallback(() => setOverview(false), []);
  const e = engineRef.current;
  const i = st.pageIndex;
  const page = e?.pages()[i];

  return (
    <>
      <div ref={surfaceRef} className={locked ? 'surface locked' : 'surface'} />
      {e && <div className="objects-layer"><TextEditor engine={e} /></div>}
      <div className="nb-corner left"><TitleField value={title} onChange={rename} /></div>
      {!locked && <>
      <Dock
        tool={tool}
        shape={shape}
        canUndo={st.canUndo}
        canRedo={st.canRedo}
        onTool={onTool}
        onImage={images.open}
        onUndo={() => e?.undo()}
        onRedo={() => e?.redo()}
        onPageMenu={setPageMenu}
      />
      <div className="row2-slot" onMouseDown={(ev) => ev.preventDefault()}>
        <OptionsRow kind={kind} prefs={prefs} onSlot={tp.onSlot}
          onStyle={(penStyle) => tp.setPrefs((x) => ({ ...x, penStyle }))}
          onTape={(patch) => tp.setPrefs((x) => ({ ...x, tape: { ...x.tape, ...patch } }))}
          shape={shape} onShape={setShape} text={shownStyle} onText={restyle} />
      </div>
      </>}
      {tp.editor && !locked && (
        <ToolEditor open={tp.editor} prefs={prefs} onClose={() => tp.setEditor(null)}
          onColor={tp.editColor} onSize={tp.editSize}
          onAlpha={(alpha) => tp.setPrefs((x) => ({ ...x, alpha }))}
          onEraser={(patch) => tp.setPrefs((x) => ({ ...x, eraser: { ...x.eraser, ...patch } }))} />
      )}
      <CornerTools index={i} count={st.pageCount} locked={locked} onNav={() => setNav(true)} onFind={() => setFind((f) => f || null)}
        onLock={toggleLock} onOverview={() => setOverview(true)} />
      {e && find !== false && (
        <FindBar engine={e} nb={nb} repo={store.repo} initial={find ?? undefined} onClose={() => setFind(false)} />
      )}
      {e && nav && <NavPanel engine={e} nb={nb} current={i} onClose={() => setNav(false)} onOutline={() => store.saver.queueNotebook(nb)} />}
      {e && <SelectionBar engine={e} hidden={cropId !== null || locked} onCrop={setCropId} />}
      {e && <PasteBubble engine={e} />}
      {e && cropId && <CropOverlay engine={e} id={cropId} onDone={() => setCropId(null)} />}
      {notice && <div className="toast" role="status">{notice}</div>}
      {pageMenu && e && page && (
        <PageMenu anchor={pageMenu} page={page} canDelete={st.pageCount > 1} onClose={() => setPageMenu(null)}
          onAdd={() => sheets.addPage(i, 'after')} onDuplicate={() => e.duplicatePages([i])} onClear={() => e.clearPage(i)}
          onDelete={() => e.deletePages([i])} onBookmark={() => e.toggleBookmark(i)}
          onPaper={() => sheets.paper([i])} onSize={() => sheets.size([i])} onTurn={(d) => e.turnPages([i], d)}
          onImage={() => sheets.image(i)} onScan={() => sheets.scan(i)}
          onInsertPdf={picker.open} onExport={() => setExporting(true)}
          onTapes={(revealed) => e.setTapesRevealed(i, revealed)} />
      )}
      {picker.input}
      {images.picker}
      {pdfImport.sheet}
      {exporting && e && <ExportSheet title={title} pages={e.pages} index={i} onClose={() => setExporting(false)} />}
      {overview && e && <Overview engine={e} current={i} onClose={closeOverview} onCopyTo={setCopying} sheets={sheets} />}
      {copying && (
        <CopyPagesSheet repo={store.repo} exclude={nb.id} onClose={() => setCopying(null)}
          onPick={(target) => void store.saver.flush().then(() => store.repo.copyPagesTo(target.id, copying))
            .then(() => setNotice(S.copiedTo(target.title)))} />
      )}
      {sheets.node}
    </>
  );
}
