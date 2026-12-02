import { useEffect, useState } from 'react';

export type Route =
  | { name: 'library'; folderId: string | null }
  | { name: 'trash' }
  | { name: 'notebook'; id: string };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'n' && parts[1]) return { name: 'notebook', id: parts[1] };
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
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
