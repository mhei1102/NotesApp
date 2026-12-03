import { useEffect, useRef, useState } from 'react';
import type { Folder, Notebook, Page } from '../../model/types';
import { groupByNotebook, libraryDocs, search, type Hit } from '../../search';
import { indexPdfs, onPdfText, pdfTextOf } from '../../search/pdfIndex';
import type { Repo } from '../../store';
import { isSealed } from '../lockSession';

export interface ContentGroup { nb: Notebook; hits: { hit: Hit; page: number }[] }

const pdfIds = (pages: Page[]) => pages.map((p) => p.paper.pdf?.assetId).filter((x): x is string => !!x);

/**
 * Content hits (typed text, bookmark/outline names, PDF text) grouped by notebook. Debounced
 * 200 ms; pages are loaded once per library `version`. PDF text is extracted in the background.
 */
export function useLibrarySearch(repo: Repo, query: string, folders: Folder[], notebooks: Notebook[], version: number): ContentGroup[] {
  const [q, setQ] = useState(query);
  const [rev, setRev] = useState(0);
  const [groups, setGroups] = useState<ContentGroup[]>([]);
  const pages = useRef<{ version: number; byId: Map<string, Page> } | null>(null);

  const load = async () => {
    if (pages.current?.version !== version) {
      const all = await repo.allPages();
      pages.current = { version, byId: new Map(all.map((p) => [p.id, p])) };
    }
    return pages.current.byId;
  };

  useEffect(() => { const t = window.setTimeout(() => setQ(query), 200); return () => window.clearTimeout(t); }, [query]);
  useEffect(() => onPdfText(() => setRev((r) => r + 1)), []);
  // Background PDF text extraction a little after the library settles.
  useEffect(() => {
    const t = window.setTimeout(() => { void load().then((m) => indexPdfs(repo, pdfIds([...m.values()]))); }, 2500);
    return () => window.clearTimeout(t);
  }, [repo, version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!q.trim()) { setGroups([]); return; }
    let alive = true;
    void load().then((byId) => {
      if (!alive) return;
      const live = notebooks.filter((n) => n.trashedAt === undefined);
      const docs = libraryDocs(folders, live, (id) => byId.get(id), pdfTextOf, isSealed).filter((d) => d.pageId);
      const byNb = new Map(live.map((n) => [n.id, n]));
      setGroups(groupByNotebook(search(docs, q)).map((g) => {
        const nb = byNb.get(g.nbId)!;
        return { nb, hits: g.hits.map((hit) => ({ hit, page: nb.pageIds.indexOf(hit.doc.pageId!) + 1 })) };
      }));
    });
    return () => { alive = false; };
  }, [q, version, rev, folders, notebooks]); // eslint-disable-line react-hooks/exhaustive-deps

  return groups;
}
