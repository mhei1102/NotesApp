import { useEffect, useState } from 'react';
import { setJump } from './jump';

export type Route =
  | { name: 'library'; folderId: string | null }
  | { name: 'trash' }
  | { name: 'notebook'; id: string; /** `?p=<page id>`: open at that page (a page link). */ page?: string };

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'n' && parts[1]) {
    const page = new URLSearchParams(query).get('p');
    return page ? { name: 'notebook', id: parts[1], page } : { name: 'notebook', id: parts[1] };
  }
  if (parts[0] === 'trash') return { name: 'trash' };
  if (parts[0] === 'f' && parts[1]) return { name: 'library', folderId: parts[1] };
  return { name: 'library', folderId: null };
}

export function href(r: Route): string {
  if (r.name === 'notebook') return `#/n/${encodeURIComponent(r.id)}`;
  if (r.name === 'trash') return '#/trash';
  return r.folderId ? `#/f/${encodeURIComponent(r.folderId)}` : '#/';
}

export const go = (r: Route) => { window.location.hash = href(r); };

export function useRoute(): Route {
  const [route, setRoute] = useState(() => withPage(parseHash(window.location.hash)));
  useEffect(() => {
    const on = () => setRoute(withPage(parseHash(window.location.hash)));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

/** A page link (`?p=`) becomes a pending jump to that page; the address keeps only the notebook. */
function withPage(r: Route): Route {
  if (r.name !== 'notebook' || !r.page) return r;
  setJump({ nbId: r.id, pageId: r.page, query: '' });
  history.replaceState(null, '', href({ name: 'notebook', id: r.id }));
  return { name: 'notebook', id: r.id };
}
