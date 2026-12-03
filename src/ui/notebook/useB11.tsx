/**
 * Batch 11 wiring for the notebook screen: elements panel, links (sheet, bubble, opening, back chip),
 * PDF text selection bubble, page-menu extras and PDF text loading for this notebook.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { elementThumb, LINK_COLOR, type Engine, type EngineOptions, type LinkEvent, type TextSelInfo } from '../../ink';
import type { Link, TextMarkKind } from '../../ink/types';
import { normaliseItems } from '../../elements';
import { pageHash, safeUrl } from '../../model/links';
import type { ElementCollection } from '../../model/elements';
import { newId, type Notebook } from '../../model/types';
import { indexPdfs, pdfTextOf } from '../../search/pdfIndex';
import type { Store } from '../../store';
import { addElement, newCollection, sortedCollections } from '../../store/elements';
import { peekBack, setBack, setJump, type Jump } from '../jump';
import { go } from '../router';
import { S } from '../strings';
import { BackChip, LinkBubble, TextSelBubble } from './B11Bubbles';
const ElementsPanel = lazy(() => import('./ElementsPanel').then((m) => ({ default: m.ElementsPanel })));
import { appBase, LinkSheet } from './LinkSheet';
import { richBus } from './richBus';
import { TapeImages } from './TapeImages';

type LinkTarget = { kind: 'selection' | 'text' | 'pdf'; initial?: Link } | { kind: 'item'; id: string; initial: Link };

export interface B11Deps {
  engine: Engine | null;
  store: Store;
  nb: Notebook;
  jump: Jump | null;
  locked: boolean;
  pageIndex(): number;
  markColors(): string[];
  notice(s: string): void;
  onFind(query: string, pageId: string): void;
}

export function useB11(d: B11Deps) {
  const dr = useRef(d);
  dr.current = d;
  const { engine, store, nb } = d;
  const [panel, setPanel] = useState(false);
  const [sets, setSets] = useState<ElementCollection[]>([]);
  const [sheet, setSheet] = useState<LinkTarget | null>(null);
  const [bubble, setBubble] = useState<LinkEvent | null>(null);
  const [tsel, setTsel] = useState<TextSelInfo | null>(null);
  const [back, setBackChip] = useState<{ label: string; go(): void } | null>(() => {
    const b = peekBack(nb.id);
    return b && { label: S.backTo(b.n), go: () => { setJump({ nbId: b.nbId, pageId: b.pageId, query: '' }); go({ name: 'notebook', id: b.nbId }); } };
  });
  const gone = useCallback(() => setBackChip(null), []);

  useEffect(() => { void store.repo.elementCollections().then(setSets); }, [store]);
  useEffect(() => engine?.subscribeTextSel(setTsel), [engine]);
  useEffect(() => {
    if (!engine) return;
    const ids = engine.pages().flatMap((p) => (p.paper.pdf ? [p.paper.pdf.assetId] : []));
    if (ids.length) void indexPdfs(store.repo, ids);
    // A page link (no search words): open at that page.
    const j = dr.current.jump;
    if (j && !j.query) { const k = engine.pages().findIndex((p) => p.id === j.pageId); if (k >= 0) engine.scrollToPage(k); }
  }, [engine, store]);

  const openLink = (l: Link) => {
    const e = dr.current.engine;
    if (l.kind === 'url') { const u = safeUrl(l.url); if (u) window.open(u, '_blank', 'noopener,noreferrer'); return; }
    if (!e) return;
    const cur = dr.current.pageIndex();
    if (l.notebookId === nb.id) {
      const k = e.pages().findIndex((p) => p.id === l.pageId);
      if (k < 0) { dr.current.notice(S.linkGone); return; }
      setBackChip({ label: S.backTo(cur + 1), go: () => e.scrollToPage(cur) });
      e.scrollToPage(k);
      return;
    }
    const from = e.pages()[cur];
    if (from) setBack({ nbId: nb.id, pageId: from.id, n: cur + 1 });
    setJump({ nbId: l.notebookId, pageId: l.pageId, query: '' });
    go({ name: 'notebook', id: l.notebookId });
  };

  const engineOpts = useRef<Pick<EngineOptions, 'pdfText' | 'onLink'>>({
    pdfText: (assetId, i) => pdfTextOf(assetId)?.pages[i] ?? null,
    onLink: (ev) => { if (ev.how === 'open') openLink(ev.hit.link); else setBubble(ev); },
  }).current;
  engineOpts.onLink = (ev) => { if (ev.how === 'open') openLink(ev.hit.link); else setBubble(ev); };

  const saveLink = (l: Link | null) => {
    const e = dr.current.engine, t = sheet;
    if (!e || !t) return;
    if (t.kind === 'selection') e.setSelectionLink(l);
    else if (t.kind === 'item') e.setItemLink(t.id, l);
    else if (t.kind === 'text') richBus.run({ k: 'style', patch: { link: l ?? undefined } });
    else if (l) e.markText('underline', LINK_COLOR, l);
  };

  const addAsElement = () => {
    const e = dr.current.engine;
    const n = e && normaliseItems(e.selectedItems());
    if (!n) return;
    const now = Date.now();
    const live = sortedCollections(sets);
    const target = live[0] ?? newCollection(newId(), S.mySet, sets, now);
    const next = addElement(target, { id: newId(), items: n.items, w: n.w, h: n.h, thumb: elementThumb(n.items), createdAt: now }, now);
    setSets((prev) => [...prev.filter((c) => c.id !== next.id), next]);
    void store.repo.saveCollections([next]);
    dr.current.notice(`${S.addTo} ${next.name}`);
  };

  const onCopyLink = () => {
    const e = dr.current.engine, p = e?.pages()[dr.current.pageIndex()];
    if (!p) return;
    void navigator.clipboard?.writeText(appBase() + pageHash(nb.id, p.id)).then(() => dr.current.notice(S.linkCopied), () => undefined);
  };

  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => dr.current.notice(S.copied), () => undefined); };

  const node = (
    <>
      {panel && engine && !d.locked && <Suspense fallback={null}><ElementsPanel engine={engine} repo={store.repo} sets={sets} setSets={setSets} onClose={() => setPanel(false)} /></Suspense>}
      {sheet && engine && (
        <LinkSheet repo={store.repo} nb={nb} current={engine.pages()} initial={sheet.initial} onSave={saveLink} onClose={() => setSheet(null)} />
      )}
      {bubble && (
        <div className="backdrop clear" onPointerDown={(e) => { if (e.target === e.currentTarget) setBubble(null); }}>
          <LinkBubble ev={bubble} onClose={() => setBubble(null)}
            onOpen={() => { openLink(bubble.hit.link); setBubble(null); }}
            onEdit={() => { const h = bubble.hit; setBubble(null); if (h.itemId) setSheet({ kind: 'item', id: h.itemId, initial: h.link }); }}
            onRemove={() => { const h = bubble.hit; setBubble(null); if (h.itemId) engine?.setItemLink(h.itemId, null); }} />
        </div>
      )}
      {tsel && engine && !sheet && (
        <TextSelBubble info={tsel} colors={d.markColors()}
          onCopy={() => copy(tsel.text)}
          onMark={(k: TextMarkKind) => engine.markText(k, d.markColors()[0] ?? '#f7d64a')}
          onSearch={() => { const p = engine.pages()[d.pageIndex()]; d.onFind(tsel.text.trim().slice(0, 80), p?.id ?? ''); engine.clearTextSel(); }}
          onLink={() => setSheet({ kind: 'pdf' })}
          onEdit={(patch) => engine.editMark(patch)} />
      )}
      {back && <BackChip label={back.label} onBack={back.go} onGone={gone} />}
    </>
  );

  return {
    engineOpts, node, openElements: () => setPanel((v) => !v),
    pageMenu: { onCopyLink, onRemoveTapes: () => engine?.removeTapes(dr.current.pageIndex()) },
    selection: {
      onLink: () => setSheet({ kind: 'selection', initial: engine?.selectedItems().find((i) => i.link)?.link }),
      onAddElement: addAsElement,
    },
    tapeImages: (value: string | undefined, onPick: (id: string | undefined) => void) => (
      <TapeImages repo={store.repo} value={value} onPick={onPick} onFail={() => dr.current.notice(S.imageFailed)} />
    ),
    textLink: () => setSheet({ kind: 'text', initial: richBus.get()?.style.link }),
  };
}
