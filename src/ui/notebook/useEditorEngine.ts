/** Creates the notebook's engine (saving every change) and disposes it when the notebook goes. */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createEngine, type Engine, type EngineOptions, type EngineState, type TextEditInfo, type TextItem, type Tool } from '../../ink';
import { kindOf } from '../../model/types';
import type { Store } from '../../store';
import { S } from '../strings';
import type { Loaded } from './loadNotebook';

export interface EngineHooks {
  /** Extra engine options, read when the engine is made. */
  opts(): Omit<Partial<EngineOptions>, "rulerLabels"> & Pick<EngineOptions, "rulerLabels">;
  setSt(s: EngineState): void;
  setEditing(i: TextEditInfo | null): void;
  setSelText(fn: (p: { any: boolean; one: TextItem | null }) => { any: boolean; one: TextItem | null }): void;
  setNotice(s: string): void;
  pasteSystem: RefObject<(at: { x: number; y: number } | null) => Promise<void> | void>;
  /** Tool to go back to after one erasing gesture. */
  backTo: RefObject<Tool | null>;
  setTool(t: Tool): void;
  /** Split view: which pane (the saved position is kept per pane). */
  viewKey?: string;
}

export function useEditorEngine(store: Store, d: Loaded, surface: RefObject<HTMLDivElement | null>, h: EngineHooks) {
  const engineRef = useRef<Engine | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const hr = useRef(h);
  hr.current = h;
  const { nb, pages, view, fingerDraw, scroll, doc } = d;

  useEffect(() => {
    const { repo, saver } = store;
    const hk = hr.current;
    const engine = createEngine(surface.current!, {
      pages, view, scrollMode: scroll, doc, board: kindOf(nb) === 'board',
      addPageLabel: S.addPage,
      ...hk.opts(),
      onChange(c, ps) {
        const t = Date.now();
        for (const id of c.pageIds) { const p = ps.find((x) => x.id === id); if (p) saver.queuePage(p); }
        for (const p of c.removed) { p.deletedAt = t; saver.queuePage(p); }
        for (const p of c.added) { delete p.deletedAt; p.notebookId = nb.id; saver.queuePage(p); }
        nb.pageIds = ps.map((p) => p.id);
        nb.updatedAt = t;
        saver.queueNotebook(nb);
      },
      onView: (v) => void repo.setMeta(hk.viewKey ?? `view:${nb.id}`, v),
      assetExists: (id) => repo.hasAsset(id),
      onNotice: (k) => hr.current.setNotice(k === 'noText' ? S.noText : S.missingImage),
      onPasteExternal: (at) => void hr.current.pasteSystem.current?.(at),
      onEraseEnd: () => { const b = hr.current.backTo.current; if (b) { hr.current.backTo.current = null; hr.current.setTool(b); } },
    });
    engineRef.current = engine;
    setEngine(engine);
    engine.setInputMode({ fingerDraw });
    const offs = [
      engine.subscribe((s) => hr.current.setSt(s)),
      engine.subscribeText((i) => hr.current.setEditing(i)),
      engine.subscribeSelection((i) => hr.current.setSelText((p) => (p.any === !!i?.text && p.one === (i?.textItem ?? null) ? p : { any: !!i?.text, one: i?.textItem ?? null }))),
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
      setEngine(null);
      void saver.flush();
    };
  }, [store, nb, pages, view, fingerDraw, scroll, doc, surface]);

  return { engine, engineRef };
}
