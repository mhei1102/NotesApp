import { useEffect, useMemo, useRef, useState } from 'react';
import { itemBox as textBox, type Engine, type Mark } from '../../ink';
import type { Notebook } from '../../model/types';
import { hitRectsOnPage, notebookDocs, search, type Hit } from '../../search';
import type { Rect } from '../../search/pdfrects';
import { indexPdfs, onPdfText, pdfTextOf } from '../../search/pdfIndex';
import type { Repo } from '../../store';
import { SearchIcon } from '../icons';
import { ChevronIcon, CloseIcon } from '../navIcons';
import { S } from '../strings';

const toRect = (it: Parameters<typeof textBox>[0]): Rect => {
  const b = textBox(it);
  return { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 };
};

/** In-notebook find: typed text and PDF text, highlighted on the base canvas while open. */
export function FindBar({ engine, nb, repo, initial, onClose }: {
  engine: Engine; nb: Notebook; repo: Repo; initial?: { query: string; pageId: string }; onClose(): void;
}) {
  const [q, setQ] = useState(initial?.query ?? '');
  const [debounced, setDebounced] = useState(q);
  const [rev, setRev] = useState(0);
  const [cur, setCur] = useState(0);
  const want = useRef(initial?.pageId ?? null);

  useEffect(() => {
    const ids = engine.pages().map((p) => p.paper.pdf?.assetId).filter((x): x is string => !!x);
    void indexPdfs(repo, ids);
    return onPdfText(() => setRev((r) => r + 1));
  }, [engine, repo]);
  useEffect(() => { const t = window.setTimeout(() => setDebounced(q), 150); return () => window.clearTimeout(t); }, [q]);

  const hits = useMemo(() => {
    const pages = engine.pages();
    const order = new Map(pages.map((p, i) => [p.id, i]));
    return search(notebookDocs(nb, pages, pdfTextOf), debounced)
      .filter((h) => h.doc.pageId && order.has(h.doc.pageId))
      .map((h, k) => ({ h, i: order.get(h.doc.pageId!)!, k }))
      .sort((a, b) => a.i - b.i || a.k - b.k);
  }, [engine, nb, debounced, rev]);

  const rectsOf = (x: { h: Hit; i: number }) => hitRectsOnPage(x.h, engine.pages()[x.i], toRect);

  // New query: go to its first hit. A jump from the library picks the first hit on its page instead.
  const shownQuery = useRef('');
  useEffect(() => {
    if (hits.length === 0) return;
    if (want.current) {
      const page = want.current;
      const k = hits.findIndex((x) => x.h.doc.pageId === page);
      if (k >= 0) { want.current = null; shownQuery.current = debounced; show(k); }
    } else if (shownQuery.current !== debounced) {
      shownQuery.current = debounced;
      show(0);
    }
  }, [hits]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const marks = new Map<string, Mark[]>();
    hits.forEach((x, k) => {
      const id = x.h.doc.pageId!;
      const list = marks.get(id) ?? [];
      for (const r of rectsOf(x)) list.push({ ...r, cur: k === cur });
      marks.set(id, list);
    });
    engine.setMarks(marks.size ? marks : null);
  }, [engine, hits, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => engine.setMarks(null), [engine]);

  function show(k: number) {
    const x = hits[k];
    if (!x) return;
    setCur(k);
    const rs = rectsOf(x);
    if (rs.length === 0) { engine.scrollToPage(x.i); return; }
    const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y));
    const x1 = Math.max(...rs.map((r) => r.x + r.w)), y1 = Math.max(...rs.map((r) => r.y + r.h));
    engine.scrollToRect(x.i, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  const step = (d: number) => { if (hits.length) show((cur + d + hits.length) % hits.length); };

  return (
    <div className="find-bar" role="search">
      <SearchIcon />
      <input type="search" autoFocus value={q} aria-label={S.find} placeholder={S.search}
        onChange={(e) => { setQ(e.target.value); setCur(0); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
          if (e.key === 'Escape') onClose();
        }} />
      <span className="find-count" aria-live="polite">{debounced.trim() ? `${hits.length ? cur + 1 : 0} / ${hits.length}` : ''}</span>
      <button type="button" className="btn" aria-label={S.findPrev} disabled={!hits.length} onClick={() => step(-1)}><ChevronIcon up /></button>
      <button type="button" className="btn" aria-label={S.findNext} disabled={!hits.length} onClick={() => step(1)}><ChevronIcon /></button>
      <button type="button" className="btn" aria-label={S.close} onClick={onClose}><CloseIcon /></button>
    </div>
  );
}
