import { setJump } from '../jump';
import { go } from '../router';
import { S } from '../strings';
import type { ContentGroup } from './useLibrarySearch';

/** Content hits under the library grid: `notebook › page N` with a snippet. */
export function SearchResults({ groups, query }: { groups: ContentGroup[]; query: string }) {
  if (groups.length === 0) return null;
  const open = (nbId: string, pageId: string) => { setJump({ nbId, pageId, query }); go({ name: 'notebook', id: nbId }); };
  return (
    <section className="hits" aria-label={S.search}>
      {groups.map((g) => (
        <div key={g.nb.id} className="hit-group">
          {g.hits.map(({ hit, page }, k) => (
            <button key={k} type="button" className="hit" onClick={() => open(g.nb.id, hit.doc.pageId!)}>
              <span className="hit-where">{g.nb.title}<span className="hit-sep"> › </span>{S.pageN(page)}</span>
              <span className="hit-snip">{hit.snippet.before}<mark>{hit.snippet.match}</mark>{hit.snippet.after}</span>
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}
