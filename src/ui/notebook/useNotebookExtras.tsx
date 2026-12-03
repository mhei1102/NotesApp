/**
 * Batch 10b wiring for the notebook screen: engine callbacks (gesture glyph, circle-to-lasso, zoom
 * window), app preferences pushed into the engine, ruler / zoom toggles, keyboard shortcuts and
 * full screen.
 */
import { useEffect, useRef, useState } from 'react';
import { MAX_MAG, MIN_MAG, type Engine, type EngineOptions, type Tool, type ZoomInfo } from '../../ink';
import { useAppPrefs, useTheme } from '../appPrefs';
import { ChevronSideIcon, MarginIcon, MinusIcon, NewLineIcon, PlusSmallIcon } from '../b10Icons';
import { RedoIcon, UndoIcon } from '../icons';
import { CloseIcon } from '../navIcons';
import { go } from '../router';
import { matchShortcut, type ShortcutId } from '../shortcuts';
import { S } from '../strings';
import { tabs } from '../tabStore';
import type { Toggle } from './toolRegistry';

export interface ExtrasDeps {
  engine: Engine | null;
  nbId: string;
  locked: boolean;
  tool: Tool;
  setTool(t: Tool): void;
  pageIndex(): number;
  onImage(): void;
  onFind(): void;
  onLock(): void;
  onNav(): void;
  /** Split view: this pane is not focused (keys go to the other one). */
  inactive?(): boolean;
}

const TOOL_KEYS: Partial<Record<ShortcutId, Tool>> = {
  pen: 'pen', pencil: 'pencil', highlighter: 'highlighter', eraser: 'eraser', lasso: 'lasso', shape: 'shape', text: 'text',
};
/** Work only while the notebook is editable. */
const EDITING: ShortcutId[] = ['pen', 'pencil', 'highlighter', 'eraser', 'lasso', 'shape', 'text', 'image', 'ruler', 'zoomWindow', 'addPage', 'duplicate'];

function closeTab(id: string): void {
  const next = tabs.close(id);
  if (next.active) go({ name: 'notebook', id: next.active });
  else go({ name: 'library', folderId: tabs.home() });
}
function switchTab(id: string, step: number): void {
  const ids = tabs.get().ids;
  if (ids.length < 2) return;
  const k = ids.indexOf(id);
  go({ name: 'notebook', id: ids[(k + step + ids.length) % ids.length] });
}

export function useNotebookExtras(d: ExtrasDeps) {
  const dr = useRef(d);
  dr.current = d;
  const prefs = useAppPrefs();
  const theme = useTheme();
  const [toggles, setToggles] = useState<Record<Toggle, boolean>>({ ruler: false, zoom: false });
  const [zoom, setZoom] = useState<ZoomInfo>({ open: false, mag: 3, margin: false });
  const [glyph, setGlyph] = useState<{ kind: 'undo' | 'redo'; n: number } | null>(null);
  const lassoBack = useRef<Tool | null>(null);
  const hasSel = useRef(false);

  // Read once when the engine is made: callbacks go through refs.
  const engineOpts = useRef<Pick<EngineOptions, 'rulerLabels' | 'onGesture' | 'onTool' | 'onZoom'>>({
    rulerLabels: { units: S.units, angle: S.angle, unit: S.unit },
    onGesture: (kind) => setGlyph((g) => ({ kind, n: (g?.n ?? 0) + 1 })),
    onTool: (t) => { const cur = dr.current.tool; if (t !== cur) { lassoBack.current = cur; dr.current.setTool(t); } },
    onZoom: (i) => { setZoom(i); if (!i.open) setToggles((x) => (x.zoom ? { ...x, zoom: false } : x)); },
  }).current;

  useEffect(() => {
    if (!glyph) return;
    const t = window.setTimeout(() => setGlyph(null), 650);
    return () => window.clearTimeout(t);
  }, [glyph]);

  const { engine } = d;
  useEffect(() => { engine?.setOptions({ gestures: prefs.gestures, leftHanded: prefs.leftHanded }); }, [engine, prefs.gestures, prefs.leftHanded]);
  useEffect(() => { engine?.repaint(); }, [engine, theme]);
  useEffect(() => { engine?.setRuler(toggles.ruler && !d.locked); }, [engine, toggles.ruler, d.locked]);
  useEffect(() => { engine?.zoomWindow(toggles.zoom && !d.locked); }, [engine, toggles.zoom, d.locked]);
  // Circle to lasso: back to the writing tool once the selection is let go.
  useEffect(() => engine?.subscribeSelection((i) => {
    hasSel.current = !!i;
    if (!i && lassoBack.current) { const b = lassoBack.current; lassoBack.current = null; dr.current.setTool(b); }
  }), [engine]);
  useEffect(() => { if (d.tool !== 'lasso') lassoBack.current = null; }, [d.tool]);

  const onToggle = (t: Toggle) => setToggles((x) => ({ ...x, [t]: !x[t] }));

  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (dr.current.inactive?.()) return;
      const sc = matchShortcut(ev);
      if (!sc) return;
      const c = dr.current, e = c.engine;
      if (!e) return;
      if (c.locked && EDITING.includes(sc.id)) return;
      // With a selection, arrows nudge and ⌘D duplicates it (selection keys).
      if (hasSel.current && (['up', 'down', 'left', 'right', 'duplicate'] as ShortcutId[]).includes(sc.id)) return;
      ev.preventDefault();
      const tool = TOOL_KEYS[sc.id];
      if (tool) { c.setTool(tool); return; }
      switch (sc.id) {
        case 'image': c.onImage(); break;
        case 'ruler': onToggle('ruler'); break;
        case 'zoomWindow': onToggle('zoom'); break;
        case 'zoomIn': e.zoomBy(1.25); break;
        case 'zoomOut': e.zoomBy(0.8); break;
        case 'fit': e.fit(); break;
        case 'actual': e.fit(true); break;
        case 'up': case 'down': case 'left': case 'right': case 'pageUp': case 'pageDown': e.pageKey(sc.id); break;
        case 'first': e.scrollToPage(0); break;
        case 'last': e.scrollToPage(e.pages().length - 1); break;
        case 'addPage': {
          // Same size and paper as this page (a PDF or image page gives a plain page of its colour).
          const i = c.pageIndex(), p = e.pages()[i];
          if (!p) break;
          const { template, color } = p.paper;
          e.addPageAt(i + 1, { w: p.w, h: p.h, paper: p.paper.pdf || p.paper.image ? { template: 'blank', color } : { template, color } });
          e.scrollToPage(i + 1);
          break;
        }
        case 'duplicate': e.duplicatePages([c.pageIndex()]); break;
        case 'closeTab': closeTab(c.nbId); break;
        case 'nextTab': switchTab(c.nbId, 1); break;
        case 'prevTab': switchTab(c.nbId, -1); break;
        case 'find': c.onFind(); break;
        case 'lock': c.onLock(); break;
        case 'nav': c.onNav(); break;
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const z = (a: Parameters<Engine['zoomAction']>[0]) => () => engine?.zoomAction(a);
  const mag = (k: number) => () => engine?.zoomMag(Math.min(MAX_MAG, Math.max(MIN_MAG, zoom.mag + k)));
  const node = (
    <>
      {glyph && <div key={glyph.n} className="gesture-glyph" aria-hidden="true">{glyph.kind === 'undo' ? <UndoIcon /> : <RedoIcon />}</div>}
      {zoom.open && !d.locked && (
        <div className="zoom-bar" role="toolbar" aria-label={S.zoomWindow} onMouseDown={(ev) => ev.preventDefault()}>
          <button type="button" className="btn" aria-label={S.zoomLeft} onClick={z('left')}><ChevronSideIcon /></button>
          <button type="button" className="btn" aria-label={S.zoomRight} onClick={z('right')}><ChevronSideIcon right /></button>
          <button type="button" className="btn" aria-label={S.newLine} onClick={z('newline')}><NewLineIcon /></button>
          <button type="button" className="btn" aria-label={S.margin} aria-pressed={zoom.margin} onClick={z('margin')}><MarginIcon /></button>
          <span className="divider" />
          <button type="button" className="btn" aria-label={S.zoomOut} disabled={zoom.mag <= MIN_MAG} onClick={mag(-0.5)}><MinusIcon /></button>
          <span className="zoom-mag" aria-label={S.magnify}>{zoom.mag.toFixed(1)}×</span>
          <button type="button" className="btn" aria-label={S.zoomIn} disabled={zoom.mag >= MAX_MAG} onClick={mag(0.5)}><PlusSmallIcon /></button>
          <span className="divider" />
          <button type="button" className="btn" aria-label={S.close} onClick={() => onToggle('zoom')}><CloseIcon /></button>
        </div>
      )}
    </>
  );
  return { engineOpts, toggles, onToggle, node };
}

/** Full screen: the Fullscreen API, else hide the tab strip and fold the dock into a handle. */
export function useFullscreen() {
  const api = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen && document.fullscreenEnabled;
  const [on, setOn] = useState(() => !!document.fullscreenElement || document.documentElement.dataset.full === '1');
  useEffect(() => {
    const f = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => { document.removeEventListener('fullscreenchange', f); delete document.documentElement.dataset.full; };
  }, []);
  const toggle = () => {
    if (api) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void document.documentElement.requestFullscreen().catch(() => undefined);
      return;
    }
    const next = !on;
    if (next) document.documentElement.dataset.full = '1'; else delete document.documentElement.dataset.full;
    setOn(next);
  };
  return { on, fallback: !api, toggle };
}
