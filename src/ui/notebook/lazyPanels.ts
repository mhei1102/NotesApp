/** Sheets and panels of the notebook screen that load on first use (and are fetched early when idle). */
import { lazy } from 'react';

const ld = {
  export: () => import('./ExportSheet'),
  overview: () => import('./Overview'),
  nav: () => import('../nav/NavPanel'),
  prefs: () => import('../PrefsSheet'),
  copy: () => import('../nav/CopyPagesSheet'),
  elements: () => import('./ElementsPanel'),
  clips: () => import('../rec/ClipList'),
};

export const ExportSheet = lazy(() => ld.export().then((m) => ({ default: m.ExportSheet })));
export const Overview = lazy(() => ld.overview().then((m) => ({ default: m.Overview })));
export const NavPanel = lazy(() => ld.nav().then((m) => ({ default: m.NavPanel })));
export const PrefsSheet = lazy(() => ld.prefs().then((m) => ({ default: m.PrefsSheet })));
export const ScrollSeg = lazy(() => ld.prefs().then((m) => ({ default: m.ScrollSeg })));
export const CopyPagesSheet = lazy(() => ld.copy().then((m) => ({ default: m.CopyPagesSheet })));

/** Fetch the likely-needed chunks once the screen is idle, so the first tap opens them at once. */
export function preloadOnIdle(extra: (() => unknown)[] = []): () => void {
  const run = () => { for (const f of [...Object.values(ld), ...extra]) void Promise.resolve(f()).catch(() => undefined); };
  const w = window as Window & { requestIdleCallback?(cb: () => void, o?: { timeout: number }): number; cancelIdleCallback?(id: number): void };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(run, { timeout: 4000 });
    return () => w.cancelIdleCallback?.(id);
  }
  const t = window.setTimeout(run, 1500);
  return () => window.clearTimeout(t);
}
