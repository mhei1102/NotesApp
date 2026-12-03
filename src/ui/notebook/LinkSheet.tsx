/** Add / edit a link: a web address, or a page picked from a notebook (this notebook first). */
import { useEffect, useState } from 'react';
import type { Link } from '../../ink/types';
import { linkFromInput } from '../../model/links';
import type { Notebook, Page } from '../../model/types';
import type { Repo } from '../../store';
import { Sheet } from '../common/Overlay';
import { NotebookIcon } from '../icons';
import { S } from '../strings';
import { usePageThumb } from '../thumbs';
import { isSealed } from '../lockSession';

export const appBase = () => window.location.origin + window.location.pathname;

function PageTile({ page, n, on, picked }: { page: Page; n: number; on(): void; picked: boolean }) {
  const url = usePageThumb(page, 96);
  return (
    <button type="button" className="link-page" aria-pressed={picked} aria-label={S.pageN(n)} onClick={on}>
      {url ? <img src={url} alt="" /> : <span className="link-page-blank" />}
      <span>{n}</span>
    </button>
  );
}

export function LinkSheet({ repo, nb, current, initial, onSave, onClose }: {
  repo: Repo; nb: Notebook; current: readonly Page[]; initial?: Link; onSave(l: Link | null): void; onClose(): void;
}) {
  const [text, setText] = useState(initial?.kind === 'url' ? initial.url : '');
  const [bad, setBad] = useState(false);
  const [books, setBooks] = useState<Notebook[]>([]);
  const [book, setBook] = useState<string | null>(null);
  const [pages, setPages] = useState<readonly Page[]>([]);
  const [pick, setPick] = useState<Link | null>(initial?.kind === 'page' ? initial : null);
  useEffect(() => {
    void repo.notebooks().then((ns) => setBooks([nb, ...ns.filter((n) => n.id !== nb.id && n.trashedAt === undefined && !isSealed(n)).sort((a, b) => b.updatedAt - a.updatedAt)]));
  }, [repo, nb]);
  useEffect(() => {
    if (!book) return;
    if (book === nb.id) { setPages(current); return; }
    let alive = true;
    void repo.notebook(book).then(async (n) => {
      const ps = await Promise.all((n?.pageIds ?? []).map((id) => repo.page(id)));
      if (alive) setPages(ps.filter((p): p is Page => !!p && !p.deletedAt));
    });
    return () => { alive = false; };
  }, [book, repo, nb, current]);

  const save = () => {
    if (pick && !text.trim()) { onSave(pick); onClose(); return; }
    const l = linkFromInput(text, appBase());
    if (!l) { setBad(true); return; }
    onSave(l); onClose();
  };

  return (
    <Sheet onClose={onClose} label={S.link}>
      <div className="link-sheet">
        <input type="url" inputMode="url" autoFocus placeholder={S.url} aria-label={S.url} value={text} aria-invalid={bad}
          onChange={(e) => { setText(e.target.value); setBad(false); if (e.target.value) setPick(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        {bad && <p className="link-bad" role="alert">{S.badUrl}</p>}
        <p className="link-head">{S.thisPage}</p>
        {!book ? (
          <div className="picker">
            {books.map((n) => (
              <button key={n.id} type="button" className="menu-item" onClick={() => setBook(n.id)}><NotebookIcon /><span>{n.title}</span></button>
            ))}
          </div>
        ) : (
          <div className="link-pages">
            {pages.map((p, k) => (
              <PageTile key={p.id} page={p} n={k + 1} picked={pick?.kind === 'page' && pick.pageId === p.id}
                on={() => { setPick({ kind: 'page', notebookId: book, pageId: p.id }); setText(''); }} />
            ))}
          </div>
        )}
        <div className="sheet-actions">
          {initial && <button type="button" className="pill danger" onClick={() => { onSave(null); onClose(); }}>{S.removeLink}</button>}
          {book && <button type="button" className="pill" onClick={() => setBook(null)}>{S.backList}</button>}
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="button" className="pill primary" disabled={!text.trim() && !pick} onClick={save}>{S.done}</button>
        </div>
      </div>
    </Sheet>
  );
}
