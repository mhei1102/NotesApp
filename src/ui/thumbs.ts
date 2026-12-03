import { useEffect, useState } from 'react';
import { renderPageThumbnail } from '../ink';
import type { Page } from '../model/types';
import type { Repo } from '../store';

/** Thumbnail object URLs, cached by page id + updatedAt + width. Rendered one at a time. */
const cache = new Map<string, string>();
const latest = new Map<string, string>(); // page id@width -> current cache key
let queue: Promise<unknown> = Promise.resolve();
const THUMB_MAX = 600;

function keyOf(p: Page, width: number) { return `${p.id}@${width}:${p.updatedAt}:${p.paper.template}:${p.paper.color}`; }

export function thumbUrl(p: Page, width: number): Promise<string> {
  const key = keyOf(p, width);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const job = queue.then(async () => {
    const again = cache.get(key);
    if (again) return again;
    await new Promise((r) => setTimeout(r, 0)); // let the UI breathe between pages
    const url = URL.createObjectURL(await renderPageThumbnail(p, width));
    cache.set(key, url);
    const slot = `${p.id}@${width}`;
    const old = latest.get(slot);
    if (old && old !== key) { const u = cache.get(old); if (u) URL.revokeObjectURL(u); cache.delete(old); }
    latest.set(slot, key);
    // Bounded: forget the oldest thumbnails (insertion order) beyond THUMB_MAX.
    while (cache.size > THUMB_MAX) {
      const [k, u] = cache.entries().next().value as [string, string];
      URL.revokeObjectURL(u); cache.delete(k);
      const sl = k.slice(0, k.indexOf(':'));
      if (latest.get(sl) === k) latest.delete(sl);
    }
    return url;
  });
  queue = job.catch(() => undefined);
  return job;
}

/** Thumbnail for a page object (overview) — `version` forces a re-check after edits. */
export function usePageThumb(page: Page | undefined, width: number, version = 0): string | undefined {
  const [url, setUrl] = useState<string>();
  const key = page ? keyOf(page, width) : '';
  useEffect(() => {
    if (!page) return;
    let alive = true;
    thumbUrl(page, width).then((u) => { if (alive) setUrl(u); }, () => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);
  return url;
}

/** Thumbnail for a stored page by id (library covers). */
export function useStoredThumb(repo: Repo, pageId: string | undefined, width: number, version = 0): string | undefined {
  const [page, setPage] = useState<Page>();
  useEffect(() => {
    if (!pageId) return;
    let alive = true;
    void repo.page(pageId).then((p) => { if (alive) setPage(p); });
    return () => { alive = false; };
  }, [repo, pageId, version]);
  return usePageThumb(page, width);
}
