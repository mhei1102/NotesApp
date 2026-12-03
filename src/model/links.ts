/** Links on items and text: web addresses (allow-listed schemes) and in-app page links. Pure. */
import type { Link } from './types';

const SCHEMES = ['http:', 'https:', 'mailto:'];

/**
 * The URL to store or open, or null when it is not allowed. Leading/trailing whitespace and control
 * characters are dropped first (browsers ignore them too, so `\tjavascript:` must not slip through).
 * A bare domain ("example.com") becomes https.
 */
export function safeUrl(raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/^[\u0000- \u007f-\u009f\s]+|[\u0000- \u007f-\u009f\s]+$/g, '');
  // Control characters inside (e.g. "java\tscript:") are stripped by URL parsers: refuse them.
  // eslint-disable-next-line no-control-regex
  if (!s || /[\u0000-\u001f\u007f-\u009f]/.test(s)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s)?.[1];
  let u: URL;
  try {
    u = new URL(scheme ? s : `https://${s}`);
  } catch { return null; }
  if (!SCHEMES.includes(u.protocol.toLowerCase())) return null;
  if (u.protocol !== 'mailto:' && !u.hostname) return null;
  return u.href;
}

/** In-app link to a page: `#/n/<notebookId>?p=<pageId>` (relative to the app's own address). */
export const pageHash = (notebookId: string, pageId: string) => `#/n/${encodeURIComponent(notebookId)}?p=${encodeURIComponent(pageId)}`;

/** Notebook and page from an in-app hash or a full URL of this app (`origin` + path), else null. */
export function parseAppLink(text: string, appBase?: string): { notebookId: string; pageId: string } | null {
  let s = text.trim();
  if (appBase && s.startsWith(appBase)) s = s.slice(appBase.length);
  const at = s.indexOf('#');
  if (at < 0) return null;
  if (at > 0 && !appBase) return null;
  if (at > 0 && appBase) { const head = s.slice(0, at); if (head && !/^(index\.html)?$/.test(head)) return null; }
  const m = /^#\/n\/([^/?#]+)\?(?:.*&)?p=([^&#]+)/.exec(s.slice(at));
  if (!m) return null;
  try { return { notebookId: decodeURIComponent(m[1]), pageId: decodeURIComponent(m[2]) }; } catch { return null; }
}

/** Link typed or pasted in the URL field: an in-app page address, or an allowed web address. */
export function linkFromInput(text: string, appBase?: string): Link | null {
  const app = parseAppLink(text, appBase);
  if (app) return { kind: 'page', ...app };
  const url = safeUrl(text);
  return url ? { kind: 'url', url } : null;
}

/** A stored link checked again before use (data may come from a backup or another device). */
export function validLink(l: unknown): Link | null {
  const v = l as Link;
  if (!v || typeof v !== 'object') return null;
  if (v.kind === 'url' && typeof v.url === 'string') { const url = safeUrl(v.url); return url ? { kind: 'url', url } : null; }
  if (v.kind === 'page' && typeof v.notebookId === 'string' && typeof v.pageId === 'string') return { kind: 'page', notebookId: v.notebookId, pageId: v.pageId };
  return null;
}

export const sameLink = (a: Link | undefined, b: Link | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Where a page link leads now: the page itself while it is live, else null. `pages` maps page id to
 * its notebook id (tombstoned pages left out); page order changes never break a link.
 */
export function resolvePageLink(l: Extract<Link, { kind: 'page' }>, pages: ReadonlyMap<string, string>): { notebookId: string; pageId: string } | null {
  const nb = pages.get(l.pageId);
  return nb ? { notebookId: nb, pageId: l.pageId } : null;
}
