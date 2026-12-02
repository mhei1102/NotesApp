import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../../ink';
import type { Notebook, Page } from '../../model/types';
import { BookmarkIcon } from '../icons';
import { GridIcon, ListIcon } from '../navIcons';
import { S } from '../strings';
import { usePageThumb } from '../thumbs';
import { OutlineTab } from './OutlineTab';

type Tab = 'thumbs' | 'bookmarks' | 'outline';
let lastTab: Tab = 'thumbs';

function ThumbRow({ page, n, current, onTap }: { page: Page; n: number; current: boolean; onTap(): void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const url = usePageThumb(seen ? page : undefined, 220);
  return (
    <button ref={ref} type="button" className={current ? 'nav-thumb current' : 'nav-thumb'} aria-label={S.pageN(n)}
      aria-current={current ? 'page' : undefined} onClick={onTap}>
      <span className="nav-thumb-img" style={{ aspectRatio: `${page.w} / ${page.h}` }}>{url && <img src={url} alt="" draggable={false} />}</span>
      <span className="nav-num">{n}</span>
    </button>
  );
}

function BookmarkRow({ page, n, onJump, onName }: { page: Page; n: number; onJump(): void; onName(v: string): void }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="nav-row">
      <button type="button" className="nav-page" onClick={onJump} aria-label={S.pageN(n)}>{n}</button>
      {editing ? (
        <input className="nav-input" autoFocus defaultValue={page.bookmarkName ?? ''} aria-label={S.bookmarkName}
          onBlur={(e) => { onName(e.currentTarget.value); setEditing(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(false); }} />
      ) : (
        <button type="button" className={page.bookmarkName ? 'nav-name' : 'nav-name empty'} onClick={() => setEditing(true)}>
          {page.bookmarkName || S.bookmarkName}
        </button>
      )}
    </div>
  );
}

/** Left side panel: page thumbnails, bookmarks, outline (user + PDF). */
export function NavPanel({ engine, nb, current, onClose, onOutline }: {
  engine: Engine; nb: Notebook; current: number; onClose(): void; onOutline(): void;
}) {
  const [tab, setTab] = useState<Tab>(lastTab);
  const [, setRev] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const pages = engine.pages();
  useEffect(() => engine.subscribe(() => setRev((r) => r + 1)), [engine]);
  useEffect(() => { lastTab = tab; }, [tab]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  useEffect(() => {
    if (tab === 'thumbs') list.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView?.({ block: 'center' });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const jump = (i: number) => { if (i >= 0) engine.scrollToPage(i); };
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'thumbs', label: S.thumbnails, icon: <GridIcon /> },
    { id: 'bookmarks', label: S.bookmarks, icon: <BookmarkIcon /> },
    { id: 'outline', label: S.outline, icon: <ListIcon /> },
  ];
  return (
    <div className="nav-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="nav-panel" aria-label={S.navigate}>
        <div className="nav-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" className="btn tool" aria-label={t.label} aria-selected={tab === t.id}
              aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.icon}</button>
          ))}
        </div>
        <div className="nav-list" ref={list}>
          {tab === 'thumbs' && pages.map((p, i) => (
            <ThumbRow key={p.id} page={p} n={i + 1} current={i === current} onTap={() => jump(i)} />
          ))}
          {tab === 'bookmarks' && pages.map((p, i) => p.bookmarked && (
            <BookmarkRow key={p.id} page={p} n={i + 1} onJump={() => jump(i)} onName={(v) => engine.setBookmarkName(i, v)} />
          ))}
          {tab === 'outline' && <OutlineTab nb={nb} pages={pages} current={current} onJump={jump} onChange={onOutline} />}
        </div>
      </aside>
    </div>
  );
}
